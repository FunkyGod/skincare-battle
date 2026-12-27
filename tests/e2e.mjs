// 《护肤大作战》真实浏览器端到端验证（R1—R8 + 构建/无音频降级/故障）
// 运行：node tests/e2e.mjs [R1 R2 ...]；依赖：playwright-core + 本机 Chrome/Edge
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validateAll } from '../scripts/validate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.TEST_PORT || 4273);
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const only = process.argv.slice(2).filter((x) => !x.startsWith('-'));
const EVIDENCE = process.env.EVIDENCE_DIR
  ? path.resolve(process.env.EVIDENCE_DIR)
  : path.join(ROOT, 'docs/delivery/test-evidence/2026-12-27');
const SHOTS = path.join(EVIDENCE, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/design/content.json'), 'utf8'));
const T = (key) => source.systemText[key];
const GOOD = { S1: 'S1.B', S2: 'S2.A', S3: 'S3.C', S4: 'S4.B', S5: 'S5.C', S6: 'S6.A' };
const WRONG = { S1: ['S1.A', 'S1.C'], S2: ['S2.B', 'S2.C'], S3: ['S3.A', 'S3.B'], S4: ['S4.A', 'S4.C'], S5: ['S5.A', 'S5.B'], S6: ['S6.B', 'S6.C'] };
const SCENE_ART = { S1: 'B01', S2: 'B01', S3: 'B02', S4: 'B03', S5: 'B01_evening', S6: 'B04' };
const DIAGRAM = { S1: 'D01', S2: 'D02', S3: 'D03', S4: 'D04', S5: 'D05', S6: 'D06' };
const FGOOD = ['F1.B', 'F2.A', 'F3.B'];
const FWRONG = ['F1.A', 'F2.B', 'F3.A'];

const results = [];
const browserLog = [];
let browser;
let server;
let browserVersion = '';
let pwVersion = '';

function note(msg) {
  console.log(msg);
  browserLog.push(msg);
}
function check(cond, msg) {
  if (!cond) throw new Error(msg);
  return true;
}
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg}（期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}）`);
  }
  return true;
}
function recordResult(id, name, status, details, error = null) {
  results.push({ id, name, status, details, error: error ? String(error.message || error) : null });
  note(`[${status}] ${id} ${name}${error ? ' :: ' + (error.message || error) : ''}`);
}

async function startServer() {
  server = spawn(process.execPath, ['scripts/serve.mjs', 'dist', String(PORT)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => { /* ready log captured silently */ });
  server.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('本地静态服务器未能在 4273 端口启动');
}
function stopServer() {
  if (server) {
    try { server.kill(); } catch { /* noop */ }
  }
}

async function makePage({ viewport = { width: 390, height: 844 }, hasTouch = false, reducedMotion = null, initScript = null, dpr = 1 } = {}) {
  const ctxOpts = { viewport, hasTouch, deviceScaleFactor: dpr };
  if (reducedMotion) ctxOpts.reducedMotion = reducedMotion;
  if (hasTouch) ctxOpts.isMobile = false;
  const context = await browser.newContext(ctxOpts);
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const info = { consoleErrors: [], pageErrors: [], requests: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') info.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => info.pageErrors.push(e.message));
  page.on('request', (r) => info.requests.push(r.url()));
  page.on('requestfailed', (r) => info.failedRequests.push({ url: r.url(), err: r.failure()?.errorText || '' }));
  return { context, page, info };
}

async function click(page, tid, wait = 20) {
  await page.getByTestId(tid).click();
  await page.waitForTimeout(wait);
}
async function tap(page, tid, wait = 210) {
  const loc = page.getByTestId(tid);
  await loc.scrollIntoViewIfNeeded();
  await loc.tap();
  await page.waitForTimeout(wait);
}
async function shot(page, name, fullPage = true) {
  // 确保证书截图前图片已解码并完成绘制，避免截到占位底色
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForTimeout(60);
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  return file;
}
async function state(page) {
  return page.evaluate(() => {
    const s = window.__gameDebug.getState();
    return { ...s, audio: window.__gameDebug.getAudio() };
  });
}
async function fresh(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="home-screen"]');
}
async function startRun(page, { freshFirst = true, mute = true } = {}) {
  if (freshFirst) await fresh(page);
  await click(page, 'home-start');
  if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) {
    await click(page, mute ? 'audio-keep-muted' : 'audio-enable');
    if (!mute) await page.waitForTimeout(80);
  }
  for (let i = 0; i < 4; i += 1) await click(page, 'opening-next');
  await page.waitForSelector('[data-testid="scene-title"]');
}

async function assertNoRawPlaceholders(page, label) {
  const txt = await page.locator('#app').innerText();
  const raw = txt.match(/\{[A-Za-z_][A-Za-z0-9_]*\}/);
  check(!raw, `${label} 出现未替换占位符 ${raw && raw[0]}`);
}

async function checkSceneArtLoaded(page, assetId, label = '') {
  try {
    await page.waitForFunction((id) => {
      const img = document.querySelector(`img[data-asset-id="${id}"]`);
      return Boolean(img && img.complete && img.naturalWidth > 0);
    }, assetId, { timeout: 4000 });
  } catch { /* 下方统一报错 */ }
  await page.evaluate(async (id) => {
    const img = document.querySelector(`img[data-asset-id="${id}"]`);
    if (img && img.decode) { try { await img.decode(); } catch { /* noop */ } }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, assetId);
  const r = await page.evaluate((id) => {
    const img = document.querySelector(`img[data-asset-id="${id}"]`);
    if (!img) return { found: false };
    return { found: true, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, alt: img.alt };
  }, assetId);
  check(r.found && r.naturalWidth > 0, `${label} 图片 ${assetId} 未加载`);
  check(r.alt && r.alt.length > 0, `${label} 图片 ${assetId} alt 为空`);
  return r;
}

async function doAction(page, sid, { wrongAction = false } = {}) {
  if (sid === 'S1') {
    if (wrongAction) {
      await click(page, 'card-scrub');
      await click(page, 'target-step1');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[0].action.cards.find((c) => c.id === 'scrub').errorMessage), 'S1 错误提示不匹配');
      await click(page, 'card-gentle');
      await click(page, 'target-step1');
      await click(page, 'remove-gentle');
    }
    for (const [c, t] of [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']]) {
      await click(page, `card-${c}`);
      await click(page, `target-${t}`);
    }
  } else if (sid === 'S2') {
    if (wrongAction) {
      await click(page, 'direction-regionA-up');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[1].action.regions[0].errorMessage), 'S2 方向错误提示不匹配');
    }
    await click(page, 'direction-regionA-down');
    await click(page, 'direction-regionB-right');
    if (wrongAction) {
      await click(page, 'card-rinse');
      await click(page, 'target-finish');
      await click(page, 'remove-rinse');
    }
    await click(page, 'card-rinse');
    await click(page, 'target-finish');
  } else if (sid === 'S3') {
    if (wrongAction) {
      await click(page, 'card-gentle');
      await click(page, 'target-unreliable');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[2].action.cards.find((c) => c.id === 'gentle').errorMessage), 'S3 错误提示不匹配');
    }
    for (const [c, t] of [['gentle', 'reference'], ['label', 'reference'], ['forever', 'unreliable'], ['force', 'unreliable']]) {
      await click(page, `card-${c}`);
      await click(page, `target-${t}`);
    }
    if (wrongAction) {
      await click(page, 'placed-gentle');
      await click(page, 'card-gentle');
      await click(page, 'target-reference');
    }
  } else if (sid === 'S4') {
    if (wrongAction) {
      await click(page, 'event-choice-E1.B');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[3].action.events[0].choices.find((c) => c.id === 'E1.B').feedback), 'S4 错误事件反馈不匹配');
    }
    for (const ev of ['E1', 'E2', 'E3']) {
      await click(page, `event-choice-${ev}.A`);
      await click(page, 'event-advance');
    }
  } else if (sid === 'S5') {
    if (wrongAction) {
      await click(page, 'card-gentle');
      await click(page, 'target-defer');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[4].action.cards.find((c) => c.id === 'gentle').errorMessage), 'S5 错误提示不匹配');
    }
    for (const [c, t] of [['gentle', 'keep'], ['moist', 'keep'], ['pause', 'keep'], ['scrub', 'defer'], ['acid', 'defer']]) {
      await click(page, `card-${c}`);
      await click(page, `target-${t}`);
    }
  } else if (sid === 'S6') {
    if (wrongAction) {
      await click(page, 'card-rest');
      await click(page, 'target-noGuarantee');
      check((await page.getByTestId('action-message').innerText()).includes(source.scenes[5].action.cards.find((c) => c.id === 'rest').errorMessage), 'S6 错误提示不匹配');
    }
    for (const [c, t] of [['gentle', 'actions'], ['rest', 'actions'], ['erase', 'noGuarantee'], ['cure', 'noGuarantee']]) {
      await click(page, `card-${c}`);
      await click(page, `target-${t}`);
    }
  }
}

async function playScene(page, sid, { mode = 'good', wrongAction = false, doubleContinue = false, shotPrefix = null, testDiagramFallback = false } = {}) {
  const scene = source.scenes.find((s) => s.id === sid);
  const idx = source.scenes.indexOf(scene);
  // 进入 OBSERVE 时验证原画（强制故障场景除外）
  if (!testDiagramFallback) await checkSceneArtLoaded(page, SCENE_ART[sid], sid);
  if (shotPrefix) await shot(page, `${shotPrefix}-${sid}-observe`);
  for (const o of ['o1', 'o2']) await click(page, `obs-list-${sid}.${o}`);
  await assertNoRawPlaceholders(page, `${sid} OBSERVE`);
  await click(page, 'decide-cta');
  await assertNoRawPlaceholders(page, `${sid} DECIDE`);
  if (mode === 'wrongFirst') {
    await click(page, `choice-${WRONG[sid][0]}`);
    await click(page, 'confirm-choice');
    const fb = await page.getByTestId('feedback-box').innerText();
    check(fb.includes('这个选择需要调整'), `${sid} 首选错误反馈标签缺失`);
    check(fb.includes('想一想这条线索'), `${sid} 首选错误未显示线索提示`);
    const expectedFeedback = scene.choices.find((c) => c.id === WRONG[sid][0]).feedback;
    check(fb.includes(expectedFeedback), `${sid} 首选错误反馈文本不匹配`);
    await click(page, 'feedback-correct');
    await click(page, `choice-${GOOD[sid]}`);
    await click(page, 'confirm-choice');
  } else if (mode === 'wrongTwoAssist') {
    for (const w of WRONG[sid]) {
      await click(page, `choice-${w}`);
      await click(page, 'confirm-choice');
      const fb = await page.getByTestId('feedback-box').innerText();
      check(fb.includes('这个选择需要调整'), `${sid} 错误反馈标签缺失`);
      const wc = scene.choices.find((c) => c.id === w);
      check(fb.includes(wc.feedback), `${sid} 错误反馈文本不匹配 (${w})`);
      check(fb.includes('想一想这条线索'), `${sid} 错误反馈缺线索提示`);
      const hintObs = scene.observations.find((o) => o.id === wc.hintObservationId);
      check(hintObs && fb.includes(hintObs.text), `${sid} 提示线索不匹配`);
      await click(page, 'feedback-correct');
    }
    await page.waitForSelector('[data-testid="assist"]');
    const assistText = await page.getByTestId('assist-box').innerText();
    check(assistText.includes('想一想这条线索'), `${sid} 两次错误后缺少线索提示`);
    await click(page, 'assist');
    eq(await page.getByTestId(`choice-${GOOD[sid]}`).getAttribute('aria-pressed'), 'true', `${sid} 辅助未选中合适选项`);
    await click(page, 'confirm-choice');
  } else {
    await click(page, `choice-${GOOD[sid]}`);
    await click(page, 'confirm-choice');
  }
  const goodFeedback = scene.choices.find((c) => c.id === GOOD[sid]).feedback;
  check((await page.getByTestId('feedback-box').innerText()).includes(goodFeedback), `${sid} 合适反馈文本不匹配`);
  await click(page, 'feedback-continue');
  // ACT
  await assertNoRawPlaceholders(page, `${sid} ACT`);
  await doAction(page, sid, { wrongAction });
  eq(await page.getByTestId('confirm-action').isDisabled(), false, `${sid} 操作完成后确认仍禁用`);
  await click(page, 'confirm-action');
  // EXPLAIN
  await page.waitForSelector('[data-testid="completion-feedback"]');
  await assertNoRawPlaceholders(page, `${sid} EXPLAIN`);
  const diagramLabel = await page.locator(`[data-diagram-id="${DIAGRAM[sid]}"] .diagram-badge`).innerText();
  check(diagramLabel.includes('原理示意，非检测结果'), `${sid} 图解缺少固定示意标签`);
  const compText = await page.getByTestId('completion-feedback').innerText();
  check(compText.includes(scene.completionFeedback.text), `${sid} 完成反馈文本不匹配`);
  check(compText.includes(T('UI.source').text), `${sid} 依据与边界入口缺失`);
  if (testDiagramFallback) {
    await page.evaluate(() => window.__gameDebug.setDiagramError(true));
    await page.waitForTimeout(30);
    check(await page.locator(`[data-diagram-id="${DIAGRAM[sid]}"][data-fallback="true"]`).count() === 1, `${sid} 图解降级未生效`);
    check((await page.locator(`[data-diagram-id="${DIAGRAM[sid]}"] .diagram-badge`).innerText()).includes('原理示意，非检测结果'), `${sid} 降级图解缺标签`);
    await page.evaluate(() => window.__gameDebug.setDiagramError(false));
    await page.waitForTimeout(30);
  }
  if (doubleContinue) {
    // 鼠标双击只应结算一次，不跨到下一幕
    await page.getByTestId('explain-continue').dblclick();
    await page.waitForTimeout(80);
    const s = await state(page);
    check(['SCENE_COMPLETE', 'TRANSFER'].includes(s.phase), `${sid} 双击继续后阶段异常: ${s.phase}`);
    if (sid !== 'S6') await click(page, 'scene-complete-next');
    return;
  }
  await click(page, 'explain-continue');
  if (sid !== 'S6') {
    await page.waitForSelector('[data-testid="scene-complete"]');
    check((await page.getByTestId('scene-complete').innerText()).includes(scene.bridge.text), `${sid} 承接对白不匹配`);
    await click(page, 'scene-complete-next');
  }
}

async function playTransfer(page, { firstCorrect = [true, true, true], intro = true, retryWrong = false } = {}) {
  if (intro) await click(page, 'transfer-intro-continue');
  for (let i = 0; i < 3; i += 1) {
    const q = source.transfer.questions[i];
    if (firstCorrect[i]) {
      await click(page, `transfer-choice-${FGOOD[i]}`);
      const fb = await page.getByTestId('transfer-feedback').innerText();
      const c = q.choices.find((x) => x.id === FGOOD[i]);
      check(fb.includes(c.feedback), `${q.id} 正确反馈不匹配`);
      check(fb.includes('依据与边界'), `${q.id} 缺依据入口`);
      await click(page, 'transfer-next');
    } else {
      await click(page, `transfer-choice-${FWRONG[i]}`);
      const fb = await page.getByTestId('transfer-feedback').innerText();
      const c = q.choices.find((x) => x.id === FWRONG[i]);
      check(fb.includes(c.feedback), `${q.id} 错误反馈不匹配`);
      check(await page.getByTestId('transfer-retry').isVisible(), `${q.id} 缺再试一次`);
      await click(page, 'transfer-retry');
      await click(page, `transfer-choice-${FGOOD[i]}`);
      await click(page, 'transfer-next');
    }
  }
  await page.waitForSelector('[data-testid="ending-title"]');
}

async function finishEnding(page) {
  check((await page.getByTestId('ending-dialogues').innerText()).length > 80, '结局部对白缺失');
  for (const d of source.ending.dialogues) {
    check((await page.getByTestId('ending-dialogues').innerText()).includes(d.text), `结局对白缺失: ${d.id}`);
  }
  await click(page, 'ending-continue');
  await page.waitForSelector('[data-testid="summary-title"]');
}

async function runRoute(page, { sceneModes = {}, transferFirstCorrect = [true, true, true], wrongActionScenes = [], freshFirst = true, mute = true, shotPrefix = null, doubleContinueScene = null, testDiagramFallback = false } = {}) {
  await startRun(page, { freshFirst, mute });
  for (const sid of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) {
    await playScene(page, sid, {
      mode: sceneModes[sid] || 'good',
      wrongAction: wrongActionScenes.includes(sid),
      doubleContinue: sid === doubleContinueScene,
      shotPrefix,
      testDiagramFallback: testDiagramFallback && sid === 'S3',
    });
  }
  await page.waitForSelector('[data-testid="transfer-title"]');
  await playTransfer(page, { firstCorrect: transferFirstCorrect });
  await finishEnding(page);
  return state(page);
}

async function openSourcesFromFeedbackCheck(page) {
  // 对当前 feedback 的来源按钮验证
  const sourceBtn = page.locator('[data-action="open-sources"]').first();
  check(await sourceBtn.isVisible(), '来源按钮不可见');
  await sourceBtn.click();
  await page.waitForSelector('[data-testid="overlay-sources"]');
  check((await page.getByTestId('overlay-sources').innerText()).includes('允许结论与边界'), '来源面板缺少主张');
  check((await page.getByTestId('overlay-sources').innerText()).includes('来源（外部网站）'), '来源面板缺少来源');
  const link = page.locator('[data-testid="overlay-sources"] a.source-link').first();
  eq(await link.getAttribute('target'), '_blank', '来源链接 target');
  eq(await link.getAttribute('rel'), 'noopener noreferrer', '来源链接 rel');
  check(/^https:\/\//.test(await link.getAttribute('href')), '来源链接 URL 异常');
  await click(page, 'sources-back');
  await page.waitForSelector('[data-testid="overlay-sources"]', { state: 'detached' });
}

// ============ 场景 ============

async function scenarioR1() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    await page.screenshot({ path: path.join(SHOTS, 'R1-01-home.png'), fullPage: true });
    const st = await runRoute(page, { shotPrefix: 'R1', freshFirst: false, mute: true, testDiagramFallback: true });
    check(st.phase === 'SUMMARY', 'R1 未进入结算');
    eq(st.stats.stamps, 6, 'R1 印章数');
    eq(st.stats.knowledge, 6, 'R1 本轮知识卡');
    eq(st.stats.firstDecisions, 6, 'R1 首选合适');
    eq(st.stats.transferCorrect, 3, 'R1 迁移应用');
    eq(st.stats.total, 9, 'R1 总和');
    eq(st.stats.assessmentId, 'clear', 'R1 评语区间');
    eq(st.stats.assessmentText, '思路清楚，继续保持', 'R1 评语');
    eq(st.stats.correctedScenes, [], 'R1 纠错幕');
    eq(st.stats.mastered, true, 'R1 mastered');
    // 结算页真实内容
    check((await page.getByTestId('assessment').innerText()).includes('思路清楚，继续保持'), '结算页评语缺失');
    eq(await page.getByTestId('summary-title').innerText(), source.summary.title, '结算页标题');
    for (const s of source.summary.stats) {
      const txt = await page.getByTestId(`stat-${s.id}`).innerText();
      const val = st.stats[s.id];
      check(txt.includes(String(val)), `结算统计 ${s.id} 数值缺失`);
    }
    check((await page.locator('[data-testid="summary-card"]').innerText()).includes(source.summary.reviewSuggestions.masteredText), 'R1 建议文字不符');
    eq(await page.locator('.stamp-slot.is-earned').count(), 6, 'R1 印章槽数量');
    eq(await page.locator('.knowledge-line').count(), 6, 'R1 知识行数量');
    for (const b of source.summary.buttons) {
      check(await page.getByTestId(`summary-${b.id}`).isVisible(), `结算按钮 ${b.id} 缺失`);
    }
    // 知识/来源从结算进入
    await click(page, 'summary-review');
    await page.waitForSelector('[data-testid="overlay-knowledge"]');
    await click(page, 'knowledge-card-K6');
    check((await page.getByTestId('knowledge-detail-K6').innerText()).includes(source.knowledgeCards[5].body), '知识卡正文缺失');
    check((await page.getByTestId('knowledge-detail-K6').innerText()).includes(source.knowledgeCards[5].boundary), '知识卡边界缺失');
    await shot(page, 'R1-05-knowledge-K6', false);
    await click(page, 'knowledge-source');
    await page.waitForSelector('[data-testid="overlay-sources"]');
    const k6Sources = await page.getByTestId('overlay-sources').innerText();
    check(k6Sources.includes('边界：') && k6Sources.includes(source.medicalClaims.find((c) => c.id === 'C14').limits), 'K6 来源面板缺主张边界');
    check(k6Sources.includes(source.sources.find((s) => s.id === 'M10').title), 'K6 来源面板缺来源标题');
    await click(page, 'sources-back');
    await click(page, 'knowledge-return');
    await page.waitForSelector('[data-testid="overlay-knowledge"]', { state: 'detached' });
    await shot(page, 'R1-06-summary');
    // 真实素材加载统计
    const imgInfo = await page.evaluate(() => {
      const map = {};
      for (const img of document.querySelectorAll('img[data-asset-id]')) map[img.dataset.assetId] = img.naturalWidth;
      return map;
    });
    check(Object.keys(imgInfo).length > 0, '无图片加载记录');
    // 所有 9 项都在本次流程出现过（通过资源请求验证）
    const reqArt = [...new Set(info.requests.filter((u) => u.includes('/assets/art/')).map((u) => u.split('/assets/art/')[1].split('?')[0]))];
    eq(reqArt.sort(), ['avatar-lin.webp', 'avatar-shen.webp', 'bathroom-evening.webp', 'bathroom-morning.webp', 'community-studio.webp', 'cover.webp', 'ending-riverside.webp', 'evening-desk.webp', 'riverside-preparation.webp'], 'R1 美术请求集合未覆盖全部 9 项');
    check(info.requests.every((u) => u.startsWith(BASE)), 'R1 出现外部运行时请求');
    check(!info.requests.some((u) => /\/assets\/audio\//.test(u)), 'R1 在未接入音频时不应请求音频文件');
    check(!info.requests.some((u) => /archive|masters/i.test(u)), 'R1 请求到归档/源稿路径');
    check(st.audio.manifestSkipped === true && st.audio.assetsAvailable === false, 'R1 音频跳过状态异常');
    check(st.audio.bgmPlaying === false && st.audio.lastPlayedSfx === null, 'R1 不应假装播放音频');
    eq(info.pageErrors, [], 'R1 页面异常');
    const realErrors = info.consoleErrors.filter((x) => !/Failed to load resource/.test(x));
    eq(realErrors, [], 'R1 控制台错误');
    return { stats: st.stats, artRequests: reqArt, imagesLoaded: Object.keys(imgInfo).length, audio: st.audio.status };
  } finally {
    await context.close();
  }
}

async function scenarioR2() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    const st = await runRoute(page, {
      freshFirst: false,
      sceneModes: { S1: 'wrongTwoAssist', S2: 'wrongTwoAssist', S3: 'wrongTwoAssist', S4: 'wrongTwoAssist', S5: 'wrongTwoAssist', S6: 'wrongTwoAssist' },
      wrongActionScenes: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'],
      transferFirstCorrect: [false, false, false],
      doubleContinueScene: 'S1',
    });
    eq(st.stats.stamps, 6, 'R2 印章仍应为 6');
    eq(st.stats.knowledge, 6, 'R2 知识卡仍应为 6');
    eq(st.stats.firstDecisions, 0, 'R2 首选合适应为 0');
    eq(st.stats.transferCorrect, 0, 'R2 迁移应用应为 0');
    eq(st.stats.total, 0, 'R2 总和');
    eq(st.stats.assessmentId, 'experienced', 'R2 评语区间');
    eq(st.stats.assessmentText, '把误区变成了经验', 'R2 评语');
    eq(st.stats.correctedScenes.sort(), ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'], 'R2 纠正记录');
    eq(st.stats.reviewKnowledgeIds, ['K1', 'K2', 'K3', 'K4', 'K5', 'K6'], 'R2 建议重看');
    check((await page.locator('[data-testid="summary-card"]').innerText()).includes(source.summary.reviewSuggestions.otherText), 'R2 建议文字不符');
    eq(await page.locator('[data-testid="review-chips"] [data-kid]').count(), 6, 'R2 重看知识卡入口数量');
    eq(st.run.firstChoices, { S1: 'S1.A', S2: 'S2.B', S3: 'S3.A', S4: 'S4.A', S5: 'S5.A', S6: 'S6.B' }, 'R2 首次选择未被纠正覆盖');
    eq(st.run.transfer.firstChoices, { F1: 'F1.A', F2: 'F2.B', F3: 'F3.A' }, 'R2 收尾首答未被纠正覆盖');
    // 重看知识卡可打开
    await click(page, 'review-chip-K3');
    await page.waitForSelector('[data-testid="knowledge-detail-K3"]');
    await click(page, 'knowledge-return');
    await shot(page, 'R2-01-summary');
    eq(info.pageErrors, [], 'R2 页面异常');
    const realErrors = info.consoleErrors.filter((x) => !/Failed to load resource/.test(x));
    eq(realErrors, [], 'R2 控制台错误');
    return { stats: st.stats, firstChoices: st.run.firstChoices, transferFirst: st.run.transfer.firstChoices };
  } finally {
    await context.close();
  }
}

async function scenarioR3() {
  const cases = [
    { sum: 4, scenes: ['S1', 'S2'], transfer: [true, true, false], band: 'experienced', text: '把误区变成了经验' },
    { sum: 5, scenes: ['S1', 'S2', 'S3'], transfer: [true, true, false], band: 'adjusting', text: '会观察，也会调整' },
    { sum: 7, scenes: ['S1', 'S2', 'S3', 'S5'], transfer: [true, true, true], band: 'adjusting', text: '会观察，也会调整' },
    { sum: 8, scenes: ['S1', 'S2', 'S3', 'S5', 'S6'], transfer: [true, true, true], band: 'clear', text: '思路清楚，继续保持' },
  ];
  const out = [];
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    for (const c of cases) {
      const modes = {};
      for (const sid of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) modes[sid] = c.scenes.includes(sid) ? 'good' : 'wrongFirst';
      const st = await runRoute(page, { sceneModes: modes, transferFirstCorrect: c.transfer, freshFirst: true, mute: true });
      eq(st.stats.total, c.sum, `R3 总和 ${c.sum}`);
      eq(st.stats.assessmentId, c.band, `R3 区间 ${c.sum}`);
      eq(st.stats.assessmentText, c.text, `R3 评语 ${c.sum}`);
      check((await page.getByTestId('assessment').innerText()).includes(c.text), `R3 界面评语 ${c.sum}`);
      eq(st.stats.stamps, 6, `R3 印章 ${c.sum}`);
      check(!/\b(肤况|外貌|皮肤分|总分)\b/.test(await page.getByTestId('assessment').innerText()), 'R3 评语不应显示为外貌/总分');
      out.push({ sum: c.sum, band: st.stats.assessmentId, text: st.stats.assessmentText, first: st.stats.firstDecisions, transfer: st.stats.transferCorrect });
    }
    eq(info.pageErrors, [], 'R3 页面异常');
    return { cases: out };
  } finally {
    await context.close();
  }
}

async function scenarioR4() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    // S1 观察后刷新恢复
    await click(page, 'home-start');
    if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) await click(page, 'audio-keep-muted');
    for (let i = 0; i < 4; i += 1) await click(page, 'opening-next');
    await click(page, 'obs-list-S1.o1');
    await page.reload({ waitUntil: 'networkidle' });
    let st = await state(page);
    eq(st.view, 'home', 'S1 刷新后应先回首页入口');
    check(await page.getByTestId('home-continue').isVisible(), '有效存档应显示继续');
    await click(page, 'home-continue');
    st = await state(page);
    eq(st.phase, 'OBSERVE', 'S1 刷新恢复阶段');
    eq(st.run.observed.S1, ['S1.o1'], 'S1 观察恢复');
    check((await page.getByTestId('obs-count').innerText()).includes('1/3'), 'S1 观察计数显示未恢复');
    for (const [o, t] of [['S1.o2', 'obs-list-S1.o2']]) await click(page, t);
    await click(page, 'decide-cta');
    await click(page, 'choice-S1.B');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    for (const [c, t] of [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']]) {
      await click(page, `card-${c}`);
      await click(page, `target-${t}`);
    }
    await click(page, 'confirm-action');
    await click(page, 'explain-continue');
    await click(page, 'scene-complete-next');
    // S2 选对后只完成一个方向，刷新恢复
    await click(page, 'obs-list-S2.o1');
    await click(page, 'obs-list-S2.o2');
    await click(page, 'decide-cta');
    await click(page, 'choice-S2.A');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await click(page, 'direction-regionA-down');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    st = await state(page);
    eq(st.phase, 'ACT', 'S2 部分操作恢复阶段');
    eq(st.run.actionProgress.S2.directions, { regionA: 'down' }, 'S2 部分方向恢复');
    eq(st.run.firstChoices.S2, 'S2.A', 'S2 首选恢复');
    await click(page, 'direction-regionB-right');
    await click(page, 'card-rinse');
    await click(page, 'target-finish');
    await click(page, 'confirm-action');
    await click(page, 'explain-continue');
    await click(page, 'scene-complete-next');
    // S3 错误反馈时开来源/暂停/知识/设置，返回不丢状态与滚动
    await click(page, 'obs-list-S3.o1');
    await click(page, 'obs-list-S3.o2');
    await click(page, 'decide-cta');
    await click(page, 'choice-S3.A');
    await click(page, 'confirm-choice');
    await page.waitForSelector('[data-testid="feedback-box"]');
    await page.evaluate(() => window.scrollTo(0, 120));
    await page.waitForTimeout(30);
    const beforeOverlay = await state(page);
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await click(page, 'feedback-source');
    await page.waitForSelector('[data-testid="overlay-sources"]');
    await click(page, 'sources-back');
    let sa = await state(page);
    eq(sa.phase, 'DECISION_FEEDBACK', '关闭来源后阶段不变');
    eq(sa.run.firstChoices.S3, 'S3.A', '关闭来源后首选不变');
    eq(await page.evaluate(() => window.scrollY), scrollBefore, '关闭来源后滚动位置应恢复');
    await click(page, 'top-pause');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    await click(page, 'pause-knowledge');
    await page.waitForSelector('[data-testid="overlay-knowledge"]');
    await click(page, 'knowledge-card-K1');
    await click(page, 'knowledge-source');
    await page.waitForSelector('[data-testid="overlay-sources"]');
    await click(page, 'sources-back');
    await click(page, 'knowledge-return');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    await click(page, 'pause-settings');
    await page.waitForSelector('[data-testid="overlay-settings"]');
    check((await page.getByTestId('audio-settings-status').innerText()).includes('音乐与音效暂未接入'), '设置中应有音频未接入说明');
    await click(page, 'settings-close');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    await click(page, 'pause-continue');
    await page.waitForSelector('[data-testid="overlay-pause"]', { state: 'detached' });
    sa = await state(page);
    eq(sa.phase, 'DECISION_FEEDBACK', '覆盖层返回后阶段不变');
    eq(sa.run.firstChoices.S3, 'S3.A', '覆盖层返回后首选不变');
    eq(await page.evaluate(() => window.scrollY), scrollBefore, '覆盖层返回后滚动位置应恢复');
    eq(await page.evaluate(() => document.activeElement?.getAttribute('data-focus-id')), 'top-pause', '关闭覆盖层焦点应恢复到打开它的控件');
    await click(page, 'feedback-correct');
    await click(page, 'choice-S3.C');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await doAction(page, 'S3');
    await click(page, 'confirm-action');
    await click(page, 'explain-continue');
    await click(page, 'scene-complete-next');
    // S4 完成 E1/E2 后刷新，模拟现实过去两小时不自动推进
    await click(page, 'obs-list-S4.o1');
    await click(page, 'obs-list-S4.o2');
    await click(page, 'decide-cta');
    await click(page, 'choice-S4.B');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await click(page, 'event-choice-E1.A');
    await click(page, 'event-advance');
    await click(page, 'event-choice-E2.A');
    await click(page, 'event-advance');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    st = await state(page);
    eq(st.run.actionProgress.S4.advancedEvents, ['E1', 'E2'], 'S4 刷新后已推进事件');
    eq(await page.getByTestId('event-step-E3').getAttribute('aria-current'), 'step', 'S4 刷新后当前事件应为 E3');
    check((await page.getByTestId('after-E2').innerText()).includes('15:00'), 'S4 刷新后补涂时间记录缺失');
    // 模拟现实时间流逝：不依赖真实等待，检查无定时器自动推进
    await page.waitForTimeout(700);
    eq((await state(page)).run.actionProgress.S4.advancedEvents, ['E1', 'E2'], 'S4 不得自动推进');
    check((await page.getByTestId('event-advance').count()) === 0, 'S4 未选合适行动不应出现推进按钮');
    await click(page, 'event-choice-E3.A');
    await click(page, 'event-advance');
    eq(await page.getByTestId('confirm-action').isDisabled(), false, 'S4 三事件后确认应可用');
    await click(page, 'confirm-action');
    await click(page, 'explain-continue');
    await click(page, 'scene-complete-next');
    await playScene(page, 'S5');
    // S6 解释页多次刷新不重复发奖
    await click(page, 'obs-list-S6.o1');
    await click(page, 'obs-list-S6.o2');
    await click(page, 'decide-cta');
    await click(page, 'choice-S6.A');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await doAction(page, 'S6');
    await click(page, 'confirm-action');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    eq((await state(page)).phase, 'EXPLAIN', 'S6 解释页刷新应恢复静态 EXPLAIN');
    eq((await state(page)).stats.stamps, 5, 'S6 未点继续前不应提前发奖');
    await click(page, 'explain-continue');
    st = await state(page);
    eq(st.phase, 'TRANSFER', 'S6 解释继续后进入收尾');
    eq(st.stats.stamps, 6, 'S6 奖励只发一次');
    eq(st.stats.knowledge, 6, 'S6 知识只发一次');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    st = await state(page);
    eq(st.stats.stamps, 6, 'S6 SCENE_COMPLETE 刷新后印章不重复');
    eq(st.run.transferIntroSeen, false, '收尾引言状态');
    // 收尾引言（刷新前已进入收尾但引言未看）→ 继续后做 F2 错误刷新
    await click(page, 'transfer-intro-continue');
    await click(page, 'transfer-choice-F1.B');
    await click(page, 'transfer-next');
    await click(page, 'transfer-choice-F2.B');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    st = await state(page);
    eq(st.run.transfer.firstChoices.F2, 'F2.B', '收尾 F2 首答刷新后保留错误');
    check(await page.getByTestId('transfer-feedback').isVisible(), '收尾 F2 错误反馈刷新后应恢复');
    check(await page.getByTestId('transfer-retry').isVisible(), '收尾 F2 刷新后应可再试');
    await click(page, 'transfer-retry');
    await click(page, 'transfer-choice-F2.A');
    await click(page, 'transfer-next');
    await click(page, 'transfer-choice-F3.B');
    await click(page, 'transfer-next');
    await page.waitForSelector('[data-testid="ending-title"]');
    await page.reload({ waitUntil: 'networkidle' });
    check(await page.getByTestId('home-continue').isVisible(), '结局后重开应有继续入口');
    await click(page, 'home-continue');
    eq((await state(page)).phase, 'ENDING', '结局后重开恢复结局');
    await click(page, 'ending-continue');
    await page.waitForSelector('[data-testid="summary-title"]');
    st = await state(page);
    eq(st.stats.stamps, 6, '结算前印章最终值');
    eq(st.stats.transferCorrect, 2, '收尾首答统计（F2 错）');
    eq(st.stats.assessmentId, 'adjusting', 'F2 首答错评语区间');
    check((await page.getByTestId('review-suggestion').innerText()).includes(source.summary.reviewSuggestions.otherText), 'F2 错后建议重看文字');
    check((await page.getByTestId('review-chips').innerText()).includes('户外防护'), 'F2 错后应标出 K4');
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-continue');
    eq((await state(page)).phase, 'SUMMARY', '结算后重开进入结算');
    // 重玩取消与确认
    await click(page, 'summary-restart');
    await page.waitForSelector('[data-testid="overlay-restart"]');
    await click(page, 'restart-cancel');
    st = await state(page);
    eq(st.phase, 'SUMMARY', '取消重玩后状态不变');
    eq(st.stats.stamps, 6, '取消重玩后印章不变');
    eq(st.unlockedKnowledge.length, 6, '取消重玩后历史知识不变');
    await click(page, 'summary-restart');
    await click(page, 'restart-confirm');
    st = await state(page);
    eq(st.view, 'game', '确认重玩进入游戏');
    eq(st.phase, 'INTRO', '确认重玩回到开场');
    eq(st.run.completedScenes, [], '重玩清空完成幕');
    eq(st.stats.stamps, 0, '重玩本轮印章归零');
    eq(st.unlockedKnowledge.length, 6, '重玩保留历史知识');
    eq(st.lastSummary.stats.stamps, 6, '重玩保留最近结算');
    eq(st.settings.audioEnabled, false, '重玩保留声音设置');
    eq(st.run.firstChoices, {}, '重玩清空首选');
    eq(info.pageErrors, [], 'R4 页面异常');
    return { tokens: 'S1/S2恢复, 覆盖层状态与滚动, S3/F2 纠错, S4 不自动推进, S6 奖励幂等, 结局/结算恢复, 重玩确认/保留' };
  } finally {
    await context.close();
  }
}

async function scenarioR4BadSave() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  const out = [];
  try {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    // 1 非法 JSON
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('skincare_battle_save_v1', '{bad json'); });
    await page.reload({ waitUntil: 'networkidle' });
    let st = await state(page);
    eq(st.run, null, '坏 JSON 后 run 应为空');
    check(st.notice.includes(T('UI.badSave').text), '坏 JSON 应提示坏档');
    check(await page.getByTestId('home-start').isVisible(), '坏档后应可重新开始');
    out.push('invalid-json: 重启入口可用');
    // 2 合法 JSON 但未知 sceneId，保留合法设置与知识
    const basePayload = {
      schemaVersion: 1, contentVersion: '1.1', revision: 3, savedAt: new Date().toISOString(),
      settings: { audioEnabled: true, musicVolume: 0.8, sfxVolume: 0.3, reducedMotion: true },
      unlockedKnowledge: ['K2', 'K9'], lastSummary: null, practice: null,
      run: {
        id: 'bad-scene', startedAt: new Date().toISOString(), openingIndex: 3, sceneId: 'S9', phase: 'OBSERVE',
        observed: {}, firstChoices: {}, latestChoices: {}, completedScenes: [], actionProgress: {},
        transferIntroSeen: false, transfer: { index: 0, firstChoices: {}, latestChoices: {}, completed: [] }, ending: null,
      },
    };
    await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('skincare_battle_save_v1', JSON.stringify(p)); }, basePayload);
    await page.reload({ waitUntil: 'networkidle' });
    st = await state(page);
    eq(st.run, null, '未知 sceneId 应重置 run');
    eq(st.settings, basePayload.settings, '未知 sceneId 应保留合法设置');
    eq(st.unlockedKnowledge, ['K2'], '未知 sceneId 应保留合法知识');
    check(st.notice.includes(T('UI.badSave').text), '未知 sceneId 应提示坏档');
    out.push('unknown-scene: 设置/知识保留，run 重置');
    // 3 未来 contentVersion
    const fut = JSON.parse(JSON.stringify(basePayload));
    fut.contentVersion = '2.0'; fut.settings.musicVolume = 0.7; fut.unlockedKnowledge = ['K3'];
    fut.run.sceneId = 'S1'; fut.run.phase = 'OBSERVE';
    await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('skincare_battle_save_v1', JSON.stringify(p)); }, fut);
    await page.reload({ waitUntil: 'networkidle' });
    st = await state(page);
    eq(st.run, null, '未来版本应重置 run');
    eq(st.settings.musicVolume, 0.7, '未来版本保留设置');
    eq(st.unlockedKnowledge, ['K3'], '未来版本保留历史知识');
    check(st.notice.includes(T('UI.badSave').text), '未来版本应提示');
    out.push('future-version: 设置/知识保留，run 重置');
    // 4 schema 版本错误
    const badSchema = JSON.parse(JSON.stringify(basePayload));
    badSchema.schemaVersion = 99; badSchema.settings.musicVolume = 0.6; badSchema.unlockedKnowledge = ['K5']; badSchema.run = null;
    await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('skincare_battle_save_v1', JSON.stringify(p)); }, badSchema);
    await page.reload({ waitUntil: 'networkidle' });
    st = await state(page);
    eq(st.settings.musicVolume, 0.6, 'schema 不符保留设置');
    eq(st.unlockedKnowledge, ['K5'], 'schema 不符保留知识');
    out.push('bad-schema: 设置/知识保留');
    // 5 备份恢复
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await click(page, 'home-start');
    if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) await click(page, 'audio-keep-muted');
    for (let i = 0; i < 4; i += 1) await click(page, 'opening-next');
    await click(page, 'obs-list-S1.o1');
    await click(page, 'obs-list-S1.o2'); // 两次保存，备份为主档上一有效快照
    await page.evaluate(() => {
      const v = localStorage.getItem('skincare_battle_save_v1');
      localStorage.setItem('skincare_battle_save_v1_backup', v);
      localStorage.setItem('skincare_battle_save_v1', '{corrupt');
    });
    await page.reload({ waitUntil: 'networkidle' });
    st = await state(page);
    check(st.run !== null, '备份恢复应恢复 run');
    eq(st.run.observed.S1, ['S1.o1', 'S1.o2'], '备份恢复观察进度');
    eq(st.notice, null, '备份恢复不应报坏档');
    check(await page.getByTestId('home-continue').isVisible(), '备份恢复后显示继续');
    out.push('backup-recovery: 恢复最近有效快照');
    await shot(page, 'R4-badsave', false);
    eq(info.pageErrors, [], '坏档场景页面异常');
    return { cases: out };
  } finally {
    await context.close();
  }
}

async function scenarioR5() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    // 首页预习知识：不产生奖励
    await click(page, 'home-knowledge');
    await page.waitForSelector('[data-testid="overlay-knowledge"]');
    check((await page.getByTestId('knowledge-card-K1').innerText()).includes('预习'), '预习状态缺失');
    await click(page, 'knowledge-card-K1');
    const detail = await page.getByTestId('knowledge-detail-K1').innerText();
    check(detail.includes('预习：完成对应任务可收集印章。'), '预习提示缺失');
    check(detail.includes(source.knowledgeCards[0].body) && detail.includes(source.knowledgeCards[0].boundary), '预习知识卡正文/边界缺失');
    check(detail.includes('来源机构'), '知识卡缺来源机构');
    await click(page, 'knowledge-return');
    let st = await state(page);
    eq(st.unlockedKnowledge, [], '预习不得解锁知识');
    eq(st.completedScenes, [], '预习不得完成幕');
    eq(st.stats, null, '预习不应产生本轮统计');
    // 进入主线：S1/S2/S3 完成后到 S4，进入练习
    await startRun(page, { freshFirst: false });
    for (const sid of ['S1', 'S2', 'S3']) await playScene(page, sid);
    await click(page, 'obs-list-S4.o1');
    await click(page, 'obs-list-S4.o2');
    await click(page, 'decide-cta');
    await click(page, 'choice-S4.B');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    st = await state(page);
    eq(st.phase, 'ACT', 'R5 主线应到 S4 ACT');
    const mainBefore = st.run;
    await click(page, 'top-pause');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    check(await page.getByTestId('pause-practice').isEnabled(), '暂停中再练入口应可用');
    await click(page, 'pause-practice');
    await page.waitForSelector('[data-testid="overlay-practicePicker"]');
    check(await page.getByTestId('practice-pick-S5').isDisabled(), '未完成章节 S5 应锁定');
    check(await page.getByTestId('practice-pick-S6').isDisabled(), '未完成章节 S6 应锁定');
    check(await page.getByTestId('practice-pick-S2').isEnabled(), '已完成 S2 应可再练');
    await click(page, 'practice-pick-S2');
    st = await state(page);
    check(st.isPractice && st.sceneId === 'S2', '应进入 S2 练习');
    eq(st.run.sceneId, 'S4', '练习不得替换主线场景');
    eq(st.run.phase, 'ACT', '练习不得改写主线阶段');
    // 练习中错选再纠正，操作一半刷新恢复练习
    for (const o of ['o1', 'o2']) await click(page, `obs-list-S2.${o}`);
    await click(page, 'decide-cta');
    await click(page, 'choice-S2.B');
    await click(page, 'confirm-choice');
    check((await page.getByTestId('feedback-box').innerText()).includes('这个选择需要调整'), '练习错误反馈缺失');
    await click(page, 'feedback-correct');
    await click(page, 'choice-S2.A');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await click(page, 'direction-regionA-down');
    await page.reload({ waitUntil: 'networkidle' });
    st = await state(page);
    check(st.isPractice && st.phase === 'ACT' && st.sceneId === 'S2', '练习刷新后应直接恢复练习');
    eq(st.practice.actionProgress.S2.directions, { regionA: 'down' }, '练习部分操作恢复');
    eq(st.run.completedScenes, ['S1', 'S2', 'S3'], '练习刷新不得改主线完成幕');
    await click(page, 'direction-regionB-right');
    await click(page, 'card-rinse');
    await click(page, 'target-finish');
    await click(page, 'confirm-action');
    await click(page, 'explain-continue');
    await page.waitForSelector('[data-testid="practice-done"]');
    st = await state(page);
    eq(st.phase, 'PRACTICE_DONE', '练习完成阶段');
    eq(st.run.completedScenes, ['S1', 'S2', 'S3'], '练习完成不得发主线印章');
    eq(st.stats.stamps, 3, '练习完成不得增加主线印章');
    eq(st.unlockedKnowledge, ['K1', 'K2', 'K3'], '练习完成不得解锁主线知识（K2 已存在）');
    await shot(page, 'R5-01-practice-done');
    await click(page, 'practice-return');
    st = await state(page);
    eq(st.isPractice, false, '返回后退出练习');
    eq(st.phase, 'ACT', '返回后回到 S4 ACT');
    eq(st.sceneId, 'S4', '返回后回到 S4');
    eq(st.focusId, 'act-heading', '返回后焦点在 S4 操作标题');
    eq(st.run.actionProgress.S4, { advancedEvents: [], eventSelections: {} }, '返回后主线 S4 操作进度保持');
    eq(st.stats.stamps, 3, '返回后主线统计不变');
    // 暂停中提前退出练习
    await click(page, 'top-pause');
    await click(page, 'pause-practice');
    await click(page, 'practice-pick-S1');
    check((await state(page)).isPractice, '再次进入练习');
    await click(page, 'top-pause');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    check(await page.getByTestId('pause-exit-practice').isVisible(), '练习暂停应有退出练习');
    await click(page, 'pause-exit-practice');
    st = await state(page);
    eq(st.isPractice, false, '退出练习');
    eq(st.phase, 'ACT', '退出练习回主线 ACT');
    eq(st.sceneId, 'S4', '退出练习回 S4');
    // 暂停 → 知识手册：已学/预习混显，返回原处
    await click(page, 'top-pause');
    await click(page, 'pause-knowledge');
    await page.waitForSelector('[data-testid="overlay-knowledge"]');
    check((await page.getByTestId('knowledge-card-K1').innerText()).includes('已学'), '已学卡状态');
    check((await page.getByTestId('knowledge-card-K6').innerText()).includes('预习'), '未学卡预习状态');
    await click(page, 'knowledge-card-K6');
    check((await page.getByTestId('knowledge-detail-K6').innerText()).includes('预习：完成对应任务可收集印章。'), 'K6 预习提示');
    await click(page, 'knowledge-return');
    await page.waitForSelector('[data-testid="overlay-pause"]');
    await click(page, 'pause-continue');
    st = await state(page);
    eq(st.phase, 'ACT', '知识回看后回原处');
    eq(st.sceneId, 'S4', '知识回看后场景不变');
    check(st.run.actionProgress.S4.advancedEvents.length === 0, '知识回看不推进 S4');
    eq(info.pageErrors, [], 'R5 页面异常');
    return { practiceRestored: true, mainUntouched: true, previewNoReward: true, allowedScenes: 'S1-S4（S5/S6 锁定）' };
  } finally {
    await context.close();
  }
}

async function measureLayout(page, label, { allowSkip = true } = {}) {
  const r = await page.evaluate(({ allowSkip }) => {
    const de = document.documentElement;
    const bad = [];
    for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"]), summary, [data-action]')) {
      if (el.type === 'checkbox') continue;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || rect.width === 0 || rect.height === 0) continue;
      if (el.closest('.sr-only')) continue;
      if (allowSkip && el.classList.contains('skip-link')) continue;
      if (rect.width < 44 || rect.height < 44) bad.push({ tid: el.dataset.testid || el.dataset.action || el.textContent.trim().slice(0, 12), w: Math.round(rect.width), h: Math.round(rect.height) });
    }
    const smallText = [];
    for (const el of document.querySelectorAll('p, li, button, .bubble-text, .feedback-text, .choice-text, .card-text, .knowledge-body, .completion-box > p, .claim-copy')) {
      if (el.offsetParent === null) continue;
      if (el.closest('.sr-only') || el.classList.contains('skip-link')) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 14) smallText.push({ t: el.textContent.trim().slice(0, 16), fs });
    }
    return {
      overflowX: de.scrollWidth - de.clientWidth,
      stageWidth: document.querySelector('.home-stage, .opening-stage, .game-stage')?.getBoundingClientRect().width || 0,
      smallTargets: bad,
      smallText: smallText.slice(0, 6),
      docH: de.scrollHeight,
    };
  }, { allowSkip });
  check(r.overflowX <= 1, `${label} 出现横向溢出 ${r.overflowX}px`);
  eq(r.smallTargets, [], `${label} 存在小于 44px 的交互目标`);
  eq(r.smallText, [], `${label} 存在小于 14px 的正文文本`);
  return r;
}

async function scenarioR6Layout() {
  const viewports = [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 390, height: 844 }, { width: 1440, height: 900 }];
  const out = [];
  for (const vp of viewports) {
    const { context, page, info } = await makePage({ viewport: vp });
    try {
      await fresh(page);
      await measureLayout(page, `${vp.width}x${vp.height} 首页`);
      if (vp.width === 320) await shot(page, 'R6-320-home');
      if (vp.width === 1440) {
        const sw = await page.evaluate(() => document.querySelector('.home-stage').getBoundingClientRect().width);
        check(sw <= 481, '桌面首页应居中竖屏舞台（<=480px）');
      }
      await startRun(page, { freshFirst: false });
      await measureLayout(page, `${vp.width}x${vp.height} S1 观察`);
      if (vp.width === 320) await shot(page, 'R6-320-S1-observe');
      await click(page, 'obs-list-S1.o1');
      await click(page, 'obs-list-S1.o2');
      await click(page, 'decide-cta');
      await measureLayout(page, `${vp.width}x${vp.height} S1 决策`);
      await click(page, 'choice-S1.B');
      await click(page, 'confirm-choice');
      await click(page, 'feedback-continue');
      await measureLayout(page, `${vp.width}x${vp.height} S1 操作`);
      await shot(page, `R6-${vp.width}-S1-act`);
      await doAction(page, 'S1');
      await click(page, 'confirm-action');
      await measureLayout(page, `${vp.width}x${vp.height} S1 解释`);
      if (vp.width === 320) await shot(page, 'R6-320-S1-explain');
      // 打开来源面板并测量
      await click(page, 'explain-source');
      await page.waitForSelector('[data-testid="overlay-sources"]');
      await measureLayout(page, `${vp.width}x${vp.height} 来源面板`);
      await click(page, 'sources-back');
      // 方向按钮等其它操作类型在 320 下检查（S2）
      await click(page, 'explain-continue');
      await click(page, 'scene-complete-next');
      await click(page, 'obs-list-S2.o1');
      await click(page, 'obs-list-S2.o2');
      await click(page, 'decide-cta');
      await click(page, 'choice-S2.A');
      await click(page, 'confirm-choice');
      await click(page, 'feedback-continue');
      await measureLayout(page, `${vp.width}x${vp.height} S2 方向操作`);
      if (vp.width === 320) await shot(page, 'R6-320-S2-act');
      eq(info.pageErrors, [], `R6 ${vp.width} 页面异常`);
      out.push({ viewport: `${vp.width}x${vp.height}`, overflow: 0, touchTargets: '>=44px', text: '>=14px' });
    } finally {
      await context.close();
    }
  }
  return { viewports: out };
}

async function scenarioR6Keyboard() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    const activeId = async () => page.evaluate(() => document.activeElement?.getAttribute('data-testid') || document.activeElement?.getAttribute('data-focus-id') || document.activeElement?.tagName || '');
    const kFind = async (tid, max = 140) => {
      const seen = [];
      for (let i = 0; i < max; i += 1) {
        const a = await activeId();
        if (a === tid) return;
        seen.push(a);
        await page.keyboard.press('Tab');
      }
      throw new Error(`键盘 Tab 无法到达 ${tid}，最近焦点: ${seen.slice(0, 20).join(',')}`);
    };
    const kc = async (tid, wait = 15) => {
      await kFind(tid);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(wait);
    };
    await kc('home-start');
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(30);
    }
    await page.waitForSelector('[data-testid="scene-title"]');
    for (const sid of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) {
      await kc(`obs-list-${sid}.o1`);
      await kc(`obs-list-${sid}.o2`);
      await kc('decide-cta');
      await kc(`choice-${GOOD[sid]}`);
      await kc('confirm-choice');
      await kc('feedback-continue');
      if (sid === 'S1') {
        for (const [c, t] of [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']]) {
          await kc(`card-${c}`);
          await kc(`target-${t}`);
        }
      } else if (sid === 'S2') {
        await kc('direction-regionA-down');
        await kc('direction-regionB-right');
        await kc('card-rinse');
        await kc('target-finish');
      } else if (sid === 'S3') {
        for (const [c, t] of [['gentle', 'reference'], ['label', 'reference'], ['forever', 'unreliable'], ['force', 'unreliable']]) {
          await kc(`card-${c}`);
          await kc(`target-${t}`);
        }
      } else if (sid === 'S4') {
        for (const ev of ['E1', 'E2', 'E3']) {
          await kc(`event-choice-${ev}.A`);
          await kc('event-advance');
        }
      } else if (sid === 'S5') {
        for (const [c, t] of [['gentle', 'keep'], ['moist', 'keep'], ['pause', 'keep'], ['scrub', 'defer'], ['acid', 'defer']]) {
          await kc(`card-${c}`);
          await kc(`target-${t}`);
        }
      } else if (sid === 'S6') {
        for (const [c, t] of [['gentle', 'actions'], ['rest', 'actions'], ['erase', 'noGuarantee'], ['cure', 'noGuarantee']]) {
          await kc(`card-${c}`);
          await kc(`target-${t}`);
        }
      }
      await kc('confirm-action');
      await kc('explain-continue');
      if (sid !== 'S6') await kc('scene-complete-next');
    }
    await kc('transfer-intro-continue');
    for (const cid of FGOOD) {
      await kc(`transfer-choice-${cid}`);
      await kc('transfer-next');
    }
    await kc('ending-continue');
    const st = await state(page);
    eq(st.phase, 'SUMMARY', '键盘全流程未到结算');
    eq(st.stats.stamps, 6, '键盘流程印章');
    eq(st.stats.firstDecisions, 6, '键盘流程首选');
    eq(st.stats.transferCorrect, 3, '键盘流程迁移');
    eq(info.pageErrors, [], 'R6 键盘页面异常');
    return { keyboardOnly: true, stats: st.stats, focusTraversal: 'Tab/Enter 全程无鼠标' };
  } finally {
    await context.close();
  }
}

async function scenarioR6Zoom() {
  const { context, page, info } = await makePage({ viewport: { width: 320, height: 568 } });
  try {
    await fresh(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    const labels = [];
    const measureZoom = async (label) => {
      const r = await page.evaluate(() => {
        const de = document.documentElement;
        const over = [...document.querySelectorAll('#app *, #overlay-root *')].filter((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed') return false;
          return rect.right > de.clientWidth + 2 || rect.left < -2;
        }).slice(0, 5).map((el) => ({ tag: el.tagName, cls: String(el.className || '').slice(0, 30), tid: el.getAttribute('data-testid') || '' }));
        return { overflow: de.scrollWidth - de.clientWidth, over };
      });
      check(r.overflow <= 1, `200% 文缩放 ${label} 横向溢出 ${r.overflow} 个元素 ${JSON.stringify(r.over.slice(0, 3))}`);
      labels.push(label);
    };
    await measureZoom('首页');
    await click(page, 'home-start');
    if (await page.getByTestId('audio-prompt').isVisible().catch(() => false)) {
      await measureZoom('开场声音提示');
      await click(page, 'audio-keep-muted');
    }
    for (let i = 0; i < 4; i += 1) await click(page, 'opening-next');
    await measureZoom('S1观察');
    await click(page, 'obs-list-S1.o1');
    await click(page, 'obs-list-S1.o2');
    await measureZoom('S1观察含线索详情');
    await click(page, 'decide-cta');
    await measureZoom('S1决策');
    await click(page, 'choice-S1.B');
    await click(page, 'confirm-choice');
    await measureZoom('S1反馈');
    await click(page, 'feedback-continue');
    await measureZoom('S1操作');
    await click(page, 'top-pause');
    await measureZoom('暂停');
    await click(page, 'pause-continue');
    await click(page, 'card-gentle');
    await click(page, 'target-step1');
    await click(page, 'card-dry');
    await click(page, 'target-step2');
    await click(page, 'card-moist');
    await click(page, 'target-step3');
    await click(page, 'confirm-action');
    await measureZoom('S1解释');
    await page.screenshot({ path: path.join(SHOTS, 'R6-320-zoom200-explain.png'), fullPage: true });
    eq(info.pageErrors, [], 'R6 缩放页面异常');
    return { screensChecked: labels, horizontalOverflow: 0, textScale: '200% (root 32px)' };
  } finally {
    await context.close();
  }
}

async function scenarioR6Motion() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await fresh(page);
    let st = await state(page);
    eq(st.reducedMotion, true, '系统减少动态效果应生效');
    eq(await page.evaluate(() => document.documentElement.dataset.reducedMotion), 'true', '根节点减少动态属性');
    const td = await page.getByTestId('home-start').evaluate((el) => getComputedStyle(el).transitionDuration);
    check(td === '0s' || td === '0s, 0s', `减少动态下按钮过渡应关闭，实际 ${td}`);
    await click(page, 'home-settings');
    await page.waitForSelector('[data-testid="overlay-settings"]');
    check((await page.getByTestId('motion-note').innerText()).includes('跟随系统（当前：开启）'), '减少动态默认跟随系统说明');
    await page.getByTestId('setting-reducedMotion').uncheck({ force: true });
    await page.waitForTimeout(40);
    eq(await page.evaluate(() => document.documentElement.dataset.reducedMotion), 'false', '手动关闭减少动态');
    await click(page, 'settings-reset');
    await page.waitForTimeout(40);
    eq(await page.evaluate(() => document.documentElement.dataset.reducedMotion), 'true', '恢复默认应重新跟随系统');
    st = await state(page);
    eq(st.settings.reducedMotion, null, '恢复默认后 reducedMotion 为跟随系统');
    await page.reload({ waitUntil: 'networkidle' });
    eq(await page.evaluate(() => document.documentElement.dataset.reducedMotion), 'true', '刷新后仍跟随系统');
    eq(info.pageErrors, [], 'R6 减少动态页面异常');
    return { systemReduce: true, override: true, resetFollowsDevice: true };
  } finally {
    await context.close();
  }
}

async function scenarioR6Orientation() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await startRun(page, { freshFirst: true, mute: true });
    await click(page, 'obs-list-S1.o1');
    await page.setViewportSize({ width: 568, height: 320 });
    await page.waitForTimeout(60);
    await measureLayout(page, '横屏 568x320');
    eq((await state(page)).run.observed.S1, ['S1.o1'], '旋转后观察状态保留');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(60);
    await measureLayout(page, '旋转回 320x568');
    eq((await state(page)).run.observed.S1, ['S1.o1'], '旋转回后观察状态保留');
    eq(info.pageErrors, [], 'R6 旋转页面异常');
    return { orientationStateKept: true };
  } finally {
    await context.close();
  }
}

async function scenarioR7Resources() {
  // 阻止场景背景 B01，先验证故障下主线可继续，再解除后重试恢复
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    const pattern = '**/assets/art/bathroom-morning.webp**';
    await page.route(pattern, (route) => route.abort());
    await fresh(page);
    await startRun(page, { freshFirst: false, mute: true });
    await page.waitForSelector('[data-testid="asset-error-B01"]');
    const errText = await page.getByTestId('asset-error-B01').innerText();
    check(errText.includes(T('UI.assetError').text), '图片错误标题文案缺失');
    check(errText.includes(T('UI.assetError').body), '图片错误说明缺失');
    check(errText.includes(source.scenes[0].observations[0].text.slice(0, 8)) || errText.includes('清晨，窗边洗漱台'), '图片错误未显示可读替代文本');
    check(await page.getByTestId('retry-asset-B01').isVisible(), '图片错误缺少重试');
    await shot(page, 'R7-01-image-error');
    // 故障下仍可完整读完 S1（使用文字线索列表）
    await click(page, 'obs-list-S1.o1');
    await click(page, 'obs-list-S1.o2');
    await click(page, 'decide-cta');
    check((await page.getByTestId('decision-question').innerText()).length > 0, '图片故障下决策页不可用');
    // 决策来源面板也应在故障下可用
    await click(page, 'choice-S1.B');
    await click(page, 'confirm-choice');
    await click(page, 'feedback-continue');
    await doAction(page, 'S1');
    await click(page, 'confirm-action');
    await page.waitForSelector('[data-testid="completion-feedback"]');
    await click(page, 'explain-continue');
    await click(page, 'scene-complete-next');
    // 进入 S2，B01 仍故障；先重试（仍阻断），再解除后重试恢复
    await page.waitForSelector('[data-testid="asset-error-B01"]');
    await click(page, 'retry-asset-B01');
    await page.waitForSelector('[data-testid="asset-error-B01"]');
    await page.unroute(pattern);
    await click(page, 'retry-asset-B01');
    await page.waitForSelector('img[data-asset-id="B01"]');
    const img = await checkSceneArtLoaded(page, 'B01', '故障恢复');
    check(img.naturalWidth === 1536, '恢复后的 B01 宽度异常');
    check(await page.getByTestId('hotspot-S2.o1').isVisible(), '恢复后热点应出现');
    eq(info.pageErrors, [], 'R7 资源故障页面异常');

    // 封面故障 + 重试
    const c2 = await makePage({ viewport: { width: 390, height: 844 } });
    try {
      await c2.page.route('**/assets/art/cover.webp**', (r) => r.abort());
      await c2.page.goto(BASE, { waitUntil: 'networkidle' });
      await c2.page.evaluate(() => localStorage.clear());
      await c2.page.reload({ waitUntil: 'networkidle' });
      await c2.page.waitForSelector('[data-testid="asset-error-COVER"]');
      check(await c2.page.getByTestId('home-start').isVisible(), '封面故障时首页应仍可操作');
      await c2.page.unroute('**/assets/art/cover.webp**');
      await click(c2.page, 'retry-asset-COVER');
      await c2.page.waitForSelector('img[data-asset-id="COVER"]');
      await checkSceneArtLoaded(c2.page, 'COVER', '封面恢复');
      eq(c2.info.pageErrors, [], 'R7 封面故障页面异常');
    } finally { await c2.context.close(); }

    // 头像故障 + 重试
    const c3 = await makePage({ viewport: { width: 390, height: 844 } });
    try {
      await c3.page.route('**/assets/art/avatar-lin.webp**', (r) => r.abort());
      await c3.page.goto(BASE, { waitUntil: 'networkidle' });
      await c3.page.evaluate(() => localStorage.clear());
      await c3.page.reload({ waitUntil: 'networkidle' });
      await click(c3.page, 'home-start');
      await c3.page.waitForSelector('[data-action="retry-asset"][data-asset-id="P01_avatar"]');
      const dlg = await c3.page.getByTestId('opening-screen').innerText();
      check(dlg.includes(source.opening.dialogues[0].text), '头像故障时开场对白仍应可读');
      await c3.page.unroute('**/assets/art/avatar-lin.webp**');
      await c3.page.locator('[data-action="retry-asset"][data-asset-id="P01_avatar"]').click();
      await c3.page.waitForSelector('img[data-asset-id="P01_avatar"]');
      await checkSceneArtLoaded(c3.page, 'P01_avatar', '头像恢复');
    } finally { await c3.context.close(); }
    return { imageFailureContinue: true, retryRecovered: 'B01/COVER/P01_avatar', altTextVisible: true };
  } finally {
    await context.close();
  }
}

async function scenarioR7Audio() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    check((await page.getByTestId('home-audio-status').innerText()).includes('音乐/音效暂未接入'), '首页未明确显示音频未接入');
    await click(page, 'home-settings');
    await page.waitForSelector('[data-testid="overlay-settings"]');
    check((await page.getByTestId('audio-settings-status').innerText()).includes(T('UI.settings').text === '声音与显示' ? '音乐与音效暂未接入' : '音乐与音效暂未接入'), '设置缺音频未接入说明');
    // 设置交互仍可用且不假装播放
    await page.getByTestId('setting-musicVolume').fill('70');
    await page.getByTestId('setting-sfxVolume').fill('35');
    await click(page, 'settings-audio-toggle');
    await page.waitForTimeout(60);
    let st = await state(page);
    eq(st.settings.audioEnabled, true, '声音开关设置');
    eq(st.settings.musicVolume, 0.7, '音乐音量设置');
    eq(st.settings.sfxVolume, 0.35, '音效音量设置');
    eq(st.audio.enabled, true, '音频管理器 enabled');
    eq(st.audio.unlocked, true, '首次手势后音频管理器解锁');
    eq(st.audio.assetsAvailable, false, '无音频资源时资产不可用');
    eq(st.audio.bgmPlaying, false, '不得假装播放 BGM');
    eq(st.audio.lastPlayedSfx, null, '不得假装播放音效');
    eq(st.audio.status, 'pending', '音频状态应为 pending');
    await click(page, 'settings-close');
    await page.getByTestId('home-start').click();
    await page.waitForSelector('[data-testid="opening-screen"]');
    // 此时 audioEnabled=true，首次声音提示不出现；若未点开启则出现
    await page.waitForTimeout(40);
    const promptCount = await page.getByTestId('audio-prompt').count();
    eq(promptCount, 0, '已开启声音时不应再显示首次提示');
    for (let i = 0; i < 4; i += 1) await click(page, 'opening-next');
    await page.waitForSelector('[data-testid="scene-title"]');
    check((await page.getByTestId('audio-status-strip').innerText()).includes('音乐/音效暂未接入'), '游戏内音频状态条缺失');
    // 后台暂停逻辑（无音频时不崩、状态可查，不推进剧情）
    const before = await state(page);
    await page.evaluate(() => window.__gameDebug.simulateVisibility(true));
    eq((await state(page)).audio.pausedByBackground, true, '后台暂停标记');
    eq((await state(page)).sceneId, before.sceneId, '后台不推进场景');
    await page.evaluate(() => window.__gameDebug.simulateVisibility(false));
    eq((await state(page)).audio.pausedByBackground, false, '回前台恢复标记');
    eq((await state(page)).audio.bgmPlaying, false, '回前台仍无音频资源不应播放');
    // 无音频文件请求
    check(!info.requests.some((u) => /\/assets\/audio\//.test(u)), '音频跳过时不应请求音频');
    eq(info.pageErrors, [], 'R7 音频页面异常');
    // 模拟静音且未启用音频的新用户路径：提示出现，选保持静音可继续
    const c2 = await makePage({ viewport: { width: 390, height: 844 } });
    try {
      await fresh(c2.page);
      await click(c2.page, 'home-start');
      check(await c2.page.getByTestId('audio-prompt').isVisible(), '首次声音提示应展示一次');
      const promptText = await c2.page.getByTestId('audio-prompt').innerText();
      check(promptText.includes(T('UI.audio').body) && promptText.includes('音乐/音效暂未接入'), '声音提示文案/未接入说明缺失');
      await click(c2.page, 'audio-keep-muted');
      check((await c2.page.getByTestId('audio-prompt').count()) === 0, '保持静音后提示应消失');
      for (let i = 0; i < 4; i += 1) await click(c2.page, 'opening-next');
      check((await state(c2.page)).phase === 'OBSERVE', '保持静音不应阻塞进入第一幕');
      eq((await state(c2.page)).audio.enabled, false, '保持静音后 enabled=false');
      eq((await state(c2.page)).audio.bgmPlaying, false, '保持静音下无播放');
    } finally { await c2.context.close(); }
    return { pendingMessage: true, settingsPersist: true, gestureUnlock: true, backgroundPause: true, silentPath: true, audioRequests: 0 };
  } finally {
    await context.close();
  }
}

async function scenarioR7StorageDisabled() {
  const boom = () => {
    const fail = function fail() { throw new DOMException('storage disabled by test', 'SecurityError'); };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
    Storage.prototype.removeItem = fail;
  };
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 }, initScript: boom });
  try {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="home-screen"]');
    let st = await state(page);
    eq(st.storageAvailable, false, '存储禁用应被检测');
    check(st.notice.includes(T('UI.storageUnavailable').text), '存储禁用通知缺失');
    await shot(page, 'R7-storage-disabled-notice', false);
    await click(page, 'notice-dismiss');
    check((await state(page)).notice === null, '通知应可关闭');
    await startRun(page, { freshFirst: false, mute: true });
    for (const sid of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) {
      await playScene(page, sid);
      check((await state(page)).notice === null, `存储禁用通知不得重复出现（${sid}）`);
    }
    await playTransfer(page, { firstCorrect: [true, true, true] });
    await finishEnding(page);
    st = await state(page);
    eq(st.stats.stamps, 6, '存储禁用内存通关印章');
    eq(st.stats.knowledge, 6, '存储禁用内存通关知识');
    eq(st.stats.total, 9, '存储禁用内存通关总和');
    eq(st.phase, 'SUMMARY', '存储禁用应可本次会话通关');
    check(st.memoryOnly === true, '应标记内存模式');
    eq(info.pageErrors, [], '存储禁用页面异常');
    const realErrors = info.consoleErrors.filter((x) => !/Failed to load resource/.test(x));
    eq(realErrors, [], '存储禁用控制台错误');
    return { memoryComplete: true, noticeOnce: true, stats: st.stats };
  } finally {
    await context.close();
  }
}

async function scenarioR7IdempotencyTouch() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    await fresh(page);
    await tap(page, 'home-start');
    if (await page.getByTestId('audio-keep-muted').isVisible().catch(() => false)) await tap(page, 'audio-keep-muted');
    for (let i = 0; i < 4; i += 1) await tap(page, 'opening-next');
    await tap(page, 'obs-list-S1.o1');
    await tap(page, 'obs-list-S1.o2');
    await tap(page, 'decide-cta');
    await tap(page, 'choice-S1.B');
    await tap(page, 'confirm-choice');
    await tap(page, 'feedback-continue');
    for (const [c, t] of [['gentle', 'step1'], ['dry', 'step2'], ['moist', 'step3']]) {
      await tap(page, `card-${c}`);
      await tap(page, `target-${t}`);
    }
    await tap(page, 'confirm-action');
    const loc = page.getByTestId('explain-continue');
    await loc.scrollIntoViewIfNeeded();
    await page.waitForTimeout(210);
    const box = await loc.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(10);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(160);
    const st = await state(page);
    eq(st.phase, 'SCENE_COMPLETE', '触摸双击继续不应跨到下一幕');
    eq(st.sceneId, 'S1', '触摸双击继续场景不变');
    eq(st.stats.stamps, 1, '触摸双击只发一次奖励');
    eq(st.completedScenes, ['S1'], '触摸双击只完成一幕');
    eq(info.pageErrors, [], 'R7 触摸幂等页面异常');
    return { touchDoubleTapGuarded: true, stampsAfterDoubleTap: 1, phase: st.phase };
  } finally {
    await context.close();
  }
}

async function scenarioR7Offline() {
  const { context, page, info } = await makePage({ viewport: { width: 390, height: 844 } });
  try {
    await fresh(page);
    await context.setOffline(true);
    await click(page, 'home-knowledge');
    await page.waitForSelector('[data-testid="overlay-knowledge"]');
    await click(page, 'knowledge-card-K4');
    const d = await page.getByTestId('knowledge-detail-K4').innerText();
    check(d.includes(source.knowledgeCards[3].body) && d.includes(source.knowledgeCards[3].boundary), '离线本地知识卡正文/边界不可读');
    await click(page, 'knowledge-source');
    await page.waitForSelector('[data-testid="overlay-sources"]');
    check((await page.locator('.offline-note').count()) > 0, '离线时来源面板缺少说明');
    check((await page.locator('.offline-note').first().innerText()).includes(T('UI.offlineSource').text), '离线说明文案不符');
    const href = await page.getByTestId('source-link-M05').getAttribute('href');
    check(/^https:\/\//.test(href), '离线时来源 URL 文本仍应存在');
    await shot(page, 'R7-offline-sources', false);
    await context.setOffline(false);
    eq(info.pageErrors, [], 'R7 离线页面异常');
    return { localKnowledgeReadable: true, offlineNoteShown: true, sourceUrlKept: true };
  } finally {
    await context.close();
  }
}

async function scenarioR8Assets() {
  const validation = validateAll({ silent: true });
  check(validation.ok, `静态素材/内容校验失败: ${validation.errors.join('; ')}`);
  const buildInfo = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist/build-info.json'), 'utf8'));
  eq(buildInfo.artCount, 9, '构建美术数量');
  eq(buildInfo.artBytes, 2723528, '构建美术字节');
  eq(buildInfo.audioAvailableCount, 0, '构建音频数量应为 0（用户跳过）');
  eq(buildInfo.audioSkippedByUser, true, '构建音频应标记 skippedByUser');
  eq(buildInfo.audioStatus, 'pending-user-skipped', '构建音频状态');
  eq(buildInfo.audioExpectedIds.length, 8, '构建保留 8 个音频稳定 ID');
  check(!fs.existsSync(path.join(ROOT, 'public/assets/audio')) || fs.readdirSync(path.join(ROOT, 'public/assets/audio')).length === 0, '不应存在伪造音频文件');
  check(!fs.existsSync(path.join(ROOT, 'docs/audio')), '本角色不应生成 docs/audio');
  const artFiles = fs.readdirSync(path.join(ROOT, 'dist/assets/art')).sort();
  eq(artFiles.length, 9, 'dist 美术文件数量');
  check(artFiles.every((f) => f.endsWith('.webp')), 'dist 仅应含 WebP 发布图');
  check(!fs.existsSync(path.join(ROOT, 'dist/assets/art/archive')), 'dist 不应含归档');
  const contentSha = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'docs/design/content.json'))).digest('hex');
  eq(contentSha, 'c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f', 'content.json 未被改动');
  // 图谱/来源映射静态核对
  eq(source.knowledgeCards.length, 6, '知识卡数');
  eq(source.medicalClaims.length, 15, '主张数');
  eq(source.sources.length, 13, '来源数');
  eq(source.diagrams.length, 6, '图解数');
  for (const d of source.diagrams) eq(d.label, '原理示意，非检测结果', `${d.id} 示意标签`);
  return {
    validation: '0 errors',
    artCount: buildInfo.artCount,
    artBytes: buildInfo.artBytes,
    audioStatus: buildInfo.audioStatus,
    audioAvailableCount: 0,
    dist: artFiles,
    contentSha,
    manual: '画面美感/医学逐条人工复核与 Lead 亲自跑通见 docs/delivery 说明；音乐按用户要求未接入，不宣称音频完成',
  };
}

const SCENARIOS = [
  ['R1', '主线全合适路线与完整结局', scenarioR1],
  ['R2', '全部误区、纠错、辅助与低首选记录', scenarioR2],
  ['R3', '评语边界 4/5/7/8 与混合路线', scenarioR3],
  ['R4', '存档、覆盖层、刷新恢复、重玩与结局恢复', scenarioR4],
  ['R4-badsave', '坏档/坏版本/备份恢复', scenarioR4BadSave],
  ['R5', '练习隔离、刷新恢复、退出与知识回看', scenarioR5],
  ['R6-layout', '320px/360/390/1440 布局、触区与字号', scenarioR6Layout],
  ['R6-keyboard', '仅键盘 Tab/Enter 通关', scenarioR6Keyboard],
  ['R6-zoom', '200% 文本缩放可读可滚动', scenarioR6Zoom],
  ['R6-motion', '减少动态效果与设置默认', scenarioR6Motion],
  ['R6-orientation', '横竖屏切换不丢状态', scenarioR6Orientation],
  ['R7-resources', '图片/封面/头像故障、重试与文字线索', scenarioR7Resources],
  ['R7-audio', '音频未接入降级、设置、手势解锁与后台暂停', scenarioR7Audio],
  ['R7-storage', '禁用 localStorage 通知一次并通关', scenarioR7StorageDisabled],
  ['R7-touch', '触摸双击/重复点按幂等', scenarioR7IdempotencyTouch],
  ['R7-offline', '离线本地知识可读与来源说明', scenarioR7Offline],
  ['R8-assets', '素材/内容/构建完整性（音频跳过如实记录）', scenarioR8Assets],
];

async function main() {
  const selected = only.length ? SCENARIOS.filter(([id]) => only.includes(id)) : SCENARIOS;
  fs.mkdirSync(EVIDENCE, { recursive: true });
  await startServer();
  try {
    const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/playwright-core/package.json'), 'utf8'));
    pwVersion = version;
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    browserVersion = await browser.version();
    note(`环境：Chrome ${browserVersion} · playwright-core ${pwVersion} · Node ${process.version} · 服务器 ${BASE}`);
    for (const [id, name, fn] of selected) {
      const started = Date.now();
      try {
        const details = await fn();
        recordResult(id, name, 'PASS', details, null);
        results[results.length - 1].durationMs = Date.now() - started;
      } catch (err) {
        recordResult(id, name, 'FAIL', null, err);
        results[results.length - 1].durationMs = Date.now() - started;
      }
    }
    const pass = results.filter((r) => r.status === 'PASS').length;
    const fail = results.filter((r) => r.status === 'FAIL').length;
    const report = {
      createdAt: new Date().toISOString(),
      environment: { chrome: browserVersion, playwrightCore: pwVersion, node: process.version, baseUrl: BASE, headless: true },
      evidenceDir: EVIDENCE,
      summary: { total: results.length, passed: pass, failed: fail },
      results,
      notes: [
        '音乐/音效暂未接入（用户要求先跳过）：2 BGM + 6 音效不存在；未伪造、未程序合成；运行时安静降级为无声，界面明确提示；音频管理器保留 8 个稳定 ID 与未来接入位。',
        '真实图片 9 项来自 v2 吉卜力手绘动画版；D01—D06、图标与印章为自制矢量 UI。',
        '人工视觉/听觉/触摸手感与 Lead 亲自验收仍需按 docs/delivery 文档执行；音乐未接入，不宣称音频完成。',
      ],
    };
    fs.writeFileSync(path.join(EVIDENCE, 'e2e-report.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(EVIDENCE, 'e2e-console.log'), browserLog.join('\n') + '\n');
    fs.writeFileSync(path.join(EVIDENCE, 'summary.json'), JSON.stringify(report.summary, null, 2) + '\n');
    note(`\n结果：${pass} 通过 / ${fail} 失败 / 共 ${results.length}`);
    process.exitCode = fail ? 1 : 0;
  } finally {
    if (browser) await browser.close();
    stopServer();
  }
}

main().catch((err) => {
  console.error(err);
  stopServer();
  process.exit(1);
});
