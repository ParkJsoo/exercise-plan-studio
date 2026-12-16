# Exercise Plan Studio

[English](README.en.md) · [빠른 시작](#빠른-시작) · [화면과 PDF](#화면과-결과물) · [기술 구조](#기술-구조) · [문서](#문서)

[저작권과 이용 범위](public-docs/ko/license.md) · [제3자 소프트웨어·글꼴 고지](public-docs/ko/third-party-notices.md) — 자체 개발 부분에 별도 공개 라이선스를 부여하지 않았습니다.

**트레이너와 건강운동관리사가 운동계획을 작성하고 검토하는 로컬 웹 앱입니다.** 회원의 일정·장비·운동 제한에 맞춰 1~8주 계획을 짜거나 기존 계획을 가져옵니다. 한 회차를 바꾸면 주간 운동량이 얼마나 달라질지 미리 비교할 수 있습니다.

별도 API 서버나 AI 모델 없이 브라우저에서 운동계획서와 1회 상담 안내문을 작성하고 PDF로 내보냅니다. 1회 상담에서 [로컬 AI 메모 정리](public-docs/ko/consultation.md)를 선택할 수도 있습니다.

## 데모

저항운동 6세트와 휴식은 그대로 두고 **예상 시간을 37분 54초에서 30분으로** 맞췄습니다. 걷기만 25분에서 17분 6초로 줄였습니다.

![걷기 시간을 늘리자 한도 초과가 표시되고, 세션 대안을 비교해 적용한 뒤 전체 계획을 재검토하는 과정](public-docs/assets/demo/session-review.gif)

[데모 따라 하기](public-docs/ko/getting-started.md#첫-실습) · [휴대폰 비교 화면](public-docs/assets/screenshots/mobile.png) · [완성된 계획서 PDF](public-docs/assets/sample-outputs/plan.pdf)

## 빠른 시작

Node.js 22.12 이상과 npm을 준비하고 저장소 루트에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[작업실 열기](http://127.0.0.1:5174) · [첫 실습 · 계획 생성부터 PDF까지](public-docs/ko/getting-started.md#첫-실습) · [선택 API 설치](public-docs/ko/getting-started.md#선택-api-설치)

## 주요 기능

- **일정 편집** — 일·주·월·기간 보기에서 같은 계획을 편집합니다. 한 곳에서 바꾼 운동량은 다른 보기에도 반영됩니다.
- **기간 전체 검토** — 자동으로 만든 일반 계획에서 한 번도 다루지 않은 운동 목적과 선호 운동이 빠진 이유를 확인합니다.
- **원문 대조** — 가져온 계획에 ‘걷기 15~20분’이라고 적혀 있으면 시간을 비워 둡니다. 전문가가 원문과 대조해 실제 운동 시간을 정합니다.
- **대안 비교** — 운동 교체, 회차 단축, 주간 일정 이동을 적용하기 전에 소요 시간과 주간 합계를 비교합니다. 일반 계획에서는 가능한 요일을 지정하고 회차 순서와 분량을 유지하면서 간격을 바꿔 볼 수 있습니다. 일반 운동은 카드와 입력한 운동 목적이 다르면 교체 전에 확인을 요청합니다.
- **회원에게 보여주기** — 확정본에서 회차를 고르면 운동 순서와 실행량, 휴식, 조절 조건을 전체 화면으로 함께 볼 수 있습니다. 운동 이름을 누르면 세부 안내로 이동합니다.
- **확정본 보존** — 초안을 수정해도 이전 확정본은 유지됩니다. 탭을 닫기 전에 [직접 저장하거나 작업별 자동 저장](public-docs/ko/getting-started.md#저장하고-다시-열기) 완료를 확인하세요.
- **1회 상담** — 함께 정한 행동이 있으면 실천 안내문을, 없으면 설명과 추가 확인 사항을 담은 안내문을 만듭니다.
- **[키보드 이동](public-docs/ko/getting-started.md#키보드로-이동하기)** — 넓은 화면에서 긴 입력란을 건너뛰고 계획 준비나 검토 의견으로 이동할 수 있습니다.

**휴대폰 화면에서 대안 비교하기**

![저항운동 6세트와 휴식을 유지하고 걷기를 17분 6초로 줄이는 휴대폰 너비의 비교 화면](public-docs/assets/screenshots/mobile.png)

## 화면과 결과물

![새 계획 작성, 기존 계획 검토, 1회 상담으로 나뉜 시작 화면](public-docs/assets/screenshots/tasks.png)

| [2주 일정 · PDF](public-docs/assets/sample-outputs/plan.pdf) | [첫 회차 실행표 · PDF](public-docs/assets/sample-outputs/plan.pdf) | [1회 상담 안내문 · PDF](public-docs/assets/sample-outputs/consultation.pdf) |
|---|---|---|
| [![운동일 네 번과 각 회차의 쪽수를 담은 달력](public-docs/assets/sample-outputs/plan-1.png)](public-docs/assets/sample-outputs/plan.pdf) | [![데모에서 확정한 저항운동 6세트와 걷기 17분 6초](public-docs/assets/sample-outputs/plan-2.png)](public-docs/assets/sample-outputs/plan.pdf) | [![월요일과 목요일 점심 뒤 실내에서 휴식 포함 8분 이내로 걷는 예시](public-docs/assets/sample-outputs/consultation.png)](public-docs/assets/sample-outputs/consultation.pdf) |

모든 화면과 PDF는 합성 사례입니다. 왼쪽 두 장은 데모에서 확정한 계획서의 일부이고, 오른쪽은 별도 상담에서 정한 점심시간 걷기 안내문입니다. 긴 운동명은 실행표 안에서 줄을 나누고, 긴 상담 실천 방법은 행동 번호로 별첨에 연결합니다.

## 기술 구조

```mermaid
flowchart TD
    P["계획 검토 · reviewKey"] --> F["선택한 확정본"]
    V["상담 검토 · visitKey"] --> F
    F --> H["공통 문서 · Handout"]
    H --> A["미리보기"]
    H --> D["PDF"]
```

[계획 모델](frontend/src/studio/model.ts)은 회원 정보, 계획 전체, 체성분 자료 버전과 검사 정책을 하나의 `reviewKey`로 묶습니다. 하나라도 달라지면 이전 검토로 확정하거나 이전 대안을 적용할 수 없습니다. 확정 직전에도 검사를 다시 실행합니다.

[상담](frontend/src/studio/visitModel.ts)은 별도의 `visitKey`로 검토 상태를 관리합니다. 두 경로 모두 선택한 확정본을 [공통 문서 형식](frontend/src/studio/handoutDocument.ts)으로 변환해 미리보기와 [PDF 생성](frontend/src/studio/handoutPdf.ts)에 사용합니다.

시작 화면이 열리면 브라우저가 한가한 동안 편집기를 미리 불러옵니다. 첫 PDF 생성 시 앱 서버에서 한글 글꼴 두 개를 받습니다. 브라우저에서 글꼴을 압축해 PDF에 넣고, 같은 화면에서 다른 판을 내보낼 때도 이미 받은 글꼴을 재사용합니다. 글꼴을 불러오지 못하면 연결을 확인하고 같은 확정본에서 다시 시도하세요.

[회차 단축](public-docs/ko/alternatives.md#회차를-시간-안에-맞추기)에서는 운동량과 휴식, 전환 시간을 합산합니다. 적용 전에 유지한 조건과 바뀐 분량을 보여 주고, 적용 후에는 다른 회차를 포함한 전체 계획을 다시 검사합니다.

## 기술 스택

| 역할 | 기술 |
|---|---|
| 화면과 계획·상담 로직 | React · TypeScript · Vite |
| 브라우저 저장과 PDF 생성 | localStorage · pdf-lib · fontkit |
| 선택 기능 | Python · FastAPI (체성분 결과지 자동 읽기, Ollama 상담 메모 정리) |
| 체성분 OCR | 같은 Mac에서 Swift · Vision · PDFKit |
| 테스트 | Playwright · pytest |

## 테스트와 한계

[GitHub Actions 실행 기록](https://github.com/ParkJsoo/exercise-plan-studio/actions)에서 커밋별 pytest, 타입 검사, 프로덕션 빌드와 Playwright 결과를 확인할 수 있습니다. [자동 검증 설정](.github/workflows/ci.yml) · [테스트 명령과 범위](public-docs/ko/validation.md)

- Chrome·Firefox·WebKit에서 PC·태블릿·휴대폰 너비로 계획과 상담을 확정하고 PDF 다운로드와 암호화 저장·복원을 확인했습니다. 실제 iOS·Android 기기의 인쇄와 PDF 전달은 검증하지 않았습니다.
- [수기 작성과 앱 사용 비교](public-docs/ko/validation.md#수기-작성과-앱-사용-비교)에서 초안과 PDF 완성 시간, 수정 항목 수를 기록할 수 있습니다. 실제 전문가의 시간 절감 효과는 아직 측정하지 않았습니다.

> **건강 메모의 표현에 따라 운동 제한을 놓칠 수 있습니다.** 확정 전 원문과 계획을 직접 대조하세요. 소프트웨어 검사는 임상적 안전성을 보증하지 않습니다.

- 18세 미만은 기간 계획 자동 생성·확정과 상담에서의 운동 행동 확정을 지원하지 않습니다. 재활 단계와 허용 범위는 담당 전문가가 확인합니다.
- 브라우저에 처음 저장할 때 계획과 상담에 쓸 저장소 비밀번호를 12자 이상으로 설정합니다. 자리를 비우기 전에 저장하고 **저장소 잠그기**를 누르세요. 저장소를 열면 15분 미사용 시 자동으로 잠기며 같은 사이트의 열린 저장소 탭에도 잠금이 적용됩니다. 분실한 비밀번호는 복구할 수 없습니다.
- 화면과 PDF는 한국어입니다. 기기 간 편집은 [암호화 백업·복원](public-docs/ko/getting-started.md#저장하고-다시-열기)으로 한 건 또는 저장본 전체를 옮길 수 있습니다. 자동 동기화는 없습니다. 공용 기기에는 실제 건강정보를 입력하지 마세요.

## 문서

- **계획과 상담** — [새 계획](public-docs/ko/plan-creation.md) · [기존 계획 검토](public-docs/ko/plan-review.md) · [대안 비교](public-docs/ko/alternatives.md) · [1회 상담](public-docs/ko/consultation.md)
- **회원 조건** — [장소와 장비](public-docs/ko/equipment.md) · [재활](public-docs/ko/rehabilitation.md) · [체성분 입력](public-docs/ko/body-input.md)
- **개발** — [실행과 저장](public-docs/ko/getting-started.md) · [구성도와 소스 코드](public-docs/ko/technical-architecture.md) · [검증](public-docs/ko/validation.md)
