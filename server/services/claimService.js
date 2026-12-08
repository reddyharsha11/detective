/**
 * Claim Verification Service Layer - Encapsulates all ClaimVerification Mongoose queries and business logic.
 * Controllers should delegate to this service for data operations.
 * @module services/claimService
 */

import { ClaimVerification } from '../models/ClaimVerification.js';
import { Item } from '../models/Item.js';
import { sanitizeItemPublic } from '../utils/sanitize.js';
import {
  OBJECT_ID_REGEX,
  VERIFICATION,
  CLAIM_STATUS
} from '../config/constants.js';

// Mongoose queries expose `lean()`, while a few callers (including adapters and
// test doubles) may return an already-resolved promise instead.
const asLeanResult = (query) =>
  query && typeof query.lean === 'function' ? query.lean() : query;

/**
 * Finds an existing lock for a claimer on a specific item.
 * @param {string} itemId - Found item ObjectId
 * @param {string} claimerId - Claimer user ObjectId
 * @returns {Promise<Object|null>} Locked claim or null
 */
export const findActiveLock = async (itemId, claimerId) => {
  return asLeanResult(ClaimVerification.findOne({
    itemId,
    claimerId,
    status: 'LOCKED',
    lockedUntil: { $gt: new Date() }
  }));
};

/**
 * Creates a new claim verification session.
 * @param {Object} params - Claim creation parameters
 * @param {string} params.itemId - Found item ObjectId
 * @param {string} params.claimerId - Claimer user ObjectId
 * @param {Array} params.questions - Generated questions [{questionId, questionText}]
 * @param {Array} params.expectedVectors - Expected answer vectors [{questionId, expectedAnswerKey}]
 * @returns {Promise<Object>} Created claim document (without expectedVectors)
 */
export const createClaim = async ({ itemId, claimerId, questions, expectedVectors }) => {
  const claim = await ClaimVerification.create({
    itemId,
    claimerId,
    questions,
    expectedVectors,
    attempts: 0,
    status: 'PENDING'
  });
  return claim;
};

/**
 * Finds a claim by ID with expectedVectors for server-side evaluation.
 * @param {string} claimId - Claim ObjectId
 * @returns {Promise<Object|null>} Claim with expectedVectors or null
 */
export const getClaimWithExpected = async (claimId) => {
  if (!OBJECT_ID_REGEX.test(claimId)) return null;
  const query = ClaimVerification.findById(claimId).select('+expectedVectors');
  return asLeanResult(query);
};

/**
 * Finds a claim by ID without expectedVectors (for public responses).
 * @param {string} claimId - Claim ObjectId
 * @returns {Promise<Object|null>} Claim without expectedVectors or null
 */
export const getClaimPublic = async (claimId) => {
  if (!OBJECT_ID_REGEX.test(claimId)) return null;
  return ClaimVerification.findById(claimId).lean();
}

/**
 * Updates a claim after answer submission.
 * @param {Object} claim - Claim document
 * @param {Object} evaluation - Evaluation result from handoffAgent
 * @returns {Promise<Object>} Updated claim
 */
export const updateClaimAfterEvaluation = async (claim, evaluation) => {
  claim.attempts += 1;

  if (evaluation.passed) {
    claim.status = 'PASSED';
    claim.tokenJti = evaluation.jti;
    claim.handoffCode = evaluation.handoffCode;
    claim.codeExpiresAt = evaluation.expiresAt ? new Date(evaluation.expiresAt) : null;
  } else if (claim.attempts >= VERIFICATION.MAX_CLAIM_ATTEMPTS) {
    claim.status = 'LOCKED';
    claim.lockedUntil = new Date(Date.now() + VERIFICATION.LOCK_DURATION_MS);
  } else {
    claim.status = 'FAILED';
  }

  await claim.save();
  return claim;
};

/**
 * Finds a passed claim by JWT token JTI.
 * @param {string} jti - JWT ID
 * @returns {Promise<Object|null>} Claim or null
 */
export const findClaimByJti = async (jti) => {
  return asLeanResult(ClaimVerification.findOne({ tokenJti: jti }));
};

/**
 * Finds a passed claim by handoff code.
 * @param {string} code - 6-character pickup code
 * @returns {Promise<Object|null>} Claim or null
 */
export const findClaimByCode = async (code) => {
  const query = ClaimVerification.findOne({ handoffCode: code });
  const sortedQuery = query && typeof query.sort === 'function'
    ? query.sort({ createdAt: -1 })
    : query;
  return asLeanResult(sortedQuery);
};

/**
 * Marks a claim as redeemed (single-use).
 * @param {string} claimId - Claim ObjectId
 * @returns {Promise<Object>} Updated claim
 */
export const markClaimRedeemed = async (claim) => {
  if (!claim) throw new Error('Claim not found');
  claim.usedAt = new Date();
  await claim.save();
  return claim;
};

/**
 * Updates item status to VERIFICATION_IN_PROGRESS when claim passes.
 * @param {string} itemId - Item ObjectId
 * @returns {Promise<void>}
 */
export const setItemVerificationInProgress = async (itemId) => {
  await Item.findByIdAndUpdate(itemId, { status: 'VERIFICATION_IN_PROGRESS' });
};

/**
 * Updates item status to RESOLVED when handoff token is redeemed.
 * @param {string} itemId - Item ObjectId
 * @returns {Promise<void>}
 */
export const setItemResolved = async (itemId) => {
  await Item.findByIdAndUpdate(itemId, { status: 'RESOLVED' });
};

/**
 * Gets user's claim history with populated items.
 * @param {string} userId - User ObjectId
 * @returns {Promise<Array>} Claims with sanitized items
 */
export const getUserClaims = async (userId) => {
  const claims = await ClaimVerification.find({ claimerId: userId })
    .select('-expectedVectors')
    .populate('itemId', 'title category publicDescription location status imageUrl eventTime')
    .sort({ createdAt: -1 })
    .lean();

  return claims.map((c) => ({
    id: c._id,
    status: c.status,
    attempts: c.attempts,
    handoffCode: c.status === 'PASSED' ? c.handoffCode : null,
    codeExpiresAt: c.status === 'PASSED' ? c.codeExpiresAt : null,
    usedAt: c.usedAt,
    lockedUntil: c.lockedUntil,
    createdAt: c.createdAt,
    item: c.itemId ? sanitizeItemPublic(c.itemId) : null
  }));
};

/**
 * Gets user's item submissions.
 * @param {string} userId - User ObjectId
 * @returns {Promise<Array>} Submissions with sanitized items
 */
export const getUserSubmissions = async (userId) => {
  const items = await Item.find({ reporter: userId })
    .select('-visualData.hiddenFeatures')
    .sort({ createdAt: -1 })
    .lean();
  return items.map(sanitizeItemPublic);
};

/**
 * Checks if a claim is locked and returns lock info.
 * @param {Object} claim - Claim document
 * @returns {Object|null} Lock info or null if not locked
 */
export const checkClaimLock = (claim) => {
  if (claim.status === 'LOCKED' && claim.lockedUntil && claim.lockedUntil > new Date()) {
    return { lockedUntil: claim.lockedUntil };
  }
  return null;
};

/**
 * Checks if a claim is already passed.
 * @param {Object} claim - Claim document
 * @returns {boolean}
 */
export const isClaimPassed = (claim) => claim.status === 'PASSED';

/**
 * Checks if a claim is already used (redeemed).
 * @param {Object} claim - Claim document
 * @returns {boolean}
 */
export const isClaimUsed = (claim) => claim.usedAt !== null;

/**
 * Checks if a handoff code is expired.
 * @param {Object} claim - Claim document
 * @returns {boolean}
 */
export const isCodeExpired = (claim) => claim.codeExpiresAt && claim.codeExpiresAt < new Date();

export const claimService = {
  findActiveLock,
  createClaim,
  getClaimWithExpected,
  getClaimPublic,
  updateClaimAfterEvaluation,
  findClaimByJti,
  findClaimByCode,
  markClaimRedeemed,
  setItemVerificationInProgress,
  setItemResolved,
  getUserClaims,
  getUserSubmissions,
  checkClaimLock,
  isClaimPassed,
  isClaimUsed,
  isCodeExpired
};
