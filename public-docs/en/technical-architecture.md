# Where planning and consultation run

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/technical-architecture.md)

<details>
<summary>On this page</summary>

- [Personal planning and storage](#personal-planning-and-storage)
- [Professional plans and handouts](#professional-plans-and-handouts)
- [Implementation map](#implementation-map)
- [How plan chat handles a request](#how-plan-chat-handles-a-request)
- [From a note to a draft](#from-a-note-to-a-draft)
- [What happens after a session edit](#what-happens-after-a-session-edit)
- [Consultations and handouts](#consultations-and-handouts)
- [Reading body composition reports](#reading-body-composition-reports)

</details>

## Personal planning and storage

After answers are confirmed in the [interview](../../frontend/src/studio/BodyChat.tsx), the [personal plan view](../../frontend/src/studio/personal/WeekPanel.tsx) asks for age and current status. The [input adapter](../../frontend/src/studio/personal/planBridge.ts) identifies the user as the source. The browser builds a one-week draft and checks session duration, weekdays and blocking review findings.

- [Saving a plan](../../frontend/src/studio/personal/records.ts) adds the initial consultation and applied plan to personal history. The browser encrypts the records with AES-GCM and stores them under `exercise-plan-studio.personal.v1`. Web Locks coordinate writes across tabs.
- [Record validation](../../frontend/src/studio/personal/recordsSchema.ts) accepts older consultations without a plan. [My exercise](../../frontend/src/studio/personal/Library.tsx) opens a saved plan immediately and requires a fresh status check for edits. [Personal plan tests](../../frontend/tests/personal-week.spec.ts)
- When the user chooses to share, the [professional intake](../../frontend/src/studio/personal/PlanHandoff.tsx) uses selected answers and confirmed readings for a separate plan. Personal revisions and self-reports do not confer professional approval.

## Professional plans and handouts

The React and TypeScript workspace builds and reviews plans, prepares consultation guides, and generates PDFs in the browser. [FastAPI](../../backend/app/main.py) handles optional local AI assistance, body composition report reading and a server health check.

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

## Implementation map

| Behavior | Implementation and checks |
| --- | --- |
| Chat input and feedback | The [composer](../../frontend/src/studio/chat/ChatComposer.tsx) checks [input rules](../../frontend/src/studio/chat/question.ts) and links [feedback](../../frontend/src/studio/ui/InputFeedback.tsx) to the field. The [consultation session](../../frontend/src/studio/bodyChat/session.ts) interprets answers separately. |
| AI responses | The [request hook](../../frontend/src/studio/chat/useChatRequest.ts) distinguishes cancellation from a timeout. The [browser client](../../frontend/src/studio/consultationHttp.ts) and [server request checks](../../backend/app/local_http.py) handle transport. [Plan topics](../../backend/app/plan_question.py) use the same vocabulary for model requests and response validation. |
| Multiweek planning | [Plan setup](../../frontend/src/studio/workspace/PlanSetup.tsx) uses [draft inputs](../../frontend/src/studio/workspace/usePlanSetup.ts) and [panel navigation](../../frontend/src/studio/workspace/usePlanPanels.ts). [Generation](../../frontend/src/studio/plan/generate.ts) and [review](../../frontend/src/studio/plan/review.ts) can run independently of the UI. |
| Approval and delivery | The [approval view](../../frontend/src/studio/workspace/PlanApproval.tsx) manages acknowledgements for the current review. [Delivery](../../frontend/src/studio/workspace/PlanDelivery.tsx) uses the selected finalized edition for both the screen and the PDF. |
| Saving and restoring plans | [Workspace storage](../../frontend/src/studio/workspace/useWorkspaceStorage.ts) checks for edits from other tabs. [Restoring](../../frontend/src/studio/restoreDraft.ts) reconciles finalized editions. [Copying a draft](../../frontend/src/studio/workspace/copyWorkspace.ts) starts a new workspace. |
| Review and comparison | [Review stages](../../frontend/src/studio/plan/checks) check inputs, sessions, exercises, and weekly schedules in order. [Alternative search](../../frontend/src/studio/plan/options/search.ts) generates candidates for the requested scope. [Shared checks](../../frontend/src/studio/plan/options/candidates.ts) compare each candidate with the original plan. |

## How plan chat handles a request

1. Choose a session in a personal plan based on [interview answers](../../frontend/src/studio/personal/planBridge.ts) or in a general professional draft.
2. [Plan chat](../../frontend/src/studio/PlanReasonChat.tsx) [groups requests by item](../../frontend/src/studio/changeDialogue.ts). It holds ambiguous or conflicting values while keeping clear requests for the same session.
3. [Change checks](../../frontend/src/studio/conversationChange.ts) bind each request to the original session and verify combined time and restrictions. Applying the preview creates one revision. Changing inputs or the plan invalidates the proposal.
4. Given [comparison criteria](../../frontend/src/studio/planChange.ts), the personal plan shows eligible options inline. The professional [comparison panel](../../frontend/src/studio/ComparisonPanel.tsx) also supports adjusting criteria and searching again.
5. With local explanations enabled, the app may send one current question for [topic selection](../../backend/app/plan_question.py). The browser [validates the topic list](../../frontend/src/studio/planReasons.ts) and reads values from the current draft. Model responses cannot modify the plan.

[Change and application tests](../../frontend/tests/plan-change.spec.ts) · [Sharing and grouped edit tests](../../frontend/tests/personal-plan.spec.ts)

## From a note to a draft

```mermaid
flowchart TD
    N["Note in the browser"] -->|Default rules| B["Field candidates"]
    N -->|Only on an AI request| A["FastAPI on the same computer"]
    A -->|Entire note| M["Local model in Ollama"]
    M --> V["Server and browser checks"]
    V -->|Excerpts| B
    V -->|Wording and topic| W["Draft guide"]
    B --> R["Professional checks the note and edits"]
    W --> R
    R --> F["Review and finalize the visit"]
```

[Default rules](../../frontend/src/studio/visit/transcript.ts) run in the browser as you type. Choosing an AI option in the [note dialog](../../frontend/src/studio/VisitTranscript.tsx) triggers a [local request](../../frontend/src/studio/visit/localInterview.ts) with the whole note. Drafts and excerpts accept up to 1,000 characters. Question location accepts one line up to 280 characters. Ctrl/⌘ + Enter in the note field also requests excerpts.

### Source excerpts

`POST /api/v1/consultation/excerpts`

Qwen3 4B finds passages. The server checks that they appear in the note. The browser fills gaps while preserving existing values and avoiding ambiguous fields.

### Draft guide

The browser and local API share [request checks](../../data/consultation-requests.json). If they cannot isolate one current question, drafting and location stop before inference. The API returns HTTP 200 with `draft: null` for drafting or `note: null` for location. The `hold` field is `multiple` for potential multiple requests or `unclear` for an unclear current request. Excerpt extraction skips the question candidate and still checks the other fields.

When an attributed or answered question is clearly separate from a single current request, the API returns `questionOnly: true` without invoking a model. Drafting and excerpt extraction supply only the current question. For location, `before` is for source comparison only and is excluded from the summary.

`POST /api/v1/consultation/wording`

The installed drafting model proposes a source passage, question, summary and follow-up topic. [Wording checks](../../backend/app/consultation_wording.py) may substitute source text or prepared wording, or leave a field blank. The app supplies the follow-up from prepared text.

### Question location and evidence search

`POST /api/v1/consultation/locate` validates the index selected by Qwen3 4B with the [source location checks](../../backend/app/consultation_location.py). It returns the question and surrounding source text, or `null` for `note` on abstention.

`GET /api/v1/consultation/library` provides a [validated catalogue](../../tools/check_answer.py). [Browser search](../../frontend/src/studio/VisitEvidence.tsx) checks the note and edits locally. Retrieval runs without a model or AI processing slot.

### Requests and storage

The [consultation API](../../backend/app/consultation.py) checks for a local request and matching origin, then connects to Ollama over loopback. It checks supported installed tags and skips entries marked with a remote model or host. See [model setup](getting-started.md#local-ai-setup). The three AI features share one processing slot per server process. A concurrent request receives `429`. Model unavailability or a timeout returns `503`.

Editing the note or cancelling the request discards the previous response. The app does not save the original note as a separate visit field. Applied text and excerpts may appear in saved records or PDFs. Check server and model logging separately. The app does not automatically train on notes or edits. See [edit handling](../../frontend/src/studio/visit/edit.ts) and [draft checks](validation.md#checking-consultation-drafts).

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

The [personal home](../../frontend/src/studio/personal/PersonalHome.tsx) loads the chat view on demand. The [consultation tools](../../frontend/src/main.tsx) preloads the consultation screens during browser idle time or on task button hover or focus. When the browser reports data saving or a connection of 3G or slower, the app waits for selection. A selection during preloading reuses the same request. If the connection fails on first entry, reload and select the task again.

Only PDF generation requests the font processing module and two Korean font files from the app server. Subsequent exports on the same page reuse the fonts after a successful render. Each PDF embeds both fonts in full. After drawing the last page, the renderer writes widths and Unicode mappings for text extraction only for the glyphs used in each font. The browser compresses the two fonts asynchronously with `CompressionStream`. If this API is unavailable or compression fails, pdf-lib handles compression. Switching editions during generation cancels the previous request.

The build separates the PDF engine from the font processor. See `licenses/pdf-components.txt` and `licenses/dependencies.md` in the build output for library notices.

## Reading body composition reports

- Requesting automatic reading from [BodyInput.tsx](../../frontend/src/studio/BodyInput.tsx) sends the source to the [local API](../../backend/app/body_input.py) using `POST /api/v1/body-input/read`. The API passes the document to the [Swift reader](../../backend/app/body_reader.swift) and returns candidates for confirmation. See [Supported formats and manual entry](body-input.md).

[Run locally](getting-started.md)
