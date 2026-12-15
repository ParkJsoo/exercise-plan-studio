# 계획과 상담이 처리되는 위치

[프로젝트 소개](../../README.md) · [English](../en/technical-architecture.md) · [로컬 실행](getting-started.md)

React와 TypeScript로 만든 작업실이 브라우저에서 기간 계획을 만들고 검토하며 상담 안내문과 PDF를 생성합니다. FastAPI는 선택한 체성분 결과지를 읽거나 기존 유산소 검사기를 사용할 때 관여합니다.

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

[시작 화면](../../frontend/src/main.tsx)을 표시한 뒤 브라우저의 유휴 시간이나 작업 버튼에 포인터·초점이 닿는 시점에 편집기를 요청합니다. 데이터 절약 모드나 3G 이하의 느린 연결이 감지되면 실제 선택까지 기다립니다. 요청 중에 작업을 선택해도 한 번만 불러옵니다. 첫 진입 때 연결이 끊기면 새로고침 후 다시 선택하세요. 기존 검사기는 별도로 불러옵니다.

PDF를 만들 때만 앱 서버에서 글꼴 처리 모듈과 두 개의 한글 글꼴 파일을 받습니다. 성공한 뒤에는 같은 페이지에서 글꼴을 재사용합니다. 각 PDF에는 원본 글꼴을 통째로 넣습니다. 글자 너비와 텍스트 복사에 필요한 유니코드 표는 마지막 쪽까지 그린 뒤 글꼴별로 사용한 글자만 기록합니다. 브라우저의 `CompressionStream`으로 두 글꼴을 비동기로 압축합니다. 이 기능이 없거나 압축이 실패하면 pdf-lib로 압축합니다. 도중에 다른 확정판으로 바꾸면 이전 요청은 취소됩니다.

빌드할 때 PDF 엔진과 글꼴 처리 모듈을 분리합니다. 라이브러리 고지문은 배포 폴더의 `licenses/pdf-components.txt`와 `licenses/dependencies.md`에 있습니다.

## 로컬 API가 관여하는 작업

- [체성분 입력](../../frontend/src/studio/BodyInput.tsx)에서 자동 읽기를 요청하면 [로컬 API](../../backend/app/body_input.py)가 `POST /api/v1/body-input/read`로 받은 원본을 [Swift 리더](../../backend/app/body_reader.swift)에 전달합니다. 반환값은 확인 전 후보입니다. [지원 형식과 수기 입력](body-input.md)을 참고하세요.
- [앱 진입점](../../frontend/src/main.tsx)은 `?legacy=1`에서 [기존 유산소 검사기](../../frontend/src/app.tsx)를 엽니다. [FastAPI](../../backend/app/main.py)는 예제 재생과 선택적 [Ollama 원문 추출](../../backend/app/llm_parser.py)을 구분한 뒤 [기존 검사 규칙](../../backend/app/rules.py)을 적용합니다. 기간 계획과 상담은 이 모델을 호출하지 않습니다.
- 유산소 검사기의 현재 [규칙집](../../rulesets/0.2.0.json)은 `0.2.0`입니다. 이전 버전을 지정한 요청은 거부됩니다. 구조화 요청은 `ruleset_version`을 생략하거나 현재 버전을 사용하세요. INT-02는 외부 척도의 범위 판정을 보류하며 명시된 단위 충돌은 따로 표시합니다.
