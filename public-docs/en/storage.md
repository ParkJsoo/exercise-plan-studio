# Save conversations and plans

[Project](../../README.en.md) · [My exercise plan](index.md#my-exercise-plan) · [All guides](index.md) · [한국어](../ko/storage.md)

## Save and reopen your personal plan

1. Apply your changes with **이대로 적용**, then choose **계획 저장** (Save plan). On the first save, enter a password of at least 12 characters twice. Use the same personal history password for future saves.
2. Choose **이 브라우저에 저장** (Save in this browser) and wait for **저장됨** (Saved). Every save creates a new record. Look at the save time to find an earlier plan.
3. Choose **상담으로** (Back to chat), then **×** at the top right to close the chat. From Home, select **내 운동** (My exercise), enter your personal history password and choose **기록 열기** (Unlock records).
4. **계획 열기** opens the schedule and **상담 다시 열기** opens the initial chat. Reading the plan requires no further checks. [Confirm your current status before editing](plan-chat.md)

<p align="center">
  <a href="../assets/screenshots/store.png"><img src="../assets/screenshots/store.png" alt="Personal plan password dialog with a 12-character minimum" width="274" align="top"></a>
  <a href="../assets/screenshots/library.png"><img src="../assets/screenshots/library.png" alt="Open the plan or return to the initial chat under My exercise" width="274" align="top"></a>
  <a href="../assets/screenshots/reopen.png"><img src="../assets/screenshots/reopen.png" alt="Saved first session and status check before editing" width="274" align="top"></a>
</p>

> **Missing a plan?** Check your device, browser profile, address and port. The development server on 5174 and integrated app on 8002 use separate storage. Records do not sync automatically. Forgotten passwords and cleared site data cannot be recovered. Avoid saving on shared devices.

## Personal history

| Where you save | What the record includes |
|---|---|
| **요약·저장** (Summary and save) | Initial consultation questions and answers, confirmed readings and exercise details |
| **계획 저장** (Save plan) | The same information plus age, status check date and applied weekly plan |

The browser stores up to 100 encrypted personal records. Original files, unfinished inputs, routine plan edits in chat and unapplied suggestions are excluded. Professional backups exclude personal records.

- **To save just the chat**, open **요약·저장** (Summary and save), enter your password under **개인 기록으로 저장** and choose **이 브라우저에 저장**. Wait for confirmation. If symptoms or restrictions put a plan on hold and you return to the interview and save the chat, the message that triggered the hold is included.
- **전문가와 함께 보기** (View together) controls what you show. Exercise answers start selected, so uncheck anything private. The date and all confirmed readings are a separate optional group. These selections do not limit what goes into your personal records.
- At the same address, enter your password in **상담 기록** (Consultation history) to reopen or delete records. **내 운동** shows exercise details. **내 체성분** lists measurements by date. Pick two dates to compare matching metrics and units side by side. Check conflicting readings against the original report.

## Professional work and delivered files

| What to reopen | Where to find it | Important detail |
|---|---|---|
| Editable plan and finalized versions | 상담 도구 → **저장한 운동계획** | The plan chat transcript is excluded. |
| Single visit and guide | 상담 도구 → **저장한 상담** | Save separately from the multi-week plan. |
| Delivered PDF | Browser download location | Use **저장본·백업** for an editable backup. |

If the final view warns that the saved plan cannot be verified, use **저장본·백업 → 백업·복원 → 내보내기** (Saved items and backup → Backup and restore → Export) to keep the open workspace before closing it.

## Resume work or switch members

- Choose **시작으로** (Home) while working on a plan. Under **작업 이어가기** (Resume work), the main button returns to your last step. The member handout opens at the edition shown.
- Starting a consultation under **같은 회원으로 다른 작업** (Other tasks for this member) carries over member details and restrictions. Use **항목별로 입력** (Enter by field) when details already exist. Choose **새 회원 시작** (Start a new member) before entering a different member’s notes.
- Before switching, choose **현재 계획 먼저 저장** (Save the current plan first) or **닫기 전 상담 저장** (Save the consultation before closing). Wait for confirmation. Reopen the record from **저장한 운동계획** (Saved plans) or **저장한 상담** (Saved consultations) on the home screen. Original body composition files and unconfirmed measurements are excluded.

## Save and reopen

Select **저장** (Save) at the top right to save your work in this browser. A dot next to the save icon indicates unsaved changes. Check the save status or enable autosave at the bottom of the consultation screen. While editing, open **저장본·백업** (Saved work and backups) to load, back up or restore a record. On the start screen, choose **저장한 운동계획** (Saved plans) or **저장한 상담** (Saved visits). On the start screen, expand **저장 안내 및 지원 범위** (Storage and scope) to see what the app stores and read the PDF and font notices. Production builds also show the web dependency notices.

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

Open a saved plan, save outstanding changes and select **같은 회원의 초안 복사** at the bottom of the plan conversation. The new workspace keeps the same client’s facts, restrictions, confirmed measurements and schedule. Finalized versions stay with the original. Check dates and current conditions, review again and save separately. For another client use **새 회원 시작**.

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

---

[Exercise Consultation Studio guides →](index.md)
