/**
 * arabic-pii-redaction — library entry point.
 *
 * Everything the CLI does is available here: the recognizers, the session
 * vault, text and request redaction, and the OpenAI-compatible proxy.
 */
export {
  TYPES,
  detect,
  findStructured,
  findNames,
  findAddresses,
  egyptianCheckDigit,
  isValidEgyptianId,
  isValidSaudiId,
  isValidEmiratesId,
  isValidIban,
  luhn,
  IBAN_LENGTHS,
} from './src/recognizers.js';
export { createVault, createRestorer, TOKEN_PATTERN } from './src/vault.js';
export { redactText, redactRequest, restoreResponse, DEFAULT_OPTIONS } from './src/redact.js';
export { createProxyServer, startProxy } from './src/proxy.js';
export { loadCorpus, scoreDocuments, formatScore, CORPUS_PATH } from './src/bench.js';
