# Exercise Plan Studio

[한국어](README.md) · [Quick start](#quick-start) · [Screenshots and PDFs](#screenshots-and-sample-pdfs) · [Architecture](#architecture) · [Documentation](#documentation)

**A local web app for trainers and exercise professionals.** Create a plan for one to eight weeks or review an existing one against a client’s schedule, equipment and exercise restrictions. See how editing one session affects weekly training volume.

Planning, single-visit consultations and PDF export run in your browser without an API server or AI model. The interface and PDFs are in Korean.

## Demo

Shortening the walk from 25 min to 17 min 6 sec brings the estimated session time **from 37 min 54 sec to 30 min**, keeping all six resistance sets and the same rest intervals.

![A longer walk pushes the session over its time limit. The trainer compares an alternative, applies it and checks the full plan again.](public-docs/assets/demo/session-review.gif)

[Over the time limit](public-docs/assets/screenshots/conflict.png) · [After applying the alternative](public-docs/assets/screenshots/reviewed.png) · [How the comparison works](public-docs/en/alternatives.md#fit-a-session-into-a-time-limit) · [Final plan PDF](public-docs/assets/sample-outputs/plan.pdf)

## Key features

- **Edit one plan across four views.** Changes to a session carry over to the day, week, month and full-plan views.
- **Check an imported plan against the source.** When the text says “걷기 15~20분” (walk for 15–20 minutes), the app leaves the duration blank for the trainer to confirm.
- **Compare alternatives.** Preview session times and weekly totals before swapping an exercise, shortening a session or rescheduling a week.
- **Keep finalized versions intact.** Editing a draft preserves earlier versions. Finalizing does not save your work automatically. [Save before closing the tab](public-docs/en/getting-started.md#save-and-reopen).
- **Wrap up a single visit.** Send the client home with agreed actions or, if none were chosen, a summary and points to clarify.

## Screenshots and sample PDFs

![The Korean start screen offers a new plan, a review of an existing plan and a single consultation.](public-docs/assets/screenshots/tasks.png)

| [Two-week schedule · PDF](public-docs/assets/sample-outputs/plan.pdf) | [First session · PDF](public-docs/assets/sample-outputs/plan.pdf) | [Single visit · PDF](public-docs/assets/sample-outputs/consultation.pdf) |
|---|---|---|
| [![Calendar with four training dates and page references](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Six resistance sets and a 17 min 6 sec walk from the demo](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Up to eight minutes of indoor walking including breaks after lunch on Mondays and Thursdays](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

All screens and PDFs use synthetic cases. The first two pages come from the plan in the demo. The third shows a lunchtime walk agreed on in a separate consultation.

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

## Tech stack

| Role | Technology |
|---|---|
| Interface, planning and consultation | React · TypeScript · Vite |
| Browser storage and PDF generation | localStorage · pdf-lib · fontkit |
| Optional services | Python · FastAPI (legacy aerobic checker and body composition reports) |
| Report OCR | Swift · Vision · PDFKit on the same Mac |
| Testing | Playwright · pytest |

## Quick start

With Node.js 22.12 or later and npm installed, run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[Open the workspace](http://127.0.0.1:5174) · [Try a synthetic plan](public-docs/en/getting-started.md#first-exercise) · [Set up the optional API](public-docs/en/getting-started.md#optional-api-setup)

## Testing and limitations

[App revision 8f9bbd7](https://github.com/ParkJsoo/exercise-plan-studio/commit/8f9bbd70287fc8012ae7a7e19f4f98d0eff66b73) passed 199 pytest tests, 745 Playwright tests and the production build. Tests include simulated widths of 360, 390, 768 and 1024 px. Printing and PDF sharing on physical iOS and Android devices remain unverified. [Test commands and scope](public-docs/en/validation.md)

> **Checks can miss an exercise prohibition in a health note when restrictions are marked as absent.** Compare the plan with the source before finalizing. Software checks cannot establish clinical safety.

- For clients under 18, the app blocks automatic plan generation, plan finalization and approval of specific exercise actions in a consultation. A professional must confirm the rehabilitation stage and permitted activities.
- Saved work stays in the current browser and does not sync across devices. Avoid entering real health information on a shared device.

## Documentation

- **Planning and consultations** — [New plans](public-docs/en/plan-creation.md) · [Plan review](public-docs/en/plan-review.md) · [Alternatives](public-docs/en/alternatives.md) · [Single visits](public-docs/en/consultation.md)
- **Client context** — [Locations and equipment](public-docs/en/equipment.md) · [Rehabilitation](public-docs/en/rehabilitation.md) · [Body composition](public-docs/en/body-input.md)
- **Development** — [Setup and storage](public-docs/en/getting-started.md) · [Architecture and source map](public-docs/en/technical-architecture.md) · [Validation](public-docs/en/validation.md)
