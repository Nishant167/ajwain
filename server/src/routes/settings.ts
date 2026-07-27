import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import { readSettings } from '../lib/settingsStore.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

const patch = z.object({
  focusMin: z.number().int().min(5).max(180).optional(),
  breakMin: z.number().int().min(1).max(60).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  ambient: z.enum(['off', 'rain', 'brown', 'white']).optional(),
  chime: z.boolean().optional(),
  mood: z.enum(['neutral', 'calm', 'focused', 'bright', 'gentle']).optional(),
  boardName: z.string().trim().min(1, 'Give your board a name.').max(40).optional(),
});

settingsRouter.get('/', (req: AuthedRequest, res) => {
  res.json({ settings: readSettings(req.userId!) });
});

settingsRouter.patch('/', (req: AuthedRequest, res) => {
  const parsed = patch.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const current = readSettings(req.userId!);
  const next = { ...current, ...parsed.data };

  db.prepare(
    `UPDATE settings SET focus_min = ?, break_min = ?, theme = ?, ambient = ?, chime = ?, mood = ?, board_name = ?
     WHERE user_id = ?`
  ).run(next.focusMin, next.breakMin, next.theme, next.ambient, next.chime ? 1 : 0, next.mood, next.boardName, req.userId!);

  res.json({ settings: next });
});
