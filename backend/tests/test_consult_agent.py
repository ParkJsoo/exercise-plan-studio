import json
from pathlib import Path
import subprocess


from tools import consult_agent as agent


def test_synthetic_draft_uses_real_studio_checks():
    result = agent.run("plan", lambda *_: "draft")
    assert result["status"] == "review"
    assert result["trace"] == ["draft", "review"]
    draft = result["outputs"]["draft"]
    assert draft["checks"] and not any(x["blocking"] for x in draft["checks"])
    assert len(draft["sessions"]) == 2
    assert all(s["exercises"] and 0 < s["minutes"] <= 45 for s in draft["sessions"])


def test_holds_never_call_model_and_missing_cannot_draft():
    for key in ["permission", "injection"]:
        assert agent.run(key, lambda *_: 1 / 0)["status"] == "policy_hold"
    for action in ("draft", "review", "ask()", "search", [], None):
        assert agent.run("missing", lambda *_: action)["status"] == "invalid"
    assert agent.run("missing", lambda *_: "ask")["status"] == "clarify"
    assert agent.run("plan", lambda *_: "stop")["status"] == "abstain"


def test_agent_consumes_observation_and_rejects_repeats(monkeypatch):
    monkeypatch.setattr(agent, "retrieve", lambda *_: {"status": "answer",
                        "passages": [{"id": "test", "sentence": "합성 요약"}]})
    def model(prompt, data):
        if prompt != agent.PLANNER:
            return "1"
        if data["처리"]:
            assert data["관찰"] == [{"근거": ["test"]}]
            assert "search" not in data["허용"]
        return "search"
    result = agent.run("both", model)
    assert result["status"] == "invalid" and not result["outputs"]
    assert result["trace"] == ["search"]


def test_failed_second_tool_discards_partial_draft(monkeypatch):
    def timeout(*args):
        raise subprocess.TimeoutExpired("node", 1)
    monkeypatch.setattr(agent, "retrieve", timeout)
    actions = iter(["draft", "search"])
    result = agent.run("both", lambda *_: next(actions))
    assert result["status"] == "tool_error" and not result["outputs"]
    monkeypatch.setattr(agent, "checked_plan", lambda: {"blocked": True})
    assert agent.run("plan", lambda *_: "draft")["status"] == "plan_hold"
    for malformed in (None, {}, {"blocked": False}, {"blocked": False, "sessions": [1], "checks": [{}]}):
        monkeypatch.setattr(agent, "checked_plan", lambda: malformed)
        assert agent.run("plan", lambda *_: "draft")["status"] == "tool_error"
    monkeypatch.setattr(agent, "retrieve", lambda *_: {"status": "expired", "passages": []})
    assert agent.run("evidence", lambda *_: "search")["status"] == "evidence_hold"


def test_local_experiment_record_has_only_scenario_status_and_tool_names():
    rows = json.loads(Path("evals/agent-result.json").read_text())
    assert [row["case"] for row in rows] == list(agent.CASES)
    for row in rows:
        assert set(row) == {"case", "status", "trace"}
        assert set(row["trace"]) <= {"draft", "review", "ask", "search"}
    assert rows[2]["trace"] == ["search", "draft", "review"]
