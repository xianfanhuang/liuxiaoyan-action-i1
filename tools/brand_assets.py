#!/usr/bin/env python3
# 生成首屏品牌静态资产：favicon / apple-touch / OG 图。徽章为纯几何，与 shell.html 内联 SVG 同源。
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
BG = "#0d1512"; FG = "#f0f2ec"; GREEN = "#8effb0"; ORANGE = "#ff9b54"
MUTED = "#a8b2a8"; DIM = "#78857c"
FONT_LIGHT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Light.ttc"

def badge(d, s, ox, oy, lw=2.0):
    tri = [(64*s+ox, 16*s+oy), (112*s+ox, 104*s+oy), (16*s+ox, 104*s+oy)]
    d.line(tri + [tri[0]], fill=GREEN, width=max(2, round(lw*s)), joint="curve")
    steps = [(40, 90), (56, 90), (56, 72), (72, 72), (72, 54), (88, 54)]
    pts = [(x*s+ox, y*s+oy) for x, y in steps]
    d.line(pts, fill=FG, width=max(2, round(2.4*s)), joint="curve")
    r = 4.5*s
    d.ellipse([88*s+ox-r, 54*s+oy-r, 88*s+ox+r, 54*s+oy+r], fill=ORANGE)

def icon(size, path):
    im = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(im)
    s = size*0.62/128
    badge(d, s, size/2-64*s, size/2-74.7*s)
    im.save(path, optimize=True)
    print("icon", os.path.basename(path), size)

def spaced_text(d, xy, text, font, fill, gap=0, anchor="center"):
    widths = [d.textlength(ch, font=font) for ch in text]
    total = sum(widths) + gap*(len(text)-1)
    x = xy[0] - total/2 if anchor == "center" else xy[0]
    y = xy[1]
    for ch, w in zip(text, widths):
        d.text((x, y), ch, font=font, fill=fill)
        x += w + gap

def og(path):
    W, H = 800, 600
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    s = 150/128
    badge(d, s, W/2-64*s, 196-74.7*s)
    f_name = ImageFont.truetype(FONT_LIGHT, 42)
    f_tag = ImageFont.truetype(FONT_LIGHT, 17)
    f_poem = ImageFont.truetype(FONT_LIGHT, 19)
    spaced_text(d, (W/2, 356), "刘晓艳行动", f_name, FG, gap=16)
    spaced_text(d, (W/2, 430), "i+1 · COMPREHENSIBLE INPUT", f_tag, MUTED, gap=6)
    spaced_text(d, (W/2, 484), "雾起山谷，一词一程。", f_poem, DIM, gap=4)
    im.save(path, optimize=True)
    print("og", os.path.basename(path), im.size)

def badge_godot(size, path):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = size/128
    badge(d, s, 0, 0)
    im.save(path, optimize=True)
    print("godot badge", os.path.basename(path), size)

def wordmark_godot(path):
    W, H = 1600, 300
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f_name = ImageFont.truetype(FONT_LIGHT, 150)
    f_tag = ImageFont.truetype(FONT_LIGHT, 42)
    spaced_text(d, (W/2, 62), "刘晓艳行动", f_name, FG, gap=30)
    spaced_text(d, (W/2, 212), "i+1 · COMPREHENSIBLE INPUT", f_tag, MUTED, gap=12)
    im.save(path, optimize=True)
    print("godot wordmark", os.path.basename(path), im.size)

if __name__ == "__main__":
    icon(256, os.path.join(DOCS, "index.icon.png"))
    icon(180, os.path.join(DOCS, "index.apple-touch-icon.png"))
    og(os.path.join(DOCS, "index.png"))
    badge_godot(256, os.path.join(ROOT, "godot/assets/branding/brand-badge-v1.png"))
    wordmark_godot(os.path.join(ROOT, "godot/assets/branding/brand-wordmark-v2.png"))
