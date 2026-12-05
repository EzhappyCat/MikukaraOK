# MikukaraOK — 日语跟唱练习器

离线优先的桌面跟唱练习工具：假名注音、逐句循环、慢速播放、本地音视频、LRCLIB 歌词搜索。网页与 Electron 共用同一份单文件前端源码。

> 仓库状态：**基线已纳管（A1–A4 完成），当前版本 2.4.0**。源码基线来自 `MikuKara-v5/run-fixed28`，内置示例曲已移除；`good-2.1.0-baseline` 标签标记用户确认的接手基线。门禁实测 308 passed / 0 failed。尚未 push / 发布 release。

## 快速开始

```bash
npm install          # electron / electron-builder / @electron/asar
npm start            # 直接跑 src/ 里的页面
```

从源码构建（只依赖 `src/` 这一份源码）：

```bash
node tools/build-local.js            # 本地版：注入 local-only/ 素材，产物名 MikuKara
node tools/build-public.js           # 发布版：不读 local-only/，产物名 MikukaraOK
node tools/verify.js                 # 质量门禁
```

两个构建都输出到 `.build/<local|public>/dist/win-unpacked/`；`--asar-only` 只生成 `app.asar`，`--shell=<目录>` 可复用已有 Electron 外壳目录加快构建。

## 目录

| 路径 | 用途 |
|---|---|
| `src/` | **唯一源码**：index.html / main.js / preload.js / package.json / reading-dict.js |
| `local-only/` | 本机自用素材，gitignore，不进发布构建 |
| `tools/` | 双构建脚本与质量门禁 |
| `docs/` | 设计、任务、上架计划与历史文档 |
| `.build/` | 构建产物，gitignore |

## 隐私与数据

歌词搜索只向 LRCLIB 发送搜索词；音视频与所有个人修改保存在本机 Electron userData（localStorage / IndexedDB）。源码仓库不包含用户曲库，任何构建都不会读写它。

### 全库备份与恢复

设置面板的「备份」一行提供 **导出全库备份 / 导入全库备份**：

- 导出的 JSON 含曲目、歌词（含逐字时间）、读音/译文修正、句级时间微调、全局设置与背景图。
- **不含音视频本体**（体积太大），只记录文件名；恢复后重新选择同名文件即可自动接回歌词与修正。
- 导入会先二次确认并整库覆盖，当前曲库不可恢复；版本不兼容或格式错误会明确报错，不会写坏现有存档。
- 导入完成后仍走原有 `save()` 落盘逻辑，写盘失败会照常弹出醒目横幅。

旧的「导出我的注音 / 微调」仍只导出当前曲目的修正，两条路径互不影响。

### 歌词版本比对

同一首歌在 LRCLIB 常有多条版本（不同上传者、翻唱、错字）。点「版本比对」会按当前曲目名与歌手检索，在下拉候选里**自选一条作基准**：

- 只标文字差异：忽略空格、标点、浊音与片假名写法；相似度低于 0.6 或无对应的本地行会标红，并在行尾显示基准片段。
- **标红不改词**：不会把基准歌词写进当前曲目；要改仍走点词编辑。没有「采用」按钮，判断权在你。
- 标记跟随曲目存盘（ `compareMap` ），切歌、重启、全库备份都会保留；换歌词后旧标记自动失效，重新点按钮即可重算。
- 断网或 LRCLIB 出错会明确提示，当前歌词保持不变。

### 移动端（Android / WebView）

桌面 Electron 行为不变；前端已备好触屏 44px 触控目标、平板横屏两栏、SAF 文件选择桥、持久存储申请、Worker 后台注音与原生锁屏控制回传。**仓库暂不含 Android 工程 / APK**，宿主接口契约与接入步骤见 [docs/MOBILE-INTEGRATION.md](docs/MOBILE-INTEGRATION.md)。

详细功能说明见 [docs/README-legacy.md](docs/README-legacy.md)，设计与决策见 [docs/DESIGN.md](docs/DESIGN.md) / [docs/DESIGN-10-v2.md](docs/DESIGN-10-v2.md)，上架计划见 [docs/PUBLISH-PLAN.md](docs/PUBLISH-PLAN.md)。

## 许可证

本项目代码采用 [MIT](LICENSE)。第三方组件（字体、词表、Electron、Chromium）的授权说明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)，许可原文保存在 `third-party/`。
