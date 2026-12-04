// 片级追踪高亮(T-053,M5 数据驾驶舱第八任务):点选批次 / 输入编号,高亮其在厂内位置
// 定位:PLAN.md 三大卖点镜头之二 ——"玻璃片级追踪高亮(点选批次,高亮其在厂内位置)"。
//      数据孪生层把"玻璃状态机 + 订单调度"组织成"批次 → 每片玻璃当前厂内位置"的
//      追踪视图;3D 高亮标记(黄环 + 光柱)由 main.js 层按定位锚点挂接(链上玻璃
//      精确跟随、工位/排队/成品挂区域锚点),面板提供"点选批次 / 输入编号"入口。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 查询 / 位置映射 / 快照派生可 node 冒烟测试;
//  ② 三种追踪模式:order(按订单批次,含已完工 → 成品区)/ piece(按玻璃编号
//     GL-XXXX)/ all(全部在制,全厂"活工厂"分布全景);
//  ③ 位置文本 = 状态键 → 厂内区域映射(与 T-036 状态机 / 厂区布局一一对应):
//     钢化按链上累计位移细分(上片台/炉内加热/风栅急冷/下片台,与 T-040 段边界
//     同源),中空/夹胶按阶段耗时细分到工位(lineSlot,与 T-041 同源);
//  ④ 追踪状态由面板交互(点选批次按钮 / 输入编号)驱动,reset() 随 T-045 时钟清空;
//  ⑤ 真实 telemetry 接入(T-055 数据接口抽象层)后,位置可改为接口提供的坐标。
import { SIM } from '../config/simulation-config.js';
import { lineSlot } from '../simulation/line-anim.js';

// 玻璃编号输入归一化(T-089,GB/T 25000.51 可操作性"错误预防/输入容错"):
//   接受常见输入变体并归一到规范形 "GL-XXXX"(4 位补零):
//   · 大小写不敏感:'gl-1' / 'GL-1' → 'GL-0001';
//   · 分隔符容错:'GL0001' / 'GL 0001' / 'gl 1' → 'GL-0001';
//   · 纯数字快捷输入:'1' → 'GL-0001';
//   · 非玻璃编号(如订单号 PO-001 / 乱码)→ null(调用方提示格式错误)。
// 纯函数,node 可测;非法输入返回 null 而非抛错(错误预防,不中断交互)。
export function normalizePieceId(raw) {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!v) return null;
  const m = /^GL-?(\d+)$/.exec(v) || /^(\d+)$/.exec(v);
  if (!m) return null;
  return `GL-${m[1].padStart(4, '0')}`;
}

// 状态 → 厂内位置文本(片级追踪核心:每片玻璃当前在哪一步 / 哪个区域;
// 与 T-036 状态键一一对应;钢化 / 中空 / 夹胶的细分见 locOf)
export const STATE_LOC = {
  PENDING_CUT: '原片上片台待切',
  CUTTING: 'CNC 切割机台面',
  EDGING: '四边磨边机',
  WASHING: '卧式清洗机',
  TEMPERING: '钢化炉(加热/风栅)',
  INSULATING: '中空线',
  LAMINATING: '夹胶线',
  FINISHED: '成品区',
};

// 工位键 → 中文名(与 T-041 工位序列 key 对应;A2 第 5 轮中空线全线 8 站时序化,
// 补西半段 6 站名 —— 片级追踪在除膜/立洗/灯检/铝框装配/丁基胶/翻转均可落位)
export const STATION_NAME = {
  defilm: 'Low-E 除膜机',
  vwash: '立式清洗干燥',
  iglight: '灯检定位台',
  spacer: '铝框装配台',
  butylcoat: '丁基胶涂布机',
  igpress: '合片压合机',
  igflip: '中空线翻转台',
  glue: '自动打胶机',
  lamroom: '合片室',
  vacpress: '真空辊压机',
};

// 单片 → 厂内位置文本(纯函数,node 可测):
//   · 钢化:按"阶段耗时 × 链速 = 链上累计位移 D"与 T-040 段边界对比,细分
//     上片台 → 炉内加热 → 炉↔风栅接驳 → 风栅急冷 → 下片台(核心卖点:指出
//     该玻璃此刻在炉内还是已在急冷);
//   · 中空/夹胶:按阶段耗时落入的工位细分(与 T-041 lineSlot 同源);
//   · 其余状态:STATE_LOC 基础映射。
export function locOf(piece, cfg = SIM) {
  if (!piece) return '-';
  // A3 第 1 轮:报废片位置 = 报废区(待清运)—— 报废后状态冻结在报废时工位,
  //   若仍显示工序位置会与"已退出流转"的状态机事实矛盾(追踪一致性)。
  //   位置文本带上报废原因摘要,让"为什么在这"可指认。
  if (piece.scrapped) {
    return `报废区(待清运)${piece.scrapReason ? ' · ' + piece.scrapReason : ''}`;
  }
  // 钢化细分(段边界与 T-040 temper.furnace/quench 同源;链速读钢化线链第一段)
  if (piece.state === 'TEMPERING') {
    const tf = cfg.temper;
    const sp = cfg.conveyor.chains[1].segs[0].speed; // 钢化线链速(单一数据源,勿硬编码)
    const D = piece.stateT * sp; // 链上累计位移(米,0.35m/s 匀速)
    if (D < tf.furnace.start) return '钢化线上片台';
    if (D < tf.furnace.end) return '钢化炉(加热段)';
    if (D < tf.quench.start) return '炉↔风栅接驳';
    if (D < tf.quench.end) return '风栅急冷段';
    return '钢化线下片台';
  }
  // 中空/夹胶工位细分(与 T-041 lineSlot 同源,展示"在第几道工序")
  if (piece.state === 'INSULATING' || piece.state === 'LAMINATING') {
    const s = lineSlot(piece.state, piece.stateT, cfg);
    if (s) return `${STATE_LOC[piece.state]} · ${STATION_NAME[s.station] || s.station}`;
  }
  return STATE_LOC[piece.state] || piece.stateName;
}

// 查询匹配玻璃:按追踪模式从状态机筛出目标玻璃(纯函数,node 可测)
// mode: 'order' 按订单批次(含已完工 → 成品区)/ 'piece' 按编号(至多 1 片)/
//       'all' 全部在制(成品不入追踪,防"成品区无限累积"淹没视图)
export function queryPieces(flow, mode, key) {
  const out = [];
  if (!flow) return out;
  for (const id of flow.order) {
    const p = flow.getById(id);
    if (!p) continue;
    if (mode === 'order') {
      if (p.orderId === key) out.push(p);
    } else if (mode === 'piece') {
      if (p.id === key) { out.push(p); break; } // 编号唯一,命中即止
    } else if (mode === 'all') {
      // A3 第 1 轮:报废片**退出流转**(不计在制/完工/投料单位)→ 不进"全部在制"
      //   追踪(与 glass-sim.stats() 的 wip 口径一致:总片−完工−报废);按编号/批次
      //   定向追踪仍可见(报废是重要事实,定向查询必须能查到"它已报废、在报废区")
      if (p.state !== 'FINISHED' && !p.scrapped) out.push(p);
    }
  }
  return out;
}

// 单片 → 追踪行(派生:编号/状态/位置/阶段进度,纯函数)
// A3 第 1 轮:补 scrap(是否已报废)/ reworkCount(返工次数)—— 面板可标注
//   "返工 ×1""已报废",与片级 history 一致(历史含 rework 记录即发生过返工)
// A3 第 2 轮:报废片展示口径 —— stateName = "已报废"(state 键仍为原工序键,
//   状态机历史语义不动,只改**展示名**);progress = 1(报废即终态,不再推进,
//   进度条停在中间会让人误以为"还在加工")。
export function pieceRow(p, cfg = SIM) {
  const scrapped = !!p.scrapped;
  const dur = scrapped ? 0 : cfg.stageDuration[p.state] || 0;
  return {
    id: p.id,
    orderId: p.orderId || '-',
    state: p.state,
    stateName: scrapped ? '已报废' : p.stateName,
    loc: locOf(p, cfg),
    progress: scrapped ? 1 : dur > 0 ? Math.min(1, p.stateT / dur) : 1, // 阶段进度 0..1(成品/报废/终态 = 1)
    finished: p.state === 'FINISHED',
    scrap: scrapped,
    reworkCount: p.reworkCount || 0,
    degraded: !!p.degraded,
  };
}

// 片级追踪状态类:维护"追踪什么"(模式 + 关键字),按状态机派生追踪快照
export class PieceTrace {
  constructor() {
    this.mode = null; // null | 'order' | 'piece' | 'all'
    this.key = null; // 订单号(PO-001)或玻璃编号(GL-0001)
    this.label = ''; // 追踪范围展示文本(面板标题旁,如"批次 PO-001")
  }

  // 追踪一个订单批次(如 PO-001):该订单全部玻璃(在制 + 已完工)
  setOrder(orderId) {
    if (!orderId) return { ok: false, reason: '订单号为空' };
    this.mode = 'order';
    this.key = orderId;
    this.label = `批次 ${orderId}`;
    return { ok: true };
  }

  // 追踪单片(按玻璃编号 GL-XXXX;T-089 输入先归一化容错,不存在返回
  // {ok:false, reason}(面板提示))
  setPiece(id, flow) {
    if (!id) return { ok: false, reason: '请输入玻璃编号' };
    const norm = normalizePieceId(id);
    if (!norm) return { ok: false, reason: '编号格式应为 GL-XXXX(如 GL-0001)' };
    if (flow && !flow.getById(norm)) return { ok: false, reason: `未找到 ${norm}` };
    this.mode = 'piece';
    this.key = norm;
    this.label = `玻璃 ${norm}`;
    return { ok: true };
  }

  // 追踪全部在制玻璃(全厂"活工厂"分布全景)
  setAll() {
    this.mode = 'all';
    this.key = null;
    this.label = '全部在制';
    return { ok: true };
  }

  // 清空追踪(3D 标记隐藏、面板回未追踪态)
  clear() {
    this.mode = null;
    this.key = null;
    this.label = '';
  }

  isActive() {
    return this.mode !== null;
  }

  // 当前追踪模式匹配的玻璃 ID 列表(3D 高亮标记每帧用,与 snapshot 同查询源)
  targetIds(flow) {
    if (!this.isActive() || !flow) return [];
    return queryPieces(flow, this.mode, this.key).map((p) => p.id);
  }

  // 追踪快照(供面板刷新 / 无头验证):范围徽标 + 匹配玻璃行(按状态机顺序)
  snapshot({ flow } = {}) {
    if (!this.isActive() || !flow) {
      return { active: false, label: '', mode: null, key: null, total: 0, wip: 0, finished: 0, rows: [] };
    }
    const rows = queryPieces(flow, this.mode, this.key).map((p) => pieceRow(p));
    const wip = rows.filter((r) => !r.finished).length;
    return {
      active: true,
      label: this.label,
      mode: this.mode,
      key: this.key,
      total: rows.length,
      wip,
      finished: rows.length - wip,
      rows,
    };
  }
}
