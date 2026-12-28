<p align="center">
  <img src="docs/banner.png" alt="Arabic PII Redaction by OrcaTech">
</p>

<p align="center">Strip Arabic PII before it reaches any LLM · OpenAI-compatible proxy · reversible tokens · MIT</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1F6FA5" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white" alt="Node 18 or newer">
  <img src="https://img.shields.io/badge/tests-34%20passing-2ea44f" alt="34 tests passing">
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome">
  <a href="https://github.com/OrcaTech-team/arabic-pii-redaction/stargazers"><img src="https://img.shields.io/github/stars/OrcaTech-team/arabic-pii-redaction?style=social" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> · <a href="#what">What it detects</a> · <a href="#bench">Benchmarks</a> · <a href="README.ar.md">العربية</a> · <a href="https://orcatech.online">OrcaTech</a>
</p>

<p align="center"><strong>Developed by the OrcaTech team</strong> · <a href="https://orcatech.online">orcatech.online</a></p>

# arabic-pii-redaction

**Strip Egyptian, Saudi and Emirati personal data before it reaches an LLM — locally, in Arabic and English, with an optional way back.**

Built by OrcaTech · MIT · Node 18+ · zero dependencies

<a id="quick-start"></a>

From a fresh clone or the unzipped folder, nothing to install:

```bash
node src/cli.js redact "العميل أحمد محمود، موبايل 01012345678"
```

```
العميل [[PII_NAME_1]]، موبايل [[PII_MOBILE_1]]
```

Want the short command instead? `npm install -g .` once, then every `arabic-pii-redaction …` below works as written (the examples use the short form).

Arabic support is usually an afterthought in PII tooling: the phone formats are wrong, the RTL text gets mangled, and no one handles a 14-digit Egyptian national ID or a 10-digit Saudi Iqama. This tool starts there.

![terminal](docs/terminal.png)

![before and after](docs/before-after.png)

---

<a id="what"></a>

## What it detects

| Type | Rule | Check |
| --- | --- | --- |
| `EG_NID` | Egyptian national ID, 14 digits, century `2`/`3` | published check digit + birth date + governorate code |
| `SA_ID` | Saudi national ID and Iqama, 10 digits starting `1`/`2` | Luhn-family check digit |
| `AE_EID` | Emirates ID, `784` + 12 digits | Luhn check digit |
| `MOBILE` | Egyptian, Saudi and UAE mobiles, local and international (`010…`, `+2010…`, `002010…`, `05…`, `+9665…`, `009665…`, `+9715…`) | prefix and length |
| `IBAN` | Egypt (29), Saudi Arabia (24), UAE (23) | mod-97 |
| `CARD` | 13–19 digits, issuer prefix 3–6 | Luhn |
| `NAME` | Two or more consecutive Arabic name tokens, including compounds like `عبد الله` | gazetteer of 395 given and family names |
| `ADDRESS` | A street marker (`شارع`, `حي`, `برج`, `ميدان`, `طريق`) or a house number next to a known governorate or city | gazetteer of Egyptian, Saudi and Emirati places |

Arabic-Indic digits (`٠١٢٣٤٥٦٧٨٩` and `۰۱۲۳۴۵۶۷۸۹`) are read as digits, so an ID typed with them is still caught.

## Two modes, and the trade-off between them

```bash
arabic-pii-redaction redact --file ticket.txt                     # reversible session tokens
arabic-pii-redaction redact --file ticket.txt --mode non-reversible
arabic-pii-redaction redact --file ticket.txt --strict            # checksum-valid only
```

- **reversible** (default): every value becomes a token like `[[PII_MOBILE_1]]` held in an in-memory vault with a TTL, so the model's answer can be restored word for word. Nothing is written to disk.
- **non-reversible**: values become `[REDACTED:MOBILE]`. No vault, no way back.
- **strict**: only redact numbers whose checksum is valid. Fewer false positives, and a typo'd ID slips through.

## Use it as a proxy in front of any OpenAI-compatible API

```bash
arabic-pii-redaction proxy --upstream https://api.openai.com --port 8787
```

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:8787/v1", api_key="sk-...")
client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "العميل أحمد محمود، موبايل 01012345678"}],
)
```

The request is redacted on the way out, the answer is restored on the way in. Streaming (`stream: true`) works: tokens split across two SSE chunks are held back and restored as one piece, so the client never sees half a token and never loses text.

Logs carry counts and timings only:

```json
{"ts":"2026-12-28T05:07:18.339Z","status":200,"stream":false,"redactions":{"NAME":1,"MOBILE":1},"vaultSize":2,"ms":2}
```

Health check: `GET /health`.

## Use it as a library

```js
import { redactText, redactRequest, restoreResponse, createVault } from 'arabic-pii-redaction';

const vault = createVault();
const redacted = redactText('موبايل 01012345678', { vault });
// redacted.text      -> 'موبايل [[PII_MOBILE_1]]'
// redacted.counts    -> { MOBILE: 1 }

restoreResponse(redacted.text, vault); // 'موبايل 01012345678'

// or redact a whole OpenAI request body
const { body, counts } = redactRequest({ messages: [{ role: 'user', content: '…' }] }, { vault });
```

`detect(text)` returns spans (`type`, `start`, `end`, `valid`) if you want to build your own pipeline.

<a id="bench"></a>

## Accuracy

Every number below comes from `npm run bench` on `fixtures/corpus.jsonl`, which is generated by `scripts/build-corpus.mjs`. The corpus holds 58 documents and 110 labeled values: Egyptian support tickets, Saudi and Emirati records, invoices with cards and addresses, mixed Arabic/English messages, contracts, ten documents full of numbers that must not be redacted, and twelve hard negatives built by taking a valid identifier and changing one digit so the checksum breaks.

Default mode:

| | precision | recall | F1 |
| --- | --- | --- | --- |
| all types | 90.2% | 100% | 94.8% |

Strict mode (`--strict`):

| | precision | recall | F1 |
| --- | --- | --- | --- |
| all types | 100% | 94.5% | 97.2% |

The 12 false positives in default mode are exactly the hard negatives: numbers that look like an ID or a card but fail their checksum. That is the intended behaviour for a redaction tool — over-redacting is cheaper than leaking — and `--strict` is there when precision matters more.

`npm test` holds these lines: 34 tests, including the corpus thresholds, a token split across two SSE chunks, and the check-digit rules for all three countries.

### What the numbers do not cover

- **Names outside the gazetteer are missed.** On `fixtures/holdout.jsonl` (five hand-written documents whose names are not in the list), structured identifiers score 12/12 and names score 0/5. Recall on the main corpus is 100% partly because the corpus uses the same name list. A real deployment needs a name list of your own data, or an NER model in front.
- **The corpus is synthetic.** Values are generated with the published check-digit rules, not collected from real users, so the digits are real-shaped but nobody's actual data.
- **Arabic dialects are not modeled.** Detection is rule- and gazetteer-based, not a language model.

## Known limitations

- The vault is in memory. Restart the proxy and the tokens can no longer be restored (by design — nothing is persisted).
- Only OpenAI-style SSE streaming is understood (`data: {…}` events with `choices[].delta.content`). Other streaming formats pass through untouched.
- The proxy speaks HTTP. Put it behind something that terminates TLS if it leaves localhost.
- The name and address recognizers are gazetteers. They are precise on the names and places they know and blind to the ones they do not.

## CLI

```
arabic-pii-redaction redact [text] [--file FILE] [--mode reversible|non-reversible] [--strict] [--no-names] [--no-addresses] [--json]
arabic-pii-redaction proxy --upstream URL [--port 8787] [--mode …] [--strict] [--no-names] [--no-addresses]
arabic-pii-redaction bench [--corpus FILE] [--strict] [--json]
arabic-pii-redaction demo
arabic-pii-redaction types
```

Environment: `PORT`, `ARABIC_PII_UPSTREAM`.

## Development

```bash
cd arabic-pii-redaction   # after git clone or unzip
npm test          # 34 tests, no dependencies to install
npm run bench     # precision and recall on the corpus
npm run demo      # before and after on one sample ticket
node scripts/build-corpus.mjs   # regenerate fixtures/corpus.jsonl (deterministic)
node scripts/build-holdout.mjs  # regenerate fixtures/holdout.jsonl
node scripts/make-images.mjs    # regenerate the HTML behind docs/*.png
```

No build step, no runtime dependencies, no network calls except the proxy's own upstream.

## License

MIT © OrcaTech

---

<p align="center">
  <img src="docs/mark.png" alt="OrcaTech" width="44" height="44"><br>
  <strong>Developed by the OrcaTech team</strong> · <a href="https://orcatech.online">orcatech.online</a>
</p>
