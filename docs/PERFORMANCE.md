# Astracode 2 performance evidence

Date: 2026-12-28. Platform: Linux x86_64 development VM, Blood v0.23, release binaries built with `blood build --release`.

Measurements are reproducible with:

```bash
blood build cli -o target/bench/astracode --release
BLOOD_CC="$HOME/wgpu-cc" blood build desktop -o target/bench/astracode-desktop --release
python3 tools/benchmark.py --cli-runs 50 --desktop-runs 5
```

Raw latest output: `evidence/performance/latest.json`.

## Binary size

| Binary | Size |
|---|---:|
| CLI `astracode` | 4,368,656 bytes (4.2 MiB) |
| Desktop `astracode-desktop` | 8,664,832 bytes (8.3 MiB) |

## CLI startup

`astracode version`, 50 process launches through Python `perf_counter`:

| Metric | Value |
|---|---:|
| mean | 1.065 ms |
| p50 | 0.948 ms |
| p95 | 1.611 ms |
| min | 0.790 ms |
| max | 3.117 ms |
| peak RSS spot check | 3,584 KiB |

## Linux native desktop startup and idle cost

The probe starts the real Blood/wgpu desktop app, waits for an X11 window named `Astracode` to appear through `xdotool`, maximizes it, waits two seconds, then samples `/proc/<pid>` for RSS and three seconds of idle process CPU. The run used `ASTRACODE_UI_SCALE=1.6` on the high-resolution development display.

| Scenario | First window mean | First window p95 | RSS after 2s mean | Idle CPU mean |
|---|---:|---:|---:|---:|
| Empty workspace, 3 runs | 37.878 ms | 54.064 ms | 175,105 KiB | 0.111% |
| Synthetic 300-message persisted session, 1 run | 29.638 ms | n/a | 187,380 KiB before opening | 0.663% after opening |

After xdotool clicked the persisted 300-message chat open, mean RSS was 194,204 KiB. The increase over the already loaded sidebar/session cache was about 6.8 MiB. These are single-machine development measurements and noisy at this sample size; the empty-vs-long ordering of first-window time is not meaningful.

## Method limits

- First-window visibility is measured through `xdotool`, not compositor present/frame time.
- The long-session fixture is synthetic persisted data and does not measure provider latency or model streaming cost.
- Idle CPU is process CPU time over three seconds after startup/open, not render frame-time instrumentation.
- The 300-message run is one sample; treat it as a smoke measurement rather than a statistically stable benchmark.
- Windows and macOS performance remain unmeasured.
- Provider latency is dominated by network/API time and is intentionally excluded.

## Current performance risks

- No in-app frame-time trace yet; Blood UI frame pacing and wgpu present cost are not directly measured.
- Very large rich-Markdown transcripts still need stress testing beyond the 300-message smoke fixture.
- Desktop RSS includes GPU/font/wgpu allocations and is much higher than CLI RSS; no leak conclusion should be drawn from one startup sample.
