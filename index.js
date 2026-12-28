/**
 * arabic-pii-redaction — library entry point.
 *
 * Everything the CLI does is available here: the recognizers, the policy layer,
 * the session vault, text and request redaction, scanning, scoring, and the
 * OpenAI-compatible proxy.
 */
export { TYPES, TYPE_INFO } from './src/types.js';
export {
  detect,
  findAddresses,
  findCards,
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
  normalizeDigits,
  PRIORITY,
} from './src/recognizers/index.js';
export {
  egyptianCheckDigit,
  isValidEgyptianId,
  isValidSaudiId,
  isValidEmiratesId,
} from './src/recognizers/national-id.js';
export { isValidIban, IBAN_LENGTHS } from './src/recognizers/iban.js';
export { luhn } from './src/recognizers/card.js';
export { POLICIES, applyPolicy, hashValue, loadConfig, maskValue, policyFor, resolveConfig } from './src/policy.js';
export { scan, summarize } from './src/scan.js';
export { createVault, createRestorer, TOKEN_PATTERN } from './src/vault.js';
export { redactText, redactRequest, restoreResponse, DEFAULT_OPTIONS } from './src/redact.js';
export { createProxyServer, startProxy } from './src/proxy.js';
export { loadCorpus, scoreDocuments, formatScore, CORPUS_PATH, HOLDOUT_PATH } from './src/bench.js';
