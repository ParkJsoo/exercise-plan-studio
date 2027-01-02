# Installation and local AI setup

[Project](../../README.en.md) · [My exercise plan](index.md#my-exercise-plan) · [All guides](index.md) · [한국어](../ko/getting-started.md)

<details>
<summary>On this page</summary>

- [Install and start](#install-and-start)
- [Optional API setup](#optional-api-setup)
- [Local AI setup](#local-ai-setup)

</details>

The app and PDFs use Korean. **To create, edit and save your weekly plan**, install Node.js 22.12 or later and npm and [run the web app](#install-and-start). After installation, basic explanations and edits work without internet access or an API key.

**To use local AI for explanations**, start with the integrated app. Personal records saved on port 5174 do not transfer automatically to port 8002. [Where records are stored](storage.md)

| What you need | Setup | Where to open the app |
|---|---|---|
| Personal plans, chat edits, saving and PDFs | [Web app](#install-and-start) | [Home on 5174](http://127.0.0.1:5174/) |
| Automatic report reading on Mac | [Optional API](#optional-api-setup) | [Home on 8002](http://127.0.0.1:8002/) |
| Local model for explanations and follow-up questions | [Optional API](#optional-api-setup) → [Local AI](#local-ai-setup) | [Home on 8002](http://127.0.0.1:8002/) |

Follow one path from the repository root. To get a fresh copy, run these commands.

```sh
git clone https://github.com/ParkJsoo/exercise-plan-studio.git
cd exercise-plan-studio
```

## Install and start

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

From [home](http://127.0.0.1:5174/), choose **운동계획 상담 바로 시작** and follow the [first consultation](first-consultation.md).

## Optional API setup

Local AI assistance, body composition report OCR and the full test suite require Python 3.12 or later and the local API. OCR runs only on the same Mac as the browser. Install the Python dependencies from the repository root in a macOS or Linux shell.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
```

For API features, use Node.js and npm to build the web app and serve it through FastAPI. If an API-only server already uses port 8002, the two servers cannot share that port. Keep this terminal open. Playwright starts its own servers for tests.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

**Open the [combined app home](http://127.0.0.1:8002).** Through the development server on port 5174, consultation AI requests fail the origin check with a 403 error. Rebuild after changing the web source. A different host or port has separate browser storage.

Check for `"status":"ok"` in the [health response](http://127.0.0.1:8002/api/v1/health). The same server provides [local API documentation](http://127.0.0.1:8002/docs).

## Local AI setup

First follow [optional API setup](#optional-api-setup) to run the web app and API together. Install [Ollama](https://ollama.com/download) on the same computer. **Local models require no paid API key.** Installation and model downloads need internet access. A separate tablet or phone cannot call the PC’s model.

### 1. Run in local-only mode

If Ollama is already running, follow the [official instructions](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features) to set `OLLAMA_NO_CLOUD=1` on the server and restart it. If no Ollama server is running, start one in a new macOS or Linux terminal and leave it open.

```sh
OLLAMA_NO_CLOUD=1 ollama serve
```

Check the Ollama logs for `Ollama cloud disabled: true`. The app’s health response confirms that FastAPI is running. Check model connectivity separately below.

### 2. Download a model

In another terminal, download a model and check the installed tag. This example requires about 2.5 GB, depending on the version.

```sh
ollama pull qwen3:4b-instruct-2507-q4_K_M
ollama list
```

If several models are installed, the app looks for a local model in [the supported order](../../backend/app/local_model.py). To choose one, set `export STUDIO_WRITING_MODEL=qwen3:4b-instruct-2507-q4_K_M` in the integrated app terminal before starting the API. The default Ollama port is 11434. Use `STUDIO_OLLAMA_PORT` for a different port. If set, `STUDIO_WRITING_PORT` takes precedence.

### 3. Check the connection

From the [integrated home page](http://127.0.0.1:8002/), open a [weekly plan](first-consultation.md) and enable **이 기기의 AI로 설명 고르기** (Use local AI to select explanations). Choose a session with walking and type “걷기는 왜 들어가 있나요?” (Why include walking?). Look for **로컬 AI** in the response. The browser may handle questions containing digits and edit requests itself, so avoid those for this check.

Loading the model can take longer on the first request. If the connection fails, verify that the app, API and Ollama are running on the same computer and check the ports and model tag. Turn off AI to continue with the default explanations and questions. [What gets sent](first-consultation.md#with-local-ai-enabled)

[Your first consultation and plan →](first-consultation.md)
