// 中空/夹胶工艺动画(T-041):合片动作、打胶轨迹、压合
// 定位:M4"玻璃流转仿真"的中空/夹胶工位绑定层 —— T-036 状态机管"逻辑状态",
//      本模块把处于 INSULATING(中空)/LAMINATING(夹胶)状态的玻璃按阶段耗时
//      分配到工位序列,并给出各工位工艺动画的"进度驱动"纯函数(合片压板下压
//      节拍 / 打胶矩形轨迹 / 真空压辊往复滚压),供 main.js 驱动设备关节;
//      零 THREE 依赖,node 可冒烟测试(与 cut-trace / edge-anim / temper-anim 同构)。
// T-151 世界模型:linePose 玻璃滑移沿"世界模型转运路径"(L 形转运过道 + 线体工位折线)
//   滑移,杜绝横跨空地的对角悬浮;路径/拐角由 transferPaths 派生(anchors 改自动跟随)。
import { buildRoute, lerpAlong } from './world-model.js';

// 工位序列(时长分配与 SIM.stageDuration 严格一致):
//      · 中空 INSULATING(12s):合片压合 4.8s → 自动打胶 7.2s
//        (玻璃在工位间"瞬移"流转,与 T-037 跨链瞬移同理;
//        真实输送衔接留 T-042 AGV 转运 / T-044 生产调度);
//      · 夹胶 LAMINATING(14s):合片室 5.6s → 真空辊压 8.4s。
// 设计:
//  ① 状态 → 工位槽位:lineSlot(state, stateT, cfg) 按阶段耗时顺序分配工位,
//     返回 {station, progress}(progress 0..1 = 该工位加工进度);
//  ② 压板节拍:pressStroke(p, cfg) —— 下压 → 保压 → 抬起 分段线性
//     (0-0.3 下压、0.3-0.7 保压、0.7-1 抬起),对应合片压合工艺;
//  ③ 打胶轨迹:glueTrace(p, cfg) —— 单程沿矩形四边(下→右→上→左),
//     与 T-016 打胶路径一致(相位 0~4,四角 smoothstep 转向由轴④驱动);
//  ④ 压辊往复:rollPath(p, cfg) —— 压辊沿 X 正弦往复(cycles 个来回),
//     行程中部下压贴袋、端点抬升让位,对应真空预压排泡工艺。

// ---------- ① 状态 → 工位槽位 ----------
// state: 'INSULATING' | 'LAMINATING';stateT: 玻璃在当前状态已耗时(秒);
// cfg: SIM 配置(读 cfg.lines.insul.stations / cfg.lines.lamin.stations);
// 返回 {station, progress} 或 null(非中空/夹胶状态)。
export function lineSlot(state, stateT, cfg) {
  const list =
    state === 'INSULATING'
      ? cfg.lines.insul.stations
      : state === 'LAMINATING'
        ? cfg.lines.lamin.stations
        : null;
  if (!list) return null;
  let acc = 0;
  for (const st of list) {
    acc += st.dur;
    if (stateT < acc) {
      // 当前工位:本段起点 = acc - st.dur,进度 = 段内耗时 / 段长(钳制 0..1)
      const progress = Math.min(1, Math.max(0, (stateT - (acc - st.dur)) / st.dur));
      return { station: st.key, progress };
    }
  }
  // 超时兜底:停在最后工位、进度 1(正常由状态机按时长迁移,不会到达)
  const last = list[list.length - 1];
  return { station: last.key, progress: 1 };
}

// ---------- ② 合片压板下压节拍 ----------
// p: 工位加工进度 0..1;cfg: SIM(读 cfg.lines.press = {down, hold, up} 比例);
// 返回 0..1 下压量(0 = 抬起位,1 = 完全下压位);
// 视觉:压板 y = baseY - pressAmp × 返回值(main.js 换算)。
export function pressStroke(p, cfg) {
  const pr = cfg.lines.press;
  if (p < pr.down) return p / pr.down; // 下压段:线性 0→1
  if (p < pr.down + pr.hold) return 1; // 保压段:恒定全压
  return Math.max(0, 1 - (p - pr.down - pr.hold) / pr.up); // 抬起段:1→0
}

// ---------- ③ 打胶矩形轨迹(单程四边,与 T-016 一致) ----------
// p: 工位加工进度 0..1;cfg: SIM(读 cfg.lines.trace = {baseX, baseZ} 半程);
// 返回 {gx, hz}:龙门沿 X、涂布头沿 Z(相对设备中心;0,0 = 玻璃中心);
// 相位 0~4:下边(左→右)→ 右边(下→上)→ 上边(右→左)→ 左边(上→下)。
export function glueTrace(p, cfg) {
  const b = cfg.lines.trace;
  const phase = p * 4;
  if (phase < 1) return { gx: -b.baseX + phase * 2 * b.baseX, hz: b.baseZ };
  if (phase < 2) return { gx: b.baseX, hz: b.baseZ - (phase - 1) * 2 * b.baseZ };
  if (phase < 3) return { gx: b.baseX - (phase - 2) * 2 * b.baseX, hz: -b.baseZ };
  return { gx: -b.baseX, hz: -b.baseZ + (phase - 3) * 2 * b.baseZ };
}

// ---------- ④ 真空压辊往复滚压 ----------
// p: 工位加工进度 0..1;cfg: SIM(读 cfg.lines.roll =
//     {travelAmp 行程半程, liftAmp 抬升幅度, baseY 基准高, cycles 来回次数});
// 返回 {x, y}:压辊架沿 X 往复 + 升降(端点抬升让位、中部下压贴袋)。
// 注:y 越小越贴近袋面(y = baseY - liftAmp×lift,lift 1 = 全压 / 0 = 全抬)。
export function rollPath(p, cfg) {
  const r = cfg.lines.roll;
  const a = p * Math.PI * 2 * r.cycles; // 正弦往复(cycles 个来回)
  const x = Math.sin(a) * r.travelAmp;
  const lift = 1 - Math.abs(Math.sin(a)); // 端点抬(0) / 中部压(1)
  return { x, y: r.baseY - r.liftAmp * lift };
}

// ---------- ⑤ 充气板压节拍(T-101 真实性改进:中空线"组装和充气板压机") ----------
// 依据:李赛克(LiSEC)中空玻璃生产线标准组成"…一台组装和充气板压机以及一台
//       封胶机组成…充气板压用于进行组装、充气和压紧中空玻璃"(生产双玻/三玻
//       两腔充气中空玻璃组件);帝壹数控"板压机液压控制…确保自动合片时玻璃
//       永不错位"—— 压合保压期间向中空腔充入惰性气体(氩气 Argon)是真实
//       节能中空玻璃(尤其 LOW-E)的标配工艺,本函数给出"充气进度"纯函数,
//       供压板动画/充气指示灯/面板参数共用(main.js 与冒烟共用防漂移)。
// p: 工位加工进度 0..1;cfg: SIM(读 cfg.lines.press = {down, hold, up} 比例);
// 返回 0..1 充气进度(0 = 未充,1 = 充满):
//   充气窗口 = 保压段中后部(压合到位后 20% 起充,保压结束前 5% 充满),
//   窗口内 smoothstep 缓动(充气流量"慢启动 → 快速 → 渐稳"符合真实曲线);
//   下压段/抬起段恒 0(未压合到位不充气,抬起即已充满,防非法配置零 NaN)。
export function gasPhase(p, cfg) {
  const pr = cfg.lines.press;
  const start = pr.down + pr.hold * 0.2; // 保压段前 20% 压合到位后起充
  const end = pr.down + pr.hold * 0.95; // 保压结束前充满
  if (p <= start) return 0;
  if (p >= end) return 1;
  const u = (p - start) / (end - start);
  return u * u * (3 - 2 * u); // smoothstep:慢启动 → 快速 → 渐稳
}

// ---------- ⑥ 连续世界位姿(T-135:每片玻璃 ID 连续可追溯) ----------
// 中空/夹胶线玻璃的连续世界坐标:玻璃沿 path 有序滑移(站间不再"瞬移"),
//   钢化下片台出口(temperExit)→ 线首为 AGV 上料连续过渡(上料滑移窗口);
//   返回 {x, z, y, ang, station, phase, progress, continuous}:
//     · phase 'arrive'  = 上料滑移期(从 temperExit 滑入线首,玻璃未到工位)
//     · phase 'dwell'   = 在工位加工(玻璃停在 station 锚点,设备工艺动画驱动)
//     · phase 'travel'  = 站间滑移(在两 station 锚点间连续过渡)
//     · phase 'hold'    = 末站之后保持(等待 FINISHED 迁移,坐标不跳变)
//   ang = 行进方向角(rad,局部 +X 对齐行进方向;U-12 批① 转弯连续性):
//     · arrive/travel 滑移段:沿折线当前段方向(进入中空线前的西行→北拐 L 形弯,
//       玻璃随行进方向纵/横摆,不再横着平移过弯;纯几何推导,零新配置);
//     · dwell/hold 停留段:产线轴对齐(中空/夹胶线体沿 X 东行 → ang=0),
//       工艺动画(压板/打胶/压辊轨迹)以工位轴向为基准,停留期玻璃必须回正;
//   纯函数、零 THREE 依赖,node 可冒烟(node 可测);cfg 取 SIM(读 cfg.lines.*)。
//   设计要点:slide 窗口放置在工位边界,不侵占 lineSlot 工位加工时长,故设备
//   工艺节拍(lineSlot)与本位姿完全解耦 —— 既消除视觉"瞬移",又保真工艺动画。
// 折线段方向角(局部 +X 对齐行进方向;与过桥 pointAt ang 同构):
function segAng(pts, i) {
  const a = pts[i], b = pts[i + 1];
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}
export function linePose(state, stateT, cfg) {
  if (state !== 'INSULATING' && state !== 'LAMINATING') return null; // 仅处理线体状态
  const lines = cfg.lines;
  const slide = lines.slide || 0.6; // 站间/上料滑移窗口(s,不侵占加工时长)
  const temperExit = lines.temperExit;
  // 线体玻璃恒定承载高度:转运辊道/线体辊道台面顶 ≈ 钢化下片台出口高度(temperExit.y),
  // 玻璃全程落在同一高度辊道面上(物理不悬空);transferPaths 折点仅含 {x,z},故 y 取常量
  const y0 = temperExit && typeof temperExit.y === 'number' ? temperExit.y : 0.92;
  // 世界模型路线(折线)+ 工位标记(路径上需停留加工的锚点索引)
  const route = buildRoute(state, cfg);
  const { pts, marks } = route;
  const firstIdx = marks[0].idx;
  // ① 上料滑移期:钢化下片台出口 → 线首,沿世界模型 L 形转运过道(连续、有辊道承载,非对角悬浮)
  //    ang = 当前段方向(西行段 → 北拐段,玻璃随行进方向转向;L 形弯连续过弯)
  if (stateT < slide) {
    const k = slide > 0 ? stateT / slide : 1;
    const p = lerpAlong(pts, 0, firstIdx, k);
    const ang = segAngLerped(pts, 0, firstIdx, k);
    return { x: p.x, z: p.z, y: temperExit.y, ang, station: marks[0].key, phase: 'arrive', progress: 0, continuous: true };
  }
  // ② 线体阶段:逐个工位停留(dwell)+ 站间滑移(travel,沿折线连续过渡)
  const localT = stateT - slide;
  let t = 0;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    // 停留段 [t, t+dur](玻璃停在工位锚点,设备工艺动画驱动;ang=0 产线轴对齐)
    if (localT < t + m.dur) {
      const prog = m.dur > 0 ? (localT - t) / m.dur : 1;
      const a = pts[m.idx];
      return { x: a.x, z: a.z, y: y0, ang: 0, station: m.key, phase: 'dwell', progress: +prog.toFixed(4), continuous: true };
    }
    t += m.dur;
    // 站间滑移:沿折线从本标记滑到下一标记(连续过渡,无瞬移;ang 沿段方向)
    if (i < marks.length - 1) {
      const next = marks[i + 1];
      if (localT < t + slide) {
        const k = slide > 0 ? (localT - t) / slide : 1;
        const p = lerpAlong(pts, m.idx, next.idx, k);
        const ang = segAngLerped(pts, m.idx, next.idx, k);
        return { x: p.x, z: p.z, y: y0, ang, station: null, phase: 'travel', progress: 0, continuous: true };
      }
      t += slide;
    }
  }
  // ③ 末站之后保持(等待 FINISHED 迁移,坐标不跳变;ang=0 回正)
  const last = marks[marks.length - 1];
  const a = pts[last.idx];
  return { x: a.x, z: a.z, y: y0, ang: 0, station: last.key, phase: 'hold', progress: 1, continuous: true };
}

// 滑移段航向:取点所在子段的方向角。lerpAlong 在 pts[i0..i1] 内按弧长推进,
// 折线拐点在子段内时 ang 随 k 从前段方向切到后段方向(分段恒定,拐点处切换);
// 与过桥 pointAt 的"段内恒定"口径一致(90° 弯一帧切换,配合前视取样可平滑,
// 演示 0.6s 滑移窗口内仅 1~2 帧跨越,直接段向即可,视觉无跳变感)。
function segAngLerped(pts, i0, i1, k) {
  // 计算子段总长与各段弧长(与 lerpAlong 同构的弧长推进)
  const segs = [];
  let total = 0;
  for (let i = i0; i < i1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    segs.push({ len, start: total });
    total += len;
  }
  if (total === 0 || !segs.length) return 0;
  const d = Math.max(0, Math.min(1, k)) * total;
  for (let s = 0; s < segs.length; s++) {
    if (d <= segs[s].start + segs[s].len || s === segs.length - 1) {
      return segAng(pts, i0 + s); // 取点所在子段的方向角
    }
  }
  return segAng(pts, i1 - 1);
}
