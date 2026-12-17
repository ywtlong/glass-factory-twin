# 1857 轮改前备份 · 范围披露清单

> 落盘时刻：2026-11-14 19:45 收口轮（M2 报告 P2-5 处置）
> 本文件为**本轮新建的披露文件**，不改写 `_bak-pdca-20261114-1857/` 内任何改前原件。
> 备份快照 mtime 均为 2026-11-14 19:03，早于 18:57 轮源码改动（19:05-19:06）。

## 一、实际纳入的改前原件（9 份，逐字节未改）

| # | 文件 | 字节 | 对应现行路径 |
| --- | --- | --- | --- |
| 1 | `BACKLOG.md` | 288,146 | `BACKLOG.md` |
| 2 | `PROGRESS.md` | 65,474 | `PROGRESS.md` |
| 3 | `authenticity-params.md` | 140,793 | `docs/authenticity-params.md` |
| 4 | `cockpit-interaction-redesign.md` | 27,641 | `docs/cockpit-interaction-redesign.md` |
| 5 | `fire-pipe.js` | 16,428 | `src/fx/fire-pipe.js` |
| 6 | `gas-pipe.js` | 11,626 | `src/fx/gas-pipe.js` |
| 7 | `label-governance.js` | 8,854 | `src/config/label-governance.js` |
| 8 | `label-sprite.js` | 10,433 | `src/fx/label-sprite.js` |
| 9 | `test-label-governance.mjs` | 37,630 | `scripts/test-label-governance.mjs` |

合计 **607,025 B**。`wc -c` 由命令输出回填，非文档措辞自证。

## 二、确凿缺口（如实登记，不粉饰）

- **缺 `src/main.js` 改前快照**：18:57 轮确实修改了 `src/main.js`（`__LABELGOV__` 钩子增 `toneStats` / `toneSpec`、import 增两名），但本备份目录未纳入该文件，故**无法用本轮备份对 main.js 做改前/改后逐位 diff**。
- **缺 `scripts/probe-label-governance-r3.mjs` 改前快照**：该文件为本轮**新建**，改前不存在，不构成缺口；如实说明以免与 main.js 缺口混淆。
- **该缺口不可回填、不伪造补录**：改前 `main.js` 已从磁盘消失，任何事后写入的 `main.js` 都只是对现行版本的复制或推测重建，不能充当 19:03 时点的改前原件。**本收口轮不向本目录补写 `main.js`**，避免制造伪证。

## 三、缺口的实际取证替代链（结论仍成立）

1. 退用最近含 `main.js` 的改前基线 `scripts/_attic/_bak-pdca-20261113-2120/main.js`（11-13 21:29，336,723 B），与现行 `src/main.js`（337,052 B）逐行 `diff`；M2 红队独立复核确认仅 3 个 hunk：`import` 增 2 名（⑥-3）、`__KPITREND__` 属 ⑦-1 前轮、钩子增 2 字段，未超出自述范围。
2. 该 diff 跨越 ⑦-1 / 16:14 两轮，属**间接取证**，精度低于本轮备份逐位对照；已在 `BACKLOG.md`「备份范围披露补记」与 M2 报告第七节 7.1 如实标注。
3. 守卫 ⑩-e-2 现以「MANIFEST 落盘 + 如实登记缺口 + BACKLOG 披露补记」为可证伪判据，防止后续轮次以措辞冒充取证链完整。

## 四、前向修正（防止同类缺口复发）

19:45 收口轮的新备份 `scripts/_attic/_bak-pdca-20261114-1945/` 已**把 `src/main.js` 纳入**（337,052 B，为该轮改前原件），并同时纳入本轮将改动的全部分散文件：`BACKLOG.md` / `PROGRESS.md` / `docs/progress-archive.md` / M2 报告 / 18:57 简报 / `authenticity-params.md` / `cockpit-interaction-redesign.md` / `test-label-governance.mjs` / `m2-recheck-20261114-1857.mjs` / `label-sprite.js` / `label-governance.js` / 当日日志 / `MEMORY.md` / 自动化记忆，共 **15 份**。备份范围从「源码 + 守卫」扩展为「源码 + 守卫 + 分散文档与记忆文件」。

> 结论：P2-5 定性为**历史取证链缺口**，处置方式 = 如实披露 + 间接取证链留痕 + 前向修正备份范围，**不是**补造改前原件。
