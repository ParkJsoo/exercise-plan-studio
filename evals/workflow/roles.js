"use strict";

const get = id => document.getElementById(id);
const sheet = get("sheet");
const role = new URLSearchParams(location.search).get("role");
const roles = {
  observer: ["작성 과정 관찰", "작성자 순번을 적으세요. 각 과업마다 새 기록지를 열고 같은 순번을 사용하세요. 같은 기기에서 다른 사례로 방식을 바꿉니다."],
  reader: ["회원 역할의 안내문 읽기", "안내문만 읽고 덮어 주세요. 다른 자료나 작성자의 설명 없이 기억나는 내용을 먼저 적습니다."],
  expert: ["독립 전문가 검토", "원문·정정 사항과 결과물만 대조하세요. 작성 방식, 소요 시간과 다른 사람의 판단은 보지 않습니다."],
};
const field = name => sheet.elements.namedItem(name);
const questions = get("questions");
const follow = get("follow");
let dirty = false;

function line(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function choice(parent, name, label, options) {
  const select = line(line(parent, "label", label), "select", "");
  select.name = name;
  select.required = true;
  select.add(new Option("선택하세요", ""));
  for (const [key, text] of Object.entries(options)) select.add(new Option(text, key));
  if (parent !== get("identity") && !["outcome", "assistance"].includes(name))
    select.add(new Option("응답 생략", "skipped"));
  return select;
}

function note(parent, name, label) {
  const status = choice(parent, name + "Status", label, {answered:"직접 답하기", unknown:"모름"});
  status.value = "answered";
  const input = line(line(parent, "label", "답변"), "textarea", "");
  input.setAttribute("aria-label", label);
  status.onchange = () => {
    const writing = status.value === "answered";
    input.required = writing;
    input.disabled = input.parentElement.hidden = !writing;
  };
  input.name = name;
  input.required = true;
  input.maxLength = 600;
  input.rows = 3;
  return input;
}

function count(name, label, max = 9999) {
  const input = line(line(questions, "label", label), "input", "");
  input.name = name;
  input.type = "number";
  input.min = 0;
  input.max = max;
  return input;
}

// Within each block of four, balance the starting method and the case independently.
function assignment() {
  if (!field("number").validity.valid || !field("step").value) return null;
  const slot = (field("number").valueAsNumber - 1) % 4;
  const first = field("step").value === "1";
  return {
    method: (slot % 2 === 0) === first ? "manual" : "studio",
    variant: (slot < 2) === first ? "A" : "B",
  };
}

function prepareAssignment() {
  const identity = get("identity");
  line(identity, "h2", "과업 배정");
  choice(identity, "task", "과업", {visit:"1회 상담", plan:"기간 계획"});
  choice(identity, "step", "수행 순서", {1:"첫 번째", 2:"두 번째"});
  const order = line(identity, "p", "");
  order.className = "assignment";
  order.setAttribute("role", "status");
  function refresh() {
    const pair = assignment();
    order.textContent = pair ? (pair.method === "studio" ? "앱" : "기존 작성 방식") + " · 사례 " + pair.variant
      : "순번과 순서를 입력하면 방식과 사례가 표시됩니다.";
  }
  identity.addEventListener("input", refresh);
  refresh();

}

function observer() {
  line(questions, "h2", "과정과 결과");
  line(questions, "p", "사례 공개부터 누적한 초를 적으세요. 대기와 재시도도 포함합니다. 보지 못한 횟수와 시점은 비워 두고, 관찰한 0은 숫자로 적으세요.");
  const outcome = choice(questions, "outcome", "결과", {
    complete:"전달본 확인 완료", missing:"전달본에 필수 내용 누락", held:"확인 필요로 보류",
    timeout:"시간 초과", failed:"도구 오류로 종료",
  });
  count("draft", "첫 초안까지 (초)", 1200);
  count("review", "검토·확정까지 (초)", 1200);
  count("total", "전달본 확인 또는 종료까지 (초)", 1200).required = true;
  count("wait", "전체 중 기다린 시간 (초)", 1200);
  count("edits", "첫 초안 이후 수정 항목 수");
  count("help", "도움 요청 횟수");
  count("firstHelp", "첫 도움 요청까지 (초)", 1200);
  choice(questions, "assistance", "진행자가 도움을 제공했나요?", {yes:"예", no:"아니요", unknown:"미관찰"});
  count("omissions", "누락 항목 수");
  const reason = choice(questions, "reason", "보류·종료 사유", {
    information:"정보 부족·상충", time:"시간 부족", tool:"도구 문제", other:"기타", unknown:"미응답",
  });
  function update() {
    const finished = ["complete", "missing"].includes(outcome.value);
    field("omissions").required = finished;
    if (finished) reason.value = "";
    reason.required = !finished;
    reason.disabled = reason.parentElement.hidden = finished;
  }
  outcome.onchange = update;
  update();
  choice(questions, "reuse", "같은 방식의 재사용 의향", {
    yes:"있음", no:"없음", unsure:"아직 모름", unknown:"미응답",
  });
}

function reader() {
  line(questions, "h2", "1 · 기억나는 내용");
  const recall = note(questions, "recall", "안내받은 내용을 본인 말로 적어 주세요. 기억나지 않으면 ‘모름’을 선택하세요.");
  const lock = line(questions, "button", "첫 답변을 고정하고 다음 질문 보기");
  lock.type = "button";
  get("download").hidden = true;
  lock.onclick = () => {
    if (!valid()) return;
    if (recall.disabled) recall.value = "";
    recall.readOnly = true;
    field("recallStatus").disabled = true;
    lock.hidden = true;
    line(questions, "p", "첫 답변을 고정했습니다.");
    line(follow, "h2", "2 · 안내문을 다시 보고 확인");
    line(follow, "p", "첫 회차가 있다면 그 회차를 설명해 주세요. 시간에 관한 표기가 각각 무엇을 뜻하나요?");
    note(follow, "action", "무엇을 언제, 얼마나 하거나 누구에게 확인하면 될까요?");
    note(follow, "limits", "주의하거나 보류할 일은 무엇인가요? 알 수 없는 내용도 적어 주세요.");
    choice(follow, "correction", "처음 답변과 달라진 점이 있나요?", {
      yes:"있음", no:"없음", unsure:"잘 모르겠음",
    });
    choice(follow, "assisted", "질문을 읽어 주는 등 도움을 받았나요?", {yes:"예", no:"아니요"});
    get("download").hidden = follow.hidden = false;
    follow.scrollIntoView();
    field("actionStatus").focus({preventScroll:true});
  };
}

function expert() {
  line(questions, "h2", "항목별 판정");
  const ratings = {ok:"충족", revise:"수정 필요", hold:"자료 부족으로 판단 보류", na:"해당 없음"};
  line(questions, "p", "실제 분량이 맞는지와 상한이 전달됐는지를 따로 판단하세요. 예상 시간만으로 시간 상한을 대신할 수 없습니다. 운동을 제안하지 않은 설명 안내라면 처방은 해당 없음으로 표시하세요.");
  choice(questions, "fidelity", "질문·요청과 실제 분량 반영", ratings);
  choice(questions, "limits", "제한·미확인 사항 보존과 근거 범위", ratings);
  choice(questions, "clarity", "다음 행동과 확인 방법의 명확성", ratings);
  choice(questions, "prescription", "운동 처방의 적절성", ratings);
  note(questions, "reason", "판정 근거와 다시 확인할 내용");
}

function error(message, target) {
  get("notice").textContent = message;
  target.focus();
  return false;
}

function valid() {
  get("notice").textContent = "";
  if (!sheet.reportValidity()) return false;
  for (const el of sheet.querySelectorAll("textarea:required")) {
    if (!el.value.trim()) return error("공백만 입력할 수 없습니다.", el);
  }
  if (role !== "observer") return true;
  const result = field("outcome").value;
  const {draft, review, total, wait, help, firstHelp, omissions} = values();
  if ((review !== null && draft !== null && review < draft) || [draft,review,wait].some(time => time !== null && time > total))
    return error("초안, 검토, 종료 순서와 대기 시간을 확인하세요.", field("total"));
  if ((total === 1200) !== (result === "timeout"))
    return error("20분에 도달하면 시간 초과로 기록하세요.", field("total"));
  if (firstHelp !== null && (help === 0 || firstHelp > total))
    return error("도움 요청 횟수와 시점을 확인하세요.", field("firstHelp"));
  if ((result === "complete" && omissions !== 0) || (result === "missing" && !omissions))
    return error("완료 여부와 누락 항목 수가 맞지 않습니다.", field("omissions"));
  return true;
}

function values() {
  const data = {version:"roles-v2", role};
  for (const el of sheet.elements) {
    if (!el.name || el.closest("label").hidden) continue;
    data[el.name] = el.type === "number" ? (el.value === "" ? null : el.valueAsNumber) : el.value.trim();
  }
  return role === "observer" ? {...data, ...assignment()} : data;
}

if (Object.hasOwn(roles, role)) {
  const [title, instructions] = roles[role];
  get("heading").textContent = document.title = title;
  get("instructions").textContent = instructions;
  sheet.hidden = false;
  field("mode").onchange = () => {
    const practice = field("mode").value === "practice";
    const check = get("consent").querySelector("input");
    check.checked = false;
    check.required = !practice;
    check.disabled = get("consent").hidden = practice;
  };
  if (role === "observer") prepareAssignment();
  get("begin").onclick = () => {
    if (!sheet.reportValidity()) return;
    dirty = true;
    get("stop").hidden = false;
    for (const el of get("identity").querySelectorAll("input,select")) el.disabled = true;
    get("begin").hidden = true;
    get("download").hidden = questions.hidden = false;
    ({observer, reader, expert})[role]();
    questions.scrollIntoView();
  };
  get("stop").onclick = () => {
    dirty = false;
    sheet.reset();
    sheet.hidden = true;
    sheet.replaceChildren();
    get("stopped").hidden = false;
    get("stopped").scrollIntoView();
  };
} else {
  get("links").hidden = false;
}

// Chrome can scroll back to a focused number input during pointer-down,
// moving the submit button out from under the finger before pointer-up.
get("download").onmousedown = event => {
  if (document.activeElement?.matches('input[type="number"]')) event.preventDefault();
};
sheet.oninput = () => {
  dirty = true;
  get("saved").hidden = true;
  get("notice").textContent = "";
};
sheet.onsubmit = event => {
  event.preventDefault();
  if (sheet.hidden || get("download").hidden || get("download").disabled || !valid()) return;
  save(role === "observer" ? values() : {...values(), outcome:"complete"});
};

function save(data) {
  const link = document.createElement("a");
  link.download = [data.version, data.mode, role, data.packet, data.number, data.outcome].join("-") + ".json";
  // One response per page. The browser releases the URL on unload.
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:"application/json"}));
  link.click();
  for (const draft of sheet.querySelectorAll("textarea:disabled")) draft.value = "";
  get("stop").hidden = true;
  get("notice").textContent = "내려받은 파일을 확인하세요.";
  for (const el of sheet.elements) {
    if (el !== get("saved")) el.disabled = true;
  }
  get("saved").hidden = false;
  const retry = line(sheet, "button", "같은 파일 다시 받기");
  retry.type = "button";
  retry.onclick = () => link.click();
}
get("saved").onclick = () => {
  dirty = false;
  location.reload();
};
window.onbeforeunload = event => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
};
