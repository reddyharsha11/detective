/**
 * Shared sanitization utilities for public API responses.
 * @module utils/sanitize
 */

/**
 * Strips hiddenFeatures and internal Mongoose fields before returning an item to clients.
 * @param {Object} itemDoc - Mongoose document or plain object
 * @returns {Object} Sanitized item
 */
export const sanitizeItemPublic = (itemDoc) => {
  const obj = typeof itemDoc?.toObject === 'function' ? itemDoc.toObject() : { ...itemDoc };
  if (obj.visualData) {
    const { hiddenFeatures, ...safeVisual } = obj.visualData;
    obj.visualData = safeVisual;
  }
  return obj;
};