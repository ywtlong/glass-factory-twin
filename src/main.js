// 玻璃加工厂数字孪生演示系统 —— 入口(T-036 完成:玻璃片级状态机接入主循环)
// 架构:core/(场景/相机/渲染器/灯光/环境贴图/控制) + factory/(环境/厂房/布局标识/设备)
//      + simulation/(玻璃状态机, M4 起) + config/(参数集中)
// 设备动画驱动约定(T-035 起,现已全覆盖):每台设备均为 Equipment 实例,主循环只调 eq.update(delta),
//   动画由设备模块自管(setIdle);遗留设备经 wrapEq 适配器包装(复用其 joints 引用),后续里程碑可原生继承 Equipment。
import * as THREE from 'three';
import { collectPickCandidates, pickWithBvh } from './core/pick-bvh.js'; // DT206-PICK 拾取候选粗筛+精确命中(纯逻辑,node 可测)
import { createRaycasterAdapter, pickCandidatesCached } from './core/pick-bvh-runtime.js'; // DT206-PICK 射线适配器 + 候选集帧龄缓存
import { createScene } from './core/scene.js';

// 初始化期错误捕获(调试钩子,仅出错时写 body.dataset.bootErr,供自动化无头诊断;对演示画面不可见)
addEventListener('error', (e) => {
  const msg = String((e && (e.message || e.error)) || 'unknown');
  document.body.dataset.bootErr = msg;
  // T-101 诊断增强:附堆栈首行(定位初始化期运行时错误来源)
  try {
    const st = (e && e.error && e.error.stack) ? String(e.error.stack).split('\n').slice(0, 4).join(' | ') : '';
    if (st) document.body.dataset.bootStack = st;
  } catch (_) { /* 忽略堆栈读取异常 */ }
});
import { createCamera } from './core/camera.js';
import { createRenderer } from './core/renderer.js';
import { createEnvironmentMap } from './core/environment-map.js';
import { createLights } from './core/lights.js';
import { createControls } from './core/controls.js';
import { shareMaterials } from './core/material-cache.js'; // 全局材质共享缓存(同色+同参数材质引用合并,降 materialInstances)
import { createEnvironment } from './factory/environment.js';
import { createBuilding } from './factory/building.js';
import { createLayoutZones } from './factory/layout.js';
import { createSafetyMarkings } from './factory/safety-markings.js'; // T-030 厂区安全标识(黄黑警示线/安全通道/出口标识)
import { createFireSafety } from './factory/fire-safety.js'; // T-122 厂房消防设施(消火栓箱/灭火器箱/疏散指示/应急照明)
import { createFactoryDoors } from './factory/factory-doors.js'; // T-129 厂房大门与安全出口(物流卷帘门 ×2 + 安全出口门 ×4)
import { createDecals } from './factory/decals.js'; // T-061 设备铭牌/警示标识(统一贴图工厂 + 落地立牌)
import { createFloorReflect } from './factory/floor-reflect.js'; // T-061 地坪镜面抛光区(Reflector 实时反射)
import { createEnvironmentDetails } from './factory/environment-details.js'; // T-031 厂区环境细节(照明灯架/管线桥架/除尘管道)
import { createVisitorWalkway } from './factory/visitor-walkway.js'; // T-032 参观通道(架空参观走廊 + 玻璃幕墙隔断)
import { createRawYard } from './factory/stockyard.js'; // T-033 原片堆场(A 型原片架 + 玻璃堆垛 + 规格标签)
import { createFinishedGoods } from './factory/finished-goods.js'; // T-034 成品区(L 型成品靠背架 + 缠绕膜包装成品 + 标识)
import { createCuttingMachine } from './factory/equipment/cutting-machine.js';
import { createProductionData, SHEET_CATALOG } from './simulation/production-data.js'; // U-02 拟真生产数据中枢(确定性接近真实数据) + U-06 原片规格目录
import { createLoadingSystem } from './factory/equipment/loading-system.js';
import { createEdgingMachine } from './factory/equipment/edging-machine.js';
import { createWashingMachine } from './factory/equipment/washing-machine.js';
import { createTemperingUptable } from './factory/equipment/tempering-uptable.js';
import { createTemperingFurnace } from './factory/equipment/tempering-furnace.js';
import { createQuenchSection } from './factory/equipment/quench-section.js';
import { createDownTable } from './factory/equipment/down-table.js';
import { createVerticalWashing } from './factory/equipment/vertical-washing.js';
import { createSpacerStation } from './factory/equipment/spacer-station.js';
import { createIgPress } from './factory/equipment/ig-press.js';
import { createGlueMachine } from './factory/equipment/glue-machine.js';
import { createIgFlipTable } from './factory/equipment/ig-flip-table.js'; // 中空线翻转台(T-092)
import { createIgLightTable } from './factory/equipment/ig-light-table.js'; // 中空线灯检定位台(T-099,清洗→灯检→装配站序)
import { createBreakTable, breakCycle, ramCycle } from './factory/equipment/break-table.js'; // 气浮掰片台(T-093 + MP-02 顶升横梁)
import { createLaserMarker, markCycle } from './factory/equipment/laser-marker.js'; // 激光打码台(T-096)
import { createEdgeDefilm } from './factory/equipment/edge-defilm.js'; // Low-E 除膜机(T-097,中空线首站)
import { createEdgeDown, downCycle } from './factory/equipment/edge-down.js'; // 磨边联线自动下片台(T-098,磨边联线尾端)
import { createHstFurnace, hstCycle } from './factory/equipment/hst-furnace.js'; // 钢化玻璃均质炉(T-099,钢化后 HST 热浸处理消除自爆隐患)
import { createLamiWasher } from './factory/equipment/lami-washer.js'; // 夹胶线清洗干燥机(T-100,夹胶线首站:毛刷+喷淋+风刀,上罩铰链维护)
import { createIgOutTable, makeCureStatusTexture } from './factory/equipment/ig-out-table.js'; // 中空玻璃输出固化台(T-101,打胶输出端:输出辊道+固化缓存架) + T-146 WMS 看板纹理
import { createButylCoater, butylCycle } from './factory/equipment/butyl-coater.js'; // 丁基胶涂布机(T-103,铝框装配→合片之间第一道密封标准工位)
import { createMolecularFiller, molCycle, chainLayout } from './factory/equipment/molecular-filler.js'; // 分子筛灌装机(T-120,槽铝法工艺链标准设备:铝框灌装 3A 干燥剂防结露)
import { createFrameBender, bendCycle, cutCycle } from './factory/equipment/frame-bender.js'; // 全自动铝框折弯机(T-126,槽铝法工艺链首站:铝条折弯一次成型制框,灌装机的"上级"设备) + T-140 断料机构(切刀组液压下切)
import { createGlassDrill, drillCycle } from './factory/equipment/glass-drill.js'; // 玻璃数控钻孔机(T-127,打孔区标准设备:龙门上下对钻电主轴+冷却水+定位夹紧,切割区东端)
import { createArgonFiller, argonCycle } from './factory/equipment/argon-filler.js'; // 中空线氩气充气机(T-130,合片板压出口线边充气柜:充氩气提升保温,充气节拍纯函数共用)
import { createLaminateTrimmer, trimCycle } from './factory/equipment/laminate-trimmer.js'; // T-155 夹层玻璃修边机(高压釜后切除多余 PVB 膜边,修边节拍纯函数共用)
import { createLaminationRoom, hoistCycle, doorCycle, cutFilmCycle } from './factory/equipment/lamination-room.js';
import { createTransitionConveyor } from './factory/equipment/transition-conveyor.js'; // 夹胶线过渡输送机(T-121,合片室→辊压机标准衔接输送:高速转送离室→变速同速进机)
import { createMeasuringTable, measureCycle } from './factory/equipment/measuring-table.js'; // 磨边联线前段自动测量台(T-123,磨边联线标准首站:切割来料靠边找正→Y 向扫描测尺寸→厚度测头下探,读数实时显示并同步磨边机)
import { createVacuumPress, vacpressHeaterState } from './factory/equipment/vacuum-press.js';
import { createAutoclave } from './factory/equipment/autoclave.js';
import { createAgv } from './factory/equipment/agv.js';
import { createAsrsWarehouse } from './factory/equipment/asrs-warehouse.js';
import { spinRollers, rollerSpin } from './factory/equipment/roller-helper.js'; // T-195 辊道逐 instance 自转(替代整组刚体翻转的 im.rotation 写法)
import { createOverheadCrane, craneCycle } from './factory/equipment/overhead-crane.js'; // T-094 厂房桥式起重机(行车:双梁+牛腿承轨+葫芦+吸盘吊具,节拍纯函数共用)
import { createRawCrane } from './factory/equipment/raw-crane.js'; // U-19-D 阶段二 原片包吊运行车(悬挂式单梁 + 吸盘横担 + A 字周转架) // U19D2-CRANE
import { createAgvCharger, chargerState } from './factory/equipment/agv-charger.js'; // T-095 AGV 充电站(北道过站补能,状态纯函数共用)
import { createMaterials } from './factory/materials.js'; // T-021 全厂统一材质库(拉丝不锈钢/烤漆/玻璃/橡胶/塑料)
import { glassMaterial, setGlassRefractionEnabled, glassDesignTransmission } from './factory/materials.js'; // T-041 工位玻璃材质(中空/夹胶工位视觉投影)+ 2026-11-09 折射总开关/设计值台账
import { Equipment } from './factory/equipment/equipment-base.js'; // T-035 统一设备基类(骨骼封装)
import { LOADING, CUTTING, EDGING, WASHING, EDGEDOWN, HSTFURNACE, UPTABLE, FURNACE, QUENCH, DOWNTABLE, VWASH, IGPRESS, GLUE, IGFLIP, IGLIGHT, IGOUT, BUTYLCOAT, MOLSIEVE, BENDER, BREAKTABLE, LASERMARK, DEEDGE, CLEANROOM, TRANSFER, VACPRESS, AUTOCLAVE, LAMWASH, ASRS, AGV, MEASURING, DRILL, ARGONFILL, LAMTRIM } from './config/equipment-config.js';
import { ENVDETAILS, PARTICLES, HEATHAZE, DAYNIGHT, AUTOTOUR, FOLLOW_FLOW, VIEWPRESETS, DEVICEFOCUS, DEMOSCRIPT, KEYHINTS, ONBOARD, SCREENMARK, BRAND, QUALITY, RAWYARD, SOUNDFX, ALARMSOUND, CRANE, AGVCHARGER, BRIDGES, HARP_RACKS, WATERPLANT, AIR_STATIONS, COOL_TOWERS, SCRAP_BINS, MERGE_TABLES, LOADING_CARTS, AMBIENTHOVER, IDLABEL, SMARTLINE, WATERPIPE, AIRPIPE, POWERNET, GASPIPE, VENT, FIREPIPE, VACUUMPIPE, CCTV, LIGHTNING, ACCESS, NETWORK, EMERGENCYPOWER, PA, HVAC, LIGHTING, FAS, EMS, PV, ANDON, GDAS, ROADTRAFFIC, RWRS, WORKERS, PIPEBRACKETS } from './config/factory-layout.js'; // T-147 玻璃连续流转 3D ID 标签(数字孪生"每片玻璃可追溯"可视化) + T-14x 智能连线 + T-175 压缩空气管网 + T-176 动力配电 + T-177 给排水管网 + T-178 天然气管道 + T-179 通风排烟 + T-180 消防系统 + T-181 真空系统 + T-182 CCTV 视频监控 + T-183 防雷接地系统 + T-184 门禁/周界防范系统 + T-185 通信网络系统 + T-186 应急供电系统 + T-187 公共广播系统 + T-188 车间空调与净化系统 + T-189 智能照明控制系统 + T-190 火灾自动报警系统(FAS) + T-191 环保在线监测系统(EMS) + T-192 屋顶分布式光伏发电系统(PV) + T-193 生产线安灯呼叫系统(ANDON) + T-194 厂区可燃气体与有毒气体检测报警系统(GDAS) + T-195 厂区道路与交通组织可视化系统(ROADTRAFFIC) + T-196 雨水回收利用系统(RWRS) + U-01 工位人员(WORKERS)
import { GlassFlow } from './simulation/glass-sim.js'; // T-036 玻璃片级状态机(M4 逻辑心脏)
import { SIM } from './config/simulation-config.js'; // T-036 玻璃流转仿真配置(状态/时长/品种/节拍)
import { isUrgentOrderLamp } from './config/order-lamp-palette.js'; // P1 ⑤c 后续子项(2026-11-12):订单灯五态单一事实源的第三消费点(遥测 order.urgentCount)
import { ConveyorSim } from './simulation/conveyor.js'; // T-037 辊道输送仿真(状态机玻璃 → 辊道视觉玻璃)
import { auditSummary, auditTransports, finishedCarryPaths, finishedCarryPose } from './simulation/world-model.js'; // T-152 世界模型审计/成品转运路径与位姿(供探针断言"成品瞬移"已消除)
import { createBridges } from './factory/equipment/conveyor-bridge.js'; // T-107 过桥输送辊道(物理连接产线,消除孤岛)
import { createHarpRacks } from './factory/equipment/harp-rack.js'; // T-108 立式理片笼(切割后理片缓存,与过桥串联物流骨架)
import { createWaterPlants } from './factory/equipment/water-plant.js'; // T-109 三级沉淀池+循环水泵房(湿法水循环,环评强制)
import { createAirStations } from './factory/equipment/air-station.js'; // T-111 压缩空气站(P3-2 公辅供气)
import { createCoolingTowers } from './factory/equipment/cooling-tower.js'; // T-131 厂区闭式冷却塔(循环水冷却公辅)
import { createSmartLine } from './fx/smart-line.js'; // T-14x 智能连线(物流流向)可视化层
import { createAirPipe } from './fx/air-pipe.js'; // T-175 压缩空气管网(车间集中供气)可视化层
import { createPowerNet } from './fx/power-net.js'; // T-176 车间动力配电系统(能源介质可视化层)
import { createWaterPipe } from './fx/water-pipe.js'; // T-177 给排水管网(车间集中供排水)可视化层
import { createGasPipe } from './fx/gas-pipe.js'; // T-178 天然气(燃气)管道可视化层(燃气介质维度)
import { createVentSystem } from './fx/vent-system.js'; // T-179 车间通风与排烟系统(建筑环境控制维度)
import { createFirePipe } from './fx/fire-pipe.js'; // T-180 消防系统可视化层(消防给水管网 + 自动喷淋 + 室外消火栓)
import { createVacuumPipe } from './fx/vacuum-pipe.js'; // T-181 真空系统可视化层(中央真空泵房 + 架空真空管 + 真空分配器)
import { createPipeBrackets } from './fx/pipe-brackets.js'; // P1-2 管网支墩支架落地支撑层(四管网门形/立柱支墩 + 母线槽门形支架,IM 合并)
import { createCCTV } from './fx/cctv-system.js'; // T-182 CCTV 视频监控系统(GB50198/GB/T50115 安防系统普查新维度)
import { createLightning } from './fx/lightning-protection.js'; // T-183 防雷接地系统(GB 50057-2010《建筑物防雷设计规范》建筑环境控制/防雷安全新维度)
import { createAccess } from './fx/access-control.js'; // T-184 门禁/周界防范系统(GB 50348-2018《安全防范工程技术标准》安防/弱电系统普查新维度)
import { createNetwork } from './fx/network-system.js'; // T-185 通信网络系统(GB 50311-2016《综合布线系统工程设计规范》信息/通信系统普查新维度)
import { createEmergencyPower } from './fx/emergency-power.js'; // T-186 应急供电系统(GB 50052-2009《供配电系统设计规范》+ GB 17945-2010《消防应急照明和疏散指示系统》公辅/能源/介质/servicing 系统普查新维度)
import { createPA } from './fx/pa-system.js'; // T-187 公共广播系统(GB 50526-2010 / GB/T 50526-2021《公共广播系统工程技术规范》公辅/能源/介质/servicing 系统普查新维度)
import { createHVAC } from './fx/hvac-system.js'; // T-188 车间空调与净化系统(GB 50019-2015《工业建筑供暖通风与空气调节设计规范》+ GB 50472-2008《电子工业洁净厂房设计规范》公辅/能源/介质/servicing 系统普查新维度)
import { createLighting } from './fx/lighting-system.js'; // T-189 智能照明控制系统(GB 50034-2013《建筑照明设计标准》+ GB/T 2099 KNX 建筑自动化总线 + JGJ 16-2008 民用建筑电气设计规范 公辅/能源/介质/servicing 系统普查新维度)
import { createFAS } from './fx/fas-system.js'; // T-190 火灾自动报警系统(GB 50116-2013《火灾自动报警系统设计规范》+ GB 16806-2006《消防联动控制系统》+ GB 4717-2005《火灾报警控制器》 公辅/能源/介质/servicing 系统普查新维度)
import { createEMS } from './fx/ems-system.js'; // T-191 环保在线监测系统(HJ 75-2017《固定污染源烟气排放连续监测技术规范》+ GB 12348-2008《工业企业厂界环境噪声排放标准》 公辅/能源/介质/servicing 系统普查新维度)
import { createPV } from './fx/pv-system.js'; // T-192 屋顶分布式光伏发电系统(GB/T 50866-2013《光伏发电站接入电网技术规定》+ GB 50794-2012《光伏发电站施工规范》+ NB/T 32004-2018《光伏并网逆变器技术规范》 公辅/能源/介质/servicing 系统普查新维度 — 绿色能源)
import { createAndon } from './fx/andon-system.js'; // T-193 生产线安灯呼叫系统(GB/T 20711.1-2008 制造执行系统功能模型 + 丰田生产方式 TPS「安灯」精益管理 公辅/能源/介质/servicing/生产管理 系统普查新维度) + U-03 triggerAnomaly 异常联动
import { createGDAS } from './fx/gdas-system.js'; // T-194 厂区可燃气体与有毒气体检测报警系统(GB 50493-2009《石油化工可燃气体和有毒气体检测报警设计规范》+ GB 12358-2006 作业场所环境气体检测报警仪 + GB 15322.1-2019 可燃气体探测器 公辅/能源/介质/servicing/安全 系统普查新维度 — 工业安全气体检测)
import { createRoadTraffic } from './fx/road-traffic.js'; // T-195 厂区道路与交通组织可视化系统(GB 5768-2022《道路交通标志和标线》+ GB 4387-2008《工业企业厂内铁路、道路运输安全规程》+ GB 51038-2015《城市道路交通设施设计规范》公辅/能源/介质/servicing/安全管理 系统普查新维度 — 厂区道路标线/限速/物流停车/门卫/道闸/LPR)
import { createRWRS } from './fx/rwrs-system.js'; // T-196 雨水回收利用系统(GB 50015-2019《建筑给水排水设计标准》+ GB 50400-2016《海绵城市建设技术指南——低影响开发雨水系统构建》+ GB/T 18920-2020《城市污水再生利用 城市杂用水水质》公辅/能源/介质/servicing/海绵城市 第二十一维度 — 屋面雨水收集·初期弃流·砂滤消毒·调蓄回用·入渗井·透水铺装)
import { createTransferConveyor } from './fx/transfer-conveyor.js'; // T-151 转运辊道(玻璃全程可见承载,世界模型物流拓扑)
import { createFinishedCarry } from './fx/finished-carry.js'; // T-152 成品区 AGV 单玻璃绑定(消除成品瞬移,沿南主干道连续承运)
import { createWorkers } from './factory/worker.js'; // U-01 工位人员(各工序作业人员,1:1 还原真实工厂生产)
import { createPatrol } from './simulation/patrol-route.js'; // U-14/A5 第 2 轮:巡检员固定动线(固定路线 + 定点检查,纯逻辑)
import { createScrapBins } from './factory/equipment/scrap-bin.js'; // T-111 废料/碎玻璃收集箱(P3-4 安监强制)
import { createMergeTables } from './factory/equipment/merge-table.js'; // T-112 钢化前汇流排片滚台(P1-2 卧式理片+汇流)
import { createLoadingCarts } from './factory/equipment/loading-cart.js'; // T-113 原片取片车(P2-2 原片架→上片台连接 / 闭环 P2-1 取片车)
import { normalizeAmbientHover, buildAmbientEntries, composeNameplateSub, createAmbientTag } from './fx/ambient-tag.js'; // T-124 环境承接设备悬停辨识(设备铭牌式名称牌:悬停环境设备浮出名称,可点设备悬停反馈 T-080 之外的辨识补齐);T-125 名称牌副行"编号 · 功能"(主标识三要素)
import { makeIdentify, escapeHtml, sceneAudit } from './fx/pick-identify.js'; // T-149 任意建模组件点击辨识(纯逻辑:命中归属 device/ambient/generic + 场景普查漂浮标记)
import { normalizeIdLabelOpts, stateAbbr, createIdLabel, refreshIdLabel } from './fx/glass-id-label.js'; // T-147 玻璃连续流转 3D ID 标签(数字孪生"每片玻璃可追溯"3D 可视化:每片 in-flight 玻璃上方挂 ID Sprite)
import { GrindEnvelope, grindOutput, mistStep } from './simulation/edge-anim.js'; // T-039 磨边工艺动画(磨削负荷包络 + 水雾粒子步进)
import { heatColor, zoneHeat, zoneIdxAt } from './simulation/temper-anim.js'; // T-040 钢化工艺动画(炉内加热变色 + 出炉急冷) + S-07 分区温度梯度
import { lineSlot, pressStroke, glueTrace, rollPath, gasPhase, linePose } from './simulation/line-anim.js'; // T-041 中空/夹胶工艺动画(合片/打胶/压合)+ T-101 充气板压 + T-135 连续位姿
import { createGlueLevelMonitor } from './simulation/glue-level.js'; // T-149 打胶机 A/B 桶液位状态机
import { AgvNav, agvPose } from './simulation/agv-nav.js'; // T-042 AGV 路径导航(激光导航路径 + 避让 + 取放玻璃动作)
import { AgvFleet } from './simulation/agv-fleet.js'; // T-086 AGV 车队调度(多车任务语义派生 + 车队快照)
import { StackerOp } from './simulation/asrs-anim.js'; // T-043 堆垛机存取货动作(行走/升降/货叉伸缩/托起放下)
import { Scheduler, bottleneck, utilizations } from './simulation/scheduler.js'; // T-044 生产调度模拟(订单→切割尺寸分配→产线排程→节拍计算)
import { SimClock } from './core/clock.js'; // T-045 全局仿真时钟(1x/5x/30x 快进、暂停/播放、重置)
import { KpiSim } from './data/kpi.js'; // T-046 实时 KPI 模拟(产量/良率/能耗/OEE,纯逻辑零 THREE)
import { createKpiPanel } from './ui/kpi-panel.js'; // T-046 KPI 面板(右上角工业深色卡片)
import { LineStatus } from './data/line-status.js'; // T-047 产线状态看板(状态灯/节拍/在制数/利用率,纯逻辑零 THREE)
import { createLinePanel } from './ui/line-panel.js'; // T-047 产线状态看板(左上角 SCADA 面板)
import { TempSim, heaterGlowFactor } from './data/temp-curve.js'; // T-048 钢化炉温度曲线(各区实时温度,纯逻辑零 THREE)+ T-085 发热丝亮度温度因子
import { createTempPanel } from './ui/temp-panel.js'; // T-048 温度曲线面板(左中 canvas 自绘)
import { drawTempCanvas, wirePulseCycle } from './factory/equipment/tempering-furnace.js'; // T-048 数显屏重绘(读数与曲线同源) + T-143 发热丝分区脉动节拍纯函数
import { DeviceMonitor, DEVICE_DEFS, bufferStats } from './data/device-monitor.js'; // T-049 设备监控(点击设备 → 参数面板,纯逻辑零 THREE)+ T-117 缓存设施占用统计(理片笼/汇流台占用槽数)
import { createDevicePanel } from './ui/device-panel.js'; // T-049 设备参数面板(右侧中部弹出)
import { AlarmCenter } from './data/alarm.js'; // T-050 报警系统(规则触发 + 模拟注入 + 事件生命周期,纯逻辑零 THREE)
import { createAlarmPanel } from './ui/alarm-panel.js'; // T-050 报警面板(底部中央 SCADA 列表)
import { OrderBoard } from './data/order-board.js'; // T-051 订单看板(订单进度/交期倒计时/当前工序,纯派生零 THREE)
import { createOrderPanel } from './ui/order-panel.js'; // T-051 订单看板面板(右上 KPI 下方订单卡片列)
import { EnergySim } from './data/energy.js'; // T-052 能耗分析(电/气/水三表仪表与曲线,纯逻辑零 THREE)
import { createEnergyPanel } from './ui/energy-panel.js'; // T-052 能耗分析面板(右侧仪表 + canvas 三曲线)
import { PieceTrace } from './data/piece-trace.js'; // T-053 片级追踪(点选批次/输入编号 → 高亮其在厂内位置,纯逻辑零 THREE)
import { createTracePanel } from './ui/trace-panel.js'; // T-053 片级追踪面板(左下:批次按钮 + 编号输入 + 追踪列表)
import { installUiTheme } from './ui/theme.js'; // T-054 SCADA 统一主题(注入 :root CSS 变量 + 组件基类,视觉唯一数据源 config/ui-theme.js)
import { DemoTelemetrySource, TelemetryManager, TELEMETRY_TAGS } from './data/telemetry.js'; // T-055 数据接口抽象层(标签注册表 + 演示源 + 管理器;OPC UA/Modbus 适配器桩预留在该模块)
import { createPostFX } from './fx/postfx.js'; // T-058 后期处理管线(Bloom/GTAO 环境遮蔽/TAA,主开关 + 逐项开关,性能可切换)
import { createParticleFx } from './fx/particles.js'; // T-059 粒子特效层(软粒子贴图 + 除尘气流)
import { createFurnaceHeatHaze } from './fx/heat-haze.js'; // T-060 热辐射效果(钢化炉口红色热浪:半透明发光面 + 热浪粒子)
import { snapshotStacks } from './fx/glass-stack.js'; // T-062 玻璃堆栈效果(原片堆场层叠折射:InstancedMesh 一体堆垛 + 错层/色调微变)
import { createDayNight } from './fx/day-night.js'; // T-063 日景/夜景模式切换(灯光/背景/IBL/曝光两套目标值 + 缓动插值)
import { createCameraFX } from './fx/camera-fx.js'; // T-064 相机效果(暗角默认开 + 景深 Bokeh 默认关保性能,经 postfx 注入合成器)
import { collectPerfSnapshot } from './core/perf-stats.js'; // T-065 性能统计(场景普查/渲染统计/大分组定位,纯函数)
import { autoInstanceGroups, mergeStaticGroups, mergeEquipmentStatic, instanceStaticScene, collectJointClosure } from './core/auto-instance.js'; // T-102 静态重复几何自动实例化(厂级系统小件合批,降 draw calls)+ 2026-11-09 同材质不同几何合并 + 2026-11-10 设备关节化合批(#7)
import { dedupePrimitiveGeometriesAsync } from './core/geometry-dedupe.js'; // 2026-11-10 基础几何去重(T-197 分帧:异步分桶版,同步版保留供 node 直测)
import { createControlBar } from './ui/control-bar.js'; // T-138 统一控制栏(合并演示控制台 + 5 条控制条)
import { createPanelManager, ROLE_PRESETS } from './ui/panel-manager.js'; // T-138 统一面板框架(折叠 + 显隐设置) + U-11-07 角色模式预设
import { createPanelWindowEngine, WINDOW_LAYOUT_KEY, serializeLayout, parseLayout } from './ui/panel-window.js'; // V2-01 窗口自由化引擎 + P2-2 悬浮位置持久化
import { createLayoutShell } from './ui/layout-shell.js'; // T-102 布局外壳(可折叠边缘栏 + 底部控制台,展示区最大化)
import { createAutoTour } from './fx/auto-tour.js'; // T-067 自动导览模式(30 秒开场镜头序列:全厂 → 钢化线 → 数据看板)
import { createViewPresets } from './fx/view-presets.js'; // T-068 多视角预设(鸟瞰/产线跟随/设备特写/驾驶舱,复用导览关键帧插值)
import { createDeviceFocus } from './fx/device-focus.js'; // T-069 设备聚焦(点击设备 → 飞近 + 高亮 + 信息卡,复用导览关键帧插值)
import { createDeviceBadgeSystem } from './fx/device-status-badge.js'; // U-11-06 设备状态 3D 徽章(关键设备头顶 Billboard 色码徽章,状态进场景)
import { createAlarmFocus } from './fx/alarm-focus.js'; // U-11-09 异常聚焦联动(新报警自动切镜头 + 上下文过滤 + 报警面板展开)
import { injectRoots, setFault, update as deviceFaultUpdate, reset as deviceFaultReset, snapshot as deviceFaultSnapshot } from './fx/device-fault.js'; // I-05 设备故障可视化(异常触发→红色脉冲 glow)
import { createAnomalyEngine } from './simulation/anomaly-engine.js'; // U-03 生产异常工况事件引擎(磨边崩边/辊道堵片/急停/返工回流,确定性真实事件流)
import { createChangeoverEngine } from './simulation/changeover-engine.js'; // U-04 换型换产(订单边界事件/换型停顿/换型耗时计入交期)
import { createProcessParams } from './simulation/process-params.js'; // U-05 工艺参数驱动(钢化随厚度/高压釜三段曲线/充氩浓度)
import { createRawStock } from './simulation/raw-stock.js'; // U-06 原片物流与利用率(库存台账/进货/取片/余料回库)
import { createQcChain } from './simulation/qc-chain.js'; // U-07 质检链(崩边/露点/气泡/合格证 + 一次合格率真实累计)
import { createShipping } from './simulation/shipping.js'; // U-08 成品包装与发运(打包/集货/发运单 + 道闸联动)
import { createSchedule } from './simulation/schedule.js'; // U-09 班制昼夜生产(班次引擎/交接班/KPI 清零/夜间联动)
import { createDemoScript } from './fx/demo-script.js'; // T-070 生产演示剧本(一键执行"启动订单 → 玻璃流转 → 出库 → KPI 变化")
import { createHelpSystem } from './ui/help-system.js'; // T-138 统一帮助(合并 T-071 快捷键提示 + T-072 首次引导 为单一浮层 #keyhelp)
import { createShowroomMode } from './ui/showroom-mode.js'; // U-11-01 展厅模式(X 键一键净屏演示:隐藏四向 chrome + 数据面板,保留屏角把手 + 光标隐藏)
import { createScreenMark } from './ui/screen-mark.js'; // T-073 截图/演示帧标记辅助(纯净演示帧:一键隐藏全部 UI + 帧标记条 + ?clean=1)
import { setLabelSpritesHidden, labelSpriteSnapshot, updateLabelGovernance, labelGovernanceStats, labelToneStats } from './fx/label-sprite.js'; // U-14 驾驶舱 P1 ⑥-1/⑥-2/⑥-3:3D 标签牌集中台账 + 纯净帧一键全隐 + 数量上限/视距 LOD + 样式治理(零新增几何)
import { pureFrameLabelSpec, labelToneSnapshot } from './config/label-governance.js'; // ⑥-2 纯净帧联动规格 / ⑥-3 样式规格快照,均消费事实源
import { createBrandBar } from './ui/brand-bar.js'; // T-074 客户定制点预留(品牌 Logo 位/厂名位/配色可配,顶部品牌横幅)
import { createQualityPresets, detectDeviceTier } from './fx/quality-presets.js'; // T-075 性能档位切换 + T-196 低配设备自动降档
import { createGlassRefractionToggle } from './fx/glass-refraction.js'; // 2026-11-09 性能:玻璃折射档位开关(关时省掉透射二次全场景渲染)
import { applyBrandOverrides } from './ui/theme.js'; // T-074 客户定制配色覆盖(BRAND.accent/accentAlt → SCADA 主题强调色,改一处全厂生效)
import { createFpsMeter } from './core/fps-meter.js'; // T-077 帧率实测(rAF 计数 → 滑动窗口 fps + 累计统计,挂 __FPS__ 钩子供性能达标实测/巡检)
import { createSoundFX } from './fx/sound-fx.js'; // T-087 按钮音效反馈(演示控制台/控制条按钮轻提示音,Web Audio 程序化合成 + 可选开关)
// V2-05 模式指示器(U-11 第二期:顶栏「当前模式」徽标 监控/仿真/巡检,切换二次确认)
import { createModeIndicator, DEFAULT_MODE } from './ui/mode-indicator.js';
// V2-06 智能下钻(U-11 第二期:KPI→产线→设备→工艺 层级下钻,纯函数路径引擎)
import { DRILLDOWN_TREE, drilldownPath, drillUp, focusOf, breadcrumbOf, drillDown, canDrillDown, childrenOf } from './sim/drilldown.js';
import { mountDrilldownBar, renderDrilldownBar } from './ui/drilldown-bar.js'; // ⑨UI-BINDING(import) 下钻面包屑条（⑨ UI 绑定第 1 子项）
import { resolveFocusTarget } from './sim/focus-route.js'; // ⑨UI-BINDING(focus-import) 下钻焦点 → 相机通道（⑨-2 预设/设备双通道）
import { CONTEXT_SOURCES, contextFor } from './sim/panel-context.js'; // ⑨UI-BINDING(ctx-import) 面板上下文分层来源（⑨-3）
import { LEVELS } from './sim/drilldown.js'; // ⑨UI-BINDING(ctx-levels) 层级中文名（⑨-3 上下文条文案）
import { hoverGate, HOVER_GATE_SPEC } from './sim/hover-gate.js'; // HOVERGATE(2026-12-03) 悬停拾取节流判定纯函数（零 THREE/零 DOM，node 直测）
// V2-07 临时置顶(U-11 第二期:双击面板标题置顶锁定,Esc 取消)
import { toggleOntop, clearOntop, ontopSnapshot, shouldToggleOntop, ontopClass, buildOntopCss } from './ui/panel-ontop.js';
// V2-09 全局状态色/高级灰(U-11 第二期:ISA-101 四态色码,异常高亮)
// P1 ⑤ 首子项(2026-11-08):色值统一收敛到 src/config/status-palette.js 单一事实源,
// fx/device-status-badge.js 现为 re-export;此处补 syncPanelStatus 供主循环接线。
import { PANEL_STATUS_COLORS, normalizeStatusCls, isException, mapBadgeToPanel, applyAdvancedGray } from './fx/device-status-badge.js';
import { STATUS_PALETTE, syncPanelStatus } from './config/status-palette.js';
import { createSceneExporter } from './fx/export-gltf.js'; // 2026-10-09 场景导出(Three.js → glTF/GLB,供 Unity 等引擎导入)

// T-054 SCADA 统一主题:启动即注入(幂等),全部数据看板 var(--scada-*) 引用同一令牌表
installUiTheme();

// ---------- T-099 加载过程可视化(GB/T 25000.51 反馈及时性) ----------
// 初始化分阶段更新 #boottext 文案(初始化引擎 → 构建设备 → 装配看板 → 就绪),
// 动画首帧前 bootDone() 淡出移除 —— 初始化数秒内观众有明确"正在加载"反馈,
// 防误判白屏=故障;boot 元素最终移除语义不变(自动化探针沿用)。
const bootEl = document.getElementById('boot');
const bootTextEl = document.getElementById('boottext');
function bootText(t) { if (bootTextEl) bootTextEl.textContent = '玻璃加工厂数字孪生 · ' + t; }
function bootDone() {
  if (!bootEl || bootEl.dataset.done) return;
  bootEl.dataset.done = '1';
  bootEl.style.transition = 'opacity .6s ease';
  bootEl.style.opacity = '0';
  setTimeout(() => { bootEl.remove(); }, 700);
}

// ---------- T-197 加载分帧(2026-11-10 第四轮性能 #8) ----------
// 背景:main.js 顶层 4840 行同步装配(36 台设备 + 36 个厂级系统 + 6 遍合批优化)
//   单个长任务最长 ~8.5s,load ~13s;浏览器整个装配期无法响应输入/绘制。
// 方案:**ESM 顶层 await 分段让出**(top-level await,Vite target es2022)——
//   在重负载段落之间 `await frameYield()`,把单一同步长任务切成多个 ≤300ms 段,
//   浏览器在段间得以绘制 boot 进度、响应输入。选 setTimeout 而非 rAF:headless
//   环境 rAF 可能冻结(与 initParticleFx 的 setTimeout 兜底同源教训)。
// 纪律(逐条真机/静态排查,勿删):
//   ① 函数声明提升不受 await 影响,但 **const/let 有 TDZ** —— 装配窗口内触发的
//      回调若引用未初始化 const 会 ReferenceError。已逐个核对:boot 遮罩(#boot
//      fixed 全屏)挡住全部指针事件 → 拾取/悬停回调不会触发;键盘/resize 在遮罩
//      期触发也只触碰已声明的 const(每处让出点都只让"其后不再有回调引用新 const"
//      的边界的……实际上**每处让出点之前的全部监听器回调所引用的 const 都已声明**,
//      因为监听器只在该让出点之前的语句里注册,引用的 const 又在其注册语句之前)。
//      → 唯一例外:拾取监听器(L3218)回调链 handleDevicePick→selectDevice 引用
//      deviceFocus(L3652)。**该监听器与其引用变量之间严禁插让出点**(此区间是纯
//      事件绑定+函数声明,零几何构建开销,无需让出)。
//   ② setTimeout(0) 让出粒度 = 一轮宏任务;frameYield(label) 同时推进 boot 文案,
//      让遮罩期呈现真实装配进度(初始化引擎→厂房→产线→公辅→仿真→合批优化)。
//   ③ bootDone() 与 animate() 必须在全部让出点之后(保持文件尾现状)。
// 性能取证(2026-12-03):逐段记录装配墙钟耗时 → window.__BOOTTIMES__(label/ms/at),
//   仅供探针与控制台读取,不参与渲染。用途:定位"加载卡在哪一段",不凭感觉优化。
const _bootMarks = [];
let _bootT0 = performance.now();
let _bootLabelAt = '(模块求值)'; // 上一段的名字:让出点属于**段尾**,记录的耗时属于该段(不是下一段)
const frameYield = (label) => {
  const now = performance.now();
  _bootMarks.push({ label: _bootLabelAt, ms: +(now - _bootT0).toFixed(1), at: +now.toFixed(1) });
  _bootT0 = now;
  _bootLabelAt = label || _bootLabelAt;
  if (!window.__BOOTTIMES__) window.__BOOTTIMES__ = _bootMarks;
  if (label) bootText(label);
  return new Promise((r) => setTimeout(r, 0));
};

// ---------- T-074 客户定制点预留(品牌 Logo 位 / 厂名位 / 配色可配) ----------
// 客户演示前定制只需改 config BRAND 段:厂名(顶部品牌栏 + 浏览器标题同步)、
// Logo 图片 URL(留空 = 程序化双片玻璃图形占位)、accent/accentAlt(配色可配 →
// 经 applyBrandOverrides 覆盖 SCADA 主题 cyan/orange,改一处全厂看板强调色同步变,
// 默认值与现值一致 → 视觉零变化)。纯净帧(SCREENMARK.roots 含 brandbar)一并隐藏。
applyBrandOverrides({ accent: BRAND.accent, accentAlt: BRAND.accentAlt });
const brandBar = createBrandBar({ settings: BRAND });
// T-138 统一面板框架:登记全部数据面板 + 品牌栏齿轮(显隐设置入口)
const panelManager = createPanelManager();
panelManager.mountGear(document.getElementById('brandbar'));
window.__PANELMANAGER__ = panelManager; // T-138 调试钩子(自动化验证:面板显隐/折叠/设置弹层)
// U-11-07 角色模式:品牌栏「角色」选择器 → 面板显示过滤(角色只影响呈现与优先级,
// 不耦合业务逻辑 —— 与 v2.3 角色原型设计约束一致;切回演示模式恢复用户显隐配置)
brandBar.attachRoleSelect({
  roles: ROLE_PRESETS,
  onSelect: (roleId) => panelManager.setRole(roleId),
});
window.__BRAND__ = brandBar; // 调试钩子(自动化验证:品牌栏/厂名/Logo 位/配色变量)

// ---------- V2-05 模式指示器(顶栏「当前模式」徽标:监控/仿真/巡检) ----------
// 模式语义(mode-meta.js 纯数据):monitor=实时数据/高级灰、simulation=演示数据/高亮、inspection=巡视动画。
// 默认仿真;切换走二次确认(错误预防,符合 ISA-101 明确模式区分)。
const modeIndicator = createModeIndicator({ mode: DEFAULT_MODE });
document.getElementById('brandbar').appendChild(modeIndicator.root);
window.__MODE__ = modeIndicator; // 调试钩子(自动化验证:模式徽标文本/切换二次确认/snapshot)

// ---------- V2-09 全局状态色/高级灰(ISA-101) ----------
// 语义层已由 dev-statuscolor 在 fx/device-status-badge.js 追加(4 态色码 + mapBadgeToPanel +
// applyAdvancedGray)。P1 ⑤ 首子项(2026-11-08):色值统一到 config/status-palette.js
// 单一事实源;此处除保留原导出面外,补 SOURCE/签名,并由 0.25s 节流块把真实设备状态
// 写入 panelStatus(消除原「死代码孤岛」,见 docs/authenticity-params.md §16)。
const statusColorState = { dim: true, panelStatus: {}, gray: {}, synced: 0 }; // dim=高级灰开关(异常自动高亮)
window.__STATUSCOLOR__ = {
  state: statusColorState, PALETTE: PANEL_STATUS_COLORS, SOURCE: STATUS_PALETTE,
  normalizeStatusCls, isException, mapBadgeToPanel, applyAdvancedGray, syncPanelStatus,
  // M2 P2-E:全局 dim 的产品侧真实消费者(消除「只写不读」死字段)。
  // 语义:仅当 7 台关键设备全部处于正常态时才启用全局高级灰;供真机探针与后续面板消费。
  allNormal: () => statusColorState.dim === true,
}; // 调试钩子(自动化验证:色码/异常判定/高级灰/同源接线/全局正常态)

// ---------- V2-06 智能下钻(层级路径引擎:KPI→产线→设备→工艺) ----------
// 纯函数路径引擎在 sim/drilldown.js(可测);此处仅暴露状态 + 上下钻动作,供 UI 绑定。
// 完整交互(点 KPI 卡片 → 切镜头 + 面板过滤 + 面包屑)在 __DRILLDOWN__ 钩子暴露,后续面板绑定消费。
const drilldownState = { breadcrumb: [DRILLDOWN_TREE.id], focus: null }; // 当前面包屑路径 + 当前聚焦(tree 即 root)
function drilldownApply(pathIds) {
  drilldownState.breadcrumb = pathIds;
  renderDrilldownBar(pathIds); // ⑨UI-BINDING(render) 导航即刷新面包屑（未挂载时为空操作）
  const f = focusOf(pathIds);
  drilldownState.focus = f;
  applyFocusFlight(f); // ⑨UI-BINDING(focus) 下钻/回钻即飞行（预设/设备双通道，实现在下方 ⑨ 块）
  applyDrilldownContext(f, pathIds); // ⑨UI-BINDING(ctx-apply) 下钻层级 → 分层上下文（来源 drilldown，⑨-3）
  return f;
}
window.__DRILLDOWN__ = { tree: DRILLDOWN_TREE, state: drilldownState, drilldownPath, drillDown: (id) => drilldownApply(drilldownState.breadcrumb.length ? drillDown(drilldownState.breadcrumb, id) : [id]), drillUp: () => { drilldownApply(drillUp(drilldownState.breadcrumb)); }, apply: drilldownApply, focusOf, breadcrumbOf, childrenOf, canDrillDown }; // 调试钩子(自动化验证:下钻路径/聚焦/面包屑)
// ⑨UI-BINDING BEGIN（2026-11-25 轮：下钻面包屑条 —— L1 产能 › L2 产线 › L3 设备 › L4 工艺）
// 只补「可见的层级入口/出口」：面包屑回钻 + 下一层候选下钻，两条路径都回灌 drilldownApply()。
// 相机飞行与面板上下文过滤须单独定义优先级，登记为 ⑨ 后续子项 —— 本块刻意不越界，
// 不加任何既有面板/相机状态的耦合。
// 守卫 ⑧ 段按首尾标记整块剥离后再与改前备份逐字节比对（换据不削弱，见 scripts/_lib/mainjs-ui-binding.mjs）。
mountDrilldownBar({
  initialPath: drilldownState.breadcrumb,
  onNavigate: (ids) => drilldownApply(ids),
});

// ⑨-2 下钻相机飞行（2026-11-26）：把 focusOf() 给出的 focus 交给对应机位系统。
//   为什么需要它：下钻树里 `focus` 一个字段被两套系统共用 —— 预设 id（overview/line/
//   detail/cockpit）走多视角，设备键（cutting/hstfurnace/autoclave…）走设备聚焦；
//   ⑨ 首子项只做面包屑，focus 算出来没有任何消费者 → 点面包屑相机不动。
//   通道判定交给纯函数 resolveFocusTarget()（src/sim/focus-route.js），本处只做副作用：
//     · preset → viewPresets.flyTo(id)（L1/L2/L4 的叙事机位）
//     · device → deviceFocus.focus(buildFocusInfo(id))（与点击设备同一套姿态计算）
//   刻意**不做事**（边界，不是遗漏）：
//     · 不 selectDevice：相机飞近不等于选中设备，面板上下文过滤属 ⑨-3，需与 U-11-03 的
//       #contextbar / #keyhintbar 互斥优先级一起定义；本子项只动相机，不动面板状态。
//     · 不做未识别 focus 的默认机位兜底：宁可不动，也不把用户镜头甩到随机位置。
//   TDZ 纪律：本块执行早于镜头系统初始化（viewPresets/deviceFocus 在文件后段声明），
//   故**不直接引用两个 const**，而经 window 上的既有同一实例钩子取用（__VIEWPRESETS__ /
//   __DEVICEFOCUS__）；导航发生在用户点击时，彼时二者必已就绪。
function applyFocusFlight(f) {
  const presetIds = (window.__VIEWPRESETS__ && window.__VIEWPRESETS__.snapshot)
    ? window.__VIEWPRESETS__.snapshot().presets.map((p) => p.id)
    : [];
  const deviceKeys = Object.keys(DEVICEFOCUS.devices || {});
  const r = resolveFocusTarget(f && f.focus, { presetIds, deviceKeys });
  // flight 为**运行时附加字段**(不在 drilldownState 初值里声明,以保持既有语句逐字节不变),
  // 供 __DRILLDOWN__ / 真机探针核对「飞没飞、走哪条通道、为什么」。
  drilldownState.flight = r;
  if (r.channel === 'preset') {
    const vp = window.__VIEWPRESETS__;
    return vp && typeof vp.flyTo === 'function' ? vp.flyTo(r.id) : null;
  }
  if (r.channel === 'device') {
    if (!DEVICEFOCUS.enabled) return null; // 用户关了设备聚焦 → 尊重开关，不抢相机
    const df = window.__DEVICEFOCUS__;
    const info = buildFocusInfo(r.id);      // 中心坐标/高度/距离（DEVICEFOCUS 为唯一事实源）
    return df && info ? df.focus(info) : null;
  }
  return null; // unknown / empty：不飞
}
// ⑨-3 面板上下文过滤（2026-11-27）：下钻层级 → 分层上下文（来源 drilldown）。
//   为什么必须分层：设备点击（U-11-03）与导航写的是**同一个上下文槽**，单槽后写覆盖 ——
//   「点设备后再下钻」丢设备上下文，「下钻后点空白」把导航上下文一起清掉（面包屑停在 L3、
//   面板已回全局，状态发散）。分层后：导航压 drilldown 层、设备压 device 层（优先级更高），
//   清除「谁写谁清」，清完自动回退到下一层。
//   分层规则（同源覆盖 / 异源并存 / 按来源清除）在 src/sim/panel-context.js（零 THREE 零 DOM），
//   本处只做两件副作用：入栈 / 按层清除，**不自己判断优先级**（避免第二份规则）。
//   keep 的唯一事实源 = focusOf().panels：contextFor() 直接引用该数组，不复制第二份清单。
function drilldownLeafMeta(pathIds) {
  const crumbs = breadcrumbOf(pathIds);
  const leaf = crumbs[crumbs.length - 1] || null;
  const lv = leaf ? LEVELS.find((l) => l.id === leaf.level) : null;
  return { label: leaf ? leaf.label : '', levelName: lv ? lv.name : '' };
}

function applyDrilldownContext(f, pathIds) {
  const ctx = contextFor(f, drilldownLeafMeta(pathIds));
  if (!ctx) { panelManager.clearContext(CONTEXT_SOURCES.DRILLDOWN); return null; }
  panelManager.setContext(ctx);
  return ctx;
}

// ⑨UI-BINDING END

// ---------- V2-07 临时置顶(双击面板标题置顶锁定,Esc 取消) ----------
// V2-07 置顶引擎是纯函数(panel-ontop.js);此处把引擎绑定到每个已注册面板的 panel-head 上:
//   双击 head → 拦截单击折叠(避免叠加) + 调 toggleOntop 置顶(高亮描边 + z 提升);
//   再次双击同一面板 or Esc → clearOntop 解锁。z-index 用引擎递增计数(比现有面板大)。
const ontopState = { locked: false, panelId: null, z: 0 }; // 置顶运行时状态(纯函数引擎消费)
const ontopCss = buildOntopCss();
if (typeof document !== 'undefined') {
  const injectOntopCss = () => { const s = document.createElement('style'); s.textContent = ontopCss; document.head.appendChild(s); };
  injectOntopCss();
  // 对所有已注册面板(含后续动态注册)统一绑定双击
  const bindOntop = (panelId) => {
    const root = document.querySelector(`[data-panel-id="${panelId}"]`);
    if (!root || root.dataset._ontopBound) return; // 防重复绑定
    const head = root.querySelector('.panel-head');
    if (!head) return;
    root.dataset._ontopBound = '1';
    const toggle = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = toggleOntop(ontopState, panelId);
      Object.assign(ontopState, next);
      // 置顶时该面板展开(避免被折叠看不见),不置顶恢复
      if (next.locked) {
        root.classList.add(ontopClass(true));
        if (root.classList.contains('collapsed')) panelManager.toggleCollapse(panelId);
      } else {
        root.classList.remove(ontopClass(true));
      }
    };
    head.addEventListener('dblclick', toggle);
    // 双击判定:单击折叠由 panel-manager 的 head click 负责,这里仅双击时拦截。
    // 为防止"单击折叠 + 双击置顶"叠加,双击前 300ms 内的单击也跳过(由 shouldToggleOntop 决定是否拦截)。
  };
  // 已注册面板立即绑定 + 提供再次绑定入口(后续动态面板)
  const panelIds = panelManager.list ? panelManager.list().map((p) => p.id) : [];
  panelIds.forEach(bindOntop);
  window.__ONTOP__ = { state: ontopState, bind: bindOntop, toggle: (id) => { const n = toggleOntop(ontopState, id); Object.assign(ontopState, n); return ontopSnapshot(ontopState); }, clear: () => { Object.assign(ontopState, clearOntop(ontopState)); document.querySelectorAll('.panel-ontop').forEach((el) => el.classList.remove('panel-ontop')); }, snapshot: () => ontopSnapshot(ontopState), shouldToggleOntop, normalize: (s) => Object.assign(ontopState, s) }; // 调试钩子(自动化验证:置顶锁定/解锁/z 计数/快照)
  // Esc 取消置顶(与全局 Esc 处理协同 —— 此处仅清置顶态,不打断其它 Esc 行为)
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Escape' || e.key === 'Esc') && ontopState.locked) { window.__ONTOP__.clear(); }
  });
}


// ---------- 装配场景 ----------
bootText('初始化渲染引擎…');
// T-196 低配设备自动降档:渲染器创建前先探测硬件能力,弱设备关 MSAA(上下文级抗锯齿在
// 低档直渲染路径下仍有填充开销)。探测在创建渲染器之前、其上下文之外进行(临时上下文用完即释放)。
const _autoTier = QUALITY.auto ? detectDeviceTier() : null;
const scene = createScene();
const camera = createCamera();
const renderer = createRenderer({ antialias: _autoTier !== 'low' });
document.getElementById('app').appendChild(renderer.domElement);
// 性能(2026-12-03):**首个让出点前移** —— 模块在求值期独占主线程,浏览器无法上屏,
//   实测 FCP 落在 2.8s(整屏空白,像「打不开」)。此处先让出一轮宏任务,让 #boot 遮罩
//   在 ~1s 内可见(视觉终态不变,只是「正在加载」更早出现)。
await frameYield('正在初始化渲染引擎…');
bootText('正在构建厂房与产线设备…');

createEnvironmentMap(scene, renderer); // 环境贴图(IBL):PBR 环境反射,提升金属/玻璃质感(T-005)
const lights = createLights(scene); // T-057 环境光照:主光(投影)+ 天窗光 ×2 + 室内补光 ×11
createEnvironment(scene);
const building = createBuilding(scene); // 钢结构厂房(返回 group 供 T-102 自动实例化)
await frameYield('正在布置厂区安全标识…'); // 分帧①a(2026-12-03):厂房结构完成,让出一次
createLayoutZones(scene); // 厂区布局标识层(产线/仓储/AGV 区域,参数见 config/factory-layout.js)
createSafetyMarkings(scene); // T-030 厂区安全标识层(墙脚黄黑警示线 + 绿色安全通道 + 人行横道 + 安全出口标识)
const fireSafety = createFireSafety(scene); // T-122 厂房消防设施(室内消火栓 + 灭火器箱 + 疏散指示 + 应急照明,安监强制项)
window.__FIREFIGHT__ = fireSafety; // 调试钩子(自动化验证:消火栓/灭火器/疏散指示/应急照明统计与落位)
const factoryDoors = createFactoryDoors(scene); // T-129 厂房大门与安全出口(原片进料/成品发运卷帘门 ×2 + 安全出口门 ×4)
window.__FACTORYDOORS__ = factoryDoors; // 调试钩子(自动化验证:卷帘门/安全出口门统计与落位)
const envd = createEnvironmentDetails(scene); // T-031 厂区环境细节层(厂内照明灯架 + 管线桥架 + 除尘管道)
const visitor = createVisitorWalkway(scene); // T-032 参观通道(架空参观走廊 + 玻璃幕墙隔断)
await frameYield('正在构建原片堆场与成品区…'); // 分帧①b:厂区安全/消防/大门/参观通道完成
const { group: yard, labels: yardLabels, packs: yardPacks, craneTarget: yardCraneTarget } = createRawYard(scene); // T-033 原片堆场(A 型原片架 + 玻璃堆垛 + 规格标签;T-082 标签动态化;U-19-D 阶段二 吊运单元台账) // U19D2-CRANE
// T-034 成品区(L 型成品靠背架 + 缠绕膜包装成品 + 标识);
// U-12 批①⑥ WMS 看板动态化:返回 { group, wms },wms.tick(delivered) 每帧与
// 成品承运 finishedCarry.stats().delivered 对账,在库片数 = 基线 + 实时入库累计。
const finishedRet = createFinishedGoods(scene);
const finished = finishedRet.group; // 成品区组(系统组挂载,接口不变)
const finishedWms = finishedRet.wms; // WMS 看板动态接口(tick/pushFeed/reset/delivered)
window.__WMSBOARD__ = finishedWms; // U-12 批①⑥ 调试钩子(delivered/pushFeed/tick/reset)
await frameYield("正在构建厂房与产线设备…"); // T-197 分帧①:厂房/环境/成品区完成
const crane = wrapEq('桥式起重机', createOverheadCrane(scene)); // 厂房行车(T-094,双梁+牛腿承轨+葫芦+吸盘吊具,厂房级可动设施)
// T-094 行车待机动画:大车沿轨道往复(切割线上料端 ⇄ 钢化线东检修区),吊具在
// 两端点低位"抓/放原片"、中段高位走行,小车沿主梁微动 —— 原片吊运 + 设备检修
// 工艺叙事;相位走 craneCycle 纯函数(与冒烟测试共用防漂移),经 Equipment 时钟
// 体系受暂停/倍速/重置统调;__CRANE__ 钩子供自动化验证(位置/绳长/相位/低位)。
crane.setIdle((t) => {
  const s = craneCycle(t, CRANE);
  const j = crane.joints;
  j.carriage.position.x = s.x; // 大车桥架沿轨道 X 行走
  j.trolley.position.z = s.trolleyZ; // 小车沿主梁微动
  // 第 23 轮坐标系(全部为相对 carriage 原点 = 轨顶的局部 y;ropeL/ropeR 挂在 carriage 下):
  //   绳顶固定 = 卷筒底切点 ropeTop(−0.50);绳底 = 吊耳顶 = hoistTop(−0.15)= ropeTop − ropeLen;
  //   hoist 组挂在小车下(小车组 y = trolleyBaseY − railTop),hoist.position.y 需以小车局部表达,
  //   故 = (ropeTop − ropeLen − hoistTop) − (trolleyBaseY − railTop)。旧公式把 hoistBase 当「绳长 0 时
  //   吊耳顶」用,与 hoistBase + hoistTop − ropeTop = 0.30 叠加后对 ropeLen ≥ 2.8 恒得负绳长,
  //   绳被 clamp 成 0.01 m 且绳顶随 ropeLen 下沉(见 test-overhead-crane-detail 旧缺陷留证)。
  const tRel = CRANE.trolleyBaseY - (CRANE.track.y + CRANE.track.h + CRANE.rail.h);
  j.hoist.position.y = CRANE.geom.ropeTop - s.ropeLen - CRANE.geom.hoistTop - tRel; // 吊耳顶 = 绳底
  const len = Math.max(s.ropeLen, 0.01); // 绳长 = 卷筒底切点 → 吊耳顶(零间隙)
  const ropeCy = CRANE.geom.ropeTop - len / 2;
  j.ropeL.position.y = ropeCy;
  j.ropeL.scale.y = len;
  j.ropeR.position.y = ropeCy;
  j.ropeR.scale.y = len;
  window.__CRANE__ = {
    x: +s.x.toFixed(2),
    ropeLen: +s.ropeLen.toFixed(3),
    trolleyZ: +s.trolleyZ.toFixed(3),
    phase: +s.phase.toFixed(3),
    low: s.low,
  };
});

// T-095 AGV 充电站(北道中段北侧,AGV-02 必经路径节点旁):状态灯随 AGV-02 实时
// 位置联动 —— 北道 AGV 进入充电联动半径 → 数显屏点亮 + 充电橙灯呼吸(过站补能
// 示意,复刻真实"无人叉车自主前往充电站补能"的"搬运-充电"闭环);离开 → 回
// 待机绿。状态走 chargerState 纯函数(与冒烟测试共用防漂移),经 Equipment 时钟
// 体系受暂停/倍速/重置统调;__CHARGER__ 钩子供自动化验证(状态/距离)。
await frameYield('正在准备生产数据中枢…'); // 分帧②a:行车装配与待机动画完成
const charger = wrapEq('AGV 充电站', createAgvCharger(scene)); // 厂房级配套设施(与行车同级,不进可点击设备清单)
charger.setIdle(() => {
  // AGV-02 实时位置(读导航实例 dist + agvPose 纯函数 —— AgvNav 无公开 snapshot,
  // 主循环每帧 update 推进 dist,此处取同帧位姿;未装配时按不在充电区处理)
  const n2 = typeof agvNav2 !== 'undefined' ? agvNav2 : null;
  const pose = n2 ? agvPose(n2.dist, n2.cfg.route) : null;
  const s = chargerState(pose ? pose.x : Infinity, pose ? pose.z : Infinity, AGVCHARGER);
  const j = charger.joints;
  // 状态灯:充电中 → 橙灯亮呼吸、绿灯暗;待机 → 绿灯亮、橙灯暗;数显屏充电时点亮
  j.lampCharging.material.emissiveIntensity = s.charging ? 1.4 : 0.1;
  j.lampReady.material.emissiveIntensity = s.charging ? 0.12 : 1.1;
  j.screen.material.emissiveIntensity = s.charging ? 1.5 : 0.15;
  window.__CHARGER__ = {
    charging: s.charging,
    dist: s.dist,
    pose: pose ? { x: +pose.x.toFixed(2), z: +pose.z.toFixed(2) } : null,
  };
});

// T-082 原片堆场标签动态化:启动即绘首版批次标签,按 updateSec 周期轮换(模拟新批次
// 到货更新标签;CanvasTexture 就地重绘零新建);__STOCKYARD__ 钩子供自动化断言。
if (yardLabels && typeof yardLabels.update === 'function') {
  yardLabels.update();
  setInterval(() => yardLabels.update(), (RAWYARD.label.updateSec || 20) * 1000);
}
window.__STOCKYARD__ = yardLabels || { update() {}, snapshot: () => ({ rackCount: 0, batchSeq: 0, labels: [] }) };
// U-19-D 阶段二 原片包吊运行车:悬挂式单梁 + 吸盘横担 + A 字周转架(不落地,不占地面设施) // U19D2-CRANE
// 节拍/关节由 src/sim/raw-crane.js 纯函数给出(大车 X / 小车 Z / 吊钩 Y 由「包底边中点 + 倾角」反解) // U19D2-CRANE
// __RAWCrane__.seek(t) 供自动化显式定位相位 —— headless 软渲染下等墙钟只会读到「没在动」 // U19D2-CRANE
const rawCrane = createRawCrane(scene, { cfg: RAWYARD, yardGroup: yard, target: yardCraneTarget, packs: yardPacks }); // U19D2-CRANE
window.__RAWCrane__ = rawCrane; // U19D2-CRANE
// U-02 拟真生产数据中枢:确定性生成接近真实的订单/排版/工艺/班制/异常/质检数据
const production = createProductionData(20260819);
window.__PRODUCTION__ = production; // 调试钩子(自动化验证:订单/排版/利用率可查)

// ---------- U-05 工艺参数表(钢化随厚度 / 高压釜三段曲线 / 充氩浓度) ----------
// 与生产数据中枢同源(复用 production.temper/autoclave);注入 glassFlow 后钢化段
// 时长按玻璃厚度动态计算(5mm → 85s 与旧固定值一致,4mm → 76s、6mm → 94s);
// 温度曲线联动厚度加权吸热;高压釜/充氩浓度进设备参数面板。

// U-20 口径贯通(2026-12-04):中空线速(m/min)。
//   取值来源:演示级设定(与 simulation-config 的演示压缩节奏同档),**不是**厂商实测;
//   待 MEASURED 现场数据采集后替换为实测值(见 src/config/param-basis.js 的 MEASURED_DATASET)。
//   之所以必须显式给出而不是用默认值:tempo.resolveIgTempo 在缺线速时 fail-closed 返回 null,
//   本常量的作用就是让"缺线速"这条路径在产品中**真实可达地不走**(否则开关等于没开)。
const U20_IG_LINE_SPEED_MMIN = 6; // U20-PROCTEMPO
const procParams = createProcessParams({
  temper: production.temper,
  autoclave: production.autoclave,
  settings: { igVendorTempo: true, lamVendorTempo: true, igLineSpeedMMin: U20_IG_LINE_SPEED_MMIN }, // U20-PROCTEMPO
});
window.__PROCPARAMS__ = procParams; // 调试钩子(自动化验证:钢化时长/釜曲线/充氩浓度)

// ---------- U-06 原片库存台账(进货/取片/余料回库 + 利用率真实数据) ----------
// 初始:按原片规格目录进货 3 批次(拆箱上架事件),再按当前切割作业(production.plan:
// sheetsUsed 取片 + remnant 余料回库)呈现"进厂→取片→余料"真实物流;
// 原片利用率 = **消耗口径**(本期消耗原片中净用占比,与排版口径 plan.utilization 自然一致)
// —— A4 第 5 轮(2026-10-04)修正:① 初始进货 10→30 片/规格(覆盖单笔订单切割需求
// ≤36 片;原 10 片时 consume 只扣到 10 片、shortage=10,而余料回库按 20 片排版面积
// 全额回退 → usedNet 被 Math.max(0,…) 钳到 0,利用率恒 0%,面板假死);
// ② 面板行「原片利用率」改读**消耗口径**(净用 ÷ 消耗原片总面积),不再用库存口径
// (净用 ÷ 进货总面积 —— 会被演示仓库囤货量稀释,与行业"原片利用率"语义不符)。
const RAWSTOCK_RECEIVE_QTY = 30; // 初始进货(片/规格)≥ 单笔订单最大切片需求
const rawStock = createRawStock({ settings: { seed: 20260819 } });
// ① 进货拆箱上架(3 规格 × RAWSTOCK_RECEIVE_QTY 片,错峰进厂)
SHEET_CATALOG.forEach((spec, i) => {
  rawStock.receive({ spec, qty: RAWSTOCK_RECEIVE_QTY, at: i * 45 });
});
// ② 按当前切割作业取片 + 余料回库(production.plan 真实排版数据)
if (production.plan) {
  rawStock.consume({ spec: production.plan.sheet, qty: production.plan.stats.sheetsUsed, at: 10 });
  if (production.plan.stats.remnant > 0) {
    rawStock.returnRemnant({ spec: production.plan.sheet, area: production.plan.stats.remnant, note: `排版余料 · ${production.currentOrder.id}` });
  }
}
window.__RAWSTOCK__ = rawStock; // 调试钩子(自动化验证:台账/批次/消耗/余料/利用率)

// ---------- U-07 质检链(崩边/露点/气泡/成品合格证 + 一次合格率) ----------
// 质检结果写入片级追踪(piece.qc),一次合格率由质检事件真实累计(与 KPI 良率的
// U-03 缺陷配额口径区分:良率 = 成品合格/总产出,一次合格率 = 首检全过/完工片)。
const qcChain = createQcChain({
  settings: { seed: 20260819 },
  onInspect: (ev) => {
    // 质检结果 → 片级追踪可查(经 window.__QCCHAIN__ 钩子 + piece.qc;供追踪面板/自动化断言)
    // P1-④ 第 2 轮:接入**三站**(崩边 / 露点 / 气泡)。各站的返工目标与约束由 `SIM.rework`
    //   配置决定:崩边 → 回磨边(受"钢化不可逆"约束,钢化后报废);露点 → 回中空线重新合片;
    //   气泡 → 回夹胶线返高压釜二次蒸压。**终检站('final')不在此返工** —— 已到成品,
    //   属报废/降级场景(留后续轮次)。
    if (ev && ev.pass === false && ev.stationId !== 'final') {
      glassFlow.rework(ev.pieceId, ev.defect);
    }
  },
});
window.__QCCHAIN__ = qcChain; // 调试钩子(自动化验证:4 站/检次/合格/缺陷/一次合格率)

// ---------- U-08 成品包装与发运(打包 → 集货 → 发运单 → 出厂道闸联动) ----------
// 完工且终检合格的玻璃按规格打包(珍珠棉/木箱/钢带)→ 按订单集货 → 满单生成
// 发运单 → 成品出厂道闸(openBarrier 升起放行)完成「原片进厂→成品出厂」全物流闭环。
const shipping = createShipping({
  settings: { seed: 20260819 },
  onShipment: (sh) => {
    // 联动 T-195 成品发运门道闸:放行 4s(杆升起 → 自动复位)
    if (typeof roadTrafficSystem.openBarrier === 'function') roadTrafficSystem.openBarrier(1, 4000);
  },
});
window.__SHIPPING__ = shipping; // 调试钩子(自动化验证:打包/集货/发运单/包装类型)
// ---------- U-09 班制昼夜生产(班次引擎) ----------
const schedule = createSchedule({});
window.__SCHEDULE__ = schedule; // U-09 调试钩子(自动化验证:班次/交接班/KPI 清零)
await frameYield('正在装配切割联线…'); // 分帧②b:数据中枢(生产/工艺/库存/质检/发运/班制)完成
const cutting = createCuttingMachine(scene, { plan: production.plan }); // CNC 玻璃切割机(T-006,挂真实排版刀路)
const breaktab = wrapEq('气浮掰片台', createBreakTable(scene)); // 气浮掰片台(T-093,切割线标准第三工位)
const loading = wrapEq('原片上片系统', createLoadingSystem(scene)); // 原片上片系统(T-007)
await frameYield('正在装配磨边联线…'); // 分帧②c:切割 → 掰片 → 上片完成
const edging = wrapEq('四边磨边机', createEdgingMachine(scene)); // 四边磨边机(T-008)
const lasermark = wrapEq('激光打码台', createLaserMarker(scene)); // 激光打码台(T-096,P0-5 前移至切割联线工位)
await frameYield('正在装配清洗与下片工位…'); // 分帧②d:磨边 → 打码完成
const washing = wrapEq('玻璃清洗机', createWashingMachine(scene)); // 玻璃清洗机(T-009)
const edgedown = wrapEq('磨边联线自动下片台', createEdgeDown(scene)); // 自动下片台(T-098,磨边联线尾端:清洗机后卸片至 A 架)
const measuring = wrapEq('自动测量台', createMeasuringTable(scene)); // 磨边联线前段自动测量台(T-123,磨边联线标准首站:切割来料测量尺寸/厚度后进磨边机)
await frameYield('正在装配钢化炉前段…'); // 分帧②e:清洗 → 下片 → 测量完成
const uptable = wrapEq('钢化线上片台', createTemperingUptable(scene)); // 钢化线上片台(T-010)
const furnace = wrapEq('钢化炉加热段', createTemperingFurnace(scene)); // 钢化炉加热段(T-011)

await frameYield("正在装配钢化产线设备…"); // T-197 分帧②:切割→钢化炉前段设备链完成

// ---------- T-083 钢化炉上炉体升降(维护示意,真实时间) ----------
// 真实连续式钢化炉上炉体可液压整体升起检修;按 K 键(经 T-071 快捷键体系分发,
// 见下方 actions.furnaceLift)在"维护升起 / 复位"间切换 —— 顶盖 + 炉顶单元 +
// 顶部检修口 + 上发热丝随上炉体升起,露出陶瓷辊道与下发热丝(卖点镜头:
// "设备不只是动画,还讲得出维护结构")。动画走真实时间(rawDelta):
// 暂停/倍速不影响维护动作;只增量逼近目标,未启用或未装配(clean 模式)零开销。
const furnaceLift = {
  target: 0, // 目标升起量(m,0=复位)
  get active() { return this.target > 0.01; },
  toggle() {
    const l = FURNACE.lift || {};
    this.target = this.active ? 0 : (l.liftH || 0.45); // 维护升起 ↔ 复位
  },
  set(v) {
    const l = FURNACE.lift || {};
    this.target = Math.max(0, Math.min(l.liftH || 0.45, v));
  },
  update(dt) {
    const tl = furnace.joints.topLift;
    if (!tl) return; // 升降未启用(配置关)零开销
    const cur = tl.rig.position.y;
    const nxt = cur + (this.target - cur) * Math.min(1, dt * tl.speed);
    if (Math.abs(nxt - cur) > 1e-4) tl.rig.position.y = nxt;
  },
};
window.__FURNACELIFT__ = furnaceLift; // 调试钩子(自动化验证:目标/当前位置/切换)

// ---------- T-088 出炉口升降式保温门联动(真实时间,自动化) ----------
// 真实连续式钢化炉出料口设保温门(兰迪/碧海官网资料:"加热完毕,打开后炉门,
// 加热主传动与风栅主传动按出炉速度同步高速出炉")—— 北炉口机械保温门,
// 玻璃临近出炉口自动升起、通过后自动回落。控制器与 furnaceLift 同构:
//   · target 由主循环从"钢化线链炉尾触发带玻璃数"(conveyor.pieceNearD)自动
//     设定(玻璃来门开、玻璃走门关),演示剧本/快进下自然联动;
//   · 动画走真实时间(rawDelta),暂停/倍速不影响门动作(与 T-083 升降同语义);
//   · 未启用/未装配(clean 模式)零开销。joints.rearDoor 见 tempering-furnace.js。
const furnaceDoor = {
  target: 0, // 目标升距(m,0 = 关闭;openH = 全开)
  get open() { return this.target > 0.01; },
  update(dt) {
    const rd = furnace.joints.rearDoor;
    if (!rd) return; // 保温门未启用(配置关)零开销
    // 门板 y = 关闭位 closedY + 升距;只逼近"升距"(target 0..openH),
    // 关闭位是构造时记录的结构位,不被目标值改写
    const lift = rd.panel.position.y - rd.closedY;
    const nxt = lift + (this.target - lift) * Math.min(1, dt * rd.speed);
    if (Math.abs(nxt - lift) > 1e-4) rd.panel.position.y = rd.closedY + nxt;
  },
};
window.__FURNACEDOOR__ = furnaceDoor; // 调试钩子(自动化验证:目标/面板升距)

// ---------- S2 磨边线设备开盖(清洗机 / 四边磨,交互剖视,L 键) ----------
// 借鉴 T-083 钢化炉上炉体升降:清洗机/磨边机封闭围护罩默认封闭,
// 按 L 键在"合盖(封闭)/开盖(剖视)"间切换,上罩整体升起露出内部
// 刷辊/风刀/磨轮;动画走真实时间(rawDelta),未启用(roof.enabled=false
// 或 clean 模式)零开销。控制器与 furnaceLift 同构。
function makeEnclosureLift(devName, cfg, dev) {
  return {
    target: 0, // 目标升起量(m,0=合盖复位)
    get active() { return this.target > 0.01; },
    toggle() {
      if (!dev.joints.roofLift) return; // 未装配(配置关)零开销
      const l = cfg || {};
      this.target = this.active ? 0 : (l.liftH || 0.9); // 开盖 ↔ 合盖
    },
    update(dt) {
      const tl = dev.joints.roofLift;
      if (!tl) return; // 升降未启用零开销
      const cur = tl.rig.position.y;
      const nxt = cur + (this.target - cur) * Math.min(1, dt * tl.speed);
      if (Math.abs(nxt - cur) > 1e-4) tl.rig.position.y = nxt;
    },
  };
}
const washLift = makeEnclosureLift('清洗机', WASHING.frame.roof, washing);
const edgeLift = makeEnclosureLift('磨边机', EDGING.frame.roof, edging);
window.__WASHLIFT__ = washLift; // 调试钩子(自动化验证:目标/当前位置/切换)
window.__EDGELIFT__ = edgeLift; // 调试钩子(自动化验证:目标/当前位置/切换)
// T-143 调试钩子:钢化炉发热丝分区脉动节拍状态机(自动化探针采样 wirePulse 每区 duty/on/level)
window.__FURNACE_WIRE__ = {
  get pulse() { return furnace.joints.wirePulse.slice(); },
  get temps() { return tempSim.cur.slice(); },
  get refs() { return FURNACE.thermo.temps.slice(); },
};
const quench = wrapEq('风栅急冷段', createQuenchSection(scene)); // 风栅急冷段(T-012)
const downTable = wrapEq('钢化线下片台', createDownTable(scene)); // 钢化线下片台(T-013)
const hstfurnace = wrapEq('钢化玻璃均质炉', createHstFurnace(scene)); // 钢化玻璃均质炉(T-099,钢化后 HST 热浸处理:出片装车→推入均质→消除自爆隐患)
const vwash = wrapEq('中空线立式清洗', createVerticalWashing(scene)); // 中空线立式清洗干燥段(T-014)
const deedgem = wrapEq('Low-E 除膜机', createEdgeDefilm(scene)); // Low-E 除膜机(T-097,中空线首站,立式清洗前边部除膜)
createSpacerStation(scene); // 铝框装配工位(T-015,人工工位,静态展示)
const iglight = wrapEq('中空线灯检定位台', createIgLightTable(scene)); // 中空线灯检定位台(T-099,清洗→灯检→装配站序,第 23 台可点设备)
const igpress = wrapEq('中空合片压合机', createIgPress(scene)); // 合片压合机(T-015)
const glue = wrapEq('中空自动打胶机', createGlueMachine(scene)); // 自动打胶机(T-016)
const igflipDev = createIgFlipTable(scene); // 翻转台设备对象(T-092 + T-142,T-142 加气浮五件套)
const igflip = wrapEq('中空玻璃翻转台', igflipDev); // wrapEq 包装(只复制 joints + devRoot,其他字段显式复制)
// T-142 wrapEq 不复制 _airParticle,需手动挂到 igflip(主循环读粒子元数据用)
igflip._airParticle = igflipDev._airParticle;

const igout = wrapEq('中空玻璃输出固化台', createIgOutTable(scene)); // 中空玻璃输出固化台(T-101,打胶输出端承接:输出辊道+固化缓存架,修复布局断头)
const butylcoat = wrapEq('丁基胶涂布机', createButylCoater(scene)); // 丁基胶涂布机(T-103,铝框装配→合片之间第一道密封:龙门涂布头绕框涂丁基胶,130℃ 热熔胶箱+排烟罩)
const molsieve = wrapEq('分子筛灌装机', createMolecularFiller(scene)); // 分子筛灌装机(T-120,槽铝法工艺链标准设备:铝框灌装 3A 干燥剂,立式柜+料箱+真空泵+灌装枪头+封孔机构+输送链)
const molsieveChainTmp = new THREE.Matrix4(); // MP-14:输送链链节实例矩阵复用(主循环零分配)
const bender = wrapEq('铝框折弯机', createFrameBender(scene)); // 全自动铝框折弯机(T-126,槽铝法工艺链首站:铝条折弯一次成型制框,铝框准备区灌装机西侧同排)
const drill = wrapEq('玻璃数控钻孔机', createGlassDrill(scene)); // 玻璃数控钻孔机(T-127,打孔区标准设备:龙门上下对钻电主轴,切割区东端掰片台东侧,承接掰片台玻璃钻孔后送磨边)
const argonFill = wrapEq('氩气充气机', createArgonFiller(scene)); // 中空线氩气充气机(T-130,合片板压出口线边充气柜:充氩气提升保温,线边配套设备不进可点清单)

// T-155 夹层玻璃修边机(高压釜后标准后处理工序:切除四边多余 PVB 膜边)
const lamTrim = wrapEq('夹层玻璃修边机', createLaminateTrimmer(scene, LAMTRIM)); // 夹胶线东端(x52,z26),线边配套设备(同工位 argonFill 登记口径)
const lamwash = wrapEq('夹胶线清洗干燥机', createLamiWasher(scene)); // 夹胶线清洗干燥机(T-100,夹胶线首站:清洗后直接进合片室,第 25 台可点设备)
const lamination = wrapEq('夹胶合片室', createLaminationRoom(scene)); // 夹胶线合片室(T-017)
await frameYield("正在装配中空与夹胶产线…"); // T-197 分帧③:中段设备链完成

// T-148 合片室环境温湿度监控(纯函数工厂驱动数显屏纹理重绘 + 状态色切换)
const envMon = createRoomEnvMonitor({ setT: CLEANROOM.envMonitor.setT, setH: CLEANROOM.envMonitor.setH });
let envMonLastT = 0; // 上次刷新时间戳(0.25s 节流)
let envMonSnap = envMon.snapshot(); // 当前快照
// 调试钩子(探针 + 自动化验证)—— 直接从 factory 读,避免与主循环的 envMonSnap
// 变量不一致(setOnline/setPaused/reset 修改的是 factory 内部 snap,envMonSnap
// 由主循环 step 后赋值,两次调用间可能有 1 帧滞后)
window.__ENV_MONITOR__ = {
  t: () => envMon.snapshot().t,
  h: () => envMon.snapshot().h,
  setT: () => envMon.snapshot().setT,
  setH: () => envMon.snapshot().setH,
  status: () => envMon.snapshot().status,
  statusLabel: () => statusLabel(envMon.snapshot().status),
  dt: () => +envMon.snapshot().dt.toFixed(2),
  dh: () => +envMon.snapshot().dh.toFixed(2),
  online: () => envMon.snapshot().online,
  jointsExist: () => !!(lamination.joints.envScreen && lamination.joints.envLed),
  screenVisible: () => lamination.joints.envScreen ? lamination.joints.envScreen.visible : false,
  ledColor: () => lamination.joints.envLedMat ? lamination.joints.envLedMat.color.getHexString() : null,
  // 控制接口(演示/调试)
  setOnline: (on) => { envMon.setOnline(on); return envMon.snapshot(); },
  setPaused: (p) => { envMon.setPaused(p); return envMon.snapshot(); },
  reset: () => { envMon.reset(); return envMon.snapshot(); },
  snapshot: () => envMon.snapshot(),
};

// T-149 打胶机 A/B 桶液位状态机(驱动 joints.levelA.fluid / levelB.fluid scale.y)
const glueLevel = createGlueLevelMonitor(GLUE.level);
let glueLevelSnap = glueLevel.snapshot();
window.__GLUE_LEVEL__ = {
  levelA: () => glueLevel.snapshot().levelA,
  levelB: () => glueLevel.snapshot().levelB,
  volumeA: () => +glueLevel.snapshot().volumeA.toFixed(2),
  volumeB: () => +glueLevel.snapshot().volumeB.toFixed(2),
  capacityA: () => glueLevel.snapshot().capacityA,
  capacityB: () => glueLevel.snapshot().capacityB,
  ratio: () => glueLevel.snapshot().ratio,
  refill: () => glueLevel.snapshot().refill,
  jointsExist: () => !!(glue.joints.levelA && glue.joints.levelB && glue.joints.levelA.fluid && glue.joints.levelB.fluid),
  fluidAExists: () => !!(glue.joints.levelA && glue.joints.levelA.fluid),
  fluidBExists: () => !!(glue.joints.levelB && glue.joints.levelB.fluid),
  fluidAScale: () => glue.joints.levelA ? glue.joints.levelA.fluid.scale.y : null,
  fluidBScale: () => glue.joints.levelB ? glue.joints.levelB.fluid.scale.y : null,
  // 控制接口(演示/调试)
  refill: () => { glueLevel.refill(); return glueLevel.snapshot(); },
  setPaused: (p) => { glueLevel.setPaused(p); return glueLevel.snapshot(); },
  reset: () => { glueLevel.reset(); return glueLevel.snapshot(); },
  snapshot: () => glueLevel.snapshot(),
  // 手动推进 1 帧(供无头探针确定性读取)
  step: (dt) => { glueLevelSnap = glueLevel.step(glassFlow ? glassFlow.time : 0, dt, 1); return glueLevelSnap; },
};
const transfer = wrapEq('过渡输送机', createTransitionConveyor(scene)); // 夹胶线过渡输送机(T-121,标准组成第 5 项:合片室→辊压机衔接输送,高速转送离室→变速同速进机)
const vacpress = wrapEq('真空辊压机', createVacuumPress(scene)); // 真空辊压机(T-017)
const autoclave = wrapEq('高压釜', createAutoclave(scene)); // 高压釜(T-018)
const agv = createAgv(scene); // 激光导航 AGV(T-019,已是 Equipment 实例;AGV-01 南道产线转运)
const agv2 = createAgv(scene, {
  // T-086 AGV 多车调度:第二台车(仓储上料)走北主干道,与 AGV-01 构成"双车并行调度";
  // 落位/涂装/车号参数化见 createAgv(opts),路径与装卸事件见 SIM.agv2。
  id: 'AGV-02', name: '仓储上料车', pos: { x: -20, z: -25, ry: 0 },
  body: 0x4a6d8c, top: 0x28323c, stripe: 0xd9a93c, // 涂装:蓝灰车体 + 金黄警示条(与 AGV-01 区分)
});
const asrs = wrapEq('智能立体仓库', createAsrsWarehouse(scene)); // 智能立体仓库(T-020)
await frameYield("正在装配数据看板与仿真…"); // T-197 分帧④:全部 36 台设备装配完成
const controls = createControls(camera, renderer.domElement);
bootText('正在装配数据看板与仿真…');

// T-061 纹理细节:
// ① 设备铭牌/警示标识层 —— 铭牌立牌 ×8 + 警示牌 ×3 + 地面警示条 ×1(CanvasTexture 统一
//    贴图工厂 src/factory/decals.js,参数/位置/朝向集中 DECALS 配置段,面朝参观动线);
// ② 地坪镜面抛光区 —— Reflector 实时反射(钢化炉/天窗倒影,FLOOR.reflect 可整体关闭)。
const decals = createDecals(scene);
const floorReflect = createFloorReflect(scene);

// B-102 地坪反射运行时开关:开场默认关(FLOOR.reflect.enabled=false,零 VRAM/零每帧开销);
// 快捷键 J 或 window.__REFLECT__.setEnabled(true) 首次开启才 new Reflector(懒构建),之后
// 开关只切 group.visible —— Three.js 跳过 visible=false 子树,关闭态每帧开销回到零,
// 无需反复分配/释放反射 RT(避免切换卡顿)。演示"抛光地坪倒影"时一键开、讲完一键关。
window.__REFLECT__ = floorReflect || {
  enabled: false, state: { enabled: false, built: false, disposed: false, toggles: 0, builds: 0, action: 'noop' },
  setEnabled: () => false, toggle: () => false, dispose: () => false,
  snapshot: () => ({ enabled: false, built: false, runtimeToggle: false, hotkey: '' }),
}; // 调试钩子(自动化验证:开关状态机/懒构建/显隐/RT 释放)
if (floorReflect && floorReflect.cfg.runtimeToggle) {
  addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    if (e.key && e.key.length === 1 && e.key.toUpperCase() === floorReflect.cfg.hotkey) floorReflect.toggle();
  });
}

// T-058 后期处理管线(Bloom / GTAO 环境遮蔽 / TAA,主开关 + 逐项开关):
// 主开关开 → 合成器路径(EffectComposer + MSAA 4x);关 → 直接 renderer.render(零开销)。
// 相机交互与暂停状态驱动 TAA 累积策略(见 src/fx/postfx.js);右下"后期效果"条 + 快捷键
// P 总开关 / B 辉光 / O 环境遮蔽 / T TAA 可随时切换,演示时按画质/帧率取舍。
const postfx = createPostFX({ renderer, scene, camera });
controls.addEventListener('start', () => postfx.onCameraStart());
controls.addEventListener('end', () => postfx.onCameraEnd());

// T-064 相机效果(暗角默认开 + 景深 Bokeh 默认关):两个 pass 经 postfx.registerFXPass 注入
// 合成器链尾(OutputPass 之前),enabled 由本模块自管 —— 主开关关时直接渲染,两者自然失效;
// 暗角零开销全屏压暗(画面聚焦中心),景深电影感虚化(深度 pass 开销大,默认关保性能)。
const cameraFX = createCameraFX({ scene, camera, host: postfx });

// T-075 性能档位切换(高 / 中 / 低):渲染旋钮预设一键切换画面质量与帧率。
// 档位写回 renderer(像素比/阴影/玻璃透射)+ 主光阴影贴图 + postfx(主开关/辉光/遮蔽)+
// cameraFX(暗角);像素比变化后合成器渲染目标须重分配(resize 回调 postfx.setSize,
// 内部 guard 仅 composer 存在时生效);TAA/景深属"演示手动开关"不进档位。
// 2026-11-09 增量:玻璃物理折射开关。此处建场尚未完成没关系 —— apply() 在
// 全厂装配完毕后调用,开关 set() 会重新 collect() 一次,捕获所有玻璃材质。
const glassRefraction = createGlassRefractionToggle(scene, {
  // 仿真运行中持续新建 conv-GL-* 玻璃片:让材质工厂同步关折射,从出生处断掉残留
  onDesiredChange: setGlassRefractionEnabled,
  // 切回高档时按各材质「设计值」精确还原(含出生即为 0 的动态玻璃片)
  designTransmissionOf: glassDesignTransmission,
});
window.__GLASS_REFRACTION__ = glassRefraction; // 真机探针可回读 stats()/get()
const quality = createQualityPresets({
  renderer,
  sun: lights.sun,
  postfx,
  cameraFX,
  settings: QUALITY,
  autoTier: _autoTier, // T-196 设备能力探测结果(快照/探针可见)
  glassRefraction, // 中/低档关折射(实测省 7676 drawCalls/帧),高档精确还原
  resize: () => postfx.setSize(innerWidth, innerHeight),
});

// T-059 粒子特效层:软粒子贴图(切割火花/磨边水雾方点 → 柔点)+ 除尘气流(吸口旋流 + 排风微尘)。
// 软贴图经 applySoft 应用到既有设备粒子材质 —— 几何/粒子状态仍由设备模块与主循环驱动,
// 只增量"换画风"(火花 Additive 加色成光粒、水雾 Normal 成雾珠);
// 除尘气流位置从 ENVDETAILS.duct 派生(管道几何改,粒子自动跟随,单一数据源)。
// T-102 性能优化(激进):粒子层重初始化推迟至首帧之后 —— 首屏先出图,软粒子/除尘气流随后补全,
// 避免数百粒子缓冲构建阻塞首帧;更新与调试钩子统一在 initParticleFx 内就绪(双 rAF + setTimeout 兜底,
// 规避 headless 偶发 rAF 冻结导致粒子层永不初始化)。
let particleFx = null;
function initParticleFx() {
  if (particleFx) return; // 双 rAF + setTimeout 兜底,防止重复构建
  particleFx = createParticleFx({ scene, duct: ENVDETAILS.duct, settings: PARTICLES });
  // MP-23(2026-09-29 真实性改进):原 `applySoft(cutting.joints.sparks...)` 随切割火花一并移除 ——
  // 玻璃冷加工不产生火花(见 modeling-authenticity-analysis.md §2.5);磨边/清洗的喷淋雾软边仍保留。
  for (const s of edging.joints.sprays) {
    particleFx.applySoft(s.pts.material, PARTICLES.mistSizeScale);
  }
  // 调试钩子(依赖 particleFx,随延迟初始化一并就绪)
  window.__PARTICLES__ = {
    soft: !!particleFx.soft,
    // MP-23:sparkMap / sparkSize 随火花移除 —— 原字段会读取 cutting.joints.sparks,已不存在该关节,
    // 留着会在运行时报 TypeError(application 首帧后初始化粒子层时崩)。
    mistMap: edging.joints.sprays[0].pts.material.map !== null,
    mistSize: +edging.joints.sprays[0].pts.material.size.toFixed(3),
    dust: particleFx.dustFlow.snapshot(),
  };
  window.__PARTICLES_FX__ = particleFx;
}
// 首帧渲染后再建粒子层(首屏出图优先);setTimeout 兜底应对 headless rAF 冻结
requestAnimationFrame(() => requestAnimationFrame(initParticleFx));
setTimeout(initParticleFx, 300);

// T-060 热辐射效果:钢化炉口红色热浪 —— 半透明发光面(炉口红热脉动)+ 热浪粒子(升腾红气流)。
// 发光面与粒子位置从 FURNACE 配置派生(单一数据源:炉体改尺寸/落位,热浪自动跟随);
// 粒子随仿真时钟(暂停冻结),发光面 opacity 随真实时间呼吸(氛围光,与 T-057 灯芯脉动同语义)。
const heatHaze = createFurnaceHeatHaze(scene, FURNACE, HEATHAZE);

// T-063 日景/夜景模式切换:灯光/背景/IBL/曝光两套目标值 + 缓动插值。
// 夜景时主光降为月光、天窗光收敛、IBL 降低、背景转深蓝黑,工矿灯点光源增强
// ("夜景厂房灯亮着":钢化炉红热/工矿灯带/玻璃反光成为视觉焦点)。
// 切换用真实时间驱动(暂停仿真时也可切);工矿灯呼吸基准改用 worklightBase()(见主循环)。
const dayNight = createDayNight({ scene, lights, renderer, settings: DAYNIGHT });

// T-045 全局仿真时钟:1x / 5x / 30x 快进、暂停/播放、重置 —— 全厂仿真的统一时间源。
// 主循环把 clock.tick(rawDelta) 返回的"有效仿真 delta"派发给所有仿真模块
// (设备动画 / 玻璃状态机 / 辊道输送 / 生产调度 / AGV / 堆垛机 / 磨削包络);
// 暂停时 delta=0(全仿真冻结,渲染与相机仍实时可观察);重置时全局回初始。
const clock = new SimClock();

// ---------- T-036 玻璃片级状态机(全厂在制玻璃的管理者,M4 仿真逻辑层) ----------
// 每片玻璃带 ID/尺寸/品种颜色/订单类型,按迁移表自动流转
// (待切割→切割→磨边→清洗→钢化→[中空|夹胶]→成品);后续 T-037~T-043 将玻璃
// 绑定到各设备关节做视觉动画,T-044 生产调度接入订单排程,T-053 片级追踪按 ID 查询。
const glassFlow = new GlassFlow();
glassFlow.procParams = procParams; // U-05 工艺参数驱动:钢化段时长按玻璃厚度动态计算
glassFlow.reset(); // 初始批次 + 演示分布铺开(启动即"满屏有货")

// T-044 生产调度模拟:订单 → 切割尺寸分配 → 产线排程 → 节拍计算。
// 调度器维护订单池/切割计划(2440×3660 原片套料)/完工预计(瓶颈节拍拉开片距),
// 订单片按"进厂间隔"错峰下发到状态机(受 spawn.cap 在制上限约束,与补片同语义);
// 时钟 = glassFlow.time(仿真时间),与 T-045 时钟系统(倍速/暂停/重置)天然同步。
const scheduler = new Scheduler(SIM.schedule);
scheduler.reset(glassFlow); // 3 笔演示订单错峰排队(PO-001 t=0 / PO-002 t=60 / PO-003 t=120)

// ---------- U-04 换型换产引擎(订单边界事件 + 换型损失计入交期/排程) ----------
// 初始 3 笔模板订单豁免(graceOrders,开工排产不拖慢开场);后续追加订单(演示剧本
// PO-004 / 未来真实接入)与上一订单规格不同 → 触发换型:
//   · param 参数调整(120s,同品种规格微差)/ sheet 原片规格切换(240s,品种切换)/
//     material 胶桶更换(480s,中空↔夹胶);
//   · 换型损失:订单 eta 顺延(交期体现)+ scheduler.holdUntil 换型锁(期间不下发订单片);
//   · 事件流 → 报警面板 warn「产线换型」+ __CHANGEOVER__ 钩子。
const changeover = createChangeoverEngine({
  settings: { seed: 20260819 },
  onEvent: (ev) => {
    // 换型开始 → 调度器换型锁(期间 drip 暂停订单片下发,排程体现换型损失)
    if (ev.kind === 'changeover_start') {
      scheduler.holdUntil = ev.endAt;
      alarmCenter.inject({
        id: `co-${ev.type}`, device: 'cutting', name: '产线换型',
        level: 'warn', text: `产线换型 · ${ev.fromId} → ${ev.toId}(${ev.type}, ${ev.dur}s)`,
      });
    }
  },
});
// 初始订单序列回填(引擎按序处理 → 首单无换型 + graceOrders 豁免前 3 笔)
scheduler.orders.forEach((o) => changeover.notifyOrderPlaced(o, o.createdAt));
window.__CHANGEOVER__ = changeover; // 调试钩子(自动化验证:换型中/剩余秒/类型计数/事件)

// T-037 辊道输送仿真:把处于辊道输送状态(磨边/清洗/钢化)的玻璃投影为
// 场景中的薄片玻璃,沿产线辊道链平滑移动(速度可调、防穿模排队);
// 链配置见 SIM.conveyor(磨边清洗链 + 钢化线链),与状态机自动联动。
const conveyor = new ConveyorSim({ scene, cfg: SIM.conveyor, flow: glassFlow, sim: SIM });

// T-135 连续世界位姿接口(真实 MES 数据接入基础):每片玻璃按 ID 查询连续世界坐标。
//   · get(id)   = 单片玻璃连续位姿(覆盖全状态,站间不再瞬移)
//   · all()     = 全厂在制玻璃连续位姿快照
//   · linePose  = 纯函数,给定(状态,状态已耗时)即得沿产线连续坐标
// 真实数据接入:把玻璃 ID 的(state + stateT)喂入 get/linePose,即得该 ID 在全厂
//   连续世界坐标,实现"每片玻璃 1 个 ID"全程可追溯、可映射(替换 T-055 演示源时可直接消费)
window.__POSE__ = {
  get: (id) => conveyor.getWorldPose(id),
  all: () => conveyor.allPoses(),
  linePose: (state, t) => linePose(state, t, SIM),
  byState: (state) => conveyor.allPoses().filter((p) => p.state === state),
};

// ---------- T-147 玻璃连续流转 3D ID 标签管理器 ----------
// 给每片 in-flight 玻璃(链上 conveyor entries + IGU/LAM 线体玻璃 + 区域锚玻璃)上方
// 挂一个 3D Sprite 标签,显示 "GL-XXXX" 玻璃 ID + 2 字状态缩写(钢/中/夹/磨/清/待/成/切)。
// 数据源 = __POSE__.all() 每帧拉取 + bindLineGlass 同步线体玻璃,标签自身无位置逻辑。
// 池化:每片玻璃一个 Sprite 长期挂场景,文本变化时 refreshIdLabel 复用纹理(Sprite 引用稳定,
// 主循环零分配);玻璃完工/离开链上 → 隐藏 + 还池。
const idLabelCfg = normalizeIdLabelOpts(IDLABEL); // 防御非法配置
const idLabelPool = []; // 隐藏 Sprite 回收池(防频繁创建/销毁)
const idLabelMap = new Map(); // pieceId → Sprite(在用)
let idLabelParent = null; // 标签父节点(scene 直挂)
function getIdLabelParent() {
  if (!idLabelParent) {
    idLabelParent = new THREE.Group();
    idLabelParent.name = '玻璃ID标签层';
    scene.add(idLabelParent);
  }
  return idLabelParent;
}
function acquireIdLabel() {
  const sp = idLabelPool.pop();
  if (sp) { sp.visible = true; return sp; }
  const ns = createIdLabel('GL-?', '?', idLabelCfg);
  if (ns) {
    ns.renderOrder = 999; // 标签后渲:Sprite 始终最前
    getIdLabelParent().add(ns);
  }
  return ns;
}
function releaseIdLabel(sp) {
  if (!sp) return;
  sp.visible = false;
  idLabelPool.push(sp);
}
// 主循环每帧调用:从 __POSE__.all() 拉取 in-flight 玻璃坐标,同步标签位置 + 显隐。
function tickIdLabels() {
  if (!IDLABEL.enabled) return;
  const poses = conveyor.allPoses(); // 链上 + IGU/LAM 线体 + 区域锚,全覆盖
  const seen = new Set();
  for (const p of poses) {
    if (!p || !p.id || p.x == null || p.z == null) continue;
    seen.add(p.id);
    let sp = idLabelMap.get(p.id);
    if (!sp) { sp = acquireIdLabel(); if (sp) idLabelMap.set(p.id, sp); }
    if (!sp) continue;
    // 文本变化 → 刷新纹理(零重建 Sprite,主循环零分配)
    // A3 第 2 轮:报废片副行显示"废"(位姿已移报废区,工序缩写会矛盾)
    const piece = glassFlow.getById(p.id);
    const sub = stateAbbr(p.state, !!(piece && piece.scrapped));
    if (sp.userData.text !== p.id || sp.userData.sub !== sub) {
      refreshIdLabel(sp, p.id, sub, idLabelCfg);
    }
    sp.position.set(p.x, p.y + IDLABEL.yOffset, p.z);
  }
  // 不在 poses 的 ID 回收(玻璃完工/离开链上 → 隐藏还池)
  for (const [id, sp] of idLabelMap) {
    if (!seen.has(id)) {
      idLabelMap.delete(id);
      releaseIdLabel(sp);
    }
  }
}
window.__IDLABEL__ = {
  get enabled() { return IDLABEL.enabled; },
  get count() { return idLabelMap.size; },
  get pool() { return idLabelPool.length; },
  get map() { return idLabelMap; },
  setEnabled(on) { IDLABEL.enabled = !!on; },
  setMainColor(hex) { idLabelCfg.mainColor = (hex & 0xffffff); for (const sp of idLabelMap.values()) refreshIdLabel(sp, sp.userData.text, sp.userData.sub, idLabelCfg); },
};

const bridges = createBridges(scene, BRIDGES); // T-107 过桥输送辊道(切割→磨边/磨边→钢化/钢化→中空夹胶)
const harpRacks = createHarpRacks(scene, HARP_RACKS); // T-108 立式理片笼(切割后理片缓存区,与过桥串联)
const waterPlants = createWaterPlants(scene, WATERPLANT); // T-109 三级沉淀池+循环水泵房(湿法水循环)
const airStations = createAirStations(scene, AIR_STATIONS); // T-111 压缩空气站(P3-2 公辅供气)
const coolTowers = createCoolingTowers(scene, COOL_TOWERS); // T-131 厂区闭式冷却塔(循环水冷却公辅)
const scrapBins = createScrapBins(scene, SCRAP_BINS); // T-111 废料/碎玻璃收集箱(P3-4 安监强制)
const mergeTables = createMergeTables(scene, MERGE_TABLES); // T-112 钢化前汇流排片滚台(P1-2 卧式理片+汇流)
const loadingCarts = createLoadingCarts(scene, LOADING_CARTS); // T-113 原片取片车(P2-2 原片架→上片台连接 / 闭环 P2-1 取片车)
const smartLine = createSmartLine(scene, SMARTLINE); // T-14x 智能连线(物流流向)可视化层(地面层连线 + 流向箭头 + 站节点 + 中文站名)
window.__SMARTLINE__ = smartLine; // T-14x 智能连线调试钩子(enabled / legs / segments / arrows / nodes / setEnabled)
await frameYield("正在部署厂级公辅系统…"); // T-197 分帧⑤:厂级系统前段完成
const airPipe = createAirPipe(scene, AIRPIPE); // T-175 压缩空气管网(车间集中供气)可视化层(架空环形管网 + 支管落点 + 截止阀 + 吊架)
window.__AIRPIPE__ = airPipe; // T-175 压缩空气管网调试钩子(enabled / segments / drops / valves / hangers / setEnabled)
const powerNet = createPowerNet(scene, POWERNET); // T-176 车间动力配电系统可视化层(配电室 + 架空母线槽 + 设备动力配电柜)
window.__POWERNET__ = powerNet; // T-176 动力配电系统调试钩子(enabled / ringSegments / cabinets / feeders / setEnabled)
const waterPipe = createWaterPipe(scene, WATERPIPE); // T-177 给排水管网可视化层(三级沉淀池循环水泵房→架空给/回水管→清洗/磨边设备,闭式循环)
window.__WATERPIPE__ = waterPipe; // T-177 给排水管网调试钩子(enabled / supplySegments / drainSegments / consumers / valves / hangers / setEnabled)
const gasPipe = createGasPipe(scene, GASPIPE); // T-178 天然气(燃气)管道可视化层(燃气调压计量间→架空黄色燃气管→钢化炉,燃气介质维度)
window.__GASPIPE__ = gasPipe; // T-178 天然气管道调试钩子(enabled / segments / consumers / valves / hangers / stationParts / setEnabled)
const ventSystem = createVentSystem(scene, VENT); // T-179 车间通风与排烟系统(屋面通风器 + 墙面排风扇 + 钢化炉排气筒)
window.__VENT__ = ventSystem; // T-179 通风排烟系统调试钩子(enabled / ridgeUnits / wallFans / flues / labels / parts / setEnabled)
const fireSystem = createFirePipe(scene, FIREPIPE); // T-180 消防系统可视化层(消防水池·泵房→消防给水管网→室内消火栓/自动喷淋/室外消火栓)
window.__FIREPIPE__ = fireSystem; // T-180 消防系统调试钩子(enabled / mainSegments / hydrantDrops / sprinklerHeads / outdoorHydrants / setEnabled)
const vacuumSystem = createVacuumPipe(scene, VACUUMPIPE); // T-181 真空系统可视化层(中央真空泵房[螺杆真空泵+缓冲罐]→架空真空管→真空分配器→吸盘设备)
window.__VACUUMPIPE__ = vacuumSystem; // T-181 真空系统调试钩子(enabled / ringSegments / drops / valves / hangers / pumpRoomParts / setEnabled)
const cctvSystem = createCCTV(scene, CCTV); // T-182 CCTV 视频监控系统(球机/枪机/半球机 + 监控中心 + NVR + PoE + UPS)
window.__CCTV__ = cctvSystem; // T-182 CCTV 调试钩子(enabled / ptz/bullet/dome/cameras/controlRoomParts/update)
const lightningSystem = createLightning(scene, LIGHTNING); // T-183 防雷接地系统(接闪带/接闪杆/引下线/接地体/检测箱/SPD)
window.__LIGHTNING__ = lightningSystem; // T-183 防雷接地调试钩子(enabled / bandSegments/rods/downLeads/groundSegments/testBoxes/spds/labels)
const accessSystem = createAccess(scene, ACCESS); // T-184 门禁/周界防范系统(门禁控制器×6 + 读卡器 + 电控锁 + 出门按钮 + 门磁 + 对讲门口机 + 门禁管理主机 + 红外对射 + 报警喇叭 + 报警闪灯 + 防区主机)
window.__ACCESS__ = accessSystem; // T-184 门禁/周界防范调试钩子(enabled / doorAccess/doorStation/acsHost/irBeams/irPoles/sirens/strobes/alarmHost/labels/update)
const networkSystem = createNetwork(scene, NETWORK); // T-185 通信网络系统(弱电机房 + 单模光纤主干 + 8 网络机柜 + 5 Wi-Fi AP + 4 信息插座)
window.__NETWORK__ = networkSystem; // T-185 通信网络调试钩子(enabled / cabinets/ringSegments/fiberDrops/aps/tos/serverRoomParts/labels)
const emergencyPower = createEmergencyPower(scene, EMERGENCYPOWER); // T-186 应急供电系统(柴油发电机房 + UPS + EPS + 9 ATSE + 8 应急配电箱 + 20 应急照明/疏散指示 + 应急母线)
window.__EMERGENCYPOWER__ = emergencyPower; // T-186 应急供电调试钩子(enabled / atseCount/distCount/lights/exits/busSegments/genRoomParts/upsParts/epsParts/labels/update)
const paSystem = createPA(scene, PA); // T-187 公共广播系统(广播主机房 + 6 室外音柱 + 16 室内吸顶 + 8 壁挂 + 4 草坪音箱 + 紧急广播母线)
window.__PA__ = paSystem; // T-187 公共广播调试钩子(enabled / paRoomParts/outdoorSpeakers/ceilingSpeakers/wallSpeakers/grassSpeakers/busSegments/switcherLeds/ceilingLeds/labels/update)
const hvacSystem = createHVAC(scene, HVAC); // T-188 车间空调与净化系统(3 屋顶 AHU + 1 净化 AHU + 1 MAU + 18 段风管 + 14 送风口 + 10 回风口 + 1 风淋室 + 2 传递窗 + 4 温湿度计 + 1 净化工作台 + 1 控制柜)
window.__HVAC__ = hvacSystem; // T-188 车间空调与净化系统调试钩子(enabled / roofAHUs/cleanAHU/mau/ductSegments/supplyDiffs/returnGrilles/airShower/passWindows/meters/cleanBench/controlCabinet/labels/update)
await frameYield("正在部署能源与介质管网…"); // T-197 分帧⑥:厂级系统后段前半完成
const lightingSystem = createLighting(scene, LIGHTING); // T-189 智能照明控制系统(智能照明主机房 + KNX 总线母线 + 8 区域控制器 + 5 照度传感器 + 5 人体存在传感器 + 4 场景控制面板)
window.__LIGHTING__ = lightingSystem; // T-189 智能照明系统调试钩子(enabled / controlRoomParts/cabinets/luxSensors/occSensors/scenePanels/busSegments/labels/update)
const fasSystem = createFAS(scene, FAS); // T-190 火灾自动报警系统(消防控制室 + 火灾报警控制器 + 联动控制器 + 消防电话主机 + 30 感烟探测器 + 6 感温探测器 + 10 手动报警 + 10 声光警报 + 10 消火栓按钮 + 4 火灾显示盘 + 4 消防电话分机 + 消防总线)
window.__FAS__ = fasSystem; // T-190 火灾自动报警系统调试钩子(enabled / controlRoomParts/busSegments/smokeDetectors/heatDetectors/manualCalls/soundLights/hydrantButtons/displays/phoneExtensions/alarmLeds/sirenLeds/labels/update)
const emsSystem = createEMS(scene, EMS); // T-191 环保在线监测系统(CEMS 烟气监测站房 + 烟气取样探头 + 4 厂界噪声子站 + 4 厂界扬尘监测仪 + 污水排放口在线监测 + 环保公示 LED 屏)
window.__EMS__ = emsSystem; // T-191 环保在线监测系统调试钩子(enabled / stationParts/flueProbes/noiseStations/dustMonitors/waterOutletParts/ledPanelParts/labels/update)
const pvSystem = createPV(scene, PV); // T-192 屋顶分布式光伏发电系统(360 块 350Wp 单晶硅组件装机约 528kWp + 8 屋顶汇流箱 + 4 组串式逆变器 + 1 并网柜 + 1 光伏监控柜 + 屋顶检修走道 + 直流电缆桥架 + 防雷接闪带 + 5 标识)
window.__PV__ = pvSystem; // T-192 屋顶分布式光伏发电系统调试钩子(enabled / panels/walkway/combiners/inverters/gridCabinet/monitorCabinet/cableTray/lightningBands/labels/parts/update)
const andonSystem = createAndon(scene, ANDON); // T-193 生产线安灯呼叫系统(30 工位灯塔 + 30 求助按钮 + 5 产线 LED 看板 + 1 中央监控主机"公辅西侧十联补位"z=-7)
window.__ANDON__ = andonSystem; // T-193 ANDON 安灯系统调试钩子(enabled / stations/buttons/lineDisplays/controlRoomParts/matrixLeds/labels/parts/update)
const gdasSystem = createGDAS(scene, GDAS); // T-194 厂区可燃气体与有毒气体检测报警系统(12 探测器 + 2 声光报警器 + 1 紧急切断电磁阀 + 1 集中报警控制器 + 1 厂区入口提示屏,公辅西侧"十一联"z=-12.5 补位)
window.__GDAS__ = gdasSystem; // T-194 GDAS 气体检测系统调试钩子(enabled / detectorCount/strobeCount/solenoidCount/controllerCount/warningSignCount/labelCount/parts/update)
const pipeBrackets = createPipeBrackets(scene, PIPEBRACKETS); // P1-2 管网支墩支架落地支撑层(压缩空气/给水/燃气/真空 四管网落地支墩 + 动力/应急母线门形支架,IM 合并 ≤6)
window.__PIPEBRACKETS__ = pipeBrackets; // P1-2 管网支墩调试钩子(enabled / posts / portals / instanced / pipes / setEnabled)
const roadTrafficSystem = createRoadTraffic(scene, ROADTRAFFIC); // T-195 厂区道路与交通组织可视化系统(3 主干道 + 3 限速 + 2 让行 + 3 减速带 + 6 货车位 + 1 门卫岗亭 + 2 道闸 + 2 LPR,公辅/能源/介质/servicing/安全管理 第二十维度)
window.__ROADTRAFFIC__ = roadTrafficSystem; // T-195 交通组织系统调试钩子(enabled / mainRoadCount / speedLimitCount / yieldCount / bumpCount / truckCount / guardhouseCount / barrierCount / lprCount / totalParts / setEnabled / update)
const rwrsSystem = createRWRS(scene, RWRS); // T-196 雨水回收利用系统(6 屋面雨水斗+立管 + 初期弃流+砂滤+UV 消毒 + 调蓄池 + 回用泵房 + 自控柜 + 3 入渗井 + 2 透水铺装,公辅/能源/介质/servicing/海绵城市 第二十一维度)
window.__RWRS__ = rwrsSystem; // T-196 雨水回收利用系统调试钩子(enabled / downPipeCount / diverterCount / filterCount / cisternCount / pumpRoomCount / controlCount / wellCount / paverCount / labelCount / totalParts / setEnabled / update)
// U-01 工位人员(切割上片/掰片分拣/磨边/灯检/夹胶合片/包装/叉车/巡检,产线通道旁真实作业)
// A5 第 3 轮:第三参传 `SIM.keepOnDutyJobs` —— 班制减员时**保留岗(巡检)不参与减员**
//   (单一事实源在配置;不传则与旧版逐位一致 = 零回归)。
const workerSystem = createWorkers(scene, WORKERS, { keepOnDutyJobs: SIM.keepOnDutyJobs });
window.__WORKERS__ = workerSystem; // U-01 工位人员调试钩子(enabled / count / jobs / labels / update)
await frameYield("正在接入智能监控与安灯系统…"); // T-197 分帧⑦:厂级系统尾部+人员完成

// U-14/A5 第 2 轮:巡检员固定动线 —— 安全巡检员沿**固定巡检路线**行走、逐点停留检查
//   (依据:巡检路线须覆盖重点设备与关键部位、巡检间隔 ≤2 h 且"有条件应采用不间断巡检";
//    参数出处见 docs/authenticity-params.md §14)。
//   时间基准 = **仿真秒**(与 AGV 导航同一时钟)—— 人员 × AGV 联锁两端必须同基准,
//   否则防护区/警示区判据会失真(见 §14.3 判据)。
const patrol = createPatrol(SIM.patrol || {});
window.__PATROL__ = patrol; // 巡检动线调试钩子(enabled / cycle / length / stats / sample)
// 巡检员实例(WORKERS 中 job==='inspector' 者);未找到 → 动线降级为纯数据(零崩溃)
const inspectorWorker = (workerSystem.workers || []).find((w) => w.job === 'inspector') || null;
let _lastPatrolDist = 0; // 上一帧累计里程(差分得本帧行走里程,驱动步态)

// T-151 转运辊道:沿"世界模型转运路径"渲染辊道台,钢化→中空/夹胶 出炉玻璃与线体
// 工位间玻璃始终落在可见承载面(辊道/过桥),消除"横跨空地悬浮"的物理违和。
const transferConv = createTransferConveyor(scene, SIM);
window.__TRANSFERCONV__ = transferConv; // T-151 转运辊道层调试钩子(与 T-121 过渡输送机 __TRANSFER__ 区分;setVisible/paths/segCount/rollerCount)

// T-152 成品区 AGV 单玻璃绑定:每片进入 FINISHED 的玻璃生成 AGV 承运小车,沿世界模型
// 成品转运路径(线尾 → 南主干道 → 成品区,与 AGV-01 巡航道一致)连续承运至成品区入库,
// 玻璃全程落在可见 AGV 车架上,消除"线尾瞬移至成品区锚点"的物理违和(R3 承载 + R4 连续)。
const finishedCarry = createFinishedCarry(scene, SIM);
window.__FINISHEDCARRY__ = finishedCarry; // T-152 调试钩子(setVisible/isVisible/stats/getProgress/reset)
let _lastDeliveredFed = 0; // U-12 批② WMS pushFeed 对账游标(delivered 变化才喂入,防每帧重绘)

// T-152 世界模型调试钩子(审计/路径/位姿纯函数,供探针断言"成品瞬移"已消除)
window.__WORLDMODEL__ = { auditSummary, auditTransports, finishedCarryPaths, finishedCarryPose };

// ---------- T-046 实时 KPI(数据孪生层,M5 数据驾驶舱开局) ----------
// 产量/良率 = 状态机完工数逐片判定合格/废品(演示级废品率);
// 能耗 = 基础负载 + 各工位"有无在制" × 设备功率 → 当前 kW,积分累计 kWh;
// OEE = 可用性 × 性能 × 质量(可用性/性能为演示级波动模型);
// 语义:delta=0(暂停)时同步冻结,reset() 随 T-045 时钟重置全部归零;
// 真实 telemetry 接入(T-055 数据接口抽象层)后替换为接口数据。
const kpiSim = new KpiSim(SIM.kpi);
const kpiPanel = createKpiPanel();
window.__KPITREND__ = () => kpiPanel.trendStats(); // ⑦-1 调试钩子:规格/键序/样本数/末值,供自动化探针取证「运行时真在采集」
panelManager.wrapPanel(kpiPanel.root, { id: 'kpipanel', title: 'KPI 指标', group: 'monitor' });
// T-117 P4-2 缓存占用率数据基数:理片笼(HARP_RACKS 槽位数)/ 钢化前汇流排片台
// (MERGE_TABLES 行数)的静态占用/容量 —— 与 3D 场景占用一致,随配置自动派生
// (每次快照帧传入 KpiSim 叠加演示级波动 = 模拟理片进出动态调度)
const kpiBufferBase = bufferStats([...HARP_RACKS, ...MERGE_TABLES]);

// ---------- T-047 产线状态看板(数据孪生层,M5 数据驾驶舱第二任务) ----------
// 把"状态机在制分布 + 调度器节拍/利用率"组织成 5 条产线的实时状态视图:
//   每条线 = 状态灯(运行绿/轻载黄/待料灰)+ 设计节拍 + 在制数 + 设备利用率
//   (实时利用率 = 设计利用率 × 实时负载,随在制数跳动);
// 纯派生(无内部状态),snapshot({perState}) 0.25s 节流刷新,与 KPI 面板同节奏;
// 产线分组与主题色见 LINE_DEFS(与 T-004 布局层 LINES 段一一对应)。
const lineStatusSim = new LineStatus(SIM);
const linePanel = createLinePanel();
panelManager.wrapPanel(linePanel.root, { id: 'linepanel', title: '产线状态', group: 'info' });
window.__LINE_STATUS__ = lineStatusSim; // 调试钩子(自动化验证:5 线快照可查)

// ---------- T-048 钢化炉温度曲线(数据孪生层,M5 数据驾驶舱第三任务) ----------
// 4 个加热区(预热 620 / 高温 700 / 均热 720 / 保温 680,与 T-023 热电偶数显屏
// FURNACE.thermo.temps 一致)设定温度 ± 玻璃吸热(钢化在制数 → 负荷)± 慢漂移
// ± 微噪声 → 各区实时温度,环形缓冲积累历史曲线(1s/点,120s 窗口);
// 每 0.25s 节流:面板 canvas 重绘 + 炉顶数显屏纹理重绘(读数与曲线同源);
// 语义:delta=0(暂停)冻结,reset() 随 T-045 时钟回"热态欠温"开场;
// 真实 telemetry 接入(T-055 数据接口抽象层)后替换为接口数据。
const tempSim = new TempSim(SIM.tempCurve);
const tempPanel = createTempPanel();
panelManager.wrapPanel(tempPanel.root, { id: 'temppanel', title: '温度曲线', group: 'info' });
window.__TEMP_CURVE__ = tempSim; // 调试钩子(自动化验证:各区温度/历史曲线/炉内负荷)

// ---------- T-049 设备监控(数据孪生层,M5 数据驾驶舱第四任务) ----------
// 点击 3D 设备 → 弹出该设备实时参数面板(转速/温度/报警/运行时间):
//   · 数据:DeviceMonitor(纯逻辑,node 可测)累计运行时间 + 派生状态/报警;
//     实时参数由 collectDevRaw 每帧采集(读设备关节/仿真模块,与全厂仿真同源);
//   · 拾取:设备场景根组标记 userData.devKey,Raycaster 命中后沿父链归属设备
//     (findDevKey);设备登记表 deviceReg 见 __EQUIPMENT__ 之后;
//   · 交互:点击设备 → 面板 + 监控指示环(悬浮于设备上方随动);
//     点击空白 / 面板 × → 收起;再次点其他设备 → 切换;
//   · 语义:暂停冻结(δ=0 不累计),reset() 随 T-045 时钟运行时间归零。
const deviceMonitor = new DeviceMonitor();
const devicePanel = createDevicePanel();
let activeDev = null; // 当前选中设备 devKey(null = 未选中)
// 监控指示环(选中设备标记):半透明青绿环悬浮于设备上方,缓慢旋转 + 呼吸;
// 挂在设备根组下随动(AGV 行驶时环跟随),直观指示"当前监控哪台设备"。
const monitorRing = new THREE.Mesh(
  new THREE.RingGeometry(0.85, 1.05, 40),
  new THREE.MeshBasicMaterial({
    color: 0x35e0c8, transparent: true, opacity: 0.7, side: THREE.DoubleSide,
    toneMapped: false, depthWrite: false,
  })
);
monitorRing.rotation.x = -Math.PI / 2;
monitorRing.visible = false;
scene.add(monitorRing);
// 调试钩子(自动化验证:实例/选中设备/运行时间可查)
window.__DEVICE_MONITOR__ = { instance: deviceMonitor, get activeDev() { return activeDev; } };

// T-080 易用性改进:设备悬停交互反馈(GB/T 25000.51 可操作性 —— 交互对象自明性)。
// 鼠标悬停可点击设备 → 光标变 pointer + 半透明白色悬停环淡显(区别于选中环青绿
// 0x35e0c8),提示"该对象可交互,点击看参数";未命中/离开 canvas → 恢复默认 + 隐藏;
// 选中态下悬停环隐藏(选中环已指示),与监控环/报警环互不干扰。
const hoverRing = new THREE.Mesh(
  new THREE.RingGeometry(0.85, 1.05, 40),
  new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.3, side: THREE.DoubleSide,
    toneMapped: false, depthWrite: false,
  })
);
hoverRing.rotation.x = -Math.PI / 2;
hoverRing.visible = false;
scene.add(hoverRing);
let hoverDev = null; // 当前悬停设备 devKey(null = 未命中)
let hoverDirty = false; // 鼠标移动过,待主循环检测(静止鼠标零开销)
// 性能(2026-12-03):悬停 raycast 是**每帧全场景命中**(5,800+ 对象),鼠标一动手感就掉帧。
//   实测单次 ~5-10ms/帧;节流到 90ms 一次后指针反馈延迟 ≤90ms(肉眼无感),CPU 降一个量级。
let hoverRayAt = 0;
const HOVER_RAY_MIN_MS = HOVER_GATE_SPEC.minIntervalMs; // 180ms 一次(6 次/秒上限);实测单次 71.8ms(全场景逐三角) —— HOVERGATE:由纯函数规格派生
let cameraDragging = false;    // 轨道拖动中:悬停环不更新(拖动时视线在变,悬停本身无意义)
let cameraDragEndAt = 0;
const lastPointer = { x: 0, y: 0 };

// ---------- T-050 报警系统(数据孪生层,M5 数据驾驶舱第五任务) ----------
// 异常闪烁 / 报警列表 / 演示用模拟报警:
//   · 数据:AlarmCenter(纯逻辑,node 可测)维护报警事件生命周期(产生→确认→恢复),
//     两类报警源:规则触发(trigger 读 T-049 采集参数,与全厂仿真同源)+ 演示模拟
//     注入(确定性伪随机,演示"报警列表偶尔弹新条目"而不打扰);
//   · 面板:底部中央 SCADA 列表(徽标活跃计数 + 最近 6 条 + 确认按钮),
//     active 行红灯快速闪烁(异常闪烁,面板层);
//   · 3D:红色报警环挂到最新活跃报警设备上方,快速旋转 + 闪烁
//     (异常闪烁,场景层 —— 报警源在厂内哪个位置一目了然);
//   · 语义:暂停冻结(δ=0 不产生/不恢复),reset() 随 T-045 时钟清空。
const alarmCenter = new AlarmCenter(SIM.alarm);
const alarmPanel = createAlarmPanel();
panelManager.wrapPanel(alarmPanel.root, { id: 'alarmpanel', title: '报警', group: 'alarm' });
alarmPanel.setAckHandler((id) => alarmCenter.ack(id)); // 面板"确认"→ 事件确认
// T-090 面板"全部确认"→ 批量确认(GB/T 25000.51 操作效率:多条未确认报警
// 一键全转 acked,免逐条点击;SCADA 标准批量操作)
alarmPanel.setAckAllHandler(() => alarmCenter.ackAll());

// ---------- U-03 生产异常工况事件引擎(真实事件流取代随机注入) ----------
// 确定性(种子化)4 类异常:磨边崩边(剔次品,良率来源)/ 辊道堵片(线体待料)/
// 急停(全线停机自动复位)/ 返工回流(一次合格率来源)。事件 → 报警面板真实注入
// (AlarmCenter.inject,非随机演示条目)+ ANDON 3D 红色快闪 + 报警声音 + KPI 缺陷
// 配额(崩边/返工 → rejects 真实累计,替代完工随机 defectRate)。
// A3 第 1 轮(片级因果):缺陷事件**落到具体玻璃片** —— picker 从 glassFlow 挑一片
// 符合工序条件的 NG 片(在制/未完工/未报废/未降级,且按缺陷工序门控),事件带
// pieceId + defect;onAnomaly 收到后调 glassFlow.rework(pieceId, defect) 走**真实
// 返工/报废路径**(钢化不可逆/返工上限/降级规则由 SIM.rework 与 glass-sim 执行)。
const ANOMALY_PICK_DEFS = {
  // 缺陷 → 挑片条件(状态序 = SIM.states 键序,上方实测 PENDING_CUT…FINISHED;
  // 工序门控与 SIM.rework.targetOf 对应:崩边回磨边 / 露点回中空线)
  edge_chipping: {
    defect: '崩边',
    maxState: 'WASHING', // 崩边在磨边后检出:只挑尚未进钢化的片(钢化后磨边不可行,交给 rework 的钢化门控兜底报废)
  },
  rework: {
    defect: '露点不合格', // 返工回流源挂中空线灯检台:露点不合格回中空线重新合片
    maxState: 'LAMINATING', // 中空/夹胶在制片均可(露点仅中空订单实际可检出;留 rework 判定兜底)
  },
};
const anomalyEngine = createAnomalyEngine({
  settings: { seed: 20260819 },
  // A3 挑片器:遍历在制玻璃(创建序稳定),挑**第一片**符合工序条件的 NG 目标片
  //   (确定性;无符合片返回 null → 事件退化为纯演示,不强行指认)
  picker: (src) => {
    const def = ANOMALY_PICK_DEFS[src.type];
    if (!def) return null;
    const seq = SIM.states ? Object.keys(SIM.states) : [];
    const maxIdx = seq.indexOf(def.maxState);
    for (const id of glassFlow.order) {
      const p = glassFlow.getById(id);
      if (!p || p.scrapped || p.state === 'FINISHED' || p.degraded) continue;
      if (maxIdx >= 0) {
        const cur = seq.indexOf(p.state);
        if (cur < 0 || cur > maxIdx) continue; // 已过该缺陷可检出的工序段 → 跳过
      }
      return { pieceId: p.id, defect: def.defect };
    }
    return null;
  },
  onAnomaly: (ev) => {
    // A3 片级因果:带 pieceId 的缺陷事件 → 该玻璃**真实返工/报废**
    //   (glassFlow.rework 按 SIM.rework 决定目标工序:崩边→磨边/露点→中空线/气泡→夹胶线;
    //    已钢化崩边→报废/返工超限→降级或报废 —— 规则执行全在 glass-sim,此处只触发)
    if (ev && ev.pieceId && ev.defect && typeof glassFlow.rework === 'function') {
      glassFlow.rework(ev.pieceId, ev.defect);
    }
    // ① 报警面板:真实事件注入(同源未恢复则跳过,防重复)
    alarmCenter.inject({
      id: ev.type, device: ev.device, name: ev.name,
      level: ev.level, text: ev.pieceId ? `${ev.text} · ${ev.pieceId}` : ev.text,
    });
    // I-05:故障态视觉联动(设备 emissive 红色脉冲)
    if (typeof setFault === 'function') setFault(ev.device, ev.id);
    // ② ANDON 3D 安灯:红色快闪 3s(异常聚焦)
    if (typeof andonSystem.triggerAnomaly === 'function') {
      andonSystem.triggerAnomaly({ level: ev.level, text: ev.text });
    }
    // ③ 报警声音(新事件 → 三连短鸣,与报警中心同通道)
    if (typeof soundFX.alarm === 'function') soundFX.alarm();
  },
});
window.__ANOMALY__ = anomalyEngine; // 调试钩子(自动化验证:4 类事件计数/急停停机态/待料态/缺陷配额)
window.__DEVICE_FAULT__ = { update: deviceFaultUpdate, reset: deviceFaultReset, snapshot: deviceFaultSnapshot }; // I-05 设备故障态调试钩子
// T-088 报警行"定位"→ 聚焦关联设备(GB/T 25000.51 可操作性/操作效率:
// 报警不只提示,一键直达 3D 报警设备 —— selectDevice 高亮 + 参数面板,
// DEVICEFOCUS.enabled 时飞近;设备未装配(如 ?clean=1 局部模式)防御跳过)
alarmPanel.setLocateHandler((devKey) => {
  if (!deviceReg[devKey]) return;
  selectDevice(devKey); // 高亮(监控指示环)+ 信息卡(参数面板,T-049)
  if (!DEVICEFOCUS.enabled) return; // 聚焦总开关关 → 仅面板行为
  const info = buildFocusInfo(devKey);
  if (info) deviceFocus.focus(info); // 飞近报警设备(沿当前视线平滑靠拢)
});
// 红色报警环(与 T-049 选中环同构,但更小更红;挂报警设备根组下随动)
const alarmRing = new THREE.Mesh(
  new THREE.RingGeometry(0.5, 0.66, 32),
  new THREE.MeshBasicMaterial({
    color: 0xff3b3b, transparent: true, opacity: 0.7, side: THREE.DoubleSide,
    toneMapped: false, depthWrite: false,
  })
);
alarmRing.rotation.x = -Math.PI / 2;
alarmRing.visible = false;
scene.add(alarmRing);
// 调试钩子(自动化验证:实例/快照/最新未恢复报警可查)
window.__ALARM__ = {
  instance: alarmCenter,
  get latest() { return alarmCenter.latestActive(); },
};

// ---------- T-051 订单看板(数据孪生层,M5 数据驾驶舱第六任务) ----------
// 把"调度器订单池 + 状态机在制分布 + 当前仿真时间"组织成订单执行视图:
//   每笔订单 = 进度条 + 完工数 + 交期倒计时(eta − 当前时间实时递减)+ 当前工序
//   (该订单在制玻璃的状态分布取最多者)+ 交期状态灯(完工绿/超期红/紧张橙/
//   生产中蓝/计划灰,紧张 = 剩余时间不足按瓶颈节拍完工);
// 纯派生(无内部状态),0.25s 节流刷新,与 KPI/产线看板同节奏;
// 时钟 = glassFlow.time,与 T-045 时钟系统(倍速/暂停/重置)天然同步。
const orderBoard = new OrderBoard(SIM);
const orderPanel = createOrderPanel();
panelManager.wrapPanel(orderPanel.root, { id: 'orderpanel', title: '订单看板', group: 'monitor' });
window.__ORDER_BOARD__ = orderBoard; // 调试钩子(自动化验证:订单快照可查)

// ---------- T-052 能耗分析(数据孪生层,M5 数据驾驶舱第七任务) ----------
// 电 / 气 / 水三表仪表与曲线:
//   · 电(kW):与 T-046 KPI 能耗模型严格同源(EnergySim 内部复用 SIM.kpi.energy,
//     同 perState 下面板电功率与 KPI 卡"能耗 kW"逐位一致),累计 kWh 积分;
//   · 气(m³/h):天然气 —— 钢化炉值班燃气 + 燃烧峰值 × 钢化负荷(在制 ÷ 16,
//     与 T-047/T-048 同源),一阶平滑;
//   · 水(m³/h):工艺用水 —— 公辅基础 + 磨边/清洗/中空/钢化工位"有无在制"×流量;
//   · 曲线:三通道共用采样(1s/点,120s 窗口),各按满量程归一化 0~100% 同框绘制;
//   · 语义:delta=0(暂停)冻结,reset() 随 T-045 时钟全部归零;
//     真实 telemetry 接入(T-055 数据接口抽象层)后替换为接口数据。
const energySim = new EnergySim(SIM.energy);
const energyPanel = createEnergyPanel();
panelManager.wrapPanel(energyPanel.root, { id: 'energypanel', title: '能耗分析', group: 'monitor' });
window.__ENERGY__ = energySim; // 调试钩子(自动化验证:三表快照/历史曲线可查)

// ---------- T-093 易用性改进:视口高度适配(GB/T 25000.51 浏览器适配/遮挡) ----------
// 实测缺陷:右侧监控面板(KPI/订单/能耗)与底部操作条(性能档位 bottom:272 / 多视角
//   bottom:230 / 日夜 bottom:146 / 相机效果 bottom:188 / 后期效果 bottom:104 / 演示
//   控制台 bottom:12)均为固定像素锚定 —— 在常见笔记本浏览器窗口(1366×768 /
//   1280×720 带浏览器 Chrome 后实际高度约 620~750px)下相互重叠遮挡(能耗面板
//   380~577px 与相机效果/后期效果/控制台条在 624~860px 高度区间交叠,最严重时
//   能耗面板底部溢出视口被裁切);且 T-092 新增 #kpidate 使 KPI 面板变高后,与
//   订单面板(原 top:118)出现 11px 恒久垂直重叠(任意分辨率)。
// T-096 增补:操作条内部重叠修复 —— 演示控制台 #clockbar 为两行结构(标题 +
//   时钟 + 按钮行,实际高 ≈87px),而其上方 #postfxbar 原 bottom:76 意味着
//   clockbar 顶 = H-99、postfxbar 底 = H-76,任何窗口高度下恒重叠 23px(高于
//   1000px 的窗口亦不例外);整列操作条上移 28px(postfxbar 76→104,间距
//   42px 与其余条一致),postfxbar 底 = H-104 < clockbar 顶 H-99,消除重叠。
// 适配策略:resize 时重排右侧监控栈 —— ①订单面板跟随 KPI 底部(消除恒久重叠);
//   ②能耗面板跟随订单底部;③以"底部操作条保护区顶部"(qualitybar 顶 - 余量)为
//   硬边界,监控栈越界即压缩高度(overflow 裁切)、再越界即隐藏更低优先级面板,
//   交互操作条永远完整可用(监控面板 pointer-events:none 裁切无交互损失)。
// 另:max-height:800px 媒体查询压缩监控面板字号/内边距/canvas 高,短视口下内容尽量完整。
{
  const shortCss = document.createElement('style');
  shortCss.textContent =
    '@media (max-height: 800px){' +
    '#kpipanel .kpi-card{padding:4px 8px 5px;}' +
    '#kpipanel .kpi-main{font-size:17px;line-height:1.2;}' +
    '#kpipanel .kpi-sub{font-size:10px;line-height:1.4;}' +
    '#orderpanel .ob-card{padding:3px 8px 4px;}' +
    '#orderpanel .ob-stage{line-height:1.5;}' +
    '#energypanel .en-meter{padding:2px 6px 3px;}' +
    '#energypanel .en-mv{font-size:14px;}' +
    '#energypanel #encanvas{height:64px;}}';
  document.head.appendChild(shortCss);

  // T-093 真 bug 修复:右侧监控面板根元素为 content-box(#orderpanel padding
  //   8px 12px 6px + border 1px),适配器裁切 el.style.height=maxH 时实际渲染高
  //   = maxH + 16px → 面板底部越界侵入底部操作条保护区(实测 147px 声明 → 163px
  //   渲染,底部 289 > guardTop 281);统一 border-box 使声明高度包含内边距/边框,
  //   渲染高度与 maxH 严格一致,越界裁切/隐藏策略真正生效。
  // T-097 增补:左侧监控栈(linepanel/temppanel/tracepanel)与弹出面板(alarmpanel)
  //   同为 content-box —— T-093 只覆盖右侧三面板,左侧适配器裁切 tracepanel 声明
  //   19.625px 实际渲染 38px(底部侵入 simpanel 顶部 2px)、alarmpanel 宽度收敛
  //   max-width 356.594px 实际渲染 379px(右缘侵入 clockbar 左缘 3px);
  //   统一纳入 border-box,声明尺寸 = 渲染尺寸,裁切/宽度收敛真正生效。
  const boxSizingCss = document.createElement('style');
  boxSizingCss.textContent =
    '#kpipanel,#orderpanel,#energypanel,#linepanel,#temppanel,#tracepanel,#alarmpanel{box-sizing:border-box;}';
  document.head.appendChild(boxSizingCss);

}

// ---------- T-053 片级追踪高亮(数据孪生层,M5 数据驾驶舱第八任务) ----------
// 点选批次 / 输入编号 → 高亮该批玻璃在厂内位置(PLAN.md 三大卖点镜头之二):
//   · 数据:PieceTrace(纯逻辑,node 可测)维护追踪范围(订单批次/玻璃编号/全部在制),
//     按状态机派生"每片玻璃当前厂内位置"文本(钢化细分炉内/风栅、中空/夹胶细分工位);
//   · 面板:左下交互面板(批次按钮 + 编号输入框 + 追踪列表),0.25s 节流刷新,
//     批次按钮随订单模板动态生成(reset 后重建);
//   · 3D:被追踪玻璃逐片挂"黄环 + 光柱"高亮标记 —— 链上玻璃挂 conveyor mesh
//     (精确跟随玻璃移动)、切割台面中心、工位/排队/成品挂设备区域锚点,
//     整批玻璃"在厂内哪一步"一目了然(标记池上限 SIM.trace.markMax);
//   · 语义:追踪范围由面板交互设置,reset() 随 T-045 时钟清空(标记隐藏、面板回未追踪态)。
const pieceTrace = new PieceTrace();
const tracePanel = createTracePanel();
panelManager.wrapPanel(tracePanel.root, { id: 'tracepanel', title: '片级追踪', group: 'info' });
tracePanel.setHandlers({
  onOrder: (id) => pieceTrace.setOrder(id), // 批次按钮 → 追踪该订单全部玻璃
  onPiece: (id) => pieceTrace.setPiece(id, glassFlow), // 编号输入 → 追踪单片(返回 {ok,reason})
  onAll: () => pieceTrace.setAll(), // 全部在制(活工厂分布全景)
  onClear: () => pieceTrace.clear(), // 清除追踪(标记隐藏)
});
tracePanel.setOrders(scheduler.orders.map((o) => o.id)); // 初始批次按钮(PO-001/002/003)
window.__TRACE__ = pieceTrace; // 调试钩子(自动化验证:追踪模式/匹配玻璃/快照可查)

// ---------- T-102 布局外壳装配(操作与展示区域重构,展示区最大化) ----------
// 把 6 个常驻侧栏面板收编进可折叠边缘栏(左:产线/温度/追踪;右:KPI/订单/能耗),
// 默认收起为细边条,悬停/点击展开;6 条分散底部操作条在下方收编为单一底部控制台。
const shell = createLayoutShell();
// V2-01 窗口自由化引擎:为侧栏面板附加"悬浮/停靠/拖动/缩放/吸附"能力;
// P2-2 悬浮位置持久化:onChange 在每次 悬浮/停靠/拖放/缩放 后把布局写 localStorage
const panelWindow = createPanelWindowEngine({
  onChange: () => {
    try { localStorage.setItem(WINDOW_LAYOUT_KEY, serializeLayout(panelWindow.getLayout())); } catch { /* 隐私模式/file:// 下静默忽略 */ }
  },
});
// 侧栏面板:剥离固定定位 → 栏内 flex 流(展示区遮挡默认≈0)
shell.mountSide(linePanel.root, 'left');
shell.mountSide(tempPanel.root, 'left');
shell.mountSide(tracePanel.root, 'left');
shell.mountSide(kpiPanel.root, 'right');
shell.mountSide(orderPanel.root, 'right');
shell.mountSide(energyPanel.root, 'right');
// V2-01 附加窗口能力(每个面板记录所属边缘栏,悬浮后停靠可回原栏)
panelWindow.attach(linePanel.root, shell.leftRail);
panelWindow.attach(tempPanel.root, shell.leftRail);
panelWindow.attach(tracePanel.root, shell.leftRail);
panelWindow.attach(kpiPanel.root, shell.rightRail);
panelWindow.attach(orderPanel.root, shell.rightRail);
panelWindow.attach(energyPanel.root, shell.rightRail);
// 报警面板:保留顶部横幅常显(重要提示),移至顶部(bottom 由 V2-03 在 createAlarmPanel CSS 定)
window.__LAYOUT_SHELL__ = shell; // 调试钩子(自动化验证:栏收起/钉住态/设备避让位)
window.__PANEL_WINDOW__ = panelWindow; // V2-01 调试钩子(自动化验证:面板悬浮/停靠/拖拽/缩放)

// ---------- T-055 数据接口抽象层(M5 数据驾驶舱收官 · telemetry 模拟器接口化) ----------
// 统一数据点标签注册表(TELEMETRY_TAGS,24 个标签覆盖 KPI/炉温/能耗/产线/订单/报警
// 六大域)+ 数据源契约 + 管理器:当前数据源 = 演示模拟器(demo),采样函数直读现有
// 模拟器实例(kpiSim/tempSim/energySim/lineStatusSim/alarmCenter/orderBoard)——
// "接口读到的值 = 面板显示的值"(同源同帧,自动化探针断言);真实接入时改
// SIM.telemetry.sourceKind + manager.setSource(适配器),断线自动回退演示源(演示永不挂)。
// 注意:采样函数仅引用模块级实例(块外定义,非主循环局部变量)—— 与 T-049 采集
// 函数"引用主循环局部变量 ReferenceError"教训同族,勿把采样函数塞进 animate 内定义。
// 产线利用率采样:LineStatus 为纯派生(须 snapshot 现算),按产线 key 逐条取值 ×100(% 展示)
const lineUtilPct = (key) => {
  const snap = lineStatusSim.snapshot({ perState: st.perState });
window.__LAYOUT_ADAPTER__ = { guardTop: () => innerHeight, adaptLeft() {}, adaptAlarm() {}, adaptAll() {} }; // T-102 兼容桩(旧探针)
window.__LAYOUT_OK__ = true; // 调试钩子(自动化验证:布局外壳已装配)
  const ln = snap.lines.find((l) => l.key === key);
  return ln ? ln.utilReal * 100 : 0;
};
const telemetryDemoSource = new DemoTelemetrySource({
    // KPI 域(T-046 同源):产量/速率/电功率/累计能耗/良率(×100%)/OEE(×100%)
    'kpi.output': () => kpiSim.output,
    'kpi.rate': () => kpiSim.rate,
    'kpi.powerKw': () => kpiSim.powerKw,
    'kpi.energyKwh': () => kpiSim.energyKwh,
    'kpi.quality': () => kpiSim.quality * 100,
    'kpi.oee': () => kpiSim.oee * 100,
    // 炉温域(T-048 同源):接口读数 = 温度曲线/数显屏当前值(逐位一致)
    'furnace.t1': () => tempSim.cur[0],
    'furnace.t2': () => tempSim.cur[1],
    'furnace.t3': () => tempSim.cur[2],
    'furnace.t4': () => tempSim.cur[3],
    'furnace.loadPct': () => tempSim.load * 100,
    'furnace.inGlass': () => st.perState['钢化'] || 0,
    // 能耗域(T-052 同源):燃气/工艺水流量与累计
    'energy.gasFlow': () => energySim.gasFlow,
    'energy.gasM3': () => energySim.gasM3,
    'energy.waterFlow': () => energySim.waterFlow,
    'energy.waterM3': () => energySim.waterM3,
    // 产线域(T-047 同源):5 条线实时利用率(×100%,% 展示)
    'line.cuttingUtil': () => lineUtilPct('cutting'),
    'line.edgingUtil': () => lineUtilPct('edging'),
    'line.temperingUtil': () => lineUtilPct('tempering'),
    'line.insulatingUtil': () => lineUtilPct('insulating'),
    'line.laminatingUtil': () => lineUtilPct('laminating'),
    // 订单域(T-051 同源):生产中订单数与紧张/超期订单数,口径均取自订单灯单一事实源
    'order.activeCount': () => orderBoard.snapshot({ orders: scheduler.orders, flow: glassFlow }).inProd,
    // P2-1(2026-11-12):紧急态计数由事实源派生,不再各自硬编码五态字面量
    'order.urgentCount': () =>
      orderBoard.snapshot({ orders: scheduler.orders, flow: glassFlow }).rows.filter(
        (r) => isUrgentOrderLamp(r.lamp)
      ).length,
    // 报警域(T-050 同源):活跃报警计数(徽标"⚠ 活跃 N"同值)
    'alarm.activeCount': () => alarmCenter.snapshot().active,
  });
const telemetryManager = new TelemetryManager({
  source: telemetryDemoSource,
  // 回退源 = 同一演示源(采样器齐全):真实适配器接入后若断线,管理器自动回退到此源,
  // 演示画面不空屏("演示永不挂"语义 —— 回退源须是带采样器的完整源,勿用空源)
  fallback: telemetryDemoSource,
  tags: TELEMETRY_TAGS,
});
window.__TELEMETRY__ = telemetryManager; // 调试钩子(自动化验证:源状态/采样统计/全标签当前值可查)
console.info('[telemetry] 数据源:演示模拟器(demo);OPC UA / Modbus 适配器为预留桩(见 SIM.telemetry.adapters)');
await frameYield("正在启动生产仿真引擎…"); // T-197 分帧⑧:仿真引擎/看板/遥测层完成

// T-053 3D 高亮标记池:每片被追踪玻璃一个"黄环 + 光柱"(环水平悬浮于玻璃上方、
// 光柱垂直穿透,工业 SCADA 定位语义);标记挂在锚点对象下自动跟随移动
// (链上玻璃 mesh 移动时环随之移动),数量变化自动显隐,呼吸脉动实时。
const traceMarks = [];
function makeTraceMark() {
  const g = new THREE.Group();
  g.name = '追踪标记';
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.55, 32),
    new THREE.MeshBasicMaterial({
      color: SIM.trace.markColor, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
      toneMapped: false, depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2; // 水平环(悬浮于玻璃上方)
  const beamMat = new THREE.MeshBasicMaterial({
    color: SIM.trace.markColor, transparent: true, opacity: 0.3,
    toneMapped: false, depthWrite: false,
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, SIM.trace.beamH, 8, 1, true),
    beamMat
  );
  beam.position.y = SIM.trace.beamH / 2; // 光柱自环面向上穿透
  g.add(ring, beam);
  g.visible = false;
  scene.add(g);
  g.userData = { beamMat }; // 光柱材质(呼吸脉动用)
  return g;
}
for (let i = 0; i < SIM.trace.markMax; i++) traceMarks.push(makeTraceMark());
window.__TRACE_MARKS__ = traceMarks; // 调试钩子(自动化验证:标记显隐/挂载跟随/世界位置)

// T-053 锚点解析:被追踪玻璃 → 3D 标记挂接点(世界位置正确优先,区域兜底):
//  ① 链上玻璃(磨边/清洗/钢化):挂 conveyor 玻璃 mesh —— 精确跟随玻璃移动
//     (黄环跟着玻璃在辊道上走,片级追踪最直观的视觉);
//  ② 切割:当前台面片精确挂切割机 root 局部坐标(台面玻璃中心),排队片挂切割机区域;
//  ③ 中空/夹胶:挂工位设备 devRoot 上方(合片压合机/自动打胶机/合片室/真空辊压机);
//  ④ 待切 / 成品:区域锚点(上片台 / 成品区);
//  ⑤ 磨边/清洗兜底:设备区域(mesh 未建窗口期防丢标)。
function resolveTraceAnchor(piece) {
  // ⓪ A3 第 2 轮:报废片 → 报废区(磨边废料箱,西侧废料边)——
  //   报废片已退出流转(链上/线体位姿均不再描述它),若走下方分支会错挂
  //   原工序设备(TEMPERING 报废甚至无标记可挂);统一挂废料箱上方。
  if (piece.scrapped) {
    const bin = scrapBins[1] || scrapBins[0]; // 磨边废料箱(报废区锚同族区域)
    return bin && bin.root ? { obj: bin.root, yOff: 1.4 } : null;
  }
  // ① 链上玻璃:conveyor mesh 直接跟随(最精确,随玻璃移动)
  const cm = conveyor.meshes.get(piece.id);
  if (cm && cm.visible) return { obj: cm, yOff: 0.24 };
  // ② 切割:当前显示片精确挂台面中心(玻璃上方),排队片挂切割机区域
  if (piece.state === 'CUTTING') {
    const list = glassFlow.byState('CUTTING');
    if (list.length && list[0].id === piece.id) {
      return { obj: cutting.root, local: { x: CUTTING.trace.cx, y: CUTTING.table.topY + 0.06, z: CUTTING.trace.cz } };
    }
    return { obj: cutting.root, yOff: 1.9 };
  }
  // ③ 中空/夹胶:工位设备区域(工位玻璃 mesh 挂 Equipment 空 root,世界位置不可用,
  //    故一律挂设备 devRoot 上方 —— 区域定位,语义"该片在此工位";
  //    A2 第 5 轮:中空全线 8 站时序化,追踪锚点补西半段 4 台可挂设备
  //    (除膜/立洗/灯检/翻转;铝框装配 spacer 与丁基胶 butylcoat 为静态展示
  //    未建 Equipment 包装实例,该两站回退 igpress 区域,标记仍可显示))
  if (piece.state === 'INSULATING' || piece.state === 'LAMINATING') {
    const s = lineSlot(piece.state, piece.stateT, SIM);
    const stKey = s ? s.station : (piece.state === 'INSULATING' ? 'igpress' : 'lamroom');
    const host = { defilm: deedgem, vwash, iglight, igpress, igflip, glue, lamroom: lamination, vacpress }[stKey];
    return host ? { obj: host.devRoot, yOff: 2.1 } : null;
  }
  // ④ 待切 / 成品:区域锚点(上片台 / 成品区)
  if (piece.state === 'PENDING_CUT') return { obj: loading.devRoot, yOff: 1.7 };
  if (piece.state === 'FINISHED') return { obj: finished, yOff: 3.6 };
  // ⑤ 磨边/清洗兜底(链上 mesh 未建窗口期):设备区域
  if (piece.state === 'EDGING') return { obj: edging.devRoot, yOff: 1.8 };
  if (piece.state === 'WASHING') return { obj: washing.devRoot, yOff: 1.8 };
  return null;
}

// T-053 3D 高亮标记刷新(每帧):被追踪玻璃逐片挂标记,锚点变化自动重新挂载;
// 超出标记池上限的玻璃只在列表显示(场景不标,防视觉混乱);
// 标记动画:整体呼吸缩放 + 光柱透明度脉动(实时,不受暂停影响)。
function updateTraceMarkers() {
  let mi = 0;
  if (pieceTrace.isActive()) {
    for (const id of pieceTrace.targetIds(glassFlow)) {
      if (mi >= traceMarks.length) break; // 标记池上限
      const piece = glassFlow.getById(id);
      const anchor = piece && resolveTraceAnchor(piece);
      if (!anchor) continue;
      const mark = traceMarks[mi++];
      mark.visible = true;
      if (mark.parent !== anchor.obj) anchor.obj.add(mark); // 挂到锚点(自动跟随)
      mark.position.set(anchor.local ? anchor.local.x : 0, anchor.local ? anchor.local.y : anchor.yOff, anchor.local ? anchor.local.z : 0);
      // 呼吸动画:整体缩放 + 光柱透明度脉动(每标记错相位,避免整齐划一)
      const ph = (mi - 1) * 0.9;
      mark.scale.setScalar(1 + 0.08 * Math.sin(t * 2.6 + ph));
      mark.userData.beamMat.opacity = 0.24 + 0.13 * Math.sin(t * 3.4 + ph);
    }
  }
  for (; mi < traceMarks.length; mi++) traceMarks[mi].visible = false;
}

// ---------- T-041 中空/夹胶工位玻璃池(状态机玻璃 → 工位视觉投影) ----------
// 处于 INSULATING/LAMINATING 状态的玻璃按阶段耗时分配到工位序列(见
// SIM.lines / line-anim.js),T-135 起玻璃沿产线连续滑移(站间不再"瞬移",
// 由 linePose 给出连续世界坐标);每条线仅显示一片"线体玻璃",挂场景(世界
// 坐标,由 stationTick 按 linePose 连续定位),设备静态工件由 stationTick 显隐接管。
function makeLineGlass() {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, SIM.lines.glass.t, 1),
    glassMaterial({ color: 0xffffff, opacity: SIM.lines.glass.opacity })
  );
  m.name = '线体玻璃';
  m.position.y = SIM.lines.anchors.igpress.y + SIM.lines.glass.t / 2; // 底面贴承载面
  m.castShadow = true;
  m.visible = false;
  scene.add(m); // 挂场景:直接以世界坐标连续定位(沿产线滑移)
  return m;
}
const igLineGlass = makeLineGlass(); // 中空线体玻璃(连续滑移:合片压合 → 打胶)
const lamLineGlass = makeLineGlass(); // 夹胶线体玻璃(连续滑移:清洗 → 合片 → 辊压 → 釜)

// 状态 → 工位当前玻璃:遍历该状态在制玻璃,按 lineSlot 找落在指定工位的
// 第一片(多片同工位时取先入者;其余在制玻璃不显示,演示简化)
// 上料滑移期(stateT < slide)玻璃未到工位,返回 null(设备不动作)
function stationGlass(state, stationKey) {
  const pieces = glassFlow.byState(state);
  const slide = SIM.lines.slide || 0.6;
  for (const p of pieces) {
    if (p.stateT < slide) continue; // 上料滑移期:玻璃尚在 AGV 送入线首途中
    const s = lineSlot(state, p.stateT, SIM);
    if (s && s.station === stationKey) return { piece: p, progress: s.progress };
  }
  return null;
}

// 单线体玻璃绑定:T-135 连续滑移 —— 取该状态首片,按 linePose 连续世界坐标
// 定位(站间不再瞬移),尺寸按状态机宽高等比钳制、品种色联动;
// U-12 批① 转弯朝向:滑移段(arrive/travel)随 pose.ang 转向(L 形弯纵/横摆,
// 长边对齐行进方向),dwell/hold 停留段 ang=0 回正产线轴(工艺动画基准不破坏)。
function bindLineGlass(mesh, state, cap) {
  const list = glassFlow.byState(state);
  const p = list[0];
  if (!p) { mesh.visible = false; return; }
  const pose = linePose(state, p.stateT, SIM);
  const capNow = pose.station && SIM.lines.glass.caps[pose.station]
    ? SIM.lines.glass.caps[pose.station]
    : cap;
  const k = Math.min(capNow.w / p.width, capNow.z / p.height, 1); // 等比缩放(保宽高比)
  mesh.visible = true;
  mesh.scale.set(p.width * k, 1, p.height * k); // len 沿 X(width)/wid 沿 Z(height)
  mesh.material.color.setHex(p.type.tint); // 品种色联动
  mesh.position.set(pose.x, pose.y + SIM.lines.glass.t / 2, pose.z); // 世界坐标(沿产线滑移)
  mesh.rotation.y = pose.ang || 0; // 转弯朝向(滑移段随行进方向;停留段回正)
}

// 最小"玻璃流转"状态看板(左下角,工业深色风;M5 SCADA 看板 T-046 的种子,
// 每 0.25s 刷新一次,避免每帧写 DOM;样式走 T-054 统一主题变量)
const simPanel = document.createElement('div');
simPanel.id = 'simpanel';
panelManager.wrapPanel(simPanel, { id: 'simpanel', title: '仿真状态', group: 'info' });
simPanel.style.cssText =
  'position:fixed;left:12px;bottom:12px;z-index:2;pointer-events:none;' +
  'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
  'color:var(--scada-text);font:12px/1.8 var(--scada-font);padding:8px 12px;' +
  'letter-spacing:.5px;text-align:left;max-width:330px;user-select:none;';
simPanel.innerHTML = '<div style="color:var(--scada-orange);font-weight:600;letter-spacing:1px;">玻璃流转仿真</div>';
const simPanelBody = document.createElement('div');
simPanelBody.style.color = 'var(--scada-text-soft)';
simPanel.appendChild(simPanelBody);
// T-097 修复:simpanel 内容每 0.25s 节拍刷新(bottom:12 锚定 → 顶部随内容增长上移),
// 是左侧监控栈适配的"顶部硬边界"唯一漂移源 —— 内容一变即经 rAF 触发适配器重排,
// 消除"两次周期适配之间边界上移 → tracepanel 底部短暂侵入"的竞态(GB/T 25000.51
// 浏览器适配/元素参差差异;实测漂移 ~12px/适配周期)。
// T-102:原 MutationObserver 触发左侧栈重排已无用(布局外壳取代像素适配),移除。
shell.mountSide(simPanel, 'left'); // 仿真状态并入左栏(与信息面板同列)
panelWindow.attach(simPanel, shell.leftRail); // V2-01 仿真状态面板同样支持自由化
// P2-2 悬浮位置持久化恢复:启动时读上次会话保存的布局,恢复悬浮窗口位姿
// (须在所有 panelWindow.attach 之后 —— 恢复依赖各面板已登记进引擎);
// 隐私模式/file:// 下 localStorage 异常兜底为无恢复(首次访问无布局也不报错)。
try {
  const _savedLayout = localStorage.getItem(WINDOW_LAYOUT_KEY);
  if (_savedLayout) panelWindow.applyLayout(parseLayout(_savedLayout));
} catch { /* 忽略存储异常 */ }
let simPanelT = 0; // 看板刷新计时(0.25s 节流)

// T-021 材质库装配:标准单例集(M3 起设备/厂房共用;设备定制材质经工厂函数创建,见 agv.js)
const stdMats = createMaterials();
window.__MATERIALS__ = stdMats; // 调试钩子:验证材质库就绪(拉丝纹理 roughnessMap/bumpMap 单例)
// T-056 玻璃材质钩子:验证 PBR 物理玻璃参数生效(transmission 折射/衰减青绿/法线贴图)
// 2026-11-09:transmission 改为实时读 —— 档位开关会在运行期改该值,静态快照会漂移。
window.__GLASS_FX__ = {
  physical: stdMats.glass.isMeshPhysicalMaterial === true,
  get transmission() { return stdMats.glass.transmission; },
  get refractionEnabled() { return glassRefraction.get(); },
  ior: stdMats.glass.ior,
  thickness: stdMats.glass.thickness,
  attenuationColor: stdMats.glass.attenuationColor.getHexString(),
  attenuationDistance: stdMats.glass.attenuationDistance,
  normalMap: !!stdMats.glass.normalMap,
  normalScale: stdMats.glass.normalScale.x,
  rendererScale: renderer.transmissionResolutionScale, // 透射通道分辨率系数(半分辨率保性能)
};
await frameYield("正在注册设备动画…"); // T-197 分帧⑧b:材质库就绪(setIdle 注册段起点)

// ---------- T-035 设备骨骼封装:全设备统一为 Equipment 实例 ----------
// wrapEq:把遗留设备(返回 {joints} 且已自挂场景)包装为 Equipment 实例,复用其 joints 引用,
//   动画迁入 setIdle;后续里程碑可让设备模块原生继承 Equipment(无需此适配器)。
function wrapEq(name, dev) {
  const eq = new Equipment(name);
  if (dev && dev.joints) Object.assign(eq.joints, dev.joints);
  if (dev && dev.root) eq.devRoot = dev.root; // T-049 场景根组(设备监控 Raycaster 标记用)
  return eq;
}

// T-007 待机演示(T-038 升级为节拍化"吸盘分片"动作):吸盘从原片架上"分离"单片 →
//   摆回台面上方 → 翻平落台(分片完成)→ 回位待机;相位编排见 config/LOADING.idle.cycle
loading.setIdle((t) => {
  const ld = LOADING.idle.cycle;
  const s = (t * ld.speed) % 1;
  const segF = (a, b) => Math.min(1, Math.max(0, (s - a) / (b - a)));
  // 悬臂摆角:0(台面)↔ armMax(原片架);0-0.2 摆向架取片、0.32-0.5 摆回台面、
  // 0.64-0.78 小幅回摆放松、其余停在对应位
  const arm =
    segF(0, 0.2) * ld.armMax
    - segF(0.32, 0.5) * ld.armMax
    + Math.sin(Math.PI * segF(0.64, 0.78)) * ld.relax;
  loading.joints.armPivot.rotation.y = arm;
  // 吸盘架翻转:0.2-0.32 立起贴向斜靠玻璃(吸住分离)、0.5-0.64 翻平落台、其余保持
  const flip =
    ld.flipDown
    + segF(0.2, 0.32) * (ld.flipUp - ld.flipDown)
    - segF(0.5, 0.64) * (ld.flipUp - ld.flipDown);
  loading.joints.flip.rotation.x = flip;
});

// T-039 磨削负荷包络(状态驱动):EDGING 玻璃在带上 → 磨削满负荷(磨轮高速 + 水雾满喷);
//   无玻璃 → 空转(磨轮怠速 + 水雾残雾);一阶平滑过渡防转速/雾量突变
const edgeEnv = new GrindEnvelope(SIM.edging.envelope);

// T-008/T-025/T-039 待机演示(T-039 升级为状态驱动工艺动画):
//   磨头旋转 —— 转速按磨削负荷包络在怠速(idle)↔ 磨削(grind)间插值,相邻反向自转;
//   玻璃行进 —— 有 EDGING 状态机玻璃时隐藏演示工件,由 T-037 辊道输送玻璃沿带行进
//     接管(品种色/状态联动);无玻璃时回退演示工件往复摆动(空载演示);
//   水雾粒子 —— T-025 粒子积分提取为 mistStep 纯函数,按负荷门控重生(磨削满喷/空转残雾)
edging.setIdle((t, delta) => {
  const eg = EDGING.idle;
  const es = SIM.edging;
  const active = glassFlow.byState('EDGING').length > 0; // 磨削负荷:状态机是否有玻璃在磨边
  const lv = edgeEnv.update(delta, active);
  const out = grindOutput(lv, es);
  // 磨轮:怠速 ~ 磨削速度按包络插值,相邻反向自转(磨削带上玻璃时高速切入)
  edging.joints.wheels.forEach((w, i) => {
    w.rotation.y =
      t * (es.wheelSpin.idle + (es.wheelSpin.grind - es.wheelSpin.idle) * out.spinScale) *
      (i % 2 === 0 ? 1 : -1);
  });
  // 皮带滚筒:始终转动(皮带运行)
  edging.joints.drums.forEach((d) => {
    d.rotation.y = t * eg.drumSpeed;
  });
  // 玻璃行进:有状态机玻璃 → 隐藏演示工件(辊道输送玻璃接管);无 → 回退往复演示
  edging.joints.glass.visible = !active;
  if (!active) {
    edging.joints.glass.position.x = EDGING.glass.baseX + Math.sin(t * eg.glassSpeed) * eg.glassAmp;
  }
  // 水雾粒子:纯函数步进 + emit 门控(磨削满喷 / 空转仅残雾,负荷归零自然散尽)
  for (const s of edging.joints.sprays) {
    mistStep(s, delta, EDGING.spray, out.emit);
    s.pts.geometry.attributes.position.needsUpdate = true;
  }
  // 调试钩子(自动化验证:磨削负荷/转速插值/水雾门控)
  window.__EDGE_ANIM__ = { active, spinScale: +out.spinScale.toFixed(3), emit: +out.emit.toFixed(3) };
});

// T-009 待机演示:刷辊自转(相邻反向) + 输送辊滚动 + 挤水辊对滚 + 玻璃在机内往复(清洗行进,参数见 config/WASHING.idle)
washing.setIdle((t) => {
  const wg = WASHING.idle;
  washing.joints.brushes.forEach((b, i) => {
    b.rotation.y = t * wg.brushSpin * (i % 2 === 0 ? 1 : -1);
  });
  // 性能+正确性:13 根输送辊合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕自身纵轴
  //   自转;绝不能 im.rotation.y = ...(整排刚体翻转 → 用户报的"一排都立起来了")
  spinRollers(washing.joints.rollers, t * wg.rollerSpeed);
  washing.joints.squeezes.forEach(({ roller, dir }) => {
    roller.rotation.y = t * wg.rollerSpeed * dir; // 挤水辊上/下反向对滚,挤压脱水
  });
  washing.joints.glass.position.x = WASHING.glass.baseX + Math.sin(t * wg.glassSpeed) * wg.glassAmp;
});

// T-010 待机演示:翻片机构立/平翻转(翻板落片) + 辊道滚动 + 玻璃沿 Z 往复送料(参数见 config/UPTABLE.idle)
// + T-090 翻板与 AGV-02 到站联动:真实钢化线"AGV 送料到上片台 → 翻板立起接料 →
//   翻平落台 → 空架回收"标准动线(自动上片机"从料架提取玻璃原片,翻转到水平台面,
//   输送至切割机或其它加工工作台";艾吉威"AGV 与上片机对接")—— AGV-02 在上片台
//   停靠点(0,-8)执行「上片台空架回收」动作期间,翻板执行一次"立起→保持→翻平"
//   接料节拍(与停靠同步,时长按仿真时间与 AGV actDur 同量级);AGV 未到则保持
//   原呼吸循环(视觉连续)。__FLIPLINK__ 调试钩子:trig 联动触发计数 / active 节拍中。
// + T-091 片级衔接:翻板落台后玻璃"滑下翻板 → 沿辊道送抵炉前待命(光电开关停辊
//   待命)→ 新料到达时滑入炉口进炉"(真实上片台:博畅"翻转到水平位置,排气后玻璃
//   被输送到 X 轴终点并定位";快懂百科钢化炉放片段"玻璃送至炉前预定位置,炉前
//   过渡辊道附近光电开关动作,辊子停止转动,玻璃处于待命状态";兰迪连续炉"有
//   间隔逐片运送")。状态机 flipDeliver:slideIn(落台送片)→ wait(炉前待命)→
//   exit(新料到达,进炉淡出)→ idle(回原循环);AGV 未到/未联动时零变化。
const flipLink = { active: false, t: 0, trig: 0, lastNav2Action: false };
const flipDeliver = { state: 'idle', t: 0 }; // 'idle' | 'slideIn'(送片) | 'wait'(炉前待命) | 'exit'(进炉)
// 平滑插值(立起/翻平段缓动,与 T-067 运镜 easeInOut 同风格)
const flipEase = (p) => p * p * (3 - 2 * p);
uptable.setIdle((t, delta) => {
  const ut = UPTABLE.idle;
  const dl = UPTABLE.link.deliver || { enabled: false };
  // 性能+正确性:11 根上片辊合 1 InstancedMesh(轴沿 X),spinRollers 逐根绕自身纵轴
  //   自转;绝不能 im.rotation.x = ...(整排刚体翻转)
  spinRollers(uptable.joints.rollers, t * ut.rollerSpeed);
  // 联动检测:AGV-02 上片台停靠动作(取空架)启动 → 触发一次接料节拍
  // (动作进行中保持 lastNav2Action=true,只在"无→有"边沿触发一次)
  const n2 = agvNav2.action;
  const isUpStop = !!n2 && agvNav2.actionLabel === '上片台空架回收';
  if (isUpStop && !flipLink.lastNav2Action) {
    flipLink.active = UPTABLE.link.enabled !== false;
    flipLink.t = 0;
    if (flipLink.active) flipLink.trig += 1;
    // T-091:新料到达 → 炉前待命玻璃滑入炉口进炉(翻板重新立起接料)
    if (UPTABLE.link.enabled !== false && dl.enabled !== false && flipDeliver.state === 'wait') {
      flipDeliver.state = 'exit';
      flipDeliver.t = 0;
    }
  }
  flipLink.lastNav2Action = isUpStop;
  if (flipLink.active) {
    // 接料节拍:立起(0→1)→ 保持(接料)→ 翻平(1→0),进度 p∈[0,1]
    flipLink.t += delta;
    const lk = UPTABLE.link;
    const p = Math.min(1, flipLink.t / lk.flipDur);
    const f =
      p < lk.riseF ? flipEase(p / lk.riseF)
      : p < lk.riseF + lk.holdF ? 1
      : p < lk.riseF + lk.holdF + lk.flatF
        ? 1 - flipEase((p - lk.riseF - lk.holdF) / lk.flatF)
        : 0;
    uptable.joints.flip.rotation.x = -ut.flipMax * f;
    // T-091 完成边沿:翻平落台 → 玻璃移交辊道,开始送片(翻板玻璃随板滑落隐藏)
    if (p >= 1 && dl.enabled !== false && (flipDeliver.state === 'idle' || flipDeliver.state === 'exit')) {
      flipDeliver.state = 'slideIn';
      flipDeliver.t = 0;
      uptable.joints.flipSheet.visible = false;
    }
    if (p >= 1) flipLink.active = false;
  }
  // T-091 送片衔接状态机(仿真时间推进,与翻板节拍/AGV actDur 同量级)
  if (flipDeliver.state === 'slideIn') {
    // 落台送片:玻璃沿辊道从翻板滑向炉前待命位(送抵定位,博畅"输送到终点并定位")
    flipDeliver.t += delta;
    const p = Math.min(1, flipDeliver.t / dl.slideDur);
    uptable.joints.glass.position.z = dl.z0 + (dl.z1 - dl.z0) * flipEase(p);
    if (p >= 1) flipDeliver.state = 'wait';
  } else if (flipDeliver.state === 'exit') {
    // 进炉:新料到达,待命玻璃越过挡板滑入炉前过渡辊道,淡出并入炉内输送链
    flipDeliver.t += delta;
    const p = Math.min(1, flipDeliver.t / dl.exitDur);
    uptable.joints.glass.position.z = dl.z1 + (dl.z2 - dl.z1) * flipEase(p);
    uptable.joints.glass.material.opacity = 0.55 * (1 - p);
    if (p >= 1) {
      flipDeliver.state = 'idle';
      uptable.joints.glass.material.opacity = 0.55;
    }
  } else if (flipDeliver.state === 'idle') {
    // 原呼吸循环(AGV 未到):玻璃沿 Z 往复送料
    uptable.joints.glass.position.z = UPTABLE.glass.baseZ + Math.sin(t * ut.glassSpeed) * ut.glassAmp;
  }
  // 翻板旋转:节拍中由 flipLink 控制;送片/待命期间保持平放(翻板在等下一片料);
  // 其余时刻原呼吸循环(立起接料姿态循环)
  if (!flipLink.active) {
    if (flipDeliver.state === 'slideIn' || flipDeliver.state === 'wait') {
      uptable.joints.flip.rotation.x = 0;
    } else if (flipDeliver.state !== 'exit') {
      uptable.joints.flip.rotation.x = -ut.flipMax * (0.5 - 0.5 * Math.sin(t * ut.flipSpeed));
    }
  }
  // 翻板玻璃显隐:送片/待命期间隐藏(已移交辊道),其余可见(板上待料/节拍接料)
  uptable.joints.flipSheet.visible = !(flipDeliver.state === 'slideIn' || flipDeliver.state === 'wait');
  // 调试钩子(自动化验证:联动触发计数/节拍状态/送片衔接状态/玻璃位置)
  window.__FLIPLINK__ = {
    trig: flipLink.trig,
    active: flipLink.active ? 1 : 0,
    deliver: flipDeliver.state,
    glassZ: +uptable.joints.glass.position.z.toFixed(3),
  };
});

// T-011 待机演示:陶瓷辊匀速滚动 + 玻璃沿 Z 连续送进(锯齿循环,模拟进炉加热;参数见 config/FURNACE.idle)
// + T-023 待机演示:① 各区发热丝亮度分区脉动(控温波动,预热→高温→均热梯度) ② 热电偶状态灯呼吸闪烁
// + T-085 温度联动:发热丝亮度 × 各区实时温度因子(真实 PID 控温 —— 欠温回热期炉膛暗红、
//   趋近设定后亮橙;tempSim.cur[zi] 与 T-048 温度曲线/数显屏严格同源,开场自动呈现"回热升温"叙事)
// + T-143 真实 PID 控温 SSR 占空比脉动:每区独立按"设定值-当前温度"偏差推导占空比
//   (duty = clamp((refT-curT)/errSpan+baseDuty,0,1))+ 周期/相位错开(2.2~3.2s 慢响应),
//   SSR 数字开关 on/off → 发热丝亮度在 onLevel(满亮)/offLevel(暗红 0.18)间阶跃,各区异步
//   脉动,一眼可读"独立分区控温";脉动层 × 温度因子层 × zoneI 梯度叠加,稳态视觉零回归
//   (脉动关闭或暂停时 level=1.0 → 走原 T-085 线性)。
furnace.setIdle((t) => {
  const fu = FURNACE.idle;
  const wt = FURNACE.wire.tempFactor || { minT: 450, refT: 700, dim: 0.35 };
  // 物理+性能:60 根陶瓷辊已合为单个 InstancedMesh(S-物理-钢化辊),
  //   spinRollers 逐根绕自身纵轴自转(替代原 forEach 60 次独立赋值;严禁
  //   im.rotation.x = ... 整组刚体翻转)
  spinRollers(furnace.joints.rollers, t * fu.rollerSpeed);
  const travel = FURNACE.body.len - FURNACE.glass.len - 1.2;
  furnace.joints.glass.position.z = -FURNACE.body.len / 2 + 0.6 + ((t * fu.feedSpeed) % travel);
  // T-143 分区脉动节拍(各区独立占空比 + 周期 + 相位错开)
  const pulse = wirePulseCycle(t, FURNACE.wire.pulse, tempSim.cur);
  furnace.joints.wirePulse = pulse; // 暴露供探针/调试
  furnace.joints.wireZones.forEach((zone, zi) => {
    const p = pulse[zi];
    zone.mat.emissiveIntensity = FURNACE.wire.emissiveIntensity * p.zoneI
      * heaterGlowFactor(tempSim.cur[zi], wt.minT, wt.refT, wt.dim) // 温度联动(欠温暗红 → 满亮)
      * p.level // T-143 脉动 level(SSR 通断 onLevel/offLevel 阶跃)
      * (0.97 + 0.03 * Math.sin(t * 1.2 + zi * 1.7)); // 各区分相位微抖(模拟热辐射抖动)
  });
  furnace.joints.leds.forEach((ledMat, i) => {
    ledMat.emissiveIntensity = 1.2 + 0.8 * Math.sin(t * 2.4 + i * 1.3); // 状态灯呼吸
  });
});

// T-012 待机演示:上风栅小幅度升降调节 + 风机叶轮高速旋转 + 辊道滚动 + 玻璃沿 Z 连续送进(模拟出炉急冷淬火)
// + T-024 待机演示:球头风嘴喷口绕球头微摆(上下栅错相位摆动,形成扫吹波)
quench.setIdle((t) => {
  const qn = QUENCH.idle;
  quench.joints.upperRig.position.y = Math.sin(t * qn.liftSpeed) * qn.liftAmp; // 上栅升降调节
  quench.joints.fans.forEach((imp) => {
    imp.rotation.y = t * qn.fanSpin; // 叶轮绕 Y 高速旋转(风筒内)
  });
  // 性能+正确性:急冷段辊道合 1 InstancedMesh(轴沿 X),spinRollers 逐根绕自身
  //   纵轴自转;绝不能 im.rotation.x = ...(整排刚体翻转)
  spinRollers(quench.joints.rollers, t * qn.rollerSpeed);
  const qTravel = QUENCH.frame.len - QUENCH.glass.len - 1.2;
  quench.joints.glass.position.z = -QUENCH.frame.len / 2 + 0.6 + ((t * qn.feedSpeed) % qTravel);
  const nzs = QUENCH.nozzle;
  quench.joints.nozzles.forEach((cone, i) => {
    const base = cone.userData.dir < 0 ? Math.PI : 0; // 下栅锥尖朝上(0)/上栅锥尖朝下(PI)
    cone.rotation.x = base + nzs.swivel * Math.sin(t * nzs.speed + i * 0.9);
  });
});

// T-013 待机演示:辊道滚动 + 玻璃沿 Z 送进(出炉 → 取片位)+ 卸片机械手"取片→提升→摆向 A 架→翻倾斜→放下→回台面"循环
downTable.setIdle((t) => {
  const dt = DOWNTABLE.idle;
  // 性能+正确性:下片台辊道合 1 InstancedMesh(轴沿 X),spinRollers 逐根绕自身
  //   纵轴自转;绝不能 im.rotation.x = ...(整排刚体翻转)
  spinRollers(downTable.joints.rollers, t * dt.rollerSpeed);
  downTable.joints.glass.position.z = dt.travelMin + ((t * dt.feedSpeed) % (dt.travelMax - dt.travelMin));
  const s = 0.5 + 0.5 * Math.sin(t * dt.cycleSpeed); // 卸片循环相位
  downTable.joints.arm.rotation.y = -dt.armMax * s; // 悬臂:台面 → A 架(南向)
  downTable.joints.flip.rotation.x = dt.flipMax * s; // 吸盘架:平放取片 → 向架侧倾斜放片
  downTable.joints.lift.position.y = dt.liftBase - dt.liftAmp * Math.sin(Math.PI * 2 * s); // 行程中抬升让位
});

// T-099 待机演示(钢化玻璃均质炉,HST 热浸处理):电动平移炉门开/关 +
//   玻璃装载车沿轨道进出炉(装车位 ↔ 炉内)+ 热浸保温段炉内辉光点亮
//   (观察窗暖光) + 顶部热风循环风机高速旋转 + 温度爬升(280→300℃)。
//   相位走 hstCycle 纯函数(node 冒烟测试共用防漂移)。依据(附录 B
//   T-099):百度百科"均质炉通过热浸处理提前引爆自爆隐患玻璃,降低
//   自爆率至万分之一以下,集装箱式整体结构,最高加热温度 320℃";
//   新意高"玻璃装载车 5° A 形支架,炉门观察窗监测自爆"。
hstfurnace.setIdle((t) => {
  const hs = HSTFURNACE.idle;
  const d = HSTFURNACE.door;
  const c = HSTFURNACE.cart;
  const { doorOpen, cartPos, heat, fanSpeed, phase: ph } = hstCycle(t, hs); // 节拍纯函数
  // 炉门:向 +X 平移(开 0..travel / 关 0)
  hstfurnace.joints.door.position.x = d.x + doorOpen * d.travel;
  // 装载车:装车位 ↔ 炉内位(cartPos 0 = 炉内 / 1 = 装车位)
  hstfurnace.joints.cart.position.x = c.xIn + (1 - cartPos) * (c.xLoad - c.xIn);
  // 车上玻璃随车
  hstfurnace.joints.glass.position.x = hstfurnace.joints.cart.position.x;
  // 顶部热风循环风机:热浸段高速(随 heat 提升),其余低速待机
  hstfurnace.joints.fans.forEach((f) => {
    f.rotation.y = t * HSTFURNACE.fan.speed * fanSpeed;
  });
  // 炉内辉光(观察窗暖光):热浸相位点亮(280~300℃ 高温氛围)
  hstfurnace.joints.glow.emissiveIntensity = 0.15 + heat * (HSTFURNACE.glow.intensity - 0.15);
  // 调试钩子(自动化验证:门开度/车位置/热浸相位/温度)
  window.__HST__ = {
    doorOpen: +doorOpen.toFixed(3), // 炉门开度 0..1
    cartPos: +cartPos.toFixed(3), // 车相位 0 炉内 / 1 装车位
    heat: +heat.toFixed(3), // 热浸相位 0..1
    fanSpeed: +fanSpeed.toFixed(3), // 风机转速倍率
    phase: +ph.toFixed(3), // 循环相位 0..1
    doorX: +hstfurnace.joints.door.position.x.toFixed(3), // 门板绝对 X
    cartX: +hstfurnace.joints.cart.position.x.toFixed(3), // 车绝对 X
    tempC: Math.round(hs.heatMin + heat * (hs.heatMax - hs.heatMin)), // 均质温度 ℃
  };
});

// T-014 待机演示:输送轮滚动 + 刷辊旋转(竖直轴,相邻反向)+ 干燥风机叶轮旋转 + 玻璃沿 X 往复(立式玻璃竖直穿机)
vwash.setIdle((t) => {
  const vw = VWASH.idle;
  // 性能+正确性:立式清洗输送轮合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕
  //   自身纵轴自转;绝不能 im.rotation.y = ...(整排刚体翻转)
  spinRollers(vwash.joints.rollers, t * vw.rollerSpeed);
  vwash.joints.brushes.forEach((b, i) => {
    b.rotation.y = t * vw.brushSpin * (i % 2 === 0 ? 1 : -1); // 竖直刷辊绕自身轴旋转(相邻反向)
  });
  vwash.joints.fan.rotation.y = t * vw.fanSpin; // 干燥风机叶轮(绕 Y 高速旋转)
  vwash.joints.glass.position.x = VWASH.glass.baseX + Math.sin(t * vw.glassSpeed) * vw.glassAmp;
  // MP-03 上缘夹送轮组:逐根绕 Z 滚动(与下缘输送轮同速,对压传送玻璃)
  vwash.joints.pinch.forEach((w) => { w.rotation.z = t * vw.rollerSpeed; });
});

// T-097 待机演示(Low-E 除膜机,中空线首站):输送轮滚动 + 除膜磨轮高速旋转
//   (竖直轴,相邻反向 —— 磨削 LOW-E 镀膜边沿)+ 玻璃沿 X 往复(竖立穿机除膜);
//   参数见 config/DEEDGE.idle;玻璃边部除膜带(浅亮区)随玻璃整体平移
deedgem.setIdle((t) => {
  const de = DEEDGE.idle;
  // 性能+正确性:磨边下片台输送轮合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕
  //   自身纵轴自转;绝不能 im.rotation.y = ...(整排刚体翻转)
  spinRollers(deedgem.joints.rollers, t * de.rollerSpeed);
  deedgem.joints.wheels.forEach((b, i) => {
    b.rotation.y = t * de.wheelSpin * (i % 2 === 0 ? 1 : -1); // 竖直磨轮绕自身轴高速旋转(相邻反向)
  });
  deedgem.joints.glass.position.x = DEEDGE.glass.baseX + Math.sin(t * de.glassSpeed) * de.glassAmp;
  // 调试钩子(自动化验证:磨轮转速/玻璃位置)
  window.__DEEDGE__ = {
    wheelSpin: +de.wheelSpin.toFixed(1), // 磨轮转速(rad/s 语义 0~2000rpm)
    glassX: Math.round(deedgem.joints.glass.position.x * 1000) / 1000, // 玻璃绝对 X(相对机身)
  };
});

// T-099 待机演示(中空线灯检定位台):背光灯箱亮度呼吸(亮检 ⇄ 低亮待检间歇,
//   复刻"灯检输出部位选择停止、随时抽样检查"作业语义)+ 待检玻璃贴板微动 +
//   操作盒信号灯绿/黄/红轮换;参数见 config/IGLIGHT.idle
iglight.setIdle((t) => {
  const il = IGLIGHT.idle;
  const base = IGLIGHT.light.glow;
  const glow = base + il.glowAmp * Math.sin(t * il.glowFreq); // 背光亮度呼吸(相对强度)
  iglight.joints.panel.material.emissiveIntensity = Math.max(0, glow);
  iglight.joints.glass.position.z = IGLIGHT.glass.baseZ + Math.sin(t * il.glassFreq) * il.glassAmp; // 玻璃贴板微动
  // 调试钩子(自动化验证:背光亮度/玻璃位置)
  window.__IGLIGHT__ = {
    glow: Math.round(glow * 1000) / 1000, // 背光亮度(相对强度)
    glassZ: Math.round(iglight.joints.glass.position.z * 1000) / 1000, // 玻璃 Z(相对灯箱,贴板微动)
  };
});

// T-015 待机演示(T-041 升级为状态驱动工艺动画):合片压合机压板"下压 → 保压 →
//   抬起"节拍 —— 有中空玻璃在合片压合工位时,压板按该片工位进度 pressStroke
//   下压压合(0.3 下压 / 0.4 保压 / 0.3 抬起,与 4.8s 工位时长匹配);
//   无玻璃时压板抬起待料(空载状态);液压缸活塞杆为压板子对象随动
// T-101 充气板压:压合保压期间向中空腔充入氩气(gasPhase 充气进度)——
//   充气指示灯青亮呼吸 + 流量计指针随充气进度摆动;未压合到位不充气
// T-145 泄压回弹:pressReleaseCycle 驱动 4 类附属关节
//   · 调压阀压力表指针(0→1.85MPa→泄压回落,保压期 ±jitter 微脉动)
//   · 同步齿条齿轮组(齿条水平 X 向 ±rackTravel 滑动 + 齿轮累计旋转)
//   · 蓄能器皮囊呼吸(1.0→0.96 预压→0.93 保压压缩→0.96 泄压回弹→1.0 复位)
//   · 压板缓冲垫微压缩(1.0→0.985 压合到位,抬起复位)
import { pressReleaseCycle } from './simulation/press-release.js'; // T-145
import { cureCycle, countReady, countCuring, SLOT_STATUS } from './simulation/cure-cycle.js'; // T-146 库位状态机
import { createRoomEnvMonitor, statusColor, statusLabel } from './simulation/room-env.js'; // T-148 合片室温湿度状态机
import { envMonitorTexture } from './factory/equipment/lamination-room.js'; // T-148 数显屏纹理工厂(纯函数 + DOM 守卫)
let igpressGas = 0; // 当前充气进度 0..1(钩子/参数采集共用,主循环每帧更新)
let igpressLastDown = 0; // T-145 上一帧 plateDown(用于检测 rising/falling)
let igpressRelease = { phase: 'idle' }; // T-145 当前泄压回弹节拍快照
igpress.setIdle((t) => {
  const ipg = IGPRESS.idle;
  const sg = stationGlass('INSULATING', 'igpress');
  const down = sg ? pressStroke(sg.progress, SIM) * ipg.pressAmp : 0; // 下压量(无玻璃 0 = 抬起)
  // T-145 plateDown = down / pressAmp(归一化 0..1,供 pressReleaseCycle 使用)
  const plateDown = ipg.pressAmp > 0 ? down / ipg.pressAmp : 0;
  igpress.joints.plate.group.position.y = IGPRESS.plate.baseY - down;
  igpressGas = sg ? gasPhase(sg.progress, SIM) : 0; // 充气进度(仅压合保压段 > 0)
  // T-145 泄压回弹节拍(驱动 4 类关节)
  const rel = pressReleaseCycle(t, IGPRESS, plateDown, igpressLastDown);
  igpressLastDown = plateDown;
  igpressRelease = rel;
  // ① 调压阀压力表指针(0MPa→1.85MPa→泄压回落,保压期 ±jitter)
  if (igpress.joints.pressValve && igpress.joints.pressValve.needle) {
    igpress.joints.pressValve.needle.rotation.z = rel.gauge;
  }
  // ② 同步齿条齿轮组
  if (igpress.joints.sync) {
    for (const r of igpress.joints.sync.racks) {
      r.group.position.x = rel.rackOffset;    }
    for (const gg of igpress.joints.sync.gears) {
      gg.group.rotation.z = rel.gear;
    }
  }
  // ③ 蓄能器皮囊呼吸(罐体 + 颈 + 顶盖 同步 scaleY)
  if (igpress.joints.accumulator) {
    const acc = igpress.joints.accumulator;
    acc.body.scale.y = rel.accScale;
    if (acc.neck) acc.neck.scale.y = rel.accScale;
    if (acc.cap) acc.cap.scale.y = rel.accScale;
  }
  // ④ 压板缓冲垫微压缩
  if (igpress.joints.plate && igpress.joints.plate.pad) {
    igpress.joints.plate.pad.scale.y = rel.padScale;
  }
  const g = igpress.joints.gas;
  if (g) {
    // 充气指示灯:充气中青亮呼吸(亮度随充气进度渐强),待机微暗
    g.lampMat.emissiveIntensity = igpressGas > 0.02 ? 0.5 + 1.5 * igpressGas * (0.6 + 0.4 * Math.abs(Math.sin(t * 3.2))) : 0.05;
    // 流量计指针:0(未充)→ 满量程摆动(随充气进度 + 微颤)
    g.needle.rotation.z = igpressGas > 0.02 ? -0.75 + igpressGas * 1.5 + 0.04 * Math.sin(t * 7.0) : -0.75;
  }
  // MP-06 合片胶辊:预滚压排气滚动(常转,进板方向)
  for (const roll of igpress.joints.squeezeRolls || []) {
    roll.rotation.y = t * 1.6;
  }
});
// 调试钩子(自动化验证 T-145 泄压回弹链路:5 字段 + phase 文本)
window.__PRESSRELEASE__ = {
  get phase() { return igpressRelease.phase; },
  get gauge() { return igpressRelease.gauge; },
  get gear() { return igpressRelease.gear; },
  get rackOffset() { return igpressRelease.rackOffset; },
  get accScale() { return igpressRelease.accScale; },
  get padScale() { return igpressRelease.padScale; },
};
// T-145 探针专用:update 暴露,无头浏览器可手动驱动 1 帧(不受主循环/暂停影响,
//   内部走 igpress._animT + _idle,与主循环调用路径完全一致)
window.__PRESS_TICK__ = (delta) => { if (igpress && igpress.update) igpress.update(delta || 0.016); };
// 调试钩子(自动化验证充气链路:当前充气进度/状态文本)
window.__GASPRESS__ = {
  get flow() { return igpressGas; },
  get state() { return igpressGas > 0.02 ? '充气中' : '待机'; },
};

// T-016/T-027 待机演示(T-041 升级为状态驱动工艺动画):打胶龙门沿 X + 涂布头沿 Z
//   绕工位玻璃四边矩形轨迹单程封胶(进度 glueTrace 0..1 = 下→右→上→左边)
//   六轴涂布头联动:轴④ 枪座四角转向(按轨迹段切向,smoothstep 过渡)、
//   轴⑤ 枪体摆动、轴⑥ 枪嘴微伸缩出胶脉动;无玻璃时龙门回位待料
glue.setIdle((t) => {
  const gl = GLUE.idle;
  const sg = stationGlass('INSULATING', 'glue');
  if (sg) {
    const tr = glueTrace(sg.progress, SIM);
    glue.joints.gantry.position.x = tr.gx; // 轴① 龙门沿 X 平移
    glue.joints.head.position.z = tr.hz; // 轴② 涂布头沿 Z 移动
    // 轴④ 枪座四角转向:按所在边切向(下边朝 +X / 右边朝 -Z / 上边朝 -X / 左边朝 +Z)
    const phase = sg.progress * 4;
    const segIdx = Math.floor(phase) % 4;
    const segF = phase % 1;
    const ss = segF * segF * (3 - 2 * segF); // smoothstep 消除段切换跳变
    const swFrom = [0, -Math.PI / 2, Math.PI, Math.PI / 2][segIdx];
    const swTo = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][segIdx];
    glue.joints.swivel.rotation.y = swFrom + (swTo - swFrom) * ss;
    glue.joints.tilt.rotation.x = Math.sin(t * gl.tiltSpeed) * gl.tiltAmp; // 轴⑤ 摆动
    glue.joints.nozzle.position.y = Math.sin(t * gl.nozzleBobSpeed) * gl.nozzleBob; // 轴⑥ 出胶脉动
    // T-144 二道密封胶流挂形态:按 sg.progress 计算 4 条胶条已涂比例
    //   sg.progress 0..1 = 整圈;phase 0~4 对应 4 段;每段 phase_frac 0..1
    //   已完成段 scale.axis=1(完整);正在涂的段按 phase_frac 增长;未到段=0
    const beadLens = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      if (segIdx > i) beadLens[i] = 1; // 已完成段
      else if (segIdx === i) beadLens[i] = ss; // 当前段(用同 ss,与封胶节拍同步)
    }
    for (let i = 0; i < glue.joints.beads.length; i++) {
      const bd = glue.joints.beads[i];
      if (bd.def.axis === 'x') {
        bd.group.scale.x = Math.max(0, beadLens[i]); // 0..1 = 已涂比例
      } else {
        bd.group.scale.z = Math.max(0, beadLens[i]);
      }
    }
  } else {
    // 无玻璃:龙门/涂布头回位待料、枪体归正
    glue.joints.gantry.position.x = 0;
    glue.joints.head.position.z = 0;
    glue.joints.swivel.rotation.y = 0;
    glue.joints.tilt.rotation.x = 0;
    glue.joints.nozzle.position.y = 0;
    // T-144:无玻璃时胶条缩为 0
    for (let i = 0; i < glue.joints.beads.length; i++) {
      const bd = glue.joints.beads[i];
      if (bd.def.axis === 'x') bd.group.scale.x = 0; else bd.group.scale.z = 0;
    }
  }
  // 性能+正确性:打胶机输送辊合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕自身
  //   纵轴自转;绝不能 im.rotation.y = ...(整排刚体翻转)
  spinRollers(glue.joints.rollers, t * gl.rollerSpeed);
  // T-149 A/B 桶液位推进:按 wall-clock t 推进 glueLevel → 驱动 levelA/B.fluid.scale.y
  //   消耗率与是否在打胶无关(演示级持续慢消耗, 真实生产中也是不论工位状态都
  //   按"操作工不在就停泵", 演示级简化为持续慢消耗以让观众看见液位下降)
  if (glueLevel && glue.joints.levelA && glue.joints.levelB) {
    glueLevelSnap = glueLevel.step(t, 0.05, 1); // 用 wall-clock t + 50ms 步进 ×1 倍速
    const lA = Math.max(0, Math.min(1, glueLevelSnap.levelA));
    const lB = Math.max(0, Math.min(1, glueLevelSnap.levelB));
    // 锚定底部: fluid.position.y = b.h*0.02, scale.y = level 即可
    // 当 level=0 时, 缩为 0 = 不可见(同 T-144 胶条 scale=0 模式)
    glue.joints.levelA.fluid.scale.y = lA;
    glue.joints.levelB.fluid.scale.y = lB;
  }
});

// T-092 待机演示(真实中空线"翻转台"转序节拍,依据本轮 Web 搜索:中空玻璃
//   生产线标准组成含"输出传送机 → 翻转台"(glass.com.cn 生产线组成部分
//   1~11 项);"可指令自动或手动翻转,将超大玻璃平行滑出翻转台,进行第二道
//   密封";打胶机"与中空玻璃生产线的翻转输出机连接使用,组成全功能线" ——
//   翻转台是"合片/压合(立式输出)↔ 打胶(水平封胶)"之间的标准转序组件):
//   翻板"平放接料 → 立起转序(保持,玻璃竖立暂存)→ 翻平送胶"循环,
//   翻板上中空玻璃随板立/平翻转(材质独立克隆,与全厂淡出动画隔离)
igflip.setIdle((t, dt) => {
  const id = IGFLIP.idle;
  const maxRad = IGFLIP.flip.maxDeg * (Math.PI / 180); // 立起角(度 → 弧度)
  const ph = (t / id.flipDur) % 1; // 循环相位 0..1
  const ss = (x) => x * x * (3 - 2 * x); // smoothstep(消除段切换跳变)
  let ang = 0;
  if (ph < id.riseF) {
    ang = -maxRad * ss(ph / id.riseF); // 平放 → 立起
  } else if (ph < id.riseF + id.holdF) {
    ang = -maxRad; // 保持立起(转序暂存)
  } else {
    const f = Math.min((ph - id.riseF - id.holdF) / id.flatF, 1);
    ang = -maxRad * (1 - ss(f)); // 立起 → 翻平回位
  }
  igflip.joints.flip.rotation.x = ang;

  // ========== T-142 气浮系统节拍 ==========
  // (1) 高压风机叶轮常转(真实现场:气浮不停)
  if (igflip.joints.fan) {
    igflip.joints.fan.rotation.y += dt * IGFLIP.airFan.speed;
  }
  // (2) 气浮强度:平放/翻转段 = airBase,保持段 = airHold(玻璃更稳)
  const airStrength = (ph >= id.riseF && ph < id.riseF + id.holdF) ? id.airHold : id.airBase;
  // (3) 气浮运行指示灯(绿色脉动,强度受 airStrength 调制)
  if (igflip.joints.airLampG) {
    const pulse = 0.55 + 0.45 * Math.sin(t * IGFLIP.airLamp.pulse);
    igflip.joints.airLampG.material.emissiveIntensity = 0.6 + 0.5 * pulse * airStrength;
  }
  // (4) 气流粒子(从台面气孔喷出,冷白蓝,速度/寿命步进)
  const ap = igflip._airParticle;
  if (ap && ap.points) {
    const pos = ap.positions;
    const vel = ap.velocities;
    const lives = ap.lives;
    for (let k = 0; k < ap.count; k++) {
      // 寿命推进
      lives[k] += dt;
      if (lives[k] > ap.life) {
        // 重生(在该气孔附近随机重置)
        const holeIdx = k % 12;
        const i = holeIdx % 4;
        const j = Math.floor(holeIdx / 4);
        const spanX = 3 * IGFLIP.airFloat.holeGapX;
        const spanZ = 2 * IGFLIP.airFloat.holeGapZ;
        pos[k * 3 + 0] = -spanX / 2 + i * IGFLIP.airFloat.holeGapX + (Math.random() - 0.5) * IGFLIP.airFloat.holeR * 2;
        pos[k * 3 + 1] = ap.topY - 0.005;
        pos[k * 3 + 2] = -spanZ / 2 + j * IGFLIP.airFloat.holeGapZ + (Math.random() - 0.5) * IGFLIP.airFloat.holeR * 2;
        vel[k * 3 + 0] = (Math.random() - 0.5) * IGFLIP.airParticle.spread;
        vel[k * 3 + 1] = IGFLIP.airParticle.speed * (0.7 + Math.random() * 0.3) * airStrength;
        vel[k * 3 + 2] = (Math.random() - 0.5) * IGFLIP.airParticle.spread;
        lives[k] = 0;
      } else {
        // 步进位置
        pos[k * 3 + 0] += vel[k * 3 + 0] * dt;
        pos[k * 3 + 1] += vel[k * 3 + 1] * dt;
        pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
      }
    }
    ap.points.geometry.attributes.position.needsUpdate = true;
  }

  // 调试钩子(自动化验证:翻板角度/相位/玻璃随板可见性 + T-142 气浮状态)
  window.__IGFLIP__ = {
    deg: Math.round(Math.abs(ang) * (180 / Math.PI) * 100) / 100, // 翻板当前立起角(度)
    maxDeg: IGFLIP.flip.maxDeg,
    phase: +ph.toFixed(3), // 循环相位 0..1
    glassVisible: igflip.joints.glass.visible ? 1 : 0,
    // T-142 气浮状态(供探针/巡检断言)
    airStrength: +airStrength.toFixed(3), // 当前气浮强度(0~1)
    airBase: id.airBase, // 基础强度
    airHold: id.airHold, // 保持段强度
    fanExists: igflip.joints.fan ? 1 : 0, // 风机叶轮就绪
    airLampG: igflip.joints.airLampG ? 1 : 0, // 绿指示灯就绪
    airParticleCount: ap ? ap.count : 0, // 粒子数
  };
  // T-142 气流粒子内部驱动元数据(供探针查粒子位置/速度/寿命)
  window.__IGFLIP_AIR__ = ap ? {
    count: ap.count,
    posSample: [ap.positions[1], ap.positions[10], ap.positions[19]], // 3 个粒子 Y
    life: ap.life,
  } : null;
});

// T-101 待机演示(真实中空线"输出 → 固化"段运行):输送辊道滚动承接
//   打胶完成玻璃,玻璃沿 X 缓慢往复模拟输出节拍;T-146 库位状态机:
//   6 库位 3 态轮转(empty/curing/ready)+ WMS 看板已固化 N/6 计数。
let igoutCureSlots = null; // T-146 库位状态机快照(主循环每帧更新)
igout.setIdle((t) => {
  const id = IGOUT.idle;
  // 辊道滚动(慢速,承接输出)
  // 性能+正确性:固化输出辊道合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕自身
  //   纵轴自转;原 (rotation.y += t*speed) 每帧累加 t(随时间增长) → 转速二次
  //   增长疯转,已改为 spinRollers 的绝对时间式
  spinRollers(igout.joints.rollers, t * id.rollerSpeed);
  // 输出玻璃沿 X 缓慢往复(输出节拍;往复模拟"来一片送一片")
  const gx = Math.sin(t * id.glassSpeed * Math.PI * 2) * id.glassAmp;
  igout.joints.glass.position.x = gx;

  // T-146 库位状态机推进 + 状态灯/玻璃显隐驱动
  igoutCureSlots = cureCycle(t, IGOUT.cure, igoutCureSlots);
  const slotIntCfg = IGOUT.slot.ledIntensity;
  for (let i = 0; i < igout.joints.slots.length; i++) {
    const s = igout.joints.slots[i];
    const cs = igoutCureSlots[i];
    if (!s || !cs) continue;
    // 玻璃显隐:curing/ready 显示,empty 隐藏(scale=0 优于 visible 切换,场景树保留)
    const showGlass = cs.status !== SLOT_STATUS.EMPTY ? 1 : 0;
    s.unit.scale.set(showGlass, showGlass, showGlass);
    // 状态指示灯:emissive 颜色 + intensity 切换
    s.led.material.color.setHex(cs.color);
    s.led.material.emissive.setHex(cs.color);
    s.led.material.emissiveIntensity = cs.status === SLOT_STATUS.EMPTY ? slotIntCfg.off : slotIntCfg.on;
  }
  // WMS 看板:已固化 N/6 计数 + 6 库位小色块状态
  const readyN = countReady(igoutCureSlots);
  const curingN = countCuring(igoutCureSlots);
  if (igout.joints.statusScreen) {
    // 重建纹理(简单可靠;CanvasTexture 重建开销小,~0.1ms)
    const tex = makeCureStatusTexture(readyN, curingN, igoutCureSlots);
    const oldTex = igout.joints.statusScreen.material.map;
    igout.joints.statusScreen.material.map = tex;
    igout.joints.statusScreen.material.needsUpdate = true;
    if (oldTex) oldTex.dispose();
  }

  // 调试钩子(自动化验证:辊道滚动/玻璃位置/库位状态/计数)
  window.__IGOUT__ = {
    rollerSpin: +rollerSpin(igout.joints.rollers).toFixed(3), // 辊道自转角(rad;逐根 instance)
    glassX: +gx.toFixed(3), // 输出玻璃 X 偏移
    glassAmp: id.glassAmp,
    rackOk: igout.joints.rack ? 1 : 0, // 固化缓存架就位
    curedN: IGOUT.rack.n, // 库位总数(6)
    // T-146 扩展
    slotsN: igoutCureSlots.length, // slots 长度(应=6)
    readyN, // 已就绪(可出库)库位数
    curingN, // 固化中库位数
    slotStatuses: igoutCureSlots.map((s) => s.statusName), // 6 库位状态名
  };
});

// T-103 待机演示(真实"丁基胶涂布机"涂布节拍,依据本轮 Web 搜索:山东鲁泰
//   "④铝条打丁基胶:第一道密封,把铝条平放在自动打胶设备上,过丁基胶不能
//   有断胶";郑州东升"丁基热熔密封胶放入丁基胶机缸内预热,工作温度 130℃
//   时固体丁基胶熔化为流态,自动将间隔铝条的两面涂上丁基胶";co188 中空
//   玻璃生产线流程"…6 丁基胶涂布机…涂丁基胶 → 上框 → 合片 → 涂密封胶"):
//   胶枪头沿铝框四边矩形轨迹匀速涂布(底边→右边→顶边→左边,一圈 = 一面
//   涂布完成),朝向始终沿行进切线;出胶嘴涂布中微脉动(胶条均匀连续示意);
//   热熔胶箱温控数显点亮 + 加热指示灯琥珀呼吸(130℃ 熔融保温)
butylcoat.setIdle((t) => {
  const id = BUTYLCOAT.idle;
  const { phase, px, pz, ry } = butylCycle(t, {
    cycleDur: id.cycleDur,
    halfX: BUTYLCOAT.work.len / 2 + id.gunOffset, // 轨迹半长 = 铝框半长 + 枪嘴偏置
    halfZ: BUTYLCOAT.work.wid / 2 + id.gunOffset, // 轨迹半宽 = 铝框半宽 + 枪嘴偏置
  });
  const j = butylcoat.joints;
  // 胶枪头绕框运动(相对台中心;挂涂布龙门组下,龙门静止)
  j.gun.position.x = px;
  j.gun.position.z = pz;
  j.gun.position.y = BUTYLCOAT.gantry.gunY;
  j.gun.rotation.y = ry; // 朝向沿行进切线(枪头模型默认 +Z)
  // 出胶嘴微脉动(涂布中轻微伸缩,胶条均匀连续示意)
  j.gunTip.position.y = Math.sin(t * 18) * 0.006;
  // MP-13:双涂布轮随行滚动(挤压轮 + 成型轮,线速与枪头走速同量级 → 胶条压出连续)
  if (j.gunRollers) {
    for (let i = 0; i < j.gunRollers.length; i++) {
      j.gunRollers[i].rotation.y = t * (i === 0 ? 9 : 11); // 轮径不同 → 角速度略异
    }
  }
  // 热熔胶箱:加热指示灯琥珀呼吸(130℃ 熔融保温)+ 温控数显点亮
  j.melterLamp.material.emissiveIntensity = 1.1 + Math.sin(t * 1.2) * 0.25;
  // 调试钩子(自动化验证:相位/枪头轨迹/朝向/轨迹界内/熔融温度)
  window.__BUTYLCOAT__ = {
    phase: +phase.toFixed(3), // 涂布循环相位 0..1
    gunX: +px.toFixed(3), // 枪头 X(相对台中心)
    gunZ: +pz.toFixed(3), // 枪头 Z
    gunRy: +ry.toFixed(3), // 枪头朝向(切线,弧度)
    halfX: +(BUTYLCOAT.work.len / 2 + id.gunOffset).toFixed(3), // 轨迹半长(界内断言)
    halfZ: +(BUTYLCOAT.work.wid / 2 + id.gunOffset).toFixed(3), // 轨迹半宽
    melterTemp: 130, // 热熔丁基胶工作温度(℃)
    frameOk: j.frame ? 1 : 0, // 待涂铝框就位
    hoodOk: j.hood ? 1 : 0, // 排烟罩就位
  };
});

// T-120 待机演示(真实"分子筛灌装机"作业节拍,依据本轮 Web 搜索:槽铝法
//   中空玻璃工艺链"铝间隔条加工 → 灌装分子筛(干燥剂)→ 打丁基胶(第一道
//   密封)→ 上框 → 合片 → 涂密封胶(第二道密封)"(co188 流程"5 分子筛
//   灌装设备 6 丁基胶涂布机…涂丁基胶 → 上框 → 合片 → 涂密封胶" / 亚欣
//   华设备清单"分子筛灌装设备应能顺利将分子筛灌入铝条内部,并能保证
//   分子筛的密封要求" / 能特异"3A 分子筛吸附水汽防中空结露,灌装应
//   不小于铝框周长的 85%"):3A 分子筛(干燥剂)灌入铝间隔条空腔,吸附
//   中空玻璃腔内水汽防结露 —— 灌装枪头下探灌装(下探 → 微脉动灌装 →
//   抬起)循环,料箱分子筛颗粒微动(真空上料吸附感),三色灯绿/黄轮换
molsieve.setIdle((t) => {
  const id = MOLSIEVE.idle;
  const { phase, gunLift, beadPulse, lampIdx, sealPress, chainOffset } = molCycle(t, {
    cycleDur: id.cycleDur,
    beadFreq: id.beadFreq,
    beadAmp: id.beadAmp,
    chainSpeed: id.chainSpeed,
  });
  const j = molsieve.joints;
  // 灌装枪头:待命高 baseY + 下探行程(0..travel),往复灌装
  j.gun.position.y = MOLSIEVE.gun.baseY - gunLift * id.gunTravel;
  // MP-14:封孔压头(堵孔位下压 —— 热模压住灌装口)
  if (j.sealDie) {
    j.sealDie.position.y = j.sealDie.userData.baseY === undefined
      ? (j.sealDie.userData.baseY = j.sealDie.position.y)
      : j.sealDie.userData.baseY;
    j.sealDie.position.y -= sealPress * MOLSIEVE.seal.travel;
  }
  // MP-14:铝条输送链(链节闭环爬行 + 随行托块同步 + 链轮转动)
  if (j.chainLinks && j.chainLinks.length) {
    const span = j.chainSpan;
    const pitch = j.chainPitch;
    const xs = chainLayout(span, pitch, chainOffset);
    const c4 = molsieveChainTmp; // 复用 Matrix4(主循环零分配)
    for (const im of j.chainLinks) {
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, c4);
        if (xs[i] !== undefined) c4.elements[12] = xs[i]; // 仅改 X(保留 Z/朝向)
        im.setMatrixAt(i, c4);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < (j.chainCarriers || []).length; i++) {
      const c = j.chainCarriers[i];
      if (c.userData.baseX === undefined) c.userData.baseX = c.position.x;
      const s = span;
      const base = c.userData.baseX + span / 2;
      c.position.x = -span / 2 + (((base + chainOffset) % s) + s) % s;
    }
    for (const sp of j.chainSprockets || []) sp.rotation.y = t * 2.4;
  }
  // 料箱分子筛颗粒微动(真空上料吸附感:颗粒随呼吸轻微上下,确定性设置)
  for (const b of j.beads || []) {
    if (b.userData.baseY === undefined) b.userData.baseY = b.position.y; // 首帧记录基准
    b.position.y = b.userData.baseY + beadPulse;
  }
  // 三色灯:灌装期绿灯 / 待命期黄灯(红灯仅报警,演示不触发)
  for (let i = 0; i < 3; i++) {
    const lamp = j.lamps && j.lamps[i];
    if (!lamp) continue;
    lamp.material.emissiveIntensity = i === lampIdx ? 1.2 : 0.15;
  }
  // 调试钩子(自动化验证:相位/枪头升降/料箱颗粒/灯色)
  window.__MOLSIEVE__ = {
    phase: +phase.toFixed(3), // 灌装循环相位 0..1
    gunY: +j.gun.position.y.toFixed(3), // 枪头 Y(下探后绝对值)
    baseY: +MOLSIEVE.gun.baseY.toFixed(3), // 待命高
    travel: +id.gunTravel.toFixed(3), // 下探行程
    beadPulse: +beadPulse.toFixed(4), // 料箱颗粒微动
    lampIdx, // 当前信号灯索引(0 绿 / 1 黄)
    gunLift: +gunLift.toFixed(3), // 归一升降 0..1
    frameOk: j.frame ? 1 : 0, // 待灌铝框就位
    hopperOk: j.hopper ? 1 : 0, // 料箱就位
  };
});

// T-126 待机演示(真实"全自动铝框折弯机"作业节拍,依据本轮 Web 搜索:
//   济南利江 SW-A"全自动铝框折弯机…数控伺服进料 + 数控折弯角度控制…
//   铝框完成自动断料,四条自动储料槽存放 4-6 米铝条原料";uniwing
//   BLQZ01"加工铝框尺寸 min 200×280 / max 2000×2000,一次最大加工速度
//   <30s/个" —— 槽铝式工艺"铝条 → 弯框 → 灌装分子筛 → 打丁基胶"首站,
//   铝框折弯一次成型制框):折弯臂绕垂直轴"摆向折弯 → 保持 → 回位"
//   循环 + 进料铝条微动(伺服进料感)+ 三色灯绿/黄轮换
//   T-140 同步断料:折弯末段(回位相 ph 0.85)→ 切刀组液压下切(节拍
//   0.4~0.6)→ 保压剪切(0.6~0.75)→ 抬起复位(0.75~1),演示铝框折弯
//   + 断料连贯工序(利江"铝框完成自动断料")
bender.setIdle((t) => {
  const id = BENDER.idle;
  const { phase, bend, stripX, lampIdx, gaugeX } = bendCycle(t, {
    cycleDur: id.cycleDur,
    bendMax: id.bendMax,
    gaugeDur: id.gaugeDur,
    gaugeTravel: id.gaugeTravel,
  });
  const j = bender.joints;
  // 折弯臂:绕垂直轴摆动折弯(弯角一次成型)
  if (j.bender && j.bender.pivot) j.bender.pivot.rotation.y = bend;
  // 进料铝条:随折弯周期小幅进退(伺服进料感,确定性设置)
  if (j.strip) j.strip.position.x = BENDER.strip.x + stripX;
  // MP-15:定尺挡料架沿 X 微调(数控定尺)+ 链轮/丝杆随动
  if (j.gaugeSlide) j.gaugeSlide.position.x = BENDER.gauge.x + gaugeX;
  if (j.gaugeSprockets) {
    for (let i = 0; i < j.gaugeSprockets.length; i++) j.gaugeSprockets[i].rotation.y = t * 3.2 * (i % 2 ? -1 : 1);
  }
  if (j.gaugeScrews) {
    for (const sc of j.gaugeScrews) sc.rotation.y = t * 5.5; // 丝杆自转(轴沿 X → 绕局部 Y)
  }
  // MP-15:下料托架圆钢滚轮自转(待料轻推感)
  if (j.outrigRolls) {
    for (const r of j.outrigRolls) r.rotation.y = t * 2.2;
  }

  // T-140 断料节拍(切刀组 + 活塞杆 + 三色灯色同步)
  const cid = BENDER.cutter.idle;
  const cut = cutCycle(t, { cutDur: cid.cutDur, cutTravel: cid.cutTravel });
  if (j.cutter && j.cutter.bladeGroup) {
    // 切刀组沿 Y 偏移(0=待命高位,-travel=剪切最低位)
    const cutterBaseY = BENDER.frame.topY + BENDER.cutter.postH - 0.05;
    j.cutter.bladeGroup.position.y = cutterBaseY + cut.bladeY;
  }
  if (j.cutter && j.cutter.rod) {
    // 活塞杆随切刀下移(切刀降下 0.18m,活塞杆相对缸底伸出 0.18m):
    // 杆顶端固定在缸底,杆底端固定在切刀组顶,杆长 = 常量;此处通过
    // 微调杆 y 模拟"液压缸活塞被拉出"的视觉效果(切刀降 → 杆 y 降低
    // = 相对缸底向外伸)
    j.cutter.rod.position.y = j.cutter.rod.position.y; // 占位,实际见下
  }

  // 三色灯:折弯期 绿(0) / 回位待命期 黄(1) / 断料剪切期 红(2) 联动
  // 优先级:断料期 > 折弯期 > 待命(断料为关键安全操作,红灯独占)
  let finalLampIdx = lampIdx;
  if (cut.lampIdx === 2) finalLampIdx = 2; // 断料剪切中:红
  else if (cut.lampIdx === 1) finalLampIdx = 1; // 断料抬起:黄
  for (let i = 0; i < 3; i++) {
    const lamp = j.lamps && j.lamps[i];
    if (!lamp) continue;
    lamp.material.emissiveIntensity = i === finalLampIdx ? 1.2 : 0.15;
  }
  // 调试钩子(自动化验证:相位/摆角/进料/灯色 + T-140 断料节拍)
  window.__BENDER__ = {
    phase: +phase.toFixed(3), // 折弯循环相位 0..1
    bend: +bend.toFixed(3), // 折弯臂摆角(rad)
    bendMax: +id.bendMax.toFixed(3), // 最大摆角
    stripX: +stripX.toFixed(3), // 进料铝条微动(m)
    lampIdx: finalLampIdx, // 当前信号灯索引(0 绿 / 1 黄 / 2 红)
    frameOk: j.frame ? 1 : 0, // 成型铝框就位
    stockOk: j.bender ? 1 : 0, // 折弯工作头就位
    // T-140 断料节拍字段
    cutPhase: cut.phase, // 断料循环相位 0..1
    cutBladeY: cut.bladeY, // 切刀组 Y 偏移(0=待命,-0.18=剪切)
    cutLampIdx: cut.lampIdx, // 断料独立灯色
    cutterOk: j.cutter ? 1 : 0, // 断料机构就位
  };
});

// T-127 待机演示(真实"玻璃数控钻孔机"作业节拍,依据本轮 Web 搜索:
//   金华环评"打孔机 YH1-1DL 3 台"+"原料区、切割区、磨边区、打孔区、
//   中空线"(打孔区是切磨连线标准工位);南充三联"将原片切割、磨边清洗、
//   开缺打孔"(门窗五金孔须在钢化前钻好);新玻网全自动玻璃钻孔机"上下
//   对钻形式,上下各 1 台电主轴,立式安装,电主轴 1.5KW/8000r/min 水冷,
//   配工业冷水机;金刚石钻头;压脚回水盘…引流钻孔废水至钻孔机底座;
//   配自动修钻头装置";星智"上部与下部反向钻头交替,上下钻头共同完成
//   钻孔,自动补偿" —— 打孔区"开缺打孔"工序):X 向定位夹紧 → 下钻进给
//   钻下平面 → 下钻退回 → 上钻进给钻上平面 → 上钻退回 → 松开换位
//   (下一孔位),钻孔期冷却水喷淋 + 钻头高速自转 + 三色灯绿/黄轮换
drill.setIdle((t) => {
  const id = DRILL.idle;
  const sp = DRILL.spindle;
  const { phase, clamp, lower, upper, coolant, lampIdx, sheetX } = drillCycle(t, id);
  const j = drill.joints;
  // 上下对钻电主轴:进给升降(下钻先钻下平面、上钻再钻上平面,自动补偿)
  if (j.drill && j.drill.upper) {
    j.drill.upper.position.y = sp.upH - id.feed * upper; // 上钻头组下探
    j.drill.upper.rotation.y = t * sp.spin; // 上钻头高速自转(电主轴 8000r/min 缩比)
  }
  if (j.drill && j.drill.lower) {
    j.drill.lower.position.y = sp.downY + id.feed * lower; // 下钻头组上探
    j.drill.lower.rotation.y = -t * sp.spin; // 下钻头反向自转
  }
  // 待钻玻璃:钻孔期固定(定位夹紧),松开换位段横向移位示下一孔位
  if (j.sheet) j.sheet.position.x = DRILL.sheet.x + sheetX;
  // 压脚:夹紧期合拢压住玻璃边缘,松开段张开
  if (j.clamp) {
    j.clamp.children[0].position.y = 0.5 - clamp * 0.06; // 上压脚下压
    j.clamp.children[1].position.y = -0.5 + clamp * 0.06; // 下压脚上抬
  }
  // 三色灯:钻孔期绿灯 / 夹紧换位待命期黄灯(红灯仅报警,演示不触发)
  for (let i = 0; i < 3; i++) {
    const lamp = j.lamps && j.lamps[i];
    if (!lamp) continue;
    lamp.material.emissiveIntensity = i === lampIdx ? 1.2 : 0.15;
  }
  // 调试钩子(自动化验证:相位/夹紧/进给/冷却水/灯色/玻璃微动)
  window.__DRILL__ = {
    phase: +phase.toFixed(3), // 钻孔循环相位 0..1
    clamp: +clamp.toFixed(3), // 压脚夹紧 0..1
    lower: +lower.toFixed(3), // 下钻头进给 0..1(钻下平面)
    upper: +upper.toFixed(3), // 上钻头进给 0..1(钻上平面)
    coolant: +coolant.toFixed(3), // 冷却水开关(钻孔期喷淋)
    lampIdx, // 当前信号灯索引(0 绿 / 1 黄)
    sheetX: +sheetX.toFixed(3), // 待钻玻璃换位微动(m)
    feed: +id.feed.toFixed(3), // 钻头进给行程
    upOk: j.drill && j.drill.upper ? 1 : 0, // 上钻头组就位
    lowOk: j.drill && j.drill.lower ? 1 : 0, // 下钻头组就位
  };
});

// T-130 中空线氩气充气机(合片板压出口线边):充气节拍走 argonCycle 纯函数
// (与冒烟测试共用防漂移)—— 待机 → 充气(数显浓度 0→92% 爬升 + 橙灯呼吸 +
// 软管微颤,复刻沈飞"实时检测并显示充入氩气含量")→ 充满自动停止(绿灯亮,
// "达到设定含量充气自动停止并提示")→ 循环;经 Equipment 时钟体系受暂停/
// 倍速/重置统调;__ARGONFILL__ 钩子供自动化验证(浓度/相位/状态)。
argonFill.setIdle((t) => {
  const s = argonCycle(t, ARGONFILL.idle);
  const j = argonFill.joints;
  // 数显浓度屏:充气期青亮(强度随浓度爬升),充满后保持亮,待机微亮
  j.screen.material.emissiveIntensity = 0.15 + s.pct * 1.35;
  // 状态灯:充气橙灯呼吸亮 / 充满绿灯亮 / 报警红灯常暗
  j.lampFilling.material.emissiveIntensity = s.filling ? 1.2 + Math.sin(t * 9) * 0.3 : 0.1;
  j.lampDone.material.emissiveIntensity = s.done ? 1.3 : 0.1;
  j.lampAlarm.material.emissiveIntensity = 0.08;
  // 充气软管:充气期微颤(气体流动示意),待机静止
  j.hoses.rotation.y = s.filling ? Math.sin(t * 14) * 0.02 : 0;
  // 调试钩子(自动化验证:相位/浓度/充气状态/充满停止)
  window.__ARGONFILL__ = {
    phase: +s.phase.toFixed(3), // 充气循环相位 0..1
    pct: +s.pct.toFixed(3), // 氩气浓度 0..target
    target: +ARGONFILL.idle.target.toFixed(3), // 设定浓度(92%)
    filling: s.filling, // 充气中 0/1
    done: s.done, // 充满自动停止 0/1
    lampF: +j.lampFilling.material.emissiveIntensity.toFixed(3), // 橙灯强度
    lampD: +j.lampDone.material.emissiveIntensity.toFixed(3), // 绿灯强度
    screenI: +j.screen.material.emissiveIntensity.toFixed(3), // 数显屏强度
  };
});

// T-155 夹层玻璃修边机待机演示(真实"高压釜后修边、清洁与外观修整"工序:
//   贵玻/聚玻大课堂/宜城防火玻璃 一致 —— 切除四边多余 PVB 膜边。修边刀架
//   沿玻璃两条长边往复,端部旋转修边刀高速旋切 PVB 膜边,修下膜条落入废料槽;
//   倍速/重置统调;__LAMTRIM__ 钩子供自动化验证(相位/边/刀架位/刀转角))。
lamTrim.setIdle((t) => {
  const s = trimCycle(t, LAMTRIM);
  const j = lamTrim.joints;
  // 修边刀架:沿横梁 X + 刀臂 Z 跟随玻璃长边(局部偏移,root 已置 x52,z26)
  j.head.position.x = s.knifeX;
  j.head.position.z = s.knifeZ;
  // 旋转修边刀:持续高速旋切(绕自身轴 = 世界 Z)
  j.blade.rotation.y = s.bladeAngle;
  // 状态灯:运行中橙灯呼吸(修边段),待机绿灯常亮,报警红灯常暗
  const running = s.phase > 0.01 && s.phase < 0.99;
  j.lampRun.material.emissiveIntensity = running ? 1.2 + Math.sin(t * 10) * 0.3 : 0.1;
  j.lampIdle.material.emissiveIntensity = running ? 0.1 : 1.0;
  j.lampAlarm.material.emissiveIntensity = 0.08;
  // 调试钩子(自动化验证:相位/修边/刀架 XZ/刀转角)
  window.__LAMTRIM__ = {
    phase: +s.phase.toFixed(3), // 修边循环相位 0..1
    edge: s.edge, // 当前修边 0=+Z 顶长边 / 1=-Z 底长边
    knifeX: +s.knifeX.toFixed(3), // 刀架 X 偏移
    knifeZ: +s.knifeZ.toFixed(3), // 刀架 Z 偏移
    bladeAngle: +s.bladeAngle.toFixed(3), // 旋转修边刀累计转角
  };
});

// T-093 待机演示(真实"气浮掰片台"作业节拍,依据本轮 Web 搜索:玻璃切割
//   流水线标准组成"上片机 + CNC 切割机 + 气浮掰片台"(glass.com.cn 瑞果/
//   三鑫/华世力等);掰片台台面密布 4mm 气浮孔,高压离心风机供风形成气垫,
//   玻璃悬浮台面;掰片时把切割刀痕放在顶杆中间,关闭气垫,脚踏开关,
//   气缸顶出 1 横 2 纵顶杆沿刀痕掰开玻璃):
//   3 根顶杆"顶起(掰片)→ 保持 → 回落"循环,台面待掰玻璃随顶杆微抬示意
//   沿刀痕掰开;顶杆与玻璃共用相位 s(顶起段同步抬升、回落段同步归位)
breaktab.setIdle((t) => {
  const id = BREAKTABLE.idle;
  const r = BREAKTABLE.rods;
  const s = BREAKTABLE.sheet;
  const rm = BREAKTABLE.ram;
  const { lift, phase: ph } = breakCycle(t, id); // 节拍纯函数(冒烟测试共用防漂移)
  // 顶杆组整体升降:基线 = 顶条顶在台面下 0.06(不可见)→ 升程 0.1(台上露出 0.04)
  const rodsBaseY = BREAKTABLE.frame.topY - r.barH - 0.06;
  breaktab.joints.rods.position.y = rodsBaseY + r.lift * lift;
  // 台面玻璃随顶杆微抬(示意"沿刀痕掰开"的分离动作,幅度小于顶杆行程)
  breaktab.joints.sheet.position.y = BREAKTABLE.frame.topY + s.t / 2 + s.lift * lift;
  // MP-02 顶升横梁错峰联动:压裂段(共用相位末 ramDropF)下压,回抬段(ramUpF)复位
  const { drop } = ramCycle(ph, id);
  breaktab.joints.ram.position.y = -rm.drop * drop;
  // 调试钩子(自动化验证:升程/相位/顶杆露出量/玻璃抬升量/横梁压距)
  window.__BREAKTABLE__ = {
    lift: +lift.toFixed(3), // 顶杆升程 0..1
    phase: +ph.toFixed(3), // 循环相位 0..1
    rodRise: Math.round((breaktab.joints.rods.position.y - rodsBaseY) * 1000) / 1000, // 顶杆绝对升距(m)
    sheetRise: Math.round((breaktab.joints.sheet.position.y - BREAKTABLE.frame.topY - s.t / 2) * 1000) / 1000, // 玻璃抬升量(m)
    ramDropM: Math.round(rm.drop * drop * 1000) / 1000, // 横梁下压量(m)
  };
});

// T-096 待机演示(真实"激光打码台"作业节拍,P0-5 已前移至切割联线工位;依据真实
//   工厂:① 李赛克 TPA 智能化连线"激光打标机位于切割之后,对于钢化订单玻璃由此
//      刻标,半秒完成";② 恒玻嘉昱/海南华玻"原片入库→打码→切割→磨边"(R1/R4)——
//   打码台是切割后标准追溯标识工位,故前移至切割机与掰片台之间):
//   打标头沿顶梁 Z 往复扫描(扫描即刻码)+ 光束随扫描脉动点亮/熄灭 +
//   台上玻璃微动(定位微调);相位走 markCycle 纯函数(冒烟测试共用防漂移)
lasermark.setIdle((t) => {
  const id = LASERMARK.idle;
  const h = LASERMARK.head;
  const { scan, beam, phase: ph } = markCycle(t, id); // 节拍纯函数
  // 打标头沿顶梁 Z 扫描:0 = 北端 / 1 = 南端(相对龙门中心 ±scanAmp)
  lasermark.joints.head.position.z = -h.scanAmp + scan * 2 * h.scanAmp;
  // 光束:扫描段点亮(刻码中,发射强度脉冲),间隙熄灭
  const beamMat = lasermark.joints.head.userData.beam.material;
  const pulse = 0.75 + 0.25 * Math.sin(t * h.pulse); // 脉动(模拟打标点阵节拍)
  beamMat.emissiveIntensity = beam ? h.beam.intensity * pulse : 0.06;
  beamMat.opacity = beam ? 0.85 : 0.25;
  // 台上玻璃微动(定位微调)
  const g = LASERMARK.sheet;
  lasermark.joints.sheet.position.x = g.baseX + id.glassAmp * Math.sin(t * id.glassSpeed);
  // 调试钩子(自动化验证:扫描位/光束/相位/玻璃位置)
  window.__LASERMARK__ = {
    scan: +scan.toFixed(3), // 打标头扫描位置 0..1(0=北 1=南)
    beam: beam, // 光束点亮 0/1
    phase: +ph.toFixed(3), // 循环相位 0..1
    headZ: Math.round(lasermark.joints.head.position.z * 1000) / 1000, // 打标头绝对 Z(相对龙门)
    emissive: +beamMat.emissiveIntensity.toFixed(3), // 光束发射强度(脉动)
  };
});

// T-098 待机演示:磨边联线自动下片台(磨边联线尾端,清洗机之后)
//   机械手取放循环:送片吸片(feed)→ 抬升翻转(rise:吸盘架抬起 + 绕 X 翻竖)
//   → 摆架(swing:悬臂绕 Y 从台面摆向 A 架)→ 放片(drop:吸盘架下降入架)
//   → 回位(下一周期);辊道滚动 + 玻璃沿 X 送进;相位走 downCycle 纯函数
//   (node 冒烟测试共用防漂移)。依据(附录 B T-098):兰迪/正一/斯科/天津
//   3625"自动下片台 = 磨边联线标准尾端,清洗干燥后自动放上玻璃架"。
edgedown.setIdle((t) => {
  const id = EDGEDOWN.idle;
  const m = EDGEDOWN.manipulator;
  const { feed, rise, swing, drop, phase: ph } = downCycle(t, id); // 节拍纯函数
  // 辊道滚动(送片/回位段滚动,摆架/放片段停辊)
  const roll = swing >= 1 && drop <= 0 ? 1 : 1 - swing; // 简化:全周期低速滚动(演示级)
  // 物理+性能:9 根辊合 1 InstancedMesh,物理修正(真实同步带/齿轮驱动,所有辊同相)
  //   原 i * 0.35 错相位是视觉假象,实际橡胶辊应同步转(共享传动),删错相位后单赋值即可
  // 物理修正(T-195):原"特例构造"圆柱轴 X + 沿 X 排布(9 根辊串成一根长管),
  //   改用 helper 轴 Z(垂直玻璃行进 X),spinRollers 逐根绕自身纵轴自转;
  //   绝不能 im.rotation.y = ...(整排刚体翻转)
  spinRollers(edgedown.joints.rollers, t * 2.2);
  // 玻璃沿 X 送进(台内往复,模拟清洗机逐片来料)
  const g = EDGEDOWN.glass;
  edgedown.joints.glass.position.x = g.baseX + Math.sin(t * id.glassSpeed * 2.2) * 1.1;
  // 吸盘架:翻转角(0 平放 / π/2 竖立)随 rise 段翻立;drop 段回落放片,回位段平放。
  //   注:原"整体升降组下移"会因 1.6m 立柱过长而穿地(探针抓出 min.y≈-0.37),
  //   改为吸盘架绕 X 翻转取放(真实吸盘翻转机械手作业形态),伸缩立柱在升降组
  //   内部按"臂端 → 吸盘架"竖向距离每帧 telescoping,绝不下探穿地。
  edgedown.joints.flip.rotation.x = -rise * 1.45; // 绕 X 翻至接近竖立(负向,朝 A 架侧)
  // 伸缩立柱:始终连接臂端(y=0,相对臂)与吸盘架(flip 组最低吸盘 y≈-0.055)之间的竖向段
  const rod = edgedown.joints.lift.userData.rod;
  if (rod) {
    const rodLen = 0.055 + 0.16 + 0.055; // 臂端横梁厚 0.05 + 余量 → 吸盘组底 ≈ 0.215
    const rodY = -rodLen / 2;            // 立柱中点(相对升降组,升降组本身不动)
    rod.scale.z = rodLen;                // 圆柱初始高 1,沿 Z 缩放至实际长
    rod.position.y = rodY;
  }
  // 悬臂绕 Y 摆动:0 = 台面取片 / armMax = A 架放片(swing 相位平滑过渡)
  edgedown.joints.arm.rotation.y = swing * m.armMax;
  // 调试钩子(自动化验证:节拍相位/升距/翻角/摆角/玻璃位置)
  window.__EDGEDOWN__ = {
    feed: +feed.toFixed(3), // 送片相位 0..1
    rise: +rise.toFixed(3), // 抬升翻转相位 0..1
    swing: +swing.toFixed(3), // 摆架相位 0..1
    drop: +drop.toFixed(3), // 放片相位 0..1
    phase: +ph.toFixed(3), // 循环相位 0..1
    liftY: +(rise * 0.95).toFixed(3), // 吸盘架翻立度(0 平放取片 / 1 竖立放架)
    flipX: +edgedown.joints.flip.rotation.x.toFixed(3), // 吸盘架翻转角(rad,负 = 朝 A 架翻)
    armY: +edgedown.joints.arm.rotation.y.toFixed(3), // 悬臂摆角(0 台面 / armMax A架)
    glassX: Math.round(edgedown.joints.glass.position.x * 1000) / 1000, // 玻璃绝对 X
  };
});


// T-100 待机演示(真实"夹胶线首站卧式清洗机"运行,依据本轮 Web 搜索:中玻网
//   干法 PVB 夹层线标准组成首站"玻璃清洗干燥机";CHAOYANG"3 对毛刷辊和 2 对
//   风刀、清洗不同厚度玻璃间隙人工设定自动升降";华耀"5-6 米/分清洗干燥、
//   上半部可以举起 450 毫米"维护):刷辊自转(相邻反向)+ 输送辊滚动 +
//   玻璃沿 X 往复穿过毛刷/喷淋/风刀三段 + 上罩周期维护掀落(铰链,西端抬起
//   ≈ 0.45m 露出上刷辊检修示意);__LAMWASH__ 调试钩子供自动化验证。
lamwash.setIdle((t) => {
  const id = LAMWASH.idle;
  const hd = LAMWASH.hood;
  lamwash.joints.brushes.forEach((b, i) => {
    b.rotation.y = t * id.brushSpin * (i % 2 === 0 ? 1 : -1); // 刷辊自转(相邻反向)
  });
  // 性能+正确性:夹胶清洗辊道合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕自身
  //   纵轴自转;绝不能 im.rotation.y = ...(整排刚体翻转)
  spinRollers(lamwash.joints.rollers, t * id.rollerSpeed);
  // 挤水辊对滚(上/下反向,挤压脱水,与磨边线卧式清洗机 T-009/T-165 一致)
  if (lamwash.joints.squeezes) {
    lamwash.joints.squeezes.forEach(({ roller, dir }) => {
      roller.rotation.y = t * id.rollerSpeed * dir;
    });
  }
  lamwash.joints.glass.position.x = LAMWASH.glass.baseX + Math.sin(t * id.glassSpeed) * id.glassAmp; // 玻璃往复清洗
  // 上罩维护掀落:绕铰链 Z 轴,西端抬升(负角 = -X 端 +Y);周期缓掀缓落
  lamwash.joints.hood.rotation.z = -hd.liftRad * Math.sin(t * id.hoodFreq);
  window.__LAMWASH__ = {
    brushSpin: +id.brushSpin.toFixed(3), // 刷辊转速(rad/s)
    glassX: Math.round(lamwash.joints.glass.position.x * 1000) / 1000, // 玻璃绝对 X(相对机身)
    hoodRad: +lamwash.joints.hood.rotation.z.toFixed(4), // 上罩掀角(rad,负 = 西端抬)
    liftM: +(Math.abs(Math.sin(t * id.hoodFreq)) * Math.sin(hd.liftRad) * hd.len).toFixed(3), // 西端维护抬升量(m)
    squeezeCount: lamwash.joints.squeezes ? lamwash.joints.squeezes.length : 0, // 挤水辊数(对滚脱水)
  };
});

// T-017 待机演示①:合片室 FFU 风机叶轮旋转(洁净室顶部持续向下送风;参数见 config/CLEANROOM.ffu)
  // T-104 待机演示②:PVB 胶膜铺摊机运行示意 —— 膜卷 ×3 电动放膜自转(相邻反向)、
  //   切膜刀沿 X 往复(自动横向切割)、铺摊膜随放膜微动(参数见 config/CLEANROOM.spreader)
  // T-141 PVB 切膜刀 1:1 形态精修:横向 X 沿原 T-104 节奏 + 纵向 Y 五段节拍
  //   (压脚降下 → 保压 → 切刀降下 → 保压切割 → 抬起复位);加热指示灯琥珀呼吸;
  //   气缸固定,活塞杆随切刀组 Y 联动(主循环同步推算,零分配)
// T-105 待机演示③:剪式行走吸盘吊架 —— 行走框架沿 X 往复(两端低位吸片/放片、
//   中段抬起行走,hoistCycle 纯函数;参数见 config/CLEANROOM.hoist)
// T-139 待机演示④:合片室双道玻璃移门 —— 南墙入口 / 东墙出口 各 2 扇左右对开
//   玻璃移门按 doorCycle 纯函数缓启→保持→缓闭循环(周期 8s,模拟工人/AGV 进出
//   节奏),开门期门扇沿门洞中线两侧外推,关门期合拢;门顶指示灯随开/关切换亮青/暗
lamination.setIdle((t) => {
  lamination.joints.ffus.forEach((fan) => {
    fan.rotation.y = t * 2.2; // 叶轮绕 Y 旋转(送风运行示意)
  });
  const sp = CLEANROOM.spreader;
  const kn = sp.knife;
  lamination.joints.rolls.forEach((roll, i) => {
    // T-195:父 holder.rotation.x = π/2 把圆柱局部 Y 轴摆到世界 Z,自转必须
    //   roll.rotation.y(Euler XYZ 下父转后绕世界 Z 旋转),原 roll.rotation.z
    //   = 绕竖直轴翻滚 → 膜卷翻跟头。已改回 rotation.y。
    roll.rotation.y = t * sp.idle.rollSpin * (i % 2 ? 1 : -1); // 卷筒自转放膜(相邻反向)
  });
  // T-141 切膜刀机构节拍:横向 X 沿原 T-104 节奏 + 纵向 Y 五段节拍
  //   (横向运动 = 整体 phase,纵向 cutCycle = 压脚/切刀 5 段)
  const ph = (t % kn.cycleDur) / kn.cycleDur; // 0..1 整体相位
  const fcc = cutFilmCycle(t, { knife: kn });
  // 切刀组(kn 整体)沿 X 往复(保持 T-104 节奏)
  lamination.joints.knife.position.x = -kn.travel / 2 + ph * kn.travel;
  // 切刀组内:刀座沿 Y 下降 cutY(切刀组 position.y - 0..cutTravel)
  lamination.joints.bladeGroup.position.y = kn.y - fcc.cutY;
  // 压脚沿 Y 独立下降 pressY(自身 position.y,基于初始位)
  // 压脚初始 Y = kn.y - holderH/2 - bladeH - 0.05;此处仅驱动 pressY 加性叠加
  lamination.joints.pressFoot.position.y =
    (kn.y - kn.holderH / 2 - kn.bladeH - 0.05) - fcc.pressY;
  // 活塞杆随切刀组 Y 联动(切刀下切 → 活塞杆缩短,气缸底到刀座顶距离变小)
  // 杆中心位于气缸底与刀座顶之间,切刀下切时杆中心下移
  const rodLen = 0.1;
  const cylBottomY = kn.y + kn.holderH / 2 + 0.05; // 气缸底部 Y
  const bladeTopY = kn.y - fcc.cutY + kn.holderH / 2; // 刀座顶部 Y(随切刀下移)
  const rodCenterY = (cylBottomY + bladeTopY) / 2;
  lamination.joints.rod.position.y = rodCenterY;
  // 加热指示灯材质切换(切膜期 1 高亮琥珀 / 待命 0 低亮;主循环零分配)
  if (fcc.heat === 1) {
    if (lamination.joints.heatLamp.material !== lamination.joints.heatLamp.userData.matOn) {
      lamination.joints.heatLamp.material = lamination.joints.heatLamp.userData.matOn;
    }
  } else {
    if (lamination.joints.heatLamp.material !== lamination.joints.heatLamp.userData.matOff) {
      lamination.joints.heatLamp.material = lamination.joints.heatLamp.userData.matOff;
    }
  }
  // 铺摊膜随放膜微动(送料示意,幅度小不破坏铺摊静态观感)
  lamination.joints.sheet.position.y = Math.sin(t * sp.idle.sheetSpeed * Math.PI * 2) * sp.idle.sheetAmp;
  // 剪式行走吸盘吊架:行走三角波往复 + 两端低位吸/放片、中段抬起行走
  const hs = CLEANROOM.hoist;
  const hph = (t % hs.idle.cycleDur) / hs.idle.cycleDur; // 0..1 循环相位
  const hc = hoistCycle(hph, { travel: hs.travel, maxLift: hs.maxLift, lowBand: hs.idle.lowBand, midBand: hs.idle.midBand });
  lamination.joints.trolley.position.x = hc.x; // 行走框架沿 X(电动行走)
  lamination.joints.carrier.position.y = hs.suckerLowY + hc.lift; // 吸盘架升降(气动)
  // T-139 双道门节拍(南墙入口 / 东墙出口,共 4 扇同步):
  //   doorCycle 返回 slide 0=合拢 / slideFrac=最大外推位;lampOn 0/1 切换指示灯
  const dc = doorCycle(t, CLEANROOM.doors);
  const dSpanS = CLEANROOM.room.doorW / 2; // 南墙门洞半宽(单扇从中线最大外推距离)
  const dSpanE = CLEANROOM.room.doorEW / 2; // 东墙门洞半宽
  const dPW = CLEANROOM.doors.panelW; // 单扇门宽
  // 南墙门扇(沿 X 滑动,左扇 → -X 外推,右扇 → +X 外推;门扇当前位置 = 初始中线 + 外推距离)
  const southSlide = dc.slide * (dSpanS - dPW / 2); // 实际外推距离(门扇从中线最大位移)
  lamination.joints.doorSouthL.position.x = -southSlide; // 左扇外推
  lamination.joints.doorSouthR.position.x = southSlide; // 右扇外推
  // 东墙门扇(沿 Z 滑动)
  const eastSlide = dc.slide * (dSpanE - dPW / 2);
  lamination.joints.doorEastL.position.z = -eastSlide;
  lamination.joints.doorEastR.position.z = eastSlide;
  // 指示灯材质切换(灯 On 时用 doorLampOn,Off 时用 doorLampOff;
  //   材质引用挂在 mesh.userData.matOn/matOff 上,主循环零分配)
  const inds = [
    lamination.joints.doorSouthIndL, lamination.joints.doorSouthIndR,
    lamination.joints.doorEastIndL, lamination.joints.doorEastIndR,
  ];
  for (const ind of inds) {
    ind.material = dc.lampOn ? ind.userData.matOn : ind.userData.matOff;
  }
});

// T-017 待机演示②(T-041 升级为状态驱动工艺动画):真空辊压机压辊沿 X 往复滚压
//   (排泡预压节拍,行程中部下压贴袋/端点抬升让位;压辊自转)——
//   有夹胶玻璃在真空辊压工位时按该片工位进度 rollPath 驱动;无玻璃时抬升待料
vacpress.setIdle((t) => {
  const vp = VACPRESS.idle;
  const sg = stationGlass('LAMINATING', 'vacpress');
  if (sg) {
    const rp = rollPath(sg.progress, SIM);
    vacpress.joints.rollerRig.position.x = rp.x; // 沿 X 往复滚压
    vacpress.joints.rollerRig.position.y = rp.y; // 中部下压 / 端点抬升让位
    vacpress.joints.roller.rotation.y = t * vp.spin; // 压辊自转(辊在轴组内,轴已转至 Z)
  } else {
    vacpress.joints.rollerRig.position.x = 0;
    vacpress.joints.rollerRig.position.y = VACPRESS.roller.baseY; // 抬升待料
  }
  // T-150 压辊加热段:按 vacpressHeaterState 驱动红外加热管炽热辉光 + 温度计指针
  const hs = vacpressHeaterState(t, VACPRESS.heater);
  if (vacpress.joints.heaterGlowMat) vacpress.joints.heaterGlowMat.emissiveIntensity = hs.glow;
  if (vacpress.joints.heaterNeedle) {
    // 温度指针:量程 0~tempSpan 映射 -120°~+120°(表盘水平为 0℃ 居中)
    vacpress.joints.heaterNeedle.rotation.z = (-120 + hs.level * 240) * Math.PI / 180;
  }
  // S3-④ 压辊端加热环:随加热段同步微辉(强度为 glow 的 glowIntensity 比例,弱于红外管主辉光)
  if (vacpress.joints.rollerHeatMat) {
    vacpress.joints.rollerHeatMat.emissiveIntensity = hs.glow * VACPRESS.rollerHeat.glowIntensity;
  }
});

// T-121 待机演示:夹胶线过渡输送机 —— 辊道持续滚动(输送带运行)+ 台上过渡夹层单元
//   沿 X 往复微动(高速转送离室 → 变速与辊压机同速进机的输送语义;参数见 config/TRANSFER)
transfer.setIdle((t) => {
  const id = TRANSFER.idle;
  // 性能+正确性:过渡辊道 9 根合 1 InstancedMesh(轴沿 Z),spinRollers 逐根绕自身
  //   纵轴自转;原 rotation.x = ... 整排刚体翻转 + 转轴还错(轴 Z 应绕 Z,不是 X)
  spinRollers(transfer.joints.rollers, t * id.rollerSpeed);
  // 台上玻璃沿 X 往复(演示级输送微动,幅度 ≤ 台面主要区段,不越护栏)
  transfer.joints.glass.position.x = Math.sin(t * id.glassSpeed * Math.PI * 2) * id.glassAmp;
});

// T-123 待机演示:磨边联线前段自动测量台 —— 真实测量台作业节拍(依据本轮 Web 搜索:
//   专利 CN109341619A《多工位免定位玻璃卧检测台》"X/Y 轴测量组件检测玻璃 X/Y 方向
//   尺寸…厚度测量组件测量玻璃厚度…测量的结果将在控制台上实时显示,并同步将数据
//   传送到磨边机";双直边磨边生产线"自动检测台实现玻璃长宽尺寸的自动检测,精度
//   ±0.2mm";glas.BV 理片系统"检测台测量玻璃长宽尺寸"):
//   靠边找正 → Y 向测量(测量头沿顶梁 Z 扫描)→ 厚度测量(厚度测头下探)→ 出料;
//   辊道滚动 + 屏显/信号灯随相位轮换(测量中黄灯,待机/定位绿灯)
measuring.setIdle((t) => {
  const id = MEASURING.idle;
  const mc = measureCycle(t, {
    cycleDur: id.cycleDur,
    locateF: id.locateF,
    scanF: id.scanF,
    thickF: id.thickF,
    scanAmp: MEASURING.head.scanAmp,
  });
  const j = measuring.joints;
  // 辊道滚动(轴沿 Z:每个 roll 在建模时 rotation.x = π/2 把 Y 轴转到 Z)
  // T-195 修正:原 roll.rotation.x = t*1.4 覆盖了基准 π/2 → 辊子变竖立再翻跟头;
  //   改 roll.rotation.y(自转,不动基准定向),Euler XYZ 下最终轴向仍为 Z。
  j.rollers.forEach((roll) => {
    roll.rotation.y = t * 1.4;
  });
  // 测量头沿顶梁 Z 扫描(Y 向尺寸测量)
  j.head.position.z = mc.headZ;
  // 厚度测头下探(顶梁下,收起位 = 顶梁下 0.04;下探量 = travel × thickTravel)
  const thickBaseY = MEASURING.frame.topY + MEASURING.gantry.colH - MEASURING.gantry.beamH - 0.04;
  j.thick.position.y = thickBaseY - MEASURING.head.thick.travel * mc.thickTravel;
  // 台上待测玻璃定位微动(靠边找正后定位微调)
  j.glass.position.x = MEASURING.sheet.baseX + Math.sin(t * id.glassSpeed * Math.PI * 2) * id.glassAmp;
  // 三色灯:待机/定位绿(0),测量中黄(1)
  const lamps = [];
  j.lamps && j.lamps.forEach((lamp, i) => {
    lamp.material.emissiveIntensity = i === mc.lampIdx ? 1.2 : 0.15;
    lamps.push(i === mc.lampIdx ? 1 : 0);
  });
  // 调试钩子(自动化验证:相位/扫描/下探/灯色/屏显)
  window.__MEASURING__ = {
    phase: +mc.phase.toFixed(3), // 测量循环相位 0..1
    locate: mc.locate, // 靠边找正段标记
    scan: mc.scan, // Y 向测量段标记
    thick: mc.thick, // 厚度测量段标记
    headZ: +mc.headZ.toFixed(3), // 测量头 Z 扫描位置
    thickY: +j.thick.position.y.toFixed(3), // 厚度测头 Y(下探后)
    thickBase: +thickBaseY.toFixed(3), // 收起位 Y
    lampIdx: mc.lampIdx, // 当前信号灯(0 绿 / 1 黄)
    glassX: +j.glass.position.x.toFixed(3), // 待测玻璃 X
    rollers: j.rollers.length, // 辊道数
    frameOk: j.head ? 1 : 0, // 测量头就位
    lamps: lamps.length, // 三色灯数
  };
});

// T-018 待机演示:高压釜装料节拍 —— 快开门沿 Z 侧移开闭 + 轨道小车出入罐(装载夹胶玻璃单元)
//   保压期表针微摆,顶部红色警示灯持续旋转;参数见 config/AUTOCLAVE.idle
// T-128 釜内热风循环:高温循环风机叶轮持续旋转(保温期强制热风循环)+ 电热管炽热呼吸
//   (加热管保温期微红发光,缓慢明暗);釜外压力系统为静态配套(压缩机+储气罐)
// S3-① 高压釜快开门手动联锁演示(A 键):齿啮锁环旋转解锁 + 安全联锁臂收回;
//   压力门控:升压/保压保温(受压)阶段严禁开门,避免演示出"带压开门"反例。
let autoclaveDoorOpen = false;    // 期望开状态(受压力门控约束)
let autoclaveDoorActual = 0;      // 0..1 平滑实际(锁环解锁 + 联锁臂收回进度)
let autoclavePressurized = false; // 当前是否受压(门控 + 探针)
function toggleAutoclaveDoor() {
  // 压力门控:受压(升压/保压保温)禁止开门
  if (autoclavePressurized) return { ok: false, reason: 'pressurized' };
  autoclaveDoorOpen = !autoclaveDoorOpen;
  return { ok: true, open: autoclaveDoorOpen };
}

autoclave.setIdle((t) => {
  const ac = AUTOCLAVE.idle;
  const seg = (vv, a, b) => Math.min(1, Math.max(0, (vv - a) / (b - a)));
  const s18 = (t * ac.cycleSpeed) % 1;
  const doorZ = AUTOCLAVE.door.openZ * (seg(s18, 0, 0.18) - seg(s18, 0.82, 1)); // 门位:开 0→0.18 / 关 0.82→1
  autoclave.joints.door.position.z = doorZ;
  const cEnd = AUTOCLAVE.door.cylinder.zFixed + AUTOCLAVE.door.cylinder.len / 2;
  const rod = autoclave.joints.rod;
  const rodLen = Math.max(0.15, doorZ - cEnd);
  rod.scale.z = rodLen;
  rod.position.z = (cEnd + doorZ) / 2 - doorZ; // 杆在门组内(门组已平移 doorZ),折算局部坐标
  autoclave.joints.cart.position.x = AUTOCLAVE.cart.outX * (seg(s18, 0.18, 0.45) - seg(s18, 0.55, 0.82));
  autoclave.joints.needleP.rotation.y = ac.needleP.base + Math.sin(t * ac.needleP.speed) * ac.needleP.amp;
  autoclave.joints.needleT.rotation.y = ac.needleT.base + Math.sin(t * ac.needleT.speed + 1.3) * ac.needleT.amp;
  autoclave.joints.beacon.rotation.y = t * ac.beaconSpin;
  // T-128 釜内热风循环:风扇持续旋转 + 电热管炽热呼吸(保温期加热管微红发光)
  if (autoclave.joints.fan) autoclave.joints.fan.rotation.x = t * AUTOCLAVE.interior.fan.spin;
  if (autoclave.joints.heatMat) {
    const ht = AUTOCLAVE.interior.heat;
    autoclave.joints.heatMat.emissiveIntensity = ht.hotIntensity * (0.72 + 0.28 * Math.sin(t * ht.breath));
  }
  // S3-① 受压力门控的快开门联锁演示(锁环旋转解锁 + 联锁臂收回)
  // 2026-10-08 热修:此处原写 n('夹胶') —— n 是 collectDevRaw 的局部助手,本回调作用域不存在,
  // 每帧抛 ReferenceError → animate() 在 equipments.update 处中断,render 永不执行 = 线上全黑。
  // 回归 192/192 未拦住的原因:全部测试为 node 直测模块,零浏览器 animate 循环(盲区,已补真机验证)。
  const lamLoad = glassFlow.stats().perState['夹胶'] || 0; // 釜工艺由夹胶线在制数驱动(与 collectDevRaw 同口径)
  const aStage = procParams.autoclaveStageAt(glassFlow.time, lamLoad);
  autoclavePressurized = aStage === '升压' || aStage === '保压保温';
  if (autoclavePressurized) autoclaveDoorOpen = false; // 受压强制回锁
  const aTarget = autoclaveDoorOpen ? 1 : 0;
  autoclaveDoorActual += (aTarget - autoclaveDoorActual) * Math.min(1, 0.06); // 平滑趋近
  if (autoclave.joints.lockRing) {
    // 齿啮锁环绕 X(门轴)旋转解锁:转过约 1/16 圈使齿退出啮合
    autoclave.joints.lockRing.rotation.x = autoclaveDoorActual * (Math.PI / 8);
  }
  if (autoclave.joints.interlockArm) {
    // 安全联锁臂绕 Y 摆出(收回),让开门侧移路径
    autoclave.joints.interlockArm.rotation.y = -autoclaveDoorActual * 0.9;
  }
});
// 调试钩子(自动化验证:T-128 釜内结构 —— 风扇角/电热管炽热强度;S3-① 快开门联锁)
window.__AUTOCLAVE__ = {
  get fanAngle() { return autoclave.joints.fan ? +autoclave.joints.fan.rotation.x.toFixed(3) : -1; },
  get heatGlow() { return autoclave.joints.heatMat ? +autoclave.joints.heatMat.emissiveIntensity.toFixed(3) : -1; },
  // S3-① 快开门联锁调试接口
  get doorActual() { return +autoclaveDoorActual.toFixed(3); },
  get doorOpen() { return autoclaveDoorOpen; },
  get pressurized() { return autoclavePressurized; },
  get lockRingAngle() { return autoclave.joints.lockRing ? +autoclave.joints.lockRing.rotation.x.toFixed(3) : -1; },
  get interlockAngle() { return autoclave.joints.interlockArm ? +autoclave.joints.interlockArm.rotation.y.toFixed(3) : -1; },
  toggleDoor: toggleAutoclaveDoor,
};

// T-043 堆垛机存取货动作(替换 T-020 正弦演示循环):巷道堆垛机"行走 + 升降 + 货叉伸缩 +
//   托起/放下"真实存取货状态机 —— retrieve(有货货位取货)→ store(空货位放货)交替循环、
//   南/北排轮换;载货台升降对准货位托盘底、货叉伸入货位微升托起/微降放下、搬运货箱
//   (carry,挂上叉随动)随动作显隐;状态机见 src/simulation/asrs-anim.js(node 可测)。
//   出入库输送线保持原演示(辊道滚动 + 托盘沿 Z 往复),与堆垛机的完整物流衔接
//   (托盘/AGV 联动)留 T-044 生产调度统一编排。状态机在块外声明,供 T-045 全局重置回调引用。
await frameYield("正在初始化仓储调度…"); // T-197 分帧⑧c:全部 setIdle 动画注册完成(廉价段,纯函数绑定)
const stackerCfg = { rack: ASRS.rack, stacker: ASRS.stacker, conveyor: ASRS.conveyor, sim: SIM.asrs };
const stackerOp = new StackerOp(stackerCfg);
// T-195 出入库辊道(轴沿 X)delta 累加器 —— 改 spinRollers 后必须由主循环自行累加,
//   绝对时间式 `t * speed` 在场景暂停/重新进入时会跳变;delta 式更稳。模块级变量,
//   随 setIdle 闭包访问,整轮模拟单调递增(由 spinRollers 内部 mod 2π 防浮点漂移)。
let asrsRollerAcc = 0;
{
  asrs.setIdle((t, delta) => {
    const snap = stackerOp.update(delta);
    // ① 行走/升降/货叉伸缩(三级叉联动:中叉半行程、上叉全行程;carry 挂上叉随动)
    asrs.joints.stacker.position.x = snap.x;
    asrs.joints.lift.position.y = snap.y;
    asrs.joints.forkMid.position.z = snap.z / 2;
    asrs.joints.forkTop.position.z = snap.z;
    asrs.joints.carry.visible = snap.carry; // 取货托起后载货 / 放货放下后空载
    // ② 出入库输送线保持演示(辊道滚动 + 托盘沿 Z 往复送料)
    // 性能+正确性:堆垛机辊道合 1 InstancedMesh(轴沿 X),spinRollers 逐根绕自身
    //   纵轴自转;绝不能 im.rotation.y = ...(整排刚体翻转 + 转轴还错:轴 X 应绕 X)
    asrsRollerAcc += delta * ASRS.conveyor.rollerSpeed;
    spinRollers(asrs.joints.rollers, asrsRollerAcc);
    asrs.joints.pallet.position.z = ASRS.conveyor.baseZ + Math.sin(t * ASRS.conveyor.palletSpeed) * ASRS.conveyor.amp;
    // ③ 调试钩子(自动化验证:任务/货位/位姿/货叉/载货显隐)
    window.__ASRS_ANIM__ = {
      mode: snap.mode,
      col: snap.col,
      level: snap.level,
      side: snap.side,
      taskCount: snap.taskCount,
      x: snap.x,
      y: snap.y,
      z: snap.z,
      carry: snap.carry,
      action: snap.action,
    };
  });
}

// 调试钩子(自动化验证用,对演示界面不可见):全设备实例表(关节注册/时间倍率/动画状态可查)
window.__SCENE__ = scene;
window.__RENDERER__ = renderer; // 性能取证:探针做逐 pass draw call 归因(只读)
// T-057 环境光照调试钩子:光源结构与阴影质量参数可查(阴影贴图尺寸/far/天窗光与补光数量)
window.__LIGHTS__ = {
  sun: { castShadow: lights.sun.castShadow, mapSize: lights.sun.shadow.mapSize.x, far: lights.sun.shadow.camera.far },
  skylights: lights.skylights.map((s) => ({ pos: s.position.toArray(), intensity: s.intensity, angle: s.angle })),
  indoor: lights.indoorLights.map((p) => ({ pos: p.position.toArray(), intensity: p.intensity })),
};
window.__EQUIPMENT__ = { cutting, breaktab, agv, agv2, loading, edging, lasermark, measuring, washing, edgedown, uptable, furnace, quench, downTable, hstfurnace, vwash, deedgem, iglight, igpress, glue, igflip, igout, butylcoat, molsieve, bender, drill, argonFill, lamTrim, lamwash, lamination, transfer, vacpress, autoclave, asrs };
// T-121 过渡输送机调试钩子:辊道转速/玻璃位移/相位/辊道数/台面幅宽(自动化验证用)
window.__TRANSFER__ = {
  root: transfer.devRoot || transfer.root,
  rollers: transfer.joints.rollers.count, // InstancedMesh 用 .count(原 .length 在 IM 上是 undefined)
  glass: transfer.joints.glass,
  idle: TRANSFER.idle,
  phase: (t) => (t % TRANSFER.idle.glassSpeed) / TRANSFER.idle.glassSpeed,
};
// T-150 真空辊压机调试钩子(压辊加热段 + 温度控制可查)
window.__VACPRESS__ = {
  root: vacpress.devRoot || vacpress.root,
  pos: VACPRESS.pos,
  heaterEnabled: VACPRESS.heater.enabled,
  setpoint: +VACPRESS.heater.setpoint.toFixed(2),
  actual: +VACPRESS.heater.actual.toFixed(2),
  zones: VACPRESS.heater.zones,
  tubes: vacpress.joints.heaterTubes ? vacpress.joints.heaterTubes.length : 0,
  needleExists: !!(vacpress.joints.heaterNeedle),
  dialExists: !!(vacpress.joints.heaterDial),
  glowMatExists: !!(vacpress.joints.heaterGlowMat),
  rollerRigY: +vacpress.joints.rollerRig.position.y.toFixed(3),
  rollerHeatMatExists: !!(vacpress.joints.rollerHeatMat),
  rollerHeatRings: vacpress.joints.rollerHeatRings ? vacpress.joints.rollerHeatRings.length : 0,
  rollerHeat: vacpress.joints.rollerHeatMat ? +vacpress.joints.rollerHeatMat.emissiveIntensity.toFixed(3) : null,
};
// 红外加热管炽热辉光强度(实时 getter:每帧由主循环 setIdle 驱动 emissiveIntensity,
// 须实时读取,绝不可在钩子创建时快照——否则探针恒读到初始化值 0.06)。
Object.defineProperty(window.__VACPRESS__, 'glow', {
  configurable: true,
  get() {
    const m = vacpress.joints.heaterGlowMat;
    return m ? +m.emissiveIntensity.toFixed(3) : null;
  },
});
// T-061 纹理细节调试钩子:铭牌/警示牌/警示条清单 + 镜面抛光区快照(Reflector 状态可查)
window.__DECALS__ = decals.snapshot();
window.__FLOOR_REFLECT__ = floorReflect ? floorReflect.snapshot() : { enabled: false };
// T-062 玻璃堆栈效果调试钩子:原片堆场堆垛普查(片/垫纸实例总数 + 逐片着色组数)
window.__GLASS_STACK__ = snapshotStacks(yard);
window.__GLASS_SIM__ = glassFlow; // T-036 状态机调试钩子(玻璃 ID/尺寸/颜色/状态/迁移历史可查)
window.__CONVEYOR__ = conveyor; // T-037 辊道输送仿真调试钩子(链/玻璃位置/间距可查)
window.__BRIDGES__ = bridges; // T-107 过桥输送辊道调试钩子(四座桥 root/update/total)
window.__HARPRACK__ = harpRacks; // T-108 立式理片笼调试钩子(每座 root/update)
window.__WATERPLANT__ = waterPlants; // T-109 三级沉淀池+循环水泵房调试钩子(每座 root/update)
window.__AIRSTATION__ = airStations; // T-111 压缩空气站调试钩子(每座 root/update)
window.__COOLTOWER__ = coolTowers; // T-131 厂区闭式冷却塔调试钩子(每座 root/update)
window.__SCRAPBIN__ = scrapBins; // T-111 废料收集箱调试钩子(每座 root/update)
window.__MERGETABLE__ = mergeTables; // T-112 钢化前汇流排片滚台调试钩子(每座 root/update)
window.__LOADINGCART__ = loadingCarts; // T-113 原片取片车调试钩子(每座 root/update)
// T-065 性能统计调试钩子:函数式,调用时取当前渲染统计(renderer.info 渲染后更新)
// + 场景普查(网格/实例化/材质实例)+ 大分组定位(top 8 候选优化组)
window.__PERF__ = () => collectPerfSnapshot(scene, renderer);

// T-149 场景普查钩子:枚举顶层场景组 + 包围盒,标记"疑似漂浮"组(底部离地 >0.4m
// 且非合法高空结构:灯/管道/桥架/行车/标识/门等),供自动化 / 人工定位无效漂浮元素。
// 纯逻辑见 src/fx/pick-identify.js 的 sceneAudit / classifyFloating(node 冒烟可测)。
window.__SCENE_AUDIT__ = () => sceneAudit(scene);

// ---------- T-049 设备监控:设备登记表 + 场景根组标记 ----------
// 原生 Equipment(cutting/agv)的 root 已在场景;wrapEq 设备经 devRoot 保存其
// 场景根组(设备模块 scene.add(root))。标记后 Raycaster 命中即可归属设备。
const deviceReg = { cutting, breaktab, loading, edging, lasermark, washing, edgedown, uptable, furnace, quench, downTable, hstfurnace, vwash, deedgem, iglight, igpress, glue, igflip, lamwash, lamination, vacpress, autoclave, agv, agv2, asrs };
for (const [key, dev] of Object.entries(deviceReg)) {
  const devRoot = dev.root && dev.root.parent ? dev.root : dev.devRoot;
  if (devRoot) devRoot.userData.devKey = key;
}
// I-05:注入故障可视化设备根组(仅 FAULT_DEVICE_KEYS 子集)
injectRoots({ cutting, edging, furnace, iglight, vacpress, autoclave, asrs });

// ---------- U-11-06 设备状态 3D 徽章(关键设备头顶 Billboard 色码徽章) ----------
// 状态同源 deviceMonitor.snapshot(k).status.cls,色值由 src/config/status-palette.js
// 单一事实源派生(正常态中性灰 / 预警琥珀 / 报警红,ISA-101 正常态不上彩色),与 2D 状态灯
// 零漂移;徽章挂设备根组上方 markerY+0.9,随设备移动,始终面向相机(Sprite)。
// 选产线关键设备(每线 1~2 台,避免全厂 26 台过密):上片 → 切割 → 磨边 → 钢化 →
// 灯检 → 夹胶 → 立体库,覆盖主工艺链。
const BADGE_KEYS = ['loading', 'cutting', 'edging', 'furnace', 'iglight', 'lamination', 'asrs'];
const deviceBadges = createDeviceBadgeSystem({
  keys: BADGE_KEYS,
  rootOf: (k) => {
    const d = deviceReg[k];
    return d ? (d.root && d.root.parent ? d.root : d.devRoot) : null;
  },
  statusOf: (k) => deviceMonitor.snapshot(k).status,
});
window.__DEVICEBADGES__ = deviceBadges; // 调试钩子(自动化验证:徽章数/可见设备/状态指纹)

// 命中对象沿父链向上查找所属设备(场景根组标记 devKey);未命中返回 null
function findDevKey(obj, hit) {
  // P-28(2026-12-03):场景级实例化把同几何同材质的零件合成 1 个 InstancedMesh 挂在 scene 下 ——
  //   父链上不再有 devKey,改按 **命中实例号** 反查实例台账(建实例时逐件记录归属)。
  if (hit && hit.object && hit.object.isInstancedMesh && hit.instanceId != null) {
    const keys = hit.object.userData && hit.object.userData.instDevKeys;
    if (keys && keys[hit.instanceId]) return keys[hit.instanceId];
  }
  let o = obj;
  while (o) {
    if (o.userData && o.userData.devKey) return o.userData.devKey;
    o = o.parent;
  }
  return null;
}
window.__DEVICE_FIND__ = findDevKey; // 调试钩子(自动化验证点击归属链路)

// ---------- T-124 环境承接设备悬停辨识(设备铭牌式名称牌) ----------
// 可点击设备(deviceReg 25 台)悬停有白色环 + pointer 光标反馈(T-080),但环境承接
// 设备(过渡输送机/分子筛灌装机/输出固化台/充电站/自动测量台/行车 + 理片笼/过桥/
// 废料箱等厂内设施)悬停零反馈(GB/T 25000.51 可操作性"交互对象自明性";真实工厂
// 目视化管理要求每台设备有名称主标识)。本段:登记环境设备根组(userData.ambientKey
// 标记,与 devKey 互斥)—— 悬停命中 → 设备上方浮出铭牌名称牌(Sprite 复用 decals
// 铭牌纹理,始终面向相机),光标保持默认(不可点暗示);悬停可点设备/移出场景 → 隐藏。
// 名称/标高/总开关见 config/AMBIENTHOVER 段;组装与工厂见 src/fx/ambient-tag.js。
const ambientNorm = normalizeAmbientHover(AMBIENTHOVER);
// 设备根组解析:wrapEq 的 devRoot(场景根组)优先,回退 root(与 T-049 标记同口径)
const ambRoot = (eq) => (eq.devRoot || eq.root);
const ambientEntries = ambientNorm.enabled
  ? buildAmbientEntries(AMBIENTHOVER, {
      devices: {
        measuring: ambRoot(measuring), igout: ambRoot(igout), butylcoat: ambRoot(butylcoat),
        molsieve: ambRoot(molsieve), bender: ambRoot(bender), drill: ambRoot(drill), argonFill: ambRoot(argonFill), lamTrim: ambRoot(lamTrim), transfer: ambRoot(transfer), crane: ambRoot(crane),
        charger: ambRoot(charger),
      },
      facilities: {
        bridges: bridges.map((b, i) => ({ root: b.root, name: (BRIDGES[i] || {}).name || '过桥输送辊道' })),
        harpRacks: harpRacks.map((r, i) => ({ root: r.root, name: (HARP_RACKS[i] || {}).name || '立式理片笼' })),
        waterPlants: waterPlants.map((w, i) => ({ root: w.root, name: (WATERPLANT[i] || {}).name || '三级沉淀池' })),
        airStations: airStations.map((a, i) => ({ root: a.root, name: (AIR_STATIONS[i] || {}).name || '压缩空气站' })),
        coolTowers: coolTowers.map((c, i) => ({ root: c.root, name: (COOL_TOWERS[i] || {}).name || '闭式冷却塔' })),
        scrapBins: scrapBins.map((s, i) => ({ root: s.root, name: (SCRAP_BINS[i] || {}).name || '废料收集箱' })),
        mergeTables: mergeTables.map((m, i) => ({ root: m.root, name: (MERGE_TABLES[i] || {}).name || '汇流排片滚台' })),
        loadingCarts: loadingCarts.map((c, i) => ({ root: c.root, name: (LOADING_CARTS[i] || {}).name || '原片取片车' })),
      },
    })
  : [];
const ambientMap = {}; // key → 登记项(悬停/投影用)
const ambientTags = {}; // key → 名称牌 Sprite(已挂设备根组,默认隐藏)
for (const e of ambientEntries) {
  ambientMap[e.key] = e;
  if (e.root.userData.ambientKey) continue; // 去重防御(同一根组只挂一牌)
  e.root.userData.ambientKey = e.key;
  const tag = createAmbientTag(e, ambientNorm);
  if (tag) {
    tag.position.set(0, e.y, 0); // 名称牌悬于设备根组正上方(本地空间,随设备走)
    e.root.add(tag);
    ambientTags[e.key] = tag;
  }
}
// 命中对象沿父链向上查找所属环境设备(userData.ambientKey);未命中返回 null
function findAmbientKey(obj, hit) {
  // 同 findDevKey:实例化件按实例号反查环境设备归属
  if (hit && hit.object && hit.object.isInstancedMesh && hit.instanceId != null) {
    const keys = hit.object.userData && hit.object.userData.instAmbKeys;
    if (keys && keys[hit.instanceId]) return keys[hit.instanceId];
  }
  let o = obj;
  while (o) {
    if (o.userData && o.userData.ambientKey) return o.userData.ambientKey;
    o = o.parent;
  }
  return null;
}
let ambientActiveKey = null; // 当前悬停环境设备(key = null 无)
function showAmbientTag(key) {
  if (ambientActiveKey === key) return; // 未变化零开销
  if (ambientActiveKey && ambientTags[ambientActiveKey]) ambientTags[ambientActiveKey].visible = false;
  ambientActiveKey = key;
  const tag = key && ambientTags[key];
  if (tag) tag.visible = true;
}
// 调试钩子(自动化验证环境设备悬停辨识):登记数/当前悬停/名称牌可见/名称清单
// T-125 扩展:subs = 各登记项铭牌副行("编号 · 功能"),探针断言三要素接线齐备
window.__AMBIENT_HOVER__ = {
  get count() { return ambientEntries.length; },
  get active() { return ambientActiveKey || ''; },
  get visible() { return !!ambientActiveKey && !!ambientTags[ambientActiveKey] && ambientTags[ambientActiveKey].visible; },
  get names() { return ambientEntries.map((e) => e.name); },
  get devices() { return Object.keys(AMBIENTHOVER.devices || {}); },
  get subs() { return ambientEntries.map((e) => composeNameplateSub(e.no, e.desc)); },
};

// ---------- T-149 任意建模组件点击辨识(拾取辨识卡) ----------
// 用户需求:页面上点击的任何一个建模组件都应能显示"是什么"。纯逻辑集中在
// src/fx/pick-identify.js(零 DOM 零副作用,node 冒烟可测);本段仅做浏览器装配
// (辨识卡 DOM + 点击事件接入)。命中归属:设备(devKey)→ T-049 面板;环境设备
// (ambientKey)→ 三要素辨识卡;其余 → 最近语义祖先名 / 未标识构件(暴露疑似漂浮元素)。
const identifyAt = makeIdentify({ findDevKey, findAmbientKey, ambientMap, deviceReg });

// 辨识卡 DOM(惰性创建;SCADA 深色 + 主题橙描边)
let pickInfoEl = null;
let pickInfoTimer = null;
let lastPickDesc = null;
function ensurePickInfo() {
  if (pickInfoEl) return pickInfoEl;
  const el = document.createElement('div');
  el.id = 'pickinfo';
  el.style.cssText =
    'position:fixed;z-index:6;display:none;max-width:280px;padding:10px 13px;' +
    'background:rgba(8,12,18,.92);border:1px solid rgba(143,208,255,.4);border-left:3px solid #67ddd8;' +
    'border-radius:5px;color:#dfeaf4;font:13px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;' +
    'box-shadow:0 6px 22px rgba(0,0,0,.5);pointer-events:none;letter-spacing:.5px;';
  document.body.appendChild(el);
  pickInfoEl = el;
  return el;
}
function showPickInfo(desc, clientX, clientY) {
  lastPickDesc = desc;
  const el = ensurePickInfo();
  const kindTag = desc.kind === 'device' ? '设备' : desc.kind === 'ambient' ? '环境设备' : '厂房构件';
  let html = '<div style="font-size:14px;font-weight:600;color:#eaf6ff;">' + escapeHtml(desc.title) + '</div>';
  if (desc.sub) html += '<div style="color:#9fb4c6;margin-top:3px;">' + escapeHtml(desc.sub) + '</div>';
  if (desc.flagged) {
    html += '<div style="color:#f0a35a;margin-top:5px;">⚠ 该构件无名称标识，疑似孤立 / 漂浮元素<br>' +
      '<span style="color:#7f93a6;">坐标 X ' + desc.position.x + ' · Y ' + desc.position.y + ' · Z ' + desc.position.z + '</span></div>';
  } else if (desc.position) {
    html += '<div style="color:#7f93a6;margin-top:4px;">坐标 X ' + desc.position.x + ' · Y ' + desc.position.y + ' · Z ' + desc.position.z + '</div>';
  }
  html += '<div style="color:#5f7384;margin-top:6px;font-size:11px;">类别：' + kindTag + ' · 点击任意构件可显示其名称</div>';
  el.innerHTML = html;
  el.style.display = 'block';
  // 视口内夹紧(默认置于点击点右下方,越界则翻转)
  const w = 280, h = el.offsetHeight || 92, pad = 12;
  let x = clientX + 16, y = clientY + 16;
  if (x + w > innerWidth - pad) x = clientX - w - 16;
  if (y + h > innerHeight - pad) y = Math.max(pad, clientY - h - 16);
  el.style.left = Math.max(pad, x) + 'px';
  el.style.top = Math.max(pad, y) + 'px';
  if (pickInfoTimer) clearTimeout(pickInfoTimer);
  pickInfoTimer = setTimeout(hidePickInfo, 6000); // GB/T 25000.51:延长停留便于阅读构件名称
}
function hidePickInfo() {
  if (pickInfoEl) pickInfoEl.style.display = 'none';
  if (pickInfoTimer) { clearTimeout(pickInfoTimer); pickInfoTimer = null; }
}
// T-149 调试钩子(自动化验证拾取辨识):可见态 / 最近一次辨识描述 / 手动收起
window.__PICKINFO__ = {
  get visible() { return pickInfoEl ? pickInfoEl.style.display !== 'none' : false; },
  get last() { return lastPickDesc; },
  hide: hidePickInfo,
};

// 选中设备:挂监控指示环 + 弹出参数面板;devKey=null → 收起(点击空白)
function selectDevice(devKey) {
  activeDev = devKey;
  const dev = deviceReg[devKey];
  if (dev) {
    const devRoot = dev.root && dev.root.parent ? dev.root : dev.devRoot;
    const my = (DEVICE_DEFS[devKey] || {}).markerY || 2;
    if (devRoot) {
      monitorRing.visible = true;
      devRoot.add(monitorRing); // 从原父(场景)摘下挂到设备根组,随设备移动
      monitorRing.position.set(0, my, 0);
    } else {
      monitorRing.visible = false;
    }
    devicePanel.show(deviceMonitor.snapshot(devKey));
    // T-102:右栏展开时设备面板右移避让(不强制收起用户钉住的栏)
    devicePanel.root.style.right = shell.devicePanelRight();
    // U-11-03 上下文过滤:选中设备 → 顶部上下文条 + 非相关面板淡出聚焦设备
    // (keep=devicepanel:设备参数面板保持全亮;取消选中/点清除即恢复全局面板)
    panelManager.setContext({
      type: 'device',
      id: devKey,
      name: (DEVICE_DEFS[devKey] || {}).name || devKey,
      keep: ['devicepanel'],
    });
  } else {
    monitorRing.visible = false;
    devicePanel.hide();
    panelManager.clearContext('device'); // ⑨UI-BINDING(ctx-device-clear) 取消选中 → 只清设备来源,回退到下钻上下文
  }
}
window.__DEVICE_SELECT__ = selectDevice; // 调试钩子(自动化验证面板联动)

// 点击拾取:pointerdown → Raycaster 全场景命中 → 沿父链归属设备 → handleDevicePick;
// 点击空白处 → 收起面板(演示交互:点设备看参数、点空白退出);
// T-069 设备聚焦:选中设备同时飞近(DEVICEFOCUS.enabled 时);再点同设备 → 取消选中+停聚焦(toggle)。
const pickRay = new THREE.Raycaster();
// DT206(2026-12-07):三处拾取(点击/单点辨识/悬停)从此不再全场景逐三角。
//   改前真机基线(probe-pick-latency, meshes 5,158 / tri 246,436):p50 9.4ms / p95 10.4ms。
const pickRayAdapter = createRaycasterAdapter(pickRay); // DT206-PICK
const pickCandidates = () => pickCandidatesCached(() => collectPickCandidates(scene.children)); // DT206-PICK
const pickScene = () => pickWithBvh({ raycaster: pickRayAdapter, objects: pickCandidates(), ray: pickRay.ray, findDevKey }); // DT206-PICK
const pickNdc = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  pickNdc.x = (e.clientX / innerWidth) * 2 - 1;
  pickNdc.y = -(e.clientY / innerHeight) * 2 + 1;
  pickRay.setFromCamera(pickNdc, camera);
  const hits = pickScene().candidates; // DT206-PICK（原 pickRay.intersectObjects(scene.children, true)）
  let key = null;
  for (const h of hits) {
    key = findDevKey(h.object, h);
    if (key) break;
  }
  handleDevicePick(key);
});

// T-149 拾取辨识(点击,非拖拽):pointerup 时若指针几乎未移动(非轨道拖拽/长按),
// 才执行"任意构件点击辨识"—— 避免旋转相机时误弹辨识卡。设备命中已在 pointerdown
// 经 handleDevicePick 处理(选中面板/聚焦),此处仅补充非设备构件的名称辨识。
let pickDownX = 0, pickDownY = 0, pickDownT = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { pickDownX = e.clientX; pickDownY = e.clientY; pickDownT = Date.now(); });
renderer.domElement.addEventListener('pointerup', (e) => {
  const moved = Math.hypot(e.clientX - pickDownX, e.clientY - pickDownY);
  if (moved > 6 || Date.now() - pickDownT > 600) return; // 拖拽 / 长按 → 不触发辨识
  pickNdc.x = (e.clientX / innerWidth) * 2 - 1;
  pickNdc.y = -(e.clientY / innerHeight) * 2 + 1;
  pickRay.setFromCamera(pickNdc, camera);
  const hits = pickScene().candidates; // DT206-PICK
  let key = null, ambKey = null, firstObj = null;
  for (const h of hits) {
    if (!key) key = findDevKey(h.object, h);
    if (!ambKey) ambKey = findAmbientKey(h.object, h);
    if (!firstObj) firstObj = h.object;
  }
  if (key) { hidePickInfo(); return; } // 命中设备 → 收起辨识卡(面板已接管)
  if (firstObj) showPickInfo(identifyAt(firstObj), e.clientX, e.clientY);
  else hidePickInfo();
});

// T-080 悬停检测:pointermove 仅记录鼠标位置 + 置脏标志,实际 raycast 在主循环
// 每帧最多一次(与点击同口径全场景命中;静止鼠标零开销,性能不受影响)。
renderer.domElement.addEventListener('pointermove', (e) => {
  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;
  hoverDirty = true;
});
renderer.domElement.addEventListener('pointerleave', () => {
  hoverDirty = false; // 离开 canvas:立即清除悬停态(环/光标)
  hoverDev = null;
  renderer.domElement.style.cursor = '';
  hoverRing.visible = false;
  showAmbientTag(null); // T-124 环境设备名称牌同步收起
});
// T-149 调试钩子:暴露渲染画布(自动探针直接对监听元素派发指针事件,避免多 canvas 场景选错目标)
window.__CANVAS__ = renderer.domElement;
// 调试钩子(自动化验证悬停交互):当前悬停设备/悬停环可见/光标状态可查
window.__HOVER__ = {
  get dev() { return hoverDev; },
  get ringVisible() { return hoverRing.visible; },
  get cursor() { return renderer.domElement.style.cursor; },
};

// T-069 聚焦参数装配:设备根组世界坐标(地面基准)→ {key, center, h, dist};
// h/dist 优先 DEVICEFOCUS.devices 表,未列入用 defaults 兜底。
function buildFocusInfo(devKey) {
  const dev = deviceReg[devKey];
  if (!dev) return null;
  const devRoot = dev.root && dev.root.parent ? dev.root : dev.devRoot;
  if (!devRoot) return null;
  const w = new THREE.Vector3();
  devRoot.getWorldPosition(w);
  const d = DEVICEFOCUS.devices[devKey] || DEVICEFOCUS.defaults || { h: 2, dist: 8 };
  return { key: devKey, center: { x: w.x, y: w.y, z: w.z }, h: d.h, dist: d.dist };
}

// T-069 设备点击统一入口(真实 pointerdown 与调试钩子共用):
//  · 聚焦总开关关 → 仅 T-049 面板行为(高亮环 + 信息卡,不飞近);
//  · 再点同设备 → 取消选中 + 停聚焦(toggle 语义:点两下收起);
//  · 点设备 → 选中(高亮环 + 信息卡)+ 飞近;点空白 → 收起 + 停聚焦。
function handleDevicePick(key) {
  alarmFocus.userActed(); // U-11-09 用户主导:手动点击设备/空白后暂停自动聚焦 15s
  if (!DEVICEFOCUS.enabled) { selectDevice(key); return; }
  if (key && key === activeDev) { selectDevice(null); deviceFocus.stop(); return; }
  if (key) {
    selectDevice(key); // 高亮(监控指示环) + 信息卡(参数面板,T-049)
    const info = buildFocusInfo(key);
    if (info) deviceFocus.focus(info); // 飞近(沿当前视线平滑靠拢,参数集中 DEVICEFOCUS)
  } else {
    selectDevice(null); // 点空白 → 收起面板
    deviceFocus.stop(); // 聚焦飞行中点空白 → 取消飞行
  }
}
window.__DEVICEFOCUS_GO__ = handleDevicePick; // 调试钩子(自动化验证点击 → 聚焦联动)

// ---------- U-11-09 异常聚焦联动(新报警自动切镜头 + 上下文过滤) ----------
// 只对「新产生且未确认的 alarm 级报警」自动聚焦一次(指纹去重,不重复打断);
// 用户拖拽/选设备后暂停 15s(用户主导,不抢镜头);warn 警示不切镜头。
// 解决 O-15(无异常聚焦:新报警不自动切镜头/隐藏无关,观众可能错过现场报警)。
const alarmFocus = createAlarmFocus({
  alarmSnap: () => alarmCenter.snapshot(),
  onFocusAlarm: (ev) => {
    if (!deviceReg[ev.device]) return; // 设备未装配(如 ?clean=1 局部模式)防御跳过
    selectDevice(ev.device); // 高亮(指示环) + 参数面板 + 上下文过滤(U-11-03)
    if (DEVICEFOCUS.enabled) {
      const info = buildFocusInfo(ev.device);
      if (info) deviceFocus.focus(info); // 飞近报警设备(沿当前视线平滑靠拢)
    }
    // 报警面板若被折叠 → 展开(异常聚焦要求"现场 + 面板"同时可见)
    const ar = alarmPanel.root;
    if (ar && ar.classList.contains('collapsed')) panelManager.toggleCollapse('alarmpanel');
  },
});
window.__ALARMFOCUS__ = alarmFocus; // 调试钩子(自动化验证:暂停态/聚焦数/聚焦目标)

// T-101 易用性改进(GB/T 25000.51 操作效率):设备面板「◀ 上一台 / ▶ 下一台」
// 切换导航 —— 演示沿产线讲解(切割→磨边→钢化→中空→夹胶→物流)时,面板内
// 一键切换相邻设备(复用点击聚焦链路:切面板 + 高亮环 + 飞近),无需关闭面板
// 反复漫游点击;真实 SCADA 设备监控页(WinCC/组态)均有设备切换导航。
// 顺序 = 厂区空间顺序(各产线沿工艺流向,与 DEVICE_DEFS 定义解耦集中维护)
const DEV_ORDER = [
  'loading', 'cutting', 'lasermark', 'breaktab', // 切割线(西→东:上片 → 切割 → 激光打码 → 掰片)
  'edging', 'washing', 'edgedown', // 磨边线(西→东:磨边 → 清洗 → 下片)
  'uptable', 'furnace', 'quench', 'downTable', 'hstfurnace', // 钢化线(南→北 + 东侧均质炉)
  'deedgem', 'vwash', 'iglight', 'igpress', 'igflip', 'glue', // 中空线(西→东:除膜 → 清洗 → 灯检 → 合片 → 翻转 → 打胶;打胶后输出固化段为氛围设备,不占面板位)
  'lamwash', 'lamination', 'vacpress', 'autoclave', // 夹胶线(西→东:清洗 → 合片 → 预压 → 高压釜)
  'agv', 'agv2', 'asrs', // 厂区物流(AGV-01 → AGV-02 → 立体仓库)
];
let dpNavCnt = 0; // 导航触发累计(探针钩子)
function selectDeviceNav(dir) {
  const from = activeDev || DEV_ORDER[0];
  const i = DEV_ORDER.indexOf(from);
  const next = DEV_ORDER[(i + dir + DEV_ORDER.length) % DEV_ORDER.length]; // 环形(边界回绕)
  handleDevicePick(next); // 复用点击聚焦链路(切面板 + 高亮 + 飞近)
  dpNavCnt += 1;
  return next;
}
window.__DPNAV__ = {
  get count() { return dpNavCnt; },
  get order() { return DEV_ORDER.slice(); },
  get current() { return activeDev || ''; },
};
devicePanel.setNavHandler((dir) => selectDeviceNav(dir)); // 面板 ◀ ▶ 接线
// 设备世界坐标投影到屏幕 client 坐标(自动化探针"真实 pointerdown 命中设备"用):
// 返回 [clientX, clientY, ndcZ];ndcZ>1 = 在相机背后(投影无效)返回 null。
// T-124 扩展:devKey 可为环境承接设备登记键(ambientMap,投影其根组 + projY 高)。
window.__DEVICE_PROJECT__ = (devKey, projY) => {
  let root = null;
  let y = 0;
  const dev = deviceReg[devKey];
  if (dev) {
    root = dev.root && dev.root.parent ? dev.root : dev.devRoot;
    y = ((DEVICEFOCUS.devices[devKey] || DEVICEFOCUS.defaults || {}).h || 0) * 0.5; // 设备可视中心高度
  } else {
    const amb = ambientMap[devKey];
    if (amb) {
      root = amb.root;
      y = Number.isFinite(projY) ? projY : 1.0; // 环境设备默认投影设备本体 1m 高
    }
  }
  if (!root) return null;
  const w = new THREE.Vector3();
  root.getWorldPosition(w);
  w.y += y;
  const v = w.project(camera);
  if (v.z > 1) return null;
  return [Math.round((v.x * 0.5 + 0.5) * innerWidth), Math.round((-v.y * 0.5 + 0.5) * innerHeight), +v.z.toFixed(3)];
};

// T-040 钢化工艺动画(每帧):钢化线链玻璃按温度模型着色 + 炉/风栅演示玻璃显隐接管
//  - 玻璃沿链行进,位置 D 决定加热因子 h(炉内 smoothstep 升温 → 风栅指数急冷);
//  - 材质 color/emissive 按 h 从品种色渐变到炽热橙红(自发光随温度增强,透过
//    炉体剖视面板呈现"越走越红");风栅段 h 快速回落 = 出炉急冷变色;
//  - 炉段/风栅段有输送玻璃时隐藏设备演示工件(输送玻璃接管行进),无玻璃回退显示;
//  - window.__TEMPER_ANIM__ 供无头验证(炉内玻璃加热因子/炽热色/演示件显隐)。
function temperTick() {
  const tf = SIM.temper;
  const chainName = SIM.conveyor.chains[1].name; // 钢化线链(取配置名,勿硬编码)
  let inFurnace = false;
  let inQuench = false;
  let probe = null; // 首片已入炉玻璃(供验证:加热因子/炽热色)
  conveyor.onChain(chainName, ({ piece, mesh, D }) => {
    if (D >= tf.furnace.start && D < tf.furnace.end) inFurnace = true;
    if (D >= tf.quench.start && D < tf.quench.end) inQuench = true;
    // S-07 分区温度梯度:玻璃着色按所在炉内分区的设定温度(620/700/720/680℃)插值,
    // 呈现"预热暗红 → 高温/均热最亮 → 保温略降"的分区温度梯度,而非单一 smoothstep。
    const temps = FURNACE.thermo.temps;
    const h = zoneHeat(D, tf, temps);
    const col = heatColor(piece.type.tint, h, tf);
    const mat = mesh.material;
    mat.color.setRGB(col.r, col.g, col.b); // 品种色 → 炽热橙红渐变(核心卖点)
    mat.emissive.setRGB(col.r, col.g, col.b); // 高温自发光(炉内红热辉光)
    mat.emissiveIntensity = tf.glowBase + (tf.glowMax - tf.glowBase) * h;
    if (!probe && D >= tf.furnace.start) {
      probe = {
        id: piece.id,
        D: +D.toFixed(2),
        zone: zoneIdxAt(D, tf, temps.length),
        h: +h.toFixed(3),
        emissive: +mat.emissiveIntensity.toFixed(3), // 高温自发光强度(≈h)
        col: { r: +col.r.toFixed(3), g: +col.g.toFixed(3), b: +col.b.toFixed(3) },
      };
    }
  });
  // 炉/风栅段有输送玻璃 → 隐藏设备演示工件(避免与输送玻璃叠影);无玻璃回退显示
  furnace.joints.glass.visible = !inFurnace;
  quench.joints.glass.visible = !inQuench;
  window.__TEMPER_ANIM__ = {
    probe,
    inFurnace,
    inQuench,
    demoFurnace: furnace.joints.glass.visible,
    demoQuench: quench.joints.glass.visible,
  };
}

// T-041 中空/夹胶工艺动画(每帧):工位玻璃绑定 + 静态工件显隐接管
//  - 中空线:INSULATING 玻璃按阶段耗时落在"合片压合 → 自动打胶"工位序列
//    (lineSlot);当前工位显示一片工位玻璃(尺寸按状态机宽高等比钳制到
//    台面/打胶轨迹内、品种色联动),玻璃在工位间瞬移流转;
//  - 夹胶线:LAMINATING 玻璃落在"合片室 → 真空辊压"工位序列,同上;
//  - 有工位玻璃时隐藏设备静态工件(避免叠影),无玻璃回退显示(保持演示感);
//  - 设备工艺节拍(压板下压/龙门打胶/压辊往复)由各自 setIdle 读同一槽位驱动;
//  - window.__LINE_ANIM__ 供无头验证(工位绑定/进度/工位玻璃显隐)。
function stationTick() {
  const caps = SIM.lines.glass.caps;
  const slots = {
    igpress: stationGlass('INSULATING', 'igpress'),
    glue: stationGlass('INSULATING', 'glue'),
    lamroom: stationGlass('LAMINATING', 'lamroom'),
    vacpress: stationGlass('LAMINATING', 'vacpress'),
  };
  // ① 线体玻璃连续滑移(每线一片,沿产线定位,站间不再瞬移)
  bindLineGlass(igLineGlass, 'INSULATING', caps.igpress);
  bindLineGlass(lamLineGlass, 'LAMINATING', caps.lamroom);
  // ② 静态工件显隐接管:有玻璃隐藏 / 无玻璃回退显示
  igpress.joints.workpiece.visible = !slots.igpress;
  glue.joints.workpiece.visible = !slots.glue;
  lamination.joints.workpiece.visible = !slots.lamroom;
  vacpress.joints.workpiece.visible = !slots.vacpress;
  // ③ 调试钩子(自动化验证:工位绑定/进度/显隐)
  window.__LINE_ANIM__ = {
    slots: Object.fromEntries(
      Object.entries(slots).map(([k, v]) => [
        k,
        v ? { id: v.piece.id, progress: +v.progress.toFixed(3), tint: '0x' + v.piece.type.tint.toString(16) } : null,
      ])
    ),
    glassVisible: { igpress: igLineGlass.visible, glue: igLineGlass.visible, lamroom: lamLineGlass.visible, vacpress: lamLineGlass.visible },
  };
}

// T-042 AGV 路径导航(替换 agv.js 内嵌的正弦巡线待机动画):
// AGV 沿厂区主干道折返巡航(激光导航路径),途经装卸事件点自动执行
// "取货/放货"动作(货叉高位→低位→举升节拍 + 负载显隐),交叉口遇
// "行人/会车"停车让行(避让);导航状态机见 src/simulation/agv-nav.js。
// T-086 AGV 多车调度:AGV-01 走南主干道(z=33)产线转运,AGV-02 走北主干道
// (z=-25)仓储上料;T-089 中央纵道动线:AGV-02 正向逐停靠点作业(堆场取料 →
// 切割线上料 → 中央纵道下到钢化线上片台回收空架),反向空载回程,布局
// AGV.lanes 中央纵道标线正式投入使用;P4-3 任务类型扩展:AGV-02 路由新增
// 废料转运支线(切割线西缘收废料箱),AGV-01 事件补成品转运标签 —— 车队
// 快照/面板展示任务类型(原片上料/空架回库/成品转运/废料箱转运);
// 车队任务语义派生/快照见 src/simulation/agv-fleet.js(零 THREE,node 可测)。
// 保留:雷达扫描头旋转(激光导航定位)/激光束脉动/指示灯/驱动轮滚动/
//   万向轮巡线转向;货叉高度与负载显隐改由导航动作驱动。
// 导航状态机在块外声明,供 T-045 全局重置回调引用。
const agvNav = new AgvNav(SIM.agv); // AGV-01 导航状态机(南道产线转运)
const agvNav2 = new AgvNav(SIM.agv2); // AGV-02 导航状态机(北道仓储上料,多车调度)
// S-05 真实障碍物 LiDAR 联动:每车互相作为"对方 AGV"前方障碍(实时位姿,
  //   每帧调用 getter 保证避障响应即时);静态障碍(堆场/墙/隔离栏)本演示
  //   暂未启用,接口已留好(传 () => [] 或 null 即关闭静态源,零回归)。
//   注:getter 用 agvPose(dist, route) 纯函数读对方 dist,避免在 update 内部
//   递归调用 _snapshot()(确保首帧不依赖对端先 update,顺序无锁)。
agvNav.setObstacles(
  () => { const p = agvPose(agvNav2.dist, agvNav2.cfg.route); return [{ x: p.x, z: p.z, r: 0.6 }]; },
  null,
);
agvNav2.setObstacles(
  () => { const p = agvPose(agvNav.dist, agvNav.cfg.route); return [{ x: p.x, z: p.z, r: 0.6 }]; },
  null,
);
// A5 人员安全联锁(2026-10-19):AGV × 人员"三区"防护(ISO 3691-4)—— 与上面的
//   障碍物雷达层**并存取小**:人员进入**警示区**减速至慢速带(0.5 m/s)、进入
//   **防护区**完全停车,人员离开后自然恢复。人员源 = 工位人员系统的**在场人员**
//   (班制隐藏者视同不在场,与 setShiftVisibility 同源,杜绝"没人却停车")。
//   注:workerSystem.positions() 复用内部对象池,每帧零分配,两车共用一份快照。
agvNav.setPersonnel(() => workerSystem.positions());
agvNav2.setPersonnel(() => workerSystem.positions());
const agvFleet = new AgvFleet([
  {
    id: 'AGV-01', name: '产线转运车',
    task: {
      loadDesc: '产线成品取料', unloadDesc: '成品区入库',
      carryDesc: '载料转运(产线→成品区)', emptyDesc: '空载巡航(返回产线)',
      // P4-3 任务类型:AGV-01 全程成品转运(南道→成品区),巡航期回退同类型
      loadType: '成品转运', unloadType: '成品转运',
      carryType: '成品转运', emptyType: '产线转运',
    },
    nav: agvNav,
  },
  {
    id: 'AGV-02', name: '仓储上料车',
    task: {
      loadDesc: '原片堆场取料', unloadDesc: '产线上料',
      carryDesc: '载料转运(堆场⇄产线上料端)', emptyDesc: '空载巡航(返回堆场)',
      // P4-3 任务类型:AGV-02 一车多任务混跑 —— 原片上料/空架回库/废料箱转运
      // (停靠点事件自带 task 精确分类,此处为巡航期回退语义)
      loadType: '原片上料', unloadType: '原片上料',
      carryType: '原片上料', emptyType: '待命巡航',
    },
    nav: agvNav2,
  },
]);

// 导航状态机 → 设备关节映射(AGV-01/02 共用;T-086 车队复用同一绑定逻辑):
// 位姿/驱动轮滚动/万向轮转向/货叉高度/负载显隐/雷达/激光束/指示灯;
// hookName 给定则每帧写调试钩子(AGV-01 保持 __AGV_NAV__ 兼容旧探针);
// onFrame 可选回调:导航映射完成后执行(AGV-02 用于刷新车队快照钩子)。
// A5(2026-09-29 人因与安全联锁):急停 → 操作站按钮"**按下态**"同步。
//   收集方式:遍历场景找挂有 `setEstopPressed` 的 Group(`operator-console.js` 暴露的方法,
//   以 Group 方法形式挂载 → 23+ 设备调用方零改动);**懒收集一次**,且仅在**状态翻转**时
//   写几何 —— 每帧零开销。
let _estopBtnState = null;
let _estopStations = null;
function syncEstopButtons(pressed) {
  if (_estopStations && _estopBtnState === pressed) return; // 状态未变:直接返回
  _estopBtnState = pressed;
  if (!_estopStations) {
    _estopStations = [];
    const walk = (o) => {
      if (o && typeof o.setEstopPressed === 'function') _estopStations.push(o);
      if (o && o.children) for (const ch of o.children) walk(ch);
    };
    walk(scene);
  }
  for (const s of _estopStations) s.setEstopPressed(pressed);
}

// AGV 转运需求(A4/真实性改进 2026-09-29):由主循环按**产线在制状态**刷新 ——
// 有在制玻璃在流转即有转运需求;全厂空线(无在制且无完工)时 AGV 只巡航、不装卸。
// 初值 true:保证开场即按原行为工作(避免首帧前无需求导致 AGV 呆立)。
// 需求门控逻辑见 simulation/agv-nav.js 头注释(不传 demand 时为非需求驱动 = 零回归)。
let agvDemand = { load: true, unload: true };

function bindAgvNav(eq, nav, hookName, onFrame) {
  const av = AGV; // 设备关节参数(驱动轮半径/指示灯脉动等)
  let wheelRoll = 0; // 驱动轮累计滚动角(停车即停转,速度联动)
  eq.setIdle((t, delta) => {
    const ns = nav.update(delta, { demand: agvDemand }); // 推进导航(巡航/装卸/避让);需求驱动见上方 agvDemand
    // ① 位置/朝向:沿导航路径位姿(车头朝行进方向 ry)
    eq.root.position.x = ns.pose.x;
    eq.root.position.z = ns.pose.z;
    eq.root.rotation.y = ns.pose.ry;
    // ② 驱动轮滚动:行驶距离 / 轮半径(速度联动,停车即停转)
    wheelRoll += (ns.speed / av.wheels.driveR) * delta;
    eq.joints.drives.forEach((wd) => {
      wd.rotation.y = wheelRoll;
    });
    // ③ 万向轮转向:行驶中巡线微调(前后轮反向),停车回正
    eq.joints.casters.forEach((cg, i) => {
      const dir = i >= 2 ? 1 : -1;
      cg.rotation.y = ns.speed > 0.01 ? dir * av.idle.casterTurn * Math.sin(t * 0.6) : 0;
    });
    // ④ 货叉:装卸动作节拍驱动(高位→低位→举升)
    eq.joints.fork.position.y = ns.forkH;
    // ⑤ 负载显隐:取货后载货 / 放货后空载(与装卸动作联动)
    eq.joints.loadGroup.visible = ns.loadVisible;
    // ⑥ 雷达/激光束/灯效(保留原有效果;避让等待时黄灯频闪示意让行)
    eq.joints.radar.rotation.y = t * av.idle.radarSpin; // 雷达扫描头旋转(激光导航定位)
    eq.joints.beam.material.emissiveIntensity = 1.2 + 0.4 * Math.sin(t * av.idle.beamPulse); // 激光束脉动
    const blinkRate = ns.waiting ? 10 : av.idle.blink; // 避让时灯效加速(警示让行)
    eq.joints.lampG.scale.y = 0.7 + 0.3 * Math.sin(t * blinkRate); // 绿色运行灯脉动
    eq.joints.frontLights.forEach((m) => {
      m.emissiveIntensity = 1.2 + 0.8 * Math.sin(t * blinkRate); // 蓝色运行灯闪烁
    });
    // ⑦ 调试钩子(自动化验证:位姿/速度/动作/避让/货叉;AGV-01 兼容旧探针格式)
    if (hookName) {
      window[hookName] = {
        dist: +ns.dist.toFixed(2),
        pose: { x: +ns.pose.x.toFixed(2), z: +ns.pose.z.toFixed(2), ry: +ns.pose.ry.toFixed(3) },
        speed: +ns.speed.toFixed(2),
        waiting: ns.waiting,
        action: ns.action,
        forkH: +ns.forkH.toFixed(3),
        loadVisible: ns.loadVisible,
      };
    }
    if (onFrame) onFrame();
  });
}
bindAgvNav(agv, agvNav, '__AGV_NAV__'); // AGV-01(南道)
// AGV-02(北道):导航映射后刷新车队快照钩子(AGV-02 在设备序列表尾、晚于
// AGV-01 推进,保证 __AGV_FLEET__ 内两车均为当帧最新;T-086 无头验证用)。
bindAgvNav(agv2, agvNav2, null, () => {
  window.__AGV_FLEET__ = agvFleet.snapshot();
});
window.__AGV_NAV2__ = agvNav2; // T-089 无头验证:直读 AGV-02 导航状态/驱动动线测试
window.__AGV_NAV1__ = agvNav; // T-118 无头验证:直读 AGV-01 导航状态/驱动任务类型测试(与 __AGV_NAV2__ 对称)

// ---------- 主循环 ----------
// 用 THREE.Timer(r185 起 Clock 弃用)计时;connect(document) 启用页面可见性保护,避免切后台产生大时间步
const timer = new THREE.Timer();
timer.connect(document);
let lastT = 0; // 上一帧时间(粒子/物理增量用)
let liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟(仅非暂停累加 rawDelta / 1x);工人·CCTV·指示环相位用它,暂停即几何静止

// T-035 全设备统一驱动列表:主循环只调 eq.update(delta),动画由设备自管
// (切割机/AGV 原生 Equipment,其余经 wrapEq 包装;后续里程碑可让设备原生继承 Equipment)
const equipments = [cutting, breaktab, agv, agv2, loading, edging, lasermark, measuring, washing, edgedown, uptable, furnace, quench, downTable, hstfurnace, vwash, deedgem, iglight, igpress, glue, igflip, igout, butylcoat, molsieve, bender, drill, argonFill, lamTrim, lamwash, lamination, transfer, vacpress, autoclave, asrs, crane, charger];

// ---------- T-067 自动导览模式(30 秒开场镜头序列:全厂鸟瞰 → 钢化线特写 → 数据看板) ----------
// PLAN.md §7.1 演示策略第 1 条"30 秒自动导览开场,先声夺人":页面加载 startDelay 后自动播放,
// 三个镜头依次推进(easeInOutCubic 缓动),播完停在末关键帧(数据看板收尾机位)并自动结束,
// 控制权交还用户(演示控制台 ⌂ 复位 / 自由拖拽皆可);
// 交互优先:用户拖拽/缩放(controls 'start')或按 Esc → 立即 stop()(导览不打扰演示);
// 时间走真实时间(与 T-063 日景夜景同语义 —— 暂停仿真不影响镜头);
// 镜头姿态经关键帧纯函数计算(组件 src/fx/auto-tour.js,node 可测),参数集中 AUTOTOUR 段。
const autoTour = createAutoTour({ camera, controls, settings: AUTOTOUR });

// ---------- T-068 多视角预设(一键飞往讲解机位:鸟瞰 / 产线跟随 / 设备特写 / 驾驶舱) ----------
// 复用 T-067 关键帧插值(两关键帧飞行:当前姿态 → 目标预设,easeInOutCubic 平滑运镜),
// 组件 src/fx/view-presets.js(node 可测),参数集中 VIEWPRESETS 段;
// 与导览互斥:flyTo 先停导览;飞行中导览被启动则飞行自动让位(update 检测);
// 用户拖拽/缩放或按 Esc → 同时停导览与飞行(交互优先,镜头系统不互相覆盖);
// 时间走真实时间(与 T-063/T-067 同语义 —— 暂停仿真不影响运镜)。
const viewPresets = createViewPresets({ camera, controls, settings: VIEWPRESETS, tour: autoTour });

// ---------- T-069 设备聚焦(点击设备 → 飞近 + 高亮 + 信息卡) ----------
// 复用 T-067 关键帧插值(两关键帧飞行:当前姿态 → 设备目标姿态,easeInOutCubic 平滑靠拢),
// 组件 src/fx/device-focus.js(node 可测),参数集中 DEVICEFOCUS 段(每台设备 h/dist 可配);
// 点击设备(经 handleDevicePick,见 T-049 点击拾取处)→ 飞近 + T-049 监控指示环高亮 + 参数面板信息卡;
// 三镜头系统互斥:focus 先停导览与多视角;聚焦飞行中导览/多视角被启动则自动让位(update 检测);
// 用户拖拽/缩放或按 Esc → 同时停三个镜头系统(交互优先,不互相覆盖);
// 时间走真实时间(与 T-063/T-067/T-068 同语义 —— 暂停仿真不影响运镜)。
// T-085 聚焦讲解模式到达计数(调试钩子:自动化验证 onArrive 真实链路 —— 点击聚焦 → 飞行自然到达 → 触发一次)
let focusArriveCnt = 0;
// U-11-05 设备面板 3D 锚定:每帧投影复用向量(零分配,避免主循环 GC 抖动)
const anchorW = new THREE.Vector3();
const anchorNdc = new THREE.Vector3();
const deviceFocus = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, tour: autoTour, viewPresets,
  // T-085 聚焦讲解模式:飞行自然到达后,参数面板"工艺 · "说明行高亮呼吸 flashMs 毫秒
  // (观众先读工艺再看数据;中途取消/点空白不触发 —— 只有真正聚焦到位才讲解)
  onArrive: (devKey) => { focusArriveCnt += 1; devicePanel.flashDesc(DEVICEFOCUS.flashMs); } });
window.__FOCUS_ARRIVE__ = { get count() { return focusArriveCnt; } };
controls.addEventListener('start', () => { cameraDragging = true; autoTour.stop(); followFlow.stop(); viewPresets.stop(); deviceFocus.stop(); alarmFocus.userActed(); });
controls.addEventListener('end', () => { cameraDragging = false; cameraDragEndAt = performance.now(); }); // 用户开始拖拽/缩放 → 退出镜头系统 + 暂停自动聚焦(U-11-09 用户主导)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { autoTour.stop(); followFlow.stop(); viewPresets.stop(); deviceFocus.stop(); } // Esc 随时退出镜头系统(输入框打字不受影响)
});
if (AUTOTOUR.enabled) {
  // 开场自动播放(延迟 startDelay 秒,等 boot 元素移除、首帧渲染完成)
  // T-197 分帧加载:定时器从"脚本求值时"起算会落在装配窗口内(boot 未除、animate 未启),
  //   改为锚定 bootDone:首帧渲染完成后才起算 startDelay,时序语义与同步装配版一致。
  setTimeout(() => { bootDone(); setTimeout(() => autoTour.start(), (AUTOTOUR.startDelay || 0) * 1000); }, (AUTOTOUR.startDelay || 0) * 1000);
}
window.__AUTOTOUR__ = autoTour; // 调试钩子(自动化验证:播放态/导览时间/段推进/终止/按钮)

// T-132 全流程跟随演示:复用 T-067 createAutoTour 关键帧引擎(poseAt/easeInOutCubic 零新相机
// 数学),仅替换关键帧为 FOLLOW_FLOW(沿真实工艺流向逐站运镜 + 阶段字幕)。与 autoTour 共用
// 引擎、互不兼容(点击跟随先停开场导览;拖拽/Esc 退出镜头系统时两者皆停)。
const followFlow = createAutoTour({ camera, controls, settings: FOLLOW_FLOW });
window.__FOLLOWFLOW__ = followFlow; // 调试钩子(自动化验证:播放态/阶段推进/字幕/终止)
window.__FOLLOWFLOW_CFG__ = FOLLOW_FLOW; // 配置钩子(自动化验证关键帧数量/caption)

// ---------- T-070 生产演示剧本(一键执行"启动订单 → 玻璃流转 → 出库 → KPI 变化") ----------
// PLAN.md §7.3"交互式演示剧本":演示者点一下「剧本」按钮,系统自动按阶段序列执行 ——
// 复位开场 → 下达演示订单 PO-004 → 追踪订单玻璃(黄环高亮)→ 30x 快进让玻璃沿产线流转
// → 恢复 1x 定格讲解(订单已完工出库,KPI 产量/能耗/OEE 已跳动)。
// 组件 src/fx/demo-script.js(node 可测,零 THREE 零 DOM):阶段序列按真实时间推进,
// 动作由本文件注入(复位/下单/追踪/改速/收尾) —— 模块只编排时序不感知业务实现;
// 剧本播放中演示控制台「剧本」按钮橙底高亮,再点停止;播放中重置(↺)自动停止。
const demoScript = createDemoScript({
  settings: DEMOSCRIPT,
  actions: {
    // ① 复位:全厂回到开场(1x 播放 + 初始态,与 ↺ 重置按钮同源);先停全部镜头系统
    //    (剧本期间不抢相机,导览/飞行/聚焦若在播先停,防下帧覆写镜头)
    reset: () => { autoTour.stop(); viewPresets.stop(); deviceFocus.stop(); clock.reset(); },
    // ② 启动订单:下达演示订单 PO-004(订单看板新增一行"生产中");批次按钮同步重建
    order: () => {
      const o = scheduler.placeOrder(
        { id: DEMOSCRIPT.order.id, customer: DEMOSCRIPT.order.customer, type: DEMOSCRIPT.order.type, items: DEMOSCRIPT.order.items },
        { at: glassFlow.time }
      );
      changeover.notifyOrderPlaced(o, glassFlow.time); // U-04 换型:与上一订单差异 → 换型锁 + 交期顺延
      tracePanel.setOrders(scheduler.orders.map((o) => o.id)); // 追踪面板批次按钮加入 PO-004
    },
    // ③ 追踪订单:黄环高亮 PO-004 玻璃在厂内位置(卖点镜头:玻璃流转可视化)
    trace: () => { pieceTrace.setOrder(DEMOSCRIPT.order.id); },
    // ④ 30x 快进:玻璃沿产线加速流转(切割→磨边→清洗→钢化→中空→成品出库)
    speed30: () => clock.setSpeed(30),
    // ⑤ 收尾:恢复 1x 定格讲解(出库完成 + KPI 已跳动)
    done: () => { clock.setSpeed(1); },
  },
});
window.__DEMOSCRIPT__ = demoScript; // 调试钩子(自动化验证:播放态/阶段推进/说明/剩余阶段)

// ---------- T-087 按钮音效反馈(附录 A 收官:可听的操作确认) ----------
// 组件 src/fx/sound-fx.js(纯逻辑可测 + 工厂):Web Audio 程序化合成短促"滴"声,
// AudioContext 惰性创建(首次点击手势内创建/resume,符合浏览器自动播放策略),
// 无 AudioContext 环境(离线/低端机)静默降级绝不报错;30ms 防抖防快速连点爆音。
// 开关:演示控制台第 9 个按钮「音效」(data-act="sound")点按切换,on 高亮;
// 全局委托:任意 button 点击(鼠标或键盘回车/空格激活)发声 —— 演示控制台 8 按钮
// + 后期/相机/多视角/日夜/档位 5 控制条按钮统一"点击即确认",音效开关按钮自身
// 双向都"滴"一声(开/关都有可听反馈,避免"关了没感觉/开了没确认")。
const soundFX = createSoundFX({
  createCtx: () => {
    // 浏览器 Web Audio 上下文(惰性创建;不支持时返回 null → 静默降级)
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    return AC ? new AC() : null;
  },
  settings: SOUNDFX,
  alarmSettings: ALARMSOUND, // T-097 报警声音(SCADA 听觉告警;独立音型参数集中 ALARMSOUND 段)
});
window.__SOUNDFX__ = soundFX; // 调试钩子(自动化验证:开关/音型参数/AudioContext 就绪)
document.addEventListener('click', (e) => {
  if (!e.target.closest('button')) return; // 只对按钮点击发声(输入框/面板空白不响)
  const st = soundFX.snapshot();
  if (e.target.closest('[data-act="sound"]') || st.enabled) soundFX.click();
});

// ---------- T-066 演示控制台(右下角,自 T-045 时钟控制条升级) ----------
// 工业深色风与左下"玻璃流转"看板呼应;按钮:播放/暂停、1x/5x/30x 倍率、重置、相机复位、
// 自动导览(第 7 个,T-067:重播/停止 30 秒开场镜头序列);
// 中央显示仿真时间(HH:MM:SS —— 30x 时 1 秒真实时间 = 30 秒仿真时间,"时间飞跑"直观)。
// 相机复位:一键回到初始鸟瞰机位(相机 (60,42,60) 注视厂区中心,OrbitControls 目标 (0,4,0)),
// 演示中途拖拽/缩放后恢复讲解机位;组件 src/ui/control-bar.js(createControlBar,纯逻辑可测 + DOM 装配)。
const demoConsole = createControlBar({ clock, camera, controls, tour: autoTour, follow: followFlow, followFlowCfg: FOLLOW_FLOW, viewPresets, deviceFocus, script: demoScript, sound: soundFX, postfx, cameraFX, dayNight, quality });

// ---------- T-073 截图/演示帧标记辅助(纯净演示帧:一键隐藏全部 UI + 帧标记条) ----------
// 演示/录屏/截图时按 U(经 T-071 快捷键体系分发,见下方 actions.screenmark)隐藏全部
// UI 面板/控制条/浮层/引导层,只留纯净 3D 画面 + 右上角轻量"演示帧标记条"
// (● 纯净演示帧 + 仿真时间,录屏帧一眼可辨);再按 U 恢复(各元素显隐状态逐一还原,
// 设备面板/帮助浮层"打开中"不丢状态)。地址加 ?clean=1 加载即进入纯净帧模式
// (自动化截图/录帧直接用,同时引导层不自动弹出 —— 见下方 onboardGuide auto:false)。
// 组件 src/ui/screen-mark.js(纯逻辑可测 + DOM 装配),隐藏根元素 id 表集中 SCREENMARK.roots。
const cleanBoot = typeof location !== 'undefined' && SCREENMARK.cleanParam
  ? new RegExp(`[?&]${SCREENMARK.cleanParam}=1(?:&|$)`).test(location.search)
  : false; // ?clean=1:加载即纯净帧模式(截图/录帧),引导层不自动弹出
// U-14 ⑥-1/⑥-2:纯净演示帧(U / ?clean=1)联动 Sprite 型 3D 标识牌一键全隐 ——
// 复用 screen-mark.js 既有 onToggle 钩子,不新增快捷键(KEYHINTS 表零改动),
// 退出时按缓存逐位还原各牌原显隐态(原本隐藏的牌子仍隐藏)。
// ⑥-2:联动开关与键位改由事实源 pureFrameLabelSpec() 派生(原为硬编码接线),
// 统计 / 重排钩子供真机探针核对「同时可见 ≤6」与视距 LOD。
const labelPureSpec = pureFrameLabelSpec();
const screenMark = createScreenMark({
  settings: SCREENMARK,
  clock,
  onToggle: (pure) => setLabelSpritesHidden(pure && labelPureSpec.enabled),
});
window.__SCREENMARK__ = screenMark; // 调试钩子(自动化验证:纯净态/隐藏数/标记条/快捷键)
window.__LABELGOV__ = {
  setHidden: setLabelSpritesHidden,
  snapshot: labelSpriteSnapshot,
  stats: labelGovernanceStats,
  update: updateLabelGovernance,
  pureFrameKey: labelPureSpec.key,
  pureFrameEnabled: labelPureSpec.enabled,
  toneStats: labelToneStats,
  toneSpec: labelToneSnapshot(),
}; // ⑥-2 调试钩子(台账 / 可见数 / 上限 / 重排 / 纯净帧规格);⑥-3 增样式治理统计与规格快照

// ---------- U-11-01 展厅模式(X 键一键净屏演示,与 T-073 screenmark 互补) ----------
// screenmark(U)是"录屏/截图"用:隐藏全部 + 右上角演示帧标记条,JS 逐元素还原;
// showroom(X)是"展厅/大屏演示"用:body.showroom 类 + CSS 隐藏四向 chrome 与全部
// 数据面板(列表与 SCREENMARK.roots 同口径),保留右下角微缩把手(点按/X/Esc 退出)
// + 光标隐藏,场景可视区 ≥99%;退出移除类即整体还原,可与 screenmark 叠加互不干扰。
// 解决 O-08(无"展厅/演示模式",无法一键净屏)。
const showroom = createShowroomMode({ settings: { enabled: true, key: 'X', roots: SCREENMARK.roots } });
window.__SHOWROOM__ = showroom; // 调试钩子(自动化验证:净屏态/隐藏数/把手/光标)

// ---------- T-138 统一帮助系统(合并 T-071 快捷键提示 + T-072 首次引导 为单一浮层 #keyhelp) ----------
// 组件 src/ui/help-system.js:纯逻辑复用 onboard-guide.js / shortcut-hints.js(保持 node 冒烟
// 零改动);单一浮层承载"欢迎 + 核心操作引导 + 鼠标操作 + 全部快捷键 + 当前激活高亮",
// 首次进入自动显示,之后 H 键随时唤起 —— 两处不再重复;键位表集中 KEYHINTS / ONBOARD 段;
// 动作由本文件注入(与演示控制台按钮同源),输入框聚焦时全部不响应;
// 兼容钩子:window.__HELP__ / 别名 window.__KEYHINTS__ / window.__GUIDE__(旧探针零改动)。
const helpSystem = createHelpSystem({
  guideSettings: ONBOARD,
  keySettings: KEYHINTS,
  storage: typeof localStorage !== 'undefined' ? localStorage : null,
  actions: {
    toggle: () => clock.togglePause(), // 空格:播放/暂停(与 ⏸ 按钮同源)
    reset: () => { clock.reset(); if (demoScript) demoScript.stop(); }, // R:重置(与 ↺ 按钮同语义:先复位再停剧本)
    tour: () => { if (autoTour) autoTour.toggle(); }, // E:自动导览重播/停止
    follow: () => { if (autoTour) autoTour.stop(); if (followFlow) followFlow.toggle(); }, // G:全流程跟随演示(先停开场导览,再 toggle 跟随)
    script: () => { if (demoScript) demoScript.toggle(); }, // Q:生产演示剧本一键播放/停止
    flyTo: (id) => { deviceFocus.stop(); viewPresets.flyTo(id); }, // 1-4:飞往多视角预设(与多视角控制条点击同源,先停设备聚焦)
    screenmark: () => screenMark.toggle(), // U:纯净演示帧(隐藏/恢复全部 UI,截图录屏)
    showroom: () => showroom.toggle(), // X:展厅模式(一键净屏演示,再按退出;屏角把手/Esc 亦可)
    furnaceLift: () => furnaceLift.toggle(), // K:钢化炉上炉体升降(维护示意,看辊道与发热丝)
    edgeLineLift: () => { washLift.toggle(); edgeLift.toggle(); }, // L:磨边线设备开盖(清洗机/磨边机剖视,看刷辊/风刀/磨轮)
    autoclaveDoor: () => toggleAutoclaveDoor(), // A:高压釜快开门联锁演示(锁环解锁 + 联锁臂收回,压力门控)
  },
  afterAction: () => demoConsole.syncUI(),
  onDone: () => helpSystem.markInteracted(),
  force: typeof location !== 'undefined' && /[?&]guide=1\b/.test(location.search),
  auto: !cleanBoot, // ?clean=1 纯净帧模式:引导不自动弹出(截图/录帧零打扰;open() 仍可手动唤起)
});
window.__HELP__ = helpSystem; // T-138 统一帮助调试钩子
window.__KEYHINTS__ = helpSystem; // 兼容钩子(自动化验证:提示条文本/帮助开关/键位表/淡隐/高亮)
window.__GUIDE__ = helpSystem; // 兼容钩子(自动化验证:引导显示/步骤内容/记忆读写/开关)

// ---------- T-082 帮助浮层动态高亮(易用性改进:按 H 时当前激活功能键位一目了然) ----------
// 每 500ms 汇总各模块"当前激活状态"→ 键位数组 → updateHighlights;
// 浮层关闭时仅记录、打开即应用 —— 演示者按 H 立刻知道"系统正在跑什么、按哪个键可停"。
function collectActiveKeys() {
  const keys = [];
  if (!clock.paused) keys.push('Space'); // 仿真运行中(空格 = 暂停)
  if (autoTour && autoTour.isActive()) keys.push('E'); // 自动导览进行中
  if (followFlow && followFlow.isActive()) keys.push('G'); // 全流程跟随演示进行中
  if (demoScript && demoScript.isActive()) keys.push('Q'); // 演示剧本进行中
  const vp = viewPresets ? viewPresets.snapshot() : null;
  if (vp && vp.currentId) {
    const idx = (VIEWPRESETS.presets || []).findIndex((p) => p.id === vp.currentId);
    if (idx >= 0 && idx < 4) keys.push(String(idx + 1)); // 1-4 多视角机位
  }
  const dn = dayNight.snapshot();
  if (dn && dn.mode === 'night') keys.push('N'); // 夜景
  const ps = postfx.snapshot();
  if (ps) {
    if (ps.enabled) keys.push('P');
    if (ps.bloom && ps.bloom.enabled) keys.push('B');
    if (ps.ssao && ps.ssao.enabled) keys.push('O');
    if (ps.taa && ps.taa.enabled) keys.push('T');
  }
  const cf = cameraFX.snapshot();
  if (cf) {
    if (cf.vignette && cf.vignette.enabled) keys.push('V');
    if (cf.bokeh && cf.bokeh.enabled) keys.push('F');
  }
  return keys;
}
setInterval(() => helpSystem.updateHighlights(collectActiveKeys()), 500);

// ---------- T-072 首次进入操作引导(已并入 T-138 统一帮助系统 help-system.js) ----------
// 欢迎 + 4 步核心操作现随 #keyhelp 单一浮层首访自动显示,点「开始体验」写入记忆;
// 旧调试钩子 __GUIDE__ 已别名指向 helpSystem(见上方 T-138 统一帮助系统),探针零改动。

// ---------- T-138 统一控制栏:替代原演示控制台 + 5 条控制条 ----------
// 全部播放/视角/画面控制收归 #controlbar(演示/视角/画面三组),相机类操作从 4 处
// 碎片收拢到视角组,消除散落重复;P/B/O/T/V/F/N 快捷键统一收归控制栏内部处理。
await frameYield("正在装配交互界面…"); // T-197 分帧⑧d:交互层拾取/悬停/辨识监听绑定完成
//   (此后至文件尾无"监听器引用更晚声明 const"的形态;拾取监听器 L3218 与其引用的
//    deviceFocus 之间保持同步,未插让出点 —— 见 frameYield 定义处纪律①)
const cRoot = demoConsole.root;
cRoot.style.position = 'static';
cRoot.style.left = cRoot.style.top = cRoot.style.right = cRoot.style.bottom = 'auto';
cRoot.style.zIndex = 'auto';
cRoot.style.margin = '0';
cRoot.style.transform = ''; // P0-2:清掉 fixed 居中残留的 translateX(-50%),防 dock 内左移越界
shell.bottomDock.appendChild(cRoot);
// 启动即应用默认性能档并同步所有控制栏高亮;T-196 低配自动降档:弱设备以"低"档起步
quality.apply(_autoTier || QUALITY.default);
demoConsole.syncQuality();
demoConsole.syncPostFX();
demoConsole.syncCameraFX();
demoConsole.syncDayNight();
demoConsole.syncViewPreset();
demoConsole.syncUI();

// 调试钩子(自动化验证:各子系统快照/方法可查可调)
window.__POSTFX__ = postfx;
window.__CAMERAFX__ = cameraFX;
window.__VIEWPRESETS__ = viewPresets;
window.__DEVICEFOCUS__ = deviceFocus;
Object.defineProperty(window.__DEVICEFOCUS__, 'ringVisible', { get: () => monitorRing.visible });
window.__DAYNIGHT__ = {
  snapshot: () => dayNight.snapshot(),
  toggle: () => dayNight.toggle(),
  setMode: (m) => dayNight.setMode(m),
  worklightBase: () => dayNight.worklightBase(),
  sceneBg: () => scene.background.getHex(),
  fogColor: () => (scene.fog ? scene.fog.color.getHex() : -1),
  envIntensity: () => scene.environmentIntensity,
  rendererExposure: () => renderer.toneMappingExposure,
  sunIntensity: () => lights.sun.intensity,
  hemiIntensity: () => lights.hemi.intensity,
  skylightsIntensity: () => lights.skylights[0].intensity,
  worklightLive: () => lights.indoorLights[0].intensity,
};
window.__QUALITY__ = quality;

// T-077 帧率实测钩子(性能达标实测):fpsMeter 每帧在 animate() 末尾 tick,
// __FPS__ 即其工厂实例(读 snapshot():窗口 fps / 累计 avg / 极值;三档切换后
// 各采样一段窗口,验证"档位机制生效"并产出 docs/performance-report.md 实测数据)
const fpsMeter = createFpsMeter({ settings: { windowSec: 1 } });
window.__FPS__ = fpsMeter;

// ?clean=1(T-073 纯净帧模式):所有 UI 装配完成后再进入纯净帧 —— 此时全部根元素
// 已挂载(含五个效果/性能/运镜控制条),隐藏干净;引导层 auto:false 零创建(见上),
// 画面即纯 3D + 右上角演示帧标记条,自动化截图/录帧直接 open ?clean=1 即可。
if (cleanBoot) screenMark.toggle();

// 控制条 UI 同步已内聚到 T-066 演示控制台组件(demoConsole.syncUI):
// 倍率高亮 / 播放暂停图标 / 仿真时间;主循环节流刷新调用,
// 外部(自动化 __CLOCK__)直接改时钟状态后 UI 也保持一致。

// T-048 钢化炉热电偶数显屏联动:4 个炉顶数显屏重绘为当前温度(与温度曲线同源,
// "读数 = 曲线末端值")—— 3D 场景里读数实时变化,数据孪生第三块拼图;
// 0.25s 节流调用(与面板刷新同节奏),CanvasTexture.needsUpdate 触发 GPU 重传。
function syncFurnaceDisplays(snap) {
  const ds = furnace.joints.displays;
  if (!ds) return;
  ds.forEach((d, i) => {
    drawTempCanvas(d.cv, `${Math.round(snap.zones[i].cur)}℃`);
    d.tex.needsUpdate = true;
  });
}

// T-045 全局重置回调(clock.reset() 时按注册顺序执行):
// 设备动画相位 / 在制玻璃 / 订单队列 / 辊道 / AGV / 堆垛机 / 磨削包络全部回到
// 初始;切割台面玻璃与工位玻璃由主循环状态联动自动隐藏(无需单独处理)。
// lastT 归零防重置后首帧大 delta;时钟自身恢复 1x 播放(simTime 归零)。
clock.onReset(() => {
  equipments.forEach((eq) => eq.reset()); // 全部设备本地时间归零(T-035 基类)
  liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟随重置归零(与设备本地时间同语义,重置后定帧可复现)
  glassFlow.reset(); // 状态机清空在制,恢复初始批次 + 演示分布铺开
  scheduler.reset(glassFlow); // 订单队列回到 3 笔模板错峰排队
  // U-04 换型引擎随重置清空 + 回填(前 3 笔豁免,新开工无换型)
  changeover.reset();
  scheduler.orders.forEach((o) => changeover.notifyOrderPlaced(o, o.createdAt));
  qcChain.reset(); // U-07 质检统计随重置清空(新开工无质检记录)
  shipping.reset(); // U-08 发运统计随重置清空(新开工无集货/发运单)
  schedule.reset(); // U-09 班次引擎随重置清空(仿真时间归零,交接班记录清空)
  // U-09 重置时恢复班制系数基线(仿真时间归零 → 回到白班)
  dayNight.applyShiftLightMul(1);
  workerSystem.setShiftVisibility(1);
  // S-04 重置时清空设备节拍绑定(所有工人回归待机姿态)
  workerSystem.setLinkedActivity({});
  // U-14/A5 第 2 轮:巡检动线随仿真时间归零回到起点(里程基准清零,防首帧步态突跳)
  _lastPatrolDist = 0;
  if (inspectorWorker) inspectorWorker.stepGait(0, false, 1);
  agvNav.setSpeedMul(1);
  agvNav2.setSpeedMul(1);
  energySim.setEnergyBaseMul(1);
  conveyor.reset(); // 辊道视觉玻璃清空回收
  finishedCarry.reset(); // T-152 成品承运小车清空回收
  finishedWms.reset(); // U-12 批①⑥ WMS 看板动态计数随重置清零(最近入库行恢复静态文案)
  _lastDeliveredFed = 0; // U-12 批② pushFeed 对账游标随重置归零
  edgeEnv.reset(); // 磨削/水雾负荷归零
  agvNav.reset(); // AGV-01 回到起点巡航(高位空载)
  agvNav2.reset(); // AGV-02 回到北道起点巡航(T-086 多车调度,错峰里程复原)
  stackerOp.reset(); // 堆垛机回到首任务 retrieve
  kpiSim.reset(); // T-046 KPI 全部归零(产量/能耗/速率/OEE 回初始)
  tempSim.reset(); // T-048 温度曲线回热态欠温开场(历史清空,随后平滑趋近设定)
  deviceMonitor.reset(); // T-049 设备监控运行时间归零(面板显示 00:00:00,随后重新累计)
  alarmCenter.reset(); // T-050 报警系统清空(事件/计数/注入定时回初始)
  alarmRing.visible = false; // 红色报警环隐藏(无未恢复报警)
  if (devicePanel.isOpen() && activeDev) devicePanel.refresh(deviceMonitor.snapshot(activeDev)); // 选中设备面板立即刷新
  linePanel.refresh(lineStatusSim.snapshot({ perState: {} })); // T-047 看板立即回待料态(0.25s 节流块随后跟进真实分布)
  orderPanel.refresh(orderBoard.snapshot({ orders: scheduler.orders, flow: glassFlow })); // T-051 订单看板立即回初始交期
  energySim.reset(); // T-052 能耗分析全部归零(累计/历史清空,气水回基础值)
  energyPanel.refresh(energySim.snapshot()); // 能耗面板立即回初始仪表(0.25s 节流块随后跟进真实分布)
  pieceTrace.clear(); // T-053 片级追踪清空(3D 标记由 updateTraceMarkers 自然隐藏)
  tracePanel.refresh(pieceTrace.snapshot({ flow: glassFlow }), SIM.trace); // 追踪面板回未追踪态
  tracePanel.setOrders(scheduler.orders.map((o) => o.id)); // 批次按钮重建(订单模板重置后)
  deviceFaultReset(); // I-05 设备故障态重置(所有 emissive glow 归零)
  lastT = 0; // 帧基准归零(防重置后首帧把旧 elapsed 当增量)
  simPanelT = 0; // 看板节流计时归零
  envMon.reset(); // T-148 合片室温湿度重置(漂移归零,数值回设定点)
  envMonLastT = 0; // 刷新节流计时归零
  glueLevel.reset(); // T-149 打胶机 A/B 桶液位重置(回满)
  if (glue.joints.levelA && glue.joints.levelB) {
    glue.joints.levelA.fluid.scale.y = 1.0;
    glue.joints.levelB.fluid.scale.y = 1.0;
  }
  demoConsole.syncUI(); // 演示控制台立即同步(1x / 播放 / 00:00:00)
});

// T-045 时钟调试钩子(自动化验证:speed / paused / simTime 可查,setSpeed /
// togglePause / reset 可直接调用;与 __GLASS_SIM__ 同模式暴露实例)
window.__CLOCK__ = clock;

// T-066 演示控制台调试钩子(自动化验证:复位目标/当前视角/时钟状态/按钮数,
// resetView 可直接调用 —— 探针先改 camera.position 再复位断言回到初始机位)
window.__DEMOCONSOLE__ = demoConsole;
// 相机/控制引用钩子(T-066 探针模拟"拖拽后复位"用;与 __SCENE__ 同模式)
window.__CAMERA__ = camera;
window.__CONTROLS__ = controls;

// T-049 设备监控:每帧采集全设备实时参数(读设备关节/仿真模块,与全厂仿真严格
// 同源 —— 磨轮转速 ← 磨削负荷包络插值、炉温 ← tempSim.cur(与 T-048 曲线/数显屏
// 同源)、AGV 速度/任务 ← agvNav、堆垛机 ← stackerOp、在制 ← 状态机 perState;
// 演示级波动参数(胶温/压力/风速等)用 sin 慢漂移,数据"在眼前变化"且可复现)。
let st = null; // 最近一次状态机统计(模块级;主循环每帧赋值,collectDevRaw 采集用)
let t = 0; // 当前帧真实 elapsed(模块级;collectDevRaw 演示波动相位用)
// U-05 钢化厚度加权吸热负荷:遍历钢化在制玻璃,每片按厚度折算系数(相对 5mm),
// 累计 ÷ 满炉容量 16 —— 厚玻璃吸热多 → 炉温微降(与温度曲线真实联动)。
function temperLoadOf() {
  let sum = 0;
  for (const id of glassFlow.order) {
    const p = glassFlow.pieces.get(id);
    if (p && p.state === 'TEMPERING') sum += procParams.temperLoad(p.type.thickness);
  }
  return sum;
}

function collectDevRaw() {
  const ps = st.perState;
  const n = (s) => ps[s] || 0;
  const ts = tempSim.cur; // 炉温各区当前值(与 T-048 温度曲线/数显屏同源)
  const tsSet = SIM.tempCurve.temps;
  // B-5 修复(2026-09-29,§2.6「仿真逻辑失真」):炉温超限报警阈值(℃)。
  //   原硬编码 +15℃ ≫ 本模型炉温的**正向**偏差上限 —— 曲线由 wave.amp(6℃)+
  //   noise.amp(0.75℃)≈6.75℃ 为理论峰值(load.dip 9℃ 只往下拉),实测(reset 后
  //   30Hz 推进):空炉 1h 峰值 ≈5.4℃、满炉 ≈-2.1℃、真实负载 3h 峰值 ≈4.5℃
  //   → 原 +15℃ 报警几乎永远不可能触发,形同虚设(报警规则见 DEVICE_DEFS.furnace)。
  //   改用具名常量 4℃:高于常态偏差带(带载典型 ≤2.1℃)、低于模型可达峰值
  //   → "波峰 + 低载"时能真实触发(实测 3h 约 1.4% 分区采样超限),报警恢复可用。
  //   (若后续调整 tempCurve.wave/noise 幅值,请同步复核本阈值。)
  const TEMP_OVER_MARGIN = 4;
  const es = SIM.edging;
  const rpm = (rad) => (rad * 60) / (Math.PI * 2); // rad/s → 转/min(面板展示)
  // U-05 工艺参数采集:高压釜当前阶段(三段曲线循环)+ 充氩浓度(工艺参数表)
  // B-6 修复:高压釜工艺由**夹胶线在制数**驱动 —— 空载(无玻璃在夹胶线/釜内)时
  //   工艺停在"待机",不再空釜循环跑升压/保温/泄压(见 process-params.autoclaveStageAt)。
  const procAutoStage = procParams.autoclaveStageAt(glassFlow.time, n('夹胶'));
  const procArgon = procParams.argonPct(null);  return {
    cutting: { active: n('切割') > 0, params: {
      cutSpeed: 3.6 + 0.3 * Math.sin(t * 0.7), // 刀头速度 m/min(演示微波动)
      workCount: n('切割') } },
    breaktab: { active: n('切割') > 0, params: {
      rodMm: Math.round(breaktab.joints.rods.position.y - (BREAKTABLE.frame.topY - BREAKTABLE.rods.barH - 0.06)) * 100, // 顶杆升程(读关节实时值,mm)
      ramDropMm: Math.round(-breaktab.joints.ram.position.y * 1000), // 顶升横梁压距(MP-02,mm)
      workCount: n('切割') } },
    loading: { active: n('待切割') > 0, params: {
      cycleRate: 60 / LOADING.idle.cycle.speed, // 分片节拍 次/min(由节拍周期推导)
      workCount: n('待切割'),
      stockQty: rawStock.inventoryOf(SHEET_CATALOG[0]), // U-06 原片库存(主流大板规格)
      utilPct: Math.round(rawStock.consumptionUtilization() * 100), // A4 第 5 轮:原片利用率 = 消耗口径(净用 ÷ 消耗原片面积,与排版口径一致)
    } },
    edging: { active: n('磨边') > 0, params: {
      wheelRpm: rpm(es.wheelSpin.idle + (es.wheelSpin.grind - es.wheelSpin.idle) * edgeEnv.spin), // 磨轮转速(负荷联动)
      mistPct: Math.round(edgeEnv.mist * 100), // 冷却水雾负荷
      workCount: n('磨边') } },
    lasermark: { active: n('切割') > 0, params: {
      markRate: 60 / LASERMARK.idle.cycleDur, // 打标节拍 次/min(由节拍周期推导)
      beamOn: window.__LASERMARK__ && window.__LASERMARK__.beam ? '刻码中' : '待机', // 激光工况(读节拍实时状态)
      workCount: n('切割') } }, // P0-5 前移至切割线:随「切割」态激活(切割后即时打码)
    washing: { active: n('清洗') > 0, params: {
      beltSpeed: SIM.conveyor.chains[0].segs[2].speed, // 清洗辊道段速(与 T-037 同源)
      brushRpm: rpm(WASHING.idle.brushSpin),
      workCount: n('清洗') } },
    edgedown: { active: n('磨边') > 0, params: {
      cycleRate: 60 / EDGEDOWN.idle.cycleDur, // 下片节拍 次/min(由节拍周期推导)
      swingDeg: window.__EDGEDOWN__ ? Math.round(Math.abs(window.__EDGEDOWN__.armY) * (180 / Math.PI)) : 0, // 悬臂摆角(读节拍实时状态)
      workCount: n('磨边') } },
    uptable: { active: n('待切割') > 0, params: {
      flipDeg: Math.abs(uptable.joints.flip.rotation.x) * (180 / Math.PI), // 翻板角度(读关节实时值)
      vacKpa: UPTABLE.flip.vac.spec.workKpa, // A1-1a 真空压力 kPa(官方 -70~-90,演示工作点)
      workCount: n('待切割') } },
    furnace: { active: true, params: {
      t1: ts[0], t2: ts[1], t3: ts[2], t4: ts[3], // 4 区温度(与温度曲线同源)
      loadPct: Math.round(tempSim.load * 100), // 炉内负荷
      tempOver: ts.some((v, i) => v > tsSet[i] + TEMP_OVER_MARGIN) ? 1 : 0, // 超限报警(阈值见上 TEMP_OVER_MARGIN;规则见 DEVICE_DEFS)
      workCount: n('钢化') } },
    quench: { active: n('钢化') > 0, params: {
      fanRpm: rpm(QUENCH.idle.fanSpin),
      workCount: n('钢化') } },
    downTable: { active: n('钢化') > 0, params: {
      cycleRate: 60 / (DOWNTABLE.idle.cycleSpeed / (Math.PI * 2)), // 卸片节拍 次/min
      workCount: n('钢化') } },
    vwash: { active: n('中空') > 0, params: {
      brushRpm: rpm(VWASH.idle.brushSpin),
      workCount: n('中空') } },
    deedgem: { active: n('中空') > 0, params: {
      wheelRpm: rpm(DEEDGE.idle.wheelSpin), // 除膜磨轮转速(0~2000rpm 语义)
      workCount: n('中空') } },
    iglight: { active: n('中空') > 0, params: {
      glowLx: Math.round((IGLIGHT.light.glow + IGLIGHT.idle.glowAmp * Math.sin(t * IGLIGHT.idle.glowFreq)) * 100) / 100, // 背光照度(相对强度 1.0~1.7)
      workCount: n('中空') } },
    igpress: { active: n('中空') > 0, params: {
      pressMpa: 0.8 + 0.12 * Math.sin(t * 1.1), // 压板压力 MPa(演示波动)
      gasState: igpressGas > 0.02 ? '充气中' : '待机', // T-101 氩气充气状态(读充气进度)
      argonPct: procArgon, // U-05 充氩浓度(工艺参数表,基线 90%)
      workCount: n('中空') } },
    glue: { active: n('中空') > 0, params: {
      gunSpeed: 6.0 + 0.4 * Math.sin(t * 0.9), // 胶枪速度 m/min(演示)
      glueTemp: 42 + 1.5 * Math.sin(t * 0.8), // 胶料温度 ℃(演示)
      workCount: n('中空') } },
    // A1-1b/1c(U-14 参数对齐):丁基胶涂布机 + 分子筛灌装机 —— 参数取自 config 官方区间
    //   的演示工作点(非随机数),使面板数值与台账一致
    butylcoat: { active: true, params: {
      gluePressMpa: BUTYLCOAT.spec.workMpa, // 挤胶压力 MPa(官方 9~15)
      airMpa: BUTYLCOAT.spec.airWorkMpa, // 气动压力 MPa(官方 0.4~0.8)
      glueTempC: BUTYLCOAT.spec.workTempC, // 胶缸温度 ℃(官方 100~140)
      headGapMm: +(BUTYLCOAT.gun.roll.gap * 1000).toFixed(0), // 胶头间距 mm(官方 6~20)
      workCount: 0 } },
    molsieve: { active: true, params: {
      airMpa: MOLSIEVE.spec.airWorkMpa, // 工作压力 MPa(官方 0.5~0.8)
      sealTempC: MOLSIEVE.spec.sealTempC, // 封孔胶温 ℃(官方 60)
      cycleSec: MOLSIEVE.idle.cycleDur, // 灌装节拍 s/件(官方 5~10)
      workCount: 0 } },
    igflip: { active: n('中空') > 0, params: {
      flipDeg: Math.abs(igflip.joints.flip.rotation.x) * (180 / Math.PI), // 翻板角度(读关节实时值)
      workCount: n('中空') } },
    lamwash: { active: n('夹胶') > 0, params: {
      brushRpm: rpm(LAMWASH.idle.brushSpin), // 毛刷转速 rpm
      beltSpeed: LAMWASH.conveyor.speed, // 输送速度 m/min(真实 5-6 米/分)
      workCount: n('夹胶') } },
    lamination: { active: n('夹胶') > 0, params: {
      cleanClass: 10000, // 万级洁净室(恒定)
      ffuWind: 0.45 + 0.05 * Math.sin(t * 1.2), // FFU 风速 m/s(演示)
      workCount: n('夹胶') } },
    vacpress: { active: n('夹胶') > 0, params: {
      vacuumKpa: -80 + 4 * Math.sin(t * 1.0), // 真空度 kPa(演示)
      workCount: n('夹胶') } },
    autoclave: { active: true, params: {
      pressure: 1.2 + 0.08 * Math.sin(t * 0.9), // 釜内压力 MPa(随表针波动)
      temp: 132 + 2 * Math.sin(t * 1.3), // 釜内温度 ℃
      doorOpen: Math.round(Math.abs(autoclave.joints.door.position.z) / AUTOCLAVE.door.openZ * 100), // 快开门开度(读关节)
      autoclaveStage: procAutoStage } }, // U-05 高压釜三段曲线当前阶段(升压/保压保温/泄压)
    hstfurnace: { active: true, params: {
      hstTemp: window.__HST__ ? window.__HST__.tempC : 280, // 均质温度 ℃(读节拍实时热浸温度)
      heatPct: window.__HST__ ? Math.round(window.__HST__.heat * 100) : 0, // 热浸进度 %
      doorOpen: window.__HST__ ? Math.round(window.__HST__.doorOpen * 100) : 0, // 炉门开度 %(读节拍实时开度)
      workCount: 3 } }, // 车上竖立钢化玻璃(装载车一次装载 3 片)
    agv: { active: true, params: {
      speed: agvNav.speed, // 行驶速度(读导航状态机)
      accelMs2: AGV.spec.accelMs2, // A1-1d 加速度 m/s²(官方 0.35)
      navMm: AGV.spec.navMm, // A1-1d 导航/停位精度 ±mm(官方 ±10)
      loadKg: AGV.spec.workLoadKg, // A1-1d 额定载重 kg(官方 1000~1200,演示工作点)
      turnR: AGV.spec.turnRadiusMm, // A1-1d 最小转弯半径 mm(官方 1350)
      waiting: agvNav.waiting ? 1 : 0, // 交叉口让行(警示规则)
      // P4-3:动作期间展示任务类型(成品转运),巡航期回退载料/巡航语义
      taskText: agvNav.waiting ? '让行中' : agvNav.action ? (agvNav.action.task || (agvNav.action.type === 'load' ? '取货中' : '放货中')) : (agvNav.loadVisible ? '载料转运' : '巡航'),
      // A5 人员防护状态(ISO 3691-4 三区):停车 > 减速 > 正常(与导航快照同源)
      guardText: agvNav.personnelStop ? '人员防护停车' : agvNav.personnelBrake < 1 ? '人员警示减速' : '正常',
      forkCm: Math.round(agvNav.forkH * 100) } },
    agv2: { active: true, params: {
      speed: agvNav2.speed, // 行驶速度(读 AGV-02 导航状态机,T-086 多车调度)
      accelMs2: AGV.spec.accelMs2, // A1-1d 加速度 m/s²(与 AGV-01 同规格)
      navMm: AGV.spec.navMm, // A1-1d 导航/停位精度 ±mm
      loadKg: AGV.spec.workLoadKg, // A1-1d 额定载重 kg(与 AGV-01 同规格)
      turnR: AGV.spec.turnRadiusMm, // A1-1d 最小转弯半径 mm(与 AGV-01 同规格)
      waiting: agvNav2.waiting ? 1 : 0, // 交叉口让行(警示规则)
      // P4-3:动作期间展示任务类型(原片上料/空架回库/废料箱转运)
      taskText: agvNav2.waiting ? '让行中' : agvNav2.action ? (agvNav2.action.task || (agvNav2.action.type === 'load' ? '取货中' : '放货中')) : (agvNav2.loadVisible ? '载料转运' : '巡航'),
      // A5 人员防护状态(与 AGV-01 同口径)
      guardText: agvNav2.personnelStop ? '人员防护停车' : agvNav2.personnelBrake < 1 ? '人员警示减速' : '正常',
      forkCm: Math.round(agvNav2.forkH * 100) } },
    asrs: { active: true, params: {
      modeText: stackerOp.task ? (stackerOp.task.mode === 'retrieve' ? '取货中' : '放货中') : '待命',
      taskCount: stackerOp.taskCount, // 累计存取次数
      forkCm: Math.round(Math.abs(stackerOp.pose.z) * 100) } },
  };
}

// 2026-10-08 帧级容错哨兵(防"单帧异常 → 永久全黑"复发)
// 背景:main.js 某设备 setIdle 回调曾引用作用域外标识符,每帧抛 ReferenceError →
//   主循环在「设备统一 update」处中断,render 永不执行 = 整屏黑;而回归 192/192 全绿
//   (所有测试均为 node 直测模块,零浏览器 animate 循环)→ 系统性盲区。
// 对策:① 主循环体包 try/catch,单帧异常只丢该帧(rAF 已在函数开头重新排队);
//   ② 异常计数 + 最近 200 条留痕,暴露 window.__FRAME_ERRORS__ 供真机哨兵断言;
//   ③ 真机验证改为每轮部署后的**强制**步骤(见 scripts/verify-live.mjs)。
let frameErrorCount = 0;
const frameErrors = [];
window.__FRAME_ERRORS__ = { count: () => frameErrorCount, list: () => frameErrors.slice(), reset: () => { frameErrorCount = 0; frameErrors.length = 0; } };

function animate() {
  requestAnimationFrame(animate);
  try {
  // 故障注入钩子(验证帧体隔离):window.__FRAME_FAULT__ = n 表示接下来 n 帧的帧体抛异常。
  // 仅用于自动化验证「单帧异常不致整屏定格」,未设置时不产生任何开销。
  if (window.__FRAME_FAULT__ > 0) { window.__FRAME_FAULT__ -= 1; throw new Error('[注入] 帧体故障'); }
  timer.update();
  t = timer.getElapsed(); // 模块级(供 T-049 collectDevRaw 演示波动相位)
  const rawDelta = Math.min(t - lastT, 0.1); // 真实帧间隔(钳制大时间步,防切后台跳变)
  lastT = t;
  // T-045 时钟系统:把真实帧间隔折算为"有效仿真 delta"(倍速 × speed / 暂停 = 0),
  // 派发给全部仿真模块 —— 倍速时整厂加速(设备动画/玻璃流转/调度下发),暂停时
  // 整厂冻结(渲染与相机仍实时,可旋转观察"暂停瞬间"的产线状态)。
  const delta = clock.tick(rawDelta);
  // PAUSE-SEMANTICS(2026-12-17):暂停=几何静止 —— 几何动效改走 liveDelta(暂停 0)/liveT(暂停不累计);光色指示动效(24h 环境系统)仍走真实时间 t
  const liveDelta = clock.paused ? 0 : rawDelta;
  liveT += liveDelta;

  // T-035 统一驱动:每台设备独立 update(delta),可经 timeScale/paused/reset 独立或统调(为 T-045 时钟系统预留)
  for (const eq of equipments) eq.update(delta);

  // T-148 合片室环境温湿度监控(0.25s 节流,与 KPI/产线看板同节奏):
  //   ① 推进纯函数状态机(delta 真实仿真秒,暂停时=0 自然冻结)
  //   ② 重绘数显屏 CanvasTexture(温度℃/湿度%RH/状态色/设定值)
  //   ③ 切换传感器状态灯 color/emissive(状态色随 status)
  envMon.step(t, delta);
  envMonSnap = envMon.snapshot();
  if ((t - envMonLastT) * 1000 >= CLEANROOM.envMonitor.refreshMs) {
    envMonLastT = t;
    const newTex = envMonitorTexture(envMonSnap, CLEANROOM.envMonitor.display);
    if (newTex && lamination.joints.envScreenMat) {
      // 释放旧纹理防内存泄漏,替换 material.map
      const oldTex = lamination.joints.envScreenMat.map;
      lamination.joints.envScreenMat.map = newTex;
      lamination.joints.envScreenMat.needsUpdate = true;
      if (oldTex && oldTex.dispose) oldTex.dispose();
    }
    // 传感器状态灯色切换
    if (lamination.joints.envLedMat) {
      const col = statusColor(envMonSnap.status);
      lamination.joints.envLedMat.color.setHex(col);
      lamination.joints.envLedMat.emissive.setHex(col);
    }
  }

  // T-059 除尘气流粒子(每帧):吸口旋流/排风微尘随有效仿真时间推进,
  // 暂停时 delta=0 自然冻结(与全厂时钟同步),无需 onReset(粒子自重生,不依赖仿真状态)
  // 粒子层为 T-102 延迟初始化,就绪前跳过更新
  if (particleFx) particleFx.update(delta);

  // T-182 CCTV 视频监控(每帧):球机云台水平扫一周(pan sweep)随真实时间 t 推进
  // (暂停时 t 仍推进 —— 球机巡航"独立运行"语义,代表监控系统 24h 不间断,与 T-060 热浪同节奏)
  cctvSystem.update(liveT); // PAUSE-SEMANTICS(2026-12-17):云台扫掠随暂停冻结(改走 liveT;24h 语义由非暂停期连续运行保持)

  // T-184 门禁/周界防范(每帧):报警闪灯红色频闪(周期 0.8s,亮 0.4T / 暗 0.6T)随真实时间 t 推进
  // (与 CCTV 同节奏 —— 监控系统"独立运行"语义,代表安防系统 24h 不间断)
  accessSystem.update(t);

  // T-186 应急供电系统(每帧):应急照明 LED 状态指示灯微呼吸(0.7+0.3*sin(t*2))
  // 主电源正常时应急照明常亮,失电时转入应急状态高频闪动(0.5Hz) ——
  // 与 CCTV/门禁同节奏,代表应急系统 24h 待命(主电掉电 15s 内柴发自启 + 0ms UPS 切换)
  emergencyPower.update(t);

  // T-187 公共广播系统(每帧):吸顶喇叭 状态指示灯微呼吸(0.7+0.3*sin(t*1.5))
  // + 紧急广播切换器 告警指示灯周期闪动(0.5Hz,1s 周期)——
  // 与 CCTV/门禁/应急供电同节奏,代表广播系统 24h 待命
  // (平时业务/背景广播轮巡,触发紧急广播时强切全呼优先级最高)
  paSystem.update(t);

  // T-188 车间空调与净化系统(每帧):温湿度计 状态指示灯微呼吸
  // (0.7+0.3*sin(t*1.2)) + 空调控制柜 运行指示灯同节奏 ——
  // 代表 HVAC 系统 24h 恒温恒湿运行(GB 50019 工业建筑暖通 + GB 50472
  // 洁净厂房 + GB 50174 数据中心),与 CCTV/门禁/应急供电/广播同节奏
  hvacSystem.update(t);

  // T-189 智能照明控制系统(每帧):照度传感器 LED 微呼吸
  // (0.6+0.4*sin(t*1.0)) + 人体存在传感器 LED 检测闪烁
  // (0.5Hz 占空比演示检测活动) + 区域控制器 LCD 状态微脉动 ——
  // 代表智能照明系统 24h 按时间表/场景/照度/存在自动运行
  // (GB 50034 建筑照明 + GB/T 2099 KNX 总线 + JGJ 16-2008 民用建筑电气
  //  + GB 17945 应急照明联动),与 CCTV/门禁/应急供电/广播/HVAC 同节奏
  lightingSystem.update(t);

  // T-190 火灾自动报警系统(每帧):感烟探测器 LED 微呼吸
  // (0.6+0.4*sin(t*1.2) 正常绿)+ 声光警报器红色频闪(0.7Hz,1.43s 周期
  // 代表火警告警)+ 消火栓按钮 LED 联动状态微脉动 + 联动控制器 LCD
  // 告警指示灯 1Hz 频闪(代表联动激活)—— 代表 FAS 24h 不间断监测火情
  // (GB 50116-2013 火灾自动报警 + GB 16806 消防联动 + GB 4717 火灾报警
  // 控制器),与 CCTV/门禁/应急供电/广播/HVAC/智能照明同节奏
  fasSystem.update(t);

  // T-191 环保在线监测系统(每帧):烟气取样探头状态灯 0.5Hz 检测闪烁 +
  // 厂界噪声子站状态灯微脉动 + 厂界扬尘监测仪状态灯 0.5Hz 检测闪烁 +
  // 污水排放口显示屏微呼吸 + 环保公示 LED 屏实时数据滚动 ——
  // 代表 EMS 24h 不间断监测烟气/噪声/污水/扬尘四项核心污染指标
  // (HJ 75-2017 CEMS + GB 12348 厂界噪声 + HJ 91.1 污水 + HJ 1095 公示),
  // 与 T-179 通风排烟(排气筒)+ T-178 天然气(钢化炉燃烧源)+ T-180 消防
  // (应急响应) + T-188 空调(洁净送风) 同步呼吸
  emsSystem.update(t);

  // T-192 屋顶分布式光伏发电系统动画(每帧):监控柜 LCD 微呼吸 + 逆变器运行
  // 指示灯绿色微脉动 + 汇流箱状态指示灯 0.5Hz 检测闪烁 + 并网柜计量表 LCD
  // 微呼吸 + 并网柜状态指示灯微脉动 —— 代表屋顶光伏系统 24h 不间断发电
  // (GB/T 50866-2013 + NB/T 32004-2018),与 T-176 动力配电(并网接入)
  // + T-186 应急供电(孤岛运行) + T-185 通信(BMS 联网) 同步呼吸
  pvSystem.update(t);

  // T-193 生产线安灯呼叫系统动画(每帧):30 工位灯塔三色(绿/黄/红)按"运行
  // → 待机 → 异常"周期错相位循环 + 中央监控主机 5×6 状态矩阵 30 LED 同步
  // 节拍 + 5 产线 LED 看板状态指示灯 0.7Hz 演示"实时数据跳动" —— 代表
  // ANDON 工位异常快速响应机制 24h 不间断运行(GB/T 20711.1-2008 + 丰田
  // TPS「安灯」精益管理),与 T-187 公共广播(求助语音播报) + T-184 门禁
  // (操作员考勤) + T-190 FAS(异常消防联动) 形成「工位异常应急响应」完整
  // 闭环(灯塔·广播·门禁·消防 四联防)
  andonSystem.update(t);

  // T-194 GDAS 厂区可燃气体与有毒气体检测报警系统 — 24h 不间断实时检测,日常
  // 待机 + 巡检心跳(0.4Hz 10 探测器状态灯),演示性偶尔 0.6s 红色警灯快闪 +
  // 紧急切断电磁阀线圈高亮(代表事故响应),与 T-178 燃气(进料源) + T-179 通
  // 风(烟气出) + T-180 消防(应急响应) + T-184 门禁(操作员考勤) + T-190 FAS
  // (异常联动) 形成「工业安全」完整闭环(气进/检测/声光/切断/通风/消防
  // 6 联防)
  gdasSystem.update(t);

  // T-195 厂区道路与交通组织 — 24h 全天候运行:道闸 LED 状态灯呼吸
  // (0.9+0.5*sin(t*1.2) 24h 待机示警),与 T-180 消防(应急车道通行) + T-184 门禁
  // (道闸联控) + T-182 CCTV(车辆识别 LPR) + T-129 厂房大门(物理门) 形成「
  // 厂区出入口管理」完整闭环(门卫·道闸·LPR·标志·标线 五联防)
  roadTrafficSystem.update(t);

  // T-196 雨水回收利用系统 — 24h 不间断运行(GB 50015 + GB 50400 + GB/T 18920):
  //   自控柜 LCD 微呼吸(0.85+0.1*sin(t*0.4)代表实时液位数据刷新)
  //   + 砂滤/弃流 LED 微脉动(0.8+0.4*sin(t*1.2)代表 24h 待命)
  //   + 调蓄池水面波纹呼吸(0.55+0.1*sin(t*0.6)代表雨季调蓄)
  // 与 T-177 给排水(清水进/浊水回) + T-191 环保(污水测) + T-179 通风
  // (雨水冲刷屋顶) + T-192 屋顶光伏(光伏板雨水自洁) + T-176 动力配电
  // (雨水回用泵电) + T-185 通信(BMS 上传) + T-190 FAS(液位报警) + T-183
  // 防雷(屋面接闪) 形成「水循环」完整闭环(进-集-滤-蓄-用-渗-排 7 联防)
  rwrsSystem.update(t);

  // U-01 工位人员:双臂摆动 + 躯干微呼吸(确定性,随真实时间 t),呈现各工序现场作业
  workerSystem.update(liveT); // PAUSE-SEMANTICS(2026-12-17):工位人员姿态随暂停冻结(改走 liveT)

  // U-14/A5 第 2 轮:巡检员沿固定动线行走 + 定点检查(位置/朝向/步态三件套)。
  //   · 位置与朝向由 patrol.sample(仿真秒)派生(单一事实源 = SIM.patrol.nodes);
  //   · 步态由**里程差分**驱动(步频 = 速度 ÷ 步长,物理自洽);
  //   · 走的是南主干道**北侧人行道**(z=31),与 AGV-01 车道(z=33)侧向 2.0 m ——
  //     ≥ 防护区 1.3 m + 人体半径 0.25 m,A5 第 1 轮的人员联锁会**减速让行但不锁死**。
  //   零回归:patrol.enabled=false / 无巡检员 → 整段 no-op,人员维持原静止行为。
  if (patrol && patrol.enabled && inspectorWorker) {
    const _p = patrol.sample(glassFlow.time);
    if (_p) {
      const _dd = _p.dist - _lastPatrolDist;
      _lastPatrolDist = _p.dist;
      inspectorWorker.group.position.set(_p.x, 0, _p.z);
      inspectorWorker.group.rotation.y = _p.ry;
      if (liveDelta > 0) inspectorWorker.stepGait(_dd, _p.phase === 'walk'); // PAUSE-SEMANTICS(2026-12-17):暂停时不推进步态缓动(否则 walkEase 每帧收敛改关节姿态)
    }
  }

  // U-11-06 设备状态 3D 徽章:每帧同步关键设备位置(挂根组上方)+ 状态变化刷新色码
  deviceBadges.update();

  // U-11-05 设备面板 3D 锚定:每帧把选中设备世界坐标投影为屏幕坐标驱动面板跟随
  // (相机旋转/移动/缩放时面板始终锚定设备屏幕位置;远拉 >maxDist 折叠迷你条,
  //  设备在相机背后/贴太近 → 隐藏;未选中/不可投影 → 维持原固定布局)
  if (devicePanel.isOpen() && activeDev) {
    const aDev = deviceReg[activeDev];
    const aRoot = aDev ? (aDev.root && aDev.root.parent ? aDev.root : aDev.devRoot) : null;
    if (aRoot) {
      anchorW.copy(aRoot.position); // 设备根组局部坐标(父为场景,近似世界)
      aRoot.updateWorldMatrix(true, false);
      anchorW.setFromMatrixPosition(aRoot.matrixWorld); // 世界坐标(含设备位移)
      anchorW.y += ((DEVICE_DEFS[activeDev] || {}).markerY || 2) + 1.2; // 设备上方锚点(指示环之上)
      anchorNdc.copy(anchorW).project(camera); // NDC [-1,1];z>1 = 相机背后
      if (anchorNdc.z < 1) {
        devicePanel.anchorScreen({
          x: (anchorNdc.x * 0.5 + 0.5) * innerWidth,
          y: (-anchorNdc.y * 0.5 + 0.5) * innerHeight,
          dist: camera.position.distanceTo(anchorW),
        });
      } else {
        devicePanel.anchorScreen({ x: 0, y: 0, dist: -1 }); // 相机背后 → 隐藏
      }
    }
  }

  // T-060 炉口热浪(每帧):热浪粒子随有效仿真时间(暂停冻结);发光面 opacity 随真实时间 t
  // 呼吸(氛围光持续涌动,与 T-057 灯芯脉动同语义 —— 暂停定格时炉口红热仍"活着")
  heatHaze.update(delta, t);

  // T-044 生产调度:到点订单片下发到状态机(置于 update 之前,本帧时间即入厂参与流转;
  // 受在制上限约束,与 T-036 补片同语义)
  // A2-1(2026-09-20 业务流程合理性修正):急停/堵片停机期**不下发新片**
  //   —— 与"全线停机、一切暂停"语义一致(此前 drip 与 update 均无条件执行,
  //   会出现"报警显示急停停机、玻璃仍在流"的自相矛盾)
  const _lineHeld = (() => {
    if (!anomalyEngine || typeof anomalyEngine.lineState !== 'function') return false;
    const s = anomalyEngine.lineState();
    return !!(s && (s.estopDown || s.jamHold));
  })();
  if (!_lineHeld) scheduler.drip(glassFlow, glassFlow.time);

  // A5(2026-09-29 人因与安全联锁):**急停 → 操作站按钮呈按下态**(机械锁闩语义)。
  //   与"玻璃冻结 + 人员停手"共同构成完整的停机联锁链;幂等,状态未变时零开销。
  syncEstopButtons(_lineHeld);

  // T-036 玻璃流转状态机自动推进(按阶段时长迁移;补片节奏见 SIM.spawn)
  // A2-1:停机期冻结在制流转(delta=0 冻结语义与 T-045 时钟暂停一致),复位后自动续流
  glassFlow.update(_lineHeld ? 0 : delta);

  // T-046 实时 KPI:状态机完工数 + 工位在制分布 → 产量/良率/能耗/OEE
  // (置于状态机推进后,本帧完工计入;暂停时 delta=0 自然冻结,与 T-045 时钟一致;
  //  stats() 每帧一次,0.25s 节流块直接复用,避免重复遍历;
  //  模块级 st 供 T-049 collectDevRaw 采集在制分布)
  st = glassFlow.stats();
  // A4/真实性改进(2026-09-29):AGV 转运需求由产线状态驱动(替代原"固定点位 load/unload 交替")——
  // 有在制玻璃在流转(wip>0)即有取送需求;全厂空线时 AGV 只巡航不装卸,与真实现场一致。
  agvDemand = { load: st.wip > 0, unload: st.wip > 0 };
  // S-04 工人动画绑定设备节拍:按 in-stock 状态驱动各工位作业姿态
  // A5(2026-09-29 人因与安全联锁):**急停 / 堵片停机期人员停止作业** ——
  //   原实现只冻结玻璃(_lineHeld → glassFlow.update(0)),而工人仍按**冻结的 perState**
  //   维持作业姿态,出现"报警显示急停停机、玻璃已停、工人还在干活"的自相矛盾。
  //   停机期显式传空活动度 → 各工种回落到**待机姿态**(自然摆臂),与停机状态一致。
  workerSystem.setLinkedActivity(_lineHeld ? {} : st.perState);
  kpiSim.update(delta, {
    finished: st.finished,
    // A2 第 3 轮:件口径(中空 2 片 = 1 件)—— 交付/产量以件为准,片为工序口径
    unitsFinished: st.unitsFinished,
    wipUnits: st.wipUnits,
    perState: st.perState,
    buffer: kpiBufferBase, // T-117 缓存占用静态基数(理片笼/汇流台槽位,与 3D 场景一致)
    // U-03 真实缺陷配额:异常引擎(磨边崩边/返工不合格)登记的缺陷优先计入 rejects
    // (替代完工随机 defectRate —— 良率/一次合格率由真实生产异常驱动)
    defectQuota: anomalyEngine.takeDefectQuota(),
  });

  // T-052 能耗分析:在制分布 → 电/气/水三通道(置于状态机推进后,本帧在制计入;
  // 电功率与 T-046 KPI 同源同帧,暂停时 delta=0 自然冻结;历史采样随仿真时间推进)
  // A4 第 7 轮:追加**累计成品面积**(件口径 ㎡)—— 单位电耗 kWh/㎡ 的分母,
  //   取自状态机 stats().finishedUnitsM2(与 unitsFinished 同源,单一事实来源)。
  energySim.update(delta, { perState: st.perState, m2: st.finishedUnitsM2 });

  // T-048 钢化炉温度:钢化在制数 → 吸热负荷 → 各区实时温度(置于状态机推进后,
  // 本帧在制分布计入;暂停时 delta=0 自然冻结;历史采样随仿真时间推进,
  // 30x 快进下曲线快速滚动)
  // U-05 工艺参数联动:厚度加权吸热(厚玻璃吸热多 → 炉温微降);缺省回退纯计数
  tempSim.update(delta, {
    temperingCount: st.perState['钢化'] || 0,
    temperLoad: temperLoadOf(),
  });

  // T-049/T-050 设备监控 + 报警系统:同一帧采集参数复用(与全厂仿真严格同源;
  // δ=0 暂停冻结;置于状态机推进后,本帧在制分布/炉温计入参数面板与报警规则)
  const devRaw = collectDevRaw();
  deviceMonitor.update(delta, devRaw);
  // T-097 报警声音(SCADA 听觉告警标配 —— GB/T 25000.51 可操作性"操作反馈":
  // 新报警产生即"三连短鸣"告警音,真实 SCADA 报警必带听觉通道;触发判据 =
  // active 计数增加(activeCount 零拷贝,比 snapshot 轻量),跟随「音效」总开关,
  // 内部 minGap 防报警风暴爆音;无用户手势前 AudioContext 未就绪 → 静默跳过不报错)
  const alarmBefore = alarmCenter.activeCount();
  // U-03 异常引擎推进:产生事件 → onAnomaly 桥接(报警注入 + ANDON + 声音)已在此帧完成
  anomalyEngine.update(delta);
  // I-05 设备故障可视化推进:红色脉冲 glow 驱动(故障激活时脉动,恢复时指数衰减归零)
  deviceFaultUpdate(t, delta);
  // U-04 换型引擎推进:换型倒计时 → 到期 changeover_done(换型锁自然解除,
  // scheduler.holdUntil 已由 onEvent 置为 endAt)
  changeover.update(delta);
  // U-07 质检链:过站玻璃执行质检(崩边/露点/气泡/终检)→ piece.qc 记录 + 一次合格率
  qcChain.update(glassFlow);
  // U-08 成品包装与发运:完工合格玻璃打包 + 集货满单 → 发运单(联动出厂道闸放行)
  shipping.update(glassFlow, scheduler.orders);
  // U-09 班制引擎推进(仿真时间 + 交接班检测 + KPI 清零标记)
  schedule.tick(delta);
  const shiftSnap = schedule.snapshot();
  if (shiftSnap.kpiResetPending) {
    kpiSim.reset(); // 交班时 KPI 清零重计
    schedule.acknowledgeKpiReset();
    // 交接班事件写入报警中心(级别 info)
    alarmCenter.inject({ level: 'info', title: `班次交接:${shiftSnap.shift.name}开始`, ts: new Date().toLocaleTimeString('zh-CN'), detail: `人员${Math.round(shiftSnap.workerMul * 100)}% / AGV${Math.round(shiftSnap.agvMul * 100)}%` });
  }
  // U-09 班制系数每帧桥接:照明/人员/AGV/能耗同步班次引擎输出
  dayNight.applyShiftLightMul(shiftSnap.lightMul);
  workerSystem.setShiftVisibility(shiftSnap.workerMul);
  agvNav.setSpeedMul(shiftSnap.agvMul);
  agvNav2.setSpeedMul(shiftSnap.agvMul);
  energySim.setEnergyBaseMul(shiftSnap.energyBaseMul);
  alarmCenter.update(delta, { devRaw, perState: st.perState });
  if (alarmCenter.activeCount() > alarmBefore && typeof soundFX.alarm === 'function') soundFX.alarm();

  // T-037 辊道输送仿真:状态同步 + 链内前进 + 防穿模排队 + 玻璃 mesh 定位
  // (置于 glassFlow.update 之后,确保每次迁移都被本帧捕获)
  conveyor.update(delta);
  tickIdLabels(); // T-147 玻璃 ID 标签同步(数据源 = conveyor.allPoses,标签位置/文本零延迟跟随)
  finishedCarry.tick(delta, glassFlow); // T-152 成品区 AGV 单玻璃绑定:承运 FINISHED 玻璃沿南主干道连续入库
  // U-12 批②⑥ WMS 对账补强:入库累计变化时喂入「最近入库」行(此前 pushFeed 从未
  // 被调用,该行恒为静态文案)。喂入内容 = 最近完工玻璃的订单号 + 品种规格,
  // 与 WMS 看板批次/品种列口径一致;无变化时不重绘(指纹节流)。
  const deliveredNow = finishedCarry.stats().delivered;
  if (deliveredNow !== _lastDeliveredFed) {
    _lastDeliveredFed = deliveredNow;
    const lastPiece = glassFlow.lastFinished ? glassFlow.getById(glassFlow.lastFinished) : null;
    if (lastPiece) {
      finishedWms.pushFeed({
        batch: lastPiece.orderId || lastPiece.id,
        spec: `${lastPiece.orderType || ''}${lastPiece.type && lastPiece.type.name ? ' ' + lastPiece.type.name : ''}${lastPiece.type && lastPiece.type.thickness ? lastPiece.type.thickness + 'mm' : ''}`.trim() || '成品',
      });
    }
  }
  finishedWms.tick(deliveredNow); // U-12 批①⑥ WMS 看板对账:tick(finishedCarry.stats().delivered) 入库累计变化才重绘(在库=基线+delivered)
  for (const b of bridges) b.update(delta); // T-107 过桥辊子旋转 + 玻璃流动
  for (const h of harpRacks) h.update(delta); // T-108 立式理片笼占位玻璃轻微升降(理片示意)
  for (const w of waterPlants) w.update(delta); // T-109 循环泵叶轮旋转(湿法水循环示意)
  for (const a of airStations) a.update(delta); // T-111 空压站冷却风扇旋转
  for (const ct of coolTowers) ct.update(delta); // T-131 闭式冷却塔顶部风机旋转(循环水冷却示意)
  for (const s of scrapBins) s.update(delta); // T-111 废料箱(静态设施)
  for (const m of mergeTables) m.update(delta); // T-112 钢化前汇流排片滚筒旋转
  for (const c of loadingCarts) c.update(delta); // T-113 原片取片车往返+载片俯仰+轮转
  if (rawCrane && rawCrane.enabled) rawCrane.update(delta); // U-19-D 阶段二 原片包吊运(吸附→试吊→带载走行→落包→回库) // U19D2-CRANE

  // T-040 钢化工艺动画:炉内加热变色 + 出炉急冷(着色 + 炉/风栅演示件显隐接管)
  temperTick();

  // T-041 中空/夹胶工艺动画:工位玻璃绑定 + 静态工件显隐接管
  // (设备工艺节拍由各自 setIdle 读同一槽位驱动,在 eq.update 已执行)
  stationTick();

  // T-053 片级追踪高亮标记(每帧):被追踪玻璃 → 黄环/光柱定位
  // (锚点跟随 conveyor mesh 移动,故须每帧刷新;未追踪时零开销隐藏)
  updateTraceMarkers();

  // T-038 台面"切割中玻璃"绑定:取 CUTTING 状态第一片显示在切割机台面
  // (品种色/尺寸联动状态机,刀头绕其走矩形切割轨迹;无切割状态玻璃时隐藏)
  const cuttingPieces = glassFlow.byState('CUTTING');
  if (cuttingPieces.length) cutting.showCutting(cuttingPieces[0]);
  else cutting.hideCutting();

  // T-036 玻璃流转看板刷新(0.25s 节流):在制/完工 + 各工位在制分布 +
  // T-044 订单进度/节拍(订单号/客户/完工数/预计完工 + 产线瓶颈节拍)
  simPanelT += delta;
  if (simPanelT >= 0.25) {
    simPanelT = 0;
    // U-14 ⑥-2:3D 标签牌治理每 0.25s 按当前相机重排(数量上限 ≤6 + 视距 LOD),
    // 与状态色 / 看板同节流节奏、零每帧开销;纯净演示帧全隐时治理自动让位。
    updateLabelGovernance(camera.position);
    // P1 ⑤ 首子项:ISA-101 状态色单一事实源接线 —— 把 7 台关键设备的真实归一状态
    // 写入 statusColorState(原为空壳),使 applyAdvancedGray 有真实输入、__STATUSCOLOR__
    // 可供真机探针核对。0.25s 节流、零每帧开销;syncPanelStatus 内逐设备 try/catch 防御。
    const sc = syncPanelStatus((k) => deviceMonitor.snapshot(k).status, BADGE_KEYS);
    statusColorState.panelStatus = sc.panelStatus;
    statusColorState.gray = sc.gray;
    statusColorState.synced = sc.synced;
    // M2 P2-3:全局 dim 旧版恒 true,是「死代码孤岛消除」未覆盖的残留死字段。
    // 语义:仅当 7 台关键设备全部处于正常态时才启用全局高级灰;任一异常即解除。
    statusColorState.dim = Object.values(sc.gray).every((g) => g.dim);
    demoConsole.syncUI(); // T-066 演示控制台同步(仿真时间 / 倍率高亮 / 播放暂停图标)
    screenMark.syncMark(); // T-073 纯净演示帧标记条刷新(仿真时间,与演示控制台同源)
    demoConsole.syncViewPreset(); // T-138 多视角预设高亮同步(控制栏内部)
    const parts = [];
    for (const key of Object.keys(SIM.states)) {
      const n = st.perState[SIM.states[key]];
      if (n > 0) parts.push(`${SIM.states[key]} ${n}`);
    }
    const orders = scheduler.refresh(glassFlow); // 按状态机进度刷新订单完工数
    const bn = bottleneck(SIM); // 瓶颈工序节拍(产线节拍,调度排程分母)
    const act = orders.find((o) => o.status === '生产中') || orders[0];
    const oLine = act
      ? `订单 <b style="color:var(--scada-cyan)">${act.id}</b> ${act.customer} <span style="color:var(--scada-text-dim)">${act.type} · 完工 <b style="color:var(--scada-green)">${act.done}/${act.count}</b> · 预计 ${act.etaText}</span>`
      : '订单 <span style="color:var(--scada-text-dim)">待下发</span>';
    simPanelBody.innerHTML =
      `在制 <b style="color:var(--scada-text-bright)">${st.wip}</b> 片 · 完工 <b style="color:var(--scada-orange)">${st.finished}</b> 片 · 节拍 <b style="color:var(--scada-orange)">${bn.takt}s</b>/片` +
      (glassFlow.lastFinished ? ` · 最新完工 <b style="color:var(--scada-green)">${glassFlow.lastFinished}</b>` : '') +
      `<br><span style="color:var(--scada-text-dim)">${parts.join(' · ') || '待料'}</span>` +
      `<br>${oLine}`;
    // T-044 调试钩子(自动化验证:节拍/瓶颈/利用率/订单进度/切割计划/首单排程时间轴)
    window.__SCHEDULE__ = {
      takt: +bn.takt.toFixed(2),
      bottleneck: bn.name,
      util: utilizations(SIM),
      orders: orders.map((o) => ({
        id: o.id,
        customer: o.customer,
        type: o.type,
        count: o.count,
        done: o.done,
        status: o.status,
        eta: +o.eta.toFixed(1),
        etaText: o.etaText,
        sheets: o.cut.reduce((s, c) => s + c.sheets, 0), // 需几张原片(套料汇总)
        cut: o.cut.map((c) => ({ spec: `${c.item.w}×${c.item.h}m×${c.item.count}`, perSheet: c.perSheet, sheets: c.sheets })),
      })),
      released: scheduler.released,
      firstRoute: scheduler.routeTimeline(orders[0]), // 首单首片工艺路线时间轴(演示排程)
    };
    // T-046 KPI 面板刷新(与玻璃看板同节流):产量/良率/能耗/OEE 实时跳动
    kpiPanel.refresh(kpiSim.snapshot());
    // T-047 产线状态看板刷新(与 KPI 同节流):5 条线状态灯/节拍/在制/利用率
    linePanel.refresh(lineStatusSim.snapshot({ perState: st.perState }));
    // T-048 温度曲线刷新(与 KPI 同节流):面板 canvas 重绘 + 炉顶数显屏联动
    const tempSnap = tempSim.snapshot();
    tempPanel.refresh(tempSnap);
    syncFurnaceDisplays(tempSnap);
    // T-049 设备监控面板刷新(与 KPI 同节流):当前选中设备参数实时跳动
    // (仅面板打开时刷新,零开销)
    if (devicePanel.isOpen() && activeDev) devicePanel.refresh(deviceMonitor.snapshot(activeDev));
    // T-050 报警面板刷新(与 KPI 同节流):徽标活跃计数 + 最近列表 + 确认按钮
    alarmPanel.refresh(alarmCenter.snapshot());
    // U-11-09 异常聚焦轮询:新 alarm 级报警自动切镜头 + 上下文过滤(内部有暂停/去重闸门)
    alarmFocus.poll();
    // T-051 订单看板刷新(与 KPI 同节流):每笔订单进度条 + 交期倒计时 + 当前工序
    // (orders 已由上方 scheduler.refresh 更新完工数;now = 状态机仿真时间,与
    //  T-045 时钟同步 —— 暂停冻结倒计时、倍速加速倒计时、重置回初始交期)
    orderPanel.refresh(orderBoard.snapshot({ orders, flow: glassFlow }));
    // T-052 能耗分析面板刷新(与 KPI 同节流):三表仪表卡 + canvas 三曲线
    energyPanel.refresh(energySim.snapshot());
    // T-053 片级追踪面板刷新(与 KPI 同节流):追踪范围徽标 + 玻璃行(位置文本;
    // 3D 标记由 updateTraceMarkers 每帧跟随,不依赖本节流)
    tracePanel.refresh(pieceTrace.snapshot({ flow: glassFlow }), SIM.trace);
    // T-055 数据接口抽象层采样(与各面板同节流):全标签读当前值(演示源采样函数
    // 直读各模拟器实例,接口读数 = 面板数值;节流由本块驱动,接口层零自身状态)
    telemetryManager.sample();
    // T-046 调试钩子(自动化验证:快照字段可查,实例暴露)
    window.__KPI__ = kpiSim;
  }

  // T-063 日景/夜景切换:每帧推进缓动插值(真实时间;夜景目标值见 DAYNIGHT 段)
  dayNight.update(rawDelta);

  // T-031 厂内照明:工矿灯灯芯强度轻微呼吸(模拟镇流器微波动,幅度极小,增强"灯亮着"的实感);
  // T-057 室内补光联动:点光源强度随灯芯同相位呼吸,光与灯罩同步"活"起来;
  // T-063 日景/夜景联动:基准强度读 dayNight.worklightBase()(夜景增强),呼吸仅叠加脉动
  const glowH = 0.96 + 0.04 * Math.sin(t * 1.3);
  envd.joints.bulbMat.emissiveIntensity = ENVDETAILS.light.glowBase * glowH;
  for (const pl of lights.indoorLights) {
    pl.intensity = dayNight.worklightBase() * glowH;
  }

  // T-049 监控指示环动画(实时,不受暂停影响):缓慢旋转 + 呼吸缩放
  // (环挂设备根组下,AGV 行驶时随车移动,指示"当前监控哪台设备")
  if (monitorRing.visible) {
    monitorRing.rotation.z += liveDelta * 0.9; // PAUSE-SEMANTICS(2026-12-17):指示环随暂停冻结
    const rs = 1 + 0.06 * Math.sin(liveT * 2.4);
    monitorRing.scale.set(rs, rs, rs);
  }

  // T-080 设备悬停反馈(鼠标移动过才检测,每帧至多一次 raycast):
  // 命中设备 → 光标 pointer + 悬停环挂到设备根组(选中态下环隐藏,选中环已指示);
  // 未命中 → 恢复默认光标 + 隐藏;悬停环动画同监控环节奏(弱化区分)
  // 节流:脏标志保留,下一帧仍在预算内才真正 raycast(见 HOVER_RAY_MIN_MS 注释)
  // 拖动期间 + 结束 150ms 内不 raycast(手感优先:拖动时悬停环本就无意义);
  //   静止悬停时按 180ms 节流 —— 单次 71.8ms 的全场景逐三角命中,此前是**每帧一次**。
  const _hoverNow = performance.now();
  // HOVERGATE(2026-12-03):节流判定抽为零 THREE 纯函数（180ms 节流 / 拖动期 0 / 拖动后 150ms 冷却）。
  //   改前条件内联在渲染循环里，只能靠「耗时数组」旁证 ⇒ M2 指出「≤5.5 次/秒、拖动期 0」不可证伪。
  //   抽出来后 node 侧可用边界值 + 变异体直测，产品侧仍由这里**真实消费**（不是另写一套）。
  const _hoverGate = hoverGate(_hoverNow, hoverRayAt, cameraDragging, cameraDragEndAt);
  if (hoverDirty && _hoverGate.run) {
    hoverRayAt = _hoverNow;
    hoverDirty = false;
    pickNdc.x = (lastPointer.x / innerWidth) * 2 - 1;
    pickNdc.y = -(lastPointer.y / innerHeight) * 2 + 1;
    pickRay.setFromCamera(pickNdc, camera);
    const _tRay0 = performance.now(); // 性能取证(2026-12-03):悬停 raycast 单次耗时,探针读 __HOVER_MS__
    const hits = pickScene().candidates; // DT206-PICK
    const _rayMs = +(performance.now() - _tRay0).toFixed(2);
    if (!window.__HOVER_MS__) window.__HOVER_MS__ = [];
    if (window.__HOVER_MS__.length < 200) window.__HOVER_MS__.push(_rayMs);
    if (!window.__HOVER_AT__) window.__HOVER_AT__ = []; // HOVERGATE:触发时刻(ms,页面相对)
    if (window.__HOVER_AT__.length < 200) window.__HOVER_AT__.push(+_hoverNow.toFixed(1));
    let key = null;
    for (const h of hits) {
      key = findDevKey(h.object, h);
      if (key) break;
    }
    hoverDev = key;
    const dev = hoverDev && deviceReg[hoverDev];
    // T-124 环境设备悬停辨识:未命中可点设备 → 查环境承接设备登记表(名称牌浮出,
    // 光标保持默认 = 不可点暗示);命中可点设备 → 名称牌隐藏(可点反馈优先)
    let ambKey = null;
    if (!dev) {
      for (const h of hits) {
        ambKey = findAmbientKey(h.object, h);
        if (ambKey) break;
      }
    }
    renderer.domElement.style.cursor = dev ? 'pointer' : '';
    hoverRing.visible = !!dev && hoverDev !== activeDev;
    if (hoverRing.visible) {
      const devRoot = dev.root && dev.root.parent ? dev.root : dev.devRoot;
      if (devRoot) {
        devRoot.add(hoverRing);
        hoverRing.position.set(0, (DEVICE_DEFS[hoverDev] || {}).markerY || 2, 0);
        hoverRing.rotation.z = 0;
      } else {
        hoverRing.visible = false;
      }
    }
    showAmbientTag(ambKey);
  }
  if (hoverRing.visible) {
    hoverRing.rotation.z += liveDelta * 0.9; // PAUSE-SEMANTICS(2026-12-17):指示环随暂停冻结
    const hs = 1 + 0.05 * Math.sin(liveT * 2.4);
    hoverRing.scale.set(hs, hs, hs);
  }

  // T-050 报警环动画(实时,不受暂停影响):最新未恢复报警设备 → 红色警示环
  // 快速旋转 + 闪烁(异常警示感,场景层定位报警源);无未恢复报警 → 隐藏
  const alarmEv = alarmCenter.latestActive();
  const alarmDev = alarmEv && deviceReg[alarmEv.device];
  if (alarmDev) {
    const aRoot = alarmDev.root && alarmDev.root.parent ? alarmDev.root : alarmDev.devRoot;
    if (aRoot) {
      alarmRing.visible = true;
      aRoot.add(alarmRing); // 从原父(场景)摘下挂到报警设备根组(随设备移动)
      alarmRing.position.set(0, (DEVICE_DEFS[alarmEv.device] || {}).markerY + 0.5, 0);
      alarmRing.rotation.z += liveDelta * 4.2; // PAUSE-SEMANTICS(2026-12-17):报警环随暂停冻结(快速旋转,异常警示感)
      alarmRing.material.opacity = 0.55 + 0.3 * Math.sin(liveT * 7); // 快速闪烁(异常闪烁)
    } else {
      alarmRing.visible = false;
    }
  } else {
    alarmRing.visible = false;
  }

  // T-067 自动导览推进(真实时间):播放中每帧写相机位置/轨道目标;
  // 播完自动结束(active=false 后零开销);置于 controls.update() 之前,阻尼收敛到新姿态
  autoTour.update(rawDelta);
  // T-132 全流程跟随演示推进(真实时间):与导览共用引擎,仅激活一方写相机;播放中每帧写
  // 相机位置/轨道目标,播完自动结束(active=false 后零开销);置于 controls.update() 之前
  followFlow.update(rawDelta);

  // T-068 多视角预设推进(真实时间):飞行中每帧写相机位置/轨道目标,到达即停;
  // 与导览互斥(update 内检测导览激活自动让位);置于 controls.update() 之前
  viewPresets.update(rawDelta);

  // T-069 设备聚焦推进(真实时间):点击设备后平滑飞近,到达即停;
  // 与导览/多视角互斥(update 内检测激活自动让位);置于 controls.update() 之前
  deviceFocus.update(rawDelta);

  // T-070 生产演示剧本推进(真实时间):播放中按阶段序列到点执行动作(复位/下单/
  // 追踪/30x 快进/恢复 1x),播完自动结束(active=false 后零开销);
  // 与镜头系统解耦 —— 剧本不写相机,只编排仿真流程(时钟倍率/订单/追踪)
  demoScript.update(rawDelta);

  // T-083 钢化炉上炉体升降(真实时间):按 K 键在"维护升起/复位"间切换,
  // 上炉体组位置每帧逼近目标(维护是演示动作,不受暂停/倍速影响)
  furnaceLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护升降随暂停冻结

  // S2 磨边线设备开盖(真实时间):按 L 键在"合盖/开盖"间切换,上罩组位置
  // 每帧逼近目标(与 T-083 同语义,维护剖视演示动作,不受暂停/倍速影响)
  washLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护开盖随暂停冻结
  edgeLift.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):维护开盖随暂停冻结

  // T-088 出炉口保温门联动(真实时间):触发带内玻璃数 → 目标升距
  // (钢化线链 idx=1 炉尾 24.85 → 接驳 25.95,玻璃来门开、走门关)
  const rdCfg = FURNACE.rearDoor;
  if (rdCfg && rdCfg.enabled !== false && furnace.joints.rearDoor) {
    furnaceDoor.target = conveyor.pieceNearD(1, rdCfg.trigger.d0, rdCfg.trigger.d1) > 0 ? rdCfg.openH : 0;
  }
  furnaceDoor.update(liveDelta); // PAUSE-SEMANTICS(2026-12-17):炉门联动随暂停冻结

  controls.update();
  // A3 性能度量修正:整帧渲染前手动清零统计(配合 renderer.info.autoReset=false),
  // 使 drawCalls/triangles 累积本帧全部 pass(场景 pass + 后处理链)而非只剩最后一个
  // 全屏 pass。时机必须在 postfx.render 之前 —— 之后清零会把整帧数据抹掉。
  renderer.info.reset();
  // T-058 后期处理:暂停状态 → TAA 累积策略;渲染经 composer(开)或直接渲染(关)
  postfx.setPaused(clock.paused);
  postfx.render(rawDelta);

  // T-077 帧率实测:整帧渲染完成后计数(时间戳入滑动窗口,__FPS__.snapshot() 读
  // 窗口 fps / 累计 avg / 极值;与 __PERF__ 静态基线互补,供三档性能达标实测)
  fpsMeter.tick();
  } catch (err) {
    // 单帧异常:计数 + 留痕 + 节流告警,但不中断本帧后续调度(下一帧照常渲染)
    frameErrorCount += 1;
    frameErrors.push({ at: +(t || 0).toFixed(2), msg: String((err && err.message) || err).slice(0, 200) });
    if (frameErrors.length > 200) frameErrors.shift();
    if (frameErrorCount <= 3 || frameErrorCount % 600 === 0) {
      console.error('[帧异常] 第 ' + frameErrorCount + ' 次 · t=' + (t || 0).toFixed(1) + 's ·', err);
    }
  }
}
// T-102 性能优化:厂级系统静态重复几何自动实例化(同父+同几何+同材质的静态小件
// 合批成 InstancedMesh,显著降 draw calls;跳过发光材质防 per-instance 动画失效)。
// 处理两类:
//   ① 厂级系统/环境层(系统名含"系统/示意/层"的顶层组);
//   ② 设备组(齿轮/齿牙/液压缸活塞等静态子部件)—— 设备 update 只动 joints 父组的
//      transform,不动子 mesh 的矩阵,所以子部件可安全合批;minCount 提到 6 进一步
//      降低误合批风险。
const _factorySysGroups = [
  cctvSystem, lightningSystem, accessSystem, networkSystem, emergencyPower,
  paSystem, hvacSystem, lightingSystem, fasSystem, emsSystem, pvSystem,
  andonSystem, gdasSystem, roadTrafficSystem, rwrsSystem,
  fireSafety, envd, visitor, finished, decals, yard,
  building, // 钢结构厂房:13 类钢构件(立柱/横梁/桁架),大部分 mesh 数 2-3 个,合批价值有限但能合并相邻跨同型构件
  harpRacks, // T-108 立式理片笼(钢结构笼体,合并同型立柱/横档/底座)
  waterPlants, // T-109 三级沉淀池+循环水泵房(同型水泵/管道/阀门)
  ...bridges, // T-107 过桥输送辊道(4 座桥,各 ~169 mesh,合并同型护栏/支架/底座)
].map((s) => s && (s.root || s.group || (typeof s.traverse === 'function' ? s : null)))
  .filter((g) => g && typeof g.traverse === 'function');
const _equipmentGroups = [
  // 静齿牙/活塞/螺栓/标尺等静态子部件(可安全合批)
  igpress, autoclave, asrs, lamination,
  cutting, edging, quench, furnace, washing, downTable, uptable, vwash, deedgem,
].map((e) => e && (e.devRoot || e.root)).filter((g) => g && typeof g.traverse === 'function');
const _autoInstGroups = [..._factorySysGroups, ..._equipmentGroups];
await frameYield("正在实例化重复构件…"); // T-197 分帧⑫:装配全部完成,进入合批优化链(该链前半曾构成 ~6s 巨型长任务)
const _autoInstStat = autoInstanceGroups(_factorySysGroups, { minCount: 4 });
window.__AUTOINST__ = _autoInstStat; // T-102 调试钩子:自动实例化统计(instanced/removed)

// 全局材质共享缓存(扫描全场景 → 合并同色+同 PBR 参数的 MeshStandardMaterial
// 引用,降 materialInstances;与 T-102 互补:T-102 合并几何+材质,本步骤合并剩余的
// 参数相同但引用不同的材质)。
// 注意:必须在设备故障注入/状态灯初始化之后,主循环动画启动之前调用 —— 否则会
// 拦截不到活动材质(本逻辑已自动跳过 emissive 非黑材质,见 _isShareable)。
const _matShareStat = shareMaterials(scene);
window.__MATSHARE__ = _matShareStat; // 调试钩子:合并前总数/共享数/实际替换数
await frameYield("正在优化材质与几何…"); // T-197 分帧⑨:材质共享完成(合批链第一段)

// 第二遍自动实例化:在材质共享后跑,捕获"几何相同但 material 实例不同(参数
// 相同)"的剩余重复。第一遍在 shareMaterials 前,这些 mesh 的 material uuid
// 不同被分到不同桶;第二遍在 shareMaterials 后,材质引用已被合并,再分组
// 时会进入同一桶 → 进一步降 draw call。
// 设备组 minCount 提到 6,误合批风险更小(设备子部件动辄 8~50 个齿牙/活塞/螺栓)。
const _autoInstStat2 = autoInstanceGroups(_factorySysGroups, { minCount: 4 });
const _autoInstStat2eq = autoInstanceGroups(_equipmentGroups, { minCount: 6 });
window.__AUTOINST2__ = _autoInstStat2; // 第二遍实例化统计(厂级系统)
window.__AUTOINST2_EQ__ = _autoInstStat2eq; // 第二遍实例化统计(设备组)
await frameYield("正在合并静态几何…"); // T-197 分帧⑬:两遍实例化完成,进入按材质合并段

// ---------- 按材质合并静态几何(2026-11-09 第二轮性能优化) ----------
// 背景:实例化要求「几何参数完全相同」,而厂级示意系统的小件尺寸各异 —— 真机剖析
//   (docs/screenshots/perf-anatomy-before2.json):ANDON 395 mesh / 389 个唯一几何、
//   通风排烟 303/291、四边磨边机 316/316,实例化命中不了,drawCalls 仍≈mesh 数。
// 处置:几何不同但材质相同的静态件,把顶点烘焙合并成一个 mesh(1 drawCall 画整批)。
// **安全边界(硬约束)**:合并会让原 mesh 对象消失,若某系统 update() 里对具体 mesh
//   写 position/rotation/scale/visible,该动画就会失效。因此白名单只收两类:
//     ① 完全无 update() 的纯静态组(防雷/网络/消防/环境细节/访客/成品区/标识贴/厂区/
//        钢结构厂房/通风排烟);
//     ② update() 只写材质(emissiveIntensity/color)的组 —— 这类系统的灯头本身是
//        发光材质,已被 isEmissiveMaterial 跳过不合并,材质对象仍在,动画照常。
//   逐系统核对见 scripts/probe-update-transform-audit.mjs 与 test-static-merge.mjs。
// **明确排除**:cctvSystem(球机云台旋转)、roadTrafficSystem(道闸起落/LPR 转向)、
//   bridges 过桥辊道(conveyor-bridge.js 的 update 直接写 gm.mesh.rotation.y 与
//   rotateOnAxis;该文件注释已记载过「被摘除对象上 rotateOnAxis 失效」的历史坑)
//   —— 三者的 update 都会写 mesh transform,合并会破坏刚体动画。
const _staticMergeGroups = [
  // ① 无 update()
  lightningSystem, networkSystem, fireSafety, envd, visitor, finished, decals, yard,
  building, ventSystem, powerNet,
  transferConv, // 转运辊道层(无 update;140 件分散在数十段子组,跨父合并后 → 数件)
  // ② update 仅写材质(发光件因 emissive 被跳过,非发光部件可安全合并)
  andonSystem, hvacSystem, lightingSystem, paSystem, emsSystem, pvSystem,
  fasSystem, gdasSystem, accessSystem, emergencyPower, rwrsSystem,
  // ③ 介质管网层(2026-11-26 P-26 性能轮补录):四层返回面均无 update,仅 setEnabled // P26-MERGE-POLICY
  //    写 group.visible(装配期后不再变化,合并不受影响)。取证:air-pipe.js:172 / // P26-MERGE-POLICY
  //    water-pipe / gas-pipe / vacuum-pipe 返回面均只有 {root,enabled,setEnabled,stats}。 // P26-MERGE-POLICY
  //    真机桶分布(perf-potential-buckets.json):airPipe 120mesh/3材质桶、waterPipe // P26-MERGE-POLICY
  //    112/4、gasPipe 52/4、vacuumSystem 106/6 —— 全部 ≥minCount 收敛。 // P26-MERGE-POLICY
  airPipe, waterPipe, gasPipe, vacuumSystem, // P26-MERGE-POLICY
].flatMap((s) => {
  if (!s) return [];
  if (typeof s.traverse === 'function') return [s]; // 组本身
  const g = s.root || s.group;                        // 常见包装形态
  if (g && typeof g.traverse === 'function') return [g];
  // building 这类「多个子组集合」:{ steel, roof, skylight, dado, glass }
  return Object.values(s).filter((v) => v && typeof v.traverse === 'function');
});
// 白名单内每个组都**无逐帧动画**,因此允许跨子 group 合并(crossParent):观测到
//   通风排烟 303 件分散在几十个子 group 里,按父分组后每组件数不足阈值,第一次实现
//   只降了 63 drawCalls。跨父后用世界矩阵烘焙,顶点世界位置等价,可整组按材质收敛。
// minCount 8→4(2026-11-26 P-26 性能轮):真机桶分布取证(perf-potential-buckets.json) // P26-MERGE-POLICY
//   显示白名单组内 4~7 件的同材质桶合计 2,542 件被旧门槛整批拦下(材质碎片化是剩余 // P26-MERGE-POLICY
//   drawCalls 的根本约束)。降到 4 后:每桶 4 件 → 1 drawCall,收益/风险比仍为正; // P26-MERGE-POLICY
//   1~3 件桶继续放弃(合并收益低于几何拷贝成本)。设备名单桶大(常 ≥10),维持 8。 // P26-MERGE-POLICY
const _mergeStaticStat = mergeStaticGroups(_staticMergeGroups, { minCount: 4, crossParent: true }); // P26-MERGE-POLICY
window.__MERGESTATIC__ = _mergeStaticStat; // 调试钩子:合并统计(merged=新 mesh 数 / removed=被合并件数)
await frameYield("正在合并静态几何…"); // T-197 分帧⑩:静态按材质合并完成

// ---------- 设备关节化合批(2026-11-10 第四轮性能 #7) ----------
// 背景:设备组是 drawCalls 主体(磨边机 316 / CCTV 278 / AS/RS 158 / 均质炉 161 /
//   高压釜 149…),此前两轮合批都绕开设备组 —— 原因是设备 update 会写 joints 引用
//   对象的 transform,整组合并会静默破坏磨轮自转/玻璃往复/翻板等刚体动画。
// 处置:**关节闭包排除式合并** —— collectJointClosure 从 eq.joints 表(基类约定的
//   "会被动画写 transform 的对象"唯一权威清单)递归收集全部 Object3D(含子树),
//   mergeStaticByMaterial 新增 excluded 排除集:闭包子树原样保留,其余静态兄弟件
//   (机架/护罩/电柜/围护/操作台…)按材质跨子组合并。动画对象零接触,静态件收益
//   全拿。几何 dispose 引用计数在全组口径(含关节件)下计算,关节件与静态件共享
//   几何时不会误释放。
// **排除集之外的第 11 条安全边界**:参与合并的设备 = 无 setIdle 之外的整组 transform
//   动画(设备 root 落位在装配期定死,合并烘焙发生在首帧前)→ 与厂级系统同判据。
const _equipmentMergeEqs = [
  igpress, autoclave, asrs, lamination, // 静态子部件多的四类压机/仓储/合片
  cutting, edging, quench, furnace, washing, downTable, uptable, vwash, deedgem,
  // 2026-11-26 P-26 性能轮补录(取证:各设备 joints 表均为真实动画闭包,排除式合并 // P26-MERGE-POLICY
  //   只动静态兄弟件):均质炉 161mesh/29材质桶(桶分布 74/36/…)、自动打胶机 125/45、 // P26-MERGE-POLICY
  //   夹胶清洗机 120/17(29/28/19/…)、中空输出固化台 107/14、分子筛灌装机 105/24、 // P26-MERGE-POLICY
  //   桥式行车(大车/小车/吊具/绳索 6 关节,其余承轨梁/牛腿全静态)。 // P26-MERGE-POLICY
  hstfurnace, glue, lamwash, igout, molsieve, crane, // P26-MERGE-POLICY
].filter((e) => e && (e.devRoot || e.root) && typeof (e.devRoot || e.root).traverse === 'function');
const _mergeEquipStat = mergeEquipmentStatic(_equipmentMergeEqs, { minCount: 8 });

// ---------- 场景级静态实例化(P-28,2026-12-03) ----------
// 背景:前三轮合批都是**组内**(merge 的 owner=group、实例化按 parent 分桶),而真机剖析显示
//   同几何同材质的零件**跨设备复用**(一个桶最多横跨 23 个顶层组)⇒ 组内永远分不到一起。
//   场景级分桶理论上限:3,549 件静态件 → 1,416 桶(可省 2,133 draw)。
// 安全边界:排除关节闭包(全部设备)/ noMerge·noInstance 子树 / **移动根组**(巡检员·AGV·叉车·
//   行车·承运车·CCTV 云台)/ 发光·透明·多材质 / 非参数化图元;几何不 dispose(可能仍被关节件引用)。
// 拾取:实例号 → 设备/环境 key 台账(见 findDevKey/findAmbientKey 的 hit 参数)。
const _sceneInstStat = instanceStaticScene(scene, {
  excluded: collectJointClosure(equipments),
  minCount: 2,
  skipRoots: [/巡检|工人|人员|workers?/i, /AGV|叉车|承运|成品车/i, /行车|吊车|crane/i, /CCTV|监控/i, /过桥/],
});
window.__SCENEINST__ = _sceneInstStat; // 调试钩子:场景级实例化统计(sceneInstanced/removed)
await frameYield("正在合并静态几何…"); // T-197 分帧⑭:场景级实例化完成
window.__MERGEEQUIP__ = _mergeEquipStat; // 调试钩子:设备关节化合并统计(含 perEq 明细)
await frameYield("正在合并设备部件…"); // T-197 分帧⑪:设备关节化合并完成(第四轮 #7 新增段)

// ---------- 基础几何去重(2026-11-10 第三轮性能优化 · 减少无效几何) ----------
// 背景:真机审计 geometry-audit-audit3-before.json —— 7166 个唯一几何里有 5075 个
//   是"同参数重复对象"(978 种组合;同参数辊筒有 406 份独立 BufferGeometry)。
//   每个独立几何都要单独上传 GPU 缓冲、单独占堆,是加载慢与内存高的直接来源。
// 处置:按「类型 + 顶点/索引数 + 参数签名」初筛,再比 position/normal/uv/索引的
//   数值哈希 → 等价则共用同一份几何(只换引用,零画面变化)。
// 为什么落在合并之后:合并会消耗掉大量 mesh,先合并再对剩余件去重,哈希量最小;
//   合并产出的自定义 BufferGeometry 无 parameters,本函数自动跳过。
const _geoDedupeStat = await dedupePrimitiveGeometriesAsync(scene); // T-197 分帧:桶间 yield(~6s 单段 → N 小段;判据与同步版逐位一致)
window.__GEODEDUPE__ = _geoDedupeStat; // 调试钩子:refs/primitives/candidates/groups/saved
await frameYield("正在完成最后装配…"); // T-197 分帧⑮:几何去重完成(合批优化链收尾),boot 即将淡出

window.__BOOTEND__ = +performance.now().toFixed(1); // BOOTEND(2026-12-03):装配结束的**唯一锚点**（此前只能 sum(分段) 或看首帧，两套数字）
bootDone(); // T-099 加载过程可视化:全部装配完成,淡出加载遮罩进入演示
animate();

// ---------- 场景导出(2026-10-09):Three.js → glTF 2.0 / GLB ----------
// 本场景几何全部程序化生成、纹理为运行时 CanvasTexture → 只能**在浏览器里、装配完成后**
// 导出(GLB 可被 Unity 经 glTFast / UnityGLTF 导入)。导出边界与 Unity 使用说明:
//   docs/gltf-unity-export.md(可带走:几何/PBR 材质/CanvasTexture/层级;需适配:InstancedMesh;
//   带不走:36 处 setIdle 程序化动画 + simulation 层 ~4,800 行逻辑 + 后处理链 + 交互层)
// 挂载点在自动实例化之后 = 场景最终形态(导出结果与运行时画面一致)。
const sceneExporter = createSceneExporter({ scene });
window.__EXPORT_GLB__ = (opts) => sceneExporter.exportGlb(opts); // 全场景/指定组 → 下载 + 统计
window.__EXPORT_SPLIT__ = (groups, opts) => sceneExporter.exportSplit(groups, opts); // 分模块拆包导出
window.__EXPORT_STATS__ = (root) => sceneExporter.stats(root); // 导出前体量预估
window.__EXPORT_GROUPS__ = () => sceneExporter.topGroups(); // 可导出的顶层组清单

// ---------- 自适应窗口 ----------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postfx.setSize(innerWidth, innerHeight); // T-058 合成器内部渲染目标同步缩放
});
