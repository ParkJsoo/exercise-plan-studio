# Review an existing plan and issue a member copy

[Project](../../README.en.md) · [Professional tools](index.md#professional-tools) · [Plan on your own](first-consultation.md) · [한국어](../ko/plan-review.md)

<details>
<summary>On this page</summary>

- [Import a plan](#import-a-plan)
- [Edit and review sessions](#edit-and-review-sessions)
- [Check before finalizing](#check-before-finalizing)
- [Deliver the selected version](#deliver-the-selected-version)

</details>

To use an existing document, open **상담 도구 → 기존 계획 검토하기** from home. If you already have a draft from [plan chat](plan-chat.md), start with [session review](#edit-and-review-sessions).

Check the draft and select **전체 계획 검토** (Review the whole plan). If the results include required changes, resolve them and run the review again to see the finalization button. When importing an existing plan, compare the parsed values with the original first. Separate unread input from actual conflicts.

## Import a plan

1. Choose **기존 계획 검토하기** (Review an existing plan). Paste the text into **기존 계획 원문** (Original plan) using `YYYY-MM-DD` headings and one exercise per line.
2. Check the start date and duration (1–8 weeks). The example below starts on `2026-12-14`. If the start date differs, choose **원문에서 가장 이른 날짜로 시작** to use the earliest date in the text.
3. Select **원문 읽고 확인하기** (Read and check). Compare **계획 원문 대조** (Compare with the original) with each session. You can add [member information](plan-creation.md) before reading the text using **회원 조건 입력** (Enter member details) or later during draft review.

For new and imported plans, select **확정 전 확인할 회원 정보** (Member details to check before finalizing) in **계획 준비** (Plan setup) to open the first outstanding question or record. You can review the draft first. Confirm health and exercise restrictions yourself and compare any conflicting information with the original records.

```text
2026-12-14
맨몸 스쿼트 2세트 8회; 휴식 60초
걷기 15~20분; 휴식 0초
```

Both `걷기 10분씩 두 번` and `걷기 10분씩 2번` (two 10-minute walks) leave the duration blank. Check the time per interval and the number of intervals before entering the schedule.

Here the app reads two sets of eight squats and leaves the walking duration blank. It recognizes specific Korean notation for sets, repetitions, minutes and a single rest duration, converted to seconds. Check ranges, mixed durations, compound units and omissions against the source and fill them in yourself. Verify that weekly frequency, cautions and restrictions remain separate from volume. Use **회차별 기록 입력** (Write a plan) for other formats.

Check the original and enter the amount manually for rows combining sets or repetitions with activity time, or expressions such as `2 × 10분`. The app reads separate **강도** (intensity) and **척도** (scale) fields together. For the separate effort rating, provide a range and target, as in `노력 0~10 중 4`. If an intensity entry refers to Borg, CR10 or RPE 6–20, import retains the source and leaves the target blank. Before confirming a new plan or visit, agree on an independent target with the member. Do not convert the score or simply remove the name. Existing editions remain unchanged.

If the exercise name and **운동 종류** (exercise type) disagree, the app may omit sets or minutes from the totals and blocks finalization. Correct the name, type and amount together. Recognized machine aliases count toward set limits and checks for pain or incomplete recovery. To use a previous performance record, verify the exact exercise name and equipment settings.

## Edit and review sessions

When a generated general plan exceeds the session time limit, use the shortcut in the current review finding to compare options within the member’s limit. Check the retained sets and changes in duration before applying an option and reviewing the plan again.

Expand **운동 일정** (Exercise schedule) to select a session by date. Day, week, month and full-period views share one plan. Calendar weeks run Monday through Sunday. Frequency limits and weekly alternatives use seven-day blocks from the plan start date.

| Task | How to proceed |
|---|---|
| Check an exercise | Select the exercise name to check amounts, rest, intensity and adjustment conditions. For imported records, use **상세** (Details) to compare the values against the original and correct errors. |
| Check a performance record | For general plans generated in consultation tools, open **상세 → 수행 기록 대조** and choose dose, execution criteria, exercise information or equipment. In personal consultations, request changes in chat. Follow the review prompt to supply missing amounts after a replacement. |
| Replace an exercise | After **적용하고 상담 계속** (Apply and continue the consultation), use the button for any missing amounts, such as **세트·반복·휴식 입력** (Enter sets, reps and rest), to open the first blank field. To undo the replacement, choose **대안 적용 전으로 되돌리고 재검토** (Undo and review) before editing values. |
| Fill gaps | Run **전체 계획 검토**. Under **확정 전 해결** (Resolve before finalization), check the date, session and exercise. Use **남은 입력으로 이동** (Go to remaining fields) to fill ordinary exercise details inline. Press Enter for the next gap or **이동** (Go) to open the exercise. |
| Resolve a time overrun | Choose **해당 세션 보기** (View session) to compare time, rest and [shorter alternatives](alternatives.md). Standard estimates include three seconds per rep, rest between sets and 30 seconds between exercises. Actual time may vary. Unknown volume does not count as zero. |
| Compare a different starting amount | After checking the source, open the exercise flagged **선택한 시작량과 다름** (Differs from selected start). In **선택한 시작량과 비교** (Compare with selected start), check session and weekly changes. Apply to this occurrence only or retain an intentional difference. Verify missing amounts and separate instructions yourself. |

Compare the source again after adding or removing an imported exercise or changing volume, intensity, load, equipment or rehabilitation instructions. Even with no empty fields, you may still need to check the original. Mark the source comparison complete and repeat the review.

### Fill only the gaps in repeated sessions

For bodyweight, chair or machine exercises, enter the purpose, method, intensity, load and adjustment criteria in review. Choose **다른 회차에 적용** (Apply to other sessions). Select sessions with identical source lines and amounts to fill only blank fields.

For machines, check that the machine, setup and all five fields match. Compare abbreviated names such as 레그프레스 (leg press) or 체스트프레스 (chest press) with the matched machine. Enter different loads and settings individually. If no session qualifies, expand **다른 회차에 적용할 수 없는 이유** (Reasons for exclusion). Undo before the next edit or review. After applying, compare the source and review again.

## Check before finalizing

After resolving blocking items and reviewing again, compare health notes, sources and rehabilitation instructions with the exercises under **전문가 확정**. Open **회차별 운동 확인·수정** and select a date to edit that session. Under **회원 요청과 제외 기간 대조**, compare weekly session counts with the member’s preferences and recent activity. Experience notes alone do not increase training volume.

> **Free-text checks can miss restrictions.** The app flags bodyweight squats when a health note says “스쿼트는 허용하지 않음” (squats are not permitted), even if the restriction field says none. It may miss other wording. Check the original wording and source. Resolve the status and affected sessions before finalizing.

- Distinguish historical notes, current restrictions and conditional releases. “걷기 금지가 해제되었습니다” says the walking ban was lifted. “재검 후 걷기 금지 해제” makes the release conditional on reassessment. A release phrase alone does not authorize exercise. For a [single visit](consultation.md), check the reason and question for restrictions and repeat selection and on-site checks after changing health information or restrictions.
- Check request dates, substitutions, weekly sets and aerobic time. Compare increases in sets and peak reps per set for each exercise at the same location and equipment setup. If an observation informs multiple weeks without an agreed start, check the sessions, total repetitions and follow-up after the first performance.
- Changing member information, confirmed data or the plan invalidates the previous review. Review again and resolve conflicts, required gaps and unsupported conditions. Enter **계획 확인자** (Reviewer), verify amounts, restrictions, load selection and the next check, then select **회원용 계획 확정** (Finalize member plan). Editing the reviewer clears both the professional check and any multi-week volume acknowledgment. The new reviewer must verify the applicable items again.

For movements with an agreed starting amount, compare the progression and session instructions with the schedule. Some explicit directions to increase a load agreed to stay the same or to use different sets or reps will block confirmation. Check the conditions and intended movements yourself, especially in free text.

Weekly repetitions can rise even when sets and peak reps per set stay constant. Compare the same movement, location and equipment settings, keeping separate left/right prescriptions out of this comparison. In strength or hypertrophy plans, check whether a week without resistance work, or a missing push, pull or lower-body pattern from the previous week, is intentional.

For fixed weekly doses, write the movement and amount together, for example, ‘2주차 걷기 20분, 3주차 걷기 10분’ (20 minutes of walking in week 2, 10 in week 3). For sets, use the movement name from the table. Shortening options preserve recognized fixed amounts. After manual edits, check the instructions against the table.

After moving a workout, check the dates and weekdays in the progression notes and each session. The app checks explicit Korean directions such as “2026-12-21 걷기 20분을 실시하세요” (walk for 20 minutes on December 21, 2026) against the schedule. Dates in the text do not update automatically. Edit the schedule and directions together, then review again.

Write rest between sets alongside the movement, for example “맨몸 스쿼트 2세트 × 6회 · 휴식 120초” (two sets of six bodyweight squats with 120 seconds between sets). For multiple sets, review any difference between the stated rest and the session table. A single set has no inter-set rest.

In automatically generated general plans, check whether missing upper-body pushing, pulling or lower-body work across the program is intentional. **선호 운동 미배정** (Preferred exercise not scheduled) lists preferences absent throughout their specified dates and the current session conditions. Check whether only verified exercises are allowed and whether equipment is available on those dates. Both prompts are optional. New general drafts include weekly checks tailored to the goal. Adapt them to actual performance and recovery before sharing the plan.

## Deliver the selected version

Earlier versions retain the information and plan as finalized. [Save the workspace](storage.md) separately. Downloading a PDF does not save your editable workspace. On a private device, choose **이 브라우저에 저장** (Save in this browser) to keep your work.

1. Select a version at the top of the finalized view and choose **PDF 파일 받기** (Download PDF) for the A4 plan. Find workout days on the first-page calendar and use the session index to locate each page. Long names wrap within a row. For a split exercise, match the session and exercise numbers and check the shared load guidance below the table.
2. Check exercise order, amounts, intensity, rest, equipment and instructions. Shared load and adjustment notes identify the exercise numbers. A single set has no between-set break.
3. **인쇄** (Print) uses the same PDF in supported browsers. On iPhone and iPad, choose **PDF 파일 받기** or **인쇄**, then **새 탭에서 PDF 열기** (Open PDF in new tab) if shown. Use Save to Files or Print from the share menu. Rename the file when saving if needed. Choose A4 paper for printing. See [device coverage](validation.md).

On the member screen and in the PDF, **예상 시간** is the estimated duration of each session. **회당 상한** is the time available per session when the selected edition was finalized. General plans also show **희망 시간** if the preferred duration is shorter than this limit. There is no need to fill any remaining time.

The date next to each edition number is the date of confirmation in Korea. For a session with just one exercise, the intensity and adjustment or stopping criteria are visible immediately.

Choose a week (**주차**) and session (**회차**) to see the exercises, amounts and rest periods. Select an exercise for intensity, instructions and adjustment or stopping criteria. Use **모두 펼치기** to expand all exercises or **회원에게 보여주기** to show the session to the member. Use **전체 계획 보기** for the full schedule, then **회차 보기** to jump to the selected session. The default is today’s session in Korean time, then the next session, or the first if all dates have passed. Switching editions resets the selection to that edition’s schedule. The PDF includes the full schedule for that edition.

If competing quantities share a unit, as in “걷기 13분 아니면 16”, the importer leaves the duration open. A separate “휴식 1분” remains 60 seconds of rest. Check the original text and enter the agreed duration.

[Create a plan](plan-creation.md)
