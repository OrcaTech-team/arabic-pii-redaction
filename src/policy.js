/**
 * Redaction policies: what a found value turns into.
 *
 * Six policies, each with a job:
 *   label   `[EMAIL]`            nothing of the value survives; safe by default
 *   mask    `a***@e***.com`      shape survives, the value does not
 *   hash    `EMAIL:9f2c1ab4`     stable across documents, not reversible
 *   token   `EMAIL_1`            reversible through the session vault
 *   remove  ``                   the value and the word around it disappear
 *   keep    the value            explicit, audited, and printed as a warning
 *
 * A config can set one default and override per type, and `allow` is a typed
 * shortcut for `keep` on the types you have decided are not personal data.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TYPES } from './types.js';

/** @type {ReadonlyArray<string>} */
export const POLICIES = Object.freeze(['label', 'mask', 'hash', 'token', 'remove', 'keep']);

/** @type {ReadonlyArray<string>} */
export const KNOWN_TYPES = Object.freeze(Object.values(TYPES));

/**
 * @typedef {object} PolicyConfig
 * @property {string} [default]    policy for every type unless overridden
 * @property {string} [defaultPolicy] the resolved form of the same field
 * @property {Record<string, string>} [types]  per-type policy
 * @property {string[]} [allow]    types to leave untouched (same as keep)
 * @property {string} [salt]       salt for the hash policy
 * @property {Record<string, string>} [labels]  custom labels, e.g. Arabic
 */

/**
 * @typedef {object} ResolvedPolicy
 * @property {string} defaultPolicy
 * @property {Record<string, string>} types
 * @property {string[]} allow
 * @property {string} salt
 * @property {Record<string, string>} labels
 */

/**
 * Validate a config and fill in the defaults.
 * @param {PolicyConfig} [config]
 * @returns {ResolvedPolicy}
 */
export function resolveConfig(config = {}) {
  // Accepts a raw config and also its own resolved shape, so a resolved config
  // can be passed straight back in without being re-interpreted.
  const defaultPolicy = config.defaultPolicy ?? config.default ?? 'label';
  if (!POLICIES.includes(defaultPolicy)) {
    throw new Error(`unknown policy ${JSON.stringify(defaultPolicy)}; use one of ${POLICIES.join(', ')}`);
  }
  /** @type {Record<string, string>} */
  const types = {};
  for (const [type, policy] of Object.entries(config.types ?? {})) {
    if (!KNOWN_TYPES.includes(type)) {
      throw new Error(`unknown type ${JSON.stringify(type)} in types; run "pii types" for the list`);
    }
    if (!POLICIES.includes(policy)) {
      throw new Error(`unknown policy ${JSON.stringify(policy)} for ${type}; use one of ${POLICIES.join(', ')}`);
    }
    types[type] = policy;
  }
  const allow = config.allow ?? [];
  for (const type of allow) {
    if (!KNOWN_TYPES.includes(type)) {
      throw new Error(`unknown type ${JSON.stringify(type)} in allow; run "pii types" for the list`);
    }
  }
  return {
    defaultPolicy,
    types,
    allow: [...allow],
    salt: config.salt ?? '',
    labels: config.labels ?? {},
  };
}

/**
 * Read a policy config from a JSON file.
 * @param {string} path
 * @returns {ResolvedPolicy}
 */
export function loadConfig(path) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  return resolveConfig(raw);
}

/**
 * @param {ResolvedPolicy} config
 * @param {string} type
 * @returns {string}
 */
export function policyFor(config, type) {
  if (config.allow.includes(type)) return 'keep';
  return config.types[type] ?? config.defaultPolicy;
}

/**
 * Keep the shape, drop the value.
 * @param {string} type
 * @param {string} value
 * @returns {string}
 */
export function maskValue(type, value) {
  const digits = value.replace(/\D/g, '');
  switch (type) {
    case TYPES.EMAIL: {
      const [local, domain = ''] = value.split('@');
      const parts = domain.split('.');
      const tld = parts.length > 1 ? parts[parts.length - 1] : '';
      const labels = parts.slice(0, -1).map((part) => (part.length > 1 ? `${part[0]}***` : part));
      return `${local.slice(0, 1)}***@${[...labels, tld].filter(Boolean).join('.')}`;
    }
    case TYPES.MOBILE:
    case TYPES.LANDLINE:
      return digits.length >= 4 ? `${'*'.repeat(digits.length - 3)}${digits.slice(-3)}` : '*'.repeat(digits.length);
    case TYPES.CARD:
    case TYPES.IBAN:
      return `${'*'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`;
    case TYPES.EG_NID:
    case TYPES.SA_ID:
    case TYPES.AE_EID:
    case TYPES.PASSPORT:
    case TYPES.TAX_ID:
      return digits.length >= 3 ? `${'*'.repeat(digits.length - 2)}${digits.slice(-2)}` : '***';
    case TYPES.NAME:
    case TYPES.ADDRESS: {
      const words = value.trim().split(/\s+/);
      return words.map((word) => `${word.slice(0, 1)}${'*'.repeat(Math.max(1, word.length - 1))}`).join(' ');
    }
    case TYPES.URL:
      return value.replace(/\/\/[^/]+/, '//***');
    case TYPES.IP: {
      const parts = value.split('.');
      return parts.length === 4 ? `${parts[0]}.***.***.${parts[3]}` : '***';
    }
    default: {
      const head = value.slice(0, 2);
      return `${head}${'*'.repeat(Math.max(1, value.length - head.length))}`;
    }
  }
}

/**
 * A stable, non-reversible tag: the same value gives the same tag, so a model
 * can still follow a conversation about one customer without seeing who it is.
 * @param {string} type
 * @param {string} value
 * @param {string} salt
 * @returns {string}
 */
export function hashValue(type, value, salt = '') {
  const digest = createHash('sha256').update(`${salt}${type}:${value}`).digest('hex').slice(0, 8);
  return `${type}:${digest}`;
}

/**
 * @param {string} type
 * @param {string} value
 * @param {object} options
 * @param {string} options.policy
 * @param {{put: (type: string, value: string) => string}} [options.vault]
 * @param {string} [options.salt]
 * @param {Record<string, string>} [options.labels]
 * @returns {string}
 */
export function applyPolicy(type, value, { policy, vault, salt = '', labels = {} }) {
  switch (policy) {
    case 'label':
      return `[${labels[type] ?? type}]`;
    case 'mask':
      return maskValue(type, value);
    case 'hash':
      return hashValue(type, value, salt);
    case 'token':
      if (!vault) throw new Error('the token policy needs a vault; create one with createVault()');
      return vault.put(type, value);
    case 'remove':
      return '';
    case 'keep':
      return value;
    default:
      throw new Error(`unknown policy ${JSON.stringify(policy)}`);
  }
}
