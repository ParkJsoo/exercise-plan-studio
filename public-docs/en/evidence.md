# Finding evidence for fat mass and percentage

[English guides](index.md) · [한국어](../ko/evidence.md) · [Synthetic report](../media/sample.png) · [Video walkthrough](../media/demo.mp4)

**Why does one field say 18.0 kg and the other 25.0%?** Choose the question or enter it in Korean. The app uses readings you checked against the report. A local model suggests the intent and, on request, selects relevant statements. Code checks calculations and citations.

## Try the example

1. Follow the [setup instructions](getting-started.md) for the web app and Python. The fixed explanation works with just the web app. To enable both optional features, prepare the pinned Qwen3 model on port 11448 and run these commands from the repository root.

   ```sh
   npm --prefix frontend run build
   STUDIO_LOCAL_INTENT=1 STUDIO_LOCAL_EVIDENCE=1 AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
   ```

2. Practice the checks in [the app](http://127.0.0.1:8002/) using the synthetic PNG above. Verify 2026-12-28, height 170 cm, weight 72.0 kg, skeletal muscle mass 28.0 kg, fat mass 18.0 kg and body fat 25.0%. The 65.0 kg and 73.0 kg values are a target and an earlier reading. On a Mac, try the reader. If it fails, enter values manually from the original.
3. Under **문장으로 질문하기**, analyze “지방이 18인데 옆에는 왜 25예요? 허벅지를 키우고 싶고 월·금엔 집에서 20분 돼요.” Review all five spans. For the default path, select thigh muscle growth, Monday and Friday, home and 20 minutes, then the question about fat mass and percentage.
4. Check `18.0 ÷ 72.0 × 100 = 25.0%` in the fixed explanation. Select **로컬 근거 검색**, then expand the two statements and **검색 순위와 채택 이유**. The definition of percentage (C5) ranks first and fat mass (C1) second. The explanation starts with mass. The muscle mass definition (C2) is excluded.
5. Under **결과지 입력 수정**, enter 24.0%. The calculation and citations disappear. Skeletal muscle remains confirmed. Restore 25.0%, recheck the three fields and search again. The muscle question distinguishes an example of strength testing from the app’s restriction on inferring loads. The visceral fat question covers terminology only.
6. Under **다른 질문 보기 → 검색 자료의 한계 확인하기**, try converting visceral fat level to kg. All three hits are excluded. The swimming question returns no hits. Neither should display a citation. Select **마치고 입력 지우기** to finish.

![Simulated phone view excluding three hits for an unsupported conversion](../media/withheld.png)

The video uses automated Chrome interactions with a synthetic report, the Mac reader and a real local model. The final connection failure is simulated. The retry uses the real model. Mobile layouts and touch are simulated.

## Check retrieval and citations separately

- [Catalog](../../shared/claims.json) edition 2027-01-02.3 contains six original summaries and links. Audience, rights limits and internal review status apply to every entry. Each statement has a source edition, section, scope, exclusions and support role. Source documents are not redistributed.
- The [retriever](../../backend/app/evidence.py) checks the edition and SHA-256 digest before indexing summaries and scopes. It splits predefined query concepts into character pairs and returns up to three BM25 hits. Personal input never enters the index or search query. External source changes require [manual review and reindexing](getting-started.md).
- The [model adapter](../../backend/app/evidence_api.py) supplies a fixed question and summaries as data. It accepts only claim IDs, a field group and a calculation reference. The server checks both required roles and all references. Two claims for one role block the answer. Support is mapped during review. The system cannot judge arbitrary prose.
- The [browser](../../frontend/src/studio/evidence.ts) checks the sheet, revision, request, catalog edition, digest, measurement date, displayed readings, units, formula, statements and citation locations. [Backend tests](../../backend/tests/test_evidence.py) and [browser tests](../../frontend/tests/evidence.spec.ts) simulate conflicts, altered citations, failed cancellation and out-of-order replies. [Run the tests](validation.md)

## Compare the model on identical questions

Run the [comparison tool](../../tools/compare_evidence.py) from the repository root. The first command only evaluates retrieval. The second sends 45 requests to the local model. Avoid concurrent requests from the app.

```sh
.venv/bin/python -m tools.compare_evidence
.venv/bin/python -m tools.compare_evidence --model
```

On 2027-01-02, word tokens retrieved both required claims in the top three for 0/3 answerable development questions. Character pairs achieved 3/3. Mean reciprocal ranks of the first relevant claim were 0.67 and 1.00 respectively. Two other questions were outside scope.

The same Qwen3 4B Instruct 2507 Q4_K_M received no documents, retrieved summaries or preselected reference summaries in rotating order. Temperature was 0, seed 42, context 4096 and output limit 160. Counts include three repetitions. The prompt names the question types and gives examples of when to abstain.

| Model context | Exact selections | Verified answers | Correct holds | Supported / displayed links | Present / required links | Median / P90 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| None | 6/15 | 0/9 | 6/6 | N/A | 0/18 | 490 / 504 |
| Retrieved | 15/15 | 9/9 | 6/6 | 18/18 | 18/18 | 1,153 / 1,219 |
| Preselected | 15/15 | 9/9 | 6/6 | 18/18 | 18/18 | 1,037 / 1,188 |

Exact selection scores the proposed IDs, field group and formula before validation. Verified answers require the expected statements, readings and calculation. The validator cannot approve a citation without documents. The experiment does not measure general knowledge or free-form answers. Timing covers input preparation through verification. The tool sends even out-of-scope questions to the model. The app skips those calls.

## Cost of the complete task

We ran each path three times in alternating order in Chrome 159 with one synthetic report. The table shows automated medians. Question time starts after report confirmation and includes interests and the explanation. The complete task includes entry, consent, file selection, Mac Vision, review, question, source inspection, entering 24.0%, restoring 25.0%, the visceral fat question, opening emergency guidance and exiting. Clicks exclude one file selection and two dropdown selections on the direct path.

| Path | Question (ms) | Complete (ms) | Clicks | Field entries / characters |
|---|---:|---:|---:|---:|
| Direct and fixed | 164 | 2,162 | 32 | 2 / 8 |
| Sentence and no context | 3,189 | 7,040 | 35 | 4 / 75 |
| Sentence and retrieved context | 3,229 | 7,104 | 35 | 4 / 75 |
| Sentence and preselected context | 3,199 | 7,054 | 35 | 4 / 75 |

Sentence paths also used a correction utterance before manual editing. No-context and preselected conditions changed only the model’s document input on a test server. They are unavailable as app settings. All three no-context runs returned to the fixed explanation. Retrieved and preselected paths tied on answer quality. Direct selection was faster and remains the default. Paid calls were zero. Power consumption and human reading and typing time were unmeasured.

The fixed questions were used during development. A separate check with six previously unseen inputs (dates and applicable readings) matched expected decisions, formulas and citations. New topics, physical reports and mobile devices, participant testing and external professional review remain unevaluated. These results establish neither clinical accuracy nor benefit to users.
