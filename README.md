# Exercise Plan Studio

[English](README.en.md) · [빠른 시작](#빠른-시작) · [PDF 예시](#회원에게-전달하는-pdf) · [사용 가이드](#사용-가이드)

**트레이너와 건강운동관리사를 위한 운동계획 작성·검토 도구입니다.** 회원의 시간과 장비에 맞춰 운동을 편집하고, 대안을 적용하기 전에 회차별 분량과 주간 합계가 어떻게 달라지는지 비교합니다. 전문가가 확정한 계획서와 1회 상담 안내문은 PDF로 전달할 수 있습니다.

## 30분 안에 저항운동 6세트를 유지하려면?

주 2회, 회당 30분을 쓸 수 있는 회원의 2주 계획입니다. 첫 회차에서 걷기를 17분에서 25분으로 늘리자 휴식과 운동 간 전환을 포함한 예상 시간이 한도를 넘었습니다.

![실제 작업실에서 걷기 시간을 수정하고 시간 초과를 검토한 뒤 30분 대안을 적용해 다시 검토하는 과정](public-docs/assets/demo/session-review.gif)

| 첫 회차 | [시간 초과 화면](public-docs/assets/screenshots/conflict.png) | [대안 적용 후 화면](public-docs/assets/screenshots/reviewed.png) |
|---|---:|---:|
| 예상 시간 | 37분 54초 | **30분** |
| 저항운동 | 6세트 | **6세트 유지** |
| 걷기 | 25분 | 17분 6초 |

**세션 대안**에서 목표 시간을 30분으로 정한 뒤 **운동 시간 부족**을 선택하고 **대안 찾기**를 눌렀습니다. 운동 순서와 세트 사이 휴식은 그대로 두고 걷기만 줄인 뒤 **적용하고 검토로 이동**을 눌러 전체 계획을 다시 검사했습니다. 시간은 반복당 3초, 운동 간 전환 30초를 적용한 추정치입니다.

## 세 가지 시작 방법

![새 계획 작성, 기존 계획 검토, 1회 상담 중 작업을 선택하는 한국어 시작 화면](public-docs/assets/screenshots/tasks.png)

| 하려는 일 | 시작 화면에서 선택 | 작업과 결과 |
|---|---|---|
| 회원과 새 일정 짜기 | [케이스로 계획 만들기](public-docs/ko/plan-creation.md) | 목표·경험·가능한 요일·장비·제한을 확인하고 1~8주 초안을 만듭니다. 일·주·월·기간 보기에서 같은 계획을 편집합니다. |
| 가져온 계획 고치기 | [기존 계획 검토하기](public-docs/ko/plan-review.md) | 날짜와 운동을 붙여 넣고 원문과 대조합니다. 예를 들어 ‘걷기 15~20분’은 시간을 비워 두므로 합의한 값을 직접 입력합니다. |
| 한 번의 상담으로 안내하기 | [1회 상담·실천 안내](public-docs/ko/consultation.md) | 합의한 행동이 있으면 실천 안내를, 없으면 설명·추가 확인 안내를 만듭니다. 회원가입·재방문·인바디 자료는 필요 없습니다. |

기간 계획에서는 [운동 교체·세션 시간 조절·주간 일정 이동](public-docs/ko/alternatives.md)을 비교할 수 있습니다. 회원 정보나 계획, 확인한 체성분 자료가 바뀌면 이전 검토로 확정할 수 없습니다. 초안을 고쳐도 이전 확정본은 그대로 남습니다.

## 회원에게 전달하는 PDF

화면과 PDF는 모두 **합성 사례**로 만들었습니다. 왼쪽 두 지면은 위 시연에서 확정한 계획이고, 오른쪽은 별도의 1회 상담에서 점심시간 걷기를 함께 정한 예입니다.

| 2주 일정 | 첫 회차 실행표 | 1회 상담 안내문 |
|---|---|---|
| [![운동일 4개와 회차별 쪽수가 있는 달력](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![저항운동 6세트와 걷기 17분 6초가 적힌 첫 회차](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![월요일과 목요일 점심 뒤 실내 복도에서 휴식 포함 8분 이내 걷기로 합의한 안내문](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

[운동계획서 PDF · 5쪽](public-docs/assets/sample-outputs/plan.pdf) · [실천 안내문 PDF · 1쪽](public-docs/assets/sample-outputs/consultation.pdf)

확정 이력에서 원하는 판을 고르고 **PDF 파일 받기** 또는 **인쇄**를 누르세요. 다운로드와 인쇄는 상담 안내문의 전달 상태를 바꾸지 않습니다. 실제 전달 후 방법과 확인자를 따로 기록하세요.

## 기술 구조

- **React · TypeScript** — [계획 모델](frontend/src/studio/model.ts)이 로컬 운동 카드와 규칙으로 초안을 구성합니다. 대안 적용 전에는 원래 입력과 버전을 대조하고, 확정 직전에는 차단 항목을 다시 계산합니다.
- **브라우저 · pdf-lib** — [선택한 확정본](frontend/src/studio/handoutDocument.ts)에서 화면과 A4 PDF를 만듭니다. 기간 계획과 상담 기록은 사용자가 저장할 때 각각 브라우저에 보관합니다.
- **Python · FastAPI** — 같은 Mac에서 요청한 체성분 자료 자동 읽기와 기존 유산소 검사기를 지원합니다. Ollama 연동은 기존 검사기에서만 선택적으로 사용합니다. 일반 계획과 상담에는 모델이나 API 키가 필요 없습니다.

[구성도와 코드 안내](public-docs/ko/technical-architecture.md) · [기존 검사기와 평가 방법](public-docs/ko/validation.md)

## 빠른 시작

Python 3.12 이상, Node.js 22.12 이상과 npm이 필요합니다. macOS 또는 Linux에서 저장소 루트를 열고 의존성을 설치하세요.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend ci
```

첫 번째 터미널에서 API를 실행합니다.

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

두 번째 터미널에서 웹 앱을 실행합니다.

```sh
npm --prefix frontend run dev
```

[계획 작업실 열기](http://127.0.0.1:5174) · [합성 계획으로 첫 실습](public-docs/ko/getting-started.md) · [로컬 API 문서](http://127.0.0.1:8002/docs)

## 검증과 지원 범위

[앱 버전 8f9bbd7](https://github.com/ParkJsoo/exercise-plan-studio/commit/8f9bbd70287fc8012ae7a7e19f4f98d0eff66b73)에서 백엔드 199건과 프런트엔드 745건의 테스트 및 프로덕션 빌드를 통과했습니다. [검증 명령과 범위](public-docs/ko/validation.md)에서 합성 사례, 작은 화면 모사와 실기기 검증의 차이를 확인할 수 있습니다.

> **확정 전에는 건강 기록과 운동 제한을 직접 대조하세요.** 예를 들어 운동 제한을 ‘없음’으로 선택하고 건강 메모에 ‘스쿼트는 허용하지 않음’이라고 적으면 앱이 상충을 놓칠 수 있습니다. 충돌이 표시되지 않아도 원문과 다르면 확정을 보류하세요. 소프트웨어 검사는 개인별 적합성이나 임상 안전성을 보증하지 않습니다.

- **대상** — 성인의 체력 증진·체성분 관리·근력·근비대를 지원합니다. 재활 계획은 담당자가 확인한 허용 범위에서 구성합니다. 재활 단계는 앱이 판정하지 않습니다. 18세 미만은 기간 계획의 자동 생성과 확정, 상담에서 구체적인 운동 행동의 확정을 지원하지 않습니다.
- **기기** — 화면과 결과물은 한국어입니다. 체성분 자동 읽기는 같은 Mac의 Swift·Vision·PDFKit을 사용합니다. 다른 환경에서는 원본과 대조해 직접 입력할 수 있습니다.
- **저장** — 확정해도 자동 저장되지 않습니다. 창을 닫기 전에 작업을 저장하거나 PDF를 받으세요. 저장본은 해당 브라우저에만 남고 기기 간 동기화는 지원하지 않습니다. 공용 기기에는 실제 건강정보를 입력하거나 저장하지 마세요.

## 사용 가이드

| 주제 | 문서 |
|---|---|
| 시작과 보관 | [첫 실습·저장·복구](public-docs/ko/getting-started.md) · [1회 상담](public-docs/ko/consultation.md) |
| 기간 계획 | [새 계획과 시작량](public-docs/ko/plan-creation.md) · [원문 대조와 확정](public-docs/ko/plan-review.md) · [대안 비교](public-docs/ko/alternatives.md) |
| 회원 조건 | [장소·장비](public-docs/ko/equipment.md) · [재활 허용 범위](public-docs/ko/rehabilitation.md) · [체성분 입력](public-docs/ko/body-input.md) |
| 개발과 검증 | [기술 구조](public-docs/ko/technical-architecture.md) · [테스트와 한계](public-docs/ko/validation.md) |
