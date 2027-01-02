"""Replay synthetic schedule changes against manually specified labels and exact quotes."""
import argparse
import hashlib
import json
from http.client import HTTPException
from time import perf_counter
from unittest.mock import patch

from backend.app import adjust
from backend.app.intent_api import DIGEST, MODEL, chat

BOTH = [("bothDays", "둘 다"), ("replace", "12분"), ("bothMoves", "두 동작 다 남겨 주세요")]
CASES = [
    ("월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요.",
     [("days", "월·금"), ("retract", "20분은 취소하고"), *BOTH]),
    ("아까 20분은 잘못 말했어요. 월·금 둘 다 12분이고 두 동작 다 남겨 주세요.",
     [("retract", "아까 20분은 잘못 말했어요"), ("days", "월·금"), *BOTH]),
    ("목요일만 준비부터 마무리까지 딱 10분이에요.", [("days", "목요일"), ("replace", "10분")]),
    ("월요일 12분 의자만 남겨 주세요", [("days", "월요일"), ("replace", "12분"), ("chair", "의자만 남겨 주세요")]),
    ("금요일 12분 벽만 남겨 주세요", [("days", "금요일"), ("replace", "12분"), ("wall", "벽만 남겨 주세요")]),
]


def trial(index, model):
    text, expected = CASES[index]
    data = adjust.Change(identity=dict(sheet="a"*32, request="b"*32, revision=1,
                                       utterance="c"*32, version="adjust-1"), text=text)
    row = dict(case=index+1, model=model, ok=False)

    def measured(*args):
        response = chat(*args)
        for name, key in (("prompt", "prompt_eval_count"), ("generated", "eval_count")):
            count = response.get(key)
            if type(count) is int and count >= 0:
                row[name] = count
        return response

    with patch.object(adjust, "chat", measured):
        start = perf_counter()
        try:
            spans = adjust.analyze(data).spans if model else adjust.extract(text)
            row["ok"] = [(span.kind, span.quote) for span in spans] == expected
        except (OSError, HTTPException, ValueError, KeyError, TypeError, RecursionError) as error:
            row["error"] = type(error).__name__
        row["ms"] = round((perf_counter()-start)*1000, 3)
    return row


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="store_true", help="Also use the pinned local Ollama instance on 11448")
    model = parser.parse_args().model
    if model:
        print(json.dumps(dict(model=MODEL, digest=DIGEST, options=adjust.OPTIONS,
                              prompt_sha256=hashlib.sha256(adjust.PROMPT.encode()).hexdigest())))
    cases = list(range(len(CASES)))
    failed = False
    for repeat, order in enumerate([cases, cases[::-1], cases[2:]+cases[:2]], 1):
        for index in order:
            for enabled in ([False, True] if model else [False]):
                row = trial(index, enabled)
                print(json.dumps(dict(repeat=repeat, **row)), flush=True)
                failed |= not row["ok"]
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
