import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createProxyServer } from '../src/proxy.js';

/**
 * A stand-in for the provider: echoes back what it received, so the test can
 * prove the model never saw the phone number and the client still gets it back.
 */
/**
 * Close an HTTP server, dropping keep-alive sockets first: a plain close() waits
 * for the client connection, and the test would hang instead of failing.
 * @param {import('node:http').Server} server
 */
function closeServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function fakeUpstream() {
  /** @type {string[]} */
  const seen = [];
  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      seen.push(body);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content: body } }] }));
    });
  });
  return { server, seen };
}

test('the proxy redacts on the way out and restores on the way in', async () => {
  const upstream = fakeUpstream();
  await new Promise((resolve) => upstream.server.listen(0, resolve));
  const upstreamPort = upstream.server.address().port;

  /** @type {string[]} */
  const log = [];
  const proxy = createProxyServer({
    upstream: `http://127.0.0.1:${upstreamPort}/v1`,
    port: 0,
    log: (line) => log.push(line),
  });
  await new Promise((resolve) => proxy.listen(0, resolve));
  const proxyPort = proxy.address().port;

  try {
    const response = await fetch(`http://127.0.0.1:${proxyPort}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'موبايل 01065701624' }] }),
    });
    const payload = await response.json();

    assert.equal(upstream.seen.length, 1);
    assert.doesNotMatch(upstream.seen[0], /01065701624/, 'the model must not see the number');
    assert.match(upstream.seen[0], /\[\[PII_MOBILE_1\]\]/);
    assert.match(payload.choices[0].message.content, /01065701624/, 'the client gets the value back');
    assert.ok(log.some((line) => line.includes('proxied')));
  } finally {
    await closeServer(proxy);
    await closeServer(upstream.server);
  }
});

test('a broken upstream becomes a 502 with a JSON error', async () => {
  const proxy = createProxyServer({ upstream: 'http://127.0.0.1:1/v1', port: 0 });
  await new Promise((resolve) => proxy.listen(0, resolve));
  const proxyPort = proxy.address().port;
  try {
    const response = await fetch(`http://127.0.0.1:${proxyPort}/v1/chat/completions`, { method: 'POST', body: '{}' });
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.ok(payload.error.message);
  } finally {
    await closeServer(proxy);
  }
});

test('a non-JSON body is forwarded untouched and logged', async () => {
  const upstream = fakeUpstream();
  await new Promise((resolve) => upstream.server.listen(0, resolve));
  const upstreamPort = upstream.server.address().port;
  /** @type {string[]} */
  const log = [];
  const proxy = createProxyServer({
    upstream: `http://127.0.0.1:${upstreamPort}/v1`,
    port: 0,
    log: (line) => log.push(line),
  });
  await new Promise((resolve) => proxy.listen(0, resolve));
  const proxyPort = proxy.address().port;
  try {
    await fetch(`http://127.0.0.1:${proxyPort}/v1/chat/completions`, { method: 'POST', body: 'not json' });
    assert.equal(upstream.seen[0], 'not json');
    assert.ok(log.some((line) => line.includes('not JSON')));
  } finally {
    await closeServer(proxy);
    await closeServer(upstream.server);
  }
});
