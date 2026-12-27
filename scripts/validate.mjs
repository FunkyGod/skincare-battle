// 零依赖静态校验：内容/美术/音频/构建输入
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function validateAll({ silent = false } = {}) {
  const errors = [];
  const warnings = [];
  const info = [];
  const fail = (msg) => errors.push(msg);
  const warn = (msg) => warnings.push(msg);
  const note = (msg) => info.push(msg);

  const contentPath = path.join(ROOT, 'docs/design/content.json');
  let content;
  try {
    content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  } catch (err) {
    fail(`content.json 无法解析: ${err.message}`);
    return report();
  }
  const contentSha = sha256(fs.readFileSync(contentPath));
  note(`content.json: schemaVersion=${content.schemaVersion}, contentVersion=${content.contentVersion}, sha256=${contentSha}`);

  if (content.schemaVersion !== 1) fail('content.schemaVersion 必须为 1');
  if (content.contentVersion !== '1.1') fail(`content.contentVersion 期望 1.1，实际 ${content.contentVersion}`);
  if (content.locale !== 'zh-CN') fail('content.locale 必须为 zh-CN');
  if (!Array.isArray(content.scenes) || content.scenes.length !== 6) fail('scenes 必须为 6 幕');
  const ids = (arr) => new Set((arr || []).map((x) => x.id));
  for (const [key, len] of [['knowledgeCards', 6], ['medicalClaims', 15], ['sources', 13], ['diagrams', 6], ['tutorials', 4]]) {
    if (!Array.isArray(content[key]) || content[key].length !== len) fail(`${key} 数量应为 ${len}`);
  }
  if (Object.keys(content.systemText || {}).length !== 41) fail('systemText 应为 41 键');
  if ((content.opening?.dialogues || []).length !== 4) fail('开场对白应为 4 段');
  if ((content.ending?.dialogues || []).length !== 3) fail('结局对白应为 3 段');
  if ((content.transfer?.questions || []).length !== 3) fail('迁移题应为 3 题');

  // 场景/观察/选择映射
  const expectedScenes = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
  const sceneIds = content.scenes.map((s) => s.id);
  if (JSON.stringify(sceneIds) !== JSON.stringify(expectedScenes)) fail(`场景顺序异常: ${sceneIds.join(',')}`);
  const expectedChoice = { S1: 'B', S2: 'A', S3: 'C', S4: 'B', S5: 'C', S6: 'A' };
  const expectedDir = { S1: 'tray/order', S2: 'tray/direction', S3: 'sort/twoGroups', S4: 'timeline/simulatedEvents', S5: 'tray/keep', S6: 'sort/twoGroups' };
  let obsCount = 0;
  let choiceCount = 0;
  for (const s of content.scenes) {
    if ((s.observations || []).length !== 3) fail(`${s.id} 观察点应为 3`);
    if ((s.choices || []).length !== 3) fail(`${s.id} 主选项应为 3`);
    obsCount += (s.observations || []).length;
    choiceCount += (s.choices || []).length;
    const ch = s.choices.find((c) => c.id === s.appropriateChoiceId);
    if (!ch || !ch.appropriate) fail(`${s.id} appropriateChoiceId 未指向合适选项`);
    if (s.appropriateChoiceId !== `${s.id}.${expectedChoice[s.id]}`) fail(`${s.id} 合适选项期望 ${s.id}.${expectedChoice[s.id]}，实际 ${s.appropriateChoiceId}`);
    const kindMode = `${s.action?.kind}/${s.action?.mode}`;
    if (kindMode !== expectedDir[s.id]) fail(`${s.id} 操作类型期望 ${expectedDir[s.id]}，实际 ${kindMode}`);
    for (const o of s.observations) {
      if (!o.id || !o.label || !o.text) fail(`${s.id} 观察点缺字段`);
      for (const cid of o.claimIds || []) if (!ids(content.medicalClaims).has(cid)) fail(`${o.id} 未知 claim ${cid}`);
      for (const sid of o.sourceIds || []) if (!ids(content.sources).has(sid)) fail(`${o.id} 未知 source ${sid}`);
    }
    for (const c of s.choices) {
      if (!c.text || !c.feedback || !c.characterReply?.text) fail(`${c.id} 反馈字段不全`);
      if (c.appropriate === true && c.nextOnFeedback !== 'action') fail(`${c.id} 合适选项 nextOnFeedback 应为 action`);
      if (c.appropriate === false && c.nextOnFeedback !== 'decision') fail(`${c.id} 错误选项 nextOnFeedback 应为 decision`);
    }
    if (!s.action?.completion) fail(`${s.id} 操作定义不全`);
    if (s.action?.kind === 'timeline') {
      if (!Array.isArray(s.action.events) || s.action.events.length !== 3) fail(`${s.id} 时间线事件应为 3 个`);
    } else if (!s.action?.cards || !s.action?.targets) fail(`${s.id} 操作定义不全`);
    if (s.reward?.knowledgeId !== `K${s.id.slice(1)}` || s.reward?.stampId !== s.id) fail(`${s.id} reward 映射异常`);
    if (s.diagramId !== `D0${s.id.slice(1)}`) fail(`${s.id} diagram 映射异常`);
    if (!s.completionFeedback?.text) fail(`${s.id} completionFeedback 缺失`);
  }
  if (obsCount !== 18) fail(`观察点总数应为 18，实际 ${obsCount}`);
  if (choiceCount !== 18) fail(`主选项总数应为 18，实际 ${choiceCount}`);

  // 收尾题答案
  const ft = content.transfer.questions;
  const expectedF = { F1: 'B', F2: 'A', F3: 'B' };
  for (const q of ft) {
    if (q.appropriateChoiceId !== `${q.id}.${expectedF[q.id]}`) fail(`${q.id} 合适答案期望 ${expectedF[q.id]}，实际 ${q.appropriateChoiceId}`);
    for (const c of q.choices) {
      for (const cid of c.claimIds || []) if (!ids(content.medicalClaims).has(cid)) fail(`${q.id} 未知 claim ${cid}`);
      for (const sid of c.sourceIds || []) if (!ids(content.sources).has(sid)) fail(`${q.id} 未知 source ${sid}`);
    }
  }

  // 知识卡/主张/来源/图解
  const cardIds = ids(content.knowledgeCards);
  const claimIds = ids(content.medicalClaims);
  const sourceIds = ids(content.sources);
  for (const k of content.knowledgeCards) {
    if (!k.title || !k.body || !k.boundary) fail(`${k.id} 知识卡缺字段`);
    for (const cid of k.claimIds || []) if (!claimIds.has(cid)) fail(`${k.id} 未知 claim ${cid}`);
    for (const sid of k.sourceIds || []) if (!sourceIds.has(sid)) fail(`${k.id} 未知 source ${sid}`);
  }
  for (const c of content.medicalClaims) {
    if (!c.allowedCopy || !c.limits) fail(`${c.id} 主张缺字段`);
    for (const sid of c.sourceIds || []) if (!sourceIds.has(sid)) fail(`${c.id} 未知 source ${sid}`);
  }
  for (const s of content.sources) {
    if (!s.organization || !s.title || !/^https?:\/\//.test(s.url || '') || !s.checkedAt) fail(`${s.id} 来源字段不全`);
  }
  for (const d of content.diagrams) {
    if (d.label !== content.medicalPolicy?.diagramLabel) fail(`${d.id} label 与 medicalPolicy 不一致`);
    for (const cid of d.claimIds || []) if (!claimIds.has(cid)) fail(`${d.id} 未知 claim ${cid}`);
  }
  if (content.medicalPolicy?.diagramLabel !== '原理示意，非检测结果') fail('diagramLabel 必须为 原理示意，非检测结果');

  // systemText 占位符完整
  for (const [key, val] of Object.entries(content.systemText || {})) {
    for (const ph of val.placeholders || []) {
      if (!String(val.text || '').includes(`{${ph}}`)) fail(`${key} 声明占位符 ${ph} 但文本中不存在`);
    }
    if ((val.buttons || []).some((b) => typeof b !== 'string' || !b)) fail(`${key} buttons 异常`);
  }

  // 评语区间覆盖 0—9
  const bands = content.summary?.assessment?.bands || [];
  for (let n = 0; n <= 9; n += 1) {
    const hits = bands.filter((b) => n >= b.minInclusive && n <= b.maxInclusive);
    if (hits.length !== 1) fail(`评语区间 ${n} 命中 ${hits.length} 个`);
  }

  // 美术契约
  const artIdsExpected = content.presentation.artAssets.map((a) => a.id);
  const artManifestPath = path.join(ROOT, 'src/data/art.manifest.json');
  let art;
  try {
    art = JSON.parse(fs.readFileSync(artManifestPath, 'utf8'));
  } catch (err) {
    fail(`art.manifest.json 无法解析: ${err.message}`);
    art = null;
  }
  if (art) {
    if (art.schemaVersion !== 1) fail('art schemaVersion 必须为 1');
    if (!art.ArtRevision && !art.artRevision) fail('art.artRevision 缺失');
    if (art.oldArtExcluded !== true) fail('art.oldArtExcluded 必须为 true');
    if (art.styleDecision !== 'ghibli-hand-drawn-anime') fail('art.styleDecision 应为 ghibli-hand-drawn-anime');
    if (!Array.isArray(art.assets) || art.assets.length !== 9) fail('art.manifest assets 必须为 9 项');
    const got = (art.assets || []).map((a) => a.id);
    for (const id of artIdsExpected) if (!got.includes(id)) fail(`美术缺少稳定 ID ${id}`);
    for (const id of got) if (!artIdsExpected.includes(id)) fail(`美术多出未声明 ID ${id}`);
    const byId = new Map((art.assets || []).map((a) => [a.id, a]));
    for (const a of art.assets || []) {
      if (a.status !== 'ready') fail(`美术 ${a.id} status 非 ready`);
      if (a.mime !== 'image/webp') fail(`美术 ${a.id} 发布文件应为 image/webp`);
      if (!a.alt || !a.alt.trim()) fail(`美术 ${a.id} alt 为空`);
      if (!a.generationRecord) fail(`美术 ${a.id} generationRecord 缺失`);
      if (a.visualChecked !== true || a.adultConfirmed !== true) fail(`美术 ${a.id} 缺少视觉/成年确认`);
      if (!a.path || a.path.includes('archive') || a.path.includes('..')) fail(`美术 ${a.id} 路径非法: ${a.path}`);
      const file = path.join(ROOT, 'public', a.path.replace(/^assets\//, 'assets/'));
      if (!fs.existsSync(file)) {
        fail(`美术文件不存在: public/${a.path}`);
        continue;
      }
      const buf = fs.readFileSync(file);
      if (buf.length !== a.bytes) fail(`美术 ${a.id} 字节数不符: 清单 ${a.bytes} 实际 ${buf.length}`);
      const sha = sha256(buf);
      if (sha !== a.sha256) fail(`美术 ${a.id} SHA-256 不符: 清单 ${a.sha256} 实际 ${sha}`);
      const ascii = buf.subarray(0, 12).toString('ascii');
      if (!ascii.startsWith('RIFF') || !ascii.includes('WEBP')) fail(`美术 ${a.id} 不是合法 WebP 头`);
      if (buf.length < 1000) fail(`美术 ${a.id} 文件异常过小`);
    }
    for (const s of content.scenes) {
      const bind = art.sceneBindings?.[s.id];
      if (!bind) { fail(`sceneBindings 缺少 ${s.id}`); continue; }
      if (bind.artAssetId !== s.artAssetId) fail(`${s.id} sceneBindings.artAssetId=${bind.artAssetId} 与 content ${s.artAssetId} 不一致`);
      if (!byId.has(bind.artAssetId)) fail(`${s.id} 绑定未知美术 ${bind.artAssetId}`);
      for (const o of s.observations) {
        const h = bind.hotspots?.[o.id];
        if (!h) { fail(`热点绑定缺少 ${o.id}`); continue; }
        if (h.mode === 'hotspot') {
          if (!(h.x >= 0 && h.x <= 1 && h.y >= 0 && h.y <= 1)) fail(`${o.id} 热点坐标越界`);
          if (!h.label) fail(`${o.id} 热点 label 为空`);
        } else if (h.mode !== 'badge') fail(`${o.id} 热点 mode 非 hotspot/badge`);
      }
      for (const oid of Object.keys(bind.hotspots || {})) {
        if (!s.observations.some((o) => o.id === oid)) fail(`${s.id} sceneBindings 多出未知热点 ${oid}`);
      }
    }
    for (const sd of art.sourceDocs || []) {
      const p = path.join(ROOT, sd.path);
      if (!fs.existsSync(p)) fail(`art sourceDoc 不存在: ${sd.path}`);
      else if (sd.sha256 && sha256(fs.readFileSync(p)) !== sd.sha256) warn(`art sourceDoc 哈希已变化: ${sd.path}（清单可能需重新核定）`);
    }
    note(`art: ${art.artRevision} · ${art.assets.length} 项 · 18 个观察点绑定已核对`);
  }

  // 音频契约（按用户决定允许 skippedByUser 的待接入状态；不得伪造可用）
  const audioPath = path.join(ROOT, 'src/data/audio.manifest.json');
  let audio;
  try {
    audio = JSON.parse(fs.readFileSync(audioPath, 'utf8'));
  } catch (err) {
    fail(`audio.manifest.json 无法解析: ${err.message}`);
    audio = null;
  }
  if (audio) {
    if (audio.schemaVersion !== 1) fail('audio schemaVersion 必须为 1');
    if (!audio.audioRevision) fail('audio.audioRevision 缺失');
    const expectedAudio = content.presentation.audioIds;
    const assets = Array.isArray(audio.assets) ? audio.assets : [];
    if (assets.length !== expectedAudio.length) fail(`audio 资产数应为 ${expectedAudio.length}，实际 ${assets.length}`);
    for (const id of expectedAudio) if (!assets.some((a) => a.id === id)) fail(`音频缺少稳定 ID ${id}`);
    for (const a of assets) if (!expectedAudio.includes(a.id)) fail(`音频多出未声明 ID ${a.id}`);
    const bgm = assets.filter((a) => a.kind === 'bgm');
    const sfx = assets.filter((a) => a.kind === 'sfx');
    if (bgm.length !== 2 || sfx.length !== 6) fail(`音频类型数量异常: bgm=${bgm.length}, sfx=${sfx.length}`);
    if (audio.skippedByUser === true && audio.assetsAvailable === false) {
      for (const a of assets) {
        if (a.status !== 'pending' || a.path !== null) fail(`跳过音频状态下 ${a.id} 必须为 pending 且无 path`);
      }
      note('audio: 按用户要求先跳过音乐（0/8），无声降级与 UI 说明已启用；未伪造音频文件');
    } else if (audio.assetsAvailable === true) {
      for (const a of assets) {
        if (a.status !== 'ready' || !a.path) { fail(`音频 ${a.id} 未 ready`); continue; }
        if (!a.originalDeclaration) fail(`音频 ${a.id} 缺少原创声明`);
        if (a.kind === 'bgm' && (!a.loop || a.loopSeamChecked !== true)) fail(`音频 ${a.id} 缺少循环/接缝试听确认`);
        if (a.kind === 'sfx' && a.loop !== false) fail(`音效 ${a.id} loop 应为 false`);
        if (!a.listenedAt || !a.listeningNotes) fail(`音频 ${a.id} 缺少试听记录`);
        const file = path.join(ROOT, 'public', a.path);
        if (!fs.existsSync(file)) { fail(`音频文件不存在: public/${a.path}`); continue; }
        const buf = fs.readFileSync(file);
        if (a.bytes && buf.length !== a.bytes) fail(`音频 ${a.id} 字节数不符`);
        if (a.sha256 && sha256(buf) !== a.sha256) fail(`音频 ${a.id} SHA 不符`);
        if (buf.length < 200) fail(`音频 ${a.id} 文件过小`);
      }
      note(`audio: 已接入 ${assets.length} 项真实音频`);
    } else {
      fail('audio.manifest 必须明确 skippedByUser=true 或 assetsAvailable=true 并提供真实文件');
    }
  }

  // ui-extra 非医学补充边界
  try {
    const extra = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/ui-extra.json'), 'utf8'));
    const banned = /诊断|治疗|祛|疗效|处方|浓度|频率|SPF|黑眼圈|毛孔|角质|保湿|防晒/;
    for (const [k, v] of Object.entries(extra.strings || {})) {
      if (typeof v !== 'string' || !v) fail(`ui-extra ${k} 为空`);
      if (banned.test(v)) fail(`ui-extra ${k} 含医学/结论性措辞: ${v}`);
    }
    note(`ui-extra: ${Object.keys(extra.strings || {}).length} 项纯界面标签，未发现医学结论词`);
  } catch (err) {
    fail(`ui-extra.json 无法解析: ${err.message}`);
  }

  note(`素材总字节: art=${(art?.assets || []).reduce((n, a) => n + a.bytes, 0)}；音频 0（跳过）`);

  return report();

  function report() {
    if (!silent) {
      for (const line of info) console.log(`[INFO] ${line}`);
      for (const line of warnings) console.warn(`[WARN] ${line}`);
      for (const line of errors) console.error(`[FAIL] ${line}`);
      console.log(errors.length ? `\n校验失败：${errors.length} 项问题` : `\n校验通过：0 错误，${warnings.length} 警告`);
    }
    return { ok: errors.length === 0, errors, warnings, info, contentSha, content };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = validateAll();
  process.exit(res.ok ? 0 : 1);
}
