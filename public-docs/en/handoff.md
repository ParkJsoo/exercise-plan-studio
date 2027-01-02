# Revise the first week and receive one edition

[Guides](index.md) · [한국어](../ko/handoff.md) · [Synthetic report](../media/sample.png)

Start with the 20-minute Monday and Friday [first-week example](week.md). Direct selection and PDF export run in the browser. This internal prototype has no external expert validation. Checks and self-reports do not grant exercise clearance.

1. Open **왜 이 운동인가요?** to review measurement limits, movement history, recovery, goals and gaps. Use **시간과 조합 다시 선택** for daily limits, **동작과 일정 다시 선택** for rest and **상담 응답으로 돌아가기** for equipment or past performance.
2. Select **문장으로 조건 바꾸기** and try the sentence below. Choose rule matching (**규칙으로 구절 대조**) or local model analysis (**로컬 모델로 변경 분석**). Check the exact quotes for the withdrawn 20 minutes, Monday and Friday, both days, the new 12-minute cap and keeping both movements.

   > 월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요.

3. Review even deleted content and choose **상한 확인하고 조합 다시 고르기**. Three sets require 13 min 30 s. Select one chair and one wall set on each day. Each session takes 11 minutes including 90 seconds of rest and 30 seconds to move. The checked weekly estimate falls from 92 to 82 minutes with 36 target moderate minutes unchanged. Choosing two chair sets on Monday alone yields 81 min 30 s.
4. Choose **이 운동안 적용하기**. Describe your first action, effort and stopping rules aloud in your own words, then choose the closest response. The app neither records nor scores speech. Initially declining is marked as skipped. Misunderstandings such as insisting on all eight repetitions block delivery. Declining another attempt or changing days does not clear the hold.
5. Select **이 판으로 전달받기 → PDF 준비하기 → 적용한 PDF 내려받기**. Check the edition number, daily sequence, weekly volume, limits and reassessment criteria. Print from the downloaded file. Ending clears the inputs and temporary link. Manage downloaded files separately and discard superseded copies.

## Check recovery

- Sentence input covers one resistance day or two with the same limit and selected preferences. Choose directly if days or units are ambiguous or the old limit does not match. Edit other conditions in the interview. Recheck report corrections against the original.
- With the dedicated [local model](getting-started.md) and server option `STUDIO_LOCAL_WEEK=1`, analysis sends just the change sentence and request identifiers to `POST /api/v1/report/adjust`. The [server](../../backend/app/adjust.py) requests classifications of [allowed spans](../../shared/adjust.json). The [browser](../../frontend/src/studio/Adjustment.tsx) checks the request and source again. Try disabling the model or cancelling analysis, then retry or choose directly with the input intact.
- Changing conditions during [delivery](../../frontend/src/studio/Delivery.tsx) stops the PDF worker. The [print data](../../frontend/src/studio/handout.ts) excludes measurements, raw text and earlier proposals. Retry the same edition if generation fails. The Korean PDF contains selectable text and lacks accessibility tags.
- **증상 알리기** blocks exercise and delivery for new symptoms or restrictions. For a suspected emergency in Korea, call 119 immediately. Phrase detection is limited. [Holds and sources](intake.md) · [Stale replies and interrupted downloads](../../frontend/tests/intake.spec.ts)

```sh
npm --prefix frontend run build
npm --prefix frontend run test:e2e -- intake.spec.ts week.spec.ts
```
