#!/usr/bin/env python3
"""Capture a browser page viewport through the existing Chrome CDP endpoint.

This is used only to collect ZCode reference renders. It is not part of the
AstraCode runtime and does not introduce a browser dependency into the native
application.
"""
import argparse
import asyncio
import base64
import json
from pathlib import Path
import urllib.request

import websockets


async def main_async():
    parser = argparse.ArgumentParser()
    parser.add_argument("out")
    parser.add_argument("--cdp", default="http://localhost:29229")
    parser.add_argument("--url-substring", default="localhost:5173")
    parser.add_argument("--wait-seconds", type=float, default=1.0)
    parser.add_argument("--evaluate", action="append", default=[])
    args = parser.parse_args()

    with urllib.request.urlopen(args.cdp.rstrip("/") + "/json/list") as response:
        targets = json.load(response)
    page = next((item for item in targets if item.get("type") == "page" and args.url_substring in item.get("url", "")), None)
    if page is None:
        raise SystemExit(f"no CDP page containing {args.url_substring!r}")
    async with websockets.connect(page["webSocketDebuggerUrl"], max_size=64 * 1024 * 1024) as ws:
        counter = 0

        async def call(method, params=None):
            nonlocal counter
            counter += 1
            ident = counter
            await ws.send(json.dumps({"id": ident, "method": method, "params": params or {}}))
            while True:
                message = json.loads(await ws.recv())
                if message.get("id") == ident:
                    if "error" in message:
                        raise RuntimeError(message["error"])
                    return message.get("result", {})

        await call("Page.enable")
        await call("Runtime.enable")
        await call("Page.bringToFront")
        for expression in args.evaluate:
            await call("Runtime.evaluate", {"expression": expression, "awaitPromise": True})
        if args.wait_seconds:
            await asyncio.sleep(args.wait_seconds)
        result = await call("Page.captureScreenshot", {"format": "png", "fromSurface": True})
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(base64.b64decode(result["data"]))
    print(str(out))


def main():
    asyncio.run(main_async())


if __name__ == "__main__":
    main()
