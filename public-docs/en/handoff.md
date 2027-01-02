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
- Use **상담 응답으로 돌아가기** to update symptoms or restrictions. For a suspected emergency in Korea, call 119 immediately. Phrase detection is limited. [Holds and sources](intake.md) · [Stale replies and interrupted downloads](../../frontend/tests/intake.spec.ts)

```sh
npm --prefix frontend run build
npm --prefix frontend run test:e2e -- intake.spec.ts week.spec.ts
```

## Compare the same task

Recordings and measurements below use an earlier interface. Automatic percentage calculation changes the steps and action counts in this version.

The [2 min 14 s recording](../media/handoff.mp4) shows the app running on a synthetic report. Playback slows at one minute for revision and delivery. The first connection failures for question analysis, change analysis and set comparison are simulated. Retries use the local model. A separate [delayed-response test](../../frontend/tests/intake.spec.ts) checks what happens when a response ignores cancellation and arrives after new symptoms.

[Build and start the integrated server](getting-started.md) on port 8002. The first two commands below work without a model. The last two require the dedicated model on 11448. The last command uses macOS Vision and server flags `STUDIO_LOCAL_INTENT=1 STUDIO_LOCAL_EVIDENCE=1 STUDIO_LOCAL_WEEK=1`. See [validation](validation.md) to install Chromium or set `AUDITOR_CHROME_PATH`.

```sh
.venv/bin/python -m tools.compare_changes
node tools/compare_intake.mjs --handoff
.venv/bin/python -m tools.compare_changes --model
node tools/compare_intake.mjs --handoff --model --vision
```

The [span comparison](../../tools/compare_changes.py) checks exact quotes and labels for five synthetic sentences in original order, reverse order and a two-place rotation. Rules alone and rules with local model classification each matched 15/15. First/median/p90 times were 3.242/0.052/0.078 ms and 1308/744/1154 ms respectively. The model used 2,157 input and 411 output tokens. Rules already constrain the spans. The model added no accuracy on this test.

The [full task](../../tools/compare_intake.mjs) starts at report selection, corrects a fat mass error, reviews a 92-minute week, shortens Monday and Friday, checks 82 minutes, completes teach-back, downloads the PDF and exits. A uses direct controls, B adds sentence analysis and set comparison, C adds [retrieval](evidence.md) to B. In B and C the user keeps both movements despite the model suggesting two chair sets.

2027-01-03 on macOS, Chrome 159.0.8154.113, 1366×900, Qwen3 4B Instruct 2507 Q4_K_M. Vision runs followed ABC, BCA, CAB order. Three separate runs used manual entry. Times include waiting and show first/median/p90 in milliseconds. With three runs, p90 is the maximum. Delivery spans the revision comparison through download.

| Condition | Full task | Delivery | Clicks / selects | Fills / characters |
|---|---:|---:|---:|---:|
| A | 5528/5528/5556 | 532/532/559 | 114 / 13 | 11 / 20 |
| B | 11376/11371/11376 | 546/550/557 | 119 / 9 | 14 / 126 |
| C | 14192/14192/14195 | 554/549/554 | 121 / 9 | 14 / 126 |
| Manual + direct | 4233/4233/4243 | 560/560/561 | 113 / 13 | 17 / 49 |

All 12 runs completed. Each had one separate file selection, two ratio edits and two changed daily caps. No required inputs were omitted. There were no unexpected failures or paid external calls. Direct selection was fastest in this development example. Reading and decision time, energy use, user comprehension and clinical outcomes were not measured.
