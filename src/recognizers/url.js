/** http, https and www links. */
import { TYPES } from '../types.js';

const PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'()\u0600-\u06FF]+/gi;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findUrls(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = PATTERN.exec(text))) {
    let raw = match[0];
    while (/[.,;:!?]$/.test(raw)) raw = raw.slice(0, -1);
    spans.push({
      type: TYPES.URL,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.9,
      recognizer: 'url',
    });
  }
  return spans;
}
