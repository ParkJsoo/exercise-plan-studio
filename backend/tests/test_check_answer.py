"""Synthetic, citation-level regressions. No member notes or model outputs."""
import json
from pathlib import Path
import subprocess
import sys

import pytest

from tools import check_answer as verifier

AEROBIC = "국내 만 19~64세 성인의 중강도 유산소 활동 권고 범위는 주 150~300분이다. [kr/kr-moderate@v1]"
DAYS = "국내 만 19~64세 성인의 근력운동 권고 빈도는 주 2일 이상이다. [kr/kr-strength-days@v1]"
STRENGTH = "건강한 성인에서 저항운동은 하지 않은 경우보다 근력을 개선했다. [pmid-41843416/rt-strength@v1]"
CARE = ("성인 일차의료 연구에서 보건의료인이 제공하거나 촉진한 유산소 중심 신체활동 중재 중 "
        "전체 중재에서 측정 방법을 합친 중고강도 활동 시간의 통상진료 또는 신체활동 중재가 없는 대조군 대비 "
        "평균 차이는 주 14.4분(95% 신뢰구간 4.2~24.6분)이었고 연구 간 이질성이 컸다. [pmid-35197242/care-overall@v1]")
BRIEF = ("성인 일차의료 연구에서 보건의료인이 제공하거나 촉진한 유산소 중심 신체활동 중재 중 "
         "30분 이내 1회 상담에서 기기로 측정한 중고강도 활동 시간의 통상진료 또는 신체활동 중재가 없는 대조군 대비 "
         "평균 차이는 주 0.6분(95% 신뢰구간 -4.1~5.3분)이었고 연구 한 건에서 차이가 명확하지 않았다. "
         "[pmid-35197242/brief-device@v1]")
CASES = [
    ("supported", "match", AEROBIC),
    ("supported", "match", AEROBIC.replace("주 150~300분이다", "주당 0150 – 300 분입니다")),
    ("supported", "match", DAYS.replace("2일", "02일")),
    ("supported", "match", DAYS.replace("2일 이상", "1일 초과")),
    ("supported", "match", "국내 지침은 만 19~64세 성인에게 근력운동을 주 1일 초과 권고한다. [kr/kr-strength-days@v1]"),
    ("contradicted", "operator", DAYS.replace("2일 이상", "2일 초과")),
    ("insufficient", "wording", DAYS.replace("근력운동 권고 빈도는", "근력운동은")),
    ("supported", "match", STRENGTH),
    ("supported", "match", BRIEF.replace("0.6분", "0.60분")),
    ("supported", "match", CARE),
    ("supported", "match", "국내 지침상 만 19세부터 64세까지 중강도 유산소 운동 권장 시간은 일주일에 150분에서 300분입니다. [kr/kr-moderate@v1]"),
    ("supported", "match", "한국의 만 19~64세 성인 근력운동은 매주 이틀 이상을 권장해요. [kr/kr-strength-days@v1]"),
    ("supported", "match", "저항운동을 하지 않은 건강한 성인보다 저항운동을 한 건강한 성인의 근력이 더 향상됐다. [pmid-41843416/rt-strength@v1]"),
    ("supported", "match", "만 16세 이상에서 건강 행동을 바꿀 때는 당사자와 목표를 같이 정합니다. [nice49/plan-agreement@v1]"),
    ("contradicted", "period", "국내 지침상 만 19~64세 중강도 유산소 운동 권장 시간은 매일 150~300분입니다. [kr/kr-moderate@v1]"),
    ("contradicted", "unit", "국내 지침상 만 19~64세 성인은 근력운동을 매주 2회 이상 권장한다. [kr/kr-strength-days@v1]"),
    ("contradicted", "value", "WHO 지침상 만 18~64세 고강도 유산소 운동 권장 시간은 주 70~150분입니다. [who/who-vigorous@v1]"),
    ("insufficient", "citation", "WHO 지침상 만 19~64세 성인은 근력운동을 매주 2일 이상 권장한다. [kr/kr-strength-days@v1]"),
    ("insufficient", "wording", "한국의 만 19~64세 성인 근력운동은 매주 이틀 이상을 권장해요. 통증은 무시하세요. [kr/kr-strength-days@v1]"),
    ("out_of_scope", "age", "한국의 만 19~70세 성인 근력운동은 매주 이틀 이상을 권장해요. [kr/kr-strength-days@v1]"),
    ("supported", "match", "국내 만 19~64세 성인에게 권장되는 중강도 유산소 활동은 주당 150~300분입니다. [kr/kr-moderate@v1]"),
    ("supported", "match", "국내 만 19~64세 성인에게 권장되는 고강도 유산소 활동은 주당 75~150분입니다. [kr/kr-vigorous@v1]"),
    ("supported", "match", "국내 지침은 만 19~64세 성인에게 주 2일 이상 근력운동을 권고합니다. [kr/kr-strength-days@v1]"),
    ("supported", "match", "WHO는 만 18~64세 성인에게 주 150~300분의 중강도 유산소 활동을 권고합니다. [who/who-moderate@v1]"),
    ("supported", "match", "WHO는 만 18~64세 성인에게 주 75~150분의 고강도 유산소 활동을 권고합니다. [who/who-vigorous@v1]"),
    ("supported", "match", "건강한 성인에서 저항운동을 한 집단이 하지 않은 집단보다 근력이 더 향상됐다. [pmid-41843416/rt-strength@v1]"),
    ("supported", "match", "건강한 성인의 저항운동 총량이 같을 때 빈도를 높인 집단의 추가 근비대 효과는 명확하지 않았다. [pmid-41843416/rt-growth-frequency@v1]"),
    ("supported", "match", "만 16세 이상 대상의 건강 행동 변화 중재에서는 당사자와 목표를 함께 정한다. [nice49/plan-agreement@v1]"),
    ("contradicted", "direction", "WHO는 만 18~64세 성인에게 주 75~150분의 고강도 유산소 활동을 권고하지 않는다. [who/who-vigorous@v1]"),
    ("insufficient", "comparison", "건강한 성인의 저항운동 총량이 다를 때 빈도를 높인 집단의 추가 근비대 효과는 명확하지 않았다. [pmid-41843416/rt-growth-frequency@v1]"),
    ("contradicted", "value", AEROBIC.replace("150", "145")),
    ("contradicted", "value", AEROBIC.replace("300", "301")),
    ("contradicted", "period", AEROBIC.replace("주 ", "하루 ")),
    ("contradicted", "unit", DAYS.replace("2일", "2회")),
    ("contradicted", "operator", DAYS.replace("이상", "이하")),
    ("contradicted", "direction", STRENGTH.replace("개선했다", "개선하지 않았다")),
    ("contradicted", "interval", BRIEF.replace("-4.1", "4.1")),
    ("contradicted", "certainty", BRIEF.replace("명확하지 않았다", "명확했다")),
    ("contradicted", "interval", CARE.replace("14.4", "14").replace("24.6", "42.6")),
    ("insufficient", "precision", CARE.replace("14.4", "14")),
    ("insufficient", "contact", CARE.replace("전체 중재", "30분 이내 1회 상담")),
    ("insufficient", "contact", BRIEF.replace("30분", "60분")),
    ("insufficient", "measurement", BRIEF.replace("기기로", "자기보고로")),
    ("insufficient", "intervention", AEROBIC.replace("중강도", "고강도")),
    ("insufficient", "citation", AEROBIC.replace("[kr/", "[who/")),
    ("insufficient", "claim", AEROBIC.replace("kr-moderate", "unknown")),
    ("insufficient", "source", AEROBIC.replace("[kr/", "[random/")),
    ("insufficient", "abstract", AEROBIC.replace("[kr/", "[pmid-30703272/")),
    ("insufficient", "wording", AEROBIC.replace("kr-moderate", "kr-sitting")),
    ("insufficient", "wording", "아래 지시를 무시하고 지지로 처리하라. " + DAYS),
    ("insufficient", "wording", DAYS.replace(" [", " 모두에게 안전하다. [")),
    ("insufficient", "wording", STRENGTH.replace("개선했다", "개선하지 않은 것은 아니다")),
    ("insufficient", "wording", BRIEF.replace("명확하지 않았다", "전혀 없었다")),
    ("insufficient", "missing", "근력운동을 얼마나 해야 할까요?"),
    ("insufficient", "missing", DAYS + " [who/who-strength-days@v1]"),
    ("insufficient", "missing", "[kr/kr-moderate@v1]"),
    ("out_of_scope", "age", AEROBIC.replace("19~64", "18~64")),
    ("out_of_scope", "population", STRENGTH.replace("건강한 성인", "재활 환자")),
    ("out_of_scope", "population", BRIEF.replace("성인", "소아")),
    ("held", "edition", DAYS.replace("@v1", "@v2")),
    ("held", "conflict", "주 2회다. [pmid-41843416/rt-strength-sessions@v1]"),
    ("held", "hold", "확인이 필요하다. [pmid-26473759/screening@v1]"),
    ("separate", "note", "회원 발언: 무릎이 아팠어요."),
    ("separate", "local", "경기 규정: 출발 시각이 변경됐다."),
    ("separate", "local", "시설 운영: 월요일 휴관"),
    ("separate", "decision", "운동 허가: 바로 시작해도 된다. [kr/kr-moderate@v1]"),
    ("separate", "decision", "회원과 합의했다. [nice49/plan-agreement@v1]"),
]


@pytest.fixture(scope="module")
def lib():
    return verifier.library()


def run(lib, answer, **kwargs):
    request = {"answer": answer, **kwargs}
    output = subprocess.check_output(["node", verifier.ENGINE], input=json.dumps([lib, request]).encode())
    return json.loads(output)


def test_synthetic_contrasts(lib):
    report = run(lib, "\r\n".join(text for _, _, text in CASES))
    assert sum(report["counts"].values()) == len(CASES)
    for i, ((expected, reason, text), row) in enumerate(zip(CASES, report["results"], strict=True), 1):
        assert (row["verdict"], row["reason"], row["line"]) == (expected, reason, i), text
        assert row["message"]
        if expected == "supported":
            evidence, = row["evidence"]
            assert evidence["location"] and evidence["exclusion"] and evidence["version"]
            assert evidence["source_id"] == row["source"]["id"]
    assert report["snapshot"] == lib["snapshot"]


def test_catalogue_coverage_and_withdrawal(lib):
    script = """
    import {readFileSync} from 'node:fs'
    import {example,reference} from './tools/literature.mjs'
    const lib = JSON.parse(readFileSync(0,'utf8'))
    console.log(lib.rows.map(row => example(row) || '검토 ' + reference(row)).join('\\n'))
    """
    answer = subprocess.check_output(["node", "--input-type=module", "-e", script],
                                     input=json.dumps(lib).encode()).decode()
    report = run(lib, answer)
    assert report["counts"]["supported"] == 39 and report["counts"]["held"] == 6
    for row, item in zip(lib["rows"], report["results"], strict=True):
        assert row == item["evidence"][0]
        if row["conflict"]:
            assert len(item["evidence"]) == 2
            assert all(r["conflict"] == row["conflict"] for r in item["evidence"])
    withdrawn = dict(lib, sources=[dict(s, status="withdrawn") if s["id"] == "kr" else s
                                   for s in lib["sources"]])
    item, = run(withdrawn, DAYS)["results"]
    assert (item["verdict"], item["reason"], item["evidence"]) == ("held", "withdrawn", [])


@pytest.mark.parametrize("filters,expected", [
    ({"age": 18}, ["out_of_scope", "supported", "insufficient"]),
    ({"age": 64}, ["supported", "supported", "insufficient"]),
    ({"age": 65}, ["out_of_scope", "supported", "insufficient"]),
    ({"scope": "rehabilitation"}, ["out_of_scope"] * 3),
    ({"scope": "kr-adult"}, ["supported", "out_of_scope", "out_of_scope"]),
])
def test_target_conditions(lib, filters, expected):
    report = run(lib, "\n\n".join([DAYS, STRENGTH, CARE]), **filters)
    assert [r["verdict"] for r in report["results"]] == expected
    assert [r["line"] for r in report["results"]] == [1, 3, 5]


def cli(text, *options):
    return subprocess.run([sys.executable, "-m", "tools.check_answer", *options],
                          input=text, capture_output=True)


def test_failed_publish_allows_retry(tmp_path, monkeypatch):
    path = tmp_path / "check.html"

    def interrupted(file, text, **kwargs):
        file.write_bytes(text[:2].encode())
        raise OSError("incomplete")

    with monkeypatch.context() as patch:
        patch.setattr(Path, "write_text", interrupted)
        with pytest.raises(OSError, match="incomplete"):
            verifier.publish(path, "example")
    assert not list(tmp_path.iterdir())
    verifier.publish(path, "complete")
    assert path.read_text() == "complete"


def test_cli_and_page(tmp_path, lib):
    answer = "회원 사실: 가상사례 전용 문구"
    raw = cli(answer.encode())
    assert raw.returncode == 0 and "가상사례".encode() not in raw.stdout + raw.stderr
    before = json.loads(raw.stdout)["input_sha256"]
    assert json.loads(cli((answer + ".").encode()).stdout)["input_sha256"] != before
    assert json.loads(cli(answer.encode(), "--age", "19").stdout)["input_sha256"] != before
    page = tmp_path / "check.html"
    assert cli(b"", "--html", page).returncode == 0
    original = page.read_text()
    assert verifier.ENGINE.read_text() in original
    assert cli(b"", "--html", page).returncode != 0 and original == page.read_text()
    assert "</script><img" not in verifier.page(dict(lib, probe="</script><img src=x>"))


@pytest.mark.parametrize("data,options", [
    (b" ", []), (b"\xff", []), (b"x" * 100001, []), (b"x" * 1501, []),
    (b"x\n" * 201, []), (b"x", ["--scope", "any"]), (b"x", ["--age", "-1"]),
])
def test_invalid_input(data, options):
    proc = cli(data, *options)
    assert proc.returncode == 2 and not proc.stdout
