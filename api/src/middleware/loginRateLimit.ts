import type { Request, RequestHandler } from 'express';
import { LOGIN_RATE_LIMIT_WINDOW_MS, LOGIN_RATE_LIMIT_MAX } from '../config';

type Attempt = {
  count: number;
  expiresAt: number;
};

function resolveRequestKey(req: Request) {
  return (
    req.ip ||
    (req.headers['x-forwarded-for'] as string | undefined) ||
    req.connection?.remoteAddress ||
    'unknown'
  );
}

export function createLoginRateLimiter() {
  const attempts = new Map<string, Attempt>();

  const rateLimitLoginAttempts: RequestHandler = (req, res, next) => {
    const key = resolveRequestKey(req);
    const now = Date.now();
    const existing = attempts.get(key);

    if (!existing || now > existing.expiresAt) {
      attempts.set(key, { count: 1, expiresAt: now + LOGIN_RATE_LIMIT_WINDOW_MS });
      next();
      return;
    }

    if (existing.count >= LOGIN_RATE_LIMIT_MAX) {
      res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
      return;
    }

    existing.count += 1;
    attempts.set(key, existing);
    next();
  };

  const resetLoginAttempts = (req: Request) => {
    const key = resolveRequestKey(req);
    attempts.delete(key);
  };

  return { rateLimitLoginAttempts, resetLoginAttempts };
}
