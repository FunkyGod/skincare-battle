# 音频接入位说明（当前：音乐/音效暂未接入）

日期：2026-12-27。**用户明确决定先跳过音乐。当前 2 首 BGM 与 6 个音效均不存在，未伪造、未用静音/空文件占位、未用程序合成替代；不宣称音频完成。** 本文只记录已保留的稳定 ID 与未来接入步骤，供后续有真实 Sound 原创音频产物时使用。

## 1. 已保留的稳定 ID（与 `content.json.presentation.audioIds` 一致）

| ID | 类型 | 用途 | 播放规则（已实现） |
|---|---|---|---|
| `A_bgm_home` | BGM | 首页、开场、S1/S2/S5/S6、知识手册 | 循环；切歌淡入淡出（默认 400ms，可由清单 `crossfadeMs` 覆盖） |
| `A_bgm_city` | BGM | S3、S4、收尾、结局、结算 | 循环；与 home 交叉淡化 |
| `A_ui_tap` | SFX | 按钮/卡片选中 | 60ms 节流、最多 2 并发 |
| `A_place` | SFX | 有效放置/方向完成/合适事件行动 | 轻巧，配同屏文字 |
| `A_adjust` | SFX | 错误选项/错放/需调整 | 中性柔和，无惩罚蜂鸣 |
| `A_stamp` | SFX | 完成幕/收卡 | 每幕一次；刷新恢复不重响 |
| `A_transition` | SFX | 进入下一场景/练习切换 | 柔和，不盖主音乐 |
| `A_finish` | SFX | 结局结算 | 一次 |

## 2. 当前清单状态（`src/data/audio.manifest.json`）

- `skippedByUser: true`、`assetsAvailable: false`、`audioRevision: "skipped-by-user-2026-12-27"`。
- 8 项均为 `status: "pending"`、`path: null`、`durationSec: null`；`build-info.json` 记录 `audioStatus: "pending-user-skipped"`、`audioAvailableCount: 0`。
- 运行时 `AudioManager.init()` 检测到 skipped/无 ready 项时：不发起任何音频请求、不创建解码失败循环；`unlocked` 仍会在首次手势置位，`enabled`/音量设置仍持久化；`getAudio()` 返回 `assetsAvailable=false`、`bgmPlaying=false`、`bgmId=null`、`lastPlayedSfx=null`、`status="pending"`，界面不显示“播放中”。
- 界面说明：首页状态行、开场一次非阻塞提示、游戏内状态条、顶栏“无声”、暂停说明、设置页说明（均有自动化证据，见 `test-evidence/2026-12-27/e2e-report.json` R7-audio）。

## 3. 未来接入真实音频的步骤（本次未执行）

1. 由音频角色按既定规则（默认 Sound 工具原创生成，保存真实文件、提示/生成/原创记录、试听记录、循环衔接与响度）交付 `docs/audio/` 清单与 `public/assets/audio/` 真实文件；不得用既有歌曲/动漫旋律或程序合成冒充。
2. 更新 `src/data/audio.manifest.json`：
   - 删除/改写 `skippedByUser` 为 `false`、`assetsAvailable: true`；
   - `assets[]` 每项填 `status:"ready"`、`path:"assets/audio/<真实文件>"`、`mime`、`codec`、`bytes`、`sha256`、`durationSec`、`loop`（BGM true/SFX false）、`crossfadeMs`、可选 `baseGain`、`promptDoc`、`generationTool:"Sound"`、`originalDeclaration`、`listenedAt`、`listenedBy`、`listeningNotes`、BGM 必须 `loopSeamChecked:true`。
3. 放在 `public/assets/audio/` 的真实文件（不放进 `src/` 或 `dist/` 手工拷贝；构建复制清单引用项）。
4. 运行 `node scripts/validate.mjs`：`validate` 会按真实音频分支校验 8 个 ID、文件存在/哈希/时长/试听与原创记录；失败会阻止构建。
5. `node scripts/build.mjs`：产物 `dist/assets/audio/` 与 `build-info.json.audioStatus="ready"` 生成；音频管理器会自动加载/解码 buffers，首次手势后按 `enabled` 播放、切歌、后台暂停与 SFX 生效；界面状态卡将从“音乐与音效暂未接入”切换为“音频已接入”。
6. 按 `docs/engineering/03_TEST_PLAN_R1_R8.md` R8 执行全段试听、循环接缝、后台暂停、静音、切歌与真实浏览器自动播放测试，并补充证据；在此之前不得宣称音频完成。

## 4. 不变量

- 音频缺失/解码失败/自动播放被拒不得阻塞文字流程或死锁；静音/无声必须可完整通关（当前即处于该模式并已验证）。
- 设置里的音乐/音效音量、总开关、首次手势解锁、后台暂停、曲目切换逻辑与 8 个稳定 ID 不得删除；未来接入不改变主状态机/存档 schema 的必要字段。
- 当前仓库无 `docs/audio/`、无 `public/assets/audio/`、无任何 `.mp3/.ogg/.wav/.m4a` 音频文件；不得把 pending 清单当完成音频。
