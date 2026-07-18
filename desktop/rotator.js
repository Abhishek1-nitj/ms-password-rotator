import { chromium } from "playwright";

async function flushUi() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function withTimeout(promise, ms, message) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function nextPassword(password) {
  if (!password) throw new Error("Password cannot be empty.");
  return `${password}1`;
}

export function parseAccounts(raw) {
  const accounts = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const labelled = trimmed.match(/(?:Email|Username):\s*(\S+)\s+(?:Password|Pass):\s*(.+)$/i);
    if (labelled) {
      accounts.push({ email: labelled[1], password: labelled[2].trim() });
      continue;
    }
    const csv = trimmed.match(/^([^,\s]+)[,\s]+(.+)$/);
    if (csv) {
      accounts.push({ email: csv[1].trim(), password: csv[2].trim() });
      continue;
    }
    throw new Error(`Could not parse this line: ${trimmed}`);
  }
  return accounts.map((account) => ({ ...account, newPassword: nextPassword(account.password) }));
}

export function buildResultText(results) {
  return results
    .filter((account) => account.status === "DONE")
    .flatMap((account) => Array.from({ length: 5 }, () => `Email: ${account.email} Password: ${account.newPassword}`))
    .join("\n");
}

async function clickIfVisible(page, locators, timeout = 5000) {
  for (const frame of [page, ...page.frames()]) {
    for (const locator of locators) {
      const targets = frame.locator(locator);
      const count = await targets.count().catch(() => 0);
      for (let i = 0; i < count; i += 1) {
        const target = targets.nth(i);
        try {
          await target.waitFor({ state: "visible", timeout: Math.min(timeout, 2000) });
          await target.click({ timeout });
          return true;
        } catch {}
      }
    }
  }
  return false;
}

async function fillFirstAvailable(page, locators, value, timeout = 60000) {
  for (const frame of [page, ...page.frames()]) {
    for (const locator of locators) {
      const targets = frame.locator(locator);
      const count = await targets.count().catch(() => 0);
      for (let i = 0; i < count; i += 1) {
        const target = targets.nth(i);
        try {
          await target.waitFor({ state: "visible", timeout: Math.min(timeout, 10000) });
          await target.fill(value, { timeout });
          return true;
        } catch {}
      }
    }
  }
  return false;
}

async function clickTextCandidate(page, texts, timeout = 10000) {
  for (const frame of [page, ...page.frames()]) {
    for (const text of texts) {
      const candidates = [
        frame.getByText(text, { exact: false }),
        frame.locator('button,a,[role="button"],[tabindex],div').filter({ hasText: text })
      ];
      for (const targets of candidates) {
        const count = await targets.count().catch(() => 0);
        for (let i = 0; i < count; i += 1) {
          const target = targets.nth(i);
          try {
            await target.waitFor({ state: "visible", timeout: Math.min(timeout, 2000) });
            await target.click({ timeout });
            return true;
          } catch {}
        }
      }
    }
  }
  return false;
}

async function describePage(page) {
  const [title, url, fields, body] = await Promise.all([
    page.title().catch(() => ""),
    Promise.resolve(page.url()),
    page.locator("input,textarea,button").evaluateAll((els) => els.slice(0, 12).map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.name ? `[name="${el.name}"]` : ""}${el.type ? `[type="${el.type}"]` : ""}`).join(" | ")).catch(() => ""),
    page.locator("body").innerText({ timeout: 5000 }).catch(() => "")
  ]);
  return `${title ? `${title} ` : ""}${url}${fields ? ` :: ${fields}` : ""}${body ? ` :: ${body.slice(0, 300).replace(/\s+/g, " ")}` : ""}`;
}

async function waitIfOpen(page, ms) {
  if (!page || page.isClosed()) return;
  await page.waitForTimeout(ms).catch(() => {});
}

async function pressNext(page) {
  const clicked = await clickIfVisible(page, [
    "#idSIButton9",
    "input#idSIButton9",
    "button#idSIButton9",
    'input[type="submit"]',
    'button[type="submit"]',
    'button:has-text("Next")',
    'button:has-text("Sign in")',
    'input[value="Next"]',
    'input[value="Sign in"]'
  ]);
  if (!clicked) await page.keyboard.press("Enter").catch(() => {});
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(750);
}

async function signOut(page) {
  await page.goto("https://login.microsoftonline.com/common/oauth2/v2.0/logout", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await clickIfVisible(page, [
    'input[type="submit"]',
    'button:has-text("Sign out")',
    'button:has-text("Yes")',
    'input[value="Yes"]',
    'input[value="Sign out"]'
  ], 2000);
  await page.context().clearCookies();
}

async function gotoWithRetry(page, url, attempts = 3) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await withTimeout(
        page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 }),
        30000,
        `Timed out opening ${url}`
      );
      const body = await page.locator("body").innerText({ timeout: 2000 }).catch(() => "");
      if (!page.url().startsWith("chrome-error://") && !/ERR_CONNECTION_RESET|This site can.t be reached/i.test(body)) return;
      lastError = new Error(body || page.url());
    } catch (error) {
      lastError = error;
    }
    if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 1000 * (i + 1)));
  }
  throw lastError;
}

async function waitForAuthStep(page, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const body = await page.locator("body").innerText({ timeout: 2000 }).catch(() => "");
    const passwordVisible = await page.locator('#i0118, input[name="passwd"], input[type="password"], input[autocomplete="current-password"], input[aria-label*="password" i]').count().catch(() => 0);
    if (passwordVisible) return "password";
    if (/more than one account|use another account|other account|pick an account|select an account/i.test(body)) return "choice";
    if (/stay signed in|remember this device|keep me signed in/i.test(body)) return "stay";
    if (/enter code|approve sign in request|mfa|verification/i.test(body)) return "verification";
    await page.waitForTimeout(750);
  }
  return "timeout";
}

async function runAccount(browser, account, index, total, onLog) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    onLog(`[${index}/${total}] Opening Microsoft sign-in for ${account.email}`);
    let authPage = page;
    await gotoWithRetry(authPage, "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=2821b473-fe24-4c86-ba16-62834d6e80c3&scope=User.Read%20openid%20profile%20offline_access&redirect_uri=https%3A%2F%2Fexcel.cloud.microsoft&response_mode=fragment&client_info=1&clidata=1&prompt=select_account&response_type=code&mkt=en-gb&sso_reload=true");
    await authPage.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => {});
    let emailFilled = await fillFirstAvailable(authPage, ['#i0116', 'input[name="loginfmt"]', 'input[type="email"]', 'input[autocomplete="username"]', 'input[aria-label*="email" i]'], account.email);
    if (!emailFilled) {
      await waitIfOpen(authPage, 2000);
      authPage = context.pages().filter((candidate) => !candidate.isClosed()).at(-1) || authPage;
      emailFilled = await fillFirstAvailable(authPage, ['#i0116', 'input[name="loginfmt"]', 'input[type="email"]', 'input[autocomplete="username"]', 'input[aria-label*="email" i]'], account.email);
    }
    if (!emailFilled) {
      throw new Error(`Could not find the email field. ${await describePage(authPage)}`);
    }
    await pressNext(authPage);
    const authStep = await waitForAuthStep(authPage);
    if (authStep === "verification") throw new Error(`Manual verification is required. ${await describePage(authPage)}`);
    if (authStep === "choice" || (await authPage.locator("body").innerText({ timeout: 5000 }).catch(() => "")).includes("more than one account")) {
      const selected = await clickTextCandidate(authPage, [account.email, "Work or school account", "Personal account"], 10000);
      if (!selected) {
        for (let i = 0; i < 4; i += 1) await authPage.keyboard.press("Tab").catch(() => {});
        await authPage.keyboard.press("Enter").catch(() => {});
      }
      await waitIfOpen(authPage, 1500);
      authPage = context.pages().filter((candidate) => !candidate.isClosed()).at(-1) || authPage;
      await waitIfOpen(authPage, 2500);
    }
    if (await clickIfVisible(authPage, ['button:has-text("Use another account")', 'a:has-text("Use another account")', 'button:has-text("Other account")', 'a:has-text("Other account")'], 5000)) {
      if (!await fillFirstAvailable(authPage, ['#i0116', 'input[name="loginfmt"]', 'input[type="email"]', 'input[autocomplete="username"]', 'input[aria-label*="email" i]'], account.email)) {
        throw new Error(`Could not find the email field after account switch. ${await describePage(authPage)}`);
      }
      await pressNext(authPage);
      onLog(`[${index}/${total}] After account switch: ${await describePage(authPage)}`);
    }
    if (!await fillFirstAvailable(authPage, ['#i0118', 'input[name="passwd"]', 'input[type="password"]', 'input[autocomplete="current-password"]', 'input[aria-label*="password" i]'], account.password, 15000)) {
      throw new Error(`Could not find the password field. ${await describePage(authPage)}`);
    }
    await pressNext(authPage);
    await authPage.waitForTimeout(2000);
    const passwordInputs = authPage.locator('input[type="password"]');
    const count = await passwordInputs.count().catch(() => 0);
    if (count >= 2) {
      onLog(`[${index}/${total}] Password change required. Updating password for ${account.email}`);
      if (count >= 3) {
        await passwordInputs.nth(0).fill(account.password);
        await passwordInputs.nth(1).fill(account.newPassword);
        await passwordInputs.nth(2).fill(account.newPassword);
      } else {
        await passwordInputs.nth(0).fill(account.newPassword);
        await passwordInputs.nth(1).fill(account.newPassword);
      }
      await pressNext(authPage);
      await clickIfVisible(authPage, ['button:has-text("No")', 'input[value="No"]', 'button:has-text("Skip")', 'button:has-text("Not now")'], 10000);
      await authPage.waitForTimeout(2500);
      await signOut(authPage);
      onLog(`[${index}/${total}] Finished ${account.email}`);
      return { changed: true };
    }
    onLog(`[${index}/${total}] No password-change form was shown for ${account.email}`);
    await signOut(authPage);
    return { changed: false };
  } finally {
    await context.close().catch(() => {});
  }
}

export async function runRotation(accountsText, { onLog } = {}) {
  const log = onLog || (() => {});
  const accounts = parseAccounts(accountsText);
  if (!accounts.length) throw new Error("No accounts were provided.");
  log("Starting.");
  log("Launching browser...");
  await flushUi();
  const browser = await withTimeout(
    chromium.launch({ headless: false }),
    45000,
    "Browser launch timed out after 45s. Check whether Chromium is blocked, hidden behind another window, or waiting on macOS permissions."
  );
  const results = [];
  try {
    for (let i = 0; i < accounts.length; i += 1) {
      const account = accounts[i];
      try {
        const { changed } = await runAccount(browser, account, i + 1, accounts.length, log);
        results.push({ ...account, status: changed ? "DONE" : "SKIPPED: password was not changed" });
      } catch (error) {
        results.push({ ...account, status: `FAILED: ${error.message}` });
        log(`[${i + 1}/${accounts.length}] Failed ${account.email}: ${error.message}`);
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }
  log("Finished.");
  return {
    results,
    resultText: buildResultText(results)
  };
}
