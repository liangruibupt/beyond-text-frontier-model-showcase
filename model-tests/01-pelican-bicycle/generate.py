"""Send the same prompt to every model through Amazon Bedrock Converse and save what comes back.

Usage:  python generate.py max                     # round "max": each model at its own output limit
        python generate.py max opus-5.5 amazon-ergo # only these slugs (re-runs them)
        MAX_TOKENS=32000 python generate.py 32k     # round "32k": the same cap for every model
        PROMPT=prompt.en.md python generate.py max-en amazon-ergo   # English prompt, max cap

Each model gets one call with the identical user message from prompt.md: no system prompt,
no retries on content, no hand edits. Per model it writes, under runs/<round>/<slug>/:
  response.md   the raw text reply
  index.html    the ```html block extracted from the reply
  meta.json     model id, date, latency, token usage, stop reason, maxTokens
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
MAX_TOKENS_OVERRIDE = os.environ.get("MAX_TOKENS")  # unset = each model's own limit
PROMPT_FILE = os.environ.get("PROMPT", "prompt.md")  # prompt.en.md = the English translation

# slug: (display name, Bedrock inference profile id, max output tokens Bedrock accepts for it)
# The limits are what Converse's ValidationException reported on 2026-12-02 for an oversized maxTokens.
MODELS = {
    "opus-5.5": ("Claude Opus 5.5", "us.anthropic.claude-opus-5-5", 128000),
    "gpt-6.2-astra": ("GPT-6.2 Astra", "us.openai.gpt-6.2-astra", 128000),
    "amazon-ergo": ("Amazon Ergo 1.0", "us.amazon.ergo-1.0", 131072),
    "kimi-k3.1": ("Kimi K3.1", "us.moonshotai.kimi-k3.1", 1048576),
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


def run(round_: str, slug: str, prompt: str) -> str:
    name, model_id, limit = MODELS[slug]
    max_tokens = int(MAX_TOKENS_OVERRIDE) if MAX_TOKENS_OVERRIDE else limit
    out = HERE / "runs" / round_ / slug
    out.mkdir(parents=True, exist_ok=True)
    client = boto3.client(
        "bedrock-runtime",
        region_name=REGION,
        config=Config(read_timeout=3600, retries={"max_attempts": 6, "mode": "adaptive"}),
    )
    t0 = time.time()
    r = client.converse(
        modelId=model_id,
        messages=[{"role": "user", "content": [{"text": prompt}]}],
        inferenceConfig={"maxTokens": max_tokens},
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
        "maxTokens": max_tokens,
        "promptFile": PROMPT_FILE,
        "htmlExtracted": bool(html),
        "htmlBytes": len(html.encode()) if html else 0,
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    return f"{slug}: {latency}s stop={meta['stopReason']} usage={meta['usage']} html={meta['htmlBytes']}B"


def main() -> None:
    prompt = (HERE / PROMPT_FILE).read_text(encoding="utf-8").strip()
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    round_ = sys.argv[1]
    slugs = sys.argv[2:] or [s for s in MODELS if not (HERE / "runs" / round_ / s / "meta.json").exists()]
    with cf.ThreadPoolExecutor(len(slugs) or 1) as ex:
        futs = {ex.submit(run, round_, s, prompt): s for s in slugs}
        for f in cf.as_completed(futs):
            try:
                print(f.result(), flush=True)
            except Exception as e:  # report and keep the other models going
                print(f"{futs[f]}: ERROR {e}", flush=True)


if __name__ == "__main__":
    main()
