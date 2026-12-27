// 真实实机截图 + 实机玩法录屏（TapTap 开发者平台素材）
// 运行：node tools/capture_media.mjs
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.MEDIA_PORT || 4274);
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = process.env.FFMPEG_PATH || (() => {
  try {
    return execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
  } catch { return 'ffmpeg'; }
})();
const OUT = path.join(ROOT, 'publish', 'materials');
const SHOTS = path.join(OUT, 'shots');
const TMP = path.join(ROOT, '.tmp', 'video-frames');
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, ['scripts/serve.mjs', 'dist', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
for (let i = 0; i < 60; i += 1) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* wait */ }
  await sleep(100);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: false });
const page = await context.newPage();
page.setDefaultTimeout(9000);
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const click = async (tid, wait = 420) => {
  const loc = page.getByTestId(tid);
  await loc.scrollIntoViewIfNeeded();
  await loc.click();
  await sleep(wait);
};
const dismissTip = async () => {
  if (await page.getByTestId('dismiss-tutorial').isVisible().catch(() => false)) await click('dismiss-tutorial', 180);
};
const shot = async (name) => {
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await sleep(80);
  const f = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: f, fullPage: false });
  console.log('shot', name, fs.statSync(f).size);
};

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid="home-screen"]');
await shot('shot-01-home');

await click('home-start', 250);
if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) await click('audio-keep-muted', 250);
for (let i = 0; i < 4; i += 1) await click('opening-next', 180);
await page.waitForSelector('[data-testid="scene-title"]');

// ---- 开始实机录屏（从 S1 观察到 S2 操作完成，全程核心玩法）----
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', (p) => {
  frames.push({ ts: p.metadata.timestamp, data: p.data });
  cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 86, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
await sleep(300);
const t0 = Date.now();

await shot('shot-02-S1-observe');
await click('obs-list-S1.o1', 480);
await click('obs-list-S1.o2', 480);
await click('decide-cta', 620);
await click('choice-S1.B', 620);
await click('confirm-choice', 700);
await click('feedback-continue', 650);
await dismissTip();
await shot('shot-03-S1-action');
await page.getByTestId('card-gentle').scrollIntoViewIfNeeded();
await sleep(150);
await shot('shot-03b-S1-action-board');
for (const [c, t] of [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']]) {
  await click(`card-${c}`, 420);
  await click(`target-${t}`, 480);
}
await click('confirm-action', 800);
await dismissTip();
await shot('shot-04-S1-explain');
await click('explain-continue', 700);
await click('scene-complete-next', 700);

await shot('shot-05-S2-observe');
await click('obs-list-S2.o1', 480);
await click('obs-list-S2.o2', 480);
await click('decide-cta', 620);
await click('choice-S2.A', 620);
await click('confirm-choice', 700);
await click('feedback-continue', 650);
await dismissTip();
await shot('shot-06-S2-action');
await page.getByTestId('direction-regionA-down').scrollIntoViewIfNeeded();
await sleep(150);
await shot('shot-06b-S2-action-board');
await click('direction-regionA-down', 460);
await click('direction-regionB-right', 460);
await click('card-rinse', 420);
await click('target-finish', 480);
await click('confirm-action', 800);
await dismissTip();
await shot('shot-07-S2-explain');
await click('explain-continue', 650);
await click('scene-complete-next', 650);
const videoSpan = (Date.now() - t0) / 1000;
await cdp.send('Page.stopScreencast').catch(() => {});
console.log('recorded frames', frames.length, 'span', videoSpan.toFixed(1) + 's');

// 继续完成 S3—S6 + 收尾，用于结算/知识卡截图
const goodChoice = { S3: 'S3.C', S4: 'S4.B', S5: 'S5.C', S6: 'S6.A' };
const act = {
  S3: [['gentle', 'reference'], ['label', 'reference'], ['forever', 'unreliable'], ['force', 'unreliable']],
  S4: null,
  S5: [['gentle', 'keep'], ['moist', 'keep'], ['pause', 'keep'], ['scrub', 'defer'], ['acid', 'defer']],
  S6: [['gentle', 'actions'], ['rest', 'actions'], ['erase', 'noGuarantee'], ['cure', 'noGuarantee']],
};
for (const sid of ['S3', 'S4', 'S5', 'S6']) {
  await page.waitForSelector('[data-testid="scene-title"]');
  await click(`obs-list-${sid}.o1`, 250);
  await click(`obs-list-${sid}.o2`, 250);
  await click('decide-cta', 320);
  await click(`choice-${goodChoice[sid]}`, 320);
  await click('confirm-choice', 320);
  await click('feedback-continue', 320);
  if (sid === 'S4') {
    for (const ev of ['E1', 'E2', 'E3']) {
      await click(`event-choice-${ev}.A`, 240);
      await click('event-advance', 260);
    }
  } else {
    for (const [c, t] of act[sid]) {
      await click(`card-${c}`, 180);
      await click(`target-${t}`, 180);
    }
  }
  await click('confirm-action', 380);
  await click('explain-continue', 380);
  if (sid !== 'S6') await click('scene-complete-next', 380);
}
await page.waitForSelector('[data-testid="transfer-title"]');
await click('transfer-intro-continue', 300);
for (const [i, cid] of [['F1', 'F1.B'], ['F2', 'F2.A'], ['F3', 'F3.B']]) {
  await click(`transfer-choice-${cid}`, 300);
  await click('transfer-next', 300);
}
await page.waitForSelector('[data-testid="ending-title"]');
await click('ending-continue', 500);
await page.waitForSelector('[data-testid="summary-title"]');
await shot('shot-08-summary');
await click('summary-review', 400);
await page.waitForSelector('[data-testid="overlay-knowledge"]');
await click('knowledge-card-K6', 400);
await shot('shot-09-knowledge-K6');
await click('knowledge-return', 300);

console.log('errors', JSON.stringify(errors));
fs.writeFileSync(path.join(OUT, 'capture-log.json'), JSON.stringify({ at: new Date().toISOString(), errors, frames: frames.length, videoSpan }, null, 2));
await context.close();
await browser.close();
server.kill();

// 编码录屏为 780x1688 30fps H.264 MP4
const list = [];
for (let i = 0; i < frames.length; i += 1) {
  const name = `f-${String(i).padStart(5, '0')}.jpg`;
  fs.writeFileSync(path.join(TMP, name), Buffer.from(frames[i].data, 'base64'));
  const nextTs = i + 1 < frames.length ? frames[i + 1].ts : frames[i].ts + 0.04;
  const dur = Math.max(0.02, Math.min(0.6, nextTs - frames[i].ts));
  list.push(`file '${name}'`, `duration ${dur.toFixed(4)}`);
}
list.push(`file 'f-${String(frames.length - 1).padStart(5, '0')}.jpg'`);
fs.writeFileSync(path.join(TMP, 'list.txt'), list.join('\n'));
const OUT_MP4 = path.join(OUT, 'gameplay-demo.mp4');
execFileSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(TMP, 'list.txt'),
  '-vf', 'fps=30,scale=780:1688:flags=lanczos,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-movflags', '+faststart', '-an', OUT_MP4], { stdio: 'inherit' });
console.log('video', OUT_MP4, fs.statSync(OUT_MP4).size, 'B');
