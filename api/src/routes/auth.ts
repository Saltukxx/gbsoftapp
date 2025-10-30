import { Router } from 'express';
import bcrypt from 'bcryptjs';
import type { RequestHandler } from 'express';
import { generateToken } from '../auth/tokens';
import { authorize, createAuthenticateRequest } from '../middleware/authenticate';

export type AuthDal = {
  getUserByUsername: (username: string) => Promise<{
    id: number;
    username: string;
    passwordHash: string;
    role: string;
    departmentKey?: string | null;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    avatarUrl?: string | null;
    tokenVersion?: number | null;
  } | null>;
  getUserById: (id: number) => Promise<{
    id: number;
    username: string;
    role: string;
    departmentKey?: string | null;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    avatarUrl?: string | null;
    tokenVersion?: number | null;
  } | null>;
  getUserByIdWithPassword: (id: number) => Promise<{
    id: number;
    username: string;
    passwordHash: string;
    role: string;
    departmentKey?: string | null;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    avatarUrl?: string | null;
    tokenVersion?: number | null;
  } | null>;
  recordUserLoginEvent: (event: {
    userId: number;
    eventType: string;
    success: boolean;
    message?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    touchLastLogin?: boolean;
  }) => Promise<void>;
  listUsers: () => Promise<Array<{ id: number; username: string; role: string; departmentKey?: string | null; fullName?: string | null; email?: string | null; phone?: string | null; avatarUrl?: string | null }>>;
  createUserAccount: (input: { username: string; password?: string; role?: string; departmentKey?: string | null; fullName?: string; email?: string; phone?: string; avatarUrl?: string }) => Promise<any>;
  updateUserAccount: (id: number, input: { role?: string; password?: string; departmentKey?: string | null; fullName?: string; email?: string; phone?: string; avatarUrl?: string }) => Promise<any>;
  updateUserProfile: (id: number, input: { fullName?: string; email?: string; phone?: string; avatarUrl?: string }) => Promise<any>;
  deleteUserAccount: (id: number) => Promise<void>;
  listUserLoginEvents: (id: number, limit: number) => Promise<any[]>;
  createPasswordResetToken: (username: string) => Promise<{ token: string; userId: number } | null>;
  validatePasswordResetToken: (token: string) => Promise<number | null>;
  updateUserPassword: (userId: number, newPasswordHash: string) => Promise<void>;
};

export type AuthRouterDependencies = {
  dal: AuthDal;
  rateLimitLoginAttempts: RequestHandler;
  resetLoginAttempts: (req: Parameters<RequestHandler>[0]) => void;
  authenticateRequest?: ReturnType<typeof createAuthenticateRequest>;
};

export function createAuthRouter({
  dal,
  rateLimitLoginAttempts,
  resetLoginAttempts,
  authenticateRequest
}: AuthRouterDependencies) {
  const router = Router();

  const buildUserPayload = (user: { id: number; username: string; role: string; departmentKey?: string | null; fullName?: string | null; email?: string | null; phone?: string | null; avatarUrl?: string | null }) => ({
    id: user.id,
    username: user.username,
    role: user.role,
    departmentKey: user.departmentKey ?? null,
    fullName: user.fullName ?? null,
    email: user.email ?? null,
    phone: user.phone ?? null,
    avatarUrl: user.avatarUrl ?? null
  });

  router.post('/login', rateLimitLoginAttempts, async (req, res) => {
    try {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required.' });
      }

      const user = await dal.getUserByUsername(username.trim());
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        await dal.recordUserLoginEvent({
          userId: user.id,
          eventType: 'login',
          success: false,
          message: 'Invalid password',
          ipAddress: req.ip || null,
          userAgent: req.headers['user-agent'] || null
        });
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const token = generateToken(user);
      await dal.recordUserLoginEvent({
        userId: user.id,
        eventType: 'login',
        success: true,
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null,
        touchLastLogin: true
      });

      resetLoginAttempts(req);

      const userPayload = buildUserPayload(user);

      return res.json({
        token,
        user: userPayload
      });
    } catch (error: any) {
      console.error('[auth] login failed', error);
      return res.status(500).json({ error: 'Unable to login.' });
    }
  });

  if (authenticateRequest) {
    router.use(authenticateRequest);
  }

  router.get('/me', async (req, res) => {
    try {
      const user = await dal.getUserById(req.user!.id);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }
      const userPayload = buildUserPayload(user);
      res.json({ user: userPayload });
    } catch (error: any) {
      console.error('[auth] me failed', error);
      res.status(500).json({ error: 'Unable to load session.' });
    }
  });

  router.post('/logout', async (req, res) => {
    try {
      await dal.recordUserLoginEvent({
        userId: req.user!.id,
        eventType: 'logout',
        success: true,
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null
      });
      res.status(204).send();
    } catch (error: any) {
      console.error('[auth] logout failed', error);
      res.status(500).json({ error: 'Unable to logout.' });
    }
  });

  router.get('/users', authorize('admin'), async (_req, res) => {
    try {
      const users = await dal.listUsers();
      res.json(users);
    } catch (error: any) {
      console.error('[auth] list users failed', error);
      res.status(500).json({ error: 'Unable to load users.' });
    }
  });

  router.post('/users', authorize('admin'), async (req, res) => {
    try {
      const { username, password, role, departmentKey, fullName, email, phone, avatarUrl } = req.body || {};
      const user = await dal.createUserAccount({ username, password, role, departmentKey, fullName, email, phone, avatarUrl });
      res.status(201).json(user);
    } catch (error: any) {
      console.error('[auth] create user failed', error);
      res.status(400).json({ error: error.message || 'Unable to create user.' });
    }
  });

  router.patch('/users/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const updated = await dal.updateUserAccount(id, {
        role: req.body?.role,
        password: req.body?.password,
        departmentKey: req.body?.departmentKey,
        fullName: req.body?.fullName,
        email: req.body?.email,
        phone: req.body?.phone,
        avatarUrl: req.body?.avatarUrl
      });
      res.json(updated);
    } catch (error: any) {
      console.error('[auth] update user failed', error);
      if (error.message === 'User not found.') {
        return res.status(404).json({ error: 'User not found.' });
      }
      res.status(400).json({ error: error.message || 'Unable to update user.' });
    }
  });

  router.delete('/users/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (req.user!.id === id) {
        return res.status(400).json({ error: 'You cannot delete your own account while logged in.' });
      }
      const existing = await dal.getUserById(id);
      if (!existing) {
        return res.status(404).json({ error: 'User not found.' });
      }
      await dal.deleteUserAccount(id);
      res.status(204).send();
    } catch (error: any) {
      console.error('[auth] delete user failed', error);
      res.status(500).json({ error: 'Unable to delete user.' });
    }
  });

  router.get('/users/:id/login-events', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const existing = await dal.getUserById(id);
      if (!existing) {
        return res.status(404).json({ error: 'User not found.' });
      }
      const limit = Number(req.query.limit) || 50;
      const events = await dal.listUserLoginEvents(id, limit);
      res.json(events);
    } catch (error: any) {
      console.error('[auth] list login events failed', error);
      res.status(500).json({ error: 'Unable to load login history.' });
    }
  });

  router.patch('/profile', async (req, res) => {
    try {
      const { fullName, email, phone, avatarUrl } = req.body || {};
      const updated = await dal.updateUserProfile(req.user!.id, {
        fullName,
        email,
        phone,
        avatarUrl
      });
      const userPayload = buildUserPayload(updated);
      res.json(userPayload);
    } catch (error: any) {
      console.error('[auth] update profile failed', error);
      if (error.message === 'User not found.') {
        return res.status(404).json({ error: 'User not found.' });
      }
      res.status(400).json({ error: error.message || 'Unable to update profile.' });
    }
  });

  router.get('/users/:id/profile', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const user = await dal.getUserById(id);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }
      const userPayload = buildUserPayload(user);
      res.json(userPayload);
    } catch (error: any) {
      console.error('[auth] get user profile failed', error);
      res.status(500).json({ error: 'Unable to load user profile.' });
    }
  });

  // Change password (authenticated users)
  router.post('/change-password', async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current and new password required.' });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }

      // Get user with password hash
      const user = await dal.getUserByIdWithPassword(req.user!.id);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }

      // Verify current password
      const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isValid) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }

      // Check if new password is same as current
      const isSame = await bcrypt.compare(newPassword, user.passwordHash);
      if (isSame) {
        return res.status(400).json({ error: 'New password must be different from current password.' });
      }

      // Hash new password and update
      const newPasswordHash = await bcrypt.hash(newPassword, 10);
      await dal.updateUserPassword(req.user!.id, newPasswordHash);

      // Log the password change
      await dal.recordUserLoginEvent({
        userId: req.user!.id,
        eventType: 'password_change',
        success: true,
        message: 'Password changed successfully',
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null
      });

      res.json({ message: 'Password changed successfully.' });
    } catch (error: any) {
      console.error('[auth] change password failed', error);
      res.status(500).json({ error: 'Unable to change password.' });
    }
  });

  return router;
}

// Forgot password and reset (public routes - before authentication)
export function addPublicPasswordResetRoutes(router: Router, dal: AuthDal) {
  // Request password reset
  router.post('/forgot-password', async (req, res) => {
    try {
      const { username } = req.body || {};
      
      if (!username) {
        return res.status(400).json({ error: 'Username required.' });
      }

      const result = await dal.createPasswordResetToken(username.trim());
      
      // Always return success to prevent username enumeration
      if (!result) {
        return res.json({ 
          message: 'If the user exists, a reset token has been generated.',
          resetToken: null 
        });
      }

      // In production, send email here instead of returning token
      // For development, return the token
      res.json({ 
        message: 'Password reset token generated.',
        resetToken: result.token 
      });
    } catch (error: any) {
      console.error('[auth] forgot password failed', error);
      res.status(500).json({ error: 'Unable to process password reset request.' });
    }
  });

  // Reset password with token
  router.post('/reset-password', async (req, res) => {
    try {
      const { token, newPassword } = req.body || {};
      
      if (!token || !newPassword) {
        return res.status(400).json({ error: 'Token and new password required.' });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }

      // Validate token and get user ID
      const userId = await dal.validatePasswordResetToken(token);
      if (!userId) {
        return res.status(401).json({ error: 'Invalid or expired reset token.' });
      }

      // Hash new password and update
      const newPasswordHash = await bcrypt.hash(newPassword, 10);
      await dal.updateUserPassword(userId, newPasswordHash);

      // Log the password reset
      await dal.recordUserLoginEvent({
        userId,
        eventType: 'password_reset',
        success: true,
        message: 'Password reset successfully',
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null
      });

      res.json({ message: 'Password reset successfully.' });
    } catch (error: any) {
      console.error('[auth] reset password failed', error);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });
}
