#!/usr/bin/env python3
"""Probe live ZCode DOM layout/computed style through CDP.

The probe is a validation oracle for the port: it records reference geometry,
colors, typography, spacing-relevant box data, and text content without making
the native client depend on a browser.
"""
import argparse
import asyncio
import json
from pathlib import Path
import urllib.request

import websockets

PROBE_JS = r"""
(texts => {
  const pick = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.textContent || '').trim().slice(0, 160),
      className: typeof el.className === 'string' ? el.className.slice(0, 500) : '',
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      style: {
        color: cs.color, backgroundColor: cs.backgroundColor, borderColor: cs.borderColor,
        borderWidth: cs.borderWidth, borderRadius: cs.borderRadius,
        fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight,
        lineHeight: cs.lineHeight, padding: cs.padding, margin: cs.margin,
        display: cs.display, alignItems: cs.alignItems, justifyContent: cs.justifyContent,
        gap: cs.gap, opacity: cs.opacity, boxShadow: cs.boxShadow,
      },
    };
  };
  const out = { viewport: { width: innerWidth, height: innerHeight, devicePixelRatio }, results: {} };
  for (const text of texts) {
    const all = [...document.querySelectorAll('body *')].filter((el) => {
      const value = (el.innerText || el.textContent || '').trim();
      return value === text || value.startsWith(text);
    }).sort((a, b) => (a.innerText || a.textContent || '').length - (b.innerText || b.textContent || '').length);
    out.results[text] = all[0] ? pick(all[0]) : null;
  }
  return JSON.stringify(out);
})(TEXTS)
"""


async def main_async():
    parser = argparse.ArgumentParser()
    parser.add_argument("out")
    parser.add_argument("--cdp", default="http://localhost:29229")
    parser.add_argument("--url-substring", default="localhost:5173")
    parser.add_argument("--text", action="append", required=True)
    args = parser.parse_args()
    with urllib.request.urlopen(args.cdp.rstrip("/") + "/json/list") as response:
        targets = json.load(response)
    page = next((item for item in targets if item.get("type") == "page" and args.url_substring in item.get("url", "")), None)
    if page is None:
        raise SystemExit(f"no CDP page containing {args.url_substring!r}")
    async with websockets.connect(page["webSocketDebuggerUrl"], max_size=16 * 1024 * 1024) as ws:
        await ws.send(json.dumps({"id": 1, "method": "Runtime.enable"}))
        while True:
            message = json.loads(await ws.recv())
            if message.get("id") == 1:
                break
        expression = PROBE_JS.replace("TEXTS", json.dumps(args.text))
        await ws.send(json.dumps({"id": 2, "method": "Runtime.evaluate", "params": {"expression": expression, "returnByValue": True}}))
        while True:
            message = json.loads(await ws.recv())
            if message.get("id") == 2:
                value = message["result"]["result"].get("value")
                if value is None:
                    raise RuntimeError(message)
                data = json.loads(value)
                break
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(data, indent=2) + "\n")
    print(args.out)


def main():
    asyncio.run(main_async())


if __name__ == "__main__":
    main()
