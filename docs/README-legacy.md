# MikuKara — 日语歌曲跟唱练习器 / Japanese Karaoke Practice Tool

> 一个离线的桌面跟唱练习器：假名注音、逐句循环、慢速播放、本地音视频、LRCLIB 歌词搜索。
> An offline desktop karaoke practice tool: furigana, line looping, slow playback, local media, LRCLIB lyrics search.

---

## 目录 / Contents

- [简体中文](#简体中文)
- [English](#english)
- [日本語](#日本語)
- [한국어](#한국어)

---

## 简体中文

### 简介

MikuKara 是一个为日语歌曲跟唱练习设计的离线桌面工具。它把歌词显示成"原文 + 假名注音"，支持逐句循环、变速播放、全局时间偏移，可以导入本地音频/视频并自动搜索 LRCLIB 歌词。所有数据（歌词修正、读音、译文、时间微调、音视频副本）都保存在本机，不上传网络。

### 功能

- **假名注音**：原文上方显示平假名，支持自动注音（离线 20 万条词表）、点击单个词修改读音
- **逐句练习**：上一句 / 下一句 / 重播本句 / 循环当前句
- **变速与偏移**：0.5× 起的播放速度，全局偏移对齐音画
- **本地媒体**：导入 mp3 / flac / m4a / ogg / wav 音频，或 mp4 / m4v / mov / webm / mkv 视频；文件副本存进 IndexedDB，重启后自动接回
- **歌词**：导入 .lrc、搜索 LRCLIB（无内置示例曲）；支持逐字同步歌词（本地导入）
- **译文**：逐行添加中文译文
- **外观**：暗色/亮色主题、三档背景效果（默认含歌词栏毛玻璃）、自定义背景图、小/中/大/自适应四档缩放
- **持久化**：所有改动即时保存到浏览器本地存储

### 使用方法

1. 直接运行 `MikuKara.exe`（Windows），或在浏览器打开 `index.html`
2. 点击「选择本地音频 / 视频」载入歌曲，或先把文件拖进窗口
3. 点「搜 LRCLIB」搜索歌词，选中后点「使用」；也可导入本地 .lrc
4. 用「上一句 / 下一句」逐句练习，按播放键开始

### 从源码构建

```bash
npm install
npx electron .
```

打包 EXE 需要 Electron 与 `@electron/asar`，本项目采用复用 `win-unpacked` + 自行生成 `app.asar` 的方式。

### 隐私

完全离线运行。歌词搜索会向 LRCLIB 发起请求（仅搜索词），音视频文件与所有个人修改只保存在本机，不会上传。

---

## English

### Overview

MikuKara is an offline desktop tool designed for practicing singing along to Japanese songs. It displays lyrics with furigana above the original text, supports line looping, variable playback speed, and global timing offset. You can import local audio/video files and search LRCLIB for synced lyrics. All data — lyric edits, readings, translations, timing tweaks, and media copies — stays on your machine.

### Features

- **Furigana**: hiragana shown above the original text, with offline auto-annotation (200k-entry dictionary) and per-word manual override
- **Line practice**: previous / next line, replay current line, loop current line
- **Speed & offset**: playback from 0.5×, global offset to align audio with lyrics
- **Local media**: import mp3 / flac / m4a / ogg / wav audio or mp4 / m4v / mov / webm / mkv video; file copies are stored in IndexedDB and restored automatically on restart
- **Lyrics**: import .lrc, search LRCLIB (no built-in demo song); supports word-level synced lyrics via local import
- **Translation**: add per-line translations
- **Appearance**: dark/light theme, three background effects (frosted glass on the lyrics panel by default), custom background image, four zoom levels (small / medium / large / fit)
- **Persistence**: every change is saved instantly to local storage

### Getting started

1. Run `MikuKara.exe` (Windows) or open `index.html` in a browser
2. Click "选择本地音频 / 视频" (Select local audio / video) to load a song, or drag a file into the window
3. Click "搜 LRCLIB" to search lyrics, then "使用" (Use); you can also import a local .lrc
4. Practice line by line with Previous / Next, and press Play to start

### Build from source

```bash
npm install
npx electron .
```

Packaging the EXE requires Electron and `@electron/asar`; this project reuses `win-unpacked` and generates `app.asar` manually.

### Privacy

Runs entirely offline. Lyrics search sends only the search term to LRCLIB. Your media files and all personal edits never leave your computer.

---

## 日本語

### 概要

MikuKara は、日本語歌曲のカラオケ練習のために作られたオフライン対応のデスクトップツールです。歌詞の上にふりがなを表示し、行単位のリピート、再生速度の変更、全体の時間オフセット調整に対応しています。ローカルの音声・動画ファイルを読み込み、LRCLIB で歌詞を検索できます。歌詞の修正・読み・訳・時間調整・メディアのコピーはすべてローカルに保存され、ネットワークには送信されません。

### 機能

- **ふりがな**：原文の上にひらがなを表示。オフライン辞書（20万語）による自動ふりがなと、単語ごとの手動修正に対応
- **行単位練習**：前の行 / 次の行 / 現在行のリピート / 現在行のループ
- **速度とオフセット**：0.5倍からの再生速度、音と歌詞を合わせる全体オフセット
- **ローカルメディア**：mp3 / flac / m4a / ogg / wav 音声、mp4 / m4v / mov / webm / mkv 動画を読み込み。ファイルのコピーは IndexedDB に保存され、再起動時に自動で復元
- **歌詞**：.lrc のインポート、LRCLIB 検索（内蔵デモ曲なし）。ローカルインポートによる単語単位の同期歌詞にも対応
- **翻訳**：行ごとに訳を追加
- **外観**：ダーク/ライトテーマ、3種類の背景効果（歌詞欄のすりガラスがデフォルト）、カスタム背景画像、4段階のズーム（小 / 中 / 大 / フィット）
- **永続化**：すべての変更が即座にローカルストレージへ保存

### 使い方

1. `MikuKara.exe`（Windows）を実行するか、ブラウザで `index.html` を開く
2. 「选择本地音频 / 视频」（ローカルの音声・動画を選択）をクリックして曲を読み込む、またはファイルをウィンドウにドラッグ
3. 「搜 LRCLIB」で歌詞を検索し、「使用」をクリック。ローカルの .lrc もインポート可能
4. 「前の行 / 次の行」で行単位に練習し、再生ボタンで開始

### ソースからビルド

```bash
npm install
npx electron .
```

EXE のパッケージングには Electron と `@electron/asar` が必要です。本プロジェクトは `win-unpacked` を再利用し、`app.asar` を手動で生成します。

### プライバシー

完全にオフラインで動作します。歌詞検索時は検索語のみ LRCLIB に送信され、メディアファイルと個人の編集内容は外部に送信されません。

---

## 한국어

### 개요

MikuKara는 일본어 노래 따라 부르기 연습을 위해 만든 오프라인 데스크톱 도구입니다. 가사 위에 후리가나를 표시하고, 줄 단위 반복, 재생 속도 조절, 전체 시간 오프셋 조정을 지원합니다. 로컬 오디오/비디오 파일을 불러오고 LRCLIB에서 가사를 검색할 수 있습니다. 가사 수정, 읽기, 번역, 시간 조정, 미디어 사본은 모두 로컬에 저장되며 네트워크로 전송되지 않습니다.

### 기능

- **후리가나**: 원문 위에 히라가나 표시. 오프라인 사전(20만 단어) 자동 후리가나와 단어별 수동 수정 지원
- **줄 단위 연습**: 이전 줄 / 다음 줄 / 현재 줄 다시 재생 / 현재 줄 반복
- **속도와 오프셋**: 0.5배부터 재생 속도 조절, 오디오와 가사를 맞추는 전체 오프셋
- **로컬 미디어**: mp3 / flac / m4a / ogg / wav 오디오, mp4 / m4v / mov / webm / mkv 비디오 불러오기. 파일 사본은 IndexedDB에 저장되어 재시작 시 자동 복원
- **가사**: .lrc 가져오기, LRCLIB 검색(내장 데모 곡 없음). 로컬 가져오기를 통한 단어 단위 동기 가사 지원
- **번역**: 줄별 번역 추가
- **외관**: 다크/라이트 테마, 3가지 배경 효과(가사 영역 서리 유리 기본), 사용자 지정 배경 이미지, 4단계 확대(작게 / 보통 / 크게 / 맞춤)
- **영속성**: 모든 변경 사항이 즉시 로컬 저장소에 저장

### 사용법

1. `MikuKara.exe`(Windows)를 실행하거나 브라우저에서 `index.html`을 엽니다
2. "选择本地音频 / 视频"(로컬 오디오/비디오 선택)를 클릭해 곡을 불러오거나, 파일을 창으로 드래그합니다
3. "搜 LRCLIB"로 가사를 검색하고 "使用"를 클릭합니다. 로컬 .lrc도 가져올 수 있습니다
4. "이전 줄 / 다음 줄"로 줄 단위 연습을 하고 재생 버튼으로 시작합니다

### 소스에서 빌드

```bash
npm install
npx electron .
```

EXE 패키징에는 Electron과 `@electron/asar`가 필요합니다. 이 프로젝트는 `win-unpacked`를 재사용하고 `app.asar`를 직접 생성합니다.

### 개인정보

완전히 오프라인으로 실행됩니다. 가사 검색 시 검색어만 LRCLIB로 전송되며, 미디어 파일과 모든 개인 수정 사항은 외부로 전송되지 않습니다.
