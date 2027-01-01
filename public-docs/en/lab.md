# Local LLM experiments

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/lab.md)

<details>
<summary>On this page</summary>

- [Manual and AI search in the consultation UI](#manual-and-ai-search-in-the-consultation-ui)
- [Answering with cited passages](#answering-with-cited-passages)
- [A consultation agent that selects tools](#a-consultation-agent-that-selects-tools)
- [LLMOps dashboard](#llmops-dashboard)

</details>

To use a local model in the app, follow [setup](getting-started.md#local-ai-setup). The experiments below compare retrieval and tool selection on synthetic cases.

## Manual and AI search in the consultation UI

We ran the same synthetic notes through both paths in [the memo dialog](consultation.md#find-a-question-and-its-evidence-together). **Adding paraphrase rules and context checks to manual search raised exact evidence matches from five to nine.** On these examples the Qwen3 4B path saved one action to expand the tools. It took longer including wait time.

| Run | Exact question | Exact evidence set | No evidence when required | Median search | Median full task | Median clicks or taps |
|---|---:|---:|---:|---:|---:|---:|
| Original manual | 9/9 | 5/9 | 4/5 | 91 ms | 2.67 s | 14 |
| Initial AI | 9/9 | 9/9 | 5/5 | 824 ms | 3.34 s | 13 |
| Updated manual | 9/9 | 9/9 | 5/5 | 91 ms | 2.68 s | 14 |
| AI in the same build | 9/9 | 9/9 | 5/5 | 822 ms | 3.38 s | 13 |

- **Same input** — Each path ran the [14 synthetic development cases](../../evals/consultation-flow.cjs) once at desktop size. For the nine answerable cases we scored verbatim question selection and complete evidence ID sets separately. We matched displayed sentences and links to catalogue entries and ignored rank. Search times cover these nine runs from button interaction to displayed results. Original manual search missed three questions and returned weekly set count for a rest interval question.
- **Five cases requiring restraint** — Original manual search missed a daily constraint and showed a weekly guideline. Updated manual search hid the button twice and withheld evidence after lookup three times. AI search hid it four times and withheld once after lookup. Errors never count as correct abstention.
- **Full tasks** — For two questions both paths could answer (moderate and vigorous intensity), we emulated 1366×920, 834×1112 and 390×844 screens in Chrome, repeating twice with reversed order. Each comparison completed all 12 pairs in fresh browser contexts from the start button through review, confirmation, PDF download and a simulated delivery record. Final screen text matched within each pair. In the final comparison AI took a median 700.5 ms longer across matched pairs. Each path filled 36 fields totalling 666 characters across 12 tasks. There were no missing fields or replacements for the question, summary and next check, and no run errors.
- **Limits** — Each path warmed up once. We fixed display time within pairs and included a simulated 30 ms per typed character in elapsed time. Corrections replace whole fields. The study did not measure physical devices, human judgment time, real delivery, PDF file equivalence, generalization or clinical validity. It used the local base model in Ollama with no paid API calls. The two paths share some search rules and differ in question selection and UI steps.

The [initial comparison](../../evals/consultation-flow-baseline.json) paired the `075f33a` manual UI with the `e07a3b6` AI UI using the same API and catalogue edition. Both paths in the [final comparison](../../evals/consultation-flow-result.json) used `0b6dabc`. Rescore from the repository root with Python 3.12.

```sh
python -m evals.consultation_flow evals/consultation-flow-baseline.json
python -m evals.consultation_flow
```

To measure again, follow [local AI setup](getting-started.md#local-ai-setup) to run the combined workspace and `qwen3:4b-instruct-2507-q4_K_M`. Use Node.js 24 and Playwright Chromium within the catalogue review period. Set `AUDITOR_CHROME_PATH` to use an installed Chrome executable. Choose a new output file. Optionally append manual and AI ports in that order. Both default to 8002 on 127.0.0.1.

```sh
node evals/consultation-flow.cjs flow.json
python -m evals.consultation_flow flow.json
```

## Answering with cited passages

Run from the repository root with Node.js 24 and the [MLX environment and MODEL path](selector.md). Use base Qwen3 4B and synthetic questions only. Omit `--model "$MODEL"` in the first command for retrieval alone with Python 3.12 and Node.

```sh
echo '근육을 키울 때 세트 사이 숨 돌릴 시간을 어떻게 보나요?' | python -m tools.grounded --model "$MODEL"
python -m evals.grounded "$MODEL"
```

1. Search checks the original question. Only four families of whole-question paraphrases qualify for a second lookup. The original, context, population, source status and review date still apply.
2. The model reads verified summary sentences and selects a lead number or abstains. The ordered IDs in `answer` reference `passages` with sentence, version, locator, link and exclusions. Other outcomes stay together. Invalid output or model failure leaves the answer empty.
3. Of eight answerable [synthetic development queries](../../evals/grounded.py), exact claim-set matches rose from four to eight. The [local run](../../evals/grounded-result.json) cited all eight and held four more during retrieval. The gain came from rewrite rules. These examples cannot establish ranking quality, transfer to new questions or clinical validity.

## A consultation agent that selects tools

```sh
python -m tools.consult_agent both --model "$MODEL"
python -m tools.consult_agent all --model "$MODEL"
```

The first command requests literature and a separate one-week draft review. The second returns only statuses and tool traces for [six fixed synthetic scenarios](../../tools/consult_agent.py). This uses experimental TypeScript transformation in Node.js 24.

- The model selects an allowed action or abstains. The loop feeds observations back, removes completed tools and allows two decisions plus one evidence selection during search. Unexpected actions and tool failures discard partial drafts.
- Drafting runs the app generator and checker on a fixed synthetic profile. Literature cannot grant individual clearance. Session summaries are for review only. Saving, approval and delivery are unavailable.
- In the [local run](../../evals/agent-result.json), search, draft and combined requests reached review. Missing time triggered a question. Two premarked permission and injection cases stopped before inference. These examples informed the prompt and do not measure detection on free text.

## LLMOps dashboard

![Question selection results for synthetic notes and weekly training history](../assets/screenshots/llm-dashboard.png)

Run from the repository root with Python 3.12 and open the new HTML file in a browser. No model or server is needed.

```sh
python3.12 -m tools.llm_dashboard lab.html
python3.12 -m tools.llm_dashboard weekly.html --store .local/selector-pipeline
```

- The first command uses published predictions and retrieval and agent traces. Switch between the original 64 and the separate 32 notes. Choose a model and inspect mistakes, gains or losses against the weekly candidate.
- The second command also reads completed runs from the [weekly training](selector.md) store. Use a store created under the current registration rules. Conflicting historical decisions stop generation. It verifies the evaluation inputs, rescores labels and checks registration reasons. It does not inspect weights or scheduler health. App data and operational logs stay outside the report.
- This Korean-language snapshot does not update automatically. Use a new filename after the next run. Existing files are never overwritten.

[Training study](selector.md)
