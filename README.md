# 운동상담 스튜디오

[English](README.en.md) · [빠른 시작](#빠른-시작) · [첫 계획 따라 하기](public-docs/ko/first-consultation.md) · [전체 문서](public-docs/ko/index.md)

**집에서 일주일에 두 번, 20분씩 운동할 수 있다면 무엇부터 할까요?** 운동 목표와 가능한 요일, 장소, 장비를 알려 주세요. 혼자서 일주일 운동계획을 만들고, 운동을 고른 이유를 물어본 뒤 내 일정에 맞게 바꿔 저장할 수 있습니다.

> “걷기는 왜 들어가 있나요?”
>
> “첫날 걷기는 6분, 스쿼트는 한 세트로 바꿔 줘.”

<p align="center">
  <a href="public-docs/assets/screenshots/week.png"><img src="public-docs/assets/screenshots/week.png" alt="첫날 운동 19분 54초와 회차 선택 버튼" width="274" align="top"></a>
  <a href="public-docs/assets/screenshots/changes.png"><img src="public-docs/assets/screenshots/changes.png" alt="걷기를 고른 이유와 첫날 걷기 6분, 스쿼트 1세트 변경 미리보기" width="274" align="top"></a>
  <a href="public-docs/assets/screenshots/reopen.png"><img src="public-docs/assets/screenshots/reopen.png" alt="저장한 계획에서 첫날 예상 시간 17분 30초 확인" width="274" align="top"></a>
</p>

예시에서는 첫날만 **19분 54초에서 17분 30초**로 줄었습니다. 미리보기에서 **이대로 적용**을 눌러야 바뀝니다. 두 번째 날은 그대로입니다.

## 빠른 시작

이미 설치했다면 [홈](http://127.0.0.1:5174/)에서 **운동계획 상담 바로 시작**을 누르세요. 처음이라면 Node.js 22.12 이상과 npm을 준비하고 [저장소를 내려받은 폴더](public-docs/ko/getting-started.md)에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

1. **[일주일 계획 받기](public-docs/ko/first-consultation.md)**　운동 여건에 답하고 **내 계획 만들기**를 누릅니다. 체성분 결과지나 API 키 없이 시작할 수 있습니다.
2. **[대화로 수정하기](public-docs/ko/plan-chat.md)**　회차를 고른 뒤 운동량을 바꾸거나 “15분으로 줄여 줘”라고 요청해 대안을 비교합니다.
3. **[저장하고 다시 열기](public-docs/ko/storage.md)**　**계획 저장**을 마치면 **상담으로 → ×**로 홈에 돌아갑니다. 같은 브라우저와 주소에서 **내 운동 → 비밀번호 입력 → 기록 열기 → 계획 열기**를 선택하세요. 기기 간 자동 동기화와 비밀번호 복구는 지원하지 않습니다.

개인 계획은 만 18세 이상이 현재 불편한 증상과 운동 제한이 모두 없다고 확인한 경우에 만드는 초안입니다. 상태가 불확실하거나 제한이 있으면 계획을 보류합니다. 자동 검사는 제한을 놓칠 수 있으며 운동 허가와 최종 확정은 전문가가 담당합니다.

## 체성분과 로컬 AI

- **[체성분 상담 시작](public-docs/ko/body-input.md)**에서 지표의 뜻만 물어봐도 됩니다. 본인이 확인한 수치로 설명을 듣고 운동 상담을 이어갈 수도 있습니다.
- **[로컬 AI](public-docs/ko/getting-started.md#로컬-ai-설정)**는 선택 사항입니다. 같은 컴퓨터에서 FastAPI와 Ollama를 연결하고 통합 앱을 열면 질문에 맞는 설명과 다음 질문을 고를 수 있습니다. 계획 생성, 시간 계산, 수정과 저장은 브라우저가 담당합니다. [입력 정보 처리 방식](public-docs/ko/technical-architecture.md)

## 전문가와 함께할 때

[답변을 골라 공유](public-docs/ko/first-consultation.md#전문가와-함께-진행하려면)하거나 홈의 **상담 도구**를 여세요. 전문가가 1~8주 계획을 검토하고 확정하거나 한 번의 상담으로 안내문을 만듭니다. 전문가 작업은 개인 기록과 따로 저장합니다.

- [기간 계획 실습](public-docs/ko/practice.md) · [기존 계획 검토](public-docs/ko/plan-review.md) · [2주 계획서 PDF](public-docs/assets/sample-outputs/plan.pdf)
- [1회 상담](public-docs/ko/consultation.md) · [실천 안내문 PDF](public-docs/assets/sample-outputs/consultation.pdf) · [추가 확인 안내문 PDF](public-docs/assets/sample-outputs/memo-guide.pdf)

앱과 PDF는 한국어로 제공되며 화면과 PDF 예시는 합성 자료입니다. 실제 iOS·Android 기기의 인쇄와 PDF 전달은 검증하지 않았습니다.

[전체 문서](public-docs/ko/index.md) · [테스트와 한계](public-docs/ko/validation.md) · [CI](https://github.com/ParkJsoo/exercise-plan-studio/actions) · [이용 범위](public-docs/ko/license.md) · [제3자 고지](public-docs/ko/third-party-notices.md)
