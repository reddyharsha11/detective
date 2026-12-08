import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  initiateClaim,
  submitClaimAnswers,
  redeemHandoffToken,
  initiateClaimSchema,
  submitClaimSchema,
  redeemTokenSchema
} from '../controllers/claimController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { validateRequest } from '../middleware/zodValidation.js';

const router = express.Router();

// Stricter rate limiter specifically protecting claim & verification routes
export const claimLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many claim verification requests. Please wait before trying again.'
    }
  }
});

router.use(claimLimiter);

router.post('/initiate', authenticateJWT, validateRequest(initiateClaimSchema), initiateClaim);
router.post('/:claimId/submit', authenticateJWT, validateRequest(submitClaimSchema), submitClaimAnswers);
router.post('/redeem', authenticateJWT, validateRequest(redeemTokenSchema), redeemHandoffToken);

export default router;
