import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { env } from './env.js';

// env.ts already validates JWT_SECRET is present, long enough, and not a
// placeholder — the process exits before this module is ever imported if not.
const SECRET = env.JWT_SECRET;
const TTL = '30d';

export type AuthedRequest = Request & { userId?: string };

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: TTL });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sign in to continue.' });
  }
  try {
    const payload = jwt.verify(header.slice(7), SECRET) as { sub: string };
    // The JWT signature alone only proves the token was issued by this
    // server at some point — it says nothing about whether the account it
    // points to still exists. JWT_SECRET is a stable env var, so a token
    // stays cryptographically "valid" even across a database reset (e.g.
    // an ephemeral-disk host restarting); without this check, a token from
    // before a reset would keep passing auth while every real operation
    // silently failed against a user_id nothing references anymore.
    const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(payload.sub);
    if (!exists) {
      return res.status(401).json({ error: 'Your session is no longer valid. Sign in again.' });
    }
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session expired. Sign in again.' });
  }
}
