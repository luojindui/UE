# 体验评审方案（多玩家模拟评审）

## 评分维度（8 个，各 0–10 分）

| # | 维度 | 说明 |
|---|---|---|
| 1 | 上手引导 Guide | 打开游戏 30 秒内能否看懂在玩什么、怎么操作、目标是什么 |
| 2 | 画面视觉 Visual | 贴图一致性、UI 美观、视觉反馈、画面吸引力 |
| 3 | 操作手感 Feel | 移动/战斗/交互是否流畅、有打击感、有反馈 |
| 4 | 核心循环 Loop | 经营-冒险循环是否有趣、有明确目标和动力 |
| 5 | 数值平衡 Balance | 成长曲线、经济、难度是否合理，不肝不崩 |
| 6 | 反馈感 Feedback | 每个操作是否有即时明确的反馈、成就感 |
| 7 | 重复可玩性 Replay | 是否有「再玩一轮」的动力 |
| 8 | 氛围沉浸 Atmosphere | 整体氛围、连贯性、代入感 |

总分 = 8 维度平均分。**总分 >= 9 才通过**。

## 玩家画像（6 个）

1. **硬核老矿工**（Roguelike 老玩家）：算数值、找最优解、挑成长曲线和 build 深度。最关注 Loop/Balance/Replay。
2. **下班放松**（休闲玩家）：怕复杂、怕肝、怕挫败。最关注 Guide/Feel/Feedback。
3. **第一次玩**（纯新手）：30 秒看不懂就弃坑。最关注 Guide/Feel/Feedback。
4. **画面洁癖**（视觉党）：贴图错乱、UI 丑、排版乱都狠扣分。最关注 Visual/Atmosphere。
5. **没耐心**（暴躁玩家）：前 3 分钟没正反馈就骂。最关注 Guide/Feedback。
6. **种田控**（星露谷老玩家）：种田没深度、经营没成就感都扣分。最关注 Loop/Balance/Atmosphere。

## 操作工具（每个 agent 可用）

无头浏览器操作脚本（先 `cd C:\Users\luoji\Desktop\code\game\tools\e2e`）：

```
node play.mjs state                          # 读游戏状态（JSON）
node play.mjs screenshot out.png             # 截图
node play.mjs walk <up|down|left|right> <ms> <out.png>   # 朝方向走一段 + 截图
node play.mjs press <key> <ms> <out.png>     # 按一个键一段时间 + 截图
```

用 `modlens_read_image` 读截图看画面。游戏按键：WASD 移动、空格攻击、E 交互、Q 喝药水、F 吃食物。

> 注意：每次运行 play.mjs 都会新开一个浏览器进程、重新加载游戏，游戏状态不跨进程保留。agent 应在**单次 play.mjs 会话内**完成一个连续动作序列，再读状态/截图。若要连续多步，用 `walk` 多次或组合按键，靠 readState 的输出了解当前局面。

## 输出格式（每个 agent 必须给出）

```json
{
  "scores": { "guide": 0, "visual": 0, "feel": 0, "loop": 0, "balance": 0, "feedback": 0, "replay": 0, "atmosphere": 0 },
  "total": 0,
  "topIssues": [
    { "dimension": "维度名", "problem": "具体问题", "severity": "高/中/低", "suggestion": "修复建议" }
  ],
  "verdict": "一句话总结"
}
```

## 通过标准

6 个玩家全部 total >= 9 才算一轮通过；否则按 topIssues 修复后进入下一轮。
