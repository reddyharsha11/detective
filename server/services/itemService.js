/**
 * Item Service Layer - Encapsulates all Item Mongoose queries and business logic.
 * Controllers should delegate to this service for data operations.
 * @module services/itemService
 */

import { Item } from '../models/Item.js';
import { sanitizeItemPublic } from '../utils/sanitize.js';

const asLeanResult = (query) =>
  query && typeof query.lean === 'function' ? query.lean() : query;
import {
  OBJECT_ID_REGEX,
  ITEM_CATEGORIES,
  ITEM_STATUS,
  PAGINATION,
  SEARCH_RADIUS,
  TIME_WINDOW,
  COORDINATES
} from '../config/constants.js';

/**
 * Creates a new FOUND item document.
 * @param {Object} params - Item creation parameters
 * @param {string} params.title - Item title
 * @param {string} params.publicDescription - Public description from vision agent
 * @param {string} params.category - Item category
 * @param {string} params.imageUrl - Base64 data URL of the image
 * @param {Object} params.visualData - Visual data from vision agent
 * @param {string[]} params.visualData.colors - Detected colors
 * @param {string} params.visualData.brand - Detected brand
 * @param {string[]} params.visualData.ocrText - OCR text
 * @param {string[]} params.visualData.hiddenFeatures - Hidden features (server-only)
 * @param {number} params.longitude - Longitude coordinate
 * @param {number} params.latitude - Latitude coordinate
 * @param {string} params.zoneName - Campus zone name
 * @param {Date} params.eventTime - When the item was found
 * @param {string} params.reporterId - Reporter user ID
 * @returns {Promise<Object>} Created item document (sanitized)
 */
export const createFoundItem = async ({
  title,
  publicDescription,
  category,
  imageUrl,
  visualData,
  longitude,
  latitude,
  zoneName,
  eventTime,
  reporterId
}) => {
  const item = await Item.create({
    type: 'FOUND',
    title,
    publicDescription,
    category,
    imageUrl,
    visualData,
    location: {
      type: 'Point',
      coordinates: [longitude, latitude],
      zoneName
    },
    eventTime,
    status: 'OPEN',
    reporter: reporterId
  });
  return sanitizeItemPublic(item);
};

/**
 * Creates a new LOST item document.
 * @param {Object} params - Item creation parameters
 * @param {string} params.title - Item title
 * @param {string} params.publicDescription - Public description from user
 * @param {string} params.category - Item category
 * @param {Object} params.visualData - Visual data (colors, brand, ocrText)
 * @param {number} params.longitude - Longitude coordinate
 * @param {number} params.latitude - Latitude coordinate
 * @param {string} params.zoneName - Campus zone name
 * @param {Date} params.eventTime - When the item was lost
 * @param {string} params.reporterId - Reporter user ID
 * @returns {Promise<Object>} Created item document (sanitized)
 */
export const createLostItem = async ({
  title,
  publicDescription,
  category,
  visualData,
  longitude,
  latitude,
  zoneName,
  eventTime,
  reporterId
}) => {
  const item = await Item.create({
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
    eventTime,
    status: 'OPEN',
    reporter: reporterId
  });
  return sanitizeItemPublic(item);
};

/**
 * Lists items with filtering, pagination, and hidden field protection.
 * @param {Object} filters - Query filters
 * @param {string} [filters.type] - 'LOST' or 'FOUND'
 * @param {string} [filters.category] - Item category
 * @param {string} [filters.status] - Item status
 * @param {string} [filters.zoneName] - Campus zone (case-insensitive)
 * @param {string} [filters.q] - Search query (title or description)
 * @param {number} [filters.limit=20] - Page size (max 50)
 * @param {number} [filters.page=1] - Page number
 * @returns {Promise<{items: Array, pagination: Object}>} Paginated items
 */
export const listItems = async ({
  type,
  category,
  status,
  zoneName,
  q,
  limit = PAGINATION.DEFAULT_LIMIT,
  page = 1
}) => {
  const filter = {};
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (zoneName) filter['location.zoneName'] = new RegExp(zoneName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (q) {
    const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: safeRegex }, { publicDescription: safeRegex }];
  }

  const safeLimit = Math.min(Math.max(1, limit), PAGINATION.MAX_LIMIT);
  const safePage = Math.max(1, page);
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    Item.find(filter)
      .select('-visualData.hiddenFeatures')
      .sort({ eventTime: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Item.countDocuments(filter)
  ]);

  return {
    items: items.map(sanitizeItemPublic),
    pagination: { page: safePage, limit: safeLimit, total }
  };
};

/**
 * Gets a single item by ID with hidden field protection.
 * @param {string} id - Item ObjectId
 * @returns {Promise<Object|null>} Sanitized item or null if not found
 */
export const getItemById = async (id) => {
  if (!OBJECT_ID_REGEX.test(id)) return null;
  const item = await Item.findById(id).select('-visualData.hiddenFeatures').lean();
  return item ? sanitizeItemPublic(item) : null;
};

/**
 * Gets a FOUND item by ID WITH hiddenFeatures for server-side verification.
 * @param {string} id - Item ObjectId
 * @returns {Promise<Object|null>} Item with hiddenFeatures or null
 */
export const getFoundItemWithHidden = async (id) => {
  if (!OBJECT_ID_REGEX.test(id)) return null;
  const query = Item.findById(id).select('+visualData.hiddenFeatures');
  return asLeanResult(query);
};

/**
 * Validates and sanitizes coordinates.
 * @param {number} longitude - Longitude
 * @param {number} latitude - Latitude
 * @returns {Object} Validated coordinates
 * @throws {Error} If coordinates are invalid
 */
export const validateCoordinates = (longitude, latitude) => {
  if (
    typeof longitude !== 'number' ||
    typeof latitude !== 'number' ||
    longitude < COORDINATES.LONGITUDE_MIN ||
    longitude > COORDINATES.LONGITUDE_MAX ||
    latitude < COORDINATES.LATITUDE_MIN ||
    latitude > COORDINATES.LATITUDE_MAX
  ) {
    throw new Error('Invalid coordinates');
  }
  return { longitude, latitude };
};

/**
 * Validates category against allowed enum.
 * @param {string} category - Category to validate
 * @returns {string} Validated category
 * @throws {Error} If category is invalid
 */
export const validateCategory = (category) => {
  if (!ITEM_CATEGORIES.includes(category)) {
    throw new Error(`Invalid category. Allowed: ${ITEM_CATEGORIES.join(', ')}`);
  }
  return category;
};

/**
 * Validates item status.
 * @param {string} status - Status to validate
 * @returns {string} Validated status
 * @throws {Error} If status is invalid
 */
export const validateStatus = (status) => {
  if (!ITEM_STATUS.includes(status)) {
    throw new Error(`Invalid status. Allowed: ${ITEM_STATUS.join(', ')}`);
  }
  return status;
};

/**
 * Validates search radius.
 * @param {number} radiusMeters - Radius in meters
 * @returns {number} Validated radius
 */
export const validateRadius = (radiusMeters) => {
  const radius = Number(radiusMeters) || SEARCH_RADIUS.DEFAULT;
  return Math.max(SEARCH_RADIUS.MIN, Math.min(SEARCH_RADIUS.MAX, radius));
};

/**
 * Validates time window.
 * @param {number} windowDays - Window in days
 * @returns {number} Validated window
 */
export const validateWindow = (windowDays) => {
  const window = Number(windowDays) || TIME_WINDOW.DEFAULT;
  return Math.max(TIME_WINDOW.MIN, Math.min(TIME_WINDOW.MAX, window));
};

/**
 * Validates pagination params.
 * @param {number} limit - Page size
 * @param {number} page - Page number
 * @returns {Object} Validated pagination
 */
export const validatePagination = (limit, page) => ({
  limit: Math.max(1, Math.min(PAGINATION.MAX_LIMIT, Number(limit) || PAGINATION.DEFAULT_LIMIT)),
  page: Math.max(1, Math.min(PAGINATION.MAX_PAGE, Number(page) || 1))
});

export const itemService = {
  createFoundItem,
  createLostItem,
  listItems,
  getItemById,
  getFoundItemWithHidden,
  validateCoordinates,
  validateCategory,
  validateStatus,
  validateRadius,
  validateWindow,
  validatePagination
};
