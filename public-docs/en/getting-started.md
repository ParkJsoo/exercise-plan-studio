# Local setup

[Project](../../README.en.md) · [All guides](index.md) · [한국어](../ko/getting-started.md)

Use Node.js 22.12 or newer. Run these commands from the repository root.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

[Open the web app](http://127.0.0.1:5174/) for [manual entry](body-input.md). No API key or AI model is needed.

## Optional local reader

For automatic reading, use a Mac with Swift and Vision. Install Python 3.12 and run the following from another terminal in the repository root after installing frontend dependencies.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
```

Open [the integrated app](http://127.0.0.1:8002/). The optional API also supports development on port 5174 through its local proxy. `GET /api/v1/health` checks the API server only. `POST /api/v1/body-input/read` accepts a report file and returns unconfirmed candidates. The reader can fail even when the server is reachable. Keep the server on loopback.

## Optional sentence analysis

Direct selection and fixed explanations work independently. Sentence analysis is off by default. Use this example with [Ollama](https://docs.ollama.com/faq) and a locally installed `qwen3:4b-instruct-2507-q4_K_M`. The app neither bundles nor downloads weights. The [server](../../backend/app/intent_api.py) checks the digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`.

1. Prepare Python and build the web app as above. Check that the ports are free. Start a local-only model server in a separate terminal.

   ```sh
   OLLAMA_HOST=127.0.0.1:11448 OLLAMA_NO_CLOUD=1 OLLAMA_NUM_PARALLEL=1 ollama serve
   ```

2. Use this command in place of the regular combined server and open the [combined app](http://127.0.0.1:8002/).

   ```sh
   STUDIO_LOCAL_INTENT=1 AUDITOR_SERVE_WEB=1 .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002 --no-access-log
   ```

3. Follow the [guide](body-input.md) with synthetic inputs first. Use a trusted private computer with debug logging and external proxies disabled. If the port, model version or configuration differs, use direct selection.

## Optional evidence retrieval API

Prepare the same model and prepend `STUDIO_LOCAL_EVIDENCE=1` to the integrated server command. This feature is off by default. `POST /api/v1/report/evidence` accepts a [listed question](../../shared/claims.json), measurement date and the confirmed fields needed for that question. Retrieval and model selection receive no personal readings, dates, files or utterances. Sentence analysis has its own switch.

At startup the server checks the [release and digest](../../backend/app/evidence.py) and rebuilds the index in memory. For changes, review sentence support, source location, scope, exclusions, rights and question tests again, then update the edition and digest together. Rebuild the web app, restart the server and refresh. Previous input will be lost. A `412` indicates a catalog mismatch, `409` a busy model and `503` a configuration or connection issue. From the repository root run `.venv/bin/python -m pytest -q backend/tests/test_evidence.py` offline.

## Optional two-set comparison

To [compare first-week options](week.md) with the same local model, prefix the integrated server command with `STUDIO_LOCAL_WEEK=1`. Direct selection and time checks run in the browser.
