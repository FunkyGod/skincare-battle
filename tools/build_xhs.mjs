// 构建小红书小工具离线适配包（不改 dist/ 与 deliverables/）
// 用法：node tools/build_xhs.mjs
// 产物：publish/xiaohongshu/ 与 publish/skincare-battle-xhs-1.0.0.zip
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'publish');
const OUT = path.join(PUB, 'xiaohongshu');
const SRC = path.join(PUB, 'xiaohongshu-src');
const DIST = path.join(ROOT, 'dist');
const ESBUILD = process.env.ESBUILD_PATH || 'D:/Code/game-3dbasketball/node_modules/@esbuild/win32-x64/esbuild.exe';

const write = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
const read = (p) => fs.readFileSync(p, 'utf8');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const f = path.join(from, name), t = path.join(to, name);
    if (fs.statSync(f).isDirectory()) copyDir(f, t);
    else fs.copyFileSync(f, t);
  }
}

// ---------- ZIP ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makeZip(entries) {
  const chunks = [], central = []; let offset = 0;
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
  const centralChunks = []; let centralSize = 0;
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
function zipDir(dir) {
  const entries = [];
  const walk = (d, rel) => {
    for (const name of fs.readdirSync(d).sort()) {
      const f = path.join(d, name); const r = rel ? `${rel}/${name}` : name;
      if (fs.statSync(f).isDirectory()) walk(f, r);
      else entries.push({ name: r, data: fs.readFileSync(f) });
    }
  };
  walk(dir, '');
  return makeZip(entries);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.rmSync(SRC, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SRC, { recursive: true });

// 1) 复制并改写源文件（临时目录）
for (const f of ['app.js', 'storage.js', 'audio.js', 'diagrams.js']) copyFile(path.join(ROOT, 'src/js', f), path.join(SRC, f));
function copyFile(a, b) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); }

// 2) 内联数据（去掉外链 URL，保留机构/标题/核对日期/段落/主张边界）
const content = JSON.parse(read(path.join(ROOT, 'docs/design/content.json')));
if (content.systemText && content.systemText['UI.sourceExternal']) content.systemText['UI.sourceExternal'].text = '来源核对信息（仅本地展示）';
for (const s of content.sources || []) { if ('url' in s) s.url = ''; }
for (const c of content.medicalClaims || []) { if (c.sourceUrls) c.sourceUrls = []; }
const ui = JSON.parse(read(path.join(ROOT, 'src/data/ui-extra.json')));
if (ui.strings) { ui.strings.sourceList = '来源（机构与核对信息）'; if (ui.strings.sourceExternal) ui.strings.sourceExternal = '来源核对信息（仅本地展示）'; }
const art = JSON.parse(read(path.join(ROOT, 'src/data/art.manifest.json')));
const audio = JSON.parse(read(path.join(ROOT, 'src/data/audio.manifest.json')));
write(path.join(SRC, 'data.js'), 'export const INLINE_DATA = ' + JSON.stringify({
  'content.json': content, 'art.manifest.json': art, 'audio.manifest.json': audio, 'ui-extra.json': ui,
}) + ';\n');

// 3) app.js 改写：移除 fetch；来源外链改本地纯文本；媒体查询监听兼容
let app = read(path.join(SRC, 'app.js'));
app = app.replace("import { renderDiagram, iconSvg, cardIconSvg, cardIconKey, stampIconSvg, esc } from './diagrams.js';",
  "import { renderDiagram, iconSvg, cardIconSvg, cardIconKey, stampIconSvg, esc } from './diagrams.js';\nimport { INLINE_DATA } from './data.js';");
app = app.replace(
  /<a class="source-link" href="\$\{esc\(s\.url\)\}" target="_blank" rel="noopener noreferrer" data-testid="source-link-\$\{s\.id\}">\$\{iconSvg\('source', 16\)\}<span>\$\{esc\(T\('UI\.sourceExternal'\)\.text\)\}<\/span><\/a>/,
  '<span class="source-link source-link-plain" data-testid="source-link-${s.id}">${iconSvg(\'source\', 16)}<span>${esc(T(\'UI.sourceExternal\').text)}</span></span>'
);
app = app.replace('来源用于核对允许结论与边界；外部原文需要网络，本地知识卡可离线阅读。', '来源用于核对允许结论与边界；本地知识卡可离线阅读。');
app = app.replace(/async function fetchJson\(url\) \{[\s\S]*?\n\}\n/, '');
app = app.replace(/    const \[content, artManifest, audioManifest, ui\] = await Promise\.all\(\[[\s\S]*?\]\);/,
  "    const content = INLINE_DATA['content.json'];\n    const artManifest = INLINE_DATA['art.manifest.json'];\n    const audioManifest = INLINE_DATA['audio.manifest.json'];\n    const ui = INLINE_DATA['ui-extra.json'];");
app = app.replace("window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyMotion());",
  "const mq = window.matchMedia('(prefers-reduced-motion: reduce)'); if (mq && mq.addEventListener) mq.addEventListener('change', () => applyMotion()); else if (mq && mq.addListener) mq.addListener(() => applyMotion());");
write(path.join(SRC, 'app.js'), app);

// 4) audio.js：当前无音频资源；移除离线容器不可用的网络请求分支
let audioJs = read(path.join(SRC, 'audio.js'));
audioJs = audioJs.replace(/        const res = await fetch\(asset\.path, \{ cache: 'no-store' \}\);\n        if \(!res\.ok\) throw new Error\(`audio fetch \$\{res\.status\}`\);\n        const arr = await res\.arrayBuffer\(\);/,
  "        throw new Error('offline container: audio asset loading disabled');");
write(path.join(SRC, 'audio.js'), audioJs);

// 5) esbuild 打包为经典 IIFE（Chrome 61 / ES2017）
const bundlePath = path.join(OUT, 'js/app.js');
fs.mkdirSync(path.dirname(bundlePath), { recursive: true });
execFileSync(ESBUILD, [path.join(SRC, 'app.js'), '--bundle', '--format=iife', '--target=chrome61,es2017', '--outfile=' + bundlePath, '--log-level=warning'], { stdio: 'inherit' });

// 6) 样式：Chrome 61 基线回退
let css = read(path.join(ROOT, 'src/styles.css'));
css = css.replace(/inset:\s*0;/g, 'top: 0; right: 0; bottom: 0; left: 0;');
css = css.replace(/backdrop-filter:\s*blur\(8px\);/g, '-webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);');
css = css.replace(/max-height:\s*100dvh;/g, 'max-height: 100vh; max-height: 100dvh;');
css = css.replace(/gap:\s*(\d+)px;/g, 'grid-gap: $1px; gap: $1px;');
// 生成 flex gap 基线回退
const flexRules = [];
for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  const body = m[2];
  if (!/display:\s*(inline-)?flex/.test(body)) continue;
  const gm = body.match(/gap:\s*(\d+)px;/);
  if (!gm) continue;
  if (sel.includes('::') || sel.includes(':hover') || sel.includes('.sr-only')) continue;
  const col = /flex-direction:\s*column/.test(body);
  flexRules.push(`.no-flex-gap ${sel} > * + * { ${col ? 'margin-top' : 'margin-left'}: ${gm[1]}px; }`);
}
css += `\n/* Chrome 61 baseline fallbacks */\nbutton:focus, a:focus, input:focus, summary:focus { outline: 3px solid var(--amber); outline-offset: 2px; }\n.scene-art { height: 0; padding-top: 66.6667%; }\n.scene-art img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }\n@supports (aspect-ratio: 3 / 2) { .scene-art { height: auto; padding-top: 0; aspect-ratio: 3 / 2; } }\n${[...new Set(flexRules)].join('\n')}\n`;
write(path.join(OUT, 'styles.css'), css);

// 7) 入口与启动脚本（静态首屏 + 经典外置脚本）
const bootJs = `(function () {
  'use strict';
  // Chrome 61 Flex gap 行为检测
  try {
    var flex = document.createElement('div');
    flex.style.position = 'absolute'; flex.style.visibility = 'hidden';
    flex.style.display = 'flex'; flex.style.flexDirection = 'column'; flex.style.rowGap = '1px';
    flex.appendChild(document.createElement('div')); flex.appendChild(document.createElement('div'));
    document.body.appendChild(flex);
    var ok = flex.scrollHeight === 1;
    document.body.removeChild(flex);
    if (!ok) document.documentElement.classList.add('no-flex-gap');
  } catch (e) { document.documentElement.classList.add('no-flex-gap'); }
  var t0 = Date.now();
  function hide() {
    var el = document.getElementById('bootSplash');
    if (!el) return;
    el.className = 'bs-hide';
    setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 320);
  }
  function check() {
    if (document.querySelector('[data-testid="home-screen"]')) { hide(); return; }
    if (Date.now() - t0 > 15000) { hide(); return; }
    setTimeout(check, 60);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check);
  else check();
})();\n`;
write(path.join(OUT, 'js/boot.js'), bootJs);

const html = `<!doctype html>
<html lang="zh-CN" data-reduced-motion="false">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
  <meta name="theme-color" content="#102D40">
  <meta name="color-scheme" content="light">
  <meta name="description" content="《护肤大作战》面向 20—40 岁男性的中文竖屏护肤科普互动小游戏，不提供诊断。">
  <title>护肤大作战 · 今天的护理，有了自己的节奏</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="./styles.css">
  <style>
    #bootSplash { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 50; display: flex; align-items: center; justify-content: center; background: #DED5C4; color: #102D40; text-align: center; transition: opacity .28s ease; }
    #bootSplash.bs-hide { opacity: 0; pointer-events: none; }
    .bs-card { max-width: 320px; padding: 0 24px; }
    .bs-title { font-size: 34px; font-weight: 900; letter-spacing: 3px; margin: 0 0 12px; color: #102D40; }
    .bs-sub { font-size: 14px; line-height: 1.7; margin: 0; color: #355364; }
    .bs-loading { margin-top: 16px; font-size: 12px; letter-spacing: 1px; color: #00685F; }
  </style>
</head>
<body>
  <div id="bootSplash" role="status" aria-label="护肤大作战">
    <div class="bs-card">
      <div class="bs-title">护肤大作战</div>
      <p class="bs-sub">照顾好自己，从读懂今天的生活开始。<br>生活护理常识游戏，不提供诊断。</p>
      <div class="bs-loading">正在准备今天的场景…</div>
    </div>
  </div>
  <a class="skip-link" href="#app">跳到主要内容</a>
  <div id="app">
    <main class="boot-loading" role="status" aria-live="polite"><p>正在准备今天的场景……</p></main>
  </div>
  <div id="overlay-root"></div>
  <div id="sr-live" class="sr-only" aria-live="polite" aria-atomic="true"></div>
  <noscript><div class="noscript-card"><h1>护肤大作战</h1><p>本游戏需要启用浏览器 JavaScript 才能运行。请启用后重新加载页面。</p></div></noscript>
  <script src="./js/app.js" defer></script>
  <script src="./js/boot.js" defer></script>
</body>
</html>\n`;
write(path.join(OUT, 'index.html'), html);

// 8) 压缩美术资源为包内独立 WebP（目标 zip ≤ 2MiB）
execFileSync('python', [path.join(ROOT, 'tools', 'compress_xhs_art.py'), path.join(OUT, 'assets/art')], { stdio: 'inherit' });

// 9) 打包 ZIP（根目录即 index.html）
const zip = zipDir(OUT);
const zipPath = path.join(PUB, 'skincare-battle-xhs-1.0.0.zip');
write(zipPath, zip);
console.log('[xiaohongshu] dir files:', fs.readdirSync(OUT).length, 'zip', zip.length, 'B ->', zipPath);
