# Build a plan from confirmed rehabilitation orders

[Project](../../README.en.md) · [Professional tools](index.md#professional-tools) · [Plan on your own](first-consultation.md) · [한국어](../ko/rehabilitation.md)

Build sessions from the protocol, exercises and amounts confirmed by the responsible professional. You can combine these instructions with a general goal. Changing the goal keeps existing restrictions in effect. The app does not validate the protocol, assign stages, determine progression or grant exercise clearance. Do not fill gaps based on a diagnosis or time since surgery alone.

## 1. Compare the orders with the member’s circumstances

Open **재활 허용 범위 입력** (enter rehabilitation orders) in the member form.

- Under **지시 출처** (source), check the protocol name, version, source, current stage, function, concurrent procedures, reviewer and confirmation date. Use **제한·중단** for restrictions and reassessment criteria. Write separate sentences for exercise prohibitions and per-session limits.
- **주당 가능 횟수** is the member’s weekly availability. **담당자가 허용한 주당 세션 상한** is the professional’s weekly cap. If the instructions specify a session count (**지시한 주당 구성 횟수**), stay within the cap and schedule that many distinct days in each 7-day interval from the start date.
- Under **회원에게 확인한 분량 상한** (limits confirmed with the member), check total aerobic time per session and resistance sets per exercise. If the limits conflict with required orders, verify both sources. The app does not reduce prescribed amounts to make a draft fit.

Compare the original health notes, exercise restrictions and orders yourself. Check for contradictions such as “모든 운동을 허용하지 않음” (no exercise permitted) alongside **운동 제한 없음 확인** (confirmed no restrictions). The app only recognizes some wording. Resolve conflicts before finalizing.

Write the movement name first and record one per-session set limit or per-set repetition limit per sentence. “스쿼트 2세트 초과 금지” permits up to two sets under this limit, while “스쿼트 2세트 이상 금지” flags two sets or more. “스쿼트 세트당 5회 이하” checks repetitions in each set. Left and right sets of the same movement are added together. These synthetic numbers are illustrative only. Check combined limits across exercises, weekly limits and separate limits by side against the source yourself.

## 2. Specify which exercises belong in each session

| Order type | How to schedule it |
|---|---|
| 매 회차 필수 (required) | Include each required exercise once per session. |
| 선택 · 회차당 최대 한 번 (optional) | Add it manually at most once per session. If all orders are optional, choose **다른 작성 방법 → 회차별 기록 입력** (create manually). |
| 택일 · 묶음에서 하나 (choose one) | Give at least two exercises the same group name only when the professional allows substitution for the same purpose and side. Pick one from each group per session. |

If a choice conflicts with a prohibition, pending approval or dose limit, the draft generator looks for another order within that group. Required orders stay in place. Recheck the source and the list of allowed exercises if no combination fits.

For each exercise, record the amount, rest, intensity and scale, position and range of motion, how to select the load, and when to adjust or stop. Preserve the confirmed amount unless the order specifies an adjustment range. Any requested shorter session must satisfy both the permitted range and the member’s limits.

Check [equipment and settings](equipment.md) against the member’s actual environment. For dumbbells, match the weight per item and count. Extra equipment outside the orders is unsupported. Step-ups and squats are separate exercises.

### Orders with a specific side

The exercises below require location-based equipment management (**장소별 장비 관리 시작**) and the prescribed weekly count (**지시한 주당 구성 횟수**). Record one side per row. Use two rows for both sides. Confirm movement time, hold per repetition, rest between sets, transitions and additional assistance in seconds. Leave missing values unresolved.

| Permitted exercise | What to compare with the order |
|---|---|
| Band shoulder internal or external rotation with the arm at the side | Rotation direction, arm position, resistance grade and anchor direction |
| Forward towel slide on a table | Table and towel, supported arm and any help from the opposite hand |
| Standing stick-assisted shoulder flexion | Arm receiving assistance, standing position and grip |
| Seated toe towel scrunch | Chair and towel position, no added weight |
| Whole-hand therapy putty squeeze | Product grade and hand and wrist position. Finger pinches are separate. |

## 3. Check the source and review changes

1. Use **다음 확인** (next check) to locate missing fields. Moving between fields or expanding an exercise leaves confirmation unchanged. Compare the full table with the source, then set **프로토콜 확인 상태** (protocol confirmation status).
2. For an [imported plan](plan-review.md), compare the original exercise text with **대조할 허용 지시** (order to compare) before editing. Reading the text alone does not link or authorize an order.
3. When orders change, compare them with the previous final edition of the same plan in the review panel. Undoing the previous alternative is no longer available. For imports, check the source again and rerun review after changes to instructions, edits or substitutions.
4. Recheck older drafts missing order types and older imported rehabilitation drafts without a recorded comparison. Previous final editions remain available.

The app cannot infer session-specific exceptions, interpret clinical notes or change rehabilitation stages. Member handouts include the protocol, stage, restrictions, progression criteria, source, reviewer and exercise settings. Keep internal notes and personal contact information out of these fields.

For [optional body composition data](body-input.md), use only measurements checked against the PNG, JPEG or single-page PDF. Measurements do not establish strength, pain, rehabilitation stage or exercise clearance. In a [single visit](consultation.md), document what to check next and leave rehabilitation exercises unconfirmed.

### When notes disagree with the order

The studio checks supported prohibitions and aerobic time limits in functional status, concurrent care and progression notes as well as restrictions. If the order says five minutes of walking and the progression note limits walking to four, it keeps the order intact and asks for clarification. Notes cannot expand permission or advance a stage. Text matching has limits. Compare the original instructions before finalizing.

[Create a general plan](plan-creation.md)
