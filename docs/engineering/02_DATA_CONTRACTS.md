# 数据契约：内容、美术、音频与存档

日期：2026-12-27。本文定义开发实现时读取/校验的边界；所有示例字段都是**契约说明**，不是已存在的素材清单，也不能据此伪造路径或内容。实际值必须来自 Lead/对应角色交付的最终文件与清单。

## 1. 权威输入

| 输入 | 权威位置 | 开发规则 |
|---|---|---|
| 玩法/医学文案/状态规则 | `docs/design/content.json`（UTF-8，`schemaVersion=1`，`contentVersion="1.1"`，SHA-256 `c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f`，2026-12-27 交接值） | 构建时原样复制到 `dist/data/content.json`；不编辑源文件、不从旧示例另写精简关卡。哈希变化时重新跑内容契约测试并记录原因。 |
| 美术成品 | `public/assets/art/**` 与 v2 `docs/art/ASSET_LIST.md`（**仅 COVER 1/9 待审，其余 8 项待制作**） | 只消费由实际清单编译的 `src/data/art.manifest.json`；禁止使用 `docs/art/archive/v1-oldstyle/**`、旧封面、旧 5 张剧情图及旧路径；不猜文件名。 |
| 音频成品 | `public/assets/audio/**` 与 `docs/audio/**`（**尚未交付**） | 只消费由实际音频清单编译的 `src/data/audio.manifest.json`；稳定 ID 必须与 `content.json.presentation.audioIds` 完全一致；不伪造、不用程序合成替代、不填占位。 |
| 开发补充操作文案 | `src/data/ui-extra.json`（仅实现阶段产生，当前不存在） | 仅允许非医学、非结论性的纯操作标签；每项登记 key、text、使用位置与理由。禁止在这里写科普、功效、边界或来源结论。 |

> 当前注意（2026-12-27 16:46 核对）：`docs/art/ASSET_LIST.md` 已是 **v2 吉卜力手绘动画版**；旧版 6 张 PNG＋1 张旧 WebP 已移到 `docs/art/archive/v1-oldstyle/`，不进发布包。当前 9 项仅 COVER 已生成待审核（`public/assets/art/cover.webp` 941×1672，362612 字节，SHA-256 `ebbcc119ceb9dfd12b7b0217a1adf29df0ab7f561fbb3cff98bbd4d3b2d728a7`；原稿 `docs/art/masters/cover.png`），其余 8 项仍“待新版制作”；18 个观察点坐标与头像裁切区必须在新图产出后标定，禁止沿用旧版坐标。因此仍没有 9 项完整清单，不能按单个封面启动实现。`docs/audio/`、`public/assets/audio/` 当前不存在。

## 2. `content.json` 消费契约

### 2.1 顶层字段职责

| 字段 | 读取用途 | 关键约束 |
|---|---|---|
| `schemaVersion` / `contentVersion` / `locale` / `checkedAt` | 构建门禁与存档版本 | 必须 `1` / `"1.1"` / `"zh-CN"`；不兼容版本按坏档策略处理 run。 |
| `title`、`home` | 首页标题、副标题、开始/继续/手册/设置标签、声明、封面 ID、首页曲 ID | `home.artAssetId="COVER"`、`musicId="A_bgm_home"`；无有效存档不显示“继续”。 |
| `characters` | 角色名、年龄、成年标记、身份、头像 ID | 仅 `linche`/`shenzhixia` 有头像（P01/P02）；`narrator` 无头像；不得改变年龄/成年标记或添加医生身份。 |
| `opening` | COVER 背景、4 段对白、继续按钮文案 | 逐句推进；不计分。 |
| `tutorials` | 4 条触发提示（首个观察、第二不同观察、首个操作、首个解释） | 按 trigger 触发一次；不阻塞操作；不代替正文/反馈。 |
| `scenes[]` | 六幕顺序与所有剧情/观察/方案/操作/解释/奖励/承接 | 主线顺序固定为数组顺序 S1—S6；`appropriateChoiceId`/`appropriate` 与 `choices[].nextOnFeedback` 决定分支；不得自行重排选项或改答案。 |
| `transfer` | 三题迁移、引言、首答记录、纠正、重试/下一题标签 | 仅首答入统计；必须纠正后才进下一题；不引入新知识。 |
| `ending` | ENDING、都市曲、3 段共同结局、E4 按钮、`sharedAcrossAllResults` | 任何评语/首选记录都进入同一完整结局。 |
| `knowledgeCards[]` | 6 张卡标题/正文/边界/主张/来源/预习/返回标签 | 正文与边界同时展示；未解锁可预习但不发奖；来源按钮进来源面板。 |
| `medicalClaims[]`、`sources[]` | 15 条允许结论/限制与 13 个来源机构/标题/URL/核对信息 | 只按 ID 查表展示；不得改写成超范围结论；错误选项上的 claim 是“纠正依据”。 |
| `diagrams[]` | D01—D06 的确定性结构、节点、方向/时间、规则、标签与来源 | 代码按 kind 绘制 SVG/HTML；每张显示 `label`（“原理示意，非检测结果”）；不得表现即时/永久疗效或真实检测。 |
| `systemText` | 41 个 UI 键的正文、有序按钮、占位符、设置控件 ID | 占位符按 `placeholders` 替换；按钮按数组顺序与 `controls[].id` 接线；声音/设置控件不靠中文标签猜。 |
| `summary` | 结算标题/脚注、统计模板、评语区间、结果标签、建议重看映射、四按钮 ID | 所有统计按 `statDefinitions` 从本轮状态推导；评语用 `firstDecisions+transferCorrect`；不显示为外貌分。 |
| `interactionRules` / `progressRules` | 交互门槛、奖励时点、覆盖层、保存时机、练习/重玩/坏档策略 | 作为状态机常量的权威来源；不另设更宽松规则。 |
| `settings` / `presentation` / `medicalPolicy` | 默认静音/音量/减少动态、布局下限、9 个美术 ID、8 个音频 ID、医学展示边界 | `audioEnabledDefault=false`；`presentation.audioIds` 是音频清单的强制集合；最低宽度 320、最大舞台 480；正文/次级/触区下限按字段执行。 |
| `authoringNotes`、`approval` | 仅开发/验收查阅 | 不得整段渲染给玩家；`approval.runtimeTested=false` 提示未运行验收。 |

### 2.2 场景与动作读取规则

- 场景显示 `header`、`title`、`intro`、3 个 `observations`（label + text，不含 authoringNotes）、`question`、3 个 `choices`（按作者顺序）。观察点至少 2 个不同 ID 才允许进入 DECIDE（`minObservations`/`interactionRules.observeMinimum` 均以 2 校验，不一致则构建报错）。
- `choices[].nextOnFeedback` 决定反馈后去 `action` 还是 `decision`；`characterReply` 随反馈展示；`hintObservationId` 指向同幕观察点，在 `hintAfterWrongAttempts=2` 后展示 `UI.hint`（`{hint}` 用对应观察文本），并提供 `UI.assist`。辅助只选中 `appropriateChoiceId` 对应选项（仍由玩家点确认），绝不自动提交、不改写已记录的首选。
- 操作按 `action.kind` + `action.mode` 渲染：
  - `tray/order`：`completion.type="exactOrderedCards"`，按 `targetOrder`/`cardOrder` 校验；`unusedCards` 留架；错误文案取 `cards[].errorMessage`。
  - `tray/direction`：`fixedCards` 只读；`regions[].correctDirection` 与 `directions[]` 标签/符号校验；`completion.type="allDirectionsAndPlacement"` 要求方向对象与 `placements` 全匹配；界面箭头按 `regions[].hairDirection`/`symbol` 和 `diagrams[D02]` 绘制，不取原画毛流。
  - `sort` / `tray/keep`：`completion.type="allCardTargetsMatch"`；`placements` 全部匹配才可确认；`targets[].footnote` 与标签一起显示；`tray/keep` 的 `pause` 仅便签。
  - `timeline`：`events` 仅 E1/E2/E3；按 `eventOrder` 顺序；当前事件只有选择合适行动后才能点 `advanceLabel`；`afterComplete.departureTime/text` 在 E1 后展示；E2 后 `lastApplied="15:00"`；E3 后完成；`useRealClock=false`、`backgroundReminders=false` 全程遵守；错误行动显示反馈留在当前事件、可重选；已推进事件不可撤回（`allowUndo=false`）。
- 每幕可确认后才进入 `EXPLAIN`；`completionFeedback.text` 与 `boundaries` 必须可见；`diagramId` 绘制对应示意图；`reward {stampId,stampLabel,knowledgeId}` 仅在解释页“继续”时按 `sceneId` 幂等发放。`bridge=null`（S6）不生成承接对白，直接按 `nextStage` 进入收尾；`transfer.intro` 只展示一次（状态持久化）。
- 结算页读 `summary.buttons[]` 的 `review/practice/restart/home` 动作 ID；`summary.stats[].template` 填充四个值；`summary.footnote` 与 `UI.summaryLearningRecord` 始终可见。`sceneOutcomeLabels` 用于逐幕“首选合适/调整后完成”，不用红叉排行榜。

### 2.3 文本与 ID 规则

- 只渲染玩家可见字段（`text`、`feedback`、`characterReply.text`、`instruction`、`errorMessage`、`completionFeedback.text`、`body`、`boundary`、`label`、按钮字段、`afterComplete.text` 等）；`authoringNotes` 仅开发读取。
- 作用域：`S1.o1`/`S1.A` 是全局唯一内容 ID；操作卡 `gentle`/`moist`/`scrub` 等仅在其 action 内有效，跨幕不得合并；`E1—E3` 在 `scenes[S4].action.events` 与 `ending.dialogues` 中各自作用域，不能扁平映射。
- 所有文本按中文原样展示（可用 `textContent`/转义插值），不通过 `innerHTML` 注入内容；URL 仅来自 `sources[].url`，外链新窗口打开。
- `systemText` 缺独立键的纯操作标签按 1 节 `ui-extra.json` 管理，并在测试中做“无新增医学主张/无改写既有文案”审查。

## 3. 美术清单与运行时契约（`art.manifest.json`）

### 3.1 必需稳定 ID 与映射

| 稳定 ID | 用途 | 画面/画幅要求 | 观察点/热点 |
|---|---|---|---|
| `COVER` | 首页、开场 | 竖幅；新版吉卜力手绘动画风封面；成年双人 | 无观察点；需标题/操作安全区/`objectPosition` 取景提示（按实际清单） |
| `B01` | S1、S2 | 清晨住宅洗漱台约 3:2 | S1、S2 各 3 个观察点绑定（可热点或消息徽记） |
| `B02` | S3 | 社区共创空间约 3:2 | S3 3 个观察点绑定 |
| `B03` | S4 | 江岸遮阴准备区约 3:2 | S4 3 个观察点绑定 |
| `B01_evening` | S5 | 同空间傍晚洗漱台约 3:2 | S5 3 个观察点绑定 |
| `B04` | S6 | 夜间书桌约 3:2 | S6 3 个观察点绑定 |
| `ENDING` | 结局、结算 | 江岸成年双人合照约 3:2 | 无观察点；结算装饰取景 |
| `P01_avatar` | 林澈对白 | 中性胸像可方裁 | 无观察点 |
| `P02_avatar` | 沈知夏对白 | 中性胸像可方裁 | 无观察点 |

`content.json.presentation.artAssets[].productionReferenceName` 仅用于对照，**不能作为加载路径**；实际路径一律来自 `art.manifest.json`。S1/S2 共享 B01，S5 用独立 B01_evening。

### 3.2 清单结构（字段定义，值待填）

```json
{
  "schemaVersion": 1,
  "artRevision": "<新版美术清单修订号或日期>",
  "styleDecision": "ghibli-hand-drawn-anime",
  "sourceDocs": [{"path": "<实际 docs/art 清单>", "sha256": "<哈希>", "date": "<日期>"}],
  "approvedGoldenSample": "<Lead 确认的新版黄金样本实际路径或说明>",
  "oldArtExcluded": true,
  "assets": [{
    "id": "COVER", "path": "<相对站点根的 assets/art/... 真实路径>",
    "mime": "image/webp", "width": 0, "height": 0, "bytes": 0, "sha256": "<哈希>",
    "alt": "<真实替代文本>", "usedBy": ["home", "opening"],
    "generationRecord": "<来源/生成方式/原创记录>", "visualChecked": true,
    "adultConfirmed": true, "status": "ready"
  }],
  "sceneBindings": {
    "S1": {
      "artAssetId": "B01",
      "objectPosition": "<如 50% 50%>",
      "safeArea": {"x": 0, "y": 0, "w": 1, "h": 1},
      "cropNotes": "<窄屏裁切说明>",
      "hotspots": {
        "S1.o1": {"mode": "hotspot", "x": 0.2, "y": 0.4, "label": "镜边便签"},
        "S1.o2": {"mode": "badge", "label": "磨砂瓶"}
      }
    }
  }
}
```

- `assets[]` 必须恰好覆盖 9 个稳定 ID，`status` 仅允许 `ready`；每个 `path` 必须真实存在、非空、MIME/尺寸匹配、SHA 匹配；`alt` 非空；`visualChecked=true`、`adultConfirmed=true`。`generationRecord` 必填，且清单必须声明使用新版已确认的吉卜力手绘动画风格并将旧版全部归档/替换（`artRevision`、`approvedGoldenSample`、`oldArtExcluded=true` 与来源文档哈希共同作为构建门禁；禁止任何 `archive/v1-oldstyle` 路径）。
- 6 个剧情幕的 `sceneBindings[sceneId].artAssetId` 必须等于 `content.json` 对应场景的 `artAssetId`。每个观察点都必须有绑定：`mode:"hotspot"` 时 `x,y ∈ [0,1]`（源图归一化坐标）且 `label` 使用该观察点名称；`mode:"badge"` 时使用图边消息徽记并保留完整等价文字列表。坐标非法或缺失时**运行时安全降级为 badge 并记录警告**；交付验收要求美术清单已覆盖全部 18 个观察点（可热点或 badge）。
- 取景：场景按 `object-fit: cover` + 清单 `objectPosition` + 安全区展示；320×568 至桌面竖屏舞台均须包含安全区关键动作；头像方裁；封面竖幅。没有真实坐标前不猜 `object-position` 或热点位置。
- D01—D06 不列入美术图片清单；由 `diagrams` 数据驱动内联 SVG/HTML 生成，`label` 固定显示。

### 3.3 校验与降级

- 构建门禁：缺任一 ID、文件缺失/空、尺寸/哈希不符、旧版路径、占位图或 `status!=="ready"` → **构建失败**。浏览器加载测试另行验证 WebP 解码。
- 运行时：单张图请求/解码失败显示 `UI.assetError` + “重新加载”；保留 `alt`/文字线索与 badge 入口，主线可继续；不加载备用假图；重试成功后恢复画面。无清单时（开发前）不启动实现。

## 4. 音频清单与运行时契约（`audio.manifest.json`）

### 4.1 必需音频 ID（8 项，与 `presentation.audioIds` 双向一致）

| ID | 类型 | 内容/用途 | 播放规则 |
|---|---|---|---|
| `A_bgm_home` | BGM | 原创循环：精致、温暖、清透的护肤科技实验室；轻电子＋适量中国乐器意境，无日式文化标记 | 首页、开场、S1/S2/S5/S6、知识手册；循环；切歌淡入淡出 |
| `A_bgm_city` | BGM | 原创循环：轻快都市、温和行动感，同音量基准、无热血对抗/日式动画配乐符号 | S3/S4、结局与结算；循环；与 home 交叉淡化 |
| `A_ui_tap` | SFX | 按钮/卡片选中 | 轻短，60ms 节流、最多 2 并发 |
| `A_place` | SFX | 有效放置/方向完成 | 轻巧，配同屏文字 |
| `A_adjust` | SFX | 需调整方案/错放/错误方案 | 中性柔和，无惩罚蜂鸣；配具体文字 |
| `A_stamp` | SFX | 完成幕/收卡 | 每幕仅一次；重绘/恢复不重响 |
| `A_transition` | SFX | 进入下一生活场景 | 柔和，不盖主音乐 |
| `A_finish` | SFX | 结局/结算 | 克制完成感，一次 |

内容要求：背景音乐约 60—90 秒为建议，允许按生成工具能力调整；实际时长、循环衔接、响度、编码以音频角色实测交接为准；必须有原创生成/许可记录，不复现或拼接既有歌曲/动漫/受保护片段；默认使用 Sound 生成（音频角色职责，开发不生成、不替代）。

### 4.2 清单结构（字段定义，值待填）

```json
{
  "schemaVersion": 1,
  "audioRevision": "<实际清单修订号或日期>",
  "sourceDocs": [{"path": "<实际 docs/audio 清单>", "sha256": "<哈希>", "date": "<日期>"}],
  "assets": [{
    "id": "A_bgm_home", "kind": "bgm", "path": "<相对站点根的 assets/audio/... 真实路径>",
    "mime": "audio/...", "codec": "<编码>", "bytes": 0, "sha256": "<哈希>",
    "durationSec": 0, "loop": true,
    "fadeInMs": 300, "fadeOutMs": 400, "crossfadeMs": 400,
    "baseGain": 1.0, "integratedLufs": null, "peakDb": null,
    "promptDoc": "<docs/audio 提示词记录>", "generationTool": "Sound",
    "originalDeclaration": "<原创/不复制既有作品说明>",
    "listenedAt": "<试听日期>", "listenedBy": "<试听角色>", "listeningNotes": "<循环/衔接/听感记录>",
    "loopSeamChecked": true, "status": "ready"
  }]
}
```

- `assets[]` 的 ID 集合必须等于 `presentation.audioIds`，且含 2 个 `kind:"bgm"`（`loop:true`）与 6 个 `kind:"sfx"`（`loop:false`）；`path` 必须真实存在、可解码、时长/字节/哈希匹配；`generationTool`/`originalDeclaration`/`listenedAt`/`listeningNotes` 必填，BGM 还需 `loopSeamChecked=true`；`status:"ready"`。缺任一文件、无实际试听记录或清单含占位路径 → 构建失败。若音频生成工具受阻且无有效产物，由 Lead 决定暂停交付，不许开发写程序合成配乐或假文件顶上。
- 增益计算：最终输出 = `clamp(userVolume,0,1) × (asset.baseGain ?? 1) × 淡入淡出/压低包络`；若清单给出 `integratedLufs`/`peakDb`，只用于校准 `baseGain`，不替代试听。默认用户设置音乐 0.4、音效 0.5。
- 播放状态（测试可读）：`audioEnabled`、`unlocked`、`bgmId`、`bgmPlaying`、`muted`、`lastSfxId`、`lastError`；不得暴露任何敏感信息。自动播放受限、音频解码/请求失败、`localStorage` 不可用都不得阻塞文字流程。

## 5. 存档契约（localStorage）

### 5.1 主档结构

```json
{
  "schemaVersion": 1,
  "contentVersion": "1.1",
  "revision": 42,
  "savedAt": "2026-12-27T08:00:00.000Z",
  "settings": {
    "audioEnabled": false,
    "musicVolume": 0.4,
    "sfxVolume": 0.5,
    "reducedMotion": null
  },
  "unlockedKnowledge": [],
  "lastSummary": null,
  "run": {
    "id": "<本地生成 UUID>",
    "startedAt": "2026-12-27T08:00:00.000Z",
    "sceneId": "S1",
    "phase": "OBSERVE",
    "intro": {"dialogueIndex": 0},
    "observed": {"S1": ["S1.o1"]},
    "firstChoices": {},
    "latestChoices": {},
    "completedScenes": [],
    "actionProgress": {},
    "transferIntroSeen": false,
    "transfer": {"index": 0, "firstChoices": {}, "latestChoices": {}, "completed": []},
    "ending": null
  },
  "practice": null
}
```

- 字段说明：`reducedMotion` 为 `null` 表示跟随系统 `prefers-reduced-motion`，`true/false` 为用户显式覆盖；`run.phase` 持久化只允许 `INTRO`、`OBSERVE`、`DECIDE`、`DECISION_FEEDBACK`、`ACT`、`EXPLAIN`、`TRANSFER`、`ENDING`、`SUMMARY`（`HOME`/`SCENE_COMPLETE` 不入档，由入口/`completedScenes` 推导）。
- `observed` 按场景存已读观察点 ID 数组（无重复、必须存在）；`firstChoices` 存场景 ID→选项 ID（只写一次，合法且合适/不合适皆可）；`latestChoices` 存最近一次提交（可被覆盖）。`completedScenes` 为无重复场景 ID 数组（顺序不要求）；印章与当前轮知识由它推导，**不单独存可写计数**；`actionProgress[sceneId]` 只存当前幕的合法操作进度：
  - tray/order 或 sort/keep：`placements`（卡 ID→目标 ID，只保留已正确放置的卡或恢复后重新校验的合法布局，有效放置后才保存）；
  - tray/direction：`directions`（regionId→方向 ID，仅有效方向）与 `placements`；
  - timeline：`currentEvent`（0—3 或事件 ID）、`eventSelections`（已选行动，未推进）、`advancedEvents`（已推进事件，顺序前缀 E1…）、`lastApplied`（"14:00"/"15:00"/"17:00" 或 null）、`departureShown`；不保存任何真实时间戳用于推进；
  - 其余子模式字段必须被拒绝为无效，防止旧数据跨模式污染。
- `transfer`：`index` 0—3；`firstChoices` 仅 F1—F3、只写一次；`latestChoices` 可覆盖；`completed` 为已纠正/完成的题 ID 前缀或集合；`transferIntroSeen` 控制引言只出现一次。`ending` 保存对白索引（如 `{"dialogueIndex":1}`）或 null；结局完成后 `run.phase="SUMMARY"`，同时写 `lastSummary`（快照：`runId`、`stats {stamps,knowledge,firstDecisions,transferCorrect}`、`total`、`assessmentId`、`correctedScenes`、`reviewKnowledgeIds`、`completedAt`）。`lastSummary` 只用于结算展示/重玩后的最近结算，不参与当前轮统计。
- **不存**：姓名、照片/皮肤信息、位置、账号、拖动中间态、动画状态、真实时间推进依据。`practice` 结构：

```json
{
  "returnTo": {"sceneId": "S4", "phase": "ACT", "observed": {}, "actionProgress": {}, "transfer": null},
  "sceneId": "S2", "phase": "ACT", "observed": [], "latestChoice": null,
  "actionProgress": {}, "introSeen": true
}
```

  练习只允许已完成章节或当前可玩章；`returnTo` 为主线的只读位置/操作快照；练习保存/恢复不改写主 `run` 的任何字段，退出原样恢复。练习中刷新恢复到练习节点；正式完成/退出通过 `UI.practiceDone` 返回。

### 5.2 写入、校验与坏档

- 写入流程：内存生成候选对象 → 结构/枚举/引用校验 → 写主键（`try/catch`）→ 成功后把上一份有效主档写入备份键。任何校验失败不得覆盖主档。可用 `storage` 事件/写入回读核对但不阻塞操作。
- 读取流程：解析主键 → 校验 `schemaVersion`、`contentVersion`、全部字段 → 有效则恢复；失败读取备份。备份也失败/无备份时：分别解析可验证的 `settings`、`unlockedKnowledge`（及最近有效 `lastSummary`），修正为合法子集，重置 `run=null`/`practice=null`，展示一次 `UI.badSave`；不白屏。`contentVersion` 与当前不兼容：保留设置/历史知识，重置当前轮；不迁移到不存在的 sceneId。
- `localStorage` 禁用/抛 `QuotaExceededError`/安全异常：切换 `memoryOnly=true`，首次展示 `UI.storageUnavailable`，继续内存会话完整通关；后续保存静默跳过；不循环弹窗、不崩溃。
- 幂等：观察去重、选项首答只写一次、奖励按 `sceneId` 去重（`completedScenes` 含该幕即不发）、收尾题同理；双击/触摸合成/页面恢复不得重复发奖或跳幕；练习奖励不进入主 run。

## 6. 断言与实现同步

实现阶段必须把本文契约落成 Node 断言（无浏览器依赖）＋浏览器 E2E：内容结构/答案映射/文案占位符、美术 9 ID 与 18 观察点绑定、音频 8 ID 与文件/清单记录、存档合法/坏档/版本不符/存储禁用、首答锁定与评语阈值、练习隔离、重玩保留/清理。任何 `contentVersion` 或素材清单变更先更新契约测试再开发；不得通过改契约放宽医学边界来让测试变绿。
