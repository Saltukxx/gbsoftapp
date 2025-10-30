import express, { type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { createAuthenticateRequest } from './middleware/authenticate';
import { createAuthRouter, addPublicPasswordResetRoutes } from './routes/auth';
import { PORT } from './config-postgresql';
import { createHealthRouter } from './routes/health';
import { createLoginRateLimiter } from './middleware/loginRateLimit';
import PostgreSQLDatabase from './db-postgresql';

const DEFAULT_ADMIN_USERNAME = process.env.DEFAULT_ADMIN_USERNAME || 'admin';
const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || 'admin123';
const DEFAULT_ADMIN_ROLE = process.env.DEFAULT_ADMIN_ROLE || 'admin';
const DEFAULT_ADMIN_EMAIL = process.env.DEFAULT_ADMIN_EMAIL || 'admin@example.com';
const DEFAULT_ADMIN_FORCE_RESET = (process.env.DEFAULT_ADMIN_FORCE_RESET ?? 'true') !== 'false';

// Create PostgreSQL database instance
const db = new PostgreSQLDatabase();

type DbUserRow = {
  id: number;
  username: string;
  password_hash: string;
  role: string;
  department_key: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  token_version: number | null;
};

type UserRecord = {
  id: number;
  username: string;
  passwordHash: string;
  role: string;
  departmentKey: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  tokenVersion: number | null;
};

const mapUserRow = (row: DbUserRow | null): UserRecord | null => {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role,
    departmentKey: row.department_key,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    tokenVersion: row.token_version
  };
};

// Simple data access layer for PostgreSQL
const dal = {
  getUserById: async (id: number) => {
    try {
      const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);
      return mapUserRow(result.rows[0]);
    } catch (error) {
      console.error('Error getting user by ID:', error);
      return null;
    }
  }
};

async function ensureCoreTables() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(60) NOT NULL UNIQUE,
      password_hash VARCHAR(200) NOT NULL,
      role VARCHAR(30) NOT NULL,
      department_key TEXT,
      full_name VARCHAR(150),
      email VARCHAR(150),
      phone VARCHAR(30),
      avatar_url TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMP,
      token_version INTEGER NOT NULL DEFAULT 0,
      password_changed_at TIMESTAMP
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS user_login_events (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_type VARCHAR(20) NOT NULL,
      event_at TIMESTAMP NOT NULL DEFAULT NOW(),
      ip_address VARCHAR(64),
      user_agent TEXT,
      success BOOLEAN NOT NULL DEFAULT TRUE,
      message TEXT
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_user_login_events_user_id
      ON user_login_events(user_id, event_at DESC);
  `);

  await db.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP;
  `);
}

async function ensureDefaultAdmin() {
  if (!DEFAULT_ADMIN_PASSWORD) {
    console.warn('[auth] DEFAULT_ADMIN_PASSWORD is not set; skipping default admin creation.');
    return;
  }

  try {
    const passwordHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
    const existing = await db.query('SELECT id FROM users WHERE username = $1', [DEFAULT_ADMIN_USERNAME]);

    if (existing.rowCount === 0) {
      await db.query(
        `
          INSERT INTO users (
            username,
            password_hash,
            role,
            full_name,
            email,
            created_at,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
        `,
        [DEFAULT_ADMIN_USERNAME, passwordHash, DEFAULT_ADMIN_ROLE, 'System Administrator', DEFAULT_ADMIN_EMAIL]
      );
      console.log(`[auth] Default admin user "${DEFAULT_ADMIN_USERNAME}" created.`);
    } else if (DEFAULT_ADMIN_FORCE_RESET) {
      await db.query(
        `
          UPDATE users
          SET
            password_hash = $2,
            role = $3,
            full_name = COALESCE(full_name, $4),
            email = COALESCE(email, $5),
            updated_at = NOW(),
            password_changed_at = NOW()
          WHERE username = $1
        `,
        [DEFAULT_ADMIN_USERNAME, passwordHash, DEFAULT_ADMIN_ROLE, 'System Administrator', DEFAULT_ADMIN_EMAIL]
      );
      console.log(`[auth] Default admin user "${DEFAULT_ADMIN_USERNAME}" password reset.`);
    } else {
      console.log(`[auth] Default admin user "${DEFAULT_ADMIN_USERNAME}" already exists (no reset).`);
    }
  } catch (error) {
    console.error('[auth] Failed to ensure default admin user:', error);
  }
}

export async function createApp() {
  // Test database connection
  try {
    await db.query('SELECT 1');
    console.log('PostgreSQL database connected successfully');
  } catch (error) {
    console.error('Failed to connect to PostgreSQL database:', error);
    throw error;
  }

  await ensureCoreTables();
  await ensureDefaultAdmin();

  const authenticateRequest = createAuthenticateRequest({ getUserById: dal.getUserById });
  const { rateLimitLoginAttempts, resetLoginAttempts } = createLoginRateLimiter();

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  
  // More permissive CORS for development
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    
    next();
  });

  app.use('/health', createHealthRouter());

  // Create auth router with proper DAL
  const authDal = {
    getUserByUsername: async (username: string) => {
      try {
        const result = await db.query('SELECT * FROM users WHERE username = $1', [username]);
        return mapUserRow(result.rows[0]);
      } catch (error) {
        console.error('Error getting user by username:', error);
        return null;
      }
    },
    getUserById: dal.getUserById,
    getUserByIdWithPassword: async (id: number) => {
      try {
        const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);
        return mapUserRow(result.rows[0]);
      } catch (error) {
        console.error('Error getting user by ID with password:', error);
        return null;
      }
    },
    recordUserLoginEvent: async (event: any) => {
      try {
        await db.query(
          `
          INSERT INTO user_login_events (user_id, event_type, success, message, ip_address, user_agent, event_at)
          VALUES ($1, $2, $3, $4, $5, $6, NOW())
        `,
          [event.userId, event.eventType, event.success, event.message, event.ipAddress, event.userAgent]
        );

        if (event.touchLastLogin) {
          await db.query(
            'UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1',
            [event.userId]
          );
        }
      } catch (error) {
        console.error('Error recording login event:', error);
      }
    },
    listUsers: async () => {
      try {
        const result = await db.query('SELECT * FROM users');
        return result.rows
          .map((row) => mapUserRow(row))
          .filter((user): user is UserRecord => Boolean(user))
          .map(({ passwordHash: _passwordHash, ...rest }) => rest);
      } catch (error) {
        console.error('Error listing users:', error);
        return [];
      }
    },
    createUserAccount: async (input: any) => {
      try {
        if (!input.username || !input.password) {
          throw new Error('Username and password are required.');
        }

        const passwordHash = await bcrypt.hash(input.password, 10);
        const role = input.role || 'user';

        const result = await db.query(
          `
          INSERT INTO users (username, password_hash, role, department_key, full_name, email, phone, avatar_url)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING *
        `,
          [
            input.username,
            passwordHash,
            role,
            input.departmentKey ?? null,
            input.fullName ?? null,
            input.email ?? null,
            input.phone ?? null,
            input.avatarUrl ?? null
          ]
        );
        const created = mapUserRow(result.rows[0]);
        if (!created) {
          throw new Error('Failed to create user.');
        }
        const { passwordHash: _passwordHash, ...safeUser } = created;
        return safeUser;
      } catch (error) {
        console.error('Error creating user:', error);
        throw error;
      }
    },
    updateUserAccount: async (id: number, input: any) => {
      try {
        await db.query(
          `
          UPDATE users
          SET
            role = COALESCE($2, role),
            department_key = $3,
            full_name = $4,
            email = $5,
            phone = $6,
            avatar_url = $7,
            updated_at = NOW()
          WHERE id = $1
        `,
          [
            id,
            input.role ?? null,
            input.departmentKey ?? null,
            input.fullName ?? null,
            input.email ?? null,
            input.phone ?? null,
            input.avatarUrl ?? null
          ]
        );

        if (input.password) {
          const passwordHash = await bcrypt.hash(input.password, 10);
          await db.query(
            'UPDATE users SET password_hash = $2, password_changed_at = NOW(), updated_at = NOW() WHERE id = $1',
            [id, passwordHash]
          );
        }

        const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);
        const updated = mapUserRow(result.rows[0]);
        if (!updated) {
          throw new Error('User not found.');
        }
        const { passwordHash: _passwordHash, ...safeUser } = updated;
        return safeUser;
      } catch (error) {
        console.error('Error updating user:', error);
        throw error;
      }
    },
    updateUserProfile: async (id: number, input: any) => {
      try {
        await db.query(
          `
          UPDATE users
          SET
            full_name = $2,
            email = $3,
            phone = $4,
            avatar_url = $5,
            updated_at = NOW()
          WHERE id = $1
        `,
          [
            id,
            input.fullName ?? null,
            input.email ?? null,
            input.phone ?? null,
            input.avatarUrl ?? null
          ]
        );
        const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);
        const updated = mapUserRow(result.rows[0]);
        if (!updated) {
          throw new Error('User not found.');
        }
        const { passwordHash: _passwordHash, ...safeUser } = updated;
        return safeUser;
      } catch (error) {
        console.error('Error updating user profile:', error);
        throw error;
      }
    },
    deleteUserAccount: async (id: number) => {
      try {
        await db.query('DELETE FROM users WHERE id = $1', [id]);
      } catch (error) {
        console.error('Error deleting user:', error);
        throw error;
      }
    },
    listUserLoginEvents: async (id: number, limit: number) => {
      try {
        const result = await db.query(
          `
          SELECT * FROM user_login_events 
          WHERE user_id = $1 
          ORDER BY event_at DESC 
          LIMIT $2
        `,
          [id, limit]
        );
        return result.rows;
      } catch (error) {
        console.error('Error listing login events:', error);
        return [];
      }
    },
    createPasswordResetToken: async (username: string) => {
      // Implement password reset token logic
      return null;
    },
    validatePasswordResetToken: async (token: string) => {
      // Implement password reset token validation
      return null;
    },
    updateUserPassword: async (userId: number, newPasswordHash: string) => {
      try {
        await db.query(
          'UPDATE users SET password_hash = $2, password_changed_at = NOW(), updated_at = NOW() WHERE id = $1',
          [userId, newPasswordHash]
        );
      } catch (error) {
        console.error('Error updating password:', error);
        throw error;
      }
    }
  };

  // Create auth router
  const authRouter = createAuthRouter({
    dal: authDal,
    rateLimitLoginAttempts,
    resetLoginAttempts,
    authenticateRequest
  });

  // Mount auth routes at /auth
  app.use('/auth', authRouter);

  // Public password reset routes (before authentication)
  const publicRouter = express.Router();
  addPublicPasswordResetRoutes(publicRouter, authDal);
  app.use('/api', publicRouter);

  // Authenticated routes
  const protectedRouter = express.Router();
  protectedRouter.use(authenticateRequest);
  
  // Add your existing routes here
  protectedRouter.get('/test', (req, res) => {
    res.json({ message: 'PostgreSQL API is working!', user: req.user });
  });

  app.use('/api', protectedRouter);

  return app;
}

export async function startServer() {
  const app = await createApp();
  
  app.listen(PORT, () => {
    console.log(`🚀 PostgreSQL API server running on port ${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
  });
}

// Start the server if this file is run directly
if (require.main === module) {
  startServer().catch(console.error);
}
