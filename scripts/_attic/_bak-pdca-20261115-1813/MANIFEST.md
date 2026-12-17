# 改前备份范围披露 · 2026-11-15 18:13 轮（P2 ⑧ 告警去抖）

- 落盘时刻：**2026-11-15 18:18:38**（`alarm-panel.js` 备份件 mtime），早于本轮首个产品源码改动；目录内 `checksums.txt` / `dir-listing.txt` 于 18:19:04 补齐。
- 本轮唯一任务：USER 点名驾驶舱交互范式重构 **P2 ⑧ 第二子项「告警去抖（同源抖振聚合显示）」**。
- 预期改动面：新增 `src/config/alarm-debounce.js`、修改 `src/ui/alarm-panel.js`、新增 `scripts/test-alarm-debounce.mjs` 与 `scripts/probe-alarm-debounce.mjs`；另含文档回填与简报。
- 吸取 18:57 轮 P2-5 教训：**`src/main.js` 已纳入备份**；吸取 22:20 轮披露纪律，逐份登记字节数与 sha256 前 16 位。

## 一、改前原件（17 份）

| 备份件 | 原路径（相对 `glass-factory-twin/`，`../` 为工作区根） | 字节 | sha256 前 16 |
|---|---|---:|---|
| BACKLOG.md | BACKLOG.md | 324342 | 28c92357cd58f844 |
| PROGRESS.md | PROGRESS.md | 62359 | 058963faf7751bc7 |
| authenticity-params.md | docs/authenticity-params.md | 152365 | 05ed3400bc34d898 |
| cockpit-interaction-redesign.md | docs/cockpit-interaction-redesign.md | 32721 | 16c191ba774a9c1c |
| progress-archive.md | docs/progress-archive.md | 1041246 | 323ef41b2925d9c7 |
| alarm-panel.js | src/ui/alarm-panel.js | 12887 | d97342ee0844b975 |
| alarm-advice.js | src/config/alarm-advice.js | 9068 | 0f826c9e21735e50 |
| alarm-palette.js | src/config/alarm-palette.js | 5833 | 2d4b0e36e70bfcbb |
| alarm.js | src/data/alarm.js | 11030 | d6af30fda802ce8e |
| device-panel.js | src/ui/device-panel.js | 17959 | 40fdf71e36265e95 |
| main.js | src/main.js | 337052 | 3ef56e10d304db4d |
| test-alarm-advice.mjs | scripts/test-alarm-advice.mjs | 34208 | 22e327432d3acb22 |
| test-alarm-palette.mjs | scripts/test-alarm-palette.mjs | 23900 | d6f4eb2f8737d8a9 |
| probe-alarm-advice.mjs | scripts/probe-alarm-advice.mjs | 17857 | 00b628a378227eda |
| memory-daily.md | ../.workbuddy/memory/2026-11-14.md | 12371 | f1221cd7c3b3c08d |
| memory-workspace.md | ../.workbuddy/memory/MEMORY.md | 11338 | 86a09f7ec1fc7bc6 |
| memory-automation.md | ../.workbuddy/memory/automations/automation-1785677311825/memory.md | 126510 | 182cf488565c9809 |

## 二、目录快照与校验

| 备份件 | 字节 | sha256 前 16 | 说明 |
|---|---:|---|---|
| dir-listing.txt | 160410 | 688f259b2972b54c | 18:19:04 全库文件 mtime + 字节快照（排除 node_modules / dist） |
| checksums.txt | 699 | 8cf0bdd61b9666de | 本目录逐份字节与 sha256 前 16 位机器可读清单 |

## 三、如实披露

1. 本轮 4 份新建文件（`src/config/alarm-debounce.js`、`scripts/test-alarm-debounce.mjs`、`scripts/probe-alarm-debounce.mjs`、本轮简报）**改前不存在**，不构成备份缺口。
2. `dist/` 与 `../glass-twin-site/` 为构建产物，按纪律不备份；线上取证另由 `test:live` 与三方 `cmp` 承担。
3. 项目内第二份记忆副本 `glass-factory-twin/.workbuddy/memory/` 本轮未读写；权威记忆为工作区根 `.workbuddy/memory/`，已全部纳入备份。
4. 未纳入备份的只读参照守卫（如 `test-label-governance.mjs` / `test-kpi-trend.mjs` / `test-shortcut-hints.mjs`）本轮不修改，仅纳入全量回归。
5. 本文件在备份目录内生成，本身不属于改前原件；「已同步 / 已补齐」类措辞一律以磁盘 mtime 与 `wc -c` 复核为准，不预写。
