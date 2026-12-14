# Exercise Plan Studio

[한국어](README.md) · [Quick start](#quick-start) · [Sample PDFs](#member-handouts) · [Guides](#guides)

**A local workspace for trainers and exercise professionals.** Build a plan around a member’s schedule and equipment, then compare how an edit changes one session and the weekly totals. Once finalized, a plan or single-visit guide can be exported as a PDF. The app and handouts are in Korean.

## Can you keep six sets in a 30-minute session?

A member has time for two 30-minute sessions a week. In the first session of this two-week plan, increasing the walk from 17 to 25 minutes pushes the estimated duration over the limit once rests and transitions are included.

![The live workspace flags a time conflict after an edit, compares a shorter session, then checks the updated plan](public-docs/assets/demo/session-review.gif)

| First session | [Over the limit](public-docs/assets/screenshots/conflict.png) | [After applying the alternative](public-docs/assets/screenshots/reviewed.png) |
|---|---:|---:|
| Estimated time | 37 min 54 sec | **30 min** |
| Resistance work | 6 sets | **6 sets retained** |
| Walking | 25 min | 17 min 6 sec |

In **세션 대안** (session alternatives), set the target to 30 minutes. Choose **운동 시간 부족** (short on time), then **대안 찾기** (find alternatives). The option shown shortens the walk while keeping the exercise order and rest intervals. **적용하고 검토로 이동** applies the change and checks the whole plan again. The estimate assumes three seconds per repetition and 30 seconds between exercises.

## Three ways to start

![The Korean start screen offers a new plan, review of an existing plan, or a single consultation](public-docs/assets/screenshots/tasks.png)

| Task | Choose in the app | What happens |
|---|---|---|
| Build a schedule | [케이스로 계획 만들기](public-docs/en/plan-creation.md) | Confirm goals, experience, available days, equipment and restrictions. Draft 1–8 weeks and edit the same plan in day, week, month or full-period views. |
| Review an existing plan | [기존 계획 검토하기](public-docs/en/plan-review.md) | Paste dates and exercises, then compare the parsed values with the source. A range such as “걷기 15~20분” (walk 15–20 minutes) leaves the duration blank for you to confirm. |
| Give guidance in one visit | [1회 상담·실천 안내](public-docs/en/consultation.md) | Record agreed actions or issue an explanation with points to check if no action is selected. No account, return visit or InBody report is required. |

Compare [exercise substitutions, session lengths and weekly schedules](public-docs/en/alternatives.md). Changing member information, the plan or confirmed body measurements invalidates the previous review. Editing a draft leaves earlier finalized versions intact.

## Member handouts

These examples use **synthetic data**. The calendar and session sheet come from the plan finalized in the demo. The separate consultation guide records an agreement to walk after lunch.

| Two-week calendar | First session | Single-visit guide |
|---|---|---|
| [![Four training dates with page numbers for each session](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Session sheet with six resistance sets and a 17-minute 6-second walk](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![Indoor walking after lunch on Mondays and Thursdays, up to eight minutes including breaks](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

[Training plan PDF · 5 pages](public-docs/assets/sample-outputs/plan.pdf) · [Action guide PDF · 1 page](public-docs/assets/sample-outputs/consultation.pdf)

Select a finalized version and choose **PDF 파일 받기** (download PDF) or **인쇄** (print). Downloading or printing a consultation guide leaves its delivery status unchanged. Record the delivery method and reviewer once it has been handed over.

## How it works

- **React and TypeScript** — The [planning model](frontend/src/studio/model.ts) uses local exercise cards and rules. It checks the original inputs and version before applying an alternative and recalculates blocking issues before finalization.
- **Browser and pdf-lib** — The [selected snapshot](frontend/src/studio/handoutDocument.ts) supplies both the on-screen handout and the A4 PDF. Explicit saves keep plans and consultations separate in browser storage.
- **Python and FastAPI** — The local API supports optional body composition report reading on the same Mac and the legacy aerobic checker. Only the legacy checker offers an optional Ollama integration. Planning and consultations require no model or API key.

[Architecture diagram and source map](public-docs/en/technical-architecture.md) · [Legacy checker and evaluation](public-docs/en/validation.md)

## Quick start

Install Python 3.12+, Node.js 22.12+ and npm. Run these commands from the repository root on macOS or Linux.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend ci
```

Start the API in the first terminal.

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

Start the web app in a second terminal.

```sh
npm --prefix frontend run dev
```

[Open the workspace](http://127.0.0.1:5174) · [Try a synthetic plan](public-docs/en/getting-started.md) · [Local API docs](http://127.0.0.1:8002/docs)

## Validation and limits

At [app revision 8f9bbd7](https://github.com/ParkJsoo/exercise-plan-studio/commit/8f9bbd70287fc8012ae7a7e19f4f98d0eff66b73), 199 backend tests, 745 frontend tests and the production build passed. See [test commands and coverage](public-docs/en/validation.md) for synthetic scenarios and the distinction between simulated screen sizes and physical devices.

> **Compare health notes with the selected restrictions before finalizing.** If restrictions are marked as absent, the app can miss a conflicting note such as “스쿼트는 허용하지 않음” (squats are not permitted). Resolve discrepancies with the source even if no warning appears. Software checks cannot establish individual suitability or clinical safety.

- **Scope.** Adult fitness, body composition, strength and hypertrophy. Rehabilitation plans follow limits confirmed by a professional. The app does not assign rehabilitation stages. For people under 18, it blocks automatic plan generation, plan finalization and approval of specific exercise actions in a consultation.
- **Devices.** The interface and handouts are in Korean. Automatic report reading uses Swift, Vision and PDFKit on the same Mac. Manual entry and comparison with the original are available elsewhere.
- **Storage.** Finalizing does not save your work automatically. Save explicitly or download the PDF before closing the tab. Saved work stays in that browser with no cross-device sync. Keep real health information off shared devices.

## Guides

| Topic | Documentation |
|---|---|
| Getting started | [Walkthrough, storage and recovery](public-docs/en/getting-started.md) · [Single-visit consultation](public-docs/en/consultation.md) |
| Planning | [Drafts and starting volume](public-docs/en/plan-creation.md) · [Source review and finalization](public-docs/en/plan-review.md) · [Alternatives](public-docs/en/alternatives.md) |
| Member circumstances | [Locations and equipment](public-docs/en/equipment.md) · [Rehabilitation limits](public-docs/en/rehabilitation.md) · [Body composition input](public-docs/en/body-input.md) |
| Development | [Architecture](public-docs/en/technical-architecture.md) · [Tests and limitations](public-docs/en/validation.md) |
