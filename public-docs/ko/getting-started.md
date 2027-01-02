# 설치와 로컬 AI 설정

[프로젝트](../../README.md) · [내 운동계획](index.md#내-운동계획) · [전체 문서](index.md) · [English](../en/getting-started.md)

<details>
<summary>이 문서의 목차</summary>

- [설치와 실행](#설치와-실행)
- [선택 API 설치](#선택-api-설치)
- [로컬 AI 설정](#로컬-ai-설정)

</details>

앱과 PDF는 한국어입니다. **혼자 일주일 계획을 만들고 수정·저장하려면** Node.js 22.12 이상과 npm을 준비하고 [웹 앱만 실행](#설치와-실행)하세요. 기본 설명과 계획 조정은 설치 후 인터넷이나 API 키 없이도 가능합니다.

**로컬 AI로 설명을 고르려면** 처음부터 통합 앱을 사용하세요. 5174에서 저장한 개인 기록은 8002로 자동 이전되지 않습니다. [저장 위치 확인](storage.md)

| 필요한 기능 | 설치 순서 | 접속할 주소 |
|---|---|---|
| 개인 계획·대화 수정·저장·PDF | [웹 앱](#설치와-실행) | [5174 홈](http://127.0.0.1:5174/) |
| Mac에서 결과지 자동 읽기 | [선택 API 설치](#선택-api-설치) | [8002 홈](http://127.0.0.1:8002/) |
| 로컬 모델로 설명과 다음 질문 선택 | [선택 API 설치](#선택-api-설치) → [로컬 AI 설정](#로컬-ai-설정) | [8002 홈](http://127.0.0.1:8002/) |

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

[홈](http://127.0.0.1:5174/)에서 **운동계획 상담 바로 시작**을 누르고 [첫 상담](first-consultation.md)을 따라 해 보세요.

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

**[통합 앱 홈](http://127.0.0.1:8002)을 여세요.** 5174의 개발 서버를 거치면 상담 AI 요청의 출처 검사에서 403 오류가 발생합니다. 웹 소스를 수정한 뒤에는 다시 빌드하세요. 주소나 포트가 바뀌면 브라우저 저장소도 달라집니다.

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

다른 터미널에서 모델 하나를 받고 설치한 태그를 확인하세요. 아래 예시의 다운로드 용량은 약 2.5 GB이며 버전에 따라 달라집니다.

```sh
ollama pull qwen3:4b-instruct-2507-q4_K_M
ollama list
```

모델이 여러 개면 [지원 목록](../../backend/app/local_model.py) 순서대로 설치된 로컬 모델을 찾습니다. 특정 모델을 쓰려면 통합 앱을 시작하는 터미널에서 API 실행 전에 `export STUDIO_WRITING_MODEL=qwen3:4b-instruct-2507-q4_K_M`처럼 지정하세요. Ollama 기본 포트는 11434입니다. 포트가 다르면 `STUDIO_OLLAMA_PORT`로 지정하세요. `STUDIO_WRITING_PORT`가 설정돼 있으면 그 값을 우선 사용합니다.

### 3. 연결 확인

[통합 앱 홈](http://127.0.0.1:8002/)에서 [일주일 계획](first-consultation.md)을 열고 **이 기기의 AI로 설명 고르기**를 켭니다. 걷기가 든 회차에서 “걷기는 왜 들어가 있나요?”라고 직접 입력하세요. 모델이 설명을 선택하면 답변에 **로컬 AI**가 표시됩니다. 숫자가 든 질문이나 변경 요청은 브라우저가 처리할 수 있어 연결 확인에 적합하지 않습니다.

처음에는 모델을 불러오는 데 시간이 걸릴 수 있습니다. 연결되지 않으면 웹 앱과 API, Ollama가 같은 컴퓨터에서 실행 중인지 확인하고 포트와 모델 태그를 대조하세요. AI 옵션을 끄고 기본 설명과 질문으로 계속할 수 있습니다. [전송 항목과 주의점](first-consultation.md#로컬-ai를-켜면)

[첫 상담에서 운동계획까지 →](first-consultation.md)
