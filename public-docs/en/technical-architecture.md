# Where planning and consultation run

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/technical-architecture.md)

The React and TypeScript app handles answers and builds a one-week exercise plan in the browser. [FastAPI](../../backend/app/main.py) is required only for automatic report reading and local AI. [Setup](getting-started.md)

## Implementation map

| Step | What runs in the browser |
|---|---|
| [Interview](../../frontend/src/studio/BodyChat.tsx) | The [conversation state](../../frontend/src/studio/bodyChat/session.ts) separates input, pending suggestions and accepted answers. |
| [Prepare a plan](../../frontend/src/studio/personal/planBridge.ts) | Check answers, age and current status. Unresolved restrictions or missing requirements block plan generation. |
| [Weekly plan](../../frontend/src/studio/personal/WeekPanel.tsx) | After [generation](../../frontend/src/studio/plan/generate.ts), check duration, available weekdays, weekly frequency and [rule results](../../frontend/src/studio/plan/review.ts). |
| [Plan chat](../../frontend/src/studio/PlanReasonChat.tsx) | Distinguish questions about exercise purpose from edit requests. Compare estimated durations before applying [an alternative](../../frontend/src/studio/plan/alternatives.ts). |
| [Open records](../../frontend/src/studio/personal/Library.tsx) | Check the [stored format](../../frontend/src/studio/personal/recordsSchema.ts) and open the selected record. Verify current status again to edit or download a PDF. |

## Data on the device

[Saving](../../frontend/src/studio/personal/records.ts) writes encrypted records to the same browser’s `localStorage` under `exercise-plan-studio.personal.v1`. The app uses [Web Crypto](../../frontend/src/studio/encryption.ts) to derive a key from the password and encrypt records with AES-GCM. Web Locks coordinate writes so a tab can detect changes made in another tab before saving.

[Chat and plan saves](storage.md) include different information. The browser generates a separate [PDF](../../frontend/src/studio/personal/DownloadPlan.tsx) with a [schedule for each session](../../frontend/src/studio/handoutRender.ts). Clearing site data leaves downloaded files in place.

## Data sent by optional features

| Endpoint | Inputs and results |
|---|---|
| [Read measurements](../../backend/app/body_input.py) · `POST /api/v1/body-input/read` | Only an automatic read sends the original file to the same Mac. Verify the date and proposed values against the original. [Supported formats](body-input.md) |
| [Explanation topics](../../backend/app/consultation.py) · `POST /api/v1/consultation/body-topic`, `POST /api/v1/consultation/plan-topics` | Select topics from the current question. The browser uses verified readings or the current plan to explain them. |
| [Follow-up](../../backend/app/consultation_next.py) · `POST /api/v1/consultation/next` | Suggest the next question and excerpts using the latest answer, interview fields, progress and cues about scheduling or obstacles. |

[Local AI](first-consultation.md#with-local-ai-enabled) is opt-in. The model receives no report, separate measurement fields, full plan or conversation history. Typed messages may be sent, so omit identifying details. The [server](../../backend/app/local_http.py) checks local addresses and the origin of consultation requests. The model cannot grant exercise clearance, set exercise amounts or decide whether to save.

[Validation and limitations →](validation.md)
