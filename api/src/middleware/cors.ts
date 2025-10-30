import type { RequestHandler } from 'express';
import { CORS_ALLOWED_ORIGINS } from '../config';

const ALLOWED_ORIGINS = new Set(CORS_ALLOWED_ORIGINS);

export function createCorsMiddleware(): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;

    if (origin) {
      if (ALLOWED_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      } else {
        if (req.method === 'OPTIONS') {
          res.status(403).send('Origin not allowed.');
          return;
        }
        res.status(403).json({ error: 'Origin not allowed.' });
        return;
      }
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    const requestHeaders = req.headers['access-control-request-headers'];
    if (typeof requestHeaders === 'string' && requestHeaders.length > 0) {
      res.setHeader('Access-Control-Allow-Headers', requestHeaders);
    } else {
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }

    next();
  };
}
