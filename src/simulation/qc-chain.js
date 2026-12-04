// 质检链补全(U-07):崩边自动检测 / 中空露点检测 / 夹胶气泡目检 / 成品合格证贴标;
// 质检结果写入片级追踪(piece.qc),一次合格率 KPI 由质检事件真实累计。
// 解决:现状质检仅灯检台(iglight)一处,无系统质检链,合格率无真实统计来源。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 4 质检站(与真实工艺位置对应):
//     · chipping 崩边自动检测(磨边后,磨边线)
//     · dewpoint 中空露点检测(中空线,仅中空订单)
//     · bubble   夹胶气泡目检(夹胶线,仅夹胶订单)
//     · final    成品合格证贴标(成品区,终检)
//  ② 过站判定:玻璃当前状态序号 ≥ 检测点状态序号(已过该工位)→ 质检一次;
//     订单类型不匹配的站跳过;每片每站仅检一次(p.qc[id] 指纹);
//  ③ 判定:复用数据中枢 qcResult(rng, piece)(合格率 94%,缺陷池崩边/露点/气泡/划伤),
//     确定性 mulberry32(独立种子,与生产数据中枢 RNG 互不污染);
//  ④ 一次合格率:成品且适用站全部检完 → 按片累计 firstPass/pieces
//     (首检全过的玻璃占比 —— 与 KPI 良率(U-03 缺陷配额驱动)口径区分);
//  ⑤ 事件流:onInspect({stationId, pieceId, pass, defect, at}) 由 main.js 桥接
//     (片级追踪写入 / 面板展示 / 调试钩子);__QCCHAIN__ 钩子供自动化断言。
import { qcResult } from './production-data.js';

// 状态顺序(与 SIM.states 键序一致;过站判定用序号比较)
const STATE_ORDER = ['PENDING_CUT', 'CUTTING', 'EDGING', 'WASHING', 'TEMPERING', 'INSULATING', 'LAMINATING', 'FINISHED'];

// 4 质检站(导出供测试断言)
export const QC_STATIONS = [
  { id: 'chipping', name: '崩边自动检测', after: 'EDGING', defect: '崩边', line: '磨边线', orderType: null },
  { id: 'dewpoint', name: '中空露点检测', after: 'INSULATING', defect: '露点不合格', line: '中空线', orderType: '中空' },
  { id: 'bubble', name: '夹胶气泡目检', after: 'LAMINATING', defect: '夹胶气泡', line: '夹胶线', orderType: '夹胶' },
  { id: 'final', name: '成品合格证', after: 'FINISHED', defect: '终检不合格', line: '成品区', orderType: null },
];

export function normalizeQcOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    seed: Number.isInteger(o.seed) ? o.seed : 20260819,
  };
}

// mulberry32 确定性伪随机(与 production-data 同族,独立种子)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 质检链(状态类) ----------
export function createQcChain({ settings, onInspect } = {}) {
  const cfg = normalizeQcOpts(settings);
  const rng = mulberry32(cfg.seed);
  const state = {
    total: 0, // 检次
    ok: 0, // 合格检次
    defect: 0, // 缺陷检次
    pieces: 0, // 完成全部适用站质检的玻璃数(按片)
    firstPass: 0, // 首检全过玻璃数(一次合格率分子)
    finalPass: 0, // P1-④ 第 2 轮:最终合格片数(返工后仍合格、且未降级 → 最终合格率分子)
    events: [], // 最近质检事件(环形)
  };

  function idxOf(st) {
    const i = STATE_ORDER.indexOf(st);
    return i < 0 ? -1 : i;
  }
  // 该玻璃适用哪些质检站(按订单类型过滤)
  function appliedStations(p) {
    return QC_STATIONS.filter((st) => !st.orderType || p.orderType === st.orderType);
  }
  // 玻璃是否已过检测点(after 状态序号)
  function passed(p, st) {
    const now = idxOf(p.state);
    const after = idxOf(st.after);
    return now >= 0 && after >= 0 && now >= after;
  }
  function checkedAll(p) {
    return appliedStations(p).every((st) => p.qc && p.qc[st.id]);
  }
  function passAll(p) {
    return appliedStations(p).every((st) => p.qc && p.qc[st.id] && p.qc[st.id].pass);
  }

  // 每帧轮询:对过站玻璃执行质检(返回本帧质检事件数组)
  function update(flow) {
    if (!cfg.enabled) return [];
    if (!flow || !flow.order || !flow.pieces) return [];
    const out = [];
    for (const id of flow.order) {
      const p = flow.pieces.get(id);
      if (!p || !p.state) continue;
      const now = idxOf(p.state);
      if (now < idxOf('EDGING')) continue; // 未到首个检测点
      for (const st of QC_STATIONS) {
        if (st.orderType && p.orderType !== st.orderType) continue; // 线别不匹配
        if (!passed(p, st)) continue; // 未过站
        if (p.qc && p.qc[st.id]) continue; // 已检
        const res = qcResult(rng, p);
        const at = +flow.time.toFixed(1);
        p.qc = p.qc || {};
        p.qc[st.id] = { pass: res.pass, defect: res.defect, at };
        state.total += 1;
        if (res.pass) state.ok += 1; else state.defect += 1;
        const ev = { stationId: st.id, stationName: st.name, pieceId: p.id, pass: res.pass, defect: res.defect, at };
        state.events.unshift(ev);
        if (state.events.length > 12) state.events.length = 12;
        if (typeof onInspect === 'function') onInspect(ev);
        out.push(ev);
      }
      // 一次合格率:成品且适用站全检 → 按片累计(仅计一次)
      if (p.state === 'FINISHED' && checkedAll(p) && !p._qcCounted) {
        p._qcCounted = true;
        state.pieces += 1;
        if (passAll(p)) state.firstPass += 1;
        // P1-④ 第 2 轮 · **最终合格率**:走完全程、返工后仍合格、且**未降级为次品**的片占比。
        // 与"一次合格率"的行业口径区别:返工后复检通过的片**不计入一次合格率**(须首检即全过),
        // 但**计入最终合格率** —— **两者差值即"返工带来的增益"**。
        // (报废片到不了 FINISHED,天然不进分母;降级片虽完工但属次品,排除。)
        if (passAll(p) && !p.degraded) state.finalPass += 1;
      }
    }
    return out;
  }

  function reset() {
    state.total = 0;
    state.ok = 0;
    state.defect = 0;
    state.pieces = 0;
    state.firstPass = 0;
    state.events.length = 0;
  }

  function snapshot() {
    return {
      enabled: cfg.enabled,
      stations: QC_STATIONS.map((s) => ({ id: s.id, name: s.name, line: s.line })),
      total: state.total,
      ok: state.ok,
      defect: state.defect,
      pieces: state.pieces,
      firstPass: state.firstPass,
      // 一次合格率(按片,0..1;无完工片保持 1 = 未生产无不合格)
      firstPassRate: state.pieces > 0 ? +(state.firstPass / state.pieces).toFixed(4) : 1,
      // P1-④ 第 2 轮:最终合格片数 + 最终合格率(含"返工后复检通过"的片;见 update 内注释)
      finalPass: state.finalPass,
      finalPassRate: state.pieces > 0 ? +(state.finalPass / state.pieces).toFixed(4) : 1,
      events: state.events.slice(),
    };
  }

  return { update, reset, snapshot };
}
