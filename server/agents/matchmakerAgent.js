import { z } from 'zod';
import { env } from '../config/env.js';

const ItemForScoringSchema = z.object({
  _id: z.any().optional(),
  title: z.string().default(''),
  publicDescription: z.string().default(''),
  category: z.string().default('OTHERS'),
  visualData: z
    .object({
      colors: z.array(z.string()).default([]),
      brand: z.string().default(''),
      ocrText: z.array(z.string()).default([])
    })
    .default({}),
  location: z
    .object({
      coordinates: z.array(z.number()).optional(),
      zoneName: z.string().default('')
    })
    .default({}),
  distanceMeters: z.number().nonnegative().optional()
});

export const MatchmakerScoreOutputSchema = z.object({
  total: z.number().min(0).max(1),
  breakdown: z.object({
    visualAttributeSimilarity: z.number().min(0).max(1),
    textOcrMatch: z.number().min(0).max(1),
    categoryZoneOverlap: z.number().min(0).max(1)
  })
});

export const MatchmakerRankedOutputSchema = z.array(
  z.object({
    item: z.any(),
    score: MatchmakerScoreOutputSchema
  })
);

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'near', 'my', 'is', 'was', 'it'
]);

const KNOWN_COLORS = new Set([
  'black', 'white', 'blue', 'red', 'green', 'silver', 'gray', 'grey', 'gold', 'pink',
  'purple', 'yellow', 'orange', 'brown', 'navy', 'beige', 'teal', 'maroon', 'clear', 'transparent'
]);

const SYNONYM_MAP = {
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

const clamp01 = (val) => Math.max(0, Math.min(1, Number(val) || 0));

const normalizeToken = (raw) => {
  const lower = raw.toLowerCase();
  if (SYNONYM_MAP[lower]) return SYNONYM_MAP[lower];
  if (lower.length > 4 && lower.endsWith('s') && !lower.endsWith('ss')) {
    const singular = lower.slice(0, -1);
    return SYNONYM_MAP[singular] || singular;
  }
  return lower;
};

const tokenize = (text) => {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .map(normalizeToken);
};

const extractColors = (item) => {
  const explicit = (item.visualData?.colors || [])
    .map((c) => normalizeToken(c.trim()))
    .filter(Boolean);
  if (explicit.length > 0) return explicit;

  const textTokens = tokenize(`${item.title || ''} ${item.publicDescription || ''}`);
  return textTokens.filter((t) => KNOWN_COLORS.has(t));
};

const jaccardSimilarity = (arrA, arrB) => {
  const setA = new Set(arrA.map((s) => s.toLowerCase().trim()).filter(Boolean));
  const setB = new Set(arrB.map((s) => s.toLowerCase().trim()).filter(Boolean));

  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const blendedSetSimilarity = (arrA, arrB) => {
  const setA = new Set(arrA.map((s) => s.toLowerCase().trim()).filter(Boolean));
  const setB = new Set(arrB.map((s) => s.toLowerCase().trim()).filter(Boolean));

  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }

  const union = setA.size + setB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  const overlapCoeff = intersection / Math.min(setA.size, setB.size);
  return 0.5 * jaccard + 0.5 * overlapCoeff;
};

/**
 * Computes Haversine distance in meters between two [lng, lat] coordinate pairs.
 */
const haversineMeters = (coordsA, coordsB) => {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB) || coordsA.length < 2 || coordsB.length < 2) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/**
 * Visual Attribute Similarity (0..1):
 * - Color overlap: blended Jaccard + overlap coefficient on explicit visualData.colors
 *   (falling back to color keywords in title/description if colors array is empty).
 * - Brand similarity:
 *   - If both specify a brand: 1.0 exact, 0.5 substring, 0.0 mismatch, weighted 0.6 color + 0.4 brand.
 *   - If only one side specifies a brand (e.g., Vision could not read a tiny logo): checks if that
 *     brand appears in the other item's text/OCR; weights 0.85 color + 0.15 brandTextMatch so an
 *     unreadable logo does not erase a strong color match.
 *   - If neither specifies a brand: pure color similarity.
 */
const computeVisualAttributeSimilarity = (lost, found) => {
  const colorSim = blendedSetSimilarity(extractColors(lost), extractColors(found));

  const lostBrand = (lost.visualData?.brand || '').trim().toLowerCase();
  const foundBrand = (found.visualData?.brand || '').trim().toLowerCase();

  if (!lostBrand && !foundBrand) {
    return clamp01(colorSim);
  }

  if (lostBrand && foundBrand) {
    let brandSim = 0;
    if (lostBrand === foundBrand) {
      brandSim = 1;
    } else if (lostBrand.includes(foundBrand) || foundBrand.includes(lostBrand)) {
      brandSim = 0.5;
    }
    return clamp01(0.6 * colorSim + 0.4 * brandSim);
  }

  const knownBrand = lostBrand || foundBrand;
  const otherText = lostBrand
    ? `${found.title} ${found.publicDescription} ${(found.visualData?.ocrText || []).join(' ')}`.toLowerCase()
    : `${lost.title} ${lost.publicDescription} ${(lost.visualData?.ocrText || []).join(' ')}`.toLowerCase();

  const brandTextMatch = otherText.includes(knownBrand) ? 1 : 0;
  return clamp01(0.85 * colorSim + 0.15 * brandTextMatch);
};

/**
 * Text & OCR Match (0..1):
 * - Computes normalized token similarity (with singular/synonym folding) on:
 *   1) Titles alone (weighted 0.35 when both titles are non-empty)
 *   2) Full combined tokens (title + publicDescription + colors + ocrText + brand)
 *      using 0.3 * Jaccard + 0.7 * overlapCoeff so concise lost queries match verbose Vision descriptions.
 * - If both items provide OCR text tokens, blends 0.6 * textSim + 0.4 * ocrSim.
 */
const computeTextOcrMatch = (lost, found) => {
  const lostTitleTokens = tokenize(lost.title);
  const foundTitleTokens = tokenize(found.title);
  const titleSim =
    lostTitleTokens.length > 0 && foundTitleTokens.length > 0
      ? blendedSetSimilarity(lostTitleTokens, foundTitleTokens)
      : 0;

  const lostTextTokens = [
    ...lostTitleTokens,
    ...tokenize(lost.publicDescription),
    ...extractColors(lost),
    ...tokenize((lost.visualData?.ocrText || []).join(' '))
  ];
  const foundTextTokens = [
    ...foundTitleTokens,
    ...tokenize(found.publicDescription),
    ...extractColors(found),
    ...tokenize(found.visualData?.brand || ''),
    ...tokenize((found.visualData?.ocrText || []).join(' '))
  ];

  const setA = new Set(lostTextTokens);
  const setB = new Set(foundTextTokens);

  let bodySim = 0;
  if (setA.size > 0 && setB.size > 0) {
    let intersection = 0;
    for (const token of setA) {
      if (setB.has(token)) intersection += 1;
    }
    const union = setA.size + setB.size - intersection;
    const jaccard = union > 0 ? intersection / union : 0;
    const overlapCoeff = intersection / Math.min(setA.size, setB.size);
    bodySim = 0.3 * jaccard + 0.7 * overlapCoeff;
  }

  const textSim =
    lostTitleTokens.length > 0 && foundTitleTokens.length > 0
      ? 0.35 * titleSim + 0.65 * bodySim
      : bodySim;

  const lostOcr = (lost.visualData?.ocrText || []).flatMap(tokenize);
  const foundOcr = (found.visualData?.ocrText || []).flatMap(tokenize);

  if (lostOcr.length > 0 && foundOcr.length > 0) {
    const ocrSim = jaccardSimilarity(lostOcr, foundOcr);
    return clamp01(0.6 * textSim + 0.4 * ocrSim);
  }

  return clamp01(textSim);
};

/**
 * Category & Zone Overlap (0..1):
 * - Category match (weight 0.6): 1.0 if exact category match, else 0.0.
 * - Zone/spatial overlap (weight 0.4):
 *     1.0 if normalized zoneName matches exactly;
 *     else max of zone token Jaccard and linear distance decay (1 - meters/1000 over 1km).
 */
const computeCategoryZoneOverlap = (lost, found) => {
  const categoryScore =
    lost.category && found.category && lost.category === found.category ? 1 : 0;

  const lostZone = (lost.location?.zoneName || '').trim().toLowerCase();
  const foundZone = (found.location?.zoneName || '').trim().toLowerCase();

  let zoneScore = 0;
  if (lostZone && foundZone && lostZone === foundZone) {
    zoneScore = 1;
  } else {
    const zoneTokenSim = jaccardSimilarity(tokenize(lostZone), tokenize(foundZone));
    const meters =
      typeof found.distanceMeters === 'number'
        ? found.distanceMeters
        : haversineMeters(lost.location?.coordinates, found.location?.coordinates);
    const distanceDecay = meters !== null ? clamp01(1 - meters / 1000) : 0;
    zoneScore = Math.max(zoneTokenSim, distanceDecay);
  }

  return clamp01(0.6 * categoryScore + 0.4 * zoneScore);
};

/**
 * Matchmaker Agent: Deterministic weighted scorer for LOST vs FOUND item pairs.
 * Formula: total = 0.4 * visualAttributeSimilarity + 0.4 * textOcrMatch + 0.2 * categoryZoneOverlap
 * @param {object} lost - Lost item report
 * @param {object} found - Candidate found item
 * @returns {Promise<z.infer<typeof MatchmakerScoreOutputSchema>>}
 */
export const score = async (lost, found) => {
  const validLost = ItemForScoringSchema.parse(lost);
  const validFound = ItemForScoringSchema.parse(found);

  const visualAttributeSimilarity = Number(
    computeVisualAttributeSimilarity(validLost, validFound).toFixed(4)
  );
  const textOcrMatch = Number(computeTextOcrMatch(validLost, validFound).toFixed(4));
  const categoryZoneOverlap = Number(computeCategoryZoneOverlap(validLost, validFound).toFixed(4));

  const total = Number(
    clamp01(
      0.4 * visualAttributeSimilarity + 0.4 * textOcrMatch + 0.2 * categoryZoneOverlap
    ).toFixed(4)
  );

  return MatchmakerScoreOutputSchema.parse({
    total,
    breakdown: {
      visualAttributeSimilarity,
      textOcrMatch,
      categoryZoneOverlap
    }
  });
};

/**
 * Scores, filters by minimum threshold (from env.MIN_MATCH_THRESHOLD), and sorts candidates descending.
 * @param {object} lost
 * @param {Array<object>} candidates
 * @param {number} [minThreshold=env.MIN_MATCH_THRESHOLD]
 * @returns {Promise<Array<{ item: object, score: object }>>}
 */
export const rank = async (lost, candidates, minThreshold = Number(env.MIN_MATCH_THRESHOLD)) => {
  const threshold = Number.isFinite(Number(minThreshold)) ? Number(minThreshold) : 0.6;
  const scored = await Promise.all(
    (candidates || []).map(async (candidate) => ({
      item: candidate,
      score: await score(lost, candidate)
    }))
  );

  const filtered = scored
    .filter((entry) => entry.score.total >= threshold)
    .sort((a, b) => b.score.total - a.score.total);

  return MatchmakerRankedOutputSchema.parse(filtered);
};

export const matchmakerAgent = {
  score,
  rank
};
