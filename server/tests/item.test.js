import { jest } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// Mock @google/genai before importing app/agents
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

const { default: app } = await import('../server.js');
const { Item } = await import('../models/Item.js');
const { ClaimVerification } = await import('../models/ClaimVerification.js');
const { env } = await import('../config/env.js');

const VALID_USER_ID = '65f1a2b3c4d5e6f7a8b9c001';
const VALID_FOUND_ID = '65f1a2b3c4d5e6f7a8b9c010';
const VALID_LOST_ID = '65f1a2b3c4d5e6f7a8b9c020';
const VALID_CLAIM_ID = '65f1a2b3c4d5e6f7a8b9c030';

const authToken = jwt.sign(
  { id: VALID_USER_ID, email: 'detective@campus.edu', name: 'Campus Detective', role: 'user' },
  env.JWT_SECRET,
  { expiresIn: '1h' }
);

describe('API Endpoints Integration Tests (Supertest)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    mockGenerateContent.mockReset();
  });

  describe('Auth & Validation Failures (401 & 400)', () => {
    it('returns 401 when reporting a found item without JWT', async () => {
      const res = await request(app).post('/api/items/found').send({});
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when JWT is invalid', async () => {
      const res = await request(app)
        .post('/api/items/lost')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .send({});
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });

    it('returns 400 Zod validation error on invalid lost item payload', async () => {
      const res = await request(app)
        .post('/api/items/lost')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'ab', // too short
          category: 'INVALID_CAT',
          longitude: 999 // out of bounds
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
    });

    it('returns 400 when uploading an unsupported file MIME type', async () => {
      const res = await request(app)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${authToken}`)
        .field('title', 'Found Wallet')
        .field('zoneName', 'Student Union')
        .field('longitude', '-122.258')
        .field('latitude', '37.872')
        .field('eventTime', '2026-12-08T10:00:00Z')
        .attach('image', Buffer.from('not-an-image'), {
          filename: 'doc.pdf',
          contentType: 'application/pdf'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_FILE_TYPE');
    });

    it('returns 400 on invalid ObjectId param for GET /api/items/:id', async () => {
      const res = await request(app).get('/api/items/not-a-valid-object-id');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 200 on GET /health and validates POST /api/auth/google payload', async () => {
      const healthRes = await request(app).get('/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.success).toBe(true);

      const googleValidationRes = await request(app).post('/api/auth/google').send({});
      expect(googleValidationRes.status).toBe(400);
      expect(googleValidationRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Found & Lost Item Flows + Hidden Field Protection', () => {
    it('POST /api/items/found extracts attributes via Vision Agent and never leaks hiddenFeatures', async () => {
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          colors: ['black'],
          brand: 'Sony',
          category: 'ELECTRONICS',
          ocrText: ['WH-1000XM5'],
          publicDescription: 'Black Sony over-ear headphones found near Main Library.',
          hiddenFeatures: ['Silver initial K engraved inside headband', 'Small tear on left earpad']
        })
      });

      const createdDoc = {
        _id: VALID_FOUND_ID,
        type: 'FOUND',
        title: 'Found Black Headphones',
        publicDescription: 'Black Sony over-ear headphones found near Main Library.',
        category: 'ELECTRONICS',
        imageUrl: 'data:image/png;base64,ZmFrZQ==',
        visualData: {
          colors: ['black'],
          brand: 'Sony',
          ocrText: ['WH-1000XM5'],
          hiddenFeatures: ['Silver initial K engraved inside headband', 'Small tear on left earpad']
        },
        location: { type: 'Point', coordinates: [-122.258, 37.872], zoneName: 'Main Library' },
        eventTime: new Date('2026-12-08T09:00:00Z'),
        status: 'OPEN',
        reporter: VALID_USER_ID,
        toObject() {
          return { ...this };
        }
      };

      jest.spyOn(Item, 'create').mockResolvedValueOnce(createdDoc);

      const res = await request(app)
        .post('/api/items/found')
        .set('Authorization', `Bearer ${authToken}`)
        .field('title', 'Found Black Headphones')
        .field('zoneName', 'Main Library')
        .field('longitude', '-122.258')
        .field('latitude', '37.872')
        .field('eventTime', '2026-12-08T09:00:00Z')
        .attach('image', Buffer.from('fake-png'), {
          filename: 'headphones.png',
          contentType: 'image/png'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.item.visualData.brand).toBe('Sony');
      expect(res.body.data.item.visualData.hiddenFeatures).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('Silver initial K');
    });

    it('GET /api/items strips hiddenFeatures from public feed', async () => {
      const selectMock = jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValueOnce([
                {
                  _id: VALID_FOUND_ID,
                  type: 'FOUND',
                  title: 'Found Black Headphones',
                  publicDescription: 'Black Sony over-ear headphones.',
                  category: 'ELECTRONICS',
                  visualData: { colors: ['black'], brand: 'Sony', ocrText: [] },
                  location: { type: 'Point', coordinates: [-122.258, 37.872], zoneName: 'Main Library' },
                  eventTime: new Date('2026-12-08T09:00:00Z'),
                  status: 'OPEN'
                }
              ])
            })
          })
        })
      });
      jest.spyOn(Item, 'find').mockReturnValueOnce({ select: selectMock });
      jest.spyOn(Item, 'countDocuments').mockResolvedValueOnce(1);

      const res = await request(app).get('/api/items?type=FOUND');

      expect(res.status).toBe(200);
      expect(selectMock).toHaveBeenCalledWith('-visualData.hiddenFeatures');
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.items[0].visualData.hiddenFeatures).toBeUndefined();
    });

    it('POST /api/items/lost creates lost report and returns ranked matches without hiddenFeatures', async () => {
      const lostDoc = {
        _id: VALID_LOST_ID,
        type: 'LOST',
        title: 'Lost Black Sony Headphones',
        publicDescription: 'Lost my black Sony headphones in Main Library',
        category: 'ELECTRONICS',
        visualData: { colors: ['black'], brand: 'Sony', ocrText: [] },
        location: { type: 'Point', coordinates: [-122.258, 37.872], zoneName: 'Main Library' },
        eventTime: new Date('2026-12-08T10:00:00Z'),
        status: 'OPEN',
        reporter: VALID_USER_ID,
        toObject() {
          return { ...this };
        }
      };

      jest.spyOn(Item, 'create').mockResolvedValueOnce(lostDoc);
      jest.spyOn(Item, 'aggregate').mockResolvedValueOnce([
        {
          _id: VALID_FOUND_ID,
          type: 'FOUND',
          title: 'Found Black Sony Headphones',
          publicDescription: 'Black Sony over-ear headphones found near Main Library',
          category: 'ELECTRONICS',
          visualData: { colors: ['black'], brand: 'Sony', ocrText: [] },
          location: { type: 'Point', coordinates: [-122.258, 37.872], zoneName: 'Main Library' },
          eventTime: new Date('2026-12-08T09:00:00Z'),
          status: 'OPEN',
          distanceMeters: 15
        }
      ]);

      const res = await request(app)
        .post('/api/items/lost')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Lost Black Sony Headphones',
          publicDescription: 'Lost my black Sony headphones in Main Library',
          category: 'ELECTRONICS',
          zoneName: 'Main Library',
          longitude: -122.258,
          latitude: 37.872,
          eventTime: '2026-12-08T10:00:00Z',
          colors: ['black'],
          brand: 'Sony'
        });

      expect(res.status).toBe(201);
      expect(res.body.data.matches).toHaveLength(1);
      expect(res.body.data.matches[0].score.total).toBeGreaterThanOrEqual(0.6);
      expect(res.body.data.matches[0].item.visualData.hiddenFeatures).toBeUndefined();
    });
  });

  describe('Claim Verification, 3-Attempt Lockout, QR Redeem & Rate Limiting (429)', () => {
    it('initiates verification without exposing expectedVectors or hiddenFeatures', async () => {
      const foundDoc = {
        _id: VALID_FOUND_ID,
        type: 'FOUND',
        status: 'OPEN',
        category: 'ELECTRONICS',
        publicDescription: 'Black Sony headphones',
        visualData: {
          colors: ['black'],
          brand: 'Sony',
          ocrText: ['WH-1000XM5'],
          hiddenFeatures: ['Engraved initial K inside headband', 'Small tear on left earpad']
        }
      };

      jest.spyOn(Item, 'findById').mockReturnValueOnce({
        select: jest.fn().mockResolvedValueOnce(foundDoc)
      });
      jest.spyOn(ClaimVerification, 'findOne').mockResolvedValueOnce(null);

      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          items: [
            {
              questionId: 'q1',
              questionText: 'Describe any custom markings or engravings on the inner headband.',
              expectedAnswerKey: 'Initial K engraved'
            },
            {
              questionId: 'q2',
              questionText: 'Describe the physical condition of the earpads.',
              expectedAnswerKey: 'Small tear on left earpad'
            }
          ]
        })
      });

      jest.spyOn(ClaimVerification, 'create').mockResolvedValueOnce({
        _id: VALID_CLAIM_ID,
        itemId: VALID_FOUND_ID,
        claimerId: VALID_USER_ID,
        status: 'PENDING',
        questions: [
          { questionId: 'q1', questionText: 'Describe any custom markings or engravings on the inner headband.' },
          { questionId: 'q2', questionText: 'Describe the physical condition of the earpads.' }
        ],
        expectedVectors: [
          { questionId: 'q1', expectedAnswerKey: 'Initial K engraved' },
          { questionId: 'q2', expectedAnswerKey: 'Small tear on left earpad' }
        ]
      });

      const res = await request(app)
        .post('/api/claims/initiate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          foundItemId: VALID_FOUND_ID,
          lostReportText: 'Lost black Sony headphones in Main Library'
        });

      expect(res.status).toBe(201);
      expect(res.body.data.questions).toHaveLength(2);
      expect(res.body.data.expectedVectors).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('Initial K');
      expect(JSON.stringify(res.body)).not.toContain('tear');
    });

    it('passes verification >= 50% and redeems single-use QR token exactly once', async () => {
      const claimDoc = {
        _id: VALID_CLAIM_ID,
        itemId: VALID_FOUND_ID,
        claimerId: VALID_USER_ID,
        status: 'PENDING',
        attempts: 0,
        tokenJti: null,
        usedAt: null,
        lockedUntil: null,
        expectedVectors: [
          { questionId: 'q1', expectedAnswerKey: 'Initial K engraved' },
          { questionId: 'q2', expectedAnswerKey: 'Small tear on left earpad' }
        ],
        save: jest.fn().mockResolvedValue(true)
      };

      jest.spyOn(ClaimVerification, 'findById').mockReturnValueOnce({
        select: jest.fn().mockResolvedValueOnce(claimDoc)
      });
      jest.spyOn(Item, 'findByIdAndUpdate').mockResolvedValue({});

      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          evaluations: [
            { questionId: 'q1', score: 95, rationale: 'Matches engraving' },
            { questionId: 'q2', score: 90, rationale: 'Matches earpad condition' }
          ]
        })
      });

      const submitRes = await request(app)
        .post(`/api/claims/${VALID_CLAIM_ID}/submit`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          answers: [
            { questionId: 'q1', answerText: 'Letter K engraved inside headband' },
            { questionId: 'q2', answerText: 'Left earpad has a small tear' }
          ]
        });

      expect(submitRes.status).toBe(200);
      expect(submitRes.body.data.passed).toBe(true);
      expect(submitRes.body.data.qrToken).toBeTruthy();
      expect(submitRes.body.data.handoffCode).toMatch(/^[A-Z0-9]{6}$/);
      expect(submitRes.body.data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);

      // First redemption succeeds
      jest.spyOn(ClaimVerification, 'findOne').mockResolvedValueOnce(claimDoc);
      const redeem1 = await request(app)
        .post('/api/claims/redeem')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ token: submitRes.body.data.qrToken });

      expect(redeem1.status).toBe(200);
      expect(redeem1.body.data.redeemed).toBe(true);

      // Second redemption of same single-use token is rejected (409)
      jest.spyOn(ClaimVerification, 'findOne').mockResolvedValueOnce(claimDoc);
      const redeem2 = await request(app)
        .post('/api/claims/redeem')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ token: submitRes.body.data.qrToken });

      expect(redeem2.status).toBe(409);
      expect(redeem2.body.error.code).toBe('TOKEN_ALREADY_USED');

      // Redemption via 6-character alphanumeric pickup code succeeds
      const codeClaimDoc = {
        _id: VALID_CLAIM_ID,
        itemId: VALID_FOUND_ID,
        status: 'PASSED',
        handoffCode: 'K7M9P2',
        codeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        usedAt: null,
        save: jest.fn().mockResolvedValue(true)
      };
      jest.spyOn(ClaimVerification, 'findOne').mockReturnValueOnce({
        sort: jest.fn().mockResolvedValueOnce(codeClaimDoc)
      });
      const redeemByCode = await request(app)
        .post('/api/claims/redeem')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ code: 'k7m9p2' });

      expect(redeemByCode.status).toBe(200);
      expect(redeemByCode.body.data.redeemed).toBe(true);
    });

    it('locks a claim for 15 minutes after 5 failed attempts', async () => {
      const claimDoc = {
        _id: VALID_CLAIM_ID,
        itemId: VALID_FOUND_ID,
        claimerId: VALID_USER_ID,
        status: 'FAILED',
        attempts: 4,
        lockedUntil: null,
        expectedVectors: [{ questionId: 'q1', expectedAnswerKey: 'Initial K engraved' }],
        save: jest.fn().mockResolvedValue(true)
      };

      jest.spyOn(ClaimVerification, 'findById').mockReturnValueOnce({
        select: jest.fn().mockResolvedValueOnce(claimDoc)
      });

      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          evaluations: [{ questionId: 'q1', score: 10, rationale: 'Incorrect' }]
        })
      });

      const res = await request(app)
        .post(`/api/claims/${VALID_CLAIM_ID}/submit`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          answers: [{ questionId: 'q1', answerText: 'No marks at all' }]
        });

      expect(res.status).toBe(200);
      expect(res.body.data.passed).toBe(false);
      expect(res.body.data.status).toBe('LOCKED');
      expect(res.body.data.attemptsRemaining).toBe(0);
      expect(res.body.data.lockedUntil).toBeTruthy();
      const lockDeltaMs = new Date(res.body.data.lockedUntil).getTime() - Date.now();
      expect(lockDeltaMs).toBeGreaterThan(14 * 60 * 1000);
      expect(lockDeltaMs).toBeLessThanOrEqual(15 * 60 * 1000 + 5000);
    });

    it('enforces strict rate limiting (429) on claim routes', async () => {
      let lastRes;
      for (let i = 0; i < 12; i++) {
        lastRes = await request(app)
          .post('/api/claims/redeem')
          .set('Authorization', `Bearer ${authToken}`)
          .send({}); // invalid body triggers validation until limiter hits
      }
      expect(lastRes.status).toBe(429);
      expect(lastRes.body.success).toBe(false);
      expect(lastRes.body.error.code).toBe('TOO_MANY_REQUESTS');
    });
  });
});
