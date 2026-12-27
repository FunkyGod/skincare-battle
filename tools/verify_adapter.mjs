// 无头验收多平台适配包（TapTap Play / 小红书 / 抖音本地辅助）
// 用法：node tools/verify_adapter.mjs <dir> <label>
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(ROOT, process.argv[2] || 'publish/taptap-play');
const label = process.argv[3] || path.basename(dir);
const PORT = Number(process.env.VERIFY_PORT || 4281);
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(ROOT, 'publish', 'verify');
fs.mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ['scripts/serve.mjs', dir, String(PORT)], { cwd: ROOT, stdio: 'ignore' });
for (let i = 0; i < 60; i += 1) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* wait */ }
  await sleep(100);
}
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];

const GOOD = { S1: 'S1.B', S2: 'S2.A', S3: 'S3.C', S4: 'S4.B', S5: 'S5.C', S6: 'S6.A' };
const ACT = {
  S1: [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']],
  S2: null,
  S3: [['gentle', 'reference'], ['label', 'reference'], ['forever', 'unreliable'], ['force', 'unreliable']],
  S4: null,
  S5: [['gentle', 'keep'], ['moist', 'keep'], ['pause', 'keep'], ['scrub', 'defer'], ['acid', 'defer']],
  S6: [['gentle', 'actions'], ['rest', 'actions'], ['erase', 'noGuarantee'], ['cure', 'noGuarantee']],
};

async function runViewport(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: false });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  const reqs = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => reqs.push(r.url()));
  const click = async (tid, wait = 90) => {
    const loc = page.getByTestId(tid);
    await loc.scrollIntoViewIfNeeded();
    await loc.click();
    await sleep(wait);
  };
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="home-screen"]');
  const overflowHome = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  await click('home-start');
  if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) await click('audio-keep-muted');
  for (let i = 0; i < 4; i += 1) await click('opening-next');
  for (const sid of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) {
    await page.waitForSelector('[data-testid="scene-title"]');
    await click(`obs-list-${sid}.o1`);
    await click(`obs-list-${sid}.o2`);
    await click('decide-cta');
    await click(`choice-${GOOD[sid]}`);
    await click('confirm-choice');
    await click('feedback-continue');
    if (sid === 'S4') {
      for (const ev of ['E1', 'E2', 'E3']) { await click(`event-choice-${ev}.A`); await click('event-advance'); }
    } else if (sid === 'S2') {
      await click('direction-regionA-down');
      await click('direction-regionB-right');
      await click('card-rinse');
      await click('target-finish');
    } else {
      for (const [c, t] of ACT[sid]) { await click(`card-${c}`); await click(`target-${t}`); }
    }
    await click('confirm-action');
    await click('explain-continue');
    if (sid !== 'S6') await click('scene-complete-next');
  }
  await page.waitForSelector('[data-testid="transfer-title"]');
  await click('transfer-intro-continue');
  for (const cid of ['F1.B', 'F2.A', 'F3.B']) { await click(`transfer-choice-${cid}`); await click('transfer-next'); }
  await page.waitForSelector('[data-testid="ending-title"]');
  await click('ending-continue');
  await page.waitForSelector('[data-testid="summary-title"]');
  const stats = await page.evaluate(() => window.__gameDebug.getState().stats);
  const overflowSummary = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  await page.screenshot({ path: path.join(OUT, `${label}-${viewport.width}.png`) });
  const external = reqs.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:'));
  const audioReqs = reqs.filter((u) => /\/assets\/audio\//.test(u));
  await context.close();
  const ok = stats.stamps === 6 && stats.knowledge === 6 && stats.firstDecisions === 6 && stats.transferCorrect === 3
    && errors.length === 0 && external.length === 0 && audioReqs.length === 0 && !overflowHome && !overflowSummary;
  results.push({ viewport: `${viewport.width}x${viewport.height}`, ok, stats, errors, external, audioReqs, overflowHome, overflowSummary });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${label} ${viewport.width}x${viewport.height}`, JSON.stringify({ stamps: stats.stamps, errors: errors.length, external: external.length, overflowHome, overflowSummary }));
}

try {
  await runViewport({ width: 390, height: 844 });
  await runViewport({ width: 320, height: 568 });
} finally {
  await browser.close();
  server.kill();
}
fs.writeFileSync(path.join(OUT, `${label}-verify.json`), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
if (results.some((r) => !r.ok)) process.exit(1);
