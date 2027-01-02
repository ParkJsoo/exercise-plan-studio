# First-week preview and time checks

[Guides](index.md) · [한국어](../ko/week.md) · [Synthetic report](../media/sample.png)

In the [pre-exercise interview](intake.md), choose **이 내용으로 확인 → 첫 주 후보 확인하기**. This internal prototype for general adult use has no external expert validation. It does not grant clearance or support rehabilitation. Continue to [revision, application and PDF delivery](handoff.md) after the checks.

1. Compare activities performed within the past seven days with effort in reserve and normal recovery. Leave movements unselected if technique, support, distance or machine settings differ. If none qualify, review the answers or request in-person instruction. Use **상담 응답으로 돌아가기** for new symptoms or restrictions. For a suspected emergency, stop activity and the interview and call 119 immediately in Korea.
2. Choose up to two nonconsecutive available resistance days. Compare one lower-body movement and a wall press-up. A single prior experience limits each movement to one set. Repeated experience allows up to two sets within recent performance. Separate preparation, set time, needed rest, movement between stations, transition to cooldown and cooldown. Use zero transition only when starting cooldown immediately after the last set.
3. Choose existing level walks to keep and mark which are commutes. Exclude preparation and cooldown before confirming that you have already walked the target moderate minutes under the same conditions. Commutes count once.
4. In **가능한 조합 보기**, set daily limits and choose what to retain. Review any gaps and confirm the conditions before selecting **검사하고 첫 주 보기**. Expand a day to check order, sets, repetition ceilings and rest. Changes require a new selection and check. Ending the session clears the preview.

[Synthetic week preview](../media/week.png) · [Compare options on mobile](../media/week-compare.png)

## Same movements, different time limits

The synthetic case prioritizes thigh hypertrophy. Recent training used the same chair and wall twice a week for two sets each, with about three repetitions left after eight in every set. Monday and Friday each allow 20 minutes at home. Allow four minutes to prepare, 60 seconds per set, 90 seconds between all sets, 30 seconds to move, zero final transition, zero optional walking and three minutes to cool down. Tuesday and Thursday commutes and Saturday's walk each include four easy minutes, 12 moderate minutes and four easy minutes.

| Monday and Friday choices | Mon | Fri | Weekly estimate | Moderate target |
|---|---:|---:|---:|---:|
| Two sets of each movement | 16 min | 16 min | 92 min | 36 min |
| One set each under 12-minute limits | 11 min | 11 min | 82 min | 36 min |
| Two chair sets only on Monday | 10 min 30 s | 11 min | 81 min 30 s | 36 min |

Three sets take 13 minutes 30 seconds, exceeding 12 minutes. With 180 seconds of rest, even one set of each takes 12 minutes 30 seconds. Switching the goal to fat management or commuting fitness can leave volume unchanged under identical performance and preferences. The review focus changes from repetitions in reserve to sustained activity and performance or late-walk effort and recovery on the same route.

[Candidates and calculations](../../frontend/src/studio/week.ts) · [Independent checks](../../frontend/src/studio/weekCheck.ts) · [Synthetic regression tests](../../frontend/tests/week.spec.ts) · [Browser verification](validation.md)

## Limits

The prototype compares level walks of 5–60 minutes, unsupported chair rises, wall press-ups, bilateral bodyweight squats and bilateral seated leg presses on the same pin machine. Recent resistance inputs are compared up to five sets, 15 final repetitions, 300 seconds of rest and a pin label of 150 kg. These are software limits with no medical or training significance. The app does not convert loads across machines, dumbbells, unilateral records or interrupted training.

[NHS chair and wall exercises](https://www.nhs.uk/live-well/exercise/strength-exercises/), [ACE squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) and [ACE leg press](https://www.acefitness.org/resources/everyone/exercise-library/154/seated-leg-press/) inform movement distinctions. The [CDC talk test](https://www.cdc.gov/physical-activity-basics/measuring/) informs walking intensity. The [ACSM resistance training overview](https://pubmed.ncbi.nlm.nih.gov/41843416/) covers multiweek training. These sources do not establish individual first-week doses or outcomes.

## Compare two sets with the local model

Set the Monday and Friday limits to 12 minutes as above. Before selecting an option, choose **로컬 모델로 비교**. The control appears when three sets no longer fit but you can keep either one set of each movement or two sets of one. Shortening one day preserves the other day's selection. The app prioritizes the target area or task when a matching movement is available. Otherwise the comparison favors retaining both movements.

After [local model setup](getting-started.md) and the web build, start the server as follows. Comparison is off by default. This example also enables sentence analysis and retrieval.

```sh
STUDIO_LOCAL_INTENT=1 STUDIO_LOCAL_EVIDENCE=1 STUDIO_LOCAL_WEEK=1 AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
```

The [comparison API](../../backend/app/week_api.py) at `POST /api/v1/report/compare` accepts sheet, revision and request identifiers, a rule version and predefined focus and alternative codes. The local model receives only the comparison focus and the two choices. Measurements and interview text stay out of the request. The [view](../../frontend/src/studio/CompareSets.tsx) displays fixed wording only for matching codes. It never selects an option automatically. After cancellation, connection issues or validation failure, choose directly or retry.

### Reproduce the synthetic task

[Install the browser](validation.md) and run these commands in another terminal. The default runs three manual-entry trials. The second command uses macOS Vision and the local model. Omit `--vision` on other platforms.

```sh
node tools/compare_intake.mjs --week
node tools/compare_intake.mjs --week --model --vision
```

Recordings and measurements below use an earlier interface. Automatic percentage calculation changes the steps and action counts in this version.

The [comparison tool](../../tools/compare_intake.mjs) checks the original, asks about fat mass and percentage, corrects a fat mass error, completes the interview, previews 92 minutes, shortens Monday and Friday, rechecks 82 minutes, removes the wall and exits. A uses direct selection. B adds sentence analysis and two-set comparison. C adds retrieval to B. The user keeps both movements even when the model suggests two chair sets. `weekMs` spans candidate review through returning to the interview after shortening. `compareMs` measures the comparison request through display. `totalMs` covers entry through exit. On failure, `step` identifies where the trial stopped.

### Synthetic walkthrough timings

On 2027-01-03 the runs used macOS, Chrome 159.0.8154.113 at 1366×900, Vision and local Qwen3 4B Instruct 2507 Q4_K_M. Order was ABC, BCA, CAB. Times are first/median/P90 in milliseconds. P90 is the maximum of three runs.

| Mode | First-week review | Model comparison within review | Total | Clicks / selects | Entries / characters |
|---|---:|---:|---:|---:|---:|
| A | 765/782/785 | unused | 5165/5165/6658 | 112 / 13 | 11 / 20 |
| B | 2084/1616/2084 | 1327/827/1327 | 9537/9117/9537 | 114 / 11 | 13 / 87 |
| C | 1615/1615/1634 | 820/824/826 | 11982/11982/12459 | 116 / 11 | 13 / 87 |

All nine trials completed. Each trial also had one file selection. Direct selection was fastest. Enabling sentence analysis and two-set comparison together prevents attributing the overall difference to comparison alone. There were no external call charges. Energy, reading and decision time and physical-device usability were unmeasured.

In an isolated two-set comparison with five inputs repeated three times, the first prompt produced nine rejected responses in 15 attempts. Adding the expected example for each focus to the prompt yielded 15 matches on the same inputs in varied order. This development test measures rule reproduction. It provides no evidence of better choices for unseen interviews.
