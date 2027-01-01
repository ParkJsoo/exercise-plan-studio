<h1 align="center">Exercise Consultation Studio</h1>

<p align="center">
  <a href="README.md">한국어</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="public-docs/en/index.md">User guides</a> ·
  <a href="public-docs/en/technical-architecture.md">Architecture</a>
</p>

**Exercise Consultation Studio** is a Korean-language web app for adults getting started with exercise. It drafts a one-week plan based on the goals and daily routine you describe in chat.

For someone new to exercise, a schedule alone can leave two questions unanswered. **Why these exercises? What can I change when my schedule shifts?** The conversation stays open alongside the plan so you can ask about each exercise, compare alternatives and decide which changes to make.

<p align="center">
  <a href="public-docs/en/first-consultation.md"><img src="public-docs/assets/screenshots/tasks.png" width="740" alt="The Korean home screen offers exercise planning and body composition consultations."></a>
</p>

## Features

- **[Personal exercise plans](public-docs/en/first-consultation.md)** — Build a one-week plan around your goals, experience, available days and time, location and equipment.
- **[Edits and comparisons in chat](public-docs/en/plan-chat.md)** — Ask why an exercise was chosen, adjust a specific day or compare alternatives. Preview the changes in exercise amounts and estimated duration before applying them.
- **[Body composition](public-docs/en/body-input.md)** — Ask what a metric means without a report, or compare readings you have verified across dates. You can finish after the explanation.

[Save your initial consultation and updated plan](public-docs/en/storage.md) in encrypted browser storage and reopen them in the same browser. Automatic device sync and password recovery are unavailable.

## Quick start

Install Node.js 22.12 or later and npm. [Download the repository](public-docs/en/getting-started.md) and run these commands from its root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[Open the local app](http://127.0.0.1:5174/) · [Create and save your first plan](public-docs/en/first-consultation.md) · [Local AI setup](public-docs/en/getting-started.md#local-ai-setup)

## How it works

Basic chat and planning work without an API key or a separate model. The **React and TypeScript** app builds plans in the browser and rechecks session times and reported restrictions when the plan changes.

Optional **local AI** uses FastAPI and Ollama on the same computer to select explanations and follow-up questions. For AI features, run the [integrated app](public-docs/en/getting-started.md#optional-api-setup). The development server and integrated app have separate browser storage.

## Scope

Personal plans are drafts for adults aged 18 or older who report no current symptoms or exercise restrictions. Planning pauses if either applies or the user is unsure. Automated checks can miss restrictions. A professional determines exercise clearance and gives final approval.

Separate [professional tools](public-docs/en/index.md#professional-tools) support reviewing and finalizing one- to eight-week plans and preparing single-visit handouts. The app and PDFs are in Korean. The examples use synthetic data.

[Sample two-week plan](public-docs/assets/sample-outputs/plan.pdf) · [Sample action guide](public-docs/assets/sample-outputs/consultation.pdf) · [Sample follow-up guide](public-docs/assets/sample-outputs/memo-guide.pdf)

---

[Validation and limitations](public-docs/en/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions) · [Copyright and permitted use](public-docs/en/license.md) · [Third-party notices](public-docs/en/third-party-notices.md)
