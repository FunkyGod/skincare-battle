> **实施阶段更新（2026-12-27）**：本目录是开发前的技术与测试方案，现已按 Lead 接力完成实现与真实浏览器测试。实际交付入口、验证结果与已知限制以 [`docs/delivery/DELIVERY.md`](../delivery/DELIVERY.md) 为准。
> - 美术已由 v2 吉卜力手绘动画版 9/9 交付并接入（见 `docs/art/ASSET_LIST.md` 与 `src/data/art.manifest.json`）。
> - 用户明确决定**先跳过音乐**：2 BGM + 6 音效未接入、未伪造、未程序合成；`audio.manifest.json` 为 `skippedByUser=true` 的 pending 接入位，运行时安静降级为无声并在界面明确提示。前期“缺音频即构建失败”的默认门禁按此决定覆盖（`validate/build` 对 pending 状态放行并记录，ready 状态仍按真实文件/试听记录严格校验）。
> - 测试实际使用 `playwright-core 1.66.1` + 本机 Chrome 159 headless；R1—R8 相关 17 个场景全部通过，证据在 `docs/delivery/test-evidence/2026-12-27/`。

# 《护肤大作战》工程与测试准备

日期：2026-12-27。下文保留开发前的技术与验收方案记录；实施已完成，当前实际状态、入口与验证结果以 [`docs/delivery/DELIVERY.md`](../delivery/DELIVERY.md) 为准。

## 文档索引

| 文档 | 内容 |
|---|---|
| [01_TECHNICAL_PLAN.md](01_TECHNICAL_PLAN.md) | 技术选型、状态机、存档、音频播放、无障碍、资源故障与安全边界 |
| [02_DATA_CONTRACTS.md](02_DATA_CONTRACTS.md) | 消费 `docs/design/content.json`、真实美术/音频清单、运行时存档的数据契约 |
| [03_TEST_PLAN_R1_R8.md](03_TEST_PLAN_R1_R8.md) | R1—R8 完整流程测试路线、断言、证据与验收门槛 |
| [04_BUILD_AND_DELIVERY.md](04_BUILD_AND_DELIVERY.md) | 静态构建、本地运行/交付方式、构建校验与接力清单 |

## 方案撰写时核对的事实（历史记录，实施后状态见交付记录）

- 工作目录 `D:\Code\game_protect_skin_man`，不是 Git 仓库；无 `package.json`、无 `node_modules`、无游戏源码、无构建脚本。
- 环境：Node `v22.13.0`、npm `11.0.0`、Python `3.13.1`、Git `2.45.2`；已安装 Chrome 与 Edge；`%LOCALAPPDATA%\ms-playwright` 已有 `chromium-1255` 浏览器二进制，但全局 npm 包中没有 `playwright`，Python 未装 `playwright`。浏览器自动化工具仍需在实现阶段固定方案（见 01/03）。
- 策划：`docs/design/content.json` 存在（`schemaVersion=1`、`contentVersion="1.1"`、UTF-8，交接记录 SHA-256 `c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f`）；`01`—`05` 与 `CONTENT_HANDOFF.md` 存在。
- 美术（检查期间 16:46 已更新）：`docs/art/` 已切换为 **v2 吉卜力手绘动画版**，旧版全部归档到 `docs/art/archive/v1-oldstyle/`（不进发布包）。当前 9 项中**仅交付 COVER 1 项待审核**：`public/assets/art/cover.webp`（941×1672，362612 字节，SHA-256 `ebbcc119ceb9dfd12b7b0217a1adf29df0ab7f561fbb3cff98bbd4d3b2d728a7`）与 `docs/art/masters/cover.png`（SHA-256 `283c26051679e9911cdcc1e52897ef9f5c78b14437a6269dd3c6f6f9b9b87cc7`）；B01、B02、B03、B01_evening、B04、ENDING、P01_avatar、P02_avatar **仍待制作**，6 幕 18 个观察点坐标与头像裁切区待新图产出后标定。`docs/art/ASSET_LIST.md` 明示未交付项暂不加载、禁止沿用旧版坐标。**没有可消费的 9 项完整清单**，因此不把该封面之外任何路径或旧版素材写进实现。
- 音频：`docs/audio/` 与 `public/assets/audio/` 均不存在，尚无音频清单、音乐或音效文件。本次角色不生成音频、不改动任何音频相关工作；若其他角色随后落盘，不删除、不覆盖，只按实际清单消费。
- 当前没有 `docs/engineering` 之外的文件被本角色修改。`docs/engineering` 中的示例路径/字段均为契约说明，不代表素材已存在。

## 接力门槛（缺一不可再开发）

1. Lead 明确通知开发进入实现阶段。
2. 新版美术交付完成：Lead 确认 v2 吉卜力手绘封面黄金样本；实际 `ASSET_LIST`/文件清单给出全部 9 个稳定 ID（COVER、B01、B02、B03、B01_evening、B04、ENDING、P01_avatar、P02_avatar）的真实路径、尺寸、替代文本、观察点坐标/安全区、生成记录与视觉检查结论；`public/assets/art/` 中文件可解码。目前仅 COVER 1/9 待审，8 项仍待制作；不得接入归档旧版素材或套用旧版坐标。
3. 音频交付完成：2 首原创循环背景音乐＋6 个原创短音效真实文件、实际路径、时长、循环衔接、响度/增益建议、试听记录与原创记录（稳定 ID 以 `content.json.presentation.audioIds` 的 8 项为准）。
4. `content.json` 冻结或明确版本更新；若有新增/修改，契约断言与来源文案由策划/Lead 确认后同步。

## 方案撰写时的阻塞与未验证项（历史记录）

- **美术阻塞**：v2 仅交付 1/9（COVER 待审核），其余 8 项与 18 个热点坐标未交付，无法做完整流程、取景与资源校验；目前只完成接口和校验方案。
- **音频阻塞**：没有音频文件与清单，无法安排真实曲目切换、循环和试听验证；本文档只定义播放/降级契约。
- **工具未安装**：Playwright 包与项目构建工具尚未安装、未做依赖可用性验证；方案默认零运行时依赖，测试工具在开发启动时固定并记录版本。
- **平台限制**：本机是 Windows，无 Safari/iOS 真机；移动端触摸与音频自动播放限制只能以 Chromium 移动仿真＋已知浏览器规范先验收，iOS 真机需 Lead 若要求时另行安排。外部来源站点可达性未在开发前重新验证，来源页仍按本地内容＋外部链接设计。
- 按 Lead 要求，上述阻塞不通过写程序合成、占位图或猜测文件名绕过；等待素材与接力。
