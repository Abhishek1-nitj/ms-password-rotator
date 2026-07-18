import { app, BrowserWindow, ipcMain } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let activeRun = false;
let activeChild = null;
let startupTimer = null;
const debugLogPath = path.join(path.dirname(__dirname), "desktop-debug.log");

function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send(channel, payload);
}

function logDebug(message) {
  const line = `${new Date().toISOString()} ${message}\n`;
  fs.appendFileSync(debugLogPath, line);
}

function readDebugLog() {
  try {
    return fs.readFileSync(debugLogPath, "utf8");
  } catch {
    return "";
  }
}

function clearStartupTimer() {
  if (!startupTimer) return;
  clearTimeout(startupTimer);
  startupTimer = null;
}

function finishRun() {
  clearStartupTimer();
  activeRun = false;
  activeChild = null;
}

function emitParsedLines(buffer, channel) {
  const parts = buffer.split("\n");
  const rest = parts.pop() || "";
  const messages = [];
  for (const line of parts) {
    if (!line.trim()) continue;
    try {
      const message = JSON.parse(line);
      messages.push(message);
      sendToRenderer(channel, message);
    } catch {
      sendToRenderer("rotation:error", `${channel === "rotation:error" ? "ERR" : "LOG"} ${line}`);
    }
  }
  return { rest, messages };
}

function createWindow() {
  logDebug("Creating browser window.");
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 920,
    minWidth: 1080,
    minHeight: 760,
    backgroundColor: "#eef2f8",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.webContents.on("did-fail-load", (_event, code, description) => {
    logDebug(`Renderer did-fail-load code=${code} description=${description}`);
  });
}

function getRunnerCommand() {
  const nodeExecPath = process.env.npm_node_execpath;
  if (nodeExecPath) {
    return {
      command: nodeExecPath,
      env: process.env
    };
  }
  return {
    command: process.execPath,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1"
    }
  };
}

ipcMain.handle("rotation:start", async (_event, accountsText) => {
  logDebug(`Received rotation:start. activeRun=${activeRun} inputLength=${accountsText?.length || 0}`);
  if (activeRun) {
    throw new Error("A run is already in progress.");
  }
  activeRun = true;
  sendToRenderer("rotation:started");
  sendToRenderer("rotation:message", { type: "log", payload: "Main process received start request." });
  const runner = getRunnerCommand();
  const child = spawn(runner.command, [path.join(__dirname, "runner.js")], {
    cwd: path.dirname(__dirname),
    env: runner.env,
    stdio: ["pipe", "pipe", "pipe"]
  });
  logDebug(`Spawned runner command=${runner.command} pid=${child.pid || "unknown"}`);
  activeChild = child;
  let stdoutBuffer = "";
  let stderrBuffer = "";
  let sawWorkerOutput = false;
  let sawDoneMessage = false;
  startupTimer = setTimeout(() => {
    if (!activeChild || activeChild.pid !== child.pid || sawWorkerOutput) return;
    logDebug(`Worker startup timeout pid=${child.pid || "unknown"}`);
    child.kill();
    sendToRenderer("rotation:error", "Worker did not start. Electron must spawn the runner in Node mode.");
  }, 10000);
  child.on("spawn", () => {
    logDebug(`Worker spawn event pid=${child.pid}`);
    sendToRenderer("rotation:message", { type: "log", payload: `Main process started worker pid ${child.pid}...` });
  });
  child.stdout.on("data", (chunk) => {
    sawWorkerOutput = true;
    clearStartupTimer();
    logDebug(`Worker stdout chunk=${JSON.stringify(chunk.toString())}`);
    const parsed = emitParsedLines(stdoutBuffer + chunk.toString(), "rotation:message");
    stdoutBuffer = parsed.rest;
    if (parsed.messages.some((message) => message?.type === "done")) sawDoneMessage = true;
  });
  child.stderr.on("data", (chunk) => {
    sawWorkerOutput = true;
    clearStartupTimer();
    logDebug(`Worker stderr chunk=${JSON.stringify(chunk.toString())}`);
    const parsed = emitParsedLines(stderrBuffer + chunk.toString(), "rotation:error");
    stderrBuffer = parsed.rest;
  });
  child.on("error", (error) => {
    logDebug(`Worker error ${error.message}`);
    finishRun();
    sendToRenderer("rotation:error", error.message);
  });
  child.on("exit", (code) => {
    logDebug(`Worker exit code=${code} stdoutLen=${stdoutBuffer.length} stderrLen=${stderrBuffer.length}`);
    finishRun();
    if (stdoutBuffer.trim()) {
      try {
        const message = JSON.parse(stdoutBuffer.trim());
        if (message?.type === "done") sawDoneMessage = true;
        sendToRenderer("rotation:message", message);
      } catch {}
    }
    if (code !== 0 && stderrBuffer.trim()) {
      sendToRenderer("rotation:error", stderrBuffer.trim());
      return;
    }
    if (code !== 0) {
      sendToRenderer("rotation:error", `Worker exited with code ${code}.`);
      return;
    }
    if (!sawDoneMessage) {
      sendToRenderer("rotation:error", "Worker exited without sending any result.");
    }
  });
  child.stdin.write(JSON.stringify({ accountsText }));
  child.stdin.end();
  return {
    ok: true,
    pid: child.pid || null,
    runner: runner.command
  };
});

ipcMain.handle("rotation:debug-log", async () => readDebugLog());

process.on("uncaughtException", (error) => {
  logDebug(`uncaughtException ${error.stack || error.message}`);
  sendToRenderer("rotation:error", `Main process crashed: ${error.message}`);
});

process.on("unhandledRejection", (error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  logDebug(`unhandledRejection ${message}`);
  sendToRenderer("rotation:error", `Main process rejected: ${String(error?.message || error)}`);
});

app.whenReady().then(() => {
  logDebug(`App ready. execPath=${process.execPath} npm_node_execpath=${process.env.npm_node_execpath || ""}`);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
