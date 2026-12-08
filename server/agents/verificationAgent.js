import { z } from 'zod';
import { generateStructuredJson, Type } from './geminiClient.js';

export const FoundVisualInputSchema = z.object({
  colors: z.array(z.string()).default([]),
  brand: z.string().default(''),
  category: z.string().default('OTHERS'),
  ocrText: z.array(z.string()).default([]),
  publicDescription: z.string().default(''),
  hiddenFeatures: z.array(z.string().min(1)).min(1)
});

export const VerificationOutputSchema = z.object({
  questions: z
    .array(
      z.object({
        questionId: z.string().min(1),
        questionText: z.string().min(5)
      })
    )
    .min(2)
    .max(3),
  expectedVectors: z
    .array(
      z.object({
        questionId: z.string().min(1),
        expectedAnswerKey: z.string().min(1)
      })
    )
    .min(2)
    .max(3)
});

const verificationResponseSchema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      minItems: 2,
      maxItems: 3,
      items: {
        type: Type.OBJECT,
        properties: {
          questionId: { type: Type.STRING },
          questionText: {
            type: Type.STRING,
            description:
              'Open-ended, non-leading question asking about a hidden feature NOT mentioned in the lost report'
          },
          expectedAnswerKey: {
            type: Type.STRING,
            description:
              'Server-side expected answer derived from hiddenFeatures/OCR for verification'
          }
        },
        required: ['questionId', 'questionText', 'expectedAnswerKey']
      }
    }
  },
  required: ['items']
};

const NEUTRAL_STRUCTURAL_WORDS = new Set([
  'back', 'front', 'side', 'sides', 'cover', 'case', 'screen', 'inside', 'outside',
  'bottom', 'top', 'corner', 'corners', 'edge', 'edges', 'surface', 'mark', 'marks',
  'detail', 'details', 'item', 'area', 'section', 'part', 'label', 'text', 'near',
  'with', 'from', 'that', 'this', 'have', 'there', 'what', 'which', 'around', 'lower',
  'upper', 'left', 'right', 'center', 'small', 'large', 'inner', 'outer', 'underside',
  'lid', 'strap', 'zipper', 'pocket', 'headband', 'earpad', 'earpads', 'casing',
  'serial', 'number', 'ending', 'condition', 'physical', 'custom', 'underneath',
  'attached', 'connected', 'located', 'placed', 'printed', 'written', 'visible',
  'present', 'wrapped', 'mounted', 'fastened', 'along', 'cable', 'cord', 'plug',
  'charger', 'adapter', 'brick', 'connector', 'exterior', 'interior', 'body', 'base'
]);

const LEADING_YES_NO_REGEX = /^(is|are|was|were|do|does|did|has|have|had|can|could|will|would)\b/i;

/**
 * Ensures generated verification questions are open-ended and never reveal hiddenFeatures.
 * @param {Array<{questionId: string, questionText: string}>} questions
 * @param {string[]} hiddenFeatures
 * @param {string} publicDescription
 */
export const assertNonRevealingQuestions = (questions, hiddenFeatures, publicDescription = '') => {
  const publicLower = publicDescription.toLowerCase();

  for (const q of questions) {
    const qLower = q.questionText.toLowerCase().trim();
    const qTokens = new Set(qLower.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean));

    if (LEADING_YES_NO_REGEX.test(qLower)) {
      const err = new Error(`Verification question must be open-ended, not yes/no: "${q.questionText}"`);
      err.code = 'LEADING_QUESTION_DETECTED';
      throw err;
    }

    for (const feature of hiddenFeatures) {
      const featureLower = feature.toLowerCase().trim();
      if (featureLower.length >= 3 && qLower.includes(featureLower)) {
        const err = new Error('Verification question revealed a hidden feature phrase');
        err.code = 'HIDDEN_FEATURE_LEAK';
        throw err;
      }

      const distinctiveTokens = featureLower
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((tok) => {
          if (!tok) return false;
          if (/\d/.test(tok) && tok.length >= 2) return true; // serial/number fragments
          if (tok.length < 4) return false;
          if (NEUTRAL_STRUCTURAL_WORDS.has(tok)) return false;
          if (publicLower.includes(tok)) return false;
          return true;
        });

      for (const token of distinctiveTokens) {
        if (qTokens.has(token) || (/\d/.test(token) && qLower.includes(token))) {
          const err = new Error(`Verification question leaked distinctive hidden token: "${token}"`);
          err.code = 'HIDDEN_FEATURE_LEAK';
          throw err;
        }
      }
    }
  }
};

/**
 * Verification Agent: Generates 2-3 open-ended, non-leading verification questions about
 * hidden features NOT mentioned in the lost report, keeping expected answers server-side.
 * @param {object} foundVisualJson - Found item's visualData + publicDescription
 * @param {string} lostReportText - Text from the claimer's lost report
 * @returns {Promise<z.infer<typeof VerificationOutputSchema>>}
 */
export const generateQuestions = async (foundVisualJson, lostReportText) => {
  const validVisual = FoundVisualInputSchema.parse(foundVisualJson);
  const validLostText = z.string().trim().min(1).parse(lostReportText);

  const prompt = [
    'Generate 2 to 3 ownership verification questions for a campus lost-and-found claim.',
    'LANGUAGE STYLE:',
    '- Write in VERY SIMPLE, short, everyday English (Grade 5 reading level). The user may not speak fluent English.',
    '- NEVER use complex words like "blemishes", "imperfections", "exterior", "distinctive", "portion", "container", or "hue".',
    '- Good examples: "What strap or handle is on it, and what color is it?", "What marks, stickers, or colored rings are near the top?", "What letters or numbers are written on the back?"',
    'STRICT RULES:',
    '- You MUST return AT LEAST 2 and AT MOST 3 questions in the items array.',
    '- Ask ONLY about hiddenFeatures, OCR details, or secondary visual attributes NOT mentioned in LOST REPORT TEXT.',
    '- Questions MUST be open-ended and non-leading. Start with "What...", "Describe...", "Which...", or "Where...". Never start with Is/Are/Do/Does/Did/Can/Has/Have.',
    '- NEVER reveal or hint at the answer, specific sticker names, serial digits, colors, or engraving text inside questionText.',
    '- Provide concise, plain-English expectedAnswerKey values for server-side grading.',
    '',
    `FOUND ITEM VISUAL JSON: ${JSON.stringify(validVisual)}`,
    `LOST REPORT TEXT: ${validLostText}`
  ].join('\n');

  let rawResult = await generateStructuredJson({
    contents: prompt,
    responseSchema: verificationResponseSchema,
    systemInstruction:
      'You are a strict lost-and-found verification officer. Always return 2 to 3 open-ended questions that never leak hidden features.'
  });

  let items = (Array.isArray(rawResult?.items) ? rawResult.items : []).slice(0, 3);

  if (items.length < 2) {
    rawResult = await generateStructuredJson({
      contents: `${prompt}\n\nIMPORTANT: Your previous response had fewer than 2 questions. Return at least 2 distinct open-ended questions.`,
      responseSchema: verificationResponseSchema,
      systemInstruction:
        'You are a strict lost-and-found verification officer. You must return 2 or 3 questions.'
    });
    items = (Array.isArray(rawResult?.items) ? rawResult.items : []).slice(0, 3);
  }

  if (items.length === 1) {
    const lostLower = validLostText.toLowerCase();
    const unmentionedColors = validVisual.colors.filter(
      (c) => c && !lostLower.includes(c.toLowerCase())
    );
    if (unmentionedColors.length > 0) {
      items.push({
        questionId: 'q2',
        questionText: 'What secondary color or trim accent appears on the item?',
        expectedAnswerKey: unmentionedColors.join(', ')
      });
    } else if (validVisual.ocrText.length > 0) {
      items.push({
        questionId: 'q2',
        questionText: 'What printed label, text, or model marking appears on the item?',
        expectedAnswerKey: validVisual.ocrText.join(', ')
      });
    } else {
      items.push({
        questionId: 'q2',
        questionText: 'Describe the overall surface finish and physical condition of the item.',
        expectedAnswerKey: validVisual.publicDescription || validVisual.hiddenFeatures[0]
      });
    }
  }
  const questions = items.map((item, idx) => ({
    questionId: item.questionId || `q${idx + 1}`,
    questionText: item.questionText
  }));
  const expectedVectors = items.map((item, idx) => ({
    questionId: item.questionId || `q${idx + 1}`,
    expectedAnswerKey: item.expectedAnswerKey
  }));

  const validated = VerificationOutputSchema.parse({ questions, expectedVectors });
  assertNonRevealingQuestions(
    validated.questions,
    validVisual.hiddenFeatures,
    validVisual.publicDescription
  );

  return validated;
};

export const verificationAgent = {
  generateQuestions,
  assertNonRevealingQuestions
};
