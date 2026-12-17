# 改前备份清单 · 2026-11-16 06:12 轮(P2 ⑧ 契约边界销账)

本目录为 2026-11-16 06:12 轮 D 阶段启动前逐份 `cp -p` 的改前原件,共 **15 份**。
用途:① `scripts/test-alarm-grouping.mjs` ⑨ 段以 `src_config_alarm-grouping.js` 动态
`data:` URL 加载作改前 oracle;② 同一守卫 ⑨ 段零回归边界以 7 份原件作
`Buffer.compare` 逐字节基线;③ `scripts/test-alarm-delay.mjs` ⑧-⑨ 段以 00:02 轮
备份中的 `alarm-grouping.js` 为「历史语义核逐字节」oracle(本目录不作该判据来源,
避免把本轮改后文件误当改前原件);④ 文档 / 进度类原件供回退时恢复。

**本轮唯一被改的产品源码** = `src/config/alarm-grouping.js`(对应本目录
`src_config_alarm-grouping.js`,9,021 B)。改动内容为新增 `alarmCollapseThresholdOf()`
唯一阈值解析纯函数、摘要项携带 `collapseAfter`、`title` 与摘要属性同源派生;
产品消费路径 `src/ui/alarm-panel.js` 不传 `opts.collapseAfter`,默认行为应逐位不变。

**被改的两套守卫** = `scripts/test-alarm-grouping.mjs`(对应
`scripts_test-alarm-grouping.mjs`,33,444 B)与 `scripts/test-alarm-delay.mjs`
(本目录未收其改前原件,其 oracle 依赖 00:02 轮备份,见上)。

## 逐份字节数与 sha256(前 16 位,完整值可现场复算)

| 备份文件名 | 原始路径 | 字节数 | sha256 前 16 位 |
| --- | --- | --- | --- |
| BACKLOG.md | BACKLOG.md | 404185 | 80ccf7d9321c330d |
| PROGRESS.md | PROGRESS.md | 61539 | 4c4af151a9ab6789 |
| alarm-advice.js | src/config/alarm-advice.js | 9068 | 0f826c9e21735e50 |
| alarm-debounce.js | src/config/alarm-debounce.js | 8062 | 8c22bef1a1ce89ef |
| alarm-palette.js | src/config/alarm-palette.js | 5833 | 2d4b0e36e70bfcbb |
| alarm.js | src/data/alarm.js | 13097 | 707006f94d53b42e |
| docs_authenticity-params.md | docs/authenticity-params.md | 179810 | 3016215829b2d9fc |
| docs_cockpit-interaction-redesign.md | docs/cockpit-interaction-redesign.md | 43334 | a7ec908a2442d0ef |
| docs_progress-archive.md | docs/progress-archive.md | 1075568 | 160b8c3ce6ca1aec |
| main.js | src/main.js | 337052 | 3ef56e10d304db4d |
| scripts_probe-alarm-grouping.mjs | scripts/probe-alarm-grouping.mjs | 11445 | f06aead9528cc836 |
| scripts_test-alarm-grouping.mjs | scripts/test-alarm-grouping.mjs | 33444 | b52a25458d06014c |
| src_config_alarm-grouping.js | src/config/alarm-grouping.js | 9021 | cfdabd67881a518c |
| src_ui_alarm-panel.js | src/ui/alarm-panel.js | 17443 | c4587f8830c7b49a |
| test-shortcut-hints.mjs | scripts/test-shortcut-hints.mjs | 7256 | 4439f136172214ad |

## 零回归边界(⑨ 段 `pairs9`,7 份,与改前备份逐字节一致)

`src/ui/alarm-panel.js` / `src/data/alarm.js` / `src/main.js` /
`src/config/alarm-advice.js` / `src/config/alarm-debounce.js` /
`src/config/alarm-palette.js` / `scripts/test-shortcut-hints.mjs`。

## 口径说明

- 清单中的字节数与哈希由本轮命令输出回填,**过程快照不可互算**。
- 本目录为只读取证材料,不得作为「已通过闸门」的凭据;闸门以
  `npm run test:all` 各守卫退出码为准。
- 本轮零新增几何 / mesh 0 / 零新增快捷键 / 零仿真行为变化,故无需几何基线原件。

## 收口轮补登记(2026-11-16 07:2x,主引擎复算新增 P2-7)

红队按表格行核对得 `15/15`,但未遍历以 `.` 开头的隐藏文件。主引擎逐条复算时实跑 `fs.readdirSync` 发现备份目录另有 1 份隐藏原件未登记(D 阶段 `cp -p` 条件备份产生,`ls` 默认不显示)。按「零丢失 / 取证链完整」纪律补登记如下,上方原文不改写:

| 备份文件名 | 原始路径 | 字节数 | sha256 前 16 位 |
| --- | --- | --- | --- |
| .workbuddy_memory_MEMORY.md | .workbuddy/memory/MEMORY.md | 12491 | d5f80413e99b662a |

补登记后备份目录原件 **16 份**(含隐藏件)、MANIFEST 表格数据行 **16 行**,二者闭合;`scripts/test-alarm-grouping.mjs` ⑨ 段新增 `C9_DOC` 结构断言(登记行数 = 磁盘文件数 + 逐份字节/sha 全量比对)防止复发。该缺陷不影响产品行为与默认路径结论,定性为取证链完整性 P2。
