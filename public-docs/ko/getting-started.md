# 설치와 로컬 AI 설정

[프로젝트](../../README.md) · [전체 문서](index.md) · [English](../en/getting-started.md)

<details>
<summary>이 문서의 목차</summary>

- [설치와 실행](#설치와-실행)
- [선택 API 설치](#선택-api-설치)
- [로컬 AI 설정](#로컬-ai-설정)
- [첫 실습](#첫-실습)
- [키보드로 이동하기](#키보드로-이동하기)
- [저장하고 다시 열기](#저장하고-다시-열기)

</details>

앱과 PDF는 한국어입니다. 일반 계획 작성·검토, 1회 상담과 PDF 생성에는 Node.js 22.12 이상과 npm만 필요합니다. 설치 후에는 인터넷 연결이나 API 키 없이 사용할 수 있습니다.

| 필요한 기능 | 설치 순서 | 접속할 주소 |
|---|---|---|
| 기본 상담·계획 수정·비교·PDF | [웹 앱](#설치와-실행) | [5174 홈](http://127.0.0.1:5174/) |
| Mac에서 결과지 자동 읽기 | [선택 API 설치](#선택-api-설치) | [8002 홈](http://127.0.0.1:8002/) |
| 로컬 모델로 설명 선택·1회 상담 안내문 작성 | [선택 API 설치](#선택-api-설치) → [로컬 AI 설정](#로컬-ai-설정) | [8002 홈](http://127.0.0.1:8002/) |

저장소 루트에서 필요한 경로 하나를 따라가세요. 처음 내려받는 경우 아래 명령을 사용합니다.

```sh
git clone https://github.com/ParkJsoo/exercise-plan-studio.git
cd exercise-plan-studio
```

## 설치와 실행

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[홈](http://127.0.0.1:5174/)에서 **운동계획 상담 바로 시작**을 누르고 [첫 상담](first-consultation.md)을 따라 해 보세요. [상담 도구](http://127.0.0.1:5174/?view=tools)에서는 [1회 상담](consultation.md)과 [2주 계획 실습](practice.md)을 진행할 수 있습니다.

## 선택 API 설치

로컬 AI 상담, 체성분 결과지 자동 읽기 또는 전체 테스트에는 Python 3.12 이상과 로컬 API가 필요합니다. 자동 읽기는 같은 Mac에서만 지원합니다. 아래 명령은 macOS와 Linux 셸 기준입니다. 저장소 루트에서 Python 의존성을 설치하세요.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
```

앱에서 API 기능을 쓰려면 Node.js와 npm으로 웹 앱을 빌드하고 FastAPI에서 함께 제공하세요. 이미 8002에서 API만 실행 중이라면 해당 서버와 동시에 같은 포트를 사용할 수 없습니다. 아래 명령으로 실행한 터미널은 열어 두세요. 테스트 서버는 Playwright가 따로 시작합니다.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

**[통합 앱 홈](http://127.0.0.1:8002)을 여세요.** 5174의 개발 서버를 거치면 상담 AI 요청의 출처 검사에서 403 오류가 발생합니다. 웹 소스를 수정한 뒤에는 다시 빌드하세요. 주소나 포트가 바뀌면 브라우저 저장소도 달라집니다. 상담 도구의 계획이나 1회 상담을 옮기려면 원래 주소에서 [암호화 백업](storage.md#다른-기기로-편집-자료-옮기기)을 먼저 만드세요.

[상태 응답](http://127.0.0.1:8002/api/v1/health)에서 `"status":"ok"`를 확인하세요. [로컬 API 문서](http://127.0.0.1:8002/docs)도 같은 서버에 있습니다.

## 로컬 AI 설정

먼저 [선택 API 설치](#선택-api-설치)에 따라 웹 앱과 API를 함께 실행하세요. 같은 컴퓨터에 [Ollama](https://ollama.com/download)를 설치하세요. **로컬 모델을 쓰는 데 유료 API 키가 필요하지 않습니다.** 설치와 모델 다운로드에는 인터넷이 필요합니다. 별도 태블릿이나 휴대폰에서 PC 모델을 호출할 수 없습니다.

### 1. 로컬 전용으로 실행

Ollama 서버가 이미 실행 중이면 [공식 설정 방법](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)에 따라 서버에 `OLLAMA_NO_CLOUD=1`을 적용하고 재시작하세요. 실행 중인 서버가 없다면 macOS나 Linux의 새 터미널에서 다음 명령으로 시작할 수 있습니다. 이 터미널은 열어 두세요.

```sh
OLLAMA_NO_CLOUD=1 ollama serve
```

Ollama 로그에서 `Ollama cloud disabled: true`를 확인하세요. 앱의 상태 응답은 FastAPI가 실행 중임을 보여 줍니다. 모델 연결은 다음 단계에서 별도로 확인합니다.

### 2. 사용할 모델 받기

다른 터미널에서 필요한 모델만 받으세요. 아래 용량은 Mac에서 확인한 다운로드 예시이며 버전에 따라 달라집니다.

| 원하는 기능 | 실행 명령 | 다운로드 |
|---|---|---|
| 데모와 같은 **AI로 안내문 작성** | `ollama pull gemma4:e4b` | 약 9.5GB |
| 모델 하나로 안내문 작성과 **로컬 AI로 정리** 모두 사용 | `ollama pull qwen3:4b-instruct-2507-q4_K_M` | 약 2.5GB |

`ollama ls`로 설치한 태그를 확인하세요. 기본 포트는 11434입니다. 두 모델을 모두 설치하면 기본 설정에서 작성에는 Gemma, 인용에는 Qwen3를 사용합니다.

API 시작 전에 `STUDIO_OLLAMA_PORT`를 지정하면 원문 추출·질문 위치 확인·도구 선택은 해당 포트의 Qwen3 4B를 사용합니다. 안내문 작성·체성분 주제 분류·다음 질문 선택도 기본적으로 같은 포트를 씁니다. 이 세 기능만 별도 서버에서 실행하려면 `STUDIO_WRITING_PORT`를 추가로 지정하세요.

### 3. 합성 메모로 확인

[통합 상담 도구](http://127.0.0.1:8002/?view=tools)에서 **메모로 상담 시작**을 누르고 [상담 예시](consultation.md#구어체-메모로-안내문-초안-쓰기)를 입력한 뒤 **AI로 안내문 작성**을 누르세요. 초안 위에 로컬 모델명이 표시되는지 확인합니다. 첫 실행은 모델을 불러오는 동안 더 걸릴 수 있습니다. 실제 이름·연락처·내부 기록은 입력하지 마세요.

- 연결 실패 시 웹 앱, 로컬 API, Ollama가 같은 컴퓨터에서 실행 중인지, 설치한 태그와 포트가 맞는지 확인하세요. 새 모델을 받지 못하면 Ollama 버전도 확인하세요. 메모를 유지한 채 기본 정리로 계속할 수 있습니다.
- 작성용 모델을 고정하려면 API 시작 전에 `STUDIO_WRITING_MODEL`을 설정하세요. [지원 모델과 포트](consultation.md#선택-기능--로컬-ai로-정리)에서 전체 목록을 확인할 수 있습니다.

## 첫 실습

[개인 운동 상담](first-consultation.md) · [상담 도구로 2주 계획 만들기](practice.md) · [기존 계획 불러오기](practice.md#기존-계획-읽기-실습)

## 키보드로 이동하기

[탭 순서와 건너뛰기](practice.md#키보드로-이동하기) · [작은 화면 사용법](practice.md#작은-화면과-체성분-자료)

## 저장하고 다시 열기

[개인 기록과 작업 저장](storage.md) · [기기 간 백업·복원](storage.md#다른-기기로-편집-자료-옮기기)

---

[첫 상담에서 운동계획까지 →](first-consultation.md)
