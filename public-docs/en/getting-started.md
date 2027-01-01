# Installation and local AI setup

[Project](../../README.en.md) · [All guides](index.md) · [한국어](../ko/getting-started.md)

<details>
<summary>On this page</summary>

- [Install and start](#install-and-start)
- [Optional API setup](#optional-api-setup)
- [Local AI setup](#local-ai-setup)
- [First exercise](#first-exercise)
- [Keyboard navigation](#keyboard-navigation)
- [Save and reopen](#save-and-reopen)

</details>

The interface and PDFs are in Korean. Planning, review, single visits and PDF export need only Node.js 22.12 or later and npm. After installation, these features work offline without an API key.

| What you need | Setup | Where to open the app |
|---|---|---|
| Interview, edits, comparisons and PDFs | [Web app](#install-and-start) | [Home on 5174](http://127.0.0.1:5174/) |
| Automatic report reading on Mac | [Optional API](#optional-api-setup) | [Home on 8002](http://127.0.0.1:8002/) |
| Local model for explanations and visit handouts | [Optional API](#optional-api-setup) → [Local AI](#local-ai-setup) | [Home on 8002](http://127.0.0.1:8002/) |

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

From [home](http://127.0.0.1:5174/), choose **운동계획 상담 바로 시작** and follow the [first consultation](first-consultation.md). Use [consultation tools](http://127.0.0.1:5174/?view=tools) for a [single visit](consultation.md) or the [two-week plan exercise](practice.md).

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

**Open the [combined app home](http://127.0.0.1:8002).** Through the development server on port 5174, consultation AI requests fail the origin check with a 403 error. Rebuild after changing the web source. A different host or port has separate browser storage. To move plans or single visits from consultation tools, create an [encrypted backup](storage.md#move-editable-work-between-devices) at the original address first.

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

In another terminal, download only the model you need. The approximate download sizes below were observed on a Mac and can vary by version.

| Goal | Command | Download |
|---|---|---|
| Use the demo model for **AI로 안내문 작성** (drafting) | `ollama pull gemma4:e4b` | 9.5 GB |
| Use one model for both drafting and **로컬 AI로 정리** (excerpts) | `ollama pull qwen3:4b-instruct-2507-q4_K_M` | 2.5 GB |

Run `ollama ls` to check installed tags. The default port is 11434. With both models installed, the app defaults to Gemma for drafting and Qwen3 for excerpts.

Set `STUDIO_OLLAMA_PORT` before starting the API to select the local Qwen3 4B server for excerpts, question location and tool selection. Drafting, body composition topic classification and follow-up selection use the same port by default. Set `STUDIO_WRITING_PORT` to override the port for those last three features only.

### 3. Check with a synthetic note

In the [combined app home](http://127.0.0.1:8002/?view=tools), choose **메모로 상담 시작**. Enter the [consultation example](consultation.md#draft-a-guide-from-conversational-notes) and select **AI로 안내문 작성**. Look for the local model name above the draft. Loading the model can take longer on the first request. Omit real names, contact details and private records.

- If the connection fails, check that the web app, local API and Ollama are running on the same computer. Check ports and installed model tags. If a new model will not download, check the Ollama version too. You can keep the note and continue with the browser’s default fields.
- To pin a drafting model, set `STUDIO_WRITING_MODEL` before starting the API. See [supported models and ports](consultation.md#optional-local-ai-assistance) for the complete list.

## First exercise

[Personal exercise interview](first-consultation.md) · [Create a two-week plan](practice.md) · [Import a plan](practice.md#import-an-existing-plan)

## Keyboard navigation

[Tab order and skip links](practice.md#keyboard-navigation) · [Small screens](practice.md#small-screens-and-measurements)

## Save and reopen

[Personal history and workspace storage](storage.md) · [Back up and restore on another device](storage.md#move-editable-work-between-devices)

---

[Your first consultation and plan →](first-consultation.md)
