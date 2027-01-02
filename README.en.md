# InBody report review and pre-exercise interview

[한국어](README.md) · [Guides](public-docs/en/index.md)

Enter the date and measurements from your own InBody report. The optional Mac reader supports Korean InBody270S reports. The app calculates body fat percentage from weight and fat mass. Exercise interviews are for adults aged 19–64.

Choose a question directly or use [optional local Qwen3](public-docs/en/getting-started.md) to identify questions, interests and corrections in Korean. Review the quoted phrases before accepting suggestions. Fixed explanations run in the browser. [Optional local retrieval](public-docs/en/body-input.md) shows the source of each reviewed statement, search ranks and reasons for withholding an answer.

You can finish after the explanation or open the [pre-exercise interview](public-docs/en/intake.md). Review goals, symptoms, restrictions, recent activity, recovery and availability. The guided form identifies missing answers and explains holds. Compare familiar exercises in the [first-week preview](public-docs/en/week.md) and check weekly totals again after changing equipment or time limits. This internal prototype has no external expert validation. You can [compare revisions and receive the one you apply](public-docs/en/handoff.md) on screen and as a PDF. Tracking and next-week generation are unavailable. It does not assess fitness or provide medical clearance.

Recordings and measurements below use an earlier interface. Automatic percentage calculation changes the steps and action counts in this version.

[2 min 14 s demo from report to PDF](public-docs/media/handoff.mp4) · [51-second report walkthrough](public-docs/media/demo.mp4) · [Synthetic report](public-docs/media/sample.png) · [Reproduce retrieval and inspect limitations](public-docs/en/evidence.md)

## Run locally

Use Node.js 22.12 or newer. From the repository root, run

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [the app](http://127.0.0.1:5174/). Manual entry requires no backend. [Optional OCR on macOS](public-docs/en/getting-started.md) runs locally when you request it.

Reloading keeps the current session in this tab. **처음으로** returns home and clears it. To access records from an earlier version, see [read-only export](public-docs/en/storage.md) before changing browsers or clearing site data.

[Using a report](public-docs/en/body-input.md) · [Tests](public-docs/en/validation.md) · [Usage rights](public-docs/en/license.md) · [Third-party notices](public-docs/en/third-party-notices.md)
