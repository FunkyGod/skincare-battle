// 抖音小站版详情页：完整《护肤大作战》主线（Canvas 2D 单画布、无声版、云存档）
import { CONTENT } from '../game/content-data.js';
import { ASSETS } from '../game/assets-data.js';
import { FONT } from '../ui.js';

const C = CONTENT;
const SCENES = C.scenes;
const SCENE_BY_ID = {};
const CLAIM_BY_ID = {};
const SOURCE_BY_ID = {};
const CARD_BY_ID = {};
const DIAGRAM_BY_ID = {};
for (const s of SCENES) SCENE_BY_ID[s.id] = s;
for (const x of C.medicalClaims) CLAIM_BY_ID[x.id] = x;
for (const x of C.sources) SOURCE_BY_ID[x.id] = x;
for (const x of C.knowledgeCards) CARD_BY_ID[x.id] = x;
for (const x of C.diagrams) DIAGRAM_BY_ID[x.id] = x;

const C_MAIN = '#102D40';
const C_SOFT = '#355364';
const C_JADE = '#00685F';
const C_JADE_DARK = '#004B45';
const C_JADE_LIGHT = '#CBF4E9';
const C_PAPER = '#FFFBE5';
const C_CREAM = '#F8F4EA';
const C_PORCELAIN = '#F5FCFA';
const C_AMBER = '#FFCB80';
const C_AMBER_SOFT = '#FFF1D6';
const C_LINE = 'rgba(16,45,64,0.16)';
const C_WHITE = '#FFFFFF';

function newRun() {
  return {
    sceneIndex: 0,
    phase: 'INTRO',
    introIndex: 0,
    observed: {},
    firstChoices: {},
    latestChoices: {},
    wrongAttempts: {},
    actionProgress: {},
    completedScenes: [],
    rewards: {},
    transfer: { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] },
    startedAt: Date.now(),
  };
}

function defaultProgress(scene) {
  const a = scene.action;
  if (a.kind === 'timeline') return { advancedEvents: [], eventSelections: {} };
  if (a.kind === 'tray' && a.mode === 'direction') return { directions: {}, placements: {}, msg: null, changed: false };
  return { placements: {}, msg: null, changed: false };
}

export function createDetail(ctx) {
  const { ui, images, store } = ctx;
  const c = ui.ctx;

  let view = 'home';
  let run = store.run || null;
  let knowledgeCardId = null;
  let knowledgeReturnView = 'home';
  let sourceCtx = null;
  let settingsReturnView = 'home';
  let selObs = null;
  let choiceDraft = null;
  let cardDraft = null;
  let actionMsg = null;
  let transferFeedback = null;
  let restartConfirm = false;
  let scroll = 0;
  let maxScroll = 0;
  let dirty = true;
  let mounted = false;
  let headerH = 80;
  let footerReserve = 0;
  let observeFooter = null;
  let scrollHits = [];
  let fixedHits = [];
  let dragging = false;
  let dragStartY = 0;
  let dragStartScroll = 0;
  let downX = 0;
  let downY = 0;
  let moved = false;

  function mark() { dirty = true; }
  function scene() { return run ? SCENES[Math.min(run.sceneIndex, SCENES.length - 1)] : null; }
  function save() { ctx.persist(); }

  function resetTransient() {
    selObs = null;
    choiceDraft = null;
    cardDraft = null;
    actionMsg = null;
    transferFeedback = null;
    scroll = 0;
  }

  function openKnowledge(returnView) {
    knowledgeReturnView = returnView || view;
    knowledgeCardId = null;
    view = 'knowledge';
    scroll = 0;
    mark();
  }
  function openSources(claimIds, sourceIds, returnTo) {
    sourceCtx = { claimIds: claimIds || [], sourceIds: sourceIds || [], returnTo: returnTo || { view: 'game' } };
    view = 'sources';
    scroll = 0;
    mark();
  }
  function openSettings(returnView) {
    settingsReturnView = returnView || view;
    view = 'settings';
    scroll = 0;
    mark();
  }
  function openPause() {
    view = 'pause';
    scroll = 0;
    mark();
  }
  function goBackToGame() {
    view = 'game';
    scroll = 0;
    mark();
  }

  // ---------------- 状态推进 ----------------
  function startNewRun() {
    run = newRun();
    store.run = run;
    resetTransient();
    view = 'game';
    save();
    mark();
  }
  function continueRun() {
    if (!run) { startNewRun(); return; }
    view = 'game';
    scroll = 0;
    mark();
  }
  function setPhase(phase) {
    run.phase = phase;
    scroll = 0;
    save();
    mark();
  }

  function toggleObs(obsId) {
    const sc = scene();
    const list = run.observed[sc.id] || (run.observed[sc.id] = []);
    if (list.indexOf(obsId) < 0) list.push(obsId);
    selObs = obsId;
    save();
    mark();
  }

  function confirmChoice() {
    const sc = scene();
    if (!choiceDraft) return;
    if (!run.firstChoices[sc.id]) run.firstChoices[sc.id] = choiceDraft;
    run.latestChoices[sc.id] = choiceDraft;
    const ch = sc.choices.find((x) => x.id === choiceDraft);
    if (!ch) return;
    if (!ch.appropriate) run.wrongAttempts[sc.id] = (run.wrongAttempts[sc.id] || 0) + 1;
    setPhase('DECISION_FEEDBACK');
  }

  function assistChoice() {
    const sc = scene();
    choiceDraft = sc.appropriateChoiceId;
    setPhase('DECIDE');
  }

  function actionProgress() {
    const sc = scene();
    if (!run.actionProgress[sc.id]) run.actionProgress[sc.id] = defaultProgress(sc);
    const ap = run.actionProgress[sc.id];
    if (sc.action.kind === 'timeline' && !ap.eventSelections) ap.eventSelections = {};
    if (sc.action.kind === 'timeline' && !ap.advancedEvents) ap.advancedEvents = [];
    if (!ap.placements) ap.placements = {};
    if (!ap.directions) ap.directions = {};
    return ap;
  }

  function isActionComplete(sc, ap) {
    const a = sc.action;
    if (a.kind === 'timeline') {
      return a.events.every((ev) => ap.advancedEvents.indexOf(ev.id) >= 0 && ap.eventSelections[ev.id] === ev.appropriateChoiceId);
    }
    if (a.kind === 'tray' && a.mode === 'direction') {
      for (const r of a.regions) if (ap.directions[r.id] !== r.correctDirection) return false;
      for (const card of a.cards) if (ap.placements[card.id] !== card.targetId) return false;
      return true;
    }
    if (a.kind === 'tray' && a.mode === 'order') {
      for (const card of a.cards) {
        if (card.targetId) {
          if (ap.placements[card.id] !== card.targetId) return false;
        } else if (ap.placements[card.id]) return false;
      }
      return true;
    }
    for (const card of a.cards) if (ap.placements[card.id] !== card.targetId) return false;
    return true;
  }

  function tapCard(cardId) {
    const sc = scene();
    const ap = actionProgress();
    if (ap.placements[cardId]) {
      delete ap.placements[cardId];
      cardDraft = cardId;
      ap.msg = sc.action.changedMessage;
      ap.changed = true;
    } else {
      cardDraft = cardDraft === cardId ? null : cardId;
      ap.msg = null;
    }
    save();
    mark();
  }

  function tapTarget(targetId) {
    const sc = scene();
    const a = sc.action;
    const ap = actionProgress();
    if (!cardDraft) { ap.msg = '先点选一张卡片，再点目标位置。'; mark(); return; }
    const card = a.cards.find((x) => x.id === cardDraft);
    if (!card) return;
    if (card.targetId !== targetId) {
      ap.msg = card.errorMessage || '再想想这张卡放在哪里更合适。';
      mark();
      return;
    }
    ap.placements[card.id] = targetId;
    cardDraft = null;
    ap.msg = null;
    save();
    mark();
  }

  function tapDirection(region, dirId) {
    const ap = actionProgress();
    if (dirId !== region.correctDirection) {
      ap.msg = region.errorMessage;
      mark();
      return;
    }
    ap.directions[region.id] = dirId;
    ap.msg = null;
    save();
    mark();
  }

  function timelineCurrent(a, ap) {
    return a.events.find((ev) => ap.advancedEvents.indexOf(ev.id) < 0) || null;
  }

  function confirmAction() {
    const sc = scene();
    const ap = actionProgress();
    if (!isActionComplete(sc, ap)) {
      ap.msg = sc.action.incompleteMessage;
      mark();
      return;
    }
    if (!run.rewards[sc.id]) {
      run.rewards[sc.id] = { stampId: sc.reward.stampId, stampLabel: sc.reward.stampLabel, knowledgeId: sc.reward.knowledgeId };
      if (store.unlockedKnowledge.indexOf(sc.reward.knowledgeId) < 0) store.unlockedKnowledge.push(sc.reward.knowledgeId);
    }
    if (run.completedScenes.indexOf(sc.id) < 0) run.completedScenes.push(sc.id);
    setPhase('EXPLAIN');
  }

  function explainContinue() {
    const sc = scene();
    if (sc.nextSceneId) {
      setPhase('SCENE_COMPLETE');
    } else {
      if (!run.transfer) run.transfer = { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] };
      run.transfer.introSeen = false;
      setPhase('TRANSFER');
    }
  }

  function nextScene() {
    run.sceneIndex = Math.min(run.sceneIndex + 1, SCENES.length - 1);
    resetTransient();
    setPhase('OBSERVE');
  }

  function transferQuestion() {
    const tr = run.transfer || (run.transfer = { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] });
    return C.transfer.questions[Math.min(tr.index, C.transfer.questions.length - 1)];
  }

  function tapTransferChoice(choiceId) {
    const tr = run.transfer || (run.transfer = { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] });
    const q = transferQuestion();
    if (!tr.firstChoices[q.id]) tr.firstChoices[q.id] = choiceId;
    tr.latestChoices[q.id] = choiceId;
    const ch = q.choices.find((x) => x.id === choiceId);
    if (ch && ch.appropriate && tr.completed.indexOf(q.id) < 0) tr.completed.push(q.id);
    transferFeedback = { choiceId, correct: Boolean(ch && ch.appropriate) };
    save();
    mark();
  }

  function transferNext() {
    const tr = run.transfer || (run.transfer = { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] });
    transferFeedback = null;
    if (tr.index < C.transfer.questions.length - 1) {
      tr.index += 1;
      save();
      mark();
    } else {
      setPhase('ENDING');
    }
  }

  function computeSummary() {
    const totalScenes = SCENES.length;
    const completed = run.completedScenes || [];
    const stamps = completed.length;
    const knowledge = Object.keys(run.rewards || {}).length;
    let firstDecisions = 0;
    const correctedScenes = [];
    for (const s of SCENES) {
      const fc = run.firstChoices && run.firstChoices[s.id];
      if (fc === s.appropriateChoiceId) firstDecisions += 1;
      else if (fc) correctedScenes.push(s.id);
    }
    const tr = run.transfer || { firstChoices: {} };
    let transferCorrect = 0;
    const reviewIds = [];
    for (const s of correctedScenes) {
      for (const kid of (C.summary.reviewSuggestions.sceneReviewMap[s] || [])) if (reviewIds.indexOf(kid) < 0) reviewIds.push(kid);
    }
    for (const q of C.transfer.questions) {
      const fc = tr.firstChoices && tr.firstChoices[q.id];
      if (fc === q.appropriateChoiceId) transferCorrect += 1;
      else if (fc) {
        for (const kid of (C.summary.reviewSuggestions.transferReviewMap[q.id] || [])) if (reviewIds.indexOf(kid) < 0) reviewIds.push(kid);
      }
    }
    const total = firstDecisions + transferCorrect;
    const bands = C.summary.assessment.bands;
    let band = bands[bands.length - 1];
    for (const b of bands) {
      if (total >= b.minInclusive && total <= b.maxInclusive) { band = b; break; }
    }
    const mastered = correctedScenes.length === 0 && transferCorrect === C.transfer.questions.length;
    return {
      totalScenes, completedCount: completed.length, stamps, knowledge, firstDecisions, transferCorrect, total,
      assessmentId: band.id, assessmentText: band.text,
      mastered,
      reviewText: mastered ? C.summary.reviewSuggestions.masteredText : C.summary.reviewSuggestions.otherText,
      reviewKnowledgeIds: reviewIds,
      correctedScenes,
    };
  }

  function restartRun() {
    restartConfirm = false;
    startNewRun();
  }

  // ---------------- 绘制辅助 ----------------
  function drawHeader(title, leftLabel, leftAction, extra) {
    const top = ui.safe.top;
    headerH = top + 52;
    const band = ui.symmetricBand(0, headerH);
    c.fillStyle = 'rgba(248,244,234,0.97)';
    c.fillRect(0, 0, ui.W, headerH);
    c.fillStyle = C_LINE;
    c.fillRect(0, headerH - 1, ui.W, 1);
    if (leftLabel) {
      const w = 74, h = 40;
      const bx = band.left, by = top + 6;
      ui.rr(bx, by, w, h, 12);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.fill();
      c.strokeStyle = C_LINE;
      c.lineWidth = 1.2;
      c.stroke();
      ui.text(leftLabel, bx + w / 2, by + h / 2, { size: 14, weight: 800, color: C_MAIN });
      fixedHits.push({ x: bx, y: by, w, h, id: leftAction });
    }
    const titleX = band.cx;
    const ts = ui.fitText(title, Math.max(120, band.width - 180), 17, 12, 800);
    ui.text(title, titleX, top + 26, { size: ts, weight: 800, color: C_MAIN });
    if (extra) {
      const ew = 58, eh = 30;
      const ex = band.right - ew, ey = top + 11;
      ui.rr(ex, ey, ew, eh, 15);
      c.fillStyle = C_JADE_LIGHT;
      c.fill();
      ui.text(extra, ex + ew / 2, ey + eh / 2, { size: 12, weight: 800, color: C_JADE_DARK });
    }
  }

  function contentMetrics() {
    const band = ui.symmetricBand(headerH, ui.H);
    const pad = 14;
    const x = band.left + pad;
    const w = Math.max(160, band.width - pad * 2);
    return { x, w, cx: band.cx };
  }

  function p(text, y, opts) {
    const { x, w } = contentMetrics();
    const size = (opts && opts.size) || 15;
    const weight = (opts && opts.weight) || 500;
    const color = (opts && opts.color) || C_MAIN;
    const lineH = (opts && opts.lineH) || Math.round(size * 1.58);
    const lines = ui.wrap(text, w, size, weight);
    c.fillStyle = color;
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = (opts && opts.align) || 'left';
    c.textBaseline = 'top';
    const tx = c.textAlign === 'center' ? x + w / 2 : x;
    for (const line of lines) {
      c.fillText(line, tx, y);
      y += lineH;
    }
    return lines.length * lineH;
  }

  function label(text, y, color, size) {
    const { x } = contentMetrics();
    c.save();
    c.font = `800 ${size || 12}px sans-serif`;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = color || C_JADE;
    c.fillText(text, x, y);
    c.restore();
    return (size || 12) + 10;
  }

  function sectionTitle(text, y, size) {
    const { x, w } = contentMetrics();
    const s = size || 19;
    const lines = ui.wrap(text, w, s, 800);
    c.fillStyle = C_MAIN;
    c.font = `800 ${s}px sans-serif`;
    c.textAlign = 'left';
    c.textBaseline = 'top';
    let yy = y;
    for (const line of lines) { c.fillText(line, x, yy); yy += Math.round(s * 1.35); }
    return yy - y + 8;
  }

  function cardBox(y, h, fill, stroke) {
    const { x, w } = contentMetrics();
    ui.rr(x, y, w, h, 16);
    c.fillStyle = fill || C_WHITE;
    c.fill();
    if (stroke !== false) {
      c.strokeStyle = stroke || C_LINE;
      c.lineWidth = 1.2;
      c.stroke();
    }
  }

  function button(text, y, action, data, opts) {
    const o = opts || {};
    const { x, w } = contentMetrics();
    const bw = o.width ? Math.min(w, o.width) : w;
    const bx = o.width ? x + (w - bw) / 2 : x;
    const size = o.size || 16;
    const lines = ui.wrap(text, bw - 28, size, 800);
    const h = o.height || Math.max(48, 24 + lines.length * Math.round(size * 1.35));
    const enabled = o.enabled !== false;
    const variant = o.variant || 'primary';
    ui.rr(bx, y, bw, h, 14);
    if (variant === 'primary') {
      c.fillStyle = enabled ? C_JADE : '#9DB6B2';
      c.fill();
      c.strokeStyle = enabled ? C_JADE_DARK : 'rgba(16,45,64,0.12)';
    } else if (variant === 'amber') {
      c.fillStyle = enabled ? C_AMBER_SOFT : '#EEE8D8';
      c.fill();
      c.strokeStyle = enabled ? C_AMBER : C_LINE;
    } else {
      c.fillStyle = enabled ? '#FFFFFF' : '#EFEDE4';
      c.fill();
      c.strokeStyle = enabled ? C_LINE : 'rgba(16,45,64,0.1)';
    }
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = enabled ? (variant === 'primary' ? C_PORCELAIN : C_MAIN) : 'rgba(16,45,64,0.42)';
    c.font = `800 ${size}px sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const startY = y + h / 2 - (lines.length - 1) * Math.round(size * 1.35) / 2;
    for (let i = 0; i < lines.length; i += 1) c.fillText(lines[i], bx + bw / 2, startY + i * Math.round(size * 1.35));
    if (enabled && action) scrollHits.push({ x: bx, y, w: bw, h, id: action, data });
    return h;
  }

  function choiceRow(text, y, selected, action, data, opts) {
    const o = opts || {};
    const { x, w } = contentMetrics();
    const size = 15;
    const lines = ui.wrap(text, w - 46, size, 600);
    const h = Math.max(50, 24 + lines.length * Math.round(size * 1.45));
    ui.rr(x, y, w, h, 14);
    c.fillStyle = selected ? 'rgba(203,244,233,0.75)' : '#FFFFFF';
    c.fill();
    c.strokeStyle = selected ? C_JADE : C_LINE;
    c.lineWidth = selected ? 2 : 1.2;
    c.stroke();
    // 选择标记
    c.beginPath();
    c.arc(x + 22, y + h / 2, 9, 0, Math.PI * 2);
    c.fillStyle = selected ? C_JADE : '#FFFFFF';
    c.fill();
    c.strokeStyle = selected ? C_JADE_DARK : 'rgba(16,45,64,0.35)';
    c.lineWidth = 1.5;
    c.stroke();
    if (selected) {
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.arc(x + 22, y + h / 2, 3.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = C_MAIN;
    c.font = `600 ${size}px sans-serif`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    const startY = y + h / 2 - (lines.length - 1) * Math.round(size * 1.45) / 2;
    for (let i = 0; i < lines.length; i += 1) c.fillText(lines[i], x + 42, startY + i * Math.round(size * 1.45));
    if (o.enabled !== false && action) scrollHits.push({ x, y, w, h, id: action, data });
    return h;
  }

  function drawImage(id, y, height, coverMode) {
    const { x, w } = contentMetrics();
    const meta = ASSETS[id];
    const img = images[id];
    const h = height || Math.round(w * 2 / 3);
    ui.rr(x, y, w, h, 16);
    c.fillStyle = '#E8E1D2';
    c.fill();
    if (img && img.complete && img.naturalWidth > 0) {
      ui.drawCover(img, x, y, w, h, 0.5);
    } else {
      ui.text(meta ? meta.alt.slice(0, 24) : '场景图', x + w / 2, y + h / 2, { size: 13, weight: 600, color: C_SOFT });
    }
    c.strokeStyle = C_LINE;
    c.lineWidth = 1.2;
    ui.rr(x, y, w, h, 16);
    c.stroke();
    return h;
  }

  function drawAvatar(speakerId, x, y, size) {
    const ch = C.characters.find((z) => z.id === speakerId);
    if (!ch || !ch.portraitId) return;
    const img = images[ch.portraitId];
    ui.rr(x, y, size, size, 10);
    c.fillStyle = '#E8E1D2';
    c.fill();
    if (img && img.complete && img.naturalWidth > 0) ui.drawCover(img, x, y, size, size, 0.4);
    c.strokeStyle = C_LINE;
    c.lineWidth = 1;
    ui.rr(x, y, size, size, 10);
    c.stroke();
  }

  function speakerName(id) {
    const ch = C.characters.find((z) => z.id === id);
    return ch ? ch.name : '旁白';
  }

  function dialogueBlock(d, y, showAvatar) {
    const { x, w } = contentMetrics();
    const speaker = speakerName(d.speakerId);
    const hasAvatar = showAvatar && d.speakerId !== 'narrator' && C.characters.some((z) => z.id === d.speakerId && z.portraitId);
    const textX = x + 14 + (hasAvatar ? 50 : 0);
    const textW = w - 28 - (hasAvatar ? 50 : 0);
    const lines = ui.wrap(d.text, textW, 15, 500);
    const h = 20 + 18 + lines.length * 24 + 10;
    cardBox(y, h, '#FFFFFF');
    if (hasAvatar) drawAvatar(d.speakerId, x + 12, y + 12, 40);
    c.fillStyle = C_JADE;
    c.font = '800 12px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText(speaker, textX, y + 10);
    c.fillStyle = C_MAIN;
    c.font = '500 15px sans-serif';
    let yy = y + 30;
    for (const line of lines) { c.fillText(line, textX, yy); yy += 24; }
    return h;
  }

  function drawDiagram(diagramId, y) {
    const d = DIAGRAM_BY_ID[diagramId];
    if (!d) return 0;
    const { x, w } = contentMetrics();
    // 先估算高度：标题 + 内容
    let bodyH = 0;
    const nodes = d.nodes || [];
    const times = d.times || [];
    const regions = d.regions || [];
    const rules = d.rules || [];
    const ruleLines = [];
    for (const r of rules) ruleLines.push(...ui.wrap(r, w - 32, 12, 500));
    if (d.kind === 'steps' || d.kind === 'labeledCards' || d.kind === 'staticBrickModel' || d.kind === 'parallelNotes') {
      for (const n of nodes) bodyH += ui.wrap(n, w - 54, 14, 600).length * 21 + 12;
    } else if (d.kind === 'directionRegions') {
      bodyH += regions.length * 64;
    } else if (d.kind === 'timelineAndPlan') {
      bodyH += 38 + nodes.reduce((a, n) => a + ui.wrap(n, w - 54, 14, 600).length * 21 + 10, 0);
    }
    const h = 58 + bodyH + (ruleLines.length ? ruleLines.length * 19 + 20 : 0) + 18;
    cardBox(y, h, '#FFF9EA');
    // badge
    const badge = d.label || '原理示意，非检测结果';
    const bw = Math.min(w - 28, 200);
    ui.rr(x + 14, y + 12, bw, 26, 13);
    c.fillStyle = C_AMBER_SOFT;
    c.fill();
    c.strokeStyle = C_AMBER;
    c.lineWidth = 1;
    c.stroke();
    ui.text(badge, x + 14 + bw / 2, y + 25, { size: 12, weight: 800, color: '#8A4B00' });
    c.fillStyle = C_MAIN;
    c.font = '800 17px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText(d.title, x + 14, y + 44);
    let yy = y + 72;
    if (d.kind === 'steps' || d.kind === 'labeledCards' || d.kind === 'staticBrickModel' || d.kind === 'parallelNotes') {
      for (let i = 0; i < nodes.length; i += 1) {
        const lines = ui.wrap(nodes[i], w - 54, 14, 600);
        const rh = lines.length * 21 + 10;
        ui.rr(x + 14, yy, w - 28, rh, 10);
        c.fillStyle = '#FFFFFF';
        c.fill();
        c.strokeStyle = C_LINE;
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = C_JADE;
        c.beginPath();
        c.arc(x + 28, yy + rh / 2, 7, 0, Math.PI * 2);
        c.fill();
        ui.text(String(i + 1), x + 28, yy + rh / 2 + 0.5, { size: 10, weight: 800, color: '#FFFFFF' });
        c.fillStyle = C_MAIN;
        c.font = '600 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let ly = yy + 6;
        for (const line of lines) { c.fillText(line, x + 44, ly); ly += 21; }
        yy += rh + 8;
      }
    } else if (d.kind === 'directionRegions') {
      for (const r of regions) {
        ui.rr(x + 14, yy, w - 28, 54, 10);
        c.fillStyle = '#FFFFFF';
        c.fill();
        c.strokeStyle = C_LINE;
        c.lineWidth = 1;
        c.stroke();
        ui.text(r.arrow || '', x + 44, yy + 27, { size: 30, weight: 900, color: C_MAIN });
        ui.text(r.id === 'regionA' ? '局部A 毛流示意' : '局部B 毛流示意', x + 78, yy + 27, { size: 14, weight: 700, color: C_MAIN, align: 'left' });
        yy += 62;
      }
    } else if (d.kind === 'timelineAndPlan') {
      const tw = (w - 28) / Math.max(1, times.length);
      for (let i = 0; i < times.length; i += 1) {
        ui.rr(x + 14 + i * tw + 2, yy, tw - 4, 30, 8);
        c.fillStyle = i === 1 ? C_JADE_LIGHT : '#FFFFFF';
        c.fill();
        c.strokeStyle = C_LINE;
        c.lineWidth = 1;
        c.stroke();
        ui.text(times[i], x + 14 + i * tw + tw / 2, yy + 15, { size: 12, weight: 800, color: C_MAIN });
      }
      yy += 38;
      for (const n of nodes) {
        const lines = ui.wrap(n, w - 54, 14, 600);
        const rh = lines.length * 21 + 8;
        ui.rr(x + 14, yy, w - 28, rh, 9);
        c.fillStyle = '#FFFFFF';
        c.fill();
        c.strokeStyle = C_LINE;
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = C_MAIN;
        c.font = '600 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let ly = yy + 5;
        for (const line of lines) { c.fillText(line, x + 26, ly); ly += 21; }
        yy += rh + 8;
      }
    }
    if (ruleLines.length) {
      yy += 2;
      c.fillStyle = C_SOFT;
      c.font = '500 12px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      for (const line of ruleLines) { c.fillText(line, x + 16, yy); yy += 19; }
    }
    return h;
  }

  // ---------------- 各视图内容 ----------------
  function drawHome() {
    headerH = 0;
    const { x, w, cx } = contentMetrics();
    let y = ui.safe.top + 8;
    // 封面主视觉
    const coverH = Math.min(Math.round(ui.H * 0.46), Math.round(w * 1.15));
    const img = images.COVER;
    ui.rr(x, y, w, coverH, 20);
    c.fillStyle = '#163E55';
    c.fill();
    if (img && img.complete && img.naturalWidth > 0) ui.drawCover(img, x, y, w, coverH, 0.42);
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.5;
    ui.rr(x, y, w, coverH, 20);
    c.stroke();
    // 标题纸卡
    const cardH = 104;
    const cy = y + 16;
    ui.rr(x + 14, cy, w - 28, cardH, 18);
    c.fillStyle = 'rgba(255,251,229,0.95)';
    c.fill();
    ui.text(C.home.title, cx, cy + 40, { size: ui.fitText(C.home.title, w - 56, 32, 22, 900), weight: 900, color: C_MAIN });
    ui.text(C.home.subtitle, cx, cy + 78, { size: ui.fitText(C.home.subtitle, w - 48, 14, 11, 600), weight: 600, color: C_SOFT });
    y += coverH + 16;

    const hasRun = Boolean(run);
    const summaryPhase = hasRun && run.phase === 'SUMMARY';
    const startText = summaryPhase ? '查看今天的收获' : (hasRun ? C.home.continueLabel : C.home.startLabel);
    y += button(startText, y, 'home-primary') + 10;
    y += button(C.home.knowledgeLabel, y, 'home-knowledge', null, { variant: 'secondary' }) + 10;
    y += button(C.home.settingsLabel, y, 'home-settings', null, { variant: 'secondary' }) + 14;
    y += p(C.home.notice, y, { size: 13, color: C_SOFT, align: 'center', lineH: 22 });
    y += 6;
    y += p('音乐/音效暂未接入 · 当前无声', y, { size: 12, color: C_SOFT, align: 'center', lineH: 20 });
    return y + 20;
  }

  function drawGame() {
    const sc = scene();
    if (!run || !sc) return 0;
    const phase = run.phase;
    let headerTitle = '';
    if (phase === 'INTRO') headerTitle = '开场';
    else if (phase === 'TRANSFER') headerTitle = '明天也能自己作决定';
    else if (phase === 'ENDING') headerTitle = '共同结局';
    else if (phase === 'SUMMARY') headerTitle = '今天的收获';
    else headerTitle = '任务 ' + (run.sceneIndex + 1) + '/' + SCENES.length;
    drawHeader(headerTitle, '暂停', 'pause', '无声');

    let y = 12;
    if (phase === 'INTRO') return drawIntro(y);
    if (phase === 'OBSERVE') return drawObserve(y, sc);
    if (phase === 'DECIDE') return drawDecide(y, sc);
    if (phase === 'DECISION_FEEDBACK') return drawDecisionFeedback(y, sc);
    if (phase === 'ACT') return drawAct(y, sc);
    if (phase === 'EXPLAIN') return drawExplain(y, sc);
    if (phase === 'SCENE_COMPLETE') return drawSceneComplete(y, sc);
    if (phase === 'TRANSFER') return drawTransfer(y);
    if (phase === 'ENDING') return drawEnding(y);
    if (phase === 'SUMMARY') return drawSummary(y);
    return y;
  }

  function drawIntro(y) {
    const o = C.opening;
    const idx = Math.min(run.introIndex || 0, o.dialogues.length - 1);
    const d = o.dialogues[idx];
    y += drawImage(o.artAssetId, y, Math.min(Math.round(ui.W * 0.52), Math.round(ui.W * 1.2 * 0.55)), true) + 14;
    // 进度点
    const { cx } = contentMetrics();
    const dotsW = o.dialogues.length * 14;
    for (let i = 0; i < o.dialogues.length; i += 1) {
      c.beginPath();
      c.arc(cx - dotsW / 2 + 7 + i * 14, y + 6, 4, 0, Math.PI * 2);
      c.fillStyle = i <= idx ? C_JADE : 'rgba(16,45,64,0.2)';
      c.fill();
    }
    y += 22;
    y += dialogueBlock(d, y, true) + 14;
    const last = idx >= o.dialogues.length - 1;
    y += button(last ? o.continueLabel : '继续', y, 'intro-next');
    return y + 24;
  }

  function drawObserve(y, sc) {
    const observedNow = run.observed[sc.id] || [];
    const needNow = sc.minObservations || 2;
    observeFooter = { enabled: observedNow.length >= needNow, text: C.systemText['UI.decide'].text };
    footerReserve = 74;
    y += sectionTitle(sc.header, y, 13);
    y += sectionTitle(sc.title, y, 22);
    const { x, w, cx } = contentMetrics();
    const artH = Math.round(w * 2 / 3);
    const artY = y;
    y += drawImage(sc.artAssetId, y, artH, false) + 10;
    // 热点（图内坐标）
    const binding = (C.artSceneBindings && C.artSceneBindings[sc.id]) || null;
    const spots = binding && binding.hotspots ? binding.hotspots : null;
    const observed = run.observed[sc.id] || [];
    if (spots) {
      for (const o of sc.observations) {
        const h = spots[o.id];
        if (!h) continue;
        const hx = x + h.x * w;
        const hy = artY + h.y * artH;
        const isRead = observed.indexOf(o.id) >= 0;
        c.beginPath();
        c.arc(hx, hy, 15, 0, Math.PI * 2);
        c.fillStyle = isRead ? C_JADE : 'rgba(16,45,64,0.86)';
        c.fill();
        c.strokeStyle = C_PORCELAIN;
        c.lineWidth = 2;
        c.stroke();
        ui.text(String(sc.observations.indexOf(o) + 1), hx, hy + 0.5, { size: 12, weight: 800, color: '#FFFFFF' });
        scrollHits.push({ x: hx - 22, y: hy - 22, w: 44, h: 44, id: 'obs', data: o.id });
      }
    }
    // 提示
    const count = observed.length;
    const need = sc.minObservations || 2;
    const tipText = C.systemText['UI.observe'].text.replace('{seen}', String(count));
    cardBox(y, 40, count >= need ? C_JADE_LIGHT : C_AMBER_SOFT, count >= need ? C_JADE : C_AMBER);
    ui.text(tipText, cx, y + 20, { size: 14, weight: 800, color: C_MAIN });
    y += 46;
    // 线索列表
    y += label('线索列表', y, C_JADE, 12) - 2;
    for (let i = 0; i < sc.observations.length; i += 1) {
      const o = sc.observations[i];
      const isRead = observed.indexOf(o.id) >= 0;
      const lines = ui.wrap(o.label, w - 100, 15, 700);
      const h = Math.max(46, 20 + lines.length * 21);
      ui.rr(x, y, w, h, 12);
      c.fillStyle = isRead ? 'rgba(203,244,233,0.5)' : '#FFFFFF';
      c.fill();
      c.strokeStyle = isRead ? C_JADE : C_LINE;
      c.lineWidth = isRead ? 1.8 : 1.1;
      c.stroke();
      c.beginPath();
      c.arc(x + 24, y + h / 2, 11, 0, Math.PI * 2);
      c.fillStyle = isRead ? C_JADE : 'rgba(16,45,64,0.08)';
      c.fill();
      ui.text(String(i + 1), x + 24, y + h / 2 + 0.5, { size: 12, weight: 800, color: isRead ? '#FFFFFF' : C_MAIN });
      c.fillStyle = C_MAIN;
      c.font = '700 15px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      let ly = y + h / 2 - (lines.length - 1) * 10.5;
      for (const line of lines) { c.fillText(line, x + 46, ly); ly += 21; }
      ui.text(isRead ? '已读' : '未读', x + w - 26, y + h / 2, { size: 12, weight: 700, color: isRead ? C_JADE : C_SOFT });
      scrollHits.push({ x, y, w, h, id: 'obs', data: o.id });
      y += h + 6;
    }
    if (selObs) {
      const o = sc.observations.find((z) => z.id === selObs);
      if (o) {
        y += 4;
        y += label(o.label + ' · 观察到的线索', y, C_JADE, 12);
        const lines = ui.wrap(o.text, w - 28, 14, 500);
        const h = 24 + lines.length * 23;
        cardBox(y, h, C_CREAM);
        c.fillStyle = C_MAIN;
        c.font = '500 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let ly = y + 12;
        for (const line of lines) { c.fillText(line, x + 14, ly); ly += 23; }
        y += h + 10;
      }
    }
    return y + 16;
  }

  function drawDecide(y, sc) {
    y += sectionTitle(sc.title, y, 20);
    y += p(sc.question, y, { size: 17, weight: 800, lineH: 27 }) + 12;
    for (const ch of sc.choices) {
      y += choiceRow(ch.text, y, choiceDraft === ch.id, 'choice', ch.id) + 10;
    }
    y += 4;
    y += button('确认这个选择', y, 'confirm-choice', null, { enabled: Boolean(choiceDraft) });
    if (run.wrongAttempts[sc.id] >= 2) {
      y += 10;
      y += button(C.systemText['UI.assist'].text, y, 'assist-choice', null, { variant: 'amber' });
    }
    return y + 24;
  }

  function drawDecisionFeedback(y, sc) {
    const cid = run.latestChoices[sc.id];
    const ch = sc.choices.find((x) => x.id === cid);
    if (!ch) return y;
    const ok = Boolean(ch.appropriate);
    y += sectionTitle(ok ? '这样整理很合适' : '这个选择需要调整', y, 20);
    const { x, w } = contentMetrics();
    const fbLines = ui.wrap(ch.feedback, w - 28, 15, 600);
    const replyLines = ui.wrap(ch.characterReply.text, w - 96, 14, 500);
    const h = 24 + fbLines.length * 24 + 18 + replyLines.length * 22 + 22;
    cardBox(y, h, ok ? C_JADE_LIGHT : C_AMBER_SOFT, ok ? C_JADE : C_AMBER);
    c.fillStyle = C_MAIN;
    c.font = '600 15px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    let yy = y + 12;
    for (const line of fbLines) { c.fillText(line, x + 14, yy); yy += 24; }
    yy += 4;
    drawAvatar(ch.characterReply.speakerId, x + 14, yy, 34);
    c.fillStyle = C_SOFT;
    c.font = '800 12px sans-serif';
    c.fillText(speakerName(ch.characterReply.speakerId), x + 56, yy);
    c.fillStyle = C_MAIN;
    c.font = '500 14px sans-serif';
    let ry = yy + 17;
    for (const line of replyLines) { c.fillText(line, x + 56, ry); ry += 22; }
    y += h + 12;
    if (!ok) {
      const hintObs = sc.observations.find((o) => o.id === ch.hintObservationId);
      if (hintObs) {
        const hint = C.systemText['UI.hint'].text.replace('{hint}', hintObs.text);
        const lines = ui.wrap(hint, w - 28, 14, 600);
        const hh = 22 + lines.length * 23;
        cardBox(y, hh, C_WHITE);
        c.fillStyle = C_MAIN;
        c.font = '600 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let hy = y + 10;
        for (const line of lines) { c.fillText(line, x + 14, hy); hy += 23; }
        y += hh + 12;
      }
      y += button(C.systemText['UI.correct'].text, y, 'feedback-adjust') + 10;
      if (run.wrongAttempts[sc.id] >= 2) y += button(C.systemText['UI.assist'].text, y, 'assist-choice', null, { variant: 'amber' }) + 10;
    } else {
      y += button(C.systemText['UI.feedbackNext'] ? '继续整理' : '继续整理', y, 'feedback-continue');
    }
    return y + 24;
  }

  function drawActionCards(sc, ap, y, opts) {
    const a = sc.action;
    const { x, w } = contentMetrics();
    const unplaced = a.cards.filter((card) => !ap.placements[card.id]);
    if (unplaced.length) {
      y += label('待选卡片' + (cardDraft ? '（已选中：' + cardText(sc, cardDraft) + '）' : ''), y, C_JADE, 12);
      for (const card of unplaced) {
        const sel = cardDraft === card.id;
        y += choiceRow(card.text, y, sel, 'card', card.id) + 8;
      }
    }
    return y;
  }

  function cardText(sc, cid) {
    const card = sc.action.cards.find((z) => z.id === cid);
    return card ? card.text : '';
  }

  function drawPlacedList(sc, ap, y, targetId) {
    const { x, w } = contentMetrics();
    const placed = sc.action.cards.filter((card) => ap.placements[card.id] === targetId);
    if (!placed.length) return y;
    for (const card of placed) {
      const lines = ui.wrap(card.text, w - 92, 14, 700);
      const h = Math.max(44, 18 + lines.length * 21);
      ui.rr(x, y, w, h, 12);
      c.fillStyle = 'rgba(203,244,233,0.65)';
      c.fill();
      c.strokeStyle = C_JADE;
      c.lineWidth = 1.6;
      c.stroke();
      c.fillStyle = C_MAIN;
      c.font = '700 14px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      let ly = y + h / 2 - (lines.length - 1) * 10.5;
      for (const line of lines) { c.fillText(line, x + 14, ly); ly += 21; }
      ui.text('点此取回', x + w - 14, y + h / 2, { size: 11, weight: 700, color: C_JADE, align: 'right' });
      scrollHits.push({ x, y, w, h, id: 'card', data: card.id });
      y += h + 8;
    }
    return y;
  }

  function drawAct(y, sc) {
    const a = sc.action;
    const ap = actionProgress();
    const { x, w } = contentMetrics();
    y += sectionTitle(a.title, y, 20);
    y += p(a.instruction, y, { size: 14, color: C_SOFT, lineH: 23 }) + 12;
    if (a.kind === 'timeline') {
      // 行程步骤条
      const cur = timelineCurrent(a, ap);
      for (const ev of a.events) {
        const done = ap.advancedEvents.indexOf(ev.id) >= 0;
        const isCur = cur && cur.id === ev.id;
        ui.rr(x, y, w, 46, 12);
        c.fillStyle = done ? 'rgba(203,244,233,0.6)' : (isCur ? C_AMBER_SOFT : '#FFFFFF');
        c.fill();
        c.strokeStyle = isCur ? C_AMBER : (done ? C_JADE : C_LINE);
        c.lineWidth = isCur ? 2 : 1.2;
        c.stroke();
        ui.text(ev.time, x + 14, y + 23, { size: 14, weight: 800, color: C_MAIN, align: 'left' });
        ui.text(ev.label, x + 74, y + 23, { size: 14, weight: 700, color: C_MAIN, align: 'left' });
        ui.text(done ? '已完成' : (isCur ? '当前' : '待进行'), x + w - 14, y + 23, { size: 12, weight: 700, color: done ? C_JADE : C_SOFT, align: 'right' });
        y += 52;
      }
      y += 4;
      if (cur) {
        y += label(cur.time + ' · ' + cur.label + '：请选择行动', y, C_JADE, 12);
        const sel = ap.eventSelections[cur.id];
        for (const ch of cur.choices) {
          y += choiceRow(ch.text, y, sel === ch.id, 'event-choice', ch.id) + 9;
        }
        y += button(a.advanceLabel || '推进行程', y, 'event-advance', null, { enabled: Boolean(sel) }) + 10;
      } else {
        const lastEv = a.events[a.events.length - 1];
        if (lastEv && lastEv.afterComplete) {
          const lines = ui.wrap(lastEv.afterComplete.text, w - 28, 14, 700);
          cardBox(y, 24 + lines.length * 22, C_JADE_LIGHT, C_JADE);
          c.fillStyle = C_JADE_DARK;
          c.font = '700 14px sans-serif';
          c.textAlign = 'left';
          c.textBaseline = 'top';
          let ly = y + 12;
          for (const line of lines) { c.fillText(line, x + 14, ly); ly += 22; }
          y += 24 + lines.length * 22 + 10;
        }
      }
    } else if (a.kind === 'tray' && a.mode === 'direction') {
      // 固定步骤
      if (a.fixedCards && a.fixedCards.length) {
        y += label('已准备步骤', y, C_JADE, 12);
        for (const fc of a.fixedCards) {
          const lines = ui.wrap(fc.text, w - 76, 14, 700);
          const h = Math.max(42, 18 + lines.length * 21);
          ui.rr(x, y, w, h, 11);
          c.fillStyle = 'rgba(203,244,233,0.55)';
          c.fill();
          c.strokeStyle = C_JADE;
          c.lineWidth = 1.2;
          c.stroke();
          ui.text('✓', x + 22, y + h / 2, { size: 15, weight: 800, color: C_JADE });
          c.fillStyle = C_MAIN;
          c.font = '700 14px sans-serif';
          c.textAlign = 'left';
          c.textBaseline = 'middle';
          let ly = y + h / 2 - (lines.length - 1) * 10.5;
          for (const line of lines) { c.fillText(line, x + 42, ly); ly += 21; }
          y += h + 8;
        }
      }
      for (const r of a.regions) {
        const sel = ap.directions[r.id];
        const boxH = 154;
        cardBox(y, boxH, '#FFFFFF');
        c.fillStyle = C_MAIN;
        c.font = '800 15px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(r.label + ' · 看毛流箭头，选择顺向', x + 14, y + 12);
        const arrow = r.hairDirection === 'down' ? '↓' : r.hairDirection === 'right' ? '→' : r.hairDirection === 'up' ? '↑' : '←';
        ui.rr(x + 14, y + 40, 54, 46, 10);
        c.fillStyle = C_CREAM;
        c.fill();
        ui.text(arrow, x + 41, y + 63, { size: 30, weight: 900, color: C_MAIN });
        ui.text(sel ? '已选择：' + (a.directions.find((d) => d.id === sel) || {}).label : '尚未选择', x + 82, y + 63, { size: 14, weight: 700, color: sel ? C_JADE : C_SOFT, align: 'left' });
        const bw = (w - 42) / 4;
        for (let i = 0; i < a.directions.length; i += 1) {
          const d = a.directions[i];
          const bx = x + 14 + i * (bw + 4);
          const by = y + 96;
          const active = sel === d.id;
          ui.rr(bx, by, bw, 46, 10);
          c.fillStyle = active ? C_JADE : '#FFFFFF';
          c.fill();
          c.strokeStyle = active ? C_JADE_DARK : C_LINE;
          c.lineWidth = 1.5;
          c.stroke();
          ui.text(d.symbol + ' ' + d.label, bx + bw / 2, by + 23, { size: 12, weight: 800, color: active ? '#FFFFFF' : C_MAIN });
          scrollHits.push({ x: bx, y: by, w: bw, h: 46, id: 'direction', data: { region: r.id, dir: d.id } });
        }
        y += boxH + 10;
      }
      y += drawActionCards(sc, ap, y);
      y += label(a.targets[0].label, y, C_JADE, 12);
      const t = a.targets[0];
      const placedCard = a.cards.find((card) => ap.placements[card.id] === t.id);
      const th = 58;
      ui.rr(x, y, w, th, 12);
      c.fillStyle = placedCard ? 'rgba(203,244,233,0.55)' : C_AMBER_SOFT;
      c.fill();
      c.strokeStyle = placedCard ? C_JADE : C_AMBER;
      c.lineWidth = 1.6;
      c.stroke();
      ui.text(placedCard ? '已放入：' + placedCard.text + '（点此取回）' : '点这里放入所选卡片', x + w / 2, y + th / 2, { size: 13, weight: 700, color: C_MAIN });
      scrollHits.push({ x, y, w, h: th, id: placedCard ? 'card' : 'target', data: placedCard ? placedCard.id : t.id });
      y += th + 12;
    } else if (a.kind === 'tray' && a.mode === 'order') {
      // 槽位
      for (const t of a.targets) {
        const placedCard = a.cards.find((card) => ap.placements[card.id] === t.id);
        const th = 62;
        ui.rr(x, y, w, th, 12);
        c.fillStyle = placedCard ? 'rgba(203,244,233,0.55)' : '#FFFFFF';
        c.fill();
        c.strokeStyle = placedCard ? C_JADE : C_LINE;
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = placedCard ? C_JADE : C_SOFT;
        c.font = '800 12px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(t.label, x + 14, y + 9);
        if (placedCard) {
          ui.text(placedCard.text + '（点此取回）', x + 14, y + 37, { size: 14, weight: 700, color: C_MAIN, align: 'left' });
          scrollHits.push({ x, y, w, h: th, id: 'card', data: placedCard.id });
        } else {
          ui.text('点这里放入所选卡片', x + 14, y + 37, { size: 13, weight: 600, color: C_SOFT, align: 'left' });
          scrollHits.push({ x, y, w, h: th, id: 'target', data: t.id });
        }
        y += th + 9;
      }
      y += drawActionCards(sc, ap, y);
    } else {
      // twoGroups / keep
      const targets = a.targets;
      // 已放置卡片按目标显示在对应栏
      for (const t of targets) {
        const placed = a.cards.filter((card) => ap.placements[card.id] === t.id);
        const hEstimate = 58 + placed.reduce((sum, card) => sum + Math.max(46, 18 + ui.wrap(card.text, w - 110, 14, 700).length * 21) + 8, 0);
        cardBox(y, Math.max(74, hEstimate), '#FFFFFF');
        c.fillStyle = C_JADE;
        c.font = '800 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(t.label, x + 14, y + 12);
        if (t.footnote) {
          c.fillStyle = C_SOFT;
          c.font = '500 11px sans-serif';
          c.fillText(t.footnote, x + 14, y + 32);
        }
        let yy = y + (t.footnote ? 52 : 40);
        // 目标区域先登记，随后登记已放卡片（后登记优先命中，便于点卡片取回）
        const targetTop = y + 36;
        if (!placed.length) {
          ui.text('点这里放入所选卡片', x + 14, yy + 14, { size: 13, weight: 600, color: C_SOFT, align: 'left' });
          scrollHits.push({ x, y: targetTop, w, h: 44, id: 'target', data: t.id });
          yy += 40;
        } else {
          for (const card of placed) {
            const lines = ui.wrap(card.text, w - 120, 14, 700);
            const h = Math.max(44, 18 + lines.length * 21);
            ui.rr(x + 12, yy, w - 24, h, 10);
            c.fillStyle = 'rgba(203,244,233,0.65)';
            c.fill();
            c.strokeStyle = C_JADE;
            c.lineWidth = 1.3;
            c.stroke();
            c.fillStyle = C_MAIN;
            c.font = '700 14px sans-serif';
            c.textAlign = 'left';
            c.textBaseline = 'middle';
            let ly = yy + h / 2 - (lines.length - 1) * 10.5;
            for (const line of lines) { c.fillText(line, x + 24, ly); ly += 21; }
            ui.text('取回', x + w - 22, yy + h / 2, { size: 11, weight: 700, color: C_JADE, align: 'right' });
            scrollHits.push({ x: x + 12, y: yy, w: w - 24, h, id: 'card', data: card.id });
            yy += h + 8;
          }
          scrollHits.push({ x, y: targetTop, w, h: Math.max(38, yy - targetTop), id: 'target', data: t.id });
        }
        y += Math.max(74, yy - y + 10) + 10;
      }
      y += drawActionCards(sc, ap, y);
    }
    if (ap.msg) {
      const lines = ui.wrap(ap.msg, w - 28, 14, 700);
      const h = 22 + lines.length * 22;
      cardBox(y, h, C_AMBER_SOFT, C_AMBER);
      c.fillStyle = '#7A4300';
      c.font = '700 14px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      let ly = y + 10;
      for (const line of lines) { c.fillText(line, x + 14, ly); ly += 22; }
      y += h + 10;
    }
    y += 4;
    const complete = isActionComplete(sc, ap);
    y += button(a.confirmLabel, y, 'confirm-action', null, { enabled: complete }) + 20;
    return y;
  }

  function drawExplain(y, sc) {
    const cf = sc.completionFeedback;
    const reward = sc.reward;
    const { x, w } = contentMetrics();
    y += sectionTitle('今天做对了', y, 20);
    y += label('知识卡 · ' + reward.knowledgeId + ' ' + reward.stampLabel, y, C_JADE, 12);
    const cfLines = ui.wrap(cf.text, w - 28, 15, 600);
    const h = 24 + cfLines.length * 24;
    cardBox(y, h, C_JADE_LIGHT, C_JADE);
    c.fillStyle = C_MAIN;
    c.font = '600 15px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    let yy = y + 12;
    for (const line of cfLines) { c.fillText(line, x + 14, yy); yy += 24; }
    y += h + 10;
    y += button(C.systemText['UI.source'].text, y, 'explain-source', null, { variant: 'secondary' }) + 12;
    y += drawDiagram(sc.diagramId, y) + 12;
    const card = CARD_BY_ID[reward.knowledgeId];
    if (card) {
      y += label('知识卡：' + card.title, y, C_JADE, 12);
      const bodyLines = ui.wrap(card.body, w - 28, 14, 500);
      const bLines = ui.wrap('边界：' + card.boundary, w - 28, 13, 600);
      const ch = 24 + bodyLines.length * 23 + bLines.length * 21 + 16;
      cardBox(y, ch, C_WHITE);
      c.fillStyle = C_MAIN;
      c.font = '500 14px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      let ly = y + 12;
      for (const line of bodyLines) { c.fillText(line, x + 14, ly); ly += 23; }
      ly += 4;
      c.fillStyle = C_SOFT;
      c.font = '600 13px sans-serif';
      for (const line of bLines) { c.fillText(line, x + 14, ly); ly += 21; }
      y += ch + 12;
    }
    y += button('收下知识卡，继续今天', y, 'explain-continue') + 20;
    return y;
  }

  function drawSceneComplete(y, sc) {
    const b = sc.bridge;
    y += sectionTitle('下一幕见', y, 20);
    y += dialogueBlock(b, y, true) + 14;
    const next = sc.nextSceneId ? SCENE_BY_ID[sc.nextSceneId] : null;
    if (next) y += p('下一幕：' + next.title, y, { size: 14, color: C_SOFT, align: 'center' }) + 12;
    y += button('进入下一幕', y, 'next-scene');
    return y + 24;
  }

  function drawTransfer(y) {
    const tr = run.transfer || (run.transfer = { introSeen: false, index: 0, firstChoices: {}, latestChoices: {}, completed: [] });
    const { x, w } = contentMetrics();
    if (!tr.introSeen) {
      y += sectionTitle(C.transfer.title, y, 20);
      y += dialogueBlock(C.transfer.intro, y, true) + 14;
      y += button('开始三题', y, 'transfer-start');
      return y + 24;
    }
    const q = transferQuestion();
    y += label('迁移挑战 ' + (tr.index + 1) + '/' + C.transfer.questions.length, y, C_JADE, 12);
    y += sectionTitle(q.question, y, 18) + 4;
    const latest = tr.latestChoices[q.id];
    const chosen = transferFeedback ? transferFeedback.choiceId : latest;
    if (!transferFeedback) {
      for (const ch of q.choices) {
        y += choiceRow(ch.text, y, latest === ch.id, 'transfer-choice', ch.id) + 10;
      }
    } else {
      const ch = q.choices.find((z) => z.id === transferFeedback.choiceId);
      y += choiceRow(ch.text, y, true, null, null) + 10;
      const fbLines = ui.wrap(ch.feedback, w - 28, 15, 600);
      const fh = 24 + fbLines.length * 24;
      cardBox(y, fh, transferFeedback.correct ? C_JADE_LIGHT : C_AMBER_SOFT, transferFeedback.correct ? C_JADE : C_AMBER);
      c.fillStyle = C_MAIN;
      c.font = '600 15px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      let ly = y + 12;
      for (const line of fbLines) { c.fillText(line, x + 14, ly); ly += 24; }
      y += fh + 12;
      y += button(C.systemText['UI.source'].text, y, 'transfer-source', { claimIds: ch.claimIds, sourceIds: ch.sourceIds }, { variant: 'secondary' }) + 10;
      if (transferFeedback.correct) {
        y += button(tr.index < C.transfer.questions.length - 1 ? '下一题' : '看看今天的结局', y, 'transfer-next');
      } else {
        y += button('再试一次', y, 'transfer-retry');
      }
    }
    return y + 24;
  }

  function drawEnding(y) {
    const e = C.ending;
    y += drawImage(e.artAssetId, y, Math.round(ui.W * 0.58), true) + 14;
    y += sectionTitle('共同结局', y, 20) + 6;
    for (const d of e.dialogues) y += dialogueBlock(d, y, true) + 10;
    y += button(e.continueButton.text, y, 'ending-continue');
    return y + 24;
  }

  function drawSummary(y) {
    const s = computeSummary();
    const { x, w } = contentMetrics();
    y += drawImage(C.ending.artAssetId, y, Math.round(ui.W * 0.52), true) + 12;
    y += label(C.summary.title, y, C_JADE, 12);
    y += sectionTitle(s.assessmentText, y, 22) + 6;
    y += p(C.summary.footnote, y, { size: 13, color: C_SOFT, lineH: 21 }) + 10;
    // 四项统计
    const stats = [
      ['护理印章', s.stamps + '/6'],
      ['知识卡', s.knowledge + '/6'],
      ['首选合适', s.firstDecisions + '/6'],
      ['迁移应用', s.transferCorrect + '/3'],
    ];
    const cw = (w - 10) / 2;
    for (let i = 0; i < stats.length; i += 1) {
      const sx = x + (i % 2) * (cw + 10);
      const sy = y + Math.floor(i / 2) * 74;
      ui.rr(sx, sy, cw, 64, 14);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.strokeStyle = C_LINE;
      c.lineWidth = 1.2;
      c.stroke();
      ui.text(stats[i][1], sx + 14, sy + 22, { size: 22, weight: 900, color: C_JADE, align: 'left' });
      ui.text(stats[i][0], sx + 14, sy + 48, { size: 12, weight: 700, color: C_SOFT, align: 'left' });
    }
    y += 160;
    y += p(s.reviewText, y, { size: 14, weight: 600, lineH: 23 }) + 8;
    if (s.reviewKnowledgeIds.length) {
      y += label('建议重看', y, C_JADE, 12);
      for (const kid of s.reviewKnowledgeIds) {
        const card = CARD_BY_ID[kid];
        if (!card) continue;
        y += button(card.id + ' · ' + card.title, y, 'summary-knowledge', kid, { variant: 'secondary', height: 46, size: 14 }) + 8;
      }
    }
    y += label('六枚护理印章', y, C_JADE, 12);
    for (const sc of SCENES) {
      const got = run.rewards && run.rewards[sc.id];
      ui.rr(x, y, w, 44, 12);
      c.fillStyle = got ? 'rgba(203,244,233,0.55)' : '#FFFFFF';
      c.fill();
      c.strokeStyle = got ? C_JADE : C_LINE;
      c.lineWidth = 1.2;
      c.stroke();
      ui.text((got ? '✓ ' : '') + sc.reward.stampLabel, x + 14, y + 22, { size: 14, weight: 700, color: got ? C_JADE_DARK : C_SOFT, align: 'left' });
      ui.text(got ? '已学 ' + sc.reward.knowledgeId : '未完成', x + w - 14, y + 22, { size: 12, weight: 700, color: got ? C_JADE : C_SOFT, align: 'right' });
      y += 50;
    }
    y += 4;
    y += button('重看知识', y, 'summary-review', null, { variant: 'secondary' }) + 10;
    if (!restartConfirm) {
      y += button('再过一天', y, 'summary-restart', null, { variant: 'secondary' }) + 10;
    } else {
      y += p('重新开始会清空本轮选择与印章，保留已学知识。', y, { size: 13, color: C_SOFT, align: 'center' }) + 6;
      y += button('确认再过一天', y, 'restart-confirm', null, { variant: 'amber' }) + 8;
      y += button('先不重来', y, 'restart-cancel', null, { variant: 'secondary' }) + 10;
    }
    y += button('返回首页', y, 'summary-home') + 20;
    return y;
  }

  function drawKnowledge(y) {
    const { x, w, cx } = contentMetrics();
    if (!knowledgeCardId) {
      y += p('6 张知识卡；完成对应任务后标记为已学，也可以提前预习。', y, { size: 13, color: C_SOFT, lineH: 22 }) + 8;
      for (const card of C.knowledgeCards) {
        const learned = store.unlockedKnowledge.indexOf(card.id) >= 0;
        const h = 64;
        cardBox(y, h, learned ? 'rgba(203,244,233,0.5)' : '#FFFFFF', learned ? C_JADE : C_LINE);
        c.fillStyle = C_MAIN;
        c.font = '800 16px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(card.id + ' · ' + card.title, x + 14, y + 12);
        c.fillStyle = C_SOFT;
        c.font = '500 12px sans-serif';
        c.fillText(card.body.slice(0, 26) + '…', x + 14, y + 38);
        ui.text(learned ? '已学' : '预习', x + w - 14, y + 32, { size: 12, weight: 800, color: learned ? C_JADE : C_SOFT, align: 'right' });
        scrollHits.push({ x, y, w, h, id: 'knowledge-card', data: card.id });
        y += h + 10;
      }
      return y + 20;
    }
    const card = CARD_BY_ID[knowledgeCardId];
    if (!card) return y;
    const learned = store.unlockedKnowledge.indexOf(card.id) >= 0;
    y += label(card.id + ' · ' + (learned ? '已学' : '预习'), y, C_JADE, 12);
    y += sectionTitle(card.title, y, 22) + 8;
    const bodyLines = ui.wrap(card.body, w - 28, 15, 500);
    const bh = 24 + bodyLines.length * 24;
    cardBox(y, bh, '#FFFFFF');
    c.fillStyle = C_MAIN;
    c.font = '500 15px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    let yy = y + 12;
    for (const line of bodyLines) { c.fillText(line, x + 14, yy); yy += 24; }
    y += bh + 10;
    const bLines = ui.wrap('边界：' + card.boundary, w - 28, 14, 600);
    const bhd = 24 + bLines.length * 23;
    cardBox(y, bhd, C_AMBER_SOFT, C_AMBER);
    c.fillStyle = '#7A4300';
    c.font = '600 14px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    yy = y + 12;
    for (const line of bLines) { c.fillText(line, x + 14, yy); yy += 23; }
    y += bhd + 10;
    y += label('对应主张与边界', y, C_JADE, 12);
    for (const cid of card.claimIds || []) {
      const cl = CLAIM_BY_ID[cid];
      if (!cl) continue;
      const lines1 = ui.wrap(cl.allowedCopy, w - 28, 14, 600);
      const lines2 = ui.wrap('边界：' + cl.limits, w - 28, 12, 500);
      const h = 20 + lines1.length * 22 + lines2.length * 20 + 12;
      cardBox(y, h, '#FFFFFF');
      c.fillStyle = C_MAIN;
      c.font = '600 14px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      let ly = y + 10;
      for (const line of lines1) { c.fillText(line, x + 14, ly); ly += 22; }
      c.fillStyle = C_SOFT;
      c.font = '500 12px sans-serif';
      for (const line of lines2) { c.fillText(line, x + 14, ly); ly += 20; }
      y += h + 8;
    }
    y += label('来源机构', y, C_JADE, 12);
    for (const sid of card.sourceIds || []) {
      const s = SOURCE_BY_ID[sid];
      if (!s) continue;
      const t1 = ui.wrap(s.organization, w - 28, 13, 700);
      const t2 = ui.wrap(s.title + ' · 核对日期 ' + (s.checkedAt || ''), w - 28, 12, 500);
      const h = 18 + t1.length * 20 + t2.length * 19 + 10;
      cardBox(y, h, C_CREAM);
      c.fillStyle = C_MAIN;
      c.font = '700 13px sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      let ly = y + 9;
      for (const line of t1) { c.fillText(line, x + 14, ly); ly += 20; }
      c.fillStyle = C_SOFT;
      c.font = '500 12px sans-serif';
      for (const line of t2) { c.fillText(line, x + 14, ly); ly += 19; }
      y += h + 8;
    }
    y += button(C.systemText['UI.source'].text, y, 'knowledge-source', { claimIds: card.claimIds, sourceIds: card.sourceIds }) + 10;
    y += button(card.returnLabel || '回到刚才', y, 'knowledge-return') + 20;
    return y;
  }

  function drawSources(y) {
    if (!sourceCtx) return y;
    const { x, w } = contentMetrics();
    const claimIds = sourceCtx.claimIds || [];
    const sourceSet = [];
    for (const id of sourceCtx.sourceIds || []) if (SOURCE_BY_ID[id] && sourceSet.indexOf(id) < 0) sourceSet.push(id);
    for (const cid of claimIds) {
      const cl = CLAIM_BY_ID[cid];
      if (!cl) continue;
      for (const sid of cl.sourceIds || []) if (SOURCE_BY_ID[sid] && sourceSet.indexOf(sid) < 0) sourceSet.push(sid);
    }
    y += p('来源用于核对允许结论与边界；本版本仅展示本地核对信息，不提供外链跳转。', y, { size: 13, color: C_SOFT, lineH: 22 }) + 10;
    if (claimIds.length) {
      y += label('允许结论与边界', y, C_JADE, 12);
      for (const cid of claimIds) {
        const cl = CLAIM_BY_ID[cid];
        if (!cl) continue;
        const lines1 = ui.wrap(cl.allowedCopy, w - 28, 14, 600);
        const lines2 = ui.wrap('边界：' + cl.limits, w - 28, 12, 500);
        const lines3 = ui.wrap(cl.id + ' · 核对日期 ' + (cl.checkedAt || ''), w - 28, 11, 500);
        const h = 20 + lines1.length * 22 + lines2.length * 20 + lines3.length * 18 + 12;
        cardBox(y, h, '#FFFFFF');
        c.fillStyle = C_MAIN;
        c.font = '600 14px sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let ly = y + 10;
        for (const line of lines1) { c.fillText(line, x + 14, ly); ly += 22; }
        c.fillStyle = C_SOFT;
        c.font = '500 12px sans-serif';
        for (const line of lines2) { c.fillText(line, x + 14, ly); ly += 20; }
        c.fillStyle = C_SOFT;
        c.font = '500 11px sans-serif';
        for (const line of lines3) { c.fillText(line, x + 14, ly); ly += 18; }
        y += h + 8;
      }
    }
    if (sourceSet.length) {
      y += label('来源（机构与核对信息）', y, C_JADE, 12);
      for (const sid of sourceSet) {
        const s = SOURCE_BY_ID[sid];
        const l1 = ui.wrap(s.organization, w - 28, 13, 700);
        const l2 = ui.wrap(s.title, w - 28, 13, 600);
        const l3 = ui.wrap('核对日期：' + (s.checkedAt || ''), w - 28, 12, 500);
        const l4 = ui.wrap('核对段落：' + (s.reviewedSection || ''), w - 28, 12, 500);
        const h = 20 + l1.length * 20 + l2.length * 20 + l3.length * 19 + l4.length * 19 + 12;
        cardBox(y, h, C_CREAM);
        c.textAlign = 'left';
        c.textBaseline = 'top';
        let ly = y + 10;
        c.fillStyle = C_MAIN;
        c.font = '700 13px sans-serif';
        for (const line of l1) { c.fillText(line, x + 14, ly); ly += 20; }
        c.font = '600 13px sans-serif';
        for (const line of l2) { c.fillText(line, x + 14, ly); ly += 20; }
        c.fillStyle = C_SOFT;
        c.font = '500 12px sans-serif';
        for (const line of l3) { c.fillText(line, x + 14, ly); ly += 19; }
        for (const line of l4) { c.fillText(line, x + 14, ly); ly += 19; }
        y += h + 8;
      }
    }
    y += 4;
    y += button('返回', y, 'sources-back', null, { variant: 'secondary' }) + 20;
    return y;
  }

  function drawSettings(y) {
    const { x, w } = contentMetrics();
    y += sectionTitle('声音与显示', y, 20) + 8;
    const lines = ui.wrap('音乐与音效暂未接入 / 当前为无声游玩，不会假装播放；本作按用户要求先跳过音乐制作。', w - 28, 14, 600);
    const h = 24 + lines.length * 23;
    cardBox(y, h, C_AMBER_SOFT, C_AMBER);
    c.fillStyle = '#7A4300';
    c.font = '600 14px sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    let ly = y + 12;
    for (const line of lines) { c.fillText(line, x + 14, ly); ly += 23; }
    y += h + 12;
    const rm = Boolean(store.settings.reducedMotion);
    y += button('减少动态效果：' + (rm ? '开启' : '关闭'), y, 'toggle-motion', null, { variant: 'secondary' }) + 10;
    y += button('恢复默认', y, 'reset-settings', null, { variant: 'secondary' }) + 10;
    y += button('返回', y, 'settings-back') + 20;
    return y;
  }

  function drawPause(y) {
    y += sectionTitle(C.systemText['UI.pause'].text, y, 22) + 10;
    y += p('当前进度已保存在云存档；可以继续，也可以查看知识或调整显示设置。', y, { size: 13, color: C_SOFT, lineH: 22 }) + 12;
    y += button('继续', y, 'pause-continue') + 10;
    y += button('知识手册', y, 'pause-knowledge', null, { variant: 'secondary' }) + 10;
    y += button('声音与显示', y, 'pause-settings', null, { variant: 'secondary' }) + 10;
    y += button('回到首页', y, 'pause-home', null, { variant: 'secondary' }) + 20;
    return y;
  }

  function render() {
    if (!dirty) return;
    dirty = false;
    scrollHits = [];
    fixedHits = [];
    footerReserve = 0;
    observeFooter = null;
    c.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0);
    c.fillStyle = '#F2EBDD';
    c.fillRect(0, 0, ui.W, ui.H);

    let contentHeight = 0;
    if (view === 'home') {
      headerH = 0;
      c.save();
      c.translate(0, -scroll);
      contentHeight = drawHome();
      c.restore();
    } else if (view === 'game') {
      contentHeight = drawGame();
    } else if (view === 'knowledge') {
      drawHeader(knowledgeCardId ? '知识卡' : '知识手册', '返回', 'knowledge-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawKnowledge(12);
      c.restore();
    } else if (view === 'sources') {
      drawHeader('依据与边界', '返回', 'sources-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawSources(12);
      c.restore();
    } else if (view === 'settings') {
      drawHeader('声音与显示', '返回', 'settings-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawSettings(12);
      c.restore();
    } else if (view === 'pause') {
      drawHeader('暂停一下', '继续', 'pause-continue');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawPause(12);
      c.restore();
    }

    if (view === 'game') {
      // header already drawn inside drawGame, content drawn with scroll translation?
      // drawGame above drew content without translation; handle scroll by re-rendering? We need translate for game content.
    }
    // 重新处理 game 视图的滚动：drawGame 直接在屏幕坐标绘制，无法滚动；改为在 drawGame 前 translate 需要重构。
    // 为保持代码简单，game 视图在 drawGame 内部已经使用当前 scroll? 未处理。
    // 见下方修正：我们改为在 drawGame 外层统一 translate。
    if (view === 'game' && run && run.phase === 'OBSERVE' && observeFooter) {
      const h = 48;
      const y = ui.safe.bottom - h - 12;
      const band = ui.symmetricBand(y - 8, y + h + 8);
      const bw = Math.min(band.width - 8, 340);
      const bx = band.cx - bw / 2;
      c.fillStyle = 'rgba(248,244,234,0.96)';
      c.fillRect(0, y - 10, ui.W, h + 22);
      c.fillStyle = C_LINE;
      c.fillRect(0, y - 10, ui.W, 1);
      ui.rr(bx, y, bw, h, 14);
      c.fillStyle = observeFooter.enabled ? C_JADE : '#9DB6B2';
      c.fill();
      c.strokeStyle = observeFooter.enabled ? C_JADE_DARK : 'rgba(16,45,64,0.12)';
      c.lineWidth = 1.5;
      c.stroke();
      ui.text(observeFooter.text, band.cx, y + h / 2, { size: ui.fitText(observeFooter.text, bw - 28, 16, 12, 800), weight: 800, color: C_PORCELAIN });
      if (observeFooter.enabled) fixedHits.push({ x: bx, y, w: bw, h, id: 'decide-cta' });
    }
    maxScroll = Math.max(0, Math.round(headerH + contentHeight + 18 + footerReserve - ui.safe.bottom));
    if (scroll > maxScroll) scroll = maxScroll;
    if (scroll < 0) scroll = 0;
  }

  // ---------------- 交互 ----------------
  function hitAt(px, py) {
    for (let i = fixedHits.length - 1; i >= 0; i -= 1) {
      if (ui.hit(fixedHits[i], px, py)) return fixedHits[i];
    }
    const cy = py - headerH + scroll;
    for (let i = scrollHits.length - 1; i >= 0; i -= 1) {
      if (ui.hit(scrollHits[i], px, cy)) return scrollHits[i];
    }
    return null;
  }

  function activate(h) {
    if (!h) return;
    const id = h.id;
    const data = h.data;
    if (id === 'pause') { openPause(); return; }
    if (id === 'home-primary') {
      if (run && run.phase === 'SUMMARY') { view = 'game'; scroll = 0; mark(); }
      else if (run) continueRun();
      else startNewRun();
      return;
    }
    if (id === 'home-knowledge') { openKnowledge('home'); return; }
    if (id === 'home-settings') { openSettings('home'); return; }
    if (id === 'intro-next') {
      const o = C.opening;
      if ((run.introIndex || 0) < o.dialogues.length - 1) { run.introIndex = (run.introIndex || 0) + 1; save(); mark(); }
      else setPhase('OBSERVE');
      return;
    }
    if (id === 'obs') { toggleObs(data); return; }
    if (id === 'decide-cta') { setPhase('DECIDE'); return; }
    if (id === 'choice') { choiceDraft = data; mark(); return; }
    if (id === 'confirm-choice') { confirmChoice(); return; }
    if (id === 'assist-choice') { assistChoice(); return; }
    if (id === 'feedback-adjust') { setPhase('DECIDE'); return; }
    if (id === 'feedback-continue') { setPhase('ACT'); return; }
    if (id === 'card') { tapCard(data); return; }
    if (id === 'target') { tapTarget(data); return; }
    if (id === 'direction') { const sc = scene(); const r = sc && sc.action.regions ? sc.action.regions.find((z) => z.id === data.region) : null; if (r) tapDirection(r, data.dir); return; }
    if (id === 'event-choice') {
      const sc = scene();
      const ap = actionProgress();
      const cur = timelineCurrent(sc.action, ap);
      if (cur) { ap.eventSelections[cur.id] = data; save(); mark(); }
      return;
    }
    if (id === 'event-advance') {
      const sc = scene();
      const ap = actionProgress();
      const cur = timelineCurrent(sc.action, ap);
      if (!cur) return;
      const ch = cur.choices.find((z) => z.id === ap.eventSelections[cur.id]);
      if (!ch) return;
      if (ch.appropriate) {
        ap.advancedEvents.push(cur.id);
        ap.msg = null;
        save();
        mark();
      } else {
        ap.msg = ch.feedback;
        mark();
      }
      return;
    }
    if (id === 'confirm-action') { confirmAction(); return; }
    if (id === 'explain-source') {
      const sc = scene();
      const cf = sc.completionFeedback;
      openSources(cf.claimIds, cf.sourceIds, { view: 'game' });
      return;
    }
    if (id === 'explain-continue') { explainContinue(); return; }
    if (id === 'next-scene') { nextScene(); return; }
    if (id === 'transfer-start') { run.transfer.introSeen = true; save(); mark(); return; }
    if (id === 'transfer-choice') { tapTransferChoice(data); return; }
    if (id === 'transfer-source') { openSources(data.claimIds, data.sourceIds, { view: 'game' }); return; }
    if (id === 'transfer-next') { transferNext(); return; }
    if (id === 'transfer-retry') { transferFeedback = null; mark(); return; }
    if (id === 'ending-continue') { setPhase('SUMMARY'); return; }
    if (id === 'summary-review') { openKnowledge('game'); return; }
    if (id === 'summary-knowledge') { knowledgeReturnView = 'game'; knowledgeCardId = data; view = 'knowledge'; scroll = 0; mark(); return; }
    if (id === 'summary-restart') { restartConfirm = true; mark(); return; }
    if (id === 'restart-confirm') { restartRun(); return; }
    if (id === 'restart-cancel') { restartConfirm = false; mark(); return; }
    if (id === 'summary-home') { view = 'home'; scroll = 0; mark(); return; }
    if (id === 'knowledge-back') {
      if (knowledgeCardId) { knowledgeCardId = null; scroll = 0; mark(); }
      else { view = knowledgeReturnView || 'home'; scroll = 0; mark(); }
      return;
    }
    if (id === 'knowledge-card') { knowledgeCardId = data; scroll = 0; mark(); return; }
    if (id === 'knowledge-source') {
      openSources(data.claimIds, data.sourceIds, { view: 'knowledge', cardId: knowledgeCardId });
      return;
    }
    if (id === 'knowledge-return') {
      view = knowledgeReturnView || 'home';
      knowledgeCardId = null;
      scroll = 0;
      mark();
      return;
    }
    if (id === 'sources-back') {
      const to = sourceCtx && sourceCtx.returnTo;
      if (to && to.view === 'knowledge') { view = 'knowledge'; knowledgeCardId = to.cardId || null; }
      else { view = 'game'; }
      scroll = 0;
      mark();
      return;
    }
    if (id === 'settings-back') { view = settingsReturnView || 'home'; scroll = 0; mark(); return; }
    if (id === 'toggle-motion') { store.settings.reducedMotion = !store.settings.reducedMotion; save(); mark(); return; }
    if (id === 'reset-settings') { store.settings.reducedMotion = false; save(); mark(); return; }
    if (id === 'pause-continue') { goBackToGame(); return; }
    if (id === 'pause-knowledge') { openKnowledge('pause'); return; }
    if (id === 'pause-settings') { openSettings('pause'); return; }
    if (id === 'pause-home') { view = 'home'; scroll = 0; mark(); return; }
  }

  function pointerDown(x, y) {
    dragging = true;
    moved = false;
    downX = x;
    downY = y;
    dragStartY = y;
    dragStartScroll = scroll;
  }

  function pointerMove(x, y) {
    if (!dragging) return;
    if (Math.abs(y - downY) > 8 || Math.abs(x - downX) > 8) moved = true;
    if (moved) {
      const dy = dragStartY - y;
      const next = Math.max(0, Math.min(maxScroll, dragStartScroll + dy));
      if (next !== scroll) { scroll = next; mark(); }
    }
  }

  function pointerUp(x, y) {
    if (!dragging) return;
    dragging = false;
    if (!moved) {
      const h = hitAt(x, y);
      if (h) activate(h);
    }
    mark();
  }

  function pointerCancel() { dragging = false; }

  // 修正：game 视图需要滚动，因此把 drawGame 内容包在 translate 中。
  // 重写 render 为统一处理。
  function renderAll() {
    if (!dirty) return;
    dirty = false;
    scrollHits = [];
    fixedHits = [];
    footerReserve = 0;
    observeFooter = null;
    c.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0);
    c.fillStyle = '#F2EBDD';
    c.fillRect(0, 0, ui.W, ui.H);
    let contentHeight = 0;
    if (view === 'home') {
      headerH = 0;
      c.save();
      c.translate(0, -scroll);
      contentHeight = drawHome();
      c.restore();
    } else if (view === 'game') {
      const sc = scene();
      if (!run || !sc) { view = 'home'; contentHeight = drawHome(); }
      else {
        let headerTitle = '';
        const phase = run.phase;
        if (phase === 'INTRO') headerTitle = '开场';
        else if (phase === 'TRANSFER') headerTitle = '明天也能自己作决定';
        else if (phase === 'ENDING') headerTitle = '共同结局';
        else if (phase === 'SUMMARY') headerTitle = '今天的收获';
        else headerTitle = '任务 ' + (run.sceneIndex + 1) + '/' + SCENES.length;
        drawHeader(headerTitle, '暂停', 'pause', '无声');
        c.save();
        c.translate(0, headerH - scroll);
        if (phase === 'INTRO') contentHeight = drawIntro(12);
        else if (phase === 'OBSERVE') contentHeight = drawObserve(12, sc);
        else if (phase === 'DECIDE') contentHeight = drawDecide(12, sc);
        else if (phase === 'DECISION_FEEDBACK') contentHeight = drawDecisionFeedback(12, sc);
        else if (phase === 'ACT') contentHeight = drawAct(12, sc);
        else if (phase === 'EXPLAIN') contentHeight = drawExplain(12, sc);
        else if (phase === 'SCENE_COMPLETE') contentHeight = drawSceneComplete(12, sc);
        else if (phase === 'TRANSFER') contentHeight = drawTransfer(12);
        else if (phase === 'ENDING') contentHeight = drawEnding(12);
        else if (phase === 'SUMMARY') contentHeight = drawSummary(12);
        c.restore();
      }
    } else if (view === 'knowledge') {
      drawHeader(knowledgeCardId ? '知识卡' : '知识手册', '返回', 'knowledge-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawKnowledge(12);
      c.restore();
    } else if (view === 'sources') {
      drawHeader('依据与边界', '返回', 'sources-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawSources(12);
      c.restore();
    } else if (view === 'settings') {
      drawHeader('声音与显示', '返回', 'settings-back');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawSettings(12);
      c.restore();
    } else if (view === 'pause') {
      drawHeader('暂停一下', '继续', 'pause-continue');
      c.save();
      c.translate(0, headerH - scroll);
      contentHeight = drawPause(12);
      c.restore();
    }
    if (view === 'game' && run && run.phase === 'OBSERVE' && observeFooter) {
      const h = 48;
      const y = ui.safe.bottom - h - 12;
      const band = ui.symmetricBand(y - 8, y + h + 8);
      const bw = Math.min(band.width - 8, 340);
      const bx = band.cx - bw / 2;
      c.fillStyle = 'rgba(248,244,234,0.96)';
      c.fillRect(0, y - 10, ui.W, h + 22);
      c.fillStyle = C_LINE;
      c.fillRect(0, y - 10, ui.W, 1);
      ui.rr(bx, y, bw, h, 14);
      c.fillStyle = observeFooter.enabled ? C_JADE : '#9DB6B2';
      c.fill();
      c.strokeStyle = observeFooter.enabled ? C_JADE_DARK : 'rgba(16,45,64,0.12)';
      c.lineWidth = 1.5;
      c.stroke();
      ui.text(observeFooter.text, band.cx, y + h / 2, { size: ui.fitText(observeFooter.text, bw - 28, 16, 12, 800), weight: 800, color: C_PORCELAIN });
      if (observeFooter.enabled) fixedHits.push({ x: bx, y, w: bw, h, id: 'decide-cta' });
    }
    maxScroll = Math.max(0, Math.round(headerH + contentHeight + 18 + footerReserve - ui.safe.bottom));
    if (scroll > maxScroll) scroll = maxScroll;
    if (scroll < 0) scroll = 0;
    // 滚动提示条
    if (maxScroll > 0) {
      const trackH = ui.H - headerH - 16;
      const thumbH = Math.max(28, trackH * (ui.H - headerH) / (headerH + contentHeight + 18));
      const thumbY = headerH + 8 + (trackH - thumbH) * (scroll / maxScroll);
      c.fillStyle = 'rgba(16,45,64,0.10)';
      ui.rr(ui.W - 6, headerH + 8, 3, trackH, 1.5);
      c.fill();
      c.fillStyle = 'rgba(16,45,64,0.34)';
      ui.rr(ui.W - 6, thumbY, 3, thumbH, 1.5);
      c.fill();
    }
  }

  function mount() {
    mounted = true;
    if (!run && store.run) run = store.run;
    mark();
  }
  function unmount() { mounted = false; }
  function layout() { scroll = 0; mark(); }
  function onHide() { /* no timers */ }
  function onShow() { mark(); }

  return {
    mount, unmount, layout,
    pointerDown, pointerMove, pointerUp, pointerCancel,
    update() {},
    render() { renderAll(); },
    onHide, onShow,
  };
}
