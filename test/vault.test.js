import test from 'node:test';
import assert from 'node:assert/strict';
import { createVault, createRestorer } from '../src/vault.js';

test('tokens carry the type and a counter', () => {
  const vault = createVault();
  assert.equal(vault.put('MOBILE', '01012345678'), '[[PII_MOBILE_1]]');
  assert.equal(vault.put('MOBILE', '01098765432'), '[[PII_MOBILE_2]]');
  assert.equal(vault.put('NAME', 'أحمد محمود'), '[[PII_NAME_1]]');
});

test('the vault returns the original value and forgets it after the TTL', () => {
  let clock = 0;
  const vault = createVault({ ttlMs: 1000, now: () => clock });
  const token = vault.put('IBAN', 'EG380019000500000000263180002');
  assert.equal(vault.get(token), 'EG380019000500000000263180002');
  clock = 1500;
  assert.equal(vault.get(token), null);
});

test('the vault is capped and drops the oldest entry', () => {
  const vault = createVault({ max: 2 });
  const first = vault.put('MOBILE', '01012345678');
  vault.put('MOBILE', '01098765432');
  vault.put('MOBILE', '01055555555');
  assert.equal(vault.get(first), null);
  assert.equal(vault.size(), 2);
});

test('an unknown token resolves to null, never to another value', () => {
  const vault = createVault();
  assert.equal(vault.get('[[PII_MOBILE_9]]'), null);
});

test('the streaming restorer holds a token split across chunks', () => {
  const vault = createVault();
  const token = vault.put('MOBILE', '01012345678');
  const restorer = createRestorer(vault);
  const half = Math.floor(token.length / 2);
  const first = restorer.push(`call me on ${token.slice(0, half)}`);
  const second = restorer.push(`${token.slice(half)} now`);
  const rest = restorer.flush();
  assert.equal(first, 'call me on ');
  assert.equal(`${second}${rest}`, '01012345678 now');
});

test('the streaming restorer keeps text that only looks like a token', () => {
  const vault = createVault();
  const restorer = createRestorer(vault);
  const out = `${restorer.push('a [[bracket]] here')}${restorer.flush()}`;
  assert.equal(out, 'a [[bracket]] here');
});
