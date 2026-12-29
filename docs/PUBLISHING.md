# 《护肤大作战》全平台发布记录（PUBLISHING）

> 主版本 `dist/` 与 `deliverables/护肤大作战-单文件可玩版.html` 保持可用；各平台适配产物由 `tools/` 脚本生成到 `publish/`（不入 Git）。
> 发布账号：GitHub `FunkyGod`、TapTap 开发者平台 `588792`「猫咪不吃愚的taptap工作室」、TapTap Play「古妞妞」、小红书（redapp `thirdAgent`）、抖音小站 CLI、Cloudflare `funkygod.vip`。
> 按用户明确要求（2026-12-27）：**B站 Toy 本次不发布、不适配、不登录、不授权、不提审，也不为白名单打扰用户**。
> 记录时间：2026-12-27（北京时间）。

## 状态总览

| 平台 | 状态 | 链接 / 编号 | 产物 | 备注 |
| --- | --- | --- | --- | --- |
| TapTap Play（社区版） | ✅ 已上线 | https://play.taptap.com/p/qsm2ze-hufu-dazuo-zhan （game id `u-7fyzwq7ukj`，code `qsm2ze`，快照 `ceebf9a7c243ea650ca2`） | `publish/taptap-play/`（36 文件，3,139,943 B） | `check_game` ok（2 warn：`config.no_demo`、`code.local_storage` 静态扫描，运行时由 `tap-host-bridge.js` 的 feedStore shim 兜底）；首屏预下载估算 533,900 B；注入安全区 CSS 与桥接；将来源外链改为本地纯文本核对信息后通过开放作品检查；无头 390×844 / 320×568 全流程通过；`publish_game(public:true)` 成功，`status=live` |
| TapTap 开发者平台 | 🚧 已备齐·提审被平台额度拒绝 | app_id `1221129`，资料版本 `V-20261227`（version_id `1609139`）；资料页 https://developer.taptap.cn/v3/588792/app/1221129/store/update | H5 包 `publish/taptap-platform/skincare-battle-h5.zip`（2,810,739 B，sha256 `88f30eda2cae7e187b2e9720ccbaf5be4af3ca29e7761cd2a9bf425b3e5a5c14`，根目录 `skincare-battle/index.html`，新包 package id `1055735`，h5PackageId `418706`，artifactId `474073`；旧包 `1013649` 保留在候选列表） | 创建 → 上传 H5 → 绑定 main → 回填资料/图标/宣传图/6 张实机截图/16.86s 实机录屏 → 隐私「不处理个人信息」audit `49639` 审核中 → AI 接入声明 `provide_aigc_service=false` audit `544381` 审核中 → 适龄 8+ audit `544381` 审核中 → 2026-12-29 接入可选激励视频（selected_space_id `1065042`，`miniapp_ad_enabled` 已回读 `true`，简介同步更新）→ 预检 `passed`、0 阻塞。`submit-review` 仍被平台拒绝：『发布额度不足：滚动 168 小时最多首次发布 10 款，请调整发布安排』（log_id `d00be1ae-30cb-4150-b69d-1e2539259844`），非资料/素材问题，待额度恢复后重提；线上未上线、暂无收益 |
| 小红书小工具 | ✅ 已发布 | appId `6b310596261c1b00159ecc15`，v1.0.0，status `2`「已发布」，`rejectReason=""`；预览 appId `6b310591261c1b00159ecc14`，二维码 `publish/xiaohongshu-publish/preview-qr.png` | `publish/skincare-battle-xhs-1.0.0.zip`（719,128 B，13 文件，根目录 `index.html`，md5 `8ea9ccd96da3c0ac3e77869d3d003801`，sha256 `fda680276f059460daa4f4c4dc1ce2a8d3613ee4222912b6b00099dcaf1cd0fb`）；适配目录 `publish/xiaohongshu/` | `audit_artifact.py` PASS（13 文件，0 warning）；无头 390×844 / 320×568 全流程通过；用户最新授权「直接发，不需要确认」后已执行 `submit --confirm` 送审；类目 `learning_education`，名称「护肤大作战」，简介「护肤科普互动小游戏」 |
| 抖音小站 | ✅ 已投稿·审核中 | task_id `7723919203526314788`，app_id `tt9edbe86601f3ac4d21`，版本 `0.0.1`；作品页 https://creator.douyin.com/doubridge/?task_id=7723919203526314788 | 工程 `publish/douyin/`（18 源文件，3.0 MB）；最终 ZIP `publish/douyin/.douyin-interact-bridge-cli/douyin-interact-content.zip`（2,934,383 B，sha256 `ce57da14a2464540ff21ba052884f36482a7a5424d133cc1a2138f5a776d2c57`）；上传包 2,934,416 B，sha256 `3a08bcaa3a56dbaec67817a0ff7d4c9bf1adcbdae0c3da91e154705a9eb2049b`；封面 `publish/materials/cover-900x1200.jpg`；首屏 `publish/douyin-verify/final1/dpr-1-feed-first-screen.png` | 适配为 Canvas 2D 双场景（Feed/Detail），云存档；`check` 0 error / 0 warning；完整无头自检 3 份用例各 12/12 步（DPR1+DPR2、Feed↔详情往返）＋独立详情冷启动全部 passed；首屏样式校验 stage 3「校验通过」；门户勾选《抖音小站服务协议》与自主声明「内容由AI生成」后点击「发布到抖音」，CLI `status` 回读 `publish_status=2`「已投稿」，`published_at=2026-12-27T13:00:51.537Z`；审核结果需在创作者中心「内容管理」查看（不以 `published` 字段推断审核通过） |
| Cloudflare Pages | ✅ 已部署 | https://skinman.funkygod.vip （自定义域）＋ https://skincare-battle.pages.dev （默认域） | 由 GitHub `FunkyGod/skincare-battle` main 自动构建（`node scripts/build.mjs` → `dist`） | 项目 `skincare-battle`（id `4c6c6efb-c85f-4ff5-aa26-c516cf3d81b5`，账户 `10be1d93655424fcd323ee3b7b65da2c`）；部署 `ef8b07cb-ac4d-49c7-8b6e-3c9ce8cdf0a8`（初始）与 `1bfc63a3-690e-4d97-ab91-411c8bcb2353`（发布记录提交 `680c6ef` 自动重建）各阶段 success；CNAME `skinman.funkygod.vip` → `skincare-battle.pages.dev`（proxied，record `ac877d4e6c28baf4d8230f282e11d5fa`）；无头浏览器实测 HTTP 200、标题《护肤大作战 · 今天的护理，有了自己的节奏》、首页可操作、无控制台错误（唯一外部请求为 Cloudflare 平台注入的 Web Analytics beacon，业务代码本身无外部请求） |
| GitHub | ✅ 已开源 | https://github.com/FunkyGod/skincare-battle （MIT） | 仓库根（`main`，提交 `5494e45`、`680c6ef` 及本记录提交） | 已脱敏（无本机用户路径/邮箱/凭据；`docs/delivery/DELIVERY.md`、`docs/engineering/04_BUILD_AND_DELIVERY.md`、`scripts/build.mjs` 与 `dist/README.txt` 的绝对路径已改为相对路径）；`.gitignore` 排除 `dist/`、`publish/`、`node_modules/`、`.tmp/`、`deliverables/*.zip`、旧版美术归档 `docs/art/archive/`；含源码、9 张 v2 WebP 与 PNG 母版、设计/医学来源文档、测试证据、发布工具、单文件成品与发布记录 |
| B站 Toy | ⏭️ 按用户要求不发布 | - | - | 2026-12-27 用户明确「B站 Toy 暂不发布任何游戏」；本次未适配、未登录、未授权、未提审，也未为白名单打扰用户 |

## 发布素材（`publish/materials/`，不入 Git）

| 素材 | 规格 / 说明 |
| --- | --- |
| `icon-512.png` | 512×512 PNG，425,421 B；封面双人主视觉裁切，不预切圆角 |
| `banner-1920x1080.png` / `.jpg` | 1920×1080；全幅清晨洗漱台 v2 原画 + 手绘风标题「护肤大作战」（仅标题，无多余文案） |
| `square-1440x1440.png` / `.jpg` | 1440×1440；全幅江岸结局 v2 原画 + 手绘风标题「护肤大作战」 |
| `cover-600x800.webp` / `.jpg` | 600×800（3:4）；TapTap Play 主视觉无文字 |
| `cover-600x800-xhs.jpg` | 600×800（3:4）；小红书封面，含标题 |
| `cover-900x1200.jpg` | 900×1200（3:4）；抖音封面，含标题 |
| `shots/shot-01-home.png` 等 | 6 张 780×1688 真实实机截图：首页、S1 观察、S1 操作板、S1 解释与知识卡、S2 操作板、结算 |
| `gameplay-demo.mp4` | 780×1688，30fps，H.264，16.86s；`tools/capture_media.mjs` 驱动真实 Chrome 操作 S1 观察→决策→操作→解释→S2 观察→决策→操作，全程核心玩法，无菜单/结算/字幕/配音，无画中画或设备 UI |

素材生成脚本：`python tools/make_materials.py`（图标/封面/宣传图）、`node tools/capture_media.mjs`（真实截图与录屏，使用本机 Chrome + playwright-core + imageio-ffmpeg）。

## 平台适配明细

### 1. TapTap Play（社区版）

- 构建：`node tools/build_adapters.mjs` → `publish/taptap-play/`（36 文件，3,139,943 B）。
- 入口：`index.html` 注入 `tap-host-bridge.js`（localStorage→feedStore shim、`--tap-t/b/r/l` 安全区变量、ready/state 心跳）与安全区 CSS；`game.json`：标题「护肤大作战」、slug `hufu-dazuo-zhan`、category `casual`、orientation portrait、inputs `tap/mouse/keyboard`、`ai:false`、`devModel:"undisclosed"`；含 14 语言 `locales/*.json`。
- 开放作品合规适配：TapTap Play 开放作品禁止外链/跳转；本包将来源外链改为本地纯文本核对信息（保留机构、标题、核对日期、核对段落、15 条主张允许结论与边界，不改变医学科普内容），并将 `UI.sourceExternal` / `sourceList` 改为本地核对说明。首次发布尝试（草稿 `u-bvkxsgg6rr` / `jj2dr4`）因外链被检查拒绝，完成适配后重新发布成功；该草稿未上线，保留为草稿。
- 验收：`tools/verify_adapter.mjs publish/taptap-play taptap-play` 在 390×844 与 320×568 全流程 6 幕→收尾→结局→结算通过，0 控制台错误、0 外部请求、0 音频请求、无横向溢出。
- 发布：`publish_game(public:true)` 成功，`status=live`，快照 `ceebf9a7c243ea650ca2`，公开页 HTTP 200。

### 2. TapTap 开发者平台

- 新游戏：`app create` → app_id `1221129`（category `educational`，package_type `h5`，is_level=false，适龄 8，开发商 FunkyGod）。
- H5 包：`publish/taptap-platform/skincare-battle-h5.zip`（2,806,491 B，20 条目，根目录唯一 `skincare-battle/`，入口 `skincare-battle/index.html`，预检 violations=[] warnings=[]，竖屏 `screen_orientation=1`）；上传回执 `h5VersionId=1013649`、`h5PackageId=395752`、`artifactId=449236`；`select-package` 绑定 main 槽位成功（revision/version_id `1609139`）。
- 素材上传与回填（`app save-changes` 两批共 12 字段，`stale=[]`）：
  - 图标 asset `1828983`；横版宣传图 asset `1828986`；方图宣传图 asset `1828977`；
  - 实机截图 6 张 asset `1828972 / 1828988 / 1828973 / 1828980 / 1828979 / 1828985`；
  - 实机录屏 videoId `6369010`（`gameplay_demo_video`）。
- 资料：简介（如实说明无声版、不提供诊断/治疗建议、纯本地无联网无付费无广告）；开发者的话（仅介绍玩法与边界，无引导评价/评论表述）；首页推荐素材 `BANNER_4`；推荐语「看线索选方案，理清今天的护理步骤」；Android/iOS 发布状态均「正式上线」；`miniapp_ad_enabled=false`（小游戏广告关闭）；`author_name=FunkyGod`。
- 资质：
  - 隐私声明：游戏无联网、无第三方 SDK、无账号，仅 `localStorage` 保存本机进度与设置，按实际声明「不处理个人信息」；`save-mini-app-no-processing-draft` 保存 audit `49639`；`prepare-privacy-scan`（version_id `1013649`）返回 `state_partial`、report_key `65dcbabd85f1f968853eaf75441ec6075c1b6ed3cdf18714735bfd926d96b3a3`、limitations `["module_dependencies"]`；人工复核确认无网络请求/无第三方处理；`submit-privacy-review` 成功，状态 `reviewing`。
  - AI 接入声明：`provide_aigc_service=false`（游戏内未接入生成式 AI 服务；v2 美术在开发阶段由 AI 辅助生成并逐张目检，平台规则明确「仅在开发时使用 AI 制作素材或代码不算接入」）；保存并提交 audit `544381`，状态 `reviewing`。
  - 适龄分级：8+；保存并提交 audit `544381`，状态 `reviewing`。
  - 资质判断事实：`is_internet_required=false`、`has_in_app_purchase=false`、`has_ip_authorization=false`、`release_intent=launch`、`package_types=["h5"]`。
- 预检与提审：`prepare-review-snapshot` → `status=ready`；`precheck-review` → `preaudit_status=passed`、`preaudit_passed=true`、`blockers=[]`（仅提醒资质审核中/事实未确认）；`submit-review --yes`（release_schedule immediate）被平台拒绝：『当前状态不允许本次操作（发布额度不足：滚动 168 小时最多首次发布 10 款，请调整发布安排）』。**该阻塞为账号级首次发布额度，不是资料或素材问题；资料、包体、资质提交均已就绪，待额度恢复后重提即可。**
- 资料页：https://developer.taptap.cn/v3/588792/app/1221129/store/update

### 3. 小红书小工具

- 构建：`node tools/build_xhs.mjs` → `publish/xiaohongshu/`（13 文件）与 `publish/skincare-battle-xhs-1.0.0.zip`（719,128 B）。
- 关键改动：esbuild 打包为经典 IIFE（target chrome61/es2017），无 `type=module`、无 `import/export`、无内联脚本、无 `fetch`/XHR/外链/`eval`/`new Function`；4 份 JSON 数据内联进 `js/app.js` 并去掉来源外链 URL（保留机构/标题/核对日期/核对段落/主张允许结论与边界）；来源外链改为本地纯文本；`audio.js` 移除离线容器不可用的网络音频加载分支；CSS 增加 Chrome 61 回退（`inset` 展开、`aspect-ratio` 比例盒回退、`100dvh` 前置 `100vh`、grid-gap、Flex gap 行为检测与 `.no-flex-gap` 回退、`:focus` 回退）；入口含静态首屏 `#bootSplash`（JS 禁用时仍可见标题与说明），启动后淡出；9 张原画压缩为包内 WebP（共约 560 KB）。
- 审计：`python <minitool-zip-builder>/scripts/audit_artifact.py publish/xiaohongshu` 与 zip 均 `PASS: 13 file(s), 0 warning(s)`。
- 无头验收：`tools/verify_adapter.mjs publish/xiaohongshu xiaohongshu` 在 390×844 与 320×568 全流程通过，0 控制台错误、0 外部请求、无横向溢出。
- 上传：zip fileId `red_app/kM6V3ampOrrE5dh049fQgvAL-Nsrodfh0jMDDook48Isf9w.zip`（md5 `8ea9ccd96da3c0ac3e77869d3d003801`）；图标 `red_skill_tool_image/xuYFdTywxWncYnRk2fGcBFhF6_FyUUSqm27OUEXqgwtbe8c.png`；封面 `red_skill_tool_image/MphKSem9nXGgGB6qqHbmzX3d3ZkFtf5X65NYmUFnBkQ0eY8.jpg`。
- 预览：appId `6b310591261c1b00159ecc14`，二维码 `publish/xiaohongshu-publish/preview-qr.png`，预览链接 `xhsdiscover://miniTool/6b310591261c1b00159ecc14_develop?xhsMpScreenMode=full`。
- 送审：用户最新授权「小红书你就直接发就行，不需要我确认了。我同意」后，未再等待扫码确认；`redapp submit --confirm` 回执 `status: submitted`、appId `6b310596261c1b00159ecc15`、version `1.0.0`、status `1`「审核中」；`redapp status` 回查 `status=1`、`rejectReason=""`。

### 4. 抖音小站

- 适配工程 `tools/douyin/` → `node tools/build_douyin.mjs` → `publish/douyin/`（18 源文件；9 张原画转 JPG，不使用 `.webp`）。
  - `index.html` 仅 `canvas#game` + SDK + `main.js`；`openplay.json` 声明 `detailEntry:"scenes/detail.js"`、`customDetailEntryButton:true`、竖屏。
  - `scenes/feed.js`：全幅封面主视觉 + 标题卡 + 自绘主入口「开始今天的护理」，仅支持独立单击；按 `safeArea`/`avoidAreas` 对称收窄按钮避让右侧互动列；空白单击有即时涟漪反馈；`dy.deferFeedReady()` 首帧后上报。
  - `scenes/detail.js`：Canvas 2D 单画布完整主线：首页 → 开场 4 段对白 → S1—S6（观察热点/线索列表、选择与纠错/两次错误提示调整、步骤排序、方向+冲洗、双栏分类、时间线事件推进、保留/暂缓、解释与 D01—D06 原理示意、知识卡、承接）→ 三题迁移挑战 → 共同结局 → 学习结算；另含知识手册（6 卡+预习/已学+主张边界+来源机构）、依据与边界、暂停、声音与显示（如实说明音频未接入，仅保留减少动态效果设置）、重看知识、再过一天（二次确认）、返回首页。
  - 内容：全部科普/选项/反馈/知识卡/主张/来源来自冻结的 `docs/design/content.json`，未改医学科普结论与功效边界；D01—D06 固定显示「原理示意，非检测结果」；来源面板保留机构/标题/核对日期/核对段落/允许结论与边界，不提供外链跳转（符合平台无外链要求）。
  - 云存档：`dy.loadArchive()` / `dy.saveArchive()` 保存进度、已学知识、设置（1.5 秒节流）；无 `localStorage` 依赖。
  - 音频：按用户决定先跳过音乐，**未接入任何音频**，运行时安静无声，不伪造、不合成、不播放占位音频；设置页如实说明。
  - 适配差异：抖音 Canvas 版未包含原版的「选一幕再练」练习模式（主流程、知识手册、来源、暂停、重开均已保留）；其余内容与医学边界一致。
- 校验：`check --json` → `ok:true`、`errors:[]`、`warnings:[]`；容器探针通过（`ready_7001=true`、Feed 4 帧/详情 3 帧、无 Canvas 泄漏）。
- 打包：`pack` → `publish/douyin/.douyin-interact-bridge-cli/douyin-interact-content.zip`（2,934,383 B，sha256 `ce57da14a2464540ff21ba052884f36482a7a5424d133cc1a2138f5a776d2c57`）。
- 无头自检（对最终 ZIP）：
  - `actions1.json`（12 步：Feed 进入详情→首页开始→开场 4 段→观察 2 条线索→去选择→选方案→确认→进入整理）：DPR1+DPR2 全部 passed；
  - `actions2.json`（12 步：知识手册→知识卡 K1→拖动滚动→依据与边界→返回→首页→声音与显示→切换减少动态效果→返回→开始今天）：DPR1+DPR2 全部 passed；
  - `actions3.json`（12 步：开始→开场→暂停→继续→暂停→知识手册→返回暂停→继续）：DPR1+DPR2 全部 passed；
  - `--scene detail` 独立详情冷启动：passed（`non_black_ratio=1`、`luma_mean=197.9`、`luma_std=65.6`）；
  - 报告与截图在 `publish/douyin-verify/final1..3/` 与 `final-detail/`。
  - 补充：本地开发冒烟（非 CLI 验收）用真实触控/指针从首页走通 S1—S6→迁移三题→结局→结算→重看知识→再过一天，验证 6 幕操作、时间线、解释、结局、结算与重开无运行时异常；该证据不作为上传/验收替代。
- 上传与投稿：标题「护肤大作战」，封面 `publish/materials/cover-900x1200.jpg`，首屏 `publish/douyin-verify/final1/dpr-1-feed-first-screen.png`；`upload` 返回 task_id `7723919203526314788`、app_id `tt9edbe86601f3ac4d21`、版本 `0.0.1`、平台处理「处理成功」、首屏样式校验 stage 3；门户勾选《抖音小站服务协议》与自主声明「内容由AI生成」后点击「发布到抖音」，CLI `status` 回读 `publish_status=2`「已投稿」、`published_at=2026-12-27T13:00:51.537Z`。审核结果请在创作者中心「内容管理」查看；模拟器通过不等于真机通过，真机安全区/手势/性能仍需真机验证。

### 5. Cloudflare Pages

- 项目 `skincare-battle`（账户 `10be1d93655424fcd323ee3b7b65da2c`），连接 GitHub `FunkyGod/skincare-battle` 的 `main` 分支自动构建：构建命令 `node scripts/build.mjs`，输出目录 `dist`，`NODE_VERSION=22`。
- 首次部署 `ef8b07cb-ac4d-49c7-8b6e-3c9ce8cdf0a8`：queued/initialize/clone_repo/build/deploy 全部 success。
- 自定义域 `skinman.funkygod.vip`：Pages 域名状态已生效；DNS CNAME `skinman` → `skincare-battle.pages.dev`（proxied，record `ac877d4e6c28baf4d8230f282e11d5fa`）；默认域 https://skincare-battle.pages.dev 也可访问。
- 线上验证：无头 Chrome 打开 https://skinman.funkygod.vip/ 返回 HTTP 200，标题《护肤大作战 · 今天的护理，有了自己的节奏》，首页可见且可操作，控制台 0 错误；请求 13 项，其中业务请求全部同源，唯一外部请求为 Cloudflare 平台注入的 Web Analytics beacon。

### 6. GitHub 开源

- 仓库：https://github.com/FunkyGod/skincare-battle （public，MIT，作者 FunkyGod）；主分支 `main`，提交 `5494e45`、`680c6ef`（发布记录提交见 `git log`）。
- 内容：`src/`、`public/assets/art/`（9 张 v2 WebP）、`docs/art/`（方向/素材清单/生成记录与 v2 PNG 母版；旧版归档排除）、`docs/design/`（冻结内容、剧本、15 条主张/13 个来源）、`docs/delivery/`（交付说明、音频接入说明、R8 清单、24 张真实截图与测试证据）、`docs/PUBLISHING.md`、`scripts/`、`tests/`、`tools/`（素材/适配/验收/录屏/抖音 Canvas 适配工程）、`README.md`、`LICENSE`、`deliverables/护肤大作战-单文件可玩版.html`。
- 脱敏：已扫描确认无本机用户目录路径、邮箱或凭据；`.gitignore` 排除 `node_modules/`、`dist/`、`publish/`、`.tmp/`、`deliverables/*.zip`、`docs/art/archive/`。
- 医学内容：`docs/design/content.json` 与 `04_MEDICAL_SOURCES.md` 原样保留来源引用、允许结论与边界、免责声明；美术为 AI 辅助生成并逐张目检，生成记录见 `docs/art/PROMPTS.md`。

### 7. B站 Toy

- 按用户 2026-12-27 明确要求「B站 Toy 暂不发布任何游戏」，本次未做适配、未登录、未授权、未提审，也未查询/打扰白名单。

## 基线验收

- `node scripts/validate.mjs`：校验通过（0 错误 0 警告）；`content.json` SHA-256 仍为 `c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f`。
- `node tests/e2e.mjs`：真实 Chrome 159 自动化 **17/17 通过**（R1—R8；含 320px/360/390/1440、键盘通关、200% 缩放、坏档、存储禁用、图片故障、静音降级、触摸幂等、离线来源）。
- 多平台适配包验收：TapTap Play、小红书小工具均通过 390×844 / 320×568 全流程；抖音小站最终 ZIP 通过 CLI 内置双 DPR 操作自检（3 份用例各 12/12 步）、Feed↔详情往返与独立详情冷启动。
- 主版本 `dist/` 与 `deliverables/护肤大作战-单文件可玩版.html` 未改动业务代码；`dist/README.txt` 与 `scripts/build.mjs` 仅把本机绝对路径改为相对路径，不影响构建与运行。

## 已知限制与阻塞

1. **音乐/音效未接入（0/8）**：用户决定先跳过音频制作；当前所有平台均为无声版，界面明确提示「音乐/音效暂未接入 · 当前无声」。未伪造、未合成、未放空占位音频；保留 8 个稳定 ID、设置与后续接入位。对外文案与素材均未宣称已有音乐/音效。
2. **TapTap 开发者平台首次发布额度阻塞**：app `1221129` 资料、包体、隐私/AI/适龄资质均已提交，预检 0 阻塞；`submit-review` 被平台以「滚动 168 小时最多首次发布 10 款」拒绝，需等账号额度恢复后重提（无需修改资料/素材）。
3. **平台审核等待中**：TapTap 开发者平台隐私 audit `49639`、AI/适龄 audit `544381` 审核中；小红书 appId `6b310596261c1b00159ecc15` v1.0.0 已发布；抖音小站 task `7723919203526314788` 已投稿审核中；TapTap Play 已上线。
4. **TapTap Play 草稿**：首次适配尝试创建的草稿 `u-bvkxsgg6rr`（code `jj2dr4`）因外链检查未通过、未上线；正式上线作品为 `u-7fyzwq7ukj`（`qsm2ze`）。
5. **抖音适配差异**：Canvas 版未包含原版「选一幕再练」练习模式；主流程、知识手册、来源、暂停、设置、重看知识、重开均已实现；来源外链不提供跳转（保留本地核对信息）；无音频。
6. **真机未验证**：本机仅 Windows + Chrome 159 headless；未在 iOS/Safari、Firefox、真实安卓/iOS 手机或真实读屏软件上逐项验证；抖音模拟器通过不等于真机通过，真机安全区、手势、性能与平台审核以实际为准。
7. **医学内容边界**：游戏为生活护理常识教育，不提供诊断/治疗建议；来源外链需网络，本地知识卡与来源核对信息可离线阅读；未由医学专家签字，沿用 Lead 已核对边界。
8. **Cloudflare 平台注入**：Pages 站点会由 Cloudflare 注入其自有 Web Analytics beacon；本游戏业务代码无外部请求。

## 用户需操作 / 下一步

1. 等待 TapTap 开发者平台首次发布额度恢复后重提 `app 1221129`（当前资料/包体/资质已就绪；无需用户另行操作，除非需要调整账号发布节奏）。
2. 等待各平台审核结果：TapTap 开发者平台（隐私/AI/适龄/资料版本）、小红书小工具、抖音小站；审核结果分别在 TapTap 开发者后台、redapp `status`、抖音创作者中心「内容管理」查看。
3. B站 Toy 按用户要求本次不发布，无需操作。

### 2026-12-28 00:00（北京时间）回查：小红书小工具已发布

- 小红书小工具：redapp 实时查询 appId `6b310596261c1b00159ecc15` v1.0.0，`status=2`「已发布」，`rejectReason` 为空。
- 抖音小站：task `7723919203526314788` 仍处理成功/已投稿（0.0.1），无新增驳回或异常。
- TapTap Play、Cloudflare Pages（skinman.funkygod.vip）、GitHub 均 HTTP 200。
- TapTap 开发者平台：app `1221129` 版本 `V-20261227` 仍 `draft`「未发布」（商店页 404），先前因账号级首次发布额度（滚动 168 小时最多首次发布 10 款）被拒，待额度恢复后重提。
- 小红书送审按用户授权直接提交，无需扫码确认。

### 2026-12-28 18:00（北京时间）回查

- 小红书小工具 appId `6b310596261c1b00159ecc15` 仍 status=2「已发布」；抖音小站 task `7723919203526314788` 仍已投稿。
- TapTap 开发者平台 app `1221129` `V-20261227` 仍 `draft`「未发布」；18:00 再次 `submit-review` 仍被拒 422「发布额度不足：滚动 168 小时最多首次发布 10 款」，`log_id=4e84bbaa-0385-494d-88d3-bcd6d067f03f`（预检 passed、blockers=[]）。
- TapTap Play、Cloudflare Pages、GitHub 均 HTTP 200。

### 2026-12-29 21:57（北京时间）TapTap 开发者平台 H5 激励视频接入

- 官方接入依据：`taptap-cli development docs ads`、`taptap-cli development docs /dev/tutorial/open-capabilities/ad/rewarded-video-ad/`、`taptap-cli development docs /dev/api/ad/RewardedVideoAd/` 与 `taptap-cli development template ad-manager --app-id 1221129 --dev-id 588792 --runtime h5`。按官方要求：H5 激励视频单例、仅玩家主动点击展示、仅 `onClose` 的 `isEnded === true` 发奖、失败/取消静默降级不阻断主线。
- 广告代码只进入 TapTap 开发者平台 H5 包：`tools/build_adapters.mjs` 在生成 `publish/taptap-platform` 时额外注入 `skincare-battle/js/tap-rewarded-ad.js`（selected_space_id `1065042`，竖屏 `orientation:'portrait'`），并在 H5 首页加入可选的「看激励视频 · 领今日额外科普小卡」按钮：完整观看后发放当日一张来自游戏内已核对知识卡的额外小卡（本地日期记忆，每日一次），取消/加载失败/无 SDK 均给出友好提示且不发奖、不影响主线。主版本 `src/`、`dist/`、`deliverables/` 与 TapTap Play / 小红书 / 抖音包未添加广告代码。
- 新 H5 包：`publish/taptap-platform/skincare-battle-h5.zip`（2,810,739 B，21 条目，sha256 `88f30eda2cae7e187b2e9720ccbaf5be4af3ca29e7761cd2a9bf425b3e5a5c14`，根目录唯一 `skincare-battle/`，入口 `skincare-battle/index.html`，含 `js/tap-rewarded-ad.js`）；上传回执 `h5VersionId=1055735`、`h5PackageId=418706`、`artifactId=474073`；`select-package` 绑定 main（expected `{"h5_version_id":"1013649","kind":"h5"}` → 新 `package_id=1055735`，revision/version_id 仍 `1609139`）。
- 广告配置：`development integrate ads --check` 返回 `ads.status=active`、`selected_space_id=1065042`、`ad_spaces=[1065044（横屏）, 1065042（竖屏）]`；草稿 `V-20261227` / version_id `1609139`、`h5_package_id=418706`、`miniapp_version_id=1055735`。
- 开关与资料：`get-module package` 读取 `miniapp_ad_enabled.current_value="false"`（revision `1609139`），`save-changes` 带 `expected:"false"`、`value:true` 与简介更新（去掉「无广告」，如实说明可选激励视频与每日额外科普小卡），dry-run → `--yes` 成功（`updated_fields=["miniapp_ad_enabled","description"]`、`stale=[]`）；回读 `miniapp_ad_enabled.current_value="true"`、简介已更新。
- 预检与提审：`prepare-review-snapshot` → `status=ready`、`version_id=1609139`；`precheck-review` → `preaudit_status=passed`、`preaudit_passed=true`、`blockers=[]`（仅 `QUALIFICATION_FACTS_UNCONFIRMED` 提示）；`submit-review --yes`（release_schedule immediate）仍被平台 422 拒绝：『发布额度不足：滚动 168 小时最多首次发布 10 款，请调整发布安排』，`log_id=d00be1ae-30cb-4150-b69d-1e2539259844`，保留草稿，未伪造提审成功。
- 本地验证（解压最终 H5 zip，`tools/verify_tap_ad.mjs` + `tools/verify_adapter.mjs`）：390×844 / 320×568 无 SDK 降级提示且不发奖、无横向溢出、0 控制台错误、0 外部请求；模拟广告失败（1004）与提前取消均不发奖；模拟完整观看 `isEnded=true` 发放当日小卡并写入本地 claim，再次点击/刷新后直接查看小卡且不再调用 `show`（create=1、初始 show=1、刷新后 show=0）；无 SDK 下主线可正常进入开场；`verify_adapter` 两视口完整主线 6 幕→结局→结算通过（stamps=6、errors=0、external=0）。证据：`publish/verify/taptap-platform-ad-verify.json`、`publish/verify/taptap-platform-verify.json`（不入 Git）。
- 基线保护：`node scripts/validate.mjs` 通过（0 错误 0 警告，`docs/design/content.json` sha256 `c8228e70...e55f` 未变）；`node tests/e2e.mjs` 17/17 通过。变更文件仅 `tools/build_adapters.mjs`、新增 `tools/verify_tap_ad.mjs` 与 `docs/PUBLISHING.md`。
- 线上现状：app `1221129` 仍 `draft`「未发布」，广告开关与广告代码仅进入草稿版本；未上线前不称广告已生效或有收益，待账号首次发布额度恢复后重提审核。


### 2026-12-30 07:35（北京时间）回查

- 《护肤大作战》TapTap 开发者平台 app 1221129 草稿 V-20261227（1609139，广告开关 true、代码入包、预检 passed）07:35 再次 submit-review 仍被额度 422 拒（log_id 6e33ddfd-6783-4a79-bb5f-e5bdc623d2d5）；其它平台无变化。
