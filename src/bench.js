import fs from 'node:fs';
import path from 'node:path';
import { detect } from './recognizers.js';

export const CORPUS_PATH = path.resolve(import.meta.dirname, '..', 'fixtures', 'corpus.jsonl');

export function loadCorpus(file = CORPUS_PATH) {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/**
 * Span-level scoring: a prediction counts when it overlaps a label of the same
 * type. Everything else is a false positive, and every unmatched label is a
 * false negative.
 */
export function scoreDocuments(documents, options = {}) {
  const perType = {};
  let tp = 0;
  let fp = 0;
  let fn = 0;

  for (const doc of documents) {
    const predicted = detect(doc.text, options);
    const used = new Set();
    for (const prediction of predicted) {
      const bucket = (perType[prediction.type] ??= { tp: 0, fp: 0, fn: 0 });
      const match = doc.labels.find((label, index) => !used.has(index) && label.type === prediction.type && overlaps(label, prediction));
      if (match) {
        used.add(doc.labels.indexOf(match));
        bucket.tp++;
        tp++;
      } else {
        bucket.fp++;
        fp++;
      }
    }
    for (const [index, label] of doc.labels.entries()) {
      if (used.has(index)) continue;
      const bucket = (perType[label.type] ??= { tp: 0, fp: 0, fn: 0 });
      bucket.fn++;
      fn++;
    }
  }

  const ratio = (a, b) => (b === 0 ? (a === 0 ? 1 : 0) : a / b);
  const table = Object.entries(perType)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, counts]) => ({
      type,
      ...counts,
      precision: ratio(counts.tp, counts.tp + counts.fp),
      recall: ratio(counts.tp, counts.tp + counts.fn),
    }));

  return {
    documents: documents.length,
    tp,
    fp,
    fn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    table,
  };
}

export function formatScore(score) {
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const lines = [];
  lines.push('type              tp   fp   fn   precision   recall');
  for (const row of score.table) {
    lines.push(
      `${row.type.padEnd(16)} ${String(row.tp).padStart(3)}  ${String(row.fp).padStart(3)}  ${String(row.fn).padStart(3)}   ${pct(row.precision).padStart(7)}   ${pct(row.recall).padStart(6)}`
    );
  }
  lines.push('');
  lines.push(
    `overall           ${String(score.tp).padStart(3)}  ${String(score.fp).padStart(3)}  ${String(score.fn).padStart(3)}   ${pct(score.precision).padStart(7)}   ${pct(score.recall).padStart(6)}`
  );
  lines.push(`documents ${score.documents} · F1 ${pct(score.f1)}`);
  return lines.join('\n');
}
