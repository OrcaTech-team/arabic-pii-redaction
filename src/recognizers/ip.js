/** IPv4 and IPv6 addresses. */
import { TYPES } from '../types.js';

const IPV4 = /(?<![\d.])(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}(?![\d.])/g;
// A candidate IPv6 token: groups of hex digits separated by colons, with one
// optional "::" run. Shape is checked afterwards, which keeps the regex sane.
const IPV6 = /(?<![\w:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![\w:])/g;

/**
 * @param {string} value
 * @returns {boolean}
 */
export function isIpv6(value) {
  if (!value.includes(':')) return false;
  if ((value.match(/::/g) ?? []).length > 1) return false;
  const [head, tail] = value.split('::');
  const headGroups = head ? head.split(':').filter(Boolean) : [];
  const tailGroups = tail ? tail.split(':').filter(Boolean) : [];
  if (!value.includes('::') && headGroups.length !== 8) return false;
  if (value.includes('::') && headGroups.length + tailGroups.length > 7) return false;
  if (headGroups.length + tailGroups.length < 2) return false;
  const digits = value.replace(/:/g, '');
  return digits.length >= 4;
}

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findIps(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = IPV4.exec(text))) {
    spans.push({
      type: TYPES.IP,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 0.9,
      recognizer: 'ip',
    });
  }
  while ((match = IPV6.exec(text))) {
    const raw = match[0];
    if (!isIpv6(raw)) continue;
    spans.push({
      type: TYPES.IP,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.8,
      recognizer: 'ip',
    });
  }
  return spans;
}
