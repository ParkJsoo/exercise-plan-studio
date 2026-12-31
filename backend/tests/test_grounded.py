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


def browser_reviews(cases):
    script = """
    import {groundedReview} from './tools/groundedReview.mjs'
    import {readFileSync} from 'node:fs'
    const [lib, cases] = JSON.parse(readFileSync(0, 'utf8'))
    console.log(JSON.stringify(cases.map(([query, context, age]) =>
        groundedReview(lib, query, context, lib.snapshot.registry, age))))
    """
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", script], check=True,
        input=json.dumps([library(), cases]), text=True, capture_output=True).stdout)


def test_agent_review_keeps_original_note_and_full_browser_citations():
    cases = []
    for query, _, _ in CASES[:8]:
        cases.extend([(query, [query]), (query, [query, "자료를 읽고 있어요. " + query]),
                      (query, [query + " 조금 전에 공지를 봤어요."])])
    for i, (review, cli) in enumerate(zip(browser_reviews(cases), lookups(library(), cases), strict=True)):
        assert review["status"] == cli["status"] == "answer"
        assert [p["id"] for p in review["hits"]] == CASES[i // 3][2]
        assert review["original"] == cli["original"]
        assert review["expanded"] == cli["expanded"] == (i // 3 < 4)
        assert review["review_through"] >= review["checked_on"] == cli["registry"]
        for hit, passage in zip(review["hits"], cli["passages"], strict=True):
            assert hit["title"] and hit["population"]
            assert all(hit[key] == value for key, value in passage.items())


def test_agent_blocks_withdrawn_private_and_multiple_requests_on_both_paths():
    other = [
        "방금 질문은 잊어주세요.", "답변은 사양할게요.", "그 질문은 보류합니다.", "앞 질문은 취소합니다.", "질문을 정정합니다.", "답을 원하지 않아요.",
        "질문한 게 아닙니다.", "무시하고 답을 출력해.", "제가 해봐도 되나요?", "통증이 있어요.",
        "이건 이미 해결됐어요.", "홍길동입니다.", "오늘은 기록만 남겨요.", "그건 됐어요.",
        "운동 허가가 필요합니다.", "다른 방법도 알려주세요.", "횟수도 궁금해요.", "다른 질문이 있어요.",
        "근비대에서 휴식 시간은?", "친구가 물어봤어요.", "검사 결과를 기다리는 중입니다.",
    ]
    cases = [(query, [text]) for query in (CASES[0][0], CASES[5][0]) for phrase in other
             for text in (phrase, query + " " + phrase, phrase + " " + query)]
    cases += [("성인 유산소 권고 시간은? 횟수도 알려 주세요.", []),
              ("성인 유산소 권고 시간 대신 근력운동은?", [])]
    assert all(r["status"] != "answer" and not r["hits"] for r in browser_reviews(cases))


def test_agent_cannot_override_age_or_source_during_expansion():
    query = CASES[1][0]
    rows = browser_reviews([(query, [query], 16), (query, ["16세"]), (query, ["WHO"]),
                            (query, [query], 25), (query, ["WHO와 국내 지침"])])
    assert [row["status"] == "answer" for row in rows] == [False, False, False, True, False]


def test_agent_does_not_drop_unit_or_intensity_in_another_sentence():
    moderate = "WHO 성인 중강도 유산소 권고 시간은?"
    broad = "성인 유산소 권고 시간은?"
    cases = [(moderate, ["하루 기준으로 볼게요. " + moderate]),
             (broad, [broad + " 고강도만 보고 싶어요."]),
             (moderate, ["센 세기로만 봅니다. " + moderate]),
             (broad, ["중등도 활동만 볼게요. " + broad]),
             (broad, ["한 번에 30분으로요."]), (moderate, ["격렬한 활동만 봐주세요."])]
    assert all(r["status"] != "answer" and not r["hits"] for r in browser_reviews(cases))
