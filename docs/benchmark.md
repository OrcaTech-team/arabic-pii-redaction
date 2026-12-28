# Benchmark

Reproduce with:

```bash
npm run bench          # default mode
npm run bench:strict   # checksum-valid identifiers only
```

The corpus is `fixtures/corpus.jsonl`: 58 documents, 7,213 characters, 110 labelled values across nine types, written by hand and checked by `node scripts/check-corpus.mjs`. A prediction counts as a true positive when it has the same type and overlaps the label.

## Default mode

```
documents : 58 (7213 characters)
labels    : 110 · predicted: 122
overall   : precision 90.2% · recall 100.0% · f1 94.8%
           tp 110 · fp 12 · fn 0
speed     : 229.0 µs per KB

per type  : precision / recall / f1 (tp · fp · fn)
  ADDRESS    100.0% /  100.0% /  100.0%  (14 · 0 · 0)
  AE_EID      57.1% /  100.0% /   72.7%  (4 · 3 · 0)
  CARD        72.7% /  100.0% /   84.2%  (8 · 3 · 0)
  EG_NID      72.7% /  100.0% /   84.2%  (8 · 3 · 0)
  IBAN       100.0% /  100.0% /  100.0%  (14 · 0 · 0)
  MOBILE     100.0% /  100.0% /  100.0%  (22 · 0 · 0)
  NAME       100.0% /  100.0% /  100.0%  (36 · 0 · 0)
  SA_ID       57.1% /  100.0% /   72.7%  (4 · 3 · 0)
```

The twelve false positives are all the same thing: a document with a line like `مرجع داخلي للنظام 29204192960016` where a 14-digit internal reference looks exactly like a national ID. Default mode redacts it on purpose.

## Strict mode

```
documents : 58 (7213 characters)
labels    : 110 · predicted: 105
overall   : precision 99.0% · recall 94.5% · f1 96.7%
           tp 104 · fp 1 · fn 6
speed     : 387.6 µs per KB
```

Strict mode trades six missed values for one false positive. Which mode is right depends on the job: a chat filter wants default mode, an analytics export wants strict.

## Throughput

229 µs per KB is about 4.3 MB/s of Arabic text on one core of the machine this was measured on (Node 22). The timing pass warms up first and repeats the corpus until it covers at least 100 KB, so the number is steady-state throughput rather than first-call JIT.

The address recognizer was the slowest part until it moved from one large alternation to a marker-then-window search; that change alone took the same corpus from about 500 µs/KB to 229 µs/KB.
