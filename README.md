# 운동상담 스튜디오

[English](README.en.md) · [빠른 시작](#빠른-시작) · [첫 상담 따라 하기](public-docs/ko/first-consultation.md) · [전체 문서](public-docs/ko/index.md)

운동 목표와 가능한 시간을 이야기하면 성인은 혼자 **일주일 운동계획**을 받을 수 있습니다. 운동을 고른 이유를 묻고 대화로 분량을 바꾼 뒤 저장하세요. 전문가와 함께 1~8주 계획을 만들거나 체성분 설명만 듣고 마쳐도 됩니다.

> “걷기는 줄이고 스쿼트는 1세트로, 휴식은 45초로 바꿔 줘.”

스쿼트는 1세트로 기억하고, 걷기 시간과 휴식을 바꿀 운동만 묻습니다. 아래는 **6분**이라고 답하고 **벽 밀기**를 고른 예입니다. 첫 회차가 19분 54초에서 **17분 15초**로 줄어듭니다.

<p align="center">
  <a href="public-docs/assets/screenshots/chat-time.png"><img src="public-docs/assets/screenshots/chat-time.png" alt="걷기 시간을 묻는 화면에 6분 입력 예시가 보입니다" width="278" align="top"></a>
  <a href="public-docs/assets/screenshots/chat-rest.png"><img src="public-docs/assets/screenshots/chat-rest.png" alt="스쿼트와 걷기를 기억하고 휴식을 바꿀 운동을 묻습니다" width="278" align="top"></a>
  <a href="public-docs/assets/screenshots/chat-preview.png"><img src="public-docs/assets/screenshots/chat-preview.png" alt="걷기 7분에서 6분, 스쿼트 2세트에서 1세트, 벽 밀기 휴식 60초에서 45초로 변경" width="278" align="top"></a>
</p>

**이대로 적용**을 누르기 전까지 계획은 그대로입니다. 적용한 변경은 한 번에 되돌릴 수 있습니다. [여러 조건을 함께 바꾸는 법](public-docs/ko/plan-chat.md) · [원하는 대안이 없을 때](public-docs/ko/plan-chat.md#원하는-대안이-없을-때)

## 빠른 시작

Node.js 22.12 이상과 npm을 준비하고 [저장소를 내려받은](public-docs/ko/getting-started.md) 폴더에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[홈 열기](http://127.0.0.1:5174/) → **운동계획 상담 바로 시작**을 누르세요. 결과지나 API 키 없이 시작할 수 있습니다. 프로그램과 PDF는 한국어로 제공됩니다.

| 하고 싶은 일 | 시작할 곳 |
|---|---|
| 운동할 시간과 장소부터 정하기 | [운동계획 상담 바로 시작](public-docs/ko/first-consultation.md) |
| 체지방량과 체지방률의 차이 알아보기 | [체성분 상담 시작 또는 결과지 입력](public-docs/ko/body-input.md) |
| 기존 계획의 운동량과 휴식 대조하기 | [상담 도구 → 기존 계획 검토하기](public-docs/ko/plan-review.md) |
| 오늘 한 번의 상담으로 안내문 만들기 | [상담 도구 → 상담 시작 또는 메모로 상담 시작](public-docs/ko/consultation.md) |

## 로컬 AI로 할 수 있는 일

기본 상담, 계획 변경, 대안 계산과 PDF 생성은 브라우저에서 동작합니다. [같은 컴퓨터에 FastAPI와 Ollama를 연결](public-docs/ko/getting-started.md#로컬-ai-설정)하면 질문에 맞는 설명과 다음 질문을 고르거나 1회 상담 메모에서 안내문 초안을 작성할 수 있습니다.

- 계획의 수치와 시간은 브라우저가 계산합니다. 건강 상태와 제한, 운동 가능 여부, 최종 계획은 전문가가 확인합니다.
- 1회 상담의 **AI로 안내문 작성**과 **로컬 AI로 정리**는 입력한 메모 전체를 로컬 모델에 보냅니다. 이름, 연락처, 내부 기록은 제외하세요. [기능별 데이터 처리](public-docs/ko/technical-architecture.md)
- **내 계획 만들기 → 계획 저장**으로 개인 초안과 처음 상담한 대화를 함께 보관합니다. 홈의 **내 운동**에서 다시 여세요. 전문가와 만든 계획은 별도로 저장합니다. 기기 간 자동 동기화는 없습니다. [저장과 백업](public-docs/ko/storage.md)

## 화면과 결과물

아래 PDF는 서로 다른 합성 사례입니다. 계획서는 확정한 회차를, 안내문은 상담에서 함께 정한 내용만 담습니다.

| [2주 계획서](public-docs/assets/sample-outputs/plan.pdf) | [실천 안내문](public-docs/assets/sample-outputs/consultation.pdf) | [설명·추가 확인 안내문](public-docs/assets/sample-outputs/memo-guide.pdf) |
|---|---|---|
| 달력에서 회차를 찾아 운동 순서와 분량을 봅니다. | 언제 어디서 얼마나 걸을지 합의한 예입니다. | 운동을 정하지 않고 반복 횟수를 세는 기준을 설명합니다. |

[첫 화면 보기](public-docs/assets/screenshots/tasks.png) · [계획서 만들기 실습](public-docs/ko/practice.md) · [메모에서 안내문까지](public-docs/ko/consultation.md#구어체-메모로-안내문-초안-쓰기)

## 사용 범위

- 만 18세 미만은 기간 계획 자동 생성·확정과 1회 상담의 운동 행동 확정을 지원하지 않습니다. [재활 지시](public-docs/ko/rehabilitation.md)는 담당 전문가가 확인합니다.
- 자동 검사가 건강 제한을 놓칠 수 있습니다. 확정 전에 원문과 계획을 대조하세요. 실제 iOS·Android 기기에서 인쇄와 PDF 전달은 검증하지 않았습니다.

## 문서

[사용 안내 전체](public-docs/ko/index.md) · [기술 구조](public-docs/ko/technical-architecture.md) · [테스트와 한계](public-docs/ko/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions)

로컬 모델의 성능을 확인하려면 [질문 선택 실험](public-docs/ko/selector.md)과 [검색·도구 호출 비교](public-docs/ko/lab.md)를 참고하세요. 실험용 학습과 앱 사용은 별개입니다.

[저작권과 이용 범위](public-docs/ko/license.md) · [제3자 소프트웨어·글꼴 고지](public-docs/ko/third-party-notices.md)
