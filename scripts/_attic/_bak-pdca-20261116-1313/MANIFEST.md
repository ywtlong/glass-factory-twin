# 改前原件备份清单（2026-11-16 13:13 M2 逐条复算收口轮）

> 于首个守卫 / 文档改动之前落盘，逐份 `cp -p` 保留旧 mtime。
> 全量闭合：按 `fs.readdirSync` 枚举目录文件数（含点前缀隐藏件）；项目外记忆原件已改名为非点前缀，避免隐藏件漏登记复发。
> 前向修正：尾注不写易漂移的守卫段号（09:50 备份 MANIFEST 的段号漂移已单列处置）。

| # | 文件 | 字节 | sha256 前 16 位 | 原件路径 |
|---|---|---|---|---|
| 1 | BACKLOG.md | 429357 | 0fe4ae9ae79c594d | BACKLOG.md |
| 2 | PROGRESS.md | 62327 | 97d95ba63252ebaa | PROGRESS.md |
| 3 | docs_2026-11-16-0950-M2-独立证伪复核.md | 31847 | 8b72722d4b73464e | docs/2026-11-16-0950-M2-独立证伪复核.md |
| 4 | docs_2026-11-16-0950-PDCA-KPI偏差文本可读性治理简报.md | 17168 | 4a46e4378d1d8a62 | docs/2026-11-16-0950-PDCA-KPI偏差文本可读性治理简报.md |
| 5 | docs_authenticity-params.md | 191382 | 4f3ec7f110bb0299 | docs/authenticity-params.md |
| 6 | docs_cockpit-interaction-redesign.md | 49386 | 08c463154c417a14 | docs/cockpit-interaction-redesign.md |
| 7 | manifest_0950_MANIFEST.md | 1830 | 7fe28b50abd2b592 | scripts/_attic/_bak-pdca-20261116-0950/MANIFEST.md |
| 8 | memory_2026-11-16.md | 27522 | 7abc131e3880c789 | ../.workbuddy/memory/2026-11-16.md |
| 9 | memory_MEMORY.md | 17867 | 0b206c2bd07c071f | ../.workbuddy/memory/MEMORY.md |
| 10 | memory_automation.md | 154030 | e014bf7e3f6acf05 | ../.workbuddy/memory/automations/automation-1785677311825/memory.md |
| 11 | scripts_probe-kpi-deviation-view.mjs | 13198 | 89ffbdaba58d529a | scripts/probe-kpi-deviation-view.mjs |
| 12 | scripts_test-kpi-deviation-view.mjs | 27696 | b5119ab4e49e333f | scripts/test-kpi-deviation-view.mjs |

**闭合核对**：目录文件数 12 份（不含 MANIFEST），登记 12 行；逐份字节 / sha256 全量比对由守卫与收口轮复算执行。
