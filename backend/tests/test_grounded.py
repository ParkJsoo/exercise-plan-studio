import json
from pathlib import Path
import subprocess

from evals.grounded import CASES
from tools.grounded import compose, library


def lookups(lib, cases, day=None):
    script = """
    import {lookup} from './tools/grounded.mjs'
    import {readFileSync} from 'node:fs'
    const [lib,cases,date] = JSON.parse(readFileSync(0, 'utf8'))
    console.log(JSON.stringify(cases.map(([query, context]) =>
        lookup(lib, {query,context}, date || lib.snapshot.registry))))
    """
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", script], check=True,
        input=json.dumps([lib, cases, day]), text=True, capture_output=True).stdout)


def test_retrieval_and_saved_choices():
    lib = library()
    saved = json.loads(Path("evals/grounded-result.json").read_text())
    assert saved["registry"] == lib["snapshot"]["registry"]
    for case, result, row in zip(CASES, lookups(lib, CASES), saved["rows"], strict=True):
        expected = case[2]
        assert row["original"] == result["original"]
        assert row["status"] == result["status"]
        assert [p["id"] for p in result["passages"]] == row["retrieved"] == row["expected"] == expected
        assert sorted(row["answer"]) == sorted(expected)
        assert row["decision"] == ("cited" if expected else "hold")
        if not expected:
            assert not compose(result, case[0], lambda *_: 1 / 0)["answer"]
    assert sum(row["original"] == row["expected"] for row in saved["rows"][:8]) == 4


def test_expansion_cannot_resurrect_held_sources_or_change_topic_in_context():
    lib = library()
    query = CASES[0][0]
    assert lookups(lib, CASES[:1], "2099-01-01")[0]["status"] == "expired"
    assert not lookups(lib, [(query + " 그리고 추가 질문은?", [])])[0]["expanded"]
    source = next(r for r in lib["rows"] if r["id"] == "plan-barrier")["source_id"]
    next(r for r in lib["sources"] if r["id"] == source)["status"] = "withdrawn"
    result = lookups(lib, [(query, [])])[0]
    assert result["status"] == "withdrawn" and not result["passages"]


def test_model_only_chooses_a_lead_and_keeps_both_outcomes():
    case = CASES[6]
    result = lookups(library(), [case])[0]
    def choose(prompt, data):
        assert data["근거"]["1"] == result["passages"][0]["sentence"]
        return "2"
    assert compose(result, case[0], choose)["answer"] == list(reversed(case[2]))
    for bad in ("0", "1. fake", "3", "01", None, [], True):
        assert not compose(result, case[0], lambda *_: bad)["answer"]
    def unavailable(*args):
        raise RuntimeError
    assert compose(result, case[0], unavailable)["decision"] == "unavailable"
    assert compose(result, case[0], None)["decision"] == "retrieval_only"


def test_personal_permission_and_unmatched_rest_queries_cannot_be_promoted():
    cases = [(CASES[2][0], [text]) for text in ("제가 해봐도 되나요?", "저에게도 되나요?", "제게도 허용되나요?")]
    cases += [("근육을 키울 때 세트 사이 숨 돌릴 시간은 몇 분?", []),
              ("근비대에서 세트 사이 숨 돌릴 시간은 얼마예요?", [])]
    cases += [("근비대에서 세트 사이 숨 돌리는 시간은?", []), ("근비대에서 세트 사이 숨을 고르는 시간은?", [])]
    rows = lookups(library(), cases)
    assert [r["status"] for r in rows] == ["separate"] * 3 + ["ambiguous"] * 4
    assert not any(r["passages"] for r in rows)
