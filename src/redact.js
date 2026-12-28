import { detect, TYPES } from './recognizers.js';
import { createVault } from './vault.js';

export { TYPES };

export const DEFAULT_OPTIONS = { names: true, addresses: true, mode: 'reversible', strict: false };

/**
 * Redact one string. Returns the new text plus counts, never the raw values.
 */
export function redactText(text, { vault = createVault(), mode = 'reversible', names = true, addresses = true, strict = false } = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    return { text, findings: [], counts: {}, vault };
  }

  const spans = detect(text, { names, addresses, strict });
  if (spans.length === 0) return { text, findings: [], counts: {}, vault };

  let output = '';
  let cursor = 0;
  const findings = [];
  const counts = {};

  for (const span of spans) {
    output += text.slice(cursor, span.start);
    const original = text.slice(span.start, span.end);
    const token = mode === 'reversible' ? vault.put(span.type, original) : `[REDACTED:${span.type}]`;
    output += token;
    cursor = span.end;
    findings.push({ type: span.type, valid: span.valid !== false, length: original.length });
    counts[span.type] = (counts[span.type] ?? 0) + 1;
  }
  output += text.slice(cursor);

  return { text: output, findings, counts, vault };
}

/** Walk an OpenAI-compatible request body and redact every message content. */
export function redactRequest(body, options = {}) {
  const vault = options.vault ?? createVault();
  const totals = {};
  const visit = (value) => {
    if (typeof value === 'string') {
      const result = redactText(value, { ...options, vault });
      for (const [type, count] of Object.entries(result.counts)) totals[type] = (totals[type] ?? 0) + count;
      return result.text;
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object') {
      const next = {};
      for (const [key, child] of Object.entries(value)) next[key] = visit(child);
      return next;
    }
    return value;
  };

  const nextBody = { ...body };
  if (Array.isArray(body.messages)) {
    nextBody.messages = body.messages.map((message) => ({
      ...message,
      content: message && typeof message.content !== 'undefined' ? visit(message.content) : message?.content,
    }));
  }
  if (typeof body.prompt === 'string') nextBody.prompt = visit(body.prompt);
  if (typeof body.input === 'string') nextBody.input = visit(body.input);

  return { body: nextBody, counts: totals, vault };
}

/** Restore tokens in a full response body (non-streaming). */
export function restoreResponse(body, vault) {
  const visit = (value) => {
    if (typeof value === 'string') {
      return value.replace(/\[\[PII_[A-Z_]+_\d+\]\]/g, (token) => vault.get(token) ?? token);
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object') {
      const next = {};
      for (const [key, child] of Object.entries(value)) next[key] = visit(child);
      return next;
    }
    return value;
  };
  return visit(body);
}
