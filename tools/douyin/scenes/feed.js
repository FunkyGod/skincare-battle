// Feed 沉浸流：全幅封面主视觉 + 自绘主入口（独立单击进入详情）
export function createFeed(ctx) {
  const { ui, images } = ctx;
  let time = 0;
  let pressed = false;
  let tapFx = 0;
  let tapX = 0;
  let tapY = 0;
  let btn = { x: 0, y: 0, w: 0, h: 0 };

  function layout() {
    const W = ui.W, H = ui.H;
    const h = Math.max(52, Math.min(62, H * 0.074));
    const y = ui.safe.bottom - 46 - h;
    const band = ui.symmetricBand(y - 10, y + h + 10);
    const w = Math.min(W * 0.78, Math.max(170, band.width - 12));
    btn = { x: band.cx - w / 2, y, w, h };
    return { W, H, cx: band.cx, band };
  }

  function pointerDown(x, y) {
    layout();
    pressed = x >= btn.x - 8 && x <= btn.x + btn.w + 8 && y >= btn.y - 8 && y <= btn.y + btn.h + 8;
    if (!pressed) { tapFx = time + 0.45; tapX = x; tapY = y; }
    return null;
  }

  function pointerUp(x, y) {
    if (!pressed) return null;
    pressed = false;
    layout();
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) return 'enter-detail';
    return null;
  }

  function pointerCancel() { pressed = false; }
  function update(dt) { time += dt; }
  function mount() {}
  function unmount() {}
  function onHide() {}
  function onShow() {}

  function render() {
    const c = ui.ctx;
    const { W, H, cx, band } = layout();
    const cover = images.COVER;
    // 全幅背景
    c.fillStyle = '#102D40';
    c.fillRect(0, 0, W, H);
    if (cover && cover.complete && cover.naturalWidth > 0) {
      ui.drawCover(cover, 0, 0, W, H, 0.42);
    } else {
      c.fillStyle = '#163E55';
      c.fillRect(0, 0, W, H);
    }
    // 底部压暗（纯色半透明，不用渐变）
    c.fillStyle = 'rgba(10, 28, 42, 0.34)';
    c.fillRect(0, H * 0.56, W, H * 0.44);
    c.fillStyle = 'rgba(10, 28, 42, 0.22)';
    c.fillRect(0, 0, W, Math.max(120, ui.safe.top + 110));

    // 顶部标题卡（暖纸衬底）
    const bandTop = ui.symmetricBand(ui.safe.top + 8, ui.safe.top + 108);
    const cardW = Math.min(W - 36, Math.max(220, bandTop.width - 18));
    const cardX = bandTop.cx - cardW / 2;
    const cardY = ui.safe.top + 10;
    ui.rr(cardX, cardY, cardW, 92, 18);
    c.fillStyle = 'rgba(255, 251, 229, 0.94)';
    c.fill();
    c.strokeStyle = 'rgba(16, 45, 64, 0.14)';
    c.lineWidth = 1.5;
    c.stroke();
    const titleSize = ui.fitText('护肤大作战', cardW - 28, 34, 22, 900);
    ui.text('护肤大作战', cardTopX(cardX, cardW), cardY + 36, { size: titleSize, weight: 900, color: '#102D40' });
    ui.text('照顾好自己，从读懂今天的生活开始。', cardTopX(cardX, cardW), cardY + 70, { size: 13, weight: 600, color: '#355364' });

    // 场景主题标签
    const chipY = Math.min(H * 0.36, cardY + 128);
    const chip = ui.symmetricBand(chipY - 16, chipY + 16);
    const cw = Math.min(W - 56, Math.max(200, chip.width - 40));
    ui.rr(chip.cx - cw / 2, chipY - 16, cw, 32, 16);
    c.fillStyle = 'rgba(16, 45, 64, 0.62)';
    c.fill();
    ui.text('6 幕日常情境 · 护肤科普互动 · 无声版', chip.cx, chipY, { size: 12, weight: 700, color: '#FFFBE5' });

    // 底部信息与主按钮
    const noticeY = btn.y - 22;
    ui.text('生活护理常识游戏，不提供诊断。角色均为成年人。', cx, noticeY, { size: 11, weight: 600, color: 'rgba(255,251,229,0.86)' });
    const labelSize = ui.fitText('开始今天的护理', btn.w - 32, 17, 13, 800);
    ui.rr(btn.x, btn.y, btn.w, btn.h, 16);
    c.fillStyle = pressed ? '#004B45' : '#00685F';
    c.fill();
    c.strokeStyle = '#CBF4E9';
    c.lineWidth = 2;
    c.stroke();
    ui.text('开始今天的护理', btn.x + btn.w / 2, btn.y + btn.h / 2, { size: labelSize, weight: 800, color: '#F5FCFA' });
    ui.text('点一下进入完整互动', cx, btn.y + btn.h + 18, { size: 11, weight: 600, color: 'rgba(255,251,229,0.78)' });

    // 单击空白处即时反馈（涟漪）
    if (time < tapFx) {
      const k = 1 - (tapFx - time) / 0.45;
      c.save();
      c.globalAlpha = Math.max(0, 0.5 * (1 - k));
      c.strokeStyle = '#CBF4E9';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(tapX, tapY, 8 + k * 26, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }

  function cardTopX(x, w) { return x + w / 2; }

  return { mount, unmount, layout, pointerDown, pointerUp, pointerCancel, update, render, onHide, onShow };
}
