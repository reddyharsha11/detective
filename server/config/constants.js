/**
 * Centralized constants for the Lost & Found Detective platform.
 * All magic numbers, weights, limits, and thresholds live here for single-source-of-truth maintenance.
 * @module config/constants
 */

/**
 * Matchmaker Agent weights (must sum to 1.0).
 * @readonly
 * @enum {number}
 */
export const MATCH_WEIGHTS = {
  /** Visual attribute similarity weight (colors + brand) */
  VISUAL: 0.4,
  /** Text & OCR similarity weight */
  TEXT_OCR: 0.4,
  /** Category & zone overlap weight */
  CATEGORY_ZONE: 0.2
};

/**
 * Minimum match threshold for returning candidates (0-1).
 * Overridable via env.MIN_MATCH_THRESHOLD.
 * @type {number}
 */
export const DEFAULT_MIN_MATCH_THRESHOLD = 0.60;

/**
 * Verification & Handoff constants.
 * @readonly
 */
export const VERIFICATION = {
  /** Minimum number of questions Agent 4 must generate */
  MIN_QUESTIONS: 2,
  /** Maximum number of questions Agent 4 may generate */
  MAX_QUESTIONS: 3,
  /** Pass threshold as percentage (0-100) for Agent 5 evaluation */
  PASS_THRESHOLD_PERCENT: 50,
  /** Maximum verification attempts before lockout */
  MAX_CLAIM_ATTEMPTS: 5,
  /** Lockout duration in milliseconds (15 minutes) */
  LOCK_DURATION_MS: 15 * 60 * 1000,
  /** Handoff token TTL in milliseconds (15 minutes) */
  HANDOFF_TTL_MS: 15 * 60 * 1000,
  /** Pickup code alphabet (excludes confusing chars: 0,O,1,I) */
  CODE_ALPHABET: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
};

/**
 * Upload constraints.
 * @readonly
 */
export const UPLOAD = {
  /** Maximum file size in bytes (5 MB) */
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024,
  /** Allowed MIME types */
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp']
};

/**
 * Pagination limits.
 * @readonly
 */
export const PAGINATION = {
  /** Default page size */
  DEFAULT_LIMIT: 20,
  /** Maximum page size */
  MAX_LIMIT: 50,
  /** Maximum page number */
  MAX_PAGE: 1000
};

/**
 * Search radius bounds (meters).
 * @readonly
 */
export const SEARCH_RADIUS = {
  /** Default radius in meters */
  DEFAULT: 500,
  /** Minimum radius in meters */
  MIN: 1,
  /** Maximum radius in meters (50 km) */
  MAX: 50000
};

/**
 * Time window bounds (days).
 * @readonly
 */
export const TIME_WINDOW = {
  /** Default window in days */
  DEFAULT: 7,
  /** Minimum window in days */
  MIN: 1,
  /** Maximum window in days (90) */
  MAX: 90
};

/**
 * JWT token expiry strings.
 * @readonly
 */
export const JWT_EXPIRY = {
  /** Access token expiry (7 days) */
  ACCESS: '7d',
  /** Handoff token expiry (15 minutes) - must match HANDOFF_TTL_MS */
  HANDOFF: '15m'
};

/**
 * Item categories enum.
 * @readonly
 */
export const ITEM_CATEGORIES = [
  'ELECTRONICS',
  'CARDS_KEYS',
  'BAGS_WALLETS',
  'CLOTHING',
  'BOOKS',
  'OTHERS'
];

/**
 * Item status enum.
 * @readonly
 */
export const ITEM_STATUS = [
  'OPEN',
  'VERIFICATION_IN_PROGRESS',
  'RESOLVED'
];

/**
 * Claim status enum.
 * @readonly
 */
export const CLAIM_STATUS = [
  'PENDING',
  'PASSED',
  'FAILED',
  'LOCKED'
];

/**
 * MongoDB 2dsphere index name.
 * @type {string}
 */
export const GEOSPHERE_INDEX = 'location';

/**
 * ObjectId regex for validation.
 * @type {RegExp}
 */
export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Rate limiting for claim routes.
 * @readonly
 */
export const RATE_LIMIT = {
  /** Window in milliseconds (15 minutes) */
  WINDOW_MS: 15 * 60 * 1000,
  /** Max requests per window */
  MAX: 10
};

/**
 * Known colors for fuzzy matching.
 * @readonly
 * @type {Set<string>}
 */
export const KNOWN_COLORS = new Set([
  'black', 'white', 'blue', 'red', 'green', 'silver', 'gray', 'grey', 'gold', 'pink',
  'purple', 'yellow', 'orange', 'brown', 'navy', 'beige', 'teal', 'maroon', 'clear', 'transparent'
]);

/**
 * Synonym map for token normalization.
 * @readonly
 * @type {Object.<string, string>}
 */
export const SYNONYM_MAP = {
  grey: 'gray',
  earpod: 'earbud',
  earpods: 'earbud',
  earbuds: 'earbud',
  airpod: 'earbud',
  airpods: 'earbud',
  headphones: 'headphone',
  smartphone: 'phone',
  iphone: 'phone',
  notebook: 'laptop',
  macbook: 'laptop',
  backpack: 'bag',
  rucksack: 'bag',
  flask: 'bottle',
  hydroflask: 'bottle',
  spectacles: 'glasses',
  eyeglasses: 'glasses'
};

/**
 * Stopwords for text tokenization.
 * @readonly
 * @type {Set<string>}
 */
export const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'near', 'my', 'is', 'was', 'it'
]);

/**
 * Neutral structural words that should not trigger hidden feature leak detection.
 * @readonly
 * @type {Set<string>}
 */
export const NEUTRAL_STRUCTURAL_WORDS = new Set([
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

/**
 * Regex to detect leading yes/no question patterns.
 * @readonly
 * @type {RegExp}
 */
export const LEADING_YES_NO_REGEX = /^(is|are|was|were|do|does|did|has|have|had|can|could|will|would)\b/i;

/**
 * Fallback Gemini models for resilience.
 * @readonly
 * @type {string[]}
 */
export const FALLBACK_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'];

/**
 * Gemini retry configuration.
 * @readonly
 */
export const GEMINI_RETRY = {
  /** Base backoff in ms for production */
  BASE_BACKOFF_MS: 600,
  /** Max attempts for primary model */
  PRIMARY_MAX_ATTEMPTS: 2,
  /** Max attempts for fallback models */
  FALLBACK_MAX_ATTEMPTS: 1
};

/**
 * Validation string length bounds.
 * @readonly
 */
export const VALIDATION = {
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESCRIPTION_MIN: 5,
  DESCRIPTION_MAX: 1000,
  ALT_TEXT_MAX: 250,
  BRAND_MAX: 80,
  ZONE_NAME_MIN: 2,
  ZONE_NAME_MAX: 100,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
  NAME_MIN: 2,
  NAME_MAX: 80,
  ANSWER_TEXT_MAX: 500,
  CLAIM_TEXT_MAX: 1000,
  SEARCH_QUERY_MAX: 100
};

/**
 * Coordinate bounds.
 * @readonly
 */
export const COORDINATES = {
  LONGITUDE_MIN: -180,
  LONGITUDE_MAX: 180,
  LATITUDE_MIN: -90,
  LATITUDE_MAX: 90
};

/**
 * Haversine Earth radius in meters.
 * @type {number}
 */
export const EARTH_RADIUS_METERS = 6371000;

/**
 * Distance decay divisor for zone score (1 km).
 * @type {number}
 */
export const DISTANCE_DECAY_DIVISOR = 1000;

/**
 * Clamps a number to [0, 1] range.
 * @param {number} val
 * @returns {number}
 */
export const clamp01 = (val) => Math.max(0, Math.min(1, Number(val) || 0));

/**
 * Top-level exports for backward compatibility with agents.
 */
export const { CODE_ALPHABET, HANDOFF_TTL_MS, PASS_THRESHOLD_PERCENT, MAX_CLAIM_ATTEMPTS, LOCK_DURATION_MS } = VERIFICATION;