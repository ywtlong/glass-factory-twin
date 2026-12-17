# 改前备份清单 · 2026-11-15 20:49 PDCA 轮

> 落盘时刻以本目录文件 mtime 为准,**早于本轮首个产品源码改动**。
> 共 20 份改前原件;字节数与 sha256 前 16 位逐份登记,供守卫 ⑧ 段「零回归边界」逐字节比对。

## 备份范围披露(如实登记)

- 本轮新建文件 `src/config/alarm-grouping.js`、`scripts/test-alarm-grouping.mjs`、
  `scripts/probe-alarm-grouping.mjs`、本轮简报与备份脚本**改前不存在**,不构成缺口。
- `dist/` 与 `glass-twin-site/` 属构建产物,不纳入改前备份。
- 未纳入备份的只读参照守卫本轮不修改(仅纳入全量回归 `npm run test:all`)。
- 项目内第二份记忆副本本轮未读写。
- 已纳入 `src/main.js`(吸取 18:57 轮 P2-5 教训)。

| 原件 | 字节数 | sha256 前 16 位 |
| --- | --- | --- |
| BACKLOG.md | 337670 | `a57b68114a19a740` |
| PROGRESS.md | 65335 | `9724b689426f1e47` |
| authenticity-params.md | 158875 | `7476115bc828b440` |
| cockpit-interaction-redesign.md | 34870 | `37029af71698f4b1` |
| progress-archive.md | 1043877 | `42b0fb8bb63a2bcc` |
| alarm-panel.js | 14737 | `c82b59fd3c5d929e` |
| alarm-advice.js | 9068 | `0f826c9e21735e50` |
| alarm-debounce.js | 8062 | `8c22bef1a1ce89ef` |
| alarm-palette.js | 5833 | `2d4b0e36e70bfcbb` |
| alarm.js | 11030 | `d6af30fda802ce8e` |
| device-panel.js | 17959 | `40fdf71e36265e95` |
| main.js | 337052 | `3ef56e10d304db4d` |
| test-alarm-advice.mjs | 34959 | `6d59abd282b15f80` |
| test-alarm-debounce.mjs | 24204 | `2a992fa6dc81693a` |
| test-alarm-palette.mjs | 23900 | `d6f4eb2f8737d8a9` |
| test-shortcut-hints.mjs | 7256 | `4439f136172214ad` |
| test-main-scope-guards.mjs | 5743 | `b3f8a0e5e7dc8371` |
| memory-daily.md | 5410 | `b47dac55ab2d27c3` |
| memory-workspace.md | 14041 | `8d9a4dd1f1d9a77b` |
| memory-automation.md | 129628 | `50cdeb8eaa246bf9` |
