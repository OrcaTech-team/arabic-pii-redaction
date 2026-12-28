/** Turning spans into redacted text, with the policy layer in front. */
import { detect } from './recognizers/index.js';
import { applyPolicy, policyFor, resolveConfig } from './policy.js';
import { createVault } from './vault.js';
import { TYPES } from './types.js';

export { TYPES };

export const DEFAULT_OPTIONS = { names: true, addresses: true, mode: 'reversible', strict: false };

/**
 * @typedef {object} RedactOptions
 * @property {import('./policy.js').PolicyConfig} [config]
 * @property {string} [policy]      shorthand for config.default
 * @property {string} [mode]        legacy alias: reversible -> token, non-reversible -> label
 * @property {ReturnType<typeof createVault>} [vault]
 * @property {boolean} [names]
 * @property {boolean} [addresses]
 * @property {boolean} [strict]
 * @property {string[]} [only]
 * @property {string[]} [skip]
 */

/**
 * @param {RedactOptions} [options]
 * @returns {{config: import('./policy.js').ResolvedPolicy, names: boolean, addresses: boolean, strict: boolean, only?: string[], skip?: string[]}}
 */
function normalizeOptions(options = {}) {
  const legacy = options.mode === 'non-reversible' ? 'label' : options.mode === 'reversible' ? 'token' : undefined;
  const fallback = options.policy ?? legacy ?? 'token';
  const config = options.config ? resolveConfig(options.config) : resolveConfig({ default: fallback });
  // An explicit --policy beats a config file's default, but not its per-type rules.
  if (options.policy) config.defaultPolicy = options.policy;
  return {
    config,
    names: options.names ?? true,
    addresses: options.addresses ?? true,
    strict: options.strict ?? false,
    only: options.only,
    skip: options.skip,
  };
}

/**
 * Redact one string. Returns the new text plus counts, never the raw values.
 * @param {string} text
 * @param {RedactOptions} [options]
 * @returns {{text: string, findings: import('./types.js').Finding[], counts: Record<string, number>, vault: ReturnType<typeof createVault>}}
 */
export function redactText(text, options = {}) {
  const vault = options.vault ?? createVault();
  if (typeof text !== 'string' || text.length === 0) {
    return { text, findings: [], counts: {}, vault };
  }
  const settings = normalizeOptions(options);
  const spans = detect(text, {
    names: settings.names,
    addresses: settings.addresses,
    strict: settings.strict,
    only: settings.only,
    skip: settings.skip,
  });
  if (spans.length === 0) return { text, findings: [], counts: {}, vault };

  let output = '';
  let cursor = 0;
  /** @type {import('./types.js').Finding[]} */
  const findings = [];
  /** @type {Record<string, number>} */
  const counts = {};

  for (const span of spans) {
    const original = text.slice(span.start, span.end);
    const policy = policyFor(settings.config, span.type);
    output += text.slice(cursor, span.start);
    output += applyPolicy(span.type, original, {
      policy,
      vault,
      salt: settings.config.salt,
      labels: settings.config.labels,
    });
    cursor = span.end;
    findings.push({
      type: span.type,
      start: span.start,
      end: span.end,
      valid: span.valid !== false,
      confidence: span.confidence ?? 0.5,
      recognizer: span.recognizer ?? 'unknown',
      policy,
    });
    counts[span.type] = (counts[span.type] ?? 0) + 1;
  }
  output += text.slice(cursor);
  return { text: output, findings, counts, vault };
}

/**
 * Walk an OpenAI-compatible request body and redact every string in it.
 * @param {any} body
 * @param {RedactOptions} [options]
 * @returns {{body: any, counts: Record<string, number>, vault: ReturnType<typeof createVault>, findings: import('./types.js').Finding[]}}
 */
export function redactRequest(body, options = {}) {
  const vault = options.vault ?? createVault();
  /** @type {Record<string, number>} */
  const counts = {};
  /** @type {import('./types.js').Finding[]} */
  const findings = [];
  /** @param {any} value @returns {any} */
  const visit = (value) => {
    if (typeof value === 'string') {
      const result = redactText(value, { ...options, vault });
      for (const [type, count] of Object.entries(result.counts)) counts[type] = (counts[type] ?? 0) + count;
      findings.push(...result.findings);
      return result.text;
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object') {
      /** @type {Record<string, any>} */
      const next = {};
      for (const [key, child] of Object.entries(value)) next[key] = visit(child);
      return next;
    }
    return value;
  };
  return { body: visit(body), counts, vault, findings };
}

/**
 * Put the original values back into a model's answer, using the session vault.
 * @param {any} body
 * @param {ReturnType<typeof createVault>} vault
 * @returns {any}
 */
export function restoreResponse(body, vault) {
  const restore = vault.restore ?? ((value) => value);
  /** @param {any} value @returns {any} */
  const visit = (value) => {
    if (typeof value === 'string') return restore(value);
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object') {
      /** @type {Record<string, any>} */
      const next = {};
      for (const [key, child] of Object.entries(value)) next[key] = visit(child);
      return next;
    }
    return value;
  };
  return visit(body);
}
