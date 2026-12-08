import { z } from 'zod';
import { generateStructuredJson, Type } from './geminiClient.js';

export const ITEM_CATEGORIES = [
  'ELECTRONICS',
  'CARDS_KEYS',
  'BAGS_WALLETS',
  'CLOTHING',
  'BOOKS',
  'OTHERS'
];

export const VisionImageInputSchema = z
  .object({
    buffer: z.instanceof(Buffer).optional(),
    base64: z.string().min(1).optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'])
  })
  .refine((val) => Boolean(val.buffer || val.base64), {
    message: 'Either image buffer or base64 string must be provided'
  });

export const VisionOutputSchema = z.object({
  colors: z.array(z.string().trim().min(1)).default([]),
  brand: z.string().trim().default(''),
  category: z.enum(ITEM_CATEGORIES),
  ocrText: z.array(z.string().trim().min(1)).default([]),
  publicDescription: z.string().trim().min(5),
  hiddenFeatures: z.array(z.string().trim().min(1)).min(1)
});

const visionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    colors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Primary and secondary colors visible on the item'
    },
    brand: {
      type: Type.STRING,
      description: 'Visible brand or manufacturer name, or empty string if unknown'
    },
    category: {
      type: Type.STRING,
      enum: ITEM_CATEGORIES,
      description: 'Best matching campus lost-and-found category'
    },
    ocrText: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Visible text, labels, or serial fragments read from the item'
    },
    publicDescription: {
      type: Type.STRING,
      description:
        'Neutral public description of the item for a lost-and-found feed. MUST NOT mention unique identifying marks, stickers, scratches, engravings, or serial numbers.'
    },
    hiddenFeatures: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Specific identifying details visible in the photo (stickers, scratches, engravings, wear patterns, serial fragments) deliberately omitted from publicDescription'
    }
  },
  required: ['colors', 'brand', 'category', 'ocrText', 'publicDescription', 'hiddenFeatures']
};

/**
 * Vision Agent: Extracts structured public attributes and secret verification features from a found item photo.
 * @param {object} image
 * @param {Buffer} [image.buffer] - Raw image buffer from multer
 * @param {string} [image.base64] - Base64-encoded image payload
 * @param {'image/jpeg'|'image/png'|'image/webp'} image.mimeType - Validated image MIME type
 * @returns {Promise<z.infer<typeof VisionOutputSchema>>}
 */
export const extract = async (image) => {
  const validImage = VisionImageInputSchema.parse(image);
  const base64Data = validImage.base64 || validImage.buffer.toString('base64');

  const prompt = [
    'Analyze this photograph of a FOUND campus item using VERY SIMPLE, everyday English words.',
    '1. Identify its colors (simple names like black, blue, green, red, silver), brand (or empty string), category, and any readable text.',
    '2. Write a short, plain publicDescription (1 simple sentence) describing the general item without fancy words.',
    '3. Extract hiddenFeatures in simple everyday words (e.g., "red ring below cap", "black carrying strap", "crack on bottom corner") and DELIBERATELY OMIT those hiddenFeatures from publicDescription.'
  ].join('\n');

  const rawResult = await generateStructuredJson({
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: validImage.mimeType
            }
          },
          { text: prompt }
        ]
      }
    ],
    responseSchema: visionResponseSchema,
    systemInstruction:
      'You are an investigative lost-and-found vision analyst. Never include hiddenFeatures inside publicDescription.'
  });

  return VisionOutputSchema.parse(rawResult);
};

export const visionAgent = {
  extract
};
