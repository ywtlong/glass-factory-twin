# 改前备份范围披露 · `_bak-pdca-20261114-2220`

轮次:2026-11-14 22:20 U-14 PDCA · USER 点名驾驶舱交互范式重构 P2 ⑧ 首子项
(告警优先级分组 + 处置建议单一事实源)。

备份落盘时刻:**2026-11-14 22:40:01 +0800**(目录内 13 份原件 mtime 一致)。
本轮首个产品源码改动 `src/config/alarm-advice.js` 落盘 22:43:36、
`src/ui/alarm-panel.js` 落盘 22:44:52、守卫 22:52:54、文档 22:55:27 起
—— **全部晚于备份**,故下列原件均为真实改前快照,非事后补录、非伪造。

## 一、逐份清单(字节数与 sha256 前 16 位由命令输出回填)

| 备份文件 | 字节数 | sha256 前 16 位 | 对应真实路径 | 性质 |
| --- | --- | --- | --- | --- |
| `BACKLOG.md` | 313122 | `64ad9e89f824c1b2` | `BACKLOG.md` | 改前原件 |
| `PROGRESS.md` | 62686 | `d1cee37cefe251b2` | `PROGRESS.md` | 改前原件 |
| `authenticity-params.md` | 146010 | `ded35e72d7f9b487` | `docs/authenticity-params.md` | 改前原件(§26 追加前) |
| `cockpit-interaction-redesign.md` | 30121 | `077ff94d65b924d4` | `docs/cockpit-interaction-redesign.md` | 改前原件(5t / 第 6 行回填前) |
| `progress-archive.md` | 1033548 | `c4ba458ee53c02da` | `docs/progress-archive.md` | 改前原件(PROGRESS 归档对象) |
| `alarm-panel.js` | 11689 | `e1a97544218bf718` | `src/ui/alarm-panel.js` | **改前原件(本轮唯一被修改的产品源码)** |
| `alarm.js` | 11030 | `d6af30fda802ce8e` | `src/data/alarm.js` | 改前原件(守卫 ⑧ 逐字节比对基准) |
| `alarm-palette.js` | 5833 | `2d4b0e36e70bfcbb` | `src/config/alarm-palette.js` | 改前原件(守卫 ⑧ 逐字节比对基准) |
| `main.js` | 337052 | `3ef56e10d304db4d` | `src/main.js` | 改前原件(本轮未改;按 19:45 轮 P2-5 前向修正纳入) |
| `device-panel.js` | 17959 | `40fdf71e36265e95` | `src/ui/device-panel.js` | 改前原件(告警等级色第二消费点,本轮未改) |
| `memory-daily.md` | 12371 | `f1221cd7c3b3c08d` | `../.workbuddy/memory/2026-11-14.md` | 工作区根当日日志改前快照 |
| `memory-longterm.md` | 11338 | `86a09f7ec1fc7bc6` | `../.workbuddy/memory/MEMORY.md` | 工作区根长期记忆改前快照 |
| `memory-automation.md` | 126510 | `182cf488565c9809` | `../.workbuddy/memory/automations/automation-1785677311825/memory.md` | 自动化记忆改前快照 |
| `dir-listing.txt` | 248 | `acd70c7e54420abb` | 本目录自身 | **目录快照,非改前原件** |

合计 **13 份改前原件 + 1 份目录快照 = 14 个文件**。

## 二、缺口与边界(如实披露,不粉饰)

1. **新建文件不存在改前原件**:`src/config/alarm-advice.js`、`scripts/test-alarm-advice.mjs`、
   `scripts/probe-alarm-advice.mjs`、`docs/2026-11-14-2220-PDCA-P2-8告警处置建议与优先级分组简报.md`
   均为本轮新建,改前磁盘上不存在,故无快照、**不构成取证缺口**;其「零基线」由守卫 ⑧ 段
   (状态机 / 等级色事实源逐字节未变)与 ① 段独立字面量对照补位。
2. **未纳入备份的只读参照文件**:`scripts/test-alarm-palette.mjs`、`scripts/test-shortcut-hints.mjs`、
   `scripts/test-label-governance.mjs`、`scripts/test-kpi-trend.mjs` 本轮**未修改**,
   改前/改后同一份;守卫 ⑤/⑧ 段以文本切片与白名单断言锁定,不依赖备份 diff。
3. **`dist/` 与 `glass-twin-site/` 未备份**:二者为构建产物与部署暂存区,非改前源码;
   三方逐字节一致性由构建后 `cmp` 与 sha256 命令直接取证,不用备份 diff。
4. **`.workbuddy/memory/` 双目录说明**:工作区根 `../.workbuddy/memory/` 为系统提示指定的权威记忆目录,
   已纳入备份;项目内 `glass-factory-twin/.workbuddy/memory/MEMORY.md`(12,491 B)为历史遗留的
   第二个记忆副本,**本轮未读写、未备份**,如实登记,不冒充已同步。
5. **改前 `main.js` 已纳入**:吸取 18:57 轮 P2-5「改了 main.js 却没备份」的取证链缺口教训,
   本轮按 19:45 轮前向修正把 `src/main.js`、`src/data/alarm.js`、`src/config/alarm-palette.js`、
   `src/ui/device-panel.js` 全部纳入,使本轮「零回归边界」具备改前原件级取证。

## 三、可证伪判据

`scripts/test-alarm-advice.mjs` ⑦ 段断言 `MANIFEST.md` 落盘;⑧ 段用 `alarm.js` /
`alarm-palette.js` 改前原件与现行文件逐字节比对,任一字节变化即失败。
守卫 ⑦ 段的三行内存变异(偏差列 / 判定列 / 整行清空)为本节表格判据的反向自证,
防止「占位表格」绕过检查。
