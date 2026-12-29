#!/usr/bin/env python3
"""Linux desktop performance baseline harness for AstraCode Blood.

Measures wall time to a mapped Astracode window, idle RSS/CPU after a settle
period, and binary size. The harness records raw facts only; it does not claim
performance targets without a comparison run.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def window_exists(display):
    try:
        out = subprocess.check_output(["wmctrl", "-l"], env={**os.environ, "DISPLAY": display}, text=True, stderr=subprocess.DEVNULL)
    except Exception:
        return False
    return "Astracode" in out


def read_status(pid):
    fields = {}
    try:
        for line in Path(f"/proc/{pid}/status").read_text().splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                fields[k] = v.strip()
    except FileNotFoundError:
        pass
    return fields


def read_cpu_ticks(pid):
    try:
        parts = Path(f"/proc/{pid}/stat").read_text().split()
        return int(parts[13]) + int(parts[14])
    except Exception:
        return 0


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("binary")
    parser.add_argument("--out", required=True)
    parser.add_argument("--cwd", default="/tmp")
    parser.add_argument("--display", default=":0")
    parser.add_argument("--settle-seconds", type=float, default=4.0)
    parser.add_argument("--timeout-seconds", type=float, default=10.0)
    parser.add_argument("--label", default="unlabeled")
    args = parser.parse_args()

    env = dict(os.environ)
    env["DISPLAY"] = args.display
    env.setdefault("ASTRACODE_HOME", "/tmp/astracode-perf-home")
    start = time.monotonic()
    proc = subprocess.Popen([args.binary], cwd=args.cwd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    mapped_after = None
    while time.monotonic() - start < args.timeout_seconds:
        if window_exists(args.display):
            mapped_after = time.monotonic() - start
            break
        if proc.poll() is not None:
            break
        time.sleep(0.025)

    cpu0 = read_cpu_ticks(proc.pid)
    time.sleep(args.settle_seconds)
    cpu1 = read_cpu_ticks(proc.pid)
    status = read_status(proc.pid)
    end = time.monotonic()
    result = {
        "label": args.label,
        "binary": str(Path(args.binary).resolve()),
        "binary_bytes": Path(args.binary).stat().st_size,
        "pid": proc.pid,
        "process_exited_early": proc.poll() is not None,
        "window_mapped": mapped_after is not None,
        "startup_to_window_seconds": mapped_after,
        "settle_seconds": args.settle_seconds,
        "vmrss_kb": int(status.get("VmRSS", "0 kB").split()[0]),
        "vmhwm_kb": int(status.get("VmHWM", "0 kB").split()[0]),
        "vmsize_kb": int(status.get("VmSize", "0 kB").split()[0]),
        "threads": int(status.get("Threads", "0")),
        "cpu_ticks_during_settle": cpu1 - cpu0,
        "measured_at_epoch": time.time(),
        "measurement_wall_seconds": end - start,
    }
    try:
        proc.terminate()
        proc.wait(timeout=2)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
