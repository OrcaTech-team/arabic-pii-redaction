# Design decisions

## 1. Redact before the model, not after

A filter that runs on the answer has already sent the data. This library sits in front of the request: the proxy redacts the outgoing body and restores tokens in the answer, so the provider never receives the value.

## 2. Six policies instead of a boolean

`redact: true/false` forces one behaviour on every team. The six policies cover what people actually ask for:

| policy | output | who wants it |
| --- | --- | --- |
| `label` | `[EMAIL]` | logs, tickets, anything that will be read by a human |
| `mask` | `s***@e***.com` | support transcripts where shape matters |
| `hash` | `EMAIL:9f2c1ab4` | analytics that must join rows without seeing values |
| `token` | `[[PII_EMAIL_1]]` | a conversation with a model that must stay coherent |
| `remove` | `` | exports that should not contain the field at all |
| `keep` | the value | types a team has explicitly decided are not personal data |

`keep` is allowed but never silent: the scan output shows the policy for every finding.

## 3. A checksum lowers confidence, it does not remove the value

The alternative (only redact checksum-valid identifiers) reads well and fails badly: a mistyped national ID is still a customer's national ID. Default mode keeps shape-valid values, `--strict` drops them, and `docs/benchmark.md` shows both numbers so the choice is visible.

## 4. Gazetteer names, not a model

A model would catch more names and would also make the library non-deterministic, slower by three orders of magnitude, and impossible to run offline in CI. The gazetteer plus the honorific rule covers the corpus at 100% recall; the README says plainly that unusual transliterations are the known gap.

## 5. Window matching for addresses

One regex with ~90 place names costs about 370 µs per KB on Arabic text (backtracking). Matching the marker first and then looking for a place inside a 50-character window is about twice as fast on the same corpus, with the same result. The benchmark keeps the measurement honest.

## 6. The proxy restores, and says what it did

A proxy that silently rewrites data is impossible to debug. Every request logs the counts per type (never the values), and a body that is not JSON is forwarded untouched with a log line instead of being dropped.

## 7. Tests that would fail if the feature were fake

The suite drives a real loopback HTTP server for the proxy, spawns the real CLI for every command, and scores a labelled corpus. Nothing is asserted against a mock of the thing under test.
