/**
 * A local OpenAI-compatible proxy: redact on the way out, restore on the way in.
 *
 * Point your client at http://127.0.0.1:8787/v1 and the upstream at the real
 * API. Request bodies are redacted with the token policy, so the model sees
 * `[[PII_EMAIL_1]]`; the response is restored through the same session vault,
 * so your client sees the real value again.
 */
import http from 'node:http';
import { redactRequest, restoreResponse } from './redact.js';
import { createVault } from './vault.js';

/**
 * @typedef {object} ProxyOptions
 * @property {string} upstream   base URL, e.g. https://api.openai.com/v1
 * @property {number} [port]
 * @property {import('./policy.js').PolicyConfig} [config]
 * @property {(line: string) => void} [log]
 */

/**
 * @param {ProxyOptions} options
 * @returns {http.Server}
 */
export function createProxyServer({ upstream, config, log = () => {} }) {
  const base = upstream.replace(/\/$/, '');
  const vault = createVault();

  const server = http.createServer((request, response) => {
    /** @type {Buffer[]} */
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', async () => {
      const body = Buffer.concat(chunks).toString('utf8');
      let forwardBody = body;
      /** @type {Record<string, number>} */
      let counts = {};
      if (body) {
        try {
          const parsed = JSON.parse(body);
          const result = redactRequest(parsed, { config, vault });
          forwardBody = JSON.stringify(result.body);
          counts = result.counts;
        } catch {
          // Not JSON: forward untouched, but say so in the log.
          log('request body was not JSON; forwarded unchanged');
        }
      }
      const target = new URL(request.url ?? '/', base);
      try {
        const upstreamResponse = await fetch(target, {
          method: request.method,
          headers: { 'content-type': request.headers['content-type'] ?? 'application/json' },
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : forwardBody,
        });
        const text = await upstreamResponse.text();
        let restored = text;
        try {
          restored = JSON.stringify(restoreResponse(JSON.parse(text), vault));
        } catch {
          restored = text;
        }
        response.writeHead(upstreamResponse.status, { 'content-type': 'application/json' });
        response.end(restored);
        log(`proxied ${request.method} ${target.pathname} redacted ${JSON.stringify(counts)}`);
      } catch (error) {
        response.writeHead(502, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: error instanceof Error ? error.message : String(error) } }));
        log(`upstream failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  });
  return server;
}

/**
 * @param {ProxyOptions} options
 * @returns {{server: http.Server, close: () => Promise<void>}}
 */
export function startProxy(options) {
  const server = createProxyServer(options);
  server.listen(options.port ?? 8787);
  return {
    server,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
