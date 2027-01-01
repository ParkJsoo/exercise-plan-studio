# Consultation tools walkthrough and keyboard controls

[Project](../../README.en.md) · [Professional tools](index.md#professional-tools) · [Plan on your own](first-consultation.md) · [한국어](../ko/practice.md)

<details>
<summary>On this page</summary>

- [First exercise](#first-exercise)
- [Import an existing plan](#import-an-existing-plan)
- [Recording an interview](#recording-an-interview)
- [Keyboard navigation](#keyboard-navigation)
- [Small screens and measurements](#small-screens-and-measurements)

</details>

Open **상담 도구** (Consultation tools) from home. First, resolve a time overrun in a two-week plan. Then import a plan and check missing details against the source. For a personal interview, see [First consultation](first-consultation.md).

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

Below the session, expand **기간 목표와 재검토** (Period goals and review) to edit the next check date and progression criteria. If the review flags **재확인 시점·진행 조건 필요** (Missing check date or progression criteria), select **계획 항목 확인하기** (Check plan item) to open those fields.

Choose a session to ask why an exercise was included or request a change. Open **상세** (Details) to check amounts, rest and equipment. Choose **전체 계획 검토** (Review the whole plan) after a change.

Select **회원 정보 확인·수정** (Review and edit member details) beside the plan on wide screens or **회원 정보** (Member) on narrow screens. Jump to **기본·일정** (Basics and schedule), **경험·장비** (Experience and equipment) or **건강·제한** (Health and restrictions). Changing member details keeps the exercises and amounts in the current draft. Check the new conditions and select **수정 후 재검토** (Review changes).

1. To simulate a time conflict in consultation tools, open the first session on December 14 and change **걷기 → 상세 → 수행 기록 대조 → 운동 시간 (분)** (Walking → Details → Check record → Minutes) from 17 to 25.
2. Select **전체 계획 검토** (Review the whole plan). Look for the [time limit warning](../assets/screenshots/conflict.png).
3. Return to **계획·대안** and open **대안 비교 → 세션 대안** (Compare alternatives → Session alternatives) for that session. Choose **저항운동 세트 유지** (Keep resistance sets). Change **단축 후 목표 시간** (Target duration) to `30` minutes. Select **운동 시간 부족 → 대안 찾기** (Too little time → Find alternatives).
4. In the [comparison](../assets/screenshots/mobile.png), check that the estimate falls **from 37 min 54 sec to 30 min** and the walk **from 25 min to 17 min 6 sec**. All six resistance sets and rest intervals stay the same.
5. Choose **적용하고 검토로 이동** (Apply and review). The app checks the entire plan again. Compare the [review result](../assets/screenshots/reviewed.png) with the first session. The field value `17.1` minutes means 17 min 6 sec. **상체 당기기는 현재 초안에 없음** flags missing upper-body pulling for optional review. Check whether the omission is intentional.

### 3. Finalize and check the PDF

Resolve required items and review the current plan. Choose **확정 항목으로 이동** (Go to final checks) to reach the reviewer field. Review again after changing the plan or member information. Enter `교육용 합성 사례` under **계획 확인자** (Reviewer). Check the dose, restrictions, loading method and next review date, then tick the confirmation box. Select **회원용 계획 확정 → PDF 파일 받기** (Finalize client plan → Download PDF).

Check the [sample plan](../assets/sample-outputs/plan.pdf) for four dates on page 1 and a 17 min 6 sec walk on December 14 on page 2. [Save separately](storage.md#save-and-reopen) to keep editing.

[Calendar preview](../assets/sample-outputs/plan-1.png) · [First session preview](../assets/sample-outputs/plan-2.png)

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

## Recording an interview

- After you enter age, weekly frequency and session length, **회원 면담** (Member interview) opens. Type the client's usual activity, experience and location or edit an example. Select equipment separately. To start below the maximum weekly frequency, choose a lower frequency below the schedule.
- Record basic details, symptoms and restrictions separately as confirmed in today's interview. Check existing or conflicting entries in the detailed fields. Leave unverified answers unconfirmed.
- When **운동 카드에서 골라 쓰기** appears in imported plan review, select individual lines or the full list. Check the rest value, deselect anything that does not fit and apply. Compare your additions with the original text again.
- For a new single visit, use **회원 면담으로 바로 기록** in **정보·측정**. After checking circumstances and restrictions, add a candidate exercise for the location you entered. Observe performance again after changing execution conditions. For one agreed exercise, you can select it and move to review preparation in one step.

## Keyboard navigation

- A new plan opens with focus on **운동 목표와 일정** (Exercise goals and schedule). Importing a plan focuses **기존 계획 원문** (Original plan text). On wide screens, press Tab from the new plan heading or the plan panel to reveal **계획 준비로 건너뛰기** (Skip to plan setup) or **검토 의견으로 건너뛰기** (Skip to review findings). Press Enter to jump. On narrow screens use the panel buttons at the top.
- Use the steps at the top to return to a draft or a finalized version. After checking body composition, choose **계획 준비로 돌아가기** (Return to plan setup).
- When switching to a consultation or another visitor, press Escape inside the confirmation area to cancel and return to the original button. Reviewing a consultation moves focus to the review heading. Finalizing the guide focuses the selected edition.
- If Tab skips buttons on macOS, try Option+Tab.

## Small screens and measurements

- Switch between **회원 정보** (Member), **계획·대안** (Plan and alternatives), and **검토·확정** (Review and finalize). Review findings link to the affected session. Changing panels or rotating the viewport preserves input and the selected plan view.
- Zoom in on [body composition reports](body-input.md) and compare values against the source. Handouts can show the confirmed device and measurement conditions. Saved work excludes original reports, previews, and unconfirmed body measurements.
- Automatic reading uses Swift, Vision, and PDFKit on the same Mac. Compare values manually on mobile. The default server address is local to the computer running it. Other devices do not connect automatically. See [device test coverage](validation.md).

---

[Save conversations and plans →](storage.md)
