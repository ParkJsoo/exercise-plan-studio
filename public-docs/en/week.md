# First-week preview and time checks

[Guides](index.md) · [한국어](../ko/week.md) · [Synthetic report](../media/sample.png)

In the [pre-exercise interview](intake.md), choose **이 내용으로 확인 → 첫 주 후보 확인하기**. This internal prototype for general adult use has no external expert validation. It does not grant clearance, support rehabilitation, finalize a plan or export a PDF.

1. Compare activities performed within the past seven days with effort in reserve and normal recovery. Leave movements unselected if technique, support, distance or machine settings differ. If none qualify, review the answers or request in-person instruction. Use **증상 알리기** for new symptoms or restrictions. For a suspected emergency, stop activity and the interview and call 119 immediately in Korea.
2. Choose up to two nonconsecutive available resistance days. Compare one lower-body movement and a wall press-up. A single prior experience limits each movement to one set. Repeated experience allows up to two sets within recent performance. Separate preparation, set time, needed rest, movement between stations, transition to cooldown and cooldown. Use zero transition only when starting cooldown immediately after the last set.
3. Choose existing level walks to keep and mark which are commutes. Exclude preparation and cooldown before confirming that you have already walked the target moderate minutes under the same conditions. Commutes count once.
4. In **가능한 조합 보기**, set daily limits and choose what to retain. Review any gaps and confirm the conditions before selecting **검사하고 첫 주 보기**. Expand a day to check order, sets, repetition ceilings and rest. Changes require a new selection and check. Ending the session clears the preview.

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
