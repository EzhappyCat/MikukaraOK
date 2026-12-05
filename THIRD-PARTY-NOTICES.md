# THIRD-PARTY-NOTICES — 第三方组件与授权声明

本项目（MikukaraOK）自身代码使用 [MIT License](LICENSE)。下面列出随源码或构建产物分发的第三方组件及其授权要求。
许可原文以 `third-party/` 目录下的文件为准；这些文件是从上游原样复制的，未作改写。

| 组件 | 用途 | 许可证 | 原文文件 |
|---|---|---|---|
| Noto Sans CJK JP → 子集字体 `ShunranJP` | 内嵌在 `src/index.html` 的歌词字体 | SIL Open Font License 1.1 | [third-party/OFL-1.1.txt](third-party/OFL-1.1.txt) |
| kuromoji.js（构建期） | 生成离线假名注音词表 `src/reading-dict.js` | Apache License 2.0 | [third-party/LICENSE-2.0.txt](third-party/LICENSE-2.0.txt)、[third-party/NOTICE-kuromoji.md](third-party/NOTICE-kuromoji.md) |
| mecab-ipadic-2.7.0-20070801（词表数据源） | 上述词表的原始数据 | NAIST 版权声明 + ICOT Free Software 条款（含 NO WARRANTY） | [third-party/NOTICE-kuromoji.md](third-party/NOTICE-kuromoji.md) |
| Electron 45.5.0 | 桌面运行壳 | MIT | [third-party/LICENSE.electron.txt](third-party/LICENSE.electron.txt) |
| Chromium 及其内置组件 | Electron 自带，随 EXE 分发 | BSD 等多种混合许可 | [third-party/LICENSES.chromium.html](third-party/LICENSES.chromium.html) |

---

## 1. 字体：ShunranJP（SIL OFL 1.1）

`src/index.html` 中 `FONT-EMBED START / END` 之间内嵌的字体，是从 **Noto Sans CJK JP Regular**（Adobe + Google，仓库 `googlefonts/noto-cjk`，文件 `Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf`）取字符集后生成的子集。

- 上游许可：SIL Open Font License 1.1，全文见 [third-party/OFL-1.1.txt](third-party/OFL-1.1.txt)。
- 上游版权行：`Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'`。
- 本字体已按 OFL 第 3 条改名为 **ShunranJP**，未沿用原字体名或保留字体名 `Source`。
- 字体随软件一起分发，不单独出售；分发时保留上述版权行与 OFL 全文。
- 重新生成子集：`pip install fonttools brotli` 后运行根目录的 `build-font.py`（脚本会自动下载源 OTF，并用当前 `index.html` 出现的字符重建嵌入块）。

## 2. kuromoji.js（Apache License 2.0）

`src/reading-dict.js` 是用 kuromoji.js 从 mecab-ipadic 提取、压缩后生成的离线注音词表；kuromoji.js 本身只在构建期使用，不随运行时页面加载。

- 上游项目：<https://github.com/takuyaa/kuromoji.js>
- 许可全文（Apache License 2.0）：[third-party/LICENSE-2.0.txt](third-party/LICENSE-2.0.txt)
- 上游 NOTICE：[third-party/NOTICE-kuromoji.md](third-party/NOTICE-kuromoji.md)

## 3. mecab-ipadic 词表数据（NAIST + ICOT）

`src/reading-dict.js` 的数据源是 `mecab-ipadic-2.7.0-20070801`。按上游 NOTICE 要求，下面原文转载其版权声明与免责段落；完整版见 [third-party/NOTICE-kuromoji.md](third-party/NOTICE-kuromoji.md)。

> mecab-ipadic-2.7.0-20070801
> ---------------------------
>
> Copyright 2000, 2001, 2002, 2003 Nara Institute of Science
> and Technology.  All Rights Reserved.
>
> Use, reproduction, and distribution of this software is permitted.
> Any copy of this software, whether in its original form or modified,
> must include both the above copyright notice and the following
> paragraphs.
>
> Nara Institute of Science and Technology (NAIST),
> the copyright holders, disclaims all warranties with regard to this
> software, including all implied warranties of merchantability and
> fitness, in no event shall NAIST be liable for
> any special, indirect or consequential damages or any damages
> whatsoever resulting from loss of use, data or profits, whether in an
> action of contract, negligence or other tortuous action, arising out
> of or in connection with the use or performance of this software.
>
> A large portion of the dictionary entries
> originate from ICOT Free Software.  The following conditions for ICOT
> Free Software applies to the current dictionary as well.
>
> Each User may also freely distribute the Program, whether in its
> original form or modified, to any third party or parties, PROVIDED
> that the provisions of Section 3 ("NO WARRANTY") will ALWAYS appear
> on, or be attached to, the Program, which is distributed substantially
> in the same form as set out herein and that such intended
> distribution, if actually made, will neither violate or otherwise
> contravene any of the laws and regulations of the countries having
> jurisdiction over the User or the intended distribution itself.
>
> NO WARRANTY
>
> The program was produced on an experimental basis in the course of the
> research and development conducted during the project and is provided
> to users as so produced on an experimental basis.  Accordingly, the
> program is provided without any warranty whatsoever, whether express,
> implied, statutory or otherwise.  The term "warranty" used herein
> includes, but is not limited to, any warranty of the quality,
> performance, merchantability and fitness for a particular purpose of
> the program and the nonexistence of any infringement or violation of
> any right of any third party.
>
> Each user of the program will agree and understand, and be deemed to
> have agreed and understood, that there is no warranty whatsoever for
> the program and, accordingly, the entire risk arising from or
> otherwise connected with the program is assumed by the user.
>
> Therefore, neither ICOT, the copyright holder, or any other
> organization that participated in or was otherwise related to the
> development of the program and their respective officials, directors,
> officers and other employees shall be held liable for any and all
> damages, including, without limitation, general, special, incidental
> and consequential damages, arising out of or otherwise in connection
> with the use or inability to use the program or any product, material
> or result produced or otherwise obtained by using the program,
> regardless of whether they have been advised of, or otherwise had
> knowledge of, the possibility of such damages at any time during the
> project or thereafter.  Each user will be deemed to have agreed to the
> foregoing by his or her commencement of use of the program.  The term
> "use" as used herein includes, but is not limited to, the use,
> modification, copying and distribution of the program and the
> production of secondary products from the program.
>
> In the case where the program, whether in its original form or
> modified, was distributed or delivered to or received by a user from
> any person, organization or entity other than ICOT, unless it makes or
> grants independently of ICOT any specific warranty to the user in
> writing, such person, organization or entity, will also be exempted
> from and not be held liable to the user for any such damages as noted
> above as far as the program is concerned.

## 4. Electron（MIT）

桌面 EXE 使用 Electron 45.5.0 作为运行壳，MIT 许可全文见
[third-party/LICENSE.electron.txt](third-party/LICENSE.electron.txt)。
构建工具 electron-builder 会把该文件随打包产物一起分发。

## 5. Chromium 及内置组件

Electron 自带 Chromium 及其第三方组件，许可声明汇总在
[third-party/LICENSES.chromium.html](third-party/LICENSES.chromium.html)（由 Electron 发行包原样复制）。
打包后的 EXE 会保留同一文件。

## 6. 外部服务说明

歌词搜索会向 LRCLIB 发起请求，只发送搜索词；本项目不包含 LRCLIB 的代码或数据副本。
用户导入的音视频、歌词修正、译文、时间微调与背景图保存在本机，不进入本仓库。

## 7. 已移除项

内置示例曲的歌词/译文/读音数据，以及「载入示例曲」按钮和相关处理函数，已从 `src/index.html` 彻底删除。本仓库不含任何受版权保护的示例数据；空库启动时只提示用户导入 `.lrc` 或搜索 LRCLIB。
