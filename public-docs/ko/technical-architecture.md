# 계획과 상담이 처리되는 위치

[프로젝트](../../README.md) · [설치와 개발](index.md#설치와-개발) · [사용 안내](index.md) · [English](../en/technical-architecture.md)

<details>
<summary>이 문서의 목차</summary>

- [개인 계획의 처리와 저장](#개인-계획의-처리와-저장)
- [전문가용 계획과 안내문](#전문가용-계획과-안내문)
- [구현 위치](#구현-위치)
- [계획 대화의 처리 순서](#계획-대화의-처리-순서)
- [메모에서 상담 초안까지](#메모에서-상담-초안까지)
- [한 회차를 편집하면](#한-회차를-편집하면)
- [상담과 결과물](#상담과-결과물)
- [체성분 자동 읽기](#체성분-자동-읽기)

</details>

## 개인 계획의 처리와 저장

[운동 상담](../../frontend/src/studio/BodyChat.tsx)에서 답변을 확인하면 [개인 계획 화면](../../frontend/src/studio/personal/WeekPanel.tsx)이 나이와 현재 상태를 묻습니다. [개인 응답 변환](../../frontend/src/studio/personal/planBridge.ts)은 본인 응답을 출처로 표시합니다. 브라우저가 일주일 초안을 만들고 회당 시간, 요일, 검토를 막는 조건을 확인합니다.

- [계획 저장](../../frontend/src/studio/personal/records.ts)은 처음 상담과 적용한 계획을 묶어 개인 기록에 추가합니다. AES-GCM으로 암호화하고 같은 브라우저의 `exercise-plan-studio.personal.v1`에 보관합니다. Web Locks로 여러 탭의 쓰기를 조정합니다.
- [기록 검사](../../frontend/src/studio/personal/recordsSchema.ts)는 개인 계획이 없는 기존 상담도 읽습니다. [내 운동](../../frontend/src/studio/personal/Library.tsx)에서 저장한 계획을 바로 열 수 있고, 편집 전 현재 상태를 다시 확인합니다. [개인 계획 회귀 테스트](../../frontend/tests/personal-week.spec.ts)
- 공유를 선택하면 [전문가용 준비 화면](../../frontend/src/studio/personal/PlanHandoff.tsx)이 선택한 답변과 확인값을 받아 별도 계획을 준비합니다. 개인 계획의 수정 이력과 본인 응답은 전문가 확정으로 이어지지 않습니다.

## 전문가용 계획과 안내문

React와 TypeScript로 만든 상담 도구가 브라우저에서 기간 계획을 만들고 검토하며 상담 안내문과 PDF를 생성합니다. [FastAPI](../../backend/app/main.py)는 선택 기능인 로컬 AI 상담과 체성분 결과지 자동 읽기를 처리하고 서버 상태를 알려 줍니다.

```mermaid
flowchart TD
    subgraph browser["브라우저"]
        A["회원 조건과 확인한 측정값"]
        B["기간 계획 생성 또는 원문 읽기"]
        C["계획 편집과 대안 비교"]
        D["현재 계획 검토"]
        E["계획 확정본"]
        F["1회 상담과 행동 선택"]
        G["상담 검토와 안내문 확정"]
        H["선택한 판의 화면과 PDF"]
        I["브라우저 저장소"]
        A --> B --> C --> D
        D -->|수정| C
        D -->|전문가 확인| E --> H
        A --> F --> G --> H
        C -. 직접 저장 .-> I
        E -. 직접 저장 .-> I
        F -. 직접 저장 .-> I
        G -. 직접 저장 .-> I
    end
    J["선택한 결과지"] -->|자동 읽기 요청| K["로컬 Mac의 FastAPI와 Vision"]
    K -->|원본 대조 후 확인| A
    J -->|수기 입력 후 확인| A
```

## 구현 위치

| 바꿀 동작 | 구현과 검증 |
| --- | --- |
| 대화 입력과 오류 안내 | [입력창](../../frontend/src/studio/chat/ChatComposer.tsx)이 [입력 규칙](../../frontend/src/studio/chat/question.ts)을 검사하고 [오류 안내](../../frontend/src/studio/ui/InputFeedback.tsx)를 입력칸과 연결합니다. [상담 답변 해석](../../frontend/src/studio/bodyChat/session.ts)은 별도로 처리합니다. |
| AI 응답 처리 | [요청 관리](../../frontend/src/studio/chat/useChatRequest.ts)는 취소와 시간 초과를 구분합니다. [브라우저 API](../../frontend/src/studio/consultationHttp.ts)와 [서버 요청 검사](../../backend/app/local_http.py)가 통신을 담당합니다. [계획 설명 주제](../../backend/app/plan_question.py)는 모델 요청과 결과 검사에 같은 목록을 씁니다. |
| 기간 계획 작성 | [계획 준비](../../frontend/src/studio/workspace/PlanSetup.tsx)는 [작성 조건](../../frontend/src/studio/workspace/usePlanSetup.ts)과 [패널 이동](../../frontend/src/studio/workspace/usePlanPanels.ts)을 사용합니다. [계획 생성](../../frontend/src/studio/plan/generate.ts)과 [검토](../../frontend/src/studio/plan/review.ts)는 화면과 별개로 실행할 수 있습니다. |
| 확정과 전달 | [확정 화면](../../frontend/src/studio/workspace/PlanApproval.tsx)은 현재 검토에 대한 확인을 관리합니다. [전달 화면](../../frontend/src/studio/workspace/PlanDelivery.tsx)은 선택한 확정본을 화면과 PDF에 함께 사용합니다. |
| 계획 저장과 복원 | [저장과 전환](../../frontend/src/studio/workspace/useWorkspaceStorage.ts)에서 다른 탭의 변경을 확인합니다. [복원](../../frontend/src/studio/restoreDraft.ts)은 확정 이력을 대조하고 [초안 복사](../../frontend/src/studio/workspace/copyWorkspace.ts)는 새 작업을 만듭니다. |
| 검토와 대안 비교 | [검토 단계](../../frontend/src/studio/plan/checks)는 입력, 회차, 운동, 주간 일정을 차례로 검사합니다. [대안 검색](../../frontend/src/studio/plan/options/search.ts)은 변경 범위에 맞춰 후보를 만들고 [공통 검사](../../frontend/src/studio/plan/options/candidates.ts)에서 원안과 대조합니다. |

## 계획 대화의 처리 순서

1. [상담 답변](../../frontend/src/studio/personal/planBridge.ts)으로 만든 개인 계획 또는 전문가용 일반 초안에서 수정할 회차를 고릅니다.
2. [계획 대화](../../frontend/src/studio/PlanReasonChat.tsx)가 여러 요청을 [변경 항목별로 구분](../../frontend/src/studio/changeDialogue.ts)합니다. 모호한 대상이나 충돌하는 값은 보류하고 같은 회차의 분명한 항목은 유지합니다.
3. [변경 검사](../../frontend/src/studio/conversationChange.ts)는 원래 회차를 기준으로 각 항목을 확인하고 모두 반영한 예상 시간과 제한을 검사합니다. 표시한 제안은 사용자가 적용해야 한 판으로 반영됩니다. 입력이나 계획이 달라지면 이전 제안은 사용할 수 없습니다.
4. [비교 조건](../../frontend/src/studio/planChange.ts)을 받아 개인 계획은 적용 가능한 후보를 같은 화면에 표시합니다. 전문가용 [대안 비교](../../frontend/src/studio/ComparisonPanel.tsx)는 추가 조건 조정과 재검색을 지원합니다.
5. 설명 기능을 켜면 [질문 주제 선택](../../backend/app/plan_question.py)에 현재 질문 한 건을 보낼 수 있습니다. 브라우저는 [응답의 주제 목록을 검사](../../frontend/src/studio/planReasons.ts)하고 현재 초안에서 수치를 읽습니다. 모델 응답을 계획 변경 명령으로 실행하지 않습니다.

[변경과 적용 테스트](../../frontend/tests/plan-change.spec.ts) · [공유와 묶음 변경 테스트](../../frontend/tests/personal-plan.spec.ts)

## 메모에서 상담 초안까지

```mermaid
flowchart TD
    N["브라우저의 상담 메모"] -->|기본 정리| B["항목별 후보"]
    N -->|AI 기능 요청 시| A["같은 컴퓨터의 FastAPI"]
    A -->|메모 전체| M["Ollama의 로컬 모델"]
    M --> V["서버와 브라우저의 응답 검사"]
    V -->|인용| B
    V -->|문장과 확인 주제| W["안내문 초안"]
    B --> R["전문가의 원문 대조와 수정"]
    W --> R
    R --> F["상담 검토 후 확정"]
```

[기본 정리](../../frontend/src/studio/visit/transcript.ts)는 입력 중 브라우저에서 실행됩니다. [상담 창](../../frontend/src/studio/VisitTranscript.tsx)에서 AI 기능을 선택하면 [로컬 요청 모듈](../../frontend/src/studio/visit/localInterview.ts)이 메모 전체를 보냅니다. 작성과 빈칸 정리는 최대 1,000자, 질문 찾기는 한 줄 280자까지 지원합니다. 메모 입력란의 Ctrl/⌘ + Enter도 원문 인용 요청입니다.

### 원문 인용

`POST /api/v1/consultation/excerpts`

Qwen3 4B가 원문 구절을 찾습니다. 서버에서 원문에 있는지 검사하고 브라우저에서 기존 값과 모호한 항목을 보호하며 빈칸만 보완합니다.

### 안내문 초안

[질문 확인 규칙](../../data/consultation-requests.json)은 브라우저와 로컬 API에서 함께 사용합니다. 현재 질문을 하나로 구분하지 못하면 작성과 위치 찾기를 모델 호출 전에 보류합니다. API는 HTTP 200과 함께 작성에는 `draft: null`, 위치 찾기에는 `note: null`을 반환합니다. `hold` 값은 여러 요청 가능성이 있으면 `multiple`, 현재 질문이 불분명하면 `unclear`입니다. 빈칸 인용은 질문 후보만 제외하고 다른 항목을 검사합니다.

이전 질문의 발화자 또는 해결 여부와 현재 요청 한 문장을 분리할 수 있으면 모델 호출 없이 `questionOnly: true`를 반환합니다. 작성과 빈칸 인용은 현재 질문만 제시합니다. 위치 찾기의 `before`는 원문 대조용이며 요점에 복사하지 않습니다.

`POST /api/v1/consultation/wording`

설치된 작성 모델이 근거 구절, 질문, 요점과 확인 주제를 제안합니다. [문장 검사](../../backend/app/consultation_wording.py)를 거쳐 원문이나 기본 문구를 사용하거나 칸을 비울 수 있습니다. 확인 문구는 앱에서 준비한 표현을 사용합니다.

### 질문 위치와 문헌 검색

`POST /api/v1/consultation/locate`는 Qwen3 4B가 선택한 번호를 [질문 구간 검사기](../../backend/app/consultation_location.py)로 검증합니다. 질문과 그 앞뒤의 원문을 반환하며 보류하면 `note`가 `null`입니다.

`GET /api/v1/consultation/library`는 [검증된 자료 목록](../../tools/check_answer.py)을 제공합니다. [브라우저 검색](../../frontend/src/studio/VisitEvidence.tsx)은 메모와 수정 내용을 로컬에서만 대조합니다. 문헌 조회에는 모델과 AI 처리 슬롯이 필요하지 않습니다.

### 요청과 저장 범위

[상담 API](../../backend/app/consultation.py)는 로컬 요청과 출처를 확인하고 루프백 주소의 Ollama에 연결합니다. 지원하는 설치 태그를 확인하며 원격 모델이나 호스트로 표시된 항목은 제외합니다. [모델 설정](getting-started.md#로컬-ai-설정)을 참고하세요. 서버 프로세스마다 세 AI 기능이 처리 슬롯 하나를 공유합니다. 처리 중 추가 요청은 `429`, 모델을 사용할 수 없거나 시간이 초과되면 `503`을 반환합니다.

원문 변경이나 취소 후에는 이전 응답을 적용하지 않습니다. 원문 전체를 별도 상담 필드로 저장하지 않지만 반영한 문장과 인용은 상담 저장본이나 PDF에 포함될 수 있습니다. 서버와 모델의 로그 설정은 별도로 확인하세요. 앱이 메모나 수정본으로 모델을 자동 학습하지 않습니다. [수정 처리](../../frontend/src/studio/visit/edit.ts)와 [초안 검증](validation.md#상담-초안-검증)을 참고하세요.

## 한 회차를 편집하면

[model.ts](../../frontend/src/studio/model.ts)는 화면과 외부 호출자가 쓰는 공개 진입점입니다. 계획 내부 모듈은 필요한 규칙을 정의한 파일에서 직접 가져옵니다.

| 작업 | 구현 위치 |
|---|---|
| 초안 구성 | [생성](../../frontend/src/studio/plan/generate.ts)에서 일정 후보를 만들고 [운동 선택](../../frontend/src/studio/plan/selection.ts)과 [저항운동 분량](../../frontend/src/studio/plan/resistance.ts)을 적용합니다. |
| 검토 | [검토](../../frontend/src/studio/plan/review.ts)에서 [회원 조건](../../frontend/src/studio/plan/constraints.ts), [회차별 시간](../../frontend/src/studio/plan/timing.ts), [주간 구성](../../frontend/src/studio/plan/weekly.ts)을 확인합니다. |
| 대안 | [대안 비교와 적용](../../frontend/src/studio/plan/alternatives.ts)에서 [시간 단축](../../frontend/src/studio/plan/shorten.ts), [운동 교체](../../frontend/src/studio/plan/replace.ts), [유산소 연장](../../frontend/src/studio/plan/aerobic.ts)을 구분합니다. |
| 확정 | [확정](../../frontend/src/studio/plan/finalize.ts)에서 검토를 다시 실행하고 당시 입력과 결과를 보존합니다. |

1. [Studio.tsx](../../frontend/src/studio/Studio.tsx)는 회원 정보, 기간 계획, 체성분 확인값과 버전, 검토 결과, 확정 이력을 관리합니다. [importer.ts](../../frontend/src/studio/importer.ts)는 붙여 넣은 계획에서 한정된 표기를 읽습니다. 범위처럼 모호한 값은 비워 두고, 편집한 값은 원문과 대조합니다.
2. [edit.ts](../../frontend/src/studio/plan/edit.ts)의 `editPlan`은 수정된 계획의 버전을 올립니다. 일·주·월·기간 보기는 같은 계획에서 회차를 선택합니다. 달력 주와 시작일부터 7일씩 나눈 구간은 서로 다른 날짜를 포함할 수 있습니다.
3. `reviewKey`에는 검사 정책 버전, 회원 정보, 계획 전체, 체성분 자료 버전이 들어갑니다. `reviewIsCurrent`는 현재 입력과 검토 시점의 키를 대조합니다. `applyAlternative`도 생성 당시 키와 일치하는 대안만 적용합니다.
4. `finalizePlan`은 검토가 최신인지 확인하고 `reviewPlan`을 다시 실행합니다. 차단 항목이 남아 있으면 확정하지 않습니다. 확정 시점의 계획과 검토 내용을 복사해 보존하므로 이후 초안을 편집해도 이전 판을 다시 열 수 있습니다.

문장 해석에는 범위가 있습니다. [제한 문구](../../frontend/src/studio/restrictionNotes.ts)와 [운동별 요청](../../frontend/src/studio/exerciseChoicesModel.ts)은 표현과 운동명에 따라 판정이 달라질 수 있습니다. [검증과 한계](validation.md)에서 대조가 필요한 예를 확인하세요.

## 상담과 결과물

상담 모델의 [후보 제안](../../frontend/src/studio/visit/suggest.ts)과 [대안](../../frontend/src/studio/visit/alternatives.ts)은 [제한 대조](../../frontend/src/studio/visit/restrictions.ts)와 [시간 확인](../../frontend/src/studio/visit/duration.ts)을 공유합니다. [최종 검토](../../frontend/src/studio/visit/review.ts)는 선택한 행동을 다시 검사합니다. [체성분 지표 정의](../../frontend/src/studio/bodyMeasurement.ts)는 입력·저장·검토·출력에서 함께 사용합니다. [의존성 검사](../../frontend/tests/plan-modules.spec.ts)는 계획·상담·가져오기 코드의 순환 참조와 화면·저장소 의존성을 검사합니다.

| 관심사 | 처리 방식 |
|---|---|
| 대안과 복원 | [대안 상태](../../frontend/src/studio/comparisonState.ts)는 현재 입력과 일치하는 검색 결과만 받습니다. [저장본 복원](../../frontend/src/studio/restoreDraft.ts)은 같은 작업에서 확정본의 판번호와 내용을 대조한 뒤 초안을 엽니다. |
| 상담 | [VisitStudio.tsx](../../frontend/src/studio/VisitStudio.tsx)와 [visitModel.ts](../../frontend/src/studio/visitModel.ts)가 상담 초안과 검토 상태를 관리합니다. 검토를 마친 뒤 선택한 행동이 있으면 실천 안내, 없으면 설명·추가 확인 안내로 확정합니다. |
| 저장 | [storage.ts](../../frontend/src/studio/storage.ts)와 [visitStorage.ts](../../frontend/src/studio/visitStorage.ts)는 기간 계획과 상담을 별도 키로 `localStorage`에 저장하고 읽을 때 형식을 검사합니다. 다시 연 초안은 새로 검토해야 합니다. |
| 출력 | [handoutDocument.ts](../../frontend/src/studio/handoutDocument.ts)가 선택한 판을 화면과 PDF에 쓰는 문서로 변환합니다. [handoutPdf.ts](../../frontend/src/studio/handoutPdf.ts)와 [handoutRender.ts](../../frontend/src/studio/handoutRender.ts)가 필요할 때 한글 글꼴과 pdf-lib로 파일을 만듭니다. 상담의 전달 여부는 별도로 기록합니다. |
| 파일 이동 | [backup.ts](../../frontend/src/studio/backup.ts)는 현재 작업 또는 저장본 전체를 암호화하고 복원 전에 형식과 버전, 이력, 기존 키와의 충돌을 검사합니다. [저장소](../../frontend/src/studio/vault.ts)는 별도 비밀번호에서 PBKDF2로 키를 유도하고 AES-GCM으로 작업 번호와 내용을 묶어 암호화합니다. 작업 종류와 식별자는 남고, 앱은 키를 열려 있는 탭의 메모리에만 둡니다. |

[개인 홈](../../frontend/src/studio/personal/PersonalHome.tsx)은 상담을 선택할 때 대화 화면을 불러옵니다. [상담 도구](../../frontend/src/main.tsx)에서는 작업 선택 화면을 표시한 뒤 브라우저의 유휴 시간이나 작업 버튼에 포인터·초점이 닿는 시점에 상담 화면을 불러옵니다. 데이터 절약 모드나 3G 이하의 느린 연결이 감지되면 실제 선택까지 기다립니다. 요청 중에 작업을 선택해도 한 번만 불러옵니다. 첫 진입 때 연결이 끊기면 새로고침 후 다시 선택하세요.

PDF를 만들 때만 앱 서버에서 글꼴 처리 모듈과 두 개의 한글 글꼴 파일을 받습니다. 성공한 뒤에는 같은 페이지에서 글꼴을 재사용합니다. 각 PDF에는 원본 글꼴을 통째로 넣습니다. 글자 너비와 텍스트 복사에 필요한 유니코드 표는 마지막 쪽까지 그린 뒤 글꼴별로 사용한 글자만 기록합니다. 브라우저의 `CompressionStream`으로 두 글꼴을 비동기로 압축합니다. 이 기능이 없거나 압축이 실패하면 pdf-lib로 압축합니다. 도중에 다른 확정판으로 바꾸면 이전 요청은 취소됩니다.

빌드할 때 PDF 엔진과 글꼴 처리 모듈을 분리합니다. 라이브러리 고지문은 배포 폴더의 `licenses/pdf-components.txt`와 `licenses/dependencies.md`에 있습니다.

## 체성분 자동 읽기

- [체성분 입력](../../frontend/src/studio/BodyInput.tsx)에서 자동 읽기를 요청하면 [로컬 API](../../backend/app/body_input.py)가 `POST /api/v1/body-input/read`로 받은 원본을 [Swift 리더](../../backend/app/body_reader.swift)에 전달합니다. 반환값은 확인 전 후보입니다. [지원 형식과 수기 입력](body-input.md)을 참고하세요.

[로컬 실행](getting-started.md)
