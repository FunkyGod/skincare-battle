#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 9 张 v2 原画转为抖音小站可用的 JPG（不使用 .webp）。"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'public', 'assets', 'art')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'publish', 'douyin', 'assets', 'art')
os.makedirs(OUT, exist_ok=True)
for name in sorted(os.listdir(SRC)):
    if not name.endswith('.webp'):
        continue
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    out = os.path.join(OUT, name[:-5] + '.jpg')
    im.save(out, 'JPEG', quality=86, optimize=True, progressive=True)
    print(name, im.size, os.path.getsize(out))
