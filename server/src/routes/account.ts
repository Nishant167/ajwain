import { Router } from 'express';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import { resetUserData } from '../lib/reset.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

// Destructive and irreversible: wipes the signed-in user's issues, worklog,
// reviews and groups. Confirmation lives entirely on the frontend (this
// route does exactly what it's asked, no dry-run) since it only ever acts
// on the requesting user's own data.
accountRouter.post('/reset', (req: AuthedRequest, res) => {
  resetUserData(req.userId!);
  res.json({ ok: true });
});
