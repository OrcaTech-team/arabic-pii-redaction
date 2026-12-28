import assert from 'node:assert/strict';
import test from 'node:test';
import { scan, summarize } from '../src/scan.js';

const SAMPLE = 'موبايل 01065701624 وبريد salem@example.com وموقع https://example.com/x';

test('scan reports every finding with its policy', () => {
  const result = scan(SAMPLE, { config: { default: 'mask', types: { EMAIL: 'hash' } } });
  assert.equal(result.total, 3);
  assert.deepEqual(result.counts, { MOBILE: 1, EMAIL: 1, URL: 1 });
  const email = result.findings.find((finding) => finding.type === 'EMAIL');
  assert.equal(email?.policy, 'hash');
  assert.equal(email?.recognizer, 'email');
  assert.equal(result.findings.find((finding) => finding.type === 'URL')?.policy, 'mask');
});

test('scan honours only and skip', () => {
  assert.deepEqual(scan(SAMPLE, { only: ['EMAIL'] }).counts, { EMAIL: 1 });
  assert.deepEqual(scan(SAMPLE, { skip: ['EMAIL', 'URL'] }).counts, { MOBILE: 1 });
});

test('summarize groups by type', () => {
  const result = scan('01065701624 و01065701625');
  assert.deepEqual(summarize(result.findings), { MOBILE: 2 });
});

test('a clean text has no findings', () => {
  const result = scan('الاجتماع يوم الأحد الساعة العاشرة.');
  assert.equal(result.total, 0);
  assert.deepEqual(result.counts, {});
});
