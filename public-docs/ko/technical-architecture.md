# 계획과 상담이 처리되는 위치

[프로젝트](../../README.md) · [설치와 개발](index.md#설치와-개발) · [사용 안내](index.md) · [English](../en/technical-architecture.md)

React와 TypeScript로 만든 웹 앱이 질문과 답변을 처리하고 일주일 운동계획을 구성합니다. [FastAPI](../../backend/app/main.py)는 체성분 자동 읽기와 로컬 모델을 쓸 때만 필요합니다. [실행 방법](getting-started.md)

## 구현 위치

| 단계 | 브라우저에서 하는 일 |
|---|---|
| [상담](../../frontend/src/studio/BodyChat.tsx) | [대화 상태](../../frontend/src/studio/bodyChat/session.ts)에서 입력, 확인 대기 중인 제안, 반영한 답변을 구분합니다. |
| [계획 준비](../../frontend/src/studio/personal/planBridge.ts) | 답변, 만 나이, 당일 상태를 대조합니다. 제한 단서가 남거나 필수 조건이 부족하면 생성을 보류합니다. |
| [일주일 계획](../../frontend/src/studio/personal/WeekPanel.tsx) | [계획 생성](../../frontend/src/studio/plan/generate.ts) 후 회당 시간, 가능한 요일, 주당 횟수와 [검사 결과](../../frontend/src/studio/plan/review.ts)를 확인합니다. |
| [계획 대화](../../frontend/src/studio/PlanReasonChat.tsx) | 운동 목적에 대한 질문과 변경 요청을 구분합니다. [대안](../../frontend/src/studio/plan/alternatives.ts)을 적용하기 전에 현재 계획과 변경 후의 예상 시간을 비교합니다. |
| [기록 열기](../../frontend/src/studio/personal/Library.tsx) | [저장 형식](../../frontend/src/studio/personal/recordsSchema.ts)을 검사하고 선택한 기록을 엽니다. 계획을 바꾸거나 PDF를 받으려면 현재 상태를 다시 확인합니다. |

## 기기에 남는 정보

[저장](../../frontend/src/studio/personal/records.ts)을 선택하면 상담과 선택한 계획이 같은 브라우저의 `localStorage`에 암호화됩니다. 키 이름은 `exercise-plan-studio.personal.v1`입니다. [Web Crypto](../../frontend/src/studio/encryption.ts)로 비밀번호에서 키를 유도하고 AES-GCM으로 암호화합니다. Web Locks로 쓰기를 조정하고 다른 탭에서 먼저 변경한 기록을 덮어쓰지 않습니다.

[상담 저장과 계획 저장](storage.md)은 포함하는 정보가 다릅니다. [PDF](../../frontend/src/studio/personal/DownloadPlan.tsx)는 브라우저에서 [회차별 운동표](../../frontend/src/studio/handoutRender.ts)로 생성하는 별도 파일입니다. 사이트 데이터를 지워도 이미 내려받은 파일은 남습니다.

## 선택 기능이 전송하는 정보

| 경로 | 입력과 결과 |
|---|---|
| [체성분 읽기](../../backend/app/body_input.py) · `POST /api/v1/body-input/read` | 자동 읽기를 요청할 때만 원본 파일을 같은 Mac으로 보냅니다. 날짜와 수치 후보는 직접 대조해야 합니다. [지원 형식](body-input.md) |
| [설명 주제](../../backend/app/consultation.py) · `POST /api/v1/consultation/body-topic`, `POST /api/v1/consultation/plan-topics` | 현재 질문에서 설명 주제를 고릅니다. 브라우저가 확인한 수치나 현재 계획을 바탕으로 설명합니다. |
| [다음 질문](../../backend/app/consultation_next.py) · `POST /api/v1/consultation/next` | 현재 답변과 질문 항목, 진행 상황, 일정이나 어려움에 관한 단서로 다음 질문과 원문 인용을 제안합니다. |

[로컬 AI](first-consultation.md#로컬-ai를-켜면)는 선택한 경우에만 사용합니다. 모델에 결과지 원본, 별도 입력한 측정값, 전체 계획이나 대화 이력을 보내지 않습니다. 직접 쓴 문장은 전송될 수 있으니 식별정보를 넣지 마세요. [서버](../../backend/app/local_http.py)는 상담 요청의 로컬 주소와 출처를 검사합니다. 모델은 운동 허가, 운동량과 저장 여부를 결정하지 않습니다.

[검증 방법과 한계 →](validation.md)
