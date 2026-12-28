/** Social handles: an @name that is not the local part of an email address. */
import { TYPES } from '../types.js';

const PATTERN = /(?<![\w@.])@[A-Za-z0-9_.]{2,32}(?![\w@])/g;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findUsernames(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = PATTERN.exec(text))) {
    const raw = match[0];
    if (raw.endsWith('.')) continue;
    spans.push({
      type: TYPES.USERNAME,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.7,
      recognizer: 'username',
    });
  }
  return spans;
}
