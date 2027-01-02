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

Enter a date and at least one measurement. Check that 72.0 kg and 18.0 kg of fat produce 25.0%. Reload and check values and decimal places. Test [legacy export](storage.md) with synthetic records.

Browser sizes simulate devices. Mock reader responses do not demonstrate macOS Vision accuracy on real reports.

## Questions and corrections

The [explanation rules](../../frontend/src/studio/explanation.ts) check the sheet, input revision and reference edition. The commands above include the [rule tests](../../frontend/tests/explanation.spec.ts) and [browser tests](../../frontend/tests/report.spec.ts).

1. Add 28.0 kg of skeletal muscle to the [example](body-input.md). Changing fat mass to 80 kg should show an inline error and remove the previous calculation and citations.
2. Change weight and fat mass to 59.1 kg and 21.5 kg. The calculated percentage should be approximately 36.4%.
3. Open the skeletal muscle and visceral fat questions in turn. Check that the previous question’s values disappear. End the session and start again with no question or interests selected.

## Reader contract and retries

Update the [server contract](../../backend/app/body_contract.py) and [browser decoder](../../frontend/src/studio/bodyReader.ts) together. The body of `POST /api/v1/body-input/read` contains file bytes. Headers `X-Sheet` and `X-Request` are 32 lowercase hex characters generated per sheet and per attempt respectively. `X-Revision` is the input revision starting at zero. A successful response echoes all three in `identity`. A retry on the same revision still uses a fresh request ID. Older clients are incompatible.

[Parser tests](../../backend/tests/test_body_sheet.py) vary synthetic positions and numbers to distinguish current measurements, history, duplicates and conflicts. [Browser tests](../../frontend/tests/body-input-mobile.spec.ts) check a server-generated example and simulate failed transport cancellation to verify that late replies after edits, replacement or exit are discarded. The success payload in `result` gives either a reason for manual review or a timestamp and five individual candidates or issues. Everything is unconfirmed. A malformed response is discarded in full.

## Compare sentence analysis with direct selection

[Rules](../../shared/intent.json) constrain candidate spans. [Structured outputs](https://docs.ollama.com/capabilities/structured-outputs) classify each span by subject, negation or withdrawal and suggest a follow-up. The [server](../../backend/app/intent.py) and [browser](../../frontend/src/studio/intent.ts) check grounding and format. `POST /api/v1/report/intent` takes `text` and `identity`. A suggestion requires matching sheet, revision, request ID, utterance ID and rule version, with `confirmed` set to false. [Server tests](../../backend/tests/test_intent.py) and [browser tests](../../frontend/tests/intent.spec.ts) simulate the model.

1. With the 72.0 kg example above, select thigh muscle growth, Monday and Friday, home and 20 minutes. Open the question about the difference between fat mass and percentage.
2. In a fresh session verify the same values. With the [actual local model](getting-started.md), analyze “지방이 18인데 옆에는 왜 25예요? 허벅지를 키우고 싶고 월·금엔 집에서 20분 돼요.” Compare the five quotes, then the calculation and selections after confirmation.
3. Type “체지방률 25가 아니라 24예요.” The prior explanation should disappear and the original value should remain until edited manually. Cancel or end while waiting and check that delayed suggestions stay discarded.

Alternate the order and repeat each path at least three times. Time both the question after verification and the complete session through correction, rechecking and exit. Track actions, typed characters, omissions, errors and recovery. Synthetic examples and automated timings cannot establish user effort or clinical validity.
