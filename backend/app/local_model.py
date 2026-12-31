"""Local Ollama transport. No HTTP route or interview policy dependencies."""
import os

import httpx

MODEL = "qwen3:4b-instruct-2507-q4_K_M"
# Only these locally evaluated tags may receive a note. The quote-only
# path keeps its original model and port independently of the writer.
WRITERS = ("gemma4:e4b", "qwen3.5:9b", MODEL, "qwen3:8b-q4_K_M", "qwen3:14b-q4_K_M")


def select_model(tags: dict, *, write: bool) -> str:
    configured = os.environ.get("STUDIO_WRITING_MODEL", "").strip() if write else MODEL
    if configured and configured not in WRITERS:
        raise ValueError
    if not isinstance(tags, dict) or not isinstance(tags.get("models"), list):
        raise ValueError
    for name in ((configured,) if configured else WRITERS):
        entries = [tag for tag in tags["models"] if isinstance(tag, dict) and tag.get("name") == name]
        if len(entries) != 1:
            continue
        entry = entries[0]
        details = entry.get("details")
        if (entry.get("remote_model") or entry.get("remote_host") or not isinstance(details, dict)
                or details.get("format") not in ("gguf", "safetensors")):
            continue
        return name
    raise ValueError


async def generate(text: str, prompt: str, schema: dict, *, write: bool = False,
                   verify_completion: bool = False, num_predict: int = 600) -> tuple[str, str]:
    port = os.environ.get("STUDIO_OLLAMA_PORT", "11434")
    if write:
        port = os.environ.get("STUDIO_WRITING_PORT", port)
    if not 1 <= int(port) <= 65535:
        raise ValueError
    url = f"http://127.0.0.1:{int(port)}"
    async with httpx.AsyncClient(trust_env=False, timeout=28) as client:
        tags = await client.get(url + "/api/tags")
        tags.raise_for_status()
        model = select_model(tags.json(), write=write)
        response = await client.post(url + "/api/chat", json={
            "model": model, "stream": False, "format": schema,
            **({"think": False} if model != MODEL else {}),
            "messages": [{"role": "system", "content": prompt}, {"role": "user", "content": text}],
            "options": {"temperature": 0, "num_predict": num_predict, "num_ctx": 4096},
        })
        response.raise_for_status()
        result = response.json()
        if not isinstance(result, dict) or result.get("done_reason") == "length":
            raise ValueError
        if verify_completion and (result.get("model") != model or result.get("done") is not True
                                  or result.get("done_reason") != "stop" or "error" in result):
            raise ValueError
        message = result.get("message")
        if not isinstance(message, dict) or not isinstance(message.get("content"), str):
            raise ValueError
        return message["content"], model
