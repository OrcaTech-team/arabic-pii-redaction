/**
 * Scoring: how good is the detector, per type, on a labelled corpus.
 *
 * A corpus line is `{id, text, labels: [{type, start, end}]}`. A predicted span
 * counts as a true positive when it has the same type and overlaps a label; a
 * label with no prediction is a false negative; a prediction with no label is a
 * false positive. Precision is the number that matters for a redaction tool in
 * front of an LLM (a false positive costs a token), recall is the number that
 * matters for compliance (a false negative costs a record).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { detect } from './recognizers/index.js';

export const CORPUS_PATH = fileURLToPath(new URL('../fixtures/corpus.jsonl', import.meta.url));
export const HOLDOUT_PATH = fileURLToPath(new URL('../fixtures/holdout.jsonl', import.meta.url));

/**
 * @typedef {object} Label
 * @property {string} type
 * @property {number} start
 * @property {number} end
 *
 * @typedef {object} CorpusDocument
 * @property {string} id
 * @property {string} text
 * @property {Label[]} labels
 *
 * @typedef {object} TypeScore
 * @property {number} tp
 * @property {number} fp
 * @property {number} fn
 * @property {number} precision
 * @property {number} recall
 * @property {number} f1
 *
 * @typedef {object} Score
 * @property {number} documents
 * @property {number} labels
 * @property {number} predicted
 * @property {number} tp
 * @property {number} fp
 * @property {number} fn
 * @property {number} precision
 * @property {number} recall
 * @property {number} f1
 * @property {Record<string, TypeScore>} byType
 * @property {number} microSecondsPerKb
 * @property {number} characters
 */

/**
 * @param {string} path
 * @returns {CorpusDocument[]}
 */
export function loadCorpus(path = CORPUS_PATH) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

/**
 * @param {number} tp
 * @param {number} fp
 * @param {number} fn
 * @returns {TypeScore}
 */
function scoreOf(tp, fp, fn) {
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { tp, fp, fn, precision, recall, f1 };
}

/**
 * @param {CorpusDocument[]} documents
 * @param {{strict?: boolean, names?: boolean, addresses?: boolean}} [options]
 * @returns {Score}
 */
export function scoreDocuments(documents, options = {}) {
  /** @type {Record<string, {tp: number, fp: number, fn: number}>} */
  const byType = {};
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let labels = 0;
  let predicted = 0;
  let characters = 0;

  // Warm up first: the first call over a small corpus measures regex JIT, not
  // the detector. The timed run repeats the corpus until it is at least 100 KB.
  const warmup = documents.slice(0, 5);
  for (const document of warmup) detect(document.text, options);
  const repeats = Math.max(
    1,
    Math.ceil(
      100_000 /
        Math.max(
          1,
          documents.reduce((sum, d) => sum + d.text.length, 0),
        ),
    ),
  );

  /** Score one document into the running confusion matrix. */
  const scoreOne = (/** @type {CorpusDocument} */ document) => {
    characters += document.text.length;
    labels += document.labels.length;
    const spans = detect(document.text, options);
    predicted += spans.length;
    const remaining = [...document.labels];
    for (const span of spans) {
      const index = remaining.findIndex(
        (label) => label.type === span.type && span.start < label.end && label.start < span.end,
      );
      const bucket = (byType[span.type] ??= { tp: 0, fp: 0, fn: 0 });
      if (index >= 0) {
        remaining.splice(index, 1);
        bucket.tp += 1;
        tp += 1;
      } else {
        bucket.fp += 1;
        fp += 1;
      }
    }
    for (const label of remaining) {
      const bucket = (byType[label.type] ??= { tp: 0, fp: 0, fn: 0 });
      bucket.fn += 1;
      fn += 1;
    }
  };

  for (const document of documents) scoreOne(document);

  // The timing pass repeats the corpus until it is at least 100 KB, so the
  // number is steady-state throughput instead of first-call JIT.
  const started = process.hrtime.bigint();
  for (let repeat = 0; repeat < repeats; repeat++) {
    for (const document of documents) detect(document.text, options);
  }
  const elapsedNs = Number(process.hrtime.bigint() - started);

  /** @type {Record<string, TypeScore>} */
  const typed = {};
  for (const [type, counts] of Object.entries(byType)) typed[type] = scoreOf(counts.tp, counts.fp, counts.fn);

  return {
    documents: documents.length,
    labels,
    predicted,
    ...scoreOf(tp, fp, fn),
    byType: typed,
    characters,
    microSecondsPerKb: characters === 0 ? 0 : elapsedNs / 1000 / ((characters * repeats) / 1024),
  };
}

/**
 * @param {Score} score
 * @returns {string}
 */
export function formatScore(score) {
  const pct = (/** @type {number} */ value) => `${(value * 100).toFixed(1)}%`;
  const lines = [
    `documents : ${score.documents} (${score.characters} characters)`,
    `labels    : ${score.labels} · predicted: ${score.predicted}`,
    `overall   : precision ${pct(score.precision)} · recall ${pct(score.recall)} · f1 ${pct(score.f1)}`,
    `           tp ${score.tp} · fp ${score.fp} · fn ${score.fn}`,
    `speed     : ${score.microSecondsPerKb.toFixed(1)} µs per KB`,
    '',
    'per type  : precision / recall / f1 (tp · fp · fn)',
  ];
  for (const [type, typed] of Object.entries(score.byType).sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(
      `  ${type.padEnd(9)} ${pct(typed.precision).padStart(7)} / ${pct(typed.recall).padStart(7)} / ${pct(typed.f1).padStart(7)}` +
        `  (${typed.tp} · ${typed.fp} · ${typed.fn})`,
    );
  }
  return lines.join('\n');
}
