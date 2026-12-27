# 静态构建与本地交付方案

日期：2026-12-27。状态：**方案，尚未实现/执行**。以下命令、目录与脚本名是实现阶段计划，不是现有可运行入口；待 Lead 下发素材接力后再创建源码与脚本。

## 1. 交付形态

- 成品为纯静态目录 `dist/`：HTML、CSS、ES Modules、本地数据 JSON、真实美术/音频素材与清单；**无后端、无数据库、无登录/付费、无外部发布**。
- 交付入口：用本地静态 HTTP 服务托管 `dist/`，打开 `http://127.0.0.1:4173/`。不使用 `file://` 直接打开（ES Modules/音频受浏览器限制，需 HTTP）。本机访问即交付；不上传公网、不创建外部部署。
- 目标平台：手机浏览器 320px 宽起可读可点，桌面浏览器居中竖屏舞台（最大宽 480px）；本机以 Chrome/Edge 实测记录，iOS/Safari 真机限制按 README 记录。
- 交付物清单：
  1. `dist/` 完整静态包（见 2 节）；
  2. `dist/build-info.json` 构建信息与哈希；
  3. `docs/engineering/test-evidence/<日期>/` 执行证据；
  4. 本地运行方法（本文）、音频/美术/内容清单引用；
  5. 已知限制与未验证项说明（不隐瞒）。

## 2. `dist/` 目录计划

```text
dist/
  index.html
  styles/{tokens,layout,components,motion}.css
  js/**（ES Modules，含 diagrams/icons 渲染）
  data/content.json                 # 自 docs/design/content.json 原样复制
  data/art.manifest.json            # 由新版美术实际清单核定
  data/audio.manifest.json          # 由音频实际清单核定
  data/ui-extra.json                # 仅纯操作补充文案，若有
  assets/art/**                     # 仅新版已确认 9 项发布文件，不含源稿/归档
  assets/audio/**                   # 2 BGM + 6 SFX 实际文件
  build-info.json                   # 构建时间、版本、SHA、素材计数、校验结果
```

- 所有运行时引用相对路径（`./`），子目录托管不破；不把 `docs/art/masters` 源稿、`docs/art/archive` 旧版、测试脚本或证据打进 `dist/`。
- 缓存策略：静态服务器开发模式用 `Cache-Control: no-store` 避免旧资源；交付模式可按文件名/哈希查询缓存；首版不要求 Service Worker，离线能力以浏览器 HTTP 缓存与本地知识正文为准，不承诺强离线。
- 无外部运行时请求：字体、脚本、样式、图片、音频全部同源静态文件；唯一外链是用户在来源面板主动点击的权威来源 URL（`target=_blank rel="noopener noreferrer"`）。

## 3. 构建脚本职责（实现阶段创建）

计划提供零依赖 Node 脚本，不依赖尚未安装的打包器/npm 包：

| 脚本 | 职责 | 失败行为 |
|---|---|---|
| `scripts/validate.mjs` | 读取 `docs/design/content.json`；校验 JSON/版本/字段/答案映射/占位符/15 主张与 13 来源/6 图解/结算阈值；校验 `src/data/art.manifest.json` 对 `presentation.artAssets` 与 `scenes[].artAssetId`、9 项真实文件存在/大小/哈希/尺寸/alt/视觉检查、18 个观察点绑定、无归档旧路径；校验 `audio.manifest.json` 8 ID 与 `presentation.audioIds` 完全一致、文件存在/时长/大小/哈希/原创与试听记录/循环标记；校验 `ui-extra.json` 仅非医学操作文案 | 非零退出并打印全部缺失/不一致项；不生成可交付包 |
| `scripts/build.mjs` | 先运行 validate；清空再生成 `dist/`；复制 `src/` 与 `data/`；原样复制 `public/assets/art` 与 `public/assets/audio` 中被清单引用的发布文件；写 `dist/build-info.json`（时间、contentVersion、content SHA-256、artRevision、audioRevision、各文件大小/哈希、素材计数）；可做产物冒烟检查（无缺失引用） | 任一门禁失败退出，不留下半成品当交付包；保留 `dist` 上次有效版本时也不得宣称新构建成功 |
| `scripts/serve.mjs` | 仅用于本地预览/验收的静态服务器：绑定 `127.0.0.1`、可指定端口（默认 `4173`）、正确 MIME（html/css/js/json/webp/png/jpeg/svg/音频）、禁止目录穿越、开发模式 `no-store`；不写业务逻辑、不存数据、不代理外网 | 端口占用时明确报错并提示换端口；不自动对外开放监听（不绑 `0.0.0.0`） |

**命令（计划）**：

```powershell
# 在项目根目录执行（实现后可用）
node scripts/validate.mjs
node scripts/build.mjs
node scripts/serve.mjs dist 4173
# 浏览器打开 http://127.0.0.1:4173/

# 无 Node 静态服务器时的等价本机预览方式（Python 3.13 已具备）
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

若 `scripts/serve.mjs` 尚未实现，不得把命令写成已可用；构建完成后在 README/交付说明补“实际运行入口、日期、已验证命令、端口、已知限制”。

## 4. 构建门禁（必须全部通过）

1. **内容**：`content.json` 可按 UTF-8 解析；`schemaVersion=1`、`contentVersion="1.1"`；6 幕、18 观察、18 主选项、3 收尾题、6 知识卡、15 主张、13 来源、6 图解、41 系统文案键、9 美术 ID、8 音频 ID 均存在；所有 ID 引用可解析；无 Unicode 替换字符；`approval.runtimeTested=false` 只作提示，不阻止开发构建但阻止宣称已验收。
2. **美术**：新版 `art.manifest.json` 完整 9 ID；文件真实存在且可发布（WebP/许可格式）；尺寸/字节/哈希一致；`alt` 非空、`visualChecked`/`adultConfirmed`/`status=ready`；`artRevision`/`approvedGoldenSample`/`oldArtExcluded=true` 与来源文档哈希存在；不得引用 `docs/art/archive/v1-oldstyle`、旧封面或旧 5 张剧情图路径；18 个观察点每个有 `hotspot`（合法 0—1 坐标）或 `badge` 绑定；缺失/非法绑定按契约在运行时降级并记录，但发布验收需全部明确。构建只做存在/头信息/哈希校验，解码质量与风格由 R8 人工验收。
3. **音频**：`audio.manifest.json` 集合与 `presentation.audioIds` 完全相等；2 BGM（`loop=true`、`loopSeamChecked=true`）＋6 SFX（`loop=false`）；文件存在、非空、可被浏览器解码；时长/大小/哈希匹配；`generationTool` 为 Sound 生成记录、`originalDeclaration`、`promptDoc`、`listenedAt/listenedBy/listeningNotes` 完整；任一缺失/占位/未试听 → 构建失败。若音频角色因工具受限没有真实产物，由 Lead 决定暂停接力；开发不绕过生成。
4. **补充文案**：`ui-extra.json` 不存在也可构建（优先复用 `systemText`）；存在时逐项人工确认仅操作标签，无医学/功效/边界结论。
5. **产物自检**：`dist/index.html` 引用的相对资源全部存在；无外部运行时 URL/CDN；无 `archive`/`masters` 文件；无测试/文档/源稿误入；`build-info.json` 写入成功。

## 5. 开发接力后的执行顺序（不跳步）

1. **接收材料**：Lead 通知进入实现；核对新版 `docs/art/ASSET_LIST.md`、`docs/audio` 清单、真实文件与 `docs/design/content.json` 版本/哈希；把当前 `docs/engineering/README.md` 的阻塞项更新为实际状态。若美术/音频仍未齐，不开始实现，先回报具体缺项。
2. **建立集成清单**：按 02 契约把实际美术/音频清单编为 `src/data/art.manifest.json`、`audio.manifest.json`；路径来自实际文件，旧版一律不接入；音频 ID 与 `presentation.audioIds` 对账。
3. **实现源码**：依次做状态机/存储/音频/资源降级/渲染（首页、开场、观察、决策、三类操作、解释+SVG 图解、承接、收尾、结局、结算、手册/来源/设置/暂停/练习）；文案全部来自 `content.json`/`ui-extra.json`。
4. **L0 契约测试**：先跑通内容/素材/存档规则断言；记录报告。
5. **构建**：`validate`→`build`；用 `serve` 本地打开，确认无白屏、无占位、响应式骨架与所有稳定 ID 可加载。
6. **R1—R8**：按 03 逐项执行；自动化失败修到通过，视觉/听觉/触摸人工清单逐项签字（记录日期、浏览器、证据）；R8 医学专项由人工逐条核对，Lead 复验。
7. **交付**：整理 `dist/`、`build-info.json`、证据目录、实际运行说明、已知限制；报告真实路径、测试结果与未通过项；等 Lead 验收，不自行公开部署。

## 6. 本地交付与验收入口说明模板（交付时填写真实值）

- 成品目录：`dist/`
- 启动：`node scripts/serve.mjs dist 4173`（或 Python 静态服务器等价命令）
- 打开：`http://127.0.0.1:4173/`
- 构建信息：`dist/build-info.json`（内容/美术/音频修订号、哈希、构建时间）
- 测试证据：`docs/engineering/test-evidence/<实际日期>/`
- 已验证环境：实际浏览器/版本、视口、日期
- 已知限制：未在 iOS/Safari 真机验证（若未追加）、外部来源需网络、本地存档仅当前浏览器等，按实际发生记录
- 未通过/未验证项：如实列出，不以“预计通过”代替

## 7. 环境核对与阻塞（当前，2026-12-27）

- 可用：Node 22.13.0、npm 11.0.0、Python 3.13.1、Git 2.45.2；Chrome 与 Edge 已安装，可用于本地预览与 CDP/自动化；`%LOCALAPPDATA%\ms-playwright` 已有 chromium-1255/headless shell/ffmpeg 二进制。
- 缺失/未验证：无项目 `package.json`、无源码/脚本（本阶段不创建）；无 `playwright` npm 包或 Python 包；npm 网络可用性未验证（不阻塞零依赖实现，若用 Playwright 需在实现时安装并锁定版本，否则用本机 Chrome/Edge CDP）；未检查 npm 之外的音频分析 CLI，音频时长/解码以浏览器和音频角色实测记录为准。
- 阻塞：v2 吉卜力手绘美术当前 9 项仅交付 COVER 1 项待审核（`public/assets/art/cover.webp` + `docs/art/masters/cover.png`），B01/B02/B03/B01_evening/B04/ENDING/P01_avatar/P02_avatar 仍待制作，6 幕 18 热点坐标与裁切区未标定；旧版全部归档不接入。`docs/audio` 与 `public/assets/audio` 不存在（0/8）。因此 `validate`/`build` 目前必然失败，符合“素材未齐不产出成品”的门禁。按 Lead 指示等待素材接力，不切供应商、不合成音频、不写程序占位、不覆盖其他角色文件、不创建后端或公开部署。
