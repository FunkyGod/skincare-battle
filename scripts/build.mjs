// 零依赖静态构建：校验输入 -> 生成 dist/ -> 写 build-info.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validateAll } from './validate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(from, to) {
  ensureDir(path.dirname(to));
  fs.copyFileSync(from, to);
}

function rmrf(target) {
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
}

const validation = validateAll();
if (!validation.ok) {
  console.error('构建中止：输入校验失败。');
  process.exit(1);
}
const { content, contentSha } = validation;
const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/art.manifest.json'), 'utf8'));
const audio = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/audio.manifest.json'), 'utf8'));

rmrf(DIST);
ensureDir(DIST);

// 站点源码（相对路径，同源、无外部依赖）
copyFile(path.join(ROOT, 'src/index.html'), path.join(DIST, 'index.html'));
copyFile(path.join(ROOT, 'src/styles.css'), path.join(DIST, 'styles.css'));
for (const f of fs.readdirSync(path.join(ROOT, 'src/js'))) {
  if (f.endsWith('.js')) copyFile(path.join(ROOT, 'src/js', f), path.join(DIST, 'js', f));
}
for (const f of fs.readdirSync(path.join(ROOT, 'src/data'))) {
  if (f.endsWith('.json')) copyFile(path.join(ROOT, 'src/data', f), path.join(DIST, 'data', f));
}
// 内容唯一来源：docs/design/content.json 原样复制（不改写）
copyFile(path.join(ROOT, 'docs/design/content.json'), path.join(DIST, 'data/content.json'));

// 仅复制清单引用的真实发布美术文件；不复制 docs/art/masters、archive、旧版
const copiedAssets = [];
for (const a of art.assets) {
  const src = path.join(ROOT, 'public', a.path);
  const dest = path.join(DIST, a.path);
  if (!fs.existsSync(src)) {
    console.error(`构建中止：缺少美术文件 ${a.path}`);
    process.exit(1);
  }
  copyFile(src, dest);
  const buf = fs.readFileSync(dest);
  copiedAssets.push({ id: a.id, path: a.path, bytes: buf.length, sha256: sha256(buf) });
}

// 若未来音频清单就绪，仅复制 ready 的真实文件；当前 skippedByUser 时 0 文件
const copiedAudio = [];
if (audio.assetsAvailable === true) {
  for (const a of audio.assets) {
    if (a.status !== 'ready' || !a.path) {
      console.error(`构建中止：音频 ${a.id} 未 ready`);
      process.exit(1);
    }
    const src = path.join(ROOT, 'public', a.path);
    if (!fs.existsSync(src)) {
      console.error(`构建中止：缺少音频文件 ${a.path}`);
      process.exit(1);
    }
    const dest = path.join(DIST, a.path);
    copyFile(src, dest);
    const buf = fs.readFileSync(dest);
    copiedAudio.push({ id: a.id, path: a.path, bytes: buf.length, sha256: sha256(buf) });
  }
}

// 产物自检：不存在旧版/源稿/文档/测试文件
const forbiddenPatterns = [/archive/i, /masters/i, /\.png$/i];
for (const entry of copiedAssets) if (forbiddenPatterns.some((r) => r.test(entry.path))) {
  console.error(`构建中止：发布产物中出现禁止路径 ${entry.path}`);
  process.exit(1);
}

const buildInfo = {
  name: 'skincare-battle-h5',
  builtAt: new Date().toISOString(),
  contentVersion: content.contentVersion,
  contentSha256: contentSha,
  artRevision: art.artRevision,
  artStyle: art.styleDecision,
  audioRevision: audio.audioRevision,
  audioStatus: audio.skippedByUser || !audio.assetsAvailable ? 'pending-user-skipped' : 'ready',
  audioSkippedByUser: Boolean(audio.skippedByUser),
  audioAvailableCount: copiedAudio.length,
  audioExpectedIds: content.presentation.audioIds,
  artCount: copiedAssets.length,
  artBytes: copiedAssets.reduce((n, a) => n + a.bytes, 0),
  assets: copiedAssets,
  audio: copiedAudio,
  validation: { errors: 0, warnings: validation.warnings },
  localServe: 'node scripts/serve.mjs dist 4173  ->  http://127.0.0.1:4173/',
  notes: [
    '静态 H5，无后端、无登录、无付费、无外部发布。',
    '音乐/音效暂未接入（用户要求先跳过）：音频管理器保留 8 个稳定 ID 与接入位，运行时安静降级为无声，界面明确提示。',
    '真实原画 9 项来自 v2 吉卜力手绘动画版清单；D01—D06 与图标/印章为自制矢量 UI。',
  ],
};
fs.writeFileSync(path.join(DIST, 'build-info.json'), JSON.stringify(buildInfo, null, 2) + '\n');

const readme = [
  '《护肤大作战》静态 H5 本地预览包',
  '====================================',
  '',
  '在项目根目录执行：',
  '  node scripts/serve.mjs dist 4173',
  '然后浏览器打开：http://127.0.0.1:4173/',
  '（等价方式：python -m http.server 4173 --bind 127.0.0.1 --directory dist）',
  '',
  '注意：请通过本地 HTTP 服务打开，不要直接双击 index.html（file:// 下 ES Modules 与音频受限）。',
  '本包为纯静态文件，无后端/账号/付费/外部发布/外部 CDN 运行时依赖。',
  '',
  '内容版本：' + content.contentVersion + '（SHA-256 ' + contentSha + '）',
  '美术：' + copiedAssets.length + ' 项 v2 吉卜力手绘动画版 WebP（' + art.artRevision + '）',
  '音频：' + (copiedAudio.length ? copiedAudio.length + ' 项' : '0 项 —— 音乐/音效暂未接入（用户要求先跳过）') + '。',
  '  当前为无声游玩：音频管理器保留 8 个稳定 ID 与接入位，界面明确提示未接入，不假装播放。',
  '  未来把真实音频放入清单并重新构建后即可按同一逻辑启用。',
  '',
  '构建时间：' + buildInfo.builtAt,
  '',
].join('\n');
fs.writeFileSync(path.join(DIST, 'README.txt'), readme);

// 简单产物完整性自检
const mustExist = ['index.html', 'styles.css', 'js/app.js', 'js/storage.js', 'js/audio.js', 'js/diagrams.js', 'data/content.json', 'data/art.manifest.json', 'data/audio.manifest.json', 'data/ui-extra.json', 'build-info.json', 'README.txt'];
for (const rel of mustExist) {
  if (!fs.existsSync(path.join(DIST, rel))) {
    console.error(`构建中止：产物缺少 ${rel}`);
    process.exit(1);
  }
}

console.log(`构建完成：dist/`);
console.log(`  内容 ${content.contentVersion} · SHA-256 ${contentSha.slice(0, 16)}…`);
console.log(`  美术 ${copiedAssets.length} 项 · ${buildInfo.artBytes} 字节 · 清单 ${art.artRevision}`);
console.log(`  音频 ${copiedAudio.length} 项（用户要求先跳过，无声降级；界面说明已启用）`);
console.log(`  入口：node scripts/serve.mjs dist 4173  →  http://127.0.0.1:4173/`);

// [adsense-google] Website-only Google AdSense + sitemap assets
{
  const __adsOut = path.resolve(process.cwd(), "dist");
  fs.mkdirSync(__adsOut, { recursive: true });
  fs.writeFileSync(path.join(__adsOut, 'ads.txt'), "google.com, pub-2318476626046237, DIRECT, f08c47fec0942fa0\n");
  fs.writeFileSync(path.join(__adsOut, 'sitemap.xml'), "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n  <url><loc>https://skinman.funkygod.vip/</loc></url>\n</urlset>\n");
  const __adsIdx = path.join(__adsOut, 'index.html');
  if (fs.existsSync(__adsIdx)) {
    let __adsHtml = fs.readFileSync(__adsIdx, 'utf8');
    if (!__adsHtml.includes('pub-2318476626046237')) {
      __adsHtml = __adsHtml.replace(/<head([^>]*)>/i, '<head$1>\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2318476626046237" crossorigin="anonymous"></script>');
      fs.writeFileSync(__adsIdx, __adsHtml);
    }
  }
}
