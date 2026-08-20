// 设备监控(T-049,M5 数据驾驶舱第四任务):点击设备弹出参数面板(转速/温度/报警/运行时间)
// 定位:M5"数据驾驶舱"第四块 —— 点击 3D 设备 → 弹出该设备实时参数面板。
// 架构:沿用"纯逻辑模块 + UI 组件 + main.js 驱动"三件套:
//   · 本模块(DeviceMonitor)= 纯逻辑零 THREE:16 台设备定义表(DEVICE_DEFS,
//     参数行结构 + 报警规则 + 监控环悬浮高)+ 运行时间累计 + 状态/报警派生
//     + 快照组织,node 可直接测试;
//   · src/ui/device-panel.js = 弹出式参数面板 DOM 组件(工业深色风);
//   · main.js = Raycaster 点击拾取(设备 root 标记 userData.devKey)+ 每帧
//     采集实时参数(rawMap)+ 0.25s 节流刷新面板。
// 数据来源(main.js 每帧采集 collectDevRaw,与全厂仿真严格同源):
//   · 转速/温度等实时值:磨轮转速 ← 磨削负荷包络(edgeEnv.spin)插值、炉温 ←
//     tempSim.cur(与 T-048 温度曲线/数显屏同源)、AGV 速度 ← agvNav.speed、
//     堆垛机任务 ← stackerOp.task —— 演示"数据在眼前变化"且不打架;
//   · 在制数:glassFlow.stats().perState(各状态片数);
//   · 演示级波动参数(胶温/压力/风速等):main.js 用 sin 慢漂移 + 确定性微噪声。
// 语义:
//   · update(delta, rawMap) 每帧:累计运行时间(δ>0 才累计 —— 暂停冻结,
//     与 T-045 时钟系统天然一致);
//   · reset() 随时钟重置:运行时间归零;
//   · snapshot(devKey):组织面板数据(参数行 + 状态灯 + 报警列表 + 运行时间);
//   · 真实 telemetry 接入(T-055 数据接口抽象层)后 rawMap 改由接口驱动。
import { mulberry32 } from './kpi.js'; // 复用 T-046 确定性伪随机(演示波动同源)

// ---------- 设备定义表(16 台可点击设备,与 main.js 设备登记表一一对应) ----------
// name  = 设备中文名(面板标题,与设备模块 wrapEq 名称一致);
// group = 所属产线/区域(面板副标题);
// markerY = 监控指示环在设备根组本地 Y 高度(m,环悬浮于设备上方,视觉定位);
// params = 参数行定义(key = main.js 采集字段名 / name = 中文名 / unit = 单位 /
//          fmt = 展示精度:数字 = 小数位数,'text' = 原样文本);
// rules  = 报警规则(纯函数,入参 = 采集参数对象,返回 {level,text} | null;
//          level:'alarm' 红色报警 / 'warn' 黄色警示);
// inLines = 运行判定依据的状态机状态键(该状态在制 > 0 → 运行中;
//          不设 = 恒转设备(炉/风栅/釜/AGV/堆垛机),视为持续运行)。
export const DEVICE_DEFS = {
  cutting: {
    name: 'CNC 玻璃切割机', group: '切割线', markerY: 2.4,
    desc: '桥式龙门数控切割,按订单尺寸将原片分割为玻璃毛坯',
    params: [
      { key: 'cutSpeed', name: '刀头速度', unit: 'm/min', fmt: 1 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],    rules: [],
    inLines: ['切割'],
  },
  breaktab: {
    name: '气浮掰片台', group: '切割线', markerY: 1.9,
    desc: '气浮台面承载切割后玻璃,1 横 2 纵顶杆沿刀痕顶起掰片',
    params: [
      { key: 'rodMm', name: '顶杆升程', unit: 'mm', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['切割'],
  },
  loading: {
    name: '原片上片系统', group: '切割线', markerY: 2.2,
    desc: '真空吸盘组将原片架上玻璃逐片翻转上料,送入切割台',
    params: [
      { key: 'cycleRate', name: '分片节拍', unit: '次/min', fmt: 1 },
      { key: 'workCount', name: '待切原片', unit: '片', fmt: 0 },
      { key: 'stockQty', name: '原片库存', unit: '片', fmt: 0 }, // U-06 原片台账(库存口径)
      { key: 'utilPct', name: '原片利用率', unit: '%', fmt: 0 }, // U-06 真实排版数据
    ],
    rules: [],
    inLines: ['待切割'],
  },
  edging: {
    name: '四边磨边机', group: '磨边线', markerY: 1.9,
    desc: '四组金刚石磨轮对玻璃四边磨削抛光,冷却水雾润滑降温',
    params: [
      { key: 'wheelRpm', name: '磨轮转速', unit: 'rpm', fmt: 0 },
      { key: 'mistPct', name: '冷却水雾', unit: '%', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [
      (p) => (p.wheelRpm < 30 ? { level: 'warn', text: '磨轮空转待料' } : null),
    ],
    inLines: ['磨边'],
  },
  lasermark: {
    name: '激光打码台', group: '切割线', markerY: 2.1,
    desc: '龙门激光头对钢化订单玻璃表面刻蚀追溯码,半秒完成出片标识',
    params: [
      { key: 'markRate', name: '打标节拍', unit: '片/min', fmt: 1 },
      { key: 'beamOn', name: '激光工况', unit: '', fmt: 'text' },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['磨边'],
  },
  washing: {
    name: '玻璃清洗机', group: '磨边线', markerY: 2.2,
    desc: '毛刷辊刷洗 + 喷淋清洗玻璃表面,风刀吹干后进入下工序',
    params: [
      { key: 'beltSpeed', name: '输送速度', unit: 'm/s', fmt: 2 },
      { key: 'brushRpm', name: '刷辊转速', unit: 'rpm', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['清洗'],
  },
  edgedown: {
    name: '磨边联线自动下片台', group: '磨边线', markerY: 2.6,
    desc: '清洗干燥后吸盘机械手将玻璃卸下,翻转竖立放入 A 型玻璃架待转运',
    params: [
      { key: 'cycleRate', name: '下片节拍', unit: '片/min', fmt: 1 },
      { key: 'swingDeg', name: '悬臂摆角', unit: '°', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['清洗'],
  },
  uptable: {
    name: '钢化线上片台', group: '钢化线', markerY: 1.6,
    desc: '辊道输送待钢化玻璃,翻片机构将竖直玻璃放平上料',
    params: [
      { key: 'flipDeg', name: '翻板角度', unit: '°', fmt: 0 },
      { key: 'workCount', name: '待上片玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['待切割'],
  },
  furnace: {
    name: '钢化炉加热段', group: '钢化线', markerY: 4.6,
    desc: '陶瓷辊道承载玻璃在 700℃ 加热区行进,辐射丝分区控温',
    params: [
      { key: 't1', name: '预热区温度', unit: '℃', fmt: 0 },
      { key: 't2', name: '高温区温度', unit: '℃', fmt: 0 },
      { key: 't3', name: '均热区温度', unit: '℃', fmt: 0 },
      { key: 't4', name: '保温区温度', unit: '℃', fmt: 0 },
      { key: 'loadPct', name: '炉内负荷', unit: '%', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [
      (p) => (p.tempOver ? { level: 'alarm', text: '加热区温度超限' } : null),
    ],
  },
  quench: {
    name: '风栅急冷段', group: '钢化线', markerY: 3.2,
    desc: '上下风栅高压急冷,数秒内使玻璃表面形成压应力层',
    params: [
      { key: 'fanRpm', name: '风机转速', unit: 'rpm', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['钢化'],
  },
  downTable: {
    name: '钢化线下片台', group: '钢化线', markerY: 2.4,
    desc: '钢化成品出片,灯光检查工位目检风斑划伤后卸片',
    params: [
      { key: 'cycleRate', name: '卸片节拍', unit: '次/min', fmt: 1 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['钢化'],
  },
  vwash: {
    name: '中空线立式清洗', group: '中空线', markerY: 3.2,
    desc: '立式输送玻璃,毛刷清洗 + 风刀干燥,为合片做准备',
    params: [
      { key: 'brushRpm', name: '刷辊转速', unit: 'rpm', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['中空'],
  },
  deedgem: {
    name: 'Low-E 除膜机', group: '中空线', markerY: 3.2,
    desc: '立式输送玻璃,边部金刚石磨轮磨削镀膜 10~150mm,保证密封胶粘接',
    params: [
      { key: 'wheelRpm', name: '磨轮转速', unit: 'rpm', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['中空'],
  },
  iglight: {
    name: '中空线灯检定位台', group: '中空线', markerY: 1.8,
    desc: '清洗后玻璃贴背光灯箱透光检查,核对崩边/划伤/水渍与 Low-E 膜面,定位后送装配',
    params: [
      { key: 'glowLx', name: '背光照度', unit: '', fmt: 2 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['中空'],
  },
  igpress: {
    name: '中空合片压合机', group: '中空线', markerY: 2.6,
    desc: '玻璃与铝间隔框合片后液压压合,压合保压期间向中空腔充入氩气(充气板压)',
    params: [
      { key: 'pressMpa', name: '压板压力', unit: 'MPa', fmt: 2 },
      { key: 'gasState', name: '氩气充气', unit: '', fmt: 'text' },
      { key: 'argonPct', name: '充氩浓度', unit: '%', fmt: 0 }, // U-05 充氩浓度显示(工艺参数表)
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [
      (p) => (p.pressMpa > 1.5 ? { level: 'warn', text: '压合压力偏高' } : null),
    ],
    inLines: ['中空'],
  },
  glue: {
    name: '中空自动打胶机', group: '中空线', markerY: 2.6,
    desc: '龙门六轴涂布头沿四边自动施打密封胶,完成封胶',
    params: [
      { key: 'gunSpeed', name: '胶枪速度', unit: 'm/min', fmt: 1 },
      { key: 'glueTemp', name: '胶料温度', unit: '℃', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['中空'],
  },
  igflip: {
    name: '中空玻璃翻转台', group: '中空线', markerY: 2.2,
    desc: '合片压合输出立片转序,翻平送入打胶机水平封胶',
    params: [
      { key: 'flipDeg', name: '翻板角度', unit: '°', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['中空'],
  },
  lamwash: {
    name: '夹胶线清洗干燥机', group: '夹胶线', markerY: 1.9,
    desc: '夹胶线首站:玻璃平放经毛刷/喷淋/风刀清洗干燥,洁净后送合片室合片',
    params: [
      { key: 'brushRpm', name: '毛刷转速', unit: 'rpm', fmt: 0 },
      { key: 'beltSpeed', name: '输送速度', unit: 'm/min', fmt: 1 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['夹胶'],
  },
  lamination: {
    name: '夹胶合片室', group: '夹胶线', markerY: 3.4,
    desc: '万级洁净室合片,PVB 胶片夹层定位后送预压',
    params: [
      { key: 'cleanClass', name: '洁净等级', unit: '级', fmt: 0 },
      { key: 'ffuWind', name: 'FFU 风速', unit: 'm/s', fmt: 2 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [],
    inLines: ['夹胶'],
  },
  vacpress: {
    name: '真空辊压机', group: '夹胶线', markerY: 2.8,
    desc: '真空袋抽真空 + 压辊滚压,排出夹层气泡完成预压',
    params: [
      { key: 'vacuumKpa', name: '真空度', unit: 'kPa', fmt: 0 },
      { key: 'workCount', name: '在制玻璃', unit: '片', fmt: 0 },
    ],
    rules: [
      (p) => (p.vacuumKpa > -20 ? { level: 'warn', text: '真空度不足' } : null),
    ],
    inLines: ['夹胶'],
  },
  autoclave: {
    name: '高压釜', group: '夹胶线', markerY: 2.8,
    desc: '高压釜 120-150℃ / 10-14bar 高温高压,使 PVB 与玻璃永久粘合',
    params: [
      { key: 'pressure', name: '釜内压力', unit: 'MPa', fmt: 2 },
      { key: 'temp', name: '釜内温度', unit: '℃', fmt: 0 },
      { key: 'doorOpen', name: '快开门开度', unit: '%', fmt: 0 },
      { key: 'autoclaveStage', name: '工艺阶段', unit: '', fmt: 'text' }, // U-05 三段曲线当前阶段
    ],
    rules: [
      (p) => (p.pressure > 1.5 ? { level: 'warn', text: '釜压偏高' } : null),
    ],
  },
  hstfurnace: {
    name: '钢化玻璃均质炉', group: '钢化线', markerY: 3.9,
    desc: '钢化后 HST 热浸处理 280-300℃ 保温,提前引爆自爆隐患玻璃,降低自爆率至万分之一以下',
    params: [
      { key: 'hstTemp', name: '均质温度', unit: '℃', fmt: 0 },
      { key: 'heatPct', name: '热浸进度', unit: '%', fmt: 0 },
      { key: 'doorOpen', name: '炉门开度', unit: '%', fmt: 0 },
    ],
    rules: [],
    inLines: ['钢化'],
  },
  agv: {
    name: '激光导航 AGV', group: '厂区物流', markerY: 1.7,
    desc: '激光导航 AGV 沿主干道搬运玻璃,货叉升降完成装卸',
    params: [
      { key: 'speed', name: '行驶速度', unit: 'm/s', fmt: 2 },
      { key: 'taskText', name: '当前任务', unit: '', fmt: 'text' },
      { key: 'forkCm', name: '货叉高度', unit: 'cm', fmt: 0 },
    ],
    rules: [
      (p) => (p.waiting ? { level: 'warn', text: '交叉口让行中' } : null),
    ],
  },
  agv2: {
    name: '仓储上料 AGV', group: '厂区物流', markerY: 1.7,
    desc: 'AGV-02 走北主干道,原片上料/空架回库/废料箱转运多任务混跑(与 AGV-01 多车调度)',
    params: [
      { key: 'speed', name: '行驶速度', unit: 'm/s', fmt: 2 },
      { key: 'taskText', name: '当前任务', unit: '', fmt: 'text' },
      { key: 'forkCm', name: '货叉高度', unit: 'cm', fmt: 0 },
    ],
    rules: [
      (p) => (p.waiting ? { level: 'warn', text: '交叉口让行中' } : null),
    ],
  },
  asrs: {
    name: '智能立体仓库', group: '厂区物流', markerY: 7.0,
    desc: '巷道堆垛机行走存取,实现原片与成品自动仓储',
    params: [
      { key: 'modeText', name: '堆垛机任务', unit: '', fmt: 'text' },
      { key: 'taskCount', name: '累计存取', unit: '次', fmt: 0 },
      { key: 'forkCm', name: '货叉行程', unit: 'cm', fmt: 0 },
    ],
    rules: [],
  },
};

// ---------- 参数值格式化(面板展示文本) ----------
// fmt:数字 = 小数位数;'text' = 原样返回;undefined/非有限数 → '--'
function fmtVal(v, fmt) {
  if (fmt === 'text') return v == null ? '--' : String(v);
  if (typeof v !== 'number' || !Number.isFinite(v)) return '--';
  return v.toFixed(fmt);
}

// ---------- 缓存设施占用统计(T-117 P4-2:理片笼/缓存台占用槽数) ----------
// 理片笼(HARP_RACKS)/汇流排片台(MERGE_TABLES)为非可点击场景设施(设备表 25 台
// 不含),其"占用槽数"是真实 MES 产线看板的缓存状态指标(银锐"提高理片笼的装载率"
// / 高力威"中空配对智能仓储")—— KPI 缓存占用率的数据基数。
// 纯函数零依赖:入参 = 设施配置数组(理片笼项取 cols 槽位,汇流台项取 rows 行数;
// 占用 = glassCount 片数),返回 {occupied, capacity}。node 可直接测试。
export function bufferStats(defs = []) {
  let occupied = 0;
  let capacity = 0;
  for (const d of defs) {
    if (!d || typeof d !== 'object') continue;
    const cap = Number.isFinite(d.cols) ? d.cols : Number.isFinite(d.rows) ? d.rows : 0;
    if (cap > 0) {
      capacity += cap;
      occupied += Number.isFinite(d.glassCount) ? Math.min(d.glassCount, cap) : 0;
    }
  }
  return { occupied, capacity };
}

// ---------- 设备监控模拟器(有状态:运行时间累计) ----------
export class DeviceMonitor {
  constructor() {
    this.uptime = {}; // devKey → 累计运行秒(暂停冻结,reset 归零)
    for (const k of Object.keys(DEVICE_DEFS)) this.uptime[k] = 0;
    this.raw = {}; // 最新采集(rawMap[devKey] = {active, params},main.js 每帧写入)
    this.simT = 0; // 累计仿真时间(秒,与状态机/时钟同源)
  }

  // 每帧推进:采集写入与 δ 无关(面板始终显示"当前值"快照,暂停时设备动画
  // 冻结故值不变);仅运行时间受 δ 门控 —— δ=0(暂停)运行时间冻结
  update(delta, rawMap = {}) {
    if (rawMap && typeof rawMap === 'object') this.raw = rawMap;
    if (!(delta > 0)) return this;
    this.simT += delta;
    for (const k of Object.keys(this.uptime)) this.uptime[k] += delta;
    return this;
  }

  // 随时钟重置:运行时间/仿真时间归零(面板显示 00:00:00,随后重新累计)
  reset() {
    this.simT = 0;
    for (const k of Object.keys(this.uptime)) this.uptime[k] = 0;
    return this;
  }

  // 面板数据快照(选中设备面板刷新 / __DEVICE_MONITOR__ 调试钩子共用)
  snapshot(devKey) {
    const def = DEVICE_DEFS[devKey];
    if (!def) return null;
    const raw = this.raw[devKey] || {};
    const params = raw.params || {};
    // ① 报警派生:规则命中 → alarm(红)/warn(黄),状态灯取最高级
    const alerts = (def.rules || []).map((r) => r(params)).filter(Boolean);
    const hasAlarm = alerts.some((a) => a.level === 'alarm');
    const hasWarn = alerts.some((a) => a.level === 'warn');
    let status;
    if (hasAlarm) status = { text: '报警', cls: 'alarm', color: '#ff5a5a' };
    else if (hasWarn) status = { text: '警示', cls: 'warn', color: '#ffb03c' };
    else if (raw.active || !def.inLines) status = { text: '运行中', cls: 'run', color: '#5ad06a' };
    else status = { text: '待机', cls: 'idle', color: '#8a97a5' };
    // ② 参数行:按定义表顺序组织展示文本(数值格式化 / 文本原样)
    return {
      key: devKey,
      name: def.name,
      group: def.group,
      desc: def.desc || '', // 工艺说明(T-081 易用性改进:点设备即讲工艺)
      markerY: def.markerY,
      status,
      alerts,
      params: def.params.map((p) => ({
        key: p.key,
        name: p.name,
        unit: p.unit,
        text: fmtVal(params[p.key], p.fmt),
      })),
      uptime: Math.floor(this.uptime[devKey] || 0), // 运行时间(秒,面板转 HH:MM:SS)
      simT: +this.simT.toFixed(1),
    };
  }
}

export { fmtVal };
