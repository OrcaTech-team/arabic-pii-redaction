#!/usr/bin/env node
/**
 * The command line. Every command speaks JSON with --json, and every exit code
 * means something: 0 clean, 1 findings (with --fail-on-findings), 2 usage.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { loadConfig, POLICIES, resolveConfig } from './policy.js';
import { redactText } from './redact.js';
import { scan, summarize } from './scan.js';
import { createVault } from './vault.js';
import { formatScore, loadCorpus, scoreDocuments } from './bench.js';
import { startProxy } from './proxy.js';
import { TYPE_INFO, TYPES } from './types.js';

const VERSION = '1.0.0';

const HELP = `arabic-pii-redaction ${VERSION}

Usage
  pii scan <text|--file FILE> [options]
  pii redact <text|--file FILE> [options]
  pii types [--json]
  pii policy [--config FILE] [--json]
  pii bench [--corpus FILE] [--strict] [--json]
  pii demo
  pii proxy --upstream URL [options]

Scan and redact options
  --file FILE            read the text from a file instead of the argument
  --config FILE          policy config (JSON), see "pii policy --json"
  --policy NAME          default policy: ${POLICIES.join(' | ')}
  --strict               only identifiers whose checksum agreed
  --no-names             skip the Arabic name recognizer
  --no-addresses         skip the address recognizer
  --only TYPE[,TYPE]     restrict to these types
  --skip TYPE[,TYPE]     drop these types
  --json                 machine-readable output

Redact options
  --out FILE             write the redacted text to a file
  --counts               print only the per-type counts

Bench options
  --corpus FILE          corpus file (default fixtures/corpus.jsonl)
  --strict               score the strict detector
  --json                 machine-readable output

Proxy options
  --upstream URL         base URL of the OpenAI-compatible API (required)
  --port PORT            local port (default 8787)
  --config FILE          policy config

Exit codes
  0 success · 1 findings found with --fail-on-findings · 2 usage or runtime error
`;

/** @param {string[]} argv */
function parse(argv) {
  /** @type {{command: string, args: string[], flags: Record<string, any>}} */
  const out = { command: argv[0] ?? '', args: [], flags: {} };
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--json') out.flags.json = true;
    else if (token === '--strict') out.flags.strict = true;
    else if (token === '--no-names') out.flags.names = false;
    else if (token === '--no-addresses') out.flags.addresses = false;
    else if (token === '--counts') out.flags.counts = true;
    else if (token === '--fail-on-findings') out.flags.failOnFindings = true;
    else if (token.startsWith('--')) {
      const key = token.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const value = argv[++i];
      if (value === undefined) throw new Error(`${token} needs a value`);
      out.flags[key] = value;
    } else out.args.push(token);
  }
  return out;
}

/** @param {any} flags */
function scanOptions(flags) {
  return {
    config: flags.config ? loadConfig(flags.config) : undefined,
    policy: flags.policy,
    strict: Boolean(flags.strict),
    names: flags.names !== false,
    addresses: flags.addresses !== false,
    only: flags.only
      ? String(flags.only)
          .split(',')
          .map((v) => v.trim())
      : undefined,
    skip: flags.skip
      ? String(flags.skip)
          .split(',')
          .map((v) => v.trim())
      : undefined,
  };
}

/** @param {string[]} args @param {Record<string, any>} flags */
function readInput(args, flags) {
  if (flags.file) return readFileSync(flags.file, 'utf8');
  if (args.length > 0) return args.join(' ');
  return readFileSync(0, 'utf8');
}

/** @param {number} code @returns {number} */
function exit(code) {
  process.exitCode = code;
  return code;
}

function main() {
  const { command, args, flags } = parse(process.argv.slice(2));
  if (!command || command === 'help' || flags.help) {
    process.stdout.write(HELP);
    return exit(0);
  }
  if (command === '--version' || command === 'version') {
    process.stdout.write(`${VERSION}\n`);
    return exit(0);
  }

  if (command === 'types') {
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(TYPE_INFO, null, 2)}\n`);
      return exit(0);
    }
    for (const info of TYPE_INFO) {
      process.stdout.write(`${info.type.padEnd(9)} ${info.label.padEnd(26)} ${info.description}\n`);
    }
    return exit(0);
  }

  if (command === 'policy') {
    const config = flags.config ? loadConfig(flags.config) : resolveConfig({});
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
      return exit(0);
    }
    process.stdout.write(`default : ${config.defaultPolicy}\n`);
    for (const [type, policy] of Object.entries(config.types)) process.stdout.write(`  ${type.padEnd(9)} ${policy}\n`);
    if (config.allow.length > 0) process.stdout.write(`allow   : ${config.allow.join(', ')}\n`);
    if (config.salt) process.stdout.write('salt    : set\n');
    return exit(0);
  }

  if (command === 'scan') {
    const text = readInput(args, flags);
    const result = scan(text, scanOptions(flags));
    if (flags.json) {
      process.stdout.write(
        `${JSON.stringify({ total: result.total, counts: result.counts, findings: result.findings }, null, 2)}\n`,
      );
    } else {
      process.stdout.write(`findings: ${result.total}\n`);
      for (const [type, count] of Object.entries(result.counts)) process.stdout.write(`  ${type.padEnd(9)} ${count}\n`);
      for (const finding of result.findings) {
        const value = text.slice(finding.start, finding.end);
        process.stdout.write(
          `  ${finding.type.padEnd(9)} ${String(finding.start).padStart(4)}-${String(finding.end).padEnd(4)}` +
            ` ${finding.valid ? 'valid  ' : 'shape  '} ${JSON.stringify(value).slice(0, 60)}\n`,
        );
      }
    }
    return exit(flags.failOnFindings && result.total > 0 ? 1 : 0);
  }

  if (command === 'redact') {
    const text = readInput(args, flags);
    const vault = createVault();
    const result = redactText(text, { ...scanOptions(flags), vault });
    if (flags.counts) {
      process.stdout.write(`${JSON.stringify(summarize(result.findings))}\n`);
      return exit(0);
    }
    if (flags.json) {
      process.stdout.write(
        `${JSON.stringify({ text: result.text, counts: result.counts, findings: result.findings }, null, 2)}\n`,
      );
    } else {
      process.stdout.write(`${result.text}\n`);
    }
    if (flags.out) writeFileSync(flags.out, result.text, 'utf8');
    return exit(flags.failOnFindings && result.findings.length > 0 ? 1 : 0);
  }

  if (command === 'bench') {
    const corpus = loadCorpus(flags.corpus);
    const score = scoreDocuments(corpus, { strict: Boolean(flags.strict) });
    process.stdout.write(flags.json ? `${JSON.stringify(score, null, 2)}\n` : `${formatScore(score)}\n`);
    return exit(0);
  }

  if (command === 'demo') {
    const sample =
      'العميل سالم الحمادي، الرقم القومي 25705130725501، موبايل 01065701624، بريد salem@example.com، ' +
      'بطاقة 4111 1111 1111 1111، تاريخ الميلاد 1985-03-12.';
    process.stdout.write(`before : ${sample}\n`);
    for (const policy of ['label', 'mask', 'hash', 'token']) {
      const result = redactText(sample, { policy, vault: createVault() });
      process.stdout.write(`${policy.padEnd(7)}: ${result.text}\n`);
    }
    return exit(0);
  }

  if (command === 'proxy') {
    const upstream = flags.upstream ?? process.env.ARABIC_PII_UPSTREAM;
    if (!upstream) {
      process.stderr.write('proxy needs --upstream URL (or ARABIC_PII_UPSTREAM)\n');
      return exit(2);
    }
    const port = Number(flags.port ?? process.env.PORT ?? 8787);
    startProxy({ upstream, port, config: flags.config ? loadConfig(flags.config) : undefined });
    return exit(0);
  }

  process.stderr.write(`unknown command ${JSON.stringify(command)}\n\n${HELP}`);
  return exit(2);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  exit(2);
}

export { TYPES };
