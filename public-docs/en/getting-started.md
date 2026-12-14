# Run locally

[Project overview](../../README.en.md) · [한국어](../ko/getting-started.md)

The interface and PDFs are in Korean. Planning, review, single visits and PDF export need only Node.js 22.12 or later and npm. After installation, these features work offline without an API key.

## Install and start

Run from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the [workspace](http://127.0.0.1:5174) and [try the example](#first-exercise).

## Optional API setup

Body composition report OCR, the legacy aerobic checker and the full test suite require Python 3.12 or later and the local API. OCR runs only on the same Mac as the browser. Open a second terminal at the repository root and install the dependencies in a macOS or Linux shell.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
```

To use API features in the app, also run the following command. Playwright starts its own servers for tests.

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

Check for `"status":"ok"` in the [health response](http://127.0.0.1:8002/api/v1/health). The same server provides [local API documentation](http://127.0.0.1:8002/docs).

## First exercise

Try importing a fictional plan. You can leave member information and body measurements blank for this exercise.

1. Select **기존 계획 검토하기** (Review an existing plan). In **계획 준비** (Plan setup), set the start date to `2026-12-14` and the duration to one week.
2. Paste these three lines into **기존 계획 원문** (Original plan text).

   ```text
   2026-12-14
   맨몸 스쿼트 2세트 8회; 휴식 60초
   걷기 15~20분; 휴식 0초
   ```

3. Select **원문 읽고 확인하기** (Read and check). The squat shows two sets of eight reps. The walking duration stays blank because the source gives a range.
4. On narrow screens, open **검토·확정** (Review and finalize). Select **현재 계획 재검토** (Review current plan) and locate the missing walking duration. For this example, assume the agreed duration was 15 minutes. Enter `15` in the walking time field and run the review again. Other gaps, including member details and intensity, remain open.

To continue through finalization, see [Plan review](plan-review.md).

Before starting a [new plan](plan-creation.md) or [consultation](consultation.md) for someone else, select **새 회원 시작** (start new member). Choose **변경을 버리고 새 회원 시작** (discard changes and start a new member) only if you have nothing to keep from the exercise. To keep your work, choose **현재 작업 유지** (stay here), save first, then select **새 회원 시작 → 빈 작업 열기** (open a blank workspace).

## Save and reopen

> **Work stays in browser memory until you save it.** Save explicitly even after finalizing. Avoid entering or saving real health information on a shared device.

| Task | Steps and outcome |
|---|---|
| Save a plan | Select **이 기기에 작업 저장** (Save work on this device). This includes member entries, pasted plan text, the draft, confirmed measurements, in-progress TUG assessments and correction history, and prior finalized versions. Save again after edits. |
| Reopen | Select **저장한 작업 불러오기** (Load saved work). Check the workspace number and start date. Loading replaces the draft and clears its active review while preserving finalized versions for the same workspace. A legacy save opens as a single workspace. Verify the member and edition. |
| Switch members in a plan | Save first, then choose **새 회원 시작 → 빈 작업 열기** (start new member → open a blank workspace). Returning to the start screen alone keeps the current member. |
| Keep a consultation | Use **이 상담 저장** (Save this consultation) and **보관한 상담 열기** (Open a saved consultation). The app stores each visit separately from period plans. |
| Keep a handout | Before closing, choose the edition and select **PDF 파일 받기** (Download PDF) or **인쇄** (Print). A PDF cannot restore an editable workspace. |

If saving fails, the current entries remain on screen. Keep the tab open and check storage space and browser permissions. If another window changed the saved copy, compare the two drafts before choosing which to keep.

Reopen work in the same browser profile at the same site address. The app offers no automatic sync, editable workspace transfer, account authentication, or encrypted record service. Clearing site data deletes all saves for that site in that browser.

## Small screens and measurements

- Switch between **회원 정보** (Member), **계획·대안** (Plan and alternatives), and **검토·확정** (Review and finalize). Review findings link to the affected session. Changing panels or rotating the viewport preserves input and the selected plan view.
- Zoom in on [body composition reports](body-input.md) and compare values against the source. Handouts can show the confirmed device and measurement conditions. Saved work excludes original reports, previews, and unconfirmed body measurements.
- Automatic reading uses Swift, Vision, and PDFKit on the same Mac. Compare values manually on mobile. The default server address is local to the computer running it. Other devices do not connect automatically. See [device test coverage](validation.md).
