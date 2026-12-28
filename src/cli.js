#!/usr/bin/env node
import fs from 'node:fs';
import process from 'node:process';
import { detect, TYPES } from './recognizers.js';
import { createVault } from './vault.js';
import { redactText } from './redact.js';
import { startProxy } from './proxy.js';
import { loadCorpus, scoreDocuments, formatScore, CORPUS_PATH } from './bench.js';

const VERSION = '0.1.0';

const HELP = `arabic-pii-redaction ${VERSION}

Usage
  arabic-pii-redaction redact [text] [options]
  arabic-pii-redaction proxy --upstream URL [options]
  arabic-pii-redaction bench [options]
  arabic-pii-redaction demo
  arabic-pii-redaction types

Redact options
  --file FILE          read the text from a file instead of the argument
  --mode MODE          reversible (session vault) | non-reversible (fixed placeholders)
  --strict             only redact numbers whose checksum is valid (higher precision, lower recall)
  --no-names           skip the Arabic name recognizer
  --no-addresses       skip the address recognizer
  --json               machine-readable output (counts and spans, never raw values)

Proxy options
  --upstream URL       base URL of the OpenAI-compatible API (required)
  --port PORT          local port to listen on (default 8787)
  --mode MODE          reversible | non-reversible (default reversible)
  --strict             checksum-valid identifiers only
  --no-names           skip the Arabic name recognizer
  --no-addresses       skip the address recognizer

Bench options
  --corpus FILE        corpus file (default fixtures/corpus.jsonl)
  --strict             score the strict detector
  --json               machine-readable output

Environment
  PORT                 default port for the proxy
  ARABIC_PII_UPSTREAM  default upstream for the proxy

Exit codes
  0 success · 1 usage or runtime error · 2 usage error
`;

function parse(argv) {
  const options = { _: [] };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      options._.push(arg);
      continue;
    }
    const [rawKey, inline] = arg.slice(2).split('=');
    const key = rawKey.replace(/^no-/, '');
    if (key === 'names' || key === 'addresses') {
      options[key] = !rawKey.startsWith('no-');
      continue;
    }
    if (['strict', 'json', 'help', 'version'].includes(key)) {
      options[key] = true;
      continue;
    }
    const value = inline ?? argv[++index];
    if (typeof value === 'undefined') throw new Error(`missing value for --${rawKey}`);
    options[key] = value;
  }
  return options;
}

function settings(options) {
  const mode = options.mode ?? 'reversible';
  if (!['reversible', 'non-reversible'].includes(mode)) {
    throw new Error(`unknown --mode ${mode} (use reversible or non-reversible)`);
  }
  return {
    mode,
    strict: Boolean(options.strict),
    names: options.names !== false,
    addresses: options.addresses !== false,
  };
}

function readInput(options) {
  if (options.file) return fs.readFileSync(options.file, 'utf8');
  const text = options._.slice(1).join(' ');
  if (!text) throw new Error('nothing to redact: pass text or --file');
  return text;
}

function commandRedact(options) {
  const config = settings(options);
  const input = readInput(options);
  const vault = createVault();
  const result = redactText(input, { ...config, vault });
  if (options.json) {
    const payload = {
      mode: config.mode,
      strict: config.strict,
      counts: result.counts,
      findings: result.findings,
      tokens: result.findings.map((finding, index) => `[[PII_${finding.type}_${index + 1}]]`),
      text: result.text,
    };
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return 0;
  }
  process.stdout.write(`${result.text}\n`);
  const total = Object.values(result.counts).reduce((sum, count) => sum + count, 0);
  const summary = Object.entries(result.counts)
    .map(([type, count]) => `${type}=${count}`)
    .join(' ');
  process.stderr.write(`redacted ${total} value(s)${summary ? ` · ${summary}` : ''}\n`);
  return 0;
}

async function commandProxy(options) {
  const config = settings(options);
  const upstream = options.upstream ?? process.env.ARABIC_PII_UPSTREAM;
  if (!upstream) throw new Error('proxy needs --upstream (for example https://api.openai.com)');
  const port = Number(options.port ?? process.env.PORT ?? 8787);
  await startProxy({ upstream, port, ...config });
  process.stderr.write(`arabic-pii-redaction proxy on http://127.0.0.1:${port}\n`);
  process.stderr.write(`upstream ${upstream} · mode ${config.mode}${config.strict ? ' · strict' : ''}\n`);
  process.stderr.write(`point your client at http://127.0.0.1:${port}/v1 · health check at /health\n`);
  process.stderr.write('logs carry counts only, never raw values\n');
  return null;
}

function commandBench(options) {
  const corpus = options.corpus ?? CORPUS_PATH;
  const documents = loadCorpus(corpus);
  const score = scoreDocuments(documents, { strict: Boolean(options.strict) });
  if (options.json) {
    process.stdout.write(`${JSON.stringify(score, null, 2)}\n`);
    return 0;
  }
  process.stdout.write(`${formatScore(score)}\n`);
  return 0;
}

const DEMO = `فاتورة رقم INV-482913
العميل: نورة المنصوري، الرقم القومي 29001011234567، موبايل 01012345678
العنوان: شارع ٩، المنصورة، الدقهلية
الآيبان: EG380019000500000000263180002
البطاقة: 4111111111111111، الإجمالي 4800 جنيه`;

function commandDemo() {
  const reversible = redactText(DEMO, { mode: 'reversible' });
  const fixed = redactText(DEMO, { mode: 'non-reversible' });
  process.stdout.write('before\n');
  process.stdout.write(`${DEMO}\n\n`);
  process.stdout.write('after (reversible session tokens)\n');
  process.stdout.write(`${reversible.text}\n\n`);
  process.stdout.write('after (non-reversible placeholders)\n');
  process.stdout.write(`${fixed.text}\n\n`);
  const total = Object.values(reversible.counts).reduce((sum, count) => sum + count, 0);
  process.stdout.write(`redacted ${total} value(s) · ${Object.entries(reversible.counts).map(([type, count]) => `${type}=${count}`).join(' ')}\n`);
  return 0;
}

function commandTypes() {
  for (const [name, value] of Object.entries(TYPES)) process.stdout.write(`${value}\n`);
  return 0;
}

async function main() {
  const options = parse(process.argv.slice(2));
  const command = options._[0] ?? (options.help ? 'help' : 'help');
  if (options.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  switch (command) {
    case 'help':
      process.stdout.write(HELP);
      return 0;
    case 'redact':
      return commandRedact(options);
    case 'proxy': {
      const running = await commandProxy(options);
      if (running === null) return null;
      return 0;
    }
    case 'bench':
      return commandBench(options);
    case 'demo':
      return commandDemo();
    case 'types':
      return commandTypes();
    default:
      process.stderr.write(`unknown command ${command}\n\n${HELP}`);
      return 2;
  }
}

main()
  .then((code) => {
    if (code === null) return;
    process.exitCode = code;
  })
  .catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = error.message.startsWith('unknown') || error.message.startsWith('missing') || error.message.startsWith('nothing') || error.message.startsWith('proxy needs') ? 2 : 1;
  });
