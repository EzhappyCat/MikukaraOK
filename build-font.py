# -*- coding: utf-8 -*-
"""
重建内嵌字体子集：python build-font.py [额外的歌词/文本文件 ...]

为什么需要这个脚本（与 NCM 解包、离线注音预处理是同一条架构原则）：
  字体子集化是「每换一首歌最多跑一次」的数据准备工作；
  播放层 index.html 必须保持单文件、零依赖、断网可用，不该在运行时做任何重活。

字体来源与许可：
  Noto Sans CJK JP Regular / 思源黑体 (Adobe + Google)
  https://github.com/googlefonts/noto-cjk  →  Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf
  SIL Open Font License 1.1：可自由使用、修改、嵌入网页、再分发；
  修改后的子集不得沿用原字体名发布（此处已命名为 ShunranJP）。

准备：
  1) pip install fonttools brotli
  2) 无需手动放字体：脚本首次运行会自动下载源 OTF（约 16 MB，仅构建时联网一次）
     若网络不通，请手动下载到本目录并命名为 _font_cjk.otf：
     curl -sSL https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf -o _font_cjk.otf
运行：
  python build-font.py                     # 只覆盖当前 index.html 用到的字
  python build-font.py new-song.lrc 译.txt  # 换歌时把新歌词/译文的字一并收进来
输出：
  直接改写 index.html 中 FONT-EMBED START / END 之间的 @font-face 块（可反复运行）。
"""
import base64
import os
import re
import shutil
import subprocess
import sys
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "index.html")
SRC = os.path.join(HERE, "_font_cjk.otf")
SRC_URL = ("https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/"
           "Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf")
START = "/* FONT-EMBED START */"
END = "/* FONT-EMBED END */"


def ensure_source():
    if os.path.isfile(SRC) and os.path.getsize(SRC) > 10_000_000:
        return True
    print("源字体不存在，正在下载（约 16 MB，仅构建时需联网一次）…")
    try:
        if shutil.which("curl"):
            subprocess.run(["curl", "-sSL", "--max-time", "300", SRC_URL, "-o", SRC], check=True)
        else:
            urllib.request.urlretrieve(SRC_URL, SRC)
    except Exception as e:
        print("下载失败：", e, "\n请按文件头说明手动下载到", SRC)
        return False
    return os.path.isfile(SRC) and os.path.getsize(SRC) > 10_000_000


def collect_chars():
    chars = set(open(HTML, encoding="utf-8").read())
    for extra in sys.argv[1:]:
        p = extra if os.path.isabs(extra) else os.path.join(HERE, extra)
        if os.path.isfile(p):
            chars |= set(open(p, encoding="utf-8", errors="ignore").read())
        else:
            print("  [warn] 找不到额外文件，已跳过：", p)
    # 拉丁、日文标点 / 平片假名、全角与常用符号，保证 UI 与歌词不 fallback
    for lo, hi in [(0x20, 0x7F), (0x2000, 0x206F), (0x3000, 0x30FF), (0xFF00, 0xFFF0)]:
        chars |= {chr(c) for c in range(lo, hi)}
    chars |= set("⏮⏭⟲▶⏸×°·—…「」《》")
    return chars


def main():
    if not ensure_source():
        return 1
    chars = collect_chars()
    print("字符集大小:", len(chars))

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.desubroutinize = True
    opts.layout_features = ["*"]
    font = TTFont(SRC)
    sub = subset.Subsetter(options=opts)
    sub.populate(text="".join(chars))
    sub.subset(font)
    font.flavor = "woff2"
    tmp = os.path.join(HERE, "_font_subset.woff2")
    font.save(tmp)
    raw = open(tmp, "rb").read()
    print("woff2 字节:", len(raw), "→ base64 后约", len(base64.b64encode(raw)) // 1024, "KB")
    os.remove(tmp)

    b64 = base64.b64encode(raw).decode("ascii")
    block = "\n".join([
        START,
        "/*",
        "   内嵌字体：Noto Sans CJK JP Regular（思源黑体，Adobe + Google）",
        "   源文件：github.com/googlefonts/noto-cjk → Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf",
        "   许可：SIL Open Font License 1.1（可自由使用 / 修改 / 嵌入网页 / 再分发）",
        "   子集化：fonttools + brotli，由 build-font.py 生成；子集已改名 ShunranJP。",
        "   换歌时若出现字形不一致，把新歌词文件传给 build-font.py 重跑一次即可。",
        "*/",
        '@font-face{',
        '  font-family:"ShunranJP";',
        '  src:url(data:font/woff2;base64,' + b64 + ') format("woff2");',
        '  font-weight:400;font-style:normal;font-display:swap;',
        '}',
        END,
    ])

    html = open(HTML, encoding="utf-8").read()
    if START in html and END in html:
        html = re.sub(re.escape(START) + r"[\s\S]*?" + re.escape(END),
                      lambda _m: block, html, count=1)
    elif "/* FONT-EMBED-PLACEHOLDER */" in html:
        html = html.replace("/* FONT-EMBED-PLACEHOLDER */", block, 1)
    else:
        print("index.html 中找不到字体标记，未做修改。")
        return 1
    open(HTML, "w", encoding="utf-8", newline="").write(html)
    print("已写入 index.html")
    return 0


if __name__ == "__main__":
    sys.exit(main())
