import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Item } from '../models/Item.js';
import { ClaimVerification } from '../models/ClaimVerification.js';
import { verificationAgent } from '../agents/verificationAgent.js';
import { handoffAgent } from '../agents/handoffAgent.js';
import { env } from '../config/env.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const MAX_CLAIM_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export const initiateClaimSchema = z.object({
  body: z.object({
    foundItemId: z.string().regex(objectIdRegex, 'Valid foundItemId is required'),
    lostReportText: z.string().trim().min(5, 'Lost report description is required').max(1000)
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const submitClaimSchema = z.object({
  body: z.object({
    answers: z
      .array(
        z.object({
          questionId: z.string().min(1),
          answerText: z.string().trim().min(1, 'Answer text cannot be empty').max(500)
        })
      )
      .min(1)
  }),
  query: z.object({}).optional(),
  params: z.object({
    claimId: z.string().regex(objectIdRegex, 'Invalid claim ID format')
  })
});

const emptyToUndefined = (val) =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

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

export const initiateClaim = async (req, res, next) => {
  try {
    const { foundItemId, lostReportText } = req.body;
    const claimerId = req.user.id;

    // Fetch found item WITH hiddenFeatures strictly server-side
    const foundItem = await Item.findById(foundItemId).select('+visualData.hiddenFeatures');
    if (!foundItem || foundItem.type !== 'FOUND') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'FOUND_ITEM_NOT_FOUND',
          message: 'Found item not found'
        }
      });
    }

    if (foundItem.status === 'RESOLVED') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'ITEM_ALREADY_RESOLVED',
          message: 'This item has already been claimed and returned'
        }
      });
    }

    const existingLock = await ClaimVerification.findOne({
      itemId: foundItemId,
      claimerId,
      status: 'LOCKED',
      lockedUntil: { $gt: new Date() }
    });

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
        error: {
          code: 'NO_VERIFICATION_FEATURES',
          message: 'Item lacks hidden verification attributes'
        }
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

    const claim = await ClaimVerification.create({
      itemId: foundItem._id,
      claimerId,
      questions: generated.questions,
      expectedVectors: generated.expectedVectors,
      attempts: 0,
      status: 'PENDING'
    });

    // Return ONLY questions; expectedVectors never leave the server
    return res.status(201).json({
      success: true,
      data: {
        claimId: claim._id,
        itemId: claim.itemId,
        status: claim.status,
        attemptsRemaining: MAX_CLAIM_ATTEMPTS,
        questions: claim.questions
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const submitClaimAnswers = async (req, res, next) => {
  try {
    const { claimId } = req.params;
    const { answers } = req.body;

    const claim = await ClaimVerification.findById(claimId).select('+expectedVectors');
    if (!claim) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'CLAIM_NOT_FOUND',
          message: 'Claim verification session not found'
        }
      });
    }

    if (claim.claimerId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to submit answers for this claim'
        }
      });
    }

    if (claim.status === 'LOCKED' && claim.lockedUntil && claim.lockedUntil > new Date()) {
      return res.status(423).json({
        success: false,
        error: {
          code: 'CLAIM_LOCKED',
          message: 'This claim is locked for 15 minutes due to failed attempts.',
          details: { lockedUntil: claim.lockedUntil }
        }
      });
    }

    if (claim.status === 'PASSED') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'CLAIM_ALREADY_PASSED',
          message: 'This claim has already passed verification'
        }
      });
    }

    const evaluation = await handoffAgent.evaluate(answers, claim.expectedVectors, {
      claimId: claim._id.toString(),
      itemId: claim.itemId.toString(),
      claimerId: claim.claimerId.toString()
    });

    claim.attempts += 1;

    if (evaluation.passed) {
      claim.status = 'PASSED';
      claim.tokenJti = evaluation.jti;
      claim.handoffCode = evaluation.handoffCode;
      claim.codeExpiresAt = evaluation.expiresAt ? new Date(evaluation.expiresAt) : null;
      await claim.save();

      await Item.findByIdAndUpdate(claim.itemId, { status: 'VERIFICATION_IN_PROGRESS' });

      return res.status(200).json({
        success: true,
        data: {
          claimId: claim._id,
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

    if (claim.attempts >= MAX_CLAIM_ATTEMPTS) {
      claim.status = 'LOCKED';
      claim.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS);
    } else {
      claim.status = 'FAILED';
    }
    await claim.save();

    return res.status(200).json({
      success: true,
      data: {
        claimId: claim._id,
        passed: false,
        score: evaluation.score,
        perQuestion: evaluation.perQuestion,
        status: claim.status,
        attemptsRemaining: Math.max(0, MAX_CLAIM_ATTEMPTS - claim.attempts),
        lockedUntil: claim.lockedUntil
      }
    });
  } catch (err) {
    return next(err);
  }
};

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
          error: {
            code: 'INVALID_HANDOFF_TOKEN',
            message: 'Handoff QR token is invalid or expired'
          }
        });
      }

      if (decoded.purpose !== 'CLAIM_HANDOFF' || !decoded.jti) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_HANDOFF_TOKEN',
            message: 'Token is not a valid claim handoff token'
          }
        });
      }

      claim = await ClaimVerification.findOne({ tokenJti: decoded.jti });
    } else if (code) {
      claim = await ClaimVerification.findOne({ handoffCode: code }).sort({ createdAt: -1 });
      if (claim && claim.codeExpiresAt && claim.codeExpiresAt < new Date()) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'INVALID_HANDOFF_TOKEN',
            message: 'This 6-character pickup code has expired'
          }
        });
      }
    }

    if (!claim || claim.status !== 'PASSED') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'CLAIM_NOT_FOUND',
          message: 'No valid passed claim matches this QR token or pickup code'
        }
      });
    }

    if (claim.usedAt !== null) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'TOKEN_ALREADY_USED',
          message: 'This single-use handoff pass has already been redeemed'
        }
      });
    }

    claim.usedAt = new Date();
    await claim.save();
    await Item.findByIdAndUpdate(claim.itemId, { status: 'RESOLVED' });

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
