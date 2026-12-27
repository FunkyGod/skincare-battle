// 将 dist/ 打包为可直接在手机浏览器打开的单文件 HTML（内联脚本、样式、数据与 9 张 WebP）。
// 用法：node scripts/build-single.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'deliverables');
const OUT = path.join(OUT_DIR, '护肤大作战-单文件可玩版.html');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripExports = (code) => code.replace(/^export\s+/gm, '');

const content = JSON.parse(read(path.join(DIST, 'data/content.json')));
const art = JSON.parse(read(path.join(DIST, 'data/art.manifest.json')));
const audio = JSON.parse(read(path.join(DIST, 'data/audio.manifest.json')));
const ui = JSON.parse(read(path.join(DIST, 'data/ui-extra.json')));
for (const asset of art.assets) {
  const file = path.join(DIST, asset.path);
  const mime = asset.mime || 'image/webp';
  asset.path = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}
const inlineData = { 'content.json': content, 'art.manifest.json': art, 'audio.manifest.json': audio, 'ui-extra.json': ui };
const dataJson = JSON.stringify(inlineData).replace(/</g, '\\u003c');

const storageCode = stripExports(read(path.join(DIST, 'js/storage.js')));
const audioCode = stripExports(read(path.join(DIST, 'js/audio.js')));
const diagramsCode = stripExports(read(path.join(DIST, 'js/diagrams.js')));
const appCode = read(path.join(DIST, 'js/app.js'))
  .replace(/^import[^\n]*\n/gm, '');

const css = read(path.join(DIST, 'styles.css'));
const html = `<!doctype html>
<html lang="zh-CN" data-reduced-motion="false">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#102D40">
  <meta name="color-scheme" content="light">
  <meta name="description" content="《护肤大作战》面向 20—40 岁男性的中文竖屏图文护肤科普小游戏，不提供诊断。">
  <title>护肤大作战 · 单文件可玩版</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23102D40'/%3E%3Cpath d='M32 12c7 9 11 14 11 19a11 11 0 0 1-22 0c0-5 4-10 11-19z' fill='%23CBF4E9'/%3E%3C/svg%3E">
  <style>${css}</style>
</head>
<body>
  <a class="skip-link" href="#app">跳到主要内容</a>
  <div id="app">
    <main class="boot-loading" role="status" aria-live="polite"><p>正在准备今天的场景……</p></main>
  </div>
  <div id="overlay-root"></div>
  <div id="sr-live" class="sr-only" aria-live="polite" aria-atomic="true"></div>
  <noscript><div class="noscript-card"><h1>护肤大作战</h1><p>本游戏需要启用浏览器 JavaScript 才能运行。请启用后重新加载页面。</p></div></noscript>
  <script>
  (function(){
    const __INLINE_DATA = ${dataJson};
    const __origFetch = window.fetch ? window.fetch.bind(window) : null;
    window.fetch = function(input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const m = String(url).match(/(?:^|\\/)data\\/([^?#]+)$/);
      if (m && __INLINE_DATA[m[1]]) {
        return Promise.resolve(new Response(JSON.stringify(__INLINE_DATA[m[1]]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      if (__origFetch) return __origFetch(input, init);
      return Promise.reject(new Error('offline single-file mode'));
    };
    const __storage = (function(){
${storageCode}
      return { loadSave, saveState, newRun, newPractice, validPractice, clone };
    })();
    const __audio = (function(){
${audioCode}
      return { AudioManager };
    })();
    const __diagrams = (function(){
${diagramsCode}
      return { renderDiagram, iconSvg, cardIconSvg, cardIconKey, stampIconSvg, esc };
    })();
    const { loadSave, saveState, newRun, newPractice, validPractice, clone } = __storage;
    const { AudioManager } = __audio;
    const { renderDiagram, iconSvg, cardIconSvg, cardIconKey, stampIconSvg, esc } = __diagrams;
${appCode}
  })();
  </script>
</body>
</html>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
console.log(`单文件可玩版已生成：${path.relative(ROOT, OUT)}（${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MiB）`);
