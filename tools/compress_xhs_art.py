#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 9 张 v2 原画压成适合小工具离线包的 WebP（不改 public/assets/art 原图）。"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'public', 'assets', 'art')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'publish', 'xiaohongshu', 'assets', 'art')
os.makedirs(OUT, exist_ok=True)
# 显示尺寸：封面竖图 720 宽；场景 3:2 横图 1024 宽；头像 384 方图
for name in sorted(os.listdir(SRC)):
    if not name.endswith('.webp'):
        continue
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    w, h = im.size
    if name == 'cover.webp':
        tw = 720
    elif name.startswith('avatar-'):
        tw = 384
    else:
        tw = 1024
    th = round(h * tw / w)
    im = im.resize((tw, th), Image.LANCZOS)
    out = os.path.join(OUT, name)
    im.save(out, 'WEBP', quality=76, method=6)
    print(name, im.size, os.path.getsize(out))
