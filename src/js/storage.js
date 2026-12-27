// 存档读写、校验与坏档恢复（纯静态 H5，仅使用浏览器 localStorage）
export const SAVE_KEY = 'skincare_battle_save_v1';
export const BACKUP_KEY = 'skincare_battle_save_v1_backup';
export const SCHEMA_VERSION = 1; // save schema version; contentVersion is checked separately

const PERSIST_PHASES = ['INTRO', 'OBSERVE', 'DECIDE', 'DECISION_FEEDBACK', 'ACT', 'EXPLAIN', 'SCENE_COMPLETE', 'TRANSFER', 'ENDING', 'SUMMARY'];
const PRACTICE_PHASES = ['OBSERVE', 'DECIDE', 'DECISION_FEEDBACK', 'ACT', 'EXPLAIN', 'PRACTICE_DONE'];

export function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function defaultSettings(content) {
  return {
    audioEnabled: Boolean(content.settings.audioEnabledDefault),
    musicVolume: Number(content.settings.musicVolumeDefault),
    sfxVolume: Number(content.settings.sfxVolumeDefault),
    reducedMotion: null, // null = 跟随设备系统偏好
  };
}

export function validSettings(raw, defaults) {
  const out = { ...defaults };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (typeof raw.audioEnabled === 'boolean') out.audioEnabled = raw.audioEnabled;
  if (typeof raw.musicVolume === 'number' && Number.isFinite(raw.musicVolume) && raw.musicVolume >= 0 && raw.musicVolume <= 1) out.musicVolume = raw.musicVolume;
  if (typeof raw.sfxVolume === 'number' && Number.isFinite(raw.sfxVolume) && raw.sfxVolume >= 0 && raw.sfxVolume <= 1) out.sfxVolume = raw.sfxVolume;
  if (raw.reducedMotion === null || typeof raw.reducedMotion === 'boolean') out.reducedMotion = raw.reducedMotion;
  return out;
}

export function validKnowledge(raw, content) {
  const ids = new Set(content.knowledgeCards.map((k) => k.id));
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const id of raw) {
    if (typeof id === 'string' && ids.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function validSceneId(content, id) {
  return typeof id === 'string' && content.scenes.some((s) => s.id === id);
}

function getScene(content, id) {
  return content.scenes.find((s) => s.id === id);
}

function validChoiceId(scene, id) {
  return typeof id === 'string' && scene.choices.some((c) => c.id === id);
}

function sanitizePlacements(raw, scene) {
  const action = scene.action;
  const out = {};
  if (!isObj(raw)) return out;
  if (action.kind === 'sort' || (action.kind === 'tray' && (action.mode === 'keep' || action.mode === 'order'))) {
    const cards = new Map(action.cards.map((c) => [c.id, c]));
    const targetIds = new Set(action.targets.map((t) => t.id));
    for (const [cid, tid] of Object.entries(raw)) {
      const card = cards.get(cid);
      if (!card || !targetIds.has(tid)) continue;
      if (card.targetId && card.targetId === tid) out[cid] = tid;
    }
  } else if (action.kind === 'tray' && action.mode === 'direction') {
    const ids = new Set(action.cards.map((c) => c.id));
    const targetIds = new Set(action.targets.map((t) => t.id));
    for (const [cid, tid] of Object.entries(raw)) {
      if (ids.has(cid) && targetIds.has(tid)) out[cid] = tid;
    }
  }
  return out;
}

function sanitizeDirections(raw, scene) {
  const out = {};
  const action = scene.action;
  if (!isObj(raw) || action.mode !== 'direction') return out;
  const dirs = new Set(action.directions.map((d) => d.id));
  for (const r of action.regions) {
    const val = raw[r.id];
    if (typeof val === 'string' && dirs.has(val) && val === r.correctDirection) out[r.id] = val;
  }
  return out;
}

function sanitizeActionProgress(raw, scene) {
  const action = scene.action;
  if (raw === undefined || raw === null) return {};
  if (!isObj(raw)) return null;
  if (action.kind === 'timeline') {
    const order = action.events.map((e) => e.id);
    let advanced = Array.isArray(raw.advancedEvents) ? raw.advancedEvents.filter((x) => order.includes(x)) : [];
    // 只接受顺序前缀（不能跳过）
    const prefix = [];
    for (const id of order) {
      if (advanced.includes(id)) prefix.push(id);
      else break;
    }
    advanced = prefix;
    const selections = {};
    const cur = order[advanced.length];
    if (cur && isObj(raw.eventSelections)) {
      const ev = action.events.find((e) => e.id === cur);
      const choiceId = raw.eventSelections[cur];
      if (ev && ev.choices.some((c) => c.id === choiceId && c.appropriate)) selections[cur] = choiceId;
    }
    return { advancedEvents: advanced, eventSelections: selections };
  }
  if (action.kind === 'tray' && action.mode === 'direction') {
    return { placements: sanitizePlacements(raw.placements, scene), directions: sanitizeDirections(raw.directions, scene) };
  }
  return { placements: sanitizePlacements(raw.placements, scene) };
}

function baseState() {
  return {
    id: 'local-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    startedAt: new Date().toISOString(),
    openingIndex: 0,
    sceneId: 'S1',
    phase: 'INTRO',
    observed: {},
    firstChoices: {},
    latestChoices: {},
    wrongAttempts: {},
    completedScenes: [],
    actionProgress: {},
    transferIntroSeen: false,
    transfer: { index: 0, firstChoices: {}, latestChoices: {}, completed: [] },
    ending: null,
  };
}

export function newRun(content) {
  return baseState();
}

export function newPractice(sceneId) {
  return {
    sceneId,
    phase: 'OBSERVE',
    observed: { [sceneId]: [] },
    firstChoices: {},
    latestChoices: {},
    wrongAttempts: {},
    actionProgress: {},
  };
}

export function validRun(raw, content) {
  if (!isObj(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  if (typeof raw.startedAt !== 'string') return null;
  if (!validSceneId(content, raw.sceneId)) return null;
  if (!PERSIST_PHASES.includes(raw.phase)) return null;

  const run = {
    id: raw.id,
    startedAt: raw.startedAt,
    openingIndex: Number.isInteger(raw.openingIndex) ? Math.min(Math.max(raw.openingIndex, 0), content.opening.dialogues.length - 1) : 0,
    sceneId: raw.sceneId,
    phase: raw.phase,
    observed: {},
    firstChoices: {},
    latestChoices: {},
    wrongAttempts: {},
    completedScenes: [],
    actionProgress: {},
    transferIntroSeen: Boolean(raw.transferIntroSeen),
    transfer: { index: 0, firstChoices: {}, latestChoices: {}, completed: [] },
    ending: null,
  };

  // observed
  if (isObj(raw.observed)) {
    for (const s of content.scenes) {
      const arr = raw.observed[s.id];
      if (arr === undefined) continue;
      if (!Array.isArray(arr)) return null;
      const ids = new Set(s.observations.map((o) => o.id));
      const clean = [];
      for (const id of arr) {
        if (typeof id !== 'string' || !ids.has(id)) return null;
        if (!clean.includes(id)) clean.push(id);
      }
      run.observed[s.id] = clean;
    }
  } else if (raw.observed !== undefined) return null;

  // choices
  for (const key of ['firstChoices', 'latestChoices']) {
    if (raw[key] !== undefined) {
      if (!isObj(raw[key])) return null;
      for (const [sid, cid] of Object.entries(raw[key])) {
        const scene = getScene(content, sid);
        if (!scene || !validChoiceId(scene, cid)) return null;
        run[key][sid] = cid;
      }
    }
  }
  if (isObj(raw.wrongAttempts)) {
    for (const [sid, n] of Object.entries(raw.wrongAttempts)) {
      if (validSceneId(content, sid) && Number.isInteger(n) && n >= 0 && n <= 20) run.wrongAttempts[sid] = n;
    }
  }

  // completed scenes
  if (raw.completedScenes !== undefined) {
    if (!Array.isArray(raw.completedScenes)) return null;
    const ids = new Set(content.scenes.map((s) => s.id));
    for (const sid of raw.completedScenes) {
      if (typeof sid !== 'string' || !ids.has(sid)) return null;
      if (!run.completedScenes.includes(sid)) run.completedScenes.push(sid);
    }
  }

  // action progress
  if (raw.actionProgress !== undefined) {
    if (!isObj(raw.actionProgress)) return null;
    for (const [sid, p] of Object.entries(raw.actionProgress)) {
      const scene = getScene(content, sid);
      if (!scene) return null;
      const clean = sanitizeActionProgress(p, scene);
      if (clean === null) return null;
      run.actionProgress[sid] = clean;
    }
  }

  // transfer
  const tr = raw.transfer;
  if (!isObj(tr)) return null;
  const qIds = content.transfer.questions.map((q) => q.id);
  const qById = new Map(content.transfer.questions.map((q) => [q.id, q]));
  if (!Number.isInteger(tr.index) || tr.index < 0 || tr.index > qIds.length) return null;
  for (const key of ['firstChoices', 'latestChoices']) {
    if (tr[key] !== undefined) {
      if (!isObj(tr[key])) return null;
      for (const [qid, cid] of Object.entries(tr[key])) {
        const q = qById.get(qid);
        if (!q || !q.choices.some((c) => c.id === cid)) return null;
        run.transfer[key][qid] = cid;
      }
    }
  }
  if (tr.completed !== undefined) {
    if (!Array.isArray(tr.completed)) return null;
    for (const qid of tr.completed) {
      if (!qIds.includes(qid)) return null;
      if (!run.transfer.completed.includes(qid)) run.transfer.completed.push(qid);
    }
  }
  run.transfer.index = tr.index;

  if (raw.ending !== null && raw.ending !== undefined) {
    if (!isObj(raw.ending)) return null;
    run.ending = { dialogueIndex: Number.isInteger(raw.ending.dialogueIndex) ? raw.ending.dialogueIndex : 0 };
  }

  // 稳定状态恢复：SCENE_COMPLETE 不入档，重复奖励/承接 idempotent
  if (run.phase === 'SCENE_COMPLETE') {
    const scene = getScene(content, run.sceneId);
    if (!run.completedScenes.includes(run.sceneId)) {
      run.phase = 'EXPLAIN';
    } else if (scene.nextStage === 'transfer' || !scene.nextSceneId) {
      run.phase = 'TRANSFER';
    } else {
      run.sceneId = scene.nextSceneId;
      run.phase = 'OBSERVE';
    }
  }
  // 阶段一致性：TRANSFER 的 index 已到 3 则是结局
  if (run.phase === 'TRANSFER' && run.transfer.index >= content.transfer.questions.length) run.phase = 'ENDING';
  // 若当前 scene 已完成但 phase 仍处于幕内（异常存档），恢复为下一幕或收尾
  if (['OBSERVE', 'DECIDE', 'DECISION_FEEDBACK', 'ACT'].includes(run.phase) && run.completedScenes.includes(run.sceneId)) {
    const scene = getScene(content, run.sceneId);
    if (scene.nextSceneId) {
      run.sceneId = scene.nextSceneId;
      run.phase = 'OBSERVE';
    } else {
      run.phase = 'TRANSFER';
    }
  }
  return run;
}

export function validPractice(raw, content) {
  if (raw === null || raw === undefined) return null;
  if (!isObj(raw)) return null;
  if (!validSceneId(content, raw.sceneId)) return null;
  if (!PRACTICE_PHASES.includes(raw.phase)) return null;
  const scene = getScene(content, raw.sceneId);
  const clean = newPractice(raw.sceneId);
  clean.phase = raw.phase;
  if (isObj(raw.observed)) {
    const arr = raw.observed[raw.sceneId];
    if (arr !== undefined) {
      if (!Array.isArray(arr)) return null;
      const ids = new Set(scene.observations.map((o) => o.id));
      const out = [];
      for (const id of arr) {
        if (typeof id !== 'string' || !ids.has(id)) return null;
        if (!out.includes(id)) out.push(id);
      }
      clean.observed[raw.sceneId] = out;
    }
  }
  if (isObj(raw.firstChoices)) {
    const cid = raw.firstChoices[raw.sceneId];
    if (cid !== undefined) {
      if (!validChoiceId(scene, cid)) return null;
      clean.firstChoices[raw.sceneId] = cid;
    }
  }
  if (isObj(raw.latestChoices)) {
    const cid = raw.latestChoices[raw.sceneId];
    if (cid !== undefined) {
      if (!validChoiceId(scene, cid)) return null;
      clean.latestChoices[raw.sceneId] = cid;
    }
  }
  if (isObj(raw.wrongAttempts)) {
    const n = raw.wrongAttempts[raw.sceneId];
    if (Number.isInteger(n) && n >= 0 && n <= 20) clean.wrongAttempts[raw.sceneId] = n;
  }
  if (raw.actionProgress !== undefined) {
    if (!isObj(raw.actionProgress)) return null;
    const p = raw.actionProgress[raw.sceneId];
    if (p !== undefined) {
      const sp = sanitizeActionProgress(p, scene);
      if (sp === null) return null;
      clean.actionProgress[raw.sceneId] = sp;
    }
  }
  return clean;
}

export function validSummary(raw, content) {
  if (!isObj(raw)) return null;
  if (typeof raw.runId !== 'string' || !raw.runId) return null;
  if (!isObj(raw.stats)) return null;
  const limits = { stamps: 6, knowledge: 6, firstDecisions: 6, transferCorrect: 3 };
  for (const [k, max] of Object.entries(limits)) {
    if (!Number.isInteger(raw.stats[k]) || raw.stats[k] < 0 || raw.stats[k] > max) return null;
  }
  const bands = content.summary.assessment.bands.map((b) => b.id);
  if (typeof raw.total !== 'number' || raw.total < 0 || raw.total > 9) return null;
  if (!bands.includes(raw.assessmentId)) return null;
  if (!Array.isArray(raw.correctedScenes) || !Array.isArray(raw.reviewKnowledgeIds)) return null;
  const sIds = new Set(content.scenes.map((s) => s.id));
  const kIds = new Set(content.knowledgeCards.map((k) => k.id));
  for (const x of raw.correctedScenes) if (!sIds.has(x)) return null;
  for (const x of raw.reviewKnowledgeIds) if (!kIds.has(x)) return null;
  return {
    runId: raw.runId,
    stats: { stamps: raw.stats.stamps, knowledge: raw.stats.knowledge, firstDecisions: raw.stats.firstDecisions, transferCorrect: raw.stats.transferCorrect },
    total: raw.total,
    assessmentId: raw.assessmentId,
    correctedScenes: [...raw.correctedScenes],
    reviewKnowledgeIds: [...raw.reviewKnowledgeIds],
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : new Date().toISOString(),
  };
}

function salvageBase(raw, content) {
  const defaults = defaultSettings(content);
  return {
    settings: validSettings(raw && raw.settings, defaults),
    unlockedKnowledge: validKnowledge(raw && raw.unlockedKnowledge, content),
    lastSummary: validSummary(raw && raw.lastSummary, content),
  };
}

function makeState(content, base, run, practice) {
  const defaults = defaultSettings(content);
  return {
    settings: base.settings || defaults,
    unlockedKnowledge: base.unlockedKnowledge || [],
    lastSummary: base.lastSummary || null,
    run: run === undefined ? null : run,
    practice: practice === undefined ? null : practice,
  };
}

function parseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, value: null };
  }
}

export function loadSave(content) {
  const defaults = defaultSettings(content);
  let store = null;
  let unavailable = false;
  try {
    store = window.localStorage;
    store.getItem(SAVE_KEY); // 某些环境在此抛 SecurityError
  } catch {
    unavailable = true;
    store = null;
  }
  if (unavailable) {
    return { state: makeState(content, { settings: defaults, unlockedKnowledge: [], lastSummary: null }, null, null), status: { kind: 'unavailable', storageAvailable: false, runRestored: false }, raw: null };
  }

  let mainText = null;
  let backupText = null;
  try {
    mainText = store.getItem(SAVE_KEY);
  } catch {
    return { state: makeState(content, { settings: defaults, unlockedKnowledge: [], lastSummary: null }, null, null), status: { kind: 'unavailable', storageAvailable: false, runRestored: false }, raw: null };
  }
  try {
    backupText = store.getItem(BACKUP_KEY);
  } catch {
    backupText = null;
  }
  if (mainText === null || mainText === '') {
    return { state: makeState(content, { settings: defaults, unlockedKnowledge: [], lastSummary: null }, null, null), status: { kind: 'empty', storageAvailable: true, runRestored: false }, raw: null };
  }

  const parsedMain = parseJson(mainText);

  const handleObject = (obj, kind) => {
    const base = salvageBase(obj, content);
    if (!isObj(obj)) return { state: makeState(content, base, null, null), status: { kind: 'bad', storageAvailable: true, runRestored: false }, raw: null };
    if (obj.schemaVersion !== SCHEMA_VERSION) {
      return { state: makeState(content, base, null, null), status: { kind: 'bad', storageAvailable: true, runRestored: false }, raw: null };
    }
    if (obj.contentVersion !== content.contentVersion) {
      return { state: makeState(content, base, null, null), status: { kind: 'incompatible', storageAvailable: true, runRestored: false }, raw: null };
    }
    let run = null;
    let runOk = true;
    if (obj.run !== null && obj.run !== undefined) {
      run = validRun(obj.run, content);
      if (run === null) runOk = false;
    }
    let practice = null;
    let practiceOk = true;
    if (obj.practice !== null && obj.practice !== undefined) {
      practice = validPractice(obj.practice, content);
      if (practice === null) practiceOk = false;
    }
    if (!runOk || !practiceOk) {
      // 非法 run/practice：只保留通过校验的设置与知识，重置当前轮
      return { state: makeState(content, base, null, null), status: { kind: 'bad', storageAvailable: true, runRestored: false }, raw: null };
    }
    // 练习要求主线存在且章节允许
    if (practice && !run) practice = null;
    return { state: makeState(content, base, run, practice), status: { kind, storageAvailable: true, runRestored: Boolean(run) }, raw: null };
  };

  if (parsedMain.ok) {
    const res = handleObject(parsedMain.value, 'ok');
    if (res.status.kind === 'ok' || (res.status.kind === 'incompatible' && !backupText)) return res;
    // 若主档内容校验失败但存在备份，优先恢复备份
    if (res.status.kind === 'bad' && backupText) {
      const parsedBackup = parseJson(backupText);
      if (parsedBackup.ok) {
        const bres = handleObject(parsedBackup.value, 'backup');
        if (bres.status.kind === 'backup' || bres.status.kind === 'ok') return { ...bres, status: { ...bres.status, kind: 'backup' } };
      }
    }
    if (res.status.kind === 'incompatible') return res;
  }

  // 主档不是合法 JSON，尝试备份
  if (backupText) {
    const parsedBackup = parseJson(backupText);
    if (parsedBackup.ok) {
      const bres = handleObject(parsedBackup.value, 'backup');
      if (bres.status.kind === 'backup' || bres.status.kind === 'ok') {
        return { ...bres, status: { ...bres.status, kind: 'backup' } };
      }
    }
  }

  // 主档损坏且无有效备份：若主档 JSON 可解析，仍尽量抢救设置与知识；否则使用默认值
  if (parsedMain.ok) {
    const base = salvageBase(parsedMain.value, content);
    return { state: makeState(content, base, null, null), status: { kind: parsedMain.value && parsedMain.value.contentVersion !== content.contentVersion ? 'incompatible' : 'bad', storageAvailable: true, runRestored: false }, raw: null };
  }
  return { state: makeState(content, { settings: defaults, unlockedKnowledge: [], lastSummary: null }, null, null), status: { kind: 'bad', storageAvailable: true, runRestored: false }, raw: null };
}

export function saveState(state, storageAvailable) {
  if (!storageAvailable) return { ok: false, storageAvailable: false, memoryOnly: true };
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    contentVersion: state.contentVersion,
    revision: state.revision,
    savedAt: new Date().toISOString(),
    settings: state.settings,
    unlockedKnowledge: state.unlockedKnowledge,
    lastSummary: state.lastSummary,
    run: state.run,
    practice: state.practice,
  };
  const text = JSON.stringify(payload);
  try {
    const store = window.localStorage;
    let previous = null;
    try {
      const old = store.getItem(SAVE_KEY);
      if (old) {
        const p = JSON.parse(old);
        if (p && p.schemaVersion === SCHEMA_VERSION && p.contentVersion === state.contentVersion && p.run !== undefined) previous = old;
      }
    } catch {
      previous = null;
    }
    store.setItem(SAVE_KEY, text);
    try {
      if (previous) store.setItem(BACKUP_KEY, previous);
    } catch {
      /* 备份写失败不阻断主档 */
    }
    return { ok: true, storageAvailable: true };
  } catch {
    return { ok: false, storageAvailable: false, memoryOnly: true };
  }
}

export function storageAvailableProbe() {
  try {
    const store = window.localStorage;
    store.getItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
