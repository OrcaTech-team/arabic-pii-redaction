import assert from 'node:assert/strict';
import test from 'node:test';
import { applyPolicy, hashValue, maskValue, policyFor, resolveConfig } from '../src/policy.js';
import { createVault } from '../src/vault.js';
import { TYPES } from '../src/types.js';

test('the default policy is label', () => {
  const config = resolveConfig({});
  assert.equal(config.defaultPolicy, 'label');
  assert.equal(policyFor(config, TYPES.EMAIL), 'label');
});

test('per-type overrides and allow', () => {
  const config = resolveConfig({ default: 'mask', types: { EMAIL: 'hash' }, allow: ['URL'] });
  assert.equal(policyFor(config, TYPES.EMAIL), 'hash');
  assert.equal(policyFor(config, TYPES.MOBILE), 'mask');
  assert.equal(policyFor(config, TYPES.URL), 'keep');
});

test('unknown policy, type and allow entry are errors', () => {
  assert.throws(() => resolveConfig({ default: 'blur' }), /unknown policy/);
  assert.throws(() => resolveConfig({ types: { NOPE: 'mask' } }), /unknown type/);
  assert.throws(() => resolveConfig({ types: { EMAIL: 'blur' } }), /unknown policy/);
  assert.throws(() => resolveConfig({ allow: ['NOPE'] }), /unknown type/);
});

test('mask keeps shape and drops the value', () => {
  assert.equal(maskValue(TYPES.EMAIL, 'salem@example.com'), 's***@e***.com');
  assert.equal(maskValue(TYPES.MOBILE, '01065701624'), '********624');
  assert.equal(maskValue(TYPES.CARD, '4111111111111111'), '************1111');
  assert.equal(maskValue(TYPES.EG_NID, '25705130725501'), '************01');
  assert.equal(maskValue(TYPES.NAME, 'سالم الحمادي'), 'س*** ا******');
  assert.equal(maskValue(TYPES.IP, '10.0.0.7'), '10.***.***.7');
  assert.equal(maskValue(TYPES.URL, 'https://example.com/x'), 'https://***/x');
  assert.equal(maskValue(TYPES.DOB, '1985-03-12'), '19********');
});

test('hash is stable, salted, and type-scoped', () => {
  const a = hashValue(TYPES.EMAIL, 'salem@example.com');
  const b = hashValue(TYPES.EMAIL, 'salem@example.com');
  assert.equal(a, b);
  assert.notEqual(a, hashValue(TYPES.EMAIL, 'salem@example.com', 'pepper'));
  assert.notEqual(a, hashValue(TYPES.MOBILE, 'salem@example.com'));
  assert.match(a, /^EMAIL:[0-9a-f]{8}$/);
});

test('applyPolicy covers every policy', () => {
  const vault = createVault();
  assert.equal(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'label' }), '[EMAIL]');
  assert.equal(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'label', labels: { EMAIL: 'بريد' } }), '[بريد]');
  assert.equal(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'mask' }), 'a***@b.co');
  assert.match(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'hash' }), /^EMAIL:/);
  assert.match(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'token', vault }), /^\[\[PII_EMAIL_1\]\]$/);
  assert.equal(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'remove' }), '');
  assert.equal(applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'keep' }), 'a@b.co');
});

test('the token policy needs a vault, and an unknown policy throws', () => {
  assert.throws(() => applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'token' }), /needs a vault/);
  assert.throws(() => applyPolicy(TYPES.EMAIL, 'a@b.co', { policy: 'blur' }), /unknown policy/);
});
