# Exercise Plan Studio

[한국어](README.md) · [Quick start](#quick-start) · [Local AI setup](public-docs/en/getting-started.md#local-ai-setup) · [Sample PDFs](#screenshots-and-sample-pdfs) · [Documentation](#documentation)

**Exercise Consultation Studio** is a Korean web app for understanding your body composition and discussing exercise goals and constraints. In the professional workspace, trainers can prepare single-visit guides and build or review one to eight weeks of exercise plans.

Use [**체성분 상담 시작** (body composition Q&A)](public-docs/en/body-input.md) to check measurements from an InBody report and ask about topics such as the difference between fat mass and body fat percentage. You can describe your goals and usual activity in Korean without a report. Review the extracted answers and continue with the remaining questions. An optional local model can select the next question. This screen does not provide individual prescriptions or exercise clearance.

Choose **요약·저장 → 전문가와 함께 보기 → 전문가와 운동계획 준비** (Summary and save → View with a professional → Prepare a plan together) to use selected answers in a draft with a professional. Measurements are opt-in. Opening the draft clears unsaved personal chat data. [Ask about the draft schedule and exercises](public-docs/en/body-input.md#ask-about-the-draft-schedule-and-exercises)

The core features run in the browser. For a single visit, an optional local model on the same computer can help draft the client’s question, a summary and a follow-up. The professional checks these against the note and confirms what the client agreed to.

[**LLM experiment · Selecting the current request in Korean notes**](public-docs/en/selector.md) — LoRA fine-tuning on 84 synthetic notes improved Qwen3 4B from 30 to 35 correct decisions on 40 separate test notes. The rules scored 37. Rescore predictions with Python alone or run [weekly training and model comparisons](public-docs/en/selector.md#recurring-training-on-synthetic-notes) separately from the app.

[**Manual and AI search in the consultation UI**](public-docs/en/lab.md#manual-and-ai-search-in-the-consultation-ui) — Both paths retrieved the expected evidence for nine synthetic questions. Through confirmation and the delivery record, AI saved one click and took longer.

[LLM dashboard and experiments](public-docs/en/lab.md) compare prediction errors across training runs and show retrieval results and consultation agent tool calls. [Dashboard preview](public-docs/assets/screenshots/llm-dashboard.png)

## From a note to a client guide

> I said I did eight push-ups, but watching the video, I only went all the way down five times. Do the others count?

In this example, the trainer chooses **메모로 상담 시작** (Start with a note) and **AI로 안내문 작성** (Draft with AI). The trainer checks both counts in the quoted note and clarifies which attempts went all the way down. With no exercise agreed, the guide asks the client to clarify what counts as a repetition.

![A Korean sample note is entered once. The trainer checks the quoted counts of eight attempts and five full repetitions, reviews the explanation and finalizes the guide.](public-docs/assets/demo/memo-guide.gif)

[View the draft](public-docs/assets/screenshots/memo-draft.png) · [Follow the consultation](public-docs/en/consultation.md#draft-a-guide-from-conversational-notes) · [Edited guide PDF](public-docs/assets/sample-outputs/memo-guide.pdf)

## Reviewing a plan and comparing alternatives

Shortening the walk from 25 min to 17 min 6 sec brings the estimated session time **from 37 min 54 sec to 30 min**, keeping all six resistance sets and the same rest intervals.

![A longer walk pushes the session over its time limit. The trainer compares an alternative, applies it and checks the full plan again.](public-docs/assets/demo/session-review.gif)

[Follow the demo](public-docs/en/getting-started.md#first-exercise) · [Phone view](public-docs/assets/screenshots/mobile.png) · [Final plan PDF](public-docs/assets/sample-outputs/plan.pdf)

## Screenshots and sample PDFs

![Personal home with a report entry point, consultation prompts and saved records](public-docs/assets/screenshots/tasks.png)

| [Two-week schedule · PDF](public-docs/assets/sample-outputs/plan.pdf) | [First session · PDF](public-docs/assets/sample-outputs/plan.pdf) | [Agreed action · PDF](public-docs/assets/sample-outputs/consultation.pdf) |
|---|---|---|
| [![Calendar with four training dates and page references](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Six resistance sets and a 17 min 6 sec walk from the demo](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Up to eight minutes of indoor walking including breaks after lunch on Mondays and Thursdays](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

All examples use synthetic data. Compare the [agreed lunchtime walk](public-docs/assets/sample-outputs/consultation.pdf) with the [explanation and follow-up](public-docs/assets/sample-outputs/memo-guide.pdf) for a visit without an agreed action.

## Quick start

Install Node.js 22.12 or later and npm. **For AI assistance, start with [local AI setup](public-docs/en/getting-started.md#local-ai-setup).** For browser features without AI, run the following commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

On the [personal home page](http://127.0.0.1:5174), choose **결과지 입력** (Enter a report) or a sample question. Use **요약·저장** (Summary and save) to keep a record and reopen it in **상담 기록** (Consultation history) in the same browser.

Open the [professional workspace](http://127.0.0.1:5174/?studio=1), choose **상담 시작** (Start consultation), enter any available details, and select **면담 시작** (Start interview). All basic details are optional. Choose **메모로 상담 시작** to organize a note you already have.

- After [local AI setup](public-docs/en/getting-started.md#local-ai-setup), **AI로 안내문 작성** drafts guide text and **로컬 AI로 정리** suggests excerpts for empty fields. Both send the entire note to the API and Ollama on the same computer. Omit identifying information and private notes.
- Follow [optional API setup](public-docs/en/getting-started.md#optional-api-setup) to serve the [AI workspace](http://127.0.0.1:8002) and read body composition reports on a Mac. A separate tablet cannot call the PC’s model remotely.
- [Follow-up questions](public-docs/en/consultation.md#follow-up-questions) appear automatically as you record answers. The app uses local AI when configured on the same computer. If it cannot connect, you can finish with the built-in questions.
- [Check sources and exercise time](public-docs/en/consultation.md#check-sources-and-exercise-time) to review population and source details, overlapping exercise times and restrictions.
- [Start a multi-week plan from a consultation](public-docs/en/consultation.md#start-a-multi-week-plan-from-a-consultation) to reuse confirmed details and add a goal, weekly schedule and any missing conditions.
- [Adjust the next plan from performance records](public-docs/en/plan-creation.md#adjust-the-next-plan-from-performance-records) by choosing which actual amounts to carry forward. The previous approved edition stays intact.

## Key features

- **Edit one plan across four views.** Changes to a session carry over to the day, week, month and full-plan views.
- **Review the whole plan.** In general auto-generated drafts, check for movement goals missing throughout the plan and reasons preferred exercises were left out.
- **Check an imported plan against the source.** When the text says “걷기 15~20분” (walk for 15–20 minutes), the app leaves the duration blank for the trainer to confirm.
- **Compare alternatives.** Preview session times and weekly totals before swapping an exercise, shortening a session or rescheduling a week. For general plans, select available weekdays to compare different gaps between sessions while keeping their order and amounts. Check any mismatch between the exercise card and the entered movement purpose before swapping. [Ask about differences and trade-offs](public-docs/en/body-input.md#ask-about-differences-and-trade-offs-before-applying-a-change) for each candidate, including what happens if you keep the original plan. With multiple candidates, [compare them by priority](public-docs/en/body-input.md#find-a-candidate-that-fits-your-priorities). [When none of the alternatives fit](public-docs/en/body-input.md#when-none-of-the-alternatives-fit), ask why and check which conditions to revisit.
- **Show a session to the client.** In a finalized plan, select a session and choose **회원에게 보여주기** to view exercise order, amounts, rest and adjustment instructions in full screen. Tap an exercise name for details.
- **Keep finalized versions intact.** Editing a draft preserves earlier versions. [Save manually or enable autosave for the current record](public-docs/en/getting-started.md#save-and-reopen). Check that saving finished before closing the tab.
- **Wrap up a single visit.** Send the client home with agreed actions or, if none were chosen, a summary and points to clarify.
- **[Keyboard navigation](public-docs/en/getting-started.md#keyboard-navigation)** lets you skip long forms and jump to plan setup or review findings on wide screens.

## Architecture

- **Browser** — React and TypeScript handle editing. The [plan](frontend/src/studio/model.ts) uses `reviewKey` and the [consultation](frontend/src/studio/visitModel.ts) uses `visitKey` to prevent a previous review from being applied after edits.
- **Optional services** — [FastAPI](backend/app/consultation.py) checks excerpts or draft text from Ollama. The app selects the follow-up from prepared wording. Body composition report reading on a Mac uses Swift, Vision and PDFKit.
- **Output** — The selected final version becomes a [shared document](frontend/src/studio/handoutDocument.ts) for the screen and [PDF](frontend/src/studio/handoutPdf.ts). The first PDF export fetches the Korean fonts from the app server.

## Testing and limitations

**AI drafts can omit numbers or restrictions and suggest an unrelated follow-up.** [Check the draft against the note](public-docs/en/validation.md#checking-consultation-drafts). The app does not automatically train on notes or edits. Verify health information, clearance, observed performance and client agreement directly.

See [GitHub Actions runs](https://github.com/ParkJsoo/exercise-plan-studio/actions) for pytest, type checks, production builds and Playwright results by commit. [CI workflow](.github/workflows/ci.yml) · [Test commands and scope](public-docs/en/validation.md)

- Tests in Chrome, Firefox and WebKit cover finalizing plans and visit guides, downloading PDFs and saving and restoring encrypted work at desktop, tablet and phone widths. Printing and PDF sharing on physical iOS and Android devices remain unverified.
- The [manual and app workflow comparison](public-docs/en/validation.md#compare-manual-and-app-workflows) records time to first draft, time to a reviewed PDF and items edited. Time savings for professionals have yet to be measured.

> **Checks may miss exercise restrictions depending on how health notes are worded.** Compare the plan with the source before finalizing. Software checks cannot establish clinical safety.

- For clients under 18, the app blocks automatic plan generation, plan finalization and approval of specific exercise actions in a consultation. A professional must confirm the rehabilitation stage and permitted activities.
- In the professional workspace, on first save, set a storage password of at least 12 characters for plans and consultations in this browser. Save and select **저장소 잠그기** (Lock storage) before stepping away. After 15 minutes of inactivity, the app locks tabs with open storage on the same site in this browser. A lost password cannot be recovered.
- In the professional workspace, use [encrypted backup and restore](public-docs/en/getting-started.md#save-and-reopen) to move one editable record or all saved records. There is no automatic sync. Avoid entering real health information on a shared device.

## Documentation

- **Planning and consultations** — [New plans](public-docs/en/plan-creation.md) · [Plan review](public-docs/en/plan-review.md) · [Alternatives](public-docs/en/alternatives.md) · [Single visits](public-docs/en/consultation.md)
- **Client context** — [Locations and equipment](public-docs/en/equipment.md) · [Rehabilitation](public-docs/en/rehabilitation.md) · [Body composition](public-docs/en/body-input.md)
- **Development** — [Setup and storage](public-docs/en/getting-started.md) · [Architecture and source map](public-docs/en/technical-architecture.md) · [Validation](public-docs/en/validation.md)

[Copyright and permitted use](public-docs/en/license.md) · [Third-party software and font notices](public-docs/en/third-party-notices.md) — No public license has been granted for original project materials.
