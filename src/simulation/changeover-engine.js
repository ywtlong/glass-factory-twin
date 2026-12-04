// 换型换产引擎(U-04):订单边界事件 —— 首/尾片标识、换型停顿、换型耗时计入交期。
// 解决:现状订单无缝连续切换(placeOrder 即下发,无换型损失,交期不体现切换成本)。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 换型类型(按两笔订单差异程度,纯函数 changeoverTypeOf):
//     · none     规格完全相同 → 无缝连续生产(无换型);
//     · param    参数调整(短,120s):同品种同类型规格微差 → 钢化参数/刀路重载;
//     · sheet    原片规格切换(中,240s):品种切换(白玻→绿玻)→ 换原片 + 重新排版;
//     · material 胶桶更换(长,480s):中空 ↔ 夹胶 → 换胶 + 清洗打胶头;
//  ② 换型耗时:changeoverDuration(type, cfg) 配置化(param/sheet/material 三档);
//  ③ 交期体现:换型损失直接计入新订单 eta(eta += dur),订单看板交期顺延;
//  ④ 排程损失:scheduler.holdUntil(换型锁)—— 换型期间新订单片不立即下发
//     (drip 检查 holdUntil,体现"换型停产"而非无缝衔接);
//  ⑤ 事件流:notifyOrderPlaced(order, at) 返回 changeover_start 事件
//     (含 from/to/type/dur/endAt),update(delta) 推进倒计时 → changeover_done;
//     main.js 桥接报警面板/订单看板/__CHANGEOVER__ 钩子;
//  ⑥ 豁免:首单无换型 + graceOrders(默认 3)豁免初始订单序列 —— 演示开场 3 笔
//     模板订单视为"开工排产",不拖慢开场;后续追加订单(如演示剧本 PO-004)换型生效。
import { fmtEta } from './scheduler.js'; // 仅复用交期文本格式化(纯函数,零耦合)
import { SIM } from '../config/simulation-config.js'; // A4 第 3 批:换型耗时回退值取配置

// ---------- 配置归一 ----------
// A4 第 3 批(2026-09-22):耗时**回退值改取 SIM.changeover 配置**(原为模块内硬编码常量),
// 实现单一事实来源 —— 调整换型耗时改配置即可,无需改代码。
// **口径提示**:配置取「**柔性快换 / 智能线**」档位(参数 120s / 原片 240s / 胶桶 480s);
// 真实行业中传统换型需 **2~4 h**、快换型 10~15 min、智能一体机约 1 min、换型 <3 min(天恒案例)。
// A4 第 4 批(红队复核修正):本项在台账 §8.6 判「**符合(按柔性快换线口径)**」——
// "是否符合"取决于**基准线型**:以柔性线为基准即在真实区间内 ✓,以传统线为基准则为偏离。
// **本项目场景即柔性线,故记"符合"并注明基准。**
export function normalizeChangeoverOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const d = SIM.changeover && typeof SIM.changeover === 'object' ? SIM.changeover : {};
  const pickNum = (v, fallback) => (Number.isFinite(v) && v >= 0 ? v : fallback);
  const pickInt = (v, fallback) => (Number.isInteger(v) && v >= 0 ? v : fallback);
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    param: pickNum(o.param, pickNum(d.param, 120)), // 参数调整(秒)
    sheet: pickNum(o.sheet, pickNum(d.sheet, 240)), // 原片规格切换(秒)
    material: pickNum(o.material, pickNum(d.material, 480)), // 胶桶更换(秒)
    graceOrders: pickInt(o.graceOrders, pickInt(d.graceOrders, 3)), // 初始订单豁免数
  };
}

// ---------- 换型类型判定(纯函数,node 可测) ----------
// from/to = 订单对象 {type:'中空'|'夹胶', items:[{w,h,count,tint}]}。
export function changeoverTypeOf(from, to) {
  if (!from || !to || !from.type || !to.type) return 'none';
  if (from.type !== to.type) return 'material'; // 中空 ↔ 夹胶 → 胶桶更换(最长)
  const f0 = Array.isArray(from.items) ? from.items[0] : null;
  const t0 = Array.isArray(to.items) ? to.items[0] : null;
  if (!f0 || !t0) return 'param';
  if (f0.tint !== t0.tint) return 'sheet'; // 品种切换 → 原片规格切换
  if (f0.w !== t0.w || f0.h !== t0.h) return 'param'; // 规格微差 → 参数调整
  return 'none'; // 同类型同品种同规格 → 无缝连续
}

// ---------- 换型耗时(纯函数) ----------
export function changeoverDuration(type, cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  if (type === 'material') return Number.isFinite(c.material) ? c.material : 480;
  if (type === 'sheet') return Number.isFinite(c.sheet) ? c.sheet : 240;
  if (type === 'param') return Number.isFinite(c.param) ? c.param : 120;
  return 0;
}

// ---------- 换型引擎(状态类) ----------
export function createChangeoverEngine({ settings, onEvent } = {}) {
  const cfg = normalizeChangeoverOpts(settings);
  const state = {
    currentOrder: null, // 最近一笔订单(换型基准)
    active: null, // 进行中换型 {id,type,fromId,toId,dur,remain,endAt,startAt}
    completed: 0, // 已完成换型次数
    processed: 0, // 已处理订单数(graceOrders 豁免)
    counts: { param: 0, sheet: 0, material: 0 },
    events: [], // 最近事件(不含 order 引用,防循环)
  };
  let seq = 0;

  function emit(ev) {
    const copy = { ...ev };
    delete copy.order; // 剥离对象引用(事件对外只含 id/type/dur 等标量)
    state.events.unshift(copy);
    if (state.events.length > 10) state.events.length = 10;
    if (typeof onEvent === 'function') onEvent(ev); // 回调传完整事件(含 order 引用)
    return ev;
  }

  // 新订单到达(placeOrder 后由 main.js 调用):与上一订单比较 → 触发换型。
  // 返回换型事件(changeover_start)或 null(首单 / 豁免 / 规格相同)。
  // 副作用:换型损失计入该订单 eta(交期顺延);etaText 同步(复用 scheduler fmtEta)。
  function notifyOrderPlaced(order, at = 0) {
    if (!order || !cfg.enabled) return null;
    const prev = state.currentOrder;
    state.currentOrder = order;
    state.processed += 1;
    order.changeover = null;
    if (!prev) return null; // 首单无换型
    if (state.processed <= cfg.graceOrders) return null; // 初始订单序列豁免(开工排产)
    const type = changeoverTypeOf(prev, order);
    if (type === 'none') return null;
    const dur = changeoverDuration(type, cfg);
    seq += 1;
    const ev = {
      id: `CO-${String(seq).padStart(3, '0')}`,
      kind: 'changeover_start',
      type,
      fromId: prev.id,
      toId: order.id,
      dur,
      startAt: +at.toFixed(1),
      endAt: +(at + dur).toFixed(1),
      remain: dur,
      order,
    };
    state.active = ev;
    state.counts[type] += 1;
    order.changeover = { type, dur, startAt: ev.startAt, endAt: ev.endAt };
    // 换型损失计入该订单交期(eta 顺延;OrderBoard 以 o.eta 计算倒计时/超期/紧张)
    if (Number.isFinite(order.eta)) {
      order.eta += dur;
      if (typeof order.etaText === 'string') order.etaText = fmtEta(order.eta);
    }
    emit(ev);
    return ev;
  }

  function isActive() {
    return !!state.active;
  }

  function remaining() {
    return state.active ? state.active.remain : 0;
  }

  // 每帧推进换型倒计时:到 0 → changeover_done + 解锁(返回本帧事件数组)
  function update(delta) {
    if (!state.active || !(delta > 0)) return [];
    state.active.remain = Math.max(0, state.active.remain - delta);
    if (state.active.remain > 0) return [];
    const done = {
      id: state.active.id,
      kind: 'changeover_done',
      type: state.active.type,
      fromId: state.active.fromId,
      toId: state.active.toId,
      dur: state.active.dur,
      endAt: state.active.endAt,
      order: state.active.order,
    };
    state.active = null;
    state.completed += 1;
    emit(done);
    return [done];
  }

  // 重置(随 T-045 时钟重置):清空基准/进行中换型/计数 —— 新开工无换型,前 graceOrders
  // 笔订单重新豁免(与 scheduler.reset 配套,由 main.js 在重置回调中调用)
  function reset() {
    state.currentOrder = null;
    state.active = null;
    state.completed = 0;
    state.processed = 0;
    state.counts = { param: 0, sheet: 0, material: 0 };
    state.events.length = 0;
    seq = 0;
  }

  function snapshot() {
    return {
      enabled: cfg.enabled,
      graceOrders: cfg.graceOrders,
      currentOrderId: state.currentOrder ? state.currentOrder.id : null,
      active: state.active
        ? {
            id: state.active.id, type: state.active.type,
            fromId: state.active.fromId, toId: state.active.toId,
            dur: state.active.dur, remain: +state.active.remain.toFixed(1),
            startAt: state.active.startAt, endAt: state.active.endAt,
          }
        : null,
      completed: state.completed,
      processed: state.processed,
      counts: { ...state.counts },
      events: state.events.slice(),
    };
  }

  return { notifyOrderPlaced, isActive, remaining, update, reset, snapshot };
}
