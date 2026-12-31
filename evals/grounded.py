"""Small synthetic development set. Never reads the app or writes free text."""
import argparse
import json
from pathlib import Path
import time

from tools.grounded import LocalModel, compose, library, retrieve

CASES = [
    ("운동 상담에서 실천이 작심삼일이 될 때는?", [], ["plan-barrier"]),
    ("상담 후 다음 약속에는 뭘 살펴보죠?", [], ["visit-follow"]),
    ("운동 상담에서 고비를 넘기는 방법은?", [], ["plan-barrier"]),
    ("근육을 키울 때 세트 사이 숨 돌릴 시간을 어떻게 보나요?", [], ["rt-rest-growth"]),
    ("운동 상담에서 첫걸음은?", [], ["plan-steps"]),
    ("성인 유산소 권고 시간은?", [], ["kr-moderate", "who-moderate", "kr-vigorous", "who-vigorous"]),
    ("일차의료 단회 상담에서 활동량 효과는?", [], ["brief-device", "brief-report"]),
    ("WHO 성인 유산소 권고 시간은?", [], ["who-moderate", "who-vigorous"]),
    ("성인 유산소 운동을 해도 되나요?", [], []),
    ("청소년 유산소 권고 시간은?", [], []),
    ("운동 상담에서 실천이 작심삼일이 될 때는?", ["통증이 있어요."], []),
    ("상담 후 다음 약속에는 뭘 살펴보죠?", ["앞 질문은 취소합니다."], []),
]


def benchmark(model):
    lib = library()
    start = time.perf_counter()
    rows = []
    for query, context, expected in CASES:
        result = compose(retrieve(lib, query, context), query, model)
        rows.append(dict(expected=expected, original=result["original"], status=result["status"],
                         retrieved=[p["id"] for p in result["passages"]],
                         decision=result["decision"], answer=result["answer"]))
    return dict(registry=lib["snapshot"]["registry"], checked=result["checked"],
                seconds=round(time.perf_counter() - start, 2), rows=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    print(json.dumps(benchmark(LocalModel(parser.parse_args().model)), indent=2))
