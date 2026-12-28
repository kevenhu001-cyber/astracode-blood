#!/usr/bin/env python3
"""Linux development performance probe for Astracode 2.

This is a reproducible engineering measurement script, not a substitute for
in-app frame instrumentation. It intentionally reports environment and method
limits in its output.
"""

import argparse
import json
import math
import os
import pathlib
import resource
import shutil
import statistics
import subprocess
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
CLI = ROOT / "target/bench/astracode"
DESKTOP = ROOT / "target/bench/astracode-desktop"


def run_quiet(cmd, **kw):
    return subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


def cli_startup(runs: int):
    times = []
    for _ in range(runs):
        start = time.perf_counter()
        run_quiet([str(CLI), "version"])
        times.append((time.perf_counter() - start) * 1000.0)
    rss = subprocess.run(
        ["/usr/bin/time", "-f", "%M", str(CLI), "version"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    ).stderr.strip().splitlines()[-1]
    times.sort()
    return {
        "runs": runs,
        "mean_ms": round(statistics.mean(times), 3),
        "p50_ms": round(statistics.median(times), 3),
        "p95_ms": round(times[math.ceil(len(times) * 0.95) - 1], 3),
        "min_ms": round(min(times), 3),
        "max_ms": round(max(times), 3),
        "peak_rss_kib": int(rss),
    }


def workspace_key(path: pathlib.Path):
    value = 14695981039346656037
    for byte in os.fsencode(os.path.normpath(str(path))):
        value ^= byte
        value = (value * 1099511628211) & 0xFFFFFFFFFFFFFFFF
    return f"{value:016x}"


def write_fixture(root: pathlib.Path, long_session: bool):
    repo = root / "repo"
    home = root / ("home-long" if long_session else "home-empty")
    shutil.rmtree(repo, ignore_errors=True)
    shutil.rmtree(home, ignore_errors=True)
    repo.mkdir(parents=True)
    (repo / "README.md").write_text("performance fixture\n")
    subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
    subprocess.run(["git", "add", "README.md"], cwd=repo, check=True)
    subprocess.run(["git", "-c", "user.name=bench", "-c", "user.email=bench@example.invalid", "commit", "-qm", "init"], cwd=repo, check=True)
    if long_session:
        sessions = home / "sessions" / workspace_key(repo)
        sessions.mkdir(parents=True)
        messages = []
        for i in range(300):
            messages.append({
                "role": "user" if i % 2 == 0 else "assistant",
                "content": f"message {i} " + ("long-session-content " * 24),
                "name": "", "tool_call_id": "", "tool_calls": [], "reasoning": "", "error": False,
            })
        session = {
            "id": "longbench00000001", "workspace": str(repo), "title": "long benchmark session",
            "model": "mock-model", "created_at": "1798430967322521279", "updated_at": "1798430967322521279",
            "messages": messages,
            "total_usage": {"input_tokens": 0, "output_tokens": 0, "reasoning_tokens": 0, "cached_input_tokens": 0, "cost_usd": 0.0},
            "pinned": False,
        }
        (sessions / "longbench00000001.json").write_text(json.dumps(session))
    return repo, home


def proc_rss_kib(pid: int):
    try:
        for line in pathlib.Path(f"/proc/{pid}/status").read_text().splitlines():
            if line.startswith("VmRSS:"):
                return int(line.split()[1])
    except FileNotFoundError:
        pass
    return 0


def proc_cpu_ticks(pid: int):
    try:
        parts = pathlib.Path(f"/proc/{pid}/stat").read_text().split()
        return int(parts[13]) + int(parts[14])
    except (FileNotFoundError, IndexError, ValueError):
        return 0


def window_id():
    out = subprocess.run(["xdotool", "search", "--name", "Astracode"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True).stdout.strip().splitlines()
    return out[-1] if out else ""


def desktop_once(repo: pathlib.Path, home: pathlib.Path):
    env = os.environ.copy()
    env["ASTRACODE_HOME"] = str(home)
    env["ASTRACODE_UI_SCALE"] = "1.6"
    start = time.perf_counter()
    proc = subprocess.Popen([str(DESKTOP)], cwd=repo, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    visible_ms = None
    deadline = start + 12.0
    while time.perf_counter() < deadline:
        if proc.poll() is not None:
            break
        wid = window_id()
        if wid:
            visible_ms = (time.perf_counter() - start) * 1000.0
            subprocess.run(["xdotool", "windowactivate", wid], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            subprocess.run(["xdotool", "windowsize", wid, "100%", "100%"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            break
        time.sleep(0.015)
    time.sleep(2.0)
    rss = proc_rss_kib(proc.pid)
    rss_after_open = rss
    if "home-long" in str(home):
        subprocess.run(["xdotool", "mousemove", "100", "610", "click", "1"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
        rss_after_open = proc_rss_kib(proc.pid)
    cpu0 = proc_cpu_ticks(proc.pid)
    wall0 = time.perf_counter()
    time.sleep(3.0)
    cpu1 = proc_cpu_ticks(proc.pid)
    wall1 = time.perf_counter()
    hertz = os.sysconf(os.sysconf_names.get("SC_CLK_TCK", "SC_CLK_TCK"))
    cpu_pct = ((cpu1 - cpu0) / hertz) / max(wall1 - wall0, 0.001) * 100.0
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=2)
    return {"first_window_ms": None if visible_ms is None else round(visible_ms, 3), "rss_after_2s_kib": rss, "rss_after_open_kib": rss_after_open, "idle_cpu_percent": round(cpu_pct, 3)}


def desktop_probe(runs: int, fixture_root: pathlib.Path):
    empty_repo, empty_home = write_fixture(fixture_root, False)
    long_repo, long_home = write_fixture(fixture_root, True)
    empty = [desktop_once(empty_repo, empty_home) for _ in range(runs)]
    long = [desktop_once(long_repo, long_home) for _ in range(max(1, runs // 2))]
    def agg(rows, key):
        vals = [r[key] for r in rows if r[key] is not None]
        return round(statistics.mean(vals), 3) if vals else None
    return {
        "runs_empty": len(empty),
        "first_window_mean_ms": agg(empty, "first_window_ms"),
        "first_window_p95_ms": round(sorted([r["first_window_ms"] for r in empty if r["first_window_ms"] is not None])[math.ceil(len(empty) * 0.95) - 1], 3),
        "rss_after_2s_mean_kib": agg(empty, "rss_after_2s_kib"),
        "idle_cpu_mean_percent": agg(empty, "idle_cpu_percent"),
        "long_session": {
            "messages": 300,
            "runs": len(long),
            "first_window_mean_ms": agg(long, "first_window_ms"),
            "rss_after_2s_mean_kib": agg(long, "rss_after_2s_kib"),
            "rss_after_open_mean_kib": agg(long, "rss_after_open_kib"),
            "idle_cpu_mean_percent": agg(long, "idle_cpu_percent"),
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cli-runs", type=int, default=50)
    parser.add_argument("--desktop-runs", type=int, default=5)
    parser.add_argument("--fixture-root", type=pathlib.Path, default=pathlib.Path("/tmp/astracode-perf-fixture"))
    parser.add_argument("--json-out", type=pathlib.Path, default=ROOT / "evidence/performance/latest.json")
    args = parser.parse_args()
    if not CLI.exists() or not DESKTOP.exists():
        raise SystemExit("build target/bench/astracode and target/bench/astracode-desktop first")
    result = {
        "date": time.strftime("%Y-%m-%d"),
        "platform": "Linux x86_64 development VM",
        "method_limits": [
            "first window visibility is measured through xdotool, not compositor present time",
            "long-session fixture is synthetic persisted data and does not measure provider latency",
            "idle CPU is process CPU time over three seconds after startup, not frame-time instrumentation",
        ],
        "cli_startup": cli_startup(args.cli_runs),
        "desktop": desktop_probe(args.desktop_runs, args.fixture_root),
        "binary_bytes": {
            "cli": CLI.stat().st_size,
            "desktop": DESKTOP.stat().st_size,
        },
    }
    args.json_out.parent.mkdir(parents=True, exist_ok=True)
    args.json_out.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
