# Exercise Plan Studio

[한국어](README.md) · [Quick start](#quick-start) · [Screenshots and PDFs](#screenshots-and-sample-pdfs) · [Architecture](#architecture) · [Documentation](#documentation)

[Copyright and permitted use](public-docs/en/license.md) · [Third-party software and font notices](public-docs/en/third-party-notices.md) — No public license has been granted for original project materials.

**A local web app for trainers and exercise professionals.** Create a plan for one to eight weeks or review an existing one against a client’s schedule, equipment and exercise restrictions. See how editing one session affects weekly training volume.

Planning, single-visit consultations and PDF export run in your browser without an API server or AI model. The interface and PDFs are in Korean. Single visits also support [optional local AI assistance](public-docs/en/consultation.md).

## Demo

Shortening the walk from 25 min to 17 min 6 sec brings the estimated session time **from 37 min 54 sec to 30 min**, keeping all six resistance sets and the same rest intervals.

![A longer walk pushes the session over its time limit. The trainer compares an alternative, applies it and checks the full plan again.](public-docs/assets/demo/session-review.gif)

[Follow the demo](public-docs/en/getting-started.md#first-exercise) · [Phone view](public-docs/assets/screenshots/mobile.png) · [Final plan PDF](public-docs/assets/sample-outputs/plan.pdf)

## Quick start

With Node.js 22.12 or later and npm installed, run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[Open the workspace](http://127.0.0.1:5174) · [First exercise · from draft to PDF](public-docs/en/getting-started.md#first-exercise) · [Set up the optional API](public-docs/en/getting-started.md#optional-api-setup)

## Key features

- **Edit one plan across four views.** Changes to a session carry over to the day, week, month and full-plan views.
- **Review the whole plan.** In general auto-generated drafts, check for movement goals missing throughout the plan and reasons preferred exercises were left out.
- **Check an imported plan against the source.** When the text says “걷기 15~20분” (walk for 15–20 minutes), the app leaves the duration blank for the trainer to confirm.
- **Compare alternatives.** Preview session times and weekly totals before swapping an exercise, shortening a session or rescheduling a week. For general plans, select available weekdays to compare different gaps between sessions while keeping their order and amounts. Check any mismatch between the exercise card and the entered movement purpose before swapping.
- **Show a session to the client.** In a finalized plan, select a session and choose **회원에게 보여주기** to view exercise order, amounts, rest and adjustment instructions in full screen. Tap an exercise name for details.
- **Keep finalized versions intact.** Editing a draft preserves earlier versions. [Save manually or enable autosave for the current record](public-docs/en/getting-started.md#save-and-reopen). Check that saving finished before closing the tab.
- **Wrap up a single visit.** Send the client home with agreed actions or, if none were chosen, a summary and points to clarify.
- **[Keyboard navigation](public-docs/en/getting-started.md#keyboard-navigation)** lets you skip long forms and jump to plan setup or review findings on wide screens.

**Compare alternatives at phone width**

![Phone-width comparison with six resistance sets and unchanged rests. Walking drops to 17 min 6 sec.](public-docs/assets/screenshots/mobile.png)

## Screenshots and sample PDFs

![The Korean start screen offers a new plan, a review of an existing plan and a single consultation.](public-docs/assets/screenshots/tasks.png)

| [Two-week schedule · PDF](public-docs/assets/sample-outputs/plan.pdf) | [First session · PDF](public-docs/assets/sample-outputs/plan.pdf) | [Single visit · PDF](public-docs/assets/sample-outputs/consultation.pdf) |
|---|---|---|
| [![Calendar with four training dates and page references](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Six resistance sets and a 17 min 6 sec walk from the demo](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Up to eight minutes of indoor walking including breaks after lunch on Mondays and Thursdays](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

All screens and PDFs use synthetic cases. The first two pages come from the plan in the demo. The third shows a lunchtime walk agreed on in a separate consultation. Long exercise names wrap within the table. Long consultation instructions appear in an appendix keyed by action number.

## Architecture

```mermaid
flowchart TD
    P["Plan review · reviewKey"] --> F["Selected final version"]
    V["Visit review · visitKey"] --> F
    F --> H["Shared document · Handout"]
    H --> A["Preview"]
    H --> D["PDF"]
```

The [plan model](frontend/src/studio/model.ts) combines the client record, the entire plan, the body composition data revision and the review policy in a `reviewKey`. A change to any input invalidates earlier reviews and alternatives. The app reruns checks before finalizing a plan.

[Consultations](frontend/src/studio/visitModel.ts) track reviews separately with `visitKey`. Both workflows convert the selected final version into a [shared document format](frontend/src/studio/handoutDocument.ts) for the preview and [PDF export](frontend/src/studio/handoutPdf.ts).

After showing the start screen, the app preloads the editor when the browser is idle. The first PDF export fetches two Korean fonts from the app server. The browser compresses and embeds them in the PDF and reuses the downloaded fonts when you export another edition on the same page. If loading fails, check the connection and retry from the same final version.

When [shortening a session](public-docs/en/alternatives.md#fit-a-session-into-a-time-limit), the estimate includes exercise, rest and transition time. The comparison shows what stays fixed and what changes. Applying it triggers a fresh review of the entire plan.

## Tech stack

| Role | Technology |
|---|---|
| Interface, planning and consultation | React · TypeScript · Vite |
| Browser storage and PDF generation | localStorage · pdf-lib · fontkit |
| Optional service | Python · FastAPI (body composition report OCR and Ollama interview excerpts) |
| Report OCR | Swift · Vision · PDFKit on the same Mac |
| Testing | Playwright · pytest |

## Testing and limitations

See [GitHub Actions runs](https://github.com/ParkJsoo/exercise-plan-studio/actions) for pytest, type checks, production builds and Playwright results by commit. [CI workflow](.github/workflows/ci.yml) · [Test commands and scope](public-docs/en/validation.md)

- Tests in Chrome, Firefox and WebKit cover finalizing plans and visit guides, downloading PDFs and saving and restoring encrypted work at desktop, tablet and phone widths. Printing and PDF sharing on physical iOS and Android devices remain unverified.
- The [manual and app workflow comparison](public-docs/en/validation.md#compare-manual-and-app-workflows) records time to first draft, time to a reviewed PDF and items edited. Time savings for professionals have yet to be measured.

> **Checks may miss exercise restrictions depending on how health notes are worded.** Compare the plan with the source before finalizing. Software checks cannot establish clinical safety.

- For clients under 18, the app blocks automatic plan generation, plan finalization and approval of specific exercise actions in a consultation. A professional must confirm the rehabilitation stage and permitted activities.
- On first save, set a storage password of at least 12 characters for plans and consultations in this browser. Save and select **저장소 잠그기** (Lock storage) before stepping away. After 15 minutes of inactivity, the app locks tabs with open storage on the same site in this browser. A lost password cannot be recovered.
- Use [encrypted backup and restore](public-docs/en/getting-started.md#save-and-reopen) to move one editable record or all saved records. There is no automatic sync. Avoid entering real health information on a shared device.

## Documentation

- **Planning and consultations** — [New plans](public-docs/en/plan-creation.md) · [Plan review](public-docs/en/plan-review.md) · [Alternatives](public-docs/en/alternatives.md) · [Single visits](public-docs/en/consultation.md)
- **Client context** — [Locations and equipment](public-docs/en/equipment.md) · [Rehabilitation](public-docs/en/rehabilitation.md) · [Body composition](public-docs/en/body-input.md)
- **Development** — [Setup and storage](public-docs/en/getting-started.md) · [Architecture and source map](public-docs/en/technical-architecture.md) · [Validation](public-docs/en/validation.md)
