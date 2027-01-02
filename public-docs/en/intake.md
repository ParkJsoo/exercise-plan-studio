# Pre-exercise interview

[Guides](index.md) · [한국어](../ko/intake.md) · [Synthetic report](../media/sample.png)

Select **마치고 입력 지우기** to finish after the explanation. For exercise, **운동 전 상담하기** collects the information needed to discuss a first week. After confirmation you can open the [first-week preview](week.md). The interview does not grant exercise clearance or provide clinically validated screening.

## Review your answers

1. [Check your report](body-input.md) for the date, weight, skeletal muscle mass, body fat mass and percent body fat. Height is optional. Some explanations work with fewer values. The interview requires all four.
2. Pick a priority based on your interests. For hypertrophy, identify a target area and a repeatable source of resistance. For fat management, choose a sustainable activity and performance to maintain. For everyday fitness, identify a task and why you stop. Report values do not determine strength or loads.
3. Distinguish current symptoms from those during or immediately after activity. Review medical restrictions, separate care, changes since testing and desired intensity. Leave unknowns unresolved instead of choosing “none.”
4. Describe activity and interruptions over the past three months, actual technique, volume, response and recovery. Without experience, review everyday support and familiarity with movements. Options are limited to walking, stationary cycling, chair rises, wall pushes, squats and dumbbell lifting. Leave unmatched items unanswered. Do not substitute a different exercise.
5. Earlier selections for days, location and duration carry over. Confirm whether the limit covers setup through cooldown, then choose equipment, preferences and barriers. Open **답변과 남은 질문 보기** to review or edit individual sections. **이 내용으로 확인** checks that the current inputs have all required responses.

The interview runs in browser memory. [Optional sentence analysis](getting-started.md) handles report questions and [first-week changes](handoff.md). Interview responses are never attached automatically. Model suggestions require confirmation. Recheck any edited report. Replacing the sheet clears prior answers while unresolved warnings remain within the same session. Ending or reloading clears inputs.

## Stops and corrections

- **119 긴급 안내** and **증상 알리기** are available before consent or upload. For a suspected emergency in Korea, stop entering answers and call 119 immediately. Do not drive yourself. Respond immediately to sudden one-sided weakness or speech changes even if they just resolved. [KDCA stroke](https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5495) · [Transient ischemic attack](https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=2607) · [Acute myocardial infarction](https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6770) · [NHS fainting](https://www.nhs.uk/symptoms/fainting/)
- Some explicit denials and references to another person’s restrictions prompt a check of who was affected and when. Unresolved warnings remain active. New emergency signs in the same input take priority.
- Phrase matching can miss or misinterpret symptoms. The app advises pausing exercise, including walks, and seeking prompt care for unevaluated vision darkening during exercise. Avoid trying to reproduce symptoms. A visit alone does not release the hold. Where review of past symptoms is available, confirm timing, loss of consciousness, accompanying symptoms, evaluation, scope of return, remaining limits, current status and recurrence before repeating screening. For a mistake or someone else’s history, clarify the reason and confirm your own status separately.
- The app draws on [ACSM screening principles](https://pubmed.ncbi.nlm.nih.gov/26473759/). Excluding known cardiovascular, metabolic or renal disease, separate care such as pregnancy, rehabilitation and high intensity reflects this app’s scope. It does not mean exercise is prohibited for a condition.

[Questions and checks](../../frontend/src/studio/intake.ts) · [Stops and review](../../frontend/src/studio/Safety.tsx) · [Synthetic tests](../../frontend/tests/intake.spec.ts) · [Validation](validation.md)

## Replay one interview three ways

[Example summary](../media/interview.png) · [Mobile hold example](../media/hold.png) · [Comparison code](../../tools/compare_intake.mjs)

Follow [setup](getting-started.md) to build and run the integrated app on port 8002 of 127.0.0.1. [Install the browsers](validation.md), then run the following from the repository root. The default command runs three manual-entry trials with the public synthetic sheet in isolated Chromium contexts. The sample date is 2026-12-28.

```sh
node tools/compare_intake.mjs
```

To compare sentence analysis and retrieval, use the [combined server with both features enabled](evidence.md). On a Mac, use the following command to include automatic reading. Omit `--vision` elsewhere to keep manual entry. To use installed Chrome, set `AUDITOR_CHROME_PATH` to its executable.

```sh
node tools/compare_intake.mjs --model --vision
```

The script rotates direct selection (A), sentence analysis with fixed explanations (B) and sentence analysis with retrieval (C) in ABC, BCA and CAB order. It checks 18.0 kg against 25.0%, changes the percentage to 24.0% to trigger a discrepancy, then restores the original. It checks for repeated questions about thighs, Monday and Friday, home and 20 minutes, verifies completion of recent performance and recovery answers, and reconfirms after removing the wall from available equipment. All three paths use direct interview responses. Retrieval only supports report explanations.

Check each row for `step` equal to `complete`. On failure the script records the step and elapsed time and exits with an error after all trials. `questionMs` covers choosing or entering a question through viewing the answer. `interviewMs` runs from entering the interview through reconfirming equipment. `totalMs` includes reading and model waits from opening the app through exit. One file selection is excluded from click, dropdown and text-input counts.

### Synthetic results

On 2027-01-02 we ran three trials per condition on macOS with Chrome 159.0.8154.113 at 1366×900, Mac Vision and local Qwen3 4B Instruct 2507 Q4_K_M. Times are first trial / median / P90 in milliseconds. Here P90 equals the maximum.

| Path | Question | Interview | Total | Clicks / dropdowns | Inputs / characters |
|---|---:|---:|---:|---:|---:|
| A | 167/167/167 | 2020/2002/2020 | 4338/4338/4343 | 88 / 2 | 8 / 15 |
| B | 1361/1361/1380 | 2000/2000/2000 | 6448/6448/6452 | 89 / 0 | 10 / 82 |
| C | 3187/3186/3187 | 2001/2001/2021 | 9292/9292/9295 | 91 / 0 | 10 / 82 |

All nine trials completed without repeated questions for the four carried selections, missing required answers, unexpected errors or external model charges. Electricity was unmeasured. A single sentence yielded five candidates for review. Direct selection was fastest in this example. These automated repetitions of one development case exclude human reading and decision time and do not assess usability on physical devices.
