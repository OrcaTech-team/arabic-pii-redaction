/** A latitude and longitude written as one pair. */
import { TYPES } from '../types.js';

const PAIR =
  /(?<![\d.])(-?(?:[0-8]?\d(?:\.\d{3,})|90(?:\.0+)?))\s*[,;]\s*(-?(?:1[0-7]\d(?:\.\d{3,})|(?:[0-9]?\d)(?:\.\d{3,})|180(?:\.0+)?))(?![\d.])/g;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findCoordinates(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = PAIR.exec(text))) {
    spans.push({
      type: TYPES.GEO,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 0.8,
      recognizer: 'geo',
    });
  }
  return spans;
}
