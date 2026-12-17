// 报警系统(T-050,M5 数据驾驶舱第五任务):异常闪烁、报警列表、演示用模拟报警
// 定位:M5"数据驾驶舱"第五块 —— SCADA 报警中心:规则触发(真实能力)+
//     演示模拟注入(演示效果),事件带完整生命周期:产生(active,闪烁)→
//     确认(ack,黄)→ 自动恢复(resolved,灰进历史)。
// 架构:沿用"纯逻辑模块 + UI 组件 + main.js 驱动"三件套:
//   · 本模块(AlarmCenter + ALARM_SOURCES)= 纯逻辑零 THREE:报警源定义表 +
//     事件生命周期管理 + 规则触发/模拟注入 + 快照组织,node 可直接测试;
//   · src/ui/alarm-panel.js = 报警面板 DOM 组件(底部中央,SCADA 风格列表);
//   · main.js = 每帧 update(delta, ctx) 驱动 + 0.25s 节流刷新面板 +
//     红色报警环挂到最新活跃报警设备(异常闪烁,3D 定位报警源)。
// 报警源两类(见 ALARM_SOURCES):
//   · 规则触发(带 trigger 纯函数):入参 = T-049 collectDevRaw 采集参数平铺
//     (与全厂仿真严格同源:炉温超限/釜压偏高/AGV 避让等),命中 → 报警事件;
//     条件恢复且保持 hold 秒后自动恢复 —— 演示"真实参数驱动的报警";
//   · 演示模拟(无 trigger,带 every/jitter):确定性 mulberry32 按
//     simEvery±jitter 秒注入一条模拟报警(演示"报警列表偶尔弹新条目"),
//     保持 simHold 秒后自动恢复;同一源不重复(bySrc 表)防刷屏。
// 语义:
//   · update(delta, ctx) 每帧:δ>0 才推进(暂停冻结,与 T-045 时钟一致);
//   · ack(id) 确认报警(active → acked);
//   · reset() 随时钟重置:事件全部清空、注入定时回初始;
//   · snapshot() 组织面板数据(活跃计数 + 最近列表 + 状态灯)。
// 真实 telemetry 接入(T-055 数据接口抽象层)后 trigger 改由接口数据驱动。
import { mulberry32 } from './kpi.js'; // 复用 T-046 确定性伪随机(模拟注入同源)
import { alarmDelaySpec, alarmDelayKeyOf, stepAlarmDelay, alarmDelayStats, createAlarmDelayState } from '../config/alarm-delay.js'; // ⑧ 产生侧 on/off-delay 抖振抑制计时器(零 THREE/DOM 事实源)

// ---------- 报警源定义表 ----------
// id      = 报警源唯一标识(事件关联 / 去重);
// device  = 关联设备 devKey(T-049 DEVICE_DEFS,3D 报警环挂载定位用);
// name    = 设备中文名(面板列表展示);
// level   = 'alarm' 红色报警 / 'warn' 黄色警示;
// text    = 报警内容(中文,面板展示);
// trigger = 规则触发纯函数(入参 = T-049 采集参数平铺对象),返回布尔;
//           缺省 = 演示模拟源(按 every±jitter 秒确定性注入);
// minGap  = 同源最小触发间隔(秒):规则恢复后距上次触发不足该值则跳过,
//           防止"周期性真实条件"(如 AGV 每 16s 避让)刷屏报警。
export const ALARM_SOURCES = [
  // ── 规则触发源(trigger 读 T-049 采集参数,与全厂仿真同源) ──
  {
    id: 'furnaceOver',
    device: 'furnace', name: '钢化炉加热段',
    level: 'alarm', text: '加热区温度超限',
    trigger: (raw) => !!raw.tempOver, // 与 T-049 DEVICE_DEFS.furnace 规则同源(tempSim 4 区 > 设定+15)
  },
  {
    id: 'autoclavePress',
    device: 'autoclave', name: '高压釜',
    level: 'warn', text: '釜内压力偏高',
    trigger: (raw) => (raw.pressure || 0) > 1.45, // 釜压演示波动 1.2±0.08,一般不超(能力展示)
  },
  {
    id: 'glueTemp',
    device: 'glue', name: '中空自动打胶机',
    level: 'warn', text: '胶料温度异常',
    trigger: (raw) => (raw.glueTemp || 0) > 44, // 胶温演示 42±1.5,一般不超
  },
  {
    id: 'agvWait',
    device: 'agv', name: '激光导航 AGV',
    level: 'warn', text: '交叉口避让停车',
    minGap: 40, // 避让周期 16s,至少隔 40s 才弹一次(演示节奏)
    trigger: (raw) => !!raw.waiting, // T-042 交叉口周期让行(与导航状态机同源)
  },
  {
    id: 'mistLow',
    device: 'edging', name: '四边磨边机',
    level: 'warn', text: '磨削冷却水雾不足',
    minGap: 30,
    trigger: (raw) => (raw.workCount || 0) > 0 && (raw.mistPct || 0) < 40, // 进料瞬间水雾包络未爬满
  },
  {
    id: 'vacpressLow',
    device: 'vacpress', name: '真空辊压机',
    level: 'warn', text: '真空度不足',
    trigger: (raw) => (raw.vacuumKpa || -999) > -20, // 与 T-049 规则一致(演示值 -80±4 不触发)
  },

  // ── 演示模拟源(sim:确定性注入,演示"报警列表偶尔弹新条目"而不打扰) ──
  {
    id: 'simDust',
    device: 'asrs', name: '智能立体仓库',
    level: 'warn', text: '库区扬尘浓度偏高',
    every: 46, jitter: 14,
  },
  {
    id: 'simCoolant',
    device: 'quench', name: '风栅急冷段',
    level: 'warn', text: '冷却水塔液位偏低',
    every: 68, jitter: 20,
  },
  {
    id: 'simPower',
    device: 'furnace', name: '钢化炉加热段',
    level: 'alarm', text: '厂区功率波动超限',
    every: 95, jitter: 25,
  },
];

// ---------- 报警中心(有状态:事件生命周期管理) ----------
export class AlarmCenter {
  constructor(cfg = {}, { seed = 20260805 } = {}) {
    this.cfg = cfg;
    this._rng = mulberry32(seed); // 确定性伪随机(模拟源挑选/注入时刻抖动)
    this.reset();
  }

  reset() {
    this._delayState = createAlarmDelayState(); // ⑧ 产生侧 on/off-delay 计时台账(随时钟重置整体清零)
    this.simT = 0; // 累计仿真时间(秒,与状态机/时钟同源)
    this.events = []; // 全部事件(最新在前,环形裁剪)
    this._bySrc = new Map(); // sourceId → 未恢复事件对象(同一源不重复)
    this._seq = 0; // 事件序号(AL-001 递增)
    this._lastTriggerAt = new Map(); // sourceId → 上次触发时刻(规则防抖)
    this.nextSimAt = this.cfg.simFirst || 12; // 首条模拟报警时刻(演示开场 ~12s 后)
  }

  // 每帧推进(ctx = { devRaw }):
  //   devRaw —— T-049 collectDevRaw 采集参数平铺(规则触发输入,与全厂仿真同源);
  //   δ>0 才推进(暂停冻结,与 T-045 时钟系统天然一致)。
  update(delta, ctx = {}) {
    if (!(delta > 0)) return this;
    this.simT += delta;
    const raw = ctx.devRaw || {};
    // ⑧ 产生侧 on/off-delay 抖振抑制计时器(P2 ⑧ 第四子项,2026-11-16):
    //   cfg.delay 缺省或 enabled:false → 下方 ① 历史路径逐字保留(关闭态逐位复现);
    //   启用 → 按每源「连续命中 / 连续消失」计时产生与恢复。
    //   仅作用于 ALARM_SOURCES 中带 trigger 的**连续条件**规则源;异常引擎离散
    //   事件 inject() 与演示模拟源(② ③)仍按原节拍,不延时、不改变 ANDON / 声音口径。
    const delayCfg = this.cfg.delay || null;
    if (!delayCfg || !delayCfg.enabled) {
    // ① 规则触发/恢复:命中且同源无活跃事件 → 产生;条件恢复且保持 hold 秒 → 自动恢复
    for (const src of ALARM_SOURCES) {
      if (!src.trigger) continue;
      const ev = this._bySrc.get(src.id);
      const hit = !!src.trigger(raw);
      if (hit && !ev) {
        const last = this._lastTriggerAt.get(src.id) ?? -1e9;
        if (this.simT - last >= (src.minGap || 0)) this._spawn(src);
      } else if (!hit && ev && this.simT - ev.time > this.cfg.hold) {
        this._resolve(ev);
      }
    }
    } else {
      // ①' 启用态:on-delay 滤除瞬时尖峰,off-delay 抑制条件回弹造成的反复恢复;
      //     既有 cfg.hold 最短保持与 minGap 同源防刷屏并联保留,只推迟不提前。
      const spec = alarmDelaySpec(delayCfg);
      for (const src of ALARM_SOURCES) {
        if (!src.trigger) continue;
        const ev = this._bySrc.get(src.id);
        const hit = !!src.trigger(raw);
        const key = alarmDelayKeyOf(src.id);
        const step = stepAlarmDelay(this._delayState, key, hit, !!ev, delta, spec);
        this._delayState = step.state;
        if (step.decision === 'raise') {
          const last = this._lastTriggerAt.get(src.id) ?? -1e9;
          if (this.simT - last >= (src.minGap || 0)) this._spawn(src);
        } else if (step.decision === 'clear' && ev && this.simT - ev.time > this.cfg.hold) {
          this._resolve(ev);
        }
      }
    }
    // ② 演示模拟注入:到点从未活跃的模拟源中确定性挑一条(演示"偶尔弹新条目")
    if (this.simT >= this.nextSimAt) {
      const free = ALARM_SOURCES.filter((s) => !s.trigger && !this._bySrc.has(s.id));
      if (free.length) this._spawn(free[Math.floor(this._rng() * free.length)]);
      const base = this.cfg.simEvery || 55;
      this.nextSimAt = this.simT + base * (0.6 + 0.8 * this._rng()); // 0.6~1.4×平均间隔
    }
    // ③ 模拟事件自动恢复(保持 simHold 秒后;先收集再删除,避免迭代中改 Map)
    const due = [];
    for (const ev of this._bySrc.values()) {
      if (ev.sim && this.simT - ev.time > (this.cfg.simHold || 10)) due.push(ev);
    }
    for (const ev of due) this._resolve(ev);
    return this;
  }

  _spawn(src) {
    const ev = {
      id: `AL-${String(++this._seq).padStart(3, '0')}`,
      time: +this.simT.toFixed(1), // 产生时刻(仿真时间,面板 HH:MM:SS)
      sourceId: src.id,
      device: src.device, // 关联设备 devKey(3D 报警环挂载定位)
      name: src.name,
      level: src.level,
      text: src.text,
      state: 'active', // active(闪烁) → acked(已确认) → resolved(已恢复)
      ackAt: null,
      sim: !src.trigger, // 演示模拟源标记(按 simHold 自动恢复)
    };
    this.events.unshift(ev); // 最新在前(面板自上而下 = 时间倒序)
    if (this.events.length > (this.cfg.maxEvents || 60)) this.events.length = this.cfg.maxEvents;
    this._bySrc.set(src.id, ev);
    this._lastTriggerAt.set(src.id, this.simT);
    return ev;
  }

  _resolve(ev) {
    if (!ev || ev.state === 'resolved') return;
    ev.state = 'resolved';
    this._bySrc.delete(ev.sourceId);
  }

  // U-03 异常引擎真实事件注入(外部生产异常 → 报警中心;与 _spawn 同构):
  // src = { id 源键, device, name, level, text };同源已有「活跃未确认」事件则跳过
  // (防重复刷屏;acked/resolved 后同源可再次注入 —— 新一次异常产生新事件)。
  // 返回事件对象或 null(同源活跃中 / 缺关键字段)。
  inject(src) {
    if (!src || !src.id || !src.device) return null;
    const existing = this._bySrc.get(src.id);
    if (existing && existing.state === 'active') return null;
    return this._spawn({
      id: src.id,
      device: src.device,
      name: src.name || src.id,
      level: src.level === 'alarm' || src.level === 'warn' ? src.level : 'warn',
      text: src.text || src.name || src.id,
    });
  }

  // 确认报警(面板"确认"按钮):active → acked(灯转黄,停止闪烁)
  ack(id) {
    const ev = this.events.find((e) => e.id === id);
    if (ev && ev.state === 'active') {
      ev.state = 'acked';
      ev.ackAt = +this.simT.toFixed(1);
    }
    return ev;
  }

  // 全部确认(面板"全部确认"按钮,T-090 批量操作 —— GB/T 25000.51 操作效率:
  // 多条未确认报警时一键全转 acked,免逐条点击重复操作;SCADA 标准批量操作):
  // 返回本次确认条数(无 active 返回 0,幂等)。
  ackAll() {
    let n = 0;
    for (const ev of this.events) {
      if (ev.state === 'active') {
        ev.state = 'acked';
        ev.ackAt = +this.simT.toFixed(1);
        n += 1;
      }
    }
    return n;
  }

  // 最新未恢复报警(3D 报警环挂载):优先 alarm 级,其次最新产生;
  // 返回事件对象(含 device 定位)或 null(无未恢复报警,环隐藏)。
  latestActive() {
    let best = null;
    for (const ev of this.events) {
      if (ev.state !== 'active' && ev.state !== 'acked') continue;
      if (!best || (ev.level === 'alarm' && best.level !== 'alarm')) best = ev;
    }
    return best;
  }

  // 面板数据快照(报警面板刷新 / __ALARM__ 调试钩子共用)
  snapshot() {
    const active = this.events.filter((e) => e.state === 'active');
    const acked = this.events.filter((e) => e.state === 'acked');
    return {
      total: this.events.length,
      active: active.length,
      acked: acked.length,
      simT: +this.simT.toFixed(1),
      latest: this.latestActive(),
      events: this.events.slice(0, this.cfg.listMax || 6).map((e) => ({ ...e })),
    };
  }

  // 活跃报警计数(T-097 报警声音触发判据 —— 新增报警即 active 计数增加 → 鸣音):
  // 比 snapshot() 轻量(零拷贝零分配,主循环每帧调用两次仅 O(events) 遍历);
  // 纯逻辑,node 冒烟可测;active → acked/resolved 均不计入。
  activeCount() {
    let n = 0;
    for (const ev of this.events) if (ev.state === 'active') n += 1;
    return n;
  }

  // ⑧ 产生侧 on/off-delay 计时台账快照(调试与自动化探针;不改写事件 / 计数口径)
  delayStats() {
    const cfg = this.cfg.delay;
    return alarmDelayStats(this._delayState || {}, cfg || { enabled: false });
  }
}
