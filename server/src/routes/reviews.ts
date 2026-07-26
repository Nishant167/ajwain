import { Router } from 'express';
import { z } from 'zod';
import { Rating, type Grade } from 'ts-fsrs';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import { getIssueRow } from '../lib/domain.js';
import { gradeCard, listReviews, previewIntervals } from '../lib/reviews.js';

export const reviewsRouter = Router();
reviewsRouter.use(requireAuth);

reviewsRouter.get('/', (req: AuthedRequest, res) => {
  res.json(listReviews(req.userId!));
});

reviewsRouter.get('/:issueId/preview', (req: AuthedRequest, res) => {
  const preview = previewIntervals(req.userId!, req.params.issueId);
  if (!preview) return res.status(404).json({ error: 'No review card for that issue.' });
  res.json({ preview });
});

// 1 Again · 2 Hard · 3 Good · 4 Easy — the four FSRS grades.
const gradeInput = z.object({ rating: z.number().int().min(1).max(4) });

reviewsRouter.post('/:issueId/grade', (req: AuthedRequest, res) => {
  const parsed = gradeInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Rating must be 1–4.' });

  // Guard against grading an issue that isn't yours.
  if (!getIssueRow(req.userId!, req.params.issueId)) {
    return res.status(404).json({ error: 'Issue not found.' });
  }

  const result = gradeCard(req.userId!, req.params.issueId, parsed.data.rating as Grade);
  if (!result) return res.status(404).json({ error: 'No review card for that issue.' });

  res.json({ review: result, ratingName: Rating[parsed.data.rating as Grade] });
});
