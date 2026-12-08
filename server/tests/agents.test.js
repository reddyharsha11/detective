import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

// Mock @google/genai before importing agents
const mockGenerateContent = jest.fn();

jest.unstable_mockModule('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent
    }
  })),
  Type: {
    OBJECT: 'OBJECT',
    ARRAY: 'ARRAY',
    STRING: 'STRING',
    NUMBER: 'NUMBER'
  }
}));

const { visionAgent } = await import('../agents/visionAgent.js');
const { spatiotemporalAgent } = await import('../agents/spatiotemporalAgent.js');
const { matchmakerAgent } = await import('../agents/matchmakerAgent.js');
const { verificationAgent } = await import('../agents/verificationAgent.js');
const { handoffAgent } = await import('../agents/handoffAgent.js');
const { Item } = await import('../models/Item.js');
const { env } = await import('../config/env.js');

describe('Lost & Found Detective - AI Agents Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. visionAgent.extract', () => {
    it('extracts structured visual attributes and hiddenFeatures from image using GEMINI_MODEL', async () => {
      const mockVisionPayload = {
        colors: ['black', 'silver'],
        brand: 'Apple',
        category: 'ELECTRONICS',
        ocrText: ['MacBook Pro', 'A2338'],
        publicDescription: 'Black and silver Apple laptop found in the study area.',
        hiddenFeatures: ['Holographic NASA sticker on bottom-right corner', 'Deep scratch near USB-C port']
      };

      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify(mockVisionPayload)
      });

      const result = await visionAgent.extract({
        buffer: Buffer.from('fake-image-bytes'),
        mimeType: 'image/jpeg'
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      const callArg = mockGenerateContent.mock.calls[0][0];
      expect(callArg.model).toBe(env.GEMINI_MODEL);
      expect(callArg.config.responseMimeType).toBe('application/json');
      expect(callArg.config.responseSchema).toBeDefined();

      expect(result).toEqual(mockVisionPayload);
      expect(Array.isArray(result.colors)).toBe(true);
      expect(Array.isArray(result.ocrText)).toBe(true);
      expect(Array.isArray(result.hiddenFeatures)).toBe(true);
      expect(result.hiddenFeatures.length).toBeGreaterThan(0);
    });

    it('rejects unsupported MIME types via Zod validation', async () => {
      await expect(
        visionAgent.extract({
          buffer: Buffer.from('fake'),
          mimeType: 'application/pdf'
        })
      ).rejects.toThrow();
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });
  });

  describe('2. spatiotemporalAgent.findCandidates', () => {
    it('runs a $geoNear aggregation with configured radiusMeters, windowDays, and strips hiddenFeatures', async () => {
      const fakeCandidates = [
        {
          _id: '65f1a2b3c4d5e6f7a8b9c0d1',
          type: 'FOUND',
          title: 'Found Laptop',
          publicDescription: 'Silver laptop near library desk',
          category: 'ELECTRONICS',
          visualData: { colors: ['silver'], brand: 'Apple', ocrText: [] },
          location: { type: 'Point', coordinates: [-122.2585, 37.8719], zoneName: 'Main Library' },
          eventTime: new Date('2026-12-07T10:00:00Z'),
          status: 'OPEN',
          distanceMeters: 42
        }
      ];

      const aggregateSpy = jest.spyOn(Item, 'aggregate').mockResolvedValueOnce(fakeCandidates);

      const lostReport = {
        location: { coordinates: [-122.258, 37.872], zoneName: 'Main Library' },
        eventTime: '2026-12-08T10:00:00Z'
      };

      const results = await spatiotemporalAgent.findCandidates(lostReport, {
        radiusMeters: 300,
        windowDays: 5
      });

      expect(aggregateSpy).toHaveBeenCalledTimes(1);
      const pipeline = aggregateSpy.mock.calls[0][0];

      expect(pipeline[0].$geoNear).toBeDefined();
      expect(pipeline[0].$geoNear.maxDistance).toBe(300);
      expect(pipeline[0].$geoNear.spherical).toBe(true);
      expect(pipeline[0].$geoNear.query.type).toBe('FOUND');
      expect(pipeline[0].$geoNear.query.status).toBe('OPEN');

      const expectedMin = new Date('2026-12-03T10:00:00Z').getTime();
      const expectedMax = new Date('2026-12-13T10:00:00Z').getTime();
      expect(pipeline[0].$geoNear.query.eventTime.$gte.getTime()).toBe(expectedMin);
      expect(pipeline[0].$geoNear.query.eventTime.$lte.getTime()).toBe(expectedMax);

      expect(pipeline[1].$project['visualData.hiddenFeatures']).toBe(0);
      expect(results).toHaveLength(1);
      expect(results[0].visualData.hiddenFeatures).toBeUndefined();

      aggregateSpy.mockRestore();
    });
  });

  describe('3. matchmakerAgent.score & rank', () => {
    const lostItem = {
      title: 'Lost Black HydroFlask Bottle',
      publicDescription: 'Matte black water bottle left in Science Hall',
      category: 'OTHERS',
      visualData: {
        colors: ['black'],
        brand: 'HydroFlask',
        ocrText: ['HYDRO']
      },
      location: {
        coordinates: [-122.259, 37.872],
        zoneName: 'Science Hall'
      }
    };

    const exactFoundItem = {
      _id: 'cand-1',
      title: 'Black HydroFlask Bottle',
      publicDescription: 'Black insulated HydroFlask water bottle found in Science Hall',
      category: 'OTHERS',
      visualData: {
        colors: ['black'],
        brand: 'HydroFlask',
        ocrText: ['HYDRO']
      },
      location: {
        coordinates: [-122.259, 37.872],
        zoneName: 'Science Hall'
      },
      distanceMeters: 10
    };

    const weakFoundItem = {
      _id: 'cand-2',
      title: 'Red Umbrella',
      publicDescription: 'Red folding umbrella found near gym',
      category: 'CLOTHING',
      visualData: {
        colors: ['red'],
        brand: 'Totes',
        ocrText: []
      },
      location: {
        coordinates: [-122.27, 37.88],
        zoneName: 'Recreation Center'
      },
      distanceMeters: 950
    };

    it('computes deterministic weighted total = 0.4*visual + 0.4*textOcr + 0.2*categoryZone', async () => {
      const result = await matchmakerAgent.score(lostItem, exactFoundItem);

      expect(result.breakdown.visualAttributeSimilarity).toBe(1);
      expect(result.breakdown.categoryZoneOverlap).toBe(1);
      expect(result.breakdown.textOcrMatch).toBeGreaterThan(0.7);
      expect(result.breakdown.textOcrMatch).toBeLessThanOrEqual(1);

      const expectedTotal = Number(
        (
          0.4 * result.breakdown.visualAttributeSimilarity +
          0.4 * result.breakdown.textOcrMatch +
          0.2 * result.breakdown.categoryZoneOverlap
        ).toFixed(4)
      );
      expect(result.total).toBe(expectedTotal);
      expect(result.total).toBeGreaterThanOrEqual(0.85);
    });

    it('filters candidates below MIN_MATCH_THRESHOLD and sorts descending', async () => {
      const partialFoundItem = {
        ...exactFoundItem,
        _id: 'cand-3',
        visualData: { colors: ['black', 'blue'], brand: 'HydroFlask', ocrText: [] }
      };

      const ranked = await matchmakerAgent.rank(
        lostItem,
        [weakFoundItem, partialFoundItem, exactFoundItem],
        0.6
      );

      expect(ranked.length).toBe(2);
      expect(ranked[0].item._id).toBe('cand-1');
      expect(ranked[1].item._id).toBe('cand-3');
      expect(ranked[0].score.total).toBeGreaterThanOrEqual(ranked[1].score.total);
    });
  });

  describe('4. verificationAgent.generateQuestions', () => {
    const foundVisualJson = {
      colors: ['silver', 'black'],
      brand: 'Apple',
      category: 'ELECTRONICS',
      ocrText: ['A2338', 'SN-8842'],
      publicDescription: 'Silver laptop found in library',
      hiddenFeatures: ['Spider-Man sticker on lid', 'Serial ending in 8842']
    };

    it('generates 2-3 open-ended questions without revealing hiddenFeatures', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          items: [
            {
              questionId: 'q1',
              questionText: 'Describe any artwork or decals placed on the outer lid.',
              expectedAnswerKey: 'Spider-Man sticker on the lid'
            },
            {
              questionId: 'q2',
              questionText: 'What are the last four characters of the serial label on the underside?',
              expectedAnswerKey: '8842'
            }
          ]
        })
      });

      const result = await verificationAgent.generateQuestions(
        foundVisualJson,
        'Lost my silver Apple laptop in the library yesterday.'
      );

      expect(result.questions).toHaveLength(2);
      expect(result.expectedVectors).toHaveLength(2);
      expect(result.questions[0].expectedAnswerKey).toBeUndefined();

      for (const q of result.questions) {
        const lower = q.questionText.toLowerCase();
        expect(lower).not.toContain('spider-man');
        expect(lower).not.toContain('sticker');
        expect(lower).not.toContain('8842');
      }
    });

    it('rejects questions that leak hiddenFeatures or ask leading yes/no questions', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          items: [
            {
              questionId: 'q1',
              questionText: 'Is there a Spider-Man sticker on the lid?',
              expectedAnswerKey: 'Yes'
            },
            {
              questionId: 'q2',
              questionText: 'Describe any marks on the bottom casing.',
              expectedAnswerKey: 'Serial 8842'
            }
          ]
        })
      });

      await expect(
        verificationAgent.generateQuestions(
          foundVisualJson,
          'Lost my silver Apple laptop in the library.'
        )
      ).rejects.toThrow();
    });
  });

  describe('5. handoffAgent.evaluate', () => {
    const expectedVectors = [
      { questionId: 'q1', expectedAnswerKey: 'Spider-Man sticker on the lid' },
      { questionId: 'q2', expectedAnswerKey: '8842' }
    ];

    it('fails when overall semantic score is just below the 50% threshold (49.5%)', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          evaluations: [
            { questionId: 'q1', score: 50, rationale: 'Partial sticker description' },
            { questionId: 'q2', score: 49, rationale: 'Partial serial match' }
          ]
        })
      });

      const result = await handoffAgent.evaluate(
        [
          { questionId: 'q1', answerText: 'A sticker on the top' },
          { questionId: 'q2', answerText: 'Ends with 8' }
        ],
        expectedVectors,
        { claimId: 'claim-1', itemId: 'item-1', claimerId: 'user-1' }
      );

      expect(result.score).toBe(49.5);
      expect(result.passed).toBe(false);
      expect(result.token).toBeUndefined();
      expect(result.qrCodeDataUrl).toBeUndefined();
    });

    it('passes at exactly the 50% threshold and issues single-use JWT with jti + QR data URL', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          evaluations: [
            { questionId: 'q1', score: 50, rationale: 'Partial match' },
            { questionId: 'q2', score: 50, rationale: 'Partial match' }
          ]
        })
      });

      const result = await handoffAgent.evaluate(
        [
          { questionId: 'q1', answerText: 'Spider-Man sticker on the outer lid' },
          { questionId: 'q2', answerText: '8842' }
        ],
        expectedVectors,
        { claimId: 'claim-1', itemId: 'item-1', claimerId: 'user-1' }
      );

      expect(result.score).toBe(50);
      expect(result.passed).toBe(true);
      expect(result.jti).toBeTruthy();
      expect(result.token).toBeTruthy();
      expect(result.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);

      const decoded = jwt.verify(result.token, env.JWT_SECRET);
      expect(decoded.jti).toBe(result.jti);
      expect(decoded.purpose).toBe('CLAIM_HANDOFF');
      expect(decoded.claimId).toBe('claim-1');
    });
  });

  describe('6. Gemini Resilience & Error Sanitization', () => {
    it('retries and falls back to secondary Flash model on 503 UNAVAILABLE errors', async () => {
      const transientErr = new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
      );
      transientErr.status = 503;

      mockGenerateContent
        .mockRejectedValueOnce(transientErr)
        .mockRejectedValueOnce(transientErr)
        .mockResolvedValueOnce({
          text: JSON.stringify({
            colors: ['blue'],
            brand: 'HydroFlask',
            category: 'OTHERS',
            ocrText: [],
            publicDescription: 'Blue insulated water bottle found near library.',
            hiddenFeatures: ['Dented bottom rim']
          })
        });

      const result = await visionAgent.extract({
        buffer: Buffer.from('fake-img'),
        mimeType: 'image/png'
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(3);
      expect(mockGenerateContent.mock.calls[2][0].model).toBe('gemini-3-flash-preview');
      expect(result.colors).toEqual(['blue']);
    });

    it('throws a sanitized AI_SERVICE_BUSY error without raw upstream JSON if all models return 503', async () => {
      const transientErr = new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
      );
      transientErr.status = 503;

      mockGenerateContent.mockRejectedValue(transientErr);

      await expect(
        visionAgent.extract({
          buffer: Buffer.from('fake-img'),
          mimeType: 'image/png'
        })
      ).rejects.toMatchObject({
        code: 'AI_SERVICE_BUSY',
        statusCode: 503
      });

      try {
        await visionAgent.extract({
          buffer: Buffer.from('fake-img'),
          mimeType: 'image/png'
        });
      } catch (err) {
        expect(err.message).not.toContain('UNAVAILABLE');
        expect(err.message).not.toContain('{"error"');
      }
    });
  });
});
