// 《护肤大作战》主应用：状态机、渲染、交互、存档与无障碍
import { loadSave, saveState, newRun, newPractice, validPractice, clone } from './storage.js';
import { AudioManager } from './audio.js';
import { renderDiagram, iconSvg, cardIconSvg, cardIconKey, stampIconSvg, esc } from './diagrams.js';

const app = document.getElementById('app');
const overlayRoot = document.getElementById('overlay-root');
const srLive = document.getElementById('sr-live');

const S = {
  content: null,
  artManifest: null,
  audioManifest: null,
  ui: { strings: {} },
  artById: {},
  sceneById: {},
  claimById: {},
  sourceById: {},
  diagramById: {},
  cardById: {},
  settings: null,
  unlockedKnowledge: [],
  lastSummary: null,
  run: null,
  practice: null,
  view: 'home',
  overlays: [],
  baseScrollY: null,
  baseFocusId: null,
  transient: {
    choiceDraft: null,
    cardDraft: null,
    observationSelected: null,
    actionMessage: null,
    dragCardId: null,
  },
  tutorial: null,
  tutorialsShown: new Set(),
  audioPromptDismissed: false,
  assetErrors: new Set(),
  assetRetries: {},
  diagramForceError: false,
  storageAvailable: true,
  memoryOnly: false,
  storageNoticeShown: false,
  notice: null,
  revision: 0,
  screenDirty: false,
  audio: new AudioManager(),
  booted: false,
  audioGestureSeen: false,
  contentVersion: null,
  lastPointerType: 'mouse',
  transitionTouch: null,
};

const T = (key) => S.content?.systemText?.[key] || { text: '', buttons: [] };
const U = (key) => S.ui?.strings?.[key] ?? key;

function tpl(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
}

function isPractice() {
  return Boolean(S.practice) && S.view === 'game';
}
function activeState() {
  return isPractice() ? S.practice : S.run;
}
function currentScene(act = activeState()) {
  return act ? S.sceneById[act.sceneId] : null;
}
function charOf(id) {
  return S.content.characters.find((c) => c.id === id) || { name: '旁白', id };
}
function audioInfo() {
  const a = S.audioManifest || {};
  const pending = Boolean(a.skippedByUser) || a.assetsAvailable === false || S.audio.skipped || S.audio.status === 'pending' || !S.audio.available;
  if (pending && S.audio.status !== 'blocked') {
    return { pending: true, blocked: false, short: U('audioPendingShort'), title: U('audioPendingTitle'), body: U('audioPendingBody') };
  }
  if (S.audio.blocked || S.audio.status === 'blocked') {
    return { pending: false, blocked: true, short: U('audioBlockedNote'), title: U('audioPendingTitle'), body: U('audioBlockedNote') };
  }
  return { pending: false, blocked: false, short: S.settings.audioEnabled ? '声音已开启' : U('audioOffNote'), title: '', body: '' };
}

function resolvedReducedMotion() {
  try {
    if (S.settings.reducedMotion === null) return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return Boolean(S.settings.reducedMotion);
  } catch {
    return false;
  }
}
function applyMotion() {
  if (!S.settings) return;
  document.documentElement.dataset.reducedMotion = resolvedReducedMotion() ? 'true' : 'false';
}
function motionModeNote() {
  const sys = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (S.settings.reducedMotion === null) return `跟随系统（当前：${sys ? '开启' : '关闭'}）`;
  return S.settings.reducedMotion ? '手动：开启' : '手动：关闭';
}

function assetSrc(asset) {
  const retry = S.assetRetries[asset.id];
  return asset.path + (retry ? `?r=${retry}` : '');
}

function announce(text) {
  if (!srLive) return;
  srLive.textContent = '';
  window.setTimeout(() => {
    srLive.textContent = text;
  }, 30);
}

// ============ 通用片段 ============

function sourceButton(claimIds, sourceIds, focusId, testid) {
  const claims = (claimIds || []).filter((id) => S.claimById[id]);
  const sources = (sourceIds || []).filter((id) => S.sourceById[id]);
  if (!claims.length && !sources.length) return '';
  return `<button class="btn btn-ghost source-btn" data-action="open-sources" data-claim-ids="${esc(claims.join(','))}" data-source-ids="${esc(sources.join(','))}" data-focus-id="${esc(focusId || 'source-btn')}" data-testid="${esc(testid || focusId || 'source-btn')}">${iconSvg('source', 18)}<span>${esc(T('UI.source').text)}</span></button>`;
}

function avatarHtml(speakerId, extraClass = '') {
  const ch = charOf(speakerId);
  if (!ch.portraitId) return '';
  const asset = S.artById[ch.portraitId];
  if (!asset) return `<span class="avatar avatar-fallback ${extraClass}" aria-hidden="true">${esc(ch.name.slice(0, 1))}</span>`;
  if (S.assetErrors.has(ch.portraitId)) {
    return `<button class="avatar avatar-fallback avatar-retry ${extraClass}" data-action="retry-asset" data-asset-id="${ch.portraitId}" aria-label="重新加载${esc(ch.name)}头像" title="重新加载头像">${esc(ch.name.slice(0, 1))}</button>`;
  }
  return `<img class="avatar ${extraClass}" src="${assetSrc(asset)}" alt="${esc(asset.alt)}" data-asset-id="${ch.portraitId}" loading="lazy" decoding="async">`;
}

function dialogueLineHtml(speakerId, text, opts = {}) {
  const ch = charOf(speakerId);
  const isNarrator = speakerId === 'narrator' || !ch.portraitId;
  return `<div class="dialogue-line ${isNarrator ? 'is-narrator' : ''} ${opts.className || ''}" data-testid="${esc(opts.testid || 'dialogue')}">
    ${isNarrator ? '' : avatarHtml(speakerId)}
    <div class="bubble">
      <span class="speaker-name">${esc(ch.name)}</span>
      <p class="bubble-text">${esc(text)}</p>
    </div>
  </div>`;
}

function tutorialHtml() {
  if (!S.tutorial) return '';
  return `<aside class="tutorial-tip" role="status" data-testid="tutorial-tip" data-tutorial-id="${esc(S.tutorial.id)}">
    <span class="tip-icon" aria-hidden="true">${iconSvg('info', 18)}</span>
    <p>${esc(S.tutorial.text)}</p>
    <button class="btn-mini" data-action="dismiss-tutorial" data-focus-id="dismiss-tutorial" data-testid="dismiss-tutorial">${esc(U('gotIt'))}</button>
  </aside>`;
}

function noticeHtml() {
  if (!S.notice) return '';
  return `<div class="inline-notice ${esc(S.notice.kind || 'warn')}" role="status" data-testid="notice">
    <span aria-hidden="true">${iconSvg('info', 18)}</span>
    <p>${esc(S.notice.text)}</p>
    <button class="btn-mini" data-action="dismiss-notice" data-focus-id="notice-dismiss" data-testid="notice-dismiss">${esc(U('gotIt'))}</button>
  </div>`;
}

function audioStripHtml() {
  const info = audioInfo();
  if (!info.pending && !info.blocked) return '';
  return `<div class="audio-strip" data-testid="audio-status-strip" role="status">
    <span aria-hidden="true">${iconSvg('mute', 15)}</span><span>${esc(info.pending ? U('audioPendingShort') : U('audioBlockedNote'))}</span>
  </div>`;
}

function assetErrorBlock(assetId, asset, opts = {}) {
  const ui = T('UI.assetError');
  return `<div class="asset-error ${opts.compact ? 'compact' : ''}" data-testid="asset-error-${esc(assetId)}" role="status">
    <div class="asset-error-main">
      <span class="asset-error-icon" aria-hidden="true">${iconSvg('info', 24)}</span>
      <div>
        <strong>${esc(ui.text)}</strong>
        <p>${esc(ui.body)}</p>
        ${asset?.alt ? `<p class="asset-alt">${esc(asset.alt)}</p>` : ''}
      </div>
    </div>
    <button class="btn btn-secondary" data-action="retry-asset" data-asset-id="${esc(assetId)}" data-testid="retry-asset-${esc(assetId)}" data-focus-id="retry-asset-${esc(assetId)}">${iconSvg('reload', 18)}<span>${esc(ui.buttons[0])}</span></button>
  </div>`;
}

function sceneHeaderHtml(scene) {
  return `<header class="scene-header">
    <p class="eyebrow">${esc(scene.header)}</p>
    <h1 class="scene-title" id="scene-title" tabindex="-1" data-testid="scene-title" data-focus-id="scene-title">${esc(scene.title)}</h1>
  </header>`;
}

function sceneArtHtml(scene, { hotspots = false, active = activeState(), testid = 'scene-art' } = {}) {
  const asset = S.artById[scene.artAssetId];
  if (!asset) return '';
  if (S.assetErrors.has(scene.artAssetId)) return assetErrorBlock(scene.artAssetId, asset);
  const binding = S.artManifest.sceneBindings[scene.id];
  const obsSet = new Set(active?.observed?.[scene.id] || []);
  let hs = '';
  if (hotspots && binding) {
    scene.observations.forEach((o, i) => {
      const h = binding.hotspots?.[o.id];
      if (!h) return;
      const read = obsSet.has(o.id);
      if (h.mode === 'hotspot') {
        const x = Math.min(1, Math.max(0, Number(h.x)));
        const y = Math.min(1, Math.max(0, Number(h.y)));
        hs += `<button class="hotspot ${read ? 'is-read' : ''}" style="left:${(x * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%" data-action="observe" data-obs-id="${o.id}" data-focus-id="hotspot-${o.id}" data-testid="hotspot-${o.id}" aria-pressed="${read}" aria-label="${read ? '已读' : '未读'}线索：${esc(o.label)}" title="${esc(o.label)}"><span class="hotspot-dot">${read ? iconSvg('check', 16) : i + 1}</span></button>`;
      } else {
        hs += `<button class="hotspot hotspot-badge ${read ? 'is-read' : ''}" style="left:92%;top:8%" data-action="observe" data-obs-id="${o.id}" data-focus-id="hotspot-${o.id}" data-testid="hotspot-${o.id}" aria-pressed="${read}" aria-label="${read ? '已读' : '未读'}线索：${esc(o.label)}" title="${esc(o.label)}"><span class="hotspot-dot">${read ? iconSvg('check', 16) : '讯'}</span></button>`;
      }
    });
  }
  const crop = binding ? `data-safe-area="${binding.safeArea ? `${binding.safeArea.x},${binding.safeArea.y},${binding.safeArea.w},${binding.safeArea.h}` : ''}"` : '';
  return `<figure class="scene-art-card">
    <div class="scene-art ${hotspots ? 'has-hotspots' : ''}" data-testid="${testid}" data-asset-id="${esc(scene.artAssetId)}" ${crop}>
      <img src="${assetSrc(asset)}" alt="${esc(asset.alt)}" data-asset-id="${esc(scene.artAssetId)}" draggable="false" decoding="async">
      ${hotspots ? `<div class="hotspot-layer">${hs}</div>` : ''}
    </div>
  </figure>`;
}

function actThumbHtml(scene) {
  const asset = S.artById[scene.artAssetId];
  if (!asset) return '';
  if (S.assetErrors.has(scene.artAssetId)) return assetErrorBlock(scene.artAssetId, asset, { compact: true });
  return `<figure class="scene-art-card act-thumb-card">
    <div class="scene-art" data-testid="act-thumb" data-asset-id="${esc(scene.artAssetId)}">
      <img src="${assetSrc(asset)}" alt="${esc(asset.alt)}" data-asset-id="${esc(scene.artAssetId)}" draggable="false" decoding="async">
    </div>
  </figure>`;
}

function topbarHtml(isPract) {
  const info = audioInfo();
  const completed = S.run ? S.run.completedScenes.length : 0;
  const taskText = tpl(T('UI.taskCount').text, { completedScenes: completed });
  const pause = T('UI.pause');
  const soundIcon = info.pending || !S.settings.audioEnabled ? 'mute' : 'sound';
  const soundLabel = info.pending ? U('audioSilentChip') : S.settings.audioEnabled ? '声音' : '静音';
  const soundAria = info.pending ? `${U('settingsOpen')}（${U('audioPendingShort')}）` : U('settingsOpen');
  return `<header class="topbar" role="banner">
    <button class="top-btn" data-action="open-pause" data-focus-id="top-pause" data-testid="top-pause" aria-label="${esc(pause.text)}">${iconSvg('pause', 18)}<span>暂停</span></button>
    <div class="task-chip" data-testid="task-count">${isPract ? `${esc(U('practiceInProgress'))}` : esc(taskText)}</div>
    <button class="top-btn" data-action="open-knowledge" data-focus-id="top-knowledge" data-testid="top-knowledge" aria-label="${esc(U('manualOpen'))}">${iconSvg('book', 18)}<span>手册</span></button>
    <button class="top-btn" data-action="open-settings" data-focus-id="top-sound" data-testid="top-sound" aria-label="${esc(soundAria)}">${iconSvg(soundIcon, 18)}<span>${esc(soundLabel)}</span></button>
  </header>`;
}

function gameShell(inner, act) {
  const pract = isPractice();
  return `<main class="game-stage" data-screen="game" data-phase="${esc(act.phase)}" data-scene="${esc(act.sceneId)}" data-practice="${pract}">
    ${topbarHtml(pract)}
    ${audioStripHtml()}
    ${noticeHtml()}
    <div class="screen-body">${inner}</div>
  </main>`;
}

function rewardPreviewHtml(scene) {
  const card = S.content.knowledgeCards.find((k) => k.id === scene.reward.knowledgeId);
  return `<div class="reward-row">
    <div class="stamp-preview" data-testid="stamp-preview-${esc(scene.id)}">
      <span class="stamp-medallion" aria-hidden="true">${stampIconSvg(scene.reward.stampId, 30)}</span>
      <span class="reward-meta"><span class="mini-label">护理印章</span><strong>${esc(scene.reward.stampLabel)}</strong></span>
    </div>
    <div class="knowledge-preview" data-testid="knowledge-preview-${esc(scene.id)}">
      <span class="mini-label">知识卡</span><strong>${esc(card ? card.title : scene.reward.knowledgeId)}</strong>
    </div>
  </div>`;
}

// ============ 首页 / 开场 ============

function homeHtml() {
  const cover = S.artById.COVER;
  const coverOk = cover && !S.assetErrors.has('COVER');
  const hasRun = Boolean(S.run);
  const runSummary = hasRun ? tpl(T('UI.taskCount').text, { completedScenes: S.run.completedScenes.length }) : '';
  const primaryLabel = hasRun ? S.content.home.continueLabel : S.content.home.startLabel;
  const primaryAction = hasRun ? 'home-continue' : 'home-start';
  const info = audioInfo();
  const coverImg = coverOk
    ? `<img class="home-cover" src="${assetSrc(cover)}" alt="${esc(cover.alt)}" data-asset-id="COVER" draggable="false" decoding="async">`
    : `<div class="home-cover home-cover-fallback" aria-hidden="true"></div>`;
  return `<main class="home-stage" data-screen="home" data-testid="home-screen">
    ${coverImg}
    <div class="home-shade" aria-hidden="true"></div>
    <div class="home-content">
      <div class="home-top">
        <div class="home-title-card">
          <h1 data-testid="home-title" data-focus-id="home-title">${esc(S.content.title)}</h1>
          <p>${esc(S.content.home.subtitle)}</p>
        </div>
      </div>
      <div class="home-spacer"></div>
      <section class="home-panel" aria-label="主操作">
        ${noticeHtml()}
        ${!coverOk && cover ? assetErrorBlock('COVER', cover) : ''}
        ${hasRun ? `<p class="home-progress" data-testid="home-progress">${esc(runSummary)}${S.run.phase === 'SUMMARY' ? ' · 查看今天收获' : ''}</p>` : ''}
        <div class="home-util">
          <button class="btn btn-paper" data-action="open-knowledge" data-focus-id="home-knowledge" data-testid="home-knowledge">${iconSvg('book', 18)}<span>${esc(S.content.home.knowledgeLabel)}</span></button>
          <button class="btn btn-paper" data-action="open-settings" data-focus-id="home-settings" data-testid="home-settings">${iconSvg('settings', 18)}<span>${esc(S.content.home.settingsLabel)}</span></button>
        </div>
        <button class="btn btn-primary btn-home-main" data-action="${primaryAction}" data-focus-id="home-main" data-testid="${hasRun ? 'home-continue' : 'home-start'}">${iconSvg(hasRun ? 'arrowRight' : 'star', 20)}<span>${esc(primaryLabel)}</span></button>
        <div class="home-status" data-testid="home-audio-status">${iconSvg(info.pending ? 'mute' : 'sound', 16)}<span>${esc(info.pending ? U('audioPendingShort') : info.short)}</span></div>
        <p class="home-notice">${esc(S.content.home.notice)}</p>
      </section>
    </div>
  </main>`;
}

function audioPromptHtml() {
  const audio = T('UI.audio');
  return `<section class="audio-prompt" data-testid="audio-prompt" role="region" aria-label="声音提示">
    <div class="audio-prompt-text">
      <strong>${esc(U('audioPromptTitle'))}</strong>
      <p>${esc(audio.body)}</p>
      <p class="audio-prompt-pending">${esc(U('audioPendingShort'))}</p>
    </div>
    <div class="audio-prompt-actions">
      <button class="btn btn-secondary btn-compact" data-action="audio-enable" data-testid="audio-enable" data-focus-id="audio-enable">${esc(audio.buttons[0])}</button>
      <button class="btn btn-ghost btn-compact" data-action="audio-keep-muted" data-testid="audio-keep-muted" data-focus-id="audio-keep-muted">${esc(audio.buttons[1])}</button>
    </div>
  </section>`;
}

function openingHtml() {
  const run = S.run;
  const opening = S.content.opening;
  const dialogues = opening.dialogues;
  const idx = Math.min(Math.max(run.openingIndex || 0, 0), dialogues.length - 1);
  const d = dialogues[idx];
  const cover = S.artById.COVER;
  const coverOk = cover && !S.assetErrors.has('COVER');
  const sh = charOf(d.speakerId);
  const isLast = idx === dialogues.length - 1;
  const showPrompt = !S.settings.audioEnabled && !S.audioPromptDismissed;
  const bg = coverOk
    ? `<img class="opening-cover" src="${assetSrc(cover)}" alt="${esc(cover.alt)}" data-asset-id="COVER" draggable="false" decoding="async">`
    : `<div class="opening-cover opening-cover-fallback" aria-hidden="true"></div>`;
  const dots = dialogues.map((_, i) => `<span class="dot ${i === idx ? 'active' : ''} ${i < idx ? 'done' : ''}" aria-hidden="true"></span>`).join('');
  return `<main class="opening-stage" data-screen="opening" data-testid="opening-screen">
    ${bg}
    <div class="opening-shade" aria-hidden="true"></div>
    <div class="opening-content">
      <header class="opening-top">
        <span class="brand-mini">${esc(S.content.title)}</span>
        <span class="opening-progress" data-testid="opening-progress">${idx + 1} / ${dialogues.length}</span>
      </header>
      ${noticeHtml()}
      ${showPrompt ? audioPromptHtml() : ''}
      ${!coverOk && cover ? assetErrorBlock('COVER', cover, { compact: true }) : ''}
      <div class="opening-spacer"></div>
      <section class="dialogue-panel opening-dialogue" aria-live="polite">
        <div class="opening-dots" aria-hidden="true">${dots}</div>
        <div class="dialogue-line ${!sh.portraitId ? 'is-narrator' : ''}">
          ${sh.portraitId ? avatarHtml(d.speakerId, 'avatar-lg') : ''}
          <div class="bubble">
            <span class="speaker-name">${esc(sh.name)}</span>
            <p class="bubble-text opening-text">${esc(d.text)}</p>
          </div>
        </div>
        <button class="btn btn-primary" data-action="opening-next" data-testid="opening-next" data-focus-id="opening-next">${iconSvg(isLast ? 'star' : 'arrowRight', 20)}<span>${esc(isLast ? opening.continueLabel : T('UI.nextDialogue').text)}</span></button>
      </section>
    </div>
  </main>`;
}

// ============ 六幕主流程 ============

function observeHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const read = act.observed[scene.id] || [];
  const readCount = read.length;
  const minObs = Math.max(Number(scene.minObservations) || 0, Number(S.content.interactionRules.observeMinimum) || 0);
  const sel = S.transient.observationSelected;
  const selObs = scene.observations.find((o) => o.id === sel);
  const inner = `
    ${sceneHeaderHtml(scene)}
    ${dialogueLineHtml(scene.intro.speakerId, scene.intro.text, { testid: 'scene-intro' })}
    ${sceneArtHtml(scene, { hotspots: true, active: act })}
    ${tutorialHtml()}
    ${readCount >= minObs
      ? `<button class="btn btn-primary btn-block" data-action="go-decide" data-testid="decide-cta" data-focus-id="decide-cta">${iconSvg('arrowRight', 20)}<span>${esc(T('UI.decide').text)}</span></button>`
      : `<p class="observe-progress" data-testid="observe-progress">${iconSvg('info', 16)}<span>${esc(tpl(T('UI.observe').text, { seen: readCount }))}</span></p>`}
    ${selObs ? `<section class="clue-detail" id="clue-detail" data-testid="obs-detail" aria-live="polite">
      <span class="clue-label">${iconSvg('info', 16)}<span>${esc(selObs.label)}</span></span>
      <p>${esc(selObs.text)}</p>
      ${sourceButton(selObs.claimIds, selObs.sourceIds, 'clue-source', 'clue-source')}
    </section>` : ''}
    <section class="clue-section" aria-labelledby="obs-list-title">
      <div class="section-head">
        <h2 id="obs-list-title">${esc(T('UI.observationList').text)}</h2>
        <span class="count-pill" data-testid="obs-count">${esc(tpl(T('UI.observe').text, { seen: readCount }))}</span>
      </div>
      <div class="obs-list">
        ${scene.observations.map((o, i) => {
          const isRead = read.includes(o.id);
          return `<button class="obs-row ${isRead ? 'is-read' : ''}" data-action="observe" data-obs-id="${o.id}" data-testid="obs-list-${o.id}" data-focus-id="obs-list-${o.id}" aria-pressed="${isRead}">
            <span class="obs-num" aria-hidden="true">${isRead ? iconSvg('check', 16) : i + 1}</span>
            <span class="obs-text">${esc(o.label)}</span>
            <span class="obs-state">${esc(isRead ? U('read') : U('unread'))}</span>
          </button>`;
        }).join('')}
      </div>
    </section>`;
  return gameShell(inner, act);
}

function decideHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const read = new Set(act.observed[scene.id] || []);
  const readObs = scene.observations.filter((o) => read.has(o.id));
  const draft = S.transient.choiceDraft;
  const attempts = act.wrongAttempts?.[scene.id] || 0;
  const latestChoice = scene.choices.find((c) => c.id === act.latestChoices?.[scene.id]);
  const hintChoice = latestChoice && !latestChoice.appropriate ? latestChoice : null;
  const hintObs = hintChoice ? scene.observations.find((o) => o.id === hintChoice.hintObservationId) : null;
  const showAssist = attempts >= 2 && hintObs && draft !== scene.appropriateChoiceId;
  const inner = `
    ${sceneHeaderHtml(scene)}
    <details class="clue-summary" open>
      <summary>${iconSvg('info', 16)}<span>${esc(T('UI.observationList').text)}（${readObs.length}/3）</span></summary>
      <ul>${readObs.map((o) => `<li><strong>${esc(o.label)}</strong><span>${esc(o.text)}</span></li>`).join('')}</ul>
    </details>
    <section class="decision-card" aria-labelledby="decision-question">
      <p class="eyebrow">${esc(S.content.interactionRules.decisionQuestionLabel)}</p>
      <h2 id="decision-question" tabindex="-1" data-focus-id="decision-question" data-testid="decision-question">${esc(scene.question)}</h2>
      <div class="choice-list" role="group" aria-label="方案">
        ${scene.choices.map((c) => {
          const selected = draft === c.id;
          const letter = c.id.split('.').pop();
          return `<button class="choice-card ${selected ? 'is-selected' : ''}" data-action="choice-select" data-choice-id="${c.id}" data-testid="choice-${c.id}" data-focus-id="choice-${c.id}" aria-pressed="${selected}">
            <span class="choice-letter" aria-hidden="true">${esc(letter)}</span>
            <span class="choice-text">${esc(c.text)}</span>
            <span class="choice-check" aria-hidden="true">${selected ? iconSvg('check', 18) : ''}</span>
          </button>`;
        }).join('')}
      </div>
      ${showAssist ? `<div class="assist-box" data-testid="assist-box">
        <p>${iconSvg('info', 16)}<span>${esc(tpl(T('UI.hint').text, { hint: hintObs.text }))}</span></p>
        <button class="btn btn-secondary" data-action="assist" data-testid="assist" data-focus-id="assist">${iconSvg('star', 18)}<span>${esc(T('UI.assist').text)}</span></button>
      </div>` : ''}
      <p class="choose-hint">${esc(T('UI.choose').text)}</p>
      <button class="btn btn-primary btn-block" data-action="choice-confirm" data-testid="confirm-choice" data-focus-id="confirm-choice" ${draft ? '' : 'disabled'}>${esc(T('UI.confirmChoice').text)}</button>
    </section>`;
  return gameShell(inner, act);
}

function feedbackHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const choice = scene.choices.find((c) => c.id === act.latestChoices?.[scene.id]);
  if (!choice) {
    return decideHtml();
  }
  const ok = Boolean(choice.appropriate);
  const hintObs = !ok ? scene.observations.find((o) => o.id === choice.hintObservationId) : null;
  const nextAction = ok ? 'feedback-continue' : 'feedback-correct';
  const nextLabel = ok ? U('continueToAction') : T('UI.correct').text;
  const inner = `
    ${sceneHeaderHtml(scene)}
    <section class="feedback-card ${ok ? 'is-ok' : 'is-adjust'}" id="feedback-box" tabindex="-1" data-testid="feedback-box" data-focus-id="feedback-box">
      <span class="feedback-tag">${iconSvg(ok ? 'check' : 'info', 17)}<span>${esc(ok ? U('feedbackKindOk') : U('feedbackKindAdjust'))}</span></span>
      <p class="chosen-line"><span class="mini-label">你的选择</span>${esc(choice.text)}</p>
      <p class="feedback-text">${esc(choice.feedback)}</p>
      ${!ok && hintObs ? `<div class="hint-box"><span class="hint-title">${iconSvg('info', 16)}<span>${esc(U('hintTitle'))}</span></span><p>${esc(tpl(T('UI.hint').text, { hint: hintObs.text }))}</p></div>` : ''}
      ${dialogueLineHtml(choice.characterReply.speakerId, choice.characterReply.text, { testid: 'choice-reply' })}
      <div class="source-row">${sourceButton(choice.claimIds, choice.sourceIds, 'feedback-source', 'feedback-source')}</div>
    </section>
    <button class="btn btn-primary btn-block" data-action="${nextAction}" data-testid="${nextAction}" data-focus-id="${nextAction}">${iconSvg(ok ? 'arrowRight' : 'reload', 20)}<span>${esc(nextLabel)}</span></button>
    ${ok ? '' : ''}`;
  return gameShell(inner, act);
}

function defaultActionProgress(scene) {
  const a = scene.action;
  if (a.kind === 'timeline') return { advancedEvents: [], eventSelections: {} };
  if (a.kind === 'tray' && a.mode === 'direction') return { placements: {}, directions: {} };
  return { placements: {} };
}

function isActionComplete(scene, progress) {
  const a = scene.action;
  const comp = a.completion || {};
  const p = progress || {};
  if (comp.type === 'exactOrderedCards') {
    const pl = p.placements || {};
    const keys = Object.keys(pl);
    return keys.length === comp.cardOrder.length && comp.cardOrder.every((cid, i) => pl[cid] === comp.targetOrder[i]);
  }
  if (comp.type === 'allDirectionsAndPlacement') {
    const pl = p.placements || {};
    const dirs = p.directions || {};
    return Object.entries(comp.directions || {}).every(([r, d]) => dirs[r] === d)
      && Object.entries(comp.placements || {}).every(([c, t]) => pl[c] === t)
      && Object.keys(pl).length === Object.keys(comp.placements || {}).length;
  }
  if (comp.type === 'allCardTargetsMatch') {
    const pl = p.placements || {};
    return Object.keys(pl).length === Object.keys(comp.placements || {}).length
      && Object.entries(comp.placements || {}).every(([c, t]) => pl[c] === t);
  }
  if (comp.type === 'allEventsAppropriateAndAdvanced') {
    const adv = Array.isArray(p.advancedEvents) ? p.advancedEvents : [];
    return (comp.eventOrder || []).every((id) => adv.includes(id));
  }
  return false;
}

function placedCardText(scene, cid) {
  const card = scene.action.cards.find((c) => c.id === cid);
  return card ? card.text : '';
}

function cardRackHtml(scene, progress, draft, onlyIds = null) {
  const a = scene.action;
  const placedIds = new Set(Object.keys(progress.placements || {}));
  const cards = (a.cards || []).filter((c) => (!onlyIds || onlyIds.includes(c.id)) && !placedIds.has(c.id));
  if (!cards.length) return `<p class="rack-empty" data-testid="rack-empty">卡片都已放好</p>`;
  return `<div class="card-rack" data-testid="card-rack" aria-label="待选卡片">
    ${cards.map((c) => {
      const selected = draft === c.id;
      return `<button class="card-btn ${selected ? 'is-selected' : ''}" draggable="true" data-action="card-select" data-card-id="${c.id}" data-testid="card-${c.id}" data-focus-id="card-${c.id}" aria-pressed="${selected}" title="点击选中，再点目标位置；也可以拖动">
        <span class="card-icon" aria-hidden="true">${cardIconSvg(cardIconKey(scene.id, c.id))}</span>
        <span class="card-text">${esc(c.text)}</span>
        <span class="card-mark" aria-hidden="true">${selected ? iconSvg('check', 16) : ''}</span>
      </button>`;
    }).join('')}
  </div>`;
}

function placedChipHtml(scene, cid) {
  return `<button class="placed-chip" data-action="card-remove" data-card-id="${cid}" data-testid="placed-${cid}" data-focus-id="placement-${cid}" aria-label="撤回：${esc(placedCardText(scene, cid))}">
    <span class="placed-main"><span class="card-icon" aria-hidden="true">${cardIconSvg(cardIconKey(scene.id, cid))}</span><span>${esc(placedCardText(scene, cid))}</span></span>
    <span class="undo-tag">${iconSvg('close', 14)}<span>${esc(T('UI.undoCard').text)}</span></span>
  </button>`;
}

function orderBoardHtml(scene, progress, draft) {
  const a = scene.action;
  const pl = progress.placements || {};
  const slots = a.targets.map((tg) => {
    const cid = Object.keys(pl).find((k) => pl[k] === tg.id);
    const card = cid ? a.cards.find((c) => c.id === cid) : null;
    return `<div class="slot ${card ? 'is-filled' : ''}" data-drop-target="true" data-target-id="${tg.id}">
      <button class="slot-hit" data-action="target-click" data-target-id="${tg.id}" data-testid="target-${tg.id}" data-focus-id="target-${tg.id}">
        <span class="slot-label">${esc(tg.label)}</span>
        ${card
          ? `<span class="slot-card"><span class="card-icon" aria-hidden="true">${cardIconSvg(cardIconKey(scene.id, card.id))}</span><span>${esc(card.text)}</span><span class="check-badge">${iconSvg('check', 15)}<span>${esc(T('UI.placed').text)}</span></span></span>`
          : `<span class="slot-empty">${draft ? '点击放入所选卡片' : '先选一张卡片'}</span>`}
      </button>
      ${card ? `<button class="undo-btn" data-action="card-remove" data-card-id="${card.id}" data-testid="remove-${card.id}" data-focus-id="remove-${card.id}">${iconSvg('close', 15)}<span>${esc(T('UI.undoCard').text)}</span></button>` : ''}
    </div>`;
  }).join('');
  return `${cardRackHtml(scene, progress, draft)}
    <div class="board-divider" aria-hidden="true"></div>
    <div class="slot-list" aria-label="顺序槽位">${slots}</div>`;
}

function groupsBoardHtml(scene, progress, draft) {
  const a = scene.action;
  const pl = progress.placements || {};
  const groups = a.targets.map((tg) => {
    const cards = Object.keys(pl).filter((cid) => pl[cid] === tg.id);
    return `<section class="sort-group ${cards.length ? 'has-cards' : ''}" data-drop-target="true" data-target-id="${tg.id}" aria-labelledby="group-${tg.id}-title">
      <button class="group-hit" data-action="target-click" data-target-id="${tg.id}" data-testid="target-${tg.id}" data-focus-id="target-${tg.id}">
        <span class="group-head"><span class="group-title" id="group-${tg.id}-title">${esc(tg.label)}</span><span class="group-count">${cards.length}</span></span>
        <span class="group-hint">${draft ? '点击放入已选卡片' : '先选一张卡片，再点这里'}</span>
      </button>
      ${tg.footnote ? `<p class="group-footnote">${iconSvg('info', 14)}<span>${esc(tg.footnote)}</span></p>` : ''}
      <div class="placed-list">${cards.length ? cards.map((cid) => placedChipHtml(scene, cid)).join('') : `<p class="group-empty">这里还没有卡片</p>`}</div>
    </section>`;
  }).join('');
  const remaining = (a.cards || []).length - Object.keys(pl).length;
  return `<div class="sort-toolbar"><span class="count-pill" data-testid="unclassified-count">${esc(tpl(T('UI.unclassifiedCount').text, { remaining }))}</span></div>
    ${cardRackHtml(scene, progress, draft)}
    <div class="board-divider" aria-hidden="true"></div>
    <div class="sort-groups">${groups}</div>`;
}

function dirSketchSvg(direction) {
  if (direction === 'down') {
    return `<svg viewBox="0 0 120 64" class="dir-sketch-svg" role="img" aria-label="局部毛流示意向下"><path d="M60 6v46" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M42 40l18 17 18-17" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 16c8 4 18 4 26 0M64 12c8 4 18 4 26 0" stroke="currentColor" stroke-width="2" opacity=".45" fill="none"/></svg>`;
  }
  if (direction === 'right') {
    return `<svg viewBox="0 0 120 64" class="dir-sketch-svg" role="img" aria-label="局部毛流示意向右"><path d="M8 32h64" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M54 14l18 18-18 18" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 15c4 8 4 26 0 34M42 15c4 8 4 26 0 34" stroke="currentColor" stroke-width="2" opacity=".45" fill="none"/></svg>`;
  }
  if (direction === 'up') {
    return `<svg viewBox="0 0 120 64" class="dir-sketch-svg" role="img" aria-label="局部毛流示意向上"><path d="M60 58V12" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M42 24l18-17 18 17" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  return `<svg viewBox="0 0 120 64" class="dir-sketch-svg" role="img" aria-label="局部毛流示意向左"><path d="M112 32H48" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M66 14L48 32l18 18" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function directionBoardHtml(scene, progress, draft) {
  const a = scene.action;
  const pl = progress.placements || {};
  const dirs = progress.directions || {};
  const fixed = (a.fixedCards || []).map((c) => `<div class="fixed-step" data-testid="fixed-${c.id}"><span class="fixed-dot" aria-hidden="true">${iconSvg('check', 15)}</span><span class="card-icon" aria-hidden="true">${cardIconSvg(cardIconKey(scene.id, c.id))}</span><span>${esc(c.text)}</span><span class="fixed-tag">已准备</span></div>`).join('');
  const regions = a.regions.map((r) => {
    const chosen = dirs[r.id];
    const chosenObj = a.directions.find((d) => d.id === chosen);
    const hairObj = a.directions.find((d) => d.id === r.hairDirection);
    return `<section class="direction-panel ${chosen ? 'is-done' : ''}" data-testid="region-${r.id}" aria-label="${esc(r.label)}">
      <div class="dir-head"><span class="dir-name">${esc(r.label)}</span><span class="dir-arrow" aria-hidden="true">${esc(hairObj ? hairObj.symbol : '')}</span></div>
      <div class="dir-sketch">${dirSketchSvg(r.hairDirection)}<p class="dir-caption">毛流示意 ${esc(hairObj ? hairObj.symbol : '')}</p></div>
      <div class="dir-buttons" role="group" aria-label="${esc(r.label)}方向选择">
        ${a.directions.map((d) => {
          const sel = chosen === d.id;
          return `<button class="dir-btn ${sel ? 'is-selected' : ''}" data-action="direction-select" data-region="${r.id}" data-direction="${d.id}" data-testid="direction-${r.id}-${d.id}" data-focus-id="direction-${r.id}-${d.id}" aria-pressed="${sel}" ${chosen ? 'disabled' : ''}><span class="dir-symbol" aria-hidden="true">${esc(d.symbol)}</span><span>${esc(d.label)}</span>${sel ? iconSvg('check', 15) : ''}</button>`;
        }).join('')}
      </div>
      ${chosen ? `<p class="dir-done">${iconSvg('check', 16)}<span>${esc(U('placedDirection'))}：${esc(chosenObj ? chosenObj.label : '')}</span></p>` : ''}
    </section>`;
  }).join('');
  const target = a.targets[0];
  const placed = Object.keys(pl).find((cid) => pl[cid] === target.id) || null;
  const targetHtml = `<div class="slot ${placed ? 'is-filled' : ''}" data-drop-target="true" data-target-id="${target.id}">
    <button class="slot-hit" data-action="target-click" data-target-id="${target.id}" data-testid="target-${target.id}" data-focus-id="target-${target.id}">
      <span class="slot-label">${esc(target.label)}</span>
      ${placed
        ? `<span class="slot-card"><span class="card-icon" aria-hidden="true">${cardIconSvg(cardIconKey(scene.id, placed))}</span><span>${esc(placedCardText(scene, placed))}</span><span class="check-badge">${iconSvg('check', 15)}<span>${esc(T('UI.placed').text)}</span></span></span>`
        : `<span class="slot-empty">${draft ? '点击放入所选卡片' : '先选冲洗卡，再点这里'}</span>`}
    </button>
    ${placed ? `<button class="undo-btn" data-action="card-remove" data-card-id="${placed}" data-testid="remove-${placed}" data-focus-id="remove-${placed}">${iconSvg('close', 15)}<span>${esc(T('UI.undoCard').text)}</span></button>` : ''}
  </div>`;
  return `<div class="fixed-steps" aria-label="已放好的准备步骤">${fixed}</div>
    <div class="direction-grid">${regions}</div>
    <div class="board-divider" aria-hidden="true"></div>
    ${cardRackHtml(scene, progress, draft)}
    <div class="slot-list">${targetHtml}</div>`;
}

function timelineBoardHtml(scene, progress) {
  const a = scene.action;
  const events = a.events || [];
  const advanced = Array.isArray(progress.advancedEvents) ? progress.advancedEvents : [];
  const curIdx = advanced.length;
  const current = curIdx < events.length ? events[curIdx] : null;
  const selId = current ? progress.eventSelections?.[current.id] : null;
  const selChoice = current ? current.choices.find((c) => c.id === selId) : null;
  const steps = events.map((ev, i) => {
    const done = advanced.includes(ev.id);
    const isCur = i === curIdx;
    return `<li class="tl-step ${done ? 'is-done' : ''} ${isCur ? 'is-current' : ''}" data-testid="event-step-${ev.id}" ${isCur ? 'aria-current="step"' : ''}>
      <span class="tl-step-dot" aria-hidden="true">${done ? iconSvg('check', 14) : i + 1}</span>
      <span class="tl-step-time">${esc(ev.time)}</span>
      <span class="tl-step-label">${esc(ev.label)}</span>
    </li>`;
  }).join('');
  const notes = advanced.map((id) => {
    const ev = events.find((e) => e.id === id);
    return ev?.afterComplete?.text ? `<p class="tl-after" data-testid="after-${id}">${iconSvg('check', 16)}<span>${esc(ev.afterComplete.text)}</span></p>` : '';
  }).join('');
  let panel = '';
  if (current) {
    panel = `<section class="event-panel" data-testid="current-event" data-event-id="${current.id}" aria-labelledby="event-heading">
      <p class="eyebrow">${esc(current.time)} · ${esc(current.label)}</p>
      <h3 id="event-heading" tabindex="-1" data-focus-id="event-heading">${esc(current.time)} ${esc(current.label)}</h3>
      <div class="event-choices" role="group" aria-label="${esc(current.time)}行动选择">
        ${current.choices.map((c) => {
          const chosen = selId === c.id;
          const letter = c.id.split('.').pop();
          return `<button class="event-choice ${chosen ? 'is-selected' : ''}" data-action="event-select" data-event-id="${current.id}" data-choice-id="${c.id}" data-testid="event-choice-${c.id}" data-focus-id="event-choice-${c.id}" aria-pressed="${chosen}" ${selChoice ? 'disabled' : ''}>
            <span class="choice-letter" aria-hidden="true">${esc(letter)}</span>
            <span class="choice-text">${esc(c.text)}</span>
            <span class="choice-check" aria-hidden="true">${chosen ? iconSvg('check', 18) : ''}</span>
          </button>`;
        }).join('')}
      </div>
      ${selChoice
        ? `<div class="event-feedback" data-testid="event-feedback"><p>${iconSvg('check', 16)}<span>${esc(selChoice.feedback)}</span></p><button class="btn btn-primary btn-block" data-action="event-advance" data-testid="event-advance" data-focus-id="event-advance">${esc(a.advanceLabel)}${iconSvg('arrowRight', 18)}</button></div>`
        : `<p class="timeline-hint">${esc(a.instruction)}</p>`}
    </section>`;
  } else {
    const last = events[events.length - 1];
    panel = `<div class="event-complete" data-testid="timeline-complete"><p>${iconSvg('check', 18)}<span>${esc(last?.afterComplete?.text || a.confirmLabel)}</span></p></div>`;
  }
  return `<div class="timeline-wrap">
    <ol class="timeline-steps" aria-label="题目行程">${steps}</ol>
    ${notes ? `<div class="timeline-notes">${notes}</div>` : ''}
    ${panel}
  </div>`;
}

function actionMessageHtml(msg) {
  if (!msg) return '';
  const kind = msg.type === 'error' ? 'is-error' : msg.type === 'success' ? 'is-success' : 'is-info';
  return `<div class="action-message ${kind}" id="action-message" tabindex="-1" data-testid="action-message" data-focus-id="action-message" role="${msg.type === 'error' ? 'alert' : 'status'}">
    <span aria-hidden="true">${iconSvg(msg.type === 'error' ? 'info' : msg.type === 'success' ? 'check' : 'info', 18)}</span>
    <p>${esc(msg.text)}</p>
  </div>`;
}

function actHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const a = scene.action;
  if (!act.actionProgress[scene.id]) act.actionProgress[scene.id] = defaultActionProgress(scene);
  const progress = act.actionProgress[scene.id];
  const complete = isActionComplete(scene, progress);
  const draft = S.transient.cardDraft;
  const msg = S.transient.actionMessage;
  let board = '';
  if (a.kind === 'timeline') board = timelineBoardHtml(scene, progress);
  else if (a.kind === 'sort') board = groupsBoardHtml(scene, progress, draft);
  else if (a.kind === 'tray' && a.mode === 'keep') board = groupsBoardHtml(scene, progress, draft);
  else if (a.kind === 'tray' && a.mode === 'order') board = orderBoardHtml(scene, progress, draft);
  else if (a.kind === 'tray' && a.mode === 'direction') board = directionBoardHtml(scene, progress, draft);
  const boardHint = a.kind === 'timeline'
    ? '按题目顺序处理当前事件，再推进到下一段行程。时间不会随现实时钟前进。'
    : draft
      ? `${U('selectedCardHint')}（${placedCardText(scene, draft) || draft}）`
      : U('pickCardHint');
  const inner = `
    ${sceneHeaderHtml(scene)}
    ${actThumbHtml(scene)}
    ${dialogueLineHtml('shenzhixia', a.instruction, { testid: 'action-instruction', className: 'action-guide' })}
    ${tutorialHtml()}
    <section class="action-board" data-testid="act-board" data-action-kind="${esc(a.kind)}" data-action-mode="${esc(a.mode)}" aria-labelledby="action-title">
      <div class="action-head">
        <h2 id="action-title" tabindex="-1" data-focus-id="act-heading" data-testid="action-title">${esc(a.title)}</h2>
        <p class="action-hint" data-testid="action-hint">${esc(boardHint)}</p>
      </div>
      ${actionMessageHtml(msg)}
      ${board}
      <p class="action-incomplete ${complete ? 'is-ready' : ''}" data-testid="action-status">${complete ? `${iconSvg('check', 16)}<span>可以确认了</span>` : `${iconSvg('info', 16)}<span>${esc(a.incompleteMessage)}</span>`}</p>
      <button class="btn btn-primary btn-block" data-action="confirm-action" data-testid="confirm-action" data-focus-id="confirm-action" ${complete ? '' : 'disabled'}>${iconSvg('check', 20)}<span>${esc(a.confirmLabel)}</span></button>
      <details class="boundaries"><summary>说明与边界</summary><ul>${(a.boundaries || []).map((b) => `<li>${esc(b)}</li>`).join('')}</ul></details>
    </section>`;
  return gameShell(inner, act);
}

function explainHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const diagram = S.diagramById[scene.diagramId];
  const card = S.content.knowledgeCards.find((k) => k.id === scene.reward.knowledgeId);
  const pract = isPractice();
  const inner = `
    ${sceneHeaderHtml(scene)}
    ${tutorialHtml()}
    <section class="explain-card" aria-labelledby="explain-title">
      <p class="eyebrow">${pract ? esc(U('practiceInProgress')) : '今天做对了'}</p>
      <h2 id="explain-title" tabindex="-1" data-focus-id="explain-heading" data-testid="explain-heading">${esc(card ? card.title : scene.title)}</h2>
      ${rewardPreviewHtml(scene)}
      <div class="completion-box" data-testid="completion-feedback">
        <p>${esc(scene.completionFeedback.text)}</p>
        <div class="source-row">${sourceButton(scene.completionFeedback.claimIds, scene.completionFeedback.sourceIds, 'explain-source', 'explain-source')}</div>
      </div>
      ${renderDiagram(diagram, { forceError: S.diagramForceError })}
      <p class="diagnosis-note">${iconSvg('info', 16)}<span>${esc(T('UI.noDiagnosis').text)}</span></p>
      <button class="btn btn-primary btn-block" data-action="explain-continue" data-testid="explain-continue" data-focus-id="explain-continue">${iconSvg(pract ? 'arrowRight' : 'star', 20)}<span>${esc(pract ? U('continue') : T('UI.feedbackNext').text)}</span></button>
      ${pract ? `<p class="note-line">${esc(T('UI.practice').text)}</p>` : ''}
    </section>`;
  return gameShell(inner, act);
}

function sceneCompleteHtml() {
  const act = activeState();
  const scene = currentScene(act);
  const bridge = scene.bridge;
  if (!bridge) return transferHtml();
  const inner = `
    ${sceneHeaderHtml(scene)}
    ${actThumbHtml(scene)}
    <section class="bridge-card" data-testid="scene-complete">
      <span class="feedback-tag">${iconSvg('check', 17)}<span>${esc(U('sceneDone'))}</span></span>
      ${dialogueLineHtml(bridge.speakerId, bridge.text, { testid: 'bridge-line' })}
      <button class="btn btn-primary btn-block" data-action="scene-complete-next" data-testid="scene-complete-next" data-focus-id="scene-complete-next">${iconSvg('arrowRight', 20)}<span>${esc(U('nextScene'))}</span></button>
    </section>`;
  return gameShell(inner, act);
}

function transferProgressText(run) {
  const total = S.content.transfer.questions.length;
  const n = Math.min((run.transfer?.index || 0) + 1, total);
  return tpl(U('transferProgress'), { n });
}

function transferHtml() {
  const run = S.run;
  const tr = S.content.transfer;
  const state = run.transfer || { index: 0, firstChoices: {}, latestChoices: {}, completed: [] };
  const qIndex = state.index;
  const questions = tr.questions;
  const q = questions[qIndex];
  const header = `<header class="scene-header">
    <p class="eyebrow">${esc(transferProgressText(run))}</p>
    <h1 class="scene-title" id="transfer-title" tabindex="-1" data-testid="transfer-title" data-focus-id="transfer-title">${esc(tr.title)}</h1>
  </header>`;
  let body = '';
  if (!run.transferIntroSeen) {
    body = `<section class="transfer-intro-card" data-testid="transfer-intro">
      ${dialogueLineHtml(tr.intro.speakerId, tr.intro.text, { testid: 'transfer-intro-line' })}
      <button class="btn btn-primary btn-block" data-action="transfer-intro-continue" data-testid="transfer-intro-continue" data-focus-id="transfer-intro-continue">${iconSvg('arrowRight', 20)}<span>${esc(U('continue'))}</span></button>
    </section>`;
  } else if (!q) {
    body = `<p class="note-line">正在进入结局…</p>`;
  } else {
    const latestId = state.latestChoices?.[q.id];
    const latest = q.choices.find((c) => c.id === latestId);
    if (latest) {
      const ok = Boolean(latest.appropriate);
      body = `<section class="decision-card transfer-card" data-testid="transfer-question-card">
        <p class="eyebrow">${esc(tr.questions[qIndex].id === undefined ? '' : `情境 ${qIndex + 1}`)}</p>
        <h2 tabindex="-1" data-testid="transfer-question">${esc(q.question)}</h2>
        <p class="chosen-line"><span class="mini-label">你的选择</span>${esc(latest.text)}</p>
        <section class="feedback-card ${ok ? 'is-ok' : 'is-adjust'}" tabindex="-1" data-testid="transfer-feedback" data-focus-id="transfer-feedback">
          <span class="feedback-tag">${iconSvg(ok ? 'check' : 'info', 17)}<span>${esc(ok ? U('feedbackKindOk') : U('feedbackKindAdjust'))}</span></span>
          <p class="feedback-text">${esc(latest.feedback)}</p>
          <div class="source-row">${sourceButton(latest.claimIds, latest.sourceIds, 'transfer-source', 'transfer-source')}</div>
        </section>
        ${ok
          ? `<button class="btn btn-primary btn-block" data-action="transfer-next" data-testid="transfer-next" data-focus-id="transfer-next">${iconSvg('arrowRight', 20)}<span>${esc(tr.nextLabel)}</span></button>`
          : `<button class="btn btn-secondary btn-block" data-action="transfer-retry" data-testid="transfer-retry" data-focus-id="transfer-retry">${iconSvg('reload', 20)}<span>${esc(tr.retryLabel)}</span></button>`}
      </section>`;
    } else {
      body = `<section class="decision-card transfer-card" data-testid="transfer-question-card">
        <p class="eyebrow">${esc(`情境 ${qIndex + 1}`)}</p>
        <h2 tabindex="-1" data-testid="transfer-question" data-focus-id="transfer-question">${esc(q.question)}</h2>
        <div class="choice-list transfer-choices" role="group" aria-label="二选一">
          ${q.choices.map((c) => `<button class="choice-card" data-action="transfer-choose" data-qid="${q.id}" data-choice-id="${c.id}" data-testid="transfer-choice-${c.id}" data-focus-id="transfer-choice-${c.id}">
            <span class="choice-letter" aria-hidden="true">${esc(c.id.split('.').pop())}</span>
            <span class="choice-text">${esc(c.text)}</span>
            <span class="choice-check" aria-hidden="true">${iconSvg('arrowRight', 18)}</span>
          </button>`).join('')}
        </div>
        <p class="choose-hint">每题先选一个，再查看反馈；首选只记第一次。</p>
      </section>`;
    }
  }
  return gameShell(`${header}${body}`, run);
}

function endingHtml() {
  const run = S.run;
  const ending = S.content.ending;
  const asset = S.artById[ending.artAssetId];
  const art = asset && !S.assetErrors.has(ending.artAssetId)
    ? `<figure class="scene-art-card"><div class="scene-art" data-testid="ending-art" data-asset-id="${esc(ending.artAssetId)}"><img src="${assetSrc(asset)}" alt="${esc(asset.alt)}" data-asset-id="${esc(ending.artAssetId)}" draggable="false" decoding="async"></div></figure>`
    : asset ? assetErrorBlock(ending.artAssetId, asset) : '';
  const inner = `
    <header class="scene-header">
      <p class="eyebrow">${esc(U('commonEnding'))}</p>
      <h1 class="scene-title" id="ending-title" tabindex="-1" data-testid="ending-title" data-focus-id="ending-title">${esc(U('commonEnding'))}</h1>
    </header>
    ${art}
    <section class="ending-card" data-testid="ending-dialogues">
      ${ending.dialogues.map((d, i) => dialogueLineHtml(d.speakerId, d.text, { testid: `ending-line-${i + 1}` })).join('')}
      <button class="btn btn-primary btn-block" data-action="ending-continue" data-testid="ending-continue" data-focus-id="ending-continue">${iconSvg('star', 20)}<span>${esc(ending.continueButton.text)}</span></button>
    </section>`;
  return gameShell(inner, run);
}

function deriveStats(run) {
  const c = S.content;
  const completed = c.scenes.filter((s) => run.completedScenes.includes(s.id));
  const stamps = completed.length;
  const currentK = [];
  for (const s of completed) {
    if (!currentK.includes(s.reward.knowledgeId)) currentK.push(s.reward.knowledgeId);
  }
  const knowledge = currentK.length;
  let firstDecisions = 0;
  for (const s of c.scenes) {
    const cid = run.firstChoices?.[s.id];
    if (cid && s.choices.some((ch) => ch.id === cid && ch.appropriate)) firstDecisions += 1;
  }
  let transferCorrect = 0;
  for (const q of c.transfer.questions) {
    const cid = run.transfer?.firstChoices?.[q.id];
    if (cid && q.choices.some((ch) => ch.id === cid && ch.appropriate)) transferCorrect += 1;
  }
  const correctedScenes = completed.filter((s) => {
    const cid = run.firstChoices?.[s.id];
    if (!cid) return false;
    const ch = s.choices.find((x) => x.id === cid);
    return ch && !ch.appropriate;
  }).map((s) => s.id);
  const total = firstDecisions + transferCorrect;
  const bands = c.summary.assessment.bands || [];
  const band = bands.find((b) => total >= b.minInclusive && total <= b.maxInclusive) || bands[0];
  const mastered = correctedScenes.length === 0 && transferCorrect === 3;
  const reviewKnowledgeIds = [];
  if (!mastered) {
    for (const sid of correctedScenes) {
      for (const kid of c.summary.reviewSuggestions.sceneReviewMap[sid] || []) {
        if (!reviewKnowledgeIds.includes(kid)) reviewKnowledgeIds.push(kid);
      }
    }
    for (const q of c.transfer.questions) {
      const cid = run.transfer?.firstChoices?.[q.id];
      const ch = cid ? q.choices.find((x) => x.id === cid) : null;
      if (ch && !ch.appropriate) {
        for (const kid of c.summary.reviewSuggestions.transferReviewMap[q.id] || []) {
          if (!reviewKnowledgeIds.includes(kid)) reviewKnowledgeIds.push(kid);
        }
      }
    }
  }
  return {
    stamps,
    knowledge,
    firstDecisions,
    transferCorrect,
    total,
    assessmentId: band.id,
    assessmentText: band.text,
    correctedScenes,
    currentKnowledgeIds: currentK,
    reviewKnowledgeIds,
    mastered,
    suggestionText: mastered ? c.summary.reviewSuggestions.masteredText : c.summary.reviewSuggestions.otherText,
  };
}

function summarySnapshot(run) {
  const d = deriveStats(run);
  return {
    runId: run.id,
    stats: { stamps: d.stamps, knowledge: d.knowledge, firstDecisions: d.firstDecisions, transferCorrect: d.transferCorrect },
    total: d.total,
    assessmentId: d.assessmentId,
    correctedScenes: [...d.correctedScenes],
    reviewKnowledgeIds: [...d.reviewKnowledgeIds],
    completedAt: new Date().toISOString(),
  };
}

function summaryHtml() {
  const run = S.run;
  const sum = S.content.summary;
  const d = deriveStats(run);
  const endingAsset = S.artById[S.content.ending.artAssetId];
  const art = endingAsset && !S.assetErrors.has(S.content.ending.artAssetId)
    ? `<figure class="scene-art-card summary-hero"><div class="scene-art" data-testid="summary-art" data-asset-id="${esc(S.content.ending.artAssetId)}"><img src="${assetSrc(endingAsset)}" alt="${esc(endingAsset.alt)}" data-asset-id="${esc(S.content.ending.artAssetId)}" draggable="false" decoding="async"></div></figure>`
    : endingAsset ? assetErrorBlock(S.content.ending.artAssetId, endingAsset) : '';
  const statsHtml = sum.stats.map((st) => {
    const val = d[st.id];
    const label = st.template.replace(`{${st.id}}`, String(val));
    return `<div class="stat-card" data-testid="stat-${esc(st.id)}"><span class="stat-value" aria-hidden="true">${val}</span><span class="stat-label">${esc(label)}</span></div>`;
  }).join('');
  const stampsHtml = S.content.scenes.map((s) => {
    const earned = run.completedScenes.includes(s.id);
    return `<div class="stamp-slot ${earned ? 'is-earned' : ''}" data-testid="stamp-${s.id}">
      <span class="stamp-medallion" aria-hidden="true">${earned ? stampIconSvg(s.reward.stampId, 30) : iconSvg('lock', 24)}</span>
      <span class="stamp-name">${esc(s.reward.stampLabel)}</span>
      <span class="stamp-state">${esc(earned ? U('learnedLabel') : U('notEarned'))}</span>
    </div>`;
  }).join('');
  const knowledgeHtml = S.content.knowledgeCards.map((k, i) => {
    const has = d.currentKnowledgeIds.includes(k.id);
    const recommend = d.reviewKnowledgeIds.includes(k.id);
    return `<button class="knowledge-line ${recommend ? 'is-recommended' : ''}" data-action="summary-open-card" data-kid="${k.id}" data-testid="summary-knowledge-${k.id}" data-focus-id="summary-knowledge-${k.id}">
      <span class="k-index" aria-hidden="true">${i + 1}</span>
      <span class="k-title">${esc(k.title)}</span>
      <span class="k-state">${has ? iconSvg('check', 15) : ''}<span>${esc(has ? U('learnedLabel') : U('notEarned'))}</span>${recommend ? `<span class="review-badge">${esc(U('recommendedReview'))}</span>` : ''}</span>
      <span class="k-open" aria-hidden="true">${iconSvg('arrowRight', 16)}</span>
    </button>`;
  }).join('');
  const outcomesHtml = S.content.scenes.map((s) => {
    const done = run.completedScenes.includes(s.id);
    if (!done) return '';
    const cid = run.firstChoices?.[s.id];
    const ch = cid ? s.choices.find((x) => x.id === cid) : null;
    const label = ch && ch.appropriate ? sum.sceneOutcomeLabels.firstAppropriate : sum.sceneOutcomeLabels.corrected;
    return `<div class="outcome-row" data-testid="outcome-${s.id}"><span class="outcome-title">${esc(s.title)}</span><span class="outcome-label ${ch && ch.appropriate ? 'is-first' : 'is-corrected'}">${esc(label)}</span></div>`;
  }).join('');
  const reviewHtml = d.mastered
    ? `<p class="review-text" data-testid="review-suggestion">${esc(d.suggestionText)}</p>`
    : `<p class="review-text" data-testid="review-suggestion">${esc(d.suggestionText)}</p>
      ${d.reviewKnowledgeIds.length ? `<div class="review-chips" data-testid="review-chips">${d.reviewKnowledgeIds.map((kid) => {
        const k = S.content.knowledgeCards.find((x) => x.id === kid);
        return `<button class="chip-btn" data-action="summary-open-card" data-kid="${kid}" data-testid="review-chip-${kid}" data-focus-id="review-chip-${kid}">${iconSvg('book', 15)}<span>${esc(k ? k.title : kid)}</span></button>`;
      }).join('')}</div>` : ''}`;
  const buttons = {};
  for (const b of sum.buttons) buttons[b.id] = b;
  const inner = `
    ${art}
    <header class="scene-header summary-header">
      <p class="eyebrow">${iconSvg('star', 15)}<span>${esc(T('UI.summaryLearningRecord').text)}</span></p>
      <h1 class="scene-title" id="summary-title" tabindex="-1" data-testid="summary-title" data-focus-id="summary-title">${esc(sum.title)}</h1>
    </header>
    <section class="summary-card" data-testid="summary-card">
      <div class="assessment-card" data-testid="assessment"><span class="mini-label">学习评语</span><p>${esc(d.assessmentText)}</p></div>
      <p class="summary-footnote">${esc(sum.footnote)}</p>
      <div class="stats-grid" aria-label="本轮统计">${statsHtml}</div>
      <section class="summary-section" aria-labelledby="checklist-title">
        <h2 id="checklist-title">${esc(U('checklistTitle'))}</h2>
        <div class="stamps-grid">${stampsHtml}</div>
      </section>
      <section class="summary-section" aria-labelledby="outcomes-title">
        <h2 id="outcomes-title">逐幕记录</h2>
        <div class="outcomes-list">${outcomesHtml}</div>
      </section>
      <section class="summary-section" aria-labelledby="knowledge-list-title">
        <h2 id="knowledge-list-title">${esc(U('knowledgeListTitle'))}</h2>
        <div class="knowledge-lines">${knowledgeHtml}</div>
      </section>
      <section class="summary-section review-section" aria-labelledby="review-title">
        <h2 id="review-title">${esc(U('reviewCard'))}</h2>
        ${reviewHtml}
        ${!d.mastered && !d.reviewKnowledgeIds.length ? `<p class="note-line">${esc(U('noReviewCards'))}</p>` : ''}
      </section>
      <div class="summary-actions">
        <button class="btn btn-secondary" data-action="summary-review" data-testid="summary-review" data-focus-id="summary-review">${iconSvg('book', 18)}<span>${esc(buttons.review?.text || '重看知识')}</span></button>
        <button class="btn btn-secondary" data-action="summary-practice" data-testid="summary-practice" data-focus-id="summary-practice">${iconSvg('star', 18)}<span>${esc(buttons.practice?.text || '选一幕再练')}</span></button>
        <button class="btn btn-secondary" data-action="summary-restart" data-testid="summary-restart" data-focus-id="summary-restart">${iconSvg('reload', 18)}<span>${esc(buttons.restart?.text || '再过一天')}</span></button>
        <button class="btn btn-primary" data-action="summary-home" data-testid="summary-home" data-focus-id="summary-home">${iconSvg('home', 18)}<span>${esc(buttons.home?.text || '返回首页')}</span></button>
      </div>
    </section>`;
  return gameShell(inner, run);
}

function practiceDoneHtml() {
  const scene = currentScene();
  const pd = T('UI.practiceDone');
  const inner = `<header class="scene-header">
    <p class="eyebrow">${iconSvg('check', 15)}<span>${esc(U('practiceDoneBadge'))}</span></p>
    <h1 class="scene-title" id="practice-done-title" tabindex="-1" data-testid="practice-done-title" data-focus-id="practice-done-title">${esc(scene ? scene.title : '')}</h1>
  </header>
  <section class="bridge-card practice-done-card" data-testid="practice-done">
    <p class="practice-done-text">${esc(pd.text)}</p>
    <p class="note-line">${esc(T('UI.practice').text)}</p>
    <button class="btn btn-primary btn-block" data-action="practice-return" data-testid="practice-return" data-focus-id="practice-return">${iconSvg('arrowRight', 20)}<span>${esc(pd.buttons[0])}</span></button>
  </section>`;
  return gameShell(inner, S.practice);
}

function fatalHtml() {
  return `<main class="fatal-stage" role="alert"><div class="fatal-card"><h1>${esc(U('fatalError'))}</h1><button class="btn btn-primary" id="fatal-reload">${esc(U('reloadPage'))}</button></div></main>`;
}

function screenHtml() {
  if (!S.content) return fatalHtml();
  if (S.view === 'home' || !S.run) return homeHtml();
  const act = activeState();
  if (!act) return homeHtml();
  switch (act.phase) {
    case 'INTRO': return openingHtml();
    case 'OBSERVE': return observeHtml();
    case 'DECIDE': return decideHtml();
    case 'DECISION_FEEDBACK': return feedbackHtml();
    case 'ACT': return actHtml();
    case 'EXPLAIN': return explainHtml();
    case 'SCENE_COMPLETE': return sceneCompleteHtml();
    case 'TRANSFER': return transferHtml();
    case 'ENDING': return endingHtml();
    case 'SUMMARY': return summaryHtml();
    case 'PRACTICE_DONE': return practiceDoneHtml();
    default: return homeHtml();
  }
}

// ============ 覆盖层：暂停 / 知识手册 / 来源 / 设置 / 练习 / 重开 ============

function overlayHead(title, { backAction = null, close = true } = {}) {
  return `<div class="overlay-head">
    ${backAction ? `<button class="overlay-icon-btn" data-action="${backAction}" data-focus-id="overlay-back" aria-label="${esc(U('back'))}" data-testid="overlay-back">${iconSvg('back', 20)}<span>${esc(U('back'))}</span></button>` : '<span class="overlay-head-spacer"></span>'}
    <h2 id="overlay-title" tabindex="-1" data-autofocus data-testid="overlay-title">${esc(title)}</h2>
    ${close ? `<button class="overlay-icon-btn" data-action="close-overlay" data-focus-id="overlay-close" aria-label="${esc(U('close'))}" data-testid="overlay-close">${iconSvg('close', 20)}</button>` : '<span class="overlay-head-spacer"></span>'}
  </div>`;
}

function pauseOverlayHtml() {
  const pause = T('UI.pause');
  const btns = pause.buttons || [];
  const pract = isPractice();
  const available = allowedPracticeScenes();
  return `${overlayHead(pause.text)}
    <div class="pause-actions">
      ${pract ? `
        <button class="btn btn-primary" data-action="close-overlay" data-testid="pause-continue" data-focus-id="pause-continue">${iconSvg('arrowRight', 18)}<span>${esc(btns[0] || '继续')}</span></button>
        <button class="btn btn-secondary" data-action="exit-practice" data-testid="pause-exit-practice" data-focus-id="pause-exit-practice">${iconSvg('back', 18)}<span>${esc(U('exitPractice'))}</span></button>
        <button class="btn btn-secondary" data-action="pause-knowledge" data-testid="pause-knowledge" data-focus-id="pause-knowledge">${iconSvg('book', 18)}<span>${esc(btns[1] || '知识手册')}</span></button>
        <button class="btn btn-secondary" data-action="pause-settings" data-testid="pause-settings" data-focus-id="pause-settings">${iconSvg('settings', 18)}<span>${esc(btns[2] || '声音与显示')}</span></button>
      ` : `
        <button class="btn btn-primary" data-action="close-overlay" data-testid="pause-continue" data-focus-id="pause-continue">${iconSvg('arrowRight', 18)}<span>${esc(btns[0] || '继续')}</span></button>
        <button class="btn btn-secondary" data-action="pause-knowledge" data-testid="pause-knowledge" data-focus-id="pause-knowledge">${iconSvg('book', 18)}<span>${esc(btns[1] || '知识手册')}</span></button>
        <button class="btn btn-secondary" data-action="pause-settings" data-testid="pause-settings" data-focus-id="pause-settings">${iconSvg('settings', 18)}<span>${esc(btns[2] || '声音与显示')}</span></button>
        <button class="btn btn-secondary" data-action="pause-home" data-testid="pause-home" data-focus-id="pause-home">${iconSvg('home', 18)}<span>${esc(btns[3] || '回到首页')}</span></button>
        <div class="pause-divider" aria-hidden="true"></div>
        <button class="btn btn-ghost" data-action="practice-entry" data-testid="pause-practice" data-focus-id="pause-practice" ${available.length ? '' : 'disabled'}>${iconSvg('star', 18)}<span>${esc(U('practiceEntry'))}</span></button>
        ${available.length ? '' : `<p class="field-note">${esc(U('noScenePractice'))}</p>`}
      `}
    </div>
    <p class="field-note">${esc(S.storageAvailable ? U('savedNote') : U('memoryNote'))}</p>
    <p class="field-note">${iconSvg('mute', 14)} ${esc(U('audioPendingShort'))}</p>`;
}

function knowledgeOverlayHtml(ov) {
  const cards = S.content.knowledgeCards;
  if (!ov.cardId) {
    const list = cards.map((k, i) => {
      const unlocked = S.unlockedKnowledge.includes(k.id);
      return `<button class="knowledge-item" data-action="knowledge-open-card" data-kid="${k.id}" data-testid="knowledge-card-${k.id}" data-focus-id="knowledge-card-${k.id}">
        <span class="k-index" aria-hidden="true">${i + 1}</span>
        <span class="k-main"><strong>${esc(k.title)}</strong><span class="k-status">${unlocked ? iconSvg('check', 15) : iconSvg('book', 15)}<span>${esc(unlocked ? U('learnedLabel') : U('previewLabel'))}</span></span></span>
        <span class="k-chevron" aria-hidden="true">${iconSvg('arrowRight', 18)}</span>
      </button>`;
    }).join('');
    return `${overlayHead(S.content.home.knowledgeLabel)}
      <p class="overlay-desc">正文与边界全部保存在本地；未学卡可预习，预习不产生印章或完成记录。</p>
      <div class="knowledge-list">${list}</div>
      <button class="btn btn-secondary btn-block" data-action="close-overlay" data-testid="knowledge-return" data-focus-id="knowledge-return">${iconSvg('back', 18)}<span>${esc(cards[0]?.returnLabel || '回到刚才')}</span></button>`;
  }
  const card = cards.find((k) => k.id === ov.cardId);
  if (!card) return knowledgeOverlayHtml({ ...ov, cardId: null });
  const unlocked = S.unlockedKnowledge.includes(card.id);
  const orgs = (card.sourceIds || []).map((id) => S.sourceById[id]?.organization).filter(Boolean);
  return `${overlayHead(S.content.home.knowledgeLabel, { backAction: 'knowledge-list-back' })}
    <article class="knowledge-detail" data-testid="knowledge-detail-${esc(card.id)}">
      <div class="knowledge-title-row"><h3 tabindex="-1" data-autofocus data-testid="knowledge-detail-title">${esc(card.title)}</h3><span class="k-status ${unlocked ? 'is-learned' : 'is-preview'}">${unlocked ? iconSvg('check', 15) : iconSvg('book', 15)}<span>${esc(unlocked ? U('learnedLabel') : U('previewLabel'))}</span></span></div>
      ${!unlocked ? `<p class="preview-note">${iconSvg('info', 16)}<span>${esc(T('UI.masteryPreview').text)}</span></p>` : ''}
      <p class="knowledge-body">${esc(card.body)}</p>
      <div class="boundary-box"><span class="mini-label">边界</span><p>${esc(card.boundary)}</p></div>
      ${orgs.length ? `<p class="k-source-orgs"><strong>来源机构：</strong>${esc(orgs.join('；'))}</p>` : ''}
      <div class="source-row">${sourceButton(card.claimIds, card.sourceIds, 'knowledge-source', 'knowledge-source')}</div>
      <button class="btn btn-primary btn-block" data-action="close-overlay" data-testid="knowledge-return" data-focus-id="knowledge-return">${iconSvg('back', 18)}<span>${esc(card.returnLabel || '回到刚才')}</span></button>
    </article>`;
}

function sourcesOverlayHtml(ov) {
  const claimIds = (ov.claimIds || []).filter((id) => S.claimById[id]);
  const sourceIds = new Set((ov.sourceIds || []).filter((id) => S.sourceById[id]));
  for (const cid of claimIds) {
    for (const sid of S.claimById[cid].sourceIds || []) if (S.sourceById[sid]) sourceIds.add(sid);
  }
  const claims = claimIds.map((id) => S.claimById[id]);
  const sources = [...sourceIds].map((id) => S.sourceById[id]);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const claimsHtml = claims.length ? `<section class="source-section" aria-labelledby="claims-heading">
    <h3 id="claims-heading">${esc(U('sourceClaims'))}</h3>
    ${claims.map((c) => `<article class="claim-card" data-testid="claim-${c.id}">
      <p class="claim-copy">${esc(c.allowedCopy)}</p>
      <p class="claim-limit"><span class="mini-label">${esc(U('claimLimits'))}</span>${esc(c.limits)}</p>
      <p class="claim-meta">${esc(c.id)} · ${esc(U('sourceChecked'))} ${esc(c.checkedAt || '')}</p>
    </article>`).join('')}
  </section>` : '';
  const sourcesHtml = sources.length ? `<section class="source-section" aria-labelledby="sources-heading">
    <h3 id="sources-heading">${esc(U('sourceList'))}</h3>
    ${offline ? `<p class="offline-note">${iconSvg('info', 16)}<span>${esc(T('UI.offlineSource').text)}</span></p>` : ''}
    ${sources.map((s) => `<article class="source-card" data-testid="source-${s.id}">
      <p class="source-org">${esc(s.organization)}</p>
      <p class="source-title">${esc(s.title)}</p>
      <p class="source-meta">${esc(U('sourceChecked'))}：${esc(s.checkedAt || '')}</p>
      <p class="source-meta">${esc(U('sourceReviewed'))}：${esc(s.reviewedSection || '')}</p>
      <a class="source-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" data-testid="source-link-${s.id}">${iconSvg('source', 16)}<span>${esc(T('UI.sourceExternal').text)}</span></a>
    </article>`).join('')}
  </section>` : '';
  return `${overlayHead(T('UI.source').text)}
    ${offline ? `<p class="offline-note">${iconSvg('info', 16)}<span>${esc(T('UI.offlineSource').text)}</span></p>` : ''}
    <p class="overlay-desc">来源用于核对允许结论与边界；外部原文需要网络，本地知识卡可离线阅读。</p>
    <div class="sources-body">${claimsHtml}${sourcesHtml}</div>
    <button class="btn btn-secondary btn-block" data-action="close-overlay" data-testid="sources-back" data-focus-id="sources-back">${iconSvg('back', 18)}<span>${esc(U('back'))}</span></button>`;
}

function settingsOverlayHtml() {
  const ui = T('UI.settings');
  const ctrls = ui.controls || [];
  const musicCtrl = ctrls.find((c) => c.id === 'musicVolume') || { label: '背景音乐' };
  const sfxCtrl = ctrls.find((c) => c.id === 'sfxVolume') || { label: '交互音效' };
  const motionCtrl = ctrls.find((c) => c.id === 'reducedMotion') || { label: '减少动态效果' };
  const info = audioInfo();
  const musicPct = Math.round(S.settings.musicVolume * 100);
  const sfxPct = Math.round(S.settings.sfxVolume * 100);
  const off = resolvedReducedMotion();
  const statusCard = info.pending
    ? `<div class="audio-state-card" data-testid="audio-settings-status"><h3>${iconSvg('mute', 18)}<span>${esc(U('audioPendingTitle'))}</span></h3><p>${esc(U('audioPendingBody'))}</p></div>`
    : info.blocked
      ? `<div class="audio-state-card" data-testid="audio-settings-status"><h3>${iconSvg('mute', 18)}<span>${esc(U('audioPendingTitle'))}</span></h3><p>${esc(U('audioBlockedNote'))}</p></div>`
      : `<div class="audio-state-card" data-testid="audio-settings-status"><h3>${iconSvg('sound', 18)}<span>音频已接入</span></h3><p>${esc(info.short)}</p></div>`;
  return `${overlayHead(ui.text)}
    ${statusCard}
    <div class="settings-group">
      <div class="setting-row">
        <div class="setting-label-row"><label for="set-music">${esc(musicCtrl.label)}</label><output id="out-music" data-testid="out-music">${musicPct}%</output></div>
        <input id="set-music" type="range" min="0" max="100" step="5" value="${musicPct}" data-setting="musicVolume" data-testid="setting-musicVolume" aria-label="${esc(musicCtrl.label)}">
      </div>
      <div class="setting-row">
        <div class="setting-label-row"><label for="set-sfx">${esc(sfxCtrl.label)}</label><output id="out-sfx" data-testid="out-sfx">${sfxPct}%</output></div>
        <input id="set-sfx" type="range" min="0" max="100" step="5" value="${sfxPct}" data-setting="sfxVolume" data-testid="setting-sfxVolume" aria-label="${esc(sfxCtrl.label)}">
      </div>
      <div class="setting-row">
        <label class="check-row" for="set-motion"><input id="set-motion" type="checkbox" data-setting="reducedMotion" data-testid="setting-reducedMotion" ${off ? 'checked' : ''}><span class="check-ui" aria-hidden="true">${iconSvg('check', 15)}</span><span>${esc(motionCtrl.label)}</span></label>
        <p id="motion-note" class="field-note" data-testid="motion-note">${esc(motionModeNote())}</p>
      </div>
    </div>
    <div class="settings-actions">
      <button class="btn btn-secondary" data-action="toggle-audio" data-testid="settings-audio-toggle" data-focus-id="settings-audio-toggle">${iconSvg(S.settings.audioEnabled ? 'sound' : 'mute', 18)}<span>${esc(S.settings.audioEnabled ? U('turnSoundOff') : T('UI.audio').text)}</span></button>
      <button class="btn btn-secondary" data-action="settings-reset" data-testid="settings-reset" data-focus-id="settings-reset">${iconSvg('reload', 18)}<span>${esc(ui.buttons[0] || '恢复默认')}</span></button>
    </div>
    <p class="field-note">${esc(U('soundSettingsHint'))}</p>
    <button class="btn btn-primary btn-block" data-action="close-overlay" data-testid="settings-close" data-focus-id="settings-close">${iconSvg('check', 18)}<span>${esc(U('close'))}</span></button>`;
}

function practicePickerOverlayHtml() {
  const allowed = allowedPracticeScenes();
  const list = S.content.scenes.map((s, i) => {
    const ok = allowed.includes(s.id);
    return `<button class="practice-item ${ok ? '' : 'is-locked'}" data-action="practice-pick" data-scene-id="${s.id}" data-testid="practice-pick-${s.id}" data-focus-id="practice-pick-${s.id}" ${ok ? '' : 'disabled'}>
      <span class="k-index" aria-hidden="true">${i + 1}</span>
      <span class="practice-main"><strong>${esc(s.title)}</strong><span class="practice-sub">${esc(s.header)} · 印章：${esc(s.reward.stampLabel)}</span>${ok ? '' : `<span class="practice-lock">${iconSvg('lock', 14)}<span>${esc(U('practiceLocked'))}</span></span>`}</span>
      <span class="k-chevron" aria-hidden="true">${ok ? iconSvg('arrowRight', 18) : iconSvg('lock', 18)}</span>
    </button>`;
  }).join('');
  return `${overlayHead(U('practiceEntry'))}
    <p class="overlay-desc">${esc(T('UI.practice').text)}</p>
    ${!allowed.length ? `<p class="field-note">${esc(U('noScenePractice'))}</p>` : ''}
    <div class="practice-list">${list}</div>
    <button class="btn btn-secondary btn-block" data-action="close-overlay" data-testid="practice-cancel" data-focus-id="practice-cancel">${iconSvg('back', 18)}<span>${esc(U('back'))}</span></button>`;
}

function restartOverlayHtml() {
  const ui = T('UI.restart');
  return `${overlayHead(U('restartTitle'))}
    <p class="overlay-desc">${esc(ui.text)}</p>
    <div class="pause-actions">
      <button class="btn btn-primary" data-action="restart-confirm" data-testid="restart-confirm" data-focus-id="restart-confirm">${iconSvg('star', 18)}<span>${esc(ui.buttons[0])}</span></button>
      <button class="btn btn-secondary" data-action="close-overlay" data-testid="restart-cancel" data-focus-id="restart-cancel">${iconSvg('back', 18)}<span>${esc(ui.buttons[1])}</span></button>
    </div>`;
}

function overlayInner(ov) {
  switch (ov.type) {
    case 'pause': return pauseOverlayHtml();
    case 'knowledge': return knowledgeOverlayHtml(ov);
    case 'sources': return sourcesOverlayHtml(ov);
    case 'settings': return settingsOverlayHtml();
    case 'practicePicker': return practicePickerOverlayHtml();
    case 'restart': return restartOverlayHtml();
    default: return '';
  }
}

function overlayHtml(ov) {
  return `<div class="overlay-backdrop" data-overlay-type="${esc(ov.type)}">
    <section class="overlay-sheet" role="dialog" aria-modal="true" aria-labelledby="overlay-title" data-testid="overlay-${esc(ov.type)}">
      <div class="overlay-scroll">${overlayInner(ov)}</div>
    </section>
  </div>`;
}

// ============ 焦点、滚动、覆盖层栈与渲染 ============

function focusEl(idOrSelector, root = document) {
  if (!idOrSelector) return false;
  let el = null;
  if (typeof idOrSelector === 'string') {
    el = root.querySelector(`[data-focus-id="${idOrSelector.replace(/"/g, '\\"')}"]`);
    if (!el && root === document) el = document.getElementById(idOrSelector.replace(/^#/, ''));
  } else {
    el = idOrSelector;
  }
  if (!el) return false;
  try {
    el.focus({ preventScroll: true });
  } catch {
    try { el.focus(); } catch { /* noop */ }
  }
  return true;
}

function focusOverlayTop(preferredFocusId = null) {
  const top = S.overlays[S.overlays.length - 1];
  if (!top) return;
  if (preferredFocusId && focusEl(preferredFocusId, overlayRoot)) return;
  const autofocus = overlayRoot.querySelector('[data-autofocus]');
  if (autofocus) {
    try { autofocus.focus({ preventScroll: true }); } catch { autofocus.focus(); }
    return;
  }
  const first = overlayRoot.querySelector('.overlay-sheet button:not([disabled]), .overlay-sheet a[href], .overlay-sheet input:not([disabled])');
  if (first) first.focus({ preventScroll: true });
}

function currentFocusIdInOverlay() {
  const el = document.activeElement;
  if (!el) return null;
  return el.getAttribute?.('data-focus-id') || null;
}

function captureTopOverlayScroll() {
  const top = S.overlays[S.overlays.length - 1];
  if (!top) return;
  const sc = overlayRoot.querySelector('.overlay-scroll');
  if (sc) top.scrollTop = sc.scrollTop;
}

function pushOverlay(ov) {
  if (!S.overlays.length) {
    S.baseScrollY = window.scrollY;
    S.baseFocusId = document.activeElement?.getAttribute?.('data-focus-id') || null;
    document.documentElement.classList.add('has-overlay');
    app.setAttribute('inert', '');
    app.setAttribute('aria-hidden', 'true');
  } else {
    captureTopOverlayScroll();
    ov.openerFocusId = currentFocusIdInOverlay();
  }
  ov.scrollTop = 0;
  S.overlays.push(ov);
  overlayRoot.innerHTML = overlayHtml(ov);
  focusOverlayTop();
  updateAudioDesired();
}

function renderOverlays({ preferredFocusId = null, preserveScroll = true } = {}) {
  if (!S.overlays.length) {
    overlayRoot.innerHTML = '';
    document.documentElement.classList.remove('has-overlay');
    app.removeAttribute('inert');
    app.removeAttribute('aria-hidden');
    return;
  }
  const top = S.overlays[S.overlays.length - 1];
  const prev = preserveScroll ? top.scrollTop || 0 : 0;
  overlayRoot.innerHTML = overlayHtml(top);
  const sc = overlayRoot.querySelector('.overlay-scroll');
  if (sc) sc.scrollTop = prev;
  focusOverlayTop(preferredFocusId);
  updateAudioDesired();
}

function closeOverlay() {
  const popped = S.overlays.pop();
  if (!S.overlays.length) {
    overlayRoot.innerHTML = '';
    document.documentElement.classList.remove('has-overlay');
    app.removeAttribute('inert');
    app.removeAttribute('aria-hidden');
    const baseY = S.baseScrollY ?? 0;
    const baseFocus = S.baseFocusId;
    S.baseScrollY = null;
    S.baseFocusId = null;
    if (S.screenDirty) {
      S.screenDirty = false;
      renderScreen({ scroll: 'preserve', scrollY: baseY, focus: baseFocus });
    } else {
      window.scrollTo(0, baseY);
      if (baseFocus) focusEl(baseFocus);
    }
    updateAudioDesired();
    return;
  }
  const parent = S.overlays[S.overlays.length - 1];
  renderOverlays({ preferredFocusId: popped?.openerFocusId || null });
  updateAudioDesired();
}

function clearOverlaysForNavigation() {
  S.overlays = [];
  S.baseScrollY = null;
  S.baseFocusId = null;
  overlayRoot.innerHTML = '';
  document.documentElement.classList.remove('has-overlay');
  app.removeAttribute('inert');
  app.removeAttribute('aria-hidden');
}

function updateAudioDesired() {
  if (!S.audio || !S.settings) return;
  const id = desiredBgmId();
  if (id) S.audio.setBgm(id);
}

function desiredBgmId() {
  if (S.overlays.some((o) => o.type === 'knowledge')) return 'A_bgm_home';
  if (S.view === 'home') return 'A_bgm_home';
  const act = activeState();
  if (!act) return 'A_bgm_home';
  if (act.phase === 'INTRO') return 'A_bgm_home';
  if (['TRANSFER', 'ENDING', 'SUMMARY'].includes(act.phase)) return 'A_bgm_city';
  if (act.phase === 'PRACTICE_DONE') return S.practice ? S.sceneById[S.practice.sceneId]?.musicId || 'A_bgm_home' : 'A_bgm_home';
  const scene = S.sceneById[act.sceneId];
  return scene?.musicId || 'A_bgm_home';
}

function defaultFocusForState() {
  if (S.view === 'home') return 'home-main';
  const act = activeState();
  if (!act) return 'home-main';
  switch (act.phase) {
    case 'INTRO': return 'opening-next';
    case 'OBSERVE': return 'scene-title';
    case 'DECIDE': return 'decision-question';
    case 'DECISION_FEEDBACK': return 'feedback-box';
    case 'ACT': return 'act-heading';
    case 'EXPLAIN': return 'explain-heading';
    case 'SCENE_COMPLETE': return 'scene-title';
    case 'TRANSFER': return 'transfer-title';
    case 'ENDING': return 'ending-title';
    case 'SUMMARY': return 'summary-title';
    case 'PRACTICE_DONE': return 'practice-done-title';
    default: return 'scene-title';
  }
}

function renderScreen({ scroll = 'preserve', scrollY = null, focus = null } = {}) {
  if (!S.booted && !S.content) {
    app.innerHTML = fatalHtml();
    const btn = document.getElementById('fatal-reload');
    if (btn) btn.addEventListener('click', () => location.reload());
    return;
  }
  if (S.overlays.length) return;
  const prevY = scroll === 'preserve' ? (scrollY !== null ? scrollY : window.scrollY) : 0;
  try {
    app.innerHTML = screenHtml();
  } catch (err) {
    console.error('render failed', err);
    app.innerHTML = fatalHtml();
    const btn = document.getElementById('fatal-reload');
    if (btn) btn.addEventListener('click', () => location.reload());
    return;
  }
  window.scrollTo(0, scroll === 'top' ? 0 : prevY);
  if (focus) focusEl(focus);
  S.screenDirty = false;
  updateAudioDesired();
}

function screenKeyOf(act) {
  return `${S.view}|${act?.sceneId || ''}|${act?.phase || ''}|${isPractice() ? 'p' : 'm'}`;
}

function transition({ focus = null, audio = false } = {}) {
  S.transient.choiceDraft = null;
  S.transient.cardDraft = null;
  S.transient.actionMessage = null;
  S.transient.dragCardId = null;
  if (focus !== null) S.transient.observationSelected = null;
  renderScreen({ scroll: 'top', focus: focus || defaultFocusForState() });
  if (audio) S.audio.playSfx('A_transition');
}

function refresh({ focus = null, scroll = 'preserve' } = {}) {
  renderScreen({ scroll, focus: focus || null });
}

// ============ 存档 ============

function save() {
  S.revision += 1;
  const res = saveState({
    contentVersion: S.content.contentVersion,
    revision: S.revision,
    settings: S.settings,
    unlockedKnowledge: S.unlockedKnowledge,
    lastSummary: S.lastSummary,
    run: S.run,
    practice: S.practice,
  }, S.storageAvailable);
  if (!res.ok && S.storageAvailable) {
    S.storageAvailable = false;
    S.memoryOnly = true;
    if (!S.storageNoticeShown) {
      S.storageNoticeShown = true;
      S.notice = { kind: 'warn', text: T('UI.storageUnavailable').text };
      if (S.overlays.length) renderOverlays({ preserveScroll: true }); else renderScreen({ scroll: 'preserve' });
    }
  }
}

function allowedPracticeScenes() {
  const main = S.run;
  if (!main) return [];
  const completed = main.completedScenes || [];
  const current = main.phase !== 'INTRO' && main.phase !== 'SUMMARY' && main.sceneId ? [main.sceneId] : [];
  const allowed = new Set([...completed, ...current]);
  return S.content.scenes.map((s) => s.id).filter((id) => allowed.has(id));
}

function maybeTutorial(trigger) {
  const t = S.content.tutorials.find((x) => x.trigger === trigger);
  if (!t || S.tutorialsShown.has(t.id)) return;
  S.tutorialsShown.add(t.id);
  S.tutorial = { id: t.id, text: t.text };
}

function clearTutorial() {
  S.tutorial = null;
}

function resetTransientForScene() {
  S.transient.choiceDraft = null;
  S.transient.cardDraft = null;
  S.transient.observationSelected = null;
  S.transient.actionMessage = null;
  S.transient.dragCardId = null;
}

// ============ 动作处理 ============

function parseIds(value) {
  return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function openOverlaySafe(ov) {
  S.audio.playSfx('A_ui_tap');
  pushOverlay(ov);
}

function finishOpening() {
  const run = S.run;
  run.phase = 'OBSERVE';
  run.sceneId = S.content.scenes[0].id;
  if (!run.observed[run.sceneId]) run.observed[run.sceneId] = [];
  clearTutorial();
  resetTransientForScene();
  save();
  transition({ focus: 'scene-title', audio: true });
}

function startNewRun({ resetPrompt = false } = {}) {
  S.run = newRun(S.content);
  S.practice = null;
  S.view = 'game';
  S.transient = { choiceDraft: null, cardDraft: null, observationSelected: null, actionMessage: null, dragCardId: null };
  S.tutorial = null;
  if (resetPrompt) S.audioPromptDismissed = false;
  save();
  transition({ focus: 'opening-next', audio: true });
}

function updateActionMessage(type, text) {
  S.transient.actionMessage = { type, text };
}

function cardTargetValid(scene, card, targetId) {
  const a = scene.action;
  if (a.kind === 'tray' && a.mode === 'order') return card.targetId === targetId;
  if (a.kind === 'sort') return card.targetId === targetId;
  if (a.kind === 'tray' && a.mode === 'keep') return card.targetId === targetId;
  if (a.kind === 'tray' && a.mode === 'direction') return card.targetId === targetId;
  return false;
}

function nextActFocus(scene, progress) {
  const a = scene.action;
  if (a.kind === 'timeline') return isActionComplete(scene, progress) ? 'confirm-action' : 'event-heading';
  const placed = new Set(Object.keys(progress.placements || {}));
  const placerIds = a.kind === 'tray' && a.mode === 'direction' ? ['rinse'] : (a.cards || []).map((c) => c.id);
  if (a.kind === 'tray' && a.mode === 'direction') {
    const dirs = progress.directions || {};
    for (const r of a.regions) {
      if (!dirs[r.id]) return `direction-${r.id}-${r.correctDirection}`;
    }
  }
  const nextCard = placerIds.find((id) => !placed.has(id) && (a.kind !== 'tray' || a.mode !== 'order' || id !== 'scrub'));
  if (nextCard) return `card-${nextCard}`;
  if (isActionComplete(scene, progress)) return 'confirm-action';
  return 'act-heading';
}

function attemptPlace(cardId, targetId) {
  const act = activeState();
  const scene = currentScene(act);
  const a = scene.action;
  if (!a || a.kind === 'timeline') return;
  const progress = act.actionProgress[scene.id];
  if (!progress) return;
  progress.placements = progress.placements || {};
  const card = (a.cards || []).find((c) => c.id === cardId);
  const target = (a.targets || []).find((t) => t.id === targetId);
  if (!card || !target) return;
  const singleSlot = (a.kind === 'sort' || (a.kind === 'tray' && a.mode === 'keep')) ? false : true;
  const occupiedBy = singleSlot ? Object.keys(progress.placements).find((cid) => progress.placements[cid] === targetId && cid !== cardId) : null;
  if (occupiedBy) {
    S.transient.cardDraft = null;
    updateActionMessage('error', U('slotOccupied'));
    S.audio.playSfx('A_adjust');
    refresh({ focus: 'action-message' });
    return;
  }
  if (!cardTargetValid(scene, card, targetId)) {
    S.transient.cardDraft = null;
    updateActionMessage('error', card.errorMessage || a.incompleteMessage);
    S.audio.playSfx('A_adjust');
    refresh({ focus: 'action-message' });
    return;
  }
  progress.placements[cardId] = targetId;
  S.transient.cardDraft = null;
  updateActionMessage('success', `${T('UI.placed').text}：${card.text}`);
  save();
  S.audio.playSfx('A_place');
  refresh({ focus: nextActFocus(scene, progress) });
}

function handleTransferChoose(qid, choiceId) {
  const run = S.run;
  const q = S.content.transfer.questions.find((x) => x.id === qid);
  if (!q || !run || !run.transfer) return;
  const tr = run.transfer;
  if (tr.latestChoices[qid]) return;
  const chosen = q.choices.find((c) => c.id === choiceId);
  if (!chosen) return;
  if (tr.firstChoices[qid] === undefined) tr.firstChoices[qid] = choiceId;
  tr.latestChoices[qid] = choiceId;
  if (chosen.appropriate && !tr.completed.includes(qid)) tr.completed.push(qid);
  save();
  S.audio.playSfx(chosen.appropriate ? 'A_place' : 'A_adjust');
  transition({ focus: 'transfer-feedback' });
}

function enterSummary() {
  const run = S.run;
  const snapshot = summarySnapshot(run);
  S.lastSummary = snapshot;
  run.phase = 'SUMMARY';
  run.ending = run.ending || { dialogueIndex: 0 };
  resetTransientForScene();
  save();
  S.audio.playSfx('A_finish');
  transition({ focus: 'summary-title' });
}

function exitPractice() {
  S.practice = null;
  clearOverlaysForNavigation();
  resetTransientForScene();
  clearTutorial();
  save();
  transition({ focus: defaultFocusForState(), audio: true });
}

const ACTIONS = {
  'dismiss-notice': () => {
    S.notice = null;
    refresh({ focus: 'home-main' });
  },
  'dismiss-banner': () => {
    S.notice = null;
    refresh();
  },
  'dismiss-tutorial': () => {
    S.tutorial = null;
    refresh();
  },
  'retry-asset': (el) => {
    const id = el.dataset.assetId;
    if (!id) return;
    S.assetErrors.delete(id);
    S.assetRetries[id] = (S.assetRetries[id] || 0) + 1;
    refresh({ focus: `retry-asset-${id}` });
  },
  'home-start': () => {
    S.notice = null;
    startNewRun();
  },
  'home-continue': () => {
    if (!S.run) return;
    S.notice = null;
    S.view = 'game';
    S.audioPromptDismissed = true;
    transition({ focus: defaultFocusForState(), audio: false });
  },
  'open-knowledge': () => openOverlaySafe({ type: 'knowledge', cardId: null }),
  'open-settings': () => openOverlaySafe({ type: 'settings' }),
  'open-pause': () => openOverlaySafe({ type: 'pause' }),
  'open-sources': (el) => {
    openOverlaySafe({ type: 'sources', claimIds: parseIds(el.dataset.claimIds), sourceIds: parseIds(el.dataset.sourceIds) });
  },
  'audio-enable': () => {
    S.audioPromptDismissed = true;
    S.settings.audioEnabled = true;
    S.audio.unlock().then(() => {
      S.audio.setEnabled(true);
      S.audio.setVolumes(S.settings);
      updateAudioDesired();
    }).catch(() => {});
    save();
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: 'opening-next' });
  },
  'audio-keep-muted': () => {
    S.audioPromptDismissed = true;
    S.settings.audioEnabled = false;
    S.audio.setEnabled(false);
    save();
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: 'opening-next' });
  },
  'opening-next': () => {
    const run = S.run;
    const dialogues = S.content.opening.dialogues;
    if (!run) return;
    if ((run.openingIndex || 0) < dialogues.length - 1) {
      run.openingIndex = (run.openingIndex || 0) + 1;
      save();
      S.audio.playSfx('A_ui_tap');
      refresh({ focus: 'opening-next' });
    } else {
      finishOpening();
    }
  },
  observe: (el) => {
    const act = activeState();
    const scene = currentScene(act);
    const obsId = el.dataset.obsId;
    const obs = scene.observations.find((o) => o.id === obsId);
    if (!obs) return;
    const listKey = scene.id;
    const arr = Array.isArray(act.observed[listKey]) ? act.observed[listKey] : [];
    if (!arr.includes(obsId)) {
      arr.push(obsId);
      act.observed[listKey] = arr;
      if (arr.length === 1 && !S.tutorialsShown.has('T1')) maybeTutorial('firstObservationScene');
      if (arr.length === 2 && !S.tutorialsShown.has('T2')) maybeTutorial('secondDistinctObservation');
      save();
    }
    S.transient.observationSelected = obsId;
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: el.dataset.focusId || null });
    announce(obs.text);
  },
  'go-decide': () => {
    const act = activeState();
    const scene = currentScene(act);
    const count = (act.observed[scene.id] || []).length;
    const min = Math.max(Number(scene.minObservations) || 0, Number(S.content.interactionRules.observeMinimum) || 0);
    if (count < min) return;
    act.phase = 'DECIDE';
    S.transient.choiceDraft = null;
    S.transient.observationSelected = null;
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'decision-question' });
  },
  'choice-select': (el) => {
    const act = activeState();
    S.transient.choiceDraft = el.dataset.choiceId;
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: el.dataset.focusId || null });
  },
  'choice-confirm': () => {
    const act = activeState();
    const scene = currentScene(act);
    const cid = S.transient.choiceDraft;
    if (!cid) return;
    const choice = scene.choices.find((c) => c.id === cid);
    if (!choice) return;
    if (act.firstChoices[scene.id] === undefined) act.firstChoices[scene.id] = cid;
    act.latestChoices[scene.id] = cid;
    if (!choice.appropriate) act.wrongAttempts[scene.id] = (act.wrongAttempts[scene.id] || 0) + 1;
    act.phase = 'DECISION_FEEDBACK';
    S.transient.choiceDraft = null;
    save();
    S.audio.playSfx(choice.appropriate ? 'A_ui_tap' : 'A_adjust');
    transition({ focus: 'feedback-box' });
  },
  assist: () => {
    const act = activeState();
    const scene = currentScene(act);
    if ((act.wrongAttempts[scene.id] || 0) < 2) return;
    S.transient.choiceDraft = scene.appropriateChoiceId;
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: 'confirm-choice' });
  },
  'feedback-correct': () => {
    const act = activeState();
    const scene = currentScene(act);
    act.phase = 'DECIDE';
    S.transient.choiceDraft = null;
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'decision-question' });
  },
  'feedback-continue': () => {
    const act = activeState();
    const scene = currentScene(act);
    if (!act.actionProgress[scene.id]) act.actionProgress[scene.id] = defaultActionProgress(scene);
    act.phase = 'ACT';
    S.transient.actionMessage = null;
    S.transient.cardDraft = null;
    maybeTutorial('firstAction');
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'act-heading' });
  },
  'card-select': (el) => {
    const id = el.dataset.cardId;
    if (!id) return;
    S.transient.cardDraft = S.transient.cardDraft === id ? null : id;
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: el.dataset.focusId || null });
  },
  'card-remove': (el) => {
    const act = activeState();
    const scene = currentScene(act);
    const cid = el.dataset.cardId;
    const progress = act.actionProgress[scene.id];
    if (!progress || !progress.placements || progress.placements[cid] === undefined) return;
    const text = placedCardText(scene, cid);
    delete progress.placements[cid];
    S.transient.cardDraft = null;
    updateActionMessage('info', `${U('cardRecovered')}：${text}`);
    save();
    S.audio.playSfx('A_ui_tap');
    const focusId = scene.action.kind === 'tray' && scene.action.mode === 'direction' ? `card-${cid}` : `card-${cid}`;
    refresh({ focus: focusId });
  },
  'target-click': (el) => {
    const act = activeState();
    const scene = currentScene(act);
    const targetId = el.dataset.targetId;
    if (scene.action.kind === 'timeline') return;
    if (!S.transient.cardDraft) {
      updateActionMessage('info', U('pickCardHint'));
      refresh({ focus: 'action-message' });
      return;
    }
    attemptPlace(S.transient.cardDraft, targetId);
  },
  'direction-select': (el) => {
    const act = activeState();
    const scene = currentScene(act);
    const a = scene.action;
    const regionId = el.dataset.region;
    const dirId = el.dataset.direction;
    const region = a.regions.find((r) => r.id === regionId);
    const dir = a.directions.find((d) => d.id === dirId);
    if (!region || !dir) return;
    const progress = act.actionProgress[scene.id];
    progress.directions = progress.directions || {};
    if (progress.directions[regionId]) return;
    if (dirId === region.correctDirection) {
      progress.directions[regionId] = dirId;
      updateActionMessage('success', `${U('placedDirection')}：${dir.label}`);
      save();
      S.audio.playSfx('A_place');
      refresh({ focus: nextActFocus(scene, progress) });
    } else {
      updateActionMessage('error', region.errorMessage);
      S.audio.playSfx('A_adjust');
      refresh({ focus: 'action-message' });
    }
  },
  'event-select': (el) => {
    const act = activeState();
    const scene = currentScene(act);
    const eventId = el.dataset.eventId;
    const choiceId = el.dataset.choiceId;
    const event = scene.action.events.find((e) => e.id === eventId);
    const choice = event?.choices.find((c) => c.id === choiceId);
    if (!event || !choice) return;
    const progress = act.actionProgress[scene.id];
    const adv = progress.advancedEvents || [];
    if (event.id !== scene.action.events[adv.length]?.id) return;
    progress.eventSelections = progress.eventSelections || {};
    if (choice.appropriate) {
      progress.eventSelections[eventId] = choiceId;
      S.transient.actionMessage = null;
      save();
      S.audio.playSfx('A_place');
      refresh({ focus: 'event-advance' });
    } else {
      updateActionMessage('error', choice.feedback);
      S.audio.playSfx('A_adjust');
      refresh({ focus: 'action-message' });
    }
  },
  'event-advance': () => {
    const act = activeState();
    const scene = currentScene(act);
    const a = scene.action;
    const progress = act.actionProgress[scene.id];
    const adv = Array.isArray(progress.advancedEvents) ? progress.advancedEvents : [];
    const current = a.events[adv.length];
    if (!current) return;
    const selId = progress.eventSelections?.[current.id];
    const choice = current.choices.find((c) => c.id === selId && c.appropriate);
    if (!choice) return;
    if (!adv.includes(current.id)) adv.push(current.id);
    progress.advancedEvents = adv;
    delete progress.eventSelections[current.id];
    S.transient.actionMessage = null;
    save();
    S.audio.playSfx('A_place');
    const nextFocus = adv.length >= a.events.length ? 'confirm-action' : 'event-heading';
    refresh({ focus: nextFocus });
  },
  'confirm-action': () => {
    const act = activeState();
    const scene = currentScene(act);
    const progress = act.actionProgress[scene.id] || defaultActionProgress(scene);
    if (!isActionComplete(scene, progress)) {
      updateActionMessage('error', scene.action.incompleteMessage);
      S.audio.playSfx('A_adjust');
      refresh({ focus: 'action-message' });
      return;
    }
    S.transient.actionMessage = null;
    S.transient.cardDraft = null;
    act.phase = 'EXPLAIN';
    maybeTutorial('firstExplanation');
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'explain-heading' });
  },
  'explain-continue': () => {
    const act = activeState();
    const scene = currentScene(act);
    if (isPractice()) {
      act.phase = 'PRACTICE_DONE';
      S.transient = { choiceDraft: null, cardDraft: null, observationSelected: null, actionMessage: null, dragCardId: null };
      save();
      S.audio.playSfx('A_ui_tap');
      transition({ focus: 'practice-done-title' });
      return;
    }
    if (!S.run.completedScenes.includes(scene.id)) S.run.completedScenes.push(scene.id);
    if (!S.unlockedKnowledge.includes(scene.reward.knowledgeId)) S.unlockedKnowledge.push(scene.reward.knowledgeId);
    if (scene.nextStage === 'transfer' || !scene.nextSceneId) {
      S.run.phase = 'TRANSFER';
      if (!S.run.transfer) S.run.transfer = { index: 0, firstChoices: {}, latestChoices: {}, completed: [] };
    } else {
      S.run.phase = 'SCENE_COMPLETE';
    }
    S.transient = { choiceDraft: null, cardDraft: null, observationSelected: null, actionMessage: null, dragCardId: null };
    clearTutorial();
    save();
    S.audio.playSfx('A_stamp');
    transition({ focus: defaultFocusForState() });
  },
  'scene-complete-next': () => {
    const run = S.run;
    const scene = currentScene(run);
    if (scene.nextStage === 'transfer' || !scene.nextSceneId) {
      run.phase = 'TRANSFER';
      if (!run.transfer) run.transfer = { index: 0, firstChoices: {}, latestChoices: {}, completed: [] };
    } else {
      run.sceneId = scene.nextSceneId;
      run.phase = 'OBSERVE';
      if (!run.observed[run.sceneId]) run.observed[run.sceneId] = [];
      resetTransientForScene();
      clearTutorial();
    }
    save();
    S.audio.playSfx('A_transition');
    transition({ focus: defaultFocusForState() });
  },
  'transfer-intro-continue': () => {
    const run = S.run;
    if (!run || !run.transfer) return;
    run.transferIntroSeen = true;
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'transfer-question' });
  },
  'transfer-choose': (el) => {
    handleTransferChoose(el.dataset.qid, el.dataset.choiceId);
  },
  'transfer-retry': () => {
    const run = S.run;
    if (!run || !run.transfer) return;
    const q = S.content.transfer.questions[run.transfer.index];
    if (!q) return;
    delete run.transfer.latestChoices[q.id];
    save();
    S.audio.playSfx('A_ui_tap');
    refresh({ focus: `transfer-choice-${q.choices[0]?.id || 'transfer-question'}` });
  },
  'transfer-next': () => {
    const run = S.run;
    if (!run || !run.transfer) return;
    const q = S.content.transfer.questions[run.transfer.index];
    if (!q) return;
    const cid = run.transfer.latestChoices[q.id];
    const ch = q.choices.find((c) => c.id === cid);
    if (!ch || !ch.appropriate) return;
    delete run.transfer.latestChoices[q.id];
    run.transfer.index += 1;
    if (run.transfer.index >= S.content.transfer.questions.length) {
      run.phase = 'ENDING';
      run.ending = { dialogueIndex: 0 };
    }
    S.transient = { choiceDraft: null, cardDraft: null, observationSelected: null, actionMessage: null, dragCardId: null };
    save();
    S.audio.playSfx('A_transition');
    transition({ focus: defaultFocusForState() });
  },
  'ending-continue': () => {
    enterSummary();
  },
  'summary-review': () => openOverlaySafe({ type: 'knowledge', cardId: null }),
  'summary-practice': () => openOverlaySafe({ type: 'practicePicker' }),
  'summary-restart': () => openOverlaySafe({ type: 'restart' }),
  'summary-home': () => {
    clearOverlaysForNavigation();
    S.view = 'home';
    S.notice = null;
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'home-main' });
  },
  'summary-open-card': (el) => {
    S.audio.playSfx('A_ui_tap');
    pushOverlay({ type: 'knowledge', cardId: el.dataset.kid });
  },
  'practice-entry': () => openOverlaySafe({ type: 'practicePicker' }),
  'practice-pick': (el) => {
    const sid = el.dataset.sceneId;
    if (!allowedPracticeScenes().includes(sid)) return;
    clearOverlaysForNavigation();
    S.practice = newPractice(sid);
    S.view = 'game';
    resetTransientForScene();
    clearTutorial();
    save();
    S.audio.playSfx('A_transition');
    renderScreen({ scroll: 'top', focus: 'scene-title' });
    updateAudioDesired();
  },
  'practice-return': () => {
    exitPractice();
  },
  'exit-practice': () => {
    exitPractice();
  },
  'close-overlay': () => closeOverlay(),
  'overlay-back': () => closeOverlay(),
  'pause-knowledge': () => openOverlaySafe({ type: 'knowledge', cardId: null }),
  'pause-settings': () => openOverlaySafe({ type: 'settings' }),
  'pause-home': () => {
    clearOverlaysForNavigation();
    S.view = 'home';
    S.notice = null;
    save();
    S.audio.playSfx('A_ui_tap');
    transition({ focus: 'home-main' });
  },
  'restart-confirm': () => {
    clearOverlaysForNavigation();
    S.run = newRun(S.content);
    S.practice = null;
    S.view = 'game';
    S.notice = null;
    S.tutorial = null;
    S.audioPromptDismissed = true;
    S.transient = { choiceDraft: null, cardDraft: null, observationSelected: null, actionMessage: null, dragCardId: null };
    save();
    S.audio.playSfx('A_transition');
    transition({ focus: 'opening-next' });
  },
  'knowledge-open-card': (el) => {
    const top = S.overlays[S.overlays.length - 1];
    if (!top || top.type !== 'knowledge') return;
    top.cardId = el.dataset.kid;
    top.scrollTop = 0;
    S.audio.playSfx('A_ui_tap');
    renderOverlays({ preserveScroll: false });
  },
  'knowledge-list-back': () => {
    const top = S.overlays[S.overlays.length - 1];
    if (!top || top.type !== 'knowledge') return;
    top.cardId = null;
    top.scrollTop = 0;
    S.audio.playSfx('A_ui_tap');
    renderOverlays({ preserveScroll: false });
  },
  'toggle-audio': () => {
    S.settings.audioEnabled = !S.settings.audioEnabled;
    S.audioPromptDismissed = true;
    S.audio.unlock().then(() => {
      S.audio.setEnabled(S.settings.audioEnabled);
      S.audio.setVolumes(S.settings);
      updateAudioDesired();
    }).catch(() => {});
    save();
    S.screenDirty = true;
    S.audio.playSfx('A_ui_tap');
    renderOverlays({ preserveScroll: true, preferredFocusId: 'settings-audio-toggle' });
  },
  'settings-reset': () => {
    S.settings.musicVolume = Number(S.content.settings.musicVolumeDefault);
    S.settings.sfxVolume = Number(S.content.settings.sfxVolumeDefault);
    S.settings.reducedMotion = null;
    S.audio.setVolumes(S.settings);
    applyMotion();
    save();
    S.screenDirty = true;
    S.audio.playSfx('A_ui_tap');
    renderOverlays({ preserveScroll: true, preferredFocusId: 'settings-reset' });
    announce(U('restoreOk'));
  },
};

// ============ 事件绑定 ============

function getActionTarget(event) {
  const el = event.target.closest ? event.target.closest('[data-action]') : null;
  return el;
}

function stateSignature() {
  const act = activeState();
  return `${S.view}|${act ? act.sceneId + '|' + act.phase : ''}|${S.practice ? 'p' : 'm'}|${S.overlays.map((o) => o.type + (o.cardId || '')).join(',')}`;
}

function onRootClick(event) {
  if (event.detail > 1 && S.lastPointerType !== 'touch') return; // 忽略鼠标双击的第二击；触摸用下方转移冷却判定
  const el = getActionTarget(event);
  if (!el) return;
  if (el.disabled) return;
  const action = el.dataset.action;
  const handler = ACTIONS[action];
  if (!handler) return;
  // 链接不下发 preventDefault
  if (el.tagName === 'A') return;
  // 触摸双击/重复点按防重入：只在会推进进度/发奖的动作后，忽略原点附近 280ms 内的重复轻点
  const now = performance.now();
  const isTouch = event.pointerType === 'touch' || S.lastPointerType === 'touch';
  const tx = event.clientX || 0;
  const ty = event.clientY || 0;
  if (isTouch && S.transitionTouch && now - S.transitionTouch.t < 180
      && Math.hypot(tx - S.transitionTouch.x, ty - S.transitionTouch.y) < 36) {
    event.preventDefault();
    return;
  }
  event.preventDefault();
  const before = stateSignature();
  try {
    const tapSuppress = new Set(['target-click', 'direction-select', 'event-select', 'transfer-choose', 'event-advance', 'confirm-action', 'explain-continue', 'ending-continue', 'opening-next']);
    if (!tapSuppress.has(action)) S.audio.playSfx('A_ui_tap');
    handler(el, event);
  } catch (err) {
    handleRuntimeError(err);
  }
  const after = stateSignature();
  const risky = new Set(['explain-continue', 'ending-continue', 'restart-confirm', 'scene-complete-next', 'transfer-next', 'transfer-choose', 'confirm-action', 'choice-confirm', 'summary-home', 'pause-home', 'practice-pick', 'practice-return', 'exit-practice', 'restart-confirm']);
  if (after !== before && isTouch && risky.has(action)) {
    S.transitionTouch = { t: now, x: tx, y: ty };
  }
}

function onPointerDownCapture(event) {
  S.lastPointerType = event.pointerType || 'mouse';
}

function onSettingChange(event) {
  const el = event.target.closest ? event.target.closest('[data-setting]') : null;
  if (!el) return;
  const key = el.dataset.setting;
  if (key === 'musicVolume' || key === 'sfxVolume') {
    const val = Math.min(1, Math.max(0, Number(el.value) / 100));
    S.settings[key] = val;
    const out = overlayRoot.querySelector(key === 'musicVolume' ? '#out-music' : '#out-sfx');
    if (out) out.textContent = `${Math.round(val * 100)}%`;
    S.audio.setVolumes(S.settings);
    S.screenDirty = true;
    save();
  } else if (key === 'reducedMotion') {
    const val = Boolean(el.checked);
    S.settings.reducedMotion = val;
    applyMotion();
    const note = overlayRoot.querySelector('#motion-note');
    if (note) note.textContent = motionModeNote();
    S.screenDirty = true;
    save();
  }
}

function onDragStart(event) {
  const card = event.target.closest ? event.target.closest('[data-action="card-select"][draggable="true"]') : null;
  if (!card) return;
  S.transient.dragCardId = card.dataset.cardId;
  S.transient.cardDraft = card.dataset.cardId;
  try {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', card.dataset.cardId);
  } catch { /* noop */ }
}

function onDragOver(event) {
  const target = event.target.closest ? event.target.closest('[data-drop-target]') : null;
  if (!target) return;
  event.preventDefault();
  try { event.dataTransfer.dropEffect = 'move'; } catch { /* noop */ }
}

function onDrop(event) {
  const target = event.target.closest ? event.target.closest('[data-drop-target]') : null;
  if (!target) return;
  event.preventDefault();
  let cid = S.transient.dragCardId;
  try { cid = event.dataTransfer.getData('text/plain') || cid; } catch { /* noop */ }
  S.transient.dragCardId = null;
  if (!cid) return;
  S.transient.cardDraft = cid;
  attemptPlace(cid, target.dataset.targetId);
}

function onDragEnd() {
  S.transient.dragCardId = null;
}

function onKeyDown(event) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    return;
  }
  if (S.overlays.length) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeOverlay();
      return;
    }
    if (event.key === 'Tab') {
      const sheet = overlayRoot.querySelector('.overlay-sheet');
      if (!sheet) return;
      const focusables = [...sheet.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const idx = focusables.indexOf(document.activeElement);
      if (event.shiftKey && idx <= 0) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (idx === -1 || idx === focusables.length - 1)) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}

function onAssetError(event) {
  const img = event.target;
  if (!img || img.tagName !== 'IMG') return;
  const id = img.dataset.assetId;
  if (!id || S.assetErrors.has(id)) return;
  S.assetErrors.add(id);
  if (S.overlays.length) {
    renderOverlays({ preserveScroll: true });
  } else {
    renderScreen({ scroll: 'preserve' });
  }
}

function handleAudioGesture() {
  if (S.audioGestureSeen) return;
  S.audioGestureSeen = true;
  S.audio.unlock().then(() => {
    if (S.settings && S.settings.audioEnabled) {
      S.audio.setEnabled(true);
      S.audio.setVolumes(S.settings);
      updateAudioDesired();
    }
  }).catch(() => {});
}

let toastTimer = null;
function handleRuntimeError(err) {
  console.error('runtime action failed', err);
  try {
    if (!S.content) return;
    S.notice = { kind: 'warn', text: U('fatalError') };
    if (S.overlays.length) renderOverlays({ preserveScroll: true });
    else refresh();
  } catch {
    if (app) {
      app.innerHTML = `<main class="fatal-stage"><div class="fatal-card"><h1>页面遇到一点问题，请重新加载后再试。</h1><button class="btn btn-primary" id="fatal-reload">重新加载页面</button></div></main>`;
      document.getElementById('fatal-reload')?.addEventListener('click', () => location.reload());
    }
  }
}

function bindEvents() {
  app.addEventListener('click', onRootClick);
  overlayRoot.addEventListener('click', onRootClick);
  app.addEventListener('dragstart', onDragStart);
  app.addEventListener('dragover', onDragOver);
  app.addEventListener('drop', onDrop);
  app.addEventListener('dragend', onDragEnd);
  overlayRoot.addEventListener('input', onSettingChange);
  overlayRoot.addEventListener('change', onSettingChange);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('error', onAssetError, true);
  document.addEventListener('pointerdown', onPointerDownCapture, true);
  document.addEventListener('pointerdown', handleAudioGesture, true);
  document.addEventListener('keydown', handleAudioGesture, true);
  document.addEventListener('visibilitychange', () => {
    S.audio.handleVisibility(document.hidden);
  });
  try {
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyMotion());
  } catch { /* noop */ }
}

// ============ 调试图标 / 启动 ============

function exposeDebug() {
  window.__gameDebug = {
    getState() {
      const act = activeState();
      let stats = null;
      try { stats = S.run ? deriveStats(S.run) : null; } catch { stats = null; }
      return {
        contentVersion: S.contentVersion,
        view: S.view,
        phase: act ? act.phase : null,
        sceneId: act ? act.sceneId : null,
        isPractice: isPractice(),
        stats,
        settings: clone(S.settings),
        unlockedKnowledge: [...S.unlockedKnowledge],
        completedScenes: S.run ? [...S.run.completedScenes] : [],
        practice: S.practice ? clone(S.practice) : null,
        overlays: S.overlays.map((o) => ({ type: o.type, cardId: o.cardId || null })),
        storageAvailable: S.storageAvailable,
        memoryOnly: S.memoryOnly,
        assetErrors: [...S.assetErrors],
        tutorial: S.tutorial ? S.tutorial.id : null,
        notice: S.notice ? S.notice.text : null,
        reducedMotion: resolvedReducedMotion(),
        run: clone(S.run),
        lastSummary: clone(S.lastSummary),
        focusId: document.activeElement?.getAttribute?.('data-focus-id') || null,
        bgmDesired: desiredBgmId(),
      };
    },
    getAudio() {
      return S.audio.getDebug();
    },
    setDiagramError(v) {
      S.diagramForceError = Boolean(v);
      if (!S.overlays.length) refresh();
    },
    simulateVisibility(hidden) {
      S.audio.handleVisibility(Boolean(hidden));
    },
    getAssetInfo() {
      return clone(S.artManifest?.assets || []);
    },
  };
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function renderFatal(err) {
  console.error('boot failed', err);
  const html = `<main class="fatal-stage" role="alert" data-testid="fatal-stage"><div class="fatal-card"><h1>页面暂时无法加载，请重新加载后再试。</h1><p>如果问题持续，请检查本地静态服务是否正在运行。</p><button class="btn btn-primary" id="fatal-reload">重新加载页面</button></div></main>`;
  if (app) app.innerHTML = html;
  const btn = document.getElementById('fatal-reload');
  if (btn) btn.addEventListener('click', () => location.reload());
}

async function boot() {
  try {
    const [content, artManifest, audioManifest, ui] = await Promise.all([
      fetchJson('./data/content.json'),
      fetchJson('./data/art.manifest.json'),
      fetchJson('./data/audio.manifest.json'),
      fetchJson('./data/ui-extra.json'),
    ]);
    S.content = content;
    S.artManifest = artManifest;
    S.audioManifest = audioManifest;
    S.ui = ui;
    S.contentVersion = content.contentVersion;
    for (const a of artManifest.assets) S.artById[a.id] = a;
    for (const s of content.scenes) S.sceneById[s.id] = s;
    for (const c of content.medicalClaims) S.claimById[c.id] = c;
    for (const s of content.sources) S.sourceById[s.id] = s;
    for (const d of content.diagrams) S.diagramById[d.id] = d;
    for (const k of content.knowledgeCards) S.cardById[k.id] = k;

    const loaded = loadSave(content);
    S.settings = loaded.state.settings;
    S.unlockedKnowledge = loaded.state.unlockedKnowledge;
    S.lastSummary = loaded.state.lastSummary;
    S.run = loaded.state.run;
    S.practice = loaded.state.practice;
    S.storageAvailable = loaded.status.storageAvailable;
    S.memoryOnly = !loaded.status.storageAvailable;
    S.revision = 0;

    if (S.practice) {
      const allowed = allowedPracticeScenes();
      if (!S.run || !allowed.includes(S.practice.sceneId)) S.practice = null;
    }

    if (loaded.status.kind === 'unavailable') {
      S.storageNoticeShown = true;
      S.notice = { kind: 'warn', text: T('UI.storageUnavailable').text };
    } else if (loaded.status.kind === 'bad' || loaded.status.kind === 'incompatible') {
      S.storageNoticeShown = true;
      S.notice = { kind: 'warn', text: T('UI.badSave').text };
    }

    S.view = (loaded.status.runRestored && S.practice) ? 'game' : 'home';
    applyMotion();
    await S.audio.init({ manifest: audioManifest, expectedIds: content.presentation.audioIds, settings: S.settings });
    bindEvents();
    S.booted = true;
    renderScreen({ scroll: 'top' });
    exposeDebug();
    window.addEventListener('error', (e) => {
      if (e.target && e.target.tagName === 'IMG') return;
      if (!S.booted) return;
    });
    document.addEventListener('pageshow', (e) => {
      // 仅重绘，不重复记账
      if (e.persisted && S.booted && !S.overlays.length) renderScreen({ scroll: 'preserve' });
    });
  } catch (err) {
    renderFatal(err);
  }
}

boot();
