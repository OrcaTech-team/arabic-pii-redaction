import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startProxy } from '../src/proxy.js';

const PHONE = '01012345678';
const TICKET = `العميل أحمد محمود، موبايل ${PHONE}.`;

function startFakeUpstream(handler) {
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    handler(JSON.parse(raw), res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const stop = (server) => {
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  server.close();
};

const tokenIn = (body) => {
  const content = body.messages.map((message) => message.content).join(' ');
  const match = /\[\[PII_MOBILE_\d+\]\]/.exec(content);
  return match ? match[0] : null;
};

test('the proxy redacts the request and restores a JSON response', async () => {
  let seen = null;
  const upstream = await startFakeUpstream((body, res) => {
    seen = body;
    const token = tokenIn(body);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: `تمام، هكلمه على ${token}` } }] }));
  });
  const proxy = await startProxy({ upstream: `http://127.0.0.1:${upstream.port}`, port: 0, logger: () => {} });

  const response = await fetch(`http://127.0.0.1:${proxy.port}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'test', messages: [{ role: 'user', content: TICKET }] }),
  });
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.doesNotMatch(JSON.stringify(seen), /01012345678/, 'the upstream must never see the raw number');
  assert.equal(payload.choices[0].message.content, `تمام، هكلمه على ${PHONE}`);

  stop(proxy.server);
  stop(upstream.server);
});

test('the proxy restores a token split across two SSE chunks', async () => {
  const upstream = await startFakeUpstream((body, res) => {
    const token = tokenIn(body);
    const half = Math.floor(token.length / 2);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'الرقم هو ' + token.slice(0, half) } }] })}\n\n`);
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: token.slice(half) + ' ومتاح' } }] })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  });
  const proxy = await startProxy({ upstream: `http://127.0.0.1:${upstream.port}`, port: 0, logger: () => {} });

  const response = await fetch(`http://127.0.0.1:${proxy.port}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'test', stream: true, messages: [{ role: 'user', content: TICKET }] }),
  });
  const text = await response.text();
  const deltas = text
    .split('\n\n')
    .filter((event) => event.startsWith('data: ') && !event.includes('[DONE]'))
    .map((event) => JSON.parse(event.slice(6)).choices[0].delta.content);

  assert.equal(deltas.join(''), `الرقم هو ${PHONE} ومتاح`);
  for (const delta of deltas) assert.doesNotMatch(delta, /\[\[PII_/, 'no token fragment may reach the client');

  stop(proxy.server);
  stop(upstream.server);
});

test('the proxy logs counts, never values', async () => {
  const lines = [];
  const upstream = await startFakeUpstream((body, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
  });
  const proxy = await startProxy({
    upstream: `http://127.0.0.1:${upstream.port}`,
    port: 0,
    logger: (line) => lines.push(JSON.stringify(line)),
  });

  await fetch(`http://127.0.0.1:${proxy.port}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'test', messages: [{ role: 'user', content: TICKET }] }),
  });

  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /01012345678/);
  assert.match(lines[0], /"redactions":\{[^}]*"MOBILE":1/);

  stop(proxy.server);
  stop(upstream.server);
});

test('health reports the upstream and the vault size', async () => {
  const upstream = await startFakeUpstream((body, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
  const proxy = await startProxy({ upstream: `http://127.0.0.1:${upstream.port}`, port: 0, logger: () => {} });
  const health = await (await fetch(`http://127.0.0.1:${proxy.port}/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(typeof health.vaultSize, 'number');
  stop(proxy.server);
  stop(upstream.server);
});
