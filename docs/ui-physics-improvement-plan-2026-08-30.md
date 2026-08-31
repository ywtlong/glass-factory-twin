# 物理/面板/易用性统一改进计划(2026-08-30 · 主控自查取证版)

> 背景:08-28 计划的三份审计文档(audit-physics / audit-panel-css / audit-usability)因 agent 基础设施失败(429×2 + Empty stream)未产出;08-30 由主控直接探针取证完成审计,本文件为汇总改进计划。
> 取证方法:① 全量回归 150/150(0 失败);② probe-physics 世界包围盒穿地普查(21 组命中逐组核对);③ 一次性悬浮组普查探针(min.y>1.2m 排除合法高架,0 命中);④ agent-browser 真机 1264×569 视口逐面板 getBoundingClientRect 越界扫描(收起/钉住展开双态)。
> 目标判定:GB/T 25000.51 易用性 + Nielsen 启发式 + ISA-101 工业 HMI;全部项以"浏览器真机探针断言 + 截图"为验收。

---

## P0(下一轮优先,2 轮内完成)

| # | 问题(证据) | 改进 | 涉及文件 | 验收 |
|---|---|---|---|---|
| P0-1 | 小视口(高≤600)展开态面板底部溢出:tracepanel B=664/simpanel B=779/energypanel B=736(视口高 569) | 左右栏加 `overflow-y:auto; scrollbar-gutter:stable;`(栏内滚动代替溢出);面板 body 已有 max-height 的(order/trace)保持 | layout-shell.js | 探针:任意视口 ≥1024×560,展开态所有面板 rect.bottom ≤ 视口高-8 |
| P0-2 | 控制条越界:#controlbar L=-360 R=632 超出左缘(bottomdock max-width 在 ≤1264 视口失效,cb-body wrap 后超宽) | bottomdock/controlbar 加真实宽度钳制(测量 max-content 与视口差),cb-body 换行时容器 `max-width:100vw-16px` 且 `overflow-x:hidden` + 组内 flex-shrink | control-bar.js / layout-shell.js | 探针:#controlbar rect 完整落在视口内(1264~1920 宽 × 560~1080 高扫描) |
| P0-3 | 悬浮面板拖拽过程可拖出屏幕(仅释放时吸附;float() 初始位置未钳制) | attachDrag pointermove 中实时钳制 left∈[8, innerWidth-w-8] / top∈[8, innerHeight-40];float() 初始位置同钳制 | panel-window.js | 探针:拖拽序列(模拟 pointer 事件)后面板 rect 全在视口内;test-panel-window 补 3 断言 |
| P0-4 | 栏收起态面板 hidden=0 仍可命中(linepanel L=-290 等 7 面板) | 栏收起时对栏内面板加 `visibility:hidden`(展开恢复),aria-hidden 同步;不破坏 dock/float 双态 | layout-shell.js(或 panel-manager 协同) | 探针:收起态面板 computed visibility=hidden 且 elementFromPoint 不命中;展开恢复 |

## P1(1~2 周内)

| # | 问题 | 改进 | 涉及文件 | 验收 |
|---|---|---|---|---|
| P1-1 | 顶部三叠位:contextbar(top:52 z7)与 keyhintbar/shortcut-hints(top:54 z2)同位叠加 | 顶部条互斥状态机:同时刻最多 1 条可见(上下文条优先,帮助/快捷键条让位下沉 top:96 或隐藏),退出上下文自动恢复 | panel-manager.js / help-system.js / shortcut-hints.js | 探针:开上下文后 keyhintbar 不可见(rect 高 0 或 display none);清上下文恢复 |
| P1-2 | 漂浮"无支撑感"(悬浮普查 0 组,但管网高空敷设缺视觉锚点) | 为压缩空气/给排水/真空/天然气四管网加低成本"吊架/支墩"InstancedMesh(立柱/吊杆细杆,每 8~12m 一处,IM 合并 ≤30 draw);高空设施(母线槽 5.0/应急母线 4.0)加门形支架 | 新 src/fx/pipe-brackets.js + factory-layout 配置段 | 探针:全场景 IM 数增量 ≤6;test-pipe-brackets 断言吊架 y=0 锚地;截图对比 |
| P1-3 | 探针 setInterval 时序漂移(多轮 1~2 处紧断言假失败,未统一修) | 巡检轮每次抽 1 个漂移测试做弹性化(阈值放宽/重试采样),不专项空转 | scripts/test-*.mjs 渐进 | 每轮回归失败数 ≤1 且非新引入 |
| P1-4 | UI 面板宽度 330px 栏在 1280×720 视口占比偏高(GB/T 25000.51 屏效) | 展开态栏宽降 300px + 收起把手 24px;v2-p1 截图对比屏效提升 | layout-shell.js RAIL_W/HANDLE_W | 截图 + test-screen-mark 44 断言不破坏 |

## P2(演示打磨期)

| # | 问题 | 改进 | 验收 |
|---|---|---|---|
| P2-1 | 悬浮窗多窗叠放无 tab 化(对齐 Bentley iTwin Docking) | 拖到其它悬浮面板 6px 内时"堆叠 tab"替代现有磁吸(磁吸保留为降级) | test-panel-window 新增堆叠断言 |
| P2-2 | 面板位置无持久化(悬浮后刷新丢失;collapsed/visible 有) | panel-window layout 字段并入 panel-manager STORE_KEY localStorage | 探针:刷新后浮窗位置恢复 |
| P2-3 | 高空设施视觉降感(用户"漂浮"感知) | 屋面通风器/排风扇/母线槽近景机位补入 camera-stories(让客户看到"它们坐在屋顶/墙上") | G 系列截图新增 1 机位 |

## 老问题防复发(流程级)

1. **agent 基础设施失败(429/Empty stream)**:审计/评估类任务优先"主控自查取证"(本轮已验证可行);团队派发时单 agent 负载拆小(<10 文件)。
2. **部署滞后**:每轮收尾强制三件套(index 文件名 + SIZE + `__XXX__` 字面量标记)核验后更新 PROGRESS。
3. **接线 5 步漏项**:新模块接线后立即 `node --check` + 相邻钩子 eval 探活(防 TypeError 中断静默失败)。
4. **44 文件未提交**:本轮完成后分批 commit(文档/配置 → 独立模块 → main.js → 截图),后续每轮结束 commit 一次。

---

## 执行顺序建议

第 1 轮:P0-1 + P0-2(纯 CSS/布局,低风险)+ 截图基线;
第 2 轮:P0-3 + P0-4(panel-window 钳制 + 收起隐藏,补测试);
第 3 轮:P1-1 顶部互斥 + P1-2 管网吊架(并行:CSS 层 + fx 层);
第 4 轮:P1-3/P1-4 巡检顺带 + P2 按演示反馈。
每轮收尾:build + 全量回归 + 部署三件套核验 + PROGRESS/BACKLOG 更新。
