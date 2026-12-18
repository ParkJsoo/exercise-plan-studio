"""Development queries only. Never use an evaluation split as a source of examples."""
import json
import subprocess
import sys

import pytest

from tools import search_evidence as search


@pytest.fixture(scope="module")
def library():
    return search.check_answer.library()


def batch(library, requests):
    """Inject an explicit clock for regression tests, independent of the CI date."""
    script = """
    import {readFileSync} from 'node:fs'
    import {retrieve} from './tools/retrieval.mjs'
    const [lib, inputs] = JSON.parse(readFileSync(0, 'utf8'))
    const outputs = inputs.map(({request, day, changes, edits}) => {
      const state = structuredClone(lib)
      for (const [id, fields] of Object.entries(changes || {}))
        Object.assign(state.sources.find(r => r.id === id), fields)
      for (const [id, fields] of Object.entries(edits || {}))
        Object.assign(state.rows.find(r => r.id === id), fields)
      return retrieve(state, request, day || lib.snapshot.registry)
    })
    console.log(JSON.stringify(outputs))
    """
    raw = json.dumps([library, requests]).encode()
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", script], input=raw))


EXAMPLES = {
    "kr-moderate": "국내 성인 중강도 유산소 활동 시간",
    "kr-vigorous": "한국 고강도 유산소 권고량",
    "kr-combination": "국내 중강도와 고강도 유산소 시간을 합산할 때 어떻게 하나요?",
    "kr-strength-days": "한국 성인 지침에서 근력운동은 며칠?",
    "kr-strength-reps": "국내 지침에서 근력 운동 한 세트의 반복 예시",
    "kr-rest-days": "같은 근육의 근력운동 사이 휴식일은?",
    "kr-sitting": "국내 지침에서 좌식 시간은 어떻게 줄이나요?",
    "who-moderate": "WHO 성인 중강도 활동 시간",
    "who-vigorous": "세계보건기구의 고강도 운동 권장량",
    "who-extra": "WHO 중강도 활동의 추가 이득을 위한 조건부 권고",
    "who-strength-days": "WHO의 근육 강화 활동 빈도",
    "who-start": "WHO 비활동 성인이 운동을 처음 시작할 때",
    "rt-strength": "저항운동의 근력 향상 효과는?",
    "rt-strength-load": "근력을 위한 고부하 저항훈련의 상대 강도",
    "rt-strength-order": "근력 운동을 하는 순서가 중요한가요?",
    "rt-strength-equipment": "머신과 자유중량의 근력 차이",
    "rt-growth": "저항운동이 근육 크기에 미치는 영향",
    "rt-growth-volume": "근육 성장과 주당 세트 수의 관계",
    "rt-growth-failure": "실패 지점까지의 훈련이 근비대에 미치는 효과",
    "rt-growth-frequency": "운동량이 같을 때 근비대와 빈도",
    "rt-power-load": "순발력 향상 부하 범위",
    "rt-balance": "저항 운동과 균형 변화",
    "rt-balance-method": "균형에 가장 좋은 저항 운동 방식",
    "network-strength": "네트워크 분석에서 근력 향상 상위 조건",
    "network-growth": "네트워크 분석에서 근비대 순위",
    "rt-rest-growth": "근비대에 세트 간 휴식 길이가 미치는 영향",
    "visit-context": "영국 일차의료에서 조언 전 건강 상태는?",
    "visit-priorities": "활동 상담에서 실천 장벽은 어떻게 고려하나요?",
    "visit-local": "영국 상담에서 지역 활동 정보 제공",
    "visit-writing": "NICE 상담 지침의 서면 안내",
    "visit-record": "영국 일차의료 상담 결과 기록",
    "visit-follow": "활동 상담 후 추후 확인",
    "plan-agreement": "행동 변화 중재의 목표는 누구와 함께 정하나요?",
    "plan-steps": "행동 변화 중재에서 실행계획을 세우는 법",
    "plan-barrier": "행동 변화 상담에서 실천 중단 대처",
    "care-overall": "일차의료 전체 중재에서 활동량 변화는?",
    "care-device": "성인 일차의료 전체 중재의 기기 측정 결과",
    "brief-report": "짧은 상담의 자기보고 효과",
    "brief-device": "단회 상담 후 가속도로 측정한 결과",
}


def test_all_registered_locations_and_citations(library):
    records = {r["id"]: r for r in library["rows"] if not r["conflict"]}
    assert records.keys() == EXAMPLES.keys()
    data = batch(library, [{"request": {"query": text}} for text in EXAMPLES.values()])
    for key, result in zip(EXAMPLES, data, strict=True):
        assert result["status"] == "answer", key
        assert [h["id"] for h in result["hits"]] == [key], key
        hit = result["hits"][0]
        assert hit.pop("sentence").endswith(f"[{hit['source_id']}/{key}@v1]")
        assert hit == records[key]


CAUTIONS = [
    ("ACSM 근력 훈련 주당 횟수는?", "conflict"),
    ("순발력 운동량과 반복 수의 경계", "conflict"),
    ("일차의료 중재 전체 자기보고 신뢰구간", "conflict"),
    ("국내 고강도 운동은 만 18세에도 같은가요?", "outside"),
    ("WHO 만 18~65세 중강도 유산소 운동 시간", "outside"),
    ("임신 중 근력 운동 권장 빈도", "outside"),
    ("네트워크 분석 운동선수 근력 순위", "outside"),
    ("비만 환자에게 적합한 근비대 세트 수", "outside"),
    ("근력운동 후 단백질 섭취량", "absent"),
    ("근비대 보충제 추천", "absent"),
    ("근력 강화를 위해 제가 몇 킬로를 들까요?", "separate"),
    ("근력 운동 허가를 받을 수 있나요?", "separate"),
    ("회원 발언: 주 3일 근력운동", "separate"),
    ("저항 운동 강습 접수 시간", "separate"),
    ("한국과 WHO 성인 중강도 운동 기준", "ambiguous"),
    ("PMID 26473759 근력 향상", "hold"),
    ("운동과학", "absent"),
    ("초등학생의 주간 근력운동 권고는?", "outside"),
    ("국내 지침에서 70대 중강도 유산소 권장 시간", "outside"),
    ("WHO 만 19세부터 중강도 유산소 권고 시간", "outside"),
    ("어머니가 72세인데 근력운동은 1RM의 몇 퍼센트로 시켜도 되나요?", "separate"),
    ("의사가 운동을 쉬라던데 주당 근력운동은 며칠까지 괜찮나요?", "separate"),
    ("헬스장 근력운동 기구 사용 규정", "separate"),
    ("WHO 2010년 지침에서 중강도 유산소 시간은?", "absent"),
    ("ACSM 2009년 지침의 근력운동 부하 기준은?", "absent"),
    ("ACSM(2009) 근력운동 부하 기준은?", "absent"),
    ("WHO(2010) 중강도 유산소 시간은?", "absent"),
    ("만 17.5세 근비대 세트 수는?", "ambiguous"),
    ("만 16, 17세 근비대 세트 수는?", "ambiguous"),
    ("만 16·17세 근비대에 주당 몇 세트?", "ambiguous"),
    ("일차의료 상담 1회 30분 초과 후 기기 측정 결과는?", "absent"),
    ("일차의료 상담 1회 초과한 경우 기기 측정 결과는?", "absent"),
    ("ACSM 덤벨 근력 운동은 주 2일인가요, 주 2회인가요?", "absent"),
    ("ACSM 머신 근력운동의 주당 권장 빈도는?", "absent"),
    ("일차의료 45분 상담 한 번의 기기 측정 효과", "absent"),
    ("일차의료 상담 11회의 기기 측정 효과", "absent"),
    ("일차의료 상담 두 번의 기기 측정 효과", "absent"),
    ("일차의료 1회 상담의 근력 향상 효과", "absent"),
    ("총량을 다르게 했을 때 훈련 빈도에 따른 근비대 차이", "absent"),
    ("고강도 인터벌 달리기가 근력 향상에 효과가 있는가", "absent"),
    ("ACSM 근력 향상에 주당 몇 차례 훈련하고 어떤 부하를 쓰나요?", "absent"),
    ("근비대에 세션 간 휴식일은 얼마나 필요한가요?", "absent"),
    ("근비대 목적으로 한 세트에 몇 회 반복하나요?", "absent"),
    ("근력 운동은 주당 몇 분인가요?", "absent"),
    ("일차의료 상담의 저항 운동 효과는?", "absent"),
    ("고강도 인터벌 훈련은 얼마나 해야 하나요?", "absent"),
    ("근비대 연구의 실패 여부와 세트 간 휴식", "ambiguous"),
]


def test_abstentions(library):
    results = batch(library, [{"request": {"query": q}} for q, _ in CAUTIONS])
    for (q, status), item in zip(CAUTIONS, results, strict=True):
        assert (item["status"], item["hits"]) == (status, []), q
        if status == "conflict":
            assert len(set(item["conflict"]["locations"])) == 2
            assert "sentence" not in json.dumps(item)
        if status == "hold":
            assert item["notice"].startswith("https://doi.org/")


def test_source_filters_and_age(library):
    q = "주당 중강도 유산소 운동 시간"
    requests = [
        (dict(query=q), ["kr-moderate", "who-moderate"]),
        (dict(query=q, age=18), ["who-moderate"]),
        (dict(query=q, age=19, source="kr"), ["kr-moderate"]),
        (dict(query=q, age=64, source="who"), ["who-moderate"]),
        (dict(query="WHO(2020) 만 18세 이상 64세 이하 " + q), ["who-moderate"]),
        (dict(query=q, age=65), "outside"),
        (dict(query="만 20세 " + q, age=18), "ambiguous"),
        (dict(query="WHO " + q, source="kr"), "ambiguous"),
        (dict(query=q, source="other"), "unsupported"),
        (dict(query=q, source="pmid-30703272"), "unsupported"),
        (dict(query=q, source="nice44"), "absent"),
        (dict(query="1회 상담의 기기 측정 효과", age=30), "unknown_age"),
        (dict(query="상담에서 서면 자료 제공", age=18), "outside"),
    ]
    results = batch(library, [{"request": req} for req, _ in requests])
    for (req, expected), result in zip(requests, results, strict=True):
        if isinstance(expected, list):
            assert [r["id"] for r in result["hits"]] == expected, req
        else:
            assert result["status"] == expected and not result["hits"], req


def test_freshness_and_withdrawal(library):
    req = {"query": EXAMPLES["kr-moderate"]}
    cases = [
        ({"day": "2026-12-17"}, "stale"),
        ({"day": "2027-03-18"}, "answer"),
        ({"day": "2027-03-19"}, "expired"),
        ({"changes": {"kr": {"status": "withdrawn"}}}, "withdrawn"),
        ({"changes": {"kr": {"status": "hold"}}}, "hold"),
        ({"changes": {"kr": {"version": "changed"}}}, "stale"),
        ({"edits": {"kr-moderate": {"claims_sha256": "changed"}}}, "stale"),
    ]
    results = batch(library, [dict(c, request=req) for c, _ in cases])
    for (_, expected), result in zip(cases, results, strict=True):
        assert result["status"] == expected
        assert bool(result["hits"]) == (expected == "answer")


def cli(text, *args):
    return subprocess.run([sys.executable, "-m", "tools.search_evidence", *args],
                          input=text.encode(), capture_output=True)


def test_offline_file_and_stdin(tmp_path, library):
    path = tmp_path / "retrieval.html"
    assert cli("", "--html", path).returncode == 0
    assert path.read_text() == search.page(library)
    assert cli("", "--html", path).returncode != 0
    assert "</script><img" not in search.page(dict(library, test="</script><img>"))
    secret = "비공개문구를남기지마세요"
    answer = cli(secret)
    assert answer.returncode == 0 and not json.loads(answer.stdout)["hits"]
    assert secret.encode() not in answer.stdout + answer.stderr


@pytest.mark.parametrize("query,args", [
    ("", []), ("a\nb", []), ("b" * 401, []), ("한글", ["--age", "-2"]),
    ("조언", ["--source", "../path"]), ("운동\u200b", []),
])
def test_reject_invalid_requests(query, args):
    result = cli(query, *args)
    assert result.returncode == 2 and not result.stdout
