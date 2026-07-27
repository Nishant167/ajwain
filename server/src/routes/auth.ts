import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, signToken, type AuthedRequest } from '../lib/auth.js';
import { logger } from '../lib/logger.js';
import { checkLoginAllowed, recordLoginFailure, recordLoginSuccess } from '../lib/loginProtection.js';

export const authRouter = Router();

const credentials = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Use at least 8 characters.'),
  name: z.string().min(1).max(80).optional(),
});

type UserRow = { id: string; email: string; name: string; password: string };

function publicUser(row: { id: string; email: string; name: string }) {
  return { id: row.id, email: row.email, name: row.name };
}

authRouter.post('/register', (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { email, password } = parsed.data;
  const name = parsed.data.name?.trim() || email.split('@')[0];

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'That email is already registered. Sign in instead.' });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO users (id, email, name, password, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, email.toLowerCase(), name, bcrypt.hashSync(password, 10), now);
  db.prepare('INSERT INTO settings (user_id) VALUES (?)').run(id);

  // Deliberately no seeded groups or sample issues. A brand-new account is
  // genuinely empty; the frontend's onboarding flow walks a first-time user
  // through creating their own first group instead of handing them fake data.

  res.status(201).json({ token: signToken(id), user: { id, email: email.toLowerCase(), name } });
});

authRouter.post('/login', (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { email, password } = parsed.data;
  const ip = req.ip ?? 'unknown';

  const lock = checkLoginAllowed(email, ip);
  if (!lock.allowed) {
    res.set('Retry-After', String(Math.ceil(lock.retryAfterMs / 1000)));
    return res.status(429).json({
      error: 'Too many failed attempts. Try again in a few minutes.',
    });
  }

  const user = db
    .prepare('SELECT id, email, name, password FROM users WHERE email = ?')
    .get(email.toLowerCase()) as UserRow | undefined;

  if (!user || !bcrypt.compareSync(password, user.password)) {
    recordLoginFailure(email, ip);
    return res.status(401).json({ error: 'That email and password don\u2019t match.' });
  }

  recordLoginSuccess(email, ip);
  logger.info({ userId: user.id, ip }, 'login succeeded');
  res.json({ token: signToken(user.id), user: publicUser(user) });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = db
    .prepare('SELECT id, email, name FROM users WHERE id = ?')
    .get(req.userId!) as UserRow | undefined;
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: publicUser(user) });
});
