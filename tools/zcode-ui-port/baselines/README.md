# Visual and performance baselines

`zcode-reference/` contains real ZCode reference captures collected from the pinned source checkout running locally with `ZCODE_ENV=test` and the web/server development entrypoint. They are reference inputs for the porting validator, not executable runtime dependencies.

Current scenes:

- `onboarding-profession-dark-2544x1674.png`: first onboarding profession page, dark theme.
- `onboarding-ui-mode-dark-2544x1674.png`: UI-mode onboarding page, dark theme.
- `onboarding-personalize-dark-2544x1674.png`: personalization onboarding page, dark theme.
- `draft-home-dark-2544x1674.png`: authenticated-skipped draft home / new task shell, dark theme, no configured model and no project selected.

Capture command shape: `validation/capture_cdp_page.py OUT --url-substring localhost:5173` against the real locally running ZCode Web UI. Browser viewport screenshots are captured through CDP and exclude browser chrome.

`performance/astracode-uiport4-linux-x11.json` is the first raw Linux X11 baseline of the current Blood desktop binary. It records startup-to-window, RSS, threads, CPU ticks, and binary size without claiming target compliance.
