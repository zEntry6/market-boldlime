#!/usr/bin/env python3
"""BoldLime Market relay agent.

Holds a persistent WSS connection to the Cloudflare relay Worker.
The Worker forwards public HTTPS requests over that socket; this agent
performs them against the local bridge (127.0.0.1:8787) and sends back
the responses. Outbound-only: nothing on this machine is exposed directly.

Config (files next to this script, chmod 600):
  .relay_secret    shared secret, must match RELAY_SECRET in the Worker
  .relay_worker    worker host, e.g. flowmusic-bridge.salsa-setiawan53.workers.dev

Run under systemd as flowmusic-relay.service (Restart=always).
"""
import asyncio
import base64
import json
import os
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))

BRIDGE = "http://127.0.0.1:8787"
SKIP_REQ_HEADERS = {"host", "content-length", "connection", "upgrade", "expect"}
SKIP_RESP_HEADERS = {"content-length", "transfer-encoding", "connection"}


def read_secret(name):
    with open(os.path.join(ROOT, "hidden_state", name)) as f:
        return f.read().strip()


def handle(msg):
    rid = msg.get("id")
    try:
        body = base64.b64decode(msg["body"]) if msg.get("body") else None
        req = urllib.request.Request(
            BRIDGE + msg["path"], data=body, method=msg.get("method", "GET")
        )
        for k, v in (msg.get("headers") or {}).items():
            if k.lower() in SKIP_REQ_HEADERS:
                continue
            try:
                req.add_header(k, v)
            except Exception:
                pass
        try:
            with urllib.request.urlopen(req, timeout=115) as r:
                payload = r.read()
                return {
                    "id": rid,
                    "status": r.status,
                    "headers": {
                        k: v for k, v in r.headers.items()
                        if k.lower() not in SKIP_RESP_HEADERS
                    },
                    "body": base64.b64encode(payload).decode(),
                }
        except urllib.error.HTTPError as e:
            return {
                "id": rid,
                "status": e.code,
                "headers": {
                    k: v for k, v in e.headers.items()
                    if k.lower() not in SKIP_RESP_HEADERS
                },
                "body": base64.b64encode(e.read()).decode(),
            }
    except Exception as e:  # never leave the worker hanging
        return {
            "id": rid,
            "status": 502,
            "headers": {"content-type": "text/plain"},
            "body": base64.b64encode(f"relay agent error: {e}".encode()).decode(),
        }


async def run():
    import websockets

    secret = read_secret(".relay_secret")
    worker_host = read_secret(".relay_worker")
    url = f"wss://{worker_host}/ws-agent"
    proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")

    backoff = 5
    while True:
        try:
            async with websockets.connect(
                url,
                additional_headers={"Authorization": f"Bearer {secret}"},
                proxy=proxy,
                ping_interval=25,
                ping_timeout=20,
                max_size=32 * 1024 * 1024,
            ) as ws:
                print("relay: connected to worker", flush=True)
                backoff = 5
                async for raw in ws:
                    try:
                        msg = json.loads(raw)
                    except Exception:
                        continue
                    resp = await asyncio.to_thread(handle, msg)
                    try:
                        await ws.send(json.dumps(resp))
                    except Exception as e:
                        print(f"relay: send failed: {e}", flush=True)
                        break
        except Exception as e:
            print(f"relay: connection lost ({e}), retry in {backoff}s", flush=True)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 120)


if __name__ == "__main__":
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        sys.exit(0)
