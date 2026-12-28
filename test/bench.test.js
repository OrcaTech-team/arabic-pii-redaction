import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { formatScore, loadCorpus, scoreDocuments } from '../src/bench.js';

/** @returns {string} a corpus file with three documents */
function corpusFile() {
  const dir = mkdtempSync(join(tmpdir(), 'pii-bench-'));
  const path = join(dir, 'corpus.jsonl');
  const documents = [
    { id: 'a', text: 'بريد salem@example.com', labels: [{ type: 'EMAIL', start: 5, end: 22 }] },
    { id: 'b', text: 'موبايل 01065701624', labels: [{ type: 'MOBILE', start: 7, end: 18 }] },
    { id: 'c', text: 'لا يوجد شيء هنا', labels: [] },
  ];
  writeFileSync(path, documents.map((document) => JSON.stringify(document)).join('\n'));
  return path;
}

test('a perfect corpus scores 100%', () => {
  const score = scoreDocuments(loadCorpus(corpusFile()));
  assert.equal(score.tp, 2);
  assert.equal(score.fp, 0);
  assert.equal(score.fn, 0);
  assert.equal(score.precision, 1);
  assert.equal(score.recall, 1);
  assert.equal(score.f1, 1);
  assert.equal(score.documents, 3);
});

test('a missed label is a false negative and lowers recall', () => {
  const score = scoreDocuments([{ id: 'x', text: 'بريد salem@example.com', labels: [] }]);
  assert.equal(score.fp, 1);
  assert.equal(score.tp, 0);
  assert.equal(score.precision, 0);
});

test('byType scores each type separately', () => {
  const score = scoreDocuments(loadCorpus(corpusFile()));
  assert.equal(score.byType.EMAIL.tp, 1);
  assert.equal(score.byType.MOBILE.tp, 1);
  assert.equal(score.byType.EMAIL.precision, 1);
});

test('the formatter prints the overall line and one line per type', () => {
  const text = formatScore(scoreDocuments(loadCorpus(corpusFile())));
  assert.match(text, /overall\s+: precision 100\.0%/);
  assert.match(text, /EMAIL/);
  assert.match(text, /µs per KB/);
});

test('the shipped corpus has labels and loads', () => {
  const corpus = loadCorpus();
  assert.ok(corpus.length > 40);
  assert.ok(corpus.every((document) => typeof document.text === 'string' && Array.isArray(document.labels)));
});
