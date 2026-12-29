// 验证 TapTap 开发者平台 H5 包的可选激励视频入口（无 SDK 降级 / 失败 / 取消 / 完整观看发奖 / 每日一次）
// 用法：node tools/verify_tap_ad.mjs <解压后的 skincare-battle 目录>
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(ROOT, process.argv[2] || '.tmp/tap-platform/skincare-battle');
const PORT = Number(process.env.VERIFY_PORT || 4283);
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

let mockSdk = null;
function sdkScript(mode) {
  return `(() => {
    const mode = ${JSON.stringify(mode)};
    window.__adCalls = { create: 0, load: 0, show: 0 };
    let closeCb = null, errorCb = null;
    const ad = {
      onLoad(cb) { this._loadCb = cb; },
      onError(cb) { errorCb = cb; },
      onClose(cb) { closeCb = cb; },
      load() {
        window.__adCalls.load += 1;
        if (mode === 'fail') return Promise.reject({ errCode: '1004', errMsg: 'no fill' });
        return Promise.resolve();
      },
      show() {
        window.__adCalls.show += 1;
        if (mode === 'fail') return Promise.reject({ errCode: 1004, errMsg: 'no fill' });
        Promise.resolve().then(() => {
          if (mode === 'success') { if (closeCb) closeCb({ isEnded: true }); }
          else if (mode === 'cancel') { if (closeCb) closeCb({ isEnded: false }); }
        });
        return Promise.resolve();
      },
    };
    window.tap = {
      createRewardedVideoAd(opts) {
        window.__adCalls.create += 1;
        window.__adOpts = opts;
        return ad;
      },
    };
  })();`;
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];

async function openPage({ width = 390, height = 844, sdk = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  const reqs = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => reqs.push(r.url()));
  if (sdk) await page.addInitScript(sdkScript(sdk));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="home-screen"]');
  return { context, page, errors, reqs };
}

try {
  // 1) 无 SDK 降级（390 与 320）
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const { context, page, errors, reqs } = await openPage({ ...vp, sdk: null });
    const entryVisible = await page.getByTestId('tap-ad-entry').isVisible();
    await page.getByTestId('tap-ad-button').click();
    await sleep(150);
    const note = await page.getByTestId('tap-ad-note').textContent();
    const overlayCount = await page.locator('[data-testid="tap-ad-reward"]').count();
    const claim = await page.evaluate(() => localStorage.getItem('skincare_battle_tap_ad_reward_v1'));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const external = reqs.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:'));
    const ok = entryVisible && /暂不支持激励视频/.test(note) && overlayCount === 0 && claim === null && !overflow && errors.length === 0 && external.length === 0;
    results.push({ case: `no-sdk-${vp.width}`, ok, note, overlayCount, claim, overflow, errors, external });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] no-sdk ${vp.width}x${vp.height}`, JSON.stringify({ note, overlayCount, overflow, errors: errors.length }));
    await context.close();
  }

  // 2) 失败 / 取消不发奖
  for (const mode of ['fail', 'cancel']) {
    const { context, page, errors } = await openPage({ sdk: mode });
    await page.getByTestId('tap-ad-button').click();
    await sleep(250);
    const note = await page.getByTestId('tap-ad-note').textContent();
    const overlayCount = await page.locator('[data-testid="tap-ad-reward"]').count();
    const claim = await page.evaluate(() => localStorage.getItem('skincare_battle_tap_ad_reward_v1'));
    const calls = await page.evaluate(() => window.__adCalls);
    const ok = overlayCount === 0 && claim === null && errors.length === 0 && calls.show >= 1;
    results.push({ case: mode, ok, note, overlayCount, claim, calls, errors });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${mode}`, JSON.stringify({ note, overlayCount, claim, calls, errors: errors.length }));
    await context.close();
  }

  // 3) 完整观看发奖、每日一次、刷新后保持、不再调用 show
  {
    const { context, page, errors } = await openPage({ sdk: 'success' });
    await page.getByTestId('tap-ad-button').click();
    await page.waitForSelector('[data-testid="tap-ad-reward"]');
    const rewardText = await page.getByTestId('tap-ad-reward').textContent();
    const claimRaw = await page.evaluate(() => localStorage.getItem('skincare_battle_tap_ad_reward_v1'));
    const claim = claimRaw ? JSON.parse(claimRaw) : null;
    const calls1 = await page.evaluate(() => window.__adCalls);
    const opts = await page.evaluate(() => window.__adOpts);
    const btnText = await page.getByTestId('tap-ad-button').textContent();
    await page.getByTestId('tap-ad-close').click();
    const closed = (await page.locator('[data-testid="tap-ad-reward"]').count()) === 0;
    await page.getByTestId('tap-ad-button').click();
    await page.waitForSelector('[data-testid="tap-ad-reward"]');
    const calls2 = await page.evaluate(() => window.__adCalls);
    await page.getByTestId('tap-ad-close').click();
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="home-screen"]');
    await page.getByTestId('tap-ad-button').click();
    await page.waitForSelector('[data-testid="tap-ad-reward"]');
    const calls3 = await page.evaluate(() => window.__adCalls);
    const ok = Boolean(claim && claim.date && claim.cardId) && /知识卡|清洁|剃须|防晒|保湿/.test(rewardText || '') && /今日额外科普小卡/.test(rewardText || '')
      && calls1.create === 1 && calls1.show === 1 && calls2.show === 1 && calls3.show === 0 && closed && errors.length === 0
      && opts && opts.adUnitId === '1065042';
    results.push({ case: 'success-daily-once', ok, claim, calls1, calls2, calls3, opts, btnText, closed, errors });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] success-daily-once`, JSON.stringify({ claim, calls1, calls3, closed, errors: errors.length }));
    await context.close();
  }

  // 4) 应用主流程（无 SDK）仍可正常开始并进入开场
  {
    const { context, page, errors } = await openPage({ sdk: null });
    await page.getByTestId('home-start').click();
    await sleep(120);
    const openingVisible = await page.locator('[data-testid="opening-screen"]').count();
    const state = await page.evaluate(() => window.__gameDebug.getState());
    const ok = openingVisible === 1 && state.view === 'game' && state.phase === 'INTRO' && errors.length === 0;
    results.push({ case: 'mainline-start-no-sdk', ok, state: { view: state.view, phase: state.phase }, errors });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] mainline-start-no-sdk`, JSON.stringify({ view: state.view, phase: state.phase, errors: errors.length }));
    await context.close();
  }
} finally {
  await browser.close();
  server.kill();
}

fs.writeFileSync(path.join(OUT, 'taptap-platform-ad-verify.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
if (results.some((r) => !r.ok)) process.exit(1);
