/* 窗口控制 + 在线歌词代理（主进程校验 ID 并拼 URL，前端拿不到任意 URL 代理能力） */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("__win", {
  min: () => ipcRenderer.send("win-min"),
  max: () => ipcRenderer.send("win-max"),
  close: () => ipcRenderer.send("win-close"),
  fetchNcmLyric: (id) => ipcRenderer.invoke("ncm-lyric", id),
  fetchQqLyric: (mid) => ipcRenderer.invoke("qq-lyric", mid)
});
