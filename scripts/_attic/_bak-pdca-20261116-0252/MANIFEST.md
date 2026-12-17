# 改前备份清单 · PDCA 2026-11-16 02:52 轮

本目录于 2026-11-16 02:5x 落盘，**早于本轮第一个产品源码改动**，逐份 `cp -p` 保留旧 mtime（故不出现于 `-newermt` 枚举，不等于未落盘）。

本轮唯一任务 = USER 点名驾驶舱交互范式重构 P2 ⑨ 首子项「L2→L3 下钻工艺变量层单一事实源 + 路径引擎真实消费」。下列 10 份为本轮会改或会作为零回归边界逐字节比对的改前原件。

| 原件（路径） | 字节数 | sha256 前 16 位 | 用途 |
| --- | --- | --- | --- |
| `BACKLOG.md` | 377609 | `2d7590e928930e35` | 本轮追加完成记录，原文不改写 |
| `PROGRESS.md` | 65007 | `ba4d943c26bda12a` | 64KB 纪律：改前 65,007 B，追加前须先归档 |
| `docs/authenticity-params.md` | 172611 | `dd806d7697eafb7d` | 新增 §30 十行表，§29 及更早原文不改写 |
| `docs/cockpit-interaction-redesign.md` | 40037 | `aeaa71925ac5e3b1` | 新增 5x 行 + 第 6 行追加，历史原文不改写 |
| `src/sim/drilldown.js` | 11142 | `87b31bf3638605c6` | 唯一被改的既有产品模块；关闭态 oracle 与历史语义核比对基准 |
| `src/data/device-monitor.js` | 23111 | `e0e0864f554f6719` | 只读参照：DEVICE_DEFS 27 台设备参数行是变量清单唯一出处，逐字节未改 |
| `src/config/simulation-config.js` | 66342 | `386be0b3ab390b9f` | 只读参照：本轮零配置改动，逐字节未改 |
| `src/main.js` | 337052 | `3ef56e10d304db4d` | 零回归边界：本轮逐字节未改 |
| `scripts/test-drilldown.mjs` | 7864 | `70b878ab1ef92294` | 既有 V2-06 守卫，逐字节未改且须继续全绿 |
| `scripts/test-shortcut-hints.mjs` | 7256 | `4439f136172214ad` | 快捷键白名单边界，逐字节未改 |

## 如实披露

- 本轮**新建** 3 个文件（`src/config/drilldown-process.js`、`scripts/test-drilldown-process.mjs`、`scripts/probe-drilldown-process.mjs`），改前不存在，**不构成备份缺口**。
- `dist/` 与 `glass-twin-site/` 为构建 / 暂存产物，按项目惯例不纳入改前备份。
- 其余只读参照守卫本轮不修改，仅纳入 `npm run test:all` 全量回归，不逐份备份。
- `scripts/_attic/_bak-pdca-20261116-0002/`（上一轮备份）与本目录互不覆盖。
