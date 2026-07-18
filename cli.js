import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { runRotation } from "./desktop/rotator.js";

async function promptLines() {
  const rl = readline.createInterface({ input, output });
  const lines = [];
  try {
    output.write("Enter email/password pairs.\n");
    output.write("Leave email empty to start.\n\n");
    while (true) {
      const email = (await rl.question("Email: ")).trim();
      if (!email) break;
      const password = await rl.question("Password: ");
      lines.push(`Email: ${email} Pass: ${password}`);
      const more = (await rl.question("Add another pair? (y/N): ")).trim().toLowerCase();
      if (more !== "y" && more !== "yes") break;
    }
    return lines.join("\n");
  } finally {
    rl.close();
  }
}

async function readAccountsText() {
  if (!input.isTTY) {
    let data = "";
    for await (const chunk of input) data += chunk;
    return data.trim();
  }
  return await promptLines();
}

async function main() {
  const accountsText = await readAccountsText();
  if (!accountsText.trim()) {
    output.write("No accounts provided.\n");
    process.exit(1);
  }
  output.write("Input received. Starting automation...\n");
  let heartbeatStep = 0;
  const heartbeat = setInterval(() => {
    heartbeatStep += 1;
    const message = heartbeatStep === 1
      ? "Still working... if no browser appears soon, the next timeout will print a concrete error."
      : `Still working... ${heartbeatStep * 10}s elapsed.`;
    output.write(`${message}\n`);
  }, 10000);
  const { resultText } = await runRotation(accountsText, {
    onLog(message) {
      output.write(`${message}\n`);
    }
  });
  clearInterval(heartbeat);
  output.write("\nUpdated passwords:\n");
  output.write(`${resultText}\n`);
}

main().catch((error) => {
  console.error(`ERROR: ${error.message || String(error)}`);
  console.error(error.message || String(error));
  process.exit(1);
});
