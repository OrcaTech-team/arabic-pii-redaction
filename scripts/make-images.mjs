#!/usr/bin/env node
/**
 * Builds docs/terminal.html and docs/before-after.html from the real output of
 * the CLI, then they are screenshotted with headless Chrome.
 *
 * Nothing here is a mockup: the text comes from running the tool.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const CLI = path.join(ROOT, 'src', 'cli.js');

const run = (args) =>
  execFileSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const bench = run(['bench']);
const demo = run(['demo']);

const FONT = "'JetBrains Mono', 'Fira Code', 'DejaVu Sans Mono', monospace";
const ARABIC_FONT = "'Noto Naskh Arabic', 'Amiri', 'DejaVu Sans', serif";

function terminalPage() {
  const lines = bench.trimEnd().split('\n');
  const body = lines
    .map((line) => {
      if (/^type\s+tp/.test(line)) return `<div class="muted">${escape(line)}</div>`;
      if (/^overall/.test(line)) return `<div class="strong">${escape(line)}</div>`;
      if (/^documents/.test(line)) return `<div class="muted">${escape(line)}</div>`;
      return `<div>${escape(line)}</div>`;
    })
    .join('');
  return `<!doctype html><meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; background: #0F0F14; }
  body { padding: 34px; }
  .window { background: #0F0F14; border: 1px solid #1F2A33; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
  .bar { display: flex; align-items: center; gap: 8px; padding: 12px 16px; background: #131820; border-bottom: 1px solid #1F2A33; }
  .dot { width: 11px; height: 11px; border-radius: 50%; }
  .title { margin-left: 12px; color: #7A8B99; font: 13px ${FONT}; }
  .body { padding: 22px 24px 26px; font: 15px/1.65 ${FONT}; color: #E6EDF3; white-space: pre; }
  .muted { color: #7A8B99; }
  .strong { color: #4EA3DA; font-weight: 700; }
  .prompt { color: #57C08A; }
</style>
<div class="window">
  <div class="bar">
    <span class="dot" style="background:#E06C63"></span>
    <span class="dot" style="background:#D8A657"></span>
    <span class="dot" style="background:#57C08A"></span>
    <span class="title">arabic-pii-redaction · bench</span>
  </div>
  <div class="body"><span class="prompt">$</span> node src/cli.js bench
${body}</div>
</div>`;
}

const before = demo.split('after (reversible session tokens)')[0].replace(/^before\n/, '').trimEnd();
const after = demo.split('after (reversible session tokens)')[1].split('after (non-reversible placeholders)')[0].trim();
const summary = demo.trimEnd().split('\n').pop();

const highlight = (text, pattern) => escape(text).replace(pattern, (match) => `<span class="tok">${match}</span>`);

const beforeHtml = highlight(before, /(\d{10,}|EG\d{2}[0-9]{10,})/g);
const afterHtml = highlight(after, /(\[\[PII_[A-Z_]+_\d+\]\])/g);

const beforeAfter = `<!doctype html><meta charset="utf-8">
<style>
  html, body { margin: 0; background: #F4F7FA; }
  body { padding: 36px; font-family: ${ARABIC_FONT}; color: #0F0F14; }
  .head { display: flex; align-items: baseline; gap: 14px; margin-bottom: 22px; }
  .brand { background: #0F0F14; color: #F4F7FA; padding: 8px 14px; border-radius: 8px; font: 700 15px ${FONT}; letter-spacing: .04em; }
  .title { font-size: 26px; font-weight: 700; }
  .sub { color: #4A5A68; font-size: 16px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
  .card { background: #fff; border: 1px solid #DCE5EC; border-radius: 14px; overflow: hidden; }
  .card h2 { margin: 0; padding: 12px 18px; font-size: 16px; font-weight: 700; border-bottom: 1px solid #DCE5EC; }
  .before h2 { background: #FDECEA; color: #8C2F27; }
  .after h2 { background: #E8F1F8; color: #1F6FA5; }
  .body { padding: 18px; font: 15px/2.05 ${FONT}; direction: rtl; text-align: right; white-space: pre-wrap; }
  .tok { display: inline-block; background: #FDE8B4; color: #7A4A00; border-radius: 4px; padding: 3px 6px; font-family: ${FONT}; font-size: 13.5px; line-height: 1.1; direction: ltr; unicode-bidi: isolate; vertical-align: middle; }
  .after .tok { background: #1F6FA5; color: #F4F7FA; }
  .foot { margin-top: 20px; display: flex; gap: 18px; align-items: center; }
  .pill { background: #1F6FA5; color: #F4F7FA; border-radius: 999px; padding: 8px 16px; font: 700 14px ${FONT}; direction: ltr; }
  .note { color: #4A5A68; font-size: 15px; }
</style>
<div class="head">
  <span class="brand">ORCATECH</span>
  <span class="title">arabic-pii-redaction</span>
  <span class="sub">نفس النص قبل وبعد الحجب — القيم الأصلية اتشالت من الاتنين</span>
</div>
<div class="grid">
  <div class="card before">
    <h2>قبل</h2>
    <div class="body">${beforeHtml}</div>
  </div>
  <div class="card after">
    <h2>بعد (وضع عكسي)</h2>
    <div class="body">${afterHtml}</div>
  </div>
</div>
<div class="foot">
  <span class="pill">${escape(summary)}</span>
  <span class="note">التوكنز بترجع لأصلها في نفس الجلسة، ومفيش أي قيمة خام بتتكتب في اللوج.</span>
</div>`;

fs.writeFileSync(path.join(DOCS, 'terminal.html'), terminalPage());
fs.writeFileSync(path.join(DOCS, 'before-after.html'), beforeAfter);
console.log('wrote docs/terminal.html and docs/before-after.html');
