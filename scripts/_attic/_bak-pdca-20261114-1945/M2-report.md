# 2026-11-14 18:57 轮 M2 独立证伪复核报告（独立只读红队）

> 报告人：`m2-redteam-1857`（团队 `_auto_9edfaff7-…`，红队验证员）
> 落盘目标：`docs/2026-11-14-1857-M2-独立证伪复核.md`（本轮唯一允许写入文件）
> 审计对象：USER 区 ⑥ 第三子项 ⑥-3「§3.4 样式维度：高级灰底 + 异常色描边」
> 立场：以**证伪**为目标，不复述主引擎结论；主动构造变异 / 注入反证 / 复算数字 / 核对磁盘事实。
> 结论速览：**P1 = 0；P2 = 5（均为守卫判据与取证链薄弱项，非产品源码行为缺陷）；不成立 12 项；未复核 7 项。有条件可信。**

---

## 一、审计范围与方法

### 1.1 严格约束
- 全程**只读**：未修改任何产品源码、守卫脚本、文档、BACKLOG、PROGRESS、params、设计文档。
- 唯一写入：本报告文件（Write 工具创建，创建前确认不存在）。
- 所有反证均为**内存构造**（`node -e` 读取源码文本 → `new Function` / 字符串替换 → 计算），不落盘、不篡改真源码。
- 数字一律以命令输出为准（`wc -c` / `sha256sum` / `stat` / `cmp` / 测试退出码 / HTTP `size_download`），不采信文档措辞自证。

### 1.2 取证基准
| 基准 | 路径 / 时刻 | 用途 |
| --- | --- | --- |
| 工作目录 | `C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin` | 主审对象 |
| **回填前快照** | `scripts/_attic/_bak-pdca-20261114-1857/`（9 原件，mtime **19:03**） | 恰好提供「文档回填前」真实状态，用于独立复算 320/18 |
| 最近含 main.js 备份 | `scripts/_attic/_bak-pdca-20261113-2120/main.js`（**11-13 21:29**，336,723 B） | 因 1857 备份缺 main.js，退用此基线核 main.js 改动范围 |
| git | HEAD=`0a76311`（8 月旧版），工作区大量未提交 | 仅作旁证，不作本轮基线 |
| 线上 | `https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=FE36IIUCED` | 三方一致性 / test:live / 异源探针 |

### 1.3 环境动态声明（如实登记）
审计窗口内磁盘**被并发改写**，非静态：
- `BACKLOG.md`：294,751 B（19:12）→ **299,809 B（19:30）**；`diff` 相对 19:03 备份新增 17 行，含 18:57 完成记录全文 + 一段「A 阶段补记 · M2 状态」。
- 简报：11,309 B（19:14）→ **13,425 B（19:22）**。
- 新增的 M2 补记明确写「截至本轮收口报告仍未落盘、任务仍在运行 → 不写『已验证』，也不把『已派发』等同于『已独立验证』」，属**如实登记**，未冒充达标，不构成缺陷。
- 本报告所有结论以**各命令执行时刻的磁盘状态**为准；若后续再改写，须重新取证。

### 1.4 方法清单
① 逐位 `diff -u`（备份→现行）；② 命令实跑取退出码；③ 内存变异注入反证；④ 磁盘 `mtime` / 字节 / sha256 核对；⑤ 外部事实核实（GB 2894-2025 经全国标准信息公共服务平台检索）。

---

## 二、逐攻击面复算（含命令与输出）

### 攻击面 1：关闭态换据是否削弱历史结论 / ⑤ 段是否对新代码零覆盖

**攻击方法**：读 `labelToneSpec()` 关闭态分支，构造「篡改词表色值」变异，观察 ⑤ 段等价性是否仍成立；再确认启用态差异是否由 ⑩ 段独立检出。

**证据 1（⑤ 段注入内容）** —— `scripts/test-label-governance.mjs:205-209`：
```js
const GOV_DISABLED = GOV
  .replace('narrowHeightPx: 24,', 'narrowHeightPx: 64,')
  .replace('toneEnabled: true,', 'toneEnabled: false,');
```
`fxStub` 内联 `GOV_DISABLED`（去掉 export），与备份原件 `bak` 共用同一 THREE 桩与画布工厂，`shapeOf()` 全字段序列化比对 3+3 组。

**证据 2（反证实跑）** —— `node -e` 复刻关闭态事实源：
```
【关闭态 ⑤ 段】alarm 牌绘制规格: {"bg":"rgba(1,2,3,0.5)","stroke":"#ff0000","text":"#ff0000","lineWidth":3}
  → stroke 取自入参 color 的 hex(#ff0000), 不读 LABEL_TONE.alarm.stroke
【词表被篡改后 关闭态 ⑤ 段】… 与未篡改逐位一致: true (⑤ 段对启用态色值零覆盖,恒通过)
【启用态 ⑩ 段】篡改前 alarm 描边: #E24B4A / 篡改后: #000000 → ⑩-a 独立字面量检出
```

**定性**：
- 「⑤ 段对新代码**整体**零覆盖」**不成立**：⑤ 段确实执行 `labelToneOf` / `labelToneSpec` / `palette.bg|stroke|text|lineWidth` 消费链，覆盖的是「关闭态分支」；`ctx.fill/stroke/fillText` 亦执行。
- 「⑤ 段对**启用态词表分支**零覆盖」**成立**（实证）：关闭态 `labelToneSpec` 走 `if (!cfg || cfg.toneEnabled !== true)` 直接返回，完全不读 `LABEL_TONE`。
- 主引擎的处置是「启用态差异另由 ⑩ 段独立验证」，且 ⑩ 段确实覆盖：⑩-a 独立字面量（篡改 alarm 描边为 `#000000` 被 `eq` 检出）、⑩-c 真实产品模块渲染指令、⑩-d 启用态桩化副本 + 4 类变异、探针 ④ 像素取证（44/0 实跑）。
- **结论：换据不削弱 ⑥-1 历史结论，「3+3 组逐位一致」在关闭态仍是有意义判据；启用态另有独立验证。非缺陷。**

### 攻击面 2：⑩ 段判据是否恒真 / 可绕过 / 归因漏检

**攻击方法**：逐字复刻 `styleVerdict()`，注入三类假实现；核对独立字面量来源、四类变异归因集合、恒空实现失败数。

**证据 1（独立字面量）**：`test-label-governance.mjs:535-540` 的 `TONE_EXPECT` 与 `probe-label-governance-r3.mjs:22-28` 的 `EXPECT`（RGB 数组）均为**脚本内联硬编码**，不 import 产品事实源；⑩-b/c/d 分别用产品纯函数、真实 `fx` 模块、`FX_ENABLED` 桩化副本。**「从产品模块读值自证」不成立**（探针 ①②③ 读钩子属同源，但 ④ 为异源像素取证，探针注释亦如实说明）。

**证据 2（三类反证实跑，`node -e` 复刻 `styleVerdict`）**：
```
反证A 零绘制假实现的违规集: [] → 零违规(可通过,无法区分赋值与绘制)
反证B 恒空实现违规数: 5 含 NO_UNIFIED_BG: false (undefined!==undefined 恒假 → 该项永不触发)
反证C warn 描边被改成 #000000 时 styleVerdict 违规集: [] → info/warn 两态零覆盖
```
- 反证 A：`setsOf` / `styleVerdict` 只取 `['#set', key, val]` 属性赋值记录（`fillStyle`×2 / `strokeStyle` / `lineWidth`），**零覆盖 `ctx.fill()` / `ctx.stroke()` / `ctx.fillText()` 方法调用**。一个「只赋值不绘制」的假实现可零违规通过。
- 反证 B：`if (b.bg !== a.bg) f.push('NO_UNIFIED_BG')` 在恒空实现下 `undefined !== undefined === false`，该项永不触发；恒空实现恰好产 5 项（NO_GREY_BG/NO_NEUTRAL_STROKE/NO_HIGH_CONTRAST/NO_STROKE_WIDTH/NO_ALARM_STROKE）满足 `>=5`。即任务点名的「`undefined !== undefined`」漏洞确实存在。
- 反证 C：`styleVerdict` 只 draw 两牌（normal + alarm），**info / warn 两态在 ⑩-d 变异判据零覆盖**；⑩-c 有 info/warn 独立断言补位，但变异归因集合不覆盖。

**证据 3（归因集合）**：守卫实跑 `348/0` 含 `eq(new Set([...styleFindings.values()]...).size, 4)` 通过，四类变异归因集合全互异；静态复算亦吻合（NO_GREY_BG→[NO_GREY_BG]、NO_TONE_STROKE→[NO_NEUTRAL_STROKE,NO_ALARM_STROKE]、NO_TONE_CONSUME→[NO_ALARM_STROKE]、NO_STROKE_WIDTH→[NO_STROKE_WIDTH]）。

**证据 4（顶层冻结漏检）** —— `node -e` 复刻 ⑩-a 冻结断言：
```
正常实现 ⑩-a 冻结断言违规: []   LABEL_TONE 顶层冻结: true / GOVERNANCE 冻结: true
变异(顶层去冻结) 后 ⑩-a 冻结断言违规: [] → 零违规(顶层冻结未被任何断言覆盖)
```
⑩-a 仅循环断言 `Object.isFrozen(LABEL_TONE[key])`（每行），**未断言 `Object.isFrozen(LABEL_TONE)` 与 `Object.isFrozen(LABEL_TONE_GOVERNANCE)`**；简报 M5 判据 1 自称「三层冻结」，守卫只覆盖 1/3 层。

**定性**：恒真/可绕过/归因漏检攻击**部分成立**，全部落在守卫判据强度，产品源码行为无缺陷（产品确实调用三绘制方法、确实三层冻结、info/warn 由 ⑩-c 断言）。列为 P2-2、P2-3、P2-4。

### 攻击面 3：文档防漂移四件套 + 回填前 18 项失败归属

**攻击方法**：内存变异 §25 十行表取值，复跑守卫 `row.includes(val) && row.includes('符合')` 判据；用 19:03 备份快照独立复算「回填前 18 项失败」的段位归属。

**证据 1（宽式 needle 反证，`node -e`）**：
```
[统一描边宽度] needle="2"
  原行: | 统一描边宽度 | §3.4「统一窄条 ≤24px」派生(24px 高画布) | `strokeWidthPx` = 2 px | 0 | 符合 |
  变异: | 统一描边宽度 | … | `strokeWidthPx` = 9 px | 0 | 符合 |
  原判据通过: true   变异后判据通过: true   <== 判据对取值篡改零检出力(恒真)
[默认状态词] needle="normal"  变异 = `abnormal` → 变异后判据通过: true  <== 恒真
[样式治理开关] needle="true"  变异 = `not true` → 变异后判据通过: true  <== 恒真
[样式状态词数] needle="4"    变异 9 键 → 已检出
[报警态描边] needle="#E24B4A" 变异 #000000 → 已检出
```
根因：`ROW_ANCHORS_25` 的 `['统一描边宽度','2']` 因**同一行出处列含「24px」「≤24px」**，`row.includes('2')` 恒真；`normal` 可被 `abnormal` 子串命中；`true` 可被 `not true` 命中。自称「逐位锚点」，实为宽式子串命中（10 行中至少 3 行对取值零检出力）。

**证据 2（回填前 18 项归属独立复算）** —— 用 19:03 备份的 BACKLOG/PROGRESS/params/设计文档（回填前状态）+ 现行源码 GOV/FX/MJ，内存复刻 ⑩-e：
```
⑩-e 回填前执行断言数: 20 (条件断言 if(row) 未展开: 0 项)
失败数: 18
  ✗ ⑩-e 简报落盘且>4000B / §25 起点锚点 / §25 长度上下界
  ✗ ⑩-e §25 表行存在 ×10 / §25 十行表行数=10 / §25 含出处+⑥-3
  ✗ ⑩-e BACKLOG 18:57 记录 / PROGRESS 18:57 指针 / 设计文档 5s 行
→ 全部失败项均属 ⑩-e 文档判据: true
```
18 项**全部精确落 ⑩-e 文档判据**，无守卫自身缺陷混入。断言数自洽：回填前 20 项 ⑩-e 断言执行（10 个 `if(row)` 条件断言未展开），全脚本 338 项 = 320 + 18；回填后 348 = 338 + 10 条件断言展开 + 18 转正。与 BACKLOG 97 行自述「320→348 差值由 `if(row)` 展开 10 项 + 18 项转绿」完全吻合。

**证据 3（双命中 / 占位绕过）**：`ok(BACKLOG.includes('2026-11-14 18:57 U-14 PDCA') && BACKLOG.includes('⑥-3'))` 为两个独立 `includes`，理论上可在文件不同位置分别命中；本次磁盘实测两 needle 均落同一完成记录，未发现实际占位绕过。属结构性弱点，未构成本轮确凿失败。

**定性**：宽式 needle **确凿（P2-1）**；回填前失败归属**成立、无粉饰**；纯 includes 结构性弱点列观察项。

### 攻击面 4：参数对照真实性 / 四态色值跨层关系 / 7 键逐位未变

**攻击方法**：`diff` 现行 vs 19:03 备份；逐行核对 §25 十行表 ↔ `LABEL_TONE`；全库搜色值与 import；外部核实标准号。

**证据 1（7 键逐位未变）** —— `diff -u scripts/_attic/_bak-pdca-20261114-1857/label-governance.js src/config/label-governance.js`：
```
@@ -165,3 +165,59 @@
     key: String(cfg.pureFrameKey || 'U'),
   });
 }
+ （以下为新增 ⑥-3 段，共 56 行）
```
**仅文件末尾追加 56 行**，前 165 行逐位未变 → `LABEL_STYLE`、`LABEL_GOVERNANCE` 7 键、⑥-1/⑥-2 全部纯函数逐位未动。① 段 `GOV_REF` 独立字面量锁定 7 键（守卫 348/0 通过）。**「既有 7 键不动」自述成立。**

**证据 2（§25 十行表 ↔ 代码逐行一致）**：
| §25 行 | 表值 | 代码 | 一致 |
| --- | --- | --- | --- |
| 高级灰底 | `rgba(28,34,42,0.92)` | 四态 `bg` | ✓ |
| 正常/提示/预警/报警态描边 | `#8a95a3`/`#378ADD`/`#BA7517`/`#E24B4A` | `normal/info/warn/alarm.stroke` | ✓ |
| 高对比文字 | `#f2f5f8` | 四态 `text` | ✓ |
| 统一描边宽度 | `2 px` | `strokeWidthPx: 2` | ✓ |
| 默认状态词 | `normal` | `defaultTone: 'normal'` | ✓ |
| 样式状态词数 | `4 键` | `Object.keys(LABEL_TONE).length===4` | ✓ |
| 样式治理开关 | `true` | `toneEnabled: true` | ✓ |

**证据 3（跨层 import / 同值关系）**：
```
=== label-governance.js 的 import 行 ===
(零 import)
```
`grep -rni '#8a95a3|#378ADD|#BA7517|#E24B4A' src/` 显示四态色值与 `src/config/status-palette.js:29-32`（idle/run `#8a95a3`、warn `#BA7517`、alarm `#E24B4A`）及 `docs/cockpit-interaction-redesign.md:120-123`（§3.3 四态表）**完全同值**。即 `LABEL_TONE` 并非物理独立色板，而是同一套 ISA-101 四态色值的独立字面量复制。
- 但主引擎在 `label-governance.js:172-175` 注释、`docs/authenticity-params.md:849-850` §25、简报 §三、**均如实登记**「同值不同语义、独立字面量声明、不 import 其它色板、仅作 ISA-101 视觉口径同源说明」，符合 §16.5 设计约束。**「偷偷 import / 别名化」不成立。**
- 守卫 ⑩ 的静态反证仅检查 `from './status-palette.js'` / `from './alarm-palette.js'` 两个路径，未做值层面硬对照 —— 但这是设计选择（不硬归一），非缺陷，列观察项。

**证据 4（标准号核实）** —— WebSearch「GB 2894-2025 安全标志 现行标准」：
> 全国标准信息公共服务平台：`GB 2894-2025《安全色和安全标志》`，发布 2025-05-30、实施 2026-03-01、状态**现行**，全部代替 GB 2893-2008 / GB 2894-2008 / **GB 7231-2003**。

主引擎在 fire/gas 注释、简报、params §25、BACKLOG、PROGRESS、5s 行反复引用的「GB 2894-2025」为**真实现行标准**，且比原注释引用的 GB 7231-2003 更新。**「虚构/错误标准号」不成立。**

### 攻击面 5：真实消费与不冒充达标

**攻击方法**：`diff` fire/gas 两处；核对 `makeLabelSprite` 是否丢弃 tone；核对 `labelToneStats()` 是否恒假；核对文档是否粉饰「实时告警联动」与「默认机位可读」。

**证据 1（两处真实消费）**：
```
src/fx/fire-pipe.js:97:  return makeLabelSprite(text, color, { w: 2.4, h: 0.6, tone: 'alarm' });
src/fx/gas-pipe.js:69:  return makeLabelSprite(text, color, { w: 2.2, h: 0.55, tone: 'warn' });
```
`diff` 相对 19:03 备份：两文件**各仅改 1 行**（加 `tone`）+ 2 行注释。`makeLabelSprite:180` 为 `const tone = labelToneOf(opts && (opts.tone ?? opts.state));` —— `tone` 从 `opts` 单独读取，**未被 `normalizeLabelStyle` 吞掉或解构丢弃**（该函数只遍历 `LABEL_STYLE` 表的键）。⑩-c 真实模块渲染指令断言 `state:'停机' → #E24B4A`、探针 ③ 场景遍历 `__labelGov.tone` 均实证消费链成立。

**证据 2（labelToneStats 非恒假）**：`label-sprite.js:218-229` 遍历 `labelSpriteRegistry` 读 `sp.__labelGov.tone` 计数；探针 ② `eq(stats.normal+stats.info+stats.warn+stats.alarm, stats.total)` 在 **44/0** 线上实跑中通过，计数闭合，非硬编码假值。

**证据 3（不粉饰 · 如实登记）**：`tone` 为**静态硬编码类别色**（消防恒 alarm、燃气恒 warn，与实时告警事件无关）。但主引擎在多处明确否认实时联动：
- 简报 §七（67-68 行）：「**不是**按实时告警事件动态切换描边」「**不宣称**『默认机位中文标识已可读』」；
- BACKLOG ⑦（93 行）、PROGRESS 33 行、params §25 验收边界（850 行）、设计文档 5s 行（206 行）：同口径；
- BACKLOG 100 行「真机视觉观察」如实登记「默认全景机位下治理面 Sprite 仍收敛为极细窄点标注、中文标识几乎不可辨」。

**定性：主引擎未把「按 GB 2894 类别取固有识别色」粉饰成「实时告警联动」，未冒充默认机位可读性达标。攻击面 5 全部不成立。**

### 攻击面 6：零影响与 M3

**攻击方法**：`diff` label-sprite / main.js；实跑关键守卫；核对 spawn.interval / three chunk。

**证据 1（Plane 未改）**：`diff -u 1857备份/label-sprite.js src/fx/label-sprite.js` 的 hunk 全部落在 import 块、`attachLabelGov`、`makeLabelSprite`、新增 `labelToneStats()`；`makeLabelPlane` **未出现在任何 hunk** → 逐字未改。⑩-c 断言 Plane 描边 `#336699` / 底色 `#0a0e14` 不受治理（348/0 通过）。

**证据 2（main.js 改动范围）**：1857 备份**无 main.js**（见 P2-5），退用 `scripts/_attic/_bak-pdca-20261113-2120/main.js` 对比，`diff` 仅 3 个 hunk：
```
-import …labelGovernanceStats } … ⑥-1/⑥-2 …
+import …labelGovernanceStats, labelToneStats } … ⑥-1/⑥-2/⑥-3 …
-import { pureFrameLabelSpec } …
+import { pureFrameLabelSpec, labelToneSnapshot } …
+window.__KPITREND__ = () => kpiPanel.trendStats();   // 属 ⑦-1 前轮，非本轮
   toneStats: labelToneStats,
   toneSpec: labelToneSnapshot(),
```
⑥-3 对 main.js 的改动确为「import 增 2 名 + 钩子增 2 字段 + 注释」，**未超出自述范围**。

**证据 3（零影响/M3 实跑）**：
```
test-shortcut-hints  51/51 通过 [exit 0]      test-screen-mark  44/44 通过 [exit 0]
test-kpi-trend       266/0 [exit 0]           test-main-scope-guards 12/0 [exit 0]
spawn: { interval: 6, cap: 20, seedCount: 12 }   (simulation-config.js:115-119)
three chunk 851,598 B / c1c1c611ec900501…（未变）
```
源码 5 文件改动均为绘制规格 / 词表 / 纯函数 / 钩子字段，静态无新增 `new THREE.Mesh` / geometry → **mesh 0 成立（静态判定）**；`test:all` 213/213、主包较 16:14 基线净增 1,528 B（1,143,581 − 1,142,053 = 1,528，算术自洽，减数旧包已被 vite 清空列为未复核）。

### 攻击面 7：交付缺漏（B-6 同类）与「已同步」措辞

**攻击方法**：以磁盘 `mtime` / 字节 / `cmp` / HTTP 响应为准逐项核对 A 阶段交付物。

**证据**：
```
暂存 vs dist 逐字节 cmp: index-x4imRZf1.js 一致(exit 0) / three-omTTc7UX.js 一致(exit 0)
线上主包: HTTP=200 bytes=1143581 / sha256 6dc58db9934a95830c0b…
test:live: 5 通过 / 0 失败 [exit 0]（#boot 移除 / canvas 1440×810 / __SCENE__ object / 帧异常 0 / 无 PAGEERROR）
线上异源探针: 44 通过 / 0 失败 [exit 0]
截图: verify-1857-label-tone-local.png 940,593 B / -live.png 938,857 B
PROGRESS.md: 63,852 B < 65,536 B(64KB)
sharecode: FE36IIUCED（docs/live-sharecode.txt 未改）
留痕(工作区根,非项目内): .workbuddy/memory/2026-11-14.md 19:24 / MEMORY.md 19:24 / automations/…/memory.md 19:25
文档 mtime: params 19:11 / 设计文档 19:11 / BACKLOG 19:30 / PROGRESS 19:13 / 简报 19:22，均晚于源码 19:05-19:06 → 回填在后，无预写
```
**纠错说明**：初查项目内 `glass-factory-twin/.workbuddy/memory/` 时 `2026-11-14.md` 不存在、`MEMORY.md` mtime 停在 2026-10-04，曾疑似 B-6 缺漏；扩大搜索后确认留痕实际位于**工作区根** `.workbuddy/memory/`，三文件均在 19:24-19:25 本轮更新。**攻击面 7 不成立**（如实记录该误判与纠正过程）。

### 攻击面 8：报告落盘纪律 / BACKLOG 占位

**攻击方法**：全库 Grep「待 C 阶段 / 待回填 / 闸门实测补记:待」；读 BACKLOG 86-102 行。

**证据**：
```
全库占位搜索命中均为 11-09 历史轮次「待回填文档 N 项」措辞，非本轮占位。
BACKLOG 97 行「闸门实测补记(2026-11-14 18:57 轮…)」已完整回填：
  220 模块 / 1,143,581 B / 6dc58db9… / 213/213 / 320/18→348/0 / 51/51、44/44、266/0、12/0
98 行 M3 基线、99 行 A 阶段实测（deploy-stage / 发布 / test:live / 三方 cmp / 探针 / 截图）、100 行真机观察 均落盘。
19:30 新增「A 阶段补记 · M2 状态」如实写「报告仍未落盘、派发≠已独立验证」，非占位。
```
**定性：BACKLOG 18:57 完成记录无「待 C 阶段命令输出回填」占位，闸门数字已回填。攻击面 8 不成立。**

---

## 三、缺陷清单

### P1（阻断）：**0 条**
未发现产品源码行为缺陷、部署与交付阻断项、数字失实或文档冒称达标。所有闸门数字独立复算一致（见第四节）。

### P2（确凿但非阻断）：**5 条**

| # | 缺陷 | 攻击方法 | 证据 | 定性 |
| --- | --- | --- | --- | --- |
| **P2-1** | ⑩-e「§25 十行表逐行锚点」中 3 行取值 needle 恒真 / 可绕过 | 内存把表行取值改成错误值后复跑 `row.includes(val)&&row.includes('符合')` | `统一描边宽度` 2→9 px 仍通过（同行「24px/≤24px」含 '2'）；`默认状态词` normal→abnormal 仍通过；`样式治理开关` true→`not true` 仍通过 | 自称「逐位锚点」实为宽式子串命中，对取值篡改零检出力。非阻断：产品侧 ⑩-a 独立字面量 + ⑩-c 渲染指令已锁定 2/normal/true，文档篡改不改产品行为 |
| **P2-2** | ⑩-c/⑩-d「渲染指令级取证」零覆盖绘制方法调用 | 构造「只做 4 次 `#set` 赋值、不调 fill/stroke/fillText」假实现注入 `styleVerdict` | `反证A 零绘制假实现的违规集: [] → 零违规` | 判据只取证属性赋值，无法区分「赋值了但没画」与「真画了」。非阻断：产品确实调用三方法，异源探针 ④ 像素取证 44/0 已独立验证 |
| **P2-3** | `NO_UNIFIED_BG` 恒假 + `styleVerdict` 对 info/warn 零覆盖 | 恒空实现 / 把 warn 描边改 `#000000` 注入 | `恒空违规数 5，含 NO_UNIFIED_BG: false`；`warn 改 #000000 → 违规集 []` | `undefined !== undefined` 恒假使该项永不触发；变异判据只取 normal/alarm 两牌。非阻断：⑩-c 有 info/warn 独立断言补位 |
| **P2-4** | ⑩-a「三层冻结」判据仅覆盖 1/3 层 | 去掉 `Object.freeze` 顶层（保留每行）后复跑 ⑩-a 冻结断言 | `变异后 ⑩-a 冻结断言违规: [] → 顶层冻结未被任何断言覆盖` | 未断言 `Object.isFrozen(LABEL_TONE)` / `Object.isFrozen(LABEL_TONE_GOVERNANCE)`；产品代码实际三层冻结，故非产品缺陷 |
| **P2-5** | 本轮 1857 备份缺 `main.js` 快照，取证链不完整 | 列备份目录 9 原件 | `scripts/_attic/_bak-pdca-20261114-1857/` 含 BACKLOG/PROGRESS/params/设计文档/fire-pipe/gas-pipe/label-governance/label-sprite/守卫，**无 main.js 与 probe** | 本轮 main.js 改动无法用本轮备份直接逐位验证，只能退用 2120 备份（跨 ⑦-1/1614 两轮）+ 静态 diff 间接验证（结论仍成立）。取证链缺口，非阻断 |

### 不成立（复核后排除）：**12 项**
1. ⑤ 段对「新代码整体零覆盖」—— 关闭态分支确实执行；仅启用态词表分支零覆盖，且 ⑩ 段独立验证（反证实证）。
2. 「关闭态换据削弱历史结论」—— 3+3 组逐位一致在关闭态仍有效，启用态另有 ⑩ 段 + 探针 ④ 补位。
3. 独立字面量「从产品模块读值自证」—— `TONE_EXPECT` / 探针 `EXPECT` 均内联独立；⑩-b/c/d 用真实模块与桩化变异。
4. 四类变异归因集合重合 / 恒空实现可绕过 —— 守卫 348/0 通过，静态复算四集合全互异。
5. 回填前 18 项失败「混入守卫自身缺陷被粉饰」—— 19:03 备份独立复算 18 项全落 ⑩-e，无混入；320+18=338、348=338+10 自洽。
6. §25 十行表 ↔ `LABEL_TONE` 不一致 —— 逐行核对 10/10 一致。
7. `LABEL_GOVERNANCE` 7 键被改动 —— `diff` 仅末尾追加 56 行，前 165 行逐位未变。
8. 四态色板「偷偷 import / 别名化」—— `label-governance.js` 零 import；同值已如实登记为「同值不同语义独立字面量」，符合 §16.5。
9. 「GB 2894-2025」虚构/错误标准号 —— 官方平台核实现行（2025-05-30 发布 / 2026-03-01 实施，已整合 GB 7231-2003）。
10. 把类别识别色粉饰成「实时告警联动」/ 冒充默认机位可读 —— 简报 §七、BACKLOG ⑦、PROGRESS、params §25、5s 行均明确否认并如实登记视觉观察。
11. `labelToneStats()` 恒返回假值 —— 遍历台账计数，探针 ② 四态计数闭合（44/0）。
12. A 阶段交付缺漏（B-6 同类）/ 留痕未同步 / 预写 / PROGRESS ≥64KB / BACKLOG 占位未回填 —— 逐项以 mtime/cmp/HTTP/字节复算全部落盘且无预写、无占位。

### 未复核（如实列出，不粉饰）：见第六节

---

## 四、闸门数字独立复算

| 闸门 | 主引擎自述 | 复算命令 | 复算输出 | 一致 |
| --- | --- | --- | --- | --- |
| build 主包 | `index-x4imRZf1.js` 1,143,581 B / sha `6dc58db9…` | `wc -c` + `sha256sum dist/assets/*.js` | `1143581 6dc58db9934a9583` | ✓ |
| three chunk | 851,598 B / `c1c1c611…` | 同上 | `851598 c1c1c611ec900501` | ✓ |
| build 模块数 | 220 | 未实跑（会改写 dist，违反只读） | — | **未复核**（产物字节/sha 一致间接印证） |
| `test:all` | 213/213 exit 0 | `npm run test:all` | `通过 213 / 失败 0 / 共 213` `exit 0` | ✓ |
| 守卫（回填后） | 348/0 exit 0 | `node scripts/test-label-governance.mjs` | `结果: 348 通过 / 0 失败` `exit 0` | ✓ |
| 守卫（回填前） | 320/18，18 项全落 ⑩ 段 | 19:03 备份快照 + 内存复刻 ⑩-e | `失败数: 18 / 全部失败项均属 ⑩-e 文档判据: true` | ✓（归属成立）；「320 通过」属过程快照**未复核** |
| 关键守卫复跑 | 51/51、44/44、266/0、12/0 | 逐个 `node scripts/<s>.mjs` | 四项全一致，exit 均 0 | ✓ |
| `test:live` | 5/5 exit 0 | `npm run test:live` | `5 通过 / 0 失败` `exit 0` | ✓ |
| 线上异源探针 | 44/0 | `node scripts/probe-label-governance-r3.mjs <线上URL>` | `44 通过 / 0 失败` `exit 0` | ✓ |
| 本地异源探针 | 44/0 | 未启动本地 dev server | — | **未复核** |
| 线上 = dist = 暂存 | 1,143,581 B / `6dc58db9…` / cmp 0 | `curl -sS <线上资源URL>?sharecode=…` + `cmp` + `sha256sum` | `HTTP=200 bytes=1143581` / `6dc58db9934a95830c0b…` / `cmp 一致 (exit 0)` ×2 | ✓ |
| sharecode | `FE36IIUCED` 未轮换 | `cat docs/live-sharecode.txt` | `FE36IIUCED` | ✓ |
| PROGRESS < 64KB | 63,852 B | `wc -c PROGRESS.md` | `63852` | ✓ |
| 截图 | 940,593 / 938,857 B | `stat -c '%y %s %n' docs/screenshots/verify-1857-*` | `940593` / `938857` | ✓ |
| spawn.interval | 6 | `grep -n 'spawn:' -A6 src/config/simulation-config.js` | `interval: 6` | ✓ |
| 主包净增 | 1,528 B | 算术 `1143581-1142053` | `1528`（减数旧包已被 vite 清空） | 算术自洽，减数**未复核** |
| 简报 > 4000 B | >4000 B | `wc -c` 简报 | `13425`（19:22 并发改写后） | ✓ |
| mesh 0 / 零快捷键 / 零仿真变化 | 成立 | 静态 diff + 关键守卫 | 无新增几何代码；51/51、266/0 全绿 | ✓（静态） |

---

## 五、结论（是否有条件可信）

**结论：有条件可信，P1 = 0。**

1. **产品侧无确凿缺陷**：`LABEL_TONE` 四态词表 / `labelToneSpec()` 关闭态换据 / `makeLabelSprite` 真实消费 / 消防燃气两处产品侧消费点 / Plane 与 5 类语义层不受影响 / main.js 改动范围 / 零影响 M3，均经逐位 `diff`、真实模块渲染指令、异源像素取证、线上 `test:live` 与 44/0 探针交叉验证。7 键治理表逐位未动、零 import、§25 表逐行一致、标准号真实。
2. **闸门数字无失实**：主包字节/sha、three chunk、213/213、348/0、4 个关键守卫、5/5、线上 44/0、线上=dist=暂存三方逐字节一致、sharecode、PROGRESS <64KB、截图字节，全部以命令输出复算一致。
3. **「回填前 320/18」经 19:03 备份快照独立复算归属成立**，18 项全落 ⑩-e 文档判据，无守卫自身缺陷混入；320→348 的断言数变化由 `if(row)` 条件断言展开解释，自洽。
4. **交付纪律无 B-6 同类缺漏**：BACKLOG 闸门补记已回填、无「待 C 阶段」占位；当日日志 / MEMORY / 自动化记忆 / PROGRESS / 设计文档 5s / §25 均以 mtime 证实回填在后，无预写；主引擎对 M2 红队「已派发≠已独立验证」如实登记，未冒充。
5. **不粉饰**：主引擎明确否认「实时告警联动」与「默认机位可读性达标」，未把 GB 2894 类别固有识别色包装成动态告警。

**「有条件」的条件**：
- 5 条 P2 均为**守卫判据 / 取证链薄弱项**，不阻断本轮交付，但削弱「文档防漂移四件套」与「渲染指令级取证」的自证强度（P2-1 宽式 needle、P2-2 零绘制覆盖、P2-3 恒假与两态漏检、P2-4 顶层冻结漏检、P2-5 备份缺 main.js）。建议下一轮收紧 needle 为「按列取值精确匹配」、给 `styleVerdict` 增补 `fill/stroke/fillText` 方法调用取证与 info/warn 两态、补顶层冻结断言、把 main.js 纳入本轮备份。
- 7 项未复核（见下节）中「build 220 模块」「本地探针 44/0」「归档零丢失六项校验」属**只读约束下不可复算的过程快照**，主引擎自述与可复算旁证一致但不构成本红队独立确认。

---

## 六、未复核项逐项标注

| # | 未复核项 | 原因 | 可复算旁证 |
| --- | --- | --- | --- |
| U-1 | `npm run build` 220 模块 | 实跑会改写 `dist/` 产物并刷新 mtime，违反只读约束 | 已核对 dist 主包 1,143,581 B / `6dc58db9…`、three chunk 851,598 B / `c1c1c611…` 与自述一致 |
| U-2 | 本地异源探针 44/0 | 需启动本地 dev server，只读 + 不启服务 | 线上探针 44/0 已实跑；`test:live` 5/5 已实跑 |
| U-3 | 回填前「320 通过」 | 文档已回填，当前磁盘只可复算 348/0；过程快照不可互算 | 用 19:03 备份独立复算「18 失败全落 ⑩-e」，断言数 338/348 自洽 |
| U-4 | 归档「六项校验全绿、零丢失」 | 复跑归档脚本会写盘，违反只读约束 | 归档脚本存在、PROGRESS 63,852 B < 64KB、`docs/progress-archive.md` 1,028,897 B 落盘 |
| U-5 | mesh 0 的运行时 mesh 计数 | 未做真机 mesh 计数 | 静态 diff：5 个源码文件无新增 `new THREE.Mesh`/geometry；主包净增 1,528 B 属预期 |
| U-6 | favicon HTTP 200（378 B） | `test:live` 5/5 未单独断言 favicon 字节，未单独取回 | 线上主包 HTTP 200 / 三方 cmp 一致；`deploy-stage` 复制 favicon.svg |
| U-7 | 16:14 基线主包 1,142,053 B（净增 1,528 B 的减数） | 旧包已被 vite 清空，磁盘无留痕 | 算术 `1143581-1142053=1528` 自洽；BACKLOG 114 行登记该基线 |

**附：审计期间并发改写记录** —— `BACKLOG.md` 294,751→299,809 B（19:12→19:30）、简报 11,309→13,425 B（19:14→19:22）；新增内容为 18:57 完成记录与「A 阶段补记 · M2 状态」，均如实登记、无占位、无冒充。本报告结论以各命令执行时刻磁盘状态为准。

---

*（本报告为独立只读证伪复核，未修改任何产品文件；唯一写入为本报告自身。）*
