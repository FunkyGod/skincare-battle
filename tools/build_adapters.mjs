// 构建 TapTap Play / TapTap 开发者平台 H5 包（不改 dist/ 与 deliverables/）
// 用法：node tools/build_adapters.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'publish');
const DIST = path.join(ROOT, 'dist');

function write(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const f = path.join(from, name), t = path.join(to, name);
    if (fs.statSync(f).isDirectory()) copyDir(f, t);
    else fs.copyFileSync(f, t);
  }
}

// ---------- 极简 ZIP ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  const chunks = [], central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const content = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const compressed = zlib.deflateRawSync(content, { level: 9 });
    const crc = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, compressed);
    central.push({ nameBuf, crc, csize: compressed.length, usize: content.length, offset });
    offset += 30 + nameBuf.length + compressed.length;
  }
  const centralChunks = [];
  let centralSize = 0;
  for (const e of central) {
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x031e, 4); c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(0, 12); c.writeUInt16LE(0, 14);
    c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.csize, 20); c.writeUInt32LE(e.usize, 24);
    c.writeUInt16LE(e.nameBuf.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32);
    c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36); c.writeUInt32LE(0, 38); c.writeUInt32LE(e.offset, 42);
    centralChunks.push(c, e.nameBuf); centralSize += 46 + e.nameBuf.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, ...centralChunks, end]);
}
function zipDir(dir, prefix = '') {
  const entries = [];
  const walk = (d, rel) => {
    for (const name of fs.readdirSync(d).sort()) {
      const f = path.join(d, name);
      const r = rel ? `${rel}/${name}` : name;
      if (fs.statSync(f).isDirectory()) walk(f, r);
      else entries.push({ name: `${prefix}${r}`, data: fs.readFileSync(f) });
    }
  };
  walk(dir, '');
  return makeZip(entries);
}

// ============================================================
// 1) TapTap Play 社区版适配包
// ============================================================
const PLAY = path.join(PUB, 'taptap-play');
fs.rmSync(PLAY, { recursive: true, force: true });
fs.mkdirSync(PLAY, { recursive: true });
copyDir(DIST, PLAY);
fs.rmSync(path.join(PLAY, 'README.txt'), { force: true });
fs.rmSync(path.join(PLAY, 'build-info.json'), { force: true });

const TAP_BRIDGE = `/*
 * TapTap Play host bridge for 《护肤大作战》
 * classic script; postMessage only (__h host -> __g game); feedStore localStorage shim;
 * safe area CSS vars --tap-t/b/r/l; ready + state heartbeat.
 */
(function () {
  'use strict';
  var IN_FEED = window.parent !== window;
  var host = { inFeed: IN_FEED, mode: 'human', running: !IN_FEED, muted: false, safe: { top: 0, bottom: 0, right: 0, left: 0 }, ready: false };
  window.__TAP_PLAY__ = host;
  function send(type, payload) {
    if (!IN_FEED) return;
    try {
      var msg = { __g: 1, type: type };
      if (payload) for (var k in payload) if (Object.prototype.hasOwnProperty.call(payload, k)) msg[k] = payload[k];
      parent.postMessage(msg, '*');
    } catch (e) { /* ignore */ }
  }
  var feedStore = {};
  if (IN_FEED) {
    try { feedStore = (JSON.parse(window.name || '{}').feedStore) || {}; } catch (e) { feedStore = {}; }
    var shim = {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(feedStore, key) ? feedStore[key] : null; },
      setItem: function (key, val) { feedStore[key] = String(val); send('store', { data: feedStore }); },
      removeItem: function (key) { delete feedStore[key]; send('store', { data: feedStore }); },
      clear: function () { feedStore = {}; send('store', { data: feedStore }); },
      key: function (i) { var keys = Object.keys(feedStore); return i >= 0 && i < keys.length ? keys[i] : null; }
    };
    try { Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return shim; } }); }
    catch (e) { try { window.localStorage = shim; } catch (e2) { /* ignore */ } }
  }
  function applySafe(s) {
    s = s || {};
    host.safe = { top: Number(s.top) || 0, bottom: Number(s.bottom) || 0, right: Number(s.right) || 0, left: Number(s.left) || 0 };
    var st = document.documentElement.style;
    st.setProperty('--tap-t', host.safe.top + 'px');
    st.setProperty('--tap-b', host.safe.bottom + 'px');
    st.setProperty('--tap-r', host.safe.right + 'px');
    st.setProperty('--tap-l', host.safe.left + 'px');
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  window.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || m.__h !== 1 || (IN_FEED && e.source !== window.parent)) return;
    if (m.type === 'init') { if (m.safe) applySafe(m.safe); host.mode = m.mode || 'human'; host.muted = !!m.muted; }
    else if (m.type === 'run') host.running = !!m.on;
    else if (m.type === 'mode') host.mode = m.mode || 'human';
    else if (m.type === 'safe') applySafe(m.safe || {});
    else if (m.type === 'mute') host.muted = !!m.muted;
  });
  var readyTries = 0;
  function markReady() {
    if (host.ready) return;
    var booted = Boolean(window.__gameDebug) || Boolean(document.querySelector('[data-testid="home-screen"]'));
    if (!booted && readyTries++ < 150) { setTimeout(markReady, 80); return; }
    host.ready = true;
    send('ready', { state: 'start' });
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(markReady, 0);
  else window.addEventListener('DOMContentLoaded', markReady);
  setInterval(function () {
    if (!IN_FEED || !host.ready || !host.running) return;
    var state = 'start';
    try {
      if (window.__gameDebug && window.__gameDebug.getState) {
        var s = window.__gameDebug.getState();
        if (s && s.view === 'game') state = 'playing';
      }
    } catch (e) { /* ignore */ }
    send('state', { state: state });
  }, 1000);
})();
`;
write(path.join(PLAY, 'tap-host-bridge.js'), TAP_BRIDGE);

// 改写 index.html：注入桥接脚本 + 安全区样式
let html = fs.readFileSync(path.join(PLAY, 'index.html'), 'utf8');
const SAFE_CSS = `
  <style id="tap-safe-area">
    :root { --tap-t: 0px; --tap-b: 0px; --tap-r: 0px; --tap-l: 0px; }
    .topbar { padding-top: calc(var(--tap-t) + 6px); }
    .screen-body { padding-bottom: calc(28px + var(--tap-b)); }
    .overlay-panel { padding-top: calc(var(--tap-t) + 10px); padding-bottom: calc(var(--tap-b) + 24px); }
    .home-inner { padding-top: calc(var(--tap-t) + 6.2vh); padding-bottom: calc(var(--tap-b) + 14px); }
  </style>
  <script src="./tap-host-bridge.js"></script>
`;
html = html.replace('</head>', SAFE_CSS + '</head>');
write(path.join(PLAY, 'index.html'), html);


// TapTap Play 开放作品禁止外链/跳转：将来源外链改为本地纯文本核对信息（不改变医学主张与边界文案）
{
  const appPath = path.join(PLAY, 'js/app.js');
  let app = fs.readFileSync(appPath, 'utf8');
  app = app.replace(
    /<a class="source-link" href="\$\{esc\(s\.url\)\}" target="_blank" rel="noopener noreferrer" data-testid="source-link-\$\{s\.id\}">\$\{iconSvg\('source', 16\)\}<span>\$\{esc\(T\('UI\.sourceExternal'\)\.text\)\}<\/span><\/a>/,
    '<span class="source-link source-link-plain" data-testid="source-link-${s.id}">${iconSvg(\'source\', 16)}<span>${esc(T(\'UI.sourceExternal\').text)}</span></span>'
  );
  app = app.replace('来源用于核对允许结论与边界；外部原文需要网络，本地知识卡可离线阅读。', '来源用于核对允许结论与边界；本地知识卡可离线阅读。');
  write(appPath, app);

  const contentPath = path.join(PLAY, 'data/content.json');
  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  if (content.systemText && content.systemText['UI.sourceExternal']) content.systemText['UI.sourceExternal'].text = '来源核对信息（仅本地展示）';
  write(contentPath, JSON.stringify(content));

  const uiPath = path.join(PLAY, 'data/ui-extra.json');
  const ui = JSON.parse(fs.readFileSync(uiPath, 'utf8'));
  if (ui.strings) ui.strings.sourceList = '来源（机构与核对信息）';
  write(uiPath, JSON.stringify(ui));
}

fs.copyFileSync(path.join(PUB, 'materials', 'cover-600x800.webp'), path.join(PLAY, 'cover.webp'));

const gameJson = {
  title: '护肤大作战',
  slug: 'hufu-dazuo-zhan',
  desc: '竖屏护肤科普互动游戏：看线索、选方案、理步骤、读边界。无声无广告无内购。',
  category: 'casual',
  tags: ['科普', '休闲', '互动图文', '护肤'],
  howto: [
    '在六幕生活场景里点选至少两条线索，再决定今天怎么做',
    '按提示整理护理步骤、方向、分类或时间线',
    '读完知识卡与依据边界，完成三题迁移挑战',
    '可随时打开知识手册与来源；所有进度仅保存在本机',
  ],
  hint: '看线索 · 选方案 · 理步骤 · 读边界',
  inputs: ['tap', 'mouse', 'keyboard'],
  platforms: ['mobile', 'desktop'],
  orientation: 'portrait',
  cover: 'cover.webp',
  poster: '#102D40',
  mark: '💧',
  ai: false,
  devModel: 'undisclosed',
};
write(path.join(PLAY, 'game.json'), JSON.stringify(gameJson, null, 2) + '\n');

// 多语言占位（中/英；其余沿用中文标题与英文说明）
const locales = {
  'zh-CN': { title: '护肤大作战', desc: '竖屏护肤科普互动游戏：看线索、选方案、理步骤、读边界。无声无广告无内购。' },
  'zh-TW': { title: '護膚大作戰', desc: '直屏護膚科普互動遊戲：看線索、選方案、理步驟、讀邊界。無聲無廣告無內購。' },
  en: { title: 'Skincare Quest', desc: 'A portrait skincare literacy mini game: spot clues, choose a plan, sort steps and read evidence boundaries. Silent, no ads.' },
  ja: { title: 'スキンケア大作戦', desc: '縦画面のスキンケア教養ミニゲーム。手がかりを探し、ケアを整理し、根拠と境界を読む。無音・広告なし。' },
  ko: { title: '스킨케어 대작전', desc: '세로형 피부 관리 상식 미니 게임. 단서를 찾고 계획을 세우며 근거와 한계를 읽습니다. 무음, 광고 없음.' },
  es: { title: 'Batalla del Cuidado Facial', desc: 'Minijuego vertical de educación sobre cuidado de la piel: observa pistas, ordena pasos y lee límites. Sin sonido ni anuncios.' },
  fr: { title: 'Bataille du Soin de la Peau', desc: 'Mini-jeu vertical de sensibilisation aux soins de la peau : repérez les indices, organisez les étapes et lisez les limites. Sans son ni publicité.' },
  de: { title: 'Hautpflege-Schlacht', desc: 'Vertikales Mini-Spiel zur Hautpflege-Bildung: Hinweise finden, Schritte ordnen und Grenzen lesen. Ohne Ton und Werbung.' },
  'pt-BR': { title: 'Batalha do Cuidado Facial', desc: 'Minijogo vertical de educação em cuidados com a pele: observe pistas, organize etapas e leia limites. Sem som e sem anúncios.' },
  ru: { title: 'Битва за уход за кожей', desc: 'Вертикальная образовательная мини-игра об уходе за кожей: найдите подсказки, составьте план и изучите границы. Без звука и рекламы.' },
  id: { title: 'Pertempuran Perawatan Kulit', desc: 'Mini game vertikal edukasi perawatan kulit: temukan petunjuk, susun langkah, dan baca batasan. Tanpa suara dan iklan.' },
  th: { title: 'ศึกดูแลผิว', desc: 'มินิเกมแนวตั้งให้ความรู้เรื่องการดูแลผิว: สังเกตเบาะแส จัดลำดับขั้นตอน และอ่านขอบเขตหลักฐาน ไม่มีเสียงและโฆษณา' },
  vi: { title: 'Đại Chiến Chăm Sóc Da', desc: 'Mini game dọc giáo dục chăm sóc da: tìm manh mối, sắp xếp các bước và đọc giới hạn bằng chứng. Không âm thanh, không quảng cáo.' },
  ar: { title: 'معركة العناية بالبشرة', desc: 'لعبة مصغرة عمودية للتوعية بالعناية بالبشرة: لاحظ القرائن، رتب الخطوات واقرأ حدود الأدلة. بلا صوت أو إعلانات.' },
};
for (const [loc, v] of Object.entries(locales)) {
  write(path.join(PLAY, 'locales', `${loc}.json`), JSON.stringify({
    _meta: { title: v.title, desc: v.desc, howto: gameJson.howto, hint: gameJson.hint, tags: gameJson.tags },
    ui: {},
  }, null, 2) + '\n');
}
console.log('[taptap-play] built ->', PLAY);

// ============================================================
// 2) TapTap 开发者平台 H5 包：根目录唯一文件夹 skincare-battle/index.html
// ============================================================
const PLAT = path.join(PUB, 'taptap-platform');
fs.rmSync(PLAT, { recursive: true, force: true });
fs.mkdirSync(PLAT, { recursive: true });
const stage = path.join(PLAT, 'stage', 'skincare-battle');
copyDir(DIST, stage);
fs.rmSync(path.join(stage, 'README.txt'), { force: true });

// 仅 TapTap 开发者平台 H5 包：注入玩家主动点击的可选激励视频入口（每日额外科普小卡）。
// 不修改主版本 src/dist，也不影响 TapTap Play / 小红书 / 抖音等其它平台包。
// 官方依据：taptap-cli development docs ads / rewarded-video-ad / RewardedVideoAd
// 与 `development template ad-manager`（H5 激励视频，单例，仅 onClose.isEnded===true 发奖）。
const REWARDED_AD_JS = `/*
 * 《护肤大作战》TapTap 开发者平台 H5 · 可选激励视频入口
 * 仅在玩家主动点击时拉取/展示广告；完整观看（onClose res.isEnded === true）才发放当日额外科普小卡。
 * 取消、加载/展示失败、无 SDK 一律友好降级，不阻断科普主线，不自动弹广告。
 */
(function () {
  'use strict';
  var AD_SPACE_ID = '1065042';
  var STORE_KEY = 'skincare_battle_tap_ad_reward_v1';
  var contentPromise = null;
  var rewarded = null;
  var showing = false;
  var pending = null;

  function todayKey() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function readClaim() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (v && v.date === todayKey() && typeof v.cardId === 'string') return v;
    } catch (e) { /* ignore */ }
    return null;
  }

  function writeClaim(cardId) {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify({ date: todayKey(), cardId: cardId })); } catch (e) { /* ignore */ }
  }

  function loadContent() {
    if (!contentPromise) {
      contentPromise = fetch('./data/content.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function () { contentPromise = null; return null; });
    }
    return contentPromise;
  }

  function pickCard(content) {
    var cards = (content && Array.isArray(content.knowledgeCards)) ? content.knowledgeCards : [];
    if (!cards.length) return null;
    var seed = 0;
    var key = todayKey();
    for (var i = 0; i < key.length; i += 1) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
    return cards[seed % cards.length];
  }

  function hasSdk() {
    return typeof window.tap !== 'undefined' && window.tap && typeof window.tap.createRewardedVideoAd === 'function';
  }

  function ensureAd() {
    if (rewarded) return rewarded;
    // 遵循官方模板：H5 激励视频单例；selected_space_id=1065042（竖屏）。
    rewarded = window.tap.createRewardedVideoAd({ adUnitId: AD_SPACE_ID, orientation: 'portrait' });
    if (typeof rewarded.onClose === 'function') {
      rewarded.onClose(function (res) {
        var cur = pending;
        pending = null;
        if (!cur) return;
        if (res && res.isEnded === true) cur.resolve(true);
        else cur.reject({ cancelled: true });
      });
    }
    if (typeof rewarded.onError === 'function') {
      rewarded.onError(function (err) {
        var cur = pending;
        pending = null;
        if (cur) cur.reject(err || { errCode: 'unknown' });
      });
    }
    return rewarded;
  }

  function playRewarded() {
    if (showing) return Promise.resolve(false);
    showing = true;
    var ad = ensureAd();
    var waitClose = new Promise(function (resolve, reject) {
      pending = { resolve: resolve, reject: reject };
    });
    return Promise.resolve()
      .then(function () { return ad.show(); })
      .catch(function () {
        return Promise.resolve().then(function () { return ad.load(); }).then(function () { return ad.show(); });
      })
      .then(function () { return waitClose; })
      .catch(function (err) {
        pending = null;
        throw err;
      })
      .finally(function () { showing = false; });
  }

  var style = document.createElement('style');
  style.id = 'tap-rewarded-ad-style';
  style.textContent = [
    '.tap-ad-entry{margin-top:10px;display:flex;flex-direction:column;gap:6px}',
    '.tap-ad-entry .tap-ad-btn{width:100%;font-size:.9375rem;padding:10px 12px}',
    '.tap-ad-note{margin:0;font-size:.8125rem;line-height:1.45;color:#3f321b;background:rgba(255,251,229,.9);border-radius:10px;padding:6px 10px}',
    '.tap-ad-entry.is-busy .tap-ad-btn{opacity:.65}',
    '.tap-ad-overlay{position:fixed;inset:0;z-index:9999;background:rgba(16,45,64,.72);display:flex;align-items:center;justify-content:center;padding:18px}',
    '.tap-ad-card{width:100%;max-width:400px;max-height:82vh;overflow:auto;background:#fffbe5;color:#203347;border-radius:18px;padding:18px 16px;box-shadow:0 18px 50px rgba(0,0,0,.3);font-family:inherit}',
    '.tap-ad-card h2{margin:0 0 4px;font-size:1.0625rem}',
    '.tap-ad-card .tap-ad-kicker{margin:0 0 12px;font-size:.8125rem;color:#5a6b7b}',
    '.tap-ad-card h3{margin:0 0 8px;font-size:1rem}',
    '.tap-ad-card p{margin:0 0 10px;font-size:.9375rem;line-height:1.6}',
    '.tap-ad-card .tap-ad-boundary{font-size:.875rem;color:#5a6b7b}',
    '.tap-ad-card .tap-ad-foot{font-size:.8125rem;color:#5a6b7b;margin-top:12px}',
    '.tap-ad-card .btn{width:100%;margin-top:8px}',
  ].join('');
  function mountStyle() { if (!document.getElementById('tap-rewarded-ad-style')) document.head.appendChild(style); }

  function getEntry() { return document.querySelector('[data-testid="tap-ad-entry"]'); }
  function setNote(text, kind) {
    var note = document.querySelector('[data-testid="tap-ad-note"]');
    if (!note) return;
    if (note.textContent !== text) note.textContent = text;
    if (note.dataset.kind !== (kind || 'info')) note.dataset.kind = kind || 'info';
  }
  function refreshEntry() {
    var btn = document.querySelector('[data-testid="tap-ad-button"]');
    if (!btn) return;
    var claim = readClaim();
    var label = claim ? '查看今日额外科普小卡（已领取）' : '看激励视频 · 领今日额外科普小卡';
    if (btn.textContent !== label) btn.textContent = label;
    setNote(claim ? '今日免费小卡已领取，无需再次观看广告；主线科普始终可正常游玩。' : '自愿观看 · 完整观看后发放今日额外科普小卡；不看也能玩完整主线。', 'info');
  }

  function ensureEntry() {
    var home = document.querySelector('[data-testid="home-screen"]');
    if (!home) return;
    var panel = home.querySelector('.home-panel');
    if (!panel) return;
    if (panel.querySelector('[data-testid="tap-ad-entry"]')) return;
    var entry = document.createElement('div');
    entry.className = 'tap-ad-entry';
    entry.dataset.testid = 'tap-ad-entry';
    entry.innerHTML = '<button type="button" class="btn btn-paper tap-ad-btn" data-testid="tap-ad-button">看激励视频 · 领今日额外科普小卡</button>' +
      '<p class="tap-ad-note" data-testid="tap-ad-note" role="status">自愿观看 · 完整观看后发放今日额外科普小卡；不看也能玩完整主线。</p>';
    var util = panel.querySelector('.home-util');
    if (util) util.insertAdjacentElement('afterend', entry); else panel.appendChild(entry);
    refreshEntry();
  }

  function closeOverlay() {
    var el = document.querySelector('[data-testid="tap-ad-reward"]');
    if (el) el.remove();
  }

  function showRewardCard(card) {
    closeOverlay();
    var wrap = document.createElement('div');
    wrap.className = 'tap-ad-overlay';
    wrap.dataset.testid = 'tap-ad-reward';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', '今日额外科普小卡');
    var body = document.createElement('div');
    var h2 = document.createElement('h2'); h2.textContent = '今日额外科普小卡';
    var kicker = document.createElement('p'); kicker.className = 'tap-ad-kicker'; kicker.textContent = '完整观看激励视频后发放 · 每日一张 · 不影响主线';
    body.appendChild(h2); body.appendChild(kicker);
    if (card) {
      var h3 = document.createElement('h3'); h3.textContent = card.title || '知识卡';
      var p = document.createElement('p'); p.textContent = card.body || '';
      var b = document.createElement('p'); b.className = 'tap-ad-boundary'; b.textContent = (card.boundary ? '边界：' + card.boundary : '');
      body.appendChild(h3); body.appendChild(p); if (card.boundary) body.appendChild(b);
    } else {
      var miss = document.createElement('p'); miss.textContent = '小卡内容暂时无法加载，主线科普不受影响；可稍后重新进入首页查看。';
      body.appendChild(miss);
    }
    var foot = document.createElement('p'); foot.className = 'tap-ad-foot'; foot.textContent = '内容来自游戏内已核对的知识卡，不改变医学结论与功效边界。';
    body.appendChild(foot);
    var cardEl = document.createElement('div'); cardEl.className = 'tap-ad-card'; cardEl.appendChild(body);
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-primary'; btn.dataset.testid = 'tap-ad-close'; btn.textContent = '回到首页';
    btn.addEventListener('click', closeOverlay);
    cardEl.appendChild(btn);
    wrap.appendChild(cardEl);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeOverlay(); });
    document.body.appendChild(wrap);
    btn.focus();
  }

  async function onClick() {
    var entry = getEntry();
    if (!entry || entry.classList.contains('is-busy')) return;
    var claim = readClaim();
    if (claim) {
      var content = await loadContent();
      var cards = (content && content.knowledgeCards) || [];
      var card = cards.find(function (c) { return c.id === claim.cardId; }) || pickCard(content);
      showRewardCard(card);
      return;
    }
    if (!hasSdk()) {
      setNote('当前环境暂不支持激励视频（未检测到 TapTap SDK）；本次不发奖，主线科普不受影响。', 'warn');
      return;
    }
    entry.classList.add('is-busy');
    var btn = entry.querySelector('[data-testid="tap-ad-button"]');
    if (btn) btn.disabled = true;
    setNote('正在加载激励视频广告…', 'info');
    try {
      var ended = await playRewarded();
      if (!ended) throw { cancelled: true };
      var content2 = await loadContent();
      var picked = pickCard(content2);
      if (picked) writeClaim(picked.id);
      showRewardCard(picked);
      if (picked) refreshEntry();
    } catch (err) {
      if (err && err.cancelled) {
        setNote('你提前关闭了视频，本次未领取奖励；可随时再试，主线科普不受影响。', 'info');
      } else {
        var code = err ? Number(err.errCode !== undefined ? err.errCode : err.errno) : NaN;
        setNote('暂未获取到合适的广告' + (isFinite(code) ? '（' + code + '）' : '') + '，本次未发奖，可稍后再试；主线科普不受影响。', 'warn');
      }
    } finally {
      entry.classList.remove('is-busy');
      if (btn) btn.disabled = false;
    }
  }

  function boot() {
    mountStyle();
    ensureEntry();
    var app = document.getElementById('app');
    if (app) {
      var obs = new MutationObserver(function () { ensureEntry(); });
      obs.observe(app, { childList: true, subtree: true });
    }
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-testid="tap-ad-button"]') : null;
      if (!btn) return;
      e.preventDefault();
      onClick();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeOverlay();
    });
    window.__tapRewardedAd = {
      spaceId: AD_SPACE_ID,
      hasSdk: hasSdk,
      today: todayKey,
      getClaim: readClaim,
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
`;
write(path.join(stage, 'js', 'tap-rewarded-ad.js'), REWARDED_AD_JS);
let stageHtml = fs.readFileSync(path.join(stage, 'index.html'), 'utf8');
stageHtml = stageHtml.replace('</body>', '  <script src="./js/tap-rewarded-ad.js"></script>\n</body>');
write(path.join(stage, 'index.html'), stageHtml);

const zip = zipDir(path.join(PLAT, 'stage'), '');
const out = path.join(PLAT, 'skincare-battle-h5.zip');
write(out, zip);
fs.rmSync(path.join(PLAT, 'stage'), { recursive: true, force: true });
console.log('[taptap-platform] zip', zip.length, 'B ->', out);
