#!/usr/bin/env node
/**
 * Renders the README screenshots from real command output.
 *
 * Every block is the real CLI run from this repository, on the shipped corpus.
 * Re-run after a change: `node docs/make-shots.mjs` (needs Chrome).
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import process from 'node:process';

const FONT = "'JetBrains Mono', 'DejaVu Sans Mono', monospace";

/** @param {string[]} args */
function cli(args) {
  return execFileSync(process.execPath, ['src/cli.js', ...args], { encoding: 'utf8' }).trimEnd();
}

/**
 * @param {string} name
 * @param {string} title
 * @param {Array<[string, string]>} blocks
 * @param {number} height
 */
function render(name, title, blocks, height) {
  const escape = (/** @type {string} */ value) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = blocks
    .map(
      ([command, output]) =>
        `<div class="cmd"><span class="prompt">$ </span>${escape(command)}</div>\n${escape(output)}\n`,
    )
    .join('\n');
  const page = `<!doctype html><meta charset="utf-8">
<style>
  html, body { margin: 0; background: #0F0F14; }
  body { padding: 26px; }
  .window { background: #0F0F14; border: 1px solid #1F2A33; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
  .bar { display: flex; align-items: center; gap: 8px; padding: 12px 16px; background: #131820; border-bottom: 1px solid #1F2A33; }
  .dot { width: 11px; height: 11px; border-radius: 50%; }
  .title { margin-left: 12px; color: #7A8B99; font: 13px ${FONT}; }
  .body { padding: 18px 24px 22px; font: 12.5px/1.7 ${FONT}; color: #E6EDF3; white-space: pre-wrap; }
  .cmd { color: #F4F7FA; margin-top: 12px; }
  .cmd:first-child { margin-top: 0; }
  .prompt { color: #57C08A; }
</style>
<div class="window">
  <div class="bar">
    <span class="dot" style="background:#E06C63"></span>
    <span class="dot" style="background:#D8A657"></span>
    <span class="dot" style="background:#57C08A"></span>
    <span class="title">${escape(title)}</span>
  </div>
  <div class="body">
${body}
  </div>
</div>`;
  const htmlPath = `docs/${name}.html`;
  writeFileSync(htmlPath, page, 'utf8');
  execFileSync('google-chrome', [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--window-size=1250,${height}`,
    `--screenshot=docs/${name}.png`,
    `file://${process.cwd()}/${htmlPath}`,
  ]);
  process.stdout.write(`wrote docs/${name}.png\n`);
}

const sample = 'العميل سالم الحمادي، موبايل 01065701624، بريد salem@example.com، الرقم القومي 25705130725501.';

render(
  'scan',
  'pii scan · what is in this sentence, and where',
  [['pii scan "' + sample + '"', cli(['scan', sample])]],
  520,
);

render(
  'redact',
  'pii redact · the same sentence under four policies',
  [
    ['pii redact "..." --policy label', cli(['redact', sample, '--policy', 'label'])],
    ['pii redact "..." --policy mask', cli(['redact', sample, '--policy', 'mask'])],
    ['pii redact "..." --policy hash', cli(['redact', sample, '--policy', 'hash'])],
    ['pii redact "..." --policy token', cli(['redact', sample, '--policy', 'token'])],
  ],
  620,
);

render('bench', 'pii bench · precision and recall on the labelled corpus', [['pii bench', cli(['bench'])]], 700);

render('types', 'pii types · the entity types this build knows', [['pii types', cli(['types'])]], 700);
