# 建模真实性系统分析报告

> **生成日期**：2026-09-28
> **范围**：`glass-factory-twin` 全部代码（src 七大层 176 个 .js，约 57,000 行）与真实性相关文档
> **方法**：代码级梳理 + 已有三批专项（U-13 溯源 / reality-upgrade-plan / A1·A2·A4）结论整合 + 真实性五级模型（L0~L4）统一评估
> **用途**：为后续代码修改提供**明确依据**（现状诊断 + 问题清单 + 优先级排序的改进建议）

---

## 0. 执行摘要

**核心结论：项目的"建模真实性较差"这一判断必须拆解** —— 它**不是单一维度的问题**：

| 层 | 现状 | 一句话结论 |
|---|---|---|
| **几何/设备层（L1 出处）** | ✅ **已达高水平** | 47 台设备 34 台有官方溯源，20 个 MP 批次已做到**结构级一致 + 关键部件齐备**（评级 B+~A） |
| **形态层（L2 结构拓扑）** | ⚠️ 大部分达标 | 多数设备形态正确，仅个别泛化（worker / finished-goods / 转序类为 B） |
| **行为层（L3 时序与参数）** | ❌ **主缺口** | 单机动作基本是"演示级节奏"，与官方参数的对照**尚未系统化**（A1 刚起步） |
| **系统层（L4 因果与量级）** | ❌ **主缺口** | 产线级物料流因果、异常传播、返工路径、数据量级（良率 / OEE / 能耗）**未系统化** |

**建议主线**：**不要继续"补设备/补构件"**（边际收益已极低），而是**让已有设备"动起来像真机、数据像真厂、流程像真流程"** —— 即把迭代重心从 L1/L2 转向 **L3（行为）与 L4（系统）**。

这一方向与既有 `authenticity-iteration-plan.md` 的 **A1~A5 路线图**完全一致；本报告的作用是：**更新"已完成进度"、把"剩余待做"整理成一份可执行的优先级清单**。

### 改进进度（截至 2026-09-29，按 §5 优先级执行）

| 项 | 状态 | 实测 / 说明 |
|---|---|---|
| **P0-0 累计耗电量纲** | ✅ **已修复** | `÷1000 → ÷3600`（`data/kpi.js`、`data/energy.js`）；空载 88 kW × 1 h 累计由 **≈317 → 88 kWh** |
| **P0-0 双合格率口径** | ✅ **已修复** | `defectRate 0.025 → 0.06`（`simulation-config.js`）；良率实测 **93.3%**，与质检链 94% 同源 |
| **P0-② 清切割火花** | ✅ **已完成** | `cutting-machine.js` 粒子系统 + `CUTTING.sparks` 配置 + `main.js` 消费点 + `cut-trace.js` 死代码一并清理 |
| **P0-① A1 参数对齐** | ✅ **已完成** | 清洗机 / 下片台 / 折弯机 / 钻孔机四台 spec 落配置；台账 §6 的 24 组"已取证待对齐" → **已对齐** |
| **P1-③ 数据层剩余** | ✅ **已完成** | 高压釜解耦（夹胶在制数驱动）/ 质检未检不放行 / 炉温阈值（实测取 4℃）/ **OEE 因果化**（A 满产 0.95 vs 全停 0.57；P 由速率驱动）/ **能耗负载率**（1 片 212 kW vs 16 片 408 kW）/ **AGV 需求驱动**（空线只巡航不装卸） |
| **P1-④ A3 返工路径** | ✅ **两轮均完成** | **三类缺陷分流转工**（崩边→磨边 / 露点→中空重做 / 气泡→夹胶返釜）；**约束按缺陷区分**（"钢化不可逆"仅约束磨边/抛光类，合片/蒸压类不受限）；**降级路径**（外观类降级 vs 功能性失效报废）；**合格率双指标**（一次 + 最终，差值即返工增益） |
| **P2 · L2 形态补齐** | ✅ **已完成** | **两个 B 级模块补齐**（worker：帽色按岗分 + 反光条/背心 + 防割手套/护臂；finished-goods：打包带 4 条 + EVA 方块垫片 + 易碎/向上标 + **倾角 8°→5.5°**）；**顺带修复既有几何缺陷**（层高 1.15 < 垛高 1.6 → 同座架上下层垛重叠，已修 `tierH=1.75`） |
| **P2 · A5 人因与安全联锁** | ✅ **已完成** | **停机联锁链闭环**：玻璃冻结（既有）+ **人员停手**（急停期传空活动度）+ **操作站急停按钮按下态**（`setEstopPressed`，依 GB/T 16754-2021 / ISO 13850"机械锁闩、手动复位"）；三者**同源同一个 `_lineHeld`** → 天然一致。班制联动链已验证（人员可见性/AGV 速度/照明/能耗基准/交班报警） |
| **P3 · 残留无依据常数清库** | ✅ **已完成** | **定员单一事实来源**：班次定员 `14/11` 由 `production-data.js` 裸常数 → 上收 `SIM.shifts[*].headcount` + `SIM.headcountBasis`，`shifts()` 改为**派生读取**（缺配置回退同值）；**量纲性质拆分**（总量=编制人数·量级符合 / 早:晚比例=演示设定）；**口径区分**（编制人数 ≠ `factory-layout WORKERS` 当班现场在岗，二者不应相等）；顺带修 `schedule.js` 文档串 `SIM.schedule → SIM.shifts`。其余 A4 待办经审计**均已在原批次修完**（仅"注明即可"档） |

> **P0 ~ P3 全部完成**（P0-0 → P3）｜ 全量回归 **183/183 全绿 · 0 失败** · build ✓ `index-m0Qiwr_Q.js` · 备份 `scripts/_attic/_bak-a5/`

---

## 1. 项目与建模概览

### 1.1 项目定位
玻璃深加工厂**数字孪生演示**（单页 Web 应用）：Three.js 构建三维厂区（五条产线 + 物流 + 仓储），`main.js` 驱动状态机与采集，UI 面板（KPI / 设备监控 / 订单看板 / 温度 / 报警）展示"实时生产"。配有 node 无头测试体系（约 180 项测试）。

### 1.2 代码规模与分层（实测）
| 层 | 文件数 | 行数 | 职责 |
|---|---|---|---|
| `src/factory/` | 61 | 24,311 | **设备建模主体**（三维几何/材质/贴图） |
| `src/fx/` | 46 | 16,157 | 环境/特效/环境细节 |
| `src/config/` | 5 | 9,843 | **配置集中**（设备/布局/仿真参数） |
| `src/simulation/` | 23 | 4,579 | 状态机/调度/工艺/异常/质检 |
| `src/data/` | 9 | 1,898 | KPI/设备监控/订单看板/报警 |
| `src/ui/` | 21 | 4,379 | 面板/DOM 组件 |
| `src/core/` | 11 | 635 | 渲染/工具 |
| **合计** | **176** | **~57,800** | |

五条产线：**切割线 → 磨边线 → 钢化线 →（分流）中空线 / 夹胶线**。

### 1.3 已有的真实性资产（**评估现状时必须计入**）
| 资产 | 文件 | 状态 |
|---|---|---|
| **U-13 建模溯源专项** | `docs/modeling-provenance.md` | ✅ **已整体收官**（2026-09-19，MP-01~22 全完成） |
| **真实性提升计划**（差距/阶段） | `docs/reality-upgrade-plan.md` | P0~P2 阶段**大部分已落地** |
| **真实性迭代方法与路线图 v2** | `docs/authenticity-iteration-plan.md` | 提供**五级模型**与 **A1~A5 路线图** |
| **参数对照台账** | `docs/authenticity-params.md` | §1~§5 已判定 + §6 已取证 24 组 + §8 A4 对照 |
| **A1 参数对齐 / A2 中空齐套 / A4 数据层** | 台账 §8 + PROGRESS | ✅ A1·A2·A4 已完成**起步批** |

**关键事实**：阶段计划（reality-upgrade-plan 的 P0~P2）对应的模块**大多已建成** ——
`conveyor-bridge.js`（过桥输送）、`transition-conveyor.js`（过渡输送）、`laser-marker.js`（激光打码前移）、`harp-rack.js`（理片笼）、`merge-table.js`（汇流排片台）、`overhead-crane.js`（取片车）、`air-station.js`（空压站）、`water-plant.js`（水厂/三级沉淀）、`scrap-bin.js`（废料箱）等**均已在位**。

→ **结论："缺设备/缺构件"已不再是主要矛盾。**

---

## 2. 建模实现方式与数据流（代码级）

> 本节由两个并行代码梳理结果整合而成：`src/factory/`+`src/config/`（建模层，61+5 文件）与 `src/simulation/`+`src/data/`（仿真/数据层，23+9 文件）。**全部为代码级事实，附文件与行号。**

### 2.1 建模模块清单（按功能分组，61 模块全量）

`src/factory/` 全部 61 个模块按功能分 8 组：

| 组 | 数量 | 模块（文件名） | 主流建模方式 |
|---|---|---|---|
| ① 切割/磨边线 | 6 | `cutting-machine` `laser-marker` `break-table` `measuring-table` `edging-machine` `washing-machine` | 基础几何组合 + 实例化激光针 |
| ② 钢化线 | 5 | `tempering-uptable` `tempering-furnace` `quench-section` `down-table` `hst-furnace` | 基础几何组合 |
| ③ 中空线 | 9 | `edge-defilm` `vertical-washing` `ig-light-table` `spacer-station` `frame-bender` `molecular-filler` `butyl-coater` `ig-press` `ig-out-table` | 基础几何组合 + 实例化激光针 |
| ④ 夹胶线 | 6 | `lami-washer` `lamination-room` `vacuum-press` `autoclave` `laminate-trimmer` `glue-machine` | 基础几何组合 |
| ⑤ 物流/仓储 | 6 | `agv` `agv-charger` `asrs-warehouse` `loading-system` `loading-cart` `finished-goods` | 几何组合 + 实例化（IM 货架/货位牌） |
| ⑥ 缓存/转运 | 5 | `harp-rack` `merge-table` `scrap-bin` `conveyor-bridge` `transition-conveyor` | 程序化铺排（按参数循环） |
| ⑦ 环境/建筑 | 9 | `building` `factory-doors` `environment` `environment-details` `floor-reflect` `decals` `safety-markings` `visitor-walkway` `operator-console` | 基础几何组合 + 实例化（铆钉/挡风墙） |
| ⑧ 辅助/配套 | 7 | `air-station` `water-plant` `cooling-tower` `fire-safety` `layout` `materials` `worker` | 基础几何组合；`materials` 为材质库 |

**建模手法分布**（关键事实）：① **基础几何组合**（Box/Cylinder/Sphere 拼装）约 70%；② **程序化铺排**（按配置参数循环生成辊道/货架/风刀/喷嘴/警示灯）约 20%；③ **实例化渲染**（InstancedMesh）约 15% —— 玻璃针簇、铆钉、锥桶灯串、货位牌、挡风墙，显著控制 drawCall；④ **CanvasTexture 贴图**用于表盘/数显/看板/铭牌/WMS。**全程序化几何，无外部网格导入**。

### 2.2 配置体系与参数流向

`src/config/` 5 个文件的职责边界：

| 文件 | 职责 | 典型内容 |
|---|---|---|
| `factory-layout.js` | **静态**世界位置/朝向/层级/材质色 | 设备 pos/ry、厂房分区、设施占位 |
| `equipment-config.js` | **动态/动画**参数（关节行程/角度/转速） | 设备局部 pos、运动参数、spec 段 |
| `simulation-config.js` | **业务/生产**参数 | 状态机、工艺时长、KPI、订单模板、班制 |
| `scene-config.js` / `rendering-config.js` | 全局渲染/灯光/相机 | — |

**三条完整数据链路**（参数如何从配置流到模型与面板）：

1. **AGV**：`factory-layout.js`（AGV_PATH 巡线路径）→ `simulation/agv-nav.js:38-46`（折返状态机）→ `main.js` 每帧驱动 3D 关节 → `collectDevRaw` 供值（速度/加速度/导航精度）→ `device-monitor.js` 面板行。
2. **钢化炉温度**：`simulation-config.js`（tempCurve 温度曲线参数）→ `data/temp-curve.js`（4 区炉温 = 设定 − 吸热 + sin 漂移）→ `main.js:4107` 每帧 → 温度曲线面板 + 发热丝亮度 + `collectDevRaw`。
3. **材质**：`factory/materials.js`（单例材质库，frostedGlass/paintedMetal 等）→ 全厂所有模块共享（控制材质实例数）。

### 2.3 仿真与业务数据流（simulation + data 共 32 文件）

**每帧主链**（`main.js:4069-4152`）：

1. **玻璃流转**：异常停机判定 `_lineHeld`（4069）→ `scheduler.drip(glassFlow, time)` 下发订单片（4074）→ `glassFlow.update(delta)` 补片+到点迁移（4078）→ `st = glassFlow.stats()`（4084）→ `conveyor.update` 视觉投影（4152）。**急停/堵片期 drip 停发且 update(0) 冻结**。
2. **温度链**：`perState['钢化']` + `temperLoadOf()`（按厚度加权，3756）→ `tempSim.update`（4107）→ 各区炉温 → `collectDevRaw().furnace`（3808）→ 设备面板与报警。
3. **KPI/能耗链**：`st` + `takeDefectQuota()` → `kpiSim.update`（4087，完工逐片判合格、功率求和、A×P×Q）→ KPI 卡；`perState` → `energySim.update`（4101，电/气/水三表）。
4. **订单→交付链**：`placeOrder`（套料→下发队列，scheduler.js:150）→ drip 到点建片 → 状态机流转 → `refresh` 按 lead 片计完工件（223）→ `OrderBoard.snapshot` 进度（order-board.js:45）→ 质检链 → `shipping.update` 集货发运（main.js:4131）。
5. **telemetry 采样链**：`DemoTelemetrySource` 直读各模拟器实例（main.js:1195-1230）→ 0.25s 节流采样（4266）—— **"接口值 = 面板值"同源同帧**。

**关键引擎**：状态机 `glass-sim.js`（8 态流转 + 齐套门 lead/mate）、调度 `scheduler.js`（套料 + 在制上限 cap=20 + 换型锁）、工艺 `production-data.js`（拟真中枢，seed 20260819）、异常 `anomaly-engine.js`（4 类异常源 + 缺陷配额）、质检 `qc-chain.js`（4 站过站质检）、KPI `kpi.js`（双口径产量/良率/能耗/OEE）、设备监控 `device-monitor.js`（**27 台**设备定义表）。

### 2.4 核心建模/仿真逻辑（代表）

- **状态机推进 = 纯时长驱动**：每片 `stateT += delta`，达 `stageDuration` 即迁移（`glass-sim.js:310`）；钢化段可按厚度由 `procParams.forState('TEMPERING')` 动态计算（`process-params.js:41`）。**无事件/资源竞争模型**。
- **齐套门（中空 2 片=1 件）**：`createPiece` 自动补建 mate 共用 kitId（`glass-sim.js:126`）；TEMPERING 分支前查 `kitReady`（269）；统计双口径 finished/unitsFinished/wipUnits（204）。
- **调度与在制上限**：`wipUnits >= SIM.spawn.cap(20)` 停发（`scheduler.js:199`）；换型锁 `holdUntil` 阻断下发（200）。
- **能耗 = 二元开关求和**：`kw = base + Σ(工位有在制>0 × 单台功率)`（`kpi.js:133`）—— **1 片与 16 片功耗相同**。
- **质检链**：状态序号 ≥ 检测点即检一次，`passRate=0.94`（`qc-chain.js:85`；`production-data.js:344`）。

### 2.5 示意性建模点（代码级，分 4 类，含物理失真 ⚠️）

**A. 简单几何代替复杂结构**（可接受的 LOD）：
- `autoclave.js:245` 平底封板代替半球封头；`break-table.js:127` 仅 12 孔代替密布气孔；`vacuum-press.js:221` 真空袋 5×3 点阵示意吸附；`worker.js:63` 低多边形人形（半球头+Box 四肢）。

**B. ⚠️ 动画代替物理过程（含物理失真）**：
- **`cutting-machine.js:22` "切割火花"** —— **玻璃冷加工实际无火花，纯演示效果添加，属明确物理失真**（且 `equipment-config.js:154` 有 `CUTTING.sparks` 配置）。
- `conveyor-bridge.js:23` 过桥玻璃**不进状态机**（玻璃幻影贴桥体滑动）；`laser-marker.js:44` 激光打标绿锥脉动、**无刻痕**；`vacuum-press.js:222` 真空袋**不收缩**。

**C. CanvasTexture 贴图代替实体**：`butyl-coater.js:116` 铭牌、`ig-press.js:150` 表盘、`ig-out-table.js:112` 胶桶数显、`finished-goods.js:360` WMS 看板、`equipment-base.js:52` 设备铭牌 —— 面板信息**用贴图渲染而非真实数据绑定**（部分已改为动态数据，如 WMS/KPI）。

**D. 与真实形态差距明显**（演示简化）：
- `building.js:77` 厂房外壳半透明（便于观察，已注明）；`operator-console.js:88` 悬空六边形控制台（无支撑）；`environment-details.js:210` 锥桶灯串电气不规范；`fire-safety.js:160` 红黄路缘当消防水位标识。

### 2.6 ⚠️ 仿真逻辑失真（代码级，按严重度排序）

> 前 2 项是**真实 bug**（不只是演示失真），**应优先修复**。

| # | 失真 | 位置 | 性质 |
|---|---|---|---|
| **D-1** | **累计耗电量纲错误**：`energyKwh += (kw/1000)*delta` —— kW·秒 ÷1000 ≠ kWh（**应 ÷3600**），**累计能耗偏大 3.6 倍** | `kpi.js:141` + `energy.js:73` | ⚠️ **真实 bug（量纲错）** |
| **D-2** | **双合格率口径矛盾**：KPI 良率 `defectRate 0.025`→≈97.5% vs 质检链 `passRate 0.94`→94%，同屏可能同时出现 | `simulation-config.js:433` vs `production-data.js:344` | ⚠️ **口径矛盾** |
| D-3 | 能耗二元化：1 片与 16 片功耗相同，无负载率曲线 | `kpi.js:137` | 失真 |
| D-4 | OEE 的 A/P 为 sin 波，与真实停机/节拍无因果 | `kpi.js:146/154` | 演示级 |
| D-5 | 炉温报警阈值宽松：+15℃ 才报警，而 dip 最大 9℃ → **几乎永不触发** | `main.js:3811` vs `simulation-config.js:523` | 失真 |
| D-6 | 高压釜工艺与玻璃流转解耦：釜按 `simT%total` 空转，与是否有玻璃入釜无关 | `process-params.js:54` | 失真 |
| D-7 | AGV 物流与生产无因果：装卸事件固定点位交替，不响应真实产线取送需求 | `agv-nav.js:204` | 失真 |
| D-8 | 质检/发运兜底放行：未过质检链的玻璃**视为合格照样打包发运** | `shipping.js:44` | 失真 |
| D-9 | 高压釜周期压缩 ≈1:54~1:81（已加 `timeScaleNote` 声明） | `production-data.js:295` | 有意（已声明） |
| D-10 | 固化 24h 压成 11s 轮转；磨轮转速 19~76 rpm vs 真机 2800~3600（已注明演示缩放） | `cure-cycle.js:4`；`device-monitor.js:82` | 有意（已声明） |
| D-11 | 能耗燃气"唯一用户"假设；切割只演示首板刀路；订单 eta 不考虑设备冲突 | `energy.js:78`；`production-data.js:241`；`scheduler.js:190` | 失真/简化 |
| D-12 | 演示注入报警与生产无因果（3 源按周期确定性注入） | `alarm.js:78` | 演示级 |

---

## 3. 真实性现状诊断（按五级模型 L0~L4 评估）

评估口径：`authenticity-iteration-plan.md` §2 的真实性五级模型。

| 级 | 名称 | 判据 | 现状 | 判定 | 关键证据 |
|---|---|---|---|---|---|
| **L0** | 占位 | 有几何，无依据 | 已清零 | ✅ | `modeling-provenance` §3.3（P2/P3 已补注释级溯源） |
| **L1** | 出处 | 每构件有官方依据 + 台账锚点 | **34/47 台** | ✅ **达标** | `modeling-provenance` §4 溯源登记表；20 MP 批次全覆盖 |
| **L2** | 形态 | 比例/结构拓扑/运动副一致 + 三轴干涉校核 | 大部分 B+~A，零星 B | ⚠️ **部分达标** | 20 MP 批次评级（A 级：合片室/丁基胶/分子筛/折弯/钻孔/AGV/ASRS/取片车等；B 级：worker/finished-goods/转序类） |
| **L3** | 行为 | 动作**时序 + 参数**可与官方对照（节拍/速度/温度/压力/角度） | 多为"演示级节奏"，**未成体系** | ❌ **主缺口** | A1 已完成 15 组判定（符合 10 / 有意偏离 3 / 待补 3）+ §6 已取证待对齐 24 组，**远未覆盖全部设备** |
| **L4** | 系统 | 产线级物料流因果、状态机一致性、异常传播、数据量级 | 仅 **A2 齐套** 与 **A4 部分** 落地 | ❌ **主缺口** | 良率/OEE/能耗量级未全对照；异常返工路径未与 `anomaly-engine` 打通（A3 未做）；**仍有 3 项无依据常数待清** |

### 3.1 各层达成度速览

**L1/L2（几何/形态）—— 已较好**
- 20 个 MP 批次把**关键设备**做到了结构级一致：三级磨轮（edging）、真空吸盘翻转臂（uptable）、A 架聚氨酯滚棒（down-table）、双涂布轮（butyl-coater）、自动封孔机构（molecular-filler）、定尺挡料机构（frame-bender）、吸气锥罩（glass-drill）、四点同步齿轮齿条（ig-press）、安全阀+记录仪（autoclave）、FFU+静电棒（lamination-room）、货架三角撑+货位编号（asrs）、LiSEC 穿梭取片机构（loading-cart）等。
- 每个 MP 批次均含**三轴 AABB 干涉校核**（0 干涉）+ 专用断言测试 + 特写截图。

**L3（行为）—— 刚起步**
- 已完成：上片台翻转角 96.26°（95~100°）、真空压力 -70~-90 kPa、AGV 速度/加速度/导航精度、丁基胶温度/压力、分子筛节拍/工作压力、下片台翻转角（共 15 组判定 + 24 组已取证待对齐）。
- **未系统化**：节拍/转速/温度/压力的**大多数设备**仍是演示值，未与官方参数逐条对照。

**L4（系统）—— 刚起步**
- 已完成：**中空齐套**（2 片玻璃 + 1 根铝框 = 1 件，成组投料 + 齐套门 + 拖带迁移 + 件/片双口径贯通到 KPI/订单看板/集运发运）；A4 数据层**部分**（真空度阈值修正、夜班系数与换型耗时上收配置、无依据常数清理一批）。
- **未系统化**：良率 / OEE / 能耗的**统计口径与真实工厂量级**未全对照；**异常与返工路径**未与 `anomaly-engine` 打通（A3 未做）；在制品**排序/缓存联动**未做。

---

## 4. 问题清单（按维度分类，逐条附代码位置）

> 分类依据：真实性五级模型。标注 **★** 的为主痛点（对"真实感"影响最大）。

### 4.1 ★ 行为层（L3）—— 单机动作是"演示级节奏"，参数未成体系对照

| # | 问题 | 代码位置 | 说明 |
|---|---|---|---|
| L3-1 | 节拍为演示值，未与官方参数对照 | `src/config/simulation-config.js`（`SIM.stageDuration`）、`src/simulation/production-data.js:272`（`soakTime = 20 + th*9`） | 各工序节拍是"看起来流畅"的时长，未逐台与厂商参数对照。A1 只对齐了 15 组，**大部分设备未做** |
| L3-2 | 转速/角度/压力为演示值 | `src/config/equipment-config.js`（`WASHING.idle.brushSpin`、`DRILL.spindle.spin` 等） | 清洗机刷辊 30.6 r/min、钻孔机主轴 248 r/min（A4 已判定为"有意偏离：演示可视性"），其余设备未判定 |
| L3-3 | 高压釜工艺时长压缩 60 倍 | `src/simulation/production-data.js:283`（`autoclaveCurve`） | 已加 `timeScaleNote` 声明，但**仍是压缩值**；其他工序是否也有类似压缩未普查 |
| L3-4 | 单机动作时序简化 | 各设备 `update(delta)` 动画（`src/main.js:3909` 统一驱动） | 动作是"本地时间 × timeScale 的循环动画"，与真实"开始→作业→完成"的状态机时序未绑定 |

### 4.2 ★ 系统层（L4）—— 物料流因果、异常传播、数据量级未系统化

| # | 问题 | 代码位置 | 说明 |
|---|---|---|---|
| L4-1 | **异常与返工路径未打通** | `src/simulation/anomaly-engine.js`、`src/simulation/qc-chain.js` | 质检不合格目前只是"标记"，**没有真实的返工/降级/报废路径**（真实工厂 NG 品要回磨边或报废）。**A3 未做** |
| L4-2 | 良率/OEE/能耗量级未全对照 | `src/data/kpi.js`、`src/simulation/production-data.js:344`（`passRate=0.94`） | 合格率已注明"行业平均偏低"口径，但 **OEE、能耗** 的统计口径与真实工厂量级**未对照** |
| L4-3 | 在制品排序/缓存联动弱 | `src/simulation/scheduler.js`、`src/config/factory-layout.js`（`HARP_RACKS`/`MERGE_TABLES`） | 理片笼/汇流台是**静态场景设施**（有玻璃摆放但无进出调度逻辑），未参与物料流因果 |
| L4-4 | 异常引擎与状态机耦合浅 | `src/simulation/anomaly-engine.js`、`src/main.js:4091`（`takeDefectQuota`） | 缺陷配额影响良率，但异常事件**不驱动设备停机/减速/返工**的真实动作 |

### 4.3 形态层（L2）—— 零星泛化

| # | 问题 | 代码位置 | 说明 |
|---|---|---|---|
| L2-1 | worker（工人）为低多边形示意 | `src/factory/equipment/worker.js:63-75` | 半球头 + 圆柱帽檐 + Box 四肢，无工装/姿态细节 |
| L2-2 | finished-goods（成品垛）评级 B | `src/factory/equipment/finished-goods.js` | 包装垛形态通用化，与真实整包规格差距 |
| L2-3 | 转序/辊道类泛化（B） | `src/factory/equipment/transition-conveyor.js` 等 | 行业通用形态，无特定厂商结构 |

### 4.4 数据质量 —— 无依据常数（残留）

| # | 问题 | 代码位置 | 状态 |
|---|---|---|---|
| D-1 | 一次合格率 0.94 口径 | `src/simulation/production-data.js:344` | 已注明"桌板玻璃报告口径偏移"（A4 第 2 批） |
| D-2 | 剩余 3 项无依据常数 | 见 `BACKLOG.md` A4 待办（高优先级 #1~#7） | 待补（班次人数比例、部分工艺参数出处） |
| D-3 | 表盘/数显/看板数值为 CanvasTexture 静态或演示驱动 | `src/factory/equipment/glue-machine.js:643`、`ig-out-table.js:112`、`autoclave.js:594` 等 | 显示值与真实工艺参数的对应关系未全部建立 |

### 4.5 示意性建模点（代码级，来自全量梳理）

> 完整清单见 **§2.5**。分 4 类：简单几何代替（可接受 LOD）、动画代替物理（含失真）、贴图代替实体、形态泛化。
> **最突出的一项是「切割火花」**（`src/factory/equipment/cutting-machine.js:22`）—— 玻璃冷加工实际**无火花**，为演示效果添加，属**物理失真**；其余多为可接受的"示意/LOD"。

### 4.6 ⚠️ 仿真逻辑失真（代码级，含 2 项真实 bug）

> 完整清单见 **§2.6**（按严重度排序，共 12 条）。**关键是前 2 条是真实 bug 而非"不够真实"**：

| # | 问题 | 位置 | 性质与影响 |
|---|---|---|---|
| **B-1** | **累计耗电量纲错误**：`kW·秒 ÷1000 ≠ kWh`（应 ÷3600），**累计能耗偏大 3.6 倍** | `kpi.js:141`、`energy.js:73` | ⚠️ **真实 bug**：KPI 面板"累计能耗 kWh"与能耗分析表读数**虚高 3.6 倍**，任何用它做对比/汇报的场合都会出错 |
| **B-2** | **双合格率口径矛盾**：KPI 良率 ≈97.5%（defectRate 0.025）与质检链 94%（passRate）并存且同屏 | `simulation-config.js:433` vs `production-data.js:344` | ⚠️ **口径矛盾**：观众可在不同面板看到两个不同的合格率，无法自圆其说 |
| B-3 | 能耗二元化（1 片与 16 片功耗相同，无负载率） | `kpi.js:137` | 失真：能耗不随产量变化 |
| B-4 | OEE 的 A/P 为 sin 波，与真实停机/节拍无因果 | `kpi.js:146/154` | 演示级：OEE 只是"会动的数字" |
| B-5 | 炉温报警阈值宽松（+15℃ vs dip 最大 9℃）→ **几乎永不触发** | `main.js:3811`、`simulation-config.js:523` | 失真：报警形同虚设 |
| B-6 | 高压釜工艺与玻璃流转解耦（空转） | `process-params.js:54` | 失真：釜空载也在跑工艺 |
| B-7 | AGV 物流与生产无因果（固定点位循环） | `agv-nav.js:204` | 失真 |
| B-8 | 质检/发运兜底放行（未检视为合格照样发运） | `shipping.js:44` | 失真 |

> **判定**：B-1/B-2 为**须立即修复的 bug**；B-3~B-8 为**演示级失真**（多数可在 A4 数据层批次内对齐，或注明"演示级"）。

---

## 5. 改进建议（按预期提升效果 × 实现成本排序）

> 排序原则：**高效果 × 低成本优先**。"成本"含代码改动量、联动面、回归风险。

| 优先级 | 改进项 | 预期效果 | 成本 | 涉及代码位置 | 依据 |
|---|---|---|---|---|---|
| **P0-0** 🔴 | **修复累计耗电量纲错误**（÷1000 → ÷3600） | 消除"累计能耗**虚高 3.6 倍**"的**真实错误**（影响 KPI 与能耗分析的所有读数） | 极低（改 2 行） | `src/data/kpi.js:141`、`src/fx/energy.js:73` | kW·s ÷3600 = kWh 是物理定义，÷1000 无依据 |
| **P0-0** 🔴 | **统一双合格率口径**（良率 ≈97.5% vs 质检 94% 同屏矛盾） | 消除同屏两个不同合格率，**口径自洽** | 低（统一来源或注明关系） | `src/config/simulation-config.js:433`、`src/simulation/production-data.js:344`、`src/simulation/qc-chain.js` | 同屏矛盾无法自圆其说 |
| **P0** | **① 继续 A1 参数对齐（§6 已取证 24 组落模型）** | 把已取证的官方参数（清洗机/下片台/折弯机/钻孔机）逐条对齐到模型取值 + 填对照表，**直接提升 L3** | 低（参数已取证，只需落值 + 断言） | `src/config/equipment-config.js`（各 spec 段）+ `docs/authenticity-params.md` §6 | A1 已验证方法（5 组已落地 + 21/38/53 断言递增） |
| **P0** | **② 清除「切割火花」等物理失真** | 消除违背物理的演示元素，**杜绝"反向教育"** | 极低（删/改为"切割痕"） | `src/factory/equipment/cutting-machine.js:22` + `CUTTING.sparks`（`equipment-config.js:154`） | 玻璃冷加工无火花 |
| **P1** | **③ A4 数据层剩余：节拍/良率/OEE/能耗与真实量级对照** | 把 KPI 与统计口径对齐真实工厂量级，看板数值自洽 | 中（需检索真实量级 + 改统计口径） | `src/data/kpi.js`、`src/simulation/production-data.js` | A4 第 1~4 批已建立机制（test-a4-constants） |
| **P1** | **④ A3 在制品片级真实性：异常与返工路径** | NG 品走真实返工/降级/报废路径，**打通 anomaly-engine ↔ 状态机** | 高（新增返工流 + 状态扩展 + 测试） | `src/simulation/anomaly-engine.js`、`qc-chain.js`、`glass-sim.js` | 真实 MES 返工逻辑 |
| **P2** | **⑤ A5 人因与安全联锁** | 班制 × 人员动线 × 安全装置（急停/门禁）动作一致 | 中 | `src/simulation/schedule.js`、`src/factory/equipment/worker.js`、`factory-doors.js` | GB 2894 / 既有 schedule |
| **P2** | **⑥ 示意性建模点按需精化** | 真空袋收缩、激光刻痕、空转可见性等按演示价值精化 | 中（逐项） | `vacuum-press.js`、`laser-marker.js` 等（见 §2.6） | 提升动作可信度 |
| **P3** | ~~⑦ L2 零星形态补齐~~ | worker / finished-goods / 转序类从 B 升到 B+/A- | 低（逐台补构件） | `worker.js`、`finished-goods.js` 等 | ✅ **已在 P2·L2 完成**（worker 帽色/反光条/手套、finished-goods 打包带/垫片/标贴/倾角修正） |
| **P3** | **⑧ 剩余无依据常数清库** | 班次人数比例、部分工艺参数补出处或注明 | 低 | `production-data.js`、`BACKLOG.md` A4 待办 | ✅ **已完成**：定员上收 `SIM.shifts[*].headcount` + `SIM.headcountBasis`，`shifts()` 改派生；量纲性质拆分（编制人数 vs 比例）+ 口径区分（vs WORKERS 在岗）；其余 A4 项经审计均已在原批次修完 |

### 5.1 不推荐的方向（避免边际收益递减）

- **不要再大规模"补设备/补构件"** —— L1/L2 已达标，再补第 23 个构件对真实感的提升微乎其微（`iteration-plan` §1 诊断）。
- **不要为追求"参数绝对精确"而牺牲演示可读性** —— 部分参数（真机转速数千 r/min）在 1:1 尺度下本就呈现为视觉模糊，**"有意偏离（演示可视性）"是合理且应保留的**，但必须在代码与台账中**显式标注**（A4 已建立此判定口径）。
- **产线布局整体改造（reality-plan §6 概念方案）** —— 属于结构性改动，成本高、对"真实感"的边际提升有限，**不建议作为近期重点**（可列为远期愿景）。

### 5.2 推荐的执行顺序（近 4 轮）

1. **P0-0 🔴（第 1 轮，最优先）**：修复累计耗电量纲错误 + 统一双合格率口径 —— 这是**真实 bug（错误）**，不是"不够真实"，且成本极低，应立即修。
2. **P0-① + P0-②**：完成 A1 参数对齐剩余 + 清除切割火花（一周内可见的提升）。
3. **P1-③**：A4 数据层剩余（节拍/良率/OEE/能耗量级对照 + 能耗二元化 + OEE 因果化）。
4. **P1-④**：A3 在制品片级真实性（异常返工路径，打通 `anomaly-engine` ↔ 状态机）。

每完成一批 → 按既有 DoD（build 必过 + 回归断言 + 台账同步 + 三通道核验 + 截图）+ 红队复核（M2，每 2 轮 ≥1 次）。

---

## 6. 使用说明与引用关系

- **本报告是"分析依据"，不直接改代码**。后续改动请把 §5 的优先级项纳入 `BACKLOG.md`（项目唯一改动来源），按既有 DoD 执行。
- **与前序文档的关系**（互补、不重复）：
  - `modeling-provenance.md` —— L1 出处台账（U-13 已收官），本报告在其上做 L2~L4 评估；
  - `reality-upgrade-plan.md` —— 差距与阶段计划（P0~P2 大部分已落地），本报告更新其完成度；
  - `authenticity-iteration-plan.md` —— 五级模型与 A1~A5 路线图（本报告沿用其口径并更新现状）；
  - `authenticity-params.md` —— 参数对照台账（§1~§5 已判定 + §6 待对齐 + §8 A4 对照）。
- **改动后的验证**：build 必过 + 回归 180+ 测试 + 台账同步 + 三通道核验 + 截图；每 2 轮红队复核。

---

**报告结束。** 生成：2026-09-28 · 方法：代码级梳理（2 个并行分析：建模层 61 模块 + 仿真层 32 模块）+ 三批专项结论整合（U-13 / reality-upgrade-plan / A1·A2·A4）+ 真实性五级模型（L0~L4）评估。
