# Single-visit consultation and action guide

[Exercise Plan Studio](../../README.en.md) · [한국어](../ko/consultation.md) · [Sample guide with synthetic data (PDF, Korean)](../assets/sample-outputs/consultation.pdf)

Choose **1회 상담·실천 안내** on the start screen. You can finish a visit without an account, a return appointment, an exercise log, a plan duration or a body composition report.

| Decision made with the visitor | Guide to finalize |
|---|---|
| At least one agreed action has passed review | The action guide (**실천 안내**) lists when, where and how to start, with a fallback. |
| No actions were selected, or all were put on hold | The explanation and follow-up guide (**설명·추가 확인 안내**) records what you discussed and what to check next. It does not grant exercise clearance. |

For example, if the visitor is waiting for a work schedule, leave the exercise list empty. Under **먼저 확인하거나 다시 상담할 내용** (what to check next), you might write “Check next week’s work schedule for available breaks.”

## Enter the interview in one pass

Choose **메모로 상담 시작** (Start with a note) on the start screen, or **회원의 말로 한 번에 입력** in a blank visit. The browser organizes short Korean sentences as you type. You can separate phrases with periods, commas, line breaks or `/`.

> 42세 운동 시작 고민. 평소 출근길 걸음. 작년 수영. 회사 복도, 점심 직후 15분 여유. 걷기 8분 희망. 개방 시간 확인.

1. Compare the fields with the note and edit the visitor-facing question and reminders. The example has 15 minutes available and a requested 8-minute walk including rest. Clear the walk duration to omit the candidate. **로컬 AI로 정리** can optionally fill gaps with source excerpts.
2. **Ask separately** about current discomfort and restrictions set by the responsible professional. Only after checking the circumstances and receiving two negative answers, choose **활동 여건 확인 · 현재 불편과 운동 제한 모두 없음**. This option appears for some adult walking notes. If either answer is positive or unknown, use individual confirmation and record the status and source in **정보·측정**.
3. Check the proposed method, intensity, rest, fallback and stop conditions. Select a phrase only if it matches your observation, or enter your own. Record the visitor’s actual reply. Changing the duration requires a new observation and reply. The previous reply stays out of the handout. Use **상세 수정·보류** to edit details or defer an action.
4. Choose **회원과 …분 걷기 합의 후 검토** only after agreeing on the duration with the visitor. Enter the reviewing professional’s name and check the current preview. Changes require a fresh confirmation.

If no action was agreed, use **설명만 정리하기**. Some notes explicitly stating a deferral and an unknown permitted range, such as “수술 후 운동을 어떻게 시작할까요? 담당자 허용 범위 모름. 운동 보류.”, support **운동 보류 · 설명 초안 검토** after you choose the reason for the visit. Edit the summary and follow-up text. This leaves exercise clearance and activity unconfirmed.

Browser rules recognize a limited set of Korean expressions. Check amounts, restrictions, corrections and omissions. The original remains in **정보·측정** until you close the visit. Applied fields and consultation records can be saved. The question, action details and reminders may appear in the guide. Omit names and private notes.

## From a question to a guide

1. In **오늘 어떤 점이 궁금하세요?** (What would you like to know today?), enter one question the visitor wants to resolve. Choose or type **방문 이유** (Reason for the visit). Expand **상담일** (Visit date) to check the actual date and optional organization name. The latest accepted date is today in Korea.
2. In **정보·측정** (information and measurements), check the relevant facts, sources and confirmation dates. For an explanation alone, you can skip exercise amounts and equipment. If using [body composition data](body-input.md), make sure the measurement date falls on or before both the visit and confirmation dates. Select only the metrics you intend to discuss.
3. In **행동 선택** (choose actions), use **현재 정보로 후보 제안** to suggest options based on the question, preferences and equipment. To add an action yourself, choose **운동 행동 직접 추가** for exercise or **비운동 확인 행동 추가** for a one-time check. Under **안내 유형** (type of check), choose a question, measurement conditions, or a location and equipment check. Free-text checks can only remain candidates or be put on hold. Keep exercise amounts out of these checks. When you have several actions, choose the one to edit from the list above them.
4. Set **선택 상태** (selection status) for each action. Choose **함께 선택** for an agreed action or **보류** to put it on hold and record why. Candidates, declined actions and held actions stay off the execution list. If flagged, remove any instructions to perform a held exercise. Only some wording is recognized. Even without a warning, check the summary, reasons for holds and each selected action’s time, location and instructions for directions to perform a held exercise.
5. In **검토 준비** (prepare for review), record the key points, next checks, what the visitor said and the opportunity for questions, and the professional who checked the guide. Select **현재 상담 내용 검토** to review the preview against your original notes. Resolve outstanding items, tick the confirmation box and choose **방문자 안내문 확정** to finalize.

## Before selecting an exercise

If you checked both health and exercise restrictions in the same interview on the visit date, enter each status and any required details first. When both sources and both dates are blank, you can fill them together with the member interview and visit date. Enter them separately if they differ.

Under **정보·측정**, open **활동·경험·실천 여건** (activity, experience and circumstances) and **불편·건강 상태와 운동 제한** (health and restrictions). Exercise actions are supported for adults only. Confirm activity, experience, location, available time, [equipment](equipment.md), health and restrictions. Record the agreed start time, method, amount, intensity, breaks, fallback and observations from the visit.

> A health note stating “모든 운동을 허용하지 않음” (no exercise permitted) blocks exercise actions even with **운동 제한 없음 확인** (confirmed no restrictions) selected. The app may miss other wording. Compare the original reason, question, health notes and restrictions yourself. Hold the exercise until you resolve the conflict. If [rehabilitation orders](rehabilitation.md) or exercise restrictions apply, document what to check and leave specific exercises unconfirmed.

- **Time limits.** Compare suggestions with explicit preferences such as “실내 걷기 8분 이내” (indoor walking for up to eight minutes). Check the method and total time including breaks against the walking limit in the question and the optional aerobic limit per session (**회당 유산소 시간 상한**). A starting amount or cap in a longer plan does not establish the amount agreed at this visit.
- **Overlapping actions.** At the same location, “월·목 점심 뒤” (Mon/Thu after lunch) and “목요일 점심 식사 후” (Thu after lunch) overlap on Thursday. The app compares the combined time with availability and applies walking and aerobic caps to their respective activities. A one-off action with a date and time such as `2026-12-17 점심 뒤` also counts toward that Thursday’s total. Check totals manually for missing weekdays, different wording, fixed durations or multiple intervals. Correct the timing to reflect the agreement or hold the action.
- **One-time exercise.** If an exercise is excluded on specific dates, enter the planned date in **언제 시작할지** (when to start) using the format `2026-12-17`. For borrowed equipment, this date must match the recorded start of use.
- **After edits.** Repeat the on-site check and selection for affected exercises after changing the reason, question, preferences, location, health, restrictions, equipment setup or instructions. For borrowed items, check both the action date and final repeat date against the loan period.

In **검토 준비 → 현장 대응·인계** (on-site response and handoff), selecting **담당자가 현장 대응 필요를 확인했습니다** (staff confirmed the need for an on-site response) blocks routine finalization, delivery and selection of earlier versions. Check the visit date and reviewing professional. Record the institutional procedure, its source and the actual handoff. Selecting **실제 인계 기록 확정** closes the editor and ends the visit with the handoff. The app does not assess urgency.

## Select an edition and record delivery

If you selected an exercise, open **상담자 전용 · 건강 기록과 선택 운동 대조** on the review screen to compare sources and restrictions with the chosen exercise and amount. This section stays out of the guide. Close it before showing the screen to the visitor.

The PDF delivery shortcut fills the delivery method and the professional’s name from the selected edition. After actual delivery, verify both fields and explicitly record the handoff.

- Choose an edition under **이 방문자의 확정 이력** (this visitor’s history). Action guides show when, where and how to start first. Match the action number and name to find longer instructions in the appendix. Use **현재 상담 초안 수정** to edit the draft, then review and finalize it again. Earlier editions remain available.
- **PDF 파일 받기** downloads the selected edition without opening a print dialog. **인쇄** (print) uses the same PDF. On iPhone or iPad, choose **새 탭에서 PDF 열기** (open PDF in a new tab), then save or print from the share menu. If the print dialog fails to appear, open the PDF in a new tab. Download it to print if the browser lacks a PDF viewer.
- Downloading and printing leave delivery status unchanged. Once you hand over paper or a PDF, or read the final guide together, enter **실제 전달 방식** (actual method) and **전달 확인자** (person confirming delivery). Choose **실제 전달 확인 기록** to record delivery.

## Start the next visit

Choose **이 상담 저장** to save manually or **이 작업 자동 저장 켜기** to autosave this visit in this browser. Check that saving finished after edits or delivery. The **이 브라우저에 저장** (Save in this browser) button above the final guide saves the same visit. Downloading a PDF does not save the visit. Original body composition reports and unconfirmed measurements are excluded. In-progress walking tests and their correction history are included. Avoid entering or saving real health information on shared devices.

Choose **다음 방문자 시작** and check for unsaved changes and undelivered guides before opening a blank visit. Use **보관한 상담 열기** and the storage number to reopen a specific visit. Consultation records are separate from plan records. Visits do not automatically become longer plans or sync to another device.

Select an edition to find its PDF and print controls above the guide. **전달 기록으로 이동** jumps to its delivery record. Downloading, printing or navigating leaves delivery status unchanged. After actual delivery, verify the person confirming it and the method before recording it.

## Draft a guide from conversational notes

After setting up local AI below, choose **메모로 상담 시작**, enter the visitor’s words in Korean and select **AI로 안내문 작성**.

> 퇴근하면 밤이라 공원이 어두워요. 회사 근처에서 점심 먹고 산책하면 어떨까요?

Edit the visitor’s question, consultation summary and follow-up separately beside the note. **AI 작성** marks model wording, **원문** a verbatim phrase and **기본 문구** prepared wording. The excerpt and reminders about quantities or corrections are for comparison. Other details may also be missing. Choose the reason for the visit and compare all three fields with the full note. Check past versus present, negation, other people’s statements, durations and restrictions. Correct mistakes and fill gaps manually.

- If no action was agreed, choose **실천 미정 · 설명 안내 검토**. Record the reviewer and the actual response or opportunity to ask questions before reviewing.
- To discuss an action, choose **문장 반영 후 여건·실천 검토**. Any displayed context candidates carry over. Check activity context, health and restrictions directly, then record dose, field observations and agreement separately. Changing the question or visit reason or agreeing on an exercise clears unedited summary and follow-up suggestions. Review any manually revised wording again as it is retained.

## Optional local AI assistance

Run the [local API](getting-started.md#optional-api-setup) and Ollama on the same computer. Set `OLLAMA_NO_CLOUD=1` on the Ollama server and check [local-only mode](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features). The initial downloads require internet access.

```sh
ollama pull gemma4:e4b
ollama pull qwen3:4b-instruct-2507-q4_K_M
```

- **AI로 안내문 작성** picks the first installed model in this order — `gemma4:e4b` → `qwen3.5:9b` → `qwen3:4b-instruct-2507-q4_K_M` → `qwen3:8b-q4_K_M` → `qwen3:14b-q4_K_M`. The draft shows the model used. Set `STUDIO_WRITING_MODEL` to one of these tags before starting the API to use that model exclusively. Manual editing remains available if it is missing or fails.
- **로컬 AI로 정리** uses the original Qwen3 4B only. This model alone can run both features. Downloads on Mac were about 9.5 GB for Gemma 4 E4B and 2.5 GB for Qwen3 4B. Sizes vary by format and version. Older Ollama versions may be unable to download newer models.
- The default port is 11434. Set `STUDIO_OLLAMA_PORT` before starting the API to use another local port. Set `STUDIO_WRITING_PORT` to run drafting on a separate local server. Use servers with locally installed models only. Open the app on the same computer and keep the default local API proxy. A separate tablet cannot access the PC model remotely.

Both options are also available in **1회 상담·실천 안내 → 회원의 말로 한 번에 입력**. Choose **로컬 AI로 정리** or press Ctrl/⌘ + Enter to find excerpts for empty fields only. Each option sends the entire note (up to 1,000 characters) to the local API and Ollama. Omit names, contact details and private records. The app does not persist this request separately. Check the runtime logging configuration independently.

> 퇴근 후 걷기 시작 고민. 출근길 계단 이용. 예전엔 수영. 점심 직후 15분 여유. 8분 걷고 싶음.

**AI 인용** marks source excerpts suggested for empty fields. Even exact quotes may be misclassified. Check past activities, revised durations, locations and restrictions. Before editing, choose **기본 정리로 돌아가기** to compare. Editing the note during processing discards the previous response. The default workflow remains available on connection failure.

Drafting a guide does not generate exercise prescriptions or execution instructions. The model selects a topic based on the note and the app suggests a prepared follow-up. Check the note for mismatched topics, missing quantities and omitted conditions. The model cannot determine health status, clearance, observed performance or agreement.
