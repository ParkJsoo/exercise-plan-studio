<h1 align="center">운동상담 스튜디오</h1>

<p align="center">
  <a href="README.en.md">English</a> ·
  <a href="#빠른-시작">빠른 시작</a> ·
  <a href="public-docs/ko/index.md">사용 안내</a> ·
  <a href="public-docs/ko/technical-architecture.md">기술 구조</a>
</p>

**운동상담 스튜디오**는 운동을 시작하는 성인을 위한 한국어 웹 앱입니다. 대화에서 확인한 목표와 생활 여건을 바탕으로 일주일 운동계획 초안을 만듭니다.

운동을 처음 시작할 때는 계획표만 보고 **왜 이 운동을 골랐는지, 일정이 달라지면 무엇을 바꿔야 할지** 알기 어렵습니다. 그래서 계획을 받은 뒤에도 대화를 이어 가며 운동의 목적을 묻고, 여러 대안을 비교해 직접 선택할 수 있도록 설계했습니다.

<p align="center">
  <a href="public-docs/ko/first-consultation.md"><img src="public-docs/assets/screenshots/tasks.png" width="740" alt="운동상담 스튜디오 홈. 운동계획 상담을 바로 시작하거나 체성분 결과를 살펴볼 수 있습니다."></a>
</p>

## 주요 기능

- **[개인 운동계획](public-docs/ko/first-consultation.md)** — 운동 목표와 경험, 가능한 요일과 시간, 장소와 장비를 바탕으로 일주일 계획을 만듭니다.
- **[대화로 수정하고 비교하기](public-docs/ko/plan-chat.md)** — 운동을 고른 이유를 묻고, 특정 날짜의 운동량을 바꾸거나 여러 대안의 차이를 확인합니다. 변경 전후의 운동량과 예상 시간을 보고 적용할 수 있습니다.
- **[체성분 상담](public-docs/ko/body-input.md)** — 결과지 없이 지표의 뜻을 물어보거나, 직접 확인한 측정값을 날짜별로 비교합니다. 설명만 듣고 마쳐도 됩니다.

처음 상담한 내용과 변경을 적용한 계획은 [브라우저에 암호화해 저장](public-docs/ko/storage.md)하고 나중에 다시 열 수 있습니다. 기기 간 자동 동기화와 비밀번호 복구는 지원하지 않습니다.

## 빠른 시작

Node.js 22.12 이상과 npm이 필요합니다. [저장소를 내려받은 뒤](public-docs/ko/getting-started.md) 프로젝트 루트에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[로컬 앱 열기](http://127.0.0.1:5174/) · [첫 계획 만들기부터 저장까지](public-docs/ko/first-consultation.md) · [로컬 AI 설정](public-docs/ko/getting-started.md#로컬-ai-설정)

## 작동 방식

기본 상담과 계획 작성에는 API 키나 별도 모델이 필요하지 않습니다. **React와 TypeScript**로 만든 웹 앱이 브라우저에서 운동계획을 구성하고, 계획이 바뀔 때마다 운동 시간과 입력한 제한 조건을 다시 확인합니다.

선택 기능인 **로컬 AI**는 같은 컴퓨터에서 FastAPI와 Ollama를 통해 질문에 맞는 설명과 다음 질문을 고릅니다. AI를 사용할 때는 [통합 앱](public-docs/ko/getting-started.md#선택-api-설치)을 실행하세요. 개발 서버와 통합 앱은 저장 공간이 다릅니다.

## 사용 범위

개인 계획은 현재 불편한 증상과 운동 제한이 모두 없다고 확인한 만 18세 이상 성인을 위한 초안입니다. 증상이나 제한이 있거나 확실하지 않으면 계획 작성을 보류합니다. 자동 검사는 제한을 놓칠 수 있으며, 운동 가능 여부와 최종 계획은 전문가가 확인합니다.

전문가는 별도의 [상담 도구](public-docs/ko/index.md#전문가용-상담-도구)에서 1~8주 계획을 검토·확정하거나 한 번의 상담으로 안내문을 만들 수 있습니다. 앱과 PDF는 한국어로 제공됩니다. 아래 예시는 가상 사례로 만들었습니다.

[2주 계획서 예시](public-docs/assets/sample-outputs/plan.pdf) · [실천 안내문 예시](public-docs/assets/sample-outputs/consultation.pdf) · [추가 확인 안내문 예시](public-docs/assets/sample-outputs/memo-guide.pdf)

---

[검증 방법과 한계](public-docs/ko/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions) · [저작권과 이용 범위](public-docs/ko/license.md) · [제3자 고지](public-docs/ko/third-party-notices.md)
