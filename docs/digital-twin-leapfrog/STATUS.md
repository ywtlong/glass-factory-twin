# 数字孪生跨越式升级执行状态

## 文档信息

| 项目 | 内容 |
|---|---|
| 版本 | v1.2 |
| 日期 | 2026-12-04 |
| 基线提交 | `01fc02a` |
| 并行合并提交 | `40345c9`（第一批）/ `ab6b8bd`（第二批） |
| 当前阶段 | 可独立完成的代码模块完成；5 项未完成（DT-404 遗留已由 DT-408 清偿，DT-307 已落地）；发布验收受外部证据约束 |

## 总览

| 工作流 | 已完成 | 进行中/下一步 | 状态 |
|---|---|---|---|
| W0 工程基线 | DT-001～DT-010 | 无 | 完成 |
| W1 语义与仿真 | DT-101～DT-114（含 DT-105 确定性、DT-108 DES、DT-113 探针、DT-114 切换与演练、**DT-111 中空/夹胶工艺分支**） | 无 | DES/Shadow/切换/工艺分支完成 |
| W2 资产与渲染 | DT-201～DT-208、DT-210、DT-214（DT-204 为**程序化 fake-LOD**，`?lod=1` 启用、默认关闭） | DT-209、DT-211～DT-213（依赖真实资产/3DGS）；**DT-204 的 glTF「三档加载」因无资产未达成** | 管线与拾取完成 |
| W3 数据与校准 | DT-301～DT-310 纯逻辑 | 现场数据回放 | 代码完成、数据待接 |
| W4 体验与验证 | DT-401～DT-410 纯逻辑/面板 | 真人盲评与任务实验 | 面板已上线，外部实验待补 |

## 本轮并行分支

| 分支 | 任务 | 提交 | 测试 |
|---|---|---|---|
| `feat/dt-foundation` | DT-004 任务契约 | `32808f2` | 73/0 |
| `feat/dt-foundation` | DT-006 gate runner | `d2e8236` | 88/0 |
| `feat/dt-simulation` | DT-101/102/103 | `9cb473c` | 151/0 |
| `feat/dt-assets` | DT-201/202 | `27d2daf` | 174/0 |
| `feat/dt-calibration` | DT-302/303/304 | `c8caa85` + `547c10c` | 192/0 |
| `feat/dt-experience` | DT-401 | `3012d01` | 74/0 |

新增断言合计 **752**。

## 第二批并行分支

| 分支 | 任务 | 提交 | 测试 |
|---|---|---|---|
| `feat/dt-foundation` | DT-005 模块注册表 + main.js 增长冻结 | `22b87eb` | 52+39=91/0 |
| `feat/dt-release` | DT-007/008/009/010 制品、暂存、证据、回退 | `e16d421` + `6568585` | 54+51+33=138/0 |
| `feat/dt-simulation` | DT-104 确定性事件日志 | `56e38c9` | 86/0 |
| `feat/dt-assets` | DT-203 语义根 + 故障兼容 | `ad2c718` | 81+60=141/0 |
| `feat/dt-calibration` | DT-305 时长拟合与留出集 | `ef22462` | 149/0 |
| `feat/dt-experience` | DT-402/403 等待归因与瓶颈洞察 | `50baf5f` | 89/0 |

第二批新增断言 **694**；两批累计 **1,446**。

## 总闸门

| 项目 | 结果 |
|---|---|
| `test:all` | **268/268** |
| build | **246 模块**，`index-PDmNtL_-.js` 1,303,052 B |
| 本地浏览器哨兵 | **5/5**；运营面板探针 **12/0** |
| 合并冲突 | 16 个 oracle 文件 EOL add/add，已按主库 CRLF oracle 解决 |
| 产品 UI/几何 | 新增独立运营面板；`main.js` 未改；几何零改动 |

## 新增能力

### W0

- 任务契约 schema、模板、校验器、CLI。
- 通用 gate runner：G0/G2/G3/G4/G6/G8/G9 配置、超时、required/skipped、证据 JSON。
- 基线快照与基线闸门工具。
- DT-005：功能注册表、依赖校验、main.js 函数增长冻结策略与基线。
- DT-007～010：dist 全量制品 manifest、HTML 引用校验、deploy-stage 全资产复制、证据包、回退演练。

### W1

- `FactoryModel`：产线、设备、缓冲、工序、路线、稳定 ID。
- 模型校验：引用、路线无环、容量、devKey、旧八态。
- 确定性事件队列：同刻排序、负时间防御。
- 资源管理器：acquire/release、BUSY/DOWN/SETUP/CALENDAR/MATERIAL/CAPACITY、重复释放防御。
- EventLog：事件校验、seq、查询、环形缓冲、canonical digest、回放与 JSON 往返。

### W2

- AssetManifest：LOD 0/1/2、三角面递减、joints 一致、checksum、URL 校验。
- 屏幕高度 LOD 选级与滞回。
- AssetManager：依赖注入 loader、并发去重、取消、LRU、失败回退、字节预算。
- SemanticRoot：root/devRoot 解析、joints 闭包、外观根绑定、Equipment 故障兼容。

### W3

- CalibrationDataset / RawMeasurement / OperationObservation 校验。
- 零依赖 CSV 导入：BOM、CRLF/LF、分号、引号内逗号、表头映射、缺列。
- 清洗：时间、时钟质量、censored、中断拆分、返工关联、重复测量、排除归因。
- 拟合：均值/对数正态/经验 CDF、时间/订单留出集、WAPE/MAE/覆盖率、参数版本与适用范围。

### W4

- 真实度评分卡：六维权重、M/C 双分数、聚合、发布硬门禁。
- 运营洞察：等待原因聚合、可解释率、瓶颈排序、TopN 文案。
- 运行时面板：`src/dt-boot.js` + `src/ui/dt-ops-panel.js`，独立 module script，不修改 main.js。
- `what-if`：加设备/改节拍/改缓冲/改订单，输出吞吐/WIP/等待/瓶颈 delta。
- 数据来源标签：DEMO/FITTED/MEASURED/LIVE、超时降级、对外展示判定。
- 验收与实验：G0～G11 门禁、视觉盲评/用户任务/性能控制组汇总。

## 已发现的工程问题

### 1. `_attic` oracle 不是临时文件

基线提交把 `scripts/_attic` 当作 C 类临时文件排除，导致 15 个守卫在 worktree 中因缺 oracle 失败。按项目纪律“oracle 不得删”，已把测试引用的 10 个 `_bak-pdca-*` 目录和 `docs/live-sharecode.txt` 补入基线。

### 2. worktree 的 EOL 必须与主库一致

worktree 按 `core.autocrlf=true` 检出为 CRLF，而主库部分 oracle 为 LF，导致 9 个字节锁定守卫误报。最终以主库 CRLF 基线为准，合并冲突用主库 oracle 解决。后续 worktree 开发必须在任务契约中声明 EOL 口径。

### 3. 故障恢复材质残留

`device-fault.update()` 在强度降到阈值以下时直接删除故障，未把最后一帧 `emissive` 写回 0，材质会停在红色微光；`reset()` 又只扫活跃故障，扫不到已删除项。已在主库修复并补 2 条断言，`test-device-fault` **23/0**。

## 下一步

### 最高优先

1. 补外部证据（现场实测数据、真实扫描资产、5 人盲评、真人任务实验、真机 fps）—— DT-114 之后的代码项均受此项约束。
2. **DT-205**：EquipmentAssetBinder（joints/userData/显隐/剖视保持）。DT-204 的 LOD 运行时已落地，但**没有 glTF 资产**，Binder 的真实接线仍要等资产。

### 随后

1. W1：DT-105 ✅、DT-108 ✅、DT-109/110 ✅、DT-113 ✅、DT-114 ✅、**DT-111 ✅ 2026-12-07** —— W1 全部完成。
2. W2：**DT-204 ✅ 2026-12-07（程序化 fake-LOD，见下）**、DT-205 Binder、DT-206 PickProxy。
3. W3：**DT-301 ✅ 2026-12-07（台账 + 缺口清单 + 面板数据边界行，见下）**、DT-306 留出集评估、DT-308 回放。
4. W4：**DT-404 ✅ 2026-12-07（情景台账 + 可分辨判定，见下）**、**DT-405 ✅ 2026-12-07（四档来源可辨认 + 回退/降级可分，见下）**。
5. W3：**DT-307 ✅ 2026-12-07（参数发布与版本：逐参数三档计数，见下）**。

## DT-307 参数发布与版本落地（2026-12-07）

**WBS 验收句**：DEMO/MEASURED/FITTED 分明。

**改前事实（纪律 E 的教科书案例）**：仓库里同时存在三套参数机器，但**没有一处登记"当前跑的是哪一版、其中每个参数各是哪一档"**。

| 机器 | 提供什么 | 产品侧引用数（改前） |
|---|---|---|
| `config/vendor-params.generated.js` | 厂商样本推算值 | 间接使用 |
| `calibration/parameters.js` | 参数集 create/validate/publish/resolve + `deriveParameterVersion` | **0** |
| `config/param-basis.js` | 三档口径 DEMO/VENDOR/MEASURED + 降级链 | 间接使用 |

所以"分不清"不是文案问题 —— 是这份清单根本不存在。DT-405 的来源徽章回答得了"整体是几档"，
回答不了"这 6 个参数里有几个是编的"。

**实现**：`PARAM_MANIFEST` 逐参数登记（key / 中文名 / 单位 / 取值 / 档位 / 依据），
`buildParamRelease()` 输出三档并排计数 + `externalSafe` + `distinguished` + 披露文案。

| 参数 | 取值 | 档位 |
|---|---|---|
| 钢化炉节拍 | 85 秒/炉 | DEMO |
| 钢化炉每炉片数 | 2 片/炉 | DEMO |
| 切割产能 | 60 片/小时 | DEMO |
| 清洗入口缓冲 | 2 片 | DEMO |
| 钢化炉装载率 | 65% | FITTED |
| 功率因数（kVA→kW） | 0.8 | FITTED |

面板常驻行输出：`演示 4 · 拟合 2 · 实测 0 / 共 6 · 对外:不可展示` —— 这是**如实披露**，不是能力达成。

**两条硬约束**
- `externalSafe ≡ demoCount === 0`（param-basis 铁律三：含 DEMO 的整版不得对外展示）。
- `distinguished` = 登记合格 ∧ 三档归类完整 ∧ **至少一档有样本/现场依据** —— 第三条防"全演示也自称三档分明"。

**判据与变异体**：`scripts/test-param-release.mjs` **43/0**（切 `dt-boot.js` 源码段落包 `new Function` 求值，不手抄算法）；
`scripts/_mutants-dt307.mjs` **10/10 被杀**，还原逐字节一致。
修掉 3 处假绿：`new Function` 返回函数本体（漏调一次不报错、判据静默变 `null`）；恒真断言 `? true : true`；
M3 首轮存活（真实清单 4/2/0 让退化实现同样给 true，补"构造清单全演示"判据后才杀）。

**未达成（不得冒充）**：实测档为 0 是因为 `MEASURED_DATASET` 为空（事实，非占位）；
`FINAL-REPORT.md` 仍 fail。

## DT-408 缓冲口径落地（2026-12-07）

**背景**：DT-404 把「`setBuffer` 对任何读数零影响」登记为"模型缺口径、需跨模块决策"，
连续两轮未动。本轮先取证再决策，结论是**口径写反了**，不是缺实现。

**改前取证（拥堵工况：需求 200 片/h，切割产能 60 片/h）**

| 切割入口缓冲 | 吞吐 | 总等待 | 切割站等待 |
|---|---|---|---|
| 不限 | 42.353 | 4950 s | 4200 s |
| 2 片 | 42.353 | 810 s | 60 s |
| 6 片 | 42.353 | 930 s | 180 s |
| 20 片 | 42.353 | 1350 s | 600 s |

读数会变，"零影响"的说法直接不成立。真正失效的是**产品基线的清洗缓冲**：
清洗站利用率仅 0.75（上游切割已封顶 60 片/h，自身 80 片/h）⇒ 它根本没堆积，
任何缓冲都改不出差量。这也解释了为什么两轮都把它当"模型缺陷"——
缺陷在**诊断口径**（缓冲用在本工位而不是上游），不在"该不该有差量"。

**五项口径决策**（写入 `src/twin/what-if.js` 文件头，作为唯一实现依据）

1. 缓冲住在**上游出口 / 本工位入口**，限制的是"本工位能取到多少料"，不是"产出能堆多少"。
2. 缓冲**不改吞吐**：被缓冲挡住的料在上游等，设备负荷一点没变。
3. 缓冲**不降低等待，只会抬高等待**："加缓冲减等待"是对排队论的常见误解，
   那说的是**服务能力**（机台/节拍）；缓冲只决定料"在哪等"。
4. 缓冲 0 是物理特例：站内不能排队，等待 = 半台加工时长。
5. `null`（不限）与 `0`（不能排队）严格区分，绝不互相静默代替。

**同轮修的 3 个真缺陷（全部自查发现，不是读代码发现的）**

| # | 缺陷 | 症状 | 修法 |
|---|---|---|---|
| 1 | 分段口径错 | 未满载的清洗站继承了上游 138 片/h 的堵塞量，诊断判"上游堵塞 100%" | 只有**本工位过载**才产生自身堵塞；未满载站 `overloaded=false` |
| 2 | 字段在中间层被吞 | `inflowPerHour` 内部算了、进 row 了、**没进对外输出** ⇒ 诊断恒判"无流入" | 输出补齐（与 `normalizeResource` 吞 `label` 同病，本项目第二次） |
| 3 | 老思路不守恒 | 站外那一截被直接截掉，料凭空消失 | 判据改为「站内 + 站外 = 总积压」 |

**判据与自证**

- 新增 `scripts/test-what-if-408.mjs` **34/0**（产品侧接线 / 方向律 / 零缓冲 / 上游不堵诊断 / 排队守恒 / 反向自证）。
- `test-what-if` **53/2 → 55/0**：两条既有断言在新口径下仍成立 —— 换据没有削弱正向断言。
- `test-what-if-scenarios` **74/0**：把写死的 `−750s` 换成**同源反算**（产品基线新增切割缓冲 2 片，
  切割站等待 180 s → 60 s，差值随之变化；写死会让"改了基线不知道"）。
- 反向自证 `scripts/_dt408_reverse.mjs` 两组变异分别判红 **4 条 / 2 条**，
  两份源码按存档还原后 sha 逐字节一致、还原后复跑全绿。
- `test:all` **294/294**；build `index-ywzjNYRw.js` 1,551,759 B；
  mesh **5,199 / IM 970 / 实例 10,526**（纯逻辑，**零几何增量**）。

**未达成**：服务强度 ρ 取"积压流入"（与 M/D/1 保守口径一致），未做取值敏感性分析；
`MEASURED` 实采、5 人盲评、真人任务实验、真机 fps 仍未提供。

## DT-405 落地口径（2026-12-07）

WBS 验收句「实测/演示可辨认」。改前不成立：`data-source-label.js` 把 `label.level` 经 `toLowerCase()` 压成 `demo` / `measured` 二值，`FITTED`（厂商样本拟合，rank 1）与 `DEMO`（纯演示，rank 0）落到同一个 `demo`，`MEASURED` 与 `LIVE` 同样合并；面板徽章文案另写死「演示观测」。客户只能看到两档，分不出"拟合出来的"与"纯编的"。

四项改动：

1. **四档可辨认**：`SOURCE_LEVELS` 四级（`DEMO`/`FITTED`/`MEASURED`/`LIVE`）各自落到徽章的 `data-level` 与专属色档（`--scada-*` 语义变量），中文标签直出，不再压档。判据是 `seen.size === 4` ——「四档互不相同」才是"可辨认"的机器定义，「文案非空」是恒真判据。
2. **回退与降级分离**：`degraded` 保持原口径（最终等级 ≠ 声明等级），分辨交给新增的 `degradedKind`：`FALLBACK`（来源标识认不出来，fail-closed 到 DEMO）/ `DEMOTE`（LIVE 超时降 FITTED）/ `NONE`。两者披露文案不同，回退有专属句「来源标识不可识别，已按演示数据回退」。把回退也算成降级会让"数据过期"与"来源不可信"混在同一个布尔里。
3. **单一事实源**：`dt-boot.js` 提 `DATA_SOURCE_MODE` 常量与 `buildSourceLabel()`，异常时 **fail-closed 成 UNKNOWN**（不得回落成 DEMO 冒充演示数据）；面板只渲染，不自行推导等级。
4. **面板来源节**：常驻「数据来源」行给出 `来源等级` + `可信度` + `对外可否展示`，使"演示数据不得对外"这条纪律在界面上有落点，而不只写在文档里。

同轮修 2 个真缺陷（均由真机探针 / 线上 DOM 核查抓到，非自查）：面板新增来源行后总高 717px、可用区仅 626px，`bottom` 锚定浮动层向上溢出 91px 把标题栏顶出视口，改为同源 `--dock-h` 算式封顶 + body 滚动 + 矮视口摘要条；`operations-insight.js` 的 `buildSuggestions` 仍用 `top.resourceId`，面板底部一直显示英文资源码 `LAMINATING`。

未达成：本轮**不提供 MEASURED 实采数据**，面板显示的「演示数据 / 可信度 2.5% / 对外:不可展示」是如实披露，不构成能力达成。5 人盲评、真人任务实验、真机 fps 仍待外部提供。
## DT-404 落地口径（2026-12-07）

WBS 验收句是「3 次点击完成场景」。这句话有两半，**改前只验了前一 半**：

- **点得完**：三个按钮存在、能点、有回执 —— 一直成立；
- **看得出**：点完之后数字要**真的变** —— 改前**不成立**。

**改前取证（真实数字）**：`WHATIF_BASELINE` 的订单需求 20 片/小时，线产能
`3600 / 85 ≈ 42.35` 片/小时（钢化炉是瓶颈）。需求低于产能 ⇒ 吞吐被封顶在需求，
三个情景（钢化炉+1 / 换型-20% / 清洗缓冲+2）跑出来**全是 `吞吐 +0% / 等待 0`**。
客户看到的就是"按钮没反应"。

**本轮做法**：

1. 基线需求 20 → **200 片/小时**（≈4.7 倍产能，贴近"订单压满产线"的真实工况）。
   改后三个情景读数：钢化炉+1 → 吞吐 **+41.67%**；换型-20% → 等待 **−750 s**；缓冲情景仍同值（见下）。
2. 新增 `src/twin/what-if-scenarios.js`：`demandBound()`（识别需求受限——本轮缺陷的根因探针）、
   `scenarioResolution()`（差量三态：变了 / 没变 / **基线为 0 无从比较**）、
   `auditScenarios()`（逐情景台账）、`describeAudit()`（中文摘要）。
3. 面板常驻「情景台账」行：`情景台账:2/3 可与基线区分` + `钢化炉 +1✓ · 换型 -20%✓ · 清洗缓冲 +2✗同值`。

**同轮修掉的 4 个真缺陷**（都不是自查出来的）：

| # | 缺陷 | 怎么被抓到 |
|---|---|---|
| ① | `classifyDelta` 漏容差兜底 → `Math.abs(x) > undefined` 恒 false，**所有**差量被判 flat | 守卫 [1] 段 |
| ② | 面板 `pct(v.pct * 100)` 二次换算 → 显示「+4167%」「-1515%」 | 真机探针 |
| ③ | `REASON_LABELS` 缺 DT-111 分支码 → 面板显示英文 `BRANCH_UNKNOWN_TYPE` | 真机**截图** |
| ④ | `normalizeResource` 丢掉 `label` → 「当前瓶颈」显示 `LAMINATING/CUTTING/EDGING` | 线上 DOM 核查 |

**必须说清的诚实边界**：

1. **`setBuffer` 对任何读数零影响**。`waitSec` 只由 `queueRate` 派生，而瓶颈上游
   恒有 `inflow ≤ 自身产能` ⇒ `queueRate` 恒 0，改 buffer 不改任何数字。
   这是**模型口径缺陷**，修它要动 `computeScenario` 的排队语义（跨模块决策），
   本轮**不改**，只在台账与面板文案里如实标"与基线同值，请勿当作有效结论"。
   原有 `test-what-if` 51 条只验了 `setBuffer` "被记录"，没验它"有影响"。
2. 「3 次点击」是**自动化探针口径**（探针真鼠标点了 3 次），不是真人任务实验。
   DT-407 的真人指标仍未做 —— 不得用本轮的探针结果冒充。
3. 台账只在 boot 时算一次。当前没有任何运行时改写 `WHATIF_BASELINE` 的入口，
   所以不会过期；但这一点**没有判据锁死**，已登记为下一轮红队攻击面。

## DT-301 落地口径（2026-12-07）

WBS 验收句是「字段、样本、来源、缺口清单」。**四项已全部落地**，但**结论是不利的那一面**：

- 台账 `src/twin/data-availability-ledger.js`：7 条数据源（5 条现场 + 厂商样本 + 仓库演示配置），
  逐条声明 `kind / state / reason / covers / fields / requiredFields / sampleCount / spanHours / supports`。
- 现场来源可用 **0 条**；覆盖 **0/14 道工序**；DT-305/306/307/308 **0/4 可执行**；
  未闭合缺口 **5 条**，按「解锁任务数降序」排序，首项 = **MES 过站流水（缺 pieceId）**，解锁 3 项任务。
- 判定 = **NONE**，`ok=false`，告警码 `NO_FIELD_SOURCE / COVERAGE_ZERO / TASK_NOT_READY / GAPS_OPEN`。
- 产品侧消费：运营面板新增常驻「数据边界」行（等级 / 覆盖 / 待办就绪 / 下一缺口），
  `window.__DT_OPS__.dataBoundary` 同步暴露；面板不自己算覆盖，单一事实源在 dt-boot。

**必须说清的诚实边界**（不得在对外材料里省略）：

1. 面板显示的等级是 **NONE**，不是"通过"。DT-301 的交付物是「把缺口说清楚」，不是「证明数据够用」。
2. DT-307「参数发布与版本」**已落地（2026-12-07，见上）**，但按设计**只靠厂商样本 + 演示配置**，
   现场数据再多也到不了「实测档 > 0」；这是 WBS 的真实依赖，不是缺陷（守卫 ④ 段对此有专门断言，防止用错口径自证）。
3. `MEASURED_DATASET` 仍为空；台账里的 `sampleCount: 0` 是事实，不是占位符。

## DT-204 落地口径（2026-12-07）

WBS 验收句是「三档加载、joint 一致、落地正确」。**已落地部分**：

- `asset-manifest` 选级（屏幕高度 >35% → LOD0 / 12%~35% → LOD1 / <12% → LOD2）、
  `lod-controller`（`maxLod0=1` @medium、`dwellMs=300` 最小驻留）、
  `lod-projection`（纯逻辑零 THREE）、`lod-runtime`（装配 + 写 visible）、
  `lod-boot.js`（旁路入口，`?lod=1` 才启用）。
- 真机探针 `probe-lod-live` 本地/线上各 **40/0**；单测 `test-lod-runtime` **181/0**；
  变异体 **19/19 全杀**。

**必须说清的两条诚实边界**（不得在对外材料里省略）：

1. **无 glTF 资产**。项目是程序化建模，不存在「LOD0/1/2 三份外观」。实现的是
   **程序化 fake-LOD**：按零件构造顺序 100%/55%/22% 分成三组塞进三个容器，靠容器开合
   表达档位。面板如实标注「程序化 fake-LOD（无 glTF 资产，按零件比例分组）」。
   WBS 字面的「三档加载」在资产意义上**未达成**。
2. **默认关闭**。`enabled=false`，只有 `?lod=1` 才生效，改前场景零副作用。

**本轮修的真缺陷**：`disable()` 早先一律 `root.add(part)`，把零件从静态中间层组里拔出来，
层组显隐（同一时刻只显示一档静态件）彻底失效 ⇒ 停用后 52~84 件「本应隐藏却被打开」。
现改为按 `origParent` 原位归位。判据用「另开 `?lod=0` 独立页面」采改前结构签名
（设备 key|零件名|父链名字路径 多重集，513 种），避开「oracle 与被测对象同源」的假绿。

## 未完成项

### 代码项

- DT-105 ✅（2026-12-05）：生产路径 `Math.random` 清零，种子子流 + `reseed()`。
- DT-108/109/110 ✅（提交 `0530879`）：钢化线 DES、LegacyFlowAdapter、Shadow 对照。
- DT-113 ✅（2026-12-06）：`scripts/probe-des-live.mjs`，本地/线上各 31/0；同轮修掉 "DES 结论零消费"、"T+1.35 s 跑空停转"、"按墙钟判在跑" 三个缺陷。
- DT-111 ✅（2026-12-07）：中空/夹胶工艺分支落地。工艺链 **8 站 → 14 道工序**（主线前 7 + 中空 3 [立洗/铝框合片/自动打胶] + 夹胶 3 [合片/真空辊压/高压釜] + 合并 1），两条支线在入库合并回主线。`steel-line-model` 导出 `chain`/`branchRanges`/`mergeStartIndex`/`branchAt()`/`branchOfOrderType()`（未声明类型返回 null，**fail-closed**）/`enterBranch()`；`des-runner` 新增分支门 `branchAllows()`、`skipForeignBranches()`、`reroute()` 改判即时校验，事件留痕 `BRANCH_SKIPPED`/`BRANCH_COMPLETED`/`BRANCH_REJECTED`。同轮修 **5 个真缺陷**（opIndex 越界 / 资源未注册 / 出口缓冲自拼 / `undefined` 与 `null` 判别冲突 / 按"下一站"判定导致 lead 无限回流）与齐套门语义。闸门 `test-steel-line-des` 105→**151/0**、`test-des-shadow` **85/0**、`test:all` **288/288**、变异体 **8/8 全杀**、真机探针 `probe-branch-live` **21/0**（含反向自证）、mesh **5,199 不变**（纯逻辑）。
- DT-114 ✅（2026-12-06）：三道门（平台/影子/确定性）+ kill switch（Ctrl+Shift+D / 面板 / `?des=`）+ 回退演练；`test-mode-switch` 105/0、变异体 11/11、`probe-mode-switch` 本地/线上各 60/0。**注意**：des 仍未成为默认生产模式 —— 影子门因 `LEGACY_KIT_ROLE / LEGACY_ORDER_SET / LEGACY_PIECE_EXTRA` 三类阻断差异持续为红，产品**如实退回 legacy 并在面板写出原因**。这是当前真实状态，不是遗漏。
- DT-209/211/212/213：依赖真实扫描/CAD 与 3DGS 资产，代码管线已备但资产未产。

### 外部证据

- 现场实测数据（至少一个真实班次）未接入。
- 5 人视觉盲评未做。
- 真人用户任务实验未做。
- 线上发布与线上探针未执行。

最终验收状态由 `scripts/dt-final-acceptance.mjs` 生成，当前为 **fail**，阻断码 `GATE_FAILED / SCORECARD_MISSING / VISUAL_MISSING / USER_TASKS_MISSING`，不冒充通过。

## 验收句补齐记录

| 日期 | 项 | 说明 |
|---|---|---|
| 2026-12-08 | DT-208「油污」 | WBS 验收句「玻璃/金属/橡胶/地面/油污/标识」中的「油污」此前产品侧零消费；本轮补 `src/core/pbr-three-bridge.js`（描述符→three 材质映射）+ `src/factory/floor-stains.js`（1 个 InstancedMesh / 5 实例，锚在设备占地外侧）+ `src/stain-boot.js`（旁路入口）。守卫 `scripts/test-pbr-consumption.mjs` 48/0 + 变异体 6/6；真机取证 27/0（真射线）+ 17/0（逐实例像素）。仍零消费：`concrete_floor`（现有地坪更精细，接入会降级）/ `aluminum` / `glass_coated`。 |
| 2026-12-17 | DT-208「玻璃/金属」 | 第 7 轮接入 `glass_coated`（`edge-defilm.js`）+ `aluminum`（`butyl-coater.js` / `frame-bender.js`）；真机 `probe-pbr-slots.mjs` 14/0（改前基线 2/7）；守卫 `test-pbr-slots-consumption.mjs` 第 8 轮补 12 槽全表审计（消费槽 3 / 零消费白名单 9 含理由）**59/0**。**仅 `concrete_floor` 仍零消费**（接入会降级，保留）。 |

## 收敛判定（2026-12-08）

**项目进入维护态。** 代码级改进空间已收敛，剩余待办全属外部证据阻塞或 P2 技术债。
判定依据、候选池穷尽核查表、维护态运行规则见 `CONVERGENCE-2026-12-08.md`。

- DT-308 钢化线回放：`replay.js` 代码早已实现（缺口 0），但**缺真实班次**（04 §16 硬验收项）⇒ EXT-01 阻塞，不实施。
- 用户 2026-08-19 点名的 8 个动态真实感维度**全部已有实现**（U-01~U-10 闭环）。
- 收敛时基线：`test:all` 296/296、`test:live` 5/5；`FINAL-REPORT.md` 仍 **fail**（4 类阻断未关闭）。
- 解锁条件：用户提供 EXT-01~EXT-04 任一外部输入，或点名 ⑩ / U-14 立项。
