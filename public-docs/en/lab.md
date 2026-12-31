# Local LLM experiments

[Project](../../README.en.md) · [한국어](../ko/lab.md) · [Training study](selector.md)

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
