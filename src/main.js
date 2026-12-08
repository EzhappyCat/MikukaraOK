/* MikuKara — Electron 主进程
 * 职责极薄：开一个窗口，加载同目录的 index.html。
 * 所有业务逻辑都在前端单文件里，网页版与 EXE 共用同一份代码。
 */
const { app, BrowserWindow, shell, Menu, ipcMain } = require("electron");
const path = require("path");

// 默认走 GPU：让启动从 5-6 秒降到 1-2 秒（用户机器有独立显卡）。
// 兜底：检测到 GPU 进程崩溃时，用 --software-render 重启一次，退回软件渲染。
// 这样独显机器快，远程/虚拟化环境也不会闪退。
const SOFTWARE = process.argv.includes("--software-render");
if (SOFTWARE) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch("disable-gpu");
  app.commandLine.appendSwitch("disable-gpu-compositing");
  app.commandLine.appendSwitch("disable-features", "VizDisplayCompositor");
}
app.commandLine.appendSwitch("no-sandbox");

// 应用数据隔离：localStorage / 缓存落在 userData，不污染网页版。
// 目录名保留 JUta-karaoke 是为了兼容旧存档（改名不动数据，避免用户丢失已存曲目）。
app.setPath("userData", path.join(app.getPath("appData"), "JUta-karaoke"));

let win = null;

/* 单实例锁：绝不允许多开。多进程同时读写同一个 userData 会让 localStorage
   的 leveldb 被锁死、写入全部失败，导致已保存的数据无法恢复。 */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}

/* GPU 崩溃兜底：只回退一次，避免无限重启。
   关键：正常退出 / timeout 强杀时 GPU 子进程也会"gone"，必须排除，
   否则退出的瞬间又 relaunch 出一个新进程——正是残留进程的来源之一。 */
let gpuRetried = false, quitting = false;
app.on("child-process-gone", (event, details) => {
  if (quitting) return;
  if (details && details.type === "GPU" && !gpuRetried && !SOFTWARE) {
    gpuRetried = true;
    app.relaunch({ args: process.argv.slice(1).concat("--software-render") });
    app.exit(0);
  }
});

/* 自绘标题栏按钮的 IPC：minimize / maximize-restore / close */
ipcMain.on("win-min", () => { if(win && !win.isDestroyed()) win.minimize(); });
ipcMain.on("win-max", () => { if(win && !win.isDestroyed()) win.isMaximized() ? win.unmaximize() : win.maximize(); });
ipcMain.on("win-close", () => { if(win && !win.isDestroyed()) win.close(); });

/* 网易云歌词代理：渲染进程 webSecurity 开启，直接 fetch 会被 CORS 拦。
   安全边界：只接受纯数字歌曲 ID，URL 由主进程拼接、不接受前端传来的任意 URL，
   避免被当作任意地址代理；只返回歌词所需字段，不带 Cookie / 凭证。 */
ipcMain.handle("ncm-lyric", async (event, rawId) => {
  const id = String(rawId == null ? "" : rawId).trim();
  if(!/^\d{1,15}$/.test(id)) throw new Error("只接受数字歌曲 ID");
  const url = `https://music.163.com/api/song/lyric?id=${id}&lv=1&kv=1&tv=-1`;
  const res = await fetch(url, {
    headers: { "Referer": "https://music.163.com/", "User-Agent": "Mozilla/5.0" }
  });
  if(!res.ok) throw new Error("网易云返回 HTTP " + res.status);
  const data = await res.json();
  return {
    lrc: (data.lrc && data.lrc.lyric) || "",
    tlyric: (data.tlyric && data.tlyric.lyric) || ""
  };
});

/* QQ 音乐歌词代理：songmid 必须 14 位字母数字，URL 固定；歌词/译文是 Base64。
   实测端点：c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=<mid>&format=json&g_tk=5381 */
ipcMain.handle("qq-lyric", async (event, rawMid) => {
  const mid = String(rawMid == null ? "" : rawMid).trim();
  if(!/^[0-9a-zA-Z]{14}$/.test(mid)) throw new Error("QQ 音乐 songmid 必须是 14 位字母数字");
  const url = `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${mid}&format=json&g_tk=5381`;
  const res = await fetch(url, {
    headers: { "Referer": "https://y.qq.com/n/ryqq/player", "User-Agent": "Mozilla/5.0" }
  });
  if(!res.ok) throw new Error("QQ 音乐返回 HTTP " + res.status);
  const data = await res.json();
  /* 1101/-1301 = 需要登录态或已限流：裸调拿不到歌词，明确告知而非返回空 */
  if(data.retcode && data.retcode !== 0) throw new Error("QQ 音乐接口需要登录态或已限流（错误码 " + data.retcode + "），请换网易云链接");
  const dec = s => { try{ return Buffer.from(String(s || ""), "base64").toString("utf8"); }catch(e){ return ""; } };
  return { lrc: dec(data.lyric), tlyric: dec(data.trans) };
});

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 920,
    minHeight: 640,
    title: "日语跟唱练习器",
    backgroundColor: "#1a1a19",
    // 自绘透明标题栏按钮：不用系统 titleBarOverlay（那是一块去不掉的黑底）。
    // 前端画 — □ X，preload 桥接 IPC；□ 走标准最大化/还原，不转全屏。
    titleBarStyle: "hidden",
    webPreferences: {
      nodeIntegration: false,      // 前端不需要 Node，保持最小权限
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
      webSecurity: true,
      spellcheck: false
    }
  });

  win.loadFile(path.join(__dirname, "index.html"));

  // 外部链接走系统浏览器，不在应用内开新窗口
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // 仅 F11 主动切全屏、Esc 退出；最大化按钮不接全屏，避免退不出来。
  // 前端无 Node 权限，按键拦截放主进程，保证任何焦点下都能退出。
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (input.key === "Escape" && win.isFullScreen()) {
      win.setFullScreen(false);
      event.preventDefault();
    }
  });

  // 去掉 File/Edit/View/Window 英文菜单栏：练歌功能已全部在前端，菜单无实用项
  Menu.setApplicationMenu(null);
}

app.whenReady().then(() => {
  if (!gotLock) return;   // 抢锁失败的实例不建窗口
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

/* 关闭最后一个窗口就彻底退出。不要在后台驻留 —— 残留进程会锁住 userData，
   导致 localStorage 写入失败、下次启动读空、存档被兜底覆盖。 */
app.on("window-all-closed", () => {
  app.quit();
});
app.on("before-quit", () => {
  quitting = true;
  if (win && !win.isDestroyed()) win.destroy();
  win = null;
});
