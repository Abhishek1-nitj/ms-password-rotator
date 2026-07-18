# CONTEXT.md

## Current project status
- Local project is runnable as an Electron desktop app, CLI tool, and Cloudflare Worker codebase/export.
- As of 2026-07-18, only one local change is pending: a macOS direct-launch wrapper file.

## What is working right now
- `npm test` passes: 4/4 tests.
- `npm run app` is the Electron desktop entrypoint.
- `npm run cli` reads account input and runs the shared rotation logic.
- `npm run dev` / `npm run deploy` target the Worker runtime defined in `wrangler.jsonc`.
- The new `Open MS Password Rotator.command` file can launch the Electron app directly from Finder after dependencies are present.

## What changed in this session
- Added `Open MS Password Rotator.command` at repo root.
- The launcher auto-runs `npm install` if `node_modules/.bin/electron` is missing.
- The launcher starts Electron directly with local `node_modules/.bin/electron .`.

## Important files touched
- `Open MS Password Rotator.command`
- `AGENTS.md`
- `CONTEXT.md`
- `DECISIONS.md`

## Current live URLs / repo URLs
- No git remote URL was inspected in this session.
- `deployments.json` shows a Wrangler deployment record created on `2026-06-15T15:50:38.340332Z`.
- No live Worker URL is stored in the repo files that were inspected.

## Current API integrations and behavior
- Microsoft login flow:
- Opens Microsoft auth URL with `prompt=select_account`.
- Detects email, password, account-choice, stay-signed-in, and manual verification states with locator/text fallbacks.
- Treats MFA/manual verification as failure for that account.
- If password-change fields appear, fills current/new/new confirmation and signs out after submit.
- Cloudflare Worker runtime:
- Uses browser binding `BROWSER`.
- Uses Durable Object binding `ROTATOR` for class `Rotator`.

## Current business logic / rules
- Input lines may be labelled or simple CSV/whitespace-delimited account pairs.
- `nextPassword()` rule: append `1` to the current password.
- Accounts are processed sequentially.
- Result statuses are `DONE`, `SKIPPED: password was not changed`, or `FAILED: <message>`.
- Output text contains only `DONE` accounts.
- Each successful account line is repeated 5 times in output.

## Current blockers, bugs, risks, workarounds
- Microsoft login UI changes can break selectors and text-matching logic in `desktop/rotator.js`.
- MFA/manual verification blocks unattended success; current workaround is none beyond surfacing an explicit failure.
- Desktop app is not packaged as a native macOS `.app`; current workaround is the `.command` launcher.
- Direct launcher depends on local `npm` availability if dependencies are missing.

## Current testing status
- Verified on 2026-07-18: `npm test` passes.
- No automated end-to-end test for the Microsoft flow was run in this session.
- No manual desktop launch verification was run in this session after adding the `.command` file.

## Current environment/setup status
- `node_modules/electron` is installed in the local workspace.
- Repo has `package-lock.json`.
- No required `.env` file or repo-defined secrets were found.
- Electron main process logs to `desktop-debug.log` in the repo root when the app runs.

## Immediate next steps
- Double-click `Open MS Password Rotator.command` on macOS and confirm Finder launch behavior.
- If a native app experience is needed, package a real macOS `.app` bundle instead of relying on `.command`.
- If Cloudflare deployment must be referenced in docs, capture the actual Worker URL and repo remote URL.

## Last updated
- 2026-07-18
