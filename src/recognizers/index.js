/**
 * The recognizer registry and the one place where spans are merged.
 *
 * Every recognizer is a pure function from text to spans, so they can be
 * tested one by one. Overlaps are resolved here: the longer span wins, and on
 * a tie the type earlier in PRIORITY wins (an Egyptian national ID and a card
 * can both look like 14 digits; the ID is the one that carries a birth date).
 */
import { TYPES } from '../types.js';
import { findAddresses } from './address.js';
import { findCards } from './card.js';
import { findDates } from './date.js';
import { findEmails } from './email.js';
import { findCoordinates } from './geo.js';
import { findIbans } from './iban.js';
import { findIps } from './ip.js';
import { findNames } from './name.js';
import { findNationalIds } from './national-id.js';
import { findPassports } from './passport.js';
import { findPhones } from './phone.js';
import { findPlates } from './plate.js';
import { findTaxIds } from './tax.js';
import { findUrls } from './url.js';
import { findUsernames } from './username.js';

export {
  findAddresses,
  findCards,
  findCoordinates,
  findDates,
  findEmails,
  findIbans,
  findIps,
  findNames,
  findNationalIds,
  findPassports,
  findPhones,
  findPlates,
  findTaxIds,
  findUrls,
  findUsernames,
};

/** Structured recognizers: no configuration, always on. */
export const STRUCTURED = Object.freeze([
  findNationalIds,
  findIbans,
  findCards,
  findPhones,
  findEmails,
  findUrls,
  findIps,
  findPassports,
  findTaxIds,
  findDates,
  findCoordinates,
  findPlates,
  findUsernames,
]);

/** @type {ReadonlyArray<string>} */
export const PRIORITY = Object.freeze([
  TYPES.IBAN,
  TYPES.EG_NID,
  TYPES.AE_EID,
  TYPES.SA_ID,
  TYPES.CARD,
  TYPES.EMAIL,
  TYPES.MOBILE,
  TYPES.LANDLINE,
  TYPES.PASSPORT,
  TYPES.TAX_ID,
  TYPES.URL,
  TYPES.IP,
  TYPES.DOB,
  TYPES.GEO,
  TYPES.PLATE,
  TYPES.USERNAME,
  TYPES.ADDRESS,
  TYPES.NAME,
]);

/**
 * Arabic-Indic (U+0660..U+0669) and extended Arabic-Indic (U+06F0..U+06F9)
 * digits map to ASCII one to one, so the normalized copy keeps every offset.
 * @param {string} text
 * @returns {string}
 */
export function normalizeDigits(text) {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/**
 * @typedef {object} DetectOptions
 * @property {boolean} [names]       run the name recognizer (default true)
 * @property {boolean} [addresses]   run the address recognizer (default true)
 * @property {boolean} [strict]      keep only spans whose checksum agreed
 * @property {string[]} [only]       restrict to these types
 * @property {string[]} [skip]       drop these types
 */

/**
 * Find every span in a text, with overlaps resolved.
 * @param {string} text
 * @param {DetectOptions} [options]
 * @returns {import('../types.js').Span[]}
 */
export function detect(text, options = {}) {
  const { names = true, addresses = true, strict = false, only, skip } = options;
  if (typeof text !== 'string' || text.length === 0) return [];

  const normalized = normalizeDigits(text);
  /** @type {import('../types.js').Span[]} */
  let found = [];
  for (const recognizer of STRUCTURED) found.push(...recognizer(normalized));
  if (addresses) found.push(...findAddresses(text));
  if (names) found.push(...findNames(text));

  if (strict) found = found.filter((span) => span.valid !== false);
  if (only && only.length > 0) found = found.filter((span) => only.includes(span.type));
  if (skip && skip.length > 0) found = found.filter((span) => !skip.includes(span.type));

  found.sort((a, b) => a.start - b.start || PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type) || b.end - a.end);

  /** @type {import('../types.js').Span[]} */
  const kept = [];
  for (const span of found) {
    if (kept.some((other) => span.start < other.end && other.start < span.end)) continue;
    kept.push(span);
  }
  return kept.sort((a, b) => a.start - b.start);
}
