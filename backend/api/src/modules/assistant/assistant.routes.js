import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { assistantChatInputSchema } from '@cinema/shared';
import { HttpError } from '@cinema/shared/server/http';
import { validate } from '../../middlewares/validate.js';
import { createAssistantService } from './assistant.service.js';

export function createAssistantRouter({
  assistantRepo,
  geminiClient = null,
  logger = null,
  assistantRateLimitMax = 20,
}) {
  const router = Router();
  const service = createAssistantService({ assistantRepo, geminiClient, logger });

  const chatLimiter = rateLimit({
    windowMs: 60_000,
    limit: assistantRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, 'Bạn đang hỏi trợ lý quá nhanh. Vui lòng thử lại sau ít phút');
    },
  });

  router.post(
    '/chat',
    chatLimiter,
    validate({ body: assistantChatInputSchema }),
    async (req, res, next) => {
      try {
        const data = await service.chat(req.validated.body);
        return res.status(200).json({ data });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}
