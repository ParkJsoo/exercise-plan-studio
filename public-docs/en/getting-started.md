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
