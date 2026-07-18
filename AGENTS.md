# AGENTS.md

## Project purpose
- Desktop and CLI tool for rotating Microsoft account passwords by automating the Microsoft sign-in flow.
- Also includes a Cloudflare Worker export/runtime path that uses a browser binding plus a Durable Object named `Rotator`.

## Tech stack
- Node.js with ESM
- Electron 37
- Playwright 1.54
- Cloudflare Workers via Wrangler
- Node built-in test runner

## Run, test, build, deploy
- Install: `npm install`
- Open desktop app: `npm run app`
- Open desktop app from Finder on macOS: double-click `Open MS Password Rotator.command`
- Run CLI: `npm run cli`
- Run Worker locally: `npm run dev`
- Deploy Worker: `npm run deploy`
- Test: `npm test`
- No separate build step is defined in `package.json`

## Important environment variables
- `npm_node_execpath`

## Permanent architectural rules
- Desktop UI entrypoint stays in `desktop/main.js`; renderer logic stays in `desktop/renderer.js`; Electron preload bridge stays in `desktop/preload.cjs`.
- Password rotation logic stays centralized in `desktop/rotator.js` and is shared by desktop and CLI flows.
- Desktop main process must spawn `desktop/runner.js` in Node mode, not in Electron renderer context.
- Cloudflare runtime config in `wrangler.jsonc` must keep the `BROWSER` binding and `ROTATOR` Durable Object aligned with Worker code.

## Repo-specific coding conventions
- Use ESM for app code except Electron preload, which is CommonJS.
- Keep UI plain HTML/CSS/JS; there is no frontend framework in this repo.
- Keep parsing and result formatting logic covered by `node:test` tests in `test/rotator.test.js`.
- Prefer small shared helpers in `desktop/rotator.js` over duplicating automation logic across entrypoints.

## Data, model, API constraints
- Accepted account input formats are:
- `Email: value Pass: value`
- `Username: value Password: value`
- `email,password` or `email password`
- New password generation currently appends `1` to the existing password.
- Output text includes only accounts with status `DONE`.
- Successful output is intentionally duplicated 5 times per successful account.
- Automation targets Microsoft login and password-change pages and depends on their current selectors/text patterns.

## UI/UX constraints
- Desktop app is a single-window Electron UI with input, progress log, and output panes.
- Browser automation runs headed (`headless: false`) and should remain visible to help diagnose Microsoft auth flow issues.
- Renderer must surface progress and errors from the main process/runner without exposing Node APIs directly.

## Deployment and runtime constraints
- Desktop app assumes local Electron and Playwright dependencies are installed.
- Worker runtime requires Cloudflare browser automation support and the `ROTATOR` Durable Object migration in `wrangler.jsonc`.
- macOS direct launch currently relies on a `.command` wrapper, not a packaged `.app` bundle.

## Must not change casually
- Input parsing formats in `parseAccounts()`
- Password derivation rule in `nextPassword()`
- Result duplication/count behavior in `buildResultText()`
- Microsoft auth flow selectors and fallback logic unless revalidated end-to-end
- Wrangler bindings/migrations names: `BROWSER`, `ROTATOR`, `Rotator`

## Known invariants and assumptions
- Each run opens a browser, processes accounts sequentially, and closes the browser at the end.
- Each account uses a fresh Playwright browser context.
- MFA/manual verification is treated as a failure path, not handled interactively by the app.
- If Microsoft does not show a password-change form, the account is marked skipped.
- No repo-managed secrets or required `.env` file are defined today.

## External systems
- Microsoft login / Microsoft Online auth pages
- Playwright Chromium runtime
- Cloudflare Workers
- Cloudflare Browser binding
- Cloudflare Durable Objects

## Last updated
- 2026-07-18
