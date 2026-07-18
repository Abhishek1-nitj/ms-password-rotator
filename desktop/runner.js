import { runRotation } from "./rotator.js";

function writeStream(stream, value) {
  return new Promise((resolve, reject) => {
    stream.write(value, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function write(type, payload) {
  return writeStream(process.stdout, `${JSON.stringify({ type, payload })}\n`);
}

function writeError(message) {
  return writeStream(process.stderr, `${JSON.stringify(message)}\n`);
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", async () => {
  try {
    const { accountsText } = JSON.parse(input || "{}");
    await write("log", `Runner received ${accountsText?.length || 0} bytes of input.`);
    const result = await runRotation(accountsText, {
      onLog(message) {
        return write("log", message);
      }
    });
    await write("done", result);
    process.exitCode = 0;
  } catch (error) {
    await writeError(error.message || String(error));
    process.exitCode = 1;
  }
});

process.on("uncaughtException", (error) => {
  void writeError(`Runner uncaughtException: ${error.stack || error.message}`);
  process.exitCode = 1;
});

process.on("unhandledRejection", (error) => {
  void writeError(`Runner unhandledRejection: ${error?.stack || error?.message || String(error)}`);
  process.exitCode = 1;
});
