# 护肤大作战

面向 20—40 岁男性的中文竖屏护肤科普互动小游戏：在六幕日常生活情境里观察线索、做出选择、整理护理步骤，读懂 15 条医学主张的依据与边界。

> 生活护理常识教育，不提供诊断或治疗建议。角色均为成年人。游戏不显示肤质评分、外貌分或排行榜。

## 玩法与内容

- **完整流程**：首页 → 开场对白 → S1—S6 六幕（观察线索、选择方案、整理操作、解释与知识卡、承接对白）→ 三题迁移挑战 → 共同结局 → 学习结算。
- **六幕主题**：温和清洁、剃须照护、毛孔与预期、户外防晒、角质与分寸、眼周与合理预期。
- **操作类型**：步骤排序、方向选择与冲洗安排、双栏分类、模拟时间线、保留/暂缓分类；支持点选与拖拽，错误可调整，不扣分、不惩罚。
- **知识与来源**：6 张知识卡、15 条医学主张、13 个权威机构来源（AAD、DermNet、Mayo Clinic、Cleveland Clinic），每条主张保留允许结论、适用边界、核对日期与来源链接。D01—D06 为自制矢量原理示意，固定标注“原理示意，非检测结果”。
- **进度与设置**：进度仅保存在本机 `localStorage`（带上一有效快照备份与坏档恢复）；支持知识手册、来源面板、暂停、练习与重玩；无后端、无登录、无付费、无广告、无外部运行时请求。
- **无障碍**：语义按钮/标题/对话框、键盘完整通关、焦点陷阱与恢复、`aria-live`、≥44px 触区、320px 起可用、200% 根字号无横向溢出、减少动态效果。

## 已知限制

- **音乐/音效暂未接入**：按用户决定先跳过音频制作，当前 2 首 BGM 与 6 个音效为 0/8。运行时安静降级为无声版，界面明确提示“音乐/音效暂未接入 · 当前无声”，不伪造、不合成占位音频；保留稳定 ID、设置与后续接入位，见 [docs/delivery/AUDIO_INTEGRATION.md](docs/delivery/AUDIO_INTEGRATION.md)。
- 自动化验证环境为 Windows + Chrome 159 headless；未在 iOS/Safari、Firefox、真实安卓/iOS 手机与真实读屏软件上逐项验证。
- 来源外链需要网络；本地知识卡与来源机构/标题/核对段落可离线阅读。外部站点可达性会随时间变化。
- 本游戏是常识教育，不是医疗器械或诊疗服务；如皮肤问题持续或反复，请咨询皮肤科医生。

## 本地运行

```bash
# 方式一：项目自带零依赖静态服务器
node scripts/serve.mjs dist 4173
# 打开 http://127.0.0.1:4173/

# 方式二：构建后再启动（需要 Node 22）
node scripts/validate.mjs
node scripts/build.mjs
node scripts/serve.mjs dist 4173
```

也可以直接打开 `deliverables/护肤大作战-单文件可玩版.html`（离线单文件版，内联全部程序、数据与 9 张 WebP）。多文件版 `dist/` 请通过 HTTP 服务访问，不要用 `file://` 直接打开。

## 测试与验证

```bash
node scripts/validate.mjs   # 内容/美术/音频/文案静态契约：0 错误 0 警告
node scripts/build.mjs      # 生成 dist/ 与 build-info.json
node tests/e2e.mjs          # 真实 Chrome 端到端 17/17（R1—R8）
```

测试证据与 24 张真实运行截图在 [docs/delivery/test-evidence/2026-12-27/](docs/delivery/test-evidence/2026-12-27/)，人工复核清单见 [docs/delivery/R8_MANUAL_CHECKLIST.md](docs/delivery/R8_MANUAL_CHECKLIST.md)，交付记录见 [docs/delivery/DELIVERY.md](docs/delivery/DELIVERY.md)。

## 目录结构

| 路径 | 内容 |
| --- | --- |
| `src/` | 页面、样式、状态机/存档/音频/图解模块与集成清单 |
| `public/assets/art/` | 9 项 v2 吉卜力手绘动画风 WebP 运行素材 |
| `docs/design/` | 冻结的内容数据 `content.json`、剧本、医学主张与 13 个来源边界 |
| `docs/art/` | 美术方向、素材清单、原画 PNG 母版与生成记录（旧版归档不公开） |
| `docs/delivery/` | 交付说明、音频接入说明、人工复核清单与自动化测试证据 |
| `docs/PUBLISHING.md` | 各平台发布状态、链接/编号、适配改动、验收与阻塞记录 |
| `scripts/` | 零依赖校验、构建、本地服务与单文件打包脚本 |
| `tests/` | 真实浏览器端到端测试 |
| `tools/` | 发布素材生成、平台适配构建、无头验收、实机录屏与抖音 Canvas 适配 |

## 医学内容与来源

所有医学科普文案来自冻结的 `docs/design/content.json`，对应 15 条医学主张（C01—C15）与 13 个来源（M01—M13），详见 [docs/design/04_MEDICAL_SOURCES.md](docs/design/04_MEDICAL_SOURCES.md)。游戏不提供诊断、治疗、处方药、成分浓度或固定频率建议；不承诺永久缩毛孔、一夜祛纹或根治黑眼圈。来源机构页面中的图片、广告、医美或处方内容未被搬用。

## 已发布入口

- Cloudflare Pages：https://skinman.funkygod.vip
- GitHub：https://github.com/FunkyGod/skincare-battle
- TapTap Play：https://play.taptap.com/p/qsm2ze-hufu-dazuo-zhan
- 抖音小站（已投稿审核中）：https://creator.douyin.com/doubridge/?task_id=7723919203526314788
- 小红书小工具（审核中）与 TapTap 开发者平台（app 1221129，待发布额度）状态见 [docs/PUBLISHING.md](docs/PUBLISHING.md)。

## 许可

代码与自制素材采用 [MIT License](LICENSE)。第三方来源仅引用机构名称、页面标题、链接与核对段落，不包含其图片或大段原文。美术素材由项目内 AI 辅助生成并逐张目检（生成记录见 `docs/art/`）。
