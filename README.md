# Astracode 2.0 (Blood)

Astracode 2.0 is a from-scratch rewrite of the Astracode AI coding agent in the [Blood](https://github.com/anomalyco/blood) programming language.

The rewrite shares one core engine across three native clients:

- `astracode` — command-line agent and management interface
- `astracode-tui` — streaming terminal user interface
- `astracode-desktop` — Blood native desktop application (no Electron/WebView)

## Current status

This repository is under active reconstruction and is not yet a finished replacement for stable Astracode. Implemented foundations include:

- streaming OpenAI-compatible, Anthropic, Gemini and routed multi-provider completions
- BYOK provider/model configuration and models.dev catalog import
- autonomous agent loop, retries, cancellation, mid-run steering, context compaction and cost estimates
- workspace file, patch/diff, shell, Git, skill, parallel read-only and bounded subagent tools
- streamable HTTP and stdio MCP initialize/tools/list/tools/call
- real web search (Tavily API or keyless DuckDuckGo Lite fallback) and web fetch tools
- basic stdio LSP hover/document symbols/definition/references using original `.astra/lsp.json` format
- persistent user memory with CLI management and agent memory_write/search/list/delete tools
- trusted global/project command and HTTP hooks with regex matchers, input rewrite and output replacement
- permission approval, privacy-preserving audit metadata
- persistent sessions, resume, fork, rewind, export and usage reporting
- detached background shell tasks with persistent output, CLI management and process-group cancellation
- Linux desktop motion/permission UI plus Linux DEB and AppImage packaging
- cross-platform CI for Linux, macOS and Windows, including a Windows MSI build path

Known gaps are tracked honestly in `docs/MIGRATION.md` and `ASTRACODE2_PROGRESS.md`; in particular persistent LSP sessions/diagnostics, interactive terminal embedding, plugins, vector/remember/dream memory workflows, secure credential storage, full hook semantics and final macOS/Windows desktop validation are still incomplete.

## Build from source

Install Blood 0.0.24, then:

```sh
blood pkg fetch
blood test core
blood check cli
blood check tuiapp
blood build cli -o target/bin/astracode
blood build tuiapp -o target/bin/astracode-tui
```

The Linux desktop requires the native `pkg/ui` dependencies and `wgpu-native` v29. See `docs/PERFORMANCE.md`, `packaging/linux/build-deb.sh`, `packaging/linux/build-appimage.sh`, and `.github/workflows/astracode2.yml` for the exact build environment. The packaging scripts produce a dependency-aware DEB and a type-2 AppImage with bundled fonts, icons, wgpu-native, and non-glibc runtime libraries.

## License

Apache License 2.0. See `LICENSE`.
