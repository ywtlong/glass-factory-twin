// 生产异常工况事件引擎(U-03):以「确定性真实事件流」取代报警中心的随机演示注入。
// 解决:现状报警 = 随机注入演示条目(与生产无因果);glass-sim 无异常状态。
// 设计(纯逻辑,零 THREE 零 DOM,node 可测):
//  ① 4 类异常源(对齐 production-data.js anomalyTemplates):
//     · edge_chipping 磨边崩边(中)  —— 磨边线 → 剔次品入离线料箱(良率真实来源)
//     · roller_jam    辊道堵片(高)  —— 钢化线 → 线体待料 + 操作员处置
//     · estop         急停按钮(严重)—— 全线停机,holdDown 秒后自动复位(OEE 可用性来源)
//     · rework        返工回流(低)  —— 中空线 → 返工件回流重磨(一次合格率来源)
//  ② 确定性:mulberry32(种子)+ 时间驱动 —— 每源到 nextAt 掷概率触发,同种子可复现;
//  ③ 防风暴:minGap 同类型最小间隔;estop 停机期其余源不触发(全厂急停一切暂停);
//  ④ 缺陷配额:defect 事件(崩边/返工)产生配额 → KpiSim 完工判定真实计入 rejects
//     (main.js 每帧 takeDefectQuota() 传递,替代完工随机 defectRate);
//  ⑤ 联动回调:update() 返回本帧产生的事件数组,main.js 桥接 alarmCenter.inject
//     (报警面板真实事件) + andon.triggerAnomaly(3D 安灯) + soundFX.alarm(听觉);
//  ⑥ 状态:estopDown(停机标志)/待料标志 —— 供 KPI 可用性与产线状态真实联动。
import { anomalyTemplates } from './production-data.js';

// mulberry32 确定性伪随机(与 production-data 同源,零依赖)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 配置归一 ----------
export function normalizeAnomalyOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    enabled: o.enabled !== undefined ? !!o.enabled : true,
    seed: Number.isInteger(o.seed) ? o.seed : 20260819,
    // 全局节奏缩放(演示可加快异常密度)
    pace: Number.isFinite(o.pace) && o.pace > 0 ? o.pace : 1,
    sources: Array.isArray(o.sources) && o.sources.length
      ? o.sources : defaultSources(),
  };
}

// 默认 4 类异常源(与 anomalyTemplates() 语义对齐;首次触发 / 周期 / 概率集中可调)
export function defaultSources() {
  return [
    {
      type: 'edge_chipping', name: '磨边崩边', level: 'warn', device: 'edging', line: '磨边线',
      text: '磨边崩边 · 剔次品入离线料箱',
      firstAt: 45, every: 55, jitter: 0.5, rate: 0.35, minGap: 40,
      defect: true, // 崩边 → 缺陷配额(良率真实来源)
    },
    {
      type: 'roller_jam', name: '辊道堵片', level: 'alarm', device: 'furnace', line: '钢化线',
      text: '辊道堵片 · 线体待料,操作员处置',
      firstAt: 90, every: 80, jitter: 0.5, rate: 0.3, minGap: 70,
      defect: false, jamHold: 6, // 堵片 → 待料 hold 秒
    },
    {
      type: 'estop', name: '急停按钮', level: 'alarm', device: 'furnace', line: '全线',
      text: '急停 · 全线停机,请复位',
      firstAt: 150, every: 130, jitter: 0.5, rate: 0.22, minGap: 120,
      defect: false, holdDown: 4, // 停机 holdDown 秒后自动复位
    },
    {
      type: 'rework', name: '返工回流', level: 'warn', device: 'iglight', line: '中空线',
      text: '露点不合格 · 返工件回流重磨',
      firstAt: 75, every: 70, jitter: 0.5, rate: 0.3, minGap: 60,
      defect: true, // 返工不合格 → 缺陷配额(一次合格率来源)
    },
  ];
}

// ---------- 异常事件引擎 ----------
// A3 第 1 轮(片级因果):缺陷源(崩边/返工)事件**落到具体玻璃片** ——
//   注入 `picker(src)`(由 main.js 提供,从 glassFlow 挑一片符合条件的 NG 片),
//   事件带 `pieceId` + `defect`;main.js 收到后调 `glassFlow.rework(pieceId, defect)`
//   走真实返工/报废路径。挑不到片(全厂无在制/无符合工序条件的片)→ 不带 pieceId,
//   退化为纯演示事件(向后兼容,不改变既有 4 源语义)。
export function createAnomalyEngine({ settings, onAnomaly, picker } = {}) {
  const o = normalizeAnomalyOpts(settings);
  const rng = mulberry32(o.seed);
  const state = {
    simT: 0,
    counts: {}, // type → 累计触发次数
    lastAt: {}, // type → 上次触发时刻
    nextAt: {}, // type → 下次可触发时刻
    estopDown: false, // 急停停机中
    estopUntil: 0,
    jamUntil: 0, // 辊道堵片待料截止
    defectQuota: 0, // 待消耗缺陷配额(崩边/返工)
    events: [], // 最近事件(环形)
  };
  // 初始化各源计时
  for (const src of o.sources) {
    state.counts[src.type] = 0;
    state.lastAt[src.type] = -1e9;
    state.nextAt[src.type] = (src.firstAt || 60) / o.pace;
  }

  function emit(src, pieceId, defect) {
    const ev = {
      id: `${src.type}-${String(state.counts[src.type] + 1).padStart(3, '0')}`,
      type: src.type,
      name: src.name,
      level: src.level,
      device: src.device,
      line: src.line,
      text: src.text,
      at: +state.simT.toFixed(1),
      pieceId: pieceId || null,
      // A3:缺陷名(仅缺陷源携带;供 main.js 调 glassFlow.rework(pieceId, defect)
      //   按缺陷决定返工目标工序 —— 崩边→磨边 / 露点→中空线 / 气泡→夹胶线)
      defect: defect || null,
    };
    state.counts[src.type] += 1;
    state.lastAt[src.type] = state.simT;
    state.events.unshift(ev);
    if (state.events.length > 12) state.events.length = 12;
    if (typeof onAnomaly === 'function') onAnomaly(ev);
    return ev;
  }

  // 每帧推进:返回本帧产生的事件数组(无事件返回 [])
  function update(delta) {
    if (!o.enabled) return [];
    if (!(delta > 0)) return []; // 暂停冻结
    state.simT += delta;
    const out = [];
    // 急停停机期:其余源不触发(全厂急停一切暂停);到点自动复位
    if (state.estopDown) {
      if (state.simT >= state.estopUntil) {
        state.estopDown = false; // 自动复位
        out.push({
          id: `estop-reset-${state.simT.toFixed(1)}`, type: 'estop_reset', name: '急停复位',
          level: 'info', device: 'furnace', line: '全线',
          text: '急停复位 · 产线恢复运行', at: +state.simT.toFixed(1), pieceId: null,
        });
      }
      return out;
    }
    for (const src of o.sources) {
      if (src.type === 'estop' && state.estopDown) continue;
      if (state.simT < state.nextAt[src.type]) continue;
      // 下次触发时刻:周期 ± jitter(确定性)
      const span = (src.every || 60) / o.pace;
      const jit = (src.jitter || 0) * span * (rng() * 2 - 1);
      state.nextAt[src.type] = state.simT + Math.max(10, span + jit);
      // 掷概率
      if (rng() >= (src.rate || 0.3)) continue;
      // minGap 防风暴
      if (state.simT - state.lastAt[src.type] < (src.minGap || 0)) continue;
      // A3 片级因果:缺陷源触发时**先挑片** —— 挑得到才带 pieceId + defect
      //   (由 picker 决定"哪片玻璃中招",引擎本身不依赖 glassFlow,保持可独立测试)
      let pieceId = null;
      let defect = null;
      if (src.defect && typeof picker === 'function') {
        try {
          const pick = picker(src);
          if (pick && pick.pieceId) {
            pieceId = pick.pieceId;
            defect = pick.defect || src.defectName || src.name;
          }
        } catch (e) { /* 挑片失败 → 退化为纯演示事件,不阻断异常流 */ }
      }
      const ev = emit(src, pieceId, defect);
      out.push(ev);
      if (src.type === 'estop') {
        state.estopDown = true;
        state.estopUntil = state.simT + (src.holdDown || 4) / o.pace;
      }
      if (src.type === 'roller_jam') {
        state.jamUntil = state.simT + (src.jamHold || 6) / o.pace;
      }
      if (src.defect) state.defectQuota += 1; // 缺陷配额(崩边/返工)
    }
    return out;
  }

  // KPI 消费缺陷配额:返回待消耗数并清零(每帧由 main.js 传入 kpiSim.update ctx)
  function takeDefectQuota() {
    const q = state.defectQuota;
    state.defectQuota = 0;
    return q;
  }

  // 当前异常状态(产线状态看板联动)
  function lineState() {
    return {
      estopDown: state.estopDown,
      jamHold: state.simT < state.jamUntil,
    };
  }

  function snapshot() {
    return {
      enabled: o.enabled,
      simT: +state.simT.toFixed(1),
      counts: { ...state.counts },
      estopDown: state.estopDown,
      jamHold: state.simT < state.jamUntil,
      defectQuota: state.defectQuota,
      lastAt: Object.fromEntries(Object.entries(state.lastAt).map(([k, v]) => [k, +v.toFixed(1)])),
      events: state.events.map((e) => ({ ...e })),
      sourceCount: o.sources.length,
      // A3:片级因果统计(带 pieceId 的事件数 —— 供守卫断言"异常真实落到玻璃")
      pieceLinked: state.events.filter((e) => e.pieceId).length,
    };
  }

  return { update, takeDefectQuota, lineState, snapshot };
}

// 模板对齐校验(测试用):引擎源与 production-data 模板语义一致
export function alignTemplates() {
  const tmpl = anomalyTemplates();
  const src = defaultSources();
  return tmpl.map((t) => ({ templateId: t.id, engineType: src.find((s) => s.type === t.id) ? t.id : null }));
}
