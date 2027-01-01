# Optional body composition input

[Project overview](../../README.en.md) · [한국어](../ko/body-input.md)

Body composition input is optional. Confirm the person’s consent and your right to use the material before entering it. Plans can be composed without it. Confirmed measurements are used as references for explanations, goal discussions and later measurement comparisons. They do not determine strength, pain causes, rehabilitation stages, or exercise clearance.

## Read your results and ask questions

1. Choose **체성분 상담 시작** (body composition Q&A) on the initial screen. Try a sample question without a report, or open **결과지 입력** and enter the measurement date and relevant items. For an image or PDF, compare the readings with the original as described below. Use your own data only.
2. Confirm the comparison and select **확인하고 설명 보기**. Try synthetic values of 72 kg body weight, 18 kg body fat mass and 25% body fat. Ask “18이랑 25가 왜 달라요?” (Why are 18 and 25 different?) followed by “어떻게 계산해요?” (How is it calculated?). Use **결과지 입력 수정** for corrections. Numbers typed into chat do not overwrite measurements.
3. Stop after the explanation or select **운동 상담 이어가기**. Try “체력을 키우고 싶어요. 평소에 산책해요.” (I want to build stamina. I usually take walks.) Use **확인** to accept an individual suggestion or **제외** to discard it. Select **모두 맞아요** to accept all remaining suggestions, or **맞아요** if only one remains. Removing a suggestion preserves any previously confirmed answer. Follow-ups cover the remaining topics among goals, activity, location, time available and experience. Try “운동을 매번 그만둬요” (I keep giving up on exercise). The chat asks what made it difficult to continue. Frequent overtime prompts a question about when you have time. If equipment feels unfamiliar, the chat asks what you need help with.
4. Use a quick reply, skip a question or edit earlier answers. Explicit settings such as “집에서 20분씩 운동하고 싶어요” (I want to exercise at home for 20 minutes) may appear immediately. Check proposed changes to existing answers. You can ask about measurements without losing the interview. Detected symptoms or restrictions put exercise questions on hold.
5. **여기까지 들을게요** pauses the chat. Before closing, open **요약·저장** (Summary and save), select exercise answers and use **전문가와 함께 보기** (View with a professional). This shows any hold and the full text of the selected answers. Nothing is automatically sent to consultation tools. Select the measurement date and confirmed readings separately.
6. Saving is optional. Each save creates an encrypted record in this browser with your submitted questions, conversation, confirmed measurement information and exercise answers. Original files and unfinished inputs are excluded. Avoid shared devices. Records cannot be recovered if you forget the password (at least 12 characters) or clear site data. Professional backups exclude personal records.
7. At the same address, enter your password in **상담 기록** (Consultation history) to reopen or delete records. **내 운동** shows exercise details. **내 체성분** lists measurements by date. Pick two dates to compare matching metrics and units side by side. Check conflicting readings against the original report.

The browser combines prepared explanations based on [InBody’s description of the metrics](https://inbodyusa.com/blogs/inbodyblog/genetics-and-body-composition/) with values you confirm. Topics include fat mass, body fat percentage, skeletal muscle mass, weight and measurement comparisons. It does not assess individual reference ranges, diagnose conditions, clear exercise or issue prescriptions.

After [local AI setup](getting-started.md#local-ai-setup), enable **이 기기의 AI로 설명과 다음 질문 고르기**. The API on the same computer can select an explanation topic or suggest excerpts and the next topic. The browser checks suggestions against the original answer and remaining topics, then displays a prepared question. If question selection fails, the interview continues in the default order. For an explanation topic failure, resend the question or turn off the option.

You can describe a current routine and past experience together. For example, with “주말마다 배드민턴을 쳐요. 한동안 클라이밍을 했어요.” (I play badminton on weekends. I used to climb.), local AI can select the source sentence for each item. For this step, the server waits up to five seconds for a model response. The browser skips AI for recognized body composition topics and when there is only one next question and no further answer to extract.

The API receives one typed Korean message and, when needed, interview field names, completion status, scheduling cues and cues about difficulties with exercise. Omit names and identifiers. The model receives no report, separate measurement fields or earlier messages. The browser handles example buttons, messages with digits and some sensitive expressions directly.

During the exercise interview, you can combine past and present in one answer, such as “예전에는 수영했는데 요즘은 야근 때문에 거의 못 하고 있어요” (I used to swim, but lately I rarely manage to because I work late). When the time periods and reason are clear, the browser separates past experience, current activity and the obstacle for review. After confirmation it asks when exercise fits your schedule. If the periods are unclear, describe each in a separate sentence.

You can correct several answers together, for example “장소는 야외로 바꾸고 시간은 30분으로 해줘” (switch to outdoors and change the duration to 30 minutes). Compare each change with the previous answer. Saying “장소만 맞아요” accepts the location and leaves the duration pending. Say “시간은 그대로 둘게요” to keep the previous duration. **다시 답하기** cancels only unconfirmed suggestions.

You can also correct just one item, for example “장소는 집 말고 공원으로 바꿔 주세요” (change the location from home to the park). If you say “야근 때문이 아니라 기구 사용이 막막했어요” (I got the reason wrong. I struggled with the equipment), confirming the new reason leads to a question about the help you need. If the previous answer does not match or the new one is unclear, the interview asks you to check that item. Say “장소만 다시 답할게요” to reopen the location choices. The browser handles supported phrases and may apply an exact duration change such as “20분이 아니라 10분이에요” immediately when the previous minutes match.

### Prepare an exercise plan with a professional

After the core questions, the chat asks only for missing weekly frequency, available weekdays and equipment. Type “주 2회, 월수금, 장비 없음” (twice a week, Monday, Wednesday or Friday, no equipment) and confirm the suggestions, or use the buttons. The planner can choose two sessions from those three days. Choose **요일 상관없음** for flexible days or **이번 질문 건너뛰기** to leave a question unanswered. The browser handles these questions and parses the answers locally.

Select at least one exercise answer, then choose **전문가와 함께 보기 → 전문가와 운동계획 준비** (View with a professional → Prepare a plan together). Save the personal conversation first if you want to keep it.

1. Together, check the goal, usual activity, experience and time per session. Enter age and any missing details. Shared weekly frequency, available days and equipment are prefilled. Check equipment specifications directly. If the frequency exceeds the number of available days, revise one of the two. Availability and location are recorded as context. Barriers and support requests are for reference during preparation.
2. The professional must directly confirm the absence of current discomfort and exercise restrictions, check the details and obtain consent that day. Changes to the inputs or date require fresh confirmation. Detected holds, exercise exclusions or time limits can block drafting even when hidden from the shared view. The automated check can miss wording.
3. Choose **계획 초안 만들기** (Create draft). Confirming the switch clears unsaved personal chat and input data. Selected readings, units, measurement date and confirmation details accompany the plan and may appear in client materials. The full transcript, original file and measurement notes stay out of the draft.
4. Select a session and request a change in chat. Preview and apply the change, then choose **전체 계획 검토** for full review. Share only the version approved by a professional.

## Ask about the draft schedule and exercises

Select a session in an automatically generated non-rehabilitation plan. Chat opens automatically. Ask “왜 월요일과 금요일에 걷기가 들어갔어?” (Why is walking scheduled on Monday and Friday?), then “그럼 시간은?” (What about the duration?). Weekdays refer to the plan week containing the selected session. Select another session to discuss a different week.

With **이 기기의 AI로 설명 고르기** enabled, the local model receives only the current question and selects explanation topics and their order. Leave out names and health information. The browser compares the draft with the current inputs to explain dates, movement purposes, equipment, available versus estimated time and the goal. Basic explanations work for questions containing digits and when AI is unavailable. You can resend a question after cancellation or a connection failure.

After an edit or reopening a saved plan, the app avoids inferring the original reasons. Changing the session, draft or client information clears previous replies. The conversation stays out of saved records and client materials. Exercise clearance and final approval remain with the professional.

For the selected session, try “걷기는 6분으로 줄이고 스쿼트는 1세트로 바꿔 줘” (shorten walking to six minutes and do one set of squats). Combine duration, sets, repetitions per set, rest and weekday changes with commas or “그리고” (and). For example, “벽 밀기 휴식 45초, 월요일을 화요일로 옮겨 줘” sets rest between wall push-up sets to 45 seconds and moves Monday to Tuesday.

If you say “걷기는 줄이고 스쿼트는 1세트로” (shorten walking and do one set of squats), just answer the walking question with “6분” (six minutes). Choose a value if two requests conflict. **이 항목만 제외** removes only the item being clarified. The browser processes change requests and replies locally.

Check each change and the estimated duration. **이대로 적용** applies the whole group to the draft and runs the checks again. You can undo the group in one step. Moves must preserve session order and remain in the same seven-day week counted from the plan start. Changes are held when further checks are needed.

### Open the comparison from chat

Search for one type of alternative at a time. Try “15분으로 줄여 줘” (shorten this session to 15 minutes), “걷기를 바꿔 줘” (replace walking), or “유산소를 3분 늘려 줘” (add up to three minutes of aerobic activity). Use “주간 일정을 바꿔 줘” to move the selected plan week's sessions together. If you select **운동 시간을 줄여 줘**, reply with the target duration for the whole session, such as “15분”.

The browser recognizes supported Korean phrases and prepares comparison criteria even when AI is off. Check the date and criteria, then select **대안 비교 열기**. You can adjust the criteria or close the comparison. The draft changes only when you apply a candidate. The usual review and confirmation steps still apply. To change a different session, select it first.

### Ask about differences and trade-offs before applying a change

In the results, select **차이와 장단점 묻기** on the candidate you want to inspect. The app first shows how it differs from the current plan. Try “장단점은?” (What are the trade-offs?), then “그럼 원래대로 하면?” (What if I keep the original?) or “주간 합계는?” (What about the weekly totals?). If a replacement leaves the dose incomplete, the time calculation stays pending.

Enable **이 기기의 AI로 비교 설명 고르기** to let the local model select explanation topics from the current question alone. The browser compares the plan and candidate values. Leave out names and health information. Questions containing digits and failed AI requests use the built-in explanations.

Chat cannot apply a change or grant exercise clearance. Opening another candidate, changing comparison criteria or closing the chat clears the conversation. Saved plans and client materials exclude the conversation.

### Find a candidate that fits your priorities

With two or more alternatives, open **내 조건에 맞는 후보 묻기**. When shortening a session, try “세트를 최대한 남기고 싶어요” (Keep as many sets as possible), “그럼 유산소 시간은?” (What about aerobic time?) or “가장 짧은 회차는?” (Which session is shortest?). To require the original set count or aerobic duration, say so explicitly, for example “세트 수 유지가 필수야” (I need to keep the same number of sets). The app also tells you when no option preserves the original amount.

For weekly schedules, compare the number of rescheduled sessions or the sum of the days each session moves forward or back. For exercise substitutions, ask for the same type of equipment, bodyweight exercises or equipment shown on a candidate. Check equipment settings and intensity separately.

Enable **이 기기의 AI로 비교 설명 고르기** to let the local model identify criteria from the current question. The browser compares the actual options and shows differences for each criterion. Ties and conflicting priorities remain visible. **후보 1 보기** takes you to the first comparison card. Apply a change separately on the card.

For example, choose **세트와 유산소 둘 다 유지** to keep both sets and aerobic time. If no candidate preserves both, the chat asks which condition is required. Choose **유산소 시간 필수** followed by **세트 수 양보 가능** or type “유산소는 필수야” and then “세트는 양보할게요”. Check the summary and select **이 조건으로 다시 비교**. Among candidates that preserve the original aerobic time, the chat shows those that retain the most sets.

You can require both with **둘 다 필수**. The chat tells you if no candidate qualifies. Use **필수 조건 다시 선택** to start over or **조정 취소** to cancel. Your answers during this step stay in the browser. The comparison uses only the current candidates and leaves the time cap, exercise restrictions and plan unchanged.

### When none of the alternatives fit

Open **후보가 없는 이유와 조정 방법 묻기** when there are no results or **원하는 대안이 없나요?** when the available options do not fit. Try “왜 후보가 없어요?” (Why are there no options?), “그럼 몇 분으로 바꾸면 좋을까요?” (What time target could I try?) or “세트를 유지할 수 있나요?” (Can I keep the same set count?). With **이 기기의 AI로 비교 설명 고르기** enabled, only the current question goes to the local model. The browser checks the conditions and values.

For shorter sessions, check the time target and the amounts to keep. Before showing an example target for a generated general plan, the app checks that it yields an option with the other conditions unchanged. Only allow more time if you have it. For substitutions, check the movement purpose and equipment. For schedule changes, check the first date and the gaps between sessions.

Buttons such as **목표 시간 확인** move focus to the relevant field. Editing a condition clears the conversation and reruns the comparison. Respect agreed minimum amounts and exercise restrictions. Close the comparison to keep the current plan.

If no candidate meets all requirements, you can search again with a different time target or first session date. For a generated general plan, the app suggests a value only after finding a candidate that meets the other conditions.

- For example, with a 17-minute target, at least 5 minutes of aerobic exercise and all 6 original sets required, you may see **18분으로 다시 찾기**. Select it only if you have 18 minutes. This changes just the time target and shows new results. Select **목표 시간 직접 수정** to edit the time yourself.
- If the first session date is flexible, select a suggested date. The search respects confirmed weekdays and the current scheduling rule. Check the actual times and the gaps to adjacent sessions.

New results show only candidates that meet the requirements confirmed in chat. Choose **대화 조건 해제하고 전체 후보 보기** to see all results for the current field values. Running a search leaves the plan unchanged.

Open **차이와 장단점 묻기** on a new result and ask “필수 조건은 지켰나요?” or “무엇을 양보했나요?”. The answer separates changes in search criteria from reductions in the original session.

Type “후보 2 선택” in the priority chat or choose **이 대안 선택** in the candidate chat. Review the changes and cautions, then choose **돌아가기** to cancel or **초안에 적용하고 재검토** to update and recheck the draft. Client approval remains separate.

After applying an option, ask **양보한 점은?** (What did I trade off?) in the updated session. If you have moved to another session, use **변경 결과 묻기 · 추가 수정** to return. Further comparisons use the current draft. Changing the conditions or undoing the change clears the earlier comparison.

On the home screen **운동계획 상담 바로 시작** starts a consultation without measurements. Use **계획 상담에 쓸 답변 고르기** to select what to share after the personal exercise consultation. After professional checks, the generated general plan opens with chat ready. Use **계획 상담으로 돌아가기** during review. A comparison requested in chat opens guidance based on the available candidates. After confirming a change, choose **전체 계획 검토** for full review. Final approval remains a separate professional action. Raw messages are not copied to the next stage or the member plan.

When shortening the same session again or moving its weekly schedule again, ask **다시 쓸 조건은?** to see verified set counts, minimum aerobic time or movement limits from the last applied option. Select which to keep before comparing. This does not release health restrictions. The filters do not carry over to a different type of change or after manual edits.

## Input and confirmation

1. Enter values without a file or use **결과지 선택** (select report) to open a PNG, JPEG or single-page PDF up to 10 MB.
2. If you attached a file and the local server is running on the same Mac, choose **결과지에서 값 읽기** (read values from report), or enter values manually while viewing the original. Phones and tablets currently use manual comparison.
3. Compare metric names, decimal points, units, measurement date, and locations with the original. With a file attached, check or fill **원본 위치** (source location) for each measurement you keep. Correct errors and clear unused values.
4. In consultation tools, enter the reviewer, acknowledge the comparison, and choose **확인값 사용 · 원본 제거** (use confirmed values and remove the original).

## Recovering from a failed read or an edit

- When the reader finds only some measurements, it lists the metrics it could not read. Some may be absent from the report. Enter only the values you need and can verify against the original, and check the date and units.
- If automatic reading fails, **keep the report open** and enter values manually. Retrying on the same attachment retains the numbers and date you typed. If the reader finds multiple dates or a date mismatch, compare values and units from a single date with the original and enter them manually.
- Choosing **결과지 제외** (remove report) or successfully attaching another file clears manually entered measurements, date, device and measurement conditions. **체성분 없이 계속** (continue without body composition data) clears entries and confirmed measurements for the current draft.
- Editing confirmed values invalidates their confirmation. Confirm the measurements again and repeat the review. Earlier finalized copies keep their original values.

## Supported scope

| Input | Current behavior | Limitations |
|---|---|---|
| PNG/JPEG | Preview and local OCR candidates | Accuracy for blur, camera angles, and all device models is not validated |
| Single-page PDF | Local rendering/OCR and original comparison | Automatic reading rejects multi-page PDFs. Measurements from different dates are not merged automatically |
| HEIC/HEIF | Unsupported-format guidance. Existing input retained | Convert on your device to PNG/JPEG/PDF before selecting |
| Manual entry | Date, value, unit, and reviewer recording | The user must verify the source |

Automatic reading offers unconfirmed candidates for height, weight, skeletal muscle mass, body fat mass and body fat percentage. For general documents, the metric, number and unit must appear on the same line.

For the **Korean InBody270S report**, use a full portrait page with the device label, test date and time, and graphs visible. Check the following locations.

| Metric | Where to check |
|---|---|
| Height (cm) | Height field in the header |
| Weight, skeletal muscle mass and body fat mass (kg) | End of each bar under Muscle-Fat Analysis |
| Percent body fat (%) | End of the bar below BMI under Obesity Analysis |

When the device label is recognized, the reader checks the header and graph area on the same page again. Additional candidates require a matching test date and time and consistency with the first reading. Check the original manually if the readings disagree.

Distinguish measurements from axis labels, reference ranges, target weight and past readings. If labels, units and values do not align or multiple dates appear, verify the original and enter the values manually. Layout and image quality can cause omissions or misreads even for the same device. Check other table layouts and segmental metrics manually. The reader does not convert units or reconstruct decimal points.

## Runtime and data handling

Automatic reading uses Swift, Vision, and PDFKit in the local server on the same Mac. It does not run OCR inside mobile browsers or automatically connect to another PC. Use manual comparison on Windows/Linux, phones, and tablets. Use manual confirmation when Swift tools are unavailable. PDF/image originals are processed in browser memory and through the local reader's standard input. They are not sent to external AI services or device manufacturers’ APIs, and are not saved as server files or in ordinary logs.

Small screens provide original/value switching, image zoom from 100% to 400%, and scrolling within the image. PDF display depends on the browser; a separate original-viewer link is available. Close any separately opened original tab after comparison. HEIC and actual mobile camera/OS PDF delivery are not validated.

Unconfirmed entries and originals remain in memory when switching panels and are excluded from workspace saves. Original previews are released after confirmation, removal, or closing the app. Comparing the original again requires reattaching it. Confirmed records contain metric names, values, units, dates, reviewers, and minimal source locations. Manual comparison can retain a location description when the page number is unknown. Original images are excluded. Do not enter real member information on shared devices.

The local API accepts `POST /api/v1/body-input/read`, with a raw binary body and `Content-Type: image/png`, `image/jpeg`, or `application/pdf`. Responses contain candidates pending confirmation. Only local-host requests are accepted.
