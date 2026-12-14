# Validation and limitations

[Project overview](../../README.en.md) · [한국어](../ko/validation.md) · [Architecture](technical-architecture.md)

## What needs a human check?

**Compare health notes and restriction settings with the source.** If you select **운동 제한 없음 확인** (No restrictions confirmed) and enter `스쿼트는 허용하지 않음` (Squats are not permitted) in the health notes, the app blocks finalization of a plan containing bodyweight squats. The app also checks for requests such as “스쿼트는 당분간 피해주세요” (avoid squats for now) and “걷기는 당분간 쉬세요” (pause walking for now) against the relevant exercise. Confirm the duration and scope yourself. Other wording may go undetected. Pause finalization if the source and settings disagree, even if the review reports no conflicts. Verify the source and scope, correct the restrictions and plan, then repeat the review. Apply the same check in [single-visit consultations](consultation.md).

- The app does not recommend exercises for minors or select rehabilitation stages automatically. [Rehabilitation plans](rehabilitation.md) require instructions and limits confirmed by the responsible professional.
- Adjust the load and volume in general drafts using a professionally confirmed method and observed responses. Text alone cannot establish that a restriction has been lifted.
- Professional workflow efficiency, recommendation quality, clinical outcomes, and recognition accuracy on real body composition reports each need separate evaluation.

## Software regression tests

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

| Area | Example checks |
|---|---|
| [Backend](../../backend/tests/) | Local API responses, legacy rules, input errors |
| [Period plans](../../frontend/tests/studio-mobile.spec.ts) | Panel changes, simulated rotation, edits, alternatives, review, and finalization for new and imported plans at 360, 390, 768, and 1024px |
| [Single visits](../../frontend/tests/visit-workflow.spec.ts) | Selecting some actions and holding others, finalizing guides, and recording delivery at 390, 768, and 1360px |
| [Planning model](../../frontend/tests/studio-model.spec.ts) | Invalidating a review after member or plan changes, aggregating days, weeks, months, and periods |

Viewport tests leave real iOS and Android touch input, keyboards, cameras, lock and resume, printing, and PDF delivery unverified. [Automatic body composition reading](body-input.md) requires a local Mac.

## Optional legacy aerobic checker

The [legacy checker](http://127.0.0.1:5174/?legacy=1) checks time, rest, equipment, intensity notation, and explicit restrictions for an adult repeating a single aerobic session each week. Period plans and consultations do not use this feature.

**예제로 검사** (Check an example) replays a saved extraction. **내 계획 검사** (Check my plan) requires a running local Ollama service and an installed model. Replace `YOUR_LOCAL_MODEL` with the name and tag from `ollama list`. These commands do not download or purchase a model.

```sh
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 AUDITOR_OLLAMA_MODEL=YOUR_LOCAL_MODEL \
  .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 5184
```

Open the [checker with the local model configured](http://127.0.0.1:5184/?legacy=1) and choose **내 계획 검사**. The limits are 3,500 characters for the plan and 1,500 for constraints. The app does not write these inputs to files. Check the model provider’s retention policy separately. If Ollama uses a port other than 11434, set `AUDITOR_OLLAMA_PORT` when starting the server.

### Evaluate the legacy parser

Prepare a separate synthetic dataset compatible with the [evaluation runner](../../evals/llm_audit.py). Set `/path/to/corpus` to the root containing `manifest.json` and the selected split’s `cases.json`, for example `development/cases.json`.

```sh
.venv/bin/python -m evals.llm_audit --corpus /path/to/corpus --split development --model YOUR_LOCAL_MODEL
```

Use `--split validation` for validation, `--case-id` for one case, and `--port` for another Ollama port. Records default to `artifacts/llm-parser/`. Keep real member data out of public tests and general logs.

Failures and withheld results are separate from completed runs. The completed count measures how many cases finished processing. It cannot establish extraction accuracy or recommendation quality for period plans.
