# Validation and limitations

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/validation.md)

The [personal plan tests](../../frontend/tests/personal-week.spec.ts) use synthetic answers to check edits to the first session, preservation of the second, saving, reopening and pausing after a reported restriction. Simulated browser sizes cannot establish physical device usability or exercise suitability. [Try the walkthrough](first-consultation.md)

## Manual checks

Use fictional cases. Keep names, contact details and real health information out of tests and issue reports.

| Task | Expected result |
|---|---|
| Enter “평소 40분, 가끔 한 시간도 가능해요” (Usually 40 minutes, sometimes an hour) for duration | The usual 40 minutes is the baseline. Ambiguous durations prompt a follow-up. |
| Preview and undo a [first-day edit](plan-chat.md) | Original amounts remain until application. Undo restores durations and sets. |
| Choose **있거나 잘 모르겠어요** (Yes or unsure) for symptoms or restrictions | Planning pauses. Earlier saved records remain. |
| [Save and reopen](storage.md), then download a PDF | Check dates, exercise order and amounts against the applied plan. The PDF should exclude chat and the original report. |
| [Enter a body composition report](body-input.md) | Check dates, decimal points and units against the original. Enter missing readings manually. |

Browser defaults and mock API responses cannot confirm model connectivity. Follow [local AI setup](getting-started.md#local-ai-setup) to check for a live model response. Automated checks may miss phrasing and restrictions. They cannot establish exercise clearance or clinical effectiveness.

## Software regression tests

[GitHub Actions](../../.github/workflows/ci.yml) installs dependencies with Python 3.12 and Node.js 24 on pushes and pull requests targeting `main`, then runs pytest, type checks, the production build and the full Playwright suite. On Ubuntu, Chromium runs the full suite while Firefox and WebKit run the compatibility tests below in parallel. All three simulate viewport sizes. Physical mobile devices and macOS Vision OCR are outside this check.

After [installing both the web app and optional API dependencies](getting-started.md), run these commands from the repository root. Browser tests use the **built app**. Rebuild after frontend changes.

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

To use an installed Chrome browser, replace the last two commands with the following, specifying the actual executable path.

```sh
AUDITOR_CHROME_PATH="/path/to/chrome" npm --prefix frontend run test:e2e
```

The [Playwright configuration](../../frontend/playwright.config.ts) starts a separate API on port 8014 and web server on port 5204. If a port is busy, set `STUDIO_TEST_API_PORT` and `STUDIO_TEST_WEB_PORT` when running the tests.

After building, run the [browser compatibility tests](../../frontend/playwright.compat.config.ts) for key workflows in Chromium, Firefox and WebKit. They use the web preview server without an API. Override the default port of 5205 with `STUDIO_COMPAT_PORT`.

```sh
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:compat
```


## Exercise science references

Check the review date and source locations in the [catalogue](../../data/evidence/2026-12-18.jsonl) and populations and scope in the [knowledge base](../../data/knowledge/v1.json). The following commands query the local files. Search results alone cannot establish an appropriate exercise dose for an individual.

```sh
.venv/bin/python -m tools.evidence --topic strength --lang en
.venv/bin/python -m tools.knowledge --domain activity --age 18
```
