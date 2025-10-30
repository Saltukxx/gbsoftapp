import jwt from 'jsonwebtoken';
import { JWT_SECRET, TOKEN_EXPIRY_SECONDS } from '../config';

export type UserTokenSource = {
  id: number;
  username: string;
  role: string;
  departmentKey?: string | null;
  tokenVersion?: number | null;
};

export type TokenPayload = {
  sub: number;
  username: string;
  role: string;
  tokenVersion: number;
};

export function generateTokenPayload(user: UserTokenSource): TokenPayload {
  return {
    sub: user.id,
    username: user.username,
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0
  };
}

export function generateToken(user: UserTokenSource): string {
  return jwt.sign(generateTokenPayload(user), JWT_SECRET, { expiresIn: TOKEN_EXPIRY_SECONDS });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
}
