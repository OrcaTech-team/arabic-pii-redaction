/** Scanning without redaction: what is in this text, and where. */
import { detect } from './recognizers/index.js';
import { policyFor, resolveConfig } from './policy.js';

/**
 * @typedef {object} ScanOptions
 * @property {import('./policy.js').PolicyConfig} [config]
 * @property {boolean} [names]
 * @property {boolean} [addresses]
 * @property {boolean} [strict]
 * @property {string[]} [only]
 * @property {string[]} [skip]
 */

/**
 * @param {string} text
 * @param {ScanOptions} [options]
 * @returns {{findings: import('./types.js').Finding[], counts: Record<string, number>, total: number}}
 */
export function scan(text, options = {}) {
  const config = resolveConfig(options.config);
  const spans = detect(text, {
    names: options.names ?? true,
    addresses: options.addresses ?? true,
    strict: options.strict ?? false,
    only: options.only,
    skip: options.skip,
  });
  /** @type {Record<string, number>} */
  const counts = {};
  const findings = spans.map((span) => {
    counts[span.type] = (counts[span.type] ?? 0) + 1;
    return {
      type: span.type,
      start: span.start,
      end: span.end,
      valid: span.valid !== false,
      confidence: span.confidence ?? 0.5,
      recognizer: span.recognizer ?? 'unknown',
      policy: policyFor(config, span.type),
    };
  });
  return { findings, counts, total: findings.length };
}

/**
 * Group findings per type, for a report.
 * @param {import('./types.js').Finding[]} findings
 * @returns {Record<string, number>}
 */
export function summarize(findings) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const finding of findings) counts[finding.type] = (counts[finding.type] ?? 0) + 1;
  return counts;
}
