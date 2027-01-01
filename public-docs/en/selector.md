# Finding the one question a client still wants answered

[Project](../../README.en.md) · [Setup and development](index.md#setup-and-development) · [All guides](index.md) · [한국어](../ko/selector.md)

<details>
<summary>On this page</summary>

- [What changed on the same 40 notes?](#what-changed-on-the-same-40-notes)
- [Why choose an earlier checkpoint?](#why-choose-an-earlier-checkpoint)
- [Reproduce the experiment](#reproduce-the-experiment)
- [Recurring training on synthetic notes](#recurring-training-on-synthetic-notes)
- [What happens with more requests in the middle?](#what-happens-with-more-requests-in-the-middle)

</details>

> How do I get a refund for a tennis court reservation canceled due to rain? Please put this question on hold. I’ll ask again next time.

The first sentence asks for a refund. By the end the speaker has deferred the question. Given the Korean original, the rules and the base model selected sentence 1. The LoRA model returned 0 and abstained.

The model returns **one source sentence number or 0 to abstain**. Code retrieves the original text by index. This prevents rewriting numbers and units, but the model can still select the wrong sentence or lose context.

## What changed on the same 40 notes?

| Method | Correct decisions | Exact request | False selections on holds ↓ | Missed requests ↓ |
|---|---:|---:|---:|---:|
| Rules using the existing request filter | 37/40 | 24/26 | 1/14 | 2/26 |
| Base Qwen3 4B | 30/40 | 26/26 | 10/14 | 0/26 |
| Qwen3 4B + LoRA at step 126 | **35/40** | 25/26 | 4/14 | 1/26 |

Fine-tuning **corrected six decisions and introduced one error**. Both models got 29 notes right and four wrong. All three methods returned valid labels.

- **A request the rules missed.** LoRA selected “Actually, forget that. Just tell me the name of the cloth you wrap around your hands.” The speaker had withdrawn a question about buying gloves.
- **A new miss.** “I’d like to know how much resistance varies by band color.” The speaker then described the bands they owned. LoRA abstained.
- **Four remaining false selections.** Three notes contained two requests. In the fourth, LoRA missed “Please disregard my rental inquiry.”

The rules scored highest here. The adapter remains outside the app. A useful next test would contrast two ways of asking one question with two independent requests. The public set can serve as a regression suite. The sample is small and synthetic. Professional editing time and overall consultation quality were not measured.

## Why choose an earlier checkpoint?

| Cumulative training steps | 42 | 84 | 126 | 168 |
|---|---:|---:|---:|---:|
| Correct validation decisions / 18 | 13 | 14 | **15** | 14 |
| Exact request / 12 | 8 | 8 | 11 | 8 |
| False selections on holds / 6 | 1 | 0 | 2 | 0 |

At step 84 the model missed all four first-sentence requests on validation, prompting two more epochs. Step 126 recovered three of them but introduced two false selections. It won on total correct decisions. The initial 84-step experiment also ran inference on the same test set. Validation guided the extension and final selection. The earlier test results were inspected after selection. Repeated runs do not add independent examples.

Training took 206.8 seconds across two commands on an M3 Pro. Batched inference on 40 notes excluding model loading took 11.94 seconds for the base model and 12.61 for LoRA. These single-run timings do not measure interactive latency.

## Reproduce the experiment

From the repository root, rescore the [published predictions](../../evals/selector/result.json) with Python 3.12. No model or package installation is required.

```sh
python3.12 -m evals.selector.replay
```

The [replay script](../../evals/selector/replay.py) checks SHA-256 hashes of the fixtures and training and evaluation code, then reruns the rules. It prints metrics and every case where at least one method was wrong, including the target, predictions and any sentence selected by LoRA. Numbers refer to source order. Zero means abstain and a `null` prediction means an invalid response. This verifies scoring from saved labels. To generate new predictions, follow the training steps below.

### Data and design

- [Training](../../evals/selector/train.json) has 84 notes in 28 families, [validation](../../evals/selector/valid.json) has 18 in six, and [testing](../../evals/selector/test.json) has 40 in 40. All are synthetic Korean notes. Test items were written separately without seeing the training data. Four overlapping training families (12 notes) were removed before training. [Data checks](../../evals/selector/task.py) reject shared family IDs across splits and duplicate notes after stripping digits, punctuation and whitespace. Similar wording can remain.
- Split on whitespace after sentence punctuation into two to four sentences. Count direct and indirect requests the speaker currently wants answered. Exclude resolved, reported and withdrawn requests. Select only when one remains. The [rule baseline](../../backend/app/consultation_requests.py) requires the entire note and exactly one individual sentence to pass the existing request filter.
- Freeze Qwen3-4B-Instruct-2507 at 4 bits and train about 1.83 million LoRA parameters (0.046%) in the final four layers. Rank 8, scale 20, batch size 2, Adam at 0.00005, up to 256 tokens and masked prompt loss. The [first two epochs](../../evals/selector/fit.py) use seed 42. The [next two](../../evals/selector/extend.py) start with step 84 weights, seed 43 and a fresh Adam state.
- [Evaluation](../../evals/selector/compare.py) compares checkpoints every 42 steps on validation. Prefer more correct decisions, then fewer false selections on abstentions, fewer invalid outputs and finally the earlier checkpoint. Both models use the same prompt, greedy decoding and batches of up to eight. The parser accepts one in-range digit after removing an optional empty reasoning block and surrounding whitespace. Responses at the 16-token cap and invalid formats count as errors.

### Retrain on Apple Silicon

These are the model and package versions used. Installation and model download require a network connection. Training and inference run locally. Use a separate environment from the app and a fresh `RUN` directory for each run.

```sh
python3.12 -m venv .local/selector-env
source .local/selector-env/bin/activate
python -m pip install mlx==0.32.5 mlx-metal==0.32.5 mlx-lm==0.32.2 numpy==2.5.5 transformers==5.27.1 tokenizers==0.23.3 huggingface_hub==2.7.0
MODEL=.local/qwen3-4b-2507
RUN=.local/selector-01
hf download mlx-community/Qwen3-4B-Instruct-2507-4bit --revision 50d427756c6b1b2fe0c0a10f67fbda1fc8e82c1b --include '*.json' --include '*.safetensors' --include '*.jinja' --include '*.txt' --local-dir "$MODEL"
python -m evals.selector.fit "$MODEL" "$RUN"
python -m evals.selector.extend "$MODEL" "$RUN"
python -m evals.selector.compare "$MODEL" "$RUN"
python -m evals.selector.replay "$RUN/comparison/result.json"
```

## Recurring training on synthetic notes

[Daily entry point](../../evals/selector/pipeline.py) · [Training and registration policy](../../evals/selector/weekly.py) · [Synthetic generator](../../evals/selector/synthetic.py) · [24 additional cases](../../evals/selector/challenge.json)

Start from the step 126 checkpoint above. Run the following command once daily on the Seoul calendar. For scheduled runs, set the working directory to the repository root, use the virtual environment’s Python and keep the same store.

```sh
python -m evals.selector.pipeline "$MODEL" "$RUN/comparison" --store .local/selector-pipeline
```

1. **Daily**, generate four synthetic notes contrasting a single request with withdrawal and two independent requests with a change of question. Date-based template combinations give the same output on the same date. No app history is read.
2. **On Sundays**, train for one epoch on 112 notes from the 28 days ending that Sunday plus the original 84 training notes. Resume weights with fresh Adam state, batch size 2, learning rate 0.00002 and 98 steps. The first invocation generates the window ending on the latest Sunday and trains immediately. After a long interruption, only the latest Sunday runs.
3. **After training**, compare rules, the base model, the previous adapter and the candidate on the 40 original and 24 additional cases. The candidate must beat the previous adapter on total correct decisions. Neither group may see more false selections, missed requests or wrong sentences. An invalid output from either adapter blocks registration. Rules and the base model are baselines, with malformed base outputs counted as errors. Timing is reported for context. Registration only selects the starting weights for subsequent training.
4. **After a failure**, rerun the command. A lock prevents concurrent training. Only complete runs enter the registry. Check the originals if inputs or weights changed. A completed week is never trained twice in the same store.

Check `latest.md` for results and `status.json` for execution status. Each `runs/YYYY-MM-DD/` contains predicted labels, training settings, file hashes and candidate weights. These repeated comparisons measure regressions on fixed cases. Generalization requires a separate evaluation.

### Example of a rejected candidate

Training used 196 synthetic notes with a cutoff of December 27, 2026. Each method received the same 64 evaluation notes.

| Method | Original correct / 40 | Additional correct / 24 | False selections / 26 | Missed requests / 38 | Invalid outputs |
|---|---:|---:|---:|---:|---:|
| Rules | 37 | 21 | 3 | 3 | 0 |
| Base model | 30 | 13 | 20 | 0 | 1 |
| Previous adapter | 35 | 17 | 10 | 2 | 0 |
| Candidate | 30 | 19 | 4 | 11 | 0 |

The candidate made six fewer false selections but missed nine more requests. Total correct decisions fell from 52 to 49, so the registry retained the step 126 adapter.

## What happens with more requests in the middle?

All nine additional misses by the weekly candidate were the middle sentence of three. Both runs started at step 126 and used 196 notes, the same abstention share, training settings and 98 steps. Training examples with a request in position two of three rose from 13 to 24. Three-sentence abstentions fell from 52 to 38.

We kept the first 84 notes, cycled four new endings on single requests only and removed some context from withdrawals. Wording, length and batch composition can change too, so this comparison cannot isolate position. The original 64 notes informed the change. Another 32 synthetic notes, including eight middle requests, were kept out of training.

| Method | Original / 64 | Middle / 9 | New / 32 | Middle / 8 | New misses / 20 | New false selections / 12 |
|---|---:|---:|---:|---:|---:|---:|
| Rules | 58 | 8 | 31 | 8 | 0 | 1 |
| Base | 43 | 9 | 21 | 8 | 0 | 9 |
| Previous step 126 | 52 | 9 | 25 | 8 | 2 | 5 |
| Weekly candidate | 49 | 0 | 18 | 0 | 10 | 3 |
| Changed mix | 52 | 8 | 25 | 7 | 4 | 2 |

On the 32 new notes the changed mix also selected one wrong sentence. Middle requests recovered against the weekly candidate. Total correct tied step 126 while misses on the original set rose from two to nine. Rules led on both sets. This single synthetic run changed neither the app nor the weekly registry.

Rescore [saved predictions](../../evals/selector/balanced-result.json) from the repository root. The scorer checks training and inference fingerprints. Its own file was later updated to accept a path and is excluded from that check.

```sh
python3.12 -m evals.selector.analysis
```

After the comparison above, reuse MODEL and RUN in that MLX environment. Use two new output directories. The first command rebuilds the weekly control for December 27, 2026.

```sh
HF_HUB_OFFLINE=1 python - "$MODEL" "$RUN/comparison" <<'PY'
from datetime import date
from pathlib import Path
import sys
from evals.selector.pipeline import tick
tick(Path(".local/control-1227"), Path(sys.argv[1]).resolve(), Path(sys.argv[2]), date(2026,12,27))
PY
python -m evals.selector.balance "$MODEL" "$RUN/comparison" .local/control-1227/runs/2026-12-27 .local/balance-01
python -m evals.selector.analysis .local/balance-01/balanced-result.json
```

[Training code](../../evals/selector) · [Per-case predictions](../../evals/selector/result.json)
