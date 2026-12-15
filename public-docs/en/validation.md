# Validation and limitations

[Project overview](../../README.en.md) · [한국어](../ko/validation.md) · [Architecture](technical-architecture.md)

## What needs a human check?

**Compare health notes and restriction settings with the source.** If you select **운동 제한 없음 확인** (No restrictions confirmed) and enter `스쿼트는 허용하지 않음` (Squats are not permitted) in the health notes, the app blocks finalization of a plan containing bodyweight squats. The app also checks for requests such as “스쿼트는 당분간 피해주세요” (avoid squats for now) and “걷기는 당분간 쉬세요” (pause walking for now) against the relevant exercise. The check also covers short notes such as “당분간 스쿼트 하지 않기” (no squats for now) and “걷기는 당분간 금물” (no walking for now). “보행 허가 전” (walking pending clearance) calls for confirmation. With separate instructions such as “걷기는 가능하나 자전거는 보류” (walking permitted, cycling on hold), the app checks each activity and replacement candidate separately. Confirm the duration and scope yourself. Other wording may go undetected. Pause finalization if the source and settings disagree, even if the review reports no conflicts. Verify the source and scope, correct the restrictions and plan, then repeat the review. Apply the same check in [single-visit consultations](consultation.md).

- The app does not recommend exercises for minors or select rehabilitation stages automatically. [Rehabilitation plans](rehabilitation.md) require instructions and limits confirmed by the responsible professional.
- Adjust the load and volume in general drafts using a professionally confirmed method and observed responses. Text alone cannot establish that a restriction has been lifted.
- Professional workflow efficiency, recommendation quality, clinical outcomes, and recognition accuracy on real body composition reports each need separate evaluation.

## Simulating members

Install the frontend dependencies and run these commands from the repository root.

```sh
npm --prefix frontend run simulate:members
MEMBER_INDEX=17 npm --prefix frontend run simulate:members
```

The first command checks 1,536 synthetic profiles over 24 weeks each. It crosses four goals, four lifts, three schedules, two effort scales (RPE and RIR), four initial doses and four response sequences. The second replays a single member (0–1535). Each run replaces `results.json` (settings and failures) and `decisions.csv` (verified weekly decisions) under `.cache/member-simulation/`. Each member stops at the first mismatch. Any mismatch fails the command.

The [scenarios](../../frontend/tests/simulation/cohort.ts) simulate feedback on one lift and professional selection of a proposal. Each finalized dose feeds the next observation. After a hold or a request for clarification, the reviewer rechecks recovery against the last performance without assuming a new session. Weekly decisions are correlated. This exercise does not establish automatic updates in the app or predict real responses.

## Reading a finalized PDF

Plans and consultation guides created with **PDF 파일 받기** (Download PDF) include structure tags for headings, paragraphs and tables. In viewers that support these tags, you can navigate by heading and find the date and session number in the same calendar cell. Each **회차 찾아보기** (Session index) row includes the date, exercises, estimated duration and page number. In a consultation guide, **언제** (When) and **어디서** (Where) each precede their corresponding details.

Table navigation and reading order vary by viewer. If dates and sessions are read separately, compare the session index with the session number and date at the top of the listed page. Printing the webpage directly from the browser does not use this PDF structure. The [PDF structure tests](../../frontend/tests/handout-structure.spec.ts) check the order encoded in the file. Speech output with VoiceOver and TalkBack and physical printouts still need separate checks.

## Compare manual and app workflows

Download the repository and open the [observer sheet](../../evals/workflow/index.html) in a browser. Keep the CSS and JS files alongside it. The sheet is in Korean and sends no records to a server. The [tests](../../frontend/tests/workflow-evaluation.spec.ts) use a simulated clock to check recording and calculations.

1. **Prepare.** Separate practice runs from observations of consenting professionals. Keep the device, app version, manual tool and practice time constant. Save different conditions separately and note the version and tools alongside the files. Assign consecutive numbers starting at 1. Omit names and real client data.
2. **Run two tasks.** Each person writes one two-week plan in a blank document and another in the app. Cases A and B differ in age and dates with matching time limits, equipment and goals. The starting tool and case rotate over four participants. Do not copy the first result into the second task.
3. **Time the work.** Start when the case appears. Mark the first draft when all four sessions are present, immediately after generation in the app. Keep the clock running through review and opening the client PDF. Retain interruptions and 20-minute timeouts.
4. **Score the PDF.** Check dates, time limits, equipment, exercise order, dose, intensity, rest and adjustment rules. Flag omissions. After the first draft, changing a walk’s duration and intensity in one session counts twice. Editing the same duration twice counts once. Count each addition, deletion or substitution once without recounting its fields. Include changes made through alternatives.
5. **Keep the records.** Download JSON, check the saved file, then confirm the save before closing the tab. Load files of the same mode with distinct participant numbers together. To resume after one task, select the same number. Each export includes previous records.

Read completions alongside attempts and the number of completed app plans with zero edits. For participants who completed both tasks, the sheet reports median paired differences in seconds and edits (manual minus app). Positive values indicate a reduction with the app. Consider sample size, order effects and observer judgment. Zero edits alone cannot establish appropriateness or client comprehension.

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

After building, run the optional [browser compatibility tests](../../frontend/playwright.compat.config.ts) to check plan and [single visit](../../frontend/tests/visit-browser.spec.ts) finalization, PDF downloads, encrypted saves and restores, and recovery from lock errors in Chromium, Firefox and WebKit. The tests simulate touch at 390 and 820px and use a mouse at 1320px. Firefox uses a resized viewport and touch input without mobile mode.

```sh
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:compat
```

This suite uses the web preview server without an API. Override the default port of 5205 with `STUDIO_COMPAT_PORT`. Each run replaces synthetic screenshots and PDFs in `.cache/compat/`.

| Area | Example checks |
|---|---|
| [Backend](../../backend/tests/) | Local API responses, legacy rules, input errors |
| [Period plans](../../frontend/tests/studio-mobile.spec.ts) | Panel changes, simulated rotation, edits, alternatives, review, and finalization for new and imported plans at 360, 390, 768, and 1024px |
| [Keyboard navigation](../../frontend/tests/keyboard-navigation.spec.ts) | Moving between plans and consultations, reaching review and restoring focus after cancellation at 390, 820 and 1320px. Screen reader testing is still pending. |
| [Touch simulation](../../frontend/tests/plan-touch.spec.ts) | Taps at 390 and 820px, clicks at 1320px, simulated rotation, resolving a time limit conflict, review, finalization, PDF page counts and reopening saved work |
| [Single visits](../../frontend/tests/visit-workflow.spec.ts) | Selecting some actions and holding others, finalizing guides, and recording delivery at 390, 768, and 1360px |
| [Planning model](../../frontend/tests/studio-model.spec.ts) | Invalidating a review after member or plan changes, aggregating days, weeks, months, and periods |
| [Planning modules](../../frontend/tests/plan-modules.spec.ts) | Runtime dependency cycles, revisions and amounts through generation, shortening, review and finalization of a two-week plan |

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

## Simulating restrictions and rehabilitation

Run `npm --prefix frontend run simulate:health` from the repository root. The [synthetic scenarios](../../frontend/tests/health/scenario.ts) cross five goals, six movements, three schedules, three durations and four doses for 1,080 profiles. They check generation, review and finalization when confirmed orders become unverified, conflicting or prohibited. After a stage and dose change, they check that old reviews and shorter aerobic alternatives cannot be reused and that the new order and earlier snapshot remain distinct.

Each run replaces `results.json` (settings, counts and failures) and `decisions.csv` (expected and actual permission per step) in `.cache/health-simulation/`. Profile IDs start at P0 in generation order. Missed restrictions and excessive blocks are counted separately. A mismatch or execution error fails the run. Decisions within a case are correlated. Synthetic orders are for software checks only and cannot establish clinical validity or guide prescriptions.

[Note cases with N IDs](../../frontend/tests/health/notes.ts) check walking and cycling separately across five fields. For example, “걷기 허가를 기다리는 중” (awaiting permission to walk) puts walking on hold. “걷기는 허용되고 자전거는 금지” (walking allowed, cycling prohibited) blocks cycling. Each other activity must satisfy its own requirements. Compare the original text with current orders because phrasing outside the supported patterns can be missed.
