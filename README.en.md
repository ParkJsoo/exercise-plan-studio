# InBody report review

[한국어](README.md) · [Guides](public-docs/en/index.md)

Adults aged 19–64 can review their own Korean InBody270S body composition report. Enter the date and relevant values, compare them with the original, then see a short explanation of each confirmed item. Enter or correct individual values when readings are missing or conflicting. The interface is in Korean.

This version supports report review only. AI consultation, exercise plans, tracking and plan PDF downloads are unavailable. It does not assess fitness or provide medical clearance.

## Run locally

Use Node.js 22.12 or newer. From the repository root, run

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open [the app](http://127.0.0.1:5174/). Manual entry requires no backend. [Optional OCR on macOS](public-docs/en/getting-started.md) runs locally when you request it.

New inputs are not saved. To access records from an earlier version, see [read-only export](public-docs/en/storage.md) before changing browsers or clearing site data.

[Using a report](public-docs/en/body-input.md) · [Tests](public-docs/en/validation.md) · [Usage rights](public-docs/en/license.md) · [Third-party notices](public-docs/en/third-party-notices.md)
