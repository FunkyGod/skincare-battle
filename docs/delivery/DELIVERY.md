# 《护肤大作战》交付记录

日期：2026-12-27。交付角色：开发与测试 Worker。状态：**可本地运行、可预览的完整静态 H5 构建已完成，自动化 R1—R8 相关验证 17/17 通过；音乐/音效按用户要求先跳过（未接入）；等待 Lead 最终验收。** 未对外公开发布。

## 1. 最终入口与启动

成品目录：`dist/`

```powershell
cd <项目根目录>
node scripts/serve.mjs dist 4173
# 浏览器打开：http://127.0.0.1:4173/
```

- 等价的本地静态预览方式：`python -m http.server 4173 --bind 127.0.0.1 --directory dist`
- **必须经本地 HTTP 打开，不要直接双击 `dist/index.html`**（`file://` 下 ES Modules 与音频受限）。
- 服务仅监听本机 `127.0.0.1`；无后端、无数据库、无登录/付费、无外部发布、无外部 CDN/字体/脚本依赖。
- `dist/README.txt` 内有同样的启动说明；`dist/build-info.json` 记录构建时间、内容哈希、美术/音频清单修订与校验结果。
- 重新构建：`node scripts/validate.mjs` → `node scripts/build.mjs`；验证：`node tests/e2e.mjs`（测试专用本地端口 4273，自动启动/结束）。

## 2. 交付物清单

| 路径 | 内容 |
|---|---|
| `dist/` | 可运行静态包：`index.html`、`styles.css`、`js/{app,storage,audio,diagrams}.js`、`data/{content,art.manifest,audio.manifest,ui-extra}.json`、`assets/art/` 9 张真实 WebP、`build-info.json`、`README.txt` |
| `src/` | 源码：`index.html`、`styles.css`、`js/*`、`data/` 集成清单（不含 node_modules） |
| `scripts/` | 零依赖构建/校验/本地服务：`validate.mjs`、`build.mjs`、`serve.mjs` |
| `tests/e2e.mjs` | 真实浏览器端到端验证脚本（`playwright-core` + 本机 Chrome） |
| `docs/delivery/test-evidence/2026-12-27/` | 本次真实运行证据：`e2e-report.json`、`summary.json`、`e2e-console.log`、`static-validation.log`、`build-info.json`、`screenshots/`（24 张） |
| `docs/engineering/` | 前期技术/数据/测试/构建方案（其音频“缺文件即构建失败”的默认规则已被用户“先跳过音乐”的决定覆盖，见第 5 节） |
| `docs/delivery/AUDIO_INTEGRATION.md` | 未来接入真实音频的说明（当前未接入） |
| `docs/delivery/R8_MANUAL_CHECKLIST.md` | 需人工/Lead 复核的视觉、医学与听感清单 |

未改动 `docs/design/**`、`docs/art/**`、`public/assets/art/**`；`docs/audio/` 与 `public/assets/audio/` 不存在（未创建、未删除、未覆盖任何音频文件）。`content.json` SHA-256 仍为 `c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f`。

## 3. 成品功能实现（均已真实运行）

- **完整内容流**：首页 → 开场 4 段对白 → S1—S6 六幕（3 观察点、3 主选择、专属反馈/角色回应、操作、解释、印章与知识卡、承接）→ 3 题迁移 → 共同结局 3 段对白 → 结算；全部文案、选项、反馈、边界、来源、图解数据结构均来自 `docs/design/content.json`，未重编医学内容。
- **观察**：真实 9 张 v2 吉卜力版 WebP；3:2 完整场景图随宽度缩放；18 个观察点按新版 `ASSET_LIST` 归一化坐标渲染为 44px 触区，并保留等价文字线索列表；至少 2 个不同线索才进入选择。
- **选择与纠错**：首答只在首次提交锁定；错误选项不执行护理，显示`需要调整`、专属反馈、角色回应、`想一想这条线索`与“调整方案”；两次错误后展示线索与“按提示调整”（仅选中已有合适选项，仍需玩家确认，不改写首选）。
- **三类整理操作**：托盘/顺序（S1）、方向＋冲洗卡（S2）、双栏分类（S3/S6）、模拟时间线（S4，三事件逐一显式“推进行程”，不读真实时钟、无后台提醒）、保留/暂缓（S5）；错放具体提示、可取回/撤回、点选与键盘等价、支持鼠标拖拽；全部有效才启用确认；重复确认/双击不重复发奖。
- **奖励与结算**：解释页“收下知识卡，继续今天”时按 `sceneId` 幂等发印章/知识（同一保存事务）；六枚印章、六张知识卡、四项统计、评语 0—9 阈值（含 4/5/7/8 边界实测）、建议重看映射、四按钮；不显示外貌/肤况总分。
- **收尾与结局**：三题首答只记一次，错误可“再试一次”，纠正后“下一题”；共同结局三段对白、E4“看看今天的收获”；所有评语进入同一完整结局。
- **手册/来源/设置/暂停**：知识手册 6 卡（预习/已学、正文+边界+来源机构、`依据与边界`面板）；来源面板展示 15 条主张的允许结论/边界、13 个机构的标题/链接/核对日期/核对段落，外链 `target=_blank rel="noopener noreferrer"`、离线提示；暂停覆盖层按 `UI.pause` 顺序接线；设置含背景音乐/交互音效音量与减少动态效果、恢复默认；直链来源、知识卡内来源为次级面板，关闭回原层级并恢复焦点与滚动。
- **存档/恢复**：localStorage 主档 + 上一有效快照备份；观察、决策首答、有效操作、解释完成、收尾首答保存；刷新恢复 S1 观察、S2 部分方向、S4 已推进事件（不自动补完）、S6 静态 EXPLAIN（不重复发奖）、F2 错误反馈、结局/结算/继续入口；坏 JSON/错误 schema/未知 sceneId/未来 contentVersion 仅保留合法设置与知识并重置当前轮，显示“坏档”通知；备份优先恢复；`localStorage` 禁用时通知一次并在内存会话完整通关。
- **练习**：暂停/结算进入“选一幕再练”；仅已完成章节或当前可玩章可选（未完成后续锁定）；练习独立容器保存/刷新恢复，不改主线首选/完成幕/印章/知识/结算；完成与提前退出均回主线原节点与操作进度。
- **重玩**：结算“再过一天”二次确认；“先不重来”完全不变；确认后新 run（回到开场）清空本轮统计/首选，保留设置、历史 `unlockedKnowledge` 与最近结算。
- **健壮性**：场景图/封面/头像请求失败显示错误卡/替代文本/重试，文字线索仍可完成主线，解除后重试恢复；D01—D06 失败降级为等价文字说明；无白屏；运行时异常兜底；无外部运行时请求；鼠标双击第二击与触摸 180ms 转移冷却防跨屏误触；键盘长按回退防重复提交。
- **无障碍**：语义按钮/标题/对话框、`aria-modal`、焦点陷阱与关闭恢复、`aria-live`、ESC 关闭最上层、可见焦点、≥44px 触区、键盘完整通关（Tab/Enter）、200% 根字号无横向溢出、`prefers-reduced-motion` 与手动覆盖/恢复跟随系统。
- **视觉与布局**：v2 吉卜力手绘原画 9 项；封面标题区暖纸衬底/主操作区墨蓝衬底（对比度按美术清单）；320/360/390/1440 视口无横向溢出、桌面居中竖屏舞台最大 480px；D01—D06 用自制 HTML/CSS+内联 SVG 确定性绘制，全部固定标“原理示意，非检测结果”；12 类原创小图标、6 枚印章、系统图标均为自制矢量/UI，无假扫描或伪检测数字。

## 4. 真实浏览器验证结果

- 环境：Windows；Node `v22.13.0`；Chrome `159.0.8154.108`（`C:/Program Files/Google/Chrome/Application/chrome.exe`，headless）；`playwright-core 1.66.1`（仅 devDependency，显式 `executablePath`，未下载浏览器）；静态服务 `http://127.0.0.1:4273/`。
- 执行命令：`node scripts/validate.mjs`（0 错误 0 警告）→ `node scripts/build.mjs` → `node tests/e2e.mjs`。
- **结果：17/17 通过（0 失败）**，总耗时约 2 分钟；报告见 `docs/delivery/test-evidence/2026-12-27/e2e-report.json`。

| 场景 ID | 内容 | 结果 |
|---|---|---|
| R1 | 主线全合适路线到完整结局/结算；9 张真实图请求与解码；图解示意标签/完成反馈/来源入口；点击继续与结算内容；无外部运行时请求/无音频请求/无归档路径 | PASS |
| R2 | 六幕各两次错误＋线索提示＋“按提示调整”、各操作错放/撤回、收尾三题先错再纠正、双击继续幂等；首选 0/6、迁移 0/3、印章与知识仍 6/6、评语“把误区变成了经验”、建议重看 K1—K6 | PASS |
| R3 | 合法路线分别得到 4/5/7/8 → 经验/会观察/会观察/思路清楚；0 由 R2、9 由 R1 覆盖；不显示外貌/总分 | PASS |
| R4 | S1 观察恢复、S2 部分方向恢复、S3 错误反馈上覆盖层往返（状态/首选/滚动/焦点）、S4 E2 后刷新不自动推进、S6 EXPLAIN 多次刷新不重复发奖、F2 错误刷新保留、结局/结算重开继续、重玩取消/确认与保留项 | PASS |
| R4-badsave | 非法 JSON、未知 sceneId、未来 contentVersion、错误 schema 的设置/知识抢救；备份恢复最近有效快照 | PASS |
| R5 | 首页预习不发奖；S4 暂停再练 S2、未完成章节锁定、练习错误纠正、练习刷新恢复、练习完成/提前退出回 S4 原节点与进度、已学/预习混显、知识回看不推进 | PASS |
| R6-layout | 320×568、360×640、390×844、1440×900：无横向溢出、所有可见交互 ≥44px、正文/按钮文本 ≥14px、桌面舞台 ≤480px、来源面板/方向操作检查 | PASS |
| R6-keyboard | 仅 Tab/Enter 完成首页→开场→六幕→收尾→结局→结算 | PASS |
| R6-zoom | 320×568 下根字号 200%：首页/开场提示/观察/线索/决策/反馈/操作/暂停/解释均无横向溢出、可滚动 | PASS |
| R6-motion | 系统 reduced-motion 生效、transition 0s、手动覆盖、恢复默认跟随系统、刷新保持 | PASS |
| R6-orientation | 390×844 ↔ 568×320 ↔ 320×568 状态保留、无溢出 | PASS |
| R7-resources | 阻断 B01 时显示错误/替代文本/重试且文字线索完成 S1，解除后重试恢复 B01 与热点；封面故障仍可开始并恢复；头像故障仍可读对白并恢复 | PASS |
| R7-audio | 首页/设置/游戏内明确显示未接入；设置可改可保存；首次手势后 `unlocked=true`、`enabled=true`，但 `assetsAvailable=false`、`bgmPlaying=false`、`lastPlayedSfx=null`、`status=pending`；无音频请求；后台暂停标记且不推进；保持静音路径正常 | PASS |
| R7-storage | `Storage` 抛 SecurityError：通知显示一次且可关闭；内存模式完整通关 6/6/6/3；不重复通知；无异常 | PASS |
| R7-touch | 触摸连续轻点推进正常；解释页“继续”原位双击只结算一次（`SCENE_COMPLETE`、印章 1、未跨幕） | PASS |
| R7-offline | 离线时本地知识卡正文/边界可读，来源面板显示离线说明，来源 URL 仍保留 | PASS |
| R8-assets | 静态契约 0 错误；9 项 WebP/字节/SHA/18 热点；音频 0 文件且 `skippedByUser=true`/`pending-user-skipped`；`dist` 无归档/PNG；content.json 哈希未变；6 图解均标“原理示意，非检测结果” | PASS |

**测试证据**：`docs/delivery/test-evidence/2026-12-27/screenshots/` 含首页、各幕观察、结算、知识卡、练习完成、320/360/390/1440/200% 缩放、坏档、存储禁用、资源错误、离线来源等 24 张真实运行截图；`e2e-console.log` 记录环境与逐项结果；`static-validation.log` 与 `build-info.json` 记录构建输入核对。

## 5. 音频处理（用户明确要求先跳过）

- **现状：音乐/音效暂未接入（用户要求先跳过）。2 首 BGM（`A_bgm_home`、`A_bgm_city`）与 6 个音效（`A_ui_tap`、`A_place`、`A_adjust`、`A_stamp`、`A_transition`、`A_finish`）均不存在；未伪造、未放空文件/静音占位冒充完成、未用程序合成替代。不宣称音频完成。**
- `src/data/audio.manifest.json` 保留 8 个稳定 ID、`kind`、循环/时长槽位，标记 `skippedByUser: true`、`assetsAvailable: false`、`status: "pending"`、`path: null`；`presentation.audioIds` 与清单逐项一致。
- 运行时 `src/js/audio.js` 保留完整音频管理器逻辑：首次手势解锁（`unlock()`）、`setEnabled`、`setVolumes`、`setBgm`（曲目映射：home/开场/S1/S2/S5/S6/手册→home；S3/S4/收尾/结局/结算→city）、淡入淡出/交叉淡化、SFX 节流与并发上限、`visibilitychange` 后台暂停/前台恢复、失败安静降级。当前无资源时：`unlock` 仅置标志、`enabled`/音量设置仍持久化、`bgmPlaying=false`、`lastPlayedSfx=null`，不请求任何音频文件、不报错、不阻塞流程。
- 界面明确提示：首页状态行“音乐/音效暂未接入 · 当前无声”；开场一次非阻塞提示（开启/保持静音，含未接入状态）；游戏内常驻状态条；顶栏“无声”按钮 aria/提示；暂停说明；设置页完整说明与“音乐与音效暂未接入 / 当前为无声游玩，不会假装播放；设置保留，接入真实音频后生效”；保持静音仍可完整通关。
- 构建/校验门禁：当前允许 `skippedByUser=true` 的 pending 清单（与前期工程文档默认“缺音频即失败”不同，按用户最新决定覆盖并记录）；不会把 pending 误标 ready。未来接入真实文件与清单见 `AUDIO_INTEGRATION.md`。

## 6. 已知限制与未完成项（如实）

1. **音乐/音效未接入**（用户决定先跳过）；当前无声游玩；未进行真实音乐试听/循环接缝验收；不声称音频完成。
2. 本机为 Windows，仅在 Chrome 159 headless 验证；**未在 iOS/Safari、Firefox、真实安卓/iOS 手机上实测**；触屏只通过 Chromium `hasTouch` 验证轻点/双击逻辑，真实手感与自动播放策略需真机补充。
3. 未用真实读屏软件（VoiceOver/NVDA/TalkBack）逐流程验证；已实现语义结构、ARIA、焦点陷阱/恢复并通过键盘全流程与 200% 缩放。
4. 本角色对自动化/源码/配置的检查与截图已落盘；**画面美感、人物手部/解剖、吉卜力风格一致性、C01—C15 逐条人工医学复核、触摸手感、Lead 亲自跑通 R1 与纠错分支**仍需人工/Lead 按 `R8_MANUAL_CHECKLIST.md` 完成；自动化通过不等于这些人工项已通过。
5. 来源外链需网络；未在本次开发中重新逐站验证 13 个外部 URL 可达性（本地来源标题/URL/核对段落完整，离线有提示）；外部站点可达性变化不影响本地知识阅读。
6. 无 Service Worker / 云同步；存档仅当前浏览器设备；清空站点数据或换浏览器不保留；不承诺强离线首访。
7. 美术清单基于 2026-12-27 16:46 的 v2 `ASSET_LIST` 编译为 `art.manifest.json`；若后续美术/音频清单再改动，需要重新运行 `node scripts/validate.mjs && node scripts/build.mjs` 与测试。
8. 纯操作微文案除 `ui-extra.json` 外，少量直接写在渲染模板（如“先选一张卡片”“点击放入所选卡片”“可以确认了”“今天做对了”等），均为非医学、非结论性界面操作标签；所有科普/功效/边界/来源文案仍来自 `content.json`，未新增医学结论。建议 Lead 复核时一并确认。

## 7. 结论

《护肤大作战》完整静态中文竖屏 H5 已实现、构建并完成真实浏览器流程验证（R1 主线全合适到结局、R2 全纠错/辅助、练习、存档/坏档/存储禁用/资源故障/键盘/320px/200% 缩放/静音与幂等均通过）。**当前为无声版本：音乐/音效暂未接入（用户要求先跳过），未伪造也未宣称完成。** 等待 Lead 验收与后续决定。
