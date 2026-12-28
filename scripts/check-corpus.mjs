#!/usr/bin/env node
/**
 * Corpus validator: every label must point at real text, and every document must
 * be well formed. Run it after editing fixtures/*.jsonl.
 *
 *   node scripts/check-corpus.mjs            # both files
 *   node scripts/check-corpus.mjs fixtures/corpus.jsonl
 */
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { TYPES } from '../src/types.js';

const KNOWN = new Set(Object.values(TYPES));

/**
 * @param {string} path
 * @returns {string[]} problems, empty when the file is fine
 */
function check(path) {
  /** @type {string[]} */
  const problems = [];
  const lines = readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0);
  const seen = new Set();
  lines.forEach((line, index) => {
    const where = `${path}:${index + 1}`;
    let document;
    try {
      document = JSON.parse(line);
    } catch {
      problems.push(`${where} is not JSON`);
      return;
    }
    if (typeof document.id !== 'string' || !document.id) problems.push(`${where} has no id`);
    if (seen.has(document.id)) problems.push(`${where} repeats id ${document.id}`);
    seen.add(document.id);
    if (typeof document.text !== 'string' || document.text.length === 0) problems.push(`${where} has no text`);
    if (!Array.isArray(document.labels)) {
      problems.push(`${where} has no labels array`);
      return;
    }
    for (const label of document.labels) {
      if (!KNOWN.has(label.type)) problems.push(`${where} has an unknown type ${label.type}`);
      if (!Number.isInteger(label.start) || !Number.isInteger(label.end)) {
        problems.push(`${where} has a label without integer offsets`);
        continue;
      }
      if (label.start < 0 || label.end > document.text.length || label.start >= label.end) {
        problems.push(`${where} label ${label.type} points outside the text`);
      }
    }
  });
  return problems;
}

const files = process.argv.slice(2);
const targets = files.length > 0 ? files : ['fixtures/corpus.jsonl', 'fixtures/holdout.jsonl'];
let failed = 0;
for (const path of targets) {
  const problems = check(path);
  if (problems.length === 0) {
    process.stdout.write(`${path}: ok\n`);
  } else {
    failed += 1;
    for (const problem of problems) process.stderr.write(`${problem}\n`);
  }
}
process.exitCode = failed === 0 ? 0 : 1;
