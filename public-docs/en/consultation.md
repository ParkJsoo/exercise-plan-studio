# Single-visit consultation and action guide

[Project](../../README.en.md) · [Professional tools](index.md#professional-tools) · [Plan on your own](first-consultation.md) · [한국어](../ko/consultation.md)

<details>
<summary>On this page</summary>

- [Answer a question without agreeing on exercise](#answer-a-question-without-agreeing-on-exercise)
- [Draft a guide from conversational notes](#draft-a-guide-from-conversational-notes)
- [Enter the interview in one pass](#enter-the-interview-in-one-pass)
- [From a question to a guide](#from-a-question-to-a-guide)
- [Before selecting an exercise](#before-selecting-an-exercise)
- [Select an edition and record delivery](#select-an-edition-and-record-delivery)
- [Start the next visit](#start-the-next-visit)
- [Follow-up questions](#follow-up-questions)
- [Optional local AI assistance](#optional-local-ai-assistance)
- [Start a multi-week plan from a consultation](#start-a-multi-week-plan-from-a-consultation)

</details>

Open **상담 도구** (Consultation tools) from the home page. Choose **상담 시작** (Start consultation) for [basic details and an interview](#follow-up-questions), **메모로 상담 시작** (Start with a note) to organize an existing note, or **항목별로 입력** (Enter by field) to start with the question. You can finish a visit without an account, a return appointment, an exercise log, a plan duration or a body composition report.

| Decision made with the visitor | Guide to finalize |
|---|---|
| At least one agreed action has passed review | The action guide (**실천 안내**) lists when, where and how to start, with a fallback. |
| No actions were selected, or all were put on hold | The explanation and follow-up guide (**설명·추가 확인 안내**) records what you discussed and what to check next. It does not grant exercise clearance. |

For example, if the visitor is waiting for a work schedule, leave the exercise list empty. Under **먼저 확인하거나 다시 상담할 내용** (what to check next), you might write “Check next week’s work schedule for available breaks.”

## Answer a question without agreeing on exercise

For a question such as “주말에 체육관을 이용할 수 있을까요?” (Can I use the gym on weekends?), follow these steps. The note remains available if the local AI connection fails.

1. Choose **시설·이용 문의** (facility use) as the visit reason and compare **회원용 질문** (visitor-facing question) with the note. If **설명 안내만 작성** (write an explanation only) appears in the basic draft, select it. Any activity and experience entries remain unconfirmed. If you started with **항목별로 입력**, enter the question and visit reason and select **설명 안내 바로 작성**.
2. Fill in **오늘 상담의 요점** (summary) and **먼저 확인하거나 다시 상담할 내용** (what to check next). If the hours are unknown, give a concrete next step such as “Ask the gym reception desk about weekend hours.”
3. Record the reviewer’s name and the visitor’s actual response or opportunity for questions. Select **현재 상담 내용 검토**, check the preview and complete the professional confirmation before finalizing.

For a walking candidate or wording that requires individual checks, such as a health concern or restriction, follow the [interview steps](#enter-the-interview-in-one-pass).

## Draft a guide from conversational notes

[Watch a synthetic visit from note to finalized handout · GIF](../assets/demo/memo-guide.gif)

[Draft screen](../assets/screenshots/memo-draft.png) · [Explanation and follow-up PDF](../assets/sample-outputs/memo-guide.pdf)

After [local AI setup](getting-started.md#local-ai-setup), try this synthetic example. You can also use the [default fields](#enter-the-interview-in-one-pass) without AI.

> 팔굽혀펴기 여덟 개라 그랬는데 영상 보니 끝까지 내려간 건 다섯 개네요. 나머지도 횟수에 넣어도 되는 거예요?

1. Choose **메모로 상담 시작** and enter the Korean note once in **회원이 한 말** (What the client said). Omit names, contact details and private records. Expand **AI · 원문 인용 · 문헌 근거** (AI, quotations and references). Selecting **AI로 안내문 작성** sends the entire note to the local API and Ollama on this computer.
2. Under **방문 이유** (Reason for the visit), choose **현재 운동 조절** (Adjust current exercise). Check **회원의 질문** (question), **상담 요점** (summary) and **먼저 확인할 내용** (follow-up) against the note. Fill any empty fields.
3. In this example the author clarified “the others” in the question and edited the summary to distinguish eight attempts from five full repetitions. Compare all three fields with the original before checking the box. Drafts vary by model and environment.

![Edited question and summary checked against the original note](../assets/screenshots/memo-draft.png)

- **Edited question**　팔굽혀펴기를 할 때 끝까지 내려가지 않은 경우도 횟수에 넣을까요? (Do push-ups count if I did not go all the way down?)
- **Edited summary**　팔굽혀펴기를 여덟 번 시도했고, 영상으로 보니 끝까지 내려간 건 다섯 번이었다고 말씀하셨습니다. (You told us you attempted eight push-ups and, on reviewing the video, saw that you went all the way down five times.)

For short notes ending in a single question, **원문으로 질문과 요점 채우기** (use the original question and context) may appear. This copies the preceding sentences into the summary and leaves the follow-up for you to write. The button makes no AI call. Using it after AI drafting replaces the draft and clears the follow-up. It is unavailable after manual edits. Review other speakers and health restrictions against the original yourself.

If the app detects several requests or cannot identify a current question, it pauses drafting and keeps the note. When two consecutive questions qualify for quotation, choose **두 질문 함께 옮기기** (Copy both questions) to edit them together. Otherwise check for omissions and enter the confirmed requests in **회원용 질문**. You can cancel if there is no question. Compare the result with the source, especially for past requests, quotes and corrections.

In a short note, a quoted question from someone else or a question already answered may be followed by a separate request from the visitor. The app can copy just that request verbatim without calling a model. It leaves the earlier conversation out of the summary. Verify whose question it is, then write the summary and the follow-up yourself.

If the returned question, summary and follow-up are all blank, the app keeps the basic extraction visible. Check it against the original, edit it directly or retry.

**AI로 원문 질문 찾기** finds one question in a single line of up to 280 characters. Try “평소에 걷고 있어요. WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?” Check the highlighted passage and choose **선택한 구절로 초안 채우기** to quote the surrounding text in the summary. Edit manually if there are multiple questions or an incorrect suggestion. Write the follow-up yourself and repeat the source check after edits.

**이 질문의 근거 찾기** downloads the catalogue from the local API and searches it in the browser. This request contains neither the query nor the note. You can also search a manually entered question without AI. Manual searches in the memo dialog use the same paraphrase rules as AI search. Clarify time units or intensity in other sentences before proceeding. Search again after editing the note, question or population details. Edition and location links open external sites. Check the [search limitations and review deadline](validation.md). Evidence is for professional review and stays out of saved records and handouts unless you explicitly add wording. Verify health status and exercise clearance separately. Default rules and manual entry remain available if search or AI fails.

For a short note with one question, **답변과 확인 방법 가져오기** may appear. Preview a sample reply about topics such as planning a restart or returning equipment. After a literature search, selected adult guidelines are also available when they match the edition bundled with the app. Choosing a reply adds the previewed summary and follow-up to the draft, replacing any suggested follow-up. Manually edited fields cannot be replaced this way.

Add any missing context, compare numbers and restrictions with the note, tick the review box and choose **실천 미정 · 설명 안내 검토**. The selected wording can be saved and shared. Search identifiers and links stay in the review panel. Write the questions and answers yourself for mixed requests or uncertain applicability. Choose **기본 정리로 돌아가기** to discuss a practice agreement.

**AI 작성** marks model wording, **원문** a verbatim phrase and **기본 문구** prepared text. **초안에 그대로 남지 않은 표현** flags some amounts and corrections missing from the draft. [Check omissions, corrections and restrictions](validation.md#checking-consultation-drafts) even if nothing is flagged.

When **원문 인용** appears, keep only what the visitor should see. Check amounts, units, corrections and restrictions against the original, then tick the checkbox to continue. Editing a sentence clears the check. Quoted text can appear in saved records and the handout. Clearing the reference note leaves the text you applied in place. Multiple questions or unclear speakers can prevent the app from quoting even a short note.

### Finalize the guide

- **If no action was agreed, as in this example**, check all three fields and choose **실천 미정 · 설명 안내 검토**. Enter **확인 상담자** (reviewer) and **방문자가 말한 내용·질문 기회 기록** (actual response or opportunity for questions). Select **현재 상담 내용 검토**, review the preview, tick the confirmation box and choose **방문자 안내문 확정 → PDF 파일 받기**. Check the two counts and the absence of an agreed action in the [edited guide PDF](../assets/sample-outputs/memo-guide.pdf).
- **To discuss an action**, choose **문장 반영 후 여건·실천 검토**. Any displayed context candidates carry over. Check activity context, health and restrictions directly, then record exercise amounts, field observations and agreement separately. Changing the question or visit reason or agreeing on an exercise clears unedited summary and follow-up suggestions. Review any manually revised wording again as it is retained.

Choose **기본 정리로 돌아가기** to change the original note. If you edited the draft, the app asks whether to discard your edits. **정리 중단** cancels a pending request. Editing the note during processing discards the previous response.

### Find a question and its evidence together

Follow [local AI setup](getting-started.md#local-ai-setup) for `qwen3:4b-instruct-2507-q4_K_M` and open the combined workspace on the same computer. Choose **메모로 상담 시작**, enter “평소에 걷고 있어요. WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?” and select a visit reason.

- **AI로 질문과 근거 찾기** explicitly sends the full single-line note to the local API and Ollama. Omit names and personal data. Use up to 280 characters, four sentences and one general question ending in a question mark. Check restrictions, withdrawals and multiple requests manually.
- The model chooses a source sentence number and selects search, clarification or abstention. The browser checks the original, population, source and review date. For multiple hits, it sends the question and claim IDs to the local API for lead selection. Review the other outcomes too.
- For selected guidelines, use **질문과 일반 지침을 초안으로** to copy the question and general guidance. Context sentences and links stay out. Edit the summary and follow-up as needed and confirm the source comparison before applying. Individual clearance or agreement is never recorded automatically. Cancellation and connection failure preserve the note. Manual lookup and editing remain available.

## Enter the interview in one pass

Choose **메모로 상담 시작** (Start with a note) on the start screen, or **회원의 말로 한 번에 입력** in a blank visit. The browser organizes short Korean sentences as you type. You can separate phrases with periods, commas, line breaks or `/`.

> 42세 운동 시작 고민. 평소 출근길 걸음. 작년 수영. 회사 복도, 점심 직후 15분 여유. 걷기 8분 희망. 개방 시간 확인.

1. Compare the fields with the note and edit the visitor-facing question and reminders. The example has 15 minutes available and a requested 8-minute walk including rest. Clear the walk duration to omit the candidate. Expand **AI · 원문 인용 · 문헌 근거** to use excerpts or search references. **로컬 AI로 정리** is available before you edit the fields.
2. **Ask separately** about current discomfort and restrictions set by the responsible professional. Only after checking the circumstances and receiving two negative answers, choose **활동 여건 확인 · 현재 불편과 운동 제한 모두 없음**. This option appears for some adult walking notes and disappears if you edit **회원용 질문**. If the button is missing or either answer is positive or unknown, choose the button ending in **걷기 후보 추가** or **계속** and check the status and source separately in **정보·측정**.
3. If you selected the wrong health answers, use **메모 수정** (edit note). This keeps the note and field edits and clears both health answers. If you changed the duration or recorded an observation or reply, you will be asked before discarding those changes.
4. Check the proposed method, intensity, rest, fallback and stop conditions. Select a phrase only if it matches your observation, or enter your own. Record the visitor’s actual reply. Changing the duration requires a new observation and reply. The previous reply stays out of the handout. Use **상세 수정·보류** to edit details or defer an action.
5. Choose **회원과 …분 걷기 합의 후 검토** only after agreeing on the duration with the visitor. Enter the reviewing professional’s name and check the current preview. Changes require a fresh confirmation.

If no action was agreed, follow the path for your current step.

- With no candidates, choose **정보·측정 → 설명만 정리하기**.
- If you already added a walk, go to **행동 선택**, select **보류** (defer), record the reason and proceed to **검토 준비**. From the field check dialog, choose **상세 수정·보류** first.
- Some notes explicitly stating a deferral and an unknown permitted range, such as “수술 후 운동을 어떻게 시작할까요? 담당자 허용 범위 모름. 운동 보류.”, support **운동 보류 · 설명 초안 검토** after you choose the reason for the visit. Edit the summary and follow-up text. This leaves exercise clearance and activity unconfirmed.

Browser rules recognize a limited set of Korean expressions. Check amounts, restrictions, corrections and omissions. The original remains in **정보·측정** until you close the visit. Applied fields and consultation records can be saved. The question, action details and reminders may appear in the guide. Omit names and private notes.

## From a question to a guide

1. In **오늘 어떤 점이 궁금하세요?** (What would you like to know today?), enter one question the visitor wants to resolve. Choose or type **방문 이유** (Reason for the visit). Expand **상담일** (Visit date) to check the actual date and optional organization name. The latest accepted date is today in Korea.
2. In **정보·측정** (information and measurements), check the relevant facts, sources and confirmation dates. For an explanation alone, you can skip exercise amounts and equipment. If using [body composition data](body-input.md), make sure the measurement date falls on or before both the visit and confirmation dates. Select only the metrics you intend to discuss.
3. In **행동 선택** (choose actions), use **현재 정보로 후보 제안** to suggest options based on the question, preferences and equipment. To add an action yourself, choose **운동 행동 직접 추가** for exercise or **비운동 확인 행동 추가** for a one-time check. Under **안내 유형** (type of check), choose a question, measurement conditions, or a location and equipment check. Free-text checks can only remain candidates or be put on hold. Keep exercise amounts out of these checks. When you have several actions, choose the one to edit from the list above them.
4. Set **선택 상태** (selection status) for each action. Choose **함께 선택** for an agreed action or **보류** to put it on hold and record why. Candidates, declined actions and held actions stay off the execution list. If flagged, remove any instructions to perform a held exercise. Only some wording is recognized. Even without a warning, check the summary, reasons for holds and each selected action’s time, location and instructions for directions to perform a held exercise.
5. In **검토 준비** (prepare for review), record the key points, next checks, what the visitor said and the opportunity for questions, and the professional who checked the guide. Select **현재 상담 내용 검토** to review the preview against your original notes. Resolve outstanding issues. For a first handout with the reason and question applied from a new interview, verify the summary, selected and deferred items and the visitor’s opportunity to ask questions, then choose **확인하고 안내문 확정**. If a separate checkbox appears, tick it and select **방문자 안내문 확정**.

## Before selecting an exercise

If the interview mentions a specific exercise such as a preference for walking, compare the request with its source under **정보·측정 → 운동 선호와 제외** (Information and measurements → Exercise preferences and exclusions). A preference already applied to this visit does not need to be selected again. Apply a verified request to this visit or to the dates you confirmed. Apply or cancel pending dates before saving. Changing the conditions preserves the dose and requires a new observation and agreement.

If you checked both health and exercise restrictions in the same interview on the visit date, enter each status and any required details first. When both sources and both dates are blank, you can fill them together with the member interview and visit date. Enter them separately if they differ.

Under **정보·측정**, open **활동·경험·실천 여건** (activity, experience and circumstances) and **불편·건강 상태와 운동 제한** (health and restrictions). Exercise actions are supported for adults only. Confirm activity, experience, location, available time, [equipment](equipment.md), health and restrictions. Record the agreed start time, method, amount, intensity, breaks, fallback and observations from the visit.

> A health note stating “모든 운동을 허용하지 않음” (no exercise permitted) blocks exercise actions even with **운동 제한 없음 확인** (confirmed no restrictions) selected. The app may miss other wording. Compare the original reason, question, health notes and restrictions yourself. Hold the exercise until you resolve the conflict. If [rehabilitation orders](rehabilitation.md) or exercise restrictions apply, document what to check and leave specific exercises unconfirmed.

- **Time limits.** Compare suggestions with explicit preferences such as “실내 걷기 8분 이내” (indoor walking for up to eight minutes). Check the method and total time including breaks against the walking limit in the question and the optional aerobic limit per session (**회당 유산소 시간 상한**). A starting amount or cap in a longer plan does not establish the amount agreed at this visit.
- **Overlapping actions.** At the same location, “월·목 점심 뒤” (Mon/Thu after lunch) and “목요일 점심 식사 후” (Thu after lunch) overlap on Thursday. The app compares the combined time with availability and applies walking and aerobic caps to their respective activities. A one-off action with a date and time such as `2026-12-17 점심 뒤` also counts toward that Thursday’s total. Check totals manually for missing weekdays, different wording, fixed durations or multiple intervals. Correct the timing to reflect the agreement or hold the action.
- **One-time exercise.** If an exercise is excluded on specific dates, enter the planned date in **언제 시작할지** (when to start) using the format `2026-12-17`. For borrowed equipment, this date must match the recorded start of use.
- **After edits.** Repeat the on-site check and selection for affected exercises after changing the reason, question, preferences, location, health, restrictions, equipment setup or instructions. For borrowed items, check both the action date and final repeat date against the loan period.

In **검토 준비 → 현장 대응·인계** (on-site response and handoff), selecting **담당자가 현장 대응 필요를 확인했습니다** (staff confirmed the need for an on-site response) blocks routine finalization, delivery and selection of earlier versions. Check the visit date and reviewing professional. Record the institutional procedure, its source and the actual handoff. Selecting **실제 인계 기록 확정** closes the editor and ends the visit with the handoff. The app does not assess urgency.

## Select an edition and record delivery

On the review screen, **상담자 입력** moves focus to the professional’s name field on that screen. The professional should compare the date and agreed actions against the preview before confirming. On wide screens the guide appears on the left and the review results on the right.

If you selected an exercise, open **상담자 전용 · 건강 기록과 선택 운동 대조** on the review screen to compare sources and restrictions with the chosen exercise and amount. This section stays out of the guide. Close it before showing the screen to the visitor.

The PDF delivery shortcut fills the delivery method and the professional’s name from the selected edition. After actual delivery, verify both fields and explicitly record the handoff.

- Choose an edition under **이 방문자의 확정 이력** (this visitor’s history). Action guides show when, where and how to start first. Match the action number and name to find longer instructions in the appendix. Use **현재 상담 초안 수정** to edit the draft, then review and finalize it again. Earlier editions remain available.
- **PDF 파일 받기** downloads the selected edition without opening a print dialog. **인쇄** (print) uses the same PDF. On iPhone or iPad, choose **새 탭에서 PDF 열기** (open PDF in a new tab), then save or print from the share menu. If the print dialog fails to appear, open the PDF in a new tab. Download it to print if the browser lacks a PDF viewer.
- Downloading and printing leave delivery status unchanged. Once you hand over paper or a PDF, or read the final guide together, enter **실제 전달 방식** (actual method) and **전달 확인자** (person confirming delivery). Choose **실제 전달 확인 기록** to record delivery.

## Start the next visit

Choose **이 상담 저장** to save manually or **자동 저장** to autosave this visit in this browser. Check that saving finished after edits or delivery. The **이 브라우저에 저장** (Save in this browser) button above the final guide saves the same visit. Downloading a PDF does not save the visit. Original body composition reports and unconfirmed measurements are excluded. In-progress walking tests and their correction history are included. Avoid entering or saving real health information on shared devices.

Choose **다음 방문자 시작** at the top and check for unsaved changes and undelivered guides before opening a blank visit. Choose **저장한 상담** (Saved visits) on the start screen or **저장본·백업 → 보관한 상담 열기** at the bottom of the consultation screen. Use the storage number to find the visit. Consultation records are separate from plan records. Visits do not automatically become longer plans or sync to another device.

Select an edition to find its PDF and print controls above the guide. **전달 기록으로 이동** jumps to its delivery record. Downloading, printing or navigating leaves delivery status unchanged. After actual delivery, verify the person confirming it and the method before recording it.

## Follow-up questions

1. Choose **상담 시작** and enter a preferred name, age or age band if known. You can also check height, weight and an InBody report. All details are optional. Select **면담 시작** (Start interview) to continue. The app does not save the temporary name or age band.
2. Ask the client the question on screen and record the answer. Tapping a quick reply records it immediately. For example, you can select **운동을 매번 그만둬요 → 잦은 야근 → 주말 오전** (repeated stops, frequent overtime, weekend mornings). If the visitor switches to a facility question or wants an explanation of results, choose **다른 문의** (other inquiries) and select the topic. Text entered with the menu open is recorded as a new inquiry. Close the menu to type a reply to the original question. To undo a tap, choose **취소** next to the recorded answer before typing the next reply. For place or available time, enter both together, such as “집 20분” (20 minutes at home). If the client gives an estimate such as “집에서 25분 정도 가능해요” (about 25 minutes at home), tap **25분** or enter another value when prompted. The estimate is not used as available time until confirmed. When asked about location, answering “집에서 가능해요. 의자 하나 있어요.” (I can do it at home. I have a chair.) skips the equipment question. Check which equipment the client can actually use separately. For example, enter “꾸준히 운동하고 싶은데 매번 그만둬요.” When asked why the client stopped, enter “야근이 잦았어요.” The next question asks when the client can find time. Choose **⋯ → 다른 질문** to switch questions or **나중에 확인** to defer an answer.
3. Review opens automatically when enough information is available. For example, if overtime disrupted the routine and weekend mornings at home are available, a scheduling discussion can end without asking about exercise duration. Choose **면담으로** to continue or correct a reply, or **여기까지 정리** to finish early.
4. In **면담 내용 확인**, check the client-facing question and exercise context. Choose a reason if blank. **질문과 운동 여건 확인·반영** records the displayed activity details as confirmed in the interview on the date shown. It also applies any preference explicitly listed for this visit. For a simple facility inquiry, choose **질문 확인하고 안내 작성** to transfer only that question.
5. Choose **항목별 수정·선택** to edit or apply individual items. If the detailed comparison opens for unresolved answers, conflicts or restrictions, select only the items checked against the original. Autosave and backups exclude the temporary conversation. Applying or discarding it clears the conversation. Check health information, restrictions and agreement on actions separately.

After [local AI setup](getting-started.md#local-ai-setup), open the [combined workspace](http://127.0.0.1:8002/?view=tools). Follow-up questions appear automatically. Quick replies for details such as place, time and activity advance immediately without waiting for a model response. The interview also advances immediately when a reply gives both place and available time and only one next topic remains. The app supplies the reason for the selected question. Only the latest eligible reply, topic status and context cues go to the API and Ollama on this computer. The drafting model and port settings below apply. Omit real names, contact details, street addresses, health information and private notes from answers. If the app cannot connect or gets no response within two seconds, it continues with a built-in question. **⋯ → AI 중지** stops requests for the current interview until you enable them again.

### Check sources and exercise time

- For a general guideline question during the interview or an exercise question under **오늘 질문**, select **질문 근거 찾기**. Try “WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?” and check the population, scope, edition and source location. Search again if you change the question or conditions.
- The lookup downloads a common catalogue from the local API and runs in the browser. The lookup request omits the question and client details. Source links open external sites. Check manually if the source is unavailable or the population or edition does not match. Interview results are for professional review. Write your own explanation for the guide.
- Under **행동 선택**, expand the time and restrictions summary to see the total for selected exercises at the same time and place. Each candidate is compared separately. Held exercises are excluded. Check totals manually if the start time or location is unclear. Confirm clearance and agreement separately.

If an interview question asks where to check fees or opening hours, you may see sample wording. Select **안내 문구 사용** (Use wording) only if you directed the visitor to the gym reception desk. This fills the empty summary and follow-up fields together. Changing the question or visit reason clears unchanged suggestions and keeps your edits.

When you choose walking or stationary cycling as the only activity for the location after an interview, enter the start time, place and total minutes including rest first. Pick a start time such as **저녁 식사 후** (after dinner) or enter it yourself. Review an example under **안내 문구 선택** (Choose wording) or write your own. Use **운동과 안내 문구 수정** (Edit exercise and wording) to change the details. Record what you observed in person. If the visitor agreed, choose **합의한 행동으로 선택하고 검토 준비** (Select the agreed action and prepare for review). An empty summary is filled from the agreement. Check the wording before confirming the handout.

### Continue a saved consultation

Open **저장한 상담**, check the record number and choose **면담 이어가기**. The interview starts with missing details based on the information you applied earlier. If the time available has changed, select **다시 묻기** next to that field in **이전 상담 기록** and record the new reply. Choose **여기까지 정리**, compare the old and new values and select the changes to apply.

- Starting another interview marks prior health checks and exercise agreements for review. This change applies immediately to the saved draft. If another tab has changed the record or the write fails, check the latest saved copy.
- Compare the earlier details, sources and dates. Keep each check only after verifying it still applies. Record new discomfort or restrictions directly or mark the permitted range as unknown.
- The app preserves prior exercise handouts and delivery records as history. You cannot deliver those exercise handouts again. Recheck observed performance and agreement before confirming a new edition. Reloading clears temporary conversations and unsubmitted replies.

## Optional local AI assistance

See [local AI setup](getting-started.md#local-ai-setup) for installation and startup. **AI로 안내문 작성** drafts the three guide fields. **로컬 AI로 정리** looks for excerpts to fill gaps. Choose an option before editing the default fields.

- **AI로 안내문 작성** picks the first installed model in this order — `gemma4:e4b` → `qwen3.5:9b` → `qwen3:4b-instruct-2507-q4_K_M` → `qwen3:8b-q4_K_M` → `qwen3:14b-q4_K_M`. The draft shows the model used. Set `STUDIO_WRITING_MODEL` to one of these tags before starting the API to use that model exclusively. Manual editing remains available if it is missing or fails.
- **로컬 AI로 정리** and **AI로 원문 질문 찾기** require Qwen3 4B. This model alone can run all three AI features.
- The default port is 11434. Set `STUDIO_OLLAMA_PORT` before starting the API to use another local port. For [handout drafting and question classification](getting-started.md#local-ai-setup), set `STUDIO_WRITING_PORT` to run drafting on a separate local server. Use servers with locally installed models only. Run the web app and API [at the same address](getting-started.md#optional-api-setup) on the same computer. A separate tablet cannot access the PC model remotely.

The AI options are also available in a blank visit under **항목별로 입력 → 회원의 말로 한 번에 입력**. Choose **로컬 AI로 정리** or press Ctrl/⌘ + Enter to find excerpts for empty fields only. Drafting and location skip model inference when the request check puts them on hold. AI drafting and excerpt extraction send the entire note up to 1,000 characters to the local API and Ollama. Question location sends one line up to 280 characters. Omit names, contact details and private records. The app does not persist this request separately. Check the runtime logging configuration independently.

> 퇴근 후 걷기 시작 고민. 출근길 계단 이용. 예전엔 수영. 점심 직후 15분 여유. 8분 걷고 싶음.

**AI 인용** marks source excerpts suggested for empty fields. Even exact quotes may be misclassified. Check past activities, revised durations, locations and restrictions. Before editing, choose **기본 정리로 돌아가기** to compare. Editing the note during processing discards the previous response. The default workflow remains available on connection failure.

The draft helps with wording. Remove unsupported prescriptions, exercise instructions or claims of agreement before finalizing. The model selects a topic based on the note and the app suggests a prepared follow-up. Check the note for mismatched topics, missing quantities and omitted conditions. Check health status, clearance, observed performance and client agreement directly.

## Start a multi-week plan from a consultation

1. Choose a finalized guide edition and select **기간 계획 만들기**. Compare any differences with the current consultation draft. If health information, restrictions or key conditions changed, update and finalize the consultation first.
2. Check the age, activity, experience and time available per session. If the client agreed to walk for 7 minutes and has 20 minutes available, the plan uses 20 minutes as the session limit. The one-time agreement does not set a weekly dose.
3. Choose a goal and weekly frequency or weekdays. Check the dates and equipment, then fill any gaps. You can include measurements selected for that edition. Confirm that this is the same client and the information remains valid. Select **계획 초안 만들기**.
4. Edit sessions, compare alternatives, review the entire plan and finalize it separately. **상담으로 돌아가기** reopens the original consultation in this tab. Save any plan changes you want to keep before returning.

Save the consultation and plan separately. Saving the plan does not save the consultation. The source edition, sources and confirmation dates remain on file. Later edits do not sync automatically. Temporary interview text and previous reviews, approvals and delivery records stay out of the plan. Resolve handoffs, holds, conflicts and unsupported exercise restrictions first. Basic equipment can carry over. Recheck location-specific stock and loan conditions in the new plan.

[Action guide preview](../assets/sample-outputs/consultation.png) · [Sample guide with synthetic data (PDF, Korean)](../assets/sample-outputs/consultation.pdf)
