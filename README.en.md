# Exercise Consultation Studio

[한국어](README.md) · [Quick start](#quick-start) · [First consultation](public-docs/en/first-consultation.md) · [All guides](public-docs/en/index.md)

Adults can get a **one-week exercise plan** on their own by describing their goals and available time. Ask why a movement was chosen, adjust the amount in chat and save the plan. You can also work with a professional on a one- to eight-week plan or stop after discussing body composition.

> “걷기는 줄이고 스쿼트는 1세트로, 휴식은 45초로 바꿔 줘.”
>
> “Shorten the walk, make it one set of squats and change the rest to 45 seconds.”

The chat remembers the squat request and asks how long to walk and which exercise needs a different rest interval. In this example, choosing **six minutes** and **wall push-ups** brings the first session from 19 minutes 54 seconds to **17 minutes 15 seconds**.

<p align="center">
  <a href="public-docs/assets/screenshots/chat-time.png"><img src="public-docs/assets/screenshots/chat-time.png" alt="The chat asks for the walking duration and shows six minutes as an example" width="278" align="top"></a>
  <a href="public-docs/assets/screenshots/chat-rest.png"><img src="public-docs/assets/screenshots/chat-rest.png" alt="The chat retains the squat and walking amounts and asks which rest interval to change" width="278" align="top"></a>
  <a href="public-docs/assets/screenshots/chat-preview.png"><img src="public-docs/assets/screenshots/chat-preview.png" alt="Walking drops from seven to six minutes, squats from two sets to one and rest after wall push-ups from 60 to 45 seconds" width="278" align="top"></a>
</p>

The plan stays unchanged until you select **이대로 적용** (Apply as shown). Undo the group in one step. [Change several items](public-docs/en/plan-chat.md) · [When none of the alternatives fit](public-docs/en/plan-chat.md#when-none-of-the-alternatives-fit)

## Quick start

Install Node.js 22.12 or later and npm. [Clone the repository](public-docs/en/getting-started.md), then run these commands from its root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[Open the home page](http://127.0.0.1:5174/) and choose **운동계획 상담 바로 시작** (Start exercise planning). No measurement report or API key is required. The interface, chat and PDFs are in Korean.

| Goal | Where to start |
|---|---|
| Decide when and where to exercise | [운동계획 상담 바로 시작 · Start exercise planning](public-docs/en/first-consultation.md) |
| Understand fat mass and body fat percentage | [체성분 상담 시작 or 결과지 입력 · Ask a question or enter results](public-docs/en/body-input.md) |
| Check amounts and rest in an existing plan | [상담 도구 → 기존 계획 검토하기 · Review a plan](public-docs/en/plan-review.md) |
| Produce a handout in one visit | [상담 도구 → 상담 시작 or 메모로 상담 시작 · Start an interview or enter a note](public-docs/en/consultation.md) |

## What local AI adds

Basic interviews, plan changes, comparisons and PDF export work in the browser. [Set up FastAPI and Ollama on the same computer](public-docs/en/getting-started.md#local-ai-setup) to select relevant explanations and follow-up questions or draft a handout from a visit note.

- The browser calculates amounts and times. A professional checks health information, restrictions and exercise clearance, then approves the final plan.
- For single visits, **AI로 안내문 작성** (draft) and **로컬 AI로 정리** (extract quotations) send the full note to the local model. Leave out names, contact information and internal records. [Data flow by feature](public-docs/en/technical-architecture.md)
- **내 계획 만들기 → 계획 저장** saves your personal draft and initial conversation together. Reopen it in **내 운동** on the home page. Save professional plans separately. Devices do not sync automatically. [Saving and backups](public-docs/en/storage.md)

## Screens and outputs

These Korean PDFs use different synthetic examples. A plan describes the finalized sessions. A visit handout reflects what the client and professional agreed on.

| [Two-week plan](public-docs/assets/sample-outputs/plan.pdf) | [Action guide](public-docs/assets/sample-outputs/consultation.pdf) | [Explanation and follow-up](public-docs/assets/sample-outputs/memo-guide.pdf) |
|---|---|---|
| Find each session on the calendar, then check exercise order and amounts. | See an agreement about when, where and how long to walk. | Review how to count repetitions without committing to an exercise. |

[Home screen](public-docs/assets/screenshots/tasks.png) · [Plan walkthrough](public-docs/en/practice.md) · [From note to handout](public-docs/en/consultation.md#draft-a-guide-from-conversational-notes)

## Scope and limits

- For clients under 18, the app does not generate or finalize multi-week plans or finalize exercise actions in single visits. A professional verifies [rehabilitation instructions](public-docs/en/rehabilitation.md).
- Automated checks may miss restrictions. Compare the plan against the source before approval. Printing and PDF delivery on physical iOS and Android devices have not been verified.

## Documentation

[All guides](public-docs/en/index.md) · [Architecture](public-docs/en/technical-architecture.md) · [Tests and limitations](public-docs/en/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions)

For local model evaluations, see [question selection](public-docs/en/selector.md) and [retrieval and tool use](public-docs/en/lab.md). Training experiments run separately from the app.

[Copyright and permitted use](public-docs/en/license.md) · [Third-party software and fonts](public-docs/en/third-party-notices.md)
