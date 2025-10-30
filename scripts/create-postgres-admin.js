#!/usr/bin/env node

/**
 * Seed or reset the default admin user in PostgreSQL.
 *
 * Usage:
 *   node scripts/create-postgres-admin.js [username] [password] [role]
 *
 * Defaults:
 *   username: admin
 *   password: admin123
 *   role: admin
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const username = process.argv[2] || 'admin';
const password = process.argv[3] || 'admin123';
const role = process.argv[4] || 'admin';

const config = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'ebbapp',
  user: process.env.DB_USER || 'ebbapp_user',
  password: process.env.DB_PASSWORD || 'ebbapp_password',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
};

async function main() {
  const pool = new Pool(config);
  const client = await pool.connect();

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await client.query('SELECT id FROM users WHERE username = $1', [username]);

    if (existing.rowCount > 0) {
      await client.query(
        `
          UPDATE users
          SET
            password_hash = $2,
            role = $3,
            full_name = COALESCE(full_name, 'System Administrator'),
            email = COALESCE(email, 'admin@example.com'),
            updated_at = NOW(),
            password_changed_at = NOW()
          WHERE username = $1
        `,
        [username, passwordHash, role]
      );
      console.log(`✅ Updated existing admin user "${username}" with new credentials.`);
    } else {
      await client.query(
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
        [username, passwordHash, role, 'System Administrator', 'admin@example.com']
      );
      console.log(`✅ Created new admin user "${username}".`);
    }

    console.log('---');
    console.log(`Username: ${username}`);
    console.log(`Password: ${password}`);
    console.log(`Role: ${role}`);
  } catch (error) {
    console.error('❌ Failed to create or update admin user:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('❌ Unexpected error:', error.message);
  process.exit(1);
});

