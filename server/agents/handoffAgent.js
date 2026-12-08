import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env.js';
import { generateStructuredJson, Type } from './geminiClient.js';

export const PASS_THRESHOLD_PERCENT = 50;
const HANDOFF_TTL_MS = 15 * 60 * 1000;
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export const generatePickupCode = () => {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
};

export const ClaimAnswerInputSchema = z.array(
  z.object({
    questionId: z.string().min(1),
    answerText: z.string().trim().default('')
  })
);

export const ExpectedVectorInputSchema = z
  .array(
    z.object({
      questionId: z.string().min(1),
      expectedAnswerKey: z.string().min(1)
    })
  )
  .min(1);

export const ClaimContextSchema = z
  .object({
    claimId: z.string().min(1),
    itemId: z.string().min(1),
    claimerId: z.string().min(1)
  })
  .optional();

export const HandoffEvaluationOutputSchema = z.object({
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  perQuestion: z.array(
    z.object({
      questionId: z.string().min(1),
      score: z.number().min(0).max(100),
      rationale: z.string()
    })
  ),
  jti: z.string().optional(),
  token: z.string().optional(),
  qrCodeDataUrl: z.string().optional(),
  handoffCode: z.string().optional(),
  expiresAt: z.string().optional()
});

const handoffResponseSchema = {
  type: Type.OBJECT,
  properties: {
    evaluations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionId: { type: Type.STRING },
          score: {
            type: Type.NUMBER,
            description: 'Semantic similarity score from 0 to 100 for this answer'
          },
          rationale: {
            type: Type.STRING,
            description: 'Brief explanation of why the answer matches or misses the expected key'
          }
        },
        required: ['questionId', 'score', 'rationale']
      }
    }
  },
  required: ['evaluations']
};

/**
 * Signs a short-lived single-use JWT with a unique jti, generates a 6-char pickup code,
 * and renders the JWT as a QR code data URL.
 * @param {{ claimId: string, itemId: string, claimerId: string }} context
 * @returns {Promise<{ jti: string, token: string, qrCodeDataUrl: string, handoffCode: string, expiresAt: string }>}
 */
export const issueHandoffToken = async ({ claimId, itemId, claimerId }) => {
  const jti = crypto.randomUUID();
  const handoffCode = generatePickupCode();
  const expiresAt = new Date(Date.now() + HANDOFF_TTL_MS).toISOString();

  const token = jwt.sign(
    {
      purpose: 'CLAIM_HANDOFF',
      jti,
      handoffCode,
      claimId,
      itemId,
      claimerId
    },
    env.JWT_SECRET,
    { expiresIn: '15m' }
  );

  const qrCodeDataUrl = await QRCode.toDataURL(token);
  return { jti, token, qrCodeDataUrl, handoffCode, expiresAt };
};

/**
 * Handoff Agent: Semantically evaluates claimer answers against expected server-side vectors.
 * Passes strictly when overall average score >= 50%.
 * If passed and claimContext is provided, issues a single-use JWT + 6-char pickup code + QR code data URL.
 * @param {Array<{questionId: string, answerText: string}>} answers
 * @param {Array<{questionId: string, expectedAnswerKey: string}>} expectedVectors
 * @param {{claimId: string, itemId: string, claimerId: string}} [claimContext]
 * @returns {Promise<z.infer<typeof HandoffEvaluationOutputSchema>>}
 */
export const evaluate = async (answers, expectedVectors, claimContext) => {
  const validAnswers = ClaimAnswerInputSchema.parse(answers);
  const validExpected = ExpectedVectorInputSchema.parse(expectedVectors);
  const validContext = ClaimContextSchema.parse(claimContext);

  const answerMap = new Map(validAnswers.map((a) => [a.questionId, a.answerText]));
  const pairs = validExpected.map((ev) => ({
    questionId: ev.questionId,
    expectedAnswerKey: ev.expectedAnswerKey,
    claimerAnswer: answerMap.get(ev.questionId) || ''
  }));

  const prompt = [
    'Evaluate the claimer answers semantically against each expectedAnswerKey.',
    'IMPORTANT: The user may write in simple/broken English, short 1-3 word phrases, phonetic spelling, or informal synonyms (e.g. "belt" for "strap", "ring" for "band", "cover" for "case"). Judge ONLY on core meaning, never grammar.',
    'Grading scale (0 to 100):',
    '- 90-100: Core detail/meaning matches (ignore typos, broken English, or short phrasing).',
    '- 60-85: Identifies the right feature/part/accessory even if one secondary detail is slightly off or omitted.',
    '- 40-59: Partial keyword or concept overlap.',
    '- 0-20: Completely wrong, contradictory (e.g. "no damage" when damage exists), or empty.',
    `PAIRS: ${JSON.stringify(pairs)}`
  ].join('\n');

  const rawResult = await generateStructuredJson({
    contents: prompt,
    responseSchema: handoffResponseSchema,
    systemInstruction:
      'You are a fair lost-and-found claim verification grader. Award partial credit when the core feature matches despite minor typos or imperfect memory.'
  });

  const evalMap = new Map(
    (Array.isArray(rawResult?.evaluations) ? rawResult.evaluations : []).map((e) => [
      e.questionId,
      e
    ])
  );

  const perQuestion = validExpected.map((ev) => {
    const matched = evalMap.get(ev.questionId);
    const rawScore = typeof matched?.score === 'number' ? matched.score : 0;
    const boundedScore = Math.max(0, Math.min(100, rawScore));
    return {
      questionId: ev.questionId,
      score: Number(boundedScore.toFixed(2)),
      rationale: matched?.rationale || 'No evaluation provided'
    };
  });

  const averageScore =
    perQuestion.reduce((sum, item) => sum + item.score, 0) / perQuestion.length;
  const score = Number(averageScore.toFixed(2));
  const passed = score >= PASS_THRESHOLD_PERCENT;

  let handoffArtifacts = {};
  if (passed && validContext) {
    handoffArtifacts = await issueHandoffToken(validContext);
  }

  return HandoffEvaluationOutputSchema.parse({
    score,
    passed,
    perQuestion,
    ...handoffArtifacts
  });
};

export const handoffAgent = {
  evaluate,
  issueHandoffToken,
  generatePickupCode,
  PASS_THRESHOLD_PERCENT
};
