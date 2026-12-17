# 改前原件备份 MANIFEST（2026-11-16 09:50 轮 · U-14 PDCA）

> 目录: `scripts/_attic/_bak-pdca-20261116-0950/`
> 纪律: 按 `fs.readdirSync` **全量闭合**（含以 . 开头的隐藏件）；登记行数 = 目录文件数 − 1（MANIFEST 自身）。
> 逐份 `cp -p` 保留旧 mtime；逐份登记字节数与 sha256（前 16 位）。本轮新建文件改前不存在，不构成缺口。

| # | 备份文件 | 字节 | sha256(前16) | 原件路径 |
|---|---|---|---|---|
| 1 | BACKLOG.md | 415208 | d75086d162b5ba13 | `BACKLOG.md` |
| 2 | PROGRESS.md | 61949 | 1aec3a24eb34b9ab | `PROGRESS.md` |
| 3 | authenticity-params.md | 189036 | a9264a75f856095f | `docs/authenticity-params.md` |
| 4 | cockpit-interaction-redesign.md | 46768 | ab726c396a2c2411 | `docs/cockpit-interaction-redesign.md` |
| 5 | drilldown-process.js | 11059 | e3c9542c3584aee1 | `src/config/drilldown-process.js` |
| 6 | kpi-panel.js | 13348 | 7c76259969aab780 | `src/ui/kpi-panel.js` |
| 7 | kpi-trend.js | 10203 | db5bd70e5de176bd | `src/config/kpi-trend.js` |
| 8 | main.js | 337052 | 3ef56e10d304db4d | `src/main.js` |
| 9 | memory_2026-11-16.md | 23401 | e2033d5bea13a61c | `../.workbuddy/memory/2026-11-16.md` |
| 10 | memory_MEMORY.md | 15189 | 635a776d0cc84a71 | `../.workbuddy/memory/MEMORY.md` |
| 11 | memory_automation.md | 151177 | 181272db98e3b917 | `../.workbuddy/memory/automations/automation-1785677311825/memory.md` |
| 12 | probe-kpi-trend.mjs | 9457 | ba666d59933c08de | `scripts/probe-kpi-trend.mjs` |
| 13 | progress-archive.md | 1085136 | cd6feb1f838edcd8 | `docs/progress-archive.md` |
| 14 | test-kpi-trend.mjs | 33335 | 816cb7c4dd1b67ff | `scripts/test-kpi-trend.mjs` |

**闭合核对**: 目录文件数 14 份（不含 MANIFEST），登记 14 行，逐份字节/sha 全量比对由本轮守卫 ⑨ 段执行。

---

> **段号漂移订正（2026-11-16 13:13 轮落盘、2026-11-24 08:48 恢复轮补记）**：上文「逐份字节/sha 全量比对由本轮守卫 ⑨ 段执行」为编号漂移 —— 09:50 轮守卫当时只有 ①~⑧ 八段，MANIFEST 全量闭合与逐份字节/sha 比对实际由 **⑦ 段**执行（13:13 轮新增的 ⑨ 段为红队 P2 处置验收段，不是闭合执行段）。本行仅订正编号，不删改原文；14 行登记、逐份字节与 sha256 比对结论不受影响（红队 B-4 组与本轮恢复轮均复跑为 14/14 一致）。
