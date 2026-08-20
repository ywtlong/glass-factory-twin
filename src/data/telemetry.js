// 数据接口抽象层(T-055,M5 数据驾驶舱收官 · 跨 M5/M6 边界架构任务):telemetry 接口化
// 定位:M5"数据驾驶舱"最后一块拼图 —— 把"演示级仿真(telemetry 模拟器)"提升为
//     "可替换的数据源契约",为真实 OPC UA / Modbus 接入预留适配器(PLAN 4.1 选型表
//     "数据 | telemetry 仿真器(调度驱动 + 噪声)| 抽象接口层,预留 OPC UA / Modbus
//     适配器")。纯逻辑、零 THREE/DOM 依赖,node 可直接测试。
// 架构(四件):
//   ① TELEMETRY_TAGS  数据点标签注册表 —— 全驾驶舱统一数据点字典(24 个标签,
//     覆盖 KPI/炉温/能耗/产线利用率/订单/报警六大域),每个标签 = {id, name 中文,
//     category 域, unit 单位, from 来源说明};真实接入时按此字典配置点位表,
//     演示源采样器 / OPC UA tagMap / Modbus registerMap 都以 id 为键对齐;
//   ② TelemetrySource 数据源契约(基类) —— kind/name/available/connected/reason
//     元信息 + connect()/disconnect()/readTag()/readTags()/info() 接口;
//   ③ 三种实现:
//     · DemoTelemetrySource  默认演示源:构造注入 samplers 字典(标签 id → 读值函数),
//       main.js 把采样函数接到现有模拟器实例(KpiSim/TempSim/EnergySim/LineStatus/
//       OrderBoard/AlarmCenter) —— "接口读到的值 = 面板显示的值"(同源同帧),
//       自动化探针断言;采样函数异常/非法值(undefined/NaN)按"该标签暂不可用"处理,
//       不向 UI 层抛错;
//     · OpcUaAdapter / ModbusAdapter  预留适配器桩:available=false + 中文 reason
//       说明接入步骤 + tagMap/registerMap 示例映射(与 SIM.telemetry.adapters 段
//       对齐);真实接入时在对应类内实现 connect()(建会话/订阅)与 readTag()
//       (返回最近订阅值);
//   ④ TelemetryManager 管理器 —— 源选择 + 回退:首选源(source)不可用时自动回退
//     演示源(fallback),"演示永不挂";sample() 全量采样(节流由 main.js 0.25s
//     节流块驱动,与各数据面板刷新同节奏),snapshot() 输出源状态 + 采样统计
//     (ok/stale/fail)+ 全部标签当前值。
// 语义:采样是"读当前值"而非"推进仿真"(仿真推进仍由各模拟器 update 负责),
//   暂停/重置/倍速天然跟随各模拟器 —— 接口层零状态,永不与仿真失步。
import { SIM } from '../config/simulation-config.js';

// ---------- ① 数据点标签注册表(全驾驶舱统一数据点字典) ----------
// id 命名:<域>.<指标>(点分,唯一);真实接入时 OPC UA tagMap / Modbus registerMap
// 与采样器均以 id 为键对齐 —— 换数据源只改"值从哪来",不改面板与标签。
export const TELEMETRY_TAGS = [
  // ── KPI 域(T-046 同源):产量/速率/电功率/累计能耗/良率/OEE ──
  { id: 'kpi.output', name: '产量', category: 'kpi', unit: '片', from: 'KpiSim' },
  { id: 'kpi.rate', name: '产量速率', category: 'kpi', unit: '片/h', from: 'KpiSim' },
  { id: 'kpi.powerKw', name: '全厂电功率', category: 'kpi', unit: 'kW', from: 'KpiSim(与 EnergySim 同源)' },
  { id: 'kpi.energyKwh', name: '累计耗电', category: 'kpi', unit: 'kWh', from: 'KpiSim' },
  { id: 'kpi.quality', name: '良率', category: 'kpi', unit: '%', from: 'KpiSim(good/output×100)' },
  { id: 'kpi.oee', name: '设备综合效率 OEE', category: 'kpi', unit: '%', from: 'KpiSim(A×P×Q×100)' },
  // ── 炉温域(T-048 同源):钢化炉 4 区温度/炉内负荷/钢化在制 ──
  { id: 'furnace.t1', name: '预热区温度', category: 'furnace', unit: '℃', from: 'TempSim.cur[0]' },
  { id: 'furnace.t2', name: '高温区温度', category: 'furnace', unit: '℃', from: 'TempSim.cur[1]' },
  { id: 'furnace.t3', name: '均热区温度', category: 'furnace', unit: '℃', from: 'TempSim.cur[2]' },
  { id: 'furnace.t4', name: '保温区温度', category: 'furnace', unit: '℃', from: 'TempSim.cur[3]' },
  { id: 'furnace.loadPct', name: '炉内负荷', category: 'furnace', unit: '%', from: 'TempSim.load×100' },
  { id: 'furnace.inGlass', name: '钢化在制', category: 'furnace', unit: '片', from: 'glassFlow.stats.perState' },
  // ── 能耗域(T-052 同源):燃气/工艺水流量与累计 ──
  { id: 'energy.gasFlow', name: '燃气流量', category: 'energy', unit: 'm³/h', from: 'EnergySim' },
  { id: 'energy.gasM3', name: '累计燃气', category: 'energy', unit: 'm³', from: 'EnergySim' },
  { id: 'energy.waterFlow', name: '工艺水流量', category: 'energy', unit: 'm³/h', from: 'EnergySim' },
  { id: 'energy.waterM3', name: '累计用水', category: 'energy', unit: 'm³', from: 'EnergySim' },
  // ── 产线域(T-047 同源):5 条线实时利用率 ──
  { id: 'line.cuttingUtil', name: '切割线利用率', category: 'line', unit: '%', from: 'LineStatus' },
  { id: 'line.edgingUtil', name: '磨边线利用率', category: 'line', unit: '%', from: 'LineStatus' },
  { id: 'line.temperingUtil', name: '钢化线利用率', category: 'line', unit: '%', from: 'LineStatus' },
  { id: 'line.insulatingUtil', name: '中空线利用率', category: 'line', unit: '%', from: 'LineStatus' },
  { id: 'line.laminatingUtil', name: '夹胶线利用率', category: 'line', unit: '%', from: 'LineStatus' },
  // ── 订单域(T-051 同源):生产中/紧张超期订单计数 ──
  { id: 'order.activeCount', name: '生产中订单', category: 'order', unit: '笔', from: 'OrderBoard' },
  { id: 'order.urgentCount', name: '紧张/超期订单', category: 'order', unit: '笔', from: 'OrderBoard' },
  // ── 报警域(T-050 同源):活跃报警计数 ──
  { id: 'alarm.activeCount', name: '活跃报警', category: 'alarm', unit: '条', from: 'AlarmCenter' },
];

// ---------- ② 数据源契约(基类) ----------
// 约定:available = 该源能否被选中(演示源恒 true;适配器桩恒 false 直到真实接入);
//   connect() 为异步建连(适配器桩直接返回 false);readTag(id) 返回"当前值",
//   未连接/无该标签返回 undefined(管理器按"该标签暂不可用"统计,不抛错)。
export class TelemetrySource {
  constructor({ kind = 'unknown', name = '', available = false, reason = '', connected = false } = {}) {
    this.kind = kind; // 源类型标识('demo' | 'opcua' | 'modbus' | ...)
    this.name = name; // 中文名(演示/运维展示)
    this.available = available; // 是否可用(可选中的源)
    this.reason = reason; // 不可用原因(中文,运维可读)
    this.connected = connected; // 当前是否已连接(适配器真实接入后置 true)
  }

  // 异步建立连接(真实适配器实现建会话/订阅;桩返回 false = 未接入)
  async connect() { return false; }
  disconnect() {}

  // 读取单个标签当前值;未连接/未知标签返回 undefined(不抛错)
  readTag() { return undefined; }

  // 批量读取(内部逐标签 readTag,标签缺失跳过)
  readTags(ids = []) {
    const out = {};
    for (const id of ids) out[id] = this.readTag(id);
    return out;
  }

  // 源元信息快照(探针/运维可查)
  info() {
    return {
      kind: this.kind,
      name: this.name,
      available: this.available,
      connected: this.connected,
      reason: this.reason,
    };
  }
}

// ---------- ③a 演示数据源(默认) ----------
// samplers = { 标签id: () => 当前值 };main.js 注入直读现有模拟器实例的采样函数,
// "接口读到的值 = 面板显示的值"(同源同帧)。采样函数异常/返回非法值 → undefined,
// 管理器统计为 stale,不向 UI 层级联抛错。
export class DemoTelemetrySource extends TelemetrySource {
  constructor(samplers = {}, { name = '演示模拟器' } = {}) {
    super({ kind: 'demo', name, available: true, connected: true, reason: '' });
    this.samplers = samplers;
  }

  readTag(id) {
    const fn = this.samplers[id];
    if (typeof fn !== 'function') return undefined;
    try {
      const v = fn();
      // 非法值(undefined/null/NaN)视为"该标签暂不可用"(防止脏数据进面板)
      if (v === undefined || v === null) return undefined;
      if (typeof v === 'number' && !Number.isFinite(v)) return undefined;
      return v;
    } catch {
      return undefined; // 采样函数异常不向 UI 层抛(演示稳定性优先)
    }
  }
}

// ---------- ③b OPC UA 适配器(预留桩) ----------
// 真实接入步骤:① 安装 OPC UA 客户端依赖;② 在 connect() 内用 this.endpoint 建立
//   会话、按 this.tagMap 订阅节点(回调写入 this._cache);③ readTag() 返回缓存值,
//   this.available/this.connected 置 true —— 管理器随即切到此源(标签 id 与
//   TELEMETRY_TAGS 对齐,面板零改动)。端点/映射参数来自 SIM.telemetry.adapters.opcUa。
export class OpcUaAdapter extends TelemetrySource {
  constructor(opts = {}) {
    super({
      kind: 'opcua',
      name: 'OPC UA 适配器',
      available: false, // 预留:真实接入后置 true
      connected: false,
      reason:
        `预留适配器:未接入 OPC UA 服务器(endpoint=${opts.endpoint || '未配置'})。` +
        '接入:安装 opcua 客户端 → connect() 内建会话并订阅 tagMap 节点 → readTag() 返回缓存值。',
    });
    this.endpoint = opts.endpoint || '';
    this.tagMap = opts.tagMap || {}; // 演示标签 id → OPC UA 节点(如 'ns=2;s=Energy.PowerKW')
    this._cache = {}; // 预留:订阅回调写入的最新值缓存
  }

  async connect() {
    console.warn('[telemetry] OPC UA 适配器为预留桩,未建立连接(实现见 SIM.telemetry.adapters.opcUa 注释)');
    return false;
  }

  readTag(id) { return this._cache[id]; } // 预留:返回订阅缓存;未连接恒 undefined
}

// ---------- ③c Modbus TCP 适配器(预留桩) ----------
// 真实接入步骤:① 安装 Modbus 客户端依赖;② connect() 内用 host/port/unitId 建连,
//   轮询 this.registerMap 点位(holding 寄存器 × scale 换算)写入 this._cache;
//   ③ readTag() 返回缓存值并置 available/connected —— 与 OPC UA 同构。
export class ModbusAdapter extends TelemetrySource {
  constructor(opts = {}) {
    super({
      kind: 'modbus',
      name: 'Modbus 适配器',
      available: false, // 预留:真实接入后置 true
      connected: false,
      reason:
        `预留适配器:未接入 Modbus 网关(host=${opts.host || '未配置'}:${opts.port || '-'},从站 ${opts.unitId ?? '-'})。` +
        '接入:安装 modbus 客户端 → connect() 内轮询 registerMap 点位 → readTag() 返回缓存值。',
    });
    this.host = opts.host || '';
    this.port = opts.port || 0;
    this.unitId = opts.unitId ?? 0;
    this.registerMap = opts.registerMap || {}; // 演示标签 id → {type, addr, scale}
    this._cache = {}; // 预留:轮询写入的最新值缓存
  }

  async connect() {
    console.warn('[telemetry] Modbus 适配器为预留桩,未建立连接(实现见 SIM.telemetry.adapters.modbus 注释)');
    return false;
  }

  readTag(id) { return this._cache[id]; } // 预留:返回轮询缓存;未连接恒 undefined
}

// ---------- ④ 数据源管理器(源选择 + 回退 + 采样) ----------
// 语义:
//   · 首选源(source)可用 → 读它;不可用(available=false / 未连接)→ 自动回退
//     fallback(默认再兜一个演示源),"演示永不挂":接上真实 OPC UA 自动切真实数据,
//     断线自动回退演示源,演示现场不空屏;
//   · sample() 全量采样(遍历 TELEMETRY_TAGS),节流由 main.js 0.25s 节流块驱动
//     (与各数据面板刷新同节奏;接口层零自身状态,不参与仿真推进);
//   · snapshot() 输出源状态 + 采样统计(ok/stale/fail)+ 全部标签当前值
//     (__TELEMETRY__ 调试钩子 / 自动化探针共用)。
export class TelemetryManager {
  constructor({ source = null, fallback = null, tags = TELEMETRY_TAGS } = {}) {
    this.tags = tags;
    this.source = source || new DemoTelemetrySource(); // 首选源(默认演示源)
    // 回退源:首选源非演示源时默认兜一个演示源(演示永不挂);首选源已是演示源则无需兜底
    this.fallback = fallback || (this.source instanceof DemoTelemetrySource ? null : new DemoTelemetrySource());
    this._values = {}; // 最近一次采样值:{ 标签id: 当前值|null }
    this._ts = 0; // 最近采样墙钟(ms,Date.now)
    this._stats = { ok: 0, stale: 0, fail: 0 }; // 最近采样统计
  }

  // 切换首选源(真实接入时 setSource(new OpcUaAdapter(...)) 即切换;不可用自动回退)
  setSource(src) {
    if (src) {
      this.source = src;
      if (!this.fallback) this.fallback = new DemoTelemetrySource(); // 首次切到非演示源时补回退源
    }
    return this;
  }

  // 当前实际生效的源:首选源可用 → 首选;否则回退源可用 → 回退;都不可用 → null
  get activeSource() {
    if (this.source && this.source.available) return this.source;
    if (this.fallback && this.fallback.available) return this.fallback;
    return null;
  }

  // 全量采样(返回 snapshot,便于链式/测试):ok = 读到有效值 / stale = 标签暂不可用 /
  // fail = 无任何可用源(整源失联,理论上不出现 —— 演示源恒可用)
  sample() {
    const src = this.activeSource;
    const values = {};
    let ok = 0;
    let stale = 0;
    let fail = 0;
    for (const tag of this.tags) {
      let v;
      if (src) {
        try {
          v = src.readTag(tag.id); // 源内已做非法值防护(Demo);外部源再兜一层异常
        } catch {
          v = undefined;
        }
        if (v !== undefined) {
          ok += 1;
          values[tag.id] = v;
        } else {
          stale += 1;
          values[tag.id] = null;
        }
      } else {
        fail += 1;
        values[tag.id] = null;
      }
    }
    this._values = values;
    this._stats = { ok, stale, fail };
    this._ts = Date.now();
    return this.snapshot();
  }

  // 管理器快照(源状态 + 采样统计 + 全部标签当前值;__TELEMETRY__ / 探针共用)
  snapshot() {
    const src = this.activeSource;
    return {
      sourceKind: src ? src.kind : 'none',
      sourceName: src ? src.name : '',
      available: !!src,
      reason: src ? src.reason : '无可用数据源',
      ts: this._ts,
      ok: this._stats.ok,
      stale: this._stats.stale,
      fail: this._stats.fail,
      total: this.tags.length,
      values: { ...this._values }, // 复制:探针多读不污染
    };
  }
}
