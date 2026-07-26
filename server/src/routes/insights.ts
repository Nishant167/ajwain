import { Router } from 'express';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import { buildBriefing, getProductivityScore } from '../lib/insights.js';

export const insightsRouter = Router();
insightsRouter.use(requireAuth);

insightsRouter.get('/briefing', (req: AuthedRequest, res) => {
  res.json(buildBriefing(req.userId!));
});

insightsRouter.get('/score', (req: AuthedRequest, res) => {
  res.json(getProductivityScore(req.userId!));
});
