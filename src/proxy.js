import http from 'node:http';
import { createVault, createRestorer } from './vault.js';
import { redactRequest, restoreResponse } from './redact.js';

/**
 * Local proxy for OpenAI-compatible APIs.
 *
 * Request:  read JSON -> redact every message -> forward upstream
 * Response: JSON -> restore tokens; SSE -> restore per delta, buffering a
 *           token that is split across chunks so no text is lost.
 *
 * Logs carry counts and timings only. No raw value is ever written.
 */
export function createProxyServer({
  upstream,
  mode = 'reversible',
  names = true,
  addresses = true,
  timeoutMs = 120000,
  logger = (line) => console.error(JSON.stringify(line)),
} = {}) {
  const vault = createVault();

  const server = http.createServer(async (req, res) => {
    const startedAt = Date.now();
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, upstream, vaultSize: vault.size() }));
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'only POST is proxied' }));
      return;
    }

    let raw = '';
    for await (const chunk of req) raw += chunk;

    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'request body is not JSON' }));
      logger({ ts: new Date().toISOString(), status: 400, reason: 'bad-json' });
      return;
    }

    const redacted = redactRequest(body, { vault, mode, names, addresses });
    const stream = Boolean(body.stream);
    const url = `${upstream.replace(/\/+$/, '')}${req.url.startsWith('/v1') ? req.url : `/v1${req.url}`}`;

    const headers = { 'content-type': 'application/json' };
    for (const [key, value] of Object.entries(req.headers)) {
      if (['host', 'content-length', 'content-type', 'accept-encoding'].includes(key)) continue;
      headers[key] = value;
    }

    let upstreamResponse;
    try {
      upstreamResponse = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(redacted.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'upstream failed', detail: String(err.message) }));
      logger({ ts: new Date().toISOString(), status: 502, redactions: redacted.counts, ms: Date.now() - startedAt });
      return;
    }

    if (!upstreamResponse.ok) {
      const text = await upstreamResponse.text();
      res.writeHead(upstreamResponse.status, { 'content-type': 'application/json' });
      res.end(text);
      logger({ ts: new Date().toISOString(), status: upstreamResponse.status, redactions: redacted.counts, ms: Date.now() - startedAt });
      return;
    }

    if (stream) {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      const restorer = createRestorer(vault);
      const reader = upstreamResponse.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';

      const emit = (text) => {
        if (!text) return;
        const payload = { choices: [{ index: 0, delta: { content: text }, finish_reason: null }] };
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        let boundary;
        while ((boundary = pending.indexOf('\n\n')) >= 0) {
          const event = pending.slice(0, boundary);
          pending = pending.slice(boundary + 2);
          for (const line of event.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') continue;
            let parsed;
            try {
              parsed = JSON.parse(data);
            } catch {
              continue;
            }
            for (const choice of parsed.choices ?? []) {
              const content = choice.delta?.content;
              if (typeof content === 'string' && content.length) emit(restorer.push(content));
            }
          }
        }
      }
      emit(restorer.flush());
      res.write('data: [DONE]\n\n');
      res.end();
      logger({
        ts: new Date().toISOString(),
        status: 200,
        stream: true,
        redactions: redacted.counts,
        vaultSize: vault.size(),
        ms: Date.now() - startedAt,
      });
      return;
    }

    const json = await upstreamResponse.json();
    const restored = restoreResponse(json, vault);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(restored));
    logger({
      ts: new Date().toISOString(),
      status: 200,
      stream: false,
      redactions: redacted.counts,
      vaultSize: vault.size(),
      ms: Date.now() - startedAt,
    });
  });

  return { server, vault };
}

export function startProxy(options) {
  const { server, vault } = createProxyServer(options);
  const port = options.port ?? 8787;
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ server, vault, port: server.address().port }));
  });
}
