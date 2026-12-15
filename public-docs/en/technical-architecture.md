# Where planning and consultation run

[Project overview](../../README.en.md) · [한국어](../ko/technical-architecture.md) · [Run locally](getting-started.md)

The React and TypeScript workspace builds and reviews plans, prepares consultation guides, and generates PDFs in the browser. FastAPI handles optional body composition reading and the legacy aerobic checker.

```mermaid
flowchart TD
    subgraph browser["Browser"]
        A["Member details and confirmed measurements"]
        B["Generate or import a plan"]
        C["Edit and compare alternatives"]
        D["Review the current plan"]
        E["Finalized plan"]
        F["Single visit and action selection"]
        G["Review visit and finalize guide"]
        H["Selected edition on screen and in PDF"]
        I["Browser storage"]
        A --> B --> C --> D
        D -->|Edit| C
        D -->|Professional confirmation| E --> H
        A --> F --> G --> H
        C -. Manual save .-> I
        E -. Manual save .-> I
        F -. Manual save .-> I
        G -. Manual save .-> I
    end
    J["Optional report"] -->|Request automatic reading| K["FastAPI and Vision on the local Mac"]
    K -->|Compare with source and confirm| A
    J -->|Enter manually and confirm| A
```

## What happens after a session edit

[model.ts](../../frontend/src/studio/model.ts) exposes the public API used by the UI and other callers. Internal planning modules import each rule directly from its implementation.

| Task | Implementation |
|---|---|
| Draft | [Generation](../../frontend/src/studio/plan/generate.ts) builds candidate schedules using [movement selection](../../frontend/src/studio/plan/selection.ts) and [resistance dose](../../frontend/src/studio/plan/resistance.ts). |
| Review | [Review](../../frontend/src/studio/plan/review.ts) checks [client constraints](../../frontend/src/studio/plan/constraints.ts), [session timing](../../frontend/src/studio/plan/timing.ts) and [weekly patterns](../../frontend/src/studio/plan/weekly.ts). |
| Alternatives | [Comparison and application](../../frontend/src/studio/plan/alternatives.ts) cover [shortening](../../frontend/src/studio/plan/shorten.ts), [substitutions](../../frontend/src/studio/plan/replace.ts) and [aerobic extensions](../../frontend/src/studio/plan/aerobic.ts). |
| Finalization | [Finalization](../../frontend/src/studio/plan/finalize.ts) runs a fresh review and preserves the inputs and outcome together. |

1. [Studio.tsx](../../frontend/src/studio/Studio.tsx) tracks member details, the plan, confirmed measurements and their revision, review results, and finalized editions. [importer.ts](../../frontend/src/studio/importer.ts) reads a limited set of expressions from pasted plans. It leaves ambiguous values such as ranges blank for comparison with the source.
2. In [edit.ts](../../frontend/src/studio/plan/edit.ts), `editPlan` increments the plan revision. Day, week, month, and full-period views select sessions from the same plan. A calendar week can cover different dates from a seven-day block anchored to the start date.
3. `reviewKey` includes the policy version, member details, full plan, and measurement revision. `reviewIsCurrent` compares current input with the key recorded at review. `applyAlternative` also requires a match with the key recorded when the alternative was generated.
4. `finalizePlan` checks that the review is current and runs `reviewPlan` again. Blocking findings prevent finalization. It preserves a copy of the plan and review so that the previous edition stays available after further edits.

The [restriction checks](../../frontend/src/studio/restrictionNotes.ts) and [exercise requests](../../frontend/src/studio/exerciseChoicesModel.ts) depend on wording and exercise names. See [Validation and limitations](validation.md) for an example that requires manual comparison.

## Consultations and handouts

[Consultation suggestions](../../frontend/src/studio/visit/suggest.ts) and [alternatives](../../frontend/src/studio/visit/alternatives.ts) share [restriction checks](../../frontend/src/studio/visit/restrictions.ts) and [duration checks](../../frontend/src/studio/visit/duration.ts). The [final review](../../frontend/src/studio/visit/review.ts) checks selected actions again. Input, storage, review and output share [body measurement definitions](../../frontend/src/studio/bodyMeasurement.ts). The [dependency test](../../frontend/tests/plan-modules.spec.ts) checks planning, consultations and imports for cycles and dependencies on UI or storage modules.

| Area | How it works |
|---|---|
| Comparison and restore | [Comparison state](../../frontend/src/studio/comparisonState.ts) accepts results only for the active request. [Draft restore](../../frontend/src/studio/restoreDraft.ts) checks edition numbers and contents within the same workspace before opening a draft. |
| Consultation | [VisitStudio.tsx](../../frontend/src/studio/VisitStudio.tsx) and [visitModel.ts](../../frontend/src/studio/visitModel.ts) track the draft and review. After review, selected actions yield an action guide. With no selected action, the visitor gets an explanation and follow-up guide. |
| Persistence | [storage.ts](../../frontend/src/studio/storage.ts) and [visitStorage.ts](../../frontend/src/studio/visitStorage.ts) use separate `localStorage` keys for plans and consultations and validate saved data on read. Reopened drafts need a fresh review. |
| Output | [handoutDocument.ts](../../frontend/src/studio/handoutDocument.ts) maps the selected edition to a shared document for the screen and PDF. [handoutPdf.ts](../../frontend/src/studio/handoutPdf.ts) and [handoutRender.ts](../../frontend/src/studio/handoutRender.ts) use embedded Korean fonts and pdf-lib to generate files on demand. Consultation delivery is recorded separately. |
| File transfer | [backup.ts](../../frontend/src/studio/backup.ts) encrypts one record or all saved records and checks its format, version, history and key conflicts before restoring it. [Storage](../../frontend/src/studio/vault.ts) derives a separate key with PBKDF2 and binds each record to its identifier with AES-GCM. Record types and identifiers remain visible. The app keeps the key only in the open tab’s memory. |

The [start screen](../../frontend/src/main.tsx) preloads the editor during browser idle time or on task button hover or focus. When the browser reports data saving or a connection of 3G or slower, the app waits for selection. A selection during preloading reuses the same request. If the connection fails on first entry, reload and select the task again. The legacy checker loads separately.

Only PDF generation requests the font processing module and two Korean font files from the app server. Subsequent exports on the same page reuse the fonts after a successful render. Each PDF embeds both fonts in full. After drawing the last page, the renderer writes widths and Unicode mappings for text extraction only for the glyphs used in each font. The browser compresses the two fonts asynchronously with `CompressionStream`. If this API is unavailable or compression fails, pdf-lib handles compression. Switching editions during generation cancels the previous request.

The build separates the PDF engine from the font processor. See `licenses/pdf-components.txt` and `licenses/dependencies.md` in the build output for library notices.

## When the local API is involved

- Requesting automatic reading from [BodyInput.tsx](../../frontend/src/studio/BodyInput.tsx) sends the source to the [local API](../../backend/app/body_input.py) using `POST /api/v1/body-input/read`. The API passes the document to the [Swift reader](../../backend/app/body_reader.swift) and returns candidates for confirmation. See [Supported formats and manual entry](body-input.md).
- The [entry point](../../frontend/src/main.tsx) opens the [legacy aerobic checker](../../frontend/src/app.tsx) at `?legacy=1`. [FastAPI](../../backend/app/main.py) separates example replay from optional [Ollama text extraction](../../backend/app/llm_parser.py) before applying the [legacy rules](../../backend/app/rules.py). Period plans and consultations do not call this model.
- The aerobic checker uses [ruleset](../../rulesets/0.2.0.json) `0.2.0`. Requests specifying the older version are rejected. Omit `ruleset_version` in structured requests or use the current version. INT-02 defers external scale range checks and still reports explicit unit conflicts.
