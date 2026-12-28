import assert from 'node:assert/strict';
import test from 'node:test';
import { redactRequest, redactText, restoreResponse } from '../src/redact.js';
import { createVault } from '../src/vault.js';

const SAMPLE = 'العميل سالم الحمادي، موبايل 01065701624، بريد salem@example.com، تاريخ الميلاد 1985-03-12.';

test('label policy replaces every value with a type label', () => {
  const result = redactText(SAMPLE, { policy: 'label' });
  assert.match(result.text, /\[NAME\]/);
  assert.match(result.text, /\[MOBILE\]/);
  assert.match(result.text, /\[EMAIL\]/);
  assert.match(result.text, /\[DOB\]/);
  assert.doesNotMatch(result.text, /01065701624/);
  assert.doesNotMatch(result.text, /salem@example\.com/);
  assert.deepEqual(result.counts, { NAME: 1, MOBILE: 1, EMAIL: 1, DOB: 1 });
});

test('findings never carry the raw value', () => {
  const result = redactText(SAMPLE, { policy: 'mask' });
  const serialized = JSON.stringify(result.findings);
  assert.doesNotMatch(serialized, /01065701624/);
  assert.doesNotMatch(serialized, /salem@example\.com/);
  assert.deepEqual(Object.keys(result.findings[0]).sort(), [
    'confidence',
    'end',
    'policy',
    'recognizer',
    'start',
    'type',
    'valid',
  ]);
});

test('token policy is reversible through the vault', () => {
  const vault = createVault();
  const result = redactText(SAMPLE, { policy: 'token', vault });
  assert.match(result.text, /\[\[PII_MOBILE_1\]\]/);
  const restored = vault.restore(result.text);
  assert.equal(restored, SAMPLE);
});

test('legacy mode names still work', () => {
  const reversible = redactText(SAMPLE, { mode: 'reversible', vault: createVault() });
  assert.match(reversible.text, /\[\[PII_/);
  const fixed = redactText(SAMPLE, { mode: 'non-reversible' });
  assert.match(fixed.text, /\[EMAIL\]/);
});

test('a config file shape is honoured', () => {
  const result = redactText(SAMPLE, { config: { default: 'mask', types: { EMAIL: 'hash' }, allow: ['DOB'] } });
  assert.match(result.text, /EMAIL:[0-9a-f]{8}/);
  assert.match(result.text, /1985-03-12/, 'allow keeps the date');
  assert.match(result.text, /\*\*\*\*\*\*\*\*624/);
});

test('empty input comes back untouched', () => {
  const result = redactText('');
  assert.equal(result.text, '');
  assert.deepEqual(result.findings, []);
});

test('request bodies are redacted and responses restored', () => {
  const vault = createVault();
  const body = { model: 'x', messages: [{ role: 'user', content: SAMPLE }], temperature: 0 };
  const result = redactRequest(body, { policy: 'token', vault });
  assert.match(result.body.messages[0].content, /\[\[PII_EMAIL_1\]\]/);
  assert.equal(result.body.temperature, 0);
  assert.equal(result.counts.EMAIL, 1);

  const answer = { choices: [{ message: { content: 'تواصل مع [[PII_EMAIL_1]]' } }] };
  const restored = restoreResponse(answer, vault);
  assert.equal(restored.choices[0].message.content, 'تواصل مع salem@example.com');
});
