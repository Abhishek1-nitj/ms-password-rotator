# DECISIONS.md

## 2026-07-18
- Decision: Added a root-level macOS launcher file `Open MS Password Rotator.command` for direct folder-based app launch.
- Reason: User needed to open the desktop app from the folder without running `npm run app` manually.
- Tradeoff: This is lighter than packaging a native `.app`, but it looks like a shell launcher and depends on Terminal/Finder behavior plus local `npm` when dependencies are absent.
- Impacted files/modules/features: `Open MS Password Rotator.command`, local desktop app startup flow.
- Reverse later: Replace the launcher with a packaged macOS `.app` bundle or another platform-specific distribution flow, then remove the `.command` file and update run docs.

## 2026-07-18
- Decision: The direct launcher installs dependencies only when `node_modules/.bin/electron` is missing.
- Reason: Keep startup simple for already-installed environments while still allowing first-run recovery.
- Tradeoff: First launch may be slower and requires network/npm access if dependencies are not installed.
- Impacted files/modules/features: `Open MS Password Rotator.command`, local setup behavior.
- Reverse later: Remove the auto-install branch and require explicit `npm install`, or switch to a fully packaged distribution that bundles Electron.

## Last updated
- 2026-07-18
