"""Greedy, bounded generations from a local Qwen3 snapshot."""
import json
import os

from evals.selector.fit import WEIGHTS
from evals.selector.task import digest


class LocalModel:
    def __init__(self, directory):
        os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
        path = directory.resolve(strict=True)
        if digest(path / "model.safetensors") != WEIGHTS:
            raise ValueError("expected local Qwen3-4B-Instruct-2507-4bit")
        from mlx_lm import load
        self.model, self.tokenizer = load(str(path))

    def __call__(self, instruction, payload):
        from mlx_lm.generate import batch_generate
        from mlx_lm.sample_utils import make_sampler
        data = json.dumps(payload, ensure_ascii=False).replace("<", r"\u003c")
        prompt = self.tokenizer.apply_chat_template([
            {"role": "system", "content": instruction}, {"role": "user", "content": data},
        ], add_generation_prompt=True, return_dict=False)
        if len(prompt) > 4096:
            return ""
        cap = 32
        result = batch_generate(self.model, self.tokenizer, prompts=[prompt], max_tokens=cap,
                                sampler=make_sampler(temp=0), verbose=False, return_token_ids=True)
        if len(result.token_ids[0]) >= cap:
            return ""
        return result.texts[0].removeprefix("<think>\n\n</think>\n\n").strip()
