/** Egyptian, Saudi and Emirati identity numbers, with their checksums. */
import { TYPES } from '../types.js';

const EG_WEIGHTS = [2, 7, 6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/**
 * @param {string} first13
 * @returns {number|null}
 */
export function egyptianCheckDigit(first13) {
  if (!/^\d{13}$/.test(first13)) return null;
  const sum = first13.split('').reduce((acc, digit, index) => acc + Number(digit) * EG_WEIGHTS[index], 0);
  let check = 11 - (sum % 11);
  if (check > 9) check -= 10;
  return check;
}

/**
 * @param {string} value
 * @returns {{shape: boolean, checksum: boolean}}
 */
export function isValidEgyptianId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^[23]\d{13}$/.test(digits)) return { shape: false, checksum: false };
  const check = egyptianCheckDigit(digits.slice(0, 13));
  const month = Number(digits.slice(3, 5));
  const day = Number(digits.slice(5, 7));
  const governorate = Number(digits.slice(7, 9));
  const dateOk = month >= 1 && month <= 12 && day >= 1 && day <= 31;
  const govOk = (governorate >= 1 && governorate <= 35) || governorate === 88;
  return { shape: dateOk && govOk, checksum: check === Number(digits[13]) };
}

/**
 * @param {string} value
 * @returns {{shape: boolean, checksum: boolean}}
 */
export function isValidSaudiId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^[12]\d{9}$/.test(digits)) return { shape: false, checksum: false };
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let digit = Number(digits[i]);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const check = (10 - (sum % 10)) % 10;
  return { shape: true, checksum: check === Number(digits[9]) };
}

/**
 * @param {string} value
 * @returns {{shape: boolean, checksum: boolean}}
 */
export function isValidEmiratesId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^784\d{12}$/.test(digits)) return { shape: false, checksum: false };
  return { shape: true, checksum: luhnDigits(digits) };
}

/**
 * @param {string} digits
 * @returns {boolean}
 */
function luhnDigits(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findNationalIds(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];

  const eg = /\b[23]\d{13}\b/g;
  let match;
  while ((match = eg.exec(text))) {
    const result = isValidEgyptianId(match[0]);
    if (!result.shape) continue;
    spans.push({
      type: TYPES.EG_NID,
      start: match.index,
      end: match.index + match[0].length,
      valid: result.checksum,
      confidence: result.checksum ? 1 : 0.75,
      recognizer: 'national-id',
    });
  }

  const ae = /\b784[- ]?\d{4}[- ]?\d{7}[- ]?\d\b/g;
  while ((match = ae.exec(text))) {
    const result = isValidEmiratesId(match[0]);
    if (!result.shape) continue;
    spans.push({
      type: TYPES.AE_EID,
      start: match.index,
      end: match.index + match[0].length,
      valid: result.checksum,
      confidence: result.checksum ? 1 : 0.7,
      recognizer: 'national-id',
    });
  }

  const sa = /\b[12]\d{9}\b/g;
  while ((match = sa.exec(text))) {
    const result = isValidSaudiId(match[0]);
    if (!result.shape) continue;
    spans.push({
      type: TYPES.SA_ID,
      start: match.index,
      end: match.index + match[0].length,
      valid: result.checksum,
      confidence: result.checksum ? 0.9 : 0.5,
      recognizer: 'national-id',
    });
  }

  return spans;
}
