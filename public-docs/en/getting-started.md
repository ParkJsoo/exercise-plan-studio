# Run locally

[Project overview](../../README.en.md) · [한국어](../ko/getting-started.md)

The interface and PDFs are in Korean. Planning, review, single visits and PDF export need only Node.js 22.12 or later and npm. After installation, these features work offline without an API key.

## Install and start

Use the [home page](http://127.0.0.1:5174) for [personal body composition questions](body-input.md). For the plan and visitor exercises below, open **전문가 작업실** (Professional workspace).

For browser features alone, run from the repository root. For AI assistance, skip this step and go to [local AI setup](#local-ai-setup).

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the [professional workspace](http://127.0.0.1:5174/?studio=1) to [enter a consultation note](consultation.md#enter-the-interview-in-one-pass) or [try the example](#first-exercise). For AI drafting, continue with [local AI setup](#local-ai-setup).

## Optional API setup

Local AI assistance, body composition report OCR and the full test suite require Python 3.12 or later and the local API. OCR runs only on the same Mac as the browser. Install the Python dependencies from the repository root in a macOS or Linux shell.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
```

For API features, use Node.js and npm to build the web app and serve it through FastAPI. If an API-only server already uses port 8002, the two servers cannot share that port. Keep this terminal open. Playwright starts its own servers for tests.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

**Open the [combined workspace](http://127.0.0.1:8002).** Through the development server on port 5174, consultation AI requests fail the origin check with a 403 error. Rebuild after changing the web source. A different host or port has separate browser storage. To move existing records, create an [encrypted backup](#move-editable-work-between-devices) at the original address first.

Check for `"status":"ok"` in the [health response](http://127.0.0.1:8002/api/v1/health). The same server provides [local API documentation](http://127.0.0.1:8002/docs).

## Local AI setup

First follow [optional API setup](#optional-api-setup) to run the web app and API together. Install [Ollama](https://ollama.com/download) on the same computer. **Local models require no paid API key.** Installation and model downloads need internet access. A separate tablet or phone cannot call the PC’s model.

### 1. Run in local-only mode

If Ollama is already running, follow the [official instructions](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features) to set `OLLAMA_NO_CLOUD=1` on the server and restart it. If no Ollama server is running, start one in a new macOS or Linux terminal and leave it open.

```sh
OLLAMA_NO_CLOUD=1 ollama serve
```

Check the Ollama logs for `Ollama cloud disabled: true`. The app’s health response confirms that FastAPI is running. Check model connectivity separately below.

### 2. Download a model

In another terminal, download only the model you need. The approximate download sizes below were observed on a Mac and can vary by version.

| Goal | Command | Download |
|---|---|---|
| Use the demo model for **AI로 안내문 작성** (drafting) | `ollama pull gemma4:e4b` | 9.5 GB |
| Use one model for both drafting and **로컬 AI로 정리** (excerpts) | `ollama pull qwen3:4b-instruct-2507-q4_K_M` | 2.5 GB |

Run `ollama ls` to check installed tags. The default port is 11434. With both models installed, the app defaults to Gemma for drafting and Qwen3 for excerpts.

Set `STUDIO_OLLAMA_PORT` before starting the API to select the local Qwen3 4B server for excerpts, question location and tool selection. Drafting, body composition topic classification and follow-up selection use the same port by default. Set `STUDIO_WRITING_PORT` to override the port for those last three features only.

### 3. Check with a synthetic note

In the [combined workspace](http://127.0.0.1:8002/?studio=1), choose **메모로 상담 시작**. Enter the [consultation example](consultation.md#draft-a-guide-from-conversational-notes) and select **AI로 안내문 작성**. Look for the local model name above the draft. Loading the model can take longer on the first request. Omit real names, contact details and private records.

- If the connection fails, check that the web app, local API and Ollama are running on the same computer. Check ports and installed model tags. If a new model will not download, check the Ollama version too. You can keep the note and continue with the browser’s default fields.
- To pin a drafting model, set `STUDIO_WRITING_MODEL` before starting the API. See [supported models and ports](consultation.md#optional-local-ai-assistance) for the complete list.

## Resume work or switch members

- Choose **시작으로** (Home) while working on a plan. Under **작업 이어가기** (Resume work), the main button returns to your last step. The member handout opens at the edition shown.
- Starting a consultation under **같은 회원으로 다른 작업** (Other tasks for this member) carries over member details and restrictions. Use **항목별로 입력** (Enter by field) when details already exist. Choose **새 회원 시작** (Start a new member) before entering a different member’s notes.
- Before switching, choose **현재 계획 먼저 저장** (Save the current plan first) or **닫기 전 상담 저장** (Save the consultation before closing). Wait for confirmation. Reopen the record from **저장한 운동계획** (Saved plans) or **저장한 상담** (Saved consultations) on the home screen. Original body composition files and unconfirmed measurements are excluded.

## Keyboard navigation

- A new plan opens with focus on **운동 목표와 일정** (Exercise goals and schedule). Importing a plan focuses **기존 계획 원문** (Original plan text). On wide screens, press Tab from the new plan heading or the plan panel to reveal **계획 준비로 건너뛰기** (Skip to plan setup) or **검토 의견으로 건너뛰기** (Skip to review findings). Press Enter to jump. On narrow screens use the panel buttons at the top.
- Use the steps at the top to return to a draft or a finalized version. After checking body composition, choose **계획 준비로 돌아가기** (Return to plan setup).
- When switching to a consultation or another visitor, press Escape inside the confirmation area to cancel and return to the original button. Reviewing a consultation moves focus to the review heading. Finalizing the guide focuses the selected edition.
- If Tab skips buttons on macOS, try Option+Tab.

## Recording an interview

- After you enter age, weekly frequency and session length, **회원 면담** (Member interview) opens. Type the client's usual activity, experience and location or edit an example. Select equipment separately. To start below the maximum weekly frequency, choose a lower frequency below the schedule.
- Record basic details, symptoms and restrictions separately as confirmed in today's interview. Check existing or conflicting entries in the detailed fields. Leave unverified answers unconfirmed.
- When **운동 카드에서 골라 쓰기** appears in imported plan review, select individual lines or the full list. Check the rest value, deselect anything that does not fit and apply. Compare your additions with the original text again.
- For a new single visit, use **회원 면담으로 바로 기록** in **정보·측정**. After checking circumstances and restrictions, add a candidate exercise for the location you entered. Observe performance again after changing execution conditions. For one agreed exercise, you can select it and move to review preparation in one step.

## First exercise

**Shorten a walk to keep the first session within 30 minutes, then download the PDF.** Start in a blank workspace in a new tab. The example uses synthetic data. The app and PDF are in Korean.

### 1. Create a two-week plan

Choose **새 운동계획 만들기** (Create an exercise plan). In **운동 목표와 일정** (Exercise goals and schedule), start with the goal and schedule, then expand **운동 경험과 장비** (Experience and equipment) to enter exercise experience, current activity and equipment. Leave other options at their defaults.

| Field | Value |
|---|---|
| 우선 목표 · 나이 (goal and age) | 체력 증진 (fitness) · 35 |
| 일주일에 · 한 번에 (availability) | Up to 2 sessions per week · up to 30 minutes each |
| 운동 경험 (experience) | 걷기와 맨몸 스쿼트 경험 |
| 현재 활동 (current activity) | 출퇴근 걷기 주 3회 20분 |
| 사용 가능한 장비 (equipment) | 맨몸 (bodyweight) only |

Expand **건강 상태와 운동 제한** (Health and restrictions). For each of the three records below, enter `교육용 합성 사례` as 출처 (source) and `2026-12-14` as 확인일 (date checked).

- **기본 정보·환경** (Basic information and environment) — select **확인됨** (Confirmed) and enter `실내 맨몸 운동 가능` in 내용 (details).
- **현재 증상·건강 확인** (Symptoms and health) — select **확인됨** and enter `현재 증상 없음`.
- **운동 제한** (Restrictions) — select **운동 제한 없음 확인** (No restrictions confirmed). For real cases, check the source and the scope of any restrictions.

Under **계획 기간** (Plan dates), set the start date to `2026-12-14` and the length to `2` weeks. Select **운동계획 초안 만들기** (Generate draft). On narrow screens, open **계획 준비** (Plan setup) to set the dates.

### 2. Exceed the limit and compare alternatives

Below the session editor, expand **기간 목표와 재검토** (Period goals and review) to edit the next check date and progression criteria. If the review flags **재확인 시점·진행 조건 필요** (Missing check date or progression criteria), select **계획 항목 확인하기** (Check plan item) to open those fields.

Choose a session above the exercise list. **전체 계획 검토** (Review the whole plan) appears on the right on wide screens and below the editor on narrow screens. Edit volume and rest directly in each exercise row. Expand **상세** (Details) to change equipment and instructions.

Select **회원 정보 확인·수정** (Review and edit member details) beside the plan on wide screens or **회원 정보** (Member) on narrow screens. Jump to **기본·일정** (Basics and schedule), **경험·장비** (Experience and equipment) or **건강·제한** (Health and restrictions). Changing member details keeps the exercises and amounts in the current draft. Check the new conditions and select **수정 후 재검토** (Review changes).

1. In **계획·대안** (Plan and alternatives), find the first session on December 14. Change exercise 5, 걷기 (walking), from `17` to `25` minutes.
2. Select **전체 계획 검토** (Review the whole plan). Look for the [time limit warning](../assets/screenshots/conflict.png).
3. Return to **계획·대안** and open **대안 비교 → 세션 대안** (Compare alternatives → Session alternatives) for that session. Choose **저항운동 세트 유지** (Keep resistance sets). Change **단축 후 목표 시간** (Target duration) to `30` minutes. Select **운동 시간 부족 → 대안 찾기** (Too little time → Find alternatives).
4. In the [comparison](../assets/screenshots/mobile.png), check that the estimate falls **from 37 min 54 sec to 30 min** and the walk **from 25 min to 17 min 6 sec**. All six resistance sets and rest intervals stay the same.
5. Choose **적용하고 검토로 이동** (Apply and review). The app checks the entire plan again. Compare the [review result](../assets/screenshots/reviewed.png) with the first session. The field value `17.1` minutes means 17 min 6 sec. **상체 당기기는 현재 초안에 없음** flags missing upper-body pulling for optional review. Check whether the omission is intentional.

### 3. Finalize and check the PDF

Resolve required items and review the current plan. Choose **확정 항목으로 이동** (Go to final checks) to reach the reviewer field. Review again after changing the plan or member information. Enter `교육용 합성 사례` under **계획 확인자** (Reviewer). Check the dose, restrictions, loading method and next review date, then tick the confirmation box. Select **회원용 계획 확정 → PDF 파일 받기** (Finalize client plan → Download PDF).

Check the [sample plan](../assets/sample-outputs/plan.pdf) for four dates on page 1 and a 17 min 6 sec walk on December 14 on page 2. [Save separately](#save-and-reopen) to keep editing.

## Import an existing plan

Try importing a fictional plan. You can leave member information and body measurements blank for this exercise.

1. Choose **기존 계획 검토하기** (Review an existing plan).
2. Paste these three lines into the first field, **기존 계획 원문** (Original plan text).

   ```text
   2026-12-14
   맨몸 스쿼트 2세트 8회; 휴식 60초
   걷기 15~20분; 휴식 0초
   ```

3. Set the start date to `2026-12-14` and the duration to one week. If the start date differs, choose **원문에서 가장 이른 날짜로 시작** (Use the earliest date in the text). Select **원문 읽고 확인하기** (Read and check). The squat shows two sets of eight reps. The walking duration stays blank because the source gives a range.
4. On narrow screens, open **검토·확정** (Review and finalize). Select **전체 계획 검토** (Review the whole plan) and locate the missing walking duration. For this example, assume the agreed duration was 15 minutes. Enter `15` in the walking time field and run the review again. Other gaps, including member details and intensity, remain open.

If the app cannot read the source or the start date or duration is invalid, focus moves to the affected field. Your entries stay in place. Correct the error and select **원문 읽고 확인하기** (Read and check) again.

To continue through finalization, see [Plan review](plan-review.md).

Before starting a [new plan](plan-creation.md) or [consultation](consultation.md) for someone else, select **새 회원 시작** (start new member). Choose **변경을 버리고 새 회원 시작** (discard changes and start a new member) only if you have nothing to keep from the exercise. To keep your work, choose **현재 작업 유지** (stay here), save first, then select **새 회원 시작 → 빈 작업 열기** (open a blank workspace).

## Save and reopen

Select **저장** (Save) at the top right to save your work in this browser. A dot next to the save icon indicates unsaved changes. Check the save status or enable autosave at the bottom of the editor. While editing, open **저장본·백업** (Saved work and backups) to load, back up or restore a record. On the start screen, choose **저장한 운동계획** (Saved plans) or **저장한 상담** (Saved visits). On the start screen, expand **저장 안내 및 지원 범위** (Storage and scope) to see what the app stores and read the PDF and font notices. Production builds also show the web dependency notices.

> **Work stays in browser memory until you save it.** Save explicitly even after finalizing. Avoid entering or saving real health information on a shared device.

| Task | Steps and outcome |
|---|---|
| Save a plan | Select **작업 저장** (Save work). Immediately after finalizing, select **이 브라우저에 저장** (Save in this browser). This includes member entries, pasted plan text, the draft, confirmed measurements, in-progress TUG assessments and correction history, and prior finalized versions. Save again after edits. |
| Reopen | Select **저장한 운동계획** (Saved plans). Check the workspace number and start date. Loading replaces the draft and clears its active review while preserving finalized versions for the same workspace. A legacy save opens as a single workspace. Verify the member and edition. |
| Switch members in a plan | Save first, then choose **새 회원 시작 → 빈 작업 열기** (start new member → open a blank workspace). Returning to the start screen alone keeps the current member. |
| Keep a consultation | Use **이 상담 저장** (Save this consultation) and **보관한 상담 열기** (Open a saved consultation). The app stores each visit separately from period plans. |
| Keep a handout | Before closing, choose the edition and select **PDF 파일 받기** (Download PDF) or **인쇄** (Print). A PDF cannot restore an editable workspace. |

### Find saved records and reuse a plan

Use **계획 저장본 관리** to search by number, start date or goal. In **보관한 상담 열기**, search by number, date, the first 60 characters of the visit reason or pending delivery (미전달). The current tab’s record cannot be deleted here. Check other tabs before deleting. From another record, **삭제 → 저장본 영구 삭제** permanently removes the selected draft and all its finalized versions from this browser. Back up anything you need first.

Open a saved plan, save outstanding changes and select **같은 회원의 초안 복사** in the draft editor footer. The new workspace keeps the same client’s facts, restrictions, confirmed measurements and schedule. Finalized versions stay with the original. Check dates and current conditions, review again and save separately. For another client use **새 회원 시작**.

### Autosave and recovery

Select **자동 저장** in the footer to encrypt and save immediately and update the same record after about 0.8 seconds of inactivity. Autosave starts off for each new workspace or visit. Pending exercise choices, original reports and unconfirmed measurements are excluded. After an unexpected closure, reopen the last saved draft from the list above. Pending or failed edits may be lost.

**백업·복원 → 전체 백업** exports all saved plans and visits together (EPSB2, 16 MB per file). Unsaved edits are excluded. Export stops if any record fails validation. Use **가져오기** in either workflow and check the counts before restoring. Different content under the same identifier stops the entire restore. Identical copies are skipped so you can retry after interruption. Single-record EPSB1 files remain supported as described below.

### Lock this browser’s storage

- Editing requires no storage password. Saving, reopening and restoring require Web Crypto and Web Locks on HTTPS or localhost. Set a password of at least 12 characters for this browser’s plans and consultations. Keep it separate from the backup file password. Lost passwords cannot be recovered.
- Close tabs running the previous version and check the number of existing records. Confirming setup encrypts readable records one at a time. If interrupted, free up storage and reopen with the same password. Completed records stay encrypted. Unprocessed records flagged by a warning may remain in plain text. If storage cannot fit the initial settings, the app opens in read-only mode. Export accessible records to encrypted backup files first.
- **저장소 관리** (Manage storage) shows encrypted and plaintext counts. Free space and select **평문 이전 재시도** to retry migration. Once migration finishes, enter the current and new passwords to change the storage password. Existing file passwords stay the same.
- Tabs with open storage lock after 15 minutes without input. Before stepping away, select **저장소 잠그기 → 입력 유지하고 잠그기** to hide your work. Other tabs with open storage on the same site in this browser also lock. **화면 닫고 잠그기** discards unsaved input in the current tab.
- Hidden drafts remain in tab memory. If autosave fails, unlock and retry before closing or refreshing. Manage screens without open storage, suspended tabs, other browsers and downloaded PDFs separately. A screen lock cannot protect against malicious scripts running in the browser.

If saving fails, the current entries remain on screen. Keep the tab open and check storage space and browser permissions. If another window changed the saved copy, compare the two drafts before choosing which to keep.

Clearing site data removes all saves for that site in this browser. There are no accounts or automatic sync.

### Move editable work between devices

1. Open a record on HTTPS or localhost and apply pending exercise choices. In **저장본·백업 → 백업·복원 → 내보내기** at the bottom, enter a unique password of at least 12 characters twice and select **암호화 파일 받기**. This exports one record with the same scope as a local save, including unsaved edits. Verify the download and store the password separately. Lost passwords cannot be recovered.
2. On the destination device, open the same workflow and select **저장본·백업 → 백업·복원**. Under **가져오기**, choose a trusted `.epsb` file, enter the password and select **파일 확인**. Check the record number, timestamp and final count before selecting **이 브라우저에 복원**. The destination browser re-encrypts the record with its storage password. File encryption does not verify the author’s identity.
3. Use **저장한 운동계획** or **저장한 상담** to open the matching record. Restoring leaves the current screen intact. Save any edits before switching. Review the restored draft again.

Backup v1 supports up to 2 MB per record. Corrupt files, unsupported formats, inconsistent history and storage failures leave existing work intact. Matching record numbers are never merged or overwritten. Use a separate browser profile for another version. The browser must support Web Crypto and Web Locks.

## Small screens and measurements

- Switch between **회원 정보** (Member), **계획·대안** (Plan and alternatives), and **검토·확정** (Review and finalize). Review findings link to the affected session. Changing panels or rotating the viewport preserves input and the selected plan view.
- Zoom in on [body composition reports](body-input.md) and compare values against the source. Handouts can show the confirmed device and measurement conditions. Saved work excludes original reports, previews, and unconfirmed body measurements.
- Automatic reading uses Swift, Vision, and PDFKit on the same Mac. Compare values manually on mobile. The default server address is local to the computer running it. Other devices do not connect automatically. See [device test coverage](validation.md).
