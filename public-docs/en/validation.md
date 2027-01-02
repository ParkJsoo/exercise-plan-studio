# Verification

[Project](../../README.en.md) · [All guides](index.md) · [한국어](../ko/validation.md)

Install [web and Python dependencies](getting-started.md) first. Use synthetic reports and an isolated browser profile. Never include personal information in tests or issue reports.

```sh
.venv/bin/python -m pytest -q
npm --prefix frontend run build
.venv/bin/python -m pytest -q tools/test_licenses.py
.venv/bin/python tools/check_licenses.py
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:e2e
npm --prefix frontend run test:compat -- --project=firefox --project=webkit
```

The [Chromium suite](../../frontend/playwright.config.ts) uses ports 5204 and 8014. The [compatibility suite](../../frontend/playwright.compat.config.ts) uses 5205. To run installed Chrome, set `AUDITOR_CHROME_PATH` to its executable.

Check that a report cannot be confirmed without a date, a measurement and explicit confirmation. Try 72 kg, 18 kg fat mass and 25% body fat. Correcting 25% to 24% must trigger a discrepancy. Check [read-only export](storage.md) with synthetic records and verify the stored ciphertext is unchanged.

Browser sizes simulate devices. Mock reader responses do not demonstrate macOS Vision accuracy on real reports.
