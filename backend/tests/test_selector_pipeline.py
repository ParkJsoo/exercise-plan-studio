from datetime import date, timedelta
import fcntl
import json
import shutil

import pytest

from evals.selector import pipeline, weekly
from evals.selector.task import HERE

SUNDAY = date(2027, 1, 3)


def adapter(path, name):
    path.mkdir(parents=True)
    (path / weekly.WEIGHTS).write_text(name)
    (path / weekly.CONFIG).write_text(json.dumps({
        "fine_tune_type": "lora", "num_layers": 4,
        "lora_parameters": {"rank": 8, "dropout": 0.0, "scale": 20.0},
    }))
    return weekly.identity(path)


@pytest.fixture
def reference(tmp_path):
    ref = tmp_path / "comparison"
    ids = adapter(ref / "126", "initial")
    record = json.loads((HERE / "result.json").read_text())
    record["adapters"]["126"] = ids[weekly.WEIGHTS]
    (ref / "result.json").write_text(json.dumps(record))
    return ref


def test_reference_rejects_selection_and_configuration_drift(reference):
    assert weekly.initial_adapter(reference) == reference / "126"
    file = reference / "result.json"
    record = json.loads(file.read_text())
    file.write_text(json.dumps({**record, "selected": "84"}))
    with pytest.raises(ValueError, match="126"):
        weekly.initial_adapter(reference)
    file.write_text(json.dumps(record))
    config = reference / "126" / weekly.CONFIG
    config.write_text(config.read_text().replace("20.0", "15.0"))
    with pytest.raises(ValueError, match="configuration"):
        weekly.initial_adapter(reference)


def test_modified_data_never_reaches_trainer(tmp_path, monkeypatch):
    source = tmp_path / "src"
    shutil.copytree(HERE, source)
    monkeypatch.setattr(pipeline, "HERE", source)
    batches = pipeline.prepare(tmp_path, SUNDAY, SUNDAY)
    assert [len(batches[k]) for k in ("train", "valid", "test", "challenge")] == [196, 18, 40, 24]
    assert len({r.family for r in batches["challenge"]}) == 24
    assert sum(r.gold == 0 for r in batches["challenge"]) == 12
    (tmp_path / "daily" / f"{SUNDAY}.json").write_text("[]")
    with pytest.raises(ValueError, match="daily snapshot"):
        pipeline.prepare(tmp_path, SUNDAY, SUNDAY)
    (source / "challenge.json").write_text("[]")
    with pytest.raises(ValueError, match="challenge snapshot"):
        pipeline.prepare(tmp_path, SUNDAY, SUNDAY)
    (source / "train.json").write_text("[]")
    with pytest.raises(ValueError, match="input changed"):
        pipeline.prepare(tmp_path, SUNDAY, SUNDAY)


@pytest.fixture
def simulated(monkeypatch):
    calls = []

    def fake_experiment(model, parent, out, splits, lock_fd):
        calls.append(parent)
        ids = adapter(out / "adapter", f"candidate-{len(calls)}")

        def fake_infer(model, path, rows):
            labels = [r.gold for r in rows]
            if path != out / "adapter" or len(calls) > 1:
                labels[0] = 0
            return labels, [], 1.0

        monkeypatch.setattr(weekly, "infer", fake_infer)
        results = weekly.compare(model, parent, out / "adapter", splits["test"], splits["challenge"])
        return {"training": {"steps": 98, "seconds": 1}, "candidate": ids, "results": results}

    monkeypatch.setattr(pipeline, "experiment", fake_experiment)
    return calls


def test_register_once_then_keep_after_tie_and_recover_report(tmp_path, reference, simulated):
    root = tmp_path / "history"

    def tick(offset):
        return pipeline.tick(root, None, reference, SUNDAY + timedelta(days=offset))

    assert tick(0)["active"] == str(SUNDAY)
    (root / "latest.md").unlink()
    assert tick(0)["action"] == tick(6)["action"] == "daily"
    assert (root / "latest.md").exists()
    assert len(list((root / "daily").glob("*.json"))) == 34
    assert tick(8)["blockers"] == ["no_gain"]
    assert tick(8)["active"] == str(SUNDAY)
    parent = root / "runs" / str(SUNDAY) / "adapter"
    assert simulated == [reference / "126", parent]
    with pytest.raises(ValueError, match="clock"):
        tick(0)
    (parent / weekly.WEIGHTS).write_text("changed")
    with pytest.raises(ValueError, match="registered model"):
        tick(14)
    assert len(simulated) == 2


def test_crash_retry_and_overlapping_invocations(tmp_path, reference, simulated, monkeypatch):
    root = tmp_path / "history"
    root.mkdir()
    with (root / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        with pytest.raises(BlockingIOError):
            pipeline.tick(root, None, reference, SUNDAY)
    with monkeypatch.context() as context:
        def interrupt(*args):
            raise RuntimeError("interrupted")

        context.setattr(pipeline, "experiment", interrupt)
        with pytest.raises(RuntimeError):
            pipeline.tick(root, None, reference, SUNDAY)
        assert not list((root / "runs").iterdir())
        assert json.loads((root / "status.json").read_text())["action"] == "failed"
    assert pipeline.tick(root, None, reference, SUNDAY)["action"] == "trained"
    assert len(simulated) == 1


@pytest.mark.parametrize("metric", ["false_selections", "missed", "wrong_sentence", "invalid"])
def test_reject_even_if_total_improves(metric):
    def result(correct):
        subset = dict(false_selections=0, missed=0, wrong_sentence=0)
        return {"total": {"correct": correct, "invalid": 0}, "regression": subset, "challenge": subset.copy()}

    results = {"previous": result(55), "candidate": result(57)}
    results["base"] = result(43)
    results["base"]["total"]["invalid"] = 1
    assert not weekly.blockers(results)
    results["candidate"]["total" if metric == "invalid" else "challenge"][metric] = 1
    assert weekly.blockers(results)
