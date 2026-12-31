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
