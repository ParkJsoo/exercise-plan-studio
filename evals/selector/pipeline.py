"""One idempotent daily tick. Sunday closes a rolling 28-day training window."""
import argparse
from dataclasses import astuple
from datetime import date, datetime, timedelta
import fcntl
import json
import os
from pathlib import Path
import shutil
import tempfile
from zoneinfo import ZoneInfo

from .fit import write
from .synthetic import daily
from .task import Example, HERE, dataset, digest, validate
from .weekly import blockers, experiment, identity, initial_adapter

CHALLENGE = "c3ec4b7b20b2da3e05ae15a2aa556fb58856e102cb90a553ae3a015945658ef4"
DAY = timedelta(days=1)
ZONE = ZoneInfo("Asia/Seoul")


def atomic_text(path, text):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as stream:
        stream.write(text)
    Path(stream.name).replace(path)


def prepare(root, today, sunday):
    expected = json.loads((HERE / "result.json").read_text())["inputs"]
    for name in ("train.json", "valid.json", "test.json", "task.py"):
        if digest(HERE / name) != expected[name]:
            raise ValueError(f"selector input changed: {name}")
    if digest(HERE / "challenge.json") != CHALLENGE:
        raise ValueError("challenge snapshot changed")
    splits = dataset()
    splits["challenge"] = [Example(*x) for x in json.loads((HERE / "challenge.json").read_text())]
    cache = root / "daily"
    cache.mkdir(exist_ok=True)
    # Regenerate from trusted templates. A modified local file is never a training source.
    batches = {}
    upcoming = []
    for n in range(-27, (today - sunday).days + 1):
        day = sunday + n * DAY
        rows = daily(day)
        if len(rows) != 4 or not all(r.family.startswith("synth-") for r in rows):
            raise ValueError("invalid daily batch")
        target = cache / f"{day}.json"
        text = json.dumps([astuple(r) for r in rows], ensure_ascii=False, indent=2) + "\n"
        if target.exists() and target.read_text() != text:
            raise ValueError(f"daily snapshot mismatch: {day}")
        batches[target] = text
        if day <= sunday:
            splits["train"].extend(rows)
        else:
            upcoming.extend(rows)
    validate({**splits, "train": splits["train"] + upcoming})
    for target, text in batches.items():
        if not target.exists():
            atomic_text(target, text)
    return splits


def summary(record):
    lines = [
        f'# 상담 질문 선택 · {record["week"]} 마감',
        '',
        f'학습 {record["count"]}건 · {record["training"]["steps"]}단계 · '
        f'{record["training"]["seconds"]:.1f}초',
        '',
        '| 방식 | 기존 정답 | 추가 정답 | 보류 오선택 | 요청 누락 | 잘못된 문장 | 형식 오류 | 일괄 처리 |',
        '|---|---:|---:|---:|---:|---:|---:|---:|',
    ]
    names = {"rules": "규칙", "base": "기본 모델", "previous": "이전 모델", "candidate": "새 후보"}
    for key, name in names.items():
        result = record["results"][key]
        old, new, all_rows = (result[k] for k in ("regression", "challenge", "total"))
        lines.append(f'| {name} | {old["correct"]}/{old["total"]} | {new["correct"]}/{new["total"]} | '
                     f'{all_rows["false_selections"]}/{all_rows["should_abstain"]} | '
                     f'{all_rows["missed"]}/{all_rows["requests"]} | {all_rows["wrong_sentence"]} | '
                     f'{all_rows["invalid"]} | {result["seconds"]:.3f}초 |')
    decision = "이전 모델 유지" if record["blockers"] else "새 후보 등록"
    lines.extend(["", f'**{decision}** · 연구용 기준 모델 {record["active"]}'])
    if record["blockers"]:
        lines.append("보류 사유 — " + ", ".join(record["blockers"]))
    return "\n".join(lines) + "\n\n반복 사용하는 합성 평가입니다. 앱 모델과 회원 자료는 변경하지 않습니다.\n"


def run_locked(root, model, reference, today, lock_fd):
    sunday = today - ((today.weekday() + 1) % 7) * DAY
    runs = root / "runs"
    runs.mkdir(exist_ok=True)
    weeks = sorted(date.fromisoformat(p.name) for p in runs.iterdir() if p.is_dir())
    if weeks and weeks[-1] > sunday:
        raise ValueError("clock precedes latest completed week")
    splits = prepare(root, today, sunday)
    previous = None
    if weeks:
        last = weeks[-1]
        previous = json.loads((runs / str(last) / "record.json").read_text())
        if previous["week"] != str(last):
            raise ValueError("registry week mismatch")
    active = previous["active"] if previous else "initial"
    if active == "initial":
        parent = initial_adapter(reference)
    else:
        if date.fromisoformat(active) not in weeks:
            raise ValueError("missing registered model")
        parent = runs / active / "adapter"
    before = identity(parent)
    if previous and before != previous["active_identity"]:
        raise ValueError("registered model changed")
    if sunday in weeks:
        return previous, False
    if shutil.disk_usage(root).free < 1024 ** 3:
        raise OSError("less than 1 GiB free")
    # The directory rename is the only registry commit. Incomplete work lives outside runs/.
    with tempfile.TemporaryDirectory(prefix=".trial-", dir=root) as temp:
        out = Path(temp)
        outcome = experiment(model, parent, out, splits, lock_fd)
        if before != identity(parent):
            raise ValueError("parent changed")
        reasons = blockers(outcome["results"])
        record = dict(outcome, week=str(sunday), executed=str(today), parent=active, parent_identity=before,
                      count=len(splits["train"]), blockers=reasons,
                      active=active if reasons else str(sunday),
                      active_identity=before if reasons else outcome["candidate"])
        write(out / "record.json", record)
        atomic_text(out / "report.md", summary(record))
        out.rename(runs / str(sunday))
    return record, True


def tick(root, model, reference, today):
    root.mkdir(parents=True, exist_ok=True)
    with (root / ".lock").open("a") as guard:
        fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
        try:
            record, trained = run_locked(root, model, reference, today, guard.fileno())
            atomic_text(root / "latest.md", summary(record))
            status = {"date": str(today), "week": record["week"], "active": record["active"],
                      "action": "trained" if trained else "daily", "blockers": record["blockers"]}
        except Exception as error:
            atomic_text(root / "status.json", json.dumps({"date": str(today), "action": "failed",
                                                         "error": type(error).__name__}))
            raise
        atomic_text(root / "status.json", json.dumps(status, indent=2) + "\n")
        return status


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("reference", type=Path, help="initial selector comparison directory")
    parser.add_argument("--store", type=Path, default=Path(".local/selector-pipeline"))
    args = parser.parse_args()
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
    print(json.dumps(tick(args.store, args.model.resolve(), args.reference, datetime.now(ZONE).date())))
