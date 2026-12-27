// 构建抖音小站适配工程：node tools/build_douyin.mjs
// 产物：publish/douyin/（Canvas 2D 双场景 Feed/Detail，无声版，使用云存档）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TPL = path.join(ROOT, 'tools', 'douyin');
const OUT = path.join(ROOT, 'publish', 'douyin');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const f = path.join(from, name), t = path.join(to, name);
    if (fs.statSync(f).isDirectory()) copyDir(f, t);
    else fs.copyFileSync(f, t);
  }
}

for (const rel of ['main.js', 'ui.js', 'index.html', 'openplay.json', 'douyin-interact-bridge-sdk.js']) {
  fs.copyFileSync(path.join(TPL, rel), path.join(OUT, rel));
}
copyDir(path.join(TPL, 'scenes'), path.join(OUT, 'scenes'));

// 1) 美术转 JPG
execFileSync('python', [path.join(ROOT, 'tools', 'convert_douyin_art.py'), path.join(OUT, 'assets', 'art')], { stdio: 'inherit' });

// 2) 生成 assets-data.js 与 content-data.js
const art = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/art.manifest.json'), 'utf8'));
const assetsMap = {};
for (const a of art.assets) {
  const jpg = a.path.replace(/\.webp$/i, '.jpg');
  assetsMap[a.id] = { path: jpg, alt: a.alt, width: a.width, height: a.height };
}
fs.mkdirSync(path.join(OUT, 'game'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'game', 'assets-data.js'), 'export const ASSETS = ' + JSON.stringify(assetsMap, null, 2) + ';\n');

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/design/content.json'), 'utf8'));
content.artSceneBindings = art.sceneBindings;
fs.writeFileSync(path.join(OUT, 'game', 'content-data.js'), 'export const CONTENT = ' + JSON.stringify(content) + ';\n');

console.log('[douyin] built ->', OUT);
