import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { verificationAgent } from '../agents/verificationAgent.js';
import { handoffAgent } from '../agents/handoffAgent.js';
import { claimService } from '../services/claimService.js';
import { itemService } from '../services/itemService.js';
import { sanitizeItemPublic } from '../utils/sanitize.js';
import {
  OBJECT_ID_REGEX,
  VERIFICATION,
  VALIDATION
} from '../config/constants.js';

const emptyToUndefined = (val) =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

/**
 * Schema for initiating a claim verification session.
 */
export const initiateClaimSchema = z.object({
  body: z.object({
    foundItemId: z.string().regex(OBJECT_ID_REGEX, 'Valid foundItemId is required'),
    lostReportText: z.string().trim().min(VALIDATION.DESCRIPTION_MIN, 'Lost report description is required').max(VALIDATION.CLAIM_TEXT_MAX)
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

/**
 * Schema for submitting claim answers.
 */
export const submitClaimSchema = z.object({
  body: z.object({
    answers: z
      .array(
        z.object({
          questionId: z.string().min(1),
          answerText: z.string().trim().min(1, 'Answer text cannot be empty').max(VALIDATION.ANSWER_TEXT_MAX)
        })
      )
      .min(1)
  }),
  query: z.object({}).optional(),
  params: z.object({
    claimId: z.string().regex(OBJECT_ID_REGEX, 'Invalid claim ID format')
  })
});

/**
 * Schema for redeeming a handoff token or pickup code.
 */
export const redeemTokenSchema = z.object({
  body: z
    .object({
      token: z.preprocess(
        emptyToUndefined,
        z.string().trim().min(10, 'Pickup QR token is invalid').optional()
      ),
      code: z.preprocess(
        (val) => {
          const cleaned = emptyToUndefined(val);
          return typeof cleaned === 'string'
            ? cleaned.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
            : cleaned;
        },
        z
          .string()
          .regex(/^[A-Z0-9]{6}$/, 'Pickup code must be 6 letters or numbers')
          .optional()
      )
    })
    .refine((val) => Boolean(val.token || val.code), {
      message: 'Please scan a pickup QR code or enter your 6-character code'
    }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

/**
 * POST /api/claims/initiate - Start ownership verification for a found item.
 * Generates questions via Agent 4, stores expected vectors server-side only.
 * @param {Request} req - Express request with validated body
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const initiateClaim = async (req, res, next) => {
  try {
    const { foundItemId, lostReportText } = req.body;
    const claimerId = req.user.id;

    // Fetch found item WITH hiddenFeatures strictly server-side
    const foundItem = await itemService.getFoundItemWithHidden(foundItemId);
    if (!foundItem || foundItem.type !== 'FOUND') {
      return res.status(404).json({
        success: false,
        error: { code: 'FOUND_ITEM_NOT_FOUND', message: 'Found item not found' }
      });
    }

    if (foundItem.status === 'RESOLVED') {
      return res.status(409).json({
        success: false,
        error: { code: 'ITEM_ALREADY_RESOLVED', message: 'This item has already been claimed and returned' }
      });
    }

    const existingLock = await claimService.findActiveLock(foundItemId, claimerId);
    if (existingLock) {
      return res.status(423).json({
        success: false,
        error: {
          code: 'CLAIM_LOCKED',
          message: 'Maximum verification attempts exceeded. Claim locked for 15 minutes.',
          details: { lockedUntil: existingLock.lockedUntil }
        }
      });
    }

    const hiddenFeatures = foundItem.visualData?.hiddenFeatures || [];
    if (hiddenFeatures.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_VERIFICATION_FEATURES', message: 'Item lacks hidden verification attributes' }
      });
    }

    const generated = await verificationAgent.generateQuestions(
      {
        colors: foundItem.visualData?.colors || [],
        brand: foundItem.visualData?.brand || '',
        category: foundItem.category,
        ocrText: foundItem.visualData?.ocrText || [],
        publicDescription: foundItem.publicDescription,
        hiddenFeatures
      },
      lostReportText
    );

    const claim = await claimService.createClaim({
      itemId: foundItem._id,
      claimerId,
      questions: generated.questions,
      expectedVectors: generated.expectedVectors
    });

    // Return ONLY questions; expectedVectors never leave the server
    return res.status(201).json({
      success: true,
      data: {
        claimId: claim._id,
        itemId: claim.itemId,
        status: claim.status,
        attemptsRemaining: VERIFICATION.MAX_CLAIM_ATTEMPTS,
        questions: claim.questions
      }
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/claims/:claimId/submit - Submit answers to verification questions.
 * Evaluates via Agent 5, issues JWT QR token on pass (>= 50%).
 * @param {Request} req - Express request with validated body and params
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const submitClaimAnswers = async (req, res, next) => {
  try {
    const { claimId } = req.params;
    const { answers } = req.body;

    const claim = await claimService.getClaimWithExpected(claimId);
    if (!claim) {
      return res.status(404).json({
        success: false,
        error: { code: 'CLAIM_NOT_FOUND', message: 'Claim verification session not found' }
      });
    }

    if (claim.claimerId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'You are not authorized to submit answers for this claim' }
      });
    }

    const lockInfo = claimService.checkClaimLock(claim);
    if (lockInfo) {
      return res.status(423).json({
        success: false,
        error: {
          code: 'CLAIM_LOCKED',
          message: 'This claim is locked for 15 minutes due to failed attempts.',
          details: { lockedUntil: lockInfo.lockedUntil }
        }
      });
    }

    if (claimService.isClaimPassed(claim)) {
      return res.status(409).json({
        success: false,
        error: { code: 'CLAIM_ALREADY_PASSED', message: 'This claim has already passed verification' }
      });
    }

    const evaluation = await handoffAgent.evaluate(answers, claim.expectedVectors, {
      claimId: claim._id.toString(),
      itemId: claim.itemId.toString(),
      claimerId: claim.claimerId.toString()
    });

    const updatedClaim = await claimService.updateClaimAfterEvaluation(claim, evaluation);

    if (evaluation.passed) {
      await claimService.setItemVerificationInProgress(claim.itemId);

      return res.status(200).json({
        success: true,
        data: {
          claimId: updatedClaim._id,
          passed: true,
          score: evaluation.score,
          perQuestion: evaluation.perQuestion,
          qrToken: evaluation.token,
          qrCodeDataUrl: evaluation.qrCodeDataUrl,
          handoffCode: evaluation.handoffCode,
          expiresAt: evaluation.expiresAt
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        claimId: updatedClaim._id,
        passed: false,
        score: evaluation.score,
        perQuestion: evaluation.perQuestion,
        status: updatedClaim.status,
        attemptsRemaining: Math.max(0, VERIFICATION.MAX_CLAIM_ATTEMPTS - updatedClaim.attempts),
        lockedUntil: updatedClaim.lockedUntil
      }
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/claims/redeem - Redeem a single-use handoff token or pickup code.
 * Marks claim used, sets item RESOLVED. Token/code can only be used once.
 * @param {Request} req - Express request with validated body
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const redeemHandoffToken = async (req, res, next) => {
  try {
    const { token, code } = req.body;
    let claim = null;

    if (token) {
      let decoded;
      try {
        decoded = jwt.verify(token, env.JWT_SECRET);
      } catch {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_HANDOFF_TOKEN', message: 'Handoff QR token is invalid or expired' }
        });
      }

      if (decoded.purpose !== 'CLAIM_HANDOFF' || !decoded.jti) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_HANDOFF_TOKEN', message: 'Token is not a valid claim handoff token' }
        });
      }

      claim = await claimService.findClaimByJti(decoded.jti);
    } else if (code) {
      claim = await claimService.findClaimByCode(code);
      if (claim && claimService.isCodeExpired(claim)) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_HANDOFF_TOKEN', message: 'This 6-character pickup code has expired' }
        });
      }
    }

    if (!claim || claim.status !== 'PASSED') {
      return res.status(404).json({
        success: false,
        error: { code: 'CLAIM_NOT_FOUND', message: 'No valid passed claim matches this QR token or pickup code' }
      });
    }

    if (claimService.isClaimUsed(claim)) {
      return res.status(409).json({
        success: false,
        error: { code: 'TOKEN_ALREADY_USED', message: 'This single-use handoff pass has already been redeemed' }
      });
    }

    await claimService.markClaimRedeemed(claim);
    await claimService.setItemResolved(claim.itemId);

    return res.status(200).json({
      success: true,
      data: {
        redeemed: true,
        claimId: claim._id,
        itemId: claim.itemId,
        usedAt: claim.usedAt
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const claimController = {
  initiateClaimSchema,
  submitClaimSchema,
  redeemTokenSchema,
  initiateClaim,
  submitClaimAnswers,
  redeemHandoffToken
};
