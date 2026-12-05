# MikukaraOK — 日语跟唱练习器

离线优先的桌面跟唱练习工具：假名注音、逐句循环、慢速播放、本地音视频、LRCLIB 歌词搜索。网页与 Electron 共用同一份单文件前端源码。

> 仓库状态：**建仓与净化阶段（A1–A3 完成）**。源码基线来自 `MikuKara-v5/run-fixed28`，内置示例曲已移除，门禁实测 235 passed / 0 failed。首次提交与上架将在后续步骤完成；本仓库尚未发布 release。

## 快速开始

```bash
npm install          # electron / electron-builder / @electron/asar
npx electron .       # 直接跑 src/ 里的页面（需先 cd src 或用构建脚本）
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

详细功能说明见 [docs/README-legacy.md](docs/README-legacy.md)，设计与决策见 [docs/DESIGN.md](docs/DESIGN.md) / [docs/DESIGN-10-v2.md](docs/DESIGN-10-v2.md)，上架计划见 [docs/PUBLISH-PLAN.md](docs/PUBLISH-PLAN.md)。

## 许可证

本项目代码采用 [MIT](LICENSE)。第三方组件（字体、词表、Electron、Chromium）的授权说明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)，许可原文保存在 `third-party/`。
