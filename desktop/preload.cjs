const { contextBridge, ipcRenderer } = require("electron");

const api = {
  run(accountsText) {
    return ipcRenderer.invoke("rotation:start", accountsText);
  },
  readDebugLog() {
    return ipcRenderer.invoke("rotation:debug-log");
  },
  onStarted(callback) {
    const listener = () => callback();
    ipcRenderer.on("rotation:started", listener);
    return () => ipcRenderer.removeListener("rotation:started", listener);
  },
  onMessage(callback) {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("rotation:message", listener);
    return () => ipcRenderer.removeListener("rotation:message", listener);
  },
  onError(callback) {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("rotation:error", listener);
    return () => ipcRenderer.removeListener("rotation:error", listener);
  }
};

contextBridge.exposeInMainWorld("rotatorApp", api);
