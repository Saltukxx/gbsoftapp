import type { Request, Response, NextFunction } from 'express';
import { verifyToken, generateToken } from '../auth/tokens';

export type AuthenticateDependencies = {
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
};

export type AuthenticatedUser = {
  id: number;
  username: string;
  role: string;
  departmentKey?: string | null;
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
};

export function createAuthenticateRequest({ getUserById }: AuthenticateDependencies) {
  return async (req: Request, res: Response, next: NextFunction) => {
    console.log('[auth] Checking authentication for path:', req.path);
    const header = req.headers.authorization || '';
    console.log('[auth] Authorization header:', header ? 'Present' : 'Missing');
    
    if (!header.startsWith('Bearer ')) {
      console.log('[auth] No Bearer token found');
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = header.slice(7);
    console.log('[auth] Token:', token.substring(0, 20) + '...');
    
    try {
      const payload = verifyToken(token);
      console.log('[auth] Token verified, payload:', payload);
      const user = await getUserById(payload.sub);
      console.log('[auth] User found:', user ? 'Yes' : 'No');
      
      if (!user) {
        return res.status(401).json({ error: 'User no longer exists.' });
      }

      const tokenVersion = payload.tokenVersion ?? 0;
      if ((user.tokenVersion ?? 0) !== tokenVersion) {
        return res.status(401).json({ error: 'Session expired. Please login again.' });
      }

      req.user = {
        id: user.id,
        username: user.username,
        role: user.role,
        departmentKey: user.departmentKey ?? null,
        fullName: user.fullName ?? null,
        email: user.email ?? null,
        phone: user.phone ?? null,
        avatarUrl: user.avatarUrl ?? null
      };

      console.log('[auth] Authentication successful for user:', user.username);
      next();
    } catch (error) {
      console.log('[auth] Token verification failed:', error.message);
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }
  };
}

export function authorize(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!allowedRoles.length || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({ error: 'You do not have access to this resource.' });
  };
}

export function createTokenResponse(user: {
  id: number;
  username: string;
  role: string;
  departmentKey?: string | null;
  tokenVersion?: number | null;
}) {
  const token = generateToken(user);
  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      departmentKey: user.departmentKey ?? null
    }
  };
}
