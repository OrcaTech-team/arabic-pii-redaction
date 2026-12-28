import test from 'node:test';
import assert from 'node:assert/strict';
import { redactText, redactRequest, restoreResponse } from '../src/redact.js';
import { createVault } from '../src/vault.js';

const TICKET = 'العميل أحمد محمود، موبايل 01012345678، والآيبان EG380019000500000000263180002.';

test('reversible mode round trips the original text', () => {
  const vault = createVault();
  const redacted = redactText(TICKET, { vault, mode: 'reversible' });
  assert.match(redacted.text, /\[\[PII_NAME_1\]\]/);
  assert.match(redacted.text, /\[\[PII_MOBILE_1\]\]/);
  assert.doesNotMatch(redacted.text, /01012345678/);
  assert.equal(restoreResponse(redacted.text, vault), TICKET);
});

test('non-reversible mode leaves no way back', () => {
  const redacted = redactText(TICKET, { mode: 'non-reversible' });
  assert.match(redacted.text, /\[REDACTED:MOBILE\]/);
  assert.equal(redacted.vault.size(), 0);
});

test('counts and findings never carry a raw value', () => {
  const redacted = redactText(TICKET);
  const serialized = JSON.stringify({ counts: redacted.counts, findings: redacted.findings });
  assert.doesNotMatch(serialized, /01012345678/);
  assert.doesNotMatch(serialized, /أحمد/);
  assert.equal(redacted.counts.MOBILE, 1);
  assert.equal(redacted.findings[0].length > 0, true);
});

test('a request body is redacted everywhere a string lives', () => {
  const vault = createVault();
  const body = {
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'answer in Arabic' },
      { role: 'user', content: TICKET },
      { role: 'user', content: [{ type: 'text', text: TICKET }] },
    ],
    temperature: 0.2,
  };
  const result = redactRequest(body, { vault });
  assert.equal(result.counts.MOBILE, 2);
  assert.doesNotMatch(JSON.stringify(result.body), /01012345678/);
  assert.equal(result.body.model, 'gpt-4o-mini');
  assert.equal(result.body.temperature, 0.2);
  assert.equal(result.body.messages[0].content, 'answer in Arabic');
});

test('strict mode is threaded through redaction', () => {
  const text = 'الرقم القومي 29001011234560';
  const soft = redactText(text, { mode: 'non-reversible' });
  const strict = redactText(text, { mode: 'non-reversible', strict: true });
  assert.match(soft.text, /REDACTED/);
  assert.equal(strict.text, text);
});

test('redaction leaves ordinary Arabic prose alone', () => {
  const text = 'الطلب اتأخر ثلاثة أيام والمندوب مش بيرد على التليفون، محتاج حد يتابع.';
  const redacted = redactText(text, { mode: 'non-reversible' });
  assert.equal(redacted.text, text);
});
