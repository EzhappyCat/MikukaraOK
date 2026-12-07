/* 窗口控制 + 网易云歌词代理（只接受数字 ID，主进程校验并拼 URL） */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("__win", {
  min: () => ipcRenderer.send("win-min"),
  max: () => ipcRenderer.send("win-max"),
  close: () => ipcRenderer.send("win-close"),
  fetchNcmLyric: (id) => ipcRenderer.invoke("ncm-lyric", id)
});
