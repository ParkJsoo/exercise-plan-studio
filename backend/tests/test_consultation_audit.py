import json
from pathlib import Path
import subprocess
import sys

import pytest

from evals import consultation_audit as audit


def line(obj):
    return json.dumps(obj, ensure_ascii=False) + "\n"


def case(key, note):
    return dict(id=key, family="family-" + key, memo=note, facts=[["intent", note]],
                forbidden=["확정했다"], reason="질문을 보존한다.",
                target=dict(summary="궁금하시군요.", question=note, check="표시를 확인하세요."))


def pair(split, row):
    raw = dict(evidence=row["memo"], question="", summary="", check="일상")
    return dict(row, split=split, origin="synthetic", target_status="ai-proposed", status="ok",
                raw=raw, processed=audit.wording.wording(row["memo"], line(raw)),
                spans=audit.cases.spans(row))


def annotation(key):
    return dict(id=key, target_issues=[], processed_issues=[], route="operations",
                claims=dict(raw=[], processed=[], target=[]), probe=None)


@pytest.fixture
def sample(tmp_path):
    source = {s: case(s, note) for s, note in zip(audit.SPLITS, [
        "몇 시에 열어요?", "2일 맞아요?", "인터벌 기록은 어디서 봐요?", "사진은 어디서 찍어요?"
    ], strict=True)}
    original = {s: pair(s, r) for s, r in source.items()}
    review = {s: annotation(s) for s in original}
    review["train"].update(route="science", probe=dict(
        text="국내 만 19~64세 성인의 근력운동 권고 빈도는 주 2일 이상이다. [kr/kr-strength-days@v1]",
        expected="supported"))

    def freeze():
        hashes = {}

        def save(name, data):
            path = tmp_path / name
            path.write_bytes(data.encode())
            return audit.digest(data.encode())

        for split, row in source.items():
            hashes[split] = save(split + ".jsonl", line(row))
        save("lock.json", line({s: hashes[s] for s in audit.cases.SPLITS}))
        info = dict(prior=save("before", "".join(line(original[s]) for s in ("development", "test"))),
                    addition=save("extra", "".join(line(original[s]) for s in ("train", "valid"))),
                    annotations=save("annotations.jsonl", "".join(map(line, review.values()))),
                    splits=hashes, knowledge=audit.check_answer.V1,
                    checker=audit.digest(audit.check_answer.ENGINE.read_bytes()))
        save("audit-lock.json", line(info))
        return tmp_path, tmp_path / "before", tmp_path / "extra"

    return original, review, freeze, source


def test_replay_and_claim_denominators(sample):
    original, review, freeze, _ = sample
    original["valid"]["raw"]["summary"] = "일반 근거가 필요합니다."
    row = original["valid"]
    row["processed"] = audit.wording.wording(row["memo"], line(row["raw"]))
    review["valid"]["claims"]["raw"] = ["summary"]
    args = freeze()
    report = audit.audit(*args)
    assert report["families"] == {s: 1 for s in audit.SPLITS}
    assert report["literature"] == {"train": {"probe_supported": 1}, "valid": {"raw_insufficient": 1}}
    assert report["counts"]["test"]["prior"] == 1
    assert report["counts"]["train"]["added"] == 1
    assert report["counts"]["train"]["raw_quantity_difference"] == 1
    result = subprocess.run([sys.executable, "-m", "evals.consultation_audit", *args],
                            text=True, capture_output=True, check=True)
    assert json.loads(result.stdout) == report
    assert "사진" not in result.stdout and "일반 근거" not in result.stdout


@pytest.mark.parametrize("change", [
    "prior", "addition", "annotations", "development", "train", "valid", "test",
    "checker", "knowledge",
])
def test_stale_inputs(sample, change):
    _, _, freeze, _ = sample
    args = freeze()
    manifest = args[0] / "audit-lock.json"
    lock = json.loads(manifest.read_text())
    if change in audit.SPLITS:
        lock["splits"][change] = "0" * 64
    else:
        lock[change] = "0" * 64
    manifest.write_text(line(lock))
    with pytest.raises(ValueError):
        audit.audit(*args)


@pytest.mark.parametrize("change", [
    "evaluation", "family", "split", "status", "span", "unit", "processed", "review",
    "probe", "cross", "multiline", "missing", "fake-approval", "variant", "claims",
])
def test_invalid_even_after_rehash(sample, change):
    original, review, freeze, rows = sample
    if change == "evaluation":
        rows["test"]["target"] = dict(rows["test"]["target"], check="바꾼 문장입니다.")
        review["test"]["target_issues"] = ["intent"]
    elif change == "family":
        rows["development"]["family"] = original["development"]["family"] = "FAMILY-TRAIN"
    elif change == "split":
        original["test"]["split"] = "valid"
    elif change == "status":
        original["train"]["status"] = "blocked"
    elif change == "span":
        original["test"]["spans"] = []
    elif change == "unit":
        rows["train"]["target"] = dict(rows["train"]["target"], question="2회 맞아요?")
        review["train"]["target_issues"] = ["unit"]
    elif change == "processed":
        original["valid"]["processed"]["summary"] = "임의 변경"
    elif change == "review":
        rows["valid"]["target"] = dict(rows["valid"]["target"], check="어디에서 보나요?")
    elif change == "probe":
        review["train"]["probe"]["expected"] = "contradicted"
    elif change == "cross":
        review["test"].update(route="science", probe=review["train"]["probe"])
    elif change == "multiline":
        review["train"]["probe"]["text"] += "\n다른 문장"
    elif change == "missing":
        del review["development"]
    elif change == "fake-approval":
        original["train"]["target_status"] = "expert-approved"
    elif change == "variant":
        rows["development"] = case("development", "3일 맞아요!")
        original["development"] = pair("development", rows["development"])
    elif change == "claims":
        review["valid"]["claims"] = {}
    with pytest.raises(ValueError):
        audit.audit(*freeze())


def test_tracked_edit_and_blocked_case(sample):
    original, review, freeze, rows = sample
    rows["train"]["target"] = dict(rows["train"]["target"], summary="일수를 확인하려 하시는군요.")
    review["train"]["target_issues"] = ["intent"]
    rows["valid"] = case("valid", "선생님께 여쭤볼까요?")
    rows["valid"]["target"]["question"] = "누구에게 여쭤볼까요?"
    original["valid"] = dict(pair("valid", rows["valid"]), status="blocked", raw=None, processed=None)
    counts = audit.audit(*freeze())["counts"]
    assert counts["train"]["revised"] == 1 and counts["valid"]["blocked"] == 1
    assert counts["valid"]["outputs"] == 0


def test_flag_on_frozen_target_is_not_an_edit(sample):
    _, review, freeze, _ = sample
    review["test"]["target_issues"] = ["intent"]
    stats = audit.audit(*freeze())["counts"]["test"]
    assert stats["flagged_targets"] == 1 and stats["revised"] == 0


@pytest.mark.parametrize("start", [False, 0.0])
def test_spans_require_integers(sample, start):
    original, _, freeze, _ = sample
    original["train"]["spans"][0] = ("intent", start, len(original["train"]["memo"]))
    with pytest.raises(ValueError, match="spans"):
        audit.audit(*freeze())


def test_probe_without_citation_in_another_case(sample):
    original, review, freeze, rows = sample
    body = review["train"]["probe"]["text"].partition("[")[0].strip()
    rows["development"] = case("development", body)
    original["development"] = pair("development", rows["development"])
    with pytest.raises(ValueError, match="leaked"):
        audit.audit(*freeze())


def test_engine_bytes_frozen_during_replay(sample, monkeypatch):
    _, _, freeze, _ = sample
    args = freeze()
    program = audit.check_answer.ENGINE.read_bytes()
    module = args[0] / "missing.mjs"
    read = Path.read_bytes
    reads = []

    def read_once(path):
        if path != module:
            return read(path)
        reads.append(path)
        return program if len(reads) == 1 else b"throw Error()"

    monkeypatch.setattr(Path, "read_bytes", read_once)
    monkeypatch.setattr(audit.check_answer, "ENGINE", module)
    assert audit.audit(*args)["literature"]["train"]["probe_supported"] == 1
    assert len(reads) == 1
