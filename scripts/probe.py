#!/usr/bin/env python3
"""Discover and verify keyless OpenAI-compatible LLM endpoints.

Usage:
  probe.py tracker [--save PATH] [--min-tokens N] [--no-card] [--ongoing]
  probe.py models BASE_URL [BASE_URL ...] [--min-context N]
  probe.py gen BASE_URL MODEL [--auth KEY] [--max-tokens N]
  probe.py verify ROUTES_JSON [--min-context N]

Read-only by contract: the only generation sent is the tiny prompt
"Reply with exactly: OK" with a small max_tokens. No key values are printed.
"""

import argparse
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

TRACKER = "https://freellmapi.link/data.json"
UA = "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"
PROMPT = "Reply with exactly: OK"
CONTEXT_KEYS = ("context_length", "context_window", "context", "max_input_tokens", "max_context_tokens")


def http(url, method="GET", body=None, headers=None, timeout=30):
    h = {"User-Agent": UA}
    h.update(headers or {})
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body is not None else None,
        headers=h,
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(1200).decode("utf8", "replace"), dict(e.headers)
    except Exception as e:
        return None, type(e).__name__, {}


def context_of(model):
    for key in CONTEXT_KEYS:
        value = model.get(key)
        if isinstance(value, (int, float)):
            return int(value)
    return 0


def cmd_tracker(args):
    code, text, _ = http(TRACKER)
    if code != 200:
        print(f"tracker fetch failed: HTTP {code}: {text[:200]}", file=sys.stderr)
        return 1
    data = json.loads(text)
    rows = data.get("sites", [])
    if args.save:
        with open(args.save, "w") as f:
            json.dump(data, f, indent=1)
        print(f"saved {len(rows)} providers to {args.save}")
    keep = []
    for p in rows:
        tokens = p.get("tokens_per_day") or 0
        if args.min_tokens and tokens < args.min_tokens:
            continue
        if args.no_card and str(p.get("card_required", "")).lower() not in ("no", "no card"):
            continue
        if args.ongoing and p.get("free_type") != "ongoing":
            continue
        keep.append(p)
    keep.sort(key=lambda p: (p.get("tokens_per_day") or 0), reverse=True)
    print(f"updated {data.get('last_updated')} | {len(rows)} total | {len(keep)} matched")
    for p in keep:
        print(
            f"{p.get('tokens_per_day') or 0:>11} | {p.get('name', '')[:34]:34} | "
            f"card={p.get('card_required')} phone={p.get('phone_required')} "
            f"type={p.get('free_type')} | {p.get('base_url', '')}"
        )
    return 0


def cmd_models(args):
    for base in args.base_urls:
        url = base.rstrip("/") + "/models"
        code, text, _ = http(url)
        print(f"\n== {base} HTTP={code} ==")
        if code != 200:
            print(text[:220].replace("\n", " "))
            continue
        try:
            models = json.loads(text).get("data", [])
        except Exception:
            print("non-JSON response: " + text[:160].replace("\n", " "))
            continue
        big = [(m.get("id"), context_of(m)) for m in models if context_of(m) >= args.min_context]
        print(f"models={len(models)} >= {args.min_context}: {len(big)}")
        for model_id, ctx in big[:20]:
            print(f"  {ctx:>9} {model_id}")
    return 0


def classify(code, text):
    if code == 200 and "OK" in text:
        return "KEYLESS_GENERATION_OK"
    if code == 200:
        return "HTTP_200_UNCONFIRMED"
    if code in (401, 403):
        return "AUTH_REQUIRED_OR_BLOCKED"
    if code == 402:
        return "PAYMENT_REQUIRED"
    if code == 429:
        return "RATE_LIMITED_OR_CAPACITY"
    if code is None:
        return "NETWORK_ERROR"
    return f"HTTP_{code}"


def cmd_gen(args):
    headers = {"Content-Type": "application/json"}
    if args.auth:
        headers["Authorization"] = "Bearer " + args.auth
    body = {
        "model": args.model,
        "messages": [{"role": "user", "content": PROMPT}],
        "max_tokens": args.max_tokens,
    }
    code, text, hdrs = http(args.base_url.rstrip("/") + "/chat/completions", "POST", body, headers, timeout=45)
    verdict = classify(code, text)
    remaining = {
        k: v for k, v in hdrs.items()
        if k.lower().startswith("x-ratelimit") or k.lower().startswith("x-quota")
    }
    print(json.dumps({
        "at": datetime.now(timezone.utc).isoformat(),
        "base": args.base_url,
        "model": args.model,
        "http": code,
        "verdict": verdict,
        "excerpt": text.replace("\n", " ")[:200],
        "headers": remaining,
    }, indent=1))
    return 0 if verdict == "KEYLESS_GENERATION_OK" else 1


def cmd_verify(args):
    with open(args.routes_json) as f:
        routes = json.load(f)
    if isinstance(routes, dict):
        routes = routes.get("routes", [])
    ok = 0
    for r in routes:
        headers = {"Content-Type": "application/json"}
        if r.get("auth"):
            headers["Authorization"] = "Bearer " + r["auth"]
        body = {
            "model": r["model"],
            "messages": [{"role": "user", "content": PROMPT}],
            "max_tokens": int(r.get("max_tokens", 30)),
        }
        code, text, hdrs = http(r["base"].rstrip("/") + "/chat/completions", "POST", body, headers, timeout=45)
        verdict = classify(code, text)
        if verdict == "KEYLESS_GENERATION_OK":
            ok += 1
        print(f"{r.get('label', ''):18} {r['model'][:42]:42} {str(code):5} {verdict}")
    print(f"\n{ok}/{len(routes)} routes answered")
    return 0 if ok else 1


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="command", required=True)

    t = sub.add_parser("tracker")
    t.add_argument("--save")
    t.add_argument("--min-tokens", type=int, default=0)
    t.add_argument("--no-card", action="store_true")
    t.add_argument("--ongoing", action="store_true")
    t.set_defaults(func=cmd_tracker)

    m = sub.add_parser("models")
    m.add_argument("base_urls", nargs="+")
    m.add_argument("--min-context", type=int, default=500000)
    m.set_defaults(func=cmd_models)

    g = sub.add_parser("gen")
    g.add_argument("base_url")
    g.add_argument("model")
    g.add_argument("--auth")
    g.add_argument("--max-tokens", type=int, default=30)
    g.set_defaults(func=cmd_gen)

    v = sub.add_parser("verify")
    v.add_argument("routes_json")
    v.add_argument("--min-context", type=int, default=500000)
    v.set_defaults(func=cmd_verify)

    args = p.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
