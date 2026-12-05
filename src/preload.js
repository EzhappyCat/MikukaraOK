/* 只暴露三个窗口控制方法，前端拿不到其他 Node 能力 */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("__win", {
  min: () => ipcRenderer.send("win-min"),
  max: () => ipcRenderer.send("win-max"),
  close: () => ipcRenderer.send("win-close")
});
