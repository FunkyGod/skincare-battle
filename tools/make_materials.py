#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成《护肤大作战》各平台发布素材到 publish/materials/（不改主 dist/ 与 deliverables/）。
仅使用项目内 v2 吉卜力原画（public/assets/art/*.webp），不引入外部素材。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'public', 'assets', 'art')
OUT = os.path.join(ROOT, 'publish', 'materials')
SHOTS = os.path.join(OUT, 'shots')
os.makedirs(SHOTS, exist_ok=True)

FONT_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_ART = 'C:/Windows/Fonts/STHUPO.TTF'


def font(path, size):
    return ImageFont.truetype(path, size)


def save(im, name, **kw):
    p = os.path.join(OUT, name)
    im.save(p, **kw)
    print(name, im.size, os.path.getsize(p))


def cover_title(im, text, size, y, stroke=10, shadow=True):
    """在图上叠加原版风格手绘标题：奶油字 + 墨蓝描边 + 轻投影。"""
    im = im.convert('RGBA')
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(FONT_ART, size)
    bbox = d.textbbox((0, 0), text, font=f, stroke_width=stroke)
    tw = bbox[2] - bbox[0]
    x = (im.width - tw) // 2 - bbox[0]
    if shadow:
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        sd.text((x + 6, y + 8), text, font=f, fill=(10, 32, 48, 150), stroke_width=stroke, stroke_fill=(10, 32, 48, 150))
        sh = sh.filter(ImageFilter.GaussianBlur(5))
        im = Image.alpha_composite(im, sh)
    d = ImageDraw.Draw(layer)
    # 3D 挤出感：向下多描几层墨蓝
    for dy in range(10, 0, -2):
        d.text((x, y + dy), text, font=f, fill=(16, 45, 64, 255), stroke_width=stroke, stroke_fill=(16, 45, 64, 255))
    d.text((x, y), text, font=f, fill=(255, 247, 229, 255), stroke_width=stroke, stroke_fill=(16, 45, 64, 255))
    # 高光内描边
    d.text((x, y), text, font=f, fill=(255, 247, 229, 255), stroke_width=2, stroke_fill=(255, 255, 255, 230))
    return Image.alpha_composite(im, layer).convert('RGB')


# 1) 图标 512x512：封面双人主视觉（不预切圆角）
cover = Image.open(os.path.join(ART, 'cover.webp')).convert('RGB')
icon = cover.crop((0, 330, 941, 1271)).resize((512, 512), Image.LANCZOS)
save(icon, 'icon-512.png', format='PNG', optimize=True)

# 2) 封面 600x800（3:4）：主视觉无文字，用于 TapTap Play
c34 = cover.crop((0, 300, 941, 1555)).resize((600, 800), Image.LANCZOS)
save(c34, 'cover-600x800.webp', format='WEBP', quality=88, method=6)
save(c34, 'cover-600x800.jpg', format='JPEG', quality=90, optimize=True)

# 3) 小红书封面 600x800（含标题）
xhs = cover_title(c34.copy(), '护肤大作战', 64, 18, stroke=6)
save(xhs, 'cover-600x800-xhs.jpg', format='JPEG', quality=92, optimize=True)

# 4) 抖音封面 900x1200（含标题）
dy = cover_title(cover.crop((0, 300, 941, 1555)).resize((900, 1200), Image.LANCZOS), '护肤大作战', 96, 26, stroke=8)
save(dy, 'cover-900x1200.jpg', format='JPEG', quality=92, optimize=True)

# 5) 横版宣传图 1920x1080：全幅清晨洗漱台场景 + 原画风格标题（仅标题，无多余文案）
bath = Image.open(os.path.join(ART, 'bathroom-morning.webp')).convert('RGB')
banner = bath.crop((0, 60, 1536, 924)).resize((1920, 1080), Image.LANCZOS)
banner = cover_title(banner, '护肤大作战', 150, 28, stroke=13)
save(banner, 'banner-1920x1080.png', format='PNG', optimize=True)
save(banner, 'banner-1920x1080.jpg', format='JPEG', quality=92, optimize=True)

# 6) 方图宣传图 1440x1440：全幅江岸结局场景（双人 + 城市）+ 原画风格标题
end = Image.open(os.path.join(ART, 'ending-riverside.webp')).convert('RGB')
sq = end.crop((256, 0, 1280, 1024)).resize((1440, 1440), Image.LANCZOS)
sq = cover_title(sq, '护肤大作战', 168, 10, stroke=14)
save(sq, 'square-1440x1440.png', format='PNG', optimize=True)
save(sq, 'square-1440x1440.jpg', format='JPEG', quality=92, optimize=True)

print('materials done ->', OUT)
