# 로컬 설치와 실행

[프로젝트](../../README.md) · [전체 문서](index.md) · [English](../en/getting-started.md)

Node.js 22.12 이상을 준비하고 저장소 루트에서 실행하세요.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[웹 앱](http://127.0.0.1:5174/)에서 [직접 대조](body-input.md)할 수 있습니다. API 키와 AI 모델은 필요하지 않습니다.

## 선택 사항인 로컬 판독기

자동 읽기는 Swift와 Vision을 사용할 수 있는 Mac에서 지원합니다. Python 3.12를 준비하고 웹 의존성을 설치한 뒤 다른 터미널의 저장소 루트에서 실행하세요.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
```

[통합 앱](http://127.0.0.1:8002/)을 여세요. 개발용 5174에서도 로컬 프록시를 통해 판독할 수 있습니다. `GET /api/v1/health`는 서버 응답만 확인합니다. `POST /api/v1/body-input/read`는 파일에서 미확인 후보를 찾습니다. 서버가 응답해도 판독에 실패할 수 있습니다. 서버는 루프백 주소로만 실행하세요.

## 선택 사항인 문장 분석

직접 선택과 고정 설명은 그대로 사용할 수 있습니다. 문장 분석은 기본으로 꺼져 있습니다. [Ollama](https://docs.ollama.com/faq)와 로컬 모델 `qwen3:4b-instruct-2507-q4_K_M`이 준비된 환경에서만 아래 예시를 사용하세요. 모델은 동봉하거나 자동으로 내려받지 않습니다. [서버](../../backend/app/intent_api.py)가 확인하는 모델 digest는 `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`입니다.

1. 위와 같이 Python 환경을 준비하고 웹을 빌드하세요. 사용 중인 포트를 피하고 별도 터미널에서 로컬 전용 모델 서버를 실행하세요.

   ```sh
   OLLAMA_HOST=127.0.0.1:11448 OLLAMA_NO_CLOUD=1 OLLAMA_NUM_PARALLEL=1 ollama serve
   ```

2. 위의 일반 통합 서버 대신 다음 명령으로 실행한 뒤 [통합 앱](http://127.0.0.1:8002/)을 여세요.

   ```sh
   STUDIO_LOCAL_INTENT=1 AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
   ```

3. [사용법](body-input.md)에 따라 합성 자료로 먼저 확인하세요. 신뢰할 수 있는 개인 기기에서만 실행하고 디버그 로그와 외부 프록시를 끄세요. 포트, 모델 판 또는 설정이 다르면 직접 선택하세요.
