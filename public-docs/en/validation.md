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

Check that a report cannot be confirmed without a date, a measurement and explicit confirmation. Try 72.0 kg, 18.0 kg fat mass and 25.0% body fat. Changing 25.0% to 24.0% must trigger a discrepancy. Correct and recheck 25.0% to verify the trailing zero survives. Keep 59.1 kg, 21.5 kg and 36.3% unchanged because their rounding intervals overlap. Check [read-only export](storage.md) with synthetic records and verify the stored ciphertext is unchanged.

Browser sizes simulate devices. Mock reader responses do not demonstrate macOS Vision accuracy on real reports.

## Questions and corrections

The [explanation rules](../../frontend/src/studio/explanation.ts) check the sheet, input revision and reference edition. The commands above include the [rule tests](../../frontend/tests/explanation.spec.ts) and [browser tests](../../frontend/tests/report.spec.ts).

1. Add skeletal muscle mass of 28.0 kg to the [body fat example](body-input.md). Change the percentage to 24.0% and return with only skeletal muscle confirmed. The previous ratio and citations should disappear.
2. Change the three values to 59.1 kg, 21.5 kg and 36.3% and confirm them again. The same question should distinguish the printed 36.3% from the recalculated approximation of 36.4%. Display rounding can explain the difference. This test cannot verify the device algorithm or measurement error.
3. Open the skeletal muscle and visceral fat questions in turn. Check that the previous question’s values disappear. End the session and start again with no question or interests selected.

## Reader contract and retries

Update the [server contract](../../backend/app/body_contract.py) and [browser decoder](../../frontend/src/studio/bodyReader.ts) together. The body of `POST /api/v1/body-input/read` contains file bytes. Headers `X-Sheet` and `X-Request` are 32 lowercase hex characters generated per sheet and per attempt respectively. `X-Revision` is the input revision starting at zero. A successful response echoes all three in `identity`. A retry on the same revision still uses a fresh request ID. Older clients are incompatible.

[Parser tests](../../backend/tests/test_body_sheet.py) vary synthetic positions and numbers to distinguish current measurements, history, duplicates and conflicts. [Browser tests](../../frontend/tests/body-input-mobile.spec.ts) check a server-generated example and simulate failed transport cancellation to verify that late replies after edits, replacement or exit are discarded. The success payload in `result` gives either a reason for manual review or a timestamp and five individual candidates or issues. Everything is unconfirmed. A malformed response is discarded in full.
