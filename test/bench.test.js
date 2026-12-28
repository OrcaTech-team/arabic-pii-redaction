import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCorpus, scoreDocuments, CORPUS_PATH } from '../src/bench.js';

const documents = loadCorpus();

test('the corpus loads with labels', () => {
  assert.ok(documents.length >= 50, 'corpus should hold at least 50 documents');
  const labels = documents.reduce((sum, doc) => sum + doc.labels.length, 0);
  assert.ok(labels >= 100, 'corpus should hold at least 100 labels');
  assert.equal(CORPUS_PATH.endsWith('fixtures/corpus.jsonl'), true);
});

test('the default detector keeps recall high', () => {
  const score = scoreDocuments(documents, {});
  assert.ok(score.recall >= 0.99, `recall ${score.recall}`);
  assert.ok(score.precision >= 0.85, `precision ${score.precision}`);
});

test('strict mode never reports a false positive', () => {
  const score = scoreDocuments(documents, { strict: true });
  assert.equal(score.precision, 1, 'strict mode should have no false positives');
  assert.ok(score.recall >= 0.9, `strict recall ${score.recall}`);
});

test('every identifier type is covered by the corpus', () => {
  const types = new Set(documents.flatMap((doc) => doc.labels.map((label) => label.type)));
  for (const type of ['EG_NID', 'SA_ID', 'AE_EID', 'MOBILE', 'IBAN', 'CARD', 'NAME', 'ADDRESS']) {
    assert.equal(types.has(type), true, `${type} missing from the corpus`);
  }
});
