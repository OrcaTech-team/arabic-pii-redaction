import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const CLI = new URL('../src/cli.js', import.meta.url).pathname;

/**
 * @param {string[]} args
 * @param {string} [input]
 */
function run(args, input) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', input: input ?? '' });
}

test('scan --json reports findings and counts', () => {
  const result = run(['scan', 'موبايل 01065701624', '--json']);
  assert.equal(result.status, 0);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.total, 1);
  assert.equal(payload.counts.MOBILE, 1);
  assert.equal(payload.findings[0].type, 'MOBILE');
});

test('scan --fail-on-findings exits 1, and 0 when clean', () => {
  assert.equal(run(['scan', 'موبايل 01065701624', '--fail-on-findings']).status, 1);
  assert.equal(run(['scan', 'نص عادي بدون بيانات']).status, 0);
});

test('redact prints the redacted text and never the value', () => {
  const result = run(['redact', 'بريد salem@example.com', '--policy', 'label']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[EMAIL\]/);
  assert.doesNotMatch(result.stdout, /salem@example\.com/);
});

test('redact --counts prints only the counts', () => {
  const result = run(['redact', 'بريد salem@example.com وموبايل 01065701624', '--counts']);
  assert.deepEqual(JSON.parse(result.stdout), { EMAIL: 1, MOBILE: 1 });
});

test('redact reads a file and writes one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pii-cli-'));
  const input = join(dir, 'in.txt');
  const output = join(dir, 'out.txt');
  writeFileSync(input, 'بريد salem@example.com');
  const result = run(['redact', '--file', input, '--out', output, '--policy', 'mask']);
  assert.equal(result.status, 0);
  assert.match(readFileSync(output, 'utf8'), /s\*\*\*@e\*\*\*\.com/);
});

test('a policy config file drives the output', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pii-cfg-'));
  const config = join(dir, 'pii.json');
  writeFileSync(config, JSON.stringify({ default: 'hash' }));
  const result = run(['redact', 'بريد salem@example.com', '--config', config]);
  assert.match(result.stdout, /EMAIL:[0-9a-f]{8}/);
});

test('types lists every type, as text and as JSON', () => {
  const text = run(['types']);
  assert.match(text.stdout, /EG_NID/);
  const json = run(['types', '--json']);
  const payload = JSON.parse(json.stdout);
  assert.ok(payload.length >= 18);
  assert.ok(payload.every((entry) => entry.type && entry.description));
});

test('policy shows the resolved config', () => {
  const result = run(['policy', '--json']);
  assert.equal(JSON.parse(result.stdout).defaultPolicy, 'label');
});

test('bench scores the shipped corpus', () => {
  const result = run(['bench', '--json']);
  const score = JSON.parse(result.stdout);
  assert.ok(score.documents > 40);
  assert.ok(score.recall > 0.9);
  assert.match(run(['bench']).stdout, /precision/);
});

test('demo shows the same text under four policies', () => {
  const result = run(['demo']);
  for (const policy of ['label', 'mask', 'hash', 'token']) assert.match(result.stdout, new RegExp(`${policy}`));
});

test('bad usage exits 2 with a message', () => {
  const unknown = run(['nonsense']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown command/);
  const missingValue = run(['scan', '--policy']);
  assert.equal(missingValue.status, 2);
  assert.match(missingValue.stderr, /needs a value/);
  const proxy = run(['proxy']);
  assert.equal(proxy.status, 2);
  assert.match(proxy.stderr, /--upstream/);
});

test('help and version', () => {
  assert.match(execFileSync(process.execPath, [CLI, 'help'], { encoding: 'utf8' }), /Usage/);
  assert.match(execFileSync(process.execPath, [CLI, '--version'], { encoding: 'utf8' }), /^1\.0\.0/);
});

test('stdin works when no text argument is given', () => {
  const result = run(['scan', '--json'], 'بريد salem@example.com');
  assert.equal(JSON.parse(result.stdout).counts.EMAIL, 1);
});
