# 改前备份 MANIFEST · 2026-11-16 00:02 PDCA 轮

- **落盘时间**:2026-11-16 00:05(早于本轮首个产品源码改动)。
- **范围**:共 **21 份改前原件**,全部以 `cp -p` 复制,保留旧 mtime 与权限。因 mtime 为改前时点,这些文件不出现在 `-newermt` 枚举中,不等于未落盘。
- **未纳入备份(如实披露)**:`dist/` 与 `glass-twin-site/` 属构建产物;`src/config/alarm-delay.js`、`scripts/test-alarm-delay.mjs`、`scripts/probe-alarm-delay.mjs`、本轮简报为**本轮新建文件**,改前不存在,不构成缺口;项目内第二份记忆副本本轮未读写。
- **备份用途**:① 关闭态行为等价的独立 oracle(`alarm.js`);② 历史语义核逐字节比对;③ 十一份跨模块边界文件逐字节比对;④ 回退时逐处精确反向替换的原件。
- **哈希口径**:下表 sha256 取前 16 位,字节数由 `wc -c` 实测。

| 原件 | 字节数 | sha256 前 16 位 |
| --- | --- | --- |
| BACKLOG.md | 360832 | 16cc677703f63916 |
| PROGRESS.md | 60848 | 42aba7f6120b35f3 |
| alarm-advice.js | 9068 | 0f826c9e21735e50 |
| alarm-debounce.js | 8062 | 8c22bef1a1ce89ef |
| alarm-grouping.js | 9021 | cfdabd67881a518c |
| alarm-palette.js | 5833 | 2d4b0e36e70bfcbb |
| alarm-panel.js | 17443 | c4587f8830c7b49a |
| alarm.js | 11030 | d6af30fda802ce8e |
| authenticity-params.md | 165737 | 9c15626b9cf50aff |
| cockpit-interaction-redesign.md | 37440 | a867daa04339c6ed |
| device-panel.js | 17959 | 40fdf71e36265e95 |
| main.js | 337052 | 3ef56e10d304db4d |
| progress-archive.md | 1059747 | 63c7a19722f83d1f |
| simulation-config.js | 65713 | f6b618d99ef67f7d |
| test-alarm-advice.mjs | 34959 | 6d59abd282b15f80 |
| test-alarm-debounce.mjs | 24946 | 71d57540d99d2c16 |
| test-alarm-grouping.mjs | 30762 | ce761b3241ec4732 |
| test-alarm-palette.mjs | 23900 | d6f4eb2f8737d8a9 |
| test-alarm.mjs | 9543 | 0e9460cb6e9c2429 |
| test-anomaly-engine.mjs | 7576 | 86b5171e7c81ba17 |
| test-shortcut-hints.mjs | 7256 | 4439f136172214ad |

## 本轮文件边界(两种计数口径)

- 模块边界内 **8 个文件**:`src/config/alarm-delay.js`(新增)、`src/data/alarm.js`、`src/config/simulation-config.js`、`scripts/test-alarm-advice.mjs`、`scripts/test-alarm-debounce.mjs`、`scripts/test-alarm-grouping.mjs`、`scripts/test-alarm-delay.mjs`(新增)、`scripts/probe-alarm-delay.mjs`(新增)。
- 落盘总数另含文档 6 份(BACKLOG / PROGRESS / params / 设计文档 / progress-archive 视归档而定 / 简报)、本 MANIFEST、截图、构建产物与三份记忆留痕,**不等于 8**。
