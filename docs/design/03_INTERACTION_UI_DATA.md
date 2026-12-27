# 交互、手机UI与数据交接

## 可实际实现的三种操作

所有操作均是卡片和按钮，不读取摄像头、真实时间、运动、触控压力或玩家肤质。支持触摸、鼠标和键盘。拖放只是一种快捷方式，完整路径始终可以点卡片再点目标完成。

### 托盘：TRAY

子模式 ORDER（S1）：3个编号槽与4张卡；有效卡只能放在对应顺序；不合适或顺序错误的卡回原处并显示剧本文字。玩家可点已放卡取回。错误不造成角色受伤，不增加任何人体数值。3个正确槽全部占用后才激活确认。

子模式 DIRECTION（S2）：2个已完成的准备步骤；局部A毛流向下、局部B向右；每个局部4个明确方向按钮，答对后保留方向标记；答错可重选。再放入“每刮一下，冲洗刀头”卡。两个方向和最后一步完成才激活确认。示意不暗示所有人都向下刮。

子模式 KEEP（S5）：5张卡、左右两处容器，3张进入“今晚安排”，2张进入“今晚暂缓”。正确位置才保留；错位卡回卡架。三种托盘都使用同一选中、放置、取回状态。S5的“暂缓额外去角质”是计划便签，不是一瓶可涂抹的产品。

### 分类板：SORT

用于S3、S6，每幕4张卡、2栏。选卡后点击目标栏；错误立即给具体提示并回卡架，正确后卡进入栏内。4张卡全部有效才确认。提供“撤回这张卡”；卡已完成的状态以文字和图形表达，不能只靠颜色。未分类张数始终可见。窄屏两栏改为上下两个容器，每个容器都有文字标题。

### 时间线：TIMELINE

仅S4。显示14:00准备、15:00出汗、17:00仍在户外三个节点。当前节点两张行动卡；选合适行动后，出现“推进行程”。错误行动给反馈后留在当前节点。一次点击只完成一个节点，后续节点不能提前点。14:15是第1节点完成后的出发说明，不是第4道题。15:00完成会把题目中的上次涂抹时间记为15:00，因此17:00约为2小时后。暂停或关闭网页不会推进题目时间，也不会发真实提醒。

## 交互状态机与写入边界

`HOME → INTRO → OBSERVE → DECIDE → DECISION_FEEDBACK → (DECIDE 或 ACT) → EXPLAIN → SCENE_COMPLETE → 下一幕 → TRANSFER → ENDING → SUMMARY`

| 状态 | 可以做什么 | 转移条件/数据变化 |
|---|---|---|
| HOME | 开始/继续，开知识与设置 | 无存档进INTRO；有效存档恢复稳定状态 |
| INTRO | 逐段对话、打开第一任务 | 开场完进入S1 OBSERVE；按下一句不计分 |
| OBSERVE | 读3点，可重复读 | 至少2个不同点才允许DECIDE；线索按钮计数去重 |
| DECIDE | 点选方案，再确认 | 未选确认禁用；确认后锁定本轮该幕首选（若尚无）；记录choice ID |
| DECISION_FEEDBACK | 读选项专属反馈 | 合适→ACT；不合适→DECIDE；回看来源不产生推进 |
| ACT | 操作，撤回，暂停，知识回看 | 全部有效才确认；提交进入EXPLAIN；提交按钮即刻锁定防连点 |
| EXPLAIN | 读“今天做对/边界”和对应原理图 | 点击继续，以 sceneId 幂等发印章、解锁卡、完成幕 |
| SCENE_COMPLETE | 短承接、进入下一幕 | 最后一幕→TRANSFER，否则下幕OBSERVE |
| TRANSFER | 每题二选一、纠正 | 首次提交只记一次；正确后下一题；3题均完成→ENDING |
| ENDING | 两位角色结局对话 | 结束→SUMMARY；不因首选统计截断结局 |
| SUMMARY | 回看、再练、重玩、首页 | 重玩确认后新 run；再练进入独立 practice 容器 |

PAUSE/KNOWLEDGE/SOURCES/SETTINGS是覆盖层，不替换主状态；关闭后恢复原焦点、滚动与卡片进度。每次只开一层；在知识卡内开来源显示原知识卡的次级面板，返回回到原卡。ESC/设备返回优先关闭当前面板，主线不跳幕。

若在反馈动画中刷新，恢复到静态EXPLAIN（不重复发奖励）；若在SCENE_COMPLETE刷新，通过completedScenes集合判断去下一幕或收尾。完成写入与印章写入必须同一保存事务。双击、触摸与鼠标合成事件、浏览器恢复不得重复计分。

## 手机竖屏线框

逻辑参考390×844，实际320px宽也必须可用；桌面中心内容区最大宽480px。正文至少16 CSS px、行高约1.55；次级来源信息至少14px；交互目标至少44×44 CSS px，文字缩放200%仍可滚动阅读。不得把长中文缩到一行。

```text
┌──────────────────────────┐
│ 暂停       任务 3/6       手册 │  顶栏，安全区以下
├──────────────────────────┤
│ 10:30 · 社区共创空间           │
│ 精美场景 / 成年人物 / 观察点     │  原画主体，约240px高，可随屏高调整
│ ○手机广告 ○标签卡 ○向导消息     │  热点放在可点击区域，另有文字列表
├──────────────────────────┤
│ 林澈：这个承诺靠谱吗？          │
│ [线索列表  已读2/3]             │  展开条，不强迫在图上找小点
│ [方案A：……]                    │
│ [方案B：……]                    │  每卡允许2—3行，垂直排列
│ [方案C：……]                    │
│ [就选这个]                     │
└──────────────────────────┘
```

整页自然滚动，不要求首屏同时塞下全部内容。短屏时原画最小160px，不压缩字号；按钮不被固定底栏盖住。底部主操作可使用粘性区域，但须预留真实高度、安全区和键盘遮挡空间。320×568时来源面板采用全屏滚动页；窄屏分类容器上下排列。360×640与390×844为常见手机验收样本，768与1440宽桌面仍使用竖屏舞台。

ACT页把选项区替换为操作板，对话使用中性头像且保留人物融合场景缩略，不再叠整个人物，不给每一步再开整屏对话。EXPLAIN页显示印章预览、完整反馈、对应原理图、“依据与边界”、继续按钮。场景约3:2，封面竖幅；D01—D06由开发制作固定矢量UI，无需额外生成每个状态的原画。

知识页：6张按主题排列的卡，卡面仅标题与已学/预习标记。打开后完整正文、边界、来源机构和链接；“回到刚才”回恢复原状态。来源面板显示核对日期、主张编号、来源标题、URL及“此处不能推断什么”。不把外部网页嵌入iframe作为知识正文。

结算页：ENDING成年双人江岸合照、共同标题、学习评语、4个统计、6枚印章与6卡、建议重看项目、4个去向按钮。明确“本轮学习记录”。章选择页只允许已完成章节或当前可玩章；未完成后续显示标题和锁定原因，不预支奖励。

## 无障碍与反馈

- 焦点顺序：场景标题→线索按钮/列表→方案/操作→确认。每次切幕聚焦新标题；选错后焦点放在反馈提示，关闭反馈回到原选项。
- 所有热点有可见标题和等价列表。可纯键盘完成全流程；不要求拖动、持续按住、精准快速点击或识别颜色。
- 成功反馈文字“已放入/已完成”，错误反馈说明如何调整；无震屏、惊吓蜂鸣、羞辱与容貌比较。音效不能是唯一提示。
- 动画建议150—250ms；尊重减少动态效果，关闭位移、弹跳、连续粒子，保留静态状态。页面后台暂停音乐，不推进游戏步骤。
- 原画替代文本描述成年角色与场所，不声称照片显示病变；图解替代文本解释教育模型与局限。

## 建议数据契约

开发可用TS/JS任意实现；实际完整内容以`content.json`为唯一读取入口，字段和作用域见`CONTENT_HANDOFF.md`。以下片段用于解释结构和存档，不是另一份关卡数据。稳定ID应与剧本一致，避免显示顺序改变后首选答案错位。

```json
{
  "contentVersion": "1.1",
  "sceneId": "S1",
  "title": "早上，把清洁做轻一点",
  "artAssetId": "B01",
  "portraitIds": ["P01_avatar", "P02_avatar"],
  "observations": [
    {"id": "S1.o1", "label": "镜边便签", "textKey": "S1.o1", "claimIds": ["C03"]},
    {"id": "S1.o2", "label": "磨砂瓶", "textKey": "S1.o2", "claimIds": ["C02"]},
    {"id": "S1.o3", "label": "清洁用品标签", "textKey": "S1.o3", "claimIds": ["C01", "C03"]}
  ],
  "minObservations": 2,
  "choiceIds": ["S1.A", "S1.B", "S1.C"],
  "appropriateChoiceId": "S1.B",
  "action": {
    "kind": "tray", "mode": "order",
    "cards": ["gentle", "dry", "moist", "scrub"],
    "targetOrder": ["gentle", "dry", "moist"]
  },
  "knowledgeId": "K1", "stampId": "S1", "nextSceneId": "S2",
  "claimIds": ["C01", "C02", "C03"]
}
```

完整内容配置索引：

| 幕 | 合适选项 | kind/mode | 完成条件 | 知识/图解 |
|---|---|---|---|---|
| S1 | S1.B | tray/order | gentle,dry,moist依序 | K1/D01 |
| S2 | S2.A | tray/direction | regionA=down,regionB=right,rinse=true | K2/D02 |
| S3 | S3.C | sort | gentle,label→reference；forever,force→unreliable | K3/D03 |
| S4 | S4.B | timeline | E1、E2、E3各选合适行动并提交 | K4/D04 |
| S5 | S5.C | tray/keep | gentle,moist,pause→keep；scrub,acid→defer | K5/D05 |
| S6 | S6.A | sort | gentle,rest→actions；erase,cure→noGuarantee | K6/D06 |

建议额外实体：`Choice{id,text,feedback,characterReply,appropriate,claimIds}`；`KnowledgeCard{id,title,body,boundary,claimIds}`；`MedicalClaim{id,sourceIds,allowedCopy,limits,checkedAt}`；`Source{id,title,organization,url,checkedAt}`；`Asset{id,path,alt,usedBy,licenseOrGenerationRecord,status}`。文本存储在内容层，可直接按剧本搬运，不让开发自行补写医疗功效句。

```json
{
  "schemaVersion": 1,
  "contentVersion": "1.1",
  "settings": {"audioEnabled": false, "musicVolume": 0.4, "sfxVolume": 0.5, "reducedMotion": false},
  "unlockedKnowledge": [],
  "lastSummary": null,
  "run": {
    "id": "locally-generated-id",
    "sceneId": "S1", "phase": "observe",
    "observed": {}, "firstChoices": {}, "latestChoices": {},
    "completedScenes": [], "actionProgress": {},
    "transfer": {"index": 0, "firstChoices": {}, "completed": []}
  }
}
```

这是全新用户结构示例，`id`由开发实际生成，不能把示例字面值作为所有用户存档。`stamps`由当前run.completedScenes去重数量推导；`firstDecisions`由firstChoices与内容正确答案推导；`correctedScenes`由首次错误且已完成推导；`knowledge`区分当前轮已得与历史已解锁。结算同时显示本轮卡数，手册保留历史卡。不要把历史解锁数误写成本轮进度。

每次保存：校验schema/contentVersion、有限枚举、数组去重和字段类型；失败不覆盖已有有效快照。损坏时仅恢复通过校验的设置与知识解锁，当前run重置并显示文案。无法保存时采用内存会话继续并通知一次。未来内容版本若不兼容，保留设置与知识、重新开始当前轮，避免恢复到不存在的节点。不记录姓名、照片、真实皮肤信息、地理位置或网络账号。

`practice`保存返回位置快照、练习sceneId、局部观察/选择/动作进度。练习结束不能调用主线发奖或重写firstChoices。若练习途中刷新可恢复练习，退出后回快照；不可将当前主线sceneId替换为练习sceneId而丢失进度。
