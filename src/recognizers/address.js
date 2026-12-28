/**
 * Arabic addresses.
 *
 * Three shapes are recognised: a street or district marker followed by a known
 * place ("شارع الجيش، طنطا"), a number followed by a place ("٧ الرياض"), and a
 * place followed by a postal number ("الرياض 12345").
 *
 * Matching is window based on purpose. One regex holding all ~90 place names
 * costs about 370 µs per KB on Arabic text because of backtracking; the
 * marker-and-window version below is several times faster on the same corpus,
 * and docs/benchmark.md carries the measurement.
 */
import { TYPES } from '../types.js';
import { CITIES, EG_GOVERNORATES } from '../data/gazetteers.js';

const ADDRESS_MARKERS = ['شارع', 'حي', 'مدينة', 'قرية', 'برج', 'عمارة', 'طريق', 'ميدان', 'كومباوند'];
const MARKER = new RegExp(ADDRESS_MARKERS.join('|'), 'g');
const PLACE = new RegExp([...EG_GOVERNORATES, ...CITIES].sort((a, b) => b.length - a.length).join('|'));
const NUMBER = /\d{1,6}/g;

const MARKER_WINDOW = 50;
const BEFORE_WINDOW = 20;
const AFTER_WINDOW = 8;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findAddresses(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];

  // Marker, then a place within the next 50 characters.
  let match;
  while ((match = MARKER.exec(text))) {
    const window = text.slice(match.index, Math.min(text.length, match.index + MARKER_WINDOW));
    const place = PLACE.exec(window);
    if (!place) continue;
    spans.push({
      type: TYPES.ADDRESS,
      start: match.index,
      end: match.index + place.index + place[0].length,
      valid: true,
      confidence: 0.8,
      recognizer: 'address',
    });
  }

  // A number with a place right before it, or right after it.
  while ((match = NUMBER.exec(text))) {
    const beforeStart = Math.max(0, match.index - BEFORE_WINDOW);
    const before = text.slice(beforeStart, match.index).replace(/[\s،,]+$/, '');
    const beforePlace = PLACE.exec(before);
    if (beforePlace && beforePlace.index + beforePlace[0].length === before.length) {
      spans.push({
        type: TYPES.ADDRESS,
        start: beforeStart + beforePlace.index,
        end: match.index + match[0].length,
        valid: true,
        confidence: 0.7,
        recognizer: 'address',
      });
      continue;
    }
    if (match[0].length < 3) continue;
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + AFTER_WINDOW);
    const afterPlace = PLACE.exec(after);
    if (afterPlace && afterPlace.index <= 2) {
      spans.push({
        type: TYPES.ADDRESS,
        start: match.index,
        end: match.index + match[0].length + afterPlace.index + afterPlace[0].length,
        valid: true,
        confidence: 0.65,
        recognizer: 'address',
      });
    }
  }

  return spans;
}
