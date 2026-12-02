"""Send the same prompt to every model through Amazon Bedrock Converse and save what comes back.

Usage:  python generate.py                # all models without a saved result
        python generate.py opus-5.5 ergo  # only these slugs (re-runs them)

Each model gets one call with the identical user message from prompt.md: no system prompt,
no retries on content, no hand edits. Per model it writes:
  models/<slug>/response.md   the raw text reply
  models/<slug>/index.html    the ```html block extracted from the reply
  models/<slug>/meta.json     model id, date, latency, token usage, stop reason
Needs boto3 >= 1.35 (Converse API) and Bedrock access to the model ids below.
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import pathlib
import re
import sys
import time

import boto3
from botocore.config import Config

HERE = pathlib.Path(__file__).resolve().parent
REGION = "us-east-1"
MAX_TOKENS = int(os.environ.get("MAX_TOKENS", "32000"))  # raised per model only after a max_tokens cut-off

MODELS = {
    "opus-5.5": ("Claude Opus 5.5", "us.anthropic.claude-opus-5-5"),
    "gpt-6.2-astra": ("GPT-6.2 Astra", "us.openai.gpt-6.2-astra"),
    "amazon-ergo": ("Amazon Ergo 1.0", "us.amazon.ergo-1.0"),
    "kimi-3.1-pro": ("Kimi 3.1 Pro", "us.moonshotai.kimi-k3.1"),
}


def extract_html(text: str) -> str | None:
    blocks = re.findall(r"```(?:html|HTML)?\s*\n(.*?)```", text, re.S)
    blocks = [b for b in blocks if "<" in b]
    if blocks:
        return max(blocks, key=len).strip() + "\n"
    s = text.strip()
    if s.lower().startswith(("<!doctype", "<html")):
        return s + "\n"
    return None


def run(slug: str, prompt: str) -> str:
    name, model_id = MODELS[slug]
    out = HERE / "models" / slug
    out.mkdir(parents=True, exist_ok=True)
    client = boto3.client(
        "bedrock-runtime",
        region_name=REGION,
        config=Config(read_timeout=1800, retries={"max_attempts": 6, "mode": "adaptive"}),
    )
    t0 = time.time()
    r = client.converse(
        modelId=model_id,
        messages=[{"role": "user", "content": [{"text": prompt}]}],
        inferenceConfig={"maxTokens": MAX_TOKENS},
    )
    latency = round(time.time() - t0, 1)
    blocks = r["output"]["message"]["content"]
    text = "".join(b["text"] for b in blocks if "text" in b)
    (out / "response.md").write_text(text, encoding="utf-8")
    html = extract_html(text)
    if html:
        (out / "index.html").write_text(html, encoding="utf-8")
    meta = {
        "model": name,
        "modelId": model_id,
        "region": REGION,
        "date": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "latencySec": latency,
        "usage": r.get("usage"),
        "stopReason": r.get("stopReason"),
        "maxTokens": MAX_TOKENS,
        "htmlExtracted": bool(html),
        "htmlBytes": len(html.encode()) if html else 0,
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    return f"{slug}: {latency}s stop={meta['stopReason']} usage={meta['usage']} html={meta['htmlBytes']}B"


def main() -> None:
    prompt = (HERE / "prompt.md").read_text(encoding="utf-8").strip()
    slugs = sys.argv[1:] or [s for s in MODELS if not (HERE / "models" / s / "meta.json").exists()]
    with cf.ThreadPoolExecutor(len(slugs) or 1) as ex:
        futs = {ex.submit(run, s, prompt): s for s in slugs}
        for f in cf.as_completed(futs):
            try:
                print(f.result(), flush=True)
            except Exception as e:  # report and keep the other models going
                print(f"{futs[f]}: ERROR {e}", flush=True)


if __name__ == "__main__":
    main()
