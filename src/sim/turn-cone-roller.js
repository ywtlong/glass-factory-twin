// 90° 转弯锥形辊扇形辊道（U-19-B · 2026-11-28 用户点名「玻璃在传输滚轴上的运输」）
// ---------------------------------------------------------------------------
// 本模块 **零 THREE / 零 DOM**：几何事实源与判据同源，建模（conveyor-bridge.js）与
//   守卫（scripts/test-conveyor-bridge.mjs）/ 真机探针（scripts/probe-conveyor-bridge.mjs）
//   都消费这里的同一套公式，避免"建模一套、判据另一套"。
//
// 真实依据（docs/2026-11-27-0810-流转与仓储真实性审计.md §2.1）
//   · 玻璃冷端 90° 转弯用**锥形辊扇形辊道**：细端朝转弯中心、粗端朝外，同一角速度下
//     内外缘线速度按半径比分配，玻璃在整幅宽度上与辊面保持纯滚动（无滑移）；
//   · **标准锥度 3.6°**（专利 CN203393022U《玻璃生产线冷端的转弯辊道》、格瓦传动「锥形滚筒」）；
//   · 折点辊装**超越离合器**（玻璃卡滞时胶辊不被反向拖动）；
//   · 转向台四边黄黑警示、护栏转角连续。
//   ⚠ 改前形态是「扇形接驳盘 + 2 根 45° 过渡辊 + 5×5 万向球」——万向球是仓储/物流线做法，
//     玻璃线不用；万向球自由滚动，物理上根本没有"内外缘速度差"，形态与运动学双缺。
//
// 几何关系（本模块唯一事实源，全部由「锥度 + 内半径 + 转弯宽度」推出）
//   ① 辊面半径沿径向线性变化：r(R) = k·R，k = tan(锥度)
//      → 圆锥**顶点恰好落在转弯中心**（r=0 处即圆心），这是"内外缘线速度比 = 半径比"的充要条件；
//   ② 辊轴相对水平面**下倾同一角度**（tan = k）：辊顶母线保持水平，
//      玻璃平放在一条水平线上，不会随锥面起伏；
//   ③ 纯滚动：辊自转角速度 ω_辊 = ω_玻璃 / k（ω_玻璃 = v / R_中），
//      在任意半径 R 处都满足 ω_辊·r(R) = ω_玻璃·R，整幅宽度零滑移；
//   ④ 转弯中心 Q 由「切点落在折点前/后」唯一确定：T1 = P − d·u、T2 = P + d·v，
//      d = R·tan(θ/2)；(Q−P)·u = −d、(Q−P)·v = +d 两式联立（θ = 两段夹角，本厂 90°）。
// ============================================================================

// ---------- 规格（唯一事实源；守卫逐项对照） ----------
export const CONE_TURN_SPEC = Object.freeze({
  taperDeg: 3.6,            // 标准锥度 3.6°（专利 CN203393022U / 格瓦传动「锥形滚筒」）
  innerRadius: 0.25,        // 扇形内半径（转弯中心到细端）：由锥度反解细端辊半径 ≈ φ31（可装轴颈）
  turnWidth: 1.30,          // 转弯段径向宽 = 玻璃 1.10 + 2×0.10（真实辊道宽 = 物品宽 +100~150mm 下沿）
                            //   ⚠ 取 1.30 而非 1.60（直段桥宽）的原因：转角净空受设备间距约束，
                            //   实测 1.60 时扇区压进设备 4.76㎡、1.30 时降到 1.80㎡（见 params §37）
  glassWidth: 1.10,         // 桥上玻璃宽（conveyor-bridge 的演示片 1.5×1.1）
  glassClearance: 0.10,     // 单侧余量（真实辊道宽 = 物品宽 + 100~150mm，取区间下沿）
  arcPitch: 0.17,           // **外缘**弧长辊距目标（真实锥辊弯段外缘辊距 100~200mm）
  minRollers: 8,            // 最少辊数（玻璃外缘至少 3 根托举的下限）
  maxOuterPitch: 0.25,      // 外缘辊距上限（超过则在玻璃外缘拉出可感空档）
  // ⚠ **锥度决定了辊数的上限**：相邻两根锥辊在半径 R 处的轴距 = 2R·sin(Δφ/2)，
  //   而两根辊的半径各为 k·R ⇒ 不互穿要求 sin(Δφ/2) ≥ k = tan(锥度)，
  //   即 Δφ ≥ 2·asin(tan 3.6°) = **7.206°** ⇒ 90° 扇区最多 **13 根**。
  //   （2026-11-28 M2 红队实测：16 根时外端净距 −32.8mm、内端 −5.3mm，全长互穿。）
  adjacentGapMin: 0.001,    // 相邻锥辊最小净距（m；13 根时内端解析值 1.2mm，14 边形内接还会再让开）
  minInnerRollerR: 0.012,   // 细端最小辊半径（再小就放不下轴颈与轴承）
  minInnerRadius: 0.10,     // 内半径下限（保证扇形是"环带"而非"圆盘"）
  taperToleranceDeg: 0.2,   // 锥度判据容差（M5：3.6°±0.2°）
  ratioTolerance: 0.02,     // 半径比判据容差（M5：±2%）
  slipTolerance: 1e-9,      // 纯滚动判据容差（相对滑移）
  clutchPerTurn: 1,         // 每个折点 1 个超越离合器（装于进料侧折点辊）
  // ---- 转角结构外缘（U-19-B2 阶段二 / F-10）----
  //   ⚠ 足迹口径必须覆盖**结构最外缘**，不能只覆盖辊环：辊环 R_in..R_out 之外还有
  //     ① 内/外弧形侧梁（C 型槽钢，径向宽 frameWidth，中心在 R_in / R_out 上）；
  //     ② 内/外弧护栏（45mm 方管，中心在 R_in−railOffset / R_out+railOffset）。
  //   2026-11-29 实测：只按辊环取足迹时，桥④ 干涉量少报 0.426 ㎡（19.995 vs 结构 20.421）。
  frameWidth: 0.10,         // 转角弧形侧梁径向宽（= conveyor-bridge 的 turnFrameWidth）
  railOffset: 0.10,         // 护栏中心相对辊缘的径向偏移（与直段护栏 sideOff 同一口径）
  railSection: 0.045,       // 护栏截面边长（45mm 方管，= conveyor-bridge 的 RAIL_SEC）
});

const DEG = Math.PI / 180;

/**
 * 由「锥度 + 内半径 + 转弯宽度」推出整套转角几何。
 * @param {{taperDeg?:number, innerRadius?:number, turnWidth?:number}} [o]
 */
export function coneTurnGeometry(o = {}) {
  const taperDeg = o.taperDeg ?? CONE_TURN_SPEC.taperDeg;
  const innerRadius = o.innerRadius ?? CONE_TURN_SPEC.innerRadius;
  const turnWidth = o.turnWidth ?? CONE_TURN_SPEC.turnWidth;
  const k = Math.tan(taperDeg * DEG);
  const R_in = innerRadius;
  const R_out = innerRadius + turnWidth;
  const R_c = (R_in + R_out) / 2;
  // 结构足迹外扩量（F-10）：侧梁半宽 vs 护栏中心偏移 + 半截面，取大者
  const frameWidth = o.frameWidth ?? CONE_TURN_SPEC.frameWidth;
  const railOffset = o.railOffset ?? CONE_TURN_SPEC.railOffset;
  const railSection = o.railSection ?? CONE_TURN_SPEC.railSection;
  const footExtra = Math.max(frameWidth / 2, railOffset + railSection / 2);
  return {
    taperDeg,
    k,
    R_in,
    R_out,
    R_c,
    // 细端/粗端辊半径：r = k·R（圆锥顶点在圆心）
    rIn: k * R_in,
    rOut: k * R_out,
    // 辊身长（沿倾斜辊轴）= 转弯宽度 / cos(锥度)
    rollerLen: turnWidth / Math.cos(taperDeg * DEG),
    // 辊轴相对水平面的下倾角 = 锥度（保证辊顶母线水平）
    axisTiltDeg: taperDeg,
    // 锥顶到细端的距离（= 内半径 → 锥顶落在转弯中心）
    apexOffset: R_in,
    turnAngleDeg: 90,
    // 结构足迹半径（F-10）：辊环之外还要含弧形侧梁与护栏 → 足迹 = R_in−footExtra .. R_out+footExtra
    //   ⚠ 这是**保守结构包络**：辊环与护栏之间的空环（≤ footExtra 宽）也计入足迹 ——
    //     护栏在 y=1.22 且属桥体结构，宁可在 0.12m 环带上保守，也不漏掉真实碰撞面。
    footExtra,
    footR_in: R_in - footExtra,
    footR_out: R_out + footExtra,
  };
}

/** 辊面半径：R 为到转弯中心的距离（m） */
export function coneRadiusAt(geom, R) {
  return geom.k * R;
}

/** 辊顶母线高度：给定玻璃底面高度 topY，返回半径 R 处辊轴中心高度 */
export function coneAxisY(geom, R, topY) {
  return topY - coneRadiusAt(geom, R);
}

/**
 * 90° 扇区的辊数：按**外缘**弧长 / 目标辊距推出（外缘是玻璃悬伸最远处，那里决定支承间距），
 * 且不低于规格下限。
 */
export function coneTurnRowCount(geom, o = {}) {
  const pitch = o.arcPitch ?? CONE_TURN_SPEC.arcPitch;
  const arc = geom.R_out * (geom.turnAngleDeg * DEG);
  const min = o.minRollers ?? CONE_TURN_SPEC.minRollers;
  const byPitch = Math.ceil(arc / pitch) + 1;
  // 锥度给出的**上限**：Δφ 必须 ≥ 2·asin(k)，否则相邻锥辊全长互穿
  const stepMinDeg = 2 * Math.asin(Math.min(1, geom.k)) / DEG;
  const byTaper = Math.floor(geom.turnAngleDeg / stepMinDeg) + 1;
  return Math.max(min, Math.min(byPitch, byTaper));
}

/** 锥度允许的最大辊数（= 相邻锥辊不互穿的极限；判据与规格共用） */
export function coneTurnMaxRows(geom) {
  const stepMinDeg = 2 * Math.asin(Math.min(1, geom.k)) / DEG;
  return Math.floor(geom.turnAngleDeg / stepMinDeg) + 1;
}

/**
 * 每根锥辊的角度行（0° = 进料切线方向，90° = 出料切线方向）。
 * @returns {{i:number, phiDeg:number, phi:number, chord:number}[]}
 */
export function coneTurnRows(geom, count, o = {}) {
  const n = count ?? coneTurnRowCount(geom, o);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const phiDeg = t * geom.turnAngleDeg;
    rows.push({
      i,
      phiDeg,
      phi: phiDeg * DEG,
      // 相邻两根在中径处的中心距（供"无空档"判据）
      chord: i === 0 ? 0 : (geom.turnAngleDeg * DEG) / (n - 1) * geom.R_c,
    });
  }
  return rows;
}

/**
 * 转弯中心与切点（纯二维 XZ 平面，向量以 {x,z} 传入）。
 * @param {{x:number,z:number}} P 折点（两段中心线交点）
 * @param {{x:number,z:number}} u 进料段单位方向
 * @param {{x:number,z:number}} v 出料段单位方向
 * @param {number} Rc 转弯半径（玻璃中心线）
 */
export function turnCenter(P, u, v, Rc) {
  const dot = Math.max(-1, Math.min(1, u.x * v.x + u.z * v.z));
  const theta = Math.acos(dot);                 // 两段夹角
  const det = u.x * v.z - u.z * v.x;            // 共线时 det → 0
  if (!(Math.abs(det) > 1e-9) || !(Math.sin(theta / 2) > 1e-6)) return null;
  const d = Rc * Math.tan(theta / 2);           // 切点距折点的距离
  // 切点必须落在**折点之前**（进料段）与**折点之后**（出料段）：
  //   T1 = P − d·u、T2 = P + d·v。转弯中心由两条线性方程唯一确定：
  //   (Q−P)·u = −d、(Q−P)·v = +d（Cramer 法则解，二维）。
  const dx = (-d * (v.z + u.z)) / det;
  const dz = (d * (u.x + v.x)) / det;
  const Q = { x: P.x + dx, z: P.z + dz };
  const t1 = { x: P.x - d * u.x, z: P.z - d * u.z };
  const t2 = { x: P.x + d * v.x, z: P.z + d * v.z };
  const a0 = Math.atan2(t1.z - Q.z, t1.x - Q.x);
  const a1 = Math.atan2(t2.z - Q.z, t2.x - Q.x);
  const cross = (t1.x - Q.x) * (t2.z - Q.z) - (t1.z - Q.z) * (t2.x - Q.x);
  const sweep = Math.atan2(cross, (t1.x - Q.x) * (t2.x - Q.x) + (t1.z - Q.z) * (t2.z - Q.z));
  return {
    Q, theta, t1, t2, a0, a1, sweep, tangentDist: d,
    arcLen: Rc * Math.abs(sweep),
    trimPrev: d,   // 折点沿进料段回退距离（直段收尾处）
    trimNext: d,   // 折点沿出料段后退的起点距离
  };
}

/**
 * 锥形辊转弯的**可证伪判据集**（M5）。
 * 输入全部是**实测值**（几何参数 + 实例矩阵换算的半径），不是建模时的声明值 ——
 *   否则「判据与建模同源」退化成代数恒等，任何变异都被判据自动"复算成正确"。
 * @param {object} m 实测输入
 * @param {number} m.rIn        细端辊半径（实测，来自圆锥几何 radiusTop）
 * @param {number} m.rOut       粗端辊半径（实测，来自圆锥几何 radiusBottom）
 * @param {number} m.R_in       细端到转弯中心距离（实测，来自实例矩阵内端点）
 * @param {number} m.R_out      粗端到转弯中心距离（实测）
 * @param {number} m.axisTiltDeg 辊轴相对水平面倾角（实测，来自实例矩阵纵轴 y 分量）
 * @param {number} [m.ballCount] 万向球数量（真实为 0）
 * @param {number} m.rollerCount 锥辊根数
 * @param {number} m.arcPitch    外缘相邻辊中心距（外缘是玻璃悬伸最远处）
 * @param {number} m.turnWidth   转弯段径向宽
 * @param {number} [m.glassWidth] 玻璃宽
 * @param {number} [m.clearance]  单侧余量
 * @param {number} [m.clutch]     超越离合器数量
 * @param {number} [m.glassSpeed] 玻璃线速度（m/s）
 * @param {number} [m.omegaRoller] 锥辊自转角速度（rad/s）
 * @returns {{pass:boolean, failures:string[], metrics:object}}
 */
export function coneTurnVerdict(m) {
  const fails = [];
  const tol = {
    taper: CONE_TURN_SPEC.taperToleranceDeg,
    ratio: CONE_TURN_SPEC.ratioTolerance,
    // 纯滚动容差：实测半径由实例矩阵反读，含 double 舍入（1e-8 量级），
    //   故取 1e-6（0.0001%）；真实缺陷（锥度 0 / 半径比不匹配）是 1e-1 量级，远在容差之外。
    slip: 1e-6,
    linear: 1e-6,
  };
  const width = m.turnWidth ?? (m.R_out - m.R_in);
  const rIn = m.rIn;
  const rOut = m.rOut;

  // c1 正数/存在性
  if (!(rIn > 0) || !(rOut > 0)) fails.push('c1 细端/粗端辊半径非正');
  if (!(m.R_in > 0) || !(m.R_out > m.R_in)) fails.push('c1 内/外半径非法');
  if (fails.length) return { pass: false, failures: fails, metrics: { width, rIn, rOut } };

  // c2 万向球必须为 0（形态性偏离的根因：玻璃线不用万向球转向台）
  if ((m.ballCount ?? 0) !== 0) fails.push(`c2 仍有万向球 ${m.ballCount} 个（玻璃线不用万向球转向台）`);

  // c3 内外半径比 = 辊半径比（±2%）——同角速度下内外缘线速度匹配的前提
  const geomRatio = m.R_out / m.R_in;
  const rollerRatio = rOut / rIn;
  const ratioErr = Math.abs(rollerRatio - geomRatio) / geomRatio;
  if (!(ratioErr <= tol.ratio)) {
    fails.push(`c3 内外半径比 ${geomRatio.toFixed(3)} ≠ 辊半径比 ${rollerRatio.toFixed(3)}（偏差 ${(ratioErr * 100).toFixed(1)}% > ${(tol.ratio * 100).toFixed(0)}%）`);
  }

  // c4 锥度角 = 3.6°±0.2°（由实测两端半径与径向宽反算）
  const taperMeas = Math.atan((rOut - rIn) / width) / DEG;
  if (!(Math.abs(taperMeas - CONE_TURN_SPEC.taperDeg) <= tol.taper)) {
    fails.push(`c4 锥度 ${taperMeas.toFixed(2)}° 超出 ${CONE_TURN_SPEC.taperDeg}°±${tol.taper}°`);
  }

  // c5 辊顶母线水平：轴向倾角必须等于锥度（否则玻璃在辊面上起伏）
  if (m.axisTiltDeg === undefined || m.axisTiltDeg === null) {
    fails.push('c5 未取得辊轴倾角（无法证明辊顶水平）');
  } else if (!(Math.abs(Math.abs(m.axisTiltDeg) - taperMeas) <= 0.05)) {
    fails.push(`c5 辊轴倾角 ${Math.abs(m.axisTiltDeg).toFixed(2)}° ≠ 锥度 ${taperMeas.toFixed(2)}°（辊顶不水平）`);
  }

  // c6 半径随半径线性（r ∝ R）：在 5 个采样点上用**实测端点线性插值**与 k·R 比对
  const kMeas = rOut / m.R_out;                    // 由实测粗端反推的每米半径增量
  let maxLin = 0;
  for (let i = 0; i <= 4; i++) {
    const R = m.R_in + (width * i) / 4;
    const rInterp = rIn + ((rOut - rIn) * (R - m.R_in)) / width;
    maxLin = Math.max(maxLin, Math.abs(rInterp - kMeas * R));
  }
  if (!(maxLin <= tol.linear)) fails.push(`c6 辊半径非线性（最大偏差 ${maxLin.toExponential(2)}m）`);

  // c7 辊数 ≥ 下限、角步距 ≤ 上限、中径辊距 ≤ 直段辊距
  if (!(m.rollerCount >= CONE_TURN_SPEC.minRollers)) {
    fails.push(`c7 锥辊 ${m.rollerCount} 根 < 下限 ${CONE_TURN_SPEC.minRollers}`);
  }
  if (!(m.rollerCount === (m.rowCount ?? m.rollerCount))) fails.push('c7 锥辊实例数与行数不一致');
  if (!(m.arcPitch <= CONE_TURN_SPEC.maxOuterPitch)) {
    fails.push(`c7 外缘辊距 ${m.arcPitch.toFixed(3)}m > ${CONE_TURN_SPEC.maxOuterPitch}m（玻璃外缘支承空档过大）`);
  }

  // c8 转弯宽度 ≥ 玻璃宽 + 2×余量（真实辊道宽 = 物品宽 + 100~150mm）
  const gw = m.glassWidth ?? CONE_TURN_SPEC.glassWidth;
  const cl = m.clearance ?? CONE_TURN_SPEC.glassClearance;
  if (!(width >= gw + 2 * cl - 1e-9)) {
    fails.push(`c8 转弯宽 ${width.toFixed(2)}m < 玻璃 ${gw}m + 2×${cl}m`);
  }

  // c9 细端半径可安置轴颈、内半径构成环带（不是实心圆盘）
  if (!(rIn >= CONE_TURN_SPEC.minInnerRollerR)) {
    fails.push(`c9 细端辊半径 ${(rIn * 1000).toFixed(1)}mm < ${CONE_TURN_SPEC.minInnerRollerR * 1000}mm`);
  }
  if (!(m.R_in >= CONE_TURN_SPEC.minInnerRadius)) {
    fails.push(`c9 内半径 ${m.R_in.toFixed(2)}m < ${CONE_TURN_SPEC.minInnerRadius}m（扇形退化为圆盘）`);
  }

  // c10 整幅宽度纯滚动：ω_辊·r(R) = ω_玻璃·R（在 c3 成立的几何下逐点验证，非单点）
  let maxSlip = 0;
  if (Number.isFinite(m.omegaRoller) && Number.isFinite(m.glassSpeed)) {
    const omegaGlass = m.glassSpeed / ((m.R_in + m.R_out) / 2);
    for (let i = 0; i <= 4; i++) {
      const R = m.R_in + (width * i) / 4;
      const rInterp = rIn + ((rOut - rIn) * (R - m.R_in)) / width;
      const surf = Math.abs(m.omegaRoller) * rInterp;
      const want = omegaGlass * R;
      maxSlip = Math.max(maxSlip, Math.abs(surf - want) / want);
    }
    if (!(maxSlip <= tol.slip)) fails.push(`c10 宽度方向滑移 ${(maxSlip * 100).toFixed(3)}% > 0（锥度与半径比不匹配）`);
  } else {
    fails.push('c10 缺少 ω/玻璃速度，无法证明纯滚动');
  }

  // c11 相邻锥辊不互穿（实测轴线间距 − 两端半径和 ≥ 最小净距）
  //   2026-11-28 M2 红队 P1：原 c11 是 (|ω|·rOut)/(|ω|·rIn) 的**恒真式**（ω 对消，恒等于半径比），
  //   5 个变异体里一次都没报红；换成"相邻辊净距"，它才是"每折点能放几根"的真实约束。
  const gapIn = m.adjacentGapIn;
  const gapOut = m.adjacentGapOut;
  if (!Number.isFinite(gapIn) || !Number.isFinite(gapOut)) {
    fails.push('c11 未取得相邻锥辊净距（无法证明不互穿）');
  } else if (!(Math.min(gapIn, gapOut) >= CONE_TURN_SPEC.adjacentGapMin)) {
    fails.push(`c11 相邻锥辊互穿：内端净距 ${(gapIn * 1000).toFixed(1)}mm / 外端 ${(gapOut * 1000).toFixed(1)}mm（要求 ≥ ${CONE_TURN_SPEC.adjacentGapMin * 1000}mm）`);
  }

  // c12 超越离合器：每个折点 1 个
  if ((m.clutch ?? 0) < CONE_TURN_SPEC.clutchPerTurn) fails.push('c12 缺超越离合器（折点辊必须装）');

  const metrics = {
    width,
    rIn,
    rOut,
    rollerRatio,
    geomRatio,
    ratioErrPct: ratioErr * 100,
    taperMeasDeg: taperMeas,
    axisTiltDeg: m.axisTiltDeg,
    maxLinearityErr: maxLin,
    maxSlipPct: maxSlip * 100,
    rollerCount: m.rollerCount,
    arcPitch: m.arcPitch,
  };
  return { pass: fails.length === 0, failures: fails, metrics };
}
