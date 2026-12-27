// 抖音小站版 Canvas 界面工具：画布尺寸、安全区、文字与命中区
export const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';

export class UI {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 390;
    this.H = 844;
    this.dpr = 2;
    this.safe = { left: 12, top: 24, right: 378, bottom: 800 };
    this.avoids = [];
  }

  resize(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    if (this.canvas.style) {
      this.canvas.style.width = W + 'px';
      this.canvas.style.height = H + 'px';
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  applySnapshot(snapshot) {
    const W = this.W, H = this.H;
    if (snapshot && snapshot.safeArea) {
      const s = snapshot.safeArea;
      this.safe = {
        left: Math.max(0, Number(s.left) || 0),
        top: Math.max(0, Number(s.top) || 0),
        right: Math.min(W, Number(s.right) || W),
        bottom: Math.min(H, Number(s.bottom) || H),
      };
    } else {
      this.safe = { left: 10, top: Math.max(20, H * 0.06), right: W - 10, bottom: H - Math.max(28, H * 0.08) };
    }
    if (this.safe.right - this.safe.left < 120) this.safe = { left: 8, top: 12, right: W - 8, bottom: H - 12 };
    this.avoids = snapshot && Array.isArray(snapshot.avoidAreas) ? snapshot.avoidAreas : [];
  }

  // 按纵向区间取居中对称安全宽度（避开右侧互动列等避让区）
  symmetricBand(yTop, yBottom, gap = 8) {
    const W = this.W;
    const cx = W / 2;
    let sL = this.safe.left, sR = this.safe.right;
    for (const a of this.avoids) {
      if (!a) continue;
      if (a.bottom + gap <= yTop || a.top - gap >= yBottom) continue;
      if (a.right + gap <= cx) sL = Math.max(sL, a.right + gap);
      else if (a.left - gap >= cx) sR = Math.min(sR, a.left - gap);
    }
    const half = Math.max(0, Math.min(cx - sL, sR - cx));
    return { left: cx - half, right: cx + half, width: half * 2, cx };
  }

  rr(x, y, w, h, r) {
    const ctx = this.ctx;
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  text(str, x, y, opts = {}) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${opts.weight || 700} ${opts.size || 16}px ${FONT}`;
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = opts.baseline || 'middle';
    if (opts.stroke) {
      ctx.lineWidth = opts.strokeW || 4;
      ctx.strokeStyle = opts.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(String(str), x, y);
    }
    ctx.fillStyle = opts.color || '#102D40';
    ctx.fillText(String(str), x, y);
    ctx.restore();
  }

  // 自动换行（中文按字符、英文数字按词优先；返回每行文本）
  wrap(str, maxW, size, weight = 500) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = [];
    const raw = String(str == null ? '' : str);
    for (const para of raw.split('\n')) {
      if (!para) { lines.push(''); continue; }
      let line = '';
      for (const ch of Array.from(para)) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          lines.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
    }
    ctx.restore();
    return lines;
  }

  fitText(str, maxW, size, minSize = 11, weight = 800) {
    const ctx = this.ctx;
    let s = size;
    ctx.save();
    while (s > minSize) {
      ctx.font = `${weight} ${s}px ${FONT}`;
      if (ctx.measureText(String(str)).width <= maxW) break;
      s -= 0.5;
    }
    ctx.restore();
    return s;
  }

  drawCover(img, x, y, w, h, posY = 0.5) {
    if (!img) return false;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const s = Math.max(w / iw, h / ih);
    const sw = w / s, sh = h / s;
    const sx = (iw - sw) / 2;
    const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * posY));
    this.ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  hit(rect, px, py) {
    return rect && px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }
}
