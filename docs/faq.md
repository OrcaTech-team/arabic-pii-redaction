# FAQ

**Does this call a model?**
No. Detection is regex, checksums and gazetteers. It runs offline and gives the same answer every time.

**Which countries?**
Egypt, Saudi Arabia and the UAE are covered by the checksums and the phone formats. The Arabic name and address gazetteers are Gulf and Egyptian.

**Will it catch every name?**
No. A name built from words outside the gazetteer (an unusual transliteration, a foreign name written in Arabic) is missed. That is the known gap, and the README says so.

**What happens to the original values?**
With the `token` policy they stay in memory, in the session vault, for 30 minutes by default. With every other policy they are gone from the output and never written anywhere.

**Is the proxy required?**
No. The library and the CLI work on their own. The proxy is for teams whose code already speaks the OpenAI API and does not want to change.

**Can I add my own types?**
Add a recognizer module that returns spans and register it in `src/recognizers/index.js`. The registry, the policies, the report and the benchmark pick it up without other changes.

**Why is a valid-looking number sometimes reported with `valid: false`?**
The checksum failed but the shape matched. Default mode redacts it anyway; `--strict` drops it.

**How fast is it?**
About 230 µs per KB on the shipped corpus on this machine (Node 22, single core). `npm run bench` reproduces it.
