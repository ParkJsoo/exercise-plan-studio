# Validation and limitations

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/validation.md)

The [personal plan tests](../../frontend/tests/personal-week.spec.ts) use synthetic answers to check edits to the first session, preservation of the second, saving, reopening and pausing after a reported restriction. Simulated browser sizes cannot establish physical device usability or exercise suitability. [Try the walkthrough](first-consultation.md)

<details>
<summary>On this page</summary>

- [What needs a human check?](#what-needs-a-human-check)
- [Exercise science source catalogue](#exercise-science-source-catalogue)
- [Exercise science knowledge database](#exercise-science-knowledge-database)
- [Checking citations in Korean answers](#checking-citations-in-korean-answers)
- [Finding evidence with a Korean question](#finding-evidence-with-a-korean-question)
- [Checking consultation drafts](#checking-consultation-drafts)
- [Simulating members](#simulating-members)
- [Reading a finalized PDF](#reading-a-finalized-pdf)
- [Compare manual and app workflows](#compare-manual-and-app-workflows)
- [Compare tasks and outcomes by role](#compare-tasks-and-outcomes-by-role)
- [Software regression tests](#software-regression-tests)
- [Simulating restrictions and rehabilitation](#simulating-restrictions-and-rehabilitation)

</details>

For test commands, jump to [software regression tests](#software-regression-tests). The checks below cover the conversation and plan.

## What needs a human check?

**Compare health notes and restriction settings with the source.** If you select **운동 제한 없음 확인** (No restrictions confirmed) and enter `스쿼트는 허용하지 않음` (Squats are not permitted) in the health notes, the app blocks finalization of a plan containing bodyweight squats. The app also checks for requests such as “스쿼트는 당분간 피해주세요” (avoid squats for now) and “걷기는 당분간 쉬세요” (pause walking for now) against the relevant exercise. The check also covers short notes such as “당분간 스쿼트 하지 않기” (no squats for now) and “걷기는 당분간 금물” (no walking for now). “보행 허가 전” (walking pending clearance) calls for confirmation. With separate instructions such as “걷기는 가능하나 자전거는 보류” (walking permitted, cycling on hold), the app checks each activity and replacement candidate separately. Confirm the duration and scope yourself. Other wording may go undetected. Pause finalization if the source and settings disagree, even if the review reports no conflicts. Verify the source and scope, correct the restrictions and plan, then repeat the review. Apply the same check in [single-visit consultations](consultation.md).

- The app does not recommend exercises for minors or select rehabilitation stages automatically. [Rehabilitation plans](rehabilitation.md) require instructions and limits confirmed by the responsible professional.
- Adjust the load and volume in general drafts using a professionally confirmed method and observed responses. Text alone cannot establish that a restriction has been lifted.
- Professional workflow efficiency, recommendation quality, clinical outcomes, and recognition accuracy on real body composition reports each need separate evaluation.

## Exercise science source catalogue

The [2026-12-18 snapshot](../../data/evidence/2026-12-18.jsonl) lists six institutional resources and 22 papers with bibliographic details, checked locations, populations and limitations. The [offline tool](../../tools/evidence.py) checks the catalogue. This selected bibliography does not drive app recommendations, exercise clearance or clinical validation. Source documents and abstracts are excluded from the repository.

```sh
.venv/bin/python -m tools.evidence
.venv/bin/python -m tools.evidence --topic strength --lang en
.venv/bin/python -m tools.evidence --id pmid-26473759
.venv/bin/python -m tools.evidence --snapshot data/evidence/2026-12-18.jsonl --id kr
```

- The filename records the check date. `year` is the publication year and `version` identifies the edition or journal issue. Online publication may precede the issue year. `author` names the organisation or first author. Use `related` to identify linked records. An overview of a guideline should not count as an independent study.
- `material` distinguishes guideline PDFs, HTML pages, article XML (`jats`) and PubMed abstract records (`abstract`). The `locator` identifies the checked section or PDF page counted from one. Full text availability does not imply full appraisal or endorsement.
- `catalogued` records bibliographic inclusion. `hold` requires review, for example after a correction. `withdrawn` identifies withdrawals. Both retain a `notice` link. `rights` records a licence label when identified, with `unchecked` for unresolved terms. Check conditions separately for reproduction, figures, indexing, training and commercial use.
- Keep prior files and add a JSONL snapshot dated on the day of review. Preserve the PMID and DOI of the same paper and link distinct publications under separate IDs. Use `--previous earlier-file` to list additions and changed fields. The default snapshot is the latest by filename.
- Use `--verify directory` only with local files from the same collection. It compares SHA-256 digests using the ID plus `.pdf`, `.html` or `.xml`. Abstracts use individual PubMed XML records. Refetched pages and different formats can have different hashes. This check does not detect updates or withdrawals on external sites.

## Exercise science knowledge database

[Knowledge v1](../../data/knowledge/v1.json) selects guidance and findings from eight sources on adult physical activity, resistance training in healthy adults, primary care counselling and behaviour change. The [query tool](../../tools/knowledge.py) returns JSON offline. The app's exercise prescriptions and consultation AI do not use this database.

```sh
.venv/bin/python -m tools.knowledge --domain activity --age 18
.venv/bin/python -m tools.knowledge --source pmid-35197242 --outcome mvpa-device
.venv/bin/python -m tools.knowledge --audit --outcome power
.venv/bin/python -m tools.knowledge --save /tmp/exercise-v1.sqlite
```

- Default queries and the SQLite `research` view contain 39 records. `--audit` and the `audit` view show all 45, including three pairs with inconsistent units, boundaries or confidence limits within a publication. Check both entries sharing a `conflict`. The `related` table refers to catalogue IDs. Avoid counting overlapping reviews as independent studies.
- `--age` matches explicit age ranges and skips sources without a numeric lower bound. Check population, setting, period and exclusions even when age matches. `location` points to the claim and `population_location` to eligibility criteria. A null `grade` means no grade was recorded for that statement.
- `mean-difference` is the difference from the comparator, with 95% confidence limits in `ci_low` and `ci_high`. Distinguish it from an activity target in the same minutes/week unit. Separate one contact from pooled interventions and device measures from self-reports. Unclear differences do not establish equivalence.
- `--save` creates the complete database at a new path regardless of filters. Check versions and SHA-256 in `snapshot`. Changes to the knowledge file or latest catalogue block new builds pending review. Existing exports do not update automatically. `--archive DIRECTORY` checks all archived catalogue files and selected web and article anchors. Check PDF page contents and citation support manually.

## Checking citations in Korean answers

The [literature checker](../../tools/check_answer.py) uses knowledge v1. Run the first command from the repository root and open the new offline HTML file in a browser. The second command runs the same [rules](../../tools/literature.mjs) with Node.js 22.12 or newer and prints JSON.

```sh
.venv/bin/python -m tools.check_answer --html /tmp/literature-v1.html
printf '%s\n' '국내 만 19~64세 성인의 근력운동 권고 빈도는 주 2일 이상이다. [kr/kr-strength-days@v1]' | .venv/bin/python -m tools.check_answer --age 35
```

- Use **등록 문장과 인용 둘러보기** to insert a sample or enter one Korean claim and one citation per line. `[sourceID/claimID@v1]` identifies a fixed source edition and location. Avoid source excerpts, personal data and real member notes. Limits are 100,000 bytes, 200 lines and 1,500 UTF-16 code units per line.
- `supported` indicates agreement between a recognized statement and its citation. `contradicted` indicates a mismatch in numbers, units or direction under the same conditions. Try changing 2일 to 2회. Missing or mismatched citations, changed comparisons and unrecognized wording produce `insufficient`. Unrecognized statements may still be correct.
- Use `--age` or a target such as `--scope kr-adult` to check the cited population. A different scope code or age outside explicit bounds produces `out_of_scope`. Supplying an age without a known lower bound produces `insufficient`. Held, withdrawn, conflicting or different editions produce `held`. Lines beginning with markers such as `회원 발언:`, `시설 운영:` or `운동 허가:` are routed to `separate` without checking their truth.
- The checker covers controlled sentences for 39 records and selected variants. It cannot establish arbitrary prose meaning, cross-sentence consistency, personal suitability or professional approval. Expand the evidence and exclusions for inspection. Recheck after edits. CLI exit code 0 indicates successful execution. Read the `verdict` for each line.
- HTML embeds a fixed snapshot. Save to a new path and regenerate after catalogue changes. Add `--archive DIRECTORY` to verify archived files during export or checking. External sites are contacted only when you open their links.

## Finding evidence with a Korean question

The [local search tool](../../tools/search_evidence.py) uses eight sources from knowledge database v1. Open the file created by the first command in a browser, or send one Korean question on standard input with the second command for JSON output. CLI search requires Node.js 22.12 or later.

```sh
.venv/bin/python -m tools.search_evidence --html /tmp/evidence-search-v1.html
printf '%s\n' '국내 성인 주간 중강도 유산소 권고량' | .venv/bin/python -m tools.search_evidence --age 35 --source kr
```

- Select the Korean activity guideline under **출처** (source) and try “중간 강도로 신체활동을 하면 한 주에 얼마나?” for a weekly amount at moderate intensity. Weekly evidence is not converted to a daily prescription.
- Ask one general question without personal information, up to 400 UTF-16 code units. Source ID and age in completed years are optional. Select **상충 사례** (conflict example) to see two source locations with the claim withheld.
- When `status` is `answer`, `hits` includes related sentences with sources, editions, locations, populations and limitations. Use **인용 문장 복사** (copy citation) to paste a sentence into the checker above. [Search rules](../../tools/retrieval.mjs) match Korean expressions and conditions. The citation check covers only the registered sentence. Review the premise of the question and individual applicability separately.
- The tool gives a reason for empty results, including missing evidence, population mismatch, recognized personal facts or clearance requests, conflicts, pending corrections, withdrawals and edition issues. Specifying an age also excludes records without a stated age boundary. The rules can miss new wording or return unrelated sentences. Keep real consultation data out and do not use this for exercise clearance.
- Searches run offline. External links connect only when opened. Use `--archive DIRECTORY` to verify archived copies too. The research cutoff is 90 days after the catalogue check, inclusive, using the device clock in Korean time. Corrections and withdrawals are not fetched automatically. Review the materials and regenerate the file at a new path after catalogue changes or expiry.

## Checking consultation drafts

Use the [synthetic example](consultation.md#draft-a-guide-from-conversational-notes) to check each field separately. Model wording may vary.

| Field | Review questions |
|---|---|
| Question | Who asked what? Can the reader tell which attempts “the others” refers to from the question alone? |
| Summary | Does it distinguish eight attempts from five that went all the way down? Are both counts attributed to the client? |
| Follow-up | Does it ask how repetitions should be counted? Did the draft introduce any goals or exercise instructions that were never agreed? |

Check numbers, units, superseded statements, past restrictions and ambiguous phrases against the note. Omissions may go unflagged. Clarify uncertain restrictions or agreements before proceeding. If no action was agreed, finish with an explanation. Verify the edited wording and agreement status in the [final PDF](../assets/sample-outputs/memo-guide.pdf).

[Excerpt tests](../../backend/tests/test_consultation.py) and [wording tests](../../backend/tests/test_consultation_wording.py) check server input and response handling. Browser tests for [excerpts](../../frontend/tests/visit-ai.spec.ts) and [draft editing](../../frontend/tests/visit-wording.spec.ts) use mocked responses to check editing, cancellation and errors. These tests do not measure real model accuracy or time savings.

When comparing local models, use the same synthetic notes. Record the model name, initial and subsequent wait times, missing or invented facts, fields edited and total input. Report familiar examples separately from previously unseen notes.

### Checking synthetic cases and exporting reviewed wording

The [offline tool](../../evals/consultation.py) neither calls nor trains a model. Use only synthetic examples in a local directory. Name and contact filters can miss personal data.

```sh
.venv/bin/python -m evals.consultation .local/examples
.venv/bin/python -m evals.consultation .local/examples --reviews .local/approved.jsonl --output .local/export
```

- Put one case per line in `train.jsonl`, `valid.jsonl` and `test.jsonl`. Keep each family and its variants in one file. Freeze the files by storing their lowercase SHA-256 hex digests over the exact bytes in `lock.json` under `train`, `valid` and `test`.
- Each case contains `id`, `family` (ASCII letters, digits and hyphens), `memo` (source), `facts` (a list of tag and verbatim quote pairs), `forbidden` (inferences to avoid), `target` (`question`, `summary`, `check`, up to 140 characters each) and `reason` (rationale). Quotes must cover the entire source in order except intervening whitespace. Include `intent` and pair each `withdrawn` with a subsequent `corrected`. See [test cases](../../backend/tests/test_consultation_dataset.py).
- The second command writes only expert-approved training and validation examples as chat messages to a new folder. Each review line contains `id`, `lock` (full hash object), `reviewer` (2–32 ASCII letters, digits or hyphens starting with a letter), `status` (`expert-approved`), the reviewed `target` and `reason`. Exclude test cases and notes flagged by the name filter.
- The tool checks verbatim evidence, numeric token sets and some duplicates. Reviewer credentials, units, relationships between quantities, appropriate wording and paraphrase overlap require manual review. The three exported sentences are for offline experiments. The app expects a different response format with a topic label.

### Rechecking an expanded synthetic consultation set

The [audit tool](../../evals/consultation_audit.py) compares frozen synthetic cases with saved responses and prints aggregate results by split. Prepare local files and install Python and Node.js. The command does not train, export or call a model.

```sh
.venv/bin/python -m evals.consultation_audit .local/edition .local/prior.jsonl .local/addition.jsonl
```

- Add a matching `development.jsonl` to the three splits and `lock.json` above. Prior and additional JSONL files retain each original case plus `split`, `origin=synthetic`, `target_status=ai-proposed`, `spans` (tag, start and end), `status`, `raw` and `processed`. Both responses must be null for a name-filtered `blocked` case. For `ok`, the stored raw response must reproduce current postprocessing.
- In the edition folder, `annotations.jsonl` records `id`, primary verification `route` (personal, operations, authority, science), original candidate `target_issues`, postprocessing `processed_issues`, field names with general claims in `claims` (separate lists for raw, processed and target), and a separate literature `probe` (null or text and expected). See the [tests](../../backend/tests/test_consultation_audit.py) for codes and file layout.
- In `audit-lock.json`, set `prior`, `addition` and `annotations` to the SHA-256 hashes of the corresponding files. Put the four split hashes under `splits`. Use `knowledge` and `checker` for the knowledge data and literature module hashes. Preserve source notes, splits, families and the previous evaluation set. Use `--archive DIRECTORY` to verify archived materials too.
- Results depend on the recorded reviews. Mark one claim per field. An empty list means the reviewer found no general claim. Count synthetic probes separately from model citation support. Differences in sets of numbers and selected units are diagnostic. Roles, negations and corrections need separate review. A successful check grants no professional approval.

## Simulating members

Install the frontend dependencies and run these commands from the repository root.

```sh
npm --prefix frontend run simulate:members
MEMBER_INDEX=17 npm --prefix frontend run simulate:members
```

The first command checks 1,536 synthetic profiles over 24 weeks each. It crosses four goals, four lifts, three schedules, two effort scales (RPE and RIR), four initial doses and four response sequences. The second replays a single member (0–1535). Each run replaces `results.json` (settings and failures) and `decisions.csv` (verified weekly decisions) under `.cache/member-simulation/`. Each member stops at the first mismatch. Any mismatch fails the command.

The [scenarios](../../frontend/tests/simulation/cohort.ts) simulate feedback on one lift and professional selection of a proposal. Each finalized dose feeds the next observation. After a hold or a request for clarification, the reviewer rechecks recovery against the last performance without assuming a new session. Weekly decisions are correlated. This exercise does not establish automatic updates in the app or predict real responses.

## Reading a finalized PDF

Plans and consultation guides created with **PDF 파일 받기** (Download PDF) include structure tags for headings, paragraphs and tables. In viewers that support these tags, you can navigate by heading and find the date and session number in the same calendar cell. Each **회차 찾아보기** (Session index) row includes the date, exercises, estimated duration and page number. In a consultation guide, **언제** (When) and **어디서** (Where) each precede their corresponding details.

Table navigation and reading order vary by viewer. If dates and sessions are read separately, compare the session index with the session number and date at the top of the listed page. Printing the webpage directly from the browser does not use this PDF structure. The [PDF structure tests](../../frontend/tests/handout-structure.spec.ts) check the order encoded in the file. Speech output with VoiceOver and TalkBack and physical printouts still need separate checks.

## Compare manual and app workflows

Download the repository and open the [observer sheet](../../evals/workflow/index.html) in a browser. Keep the CSS and JS files alongside it. The sheet is in Korean and sends no records to a server. The [tests](../../frontend/tests/workflow-evaluation.spec.ts) use a simulated clock to check recording and calculations.

1. **Prepare.** Separate practice runs from observations of consenting professionals. Keep the device, app version, manual tool and practice time constant. Save different conditions separately and note the version and tools alongside the files. Assign consecutive numbers starting at 1. Omit names and real client data.
2. **Run two tasks.** Each person writes one two-week plan in a blank document and another in the app. Cases A and B differ in age and dates with matching time limits, equipment and goals. The starting tool and case rotate over four participants. Do not copy the first result into the second task.
3. **Time the work.** Start when the case appears. Mark the first draft when all four sessions are present, immediately after generation in the app. Keep the clock running through review and opening the client PDF. Retain interruptions and 20-minute timeouts.
4. **Score the PDF.** Check dates, time limits, equipment, exercise order, dose, intensity, rest and adjustment rules. Flag omissions. After the first draft, changing a walk’s duration and intensity in one session counts twice. Editing the same duration twice counts once. Count each addition, deletion or substitution once without recounting its fields. Include changes made through alternatives.
5. **Keep the records.** Download JSON, check the saved file, then confirm the save before closing the tab. Load files of the same mode with distinct participant numbers together. To resume after one task, select the same number. Each export includes previous records.

Read completions alongside attempts and the number of completed app plans with zero edits. For participants who completed both tasks, the sheet reports median paired differences in seconds and edits (manual minus app). Positive values indicate a reduction with the app. Consider sample size, order effects and observer judgment. Zero edits alone cannot establish appropriateness or client comprehension.

## Compare tasks and outcomes by role

Open the Korean [role sheets](../../evals/workflow/roles.html) with `roles.js` and `style.css` in the same directory. These sheets cover single visits and period plans separately from the original two-week timer. The JSON formats are incompatible.

Prepare two synthetic cases A and B, the original and corrected inputs, and the member handouts separately. Practice is the default. Only select observed participation after checking consent and data handling arrangements. Use a separate window per role and response. Select **배정 확인 후 기록 시작** to lock the sequence number, mode and assignment before entering answers. Assign a random six-character code of uppercase letters and digits to each output and keep separate sequence numbers (1–999) per role. Exclude names and real member data.

- On the [observer sheet](../../evals/workflow/roles.html?role=observer), enter the writer’s number and task order. Methods and cases are counterbalanced over four numbers. Repeat the same number with a different case and method for the second task. Use a separate timer to record cumulative seconds from case disclosure to first draft, review and approval, and handout check or interruption. Include waits in elapsed time. At 20 minutes record a timeout. Distinguish unobserved values from zero.
- Give [readers](../../evals/workflow/roles.html?role=reader) only the handout. Have them put it aside and lock their recall before reopening it and answering the follow-up questions.
- Give [independent reviewers](../../evals/workflow/roles.html?role=expert) only the original inputs, corrections and handout content. The facilitator must conceal the method, timing and other responses. Have two reviewers submit separately. Retain both records and document reasons for resolving disagreements separately.

Downloading locks the response. Retry the same file if needed and verify its contents before closing the record. Files are unencrypted. A stop-only download excludes unfinished reader and reviewer answers. There is no server, automatic save or automatic aggregation. Check for duplicate mode, role, output code and number combinations. Retain incomplete attempts. Compare times only for writers who completed both methods. The [examples](../../frontend/tests/role-evaluation.spec.ts) test the recording process.

## Software regression tests

[GitHub Actions](../../.github/workflows/ci.yml) installs dependencies with Python 3.12 and Node.js 24 on pushes and pull requests targeting `main`, then runs pytest, type checks, the production build and the full Playwright suite. On Ubuntu, Chromium runs the full suite while Firefox and WebKit run the compatibility tests below in parallel. All three simulate viewport sizes. Physical mobile devices and macOS Vision OCR are outside this check.

After [installing both the web app and optional API dependencies](getting-started.md), run these commands from the repository root. Browser tests use the **built app**. Rebuild after frontend changes.

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

To use an installed Chrome browser, replace the last two commands with the following, specifying the actual executable path.

```sh
AUDITOR_CHROME_PATH="/path/to/chrome" npm --prefix frontend run test:e2e
```

The [Playwright configuration](../../frontend/playwright.config.ts) starts a separate API on port 8014 and web server on port 5204. If a port is busy, set `STUDIO_TEST_API_PORT` and `STUDIO_TEST_WEB_PORT` when running the tests.

After building, run the optional [browser compatibility tests](../../frontend/playwright.compat.config.ts) to check plan and [single visit](../../frontend/tests/visit-browser.spec.ts) finalization, PDF downloads, encrypted saves and restores, and recovery from lock errors in Chromium, Firefox and WebKit. The tests simulate touch at 390 and 820px and use a mouse at 1320px. Firefox uses a resized viewport and touch input without mobile mode.

```sh
npm --prefix frontend exec -- playwright install chromium firefox webkit
npm --prefix frontend run test:compat
```

This suite uses the web preview server without an API. Override the default port of 5205 with `STUDIO_COMPAT_PORT`. Each run replaces synthetic screenshots and PDFs in `.cache/compat/`.

| Area | Example checks |
|---|---|
| [Backend](../../backend/tests/) | Server health, body composition candidates, input errors and rejection of remote requests |
| [Period plans](../../frontend/tests/studio-mobile.spec.ts) | Panel changes, simulated rotation, edits, alternatives, review, and finalization for new and imported plans at 360, 390, 768, and 1024px |
| [Keyboard navigation](../../frontend/tests/keyboard-navigation.spec.ts) | Moving between plans and consultations, reaching review and restoring focus after cancellation at 390, 820 and 1320px. Screen reader testing is still pending. |
| [Touch simulation](../../frontend/tests/plan-touch.spec.ts) | Taps at 390 and 820px, clicks at 1320px, simulated rotation, resolving a time limit conflict, review, finalization, PDF page counts and reopening saved work |
| [Single visits](../../frontend/tests/visit-workflow.spec.ts) | Selecting some actions and holding others, finalizing guides, and recording delivery at 390, 768, and 1360px |
| [Planning model](../../frontend/tests/studio-model.spec.ts) | Invalidating a review after member or plan changes, aggregating days, weeks, months, and periods |
| [Planning modules](../../frontend/tests/plan-modules.spec.ts) | Runtime dependency cycles, revisions and amounts through generation, shortening, review and finalization of a two-week plan |

Viewport tests leave real iOS and Android touch input, keyboards, cameras, lock and resume, printing, and PDF delivery unverified. [Automatic body composition reading](body-input.md) requires a local Mac.

## Simulating restrictions and rehabilitation

Run `npm --prefix frontend run simulate:health` from the repository root. The [synthetic scenarios](../../frontend/tests/health/scenario.ts) cross five goals, six movements, three schedules, three durations and four doses for 1,080 profiles. They check generation, review and finalization when confirmed orders become unverified, conflicting or prohibited. After a stage and dose change, they check that old reviews and shorter aerobic alternatives cannot be reused and that the new order and earlier snapshot remain distinct.

Each run replaces `results.json` (settings, counts and failures) and `decisions.csv` (expected and actual permission per step) in `.cache/health-simulation/`. Profile IDs start at P0 in generation order. Missed restrictions and excessive blocks are counted separately. A mismatch or execution error fails the run. Decisions within a case are correlated. Synthetic orders are for software checks only and cannot establish clinical validity or guide prescriptions.

[Note cases with N IDs](../../frontend/tests/health/notes.ts) check walking and cycling separately across five fields. For example, “걷기 허가를 기다리는 중” (awaiting permission to walk) puts walking on hold. “걷기는 허용되고 자전거는 금지” (walking allowed, cycling prohibited) blocks cycling. Each other activity must satisfy its own requirements. Compare the original text with current orders because phrasing outside the supported patterns can be missed.

[Architecture](technical-architecture.md)
