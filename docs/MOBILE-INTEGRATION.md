# 移动端接入说明（Android / WebView）

桌面 Electron 版不需要本文任何内容，行为完全不变。本页面只在宿主提供 `window.__mobile` 桥时启用移动端增强；没有桥时全部走原有桌面路径。

## 1. 已由前端完成的适配

| 项 | 实现 | 位置 |
|---|---|---|
| 触控目标 | `@media(pointer:coarse)` 下按钮/下拉/输入框/曲目项最小高度 44px，桌面不受影响 | `src/index.html` 样式区 |
| 平板横屏 | `@media(min-width:820px) and (orientation:landscape)` 两栏：左视频、右歌词，曲库/设置/播控通栏；手机竖屏仍是单列长条 | 同上 |
| 文件选择 | 所有文件入口统一走 `pickFile(selector)`，宿主可接管；未接管时仍触发隐藏 `<input type=file>`，由 `WebChromeClient.onShowFileChooser` 正常处理 | `src/index.html` |
| 持久存储 | 启动时调用 `navigator.storage.persist()`；不支持/被拒静默继续，配合「导出全库备份」使用 | `requestPersistentStorage()` |
| 计算线程 | 词表 gzip 解压 + 整行最长匹配注音搬进 Blob URL Worker；Worker 不可用时自动退回主线程 | `DICT_WORKER_SRC` / `dictWorkerTask()` |
| 媒体桥 | 播放状态推送、进度限流推送、退出停播，以及原生锁屏按钮回传入口 | `syncMediaSession()` / `window.mikukaraMobileAction` |

## 2. 宿主需要实现的桥（可选，缺一不影响桌面版）

```js
window.__mobile = {
  // 可选。返回 true = 宿主接管文件选择；返回 false / 不实现 = 页面走 input.click()，
  // 由 WebChromeClient.onShowFileChooser + SAF(ACTION_OPEN_DOCUMENT) 处理。
  pickFile(selector) { return false; },

  // 播放态变化（开始/暂停/切曲）时调用。
  mediaUpdate({ title, artist, playing, position, duration }) {},

  // 播放中每 5 秒一次，仅用于锁屏进度。
  mediaPosition(seconds) {},

  // 页面退出 / 切后台停播时调用，用于撤销前台服务通知。
  mediaStop() {}
};
```

### 文件选择（推荐路径）

不要实现 `pickFile`，直接让隐藏 input 触发 `WebChromeClient.onShowFileChooser`。在 `onShowFileChooser` 里用 `Intent.ACTION_OPEN_DOCUMENT` + `CATEGORY_OPENABLE`，按 `accept` 设置 MIME，并对返回的 URI 调用 `takePersistableUriPermission`；WebView 会把选中的文件填回 input，后续解析逻辑无需改动。`#audio-file` 的 accept 同时包含音频与视频及 `.flac/.mkv` 等扩展名。

### 前台服务与锁屏控制

1. Android 8+ 用 `startForegroundService` + 常驻通知，否则后台播放会被系统杀掉；通知里只放播放/暂停/上一句/下一句。
2. 用 `MediaSessionCompat` 注册 `MediaButtonReceiver`，在收到按钮事件后调用 `webView.evaluateJavascript("window.mikukaraMobileAction('play')", ...)`；合法 action 为 `play` / `pause` / `next` / `prev`。
3. 处理音频焦点（`AudioManager.requestAudioFocus`）：来电时暂停，恢复焦点后可继续。
4. 页面通过 `mediaUpdate` / `mediaPosition` 推状态，宿主不要自行解析歌词或计时。

### 持久存储

`navigator.storage.persist()` 只是申请，系统仍可拒绝。曲库数据都在 Electron userData 对应的 WebView 存储里；引导用户定期用「导出全库备份」更可靠。备份不含音视频本体，恢复后按文件名重新选择即可接回。

## 3. 已知边界

- 目前仓库只有源码与桥接契约，**没有 Android 工程 / APK**；打包前需自行建 Capacitor 或自写 WebView 壳。
- WebView 内的 `navigator.mediaSession` 未必驱动锁屏，必须靠上面的原生桥。
- `DecompressionStream` 需要较新的 WebView（Chrome 80+ / iOS 16.4+）；旧环境会在自动注音时给出明确错误，其余功能不受影响。
- 全屏播放依赖 `requestFullscreen` / `webkitEnterFullscreen`；Android WebView 通常需要在原生侧另行支持全屏 Activity。
