const TOKEN_RE = /\[\[PII_([A-Z_]+)_(\d+)\]\]/g;

export const TOKEN_PATTERN = TOKEN_RE;

/**
 * Session vault: token -> original value, with a TTL and a size cap.
 * It lives in memory only. Nothing is written to disk.
 */
export function createVault({ ttlMs = 30 * 60 * 1000, max = 5000, now = () => Date.now() } = {}) {
  const entries = new Map();
  const counters = new Map();

  function sweep() {
    const current = now();
    for (const [token, entry] of entries) if (entry.expiresAt <= current) entries.delete(token);
  }

  return {
    /** @param {string} type @param {string} value */
    put(type, value) {
      sweep();
      const next = (counters.get(type) ?? 0) + 1;
      counters.set(type, next);
      const token = `[[PII_${type}_${next}]]`;
      entries.set(token, { value, type, expiresAt: now() + ttlMs });
      if (entries.size > max) {
        const oldest = entries.keys().next().value;
        entries.delete(oldest);
      }
      return token;
    },
    /** @param {string} token @returns {string | null} */
    get(token) {
      /** @type {{value: string, type: string, expiresAt: number} | undefined} */
      const entry = entries.get(token);
      if (!entry) return null;
      if (entry.expiresAt <= now()) {
        entries.delete(token);
        return null;
      }
      return entry.value;
    },
    size() {
      return entries.size;
    },
    /** Put every token in a string back to its original value. */
    /** @param {string} text @returns {string} */
    restore(text) {
      if (typeof text !== 'string') return text;
      return text.replace(TOKEN_RE, (/** @type {string} */ token) => {
        const entry = entries.get(token);
        return entry && entry.expiresAt > now() ? entry.value : token;
      });
    },
    clear() {
      entries.clear();
      counters.clear();
    },
  };
}

/**
 * Streaming-safe restorer. Holds back a partial token so a token split across
 * two SSE chunks is still replaced, and never drops text on flush.
 */
/**
 * @param {ReturnType<typeof createVault>} vault
 * @param {{maxTokenLength?: number}} [options]
 */
export function createRestorer(vault, { maxTokenLength = 40 } = {}) {
  let buffer = '';

  /** @param {boolean} final @returns {string} */
  function drain(final) {
    let out = '';
    for (;;) {
      TOKEN_RE.lastIndex = 0;
      const match = TOKEN_RE.exec(buffer);
      if (match) {
        out += buffer.slice(0, match.index);
        const original = vault.get(match[0]);
        out += original ?? match[0];
        buffer = buffer.slice(match.index + match[0].length);
        continue;
      }
      if (final) {
        out += buffer;
        buffer = '';
      } else {
        const partial = buffer.lastIndexOf('[[');
        if (partial >= 0 && buffer.length - partial < maxTokenLength) {
          out += buffer.slice(0, partial);
          buffer = buffer.slice(partial);
        } else {
          out += buffer;
          buffer = '';
        }
      }
      break;
    }
    return out;
  }

  return {
    /** @param {string} chunk @returns {string} */
    push(chunk) {
      buffer += chunk;
      return drain(false);
    },
    flush() {
      return drain(true);
    },
  };
}
