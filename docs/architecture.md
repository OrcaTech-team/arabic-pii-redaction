# Architecture

```
text ──▶ recognizers/*  ──▶  registry (detect)  ──▶  policy  ──▶  redact / scan
                                                                    │
                                                        vault (token) or label
```

One process, no dependencies at runtime, one public entry point (`index.js`). Every stage is a module with its own tests.

## Modules

| module | job |
| --- | --- |
| `src/types.js` | the entity types, and one line about each |
| `src/data/gazetteers.js` | Arabic given names, family names, governorates, cities |
| `src/recognizers/*.js` | one file per family of identifiers, each a pure `find(text) -> spans` |
| `src/recognizers/index.js` | the registry, digit normalization, and overlap resolution |
| `src/policy.js` | what a found value turns into: label, mask, hash, token, remove, keep |
| `src/scan.js` | findings without redaction |
| `src/redact.js` | text and request redaction, with the vault |
| `src/vault.js` | in-memory token store with a TTL, plus a streaming restorer |
| `src/proxy.js` | OpenAI-compatible local proxy: redact out, restore in |
| `src/bench.js` | precision, recall and throughput on a labelled corpus |

## Why spans, not strings

Every recognizer returns `{type, start, end, valid, confidence, recognizer}`. Nothing is replaced while matching, so the same detection feeds three consumers: a scan report (offsets), a redaction (replacements) and the benchmark (comparison with labels). It also makes overlap resolution possible: the registry sorts by start, then by type priority, then by length, and drops anything that overlaps a span already kept.

## Why the checksum is a signal, not a gate

An Egyptian national ID with a bad check digit is still fourteen digits in the shape of a national ID. Dropping it would mean a false negative on a record that is almost certainly real. So the default mode keeps it (with `valid: false`), and `--strict` filters those out. The benchmark reports both modes, because the tradeoff is the product decision, not a hidden default.

## Digit normalization

Arabic-Indic (٠١٢) and extended Arabic-Indic (۰۱۲) digits are mapped to ASCII on a copy of the text before the structured recognizers run. The copy has the same length, so every offset still points into the original string. Names and addresses are matched on the original, because they need the letters, not the digits.

## Overlap priority

`PRIORITY` orders types by specificity: IBAN, then national IDs, then cards, then contact details, then names. A 14-digit Egyptian ID is also a valid card shape, and the ID carries a birth date and a governorate, so it wins. A test pins that behaviour.

## The vault

`createVault()` keeps `token -> value` in memory with a 30 minute TTL and a size cap; nothing is written to disk. `createRestorer()` handles the streaming case, holding back a partial `[[PII_` token so a token split across two SSE chunks is still restored.

## What is deliberately absent

No model call in the detection path: the library is deterministic and runs offline. No disk persistence of original values. No network calls at all. The proxy is the only component that talks to a provider, and it only forwards redacted text.
