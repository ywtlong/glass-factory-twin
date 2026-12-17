## 2026-12-17 09:45 全库代码与文件梳理 · 修复 attic 基准缺失 + 公共纯函数单一事实源（USER 区 · 用户「判断项目下所有代码与文件，重新梳理并重构改进」）

- **先跑基线，抓到 P0 回归**：`bash scripts/run-all-tests.sh` 实测 **282/296（14 失败）** —— 全部 ENOENT：`scripts/_attic/_bak-pdca-*` 的改前原件 oracle 在 2026-12-08 公开前整理中被整目录移出，14 个守卫（alarm-advice/debounce/delay/grouping、andon-palette、drilldown-bar/process、focus-route、hover-gate、kpi-deviation-view/trend、label-governance、order-lamp-palette、panel-context）读不到基准。
- **恢复（只补守卫依赖）**：从重写前 git 备份 `backups/_pre-rewrite-20261208-232703/git-dir` 恢复 16 个 `_bak-pdca-*` 目录 + 2 个 `m2-redteam-0950-C*.mjs`（248 文件 / 28 MB）；`.gitignore` 补 `!scripts/_attic/_bak-pdca-*/` 与 `/**` 两条例外 ⇒ 入库。复跑 **296/296**。
- **P1 重复收敛**：全库扫描确认真正重复两处 —— `escapeHtml` 4 份（drift-report / pick-identify / drilldown-bar·escHtml / selection-panel·escHtml）、`mulberry32` 5 份（kpi / production-data / anomaly-engine / glass-sim / qc-chain；两种写法 2,000 种子×200 抽样 = 402,400 次逐位零差异）。新建 `src/core/util.js` 单一事实源，9 个模块改为导入并保留原导出名（导入路径不变、identity 相等）；`alarm.js` 等消费方刻意不动（`test-alarm-delay` 要源码替换 `./kpi.js` 导入）。
- **新守卫** `test-util-single-source.mjs` **40/0**：escapeHtml 行为级 / mulberry32 5 种子×3 抽样字面量锚点 / src 全目录去注释扫描除 util.js 外零定义 / 6 条原导出同一函数对象 / 反向自证（植入定义必红、注释与别名不误报）。
- **闸门**：`test:all` **297/297**；build 281 模块 `index-CYifxqCD.js` 1,565,365 B（−1,067 B）；`main.js` 零改动；零几何 / 零新快捷键。已推送 `d86f825→9a882c5→df2477f`；Pages 部署 success，线上 `index-CYifxqCD.js` 与本地 dist 字节一致（sha256 同）。
- **判断结论与未做**：见 `docs/2026-12-17-0945-代码梳理与重构报告.md`。未做：33 组设备/效果层重复 helper（40+ 文件超预算）、19 个仅守卫引用的纯逻辑模块（外部数据阻塞）、巨型数据表拆分、根盘备份清理。

## 2026-12-08 11:45 全面收敛 · 细节检查与代码整理（USER 区 · 用户「全面收敛，检查细节并整理代码」）

- **归档 8 个一次性脚本 + 1 个临时目录**（备份 `_bak-tidy-20261208-1132/`，2.2 MB，按纪律入 `scripts/_attic/` 不删除）：`_tmp-dbg4/5.mjs`、`_tmp_q.mjs`、`_dbg-lod-1207.mjs`、`_fix-lod-test-1207{,b}.mjs`、`_reverse-dt405.mjs`、`_attic-move-1214.mjs`、`tmp-m2-verify/`（2.1 MB）。
- **抓到 3 个「假绿定时炸弹」（本轮核心价值，全部已修）**：
  ① **`test-cap-compact-mutants.mjs` 基线取自系统临时目录** `C:/Users/chao/AppData/Local/Temp/cap-panel-good.js`（12-04 残留）—— 换机或清理临时目录即失效，与产品代码无关地变红。改为直读产品源码（已核验两者逐字节一致）。同时补：锚点缺失原先 `continue` 静默跳过，改为计数并判红；补 SIGINT/SIGTERM 中断还原（原先中途中断会把产品源码留在变异状态且不报错）。**反向自证**：注入锚点失效 → 退出码 1（修前会报「7/7 通过」）。
  ② **`_mutants-dt405.mjs` 的 M4 靶点未命中却计为通过** —— 产品已重构为 `sourceLabelEvaluator(...)`（dt-boot.js:989），旧靶点 `labelDataSource(...)` 不存在。按纪律 M 更新靶点（要防的缺陷形态「单一事实源被内联字面量破坏」仍成立），并把靶点未命中改为判红。**修后 10/10 全杀，15 通过 0 失败。**
  ③ **`_mutants-whatif-scenarios.mjs` 的 M6 假存活 + M3 靶点失效** —— M6 改的是最后一个 return 分支，而守卫第 218 行跑的是 DT-408 新增的「缓冲类上游不堵」分支 ⇒ 变异体没打到被测路径；M3 靶点是旧 `utilization` 三元式，产品已重构为 `throughput < line * (1 - eps)`（what-if-scenarios.js:129）。两者按纪律 M 改到被测分支取值域内。**修后 10/10 全杀，14 通过 0 失败。**
- **细节检查结论（无问题的项）**：6 个旁路入口在 index.html 各出现恰好 1 次（纪律 F）；`src/` 零 `console.log`、零 `debugger`/TODO、无 `.orig/.rej/.bak` 混入、无空文件；**真零消费模块 = 0**（粗检测报的 18 个全是误报，精确检测按 import 语句 + HTML 入口复核后为 0）；3 个未引用变异体脚本（dt301/dt405/mode-switch）对应守卫均存在且可跑通，属有效反向自证资产，**保留不删**。
- **`.gitignore` 补规则**：`_bak-*/`、`tmp-*/`、`scripts/_tmp*.{mjs,py}`、`scripts/_dbg-*.mjs`、`scripts/_fix-*.mjs`、`scripts/_reverse-*.mjs`、`scripts/_attic-move-*.mjs`、`docs-tmp-*`。已验证 `scripts/_attic/` **未被误忽略**（归档资产须保留）。
- **闸门**：`test:all` **296/296**（整理后复跑）；**源码零产品行为变更**（仅 3 个变异体/守卫脚本 + .gitignore），无几何、mesh 不变、无需 build、无需部署。
- **未做（如实）**：未删除任何备份目录（28 个 `_bak-*` 保留）；未改动产品逻辑；M2 独立红队仍连续 8 轮未派（维护态下不强制）。

## 2026-12-08 11:35 外部数据检索取证：公开渠道取不到可标定的现场数据（USER 区 · 用户「自行找真实加工厂数据」）

- **指令**：用户要求自行搜集真实加工厂数据；找不到更可靠的数据即可判定收敛。
- **先看清门槛再检索**：DT-308 需 `compareReplay(sim, actual)` 的 actual 侧，最低要求 = MES 过站流水（`pieceId`/`operationId`/`equipmentId`/`arriveAtIso`/`departAtIso`）或工位秒表计时；代码写死 `VENDOR_SAMPLE` 与 `DERIVED_REPOSITORY` **不得支撑任何实测结论**。
- **实际检索 6 类候选，逐条判定（全部不合格）**：① 宏扬钢化数据（广东省数据知识产权存证）= **存证非开放**，页面仅 3 条样例、无下载入口，且**无片级标识无过站时刻**、设备已脱敏；② GitHub `ErfanAmani2000/Batch-Processing` 的 Glass Manufacturing Data.xlsx —— **已实际下载解析**（13,003 B，raw 域名被代理拦，走 GitHub API base64），三表列名全是符号 `DD/SJ/Beta/Alpha/RE/JS/PC/PW/SO/JO/LD/MC`，共享字符串仅 16 个，**无中文无设备型号无时间戳无片号** = 论文调度算例；③ 专利 CN110948325A 有分厚度钢化节拍（4mm 27.8s / 5mm 30.8s / 6mm 32.7s / 8mm 53.4s / 10mm 65.4s）但是**实施例设计值**且属淋浴房产线，口径不合格；④ 行业新闻指标（仓茂特 20 秒/片、北玻良品率 90%→95%、赋腾钢化破损率 0.0%、某企业 OEE 65%）全是**宣传/目标/对比值**，无采集时间无样本量，校验器必拒；⑤ 公开调度基准与玻璃工艺无关；⑥ 山东数据交易平台 120GB 玻璃数据集需采购且禁共享，且主要是浮法原片线。
- **根本原因**：片级过站流水属**企业核心生产运营数据资产**，公开渠道本就不提供；能公开拿到的只有存证样例、算例参数、宣传口径三类，**都过不了项目自身准入口径**。
- **本轮不做（明确禁止）**：不把专利/新闻/厂商数值录入 `MEASURED_DATASET`（会把「未采集」变成「看起来采集了」）；不用公开算例跑 DT-308 自比对（误差恒 0 = 判据与缺陷同源）；不为让 DT-308「有结果」而放宽校验器。**已核验 `MEASURED_DATASET` 仍为 `Object.freeze([])`，未被污染。**
- **交付**：`docs/digital-twin-leapfrog/EXTERNAL-DATA-SEARCH-2026-12-08.md`（7,001 B，含准入口径表 + 6 类候选逐条判定 + 重新开工所需的一手数据清单）。
- **结论**：**维持 2026-12-08 收敛判定，项目保持维护态。** 源码零改动、无需 build、无需部署。
- **重新开工条件**：企业授权的一手数据（一个真实班次 MES 过站流水 / 工位秒表计时 / 质检报废记录任一）⇒ 解锁 DT-305 → DT-306 → DT-308 → DT-310 整条 W3 链。

## 2026-12-08 11:20 收敛判定：项目进入维护态（USER 区 · 用户「不能大改就收敛」）

- **判定**：代码级改进空间已收敛。候选池穷尽核查后，剩余待办全属「外部证据阻塞」或「P2 技术债」，**无一项构成大幅改进**。本轮零功能改动，收敛即交付。
- **DT-308 取证（纪律 E + 穷尽检索）**：`src/calibration/replay.js` 850 行**早已实现**（头注释明写 DT-308，导出 `replayObservations`/`compareReplay`/`DEFAULT_REPLAY_GATES`，门禁与 04 §7.3 逐条一致）+ 单测早已存在 ⇒ **代码缺口 = 0**；但**产品侧零消费**（全库唯一引用是它自己的测试）。验收前置「至少一个真实班次可回放」（04 §16）与 `MEASURED_DATASET = []` 冲突，DT-301 台账自证「DT-305/306/307/308 **0/4 可执行**」。`compareReplay(sim, actual)` 缺 actual 侧 ⇒ 拿演示数据自比对误差恒 0，正是纪律 G/H 禁止的「判据与缺陷同源」⇒ **不实施，如实登记 EXT-01 阻塞**。
- **正面证据（总目标已达成）**：用户 2026-08-19 点名的「生产过程动态真实感」8 维度（人员/排版刀路/异常工况/换型/工艺参数/质检/包装发运）**全部已有实现**（U-01~U-10 闭环）。建模台账 §4 实测 A 8 / A- 13 / B+ 6 / B 2，**无 C/D**。
- **旧池剩余**：F-23~F-27 全 P2 技术债（阴影成桶 / 悬停冷却 / 暂停语义 / drawCalls / 产能口径重复）+ ⑨-5 P2 + ⑩ 与 U-14 需用户裁定 —— 镜头均不可见，不构成大幅改进。
- **健康基线（本轮实测）**：`test:all` **296/296**；`test:live` **5/5**（帧异常 0、无 PAGEERROR）；`FINAL-REPORT.md` 仍 **fail**（4 类阻断），**不冒充通过**。EXT-05（线上发布）已关闭。
- **交付**：`docs/digital-twin-leapfrog/CONVERGENCE-2026-12-08.md`（5,534 B）。
- **维护态规则**：每轮仅健康检查，全绿即记「无动作」；不新增功能/几何/面板；解锁条件 = 用户提供 EXT-01~04 或点名 ⑩/U-14。**建议人工降低自动化频率或暂停。**
- **未做（如实）**：M2 红队已连续 7 轮建议未派，维护态下不再强制；油污贴面仍无 alpha 渐变；`concrete_floor`/`aluminum`/`glass_coated` 仍零消费。

## 2026-12-08 11:05 DT-208 验收句「油污」真落地（USER 区 · 建模精细度核对后续）

- **取证（纪律 E）**：WBS 第 79 行 DT-208 验收句含「油污」，但 `pbr-materials.js` 12 槽中 `oil_stain` 等 4 槽**产品侧零引用** ⇒ 验收句未达成却被标记完成。
- **实现**：`core/pbr-three-bridge.js`（描述符→three 材质，槽名读 MATERIAL_SLOTS 不另抄）+ `factory/floor-stains.js`（1 个 InstancedMesh / 5 实例）+ `stain-boot.js`（旁路入口，按 devKey 读设备**占地包围盒**）。
- **返工**：首版锚点用「设备中心 + dx/dz」，实测 5 张贴面**全落在设备占地内**、高压釜那张被釜体盖住（俯视目标点邻域有/无贴面像素完全相同）。改为「占地边界 + margin 外侧 + 沿边比例」，`margin>0` fail-closed 抛错。
- **判据**：`test-pbr-consumption` **48/0** + 变异体 **6/6**；`verify-floor-stains` **27/0**（**真射线**：椭圆 9 点正上方首个命中必须是地坪，Raycaster 从页面 three chunk 动态发现）；`verify-floor-stains-visual` **17/0**（**逐实例**像素比对 5/5 可见）。
- **闸门**：build 1,566,432 B；`test:all` **296/296**；mesh **5,159 / IM 971 / 非 IM 4,188**（Δ **+1 mesh / +1 IM**，预算 ≤300）；线上 `test:live` 5/5、资产与 dist 逐字节一致、**线上跑同一套取证全通过**。
- **未做（不得冒充）**：贴面是纯色椭圆、边缘生硬（未加程序化 alpha 渐变）；`concrete_floor`/`aluminum`/`glass_coated` 仍零消费（地坪接入会**降级**，现有已有程序化纹理+bumpMap）；现场数据/5 人盲评/真人任务/真机 fps 未提供，`FINAL-REPORT.md` 仍 **fail**。
- **下一轮**：DT-308 钢化线回放（已解锁）；或 M2 红队（已连续 6 轮建议未派）。

## 2026-12-07 21:40 DT-307 参数发布与版本（USER 区）

- **改前取证（纪律 E 教科书案例）**：`vendor-params.generated.js`、`calibration/parameters.js`（含 `createParameterSet`/`validateParameterSet`/`publishParameterSet`/`resolveParameter`/`deriveParameterVersion` 全套）、`config/param-basis.js`（三档 + 降级链）**三套机器都在，但 `parameters.js` 产品侧引用数 = 0**，且**没有任何一处登记"当前跑的是哪一版、每个参数各是哪一档"**。验收句「DEMO/MEASURED/FITTED 分明」不成立不是文案问题，是没有这份清单。
- **实现**：`PARAM_MANIFEST` 6 条（节拍/每炉片数/切割产能/清洗缓冲 = DEMO 4；装载率/功率因数 = FITTED 2；MEASURED 0）+ `buildParamRelease()` 出 11 字段。判据是**逐参数三档计数并排**，不是界面挂个来源徽章。三档常量取 `SOURCE_MODE_IDS[0..2]`，不新增 `'DEMO'` 字面量（那会触发 DT-405 计数守卫，实测 2→8）。`externalSafe ≡ demoCount===0`（铁律三）；`distinguished` = 合格 ∧ 归类完整 ∧ 至少一档有依据。版本号 `params-2026-12-07-v1` 与 `deriveParameterVersion` **同格式不同源**（同日两套参数会撞号，正是不可追溯的来源）。面板加「参数版本」常驻行，四态色。
- **判据**：`test-param-release.mjs` **43/0**，核心是把 `dt-boot.js` 源码段落切出来包 `new Function` 求值、**不手抄算法**；含构造清单反向自证。
- **变异体 10/10 被杀**，还原逐字节一致、还原后三守卫全绿。修掉 3 处假绿：`new Function` 返回函数本体（漏调一次不报错，判据静默变 null）；我写的 `? true : true` 恒真废话；M3 首轮**存活**（真实清单 4/2/0 让退化实现也给 true，补"全演示"判据才杀）。
- **闸门**：build `index-D2hMVnkO.js` 1,556,480 B；`test:all` **295/295**；CDP **mesh 5,158 / IM 970 / 非 IM 4,188**（稳定量全 Δ0，**mesh 增量 0**）；线上 `test:live` **5/5**，两资产与 dist `cmp` 逐字节一致。**`trisAll` 不是稳定量**：同 dist 三次采样得 2481/2485/2485 件、201388/201436/201436 三角，属启动时序抖动，不进增量核算。
- **未做（不得冒充）**：现场数据仍未提供 ⇒ 面板「演示 4 · 拟合 2 · 实测 0 · 对外:不可展示」是**如实披露**不是能力达成；`FINAL-REPORT.md` 仍 **fail**；5 人盲评 / 真人任务 / 真机 fps 未提供。
- **下一轮**：DT-308 钢化线回放（依赖 DT-307，本轮已解锁）；或 M2 红队打本轮新代码（攻击面：`PARAM_MANIFEST` 与实际 `what-if` 基线参数是否真同源 —— 若面板登记 6 条而仿真跑的是另一套，就等于"登记了个假的版本"；`buildParamReleaseSnapshot` 的 catch 分支未被变异体覆盖）。

## 2026-12-07 18:10 DT-408 缓冲口径决策与实现（USER 区 · DT-404 遗留清偿）

- **候选**：DT-404 登记的「`setBuffer` 对任何读数零影响」。原定性是"模型缺口径、需跨模块决策"。本轮先做**改前取证**（`scripts/_dt408_pre_evidence.mjs`，跑完即删）：拥堵工况（需求 200 > 切割产能 60）下 buffer 不限/2/6/20 全给同一串数字，而**非拥堵时任何缓冲都不可能有差量**。据此判定这不是"缺实现"，而是**口径写反了**：缓冲住在"上游出口/本工位入口"，限制的是"本工位能取到多少料"，原代码却拿**本工位积压**去比**本工位缓冲**（下游用法），比的是错的那个堆。
- **决策（写进 `src/twin/what-if.js` 文件头 A~E，用户裁定后的实现依据）**：A 缓冲限制流入不限制产出；B 缓冲**不改吞吐**（设备负荷没变，料只是换个地方等）；C 缓冲**不降低等待**，只会抬高等待 —— "加缓冲能减等待"是排队论的常见误解，那说的是服务能力；D 缓冲 0 是物理特例（站内不能排队，等待 = 单台加工时长 ÷ 并联机台，本项目取半台）；E null 与 0 严格区分。
- **实现**：`computeScenario` 逐站新增 `blockedRate`（被缓冲挡回站外的速率）/`blockedQty`（总量）/`queueModel`（过载/稳态/无排队三档显式可读）/`inflowPerHour` 出参；等待口径分三支（过载 = 期末队列一半 × 单台加工时长；稳态 = M/D/1 平均队长 × 加工时长；无排队 = 0）。
- **同轮修 3 个真缺陷（全是自查抓到的，不是读代码读出来的）**：① **分段口径错** —— 首版 `blockedRate = max(queueRate−buffer/h,0) + 上游传下来的`，不按"本工位是否过载"分段，于是**未满载的清洗站**继承了上游 138 片/h 的堵塞，诊断把它判成"上游堵塞 100%"；改为只有**本工位过载**才产生自身堵塞，未满载站 `overloaded=false`。② **字段在中间层被吞** —— `inflowPerHour` 在 `computeScenario` 内部算了、放进 row、却没进对外输出 ⇒ 诊断层拿不到分母，恒判"无流入"（本项目第二次踩同一个坑：`normalizeResource` 吞 `label`）。③ **老思路不守恒** —— 旧代码把站外那一截直接截掉，料凭空消失；现以"站内 + 站外 = 总积压"作判据。
- **判据**：新增 `scripts/test-what-if-408.mjs` **34/0**（六段：产品侧接线 / 方向律 / 零缓冲 / 上游不堵诊断 / 排队守恒 / 反向自证）；`test-what-if` **53/2 → 55/0**（两条既有断言在新口径下仍成立，未削弱）；`test-what-if-scenarios` 74/0（写死的 `−750s` 换据为**同源反算**，因为产品基线新增切割缓冲 2 片使切割站等待 180s→60s）；`test-dt-ops-panel` 23/0；`test:all` **294/294**。
- **反向自证**：`scripts/_dt408_reverse.mjs` 两组变异（改回下游口径 / 硬写 `overloaded=true`）分别判红 **4 条 / 2 条**，退出码 1，两份源码按存档还原 sha 逐字节一致、还原后复跑全绿。
- **面板**：同值情景不再只说"与基线同值"，改说物理原因 ——「清洗 未满载（利用率 75%），来料随到随做，缓冲改不出差量」；产品基线给瓶颈上游（切割）配了入口缓冲 2 片，使「清洗缓冲 +2」有真实工况可施加。
- **闸门**：build `index-ywzjNYRw.js` 1,551,759 B / sha `4be55691…`；CDP 实测 **mesh 5,199 / IM 970 / 实例 10,526 / drawCalls 5,115**（本轮纯逻辑，**mesh 增量 0**）；fps 0.4（软渲染同环境口径）。
- **我自己判错 2 次并自纠**：① 首版把"未满载"也算成"上游堵塞"（见上缺陷 ①）；② 一度把过载等待改成 `(storedEnd/2) * processSec` 又改回 `/capacity*3600` —— 其实两者等价（`processSec = cycle/machines = 3600/capacity`），但我先按"看起来不对"改了，属于没先做代数核对就动手。教训：**改公式前先做量纲/代数核对**，别靠直觉判断"这个数不对"。
- **未做（不得冒充）**：`MEASURED` 实采 / 5 人盲评 / 真人任务 / 真机 fps 仍未提供；DT-205 需 glTF；DT-306 需现场数据；DT-307/308 依赖 306；`FINAL-REPORT.md` 仍 **fail**。缓冲口径的**服务强度口径**（ρ 用积压流入还是总流入）已在注释中写明采用"积压流入"，与 M/D/1 的保守口径一致，未做敏感性分析。
- **下一轮**：DT-307 参数发布与版本（纯逻辑，不依赖现场数据 —— 但须先复核其验收句是否真的能脱离 DT-306：WBS 写「DEMO/MEASURED/FITTED 分明」，这条 DT-405 已部分达成，先取证剩余量）；或旧池 ⑨-5（P2）；或再派一轮 M2 红队打本轮新代码（攻击面：`blockedRate` 在 `buffer=null` 与 `buffer=0` 两个极端是否给出错误的 `blockedQty`；`diagnoseBufferScenario` 用 `utilization>=1` 判过载，产能极大 / 需求极小时浮点边界；面板 `bufferDiag` 只取第一个同值情景 —— 两个缓冲类情景并存时会漏报第二个）。

## 2026-12-07 15:06 DT-406 M2 独立红队 + 四修（USER 区）

- **候选**：M2 独立证伪复核（**已连续 5 轮建议未派**的流程债）。报告 `docs/2026-12-07-1506-M2-独立证伪复核.md`。攻击面取上轮点名的三条。
- **P1（R1）**：`demandBound` 用「需求占产能比例」判受限，只覆盖 ≤98%，把 **98%~100% 产能**也判成 `CAPACITY_BOUND` —— 而那一档吞吐同样被需求封顶（实测需求 42/产能 42.35 时三情景全 0%），摘要只说「存在同值情景」不说根因，验收句「看得出」落空。换物理口径：**吞吐 < 产能×(1−1e-3)** ⇒ 需求受限；摘要改为点名「吞吐 X < 线产能 Y」。
- **P2（R3）**：`WHATIF_BASELINE`/`WHATIF_SCENARIOS` 未冻结且原引用挂 `window`，台账只算一次 ⇒ 改 `orders[0].quantity` 后新台账 0/3 而面板仍写 2/3（实测）。加 `BASELINE_FINGERPRINT` 每轮比对，不一致返回 `STALE_BASELINE` + `rows:[]`，面板文案「基线已变更，旧台账作废」。
- **P2（R6）**：`buildSourceLabel` 异常兜底四个字段是**字面量**，而守卫只验成功路径 ⇒ 改成 `level:'DEMO'` 也全绿。新增 `test-dt405-source-fallback.mjs`（切片求值真跑抛错路径 + 4 变异体）。
- **P3（R5，真机抓到）**：面板层仍按 `degraded` 拼「（由 DEMO 降级）」，回退态下与「来源不可识别」并排 ⇒ 客户把"认不出来"读成"降过级"。改互斥；同轮发现 `data-source-label` 层的同类「互斥」分支**不可达**（mode 已被改写成 DEMO），M4 变异体按纪律删除而非留死代码。
- **判据**：`test-what-if-scenarios` 57→**74/0**；`test-data-source-label` 57→**73/0**；新守卫 `test-dt405-source-fallback` **19/0**；`test:all` **293/293**；变异体 **10/10 全杀**、4 文件还原逐字节一致。
- **我自己判错 3 次并自纠**：① `demandBound` 又写了签名默认值（DT-404 的老病），三档边界断言恒红 ⇒ 兜底收成一处 `DEFAULT_DEMAND_SLACK`；② R5 首版判据 `!/（由 X 降级）/` 在 mode=DEMO 下**恒真**，变异体存活 ⇒ 改「同一份披露不得同时出现回退与降级语义」；③ 真机核验选择器 `[id^="dt-ops"], .dtops` 抓不到面板，三条几何判据量到全 0 **恒真** ⇒ 改 `getElementById('dt-ops-panel')` + 先断言"确实找到面板"。
- **闸门**：build `index-DCu_SR8F.js` 1,549,004 B / sha `a494ede4…`；发布 verified、sharecode 未轮换、线上=dist `cmp` 0；`test:live` **5/5**；`verify-m2-1506` 本地/线上各 **15/0**（面板 `T10 B626 R336`）；CDP **mesh 5,199 / IM 970 / 实例 10,526 / drawCalls 5,121 / tri 504,986**（零几何变更）。
- **未做（不得冒充）**：`MEASURED` 实采、5 人盲评、真人任务、真机 fps 仍未提供；`setBuffer` 零影响仍是**模型口径缺陷**（R7 复证：`queueRate` 对瓶颈上游恒 0，数学上不可能影响），未立项；LOD `dwellMs` 抖动本轮**未验**；`FINAL-REPORT.md` 仍 **fail**。

## 2026-12-07 12:43 DT-405 数据来源标识（USER 区）

- **验收句**「实测/演示可辨认」。改前 `label.level` 经 `toLowerCase()` 压成 `demo`/`measured` **二值**，`FITTED`（厂商样本拟合）与 `DEMO`（编的）落到同一个 `demo`，`MEASURED`/`LIVE` 同样合并 ⇒ 客户永远只看到两档，**分不出"拟合出来的"和"纯编的"**。
- **交付**：`data-source-label.js` 加 `degradedKind`（FALLBACK/DEMOTE/NONE）+ 回退专属披露；`dt-boot.js` `DATA_SOURCE_MODE` 单一事实源 + `buildSourceLabel()`（异常 fail-closed 成 UNKNOWN 而非默认 DEMO）+ 3 钩子；`dt-ops-panel.js` 常驻「数据来源」节 + **四档色徽章**（data-level + data-unknown）；`operations-insight.js` 见下。
- **同轮修 2 个真缺陷**（都不是自查出来的）：① 新增来源行后面板总高 717px、可用区仅 626px，`bottom` 锚定层**向上溢出 91px**、标题栏整条顶出视口（真机探针抓到）⇒ `max-height:calc(100vh - var(--dock-h,160px) - 16px - 12px)` + body `overflow-y:auto` + `@media (max-height:780px)` 收摘要条，修后 top=10；② DT-404 只修了瓶颈列表的 label 透传，`buildSuggestions` 仍用 `top.resourceId` ⇒ 面板底部一直显示「首要瓶颈为 LAMINATING」（线上 DOM 核查抓到）。
- **判据**：`test-dt405-source-label` **70/0**（核心是 `seen.size === 4` —— 四档互不相同，这才是"可辨认"，不是"文案非空"）；`test-data-source-label` 57→**67/0**；`test-dt-ops-panel` 19→**23/0**（徽章换据为"等级+色档"）；`test-operations-insight` 92→**95/0**；变异体 **10/10 全杀**（M2 首版假存活 ⇒ 从源码解析 `key: label.field` 对后杀掉）。
- **闸门**：`test:all` **292/292**；build `index-D1wIBHhU.js` 1,548,293 B / `dbe53107…`；发布 verified、sharecode 未轮换、线上=dist `cmp` 0；`test:live` 5/5；`probe-source-label` 本地/线上各 **27/0**（面板 `L16 R336 T10 B626`）；CDP **mesh 5,199 / IM 970 / 实例 10,526 / drawCalls 5,107 / tri 504,410 / fps 0.9**（零几何变更）。**反向自证**：改前构建同探针 **0/2 判红**。
- **未做（不得冒充）**：面板上「演示数据 / 可信度 2.5% / 对外:不可展示」是**如实披露**不是能力达成；MEASURED 实采、5 人盲评、真人任务、真机 fps 仍未提供；`setBuffer` 零影响（DT-404 遗留）未立项；`FINAL-REPORT.md` 仍 **fail**。
## 2026-12-07 12:00 DT-404 What-if 情景可分辨性（USER 区）

- **验收句**「3 次点击完成场景」拆两半：点得完 + **看得出**。改前只验了前者——面板基线的需求 20 片/小时低于线产能 42.35（钢化炉瓶颈），三个按钮点出来全是 `吞吐 +0% / 等待 0`，客户体验是"按钮没反应"。
- **交付**：`src/twin/what-if-scenarios.js`（`classifyDelta`/`scenarioResolution`/`demandBound`/`auditScenarios`/`describeAudit`，纯逻辑）；`dt-boot.js` 基线需求 20→**200**、情景目录提为单一事实源 `WHATIF_SCENARIOS`、`buildScenarioAudit()`、钩子 `lastWhatIfResolution / scenarioAudit`；`dt-ops-panel.js` 常驻「情景台账」行。
- **同轮修 3 个真缺陷**（都不是自查出来的）：① `classifyDelta` 漏容差兜底 ⇒ `Math.abs > undefined` 恒 false，**所有差量被判 flat**；② 面板 `pct(v.pct * 100)` 二次换算 ⇒ 显示「+4167%」「-1515%」（`computeDelta` 的 pct 已是百分数）；③ `REASON_LABELS` 缺 DT-111 分支码 ⇒ 真机截图显示英文 `BRANCH_UNKNOWN_TYPE`；④ `normalizeResource` 丢 `label` ⇒ 瓶颈显示 `LAMINATING/CUTTING/EDGING` 英文码。
- **判据**：`test-what-if-scenarios` **57/0**（含按钮与目录比对、原因码中文全覆盖）；`test-operations-insight` 89→**92/0**（label 透传/不编造/不参与排序）；变异体 **10/10 全杀**（M1 首版假存活 ⇒ 删掉签名默认值这个不可达分支后重打可达行）；`test:all` **291/291**；`probe-whatif-scenarios` 本地/线上各 **36/0**；**反向自证**：改前构建同探针 **13 红**、三按钮全 `0|0`。
- **闸门**：build 275 模块 `index-DeTEHMFF.js` 1,542,964 B / `88544dd9…`；线上包与 dist、暂存三方 `cmp` 0；`test:live` 5/5；mesh **4,188 / IM 970**（场景级口径，零几何变更）；线上英文码残留 **0**。
- **未做（不得冒充）**：`setBuffer` 对任何读数**零影响**（waitSec 只由 queueRate 派生，瓶颈上游 queueRate 恒 0）—— 模型缺陷，属跨模块口径变更，已登记不改；DT-205 需 glTF；`FINAL-REPORT.md` 仍 **fail**。

## 2026-12-07 09:17 DT-301 数据可用性调研（USER 区）

- **交付**：`src/twin/data-availability-ledger.js` 台账 7 条（5 条现场 + 厂商样本 + 仓库演示配置），逐条声明 kind/state/reason/covers/fields/requiredFields/sampleCount/spanHours/supports，纯逻辑零 THREE 零 DOM 零 IO 零时钟；`dt-boot.js` 加 `dataBoundaryVerdict()` 每轮重算（**不缓存**，否则"补了数据仍显示 0 覆盖"查不出来）；`dt-ops-panel.js` 加常驻「数据边界」行。
- **结论（不利的那一面，照实登记）**：现场来源可用 **0 条**、覆盖 **0/14 工序**、待办 **0/4 可执行**、未闭合缺口 **5 条**，判定 **NONE**。缺口按解锁任务数排序，首项 = MES 过站流水（缺 pieceId，解锁 305/306/308）。
- **四个关键口径**：① 覆盖率分母 = 数据源声明的 covers（14 站），**不是台账登记条数**（否则漏登记一条反而让覆盖率变好看）；② `COLLECTED` 但 `sampleCount=0` 一律按未采集（`COLLECTED_BUT_EMPTY`）；③ 厂商样本/仓库演示配置**不算现场数据**（纪律 C）；④ 缺口排序按解锁数降序，稳定可复核。
- **我自己判错 2 次并自纠**：① 覆盖率断言用 `1e-9` 容差，模块按 4 位取整（同 `resourceStats.utilization`）⇒ 恒红，改判取整值；② "喂齐现场数据必须 SUFFICIENT"是错预期 —— **DT-307 按设计不含任何现场支撑**（只靠厂商样本 + 演示配置），现场数据到位也只能 PARTIAL；已把该真实依赖写成断言，SUFFICIENT 正向自证另用构造样本。
- **闸门**：`test-data-availability` **155/0**；变异体 **10/10 全杀**（还原 sha 逐字节一致、复跑复绿）；`test:all` **290/290**；build **275 模块** `index-DcsVOclA.js` 1,536,731 B；未改 `main.js`；零几何新增 ⇒ mesh 与上轮同量。
- **反向自证**：线上**旧构建**跑同一探针 ⇒ **0/2 判红**（等不到 `__DT_OPS__.dataBoundary`）；新构建本地本地 **33/33**。
- **未做（不得冒充）**：现场实测数据仍未提供（`sampleCount=0` 是事实非占位）；DT-205/306/308/404/405；DT-209/211~213；MEASURED 实采、5 人盲评、真人任务、真机 fps；`FINAL-REPORT.md` 仍 **fail**。

## 2026-12-07 06:45 DT-206 拾取 BVH 粗筛接线（USER 区）

- 改前基线：probe-pick-latency 全场景逐三角 **p95 10.4ms**（meshes 5,158 / tri 246,436），WBS 验收句 p95 ≤ 1ms 差一个数量级。
- 交付：`src/core/pick-bvh.js`（包围球粗筛+精确命中，纯逻辑）+ `pick-bvh-runtime.js`（射线适配器+候选缓存）；main.js 三处拾取改走 `pickScene()`，8 处 `DT206-PICK`。
- **同轮修 3 个真缺陷**：① InstancedMesh 球漏乘实例矩阵（地面球半径虚高 58~65m，真实 3~7m；ratio 最高 272×）⇒ 改逐实例球，剔除率 0%→**97%**；顺带发现 `instanceMatrix.array` 是 Float32Array、`Array.isArray` 判型返回 false（分支静默跳过、桩比产品宽松＝假绿）。② 只收 isMesh ⇒ **线框类构件静默漏拾**（片轮廓/绿色安全通道/厂区布局标识层点击不再弹辨识卡，其余全"正常"），探针双口径 3/24 不一致才暴露，修后 **0/24**。③ 不剔"球在射线后方"（射线是半直线）⇒ 剔掉 0~62/5,158。
- 归因（为何不再压）：粗筛 1.1ms + 精确 8.1ms / 173 候选 / 85,044 三角 ≈ **95ns/三角**；耗时与对象数、三角形数相关系数 −0.10 / −0.17；去掉三角形最大 5 个对象 p95 仅 13.9→6.3ms 且首命中不变 ⇒ 减少对象数**到不了 1ms**，再压须拆几何或建真 BVH（跨层决策）。
- 判据：test-pick-bvh **71/0**（变异体 **10/10**）；test:all **289/289**；main-growth-freeze **39/0**（两闭包按 DT-005 政策登记，反向自证未登记仍 blocked）；`strip(main.js)===备份` 244,155 B、标记 8、CRLF 5097/裸 LF 3，四条反向自证全红。
- mesh **+0**（5,158 / IM 970），零新增几何与快捷键。发布 index-CTygyvjq.js 1,521,406 B sha `ed3f60d5…`，线上 `cmp` 逐字节一致，哨兵 5/5。
- **未达成/未做**：**p95 ≤ 1ms 未达成**（本地 8.9ms / 线上 9ms，改前 11ms）；DT-205 需 glTF；MEASURED/盲评/真人任务/真机 fps；FINAL-REPORT 仍 fail。

# 进度跟踪(自动化循环任务读写 · 权威状态)

> 本文件是每 30 分钟循环任务的"工作清单与状态记录"。循环引擎每轮:
> 读本文件 → 找到下一个未完成任务 → 执行 → `npm run build` 验证 → 更新本文件。
> 主文件保留:任务队列状态 + 当前指针 + 最近 10 轮记录;更早记录见 docs/progress-archive.md。
> T-086~T-195 110 轮历史已归档至 docs/progress-archive.md(2026-08-19 债务清理)。
> **本文件硬上限 ≤ 64KB**;超限必须先归档再工作(自动化循环硬性纪律)。
> 归档机制已脚本化:`node scripts/_progress-slim-1222.mjs --dry` 先看迁移区间与守恒断言,去 `--dry` 才落盘(2026-12-06 过渡期第 1 项)。

---

## 2026-12-07 03:20 · DT-111 中空/夹胶工艺分支

> **任务**：U-20 后续序次项 DT-111，WBS 验收句「kit、批次、返工不变量通过」。**工艺链 8 站 → 14 道工序**（主线前 7 + 中空 3 + 夹胶 3 + 合并 1），支线在入库合并回主线。

> **本轮连续踩到 5 个真缺陷（都是实现本身的病，不是测试写错）**：① `operationCount` 仍取 `stations.length`(8) ⇒ 支线 opIndex 越界；② 支线设备/缓冲未注册 `resourceSpecs` ⇒ `UNREGISTERED_RESOURCE`；③ 支线出口缓冲自拼 `-OUT` 不存在 ⇒ 改 `resolveBranchOutputBuffer()` 链式衔接；④ `piece.branchKey` 初值 `undefined` 与 `=== null` 判别冲突 ⇒ 主线片首站完工直接跳入库；⑤ 交接按"下一站"判定，而中空末站 op9 的下一站 op10 属夹胶 ⇒ **lead 从打胶机跑回立洗无限回流**，改为按 `branchAt(opIndex-1)`（刚走完的那一站）。另修齐套门：`kitBlocked` 原用 `lead.opIndex < piece.opIndex`，主片被出口阻塞时配片永远追不上 ⇒ 改 `piece.opIndex > lead.opIndex`（配片不得超前主片，落后/同站放行）。

> **判据有效性踩坑并自纠 4 次**：① 探针按 1 s 抓快照判支线可达 ⇒ `durationScale` 压到极快，中空片几十仿真秒跑完全链，**一次都撞不上支线三站**（假红 0/2）⇒ 改用产品自己的 `history` 工位序列；② `advanceTo` 挂在 `__DT_OPS__` 顶层而非 `des` 下，层级判错会一直等不到实例；③ 事件字段名是 `eventType` 不是 `type`，写错会把整份事件流静默读成 `undefined`；④ ⑥「合并回主线」首版用 `maxOp >= mergeStart`，而**支线被整段跳过时 opIndex 也照样到 13** ⇒ 该口径给缺陷开绿灯，改为分母取"该类型全部片"并要求"走过支线 AND 越过合并段"双条件，变异体下归因 `0/2` 而非 `0/0` 侥幸。

> **闸门**：`test-steel-line-des` 105 → **151/0**（新增 38 条）；`test-des-shadow` **85/0**；`test:all` **288/288**；build 271 模块 `index-b6TGxcTo.js` 1,515,851 B（+7,679 B，纯逻辑）；CDP 实测 **mesh 5,199 不变**（零几何）、IM 970 / 实例 10,526 / drawCalls 5,100 / fps 1.1（软渲染，仅同环境回归）。变异体 `_mutants-dt111.mjs` **8/8 全杀**，还原后逐字节 sha 一致、复跑复绿。

> **新增真机探针** `probe-branch-live.mjs` **21/0**（本地）。**反向自证**：注入"所有片一律跳支线"变异体 → ③ 0/2、⑥ 0/2、⑨ 判红共 3 条，退出码 1；还原后 21/0、退出码 0。备份 `_bak-pdca-20261207-0300/` + MANIFEST（从 git HEAD 导出，四份逐份核 sha 一致）。

> **未做（不得冒充）**：DT-205（需先有 glTF 资产）、DT-209/211~213；MEASURED 实采、5 人盲评、真人任务、真机 fps；`evidence/final-2026-12-04/FINAL-REPORT.md` 仍 **fail**。

---

## 2026-12-07 01:20 · DT-204 钢化炉 LOD（程序化 fake-LOD）

> **任务**：U-20 后续序次项 DT-204，WBS 验收句「三档加载、joint 一致、落地正确」。**只达成可见性语义，第一条在资产意义上未达成**（无 glTF）。

> **真缺陷（1 个，只有真机探针能抓）**：`disable()` 早先一律 `root.add(part)`，把零件从**静态中间层组**（`agv` 的 `LOD0`/`LOD1` 层等）里拔出来 ⇒ 层组显隐彻底失效，停用后 **52~84 件「本应隐藏却被打开」**、场景重复穿模。改为 `_restoreParts` 按 `origParent` **原位归位**。顺带删掉 `disable()` 里"把容器残余子件再还根组"的兜底 —— 归位后容器必空，那句是**不可达死代码**（变异体 M11b 实证删掉它无判据变红）。

> **判据踩 5 次坑才定案**：oracle 最终 = **另开 `?lod=0` 独立页面**采改前结构签名，口径为 `设备key|零件名|父链名字路径` **多重集**（513 种）。此前父节点名 / `children` 下标 / traverse 序号三种口径全失效（匿名节点同名、容器插入顶掉下标、跨页序号错位 → 885 条假错位）。**最关键一课**：首版把基线也跑在同一页面，那里的 `disable()` 就是被测对象 ⇒ **oracle 与被测同源 ⇒ 恒绿**；C 变体（`let o=r?r[i]:t`→`let o=t`）搬到独立基线页后当场判红 `cutting|?|ROOT(+84)` 等 163 种错位 / 425 种丢位，正是缺陷本体。

> **纪律 E 补链**：`lod-controller`/`asset-manifest` 此前在 `src/` 内产品侧 **0 引用**、`update()` 真机从未被调用。本轮补「包围球 + 相机矩阵 + 视口高 → 决策 → 写 visible」整链，`lod-boot.js` 旁路入口 `?lod=1` 才启用，**默认关闭**、改前场景零副作用。

> **闸门**：`test-lod-runtime` 168→**181/0**；`probe-lod-live` 本地/线上各 **40/0**；变异体 **19/19 全杀**（新增 M18/M18b，归因去重 17/19）；`test:all` **288/288**；build 271 模块 `index-CzbAxVCd.js` 1,508,171 B；`test:live` 5/5；线上包与 dist **逐字节一致** sha `64f79fc8…`。**mesh 增量 0**：CDP 实测 mesh **5,199** / IM 970 / 实例 10,526 / drawCalls 5,107，与上轮同量 —— LOD 只搬零件**引用**、不新建几何。

> **未做（不得冒充）**：真实 glTF 资产与"三份外观"、`AssetBinder` 真接线（DT-205）、DT-209/211~213；DT-111 中空夹胶 DES；MEASURED 实采、5 人盲评、真人任务、真机 fps；`FINAL-REPORT.md` 仍 **fail**。

## 2026-12-06 21:20 · DT-114 生产方式切换（kill switch + 回退演练）

> **任务**：U-20 后续序次项 DT-114。WBS 验收句＝「kill switch 和回退可用」。零几何改动。

> **三处真缺陷（都在真机探针里才暴露，node 单测全绿）**：① 确定性门拿**整份 `digest`（含 `atUs`）**比三组粒度，而投料发生在步边界、时间戳天然落在 1s/0.25s/0.1s 网格 ⇒ 该门**在真实页面永远红**，对语义分叉却零分辨力；改为**语义指纹**（事件数 + 逐事件类型/实体/状态转移/原因码，剔时间戳），指纹对语义敏感、对网格不敏感。② `drillVerdict` 的 checks 只有 `pass` 无 `detail`，失败时无法定位是哪一步。③ 演练期间产品时钟仍在走，两次 des 落地摘要必然不同 ⇒ 可逆性判据恒红；改为全程对齐同一仿真时刻。

> **我自己判错 4 次并逐条自纠**（如实登记）：把「门未过时来源改记 FALLBACK」当成缺陷（其实是产品在**如实告知回退**，界面不该隐瞒）；把「legacy 步摘要非空」写成预期（`sharedDigest` 与 des 事件流是两套口径）；把「再按快捷键回到原 pref」当预期（`auto` 本就不该由快捷键产生）；把 `landed` 内部对象结构照抄进探针返回字面量导致 `digestLen` 恒 undefined。**四条全是我的 oracle 错，不是实现错。**

> **判据**：新增 `scripts/probe-mode-switch.mjs`，本地 **60/0**、线上 **60/0**；`test-mode-switch` 94→**105/0**（补指纹 9 条 + checks detail 2 条）；变异体 9→**11/11 全杀**且归因互异（M10 打 checks 无 detail、M11 打指纹退化成常量）。**反向自证**：把确定性门改回「整份 digest」注入 dist 副本 → 探针当场判红「第 2 组摘要与第 1 组不一致」。

> **闸门**：`test:all` **287/287**；build 266 模块 `index-B3Onfve-.js` **1,486,426 B**；mesh **5,158**（与上轮 5,199 无差异，统计口径为 probe-mesh-anatomy 单次读数）；CDP drawCalls **5,107** / IM 970 / 实例 10,526 / fps 1（软渲染基线）；发布 verified、`test:live` 5/5、线上包与 dist **逐字节一致**（sha `a089dfa7…`）。

> **未做（不得冒充）**：des **仍未成为默认生产模式** —— 影子门因 `LEGACY_KIT_ROLE / LEGACY_ORDER_SET / LEGACY_PIECE_EXTRA` 持续阻断，产品如实退回 legacy 并在面板写出原因，这是当前真实状态；DT-111/209/211~213、MEASURED 实采、5 人盲评、真人任务、真机 fps；`FINAL-REPORT.md` 仍 fail。

## 2026-12-06 18:20 · 过渡期第 2 项 scripts/ 瘦身 + 第 3 项性能预算基线

> **任务**：两项同轮收口。零产品行为改动（bundle sha 与基线逐字节一致）。

> **真缺陷（1 个）**：`measure-fps-cdp.mjs` 采样基准 `t0` 取在 Promise 构造时而非首帧 ⇒ 软渲染 0.7 fps 下"等第一帧"的 1.4 s 空窗被算进窗口却无样本，10 s 目标实采 **5,778 ms（58%）**，而帧数/均值/分位数全"看起来正常"。判据「跨度 ≥ 90%」当场判红抓到 ⇒ `t0 = 首帧时间戳`，复跑 **10,107 ms / 8-0**。

> **我自己判错一次并自纠**：曾把 `fps-stats.js` 的 `ceil(p×n−1e−9)` 判为真缺陷并改实现，**穷举 2~200 个帧间隔证伪**（两写法逐值相同）；真错的是守卫夹具 —— 21 个间隔只放 1 次 200 ms，p95 秩 20 **数学上取不到**，断言恒等价于"p95=稳定值"。修夹具（17 稳定 + **3** 次连续卡顿），不调阈值；"曾怀疑但已证伪"写进源码注释。

> **实现**：一次性脚本 10 份移入 `scripts/_attic/`（**不删除**，逐份 sha 入 MANIFEST）；`test-performance-baseline` **5 红→34/0**；新增 `_mutants-perf-baseline-1216.mjs` **7/7 全杀**（M6/M7 专打本轮缺陷），还原后 sha 一致。

> **与任务书预期不符（如实登记）**：「probe-t0xx/1xx 一次性探针」**11 月已归档完毕**，现存 65 个 `probe-*.mjs` 全是近 10 轮在用的验收探针 —— 按字面移动会搬走在用的验收工具，故只移真一次性。

> **闸门**：`test:all` **286/286**；build 263 模块 `index-DymhSbnW.js` **1,461,508 B** / `82aace5a…`（**与基线逐字节一致**，`fps-stats` 零产品引用不进 bundle）；发布 verified、`test:live` 5/5；CDP 实测 mesh **5,199** / IM 970 / 实例 10,526 / drawCalls 5,114；PLAN 新增 **§6.1.1**。

> **未做**：真机 fps 未实测（B-102「≥55fps」**未验证**）；MEASURED / 盲评 / 真人任务 / 扫描资产；`FINAL-REPORT.md` 仍 fail。



> **任务**：历史轮次迁入归档，主文件只留队列状态 + 最近 10 轮 + 摘要。零 src / 几何 / 行为改动。

> **真缺陷**：既有 `archive-progress-round3.mjs` 已不可用（`--dry` 4 红 0 落盘）。它按「末 10 轮 + 首尾单一连续区间」定迁移区，而本文时间戳非单调，最近 10 轮落在两段不相连区间。

> **实现**：新写 `_progress-slim-1222.mjs` 改精确区间集合并。

> **判据 16 条**：行多重集守恒、前缀逐字节不变、反向自证两组、EOL 不归一化（CRLF 649→649、裸 LF 增量 = 追加行数）、≤64KB。

> **闸门**：主文件 55,993→21,398 B；迁 5 轮 120 行（U-18a、U-18b、P-28、性能取证、F-22），留 12-04 起 10 轮；8 个读 PROGRESS 的守卫全零红。备份 `_bak-pdca-20261206-0922/`。

> **坑**：按时间取最近 N 不等于末 N 行，一次补记即非单调；混合 EOL 禁整文切分做行级断言。

> **未做**：第 2、3 项未开始；零 src 不重新发布；`FINAL-REPORT.md` 仍 fail。

## 2026-12-06 00:30 · DT-113 DES 浏览器探针（W1 验收缺口收口）

> **当前指针（2026-12-06 00:30 更新）**：BACKLOG U-20「后续序」名义次项是 DT-108，但复核发现 **DT-108/109/110 代码早已在 `0530879` 落地**（`steel-line-des` 105/0、`des-shadow` 85/0、`des-resources` 68/0 全绿），唯 **DT-113「DES 浏览器探针」验收（帧错误 0、事件持续推进）从未执行** —— 与"有模块、无消费"同类。本轮取 DT-113（USER 区免价值三问），**不冒充 DT-108 为新完成**。

> **同轮抓到三个真缺陷（都不是探针写错，是产品本身的病）**：① **`window.__DT_OPS__.des` 只暴露 `stats/digest/pending` 三个原始字段**，面板「前三等待原因」仍由 `sample()` 从旧状态机合成、`reasonCode` 全写死 `CAPACITY` ⇒ DES 的"资源约束/缓冲/故障可解释"根本没到用户眼前；② **DES 在真机 T+1.35 s 就跑空停转**：`durationScale=0.01` 压的是**工序节拍**（钢化 85 s→0.85 s），不是仿真时钟，而投料按"每 5 仿真秒 2 片"⇒ 17 倍产能的料两秒内跑光，此后 `eventCount` 停在 107 不动、面板照样每秒刷新 —— **墙钟在跑、生产真相没跑**（本轮最隐蔽的一类假活）；③ 无任何钩子可**确定性地**推进仿真，headless 0.4 fps 下任何"等墙钟"的判据都在量浏览器有多慢。

> **实现（2 源码 + 1 探针 = 3 模块 ≤10）**：`dt-boot.js` 增 `desReasonTop()`（唯一事实源 = `stats().waitReasons`，只排序+中文化）并把 `snapshot.reasonTop` 切到 DES 口径（旧口径留 `legacyReasonTop` 对照，**空集合不降级**）；投料改为按 **DES 自身 `nowUs`** 每 3 s 投 2 片；`ensureDes()` 改以 **eventCount 增长**判"在跑"；钩子补 `reasonTop/invariants/eventSeries/instance/observed/advanceTo`。`dt-ops-panel.js` 的 `renderRows` 支持 `data-<key>` 标记（原因码/资源 ID 上 DOM），**否则只能比中文文案、无法证明同源**。`REASON_LABELS` 补全 7 个 DES 原因码中文，防英文码外露。

> **判据**：新增 `test-*` 无（探针不入 `test:all`）；**真机探针 `probe-des-live` 本地 31/0、线上 31/0**。**反向自证三组**（纪律 G"删掉它还有断言红吗"）：改前构建 **4✓/1✗ 退出码 1**（缺 `advanceTo`）；变异体 **M1**（面板原因栏退回旧状态机）→ **2 红**（`面板渲染 1 行 CAPACITY`、`同源缺失 CAPACITY`）；变异体 **M2**（`observed` 恒 true）→ **1 红**。**M2 第一次存活**（判据只镜像 `advanced`，无分辨力）⇒ 改成"推到同一仿真时刻后 `observed` 必须 false"才杀死 —— 这条改进本身就是本轮的教训。

> **闸门**：`test:all` **285/285**、退出码 0；build **263 模块** `index-DymhSbnW.js` **1,461,508 B** / sha `82aace5a…`；发布 verified（sharecode 未轮换）；`test:live` **5/5**；线上主包与 dist **逐字节一致**（`cmp` 0）；**M3 mesh 5158（IM 970 / 实例 10,526 / 唯一几何 2,025 / drawCalls 5,095~5,101）三采样一致 ⇒ 零几何改动，与基线 5158 同值**。备份 `_bak-pdca-20261206-0003/` + MANIFEST。

> **坑（新，已入 MEMORY.md）**：① **`durationScale` 压节拍 ≠ 压时钟**，投料节奏必须按被压后的仿真时钟算，否则 DES 会"提前跑完然后空转"，而面板、tick、digest 全都正常；② **`reset()` 会清空 `waitReasons`**，夹具收尾后必须真实推进一段，否则后续"原因非空"判据被夹具自身搞成恒空；③ **回退做反向自证时用 `cp` 覆盖工作区文件会把本轮改动一起抹掉**（本轮实际发生，靠 `/tmp` 副本恢复）—— 反向自证应切 `dist` 或临时目录,不要动工作区源码。

> **未做（不得冒充）**：DT-111 中空/夹胶 DES、DT-114 默认 des 切换（kill switch/回退未评审）、DT-209/211~213 真实资产、MEASURED 实采、5 人盲评 / 真人任务实验；`evidence/final-2026-12-04/FINAL-REPORT.md` 仍 **fail**（4 类阻断）。

## 2026-12-05 21:00 · DT-105 生产确定性治理（U-20 后续序首项）

> **当前指针（2026-12-05 21:00 更新）**：按 BACKLOG U-20「后续序（不提前执行）」首项取 **DT-105**（生产路径 `Math.random` 清零），USER 区免价值三问。**遗留复核以代码为准**：`src/simulation/glass-sim.js` 去注释后仍有 **4 处** `Math.random`（`_rand` / `_randType` / `_randOrderType` / `_spreadDemo` 相位），而 `anomaly-engine` / `qc-chain` / `production-data` 早已是 mulberry32 种子流 —— 即**状态机是唯一未治理的生产事实源**，DES 影子对照拿它当基线，基线自己不复现，"同种子 digest 一致"这条验收永远不可能过。**实现（2 源码模块 + 1 守卫 + 1 探针）**：① `simulation-config.js` `SIM.spawn` 增 `seed: 20260819`（单一事实源，CRLF 文件走脚本注入，CRLF 增量 = 新增 4 行、裸 LF 不变）；② `glass-sim.js` 引入 mulberry32 子流 + `_random()` 唯一出口 + `reseed()`，**随机调用顺序逐处保持原样**（改的是随机源，不是分布）、`reset()` 内 `reseed()`。**同轮抓到并修掉两个真不确定源**：③ `_kitSeq` 计数器原不随重置归零 ⇒ 重置一次齐套组号 K1→K8 整体后移（规格/状态/相位全对、只有 kitId 漂移，最隐蔽的一类）；④ `_spreadDemo` 第 0 片目标即 `PENDING_CUT`，`place()` 走"同状态提前返回"**不重置 stateT** ⇒ 上一轮残留相位跨轮泄漏（真机热重置实测 1 片不同）—— 现显式归零。

> **判据**：新增 `test-dt105-deterministic` **22/0**（Ⅰ 源码零 `Math.random` + **拿改前备份数出 4 次作反向自证**；Ⅱ 同 seed 两实例 18 片逐位指纹零差；Ⅲ seed+1 必须 18/18 全不同、防"常数冒充确定性"；Ⅳ reset 重放 + kitId 归零专项；Ⅴ 变异体 M1 转发 `Math.random` → 18/18 漂移、M2 常数源 → ③ 必红）。**换据 1 处不削弱**：`test-alarm-delay` ⑧「SIM.alarm 段之前逐字节一致」按设计报警（我确实在 SIM.spawn 段内加了 4 行）⇒ 补 `SPAWN_SEED` 剥离区，218 → **224/0**（六条反向自证全部重新成立）。**真机探针** `probe-dt105-determinism` 本地/线上各 **13/0**。

> **真机取证两次踩在同一类坑上**：首发版本拿"跑了 1.2 s 的快照"比"重置后的快照"→ 4 片状态不同，**那是采样时点差不是不确定性**；第二版加了 200 ms 等待，等待期间 `update()` 仍在推进（LAMINATING↔INSULATING 分支随订单类型裁剪），仍读出 1 片差异 ⇒ 正解 = 同一 `evaluate` 内 `setPaused(true)` 后连做三次 reset→采样，页面实例与同配置新实例也纳入对照，差异方才归零。**闸门**：build **263 模块** `index-BiOfWauU.js` 1,459,930 B / sha `a609c8a8…` → `test:all` **285/285**（284 + 新增）→ 发布 `verified:true`（sharecode 未轮换）→ `test:live` 5/5 → 三方 cmp 0（dist = 暂存 = 线上）；M3 mesh **5158**（IM 970 + 非 IM 4188，纯逻辑改动零几何，与基线 5156/970 同带）。**未做（不得冒充）**：动效层（`fx/particles`、`edge-anim`、`cutting-machine` 等 `src/` 内余 55 处）按 §13.1「UI 动效随机性可以保留」有意不动；DES 默认切换 DT-114、中空夹胶 DES DT-111、真实资产 DT-209/211~213、MEASURED 实采、5 人盲评 / 真人任务 / 线上验收 `FINAL-REPORT.md` 仍 **fail**。

## 2026-12-04 23:30 · U-20 第 3 批：浮动面板布局收口（压 dock / 溢视口 / 自动摘要）

> **当前指针（2026-12-04 23:30 更新）**：上一批接线完成后四个浮动面板首次同时在真机上出现，`probe-panel-layout` 三视口一次抓到**两处真实布局缺陷**：① `dt-ops-panel` 的 `bottom` 写死 72px，而 `#bottomdock` 顶边在 1440×810 实测 634、面板底边 738 ⇒ **压住 dock 104px**（z-index 24 > dock 4，dock 按钮点不到），三视口同病；② 1280×720 下 `cap-panel` 顶部 **y=−4 溢出视口上沿**。根因不是数值微调：720p 垂直空间**根本放不下**四个面板（dt-ops 底边 126 + 高 310 ⇒ cap 需 bottom≈456，而展开要 278px ⇒ top 为负）。**修法** = 承认容量约束：`bottom` 统一改 `calc(var(--dock-h,160px) + 16px)`（与 `#leftrail/#rightrail` 同一套算法，dock 高度由 `layout-shell.js` 实测写入）；小视口把产能面板**收成摘要条**（`.cap-compact`：头部含两档口径标签 + 一行瓶颈真值，正文/页脚/口径条一起让位）。**收起判据用实测固定带高度** `headH + footH + BODY_MIN_H`，不写常数 —— 改文案后阈值自动跟着走。

> **这一天我在同一个判据上错了三次，三次都是「判据口径」而不是代码**：① 纯常数 `avail < MIN_RENDER_H + 60` 把 204 判为「装得下」，可展开要 278px、根节点 `overflow:hidden` ⇒ 页脚 106px 被**静默截断**，而布局探针只看「不溢视口/不重叠」照样全绿；② 改用「实测展开高度」后却在 **compact 态**下测量（`.cap-compact` 把 body/foot/scope 全 `display:none`）⇒ 量到摘要条 68px，把阈值写塌成 68 ⇒ 1440×810 反而被错收，这是典型**自指**；③ `resize` 只重画 canvas 不重算 bottom/收起态 ⇒ 窗口拉高后面板卡在摘要态。**最终判据形态**：页脚 `flex:0 0 auto` 常驻 + 只有 `.cap-body` 内部滚动，于是「内容略高」只多一条滚动条（披露与结论都在），只有「头部+常驻页脚+一行数据」都放不下才收成摘要条。

> **验证**：`test:all` **284/284**（新增 `test-cap-compact` 27 断言 + `test-cap-compact-mutants` **7 变异体 7/7 全杀 + 逐字节还原**）；六个真机探针全绿 **42+25+56+47+36+27 = 233**（`probe-panel-layout` 三视口 42/0、新增 `probe-cap-compact` 两界 25/0、`probe-capacity-live` 56/0、`probe-selection-live` 47/0、`probe-drift-live` 36/0、`probe-ig-tempo-live` 27/0）；build 1,459,400 B `index-CBpiIuD4.js`；截图取证 1440×810 完整展开 / 1280×720 摘要条。**未做（不得冒充完成）**：线上重新发布、MEASURED 实采、5 人盲评 / 真人任务 / 真实扫描资产；`FINAL-REPORT.md` 仍 **fail**（4 类阻断）。

## 2026-12-04 22:40 · U-20 第 2 批：三个孤岛接线 + MEASURED 采集骨架（4 agent 并行）

> **当前指针（2026-12-04 22:40 更新）**：上一个 commit 之后仍有 5 个模块在 `src/` 内零产品侧引用（`capacity`/`selection`/`selection-panel`/`vendor-drift` 全 0）。本轮 4 个 agent 并行把三个孤岛全部接到旁路入口，并补齐 MEASURED 采集骨架。**结果（独立复跑，非 agent 自述）**：`test:all` **282/282**、四新守卫 `test-selection-wired` **63/0** + `test-drift-wired` **98/0** + `test-capacity-wired` **86/0** + `test-measured-intake` **111/0**（合计 **358** 条新断言）、四真机探针 **47/32/49/27 = 155/0**、build **263 模块** `index-CBpa2uGf.js` 1,455,917 B。孤岛现状：`capacity` 0→1、`selection` 0→1、`selection-panel` 0→1、`vendor-drift` 0→2。**两个必须记住的教训**：① 三个 agent 分别往 `index.html` 加入口行，`cap-boot` 被重复引入（:26/:34），已收敛并在三条守卫各加唯一性断言；② 我用 `git checkout index.html` 清理临时改动，把未提交的真实修改一并还原了 —— 已手工恢复并核验 5 个入口各 1 次，**临时清理一律走副本，禁止对已修改的工作区文件用 checkout**。**性能未回归**：交替 3 次采样，对照（上轮 dist）中位 **20.9s** vs 当前 **14.7s**，区间完全重叠（15~23s）；单次测到的 39s 是本机软件渲染噪声（0.5~0.6 fps），据此把 `probe-ig-tempo-live` 的就绪超时 90s→180s（**放宽的是等待上限，判据强度不变**）。**登记未修**：`equipment-profile` 仍 0 引用，且 `capacity.js` 把同一套产能换算**又实现了一遍并丢掉前提**（`EQ-LG-A2436` 实测：profile 侧保留 `白玻5mm/65%装载` + Low-E 备选，capacity 侧只剩 `{22,24}`）⇒ 登记 **F-27**（P2，优先级低于 F-26）。**未做**：线上重新发布、MEASURED 实采（`MEASURED_DATASET` 仍为空数组，守卫锁死）、5 人盲评/真人任务/真实扫描资产；`FINAL-REPORT.md` 仍 fail。

## 2026-12-04 18:20 · U-20 链路末端贯通（tempo → process-params → glass-sim → main.js）

> **当前指针（2026-12-04 18:20 更新）**：上一轮建成的 9 个溯源模块（`tempo`/`capacity`/`equipment-profile`/`selection`/`vendor-drift`/`selection-panel`）在 `src/` 内**零产品侧引用**，`main.js` 189 条 import 无一条命中 —— 与"equipment.json 零消费"是同一类缺陷，只是层次往下挪了一层。本轮把末端接上：① `process-params.forState()` 扩展 `INSULATING`/`LAMINATING`（默认关闭，向后兼容）；② **修掉一个隐藏在接线里的真缺陷**：`igDurationOf` 只读 `piece.panelLengthM`，而全库无任何产品代码写该字段 ⇒ 即使开开关，所有玻璃都吃默认 1.8 m，"按规格推算"完全没生效（现改为 `piece 长边 > piece.panelLengthM > 配置默认`）；③ `main.js` 打开厂商口径（第 8 批配对表 `U20-PROCTEMPO`，剥离后与 11-16 基线 **337,052 B 逐字节一致**）。`test:all` **278/278**、新守卫 `test-ig-lam-tempo` **67/0**（含两界反证：注入改前缺陷 → 59/8）、真机探针 `probe-ig-tempo-live` **27/0**、build **250 模块** `index-CzczeaVj.js` 1,317,321 B。决策与代价：`U20_IG_LINE_SPEED_MMIN = 6` 为**演示级**取值（注释已标明非厂商实测，待 MEASURED 替换）。未做：线上重新发布、MEASURED 采集、`FINAL-REPORT.md` 仍 fail。

## 2026-12-04 12:10 · U-20 第三批（代码级剩余 + 运行时面板 + 最终验收）

> **当前指针（2026-12-04 12:10 更新）**：第三批 4 个 agent 完成 DES/Shadow 190、LOD/拾取/Binder/PBR 199、校准回放/漂移/审计 212、What-if/来源/验收/实验 250；三轮累计新增断言 **2,297**。主库 `test:all` **268/268**、build **246 模块** `index-PDmNtL_-.js` 1,303,052 B、本地哨兵 **5/5**、运营面板探针 **12/0**；DES 以影子模式运行，面板标注「演示数据 / DES 影子」。最终验收 `evaluateAcceptance` 为 **fail**，阻断 `GATE_FAILED/SCORECARD_MISSING/VISUAL_MISSING/USER_TASKS_MISSING`，原因是现场数据、真实扫描资产、5 人盲评、真人任务实验、线上发布未提供；报告 `evidence/final-2026-12-04/FINAL-REPORT.md`。未完成代码项：DT-105 旧状态机确定性、DT-111 中空/夹胶 DES、DT-114 默认 des 切换、DT-209/211/212/213 真实资产/3DGS。未冒充全部通过。

## 2026-12-04 11:05 · U-20 第二批并行（W0 收口 + DT-104/203/305/402/403）

> **当前指针（2026-12-04 11:05 更新）**：第二批 6 个分支完成并合并，下一项 = **DT-105 确定性治理 + DT-108 钢化线 DES**。完成：DT-005 注册表/增长冻结 91、DT-007～010 发布/回退 138、DT-104 事件日志 86、DT-203 语义根/故障兼容 141、DT-305 拟合 149、DT-402/403 运营洞察 89；第二批 **694**，两批 **1,446**。主库 `test:all` **254/254**、build **237 模块** `index-DubQaAHs.js` 1,211,953 B、本地浏览器哨兵 **5/5**。W0 **DT-001～DT-010 全部完成**。同轮修 `test-device-fault` 兼容 + 故障恢复材质残留（归零写回 BLACK），旧测试 23/0。边界：DT-402/403 纯逻辑未上 UI；DT-203 未接真实 glTF；DT-007～010 未实际发布。状态 `docs/digital-twin-leapfrog/STATUS.md`。

## 2026-12-04 10:35 · U-20 并行批次（5 agent / 11 模块 / 752 断言）

> **当前指针（2026-12-04 10:35 更新）**：DT-004/006 + DT-101/102/103 + DT-201/202 + DT-302/303/304 + DT-401 已完成，下一项 = **DT-005 模块注册表**。5 个 worktree 并行：foundation 73/88、simulation 151、assets 174、calibration 192、experience 74，新增断言 **752**。合并主库 `40345c9`；`test:all` **244/244**、build **236 模块** `index-JcQDiqF9.js` 1,211,054 B、`test:live` **5/5**。过程修两问题：`scripts/_attic` 是守卫 oracle 不能当临时文件排除（补 10 目录 + `docs/live-sharecode.txt`）；worktree EOL 与主库 CRLF oracle 不一致会造成 9 个字节锁定误报（冲突按主库 `--ours`）。状态 `docs/digital-twin-leapfrog/STATUS.md`。边界：纯逻辑 + 测试，未接 `main.js`、未做浏览器验收、未部署。

## 2026-12-04 10:05 · U-20 W0 基线包（DT-001 分类 / DT-002 闸门 / DT-003 worktree）

> **当前指针（2026-12-04 10:05 更新）**：U-20 严格按 `docs/digital-twin-leapfrog/06-WBS与验收矩阵.md` 执行；DT-001/002/003 已完成，下一唯一任务 = **DT-004 任务契约模板**。DT-001：`dt-baseline-snapshot` 分类 **1,844** 条（A125/B581/C1036/D102，U0、哈希失败0、缺失0），证据 `docs/digital-twin-leapfrog/evidence/baseline-2026-12-04/`。DT-002：build **236 模块** `index-JcQDiqF9.js` 1,211,054 B、`test:all` **233/233**、`test:live` **5/5**；基线提交 `01fc02a`（420 文件，排除截图/备份/attic/证据）。DT-003：6 个 worktree 已建，foundation 独立构建 236 模块通过。边界：零 `src/` 行为改动、零 `main.js` 改动、零几何。

## 2026-12-04 07:15 · ⑨-4 顶部条所有权治理（`#keyhintbar` × 上下文 × 纯净帧；M2 P1-1 收口）

> **当前指针(2026-12-04 07:15 更新)**:本轮唯一任务 = **⑨-4**（P1；价值三问:镜头可见 = 提示条永久消失/顶栏重叠在演示直观看得见 / 来源正当 = M2 2026-11-27 P1-1 / 净复杂度 = 改为类所有权后**删掉**两套缓存）。遗留复核:描述与代码一致（`applyContext` 用 `data-ctxHidden+prevDisplay`、`screen-mark` 用 `displayCache`,同写内联 `display`），无文档漂移。
> **根因(真机 A/B)**:改前构建判红 **9 条** —— 序 A「退纯帧后提示条露出 `display=block`」「清设备后**永久消失** `display=none`」;序 B「纯净帧内清设备 → 提示条 `block` 冒出(顶栏重叠)」「退纯帧后永久消失」;机制 = 两个所有者各缓存"原值",交叉时把对方写的 `none` 当原值。
> **实现(1 源码模块)**:`buildPanelCss()` 加 `#keyhintbar.ctx-hide{display:none;}`（不用 `!important`）;`applyContext()` 让位缩为 `hint.classList.toggle('ctx-hide', !!context)`,**删掉** `data-ctxHidden/prevDisplay` ⇒ 内联 `display` 的唯一所有者只剩 screen-mark(零改动)。
> **判据**:新守卫 `test-keyhintbar-ownership` **24/0**（最小 DOM 垫片 + 真实 screen-mark 函数;四条时序**各自独立新世界** —— 共用会话时旧实现上 B3 被残留态掩护而假通过,已订正;可见性按 CSS 语义判「inline none 或 类+规则存在」;收尾内联逐字复原;上下文全程不写内联）;反向自证:旧实现红 8 条(A4 = P1 本体、B3 = 顶栏重叠)、规则缺失红 `A3,B1,C1`、内联无缓存红 `A2b,A3,B3,B4,C1,D5`、纯净帧错恢复红 `A4,B4,C2,D1,D4`（两两不全等）。换据 `probe-panel-context` 三条改为「计算样式 + 让位类 + 内联逐字复原」,本地 38/0（带截图 40/0）、线上 38/0,与改前同数。
> **闸门**:build **236 模块** `index-JcQDiqF9.js` **1,211,054 B**（−177 B）→ `test:all` **232/232** → 发布 `verified:true`（sharecode 未轮换）→ `test:live` 5/5 → 线上 `probe-keyhintbar-ownership` 24/0;M3 mesh 5,156/5,159、IM **970**(两次一致)、实例 **10,526**(两次一致)、drawCalls 5,087/5,103 —— 同带,本轮零 THREE 改动。
> **未做**:⑨-5（⑨ 块内容约束）仍挂;`#contextbar` 未进纯净帧 roots（视觉上纯净帧内上下文条仍可见）—— 观察项,留待评估。

## 归档批次(2026-12-06 09:22 · 过渡期第 1 项 PROGRESS 瘦身)

- 本轮迁出 5 轮（2026-12-02 21:40 ~ 2026-12-04 01:35）的完整记录，原文逐字节保留于 `docs/progress-archive.md` 尾部「归档批次 2026-12-06 09:22」节。
- 主文件自此仅保留：任务队列状态 + 最近 10 轮记录 + 顶部统计摘要（硬上限 64KB）。
- 迁出轮次含：⑨-4 顶部条所有权治理、F-22 场景级实例化按顶层组归属、性能取证可证伪化、P-28 draw call 治理、U-18a/U-18b 位次与桥④改道，以及更早的 11-28 ~ 11-29 闸门补记。



## 历史状态摘要(2026-09-05 ~ 2026-09-06,原文已归档)

- 2026-09-05 曾因连续 3 轮 BACKLOG 池空进入维护态;2026-09-06 因 U-12 新候选解除,恢复正常执行流程。
- 2026-09-06 U-12 批②(承载对齐 + 品种落位入库)完成记录原文已迁入 `docs/progress-archive.md`,主文件不再保留。


>
>
>
>
>
>
>

---


