const accounts = document.getElementById("accounts");
const start = document.getElementById("start");
const clear = document.getElementById("clear");
const copy = document.getElementById("copy");
const status = document.getElementById("status");
const progress = document.getElementById("progress");
const result = document.getElementById("result");
let debugPoll = null;
const appApi = window.rotatorApp;

function setStatus(text, mode = "") {
  status.textContent = text;
  status.className = `status ${mode}`.trim();
}

function resetOutput() {
  progress.textContent = "Waiting.";
  result.value = "";
}

function appendProgress(text) {
  progress.textContent = progress.textContent === "Waiting." ? text : `${progress.textContent}\n${text}`;
  progress.scrollTop = progress.scrollHeight;
}

async function refreshDebugLog() {
  if (!appApi?.readDebugLog) return;
  try {
    const log = await appApi.readDebugLog();
    if (!log.trim()) return;
    progress.textContent = log.trim();
    progress.scrollTop = progress.scrollHeight;
  } catch {}
}

function startDebugPolling() {
  if (debugPoll) clearInterval(debugPoll);
  debugPoll = setInterval(refreshDebugLog, 1000);
}

function stopDebugPolling() {
  if (!debugPoll) return;
  clearInterval(debugPoll);
  debugPoll = null;
}

async function run() {
  if (!appApi?.run) {
    appendProgress("ERROR: preload bridge not available. window.rotatorApp was not exposed.");
    setStatus("Needs attention");
    start.disabled = false;
    return;
  }
  start.disabled = true;
  resetOutput();
  setStatus("Running", "running");
  progress.textContent = "Starting...";
  startDebugPolling();
  try {
    const info = await appApi.run(accounts.value);
    appendProgress(`ACK: main process accepted the run. pid=${info.pid || "unknown"} runner=${info.runner}`);
  } catch (error) {
    appendProgress(`ERROR: ${error.message || String(error)}`);
    setStatus("Needs attention");
    start.disabled = false;
    stopDebugPolling();
  }
}

start.addEventListener("click", run);
clear.addEventListener("click", () => {
  accounts.value = "";
  resetOutput();
  setStatus("Ready");
});
copy.addEventListener("click", () => navigator.clipboard.writeText(result.value));
if (!appApi) {
  appendProgress("ERROR: preload bridge missing. The Electron preload script did not expose window.rotatorApp.");
  setStatus("Needs attention");
} else {
  appApi.onStarted(() => {
    if (progress.textContent === "Waiting.") progress.textContent = "Starting...";
  });
  appApi.onMessage((message) => {
    if (message.type === "log") {
      appendProgress(message.payload);
      return;
    }
    if (message.type === "done") {
      result.value = message.payload.resultText;
      setStatus("Done", "done");
      start.disabled = false;
      stopDebugPolling();
    }
  });
  appApi.onError((message) => {
    appendProgress(`ERROR: ${message}`);
    setStatus("Needs attention");
    start.disabled = false;
    stopDebugPolling();
  });
}
resetOutput();
