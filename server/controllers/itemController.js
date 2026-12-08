import { z } from 'zod';
import { env } from '../config/env.js';
import { visionAgent } from '../agents/visionAgent.js';
import { spatiotemporalAgent } from '../agents/spatiotemporalAgent.js';
import { matchmakerAgent } from '../agents/matchmakerAgent.js';
import { itemService } from '../services/itemService.js';
import { sanitizeItemPublic } from '../utils/sanitize.js';
import {
  OBJECT_ID_REGEX,
  ITEM_CATEGORIES,
  UPLOAD,
  PAGINATION,
  SEARCH_RADIUS,
  TIME_WINDOW,
  COORDINATES,
  VALIDATION
} from '../config/constants.js';

const numericCoord = (min, max) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
    z.number().min(min).max(max)
  );

/**
 * Schema for creating a FOUND item (multipart/form-data with image).
 */
export const createFoundItemSchema = z.object({
  body: z.object({
    title: z.string().trim().min(VALIDATION.TITLE_MIN, 'Title must be at least 3 characters').max(VALIDATION.TITLE_MAX),
    zoneName: z.string().trim().min(VALIDATION.ZONE_NAME_MIN, 'Campus zone is required').max(VALIDATION.ZONE_NAME_MAX),
    longitude: numericCoord(COORDINATES.LONGITUDE_MIN, COORDINATES.LONGITUDE_MAX),
    latitude: numericCoord(COORDINATES.LATITUDE_MIN, COORDINATES.LATITUDE_MAX),
    eventTime: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Valid ISO eventTime is required'
    }),
    category: z.enum(ITEM_CATEGORIES).optional(),
    imageAltText: z.string().trim().max(VALIDATION.ALT_TEXT_MAX).optional()
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

/**
 * Schema for creating a LOST item (multipart/form-data, image optional).
 */
export const createLostItemSchema = z.object({
  body: z.object({
    title: z.string().trim().min(VALIDATION.TITLE_MIN, 'Title must be at least 3 characters').max(VALIDATION.TITLE_MAX),
    publicDescription: z.string().trim().min(VALIDATION.DESCRIPTION_MIN, 'Description must be at least 5 characters').max(VALIDATION.DESCRIPTION_MAX),
    category: z.enum(ITEM_CATEGORIES),
    zoneName: z.string().trim().min(VALIDATION.ZONE_NAME_MIN, 'Campus zone is required').max(VALIDATION.ZONE_NAME_MAX),
    longitude: numericCoord(COORDINATES.LONGITUDE_MIN, COORDINATES.LONGITUDE_MAX),
    latitude: numericCoord(COORDINATES.LATITUDE_MIN, COORDINATES.LATITUDE_MAX),
    eventTime: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Valid ISO eventTime is required'
    }),
    colors: z
      .preprocess((val) => {
        if (typeof val === 'string') {
          return val.split(',').map((s) => s.trim()).filter(Boolean);
        }
        return val;
      }, z.array(z.string()).default([]))
      .optional(),
    brand: z.string().trim().max(VALIDATION.BRAND_MAX).optional(),
    radiusMeters: z.preprocess(
      (val) => (val !== undefined && val !== '' ? Number(val) : SEARCH_RADIUS.DEFAULT),
      z.number().positive().max(SEARCH_RADIUS.MAX)
    ),
    windowDays: z.preprocess(
      (val) => (val !== undefined && val !== '' ? Number(val) : TIME_WINDOW.DEFAULT),
      z.number().positive().max(TIME_WINDOW.MAX)
    )
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

/**
 * Schema for listing items with pagination and filters.
 */
export const listItemsSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({
    type: z.enum(['LOST', 'FOUND']).optional(),
    category: z.enum(ITEM_CATEGORIES).optional(),
    status: z.enum(['OPEN', 'VERIFICATION_IN_PROGRESS', 'RESOLVED']).optional(),
    zoneName: z.string().trim().optional(),
    q: z.string().trim().max(VALIDATION.SEARCH_QUERY_MAX).optional(),
    limit: z.preprocess(
      (val) => (val !== undefined ? Number(val) : PAGINATION.DEFAULT_LIMIT),
      z.number().int().min(1).max(PAGINATION.MAX_LIMIT)
    ),
    page: z.preprocess(
      (val) => (val !== undefined ? Number(val) : 1),
      z.number().int().min(1).max(PAGINATION.MAX_PAGE)
    )
  }),
  params: z.object({}).optional()
});

/**
 * Schema for item ID parameter validation.
 */
export const itemIdParamSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({}).optional(),
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid item ID format')
  })
});

/**
 * Schema for getting matches for a lost item.
 */
export const getMatchesSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({
    radiusMeters: z.preprocess(
      (val) => (val !== undefined ? Number(val) : SEARCH_RADIUS.DEFAULT),
      z.number().positive().max(SEARCH_RADIUS.MAX)
    ),
    windowDays: z.preprocess(
      (val) => (val !== undefined ? Number(val) : TIME_WINDOW.DEFAULT),
      z.number().positive().max(TIME_WINDOW.MAX)
    )
  }),
  params: z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid item ID format')
  })
});

/**
 * POST /api/items/found - Report a found item with photo.
 * Uploads image, runs Vision Agent, stores item with hiddenFeatures server-side.
 * @param {Request} req - Express request with file and validated body
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const reportFoundItem = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { code: 'IMAGE_REQUIRED', message: 'A photo of the found item is required' }
      });
    }

    const { title, zoneName, longitude, latitude, eventTime, category } = req.body;

    const extracted = await visionAgent.extract({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype
    });

    const imageDataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

    const item = await itemService.createFoundItem({
      title,
      publicDescription: extracted.publicDescription,
      category: category || extracted.category,
      imageUrl: imageDataUrl,
      visualData: {
        colors: extracted.colors,
        brand: extracted.brand,
        ocrText: extracted.ocrText,
        hiddenFeatures: extracted.hiddenFeatures
      },
      longitude,
      latitude,
      zoneName,
      eventTime: new Date(eventTime),
      reporterId: req.user.id
    });

    return res.status(201).json({ success: true, data: { item } });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/items/lost - Report a lost item and get matches.
 * Optional image, runs spatiotemporal + matchmaker agents, returns ranked candidates.
 * @param {Request} req - Express request with optional file and validated body
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const reportLostItem = async (req, res, next) => {
  try {
    const {
      title,
      publicDescription,
      category,
      zoneName,
      longitude,
      latitude,
      eventTime,
      colors = [],
      brand = '',
      radiusMeters,
      windowDays
    } = req.body;

    let visualData = { colors, brand, ocrText: [] };

    if (req.file) {
      const extracted = await visionAgent.extract({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype
      });
      visualData = {
        colors: colors.length ? colors : extracted.colors,
        brand: brand || extracted.brand,
        ocrText: extracted.ocrText
      };
    }

    const lostItem = await itemService.createLostItem({
      title,
      publicDescription,
      category,
      visualData,
      longitude,
      latitude,
      zoneName,
      eventTime: new Date(eventTime),
      reporterId: req.user.id
    });

    const candidates = await spatiotemporalAgent.findCandidates(lostItem, {
      radiusMeters,
      windowDays
    });
    const rankedMatches = await matchmakerAgent.rank(lostItem, candidates);

    return res.status(201).json({
      success: true,
      data: {
        item: lostItem,
        matches: rankedMatches.map((m) => ({ item: m.item, score: m.score }))
      }
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/items - List items with filters and pagination.
 * @param {Request} req - Express request with validated query
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const listItems = async (req, res, next) => {
  try {
    const { type, category, status, zoneName, q, limit, page } = req.query;
    const result = await itemService.listItems({ type, category, status, zoneName, q, limit, page });
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/items/:id - Get a single item by ID.
 * @param {Request} req - Express request with validated params
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const getItemById = async (req, res, next) => {
  try {
    const item = await itemService.getItemById(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { code: 'ITEM_NOT_FOUND', message: 'Item not found' }
      });
    }
    return res.status(200).json({ success: true, data: { item } });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/items/:id/matches - Get matches for a lost item.
 * @param {Request} req - Express request with validated params and query
 * @param {Response} res - Express response
 * @param {Function} next - Error handler
 */
export const getItemMatches = async (req, res, next) => {
  try {
    const lostItem = await Item.findById(req.params.id).lean();
    if (!lostItem) {
      return res.status(404).json({
        success: false,
        error: { code: 'ITEM_NOT_FOUND', message: 'Lost item report not found' }
      });
    }

    if (lostItem.type !== 'LOST') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ITEM_TYPE', message: 'Matches can only be computed for LOST item reports' }
      });
    }

    const candidates = await spatiotemporalAgent.findCandidates(lostItem, {
      radiusMeters: req.query.radiusMeters,
      windowDays: req.query.windowDays
    });
    const rankedMatches = await matchmakerAgent.rank(lostItem, candidates);

    return res.status(200).json({
      success: true,
      data: {
        matches: rankedMatches.map((m) => ({ item: m.item, score: m.score }))
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const itemController = {
  createFoundItemSchema,
  createLostItemSchema,
  listItemsSchema,
  itemIdParamSchema,
  getMatchesSchema,
  reportFoundItem,
  reportLostItem,
  listItems,
  getItemById,
  getItemMatches
};