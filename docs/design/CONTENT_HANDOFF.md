# 完整内容数据交接与实际静态校验

日期：2026-12-27。交接依据：此前首版设计报告`e0f8k96rgctti8fl6jnlehki`及`docs/LEAD_REVIEW.md`。本次继续现有交付，仅补齐开发读取说明、素材方案一致性和静态校验，没有重做研究、另建数据版本、实现游戏或对外发布。

## 开发读取入口

读取`docs/design/content.json`，UTF-8 JSON，`schemaVersion=1`、`contentVersion="1.1"`、`locale="zh-CN"`。这是完整内容，不是引擎；不依赖外部网页来获得剧情、解释或知识正文。`01`—`05`保留可阅读的玩法、剧本和审核说明，不能从旧示例另造一套精简关卡覆盖此文件。

| 顶层字段 | 开发用途 |
|---|---|
| home / opening / tutorials | 首页文案、4段开场、4条教学触发提示 |
| characters | 林澈29岁、沈知夏31岁及旁白；两位人物明确成年；沈知夏不是医生 |
| scenes | S1—S6顺序、标题/时间、3个观察点、3主选项与专属反馈/角色回应、完整操作、完成解释、印章/卡、承接与下一幕 |
| transfer / ending | 三题收尾与全部6选项反馈、共同结局3段对白和E4按钮 |
| knowledgeCards | 6卡的完整正文、独立边界、主张和来源引用；边界必须与正文一起展示 |
| medicalClaims / sources | 15条允许结论与不可推断边界、13个机构页面标题/URL/核对段落；来源页按引用索引展示 |
| diagrams | D01—D06的确定性矢量UI结构、节点、方向、主张、禁用演示与示意标签 |
| summary | 四项显示统计、五项推导定义、0—9内部评语选择阈值、建议重看映射与返回按钮 |
| systemText | 41个系统文案键、按钮/正文/设置控件；包含全部原剧本29个UI键及12个通用操作标签 |
| interactionRules / progressRules | 观察门槛、首选记录、错误纠正、去重领奖、覆盖层、继续/练习隔离/重玩与损坏恢复规则 |
| settings / presentation / medicalPolicy | 声音初始静音与用户手势、320px可用性、美术稳定ID、8个音频ID、图解制作责任与全局医学边界 |

`authoringNotes`保存与原剧本一致的完整制作说明供开发查阅，不能直接作为玩家文案整段展示。实际可显示内容在`text`、`feedback`、`characterReply.text`、`instruction`、`errorMessage`、`completionFeedback.text`、`body`、`boundary`、`label`和各按钮字段。`systemText`中的`placeholders`列出须按当前状态替换的参数，例如`seen`、`hint`；不要把花括号原样留在成品上。

ID作用域：S1.o1、S1.A等为完整内容ID；操作卡的gentle、moist等ID限于当前action，不能跨幕作为同一对象合并。时间线的E1—E3限于S4.action.events，结局对白E1—E3限于ending.dialogues；它们保留剧本原ID而作用域不同。不要使用扁平全局ID映射覆盖对象。

`claimIds`与`sourceIds`均已解析到本文件中的定义。错误选项和待分类误区卡上的引用表示“纠正这句话的依据”，不是机构认可该错误说法。允许的医学结论以`medicalClaims.allowedCopy`和`limits`为准。场景汇总主张包括观察、选择、完成解释及嵌套操作卡；来源汇总由这些主张推导。

## 动作完成条件

| 幕 | 完成规则 | 确认限制 |
|---|---|---|
| S1 | exactOrderedCards：step1/2/3分别放gentle/dry/moist；scrub留卡架 | 顺序全对才允许确认；错序/磨砂分别有提示 |
| S2 | allDirectionsAndPlacement：regionA=down，regionB=right，rinse→finish | 两个方向与冲洗卡齐备；前两张准备卡为固定步骤，不需要玩家重复作答 |
| S3 | allCardTargetsMatch：gentle/label→reference，forever/force→unreliable | 4卡全对；标签参考栏保留“不是个体保证”的脚注 |
| S4 | allEventsAppropriateAndAdvanced：E1、E2、E3逐一选合适并显式推进 | 不读取真实时间；错误留在当前事件可重选，已推进事件不做卡片撤回 |
| S5 | allCardTargetsMatch：gentle/moist/pause→keep；scrub/acid→defer | 5卡全对；pause是计划便签，不是涂抹用品 |
| S6 | allCardTargetsMatch：gentle/rest→actions；erase/cure→noGuarantee | 4卡全对；不把保证书当功效或诊断 |

每幕均含操作标题、说明、卡片/事件文本、错误提示、完成规则、确认文字和边界。`confirmationDisabledUntilComplete=true`，操作不计首选成绩、无扣分。拖放必须有点选和键盘等价操作。S4事件只有3个：14:00准备、15:00出汗、17:00仍户外；14:15是第一事件后的出发说明。15:00完成后最近一次补涂时间设为15:00，17:00约为两小时后；不用真实定时器。

S6没有额外承接对白，`bridge=null`表示剧本本来没有这一段，不是待填写占位。完成S6后只展示一次`transfer.intro`，避免重复同一段向导开场。其余5幕承接均保留原对白。

## 数值、文案和界面接线

首选提交只记一次；纠错后能完整通关但不改写该次首选。stamps与knowledge统计当前轮已完成关卡的去重奖励；历史知识解锁只用于手册，不混入本轮计数。练习不能改主线首选或领奖，整轮重玩需确认且保留设置、历史知识和最近结算。

评语按firstDecisions与transferCorrect之和选择：0—4“把误区变成了经验”，5—7“会观察，也会调整”，8—9“思路清楚，继续保持”。内部相加仅用于选择评语，不显示成肤况或外貌分数。全部结果解锁同一完整结局。各错题到知识卡的回看映射已给出。

systemText中buttons是有序按钮文案。开发须按所在界面接线：UI.pause依次继续/手册/设置/首页；UI.restart依次确认新轮/取消；UI.practiceDone返回练习前位置；UI.audio开启/保持静音；UI.assetError重新加载对应失败资源；UI.settings的恢复默认仅恢复声音与显示设置。声音控件用controls.id接线，不靠中文标签猜用途。summary.buttons已经提供review/practice/restart/home动作ID。

## 已统一的视听生产方案

05素材要求已与`docs/art/PRODUCTION_HANDOFF.md`一致：现有封面＋六幅人物融合场景/结局＋两张中性对话头像，共9项；S1/S2共享B01，S5使用B01_evening；场景约3:2、封面竖幅。不叠加全身人物，不再要求每人4个透明表情。D01—D06由开发按固定规则画矢量UI，均标“原理示意，非检测结果”。

`presentation.artAssets`中的productionReferenceName仅是已派生产对照名；缺少该字段的头像由美术实际清单绑定。最终加载路径、替代文本、尺寸与观察点坐标必须从实际ASSET_LIST交接，不猜文件名，不把生产计划当已存在文件。图中不适合锚定的观察点用消息徽记，同时保留等价文字列表。音乐仍为两首原创背景音乐、六个轻柔音效，路径与实际试听交付由音频清单提供。

## 本次实际执行的静态校验

对落盘文件重新读取并执行372项断言，全部通过。核对结果：

- JSON可按UTF-8解析；6幕、每幕3观察/3选择，即18观察、18主选项；3收尾题、6收尾选项、6知识卡、15主张、13来源、4开场段、3结局对白、4教学提示齐备。
- 主线正确选项B/A/C/B/C/A，收尾B/A/B；每题恰有一个合适选项，反馈与角色回应完整。
- 原剧本273个引号内文案片段全部可在JSON内容中找到；全部原UI键及原制作说明保留，未发现Unicode替换字符。
- 15条主张的允许结论、限制、使用位置及来源ID与04逐项相同；13条来源URL与核对位置相同；6张知识卡正文/边界与02逐字相同；所有claimIds/sourceIds均有定义。
- 六幕操作卡、目标、排序、固定方向、错误提示和确认门槛通过结构检查；时间线三个事件、14:15出发与15:00补涂重设检查通过；S5操作卡C03引用已纳入场景汇总。
- 0—9全部整数的评语区间恰好命中一个阈值，无断档/重叠；练习隔离、当前轮统计、重玩确认及医学边界字段齐全。
- 9个美术引用、6个开发矢量图解、2音乐＋6音效数量正确；图解示意标签与确定性毛流方向齐全；作用域内ID无重复。
- S6重复承接已移除，收尾开场只渲染一次。没有另建简化版或第二份关卡数据。

本次校验的content.json实际文件大小：102926字节（本机换行）。SHA-256：`c8228e70be91bb56e2105be1014abfb50333e96bc8ec7a7d29551e04787ec55f`。换行或格式化变更会改变字节与摘要，不代表内容必然变化。

以上是内容与规格静态检查，不是游戏构建、运行、浏览器、图片质量或音乐试听通过。游戏代码由开发后续实现；成品仍须执行05中的R1—R8，并由Lead亲自验收完整结局和纠错分支。
