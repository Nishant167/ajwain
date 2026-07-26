import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import {
  createSubject,
  deleteSubject,
  listSubjects,
  subjectInUse,
  updateSubject,
} from '../lib/domain.js';

export const subjectsRouter = Router();
subjectsRouter.use(requireAuth);

const subjectInput = z.object({
  name: z.string().min(1).max(60),
  keyPrefix: z
    .string()
    .min(1)
    .max(6)
    .regex(/^[a-zA-Z]+$/, 'Use letters only, e.g. MATH.'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Pick a color.')
    .optional()
    .default('#5e4db2'),
});

const subjectPatch = subjectInput.partial();

const reorder = z.object({ ids: z.array(z.string()) });

subjectsRouter.get('/', (req: AuthedRequest, res) => {
  res.json({ subjects: listSubjects(req.userId!) });
});

subjectsRouter.post('/', (req: AuthedRequest, res) => {
  const parsed = subjectInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const subject = createSubject(req.userId!, parsed.data);
  res.status(201).json({ subject });
});

// Reorder must be declared before the /:id patch route so "reorder" isn't
// swallowed as an :id.
subjectsRouter.post('/reorder', (req: AuthedRequest, res) => {
  const parsed = reorder.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Send an array of group ids.' });
  parsed.data.ids.forEach((id, i) => updateSubject(req.userId!, id, { position: i }));
  res.json({ subjects: listSubjects(req.userId!) });
});

subjectsRouter.patch('/:id', (req: AuthedRequest, res) => {
  const parsed = subjectPatch.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const subject = updateSubject(req.userId!, req.params.id, parsed.data);
  if (!subject) return res.status(404).json({ error: 'Group not found.' });
  res.json({ subject });
});

subjectsRouter.delete('/:id', (req: AuthedRequest, res) => {
  if (subjectInUse(req.userId!, req.params.id)) {
    return res
      .status(409)
      .json({ error: 'Move or delete this group\u2019s issues before removing it.' });
  }
  if (listSubjects(req.userId!).length <= 1) {
    return res.status(409).json({ error: 'Keep at least one group.' });
  }
  const ok = deleteSubject(req.userId!, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Group not found.' });
  res.json({ ok: true });
});
