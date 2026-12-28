/** Email addresses. */
import { TYPES } from '../types.js';

const PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}\b/g;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findEmails(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = PATTERN.exec(text))) {
    spans.push({
      type: TYPES.EMAIL,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 1,
      recognizer: 'email',
    });
  }
  return spans;
}
