import { z } from 'zod';
import { Item } from '../models/Item.js';

export const SpatiotemporalLostReportSchema = z.object({
  location: z.object({
    coordinates: z.tuple([
      z.number().min(-180).max(180), // longitude
      z.number().min(-90).max(90)    // latitude
    ]),
    zoneName: z.string().optional()
  }),
  eventTime: z.union([z.date(), z.string().datetime(), z.string().min(1)]).transform((val) => {
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) {
      throw new Error('Invalid eventTime date');
    }
    return d;
  })
});

export const SpatiotemporalOptionsSchema = z.object({
  radiusMeters: z.number().positive().max(50000).default(500),
  windowDays: z.number().positive().max(90).default(7)
});

export const SpatiotemporalCandidateSchema = z.object({
  _id: z.any(),
  type: z.literal('FOUND'),
  title: z.string(),
  publicDescription: z.string(),
  category: z.string(),
  imageUrl: z.string().nullable().optional(),
  visualData: z
    .object({
      colors: z.array(z.string()).optional(),
      brand: z.string().optional(),
      ocrText: z.array(z.string()).optional()
    })
    .optional(),
  location: z.object({
    type: z.literal('Point').optional(),
    coordinates: z.array(z.number()),
    zoneName: z.string()
  }),
  eventTime: z.any(),
  status: z.string(),
  distanceMeters: z.number().nonnegative().optional()
});

export const SpatiotemporalOutputSchema = z.array(SpatiotemporalCandidateSchema);

/**
 * Spatiotemporal Agent: Queries FOUND & OPEN items near the lost coordinates within a +/- time window.
 * Uses MongoDB $geoNear on the 2dsphere location index and explicitly strips visualData.hiddenFeatures.
 * @param {object} lostReport - Lost item report containing location.coordinates [lng, lat] and eventTime
 * @param {object} [options]
 * @param {number} [options.radiusMeters=500] - Search radius in meters
 * @param {number} [options.windowDays=7] - Time window in days (+/- around lost eventTime)
 * @returns {Promise<Array>} Matching candidate FOUND items
 */
export const findCandidates = async (lostReport, options = {}) => {
  const validReport = SpatiotemporalLostReportSchema.parse(lostReport);
  const validOptions = SpatiotemporalOptionsSchema.parse(options);

  const windowMs = validOptions.windowDays * 24 * 60 * 60 * 1000;
  const minTime = new Date(validReport.eventTime.getTime() - windowMs);
  const maxTime = new Date(validReport.eventTime.getTime() + windowMs);

  const pipeline = [
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: validReport.location.coordinates
        },
        distanceField: 'distanceMeters',
        maxDistance: validOptions.radiusMeters,
        spherical: true,
        query: {
          type: 'FOUND',
          status: 'OPEN',
          eventTime: {
            $gte: minTime,
            $lte: maxTime
          }
        }
      }
    },
    {
      $project: {
        'visualData.hiddenFeatures': 0
      }
    },
    {
      $sort: {
        distanceMeters: 1,
        eventTime: -1
      }
    }
  ];

  const candidates = await Item.aggregate(pipeline);
  return SpatiotemporalOutputSchema.parse(candidates);
};

export const spatiotemporalAgent = {
  findCandidates
};
