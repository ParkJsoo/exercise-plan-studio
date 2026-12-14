"use strict";

// An observer records checkpoints. No access to the plan, browser storage or a server.
const el = id => document.getElementById(id);
const limit = 1200;
const version = "workflow-v1";
const records = [];
const modeName = () => el("mode").selectedOptions[0].text;
let current, started, timer;
let dirty = false;

function assignment(number, step) {
  const studio = (number - 1) % 2 !== step;
  const variantB = (number - 1) % 4 >= 2 ? step === 0 : step === 1;
  return {
    method: studio ? "앱" : "수기",
    variant: variantB ? "B" : "A",
    date: variantB ? "2026-12-07" : "2026-12-14",
    age: variantB ? 36 : 35,
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - mid - 1]) / 2;
}

function render() {
  const results = el("results");
  const line = text => {
    const p = document.createElement("p");
    p.textContent = text;
    results.append(p);
  };
  results.replaceChildren();
  el("save").disabled = !records.length;
  el("mode").disabled = !!records.length;
  if (!records.length) return line("기록이 없습니다.");
  const complete = records.filter(row => row.outcome === "complete");
  const manual = complete.filter(row => assignment(row.number, row.step).method === "수기");
  const studio = complete.filter(row => assignment(row.number, row.step).method === "앱");
  const pairs = manual.flatMap(a => studio.filter(b => b.number === a.number).map(b => [a, b]));
  const attempted = name => records.filter(row => assignment(row.number, row.step).method === name).length;
  line(modeName() + " · 완료/시도　수기 " + manual.length + "/" + attempted("수기")
    + " · 앱 " + studio.length + "/" + attempted("앱"));
  line("두 방식 모두 완료한 " + pairs.length + "쌍 · 수기 − 앱 (양수이면 앱에서 감소)");
  if (pairs.length) {
    const difference = field => median(pairs.map(([a, b]) => a[field] - b[field]));
    line("차이의 중앙값　초안 " + difference("draft") + "초 · 전체 " + difference("total")
      + "초 · 수정 " + difference("edits") + "건");
  }
  if (studio.length) line("앱 완료 중 수정 0건　" + studio.filter(r => !r.edits).length + "/" + studio.length);
  const labels = {complete: "완료", missing: "누락", stopped: "중단", timeout: "시간 초과"};
  for (const row of records) {
    const {method, variant} = assignment(row.number, row.step);
    line(row.number + "번 " + (row.step + 1) + "차 · " + method + " " + variant + " · " + labels[row.outcome]
      + (row.draft === null ? "" : " · 초안 " + row.draft + "초") + " · 전체 " + row.total + "초"
      + (row.edits === null ? "" : " · 수정 " + row.edits + "건"));
  }
}

function prepare(number, step) {
  const {method, variant, age, date} = assignment(number, step);
  current = {number, step, draft: null, total: null, outcome: null, edits: null};
  el("notice").textContent = "";
  el("setup").hidden = true;
  el("task").hidden = false;
  el("load").disabled = true;
  el("identity").textContent = modeName() + " · " + number + "번";
  el("title").textContent = (step + 1) + "/2　" + method + " 작성 · 사례 " + variant;
  el("date").textContent = date;
  el("age").textContent = age;
  el("cancel").hidden = el("instructions").hidden = el("start").hidden = false;
  el("case").hidden = true;
  el("task").scrollIntoView();
}

el("prepare").onclick = () => {
  if (!el("number").reportValidity()) return;
  const number = el("number").valueAsNumber;
  const step = records.filter(row => row.number === number).length;
  if (step === 2) {
    el("notice").textContent = "이미 두 과제를 기록한 순번입니다.";
    el("notice").scrollIntoView();
    return;
  }
  prepare(number, step);
};

function tick() {
  const seconds = Math.min(limit, Math.floor((performance.now() - started) / 1000));
  el("elapsed").textContent = Math.floor(seconds / 60) + "분 " + seconds % 60 + "초";
  if (seconds === limit) end("timeout", limit);
  return seconds;
}

el("cancel").onclick = () => {
  current = null;
  el("task").hidden = true;
  el("load").disabled = el("setup").hidden = false;
  el("setup").scrollIntoView();
};
el("start").onclick = () => {
  el("cancel").hidden = el("instructions").hidden = el("start").hidden = el("score").hidden = true;
  el("case").hidden = el("controls").hidden = el("draft").disabled = false;
  el("finish").disabled = true;
  el("checkpoint").textContent = "";
  el("save").disabled = true;
  started = performance.now();
  tick();
  timer = setInterval(tick, 250);
};
el("draft").onclick = () => {
  const seconds = tick();
  if (seconds === limit) return;
  current.draft = seconds;
  el("checkpoint").textContent = "첫 초안 " + seconds + "초";
  el("draft").disabled = true;
  el("finish").disabled = false;
};
function end(outcome, seconds) {
  clearInterval(timer);
  current.total = seconds;
  current.outcome = outcome;
  el("controls").hidden = true;
  if (outcome) return commit();
  el("score").reset();
  el("score").hidden = false;
}
el("finish").onclick = () => {
  const seconds = tick();
  if (seconds < limit) end(null, seconds);
};
el("stop").onclick = () => {
  const seconds = tick();
  if (seconds < limit) end("stopped", seconds);
};
el("score").onsubmit = event => {
  event.preventDefault();
  current.outcome = el("outcome").value;
  current.edits = el("edits").valueAsNumber;
  commit();
};

function commit() {
  dirty = true;
  el("saved").hidden = true;
  records.push(current);
  const {number, step} = current;
  current = null;
  render();
  if (step === 0) return prepare(number, 1);
  el("task").hidden = el("load").disabled = el("setup").hidden = false;
  el("number").value = Math.max(...records.map(row => row.number)) + 1;
  el("results").scrollIntoView();
}

el("save").onclick = () => {
  const mode = el("mode").value;
  const link = document.createElement("a");
  link.download = "workflow-" + mode + ".json";
  link.href = URL.createObjectURL(new Blob([JSON.stringify({version, mode, records})], {type: "application/json"}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  el("saved").hidden = !dirty;
};
el("saved").onclick = () => {
  dirty = false;
  el("saved").hidden = true;
};

const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
function validate(row, batch) {
  const {number, step, draft, total, edits, outcome} = row;
  const scored = ["complete", "missing"].includes(outcome);
  if (Object.keys(row).sort().join() !== "draft,edits,number,outcome,step,total"
    || !integer(number, 1, 999) || !integer(step, 0, 1)
    || step !== batch.filter(other => other.number === number).length
    || !integer(total, 0, limit) || (total === limit) !== (outcome === "timeout")
    || (draft !== null && !integer(draft, 0, Math.min(total, limit - 1)))
    || (scored ? draft === null || !integer(edits, 0, 9999)
      : !["stopped", "timeout"].includes(outcome) || edits !== null)) {
    throw Error("순번 중복, 과제 순서 또는 값 오류");
  }
}
el("load").onchange = async () => {
  const pending = [...records];
  el("prepare").disabled = el("mode").disabled = el("load").disabled = true;
  try {
    for (const file of el("load").files) {
      if (file.size > 500000) throw Error();
      const data = JSON.parse(await file.text());
      if (data.version !== version || data.mode !== el("mode").value
        || !Array.isArray(data.records) || !data.records.length) throw Error();
      const previous = new Set(pending.map(row => row.number));
      for (const row of data.records) {
        if (previous.has(row.number)) throw Error("파일 간 순번 중복");
        validate(row, pending);
        pending.push(row);
      }
    }
    records.splice(0, records.length, ...pending);
    el("notice").textContent = "불러왔습니다. 이어서 기록하려면 해당 순번을 선택하세요.";
  } catch {
    el("notice").textContent = "불러오지 못했습니다. 파일 형식, 기록 구분, 중복 순번과 값을 확인하세요.";
  } finally {
    el("load").value = "";
    el("prepare").disabled = el("load").disabled = false;
    render();
  }
};
window.onbeforeunload = event => {
  if (dirty || (current && el("start").hidden)) {
    event.preventDefault();
    event.returnValue = true;
  }
};
render();
