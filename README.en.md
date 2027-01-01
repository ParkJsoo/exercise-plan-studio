# Exercise Consultation Studio

[한국어](README.md) · [Quick start](#quick-start) · [Your first plan](public-docs/en/first-consultation.md) · [All guides](public-docs/en/index.md)

**You have 20 minutes at home twice a week. Where do you start?** Describe your goal, available days, location and equipment. Build a one-week plan on your own, ask why each exercise appears, adjust the plan in chat and save it.

The app and PDFs are in Korean. Try these messages in the chat.

> “걷기는 왜 들어가 있나요?” (Why include walking?)
>
> “첫날 걷기는 6분, 스쿼트는 한 세트로 바꿔 줘.” (On day one, make it six minutes of walking and one set of squats.)

<p align="center">
  <a href="public-docs/assets/screenshots/week.png"><img src="public-docs/assets/screenshots/week.png" alt="Day one starts at 19 min 54 sec. Select a session to see its exercises." width="274" align="top"></a>
  <a href="public-docs/assets/screenshots/changes.png"><img src="public-docs/assets/screenshots/changes.png" alt="Why walking was chosen and a preview of six minutes of walking and one set of squats" width="274" align="top"></a>
  <a href="public-docs/assets/screenshots/reopen.png"><img src="public-docs/assets/screenshots/reopen.png" alt="Reopened plan showing the updated 17 min 30 sec session" width="274" align="top"></a>
</p>

The first session drops from **19 min 54 sec to 17 min 30 sec** when you choose **이대로 적용** (Apply) in the preview. The second session stays the same.

## Quick start

If the app is running, open [Home](http://127.0.0.1:5174/) and select **운동계획 상담 바로 시작** (Start exercise planning). For your first run, install Node.js 22.12 or later and npm, then run these commands from the [repository folder](public-docs/en/getting-started.md).

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

1. **[Get a weekly plan](public-docs/en/first-consultation.md)** — Answer the exercise questions and select **내 계획 만들기** (Make my plan). No body composition report or API key is required.
2. **[Edit in chat](public-docs/en/plan-chat.md)** — Select a session and change an exercise amount, or type “15분으로 줄여 줘” (Shorten it to 15 minutes) to compare alternatives.
3. **[Save and reopen](public-docs/en/storage.md)** — After saving with **계획 저장**, use **상담으로 → ×** to return home. In the same browser at the same address, open **내 운동** (My exercise), enter your password and choose **기록 열기 → 계획 열기** (Unlock records → Open plan). There is no automatic device sync or password recovery.

The app creates a personal draft for adults aged 18 or over who report no current symptoms or exercise restrictions. Uncertainty or a restriction pauses planning. Automated checks can miss restrictions. Exercise clearance and final approval require a professional.

## Body composition and local AI

- **[체성분 상담 시작](public-docs/en/body-input.md)** (Body composition chat) lets you ask what a metric means. You can also discuss readings you have checked and continue to exercise planning.
- **[Local AI](public-docs/en/getting-started.md#local-ai-setup)** is optional. Connect FastAPI and Ollama on the same computer and open the integrated app to let the model select explanations and follow-up questions. The browser builds, times, edits and saves the plan. [How the app handles inputs](public-docs/en/technical-architecture.md)

## Working with a professional

[Choose answers to share](public-docs/en/first-consultation.md#working-with-a-professional) or open **상담 도구** (Consultation tools) on the home page. A professional can review and finalize a one- to eight-week plan or prepare a single-visit handout. Professional work is saved separately from personal records.

- [Plan walkthrough](public-docs/en/practice.md) · [Review an existing plan](public-docs/en/plan-review.md) · [Two-week plan PDF](public-docs/assets/sample-outputs/plan.pdf)
- [Single visit](public-docs/en/consultation.md) · [Action guide PDF](public-docs/assets/sample-outputs/consultation.pdf) · [Follow-up guide PDF](public-docs/assets/sample-outputs/memo-guide.pdf)

Screenshots and sample PDFs use synthetic data. Printing and PDF delivery have not been verified on physical iOS or Android devices.

[All guides](public-docs/en/index.md) · [Tests and limitations](public-docs/en/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions) · [Usage rights](public-docs/en/license.md) · [Third-party notices](public-docs/en/third-party-notices.md)
