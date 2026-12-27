# 《护肤大作战》技术方案

日期：2026-12-27。状态：方案，不含实现代码。成品为中文竖屏图文科普 H5，手机 320px 可用、桌面居中竖屏舞台；全部内容来自 `docs/design/content.json`，美术与音频来自后续真实清单。

## 1. 范围与不做的事

**交付范围**：静态中文 H5，完整从首页/开场到六幕、三题迁移、共同结局、结算与重玩；知识手册、来源面板、设置、暂停、练习；本地存档、坏档恢复、资源失败恢复；键盘与点选等价；音频手势解锁、静音、后台暂停。

**明确不做**：后端、账号/登录、云同步、付费、外部发布/投放、外部 CDN 字体或脚本、分析埋点、摄像头/麦克风、真实时间提醒、肤质诊断、照片上传、姓名/皮肤信息/位置采集。不接入旧版或占位素材；不改其他角色目录；不承诺 iOS/Safari 原生浏览器实测（见 README 限制）。

## 2. 技术选型（实现阶段执行）

- **运行时**：原生 HTML5 + CSS + ES Modules（ES2022），无框架、无运行时 npm 依赖，避免网络/安装成为阻塞。所有路径使用相对路径（`./`），支持部署在任意子目录；本地必须经 HTTP 服务打开，不使用 `file://`（ES Modules 与音频受浏览器限制）。
- **字体与图形**：系统中文字体栈（不联网加载字体）；图标、印章、D01—D06 原理图用内联 SVG/HTML 由代码确定性绘制；不使用来源机构图片，不做写实医学切面。
- **构建**：Node 脚本（`scripts/build.mjs`，零依赖）校验内容/素材后把 `src/`、`content.json`、真实美术/音频与清单复制到 `dist/`，并生成 `dist/build-info.json`（时间、内容哈希、清单修订、素材数量）。**任一必需素材缺失或校验失败则构建失败**，不产出“看似完整”的包。详见 04。
- **测试**：内容契约断言用 Node 脚本；浏览器流程用自动化驱动。优先使用 Playwright（若实现阶段能从 npm 安装并锁定版本），复用本机已有 `%LOCALAPPDATA%\ms-playwright\chromium-1255`；若安装不可用，则用 Node 22 内置 `WebSocket`/`fetch` 经 Chrome DevTools Protocol 驱动本机 Chrome/Edge，仍记录真实结果。工具选择在开发启动时固定，不把未执行写成通过。
- **代码结构（计划）**：

```text
src/index.html
src/styles/{tokens,layout,components,motion}.css
src/js/{main,machine,content,assets,audio,storage,render/*,diagrams,icons}.js
src/data/{art.manifest.json,audio.manifest.json,ui-extra.json?}   # 集成件，见 02
public/assets/art/**        # 美术角色维护，开发只读取/复制，不修改
public/assets/audio/**      # 音频角色维护，开发只读取/复制，不修改
docs/design/content.json    # 策划唯一内容源，开发只读
scripts/{validate,build,serve}.mjs
tests/{contract,e2e}/**     # 实现阶段建立
dist/**                     # 构建生成，本地交付目录
```

## 3. 页面结构与视觉基线

- 单页 `index.html`，不做 URL 路由；界面由“主状态机 + 覆盖层栈”渲染。桌面居中舞台最大宽 480px，两侧延展背景色；320×568 起可用，常见验收视口 360×640、390×844、1440×900。
- 色板/圆角/阴影集中在 `tokens.css`；美术改版后只更新设计令牌与素材清单，不改逻辑。视觉暂以 `docs/art/ART_DIRECTION.md` 为参考，最终随新版美术清单校准对比度。
- 排版：正文 ≥16 CSS px、行高约 1.55；次级来源信息 ≥14 px；所有交互目标至少 44×44 CSS px；中文自然换行，不缩成一行，不用固定高度裁切文本；长内容整页滚动；短屏原画最小 160px、场景约 3:2；底部主操作可为粘性区域但必须预留安全区与键盘遮挡空间；320×568 来源面板用全屏滚动层。
- 分类板在窄屏改为上下两个有标题的容器；托盘/时间线为纵向步骤；卡片允许 2—3 行。
- 触区与安全区使用 `env(safe-area-inset-bottom)` 等，顶栏避开刘海。所有图片带清单替代文本；图解带 `UI.diagram`（“原理示意，非检测结果”）与等价文字说明。
- 首页封面为完整竖幅背景，标题/声音/操作是独立可交互图层；具体取景安全区以新版美术清单为准。

## 4. 主状态机与判定规则

状态（`phase`）：`HOME`、`INTRO`、`OBSERVE`、`DECIDE`、`DECISION_FEEDBACK`、`ACT`、`EXPLAIN`、`SCENE_COMPLETE`、`TRANSFER`、`ENDING`、`SUMMARY`；覆盖层 `PAUSE`、`KNOWLEDGE`、`SOURCES`、`SETTINGS` 不替换主状态，只叠加。练习使用独立 `practice` 容器，不替换主线 `run`。

| 阶段 | 行为与唯一转移 | 不可变/幂等规则 |
|---|---|---|
| HOME | 新开始→INTRO；有效存档→恢复；手册/设置/声音控件 | 无有效存档不显示“继续”；手册预习不领奖 |
| INTRO | 逐段开场（4 段）→S1 OBSERVE；显示声音提示 | 下一句不计分；声音提示不阻塞 |
| OBSERVE | 3 个观察点可重复读；点击图热点或等价文字列表 | 至少 2 个不同观察点解锁 DECIDE；计数去重并保存 |
| DECIDE | 选择方案并确认；未选时确认禁用 | 首次提交记录 `firstChoices[sceneId]` 后不再改写；不合适→DECISION_FEEDBACK(回到 DECIDE)；合适→DECISION_FEEDBACK(进入 ACT) |
| DECISION_FEEDBACK | 显示该选项专属反馈、角色回应、依据与边界 | 不合适不执行护理、无受伤/变丑动画；错误可重选；连续两次不合适后按 `hintAfterWrongAttempts=2` 给线索提示与 `UI.assist`，辅助只选中已有合适选项、仍需玩家确认，不改写首选 |
| ACT | 按 `action.kind/mode` 渲染操作；全部有效才启用确认；提交即锁定 | 错放回卡架/可选回，不扣分、不改首选、不执行护理；`allowUndo` 时已放卡可取回；S4 仅三事件依次显式推进 |
| EXPLAIN | 静态显示“做对/边界”、原理图、知识卡/印章预览 | 奖励只在“继续”时按 `sceneId` 去重发放，且与完成状态同一事务保存；刷新恢复静态 EXPLAIN，不重播奖励动画 |
| SCENE_COMPLETE | 展示本幕承接（如有）→下一幕 OBSERVE / 最后一幕→TRANSFER | 不单独作为需恢复的持久节点；恢复时由 `completedScenes` 推导下一幕；S6 `bridge=null` 不造文案 |
| TRANSFER | 三题依次二选一→ENDING；每题纠正后才能下一题 | 首次提交记录 `transfer.firstChoices[Fi]`；错误留在本题、可重试；`transfer.intro` 仅进入收尾时展示一次（已见状态持久化） |
| ENDING | 3 段共同结局对话→“看看今天的收获”→SUMMARY | 所有结果都进入完整结局，不截断 |
| SUMMARY | 计算四项统计、评语、建议重看、四按钮 | 统计由 `firstChoices/transferCorrect/completedScenes` 推导，不存“外貌分”；历史解锁数不混入本轮 |

**操作子类型（全部由 `content.json` 数据驱动，不写死答案）**：

- `tray/order`（S1）：按 `completion.cardOrder` 放入 `targetOrder` 对应槽；`unusedCards` 留架；仅全部正确且顺序正确时可确认；错卡/错序显示卡的 `errorMessage`。
- `tray/direction`（S2）：`fixedCards` 只读展示；`regions` 按 `correctDirection` 校验，错误用区域 `errorMessage`；最后把 `cards`（rinse）放入 `targets`；两个方向与放置齐备才可确认。方向箭头始终由代码按 `hairDirection/symbol` 绘制，不读原画。
- `sort` / `tray/keep`（S3、S5、S6）：按每卡 `targetId` 校验，错位提示；`sort` 可撤回；`tray/keep` 的 `pause` 是计划便签而非产品；栏脚注随 `targets[].footnote` 展示。
- `timeline`（S4）：只显示 `events` 的三个题目事件；当前事件选合适行动后出现 `advanceLabel`（“推进行程”），必须玩家显式点击；E1 完成显示 `afterComplete.departureTime`/14:15 出发说明；E2 完成把 `lastApplied` 记 15:00；E3 完成后确认；不读真实时钟、不排后台提醒、不提前解锁后续节点。
- 所有操作至少错放一次后可撤回一次；点选“点卡片→点目标”与键盘等价路径是完整路径，拖拽仅增强；错误与完成状态以文字和图形共同表达，不只靠颜色。

**结算推导（严格按 `summary`/`summary.statDefinitions`）**：

- `stamps` = 本轮 `completedScenes` 去重数量（0—6）；`knowledge` = 本轮已完成幕的 `reward.knowledgeId` 去重数量（0—6）；`firstDecisions` = 本轮各幕 `firstChoices` 中合适选项数（0—6）；`transferCorrect` = 收尾三题首次合适数（0—3）。
- 评语：`firstDecisions + transferCorrect` 为 0—4 → “把误区变成了经验”；5—7 → “会观察，也会调整”；8—9 → “思路清楚，继续保持”。相加仅用于选评语，不作为肤况或外貌分展示。
- `correctedScenes` = 已完成且首次选择不合适的幕。建议重看：`correctedScenes` 为空且 `transferCorrect=3` → `masteredText`；否则 `otherText`，并按 `sceneReviewMap`（错选幕）与 `transferReviewMap`（首次答错的 Fi）合并知识卡（保序去重）。
- 知识手册展示 `unlockedKnowledge` 历史集合与 `previewAllowed` 预习卡；当前轮统计只认本轮奖励。重看/暂停/来源/设置/练习不改本轮记录。

## 5. 数据流与内容消费边界

- 唯一关卡/医学文案来源：`docs/design/content.json`（构建时复制，不改写）。开发不新写医学结论、不添加来源数字、不补剂量/频率；按钮和视图只从字段读取。
- `systemText` 的 `placeholders` 必须按当前状态替换（`seen`、`hint`、`remaining`、`completedScenes`），成品不得出现花括号。`buttons` 数组按声明顺序接线，动作由位置/键名与上下文确定，不靠中文猜。
- ID 作用域：`S1.o1`、`S1.A` 等完整 ID；操作卡 `gentle/moist` 限于本幕 action；`E1—E3` 在 S4 事件与结局对白中作用域不同。禁止扁平全局映射。
- 少量纯界面结构文案在 `systemText` 无独立键（例如合适反馈后去操作的“继续”可复用 `UI.pause` 的“继续”、下一句用 `UI.nextDialogue`；面板关闭/返回/来源按钮等若需补充）：只允许非医学、非结论性的操作标签，集中登记在 `src/data/ui-extra.json` 并在契约测试中列出；不得新增或改写任何科普/功效/边界句。若无法从现有键复用，先向策划/Lead确认。
- 事实来源：错误选项的 `claimIds` 表示纠正依据，不是认同该说法；来源面板展示 `sources[].organization/title/url/checkedAt/reviewedSection` 与 `medicalClaims[].allowedCopy/limits`。外部链接 `target="_blank" rel="noopener noreferrer"`；离线或外部不可访问时显示 `UI.offlineSource` 类说明（本地知识正文始终可读），不谎报已打开。

## 6. 本地存档与恢复

- 存储：浏览器 `localStorage`（单键主档 + 同格式上一有效快照备份键，键名版本化）。不存姓名、照片、皮肤描述、位置、账号；每条保存带 `schemaVersion`、`contentVersion`、递增 `revision`。完整结构见 02。
- 保存时机：观察点、决策首次提交、每次有效操作、解释页完成（奖励原子写入）、收尾题首次提交、练习内有效操作；不保存拖拽中间态/动画中间态。频率控制为状态变化后同步写入小 JSON（<10KB），失败进入内存模式。
- 稳定恢复：`OBSERVE` 按已读集合；`DECIDE` 无临时选中；`DECISION_FEEDBACK` 用已记录的 choice 重绘对应反馈；`ACT` 恢复合法布局/方向/事件进度（S4 恢复当前已选但未推进的事件，不按真实时间自动推进）；`EXPLAIN` 恢复静态页且奖励仍未领/已领均可幂等；`SCENE_COMPLETE` 不落盘，按 `completedScenes` 去下一幕或收尾；`TRANSFER` 按 `index`、`firstChoices`；结束后的 `SUMMARY` 由 `lastSummary` 与已完成 run 恢复，首页可回结算。
- 写入前校验：schema 版本、contentVersion（当前 `1.1`）、枚举合法性、数组去重、ID 必须存在于内容、阶段与必填字段匹配。失败**不覆盖**已有有效主档：尝试备份；仍失败时只保留通过校验的 `settings`、`unlockedKnowledge`（可含最近有效 `lastSummary`），重置当前轮并显示 `UI.badSave`。`contentVersion` 不兼容同样保留设置与历史知识、重置 run，不恢复到不存在的节点。
- `localStorage` 不可用/写满/被禁用：捕获异常，本次会话以内存状态完整可玩，首次提示一次 `UI.storageUnavailable`，后续静默降级，不反复弹窗。R4“刷新后恢复”仅在可用存储环境承诺；不承诺跨设备/云同步。
- 重启/重玩（`UI.restart` 确认）：取消无变化；确认生成全新 run，清除本轮首选、完成幕、印章、当前轮知识，保留 `settings`、历史 `unlockedKnowledge`、`lastSummary`。默认新一天从开场 `INTRO` 进入；是否对已读开场提供跳过只影响入口，不改计数规则。确认前不得先清数据。
- 练习容器：保存返回位置快照、练习 `sceneId`、局部观察/选择/操作/事件进度；练习不发主线奖励、不改 `firstChoices`/`completedScenes`/印章/结算；刷新可恢复练习，退出回原位置与滚动/焦点。仅允许已完成章节或当前可玩章。
- 防重入：所有确认/下一句/继续按钮在一次事件处理中加锁（状态转换 token），禁用或忽略重复点击/触摸合成事件；奖励/完成/收尾提交幂等；浏览器页面恢复（`pageshow`/`visibilitychange`）只重绘不重复记账。

## 7. 音频系统方案

- **权威清单**：只消费 `audio.manifest.json`（由实际 `docs/audio` 清单校验生成）与 `presentation.audioIds` 的 8 个 ID；具体字段见 02。未交付前不写任何音频路径。缺文件/解码失败不阻塞游戏，保持静音可通关。
- **初始状态**：默认 `audioEnabled=false`（`settings.audioEnabledDefault`），首次发声前实际静音；开场/首页提供非阻塞声音提示（`UI.audio`：“开启声音 / 保持静音”），说明“也可以安静游玩，所有提示都有文字”。`保持静音`只关闭提示并继续游戏；`开启声音`视为用户手势，解锁并开始当前场景音乐。提示不影响任何流程推进，不重复打扰；之后可通过顶栏/暂停/设置切换。
- **实现**：Web Audio API（`AudioContext` + `GainNode`）优先；BGM 解码为 AudioBuffer 循环播放，SFX 缓冲并发播放；若某浏览器解码/上下文异常，降级为 `<audio>` 元素或完全静音，不弹阻塞错误。首次 `pointerdown`/`keydown` 触发 `resume()`；若 `play`/resume 被拒或失败，维持静音运行、不循环重试出错，在下一次用户手势允许时再试。
- **曲目映射**：`A_bgm_home` → 首页、开场、S1/S2/S5/S6、知识手册；`A_bgm_city` → S3/S4、结局与结算（结算沿用结局的都市曲；`content.json` 未给 `summary.musicId`，此规则固定实现并验收）；回到首页/新一天 → `A_bgm_home`。切歌短淡出/淡入（约 300—500ms，取清单 `crossfadeMs`，缺省 400ms），循环按清单 `loop`（BGM 必须可无缝循环，SFX 不循环）。
- **覆盖层**：暂停覆盖层可压低 BGM（约 50%，200ms）；知识手册使用 home 曲、关闭后恢复原场景曲；设置/来源保持当前曲；所有覆盖层不推进状态与计时。
- **后台暂停**：`visibilitychange` 到 `hidden` 时暂停/挂起 BGM（并停止新 SFX），游戏状态不推进；回到 `visible` 时仅当 `audioEnabled` 且此前已获手势许可才恢复，不自动重播未完成的音效；不依赖 `setInterval` 计时推进剧情。
- **音量**：默认音乐 0.4、音效 0.5（0—1，UI 可 0—100%）；设置持久化；`恢复默认`只重置音乐/音效音量与 `reducedMotion`（回到设备偏好），不重置进度，不擅自改变用户的总开关（是否把总开关也复位需 Lead/UX 最终确认，默认保持现状）。
- **音效映射**（保持短、柔、不盖音乐；同类密集点击 60ms 节流、最多 2 个并发，丢弃最旧）：`A_ui_tap` 按钮/卡片选中；`A_place` 有效放置或方向完成；`A_adjust` 错误选项/错放/需调整（中性柔和，绝无惩罚蜂鸣）；`A_stamp` 单幕完成/收卡（每幕只响一次，刷新恢复不重响）；`A_transition` 进入下一生活场景；`A_finish` 结局/结算（一次）。所有反馈同时有文字/图形，音效不是唯一提示。
- **静音与减少动态**：静音/无声状态可完整通关且不丢线索；`reducedMotion` 只影响界面动效，不改变曲目/音效选择。

## 8. 资源加载、缺失与错误恢复

- 构建已保证必需素材存在；运行时仍按网络/CDN 缓存失败处理单项错误：图片 `onerror`/解码失败显示 `UI.assetError` 卡片（“这张画面暂时没加载成功。/ 你仍可通过文字线索继续。资源问题可稍后重试。”）与“重新加载”按钮，重试同一路径或重建 `img` 并绕过失败缓存（仅内存重试）；观察点仍以文字列表完整可读可点，可用消息徽记替代不可用热点，主线不中断。资源恢复后正常渲染。
- 失败图片区域用中性的设计色底，不引用旧版图、不生成假图；替代文本与文字内容仍可读。
- 音频加载/播放失败按第 7 节静默降级，不产生死锁；设置仍可操作。
- 全局异常：渲染/状态转换抛错时保留可控恢复页（“重新加载”/回首页按钮，使用已有系统文案或纯操作性补充标签），不白屏；关键状态写入失败进入内存模式。
- 离线：无 Service Worker 计划；静态资源可被浏览器 HTTP 缓存，本地知识卡/来源 URL 文本不依赖网络；页面 `offline` 时在来源面板提示本地可读、原文需网络；外部站点不可达由浏览器处理，应用不声称已成功打开。
- 不加载任何外部字体/脚本/图片/音频；不 `iframe` 嵌入来源网页。

## 9. 无障碍与交互等价（实现验收点）

- 语义结构：`main` 标题、章节标题、按钮用 `<button>`、对话框/覆盖层用 `role="dialog" aria-modal="true"` 并含可访问名称；焦点陷阱与关闭后恢复；ESC/返回键关闭最上层，关闭来源子面板回到原知识卡。
- 焦点顺序：场景标题→线索按钮/列表→方案/操作≠确认；切幕聚焦新标题；选错后焦点到反馈提示，返回回到原选项；状态变化用礼貌的 `aria-live` 播报（成功/错误/已放入/已完成），同时显示可见文字。
- 键盘完整路径：Tab/Shift+Tab、Enter/空格选择与确认；分类/托盘支持“选卡→选目标”和“取回/撤回”；方向按钮可 Tab 选择；不要求拖拽、长按、快速双击或辨色；所有图标有文字标签/`aria-label`，完成状态使用勾/文/形而非仅颜色。
- 触摸与鼠标等价：事件去重（pointer/click/touch 合成不双触发），按钮有效区 ≥44px；无 hover-only 功能。
- 文本缩放：200%（根字号/浏览器缩放）下无横向溢出、无遮挡、可滚动，来源面板全屏滚动；用 CSS `rem`/自然换行，不写死内容高度。
- 减少动态：`prefers-reduced-motion: reduce` 或设置开启时取消位移/弹跳/连续粒子/长过渡，保留 150—250ms 内淡入或直接静态切换；不阻塞操作。
- 图片 `alt` 用新版清单真实文本；纯装饰图 `alt=""`；图解/印章有等价文字说明；“原理示意，非检测结果”始终可见。
- 自动化钩子：为关键控件提供稳定 `data-testid` / `data-*`（场景、阶段、卡片 ID、选项 ID、目标 ID、观察 ID、资源 ID、音轨状态），不改变可见文案；音轨状态通过 `window.__gameDebug` 只读只暴露非敏感运行态供测试，不在生产 UI 展示。

## 10. 风险与待确认（实现前）

1. **美术新旧切换**：v2 吉卜力手绘动画风清单已建立，但 9 项中目前仅 COVER 待审核交付，8 项与 18 个观察点坐标仍待制作；技术侧仅按最终 9 项清单与观察点/安全区消费，绝不使用归档旧图或按旧版路径/坐标猜文件。
2. **音频未交付**：清单缺失时构建门禁应拒绝产出成品包；等音频角色真实文件/试听记录后接 8 个 ID。
3. **缺失结构按钮文案**：按第 5 节集中在 `ui-extra.json` 白名单，由策划/Lead 核对；不得演变成新的医学科普文案来源。
4. **测试工具依赖**：Playwright 包未装，需在实现时固定；若 npm 受限则用 CDP 方案，并在报告写明实际工具与版本。
5. **硬件/平台**：Windows 无 iOS 真机；移动端音频自动播放、软键盘遮挡和 320px 真机手感仅能以 Chromium 仿真＋人工记录，需 Lead 决定是否追加真机验收。
