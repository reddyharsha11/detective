import { z } from 'zod';
import { Item } from '../models/Item.js';
import { visionAgent, ITEM_CATEGORIES } from '../agents/visionAgent.js';
import { spatiotemporalAgent } from '../agents/spatiotemporalAgent.js';
import { matchmakerAgent } from '../agents/matchmakerAgent.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const numericCoord = (min, max) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
    z.number().min(min).max(max)
  );

export const createFoundItemSchema = z.object({
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    zoneName: z.string().trim().min(2, 'Campus zone is required').max(100),
    longitude: numericCoord(-180, 180),
    latitude: numericCoord(-90, 90),
    eventTime: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Valid ISO eventTime is required'
    }),
    category: z.enum(ITEM_CATEGORIES).optional(),
    imageAltText: z.string().trim().max(250).optional()
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const createLostItemSchema = z.object({
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    publicDescription: z.string().trim().min(5, 'Description must be at least 5 characters').max(1000),
    category: z.enum(ITEM_CATEGORIES),
    zoneName: z.string().trim().min(2, 'Campus zone is required').max(100),
    longitude: numericCoord(-180, 180),
    latitude: numericCoord(-90, 90),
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
    brand: z.string().trim().max(80).optional(),
    radiusMeters: z.preprocess(
      (val) => (val !== undefined && val !== '' ? Number(val) : 500),
      z.number().positive().max(50000)
    ),
    windowDays: z.preprocess(
      (val) => (val !== undefined && val !== '' ? Number(val) : 7),
      z.number().positive().max(90)
    )
  }),
  query: z.object({}).optional(),
  params: z.object({}).optional()
});

export const listItemsSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({
    type: z.enum(['LOST', 'FOUND']).optional(),
    category: z.enum(ITEM_CATEGORIES).optional(),
    status: z.enum(['OPEN', 'VERIFICATION_IN_PROGRESS', 'RESOLVED']).optional(),
    zoneName: z.string().trim().optional(),
    q: z.string().trim().max(100).optional(),
    limit: z.preprocess(
      (val) => (val !== undefined ? Number(val) : 20),
      z.number().int().min(1).max(100)
    ),
    page: z.preprocess(
      (val) => (val !== undefined ? Number(val) : 1),
      z.number().int().min(1).max(1000)
    )
  }),
  params: z.object({}).optional()
});

export const itemIdParamSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({}).optional(),
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid item ID format')
  })
});

export const getMatchesSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({
    radiusMeters: z.preprocess(
      (val) => (val !== undefined ? Number(val) : 500),
      z.number().positive().max(50000)
    ),
    windowDays: z.preprocess(
      (val) => (val !== undefined ? Number(val) : 7),
      z.number().positive().max(90)
    )
  }),
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid item ID format')
  })
});

/**
 * Strips hiddenFeatures and internal Mongoose fields before returning an item to clients.
 */
export const sanitizeItemPublic = (itemDoc) => {
  const obj = typeof itemDoc?.toObject === 'function' ? itemDoc.toObject() : { ...itemDoc };
  if (obj.visualData) {
    const { hiddenFeatures, ...safeVisual } = obj.visualData;
    obj.visualData = safeVisual;
  }
  return obj;
};

export const reportFoundItem = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'IMAGE_REQUIRED',
          message: 'A photo of the found item is required'
        }
      });
    }

    const { title, zoneName, longitude, latitude, eventTime, category } = req.body;

    const extracted = await visionAgent.extract({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype
    });

    const imageDataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

    const item = await Item.create({
      type: 'FOUND',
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
      location: {
        type: 'Point',
        coordinates: [longitude, latitude],
        zoneName
      },
      eventTime: new Date(eventTime),
      status: 'OPEN',
      reporter: req.user.id
    });

    return res.status(201).json({
      success: true,
      data: {
        item: sanitizeItemPublic(item)
      }
    });
  } catch (err) {
    return next(err);
  }
};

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

    let visualData = {
      colors,
      brand,
      ocrText: []
    };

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

    const lostItem = await Item.create({
      type: 'LOST',
      title,
      publicDescription,
      category,
      visualData,
      location: {
        type: 'Point',
        coordinates: [longitude, latitude],
        zoneName
      },
      eventTime: new Date(eventTime),
      status: 'OPEN',
      reporter: req.user.id
    });

    const candidates = await spatiotemporalAgent.findCandidates(lostItem.toObject(), {
      radiusMeters,
      windowDays
    });
    const rankedMatches = await matchmakerAgent.rank(lostItem.toObject(), candidates);

    return res.status(201).json({
      success: true,
      data: {
        item: sanitizeItemPublic(lostItem),
        matches: rankedMatches.map((m) => ({
          item: sanitizeItemPublic(m.item),
          score: m.score
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const listItems = async (req, res, next) => {
  try {
    const { type, category, status, zoneName, q, limit, page } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (zoneName) filter['location.zoneName'] = new RegExp(zoneName, 'i');
    if (q) {
      const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: safeRegex }, { publicDescription: safeRegex }];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Item.find(filter)
        .select('-visualData.hiddenFeatures')
        .sort({ eventTime: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Item.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        items: items.map(sanitizeItemPublic),
        pagination: { page, limit, total }
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const getItemById = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id)
      .select('-visualData.hiddenFeatures')
      .lean();

    if (!item) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ITEM_NOT_FOUND',
          message: 'Item not found'
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        item: sanitizeItemPublic(item)
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const getItemMatches = async (req, res, next) => {
  try {
    const lostItem = await Item.findById(req.params.id).lean();
    if (!lostItem) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ITEM_NOT_FOUND',
          message: 'Lost item report not found'
        }
      });
    }

    if (lostItem.type !== 'LOST') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_ITEM_TYPE',
          message: 'Matches can only be computed for LOST item reports'
        }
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
        matches: rankedMatches.map((m) => ({
          item: sanitizeItemPublic(m.item),
          score: m.score
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
};
