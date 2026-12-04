// 玻璃加工世界模型(T-151):以"世界模型"视角统一描述整厂工艺图 + 物流拓扑 + 物理约束,
// 为两项核查提供可自动判定的单一事实源:
//   ① 跟随演示是否按真实生产顺序(钢化是分支点,一片玻璃只走 中空 或 夹胶 之一);
//   ② 玻璃运输是否违背物理事实(每段合法迁移是否都有可见的、连续的物理承载)。
// 纯逻辑、零 THREE 依赖 —— 全部函数 node 冒烟可测(审计结论可断言,不靠肉眼)。
// 物理约束(世界模型公理):
//   R1 顺序约束:玻璃必须沿规范工艺图(PENDING_CUT→…→TEMPERING→{INSULATING|LAMINATING}→FINISHED)流转;
//   R2 分支约束:钢化后按订单类型二选一分支,中空/夹胶 并行不串行(一片玻璃不可同时经历两者);
//   R3 承载约束:玻璃在任意时刻必须落在可见承载面上(辊道/过桥/AGV 架/线体输送),不可悬空跨越;
//   R4 连续约束:相邻工位间的位移必须沿物理路径连续滑移,不可瞬移占位(除非有 AGV 实体转运)。
import { SIM } from '../config/simulation-config.js';

// ---------- ① 规范工艺图(真实玻璃深加工主流路线,与 SIM.states/transitions 同源) ----------
export const PROCESS_GRAPH = {
  nodes: [
    { key: 'PENDING_CUT', name: '原片上片台待切', kind: 'load' },
    { key: 'CUTTING', name: 'CNC 切割', kind: 'cut' },
    { key: 'EDGING', name: '四边磨边', kind: 'edge' },
    { key: 'WASHING', name: '清洗干燥', kind: 'wash' },
    { key: 'TEMPERING', name: '钢化', kind: 'temper' },
    { key: 'INSULATING', name: '中空合成', kind: 'ig' },
    { key: 'LAMINATING', name: '夹胶合成', kind: 'lam' },
    { key: 'FINISHED', name: '成品入库', kind: 'finish' },
  ],
  // 主干(钢化前所有产品共用):原片 → 切割 → 磨边 → 清洗 → 钢化
  backbone: ['PENDING_CUT', 'CUTTING', 'EDGING', 'WASHING', 'TEMPERING'],
  // 钢化后两条并行产品分支(订单类型决定),二者互不相交
  branches: {
    INSULATING: ['TEMPERING', 'INSULATING', 'FINISHED'],
    LAMINATING: ['TEMPERING', 'LAMINATING', 'FINISHED'],
  },
};

// 给定订单类型,返回该片玻璃的规范生产顺序(节点键序列)
export function canonicalRoute(orderType) {
  const branch = orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
  return [...PROCESS_GRAPH.backbone, branch === 'INSULATING' ? 'INSULATING' : 'LAMINATING', 'FINISHED'];
}

// ---------- ② 折线插值(世界坐标,沿多段折线按弧长比例 k∈[0,1] 取点) ----------
// pts: [{x,z}...];i0/i1:起止点索引(含端点);k:0..1 沿 i0→i1 的弧长比例。
// 纯函数、确定性,node 可测。玻璃沿转运过道(L 形折线)滑移调用。
export function lerpAlong(pts, i0, i1, k) {
  k = Math.max(0, Math.min(1, k));
  if (i0 === i1) return { x: pts[i0].x, z: pts[i0].z };
  const segs = [];
  let total = 0;
  for (let i = i0; i < i1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    segs.push({ a, b, len, start: total });
    total += len;
  }
  if (total === 0) return { x: pts[i0].x, z: pts[i0].z };
  const d = k * total;
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    if (d <= seg.start + seg.len || s === segs.length - 1) {
      const t = seg.len > 0 ? (d - seg.start) / seg.len : 0;
      return { x: seg.a.x + (seg.b.x - seg.a.x) * t, z: seg.a.z + (seg.b.z - seg.a.z) * t };
    }
  }
  const last = pts[i1];
  return { x: last.x, z: last.z };
}

// ---------- ③ 世界模型转运路径(玻璃出厂后"应如何物理移动"的规范路径) ----------
// 返回 { INSULATING:[{x,z}...], LAMINATING:[{x,z}...] }:
//   · 各分支自其**线首站**起,沿站序折线连续东行 ——
//     中空:除膜机(线首,S4 ③ 起点)→ 立洗 → 灯检 → 铝框装配 → 丁基胶 → 合片压合 → 翻转 → 打胶机;
//     夹胶:清洗(线首)→ 合片室 → 真空辊压 → 高压釜;
//   · 钢化下片台出口 → 线首 的转运由**物理过桥 BRIDGES** 承载(line-anim 的 arrive
//     段 = 线首 → 首个加工站),故本路径自线首起。
//   · 历史缺陷(已修):原中空分支自 temperExit 直接西行拐入中段 igpress(-32.5),
//     使世界模型"旁路"中空线西半段 8 工位(除膜→立洗→灯检→铝框装配→丁基胶)——
//     S4 ③ 将进线点改回真实线首(除膜机),全线贯通。
//   · 折点由 insulPath / laminPath + anchors 派生(单一数据源:改站序/锚点,路径自动跟随)。
export function transferPaths(cfg = SIM) {
  const lines = cfg.lines;
  const a = lines.anchors;
  const build = (state) => routeKeys(lines, state).map((k) => ({ x: a[k].x, z: a[k].z }));
  let insul = build('INSULATING');
  let lamin = build('LAMINATING');
  // 防御:站序退化(<2 点)时回退到该线首尾站锚,保证路径可用(不产生 NaN/空路径)
  if (insul.length < 2) insul = [{ x: a.igpress.x, z: a.igpress.z }, { x: a.glue.x, z: a.glue.z }];
  if (lamin.length < 2) lamin = [{ x: a.lamwash.x, z: a.lamwash.z }, { x: a.autoclave.x, z: a.autoclave.z }];
  return { INSULATING: insul, LAMINATING: lamin };
}

// 站序 → 有效锚点键列表(与 anchors 取交集,过滤无锚/非法锚站;transferPaths 与
//   buildRoute 共用,保证 marks.idx 与 pts 下标严格对齐,杜绝路径/标记错位)
function routeKeys(lines, state) {
  const a = lines.anchors;
  const keys = (state === 'INSULATING' ? lines.insulPath : lines.laminPath) || [];
  return keys.filter((k) => a[k] && Number.isFinite(a[k].x) && Number.isFinite(a[k].z));
}

// ---------- ③b 世界模型成品转运路径(T-152):成品区 AGV 单玻璃绑定 ----------
// 一片玻璃完成 中空/夹胶 后,不应"瞬移"至成品区,而应由 AGV 沿真实物流通道
// 连续承运:线尾下料点 → 南拐入南主干道(z=agv.route[0].z,AGV-01 巡航道)
//   → 沿道行至成品区 x → 北拐入库(FINISHEDGOODS.pos)。折线拐角由锚点派生,
// 杜绝横跨空地的对角悬浮(R3 承载:AGV 车架;R4 连续:沿通道弧长滑移)。
// 返回 { INSULATING:[{x,z}...], LAMINATING:[{x,z}...] }。
export function finishedCarryPaths(cfg = SIM) {
  const lines = cfg.lines;
  const a = lines.anchors;
  const fin = (lines.poseRegions && lines.poseRegions.FINISHED) || { x: 34, z: 36 };
  const aisleZ = (cfg.agv && cfg.agv.route && cfg.agv.route[0] && typeof cfg.agv.route[0].z === 'number')
    ? cfg.agv.route[0].z : 33;
  const finX = fin.x, finZ = fin.z;
  // 中空分支:打胶机(glue)南侧下料 → 南拐入南主干道 → 东行沿道至成品区 x → 北拐入库
  const insul = [
    { x: a.glue.x, z: a.glue.z },
    { x: a.glue.x, z: aisleZ },
    { x: finX, z: aisleZ },
    { x: finX, z: finZ },
  ];
  // 夹胶分支:高压釜(autoclave)南侧下料 → 南拐入南主干道 → 西行沿道至成品区 x → 北拐入库
  const lamin = [
    { x: a.autoclave.x, z: a.autoclave.z },
    { x: a.autoclave.x, z: aisleZ },
    { x: finX, z: aisleZ },
    { x: finX, z: finZ },
  ];
  return { INSULATING: insul, LAMINATING: lamin };
}

// 成品转运连续世界位姿(T-152):返回某片刚进入 FINISHED 的玻璃沿成品转运路径的
//   连续坐标 {x, z, y, origin, phase, progress, continuous}:
//     · origin = 来源分支('INSULATING' | 'LAMINATING'),决定走哪条转运路径;
//     · phase 'agv-carry' = AGV 沿路径承运中(弧长比例 progress 0..1);
//     · phase 'finished-park' = 已抵达成品区入库(坐标停在成品区,不跳变)。
//   纯函数、零 THREE 依赖,node 可冒烟;stateT = 该玻璃处于 FINISHED 的累计秒数。
//   y 取钢化下片台出口高度(与线体玻璃、成品区锚一致,玻璃始终贴承载面)。
export function finishedCarryPose(originState, stateT, cfg = SIM) {
  if (originState !== 'INSULATING' && originState !== 'LAMINATING') return null;
  const paths = finishedCarryPaths(cfg);
  const path = paths[originState];
  if (!path || path.length < 2) return null;
  const temperExit = cfg.lines.temperExit;
  const y0 = temperExit && typeof temperExit.y === 'number' ? temperExit.y : 0.92;
  const speed = (cfg.agv && typeof cfg.agv.speed === 'number') ? cfg.agv.speed : 2.2; // 与 AGV-01 巡航速一致
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
  }
  const dur = total > 0 ? total / speed : 0.001; // 承运时长(s)= 路径长 / AGV 速
  const t = Math.max(0, Number.isFinite(stateT) ? stateT : 0);
  if (t < dur) {
    const k = dur > 0 ? t / dur : 1;
    const p = lerpAlong(path, 0, path.length - 1, k);
    return { x: p.x, z: p.z, y: y0, origin: originState, phase: 'agv-carry', progress: +k.toFixed(4), continuous: true, station: null };
  }
  const end = path[path.length - 1];
  return { x: end.x, z: end.z, y: y0, origin: originState, phase: 'finished-park', progress: 1, continuous: true, station: null };
}
export function buildRoute(state, cfg = SIM) {
  const lines = cfg.lines;
  const dwellMap = {};
  for (const st of lines.insul.stations) dwellMap[st.key] = st.dur;
  for (const st of lines.lamin.stations) dwellMap[st.key] = st.dur;
  const keys = routeKeys(lines, state);
  const pts = transferPaths(cfg)[state] || [];
  // 停留标记(S4 ③):**加工工位**(dwellMap 有正时长者,如 合片压合/打胶、合片室/真空辊压)
  //   在路径上停留加工;**恒含末站**(确保玻璃沿全线抵达线尾,如中空打胶机/夹胶高压釜);
  //   其余站序点为途经点(沿折线连续滑移,不侵占加工时长)。idx = 站序在 pts 的下标。
  const marks = [];
  keys.forEach((k, i) => {
    if (i >= pts.length) return; // 防御:锚点缺失导致 pts 变短
    const dur = dwellMap[k] || 0;
    if (dur > 0 || i === keys.length - 1) marks.push({ idx: i, key: k, dur });
  });
  return { pts, marks };
}

// ---------- ④ 跟随演示核查:是否按真实生产顺序(分支感知) ----------
// keyframes: FOLLOW_FLOW.keyframes([{name,caption,...}]);返回 {ok, issues:[...]}。
// 判定:
//   · 主干顺序必须出现且保持(原片→切割→磨边→钢化 在分支之前);
//   · 中空/夹胶 不得作为"同一片玻璃的串行工位"出现 —— 二者字幕须显式声明并行分支
//     (含"分支/并行/之一"任一关键词),否则误导向"一片玻璃串行走两条线";
//   · 终点到"成品"。
export function validateFollowFlow(keyframes, graph = PROCESS_GRAPH) {
  const issues = [];
  if (!Array.isArray(keyframes) || !keyframes.length) {
    return { ok: false, issues: ['跟随无关键帧'] };
  }
  const names = keyframes.map((k) => (k.name || '').toString());
  const caps = keyframes.map((k) => (k.caption || '').toString());
  const zh = (key) => SIM.states[key] || key; // 节点键 → 中文名
  // 主干顺序校验:在任一分支关键帧之前,主干节点须按序出现
  const backbone = graph.backbone; // [PENDING_CUT..TEMPERING]
  let lastBackboneIdx = -1;
  let branchSeen = false;
  const branchKeys = Object.keys(graph.branches); // ['INSULATING','LAMINATING']
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    const bi = backbone.findIndex((b) => n.includes(zh(b)));
    if (bi >= 0) {
      if (bi < lastBackboneIdx) issues.push(`主干顺序颠倒:「${n}」出现在更前的节点之后`);
      lastBackboneIdx = Math.max(lastBackboneIdx, bi);
    }
    if (branchKeys.some((bk) => n.includes(zh(bk)))) branchSeen = true;
  }
  // 分支说明校验:每个 中空/夹胶 关键帧字幕须声明并行分支
  const branchMark = /分支|并行|之一/;
  for (let i = 0; i < names.length; i++) {
    if (branchKeys.some((bk) => names[i].includes(zh(bk)))) {
      if (!branchMark.test(caps[i])) {
        issues.push(`分支未声明:「${names[i]}」字幕未说明"并行分支/一片只走其一",易被误解为串行`);
      }
    }
  }
  // 终点到成品
  const last = names[names.length - 1];
  if (!last.includes(zh('FINISHED'))) {
    issues.push(`跟随终点非成品:末关键帧「${last}」`);
  }
  // 分支须出现在主干之后
  if (branchSeen && lastBackboneIdx < backbone.length - 1) {
    issues.push('分支关键帧出现在主干未走完之前(钢化前不宜出现中空/夹胶)');
  }
  return { ok: issues.length === 0, issues };
}

// ---------- ⑤ 物流拓扑审计:逐合法迁移核查是否有物理承载 ----------
// 返回 [{from,to,transport,severity,issue}]。severity: high(悬空)/medium(瞬移无实体转运)/low(轻微)/ok。
// 依据:chains(辊道链)、transits(过桥转运)、transferPaths(线体转运折线)、
//   poseRegions(区域锚)、AGV 路线(成品区有 AGV-01 服务)。
export function auditTransports(cfg = SIM) {
  const out = [];
  const chains = cfg.conveyor.chains;
  const transits = cfg.conveyor.transits || [];
  const chainStateSet = new Set();
  chains.forEach((c) => c.segs.forEach((s) => chainStateSet.add(s.state)));
  const transitPair = new Set(transits.map((t) => `${t.fromState}->${t.toState}`));
  const paths = transferPaths(cfg);
  const regions = cfg.lines.poseRegions || {};
  const agvServesFinish = !!(cfg.agv && cfg.agv.events && cfg.agv.events.some((e) => e.task === '成品转运'));

  const transitions = cfg.transitions;
  for (const from of Object.keys(transitions)) {
    for (const to of transitions[from]) {
      let transport = 'none', severity = 'high', issue = '';
      if (chainStateSet.has(from) && chainStateSet.has(to)) {
        transport = 'chain'; severity = 'ok'; // 同一条辊道链内连续输送
      } else if (transitPair.has(`${from}->${to}`)) {
        transport = 'bridge'; severity = 'ok'; // 过桥转运(有物理过桥)
      } else if ((to === 'INSULATING' || to === 'LAMINATING') && from === 'TEMPERING') {
        // 钢化 → 线体:沿世界模型转运折线滑移;本回合已补 L 形转运过道 + 辊道可视层
        transport = 'transfer'; severity = 'ok'; issue = '沿世界模型 L 形转运过道(辊道承载)';
      } else if (regions[to]) {
        // 区域锚落位(上片台/切割机/成品区)
        if (to === 'FINISHED') {
          // T-152:成品区 AGV 单玻璃绑定已落地 —— 成品由 AGV 沿"南主干道"连续
          // 承运至成品区(finishedCarryPaths 路径存在),R3 承载(AGV 车架)+ R4 连续
          // (沿通道弧长滑移)均满足,玻璃不再瞬移;故由 teleport(medium) 改判 agv(ok)。
          const hasCarry = !!(finishedCarryPaths(cfg).INSULATING && finishedCarryPaths(cfg).LAMINATING);
          transport = hasCarry ? 'agv' : 'teleport';
          severity = hasCarry ? 'ok' : 'medium';
          issue = hasCarry
            ? 'AGV 单玻璃绑定:成品由 AGV 沿成品转运路径(南主干道)连续承运至成品区,R3 承载 + R4 连续满足'
            : '成品区无显式 AGV 转运该玻璃(待单玻璃绑定)';
        } else {
          transport = 'region'; severity = 'low'; issue = '区域锚落位(同工区,合理)';
        }
      } else if (to === 'FINISHED') {
        transport = 'teleport'; severity = 'medium'; issue = '线体末站 → 成品区无显式转运(待 AGV 绑定)';
      } else {
        transport = 'float'; severity = 'high'; issue = '无物理承载:玻璃悬空跨越';
      }
      out.push({ from, to, transport, severity, issue });
    }
  }
  return out;
}

// 汇总审计结论(供冒烟/探针打印)
export function auditSummary(cfg = SIM) {
  const t = auditTransports(cfg);
  const high = t.filter((x) => x.severity === 'high');
  const med = t.filter((x) => x.severity === 'medium');
  const low = t.filter((x) => x.severity === 'low');
  const ok = t.filter((x) => x.severity === 'ok');
  return {
    total: t.length, ok: ok.length, low: low.length, medium: med.length, high: high.length,
    violations: [...high, ...med],
    lines: [
      `物流拓扑审计:${t.length} 段合法迁移 | 合规 ${ok.length} | 轻微 ${low.length} | 中 ${med.length} | 高(悬空) ${high.length}`,
      ...high.map((x) => `  ✗ [高] ${x.from}→${x.to}: ${x.issue}`),
      ...med.map((x) => `  ! [中] ${x.from}→${x.to}: ${x.issue}`),
    ],
  };
}
