import { UI } from './ui.js';
import { ASSETS } from './game/assets-data.js';
import { createFeed } from './scenes/feed.js';

const ready = dy.deferFeedReady();
if (typeof dy.setPreferredFramesPerSecond === 'function') {
  try { dy.setPreferredFramesPerSecond(60); } catch (e) { /* ignore */ }
}

const canvas = document.getElementById('game');
const ui = new UI(canvas);
const state = { time: 0, dt: 0, visible: true, scene: 'feed' };
const images = {};

function image(id) {
  if (images[id]) return images[id];
  const meta = ASSETS[id];
  if (!meta) return null;
  const img = new Image();
  img.src = meta.path;
  images[id] = img;
  return img;
}
for (const id of Object.keys(ASSETS)) image(id);

function defaultStore() {
  return {
    version: 1,
    run: null,
    unlockedKnowledge: [],
    lastSummary: null,
    settings: { reducedMotion: false },
    updatedAt: 0,
  };
}
const store = defaultStore();

// ---------------- 云存档 ----------------
let cloudLoaded = false;
let saveTimer = null;
let pendingSnapshot = null;
let saving = false;
let localChanged = false;

function mergeStore(data) {
  if (!data || typeof data !== 'object') return;
  if (!store.run && data.run && typeof data.run === 'object') store.run = data.run;
  if (!store.lastSummary && data.lastSummary && typeof data.lastSummary === 'object') store.lastSummary = data.lastSummary;
  if (Array.isArray(data.unlockedKnowledge)) {
    for (const id of data.unlockedKnowledge) {
      if (typeof id === 'string' && store.unlockedKnowledge.indexOf(id) < 0) store.unlockedKnowledge.push(id);
    }
  }
  if (!localChanged && data.settings && typeof data.settings === 'object') {
    if (typeof data.settings.reducedMotion === 'boolean') store.settings.reducedMotion = data.settings.reducedMotion;
  }
}

async function loadCloud() {
  try {
    if (typeof dy.loadArchive !== 'function') { cloudLoaded = true; return; }
    const r = await dy.loadArchive();
    if (r && r.ok && r.exist && typeof r.archive === 'string') {
      try { mergeStore(JSON.parse(r.archive)); } catch (e) { /* ignore broken archive */ }
    }
    cloudLoaded = true;
    if (pendingSnapshot) scheduleSave();
  } catch (e) { cloudLoaded = true; }
}

function scheduleSave() {
  if (!pendingSnapshot) return;
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    if (saving) { scheduleSave(); return; }
    if (!cloudLoaded || typeof dy.saveArchive !== 'function') return;
    const text = pendingSnapshot;
    pendingSnapshot = null;
    saving = true;
    try {
      const r = await dy.saveArchive(text);
      if (!r || !r.ok) console.warn('[skincare] saveArchive failed', r && r.code, r && r.logid);
    } catch (e) { /* ignore */ }
    saving = false;
    if (pendingSnapshot) scheduleSave();
  }, 1500);
}

function persist() {
  localChanged = true;
  store.updatedAt = Date.now();
  pendingSnapshot = JSON.stringify(store);
  scheduleSave();
}

const ctx = {
  canvas, ui, images, store, persist, state, snapshot: null,
  getImage: image,
};

// ---------------- 场景管理 ----------------
let active = null;
let activeName = '';
let detailScene = null;
let detailPromise = null;
let detailEntering = false;
const feed = createFeed(ctx);

function loadDetail() {
  if (detailScene) return Promise.resolve(detailScene);
  if (!detailPromise) {
    detailPromise = import('./scenes/detail.js')
      .then((mod) => {
        detailScene = mod.createDetail(ctx);
        if (state.scene === 'detail') showScene('detail');
        return detailScene;
      })
      .catch((err) => {
        detailPromise = null;
        console.warn('[skincare] detail load failed', err);
        return null;
      });
  }
  return detailPromise;
}

function showScene(name) {
  if (activeName === name && active) return;
  if (active && active.unmount) active.unmount();
  if (name === 'feed') {
    active = feed;
    activeName = 'feed';
    if (active.mount) active.mount();
  } else if (detailScene) {
    active = detailScene;
    activeName = 'detail';
    if (active.mount) active.mount();
  } else {
    active = null;
    activeName = '';
    loadDetail();
  }
}

function layoutAll() {
  ui.applySnapshot(ctx.snapshot);
  if (active && active.layout) active.layout();
}

function resize() {
  const W = Math.max(1, window.innerWidth || 390);
  const H = Math.max(1, window.innerHeight || 844);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ui.resize(W, H, dpr);
  layoutAll();
}

// ---------------- 指针 ----------------
function eventPos(event) {
  const r = canvas.getBoundingClientRect();
  if (r.width > 0 && r.height > 0 && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
    return { x: ((event.clientX - r.left) / r.width) * ui.W, y: ((event.clientY - r.top) / r.height) * ui.H };
  }
  return null;
}

canvas.addEventListener('pointerdown', (event) => {
  const p = eventPos(event);
  if (!p) return;
  if (activeName === 'feed') active.pointerDown(p.x, p.y);
  else if (active && active.pointerDown) active.pointerDown(p.x, p.y, event);
}, { passive: false });

canvas.addEventListener('pointermove', (event) => {
  const p = eventPos(event);
  if (!p) return;
  if (activeName === 'detail' && active && active.pointerMove) active.pointerMove(p.x, p.y, event);
}, { passive: false });

canvas.addEventListener('pointerup', (event) => {
  const p = eventPos(event);
  if (activeName === 'feed') {
    const action = active.pointerUp(p ? p.x : 0, p ? p.y : 0);
    if (action === 'enter-detail' && !detailEntering) {
      detailEntering = true;
      Promise.resolve()
        .then(() => (typeof dy.enterDetail === 'function' ? dy.enterDetail() : null))
        .catch(() => {})
        .finally(() => { detailEntering = false; });
    }
  } else if (active && active.pointerUp) {
    active.pointerUp(p ? p.x : 0, p ? p.y : 0, event);
  }
}, { passive: false });

canvas.addEventListener('pointercancel', () => {
  if (activeName === 'feed') active.pointerCancel && active.pointerCancel();
  else if (active && active.pointerCancel) active.pointerCancel();
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault && e.preventDefault());

// ---------------- 主循环 ----------------
let rafId = null;
let lastTime = performance.now();
let firstFrame = false;
let readySent = false;
let disposed = false;

function frame(now) {
  if (disposed) return;
  rafId = requestAnimationFrame(frame);
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;
  state.dt = dt;
  state.time += dt;
  if (active) {
    if (active.update) active.update(dt, state.time);
    if (active.render) active.render(state.time, dt);
    if (!firstFrame) {
      firstFrame = true;
      if (!readySent) {
        readySent = true;
        try { ready(); } catch (e) { /* ignore */ }
        setTimeout(() => { loadDetail(); }, 250);
      }
    }
  }
}

function boot() {
  resize();
  try {
    if (typeof dy.watchSafeArea === 'function') {
      ctx.safeSub = dy.watchSafeArea((next) => {
        ctx.snapshot = next;
        layoutAll();
      });
    }
  } catch (e) { /* ignore */ }
  if (!ctx.snapshot) {
    ctx.snapshot = {
      safeArea: { left: 10, top: Math.max(20, ui.H * 0.06), right: ui.W - 10, bottom: ui.H - Math.max(28, ui.H * 0.08) },
      avoidAreas: [],
    };
    layoutAll();
  }
  try {
    dy.onLifecycleChange((s) => {
      state.visible = s.visible !== false;
      const next = s.scene === 'detail' ? 'detail' : 'feed';
      const changed = next !== state.scene;
      state.scene = next;
      if (!state.visible) {
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        if (active && active.onHide) active.onHide();
        return;
      }
      if (changed || activeName !== next) {
        layoutAll();
        showScene(next);
      } else if (active && active.onShow) active.onShow();
      lastTime = performance.now();
      if (rafId === null) rafId = requestAnimationFrame(frame);
    });
  } catch (e) { /* ignore */ }
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', () => {
    disposed = true;
    if (active && active.onHide) active.onHide();
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  });
  window.addEventListener('pageshow', () => {
    if (!disposed) return;
    disposed = false;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  });
  showScene('feed');
  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);
  loadCloud();
}

boot();
