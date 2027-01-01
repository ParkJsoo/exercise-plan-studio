# 운동계획 스튜디오

[English](README.en.md) · [빠른 시작](#빠른-시작) · [로컬 AI 설정](public-docs/ko/getting-started.md#로컬-ai-설정) · [PDF 예시](#화면과-결과물) · [문서](#문서)

**운동상담 스튜디오**는 내 체성분 결과를 이해하고 운동 목표와 여건을 정리하는 한국어 웹 앱입니다. 전문가 작업실에서는 1회 상담 안내문을 만들고 1~8주 운동계획을 작성·검토할 수 있습니다.

[**체성분 상담 시작**](public-docs/ko/body-input.md)에서 인바디 결과지의 수치를 확인하고 체지방량과 체지방률의 차이 등을 물어볼 수 있습니다. 결과지 없이도 운동 목표와 평소 활동을 문장으로 답할 수 있습니다. 답변을 확인하면 남은 질문을 이어갑니다. 로컬 AI를 켜면 모델도 다음 질문을 고를 수 있습니다. 이 화면에서는 개인별 처방이나 운동 허가를 제공하지 않습니다.

**요약·저장 → 전문가와 함께 보기 → 전문가와 운동계획 준비**에서 선택한 답변을 바탕으로 전문가와 계획 초안을 만들 수 있습니다. 체성분 수치는 따로 선택해야 포함됩니다. 초안을 열면 저장하지 않은 개인 대화는 사라집니다. [초안의 운동과 일정을 질문하기](public-docs/ko/body-input.md#초안의-운동과-일정을-질문하기)

기본 기능은 브라우저에서 실행됩니다. 같은 컴퓨터에 로컬 AI를 연결하면 1회 상담에서 회원의 질문과 요점, 먼저 확인할 내용을 제안받을 수 있습니다. 원문을 대조하고 회원과 합의한 내용을 확정하는 일은 전문가가 맡습니다.

[**LLM 실험 · 한국어 상담 메모에서 현재 질문 고르기**](public-docs/ko/selector.md) — 합성 메모 84건으로 Qwen3 4B를 LoRA로 학습했습니다. 별도 평가 40건에서 정답이 30건에서 35건으로 늘었습니다. 기존 규칙은 37건을 맞혔습니다. Python만으로 결과를 다시 채점하거나 [주간 학습과 모델 비교](public-docs/ko/selector.md#합성-메모를-추가해-주기적으로-학습하기)를 앱과 별도로 실행할 수 있습니다.

[**상담 화면에서 직접 검색과 AI 검색 비교**](public-docs/ko/lab.md#상담-화면에서-직접-검색과-ai-검색-비교) — 합성 질문 9건에서 두 경로 모두 기대한 근거를 찾았습니다. 안내문 확정과 전달 기록까지 AI 경로는 한 번 덜 눌렀고, 시간은 더 걸렸습니다.

[LLM 실험 대시보드와 실행 방법](public-docs/ko/lab.md)에서 학습 전후 오답, 문헌 검색과 상담 에이전트의 도구 호출을 비교할 수 있습니다. [대시보드 미리보기](public-docs/assets/screenshots/llm-dashboard.png)

## 상담 메모에서 안내문까지

> 팔굽혀펴기 여덟 개라 그랬는데 영상 보니 끝까지 내려간 건 다섯 개네요. 나머지도 횟수에 넣어도 되는 거예요?

**메모로 상담 시작 → AI로 안내문 작성**을 선택한 예시입니다. 초안에 인용된 여덟 개와 다섯 개를 원문과 대조하고, 각각 시도한 횟수와 끝까지 내려간 횟수임을 풀어 썼습니다. 실천할 행동을 정하지 않아 횟수를 세는 기준을 확인하도록 안내했습니다.

![합성 메모를 한 번 입력하고 원문 인용의 여덟 개와 다섯 개를 대조한 뒤 설명 안내문을 검토하고 확정하는 과정](public-docs/assets/demo/memo-guide.gif)

[초안 화면 크게 보기](public-docs/assets/screenshots/memo-draft.png) · [상담 따라 하기](public-docs/ko/consultation.md#구어체-메모로-안내문-초안-쓰기) · [수정한 안내문 PDF](public-docs/assets/sample-outputs/memo-guide.pdf)

## 운동계획 검토와 대안 비교

저항운동 6세트와 휴식은 그대로 두고 **예상 시간을 37분 54초에서 30분으로** 맞췄습니다. 걷기만 25분에서 17분 6초로 줄였습니다.

![걷기 시간을 늘리자 한도 초과가 표시되고, 세션 대안을 비교해 적용한 뒤 전체 계획을 재검토하는 과정](public-docs/assets/demo/session-review.gif)

[데모 따라 하기](public-docs/ko/getting-started.md#첫-실습) · [휴대폰 비교 화면](public-docs/assets/screenshots/mobile.png) · [완성된 계획서 PDF](public-docs/assets/sample-outputs/plan.pdf)

## 화면과 결과물

![개인 상담 홈의 체성분 결과지 입력과 운동 상담, 상담 기록 메뉴](public-docs/assets/screenshots/tasks.png)

| [2주 일정 · PDF](public-docs/assets/sample-outputs/plan.pdf) | [첫 회차 실행표 · PDF](public-docs/assets/sample-outputs/plan.pdf) | [합의한 실천 안내 · PDF](public-docs/assets/sample-outputs/consultation.pdf) |
|---|---|---|
| [![운동일 네 번과 각 회차의 쪽수를 담은 달력](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![데모에서 확정한 저항운동 6세트와 걷기 17분 6초](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![월요일과 목요일 점심 뒤 실내에서 휴식 포함 8분 이내로 걷는 예시](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

예시에는 모두 합성 자료를 썼습니다. 점심시간 걷기를 함께 정한 [실천 안내](public-docs/assets/sample-outputs/consultation.pdf)와 질문만 정리한 [설명·추가 확인 안내](public-docs/assets/sample-outputs/memo-guide.pdf)를 비교해 보세요.

## 빠른 시작

Node.js 22.12 이상과 npm을 준비하세요. **AI 상담을 사용하려면 [로컬 AI 설정](public-docs/ko/getting-started.md#로컬-ai-설정)에서 시작하세요.** 아래 명령은 AI 없이 브라우저 기능을 사용하는 방법입니다. 저장소 루트에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[개인 상담 홈](http://127.0.0.1:5174)에서 **결과지 입력**을 누르거나 예시 질문을 선택하세요. **요약·저장**으로 직접 보관한 상담은 같은 브라우저의 **상담 기록**에서 다시 열 수 있습니다.

[전문가 작업실](http://127.0.0.1:5174/?studio=1)에서 **상담 시작**을 누르고 기본 정보를 입력한 뒤 **면담 시작**을 누르세요. 기본 정보는 모두 선택 사항입니다. 이미 적어 둔 메모는 **메모로 상담 시작**에서 바로 정리할 수 있습니다.

- [로컬 AI 설정](public-docs/ko/getting-started.md#로컬-ai-설정) 후 **AI로 안내문 작성**은 문장 초안을 만들고, **로컬 AI로 정리**는 비어 있는 항목에 원문 인용을 제안합니다. 두 기능 모두 메모 전체를 같은 컴퓨터의 API와 Ollama로 보냅니다. 식별 정보와 내부 기록은 빼세요.
- [선택 API 설치](public-docs/ko/getting-started.md#선택-api-설치) 후 웹과 API를 함께 실행하면 [AI 상담 작업실](http://127.0.0.1:8002)과 Mac 체성분 결과지 자동 읽기를 사용할 수 있습니다. 별도 태블릿에서 PC의 모델을 원격으로 호출하는 기능은 지원하지 않습니다.
- [면담 중 다음 질문](public-docs/ko/consultation.md#면담-중-다음-질문)은 답변을 기록하면 자동으로 이어집니다. 같은 기기에 설정된 로컬 AI를 사용하며 연결되지 않아도 기본 질문으로 상담을 마칠 수 있습니다.
- [질문 근거와 운동 시간 확인](public-docs/ko/consultation.md#질문-근거와-운동-시간-확인)에서 대상과 원문 위치, 겹치는 운동의 합계와 제한을 대조할 수 있습니다.
- [상담에서 기간 운동계획 만들기](public-docs/ko/consultation.md#상담에서-기간-운동계획-만들기)로 확인한 여건을 이어받고, 목표와 주당 일정 등 필요한 조건을 더해 새 계획을 작성할 수 있습니다.
- [수행 기록으로 다음 계획 조정](public-docs/ko/plan-creation.md#수행-기록으로-다음-계획-조정)에서 실제로 달라진 분량을 선택해 다음 기간 초안을 만듭니다. 이전 확정본은 그대로 남습니다.

## 주요 기능

- **일정 편집** — 일·주·월·기간 보기에서 같은 계획을 편집합니다. 한 곳에서 바꾼 운동량은 다른 보기에도 반영됩니다.
- **기간 전체 검토** — 자동으로 만든 일반 계획에서 한 번도 다루지 않은 운동 목적과 선호 운동이 빠진 이유를 확인합니다.
- **원문 대조** — 가져온 계획에 ‘걷기 15~20분’이라고 적혀 있으면 시간을 비워 둡니다. 전문가가 원문과 대조해 실제 운동 시간을 정합니다.
- **대안 비교** — 운동 교체, 회차 단축, 주간 일정 이동을 적용하기 전에 소요 시간과 주간 합계를 비교합니다. 일반 계획에서는 가능한 요일을 지정하고 회차 순서와 분량을 유지하면서 간격을 바꿔 볼 수 있습니다. 일반 운동은 카드와 입력한 운동 목적이 다르면 교체 전에 확인을 요청합니다. 각 후보의 [차이와 장단점 묻기](public-docs/ko/body-input.md#적용-전에-차이와-장단점-묻기)에서 기존 계획을 유지하면 어떤지도 질문할 수 있습니다. 후보가 여럿이면 [우선하는 조건으로 비교](public-docs/ko/body-input.md#여러-후보-중-내-조건에-맞는-대안-묻기)할 수 있습니다. [원하는 대안이 없을 때](public-docs/ko/body-input.md#원하는-대안이-없을-때)는 이유를 묻고 다시 비교할 조건을 확인하세요.
- **회원에게 보여주기** — 확정본에서 회차를 고르면 운동 순서와 실행량, 휴식, 조절 조건을 전체 화면으로 함께 볼 수 있습니다. 운동 이름을 누르면 세부 안내로 이동합니다.
- **확정본 보존** — 초안을 수정해도 이전 확정본은 유지됩니다. 탭을 닫기 전에 [직접 저장하거나 작업별 자동 저장](public-docs/ko/getting-started.md#저장하고-다시-열기) 완료를 확인하세요.
- **1회 상담** — 함께 정한 행동이 있으면 실천 안내문을, 없으면 설명과 추가 확인 사항을 담은 안내문을 만듭니다.
- **[키보드 이동](public-docs/ko/getting-started.md#키보드로-이동하기)** — 넓은 화면에서 긴 입력란을 건너뛰고 계획 준비나 검토 의견으로 이동할 수 있습니다.

## 기술 구조

- **브라우저** — React와 TypeScript로 계획과 상담을 편집합니다. [계획](frontend/src/studio/model.ts)의 `reviewKey`와 [상담](frontend/src/studio/visitModel.ts)의 `visitKey`를 각각 대조해 수정 전 검토 결과가 현재 작업에 적용되지 않도록 합니다.
- **선택 기능** — [FastAPI](backend/app/consultation.py)가 Ollama에서 인용이나 문장 후보를 받아 검사합니다. 앱은 질문 주제에 맞춰 미리 준비한 확인 문구를 제시합니다. Mac에서 체성분 결과지를 읽을 때는 Swift와 Vision, PDFKit을 사용합니다.
- **결과물** — 선택한 확정판에서 [공통 문서](frontend/src/studio/handoutDocument.ts)를 만들어 화면과 [PDF](frontend/src/studio/handoutPdf.ts)에 사용합니다. 첫 PDF 생성 시 앱 서버에서 한글 글꼴을 받습니다.

## 테스트와 한계

**AI 초안에는 수치와 제한이 빠지거나 질문에 맞지 않는 문구가 들어갈 수 있습니다.** [원문 대조 방법](public-docs/ko/validation.md#상담-초안-검증)을 참고하세요. 메모나 수정 내용으로 모델을 자동 학습하지 않습니다. 건강 상태, 운동 허가, 현장 수행 결과와 회원의 합의는 직접 확인하세요.

[GitHub Actions 실행 기록](https://github.com/ParkJsoo/exercise-plan-studio/actions)에서 커밋별 pytest, 타입 검사, 프로덕션 빌드와 Playwright 결과를 확인할 수 있습니다. [자동 검증 설정](.github/workflows/ci.yml) · [테스트 명령과 범위](public-docs/ko/validation.md)

- Chrome·Firefox·WebKit에서 PC·태블릿·휴대폰 너비로 계획과 상담을 확정하고 PDF 다운로드와 암호화 저장·복원을 확인했습니다. 실제 iOS·Android 기기의 인쇄와 PDF 전달은 검증하지 않았습니다.
- [수기 작성과 앱 사용 비교](public-docs/ko/validation.md#수기-작성과-앱-사용-비교)에서 초안과 PDF 완성 시간, 수정 항목 수를 기록할 수 있습니다. 실제 전문가의 시간 절감 효과는 아직 측정하지 않았습니다.

> **건강 메모의 표현에 따라 운동 제한을 놓칠 수 있습니다.** 확정 전 원문과 계획을 직접 대조하세요. 소프트웨어 검사는 임상적 안전성을 보증하지 않습니다.

- 18세 미만은 기간 계획 자동 생성·확정과 상담에서의 운동 행동 확정을 지원하지 않습니다. 재활 단계와 허용 범위는 담당 전문가가 확인합니다.
- 전문가 작업실에 처음 저장할 때 계획과 방문 상담에 쓸 저장소 비밀번호를 12자 이상으로 설정합니다. 자리를 비우기 전에 저장하고 **저장소 잠그기**를 누르세요. 저장소를 열면 15분 미사용 시 자동으로 잠기며 같은 사이트의 열린 저장소 탭에도 잠금이 적용됩니다. 분실한 비밀번호는 복구할 수 없습니다.
- 화면과 PDF는 한국어입니다. 전문가 작업실의 기기 간 편집은 [암호화 백업·복원](public-docs/ko/getting-started.md#저장하고-다시-열기)으로 한 건 또는 저장본 전체를 옮길 수 있습니다. 자동 동기화는 없습니다. 공용 기기에는 실제 건강정보를 입력하지 마세요.

## 문서

- **계획과 상담** — [새 계획](public-docs/ko/plan-creation.md) · [기존 계획 검토](public-docs/ko/plan-review.md) · [대안 비교](public-docs/ko/alternatives.md) · [1회 상담](public-docs/ko/consultation.md)
- **회원 조건** — [장소와 장비](public-docs/ko/equipment.md) · [재활](public-docs/ko/rehabilitation.md) · [체성분 입력](public-docs/ko/body-input.md)
- **개발** — [실행과 저장](public-docs/ko/getting-started.md) · [구성도와 소스 코드](public-docs/ko/technical-architecture.md) · [검증](public-docs/ko/validation.md)

[저작권과 이용 범위](public-docs/ko/license.md) · [제3자 소프트웨어·글꼴 고지](public-docs/ko/third-party-notices.md) — 자체 개발 부분에 별도 공개 라이선스를 부여하지 않았습니다.
