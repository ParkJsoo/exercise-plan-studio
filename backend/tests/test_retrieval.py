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
    ("순발력 운동에서 총 운동량", "conflict"),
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
    ("50대 이상의 WHO 중강도 유산소 권장량은 얼마인가요?", "outside"),
    ("WHO 30대 이하 중강도 유산소 운동 시간", "outside"),
    ("WHO 40대부터 중강도 유산소 운동 시간", "outside"),
    ("WHO 만 15〜24세 중강도 유산소 운동 시간", "outside"),
    ("WHO 만 15—24세 중강도 유산소 운동 시간", "outside"),
    ("WHO 만 15 또는 24세 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 15~20대 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 15 및 만 24살 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 만 15 또는 18~24세 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 만 15~17 또는 18~24세 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 만 15ㆍ24세 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 만 15, 만 24세 중강도 유산소 운동 시간", "ambiguous"),
    ("WHO 20대 중반 이상 중강도 유산소 운동 시간", "ambiguous"),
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
        (dict(query="WHO 만 18〜64세 " + q), ["who-moderate"]),
        (dict(query="WHO 50대 " + q), ["who-moderate"]),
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


# Development paraphrases. A question may name a guideline in the text or
# select it separately. Neither path may discard an incompatible qualifier.
PARAPHRASES = [
    ("who", "WHO에서 권하는 근력 운동 횟수", "who-strength-days"),
    ("who", "비활동 성인의 주간 권장 고강도 운동 시간은?", "who-vigorous"),
    ("kr", "중간 강도로 신체활동을 하면 한 주에 얼마나?", "kr-moderate"),
    ("who", "격렬하게 하는 신체 활동은 일주일에 몇 분?", "who-vigorous"),
    ("kr", "고강도 1분은 중강도 몇 분과 같나요?", "kr-combination"),
    ("kr", "근육을 강화하는 운동은 한 주에 며칠?", "kr-strength-days"),
    ("kr", "근력 운동 1세트에 몇 번씩 드나요?", "kr-strength-reps"),
    ("kr", "국내 근력 운동을 한 세트에서 몇 번 반복하나요?", "kr-strength-reps"),
    ("kr", "근력 운동 한 세트마다 몇 회 반복하나요?", "kr-strength-reps"),
    ("kr", "동일 부위를 다시 단련하려면 며칠 쉬나요?", "kr-rest-days"),
    ("kr", "오래 앉을 때 신체활동으로 대체하는 권고", "kr-sitting"),
    ("who", "평소 활동이 적던 성인은 어떻게 시작하나요?", "who-start"),
    ("who", "추가 건강상 이점을 위한 중강도 유산소 시간", "who-extra"),
    ("pmid-41843416", "웨이트를 하면 힘이 더 세지나요?", "rt-strength"),
    ("pmid-41843416", "근력을 높이려면 얼마나 무겁게 들어야 하나요?", "rt-strength-load"),
    ("pmid-41843416", "근력 향상에는 세션 초반이 나은가요 후반이 나은가요?", "rt-strength-order"),
    (None, "저항 훈련 시 프리 웨이트와 기계식 장비에 따른 근력 차이", "rt-strength-equipment"),
    ("pmid-41843416", "저항성 운동으로 근육이 굵어지나요?", "rt-growth"),
    (None, "근육을 크게 만드는 훈련의 주당 세트 수는?", "rt-growth-volume"),
    (None, "더 반복할 수 없을 때까지 해야 근육이 자라나요?", "rt-growth-failure"),
    (None, "근비대에서 운동량을 맞추고 주 몇 번 하는지 바꾸면?", "rt-growth-frequency"),
    ("pmid-39205815", "세트 사이에 오래 쉬는 쪽이 낫나요?", "rt-rest-growth"),
    ("pmid-37414459", "근육 크기를 늘리는 데 높은 순위를 기록한 훈련 조합", "network-growth"),
    (None, "저항 운동이 균형감에 미치는 영향", "rt-balance"),
    ("nice44", "조언을 제공하기 전에 어떤 점을 고려하나요?", "visit-context"),
    ("nice44", "신체활동 조언은 개인의 목표와 장애 요인에 맞추나요?", "visit-priorities"),
    ("nice44", "가까운 운동 프로그램 정보를 알려주나요?", "visit-local"),
    ("nice44", "합의한 목표를 글로도 제공하나요?", "visit-writing"),
    ("nice44", "다음 진료 때 경과를 확인하나요?", "visit-follow"),
    ("nice49", "가장 먼저 할 행동을 정하는 방법", "plan-steps"),
    ("nice49", "계획이 어긋날 상황을 미리 대비하나요?", "plan-barrier"),
    ("pmid-35197242", "모든 측정 방식을 통합한 중고강도 활동 시간 결과는?", "care-overall"),
    ("pmid-35197242", "단 한 차례 면담 후 본인이 보고한 활동 시간 차이", "brief-report"),
    ("pmid-35197242", "단 한 차례 면담 후 활동량계 측정 결과", "brief-device"),
]


def test_development_paraphrases(library):
    results = batch(library, [{"request": {"source": s, "query": q}} for s, q, _ in PARAPHRASES])
    for (_, q, expected), result in zip(PARAPHRASES, results, strict=True):
        assert [hit["id"] for hit in result["hits"]] == [expected], q


def test_unregistered_comparisons_and_outcomes(library):
    inputs = [
        "면담이 중간 강도의 운동 시간에 미치는 효과는?", "앉아 있는 시간을 줄이는 면담의 효과는?",
        "근육을 크게 하는 데 하루에 몇 세트가 적절한가요?", "WHO 권고에서 1회당 근력 운동 횟수",
        "일차의료 상담 한 차례 초과 후 기기 측정 결과는?",
        "일차의료 면담 여러 회기 후 활동량계 측정 결과는?",
        "ACSM 유산소 운동이 균형감에 미치는 영향은?", "Singer 수영 세트 간 휴식의 효과는?",
        "WHO 하루 근력 운동 횟수", "근력 운동을 1세트만 하는 경우와 여러 세트 하는 경우의 근력 차이는?",
        "근력운동 11세트가 효과가 더 있나요?",
        "근력운동은 주 몇 회, 세트당 몇 번인가요?", "근력 운동 주 몇 번에 한 세트마다 몇 회 반복하나요?",
        "주당 근력 운동 며칠에 세트당 몇 번 반복하나요?", "근력 운동 한 세트 기준 주당 빈도는?",
        "근력 운동이 근육량과 근력에 미친 효과", "저항 운동으로 근비대를 위해 세트당 몇 kg?",
        "세계보건기구 격렬한 운동 강도 판별 방법", "고강도 일일 시간",
        "중강도 운동을 하루에 몇 분씩 해야 하나요?", "격렬한 운동 후 회복에 걸리는 시간은?",
        "근비대를 위한 세트 간 휴식이 심박수에 미치는 효과", "고강도와 중강도 중 어느 쪽이 더 효과적인가요?",
        "일차의료 상담의 삶의 질 개선 효과", "근육을 키우려면 한 세트에서 몇 번 반복하나요?",
        "세트 사이 휴식은 근력 향상에 얼마나 유리한가요?", "일차의료 상담이 걸음 수에 준 영향",
        "활동 상담을 하지 않은 경우에 비해 신체활동 상담이 불안에 미친 효과",
        "단회 상담과 다회 상담 간 활동 시간 차이", "최대 근력을 위한 1RM 계산 방법",
    ]
    results = batch(library, [{"request": {"query": q}} for q in inputs])
    for q, result in zip(inputs, results, strict=True):
        assert not result["hits"], q


def test_personal_and_facility_questions_take_precedence(library):
    questions = [
        "지난번 면담에서 신체활동 목표를 누구와 정했죠?",
        "우리 센터 근력운동 수업 횟수와 가격은?", "고강도 운동 강습의 모집 정원이 몇 명인가요?",
        "내 중간 강도 운동 시간이 기록과 같나요?", "회원 상담에 목표를 같이 정한 적이 있나?",
        "내담자 면담 기록에는 활동 시간을 얼마로 썼나?", "트레이너가 주 몇 번 근력 운동을 하라고 했나요?",
        "오늘 근력 운동 시작해도 될까요?", "대회에서 한 세트에 몇 번까지 반복할 수 있나요?",
    ]
    results = batch(library, [{"request": {"query": q}} for q in questions])
    for q, result in zip(questions, results, strict=True):
        assert result["status"] == "separate" and not result["hits"], q


def test_related_intents_keep_their_own_conditions(library):
    cases = [
        ("국내 지침에서 성인의 한 주 중간 세기 유산소 활동 시간은?", "kr-moderate"),
        ("WHO 성인 건강에 더 큰 이득을 위한 중강도 권고", "who-extra"),
        ("WHO 성인 한 주에 더 많은 이점을 위한 중강도 신체활동량은?", "who-extra"),
        ("저항훈련을 안 한 사람과 한 사람의 근력 차이", "rt-strength"),
        ("근력 강화를 위해 해당 동작을 마지막에 하는 게 나은가요?", "rt-strength-order"),
        ("근력을 기를 운동의 우선순위를 세션에서 어떻게 정하나요?", "rt-strength-order"),
        ("근육 두께를 늘릴 때 총 훈련량을 맞추고 더 자주 훈련하면?", "rt-growth-frequency"),
        ("운동량이 같아도 빈도가 다르면 근비대가 달라지나요?", "rt-growth-frequency"),
        ("같은 신체 부위의 근력을 위한 무게는?", "rt-strength-load"),
        ("근비대 훈련은 반복이 불가능할 때까지 하나요?", "rt-growth-failure"),
        ("NICE PH44 상담 중 운동할 곳에 대한 정보도 주나요?", "visit-local"),
        ("신체 활동 상담 뒤 다시 만나면 목표 이행 여부도 살피나요?", "visit-follow"),
        ("운동 상담 때 개인별 목표를 반영하나요?", "visit-priorities"),
        ("행동 변화 상담에서 무엇부터 할지 함께 정하나요?", "plan-steps"),
        ("활동 상담에서 목표를 지키기 어려울 상황에 대비하나요?", "plan-barrier"),
    ]
    results = batch(library, [{"request": {"query": q}} for q, _ in cases])
    for (q, key), result in zip(cases, results, strict=True):
        assert [h["id"] for h in result["hits"]] == [key], q


def test_do_not_use_a_matching_topic_to_infer_an_unsupported_target(library):
    queries = [
        "국내 좌식 시간의 상한은 몇 시간인가요?", "좌식 생활 중 몇 분마다 일어나나요?",
        "앉아 있을 때 권장 자세는?", "시니어의 중간 세기 유산소 권고량",
        "친구의 근력 운동 순서는?", "장애인 근육 두께와 운동량",
        "한 세트에 반복 빈도를 늘리면 근비대에 유리한가요?",
        "반복 횟수를 늘리면 근비대에 도움이 되나요?",
        "1세트에 반복 횟수를 늘리면 근비대에 좋나요?",
        "근비대에 총 운동량을 맞추지 않고 더 자주 훈련하면?",
        "세트 수가 달라도 근육 두께에 더 자주 훈련한 효과가 있나요?",
        "근비대 훈련에서 세트 수를 맞추고 부하를 비교한 결과는?",
        "근력 향상에 마지막 세트가 중요할까?",
        "근력 훈련 중 정적 수축과 동적 수축의 차이는?",
        "운동 권유가 자기효능감에 미친 효과는?", "운동 권유가 체력에 미친 효과는?",
        "NICE 상담 목표는 누가 정하고 지역 활동은 어떻게 찾나요?",
        "NICE 상담에서 어떻게 목표를 합의하고 추후 확인하나요?",
        "훈련량 차이를 두고 운동 빈도를 늘릴 때 근비대 영향",
        "근육 두께를 위한 반복 빈도", "근력 훈련 단계에서 초기에는 어떻게 시작하나요?",
        "NICE 상담 시 근처 프로그램 이용 비용", "근력 운동의 순서와 부하",
        "근육 두께에 미치는 영향은 총 운동량이 다르면 빈도에 따라 다른가요?",
    ]
    for q, result in zip(queries, batch(library, [{"request": {"query": q}} for q in queries]), strict=True):
        assert not result["hits"], q


def test_permission_questions_do_not_offer_general_targets(library):
    queries = [
        "중강도 유산소 운동을 주 150분 해도 무방한가요?",
        "중강도 유산소 운동을 주 150분 하려고 하는데 문제 없을까요?",
        "WHO 기준으로 중강도 활동을 시작해도 무리가 없나요?",
        "WHO 권장 중강도 유산소 운동 주당 150분이 무리인가요?",
        "중강도 유산소 운동 주당 150분 할 수 있는 몸인가요?",
    ]
    cases = [{"request": {"query": q}} for q in queries]
    assert all(r["status"] == "separate" and not r["hits"] for r in batch(library, cases))
