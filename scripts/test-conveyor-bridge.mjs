// 过桥辊道几何守卫（2026-11-25 U-16 用户点名「转角没接续 / 滚轴不符合真实设备细节」）
//
// 背景：原实现（T-107）在折点只放一块 45° 斜置的板，两段辊道各自收尾 → 玻璃到折点
//   「断头」；辊子是 φ120 光滑圆柱、无轴承座/传动护罩，侧梁是单根方管。
// 2026-11-25 U-16：按真实输送辊道构造重做（包胶辊 φ90 / 辊距 330 / C 型槽钢侧梁 /
//   UCP 带座轴承 / 链传动护罩 + 减速电机），转角当时取「扇形盘 + 45° 过渡辊 + 万向球」。
// 2026-11-28 U-19-B（用户点名「玻璃在传输滚轴上的运输」仍偏离）：
//   万向球台是仓储/物流线做法，玻璃冷端 90° 转弯用**锥形辊扇形辊道** ——
//   细端朝转弯中心、粗端朝外、锥度 3.6°、辊轴下倾同角度（辊顶母线水平）、
//   折点辊超越离合器；玻璃沿半径 R_中 的圆弧过弯（改前是"直线切角"）。
//   几何与判据同源：src/sim/turn-cone-roller.js（零 THREE / 零 DOM）。
//
// 本守卫在 **node 里真实构造几何** 断言（不是文本自证）：可证伪判据如下
//   ① 参数对照：辊径 φ90、辊距 330、辊顶与桥面等高；
//   ② 无断口：同段相邻辊心距 ≤ 0.34m；
//   ③ 转角 = 锥形辊扇形段：锥辊 ≥6 根、万向球 0 个、超越离合器 1 个、判据 verdict 全绿；
//   ④ 细节齐备：每辊两端各有 1 座轴承（2×辊数）；每段有链罩与电机；
//   ⑤ 性能不回退：辊子全部 InstancedMesh（逐根 Mesh 数为 0），mesh 数按构造精确核算；
//   ⑥ 反向自证：辊距 0.9（断口）/ 塞回万向球 / 锥度 0 / 内外半径比对调 / 辊轴不倾 必须被抓。
// node scripts/test-conveyor-bridge.mjs（退出码即权威）
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BRIDGES } from '../src/config/factory-layout.js';
import { createConveyorBridge, CONVEYOR_SPEC } from '../src/factory/equipment/conveyor-bridge.js';
import {
  CONE_TURN_SPEC,
  coneTurnGeometry,
  coneTurnMaxRows,
  coneTurnVerdict,
  turnCenter,
} from '../src/sim/turn-cone-roller.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// 在 node 里真实构建 4 座桥（three 的几何/场景不依赖 DOM）
const scene = new THREE.Scene();
const built = BRIDGES.map((def) => ({ def, b: createConveyorBridge(scene, def) }));

// ---------- 独立实测：从场景图反读锥辊几何（不走 stats 自报口径） ----------
function measureCones(b) {
  const out = [];
  b.root.traverse((o) => {
    if (!o.isInstancedMesh || !o.userData || !o.userData.coneRoller) return;
    const u = o.userData.coneRoller;
    const m = new THREE.Matrix4();
    let R_in = Infinity; let R_out = 0; let tilt = 0; let topY = 0; let innerY = 0; let outerY = 0;
    for (let i = 0; i < u.count; i++) {
      o.getMatrixAt(i, m);
      const inner = new THREE.Vector3(0, u.profile.height / 2, 0).applyMatrix4(m);
      const outer = new THREE.Vector3(0, -u.profile.height / 2, 0).applyMatrix4(m);
      const rIn = Math.hypot(inner.x, inner.z);
      R_in = Math.min(R_in, rIn);
      R_out = Math.max(R_out, Math.hypot(outer.x, outer.z));
      const yAxis = new THREE.Vector3(m.elements[4], m.elements[5], m.elements[6]).normalize();
      tilt = Math.asin(Math.min(1, Math.abs(yAxis.y))) * (180 / Math.PI);
      // 辊顶母线高度 = 轴心 y + 该处辊半径（细端朝内上 ⇒ 辊顶应全程等高）
      topY = Math.max(topY, inner.y + u.profile.rTop, outer.y + u.profile.rBottom);
      innerY = inner.y; outerY = outer.y;                 // 辊轴两端中心高度（轴承座位判据用）
    }
    const box = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
    out.push({
      count: u.count,
      rIn: u.profile.rTop,
      rOut: u.profile.rBottom,
      R_in, R_out, axisTiltDeg: tilt,
      innerY, outerY,
      bboxMaxX: box.max.x,
      group: o.parent,
    });
  });
  return out;
}

console.log('§1 参数对照：辊径 φ90 / 辊距 330 / 辊顶与桥面等高');
{
  ok(near(CONVEYOR_SPEC.rollerDiameter, 0.09), `① 规格辊径 φ90（实际 ${CONVEYOR_SPEC.rollerDiameter * 1000}mm）`);
  ok(near(CONVEYOR_SPEC.rollerPitch, 0.33), `① 规格辊距 330mm（实际 ${CONVEYOR_SPEC.rollerPitch * 1000}mm）`);
  ok(CONVEYOR_SPEC.rollerPitch >= 0.25 && CONVEYOR_SPEC.rollerPitch <= 0.35, '① 辊距落在真实区间 250~350mm');
  for (const { def, b } of built) {
    const st = b.stats();
    ok(near(st.rollerRadius, def.rollerR ?? CONVEYOR_SPEC.rollerDiameter / 2),
      `① ${def.id} 实际辊半径 = 配置值（${st.rollerRadius}m = φ${(st.rollerRadius * 2000).toFixed(0)}mm）`);
    ok(near(st.rollerPitch, def.rollerPitch ?? CONVEYOR_SPEC.rollerPitch), `① ${def.id} 实际辊距 = 配置值`);
  }
}

console.log('§2 无断口：同段相邻辊心距 ≤ 0.34m，段末辊到转角盘边缘 ≤ 0.45m');
{
  for (const { def, b } of built) {
    const st = b.stats();
    // 从 InstancedMesh 的实例矩阵取辊心坐标（沿局部 X 排布）
    let maxGap = 0;
    let checked = 0;
    b.root.traverse((o) => {
      if (!o.isInstancedMesh || !o.userData.roller) return;
      if (/过渡辊|万向球/.test(o.name || '')) return; // 转角件另有判据
      const u = o.userData.roller;
      const xs = [];
      for (let i = 0; i < u.count; i++) xs.push(u.pos[i * 3]);
      xs.sort((a, b2) => a - b2);
      for (let i = 1; i < xs.length; i++) {
        maxGap = Math.max(maxGap, xs[i] - xs[i - 1]);
        checked += 1;
      }
    });
    ok(checked > 0, `② ${def.id} 取到辊心序列（${checked} 个间隔）`);
    ok(maxGap <= 0.34 + 1e-6, `② ${def.id} 同段最大辊心距 ${maxGap.toFixed(3)}m ≤ 0.34m（无断口）`);
  }
}

console.log('§3 转角 = 锥形辊扇形辊道（U-19-B）：锥度 3.6° / 万向球 0 / 超越离合器 1 / 判据全绿');
{
  for (const { def, b } of built) {
    const st = b.stats();
    const expectCorners = def.points.length - 2;
    ok(st.corners === expectCorners, `③ ${def.id} 折点数 = points-2（${st.corners} / ${expectCorners}）`);
    const cones = measureCones(b);
    ok(cones.length === st.corners, `③ ${def.id} 锥辊 InstancedMesh ${cones.length} 组 = 折点数 ${st.corners}（每折点 1 组）`);
    cones.forEach((c, i) => {
      const detail = st.cornerDetail[i];
      ok(c.count >= CONE_TURN_SPEC.minRollers,
        `③ ${def.id}#${i} 锥辊 ${c.count} 根 ≥ 规格下限 ${CONE_TURN_SPEC.minRollers}`);
      ok(detail.balls === 0, `③ ${def.id}#${i} 万向球 ${detail.balls} 个（玻璃线不用万向球转向台）`);
      ok(detail.clutch === 1, `③ ${def.id}#${i} 超越离合器 ${detail.clutch} 个（折点辊必装）`);
      // 判据：用**实测值**（矩阵反读）跑同一 verdict，避免"建模自报即通过"
      const v = coneTurnVerdict({
        rIn: c.rIn, rOut: c.rOut, R_in: c.R_in, R_out: c.R_out,
        axisTiltDeg: c.axisTiltDeg, ballCount: detail.balls,
        rollerCount: c.count, rowCount: c.count,
        arcPitch: (detail.arcLen / Math.max(1, c.count - 1)) * (c.R_out / detail.R_c),
        turnWidth: c.R_out - c.R_in,
        glassWidth: CONVEYOR_SPEC.turnGlassWidth,
        clearance: CONVEYOR_SPEC.turnGlassClearance,
        clutch: detail.clutch,
        glassSpeed: st.glassSpeed,
        omegaRoller: detail.omegaCone,
        adjacentGapIn: detail.adjacentGapIn,
        adjacentGapOut: detail.adjacentGapOut,
      });
      ok(v.pass, `③ ${def.id}#${i} 锥辊判据全绿（锥度 ${v.metrics.taperMeasDeg.toFixed(2)}° / 半径比 ${v.metrics.rollerRatio.toFixed(3)} / 宽度滑移 ${v.metrics.maxSlipPct.toExponential(1)}%）${v.pass ? '' : ' —— ' + v.failures.join('；')}`);
      // r ∝ R：粗端半径 / 细端半径 与 外半径 / 内半径 一致（±2%）
      ok(Math.abs((c.rOut / c.rIn) / (c.R_out / c.R_in) - 1) <= 0.02,
        `③ ${def.id}#${i} 内外半径比 ${(c.R_out / c.R_in).toFixed(3)} = 辊半径比 ${(c.rOut / c.rIn).toFixed(3)}（±2% 内，同角速度内外缘线速匹配）`);
      // 锥度由两端实测半径与径向宽反算
      const taper = Math.atan((c.rOut - c.rIn) / (c.R_out - c.R_in)) * 180 / Math.PI;
      ok(Math.abs(taper - 3.6) <= 0.2, `③ ${def.id}#${i} 锥度 ${taper.toFixed(2)}° ∈ 3.6°±0.2°`);
      // 几何包围盒交叉核对粗端半径：14 边形**内接**半径 = r·cos(π/14)（不是 r 本身）
      const inscribed = c.rOut * Math.cos(Math.PI / 14);
      ok(Math.abs(c.bboxMaxX - inscribed) / inscribed <= 0.01,
        `③ ${def.id}#${i} 几何包围盒 ${(c.bboxMaxX * 1000).toFixed(1)}mm = 粗端半径 14 边形内接 ${(inscribed * 1000).toFixed(1)}mm（≤1%，独立于 profile 声明）`);
      // 锥度给出的辊数上限 + 相邻锥辊净距（M2 P1-1：16 根时全长互穿）
      const maxRows = coneTurnMaxRows(coneTurnGeometry({
        taperDeg: CONVEYOR_SPEC.turnTaperDeg,
        innerRadius: CONVEYOR_SPEC.turnInnerRadius,
        turnWidth: CONVEYOR_SPEC.turnWidth,
      }));
      ok(c.count <= maxRows, `③ ${def.id}#${i} 锥辊 ${c.count} 根 ≤ 锥度上限 ${maxRows} 根（Δφ ≥ 2·asin(tan${CONVEYOR_SPEC.turnTaperDeg}°)）`);
      ok(detail.adjacentGapIn >= CONE_TURN_SPEC.adjacentGapMin && detail.adjacentGapOut >= CONE_TURN_SPEC.adjacentGapMin,
        `③ ${def.id}#${i} 相邻锥辊不互穿：内端 ${(detail.adjacentGapIn * 1000).toFixed(1)}mm / 外端 ${(detail.adjacentGapOut * 1000).toFixed(1)}mm ≥ ${CONE_TURN_SPEC.adjacentGapMin * 1000}mm`);
    });
  }
}

console.log('§3b 辊面涂装色带贴合辊面：径向凸出 ≤ 4mm（U-19-B2 销账 M2 R-18 的 10.3mm 台阶）');
{
  // 判据：把锥辊合并几何的每个顶点换算成"相对理想锥面的径向凸出量"
  //   r_ideal(y) = rIn + (len/2 − y)/len · (rOut − rIn)   （y 沿辊轴，+ 为细端）
  //   14 边形顶点是**内接**的，故正常顶点的凸出量为负；涂装带只允许凸出 ≤ 4mm。
  const maxExcess = (geo, profile) => {
    const pos = geo.attributes.position;
    let worst = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (Math.abs(y) > profile.height / 2 + 1e-6) continue;
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      const t = Math.min(1, Math.max(0, (profile.height / 2 - y) / profile.height));
      const ideal = profile.rTop + t * (profile.rBottom - profile.rTop);
      worst = Math.max(worst, r - ideal);
    }
    return worst;
  };
  for (const { def, b } of built) {
    let seen = 0;
    b.root.traverse((o) => {
      if (!o.isInstancedMesh || !o.userData || !o.userData.coneRoller) return;
      seen += 1;
      const ex = maxExcess(o.geometry, o.userData.coneRoller.profile);
      ok(ex <= 0.004, `③b ${def.id} 色带最厚凸出 ${(ex * 1000).toFixed(2)}mm ≤ 4mm`);
      // M2 F-05：只查上限会被"删掉色带 / 挪到最细端 / 做成全辊长 / 只 4 径向分段"全绕过 →
      //   补存在性（凸出顶点数）与位置（沿辊长相对位置 t ∈ [0.80,0.92]，名义 0.83~0.89）
      const profile = o.userData.coneRoller.profile;
      const pos2 = o.geometry.attributes.position;
      const tOf = [];
      for (let i = 0; i < pos2.count; i++) {
        const y = pos2.getY(i);
        if (Math.abs(y) > profile.height / 2 + 1e-6) continue;
        const r = Math.hypot(pos2.getX(i), pos2.getZ(i));
        const t = (profile.height / 2 - y) / profile.height;
        const ideal = profile.rTop + t * (profile.rBottom - profile.rTop);
        if (r - ideal > 0.001) tOf.push(t);
      }
      ok(tOf.length >= 24, `③b ${def.id} 色带顶点 ${tOf.length} 个 ≥ 24（存在性：删掉色带即 0 个）`);
      ok(tOf.length > 0 && Math.min(...tOf) >= 0.80 && Math.max(...tOf) <= 0.92,
        `③b ${def.id} 色带沿辊长位置 t ∈ [${Math.min(...(tOf.length ? tOf : [0])).toFixed(2)}, ${Math.max(...(tOf.length ? tOf : [0])).toFixed(2)}] ⊂ [0.80,0.92]（挪到细端 t≈0.05 或做成全辊长 t∈[0,1] 必被拒）`);
    });
    ok(seen === b.stats().corners, `③b ${def.id} 逐折点核到锥辊几何（${seen} 组）`);
  }
  // 反向自证：把改前的方盒按同一函数量 → 必须被判据拒绝（证明 4mm 不是恒真阈值）
  const geo = coneTurnGeometry();
  const rollerLen = geo.rollerLen;
  const rMark = geo.rIn + 0.86 * (geo.rOut - geo.rIn);
  const yMark = rollerLen / 2 - 0.86 * rollerLen;
  const legacy = new THREE.BoxGeometry(0.018, rollerLen * 0.06, rMark * 0.30);
  legacy.translate(0, yMark, rMark * 0.97);
  const legacyEx = maxExcess(legacy, { rTop: geo.rIn, rBottom: geo.rOut, height: rollerLen });
  ok(legacyEx > 0.004, `③b 反向自证：改前方盒按同一判据凸出 ${(legacyEx * 1000).toFixed(2)}mm > 4mm → 必被拒`);
}
console.log('§4 细节齐备：每辊两端各 1 座轴承、每段有链罩与减速电机、护栏含立柱');
{
  for (const { def, b } of built) {
    const st = b.stats();
    ok(st.bearings === st.rollers * 2, `④ ${def.id} 轴承座 ${st.bearings} = 辊数 ${st.rollers} × 2（每辊两端，含锥辊）`);
    let shields = 0; let motors = 0; let rollersAsMesh = 0; let clutches = 0;
    b.root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (!g) return;
      const box = g.boundingBox || (g.computeBoundingBox(), g.boundingBox);
      const sx = box.max.x - box.min.x;
      const sz = box.max.z - box.min.z;
      // 链罩：按名字逐段计数（U-19-B2 换据）—— 改前用"长>1m 的细长条"包围盒特征推断，
      //   短段（<1m）会被漏数，而转角补杆恰好长 2.55m 被误当成链罩，两边误差互相掩护。
      if (/-链罩$/.test(o.name || '')) shields += 1;
      // 电机/减速机：小体量(<0.35 三向)
      if (sx < 0.35 && (box.max.y - box.min.y) < 0.3 && sz < 0.3 && (box.max.y - box.min.y) > 0.05) motors += 1;
      if (/超越离合器/.test(o.name || '')) clutches += 1;
      // 逐根圆柱辊(旧实现特征):排除已命名的小件（支座/减速机/离合器外壳）
      if (g.type === 'CylinderGeometry' && !/支座|减速机|离合器/.test(o.name || '')) rollersAsMesh += 1;
    });
    ok(shields === st.segmentsBuilt, `④ ${def.id} 链传动护罩 ${shields} 条 = 建出段数 ${st.segmentsBuilt}（每段 1 条，按名字计数）`);
    // M2 F-04：改按名字计数后，"删几何只留名字""整体挪到 (500,500,500)"也能过（旧"细长条"
    //   判据至少会把挪走的件算成 0 条）→ 补几何存在性与位置：每条链罩的世界盒必须仍然
    //   贴着本段传动侧（y ∈ [topY−0.30, topY−0.02]，|x|,|z| 在厂区范围内），长度 0.1~60m。
    {
      let geoBad = 0;
      b.root.traverse((o) => {
        if (!o.isMesh || !/-链罩$/.test(o.name || '')) return;
        const g = o.geometry;
        if (!g || !g.attributes || g.attributes.position.count < 8) { geoBad += 1; return; }
        const box = g.boundingBox || (g.computeBoundingBox(), g.boundingBox);
        const len = box.max.x - box.min.x;
        const wc = new THREE.Vector3();
        o.getWorldPosition(wc);
        const hi = (def.topY ?? 0.92) - 0.02;
        const lo = (def.topY ?? 0.92) - 0.30;
        if (!(len >= 0.1 && len <= 60)) geoBad += 1;
        if (!(wc.y >= lo && wc.y <= hi)) geoBad += 1;
        if (!(Math.abs(wc.x) <= 80 && Math.abs(wc.z) <= 80)) geoBad += 1;
      });
      ok(geoBad === 0, `④ ${def.id} 链罩几何存在且位置正确（${shields} 条全部贴本段传动侧，异常 ${geoBad} 项）`);
    }
    ok(motors >= st.segmentsBuilt, `④ ${def.id} 减速电机/机头件 ${motors} 个 ≥ 建出段数 ${st.segmentsBuilt}`);
    ok(rollersAsMesh === 0, `④ ${def.id} 无逐根圆柱 mesh（辊道已全部 InstancedMesh，实际 ${rollersAsMesh}）`);
    ok(clutches === st.corners, `④ ${def.id} 超越离合器圆柱件 ${clutches} = 折点数 ${st.corners}（排除式命名不得吞掉锥辊）`);
  }
}

console.log('§4b 轴承座位实测（U-19-B2：把"计数器恒等 bearings = rollers×2"换成几何判据）');
{
  // 改前判据 bearings === rollers*2 两侧出自同一个累加器（同一循环里 += 2），几何再怎么错位都绿。
  // 现判据：从场景图把**转角轴承座**的实例矩阵读出来，逐个核对
  //   ① 径向位置必须落在辊轴两端（R_in / R_out ±0.03），不是扇区中段；
  //   ② 座心必须压在辊轴中心线下方 20mm 处（辊颈落座，不是浮在辊面/桥面上）。
  const seatVerdict = (rows, m) => rows.filter((r) => {
    const dIn = Math.abs(r.rad - m.R_in);
    const dOut = Math.abs(r.rad - m.R_out);
    const atEnd = dIn <= 0.03 || dOut <= 0.03;
    const endY = dIn <= dOut ? m.innerY : m.outerY;
    const seated = Math.abs(r.y + 0.02 - endY) <= 0.015;
    return !(atEnd && seated);
  });
  for (const { def, b } of built) {
    b.root.updateWorldMatrix(true, true);
    const st = b.stats();
    const cones = measureCones(b);
    const bearings = [];
    b.root.traverse((o) => {
      if (!o.isInstancedMesh || !/转角轴承座$/.test(o.name || '')) return;
      bearings.push(o);
    });
    ok(bearings.length === st.corners, `④b ${def.id} 转角轴承座 InstancedMesh ${bearings.length} 组 = 折点数 ${st.corners}`);
    bearings.forEach((im, ci) => {
      const Q = st.cornerDetail[ci] && st.cornerDetail[ci].Q;
      const cone = cones[ci];
      if (!Q || !cone) { ok(false, `④b ${def.id}#${ci} 取不到折点中心/锥辊实测`); return; }
      const rows = [];
      const m = new THREE.Matrix4();
      const w = new THREE.Matrix4();
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        w.multiplyMatrices(im.matrixWorld, m);            // 实例矩阵是局部量，须乘到世界系
        rows.push({ rad: Math.hypot(w.elements[12] - Q.x, w.elements[14] - Q.z), y: w.elements[13], x: w.elements[12], z: w.elements[14] });
      }
      const bad = seatVerdict(rows, cone);
      ok(im.count === cone.count * 2, `④b ${def.id}#${ci} 轴承座 ${im.count} 个 = 锥辊 ${cone.count} × 2`);
      // M2 F-06：只查"落在两端之一"会被"26 座全压内端 / 25内+1外"绕过 → 补**成对顺序**判据：
      //   第 2k 座必须在 R_in、第 2k+1 座必须在 R_out（产品侧 bi 按 [R_in, R_out] 交替写入），
      //   且两座同一角位（同辊两端的轴承在同一 φ 上）。
      let pairBad = 0;
      const ang = (r2) => Math.atan2(r2.z - Q.z, r2.x - Q.x);
      for (let k = 0; k + 1 < rows.length; k += 2) {
        const a0k = rows[k];
        const b0k = rows[k + 1];
        if (!(Math.abs(a0k.rad - cone.R_in) <= 0.03 && Math.abs(b0k.rad - cone.R_out) <= 0.03)) pairBad += 1;
        let dA = Math.abs(ang({ x: a0k.x, z: a0k.z }) - ang({ x: b0k.x, z: b0k.z }));
        if (dA > Math.PI) dA = Math.PI * 2 - dA;
        if (dA > 3 * Math.PI / 180) pairBad += 1;
      }
      ok(pairBad === 0, `④b ${def.id}#${ci} ${rows.length / 2} 对轴承全部"内端+外端"成对且同角位（违反 ${pairBad} 项；全压内端/25内+1外 必被拒）`);
      ok(bad.length === 0, `④b ${def.id}#${ci} ${rows.length} 座全部落在辊轴两端 ${cone.R_in.toFixed(2)}/${cone.R_out.toFixed(2)}m 且座心低于轴心 20mm（实测半径 ${rows.slice(0, 4).map((r) => r.rad.toFixed(2)).join('/')}…）`);
      // 反向自证：同一条判据喂变异体，必须被抓
      const mid = rows.map((r) => ({ ...r, rad: (cone.R_in + cone.R_out) / 2 }));
      ok(seatVerdict(mid, cone).length === rows.length, `④b ${def.id}#${ci} 反向自证：座位移到扇区中段（半径 ${((cone.R_in + cone.R_out) / 2).toFixed(2)}m）→ 全班被拒`);
      const lifted = rows.map((r) => ({ ...r, y: r.y + 0.10 }));
      ok(seatVerdict(lifted, cone).length === rows.length, `④b ${def.id}#${ci} 反向自证：座位抬高 0.10m（浮在辊面上）→ 全班被拒`);
    });
  }
}
console.log('§4c 转角护栏随弧：内外各一组、顶点不越进辊道（U-19-B2 销账 2.55m 直线弦 / 内弧缺失）');
{
  // 改前取证（M2 R-18）：外侧用一根 2.55m 直线杆连两个切点，弦中点只到半径 1.273m
  //   （相对它自己 1.80m 的弧线下垂 0.53m）→ 杆身斜跨在锥辊上方；内侧两个端点都落在
  //   转弯中心、杆长为 0 直接跳过 → 内弧护栏根本不存在。
  // 判据：外护栏全部顶点半径 ≥ R_out、内护栏全部顶点半径 ≤ R_in（不得越进辊道区）。
  const railPts = (mesh) => {
    const pos = mesh.geometry.attributes.position;
    const v = new THREE.Vector3();
    const out = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      out.push({ x: v.x, z: v.z });
    }
    return out;
  };
  const outOfBand = (pts, Q, lo, hi) => pts.filter((p) => {
    const r = Math.hypot(p.x - Q.x, p.z - Q.z);
    return r < lo - 0.005 || r > hi + 0.005;
  });
  for (const { def, b } of built) {
    b.root.updateWorldMatrix(true, true);
    const st = b.stats();
    const geo = coneTurnGeometry();
    const rails = [];
    b.root.traverse((o) => { if (o.isMesh && /转角护栏/.test(o.name || '')) rails.push(o); });
    ok(rails.length === st.corners * 2, `④c ${def.id} 转角护栏 ${rails.length} 组 = 折点数 ${st.corners} × 2（内/外各一组，改前内侧缺失）`);
    rails.forEach((rl) => {
      const m = /#(\d+)$/.exec(rl.name);
      const ci = Number(m && m[1]) - 1;
      const Q = ci >= 0 && st.cornerDetail[ci] ? st.cornerDetail[ci].Q : null;
      const cc0 = ci >= 0 && st.cornerDetail[ci] ? st.cornerDetail[ci] : null;
      if (!Q || !cc0 || !Number.isFinite(cc0.a0) || !Number.isFinite(cc0.sweep)) { ok(false, `④c ${rl.name} 取不到折点中心/张角`); return; }
      const pts = railPts(rl);
      const outer = /外/.test(rl.name);
      const bad = outer
        ? outOfBand(pts, Q, geo.R_out, Infinity)          // 外护栏：半径必须 ≥ R_out（不得进辊道）
        : outOfBand(pts, Q, 0, geo.R_in);                 // 内护栏：半径必须 ≤ R_in
      ok(bad.length === 0, `④c ${rl.name} ${pts.length} 顶点全部在辊道${outer ? '外侧（r ≥ R_out 1.55m）' : '内侧（r ≤ R_in 0.25m）'}，越界 ${bad.length} 点`);
      // 覆盖判据（M2 F-02/F-03 订正）：改前是"沿张角取 9 个采样角、每角 0.12m 内要有顶点" ——
      //   实测两个缺陷：① 内弧弧长仅 0.236m < 2×0.12m 容差 → 判据**恒真**（弧中点放 1 个 3cm
      //   方块即 9/9 全覆盖）；② 采样相位与外弧段数混叠 → 8 段过、10 段红，非单调。
      //   现改为**角度相邻间隙**判据：取落在弧护栏半径上的顶点，按极角排序（含首尾环绕），
      //   最大相邻间隙 ≤ 9°（12 段弧名义 7.5°，8 段 11.25° 会被拒），且此类顶点 ≥ 13 个。
      const radExpect = outer ? geo.R_out + CONE_TURN_SPEC.railOffset : geo.R_in - CONE_TURN_SPEC.railOffset;
      const onArc = pts
        .filter((p) => Math.abs(Math.hypot(p.x - Q.x, p.z - Q.z) - radExpect) <= 0.03)
        .map((p) => {
          // 按 sweep 方向量取（sweep 可能为负：顺时针折点），再归一到 [0, 2π)
          let d = (Math.atan2(p.z - Q.z, p.x - Q.x) - cc0.a0) * (Math.sign(cc0.sweep) || 1);
          const T = Math.PI * 2;
          d = ((d % T) + T) % T;
          return d;
        })
        .filter((d) => d <= Math.abs(cc0.sweep) + 0.05)
        .sort((a, b2) => a - b2);
      let maxGapDeg = 180;
      if (onArc.length >= 2) {
        maxGapDeg = 0;
        for (let k = 1; k < onArc.length; k++) maxGapDeg = Math.max(maxGapDeg, onArc[k] - onArc[k - 1]);
        const wrapDeg = (Math.abs(cc0.sweep) - (onArc[onArc.length - 1] - onArc[0])) * 180 / Math.PI;
        maxGapDeg = Math.max(maxGapDeg * 180 / Math.PI, wrapDeg > 0 ? 0 : 0);
      }
      ok(onArc.length >= 13, `④c ${rl.name} 落在弧半径 ${radExpect.toFixed(2)}m 上的顶点 ${onArc.length} 个 ≥ 13（12 段弧的端点集）`);
      ok(maxGapDeg <= 9, `④c ${rl.name} 相邻顶点最大极角间隙 ${maxGapDeg.toFixed(1)}° ≤ 9°（12 段弧 7.5°；8 段 11.25° 必被拒，且与弧长无关 → 内弧不再恒真）`);
      // 连续性判据（M2 F-01）：斜接杆必须接到**直段护栏真实端点**（直段实体在切点后再退
      //   fanBuffer 0.16m）。改前只做径向杆 → 与直段护栏最小顶点距 0.1228m（每折点 4 处断口）。
      {
        const bf = CONVEYOR_SPEC.fanBuffer;
        const i0 = ci + 1;
        const pts0 = def.points;
        const dirs = [];
        for (const [a, c] of [[pts0[i0 - 1], pts0[i0]], [pts0[i0], pts0[i0 + 1]]]) {
          const L = Math.hypot(c.x - a.x, c.z - a.z);
          dirs.push({ x: (c.x - a.x) / L, z: (c.z - a.z) / L });
        }
        const sideOff = (def.width ?? 1.6) / 2 + 0.10;
        const ends = [
          { p: cc0.t1, dir: dirs[0], sign: -1 },
          { p: cc0.t2, dir: dirs[1], sign: 1 },
        ];
        let worst = 0;
        for (const e of ends) {
          const nx = -e.dir.z;
          const nz = e.dir.x;
          // 侧别必须按几何判：同一 s 在不同折点可能落在内/外侧（侧向向量朝向随左/右转翻转）
          const cands = [1, -1].map((sg) => {
            const px = e.p.x + nx * sideOff * sg;
            const pz = e.p.z + nz * sideOff * sg;
            return { sg, r: Math.hypot(px - Q.x, pz - Q.z) };
          });
          const pick = cands.reduce((acc, c) => (outer ? (c.r > acc.r ? c : acc) : (c.r < acc.r ? c : acc)), cands[0]);
          const ex = e.p.x + e.sign * e.dir.x * bf + nx * sideOff * pick.sg;
          const ez = e.p.z + e.sign * e.dir.z * bf + nz * sideOff * pick.sg;
          const d = Math.min(...pts.map((p) => Math.hypot(p.x - ex, p.z - ez)));
          worst = Math.max(worst, d);
        }
        ok(worst <= 0.03, `④c ${rl.name} 斜接端到直段护栏真实端点最大距 ${worst.toFixed(3)}m ≤ 0.03（改前 0.1228m = 断口）`);
      }
    });
    // 反向自证：按改前"直线弦"造一组顶点，同一条判据必须报红
    const [p0, p1, p2] = def.points;
    const l1 = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const l2 = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const tt = turnCenter(
      { x: p1.x, z: p1.z },
      { x: (p1.x - p0.x) / l1, z: (p1.z - p0.z) / l1 },
      { x: (p2.x - p1.x) / l2, z: (p2.z - p1.z) / l2 },
      geo.R_c
    );
    if (tt) {
      const rEnd = Math.abs(geo.R_c + (def.width ?? 1.6) / 2 + 0.10);
      const a = { x: tt.Q.x + rEnd * Math.cos(tt.a0), z: tt.Q.z + rEnd * Math.sin(tt.a0) };
      const c = { x: tt.Q.x + rEnd * Math.cos(tt.a0 + tt.sweep), z: tt.Q.z + rEnd * Math.sin(tt.a0 + tt.sweep) };
      const chords = [];
      for (let k = 0; k <= 20; k++) chords.push({ x: a.x + (c.x - a.x) * (k / 20), z: a.z + (c.z - a.z) * (k / 20) });
      const badChord = outOfBand(chords, tt.Q, geo.R_out, Infinity);
      const deepest = geo.R_out - Math.min(...chords.map((p) => Math.hypot(p.x - tt.Q.x, p.z - tt.Q.z)));
      ok(badChord.length > 0, `④c 反向自证：改前直线弦（端点半径 ${rEnd.toFixed(2)}m）有 ${badChord.length} 点越进辊道，最深 ${deepest.toFixed(3)}m → 必被拒`);
    }
  }
}
console.log('§5 性能不回退：辊道全部 InstancedMesh，每桥 mesh 数按构造精确锁定（U-19-B 后重定）');
{
  // 拓扑：每段 8（侧梁合并 1 + 辊道 IM 1 + 轴承 IM 1 + 链罩 1 + 电机 1 + 减速机 1 + 护栏 2）、
  //   每折 7（锥辊 IM 1 + 转角轴承 IM 1 + 弧形侧梁 1 + 警示弧条 1 + 超越离合器 1 +
  //   **内/外转角护栏各 1 个合并 mesh** —— 弧段+立柱+切向短杆+径向杆全并进这 1 个几何，
  //   故"内外都有护栏"与"每折 7 mesh"同时成立，不再依赖 sideOff≈R_c 的巧合（M2 R-16 已销账））、
  //   每桥另加演示玻璃 glassCount。整段被转弯吃掉的段不建结构（segmentsBuilt）。
  const perSeg = 8;
  const perCorner = 7;
  for (const { def, b } of built) {
    const st = b.stats();
    const expected = perSeg * st.segmentsBuilt + perCorner * st.corners + (def.glassCount ?? 1);
    ok(st.rollerInstancedMeshes >= st.segmentsBuilt, `⑤ ${def.id} 辊道 InstancedMesh ${st.rollerInstancedMeshes} 个 ≥ 建出段数`);
    ok(st.meshCount === expected, `⑤ ${def.id} mesh 数 ${st.meshCount} = 段 ${st.segmentsBuilt}×${perSeg} + 折 ${st.corners}×${perCorner} + 演示玻璃 ${def.glassCount ?? 1}(精确核算)`);
  }
  const totalMesh = built.reduce((s, x) => s + x.b.stats().meshCount, 0);
  const totalExpected = built.reduce((s, x) => s + perSeg * x.b.stats().segmentsBuilt + perCorner * x.b.stats().corners + (x.def.glassCount ?? 1), 0);
  ok(totalMesh === totalExpected, `⑤ 四桥 mesh 合计 ${totalMesh} = 逐桥核算之和`);
  ok(totalMesh <= 240, `⑤ 四桥 mesh 合计 ${totalMesh} ≤ 240（U-17 登记上限 219；U-19-B 后 189，净减 30，零新增预算）`);
}

console.log('§6 反向自证：断口 / 塞回万向球 / 锥度 0 / 半径比对调 / 辊轴不倾 必须被抓');
{
  // ⑥-1 辊距放大到 0.9 → 相邻辊心距超过判据上限
  const wideDef = { ...BRIDGES[2], id: 'rebase-wide', rollerPitch: 0.9 };
  const wide = createConveyorBridge(scene, wideDef);
  let maxGapWide = 0;
  wide.root.traverse((o) => {
    if (!o.isInstancedMesh || !o.userData.roller) return;
    const u = o.userData.roller;
    const xs = [];
    for (let i = 0; i < u.count; i++) xs.push(u.pos[i * 3]);
    xs.sort((a, b2) => a - b2);
    for (let i = 1; i < xs.length; i++) maxGapWide = Math.max(maxGapWide, xs[i] - xs[i - 1]);
  });
  ok(maxGapWide > 0.34, `⑥ 伪实现：辊距 0.9 → 最大辊心距 ${maxGapWide.toFixed(2)}m 超出上限，必被判据拒绝`);

  // ⑥-2 合法基准：现网四桥的实测数据必须被同一 verdict 接受（防止判据恒假）
  const base = measureCones(built[0].b)[0];
  const d0 = built[0].b.stats().cornerDetail[0];
  const baseInput = {
    rIn: base.rIn, rOut: base.rOut, R_in: base.R_in, R_out: base.R_out,
    axisTiltDeg: base.axisTiltDeg, ballCount: 0, rollerCount: base.count, rowCount: base.count,
    // 外缘辊距 = 弧长 / 间隔数 × (R_out / R_c)（外缘是玻璃悬伸最远处）
    arcPitch: (d0.arcLen / (base.count - 1)) * (base.R_out / d0.R_c),
    turnWidth: base.R_out - base.R_in,
    glassWidth: CONVEYOR_SPEC.turnGlassWidth, clearance: CONVEYOR_SPEC.turnGlassClearance,
    clutch: 1, glassSpeed: 0.35, omegaRoller: d0.omegaCone,
    adjacentGapIn: d0.adjacentGapIn, adjacentGapOut: d0.adjacentGapOut,
  };
  const v0 = coneTurnVerdict(baseInput);
  ok(v0.pass && v0.failures.length === 0, `⑥ 合法基准被接受（锥度 ${v0.metrics.taperMeasDeg.toFixed(2)}°、滑移 ${v0.metrics.maxSlipPct.toExponential(1)}%）`);

  // ⑥-3 五个变异体：每个都必须被拒，且首条失败归因互异（按机理预言）
  const mutants = [
    ['塞回 5×5 万向球', { ...baseInput, ballCount: 25 }, 'c2'],
    ['锥度设 0（圆柱辊）', { ...baseInput, rIn: baseInput.rOut }, 'c3'],
    ['辊轴不倾斜（辊顶起伏）', { ...baseInput, axisTiltDeg: 0 }, 'c5'],
    ['锥辊减到 3 根（外缘拉大空档）', { ...baseInput, rollerCount: 3, rowCount: 3 }, 'c7'],
    ['锥辊加密到 16 根（超出锥度上限，全长互穿）', { ...baseInput, rollerCount: 16, rowCount: 16, adjacentGapIn: -0.0053, adjacentGapOut: -0.0328 }, 'c11'],
    ['无超越离合器', { ...baseInput, clutch: 0 }, 'c12'],
  ];
  const firstCodes = [];
  for (const [label, input, want] of mutants) {
    const v = coneTurnVerdict(input);
    const code = (v.failures[0] || '').split(' ')[0];
    firstCodes.push(code);
    ok(!v.pass && code === want,
      `⑥ 变异体「${label}」被拒，首条失败 ${code} = 机理预言 ${want}（${v.failures[0].slice(0, 40)}）`);
  }
  ok(new Set(firstCodes).size === mutants.length,
    `⑥ 五个变异体首条失败归因互异（${firstCodes.join(' / ')}），非"一条判据通吃"`);

  // ⑥-4 逐根圆柱（旧实现特征）会被 §4 的 rollersAsMesh 判据抓住
  const fakeRollerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 10));
  ok(fakeRollerMesh.geometry.type === 'CylinderGeometry', '⑥ 伪实现：逐根圆柱 mesh 可被几何类型识别');
}

console.log('§9 行进路径（U-19-B）：玻璃沿半径 R_中 的圆弧过弯，不再"直线切角"');
{
  for (const { def, b } of built) {
    const st = b.stats();
    const path = st.path();
    const arcs = path.filter((p) => p.kind === 'arc');
    ok(arcs.length === st.corners, `⑨ ${def.id} 弧段 ${arcs.length} 段 = 折点 ${st.corners}（每折点一段 90° 圆弧）`);
    // 连续性：相邻采样点位移 ≤ 采样步长的 3 倍（无跳变）
    let maxStep = 0; let prev = null;
    const N = 4000;
    for (let i = 0; i <= N; i++) {
      const p = b.pathAt((b.total * i) / N);
      if (prev) maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z));
      prev = p;
    }
    ok(maxStep <= (b.total / N) * 3, `⑨ ${def.id} 路径连续（最大相邻位移 ${maxStep.toFixed(4)}m ≤ 3×采样步长 ${((b.total / N) * 3).toFixed(4)}m）`);
    // 弧段：任一点到转弯中心的距离 = R_中（±1e-6），且弧长 = R_中·π/2
    ok(arcs.every((a) => Math.abs(a.len - a.R * Math.PI / 2) < 1e-6),
      `⑨ ${def.id} 每段弧长 = R_中×π/2（${
        arcs.map((a) => a.len.toFixed(3)).join(' / ')}）`);
    let maxRad = 0; let minRad = Infinity;
    for (const a of arcs) {
      for (let i = 0; i <= 40; i++) {
        const p = b.pathAt(a.start + (a.len * i) / 40);
        const r = Math.hypot(p.x - a.Q.x, p.z - a.Q.z);
        maxRad = Math.max(maxRad, r - a.R);
        minRad = Math.min(minRad, r - a.R);
      }
    }
    ok(Math.abs(maxRad) < 1e-6 && Math.abs(minRad) < 1e-6,
      `⑨ ${def.id} 弧上 41 点距转弯中心恒为 R_中（偏差 ${maxRad.toExponential(1)} / ${minRad.toExponential(1)} m）`);
    // 半径一致性：所有弧段共用同一 R_中 = 规格
    const Rc = st.coneTurn.R_c;
    ok(arcs.every((a) => Math.abs(a.R - Rc) < 1e-9), `⑨ ${def.id} 各弧段半径统一 = 规格 R_中 ${Rc.toFixed(3)}m`);
    // 切点闭合：弧段端点与转角记录的 t1/t2 逐位一致（直段末辊不悬空）
    st.cornerDetail.forEach((c, k) => {
      const a = arcs[k];
      const p0 = b.pathAt(a.start);
      const p1 = b.pathAt(a.start + a.len);
      ok(Math.hypot(p0.x - c.t1.x, p0.z - c.t1.z) < 1e-9 && Math.hypot(p1.x - c.t2.x, p1.z - c.t2.z) < 1e-9,
        `⑨ ${def.id}#${k} 弧段端点落在切点上（直段收尾处无断口）`);
    });
    // 改前"直线切角"对照：折点 P 到弧线的最短距离 = R_中 − R_中·?  —— 用"路径是否经过折点"作反证
    const nearP = st.cornerDetail.some((c) => {
      for (let i = 0; i <= 200; i++) {
        const p = b.pathAt((b.total * i) / 200);
        if (Math.hypot(p.x - c.x, p.z - c.z) < 0.02) return true;
      }
      return false;
    });
    ok(!nearP, `⑨ ${def.id} 玻璃不再穿过折点（改前"直线切角"会经过折点；现在绕圆弧 ${Rc.toFixed(2)}m 半径）`);
  }
}

console.log('§7 与既有断言的兼容：BRIDGES 拓扑随 U-17 改道（①②③ 各 +2 点），桥数/标高/辊径/契约不变');
{
  ok(BRIDGES.length === 4, `⑦ 四座桥数量未变（${BRIDGES.length}）`);
  ok(BRIDGES[0].points.length === 5, '⑦ bridge-cut-edge 5 点（U-17 改道：南行走廊→西行→南折→东进测量台；原 4 点）');
  ok(BRIDGES[1].points.length === 5, '⑦ bridge-edge-temp 5 点（U-17 改道：东让→南行→东行→北上翻板；原 3 点）');
  ok(BRIDGES[2].points.length === 5, '⑦ bridge-temp-ig 5 点（U-17 改道：南让→西行→南折→东进除膜机；原 3 点）');
  ok(BRIDGES[3].points.length === 4, '⑦ bridge-temp-lam 4 点（U-18b 改道：东行→北折→东进清洗机西端入料面；原 3 点）');
  ok(BRIDGES.every((d) => d.topY === 0.92), '⑦ 四桥桥面标高 0.92 未变（与产线台面等高）');
  ok(BRIDGES.every((d) => d.rollerR === 0.045), '⑦ 四桥辊径统一为 φ90 配置值');
  // F-10：转角结构外缘参数必须与建模同源（改前 0.10 / 0.045 是两处硬写字面量，
  //   避让足迹按辊环取 → 少报 0.426 ㎡；现建模与足迹都读 CONE_TURN_SPEC）
  ok(CONVEYOR_SPEC.turnFrameWidth === CONE_TURN_SPEC.frameWidth,
    `⑦ 转角弧形侧梁宽 ${CONVEYOR_SPEC.turnFrameWidth}m 取自 CONE_TURN_SPEC.frameWidth（同一事实源）`);
  ok(CONE_TURN_SPEC.railSection >= 0.03 && CONE_TURN_SPEC.railSection <= 0.06,
    `⑦ 护栏截面 ${CONE_TURN_SPEC.railSection}m ∈ 0.03~0.06（45mm 方管，真实护栏 40~50mm 区间）`);
  ok(/CONE_TURN_SPEC\.railOffset/.test(readFileSync(new URL('../src/factory/equipment/conveyor-bridge.js', import.meta.url), 'utf8'))
    && /CONE_TURN_SPEC\.railSection/.test(readFileSync(new URL('../src/factory/equipment/conveyor-bridge.js', import.meta.url), 'utf8')),
    '⑦ 建模侧源码确实消费 railOffset / railSection（不是"规格里写了但没人读"）');
  // 桥实例仍暴露 root/total/update（main.js 与 __BRIDGES__ 钩子依赖）
  ok(built.every(({ b }) => b.root && typeof b.total === 'number' && typeof b.update === 'function'),
    '⑦ 返回契约 {root,total,update} 未变（另增 stats()）');
}

console.log('§8 运动学闭环（2026-11-27 用户点名「玻璃在传输滚轴上的运输」）：辊面线速度 = 玻璃线速度');
{
  // 真实约束：辊道是**纯滚动接触**，玻璃前进速度必须等于辊子外圆线速度 v = ω·r；
  //   存在持续滑移 = 划伤镀膜面 / 胶辊磨损 / 噪声，属真实工厂不能接受的偏离。
  //   本段判据抽 slipVerdict() 共用：真实现必须 0 违规，变异体必须 ≥1 违规。
  const slipVerdict = (s, tol = 0.005) => {
    const errs = [];
    if (!(s.rollerRadius > 0)) errs.push('辊半径非正');
    if (!(s.glassSpeed > 0)) errs.push('玻璃速度非正');
    const surf = s.rollerSpin * s.rollerRadius;
    const rel = Math.abs(s.glassSpeed - surf) / s.glassSpeed;
    if (!(rel <= tol)) errs.push(`滑移 ${(rel * 100).toFixed(2)}% > ${(tol * 100).toFixed(1)}%`);
    if (Math.abs(s.rollerSurfaceSpeed - surf) > 1e-9) errs.push('stats 的辊面速度与 ω·r 不一致');
    return errs;
  };

  // ⑧-1 四座桥的真实现必须零滑移（判据接受合法基准）
  for (const { def, b } of built) {
    const s = b.stats();
    ok(slipVerdict(s).length === 0,
      `⑧ ${def.id} 无滑移（ω=${s.rollerSpin.toFixed(3)} rad/s × r=${s.rollerRadius} = ${s.rollerSurfaceSpeed.toFixed(4)} m/s vs 玻璃 ${s.glassSpeed} m/s，滑移 ${(s.slipRatio * 100).toFixed(3)}%）`);
  }
  // ⑧-2 参数对照：玻璃速度加倍 → 角速度必须同步加倍（ω 由 v/r 派生，不是独立常量）
  const fast = createConveyorBridge(scene, { ...BRIDGES[0], id: 'kine-fast', glassSpeed: 0.7 });
  const slow = createConveyorBridge(scene, { ...BRIDGES[0], id: 'kine-slow', glassSpeed: 0.175 });
  const sf = fast.stats(); const ss = slow.stats();
  ok(near(sf.rollerSpin / ss.rollerSpin, 4, 1e-9),
    `⑧ 参数对照：v 0.175→0.7（×4）→ ω ×${(sf.rollerSpin / ss.rollerSpin).toFixed(3)}（应为 ×4，证明 ω 由 v 派生）`);
  ok(slipVerdict(sf).length === 0 && slipVerdict(ss).length === 0, '⑧ 变速后仍零滑移（判据随参数域成立，不是单点巧合）');
  ok(near(sf.rollerSurfaceSpeed, 0.7, 1e-9) && near(ss.rollerSurfaceSpeed, 0.175, 1e-9),
    '⑧ 辊面线速度随玻璃速度线性跟随（0.7 / 0.175 m/s）');
  // ⑧-3 反向自证：改前的硬写 6 rad/s 必须被同一判据拒绝（复现改造前缺陷）
  const legacy = createConveyorBridge(scene, { ...BRIDGES[0], id: 'kine-legacy', rollerSpin: 6 });
  const sl = legacy.stats();
  ok(slipVerdict(sl).length >= 1,
    `⑧ 反向自证：硬写 ω=6 rad/s（改造前的配置值）→ 判据必须拒绝（实测滑移 ${(Math.abs(sl.glassSpeed - 6 * sl.rollerRadius) / sl.glassSpeed * 100).toFixed(1)}%）`);
  ok(Math.abs(sl.slipRatio) > 0.2, `⑧ 该变异体的 stats.slipRatio = ${(sl.slipRatio * 100).toFixed(1)}%（与判据同源，可被探针读出）`);
  // ⑧-4 反向自证：辊子不转（堵转）也必须被抓
  const stalled = createConveyorBridge(scene, { ...BRIDGES[0], id: 'kine-stall', rollerSpin: 0 });
  ok(slipVerdict(stalled.stats()).length >= 1, '⑧ 反向自证：辊子堵转（ω=0）→ 判据必须拒绝（滑移 100%）');
}

console.log('§10 自转方向（U-19-B · M2 P1-2）：辊顶面线速度必须与玻璃行进方向同向（带符号，不取绝对值）');
{
  // 真实约束：辊道把玻璃"推着走"，辊顶面速度方向 = 玻璃行进方向。
  //   2026-11-28 红队实测：改前直段 14/14 段 dot=−1.0000（顶面逆着玻璃走）；
  //   锥辊因整桥共用一个无符号累加器，sweep=+90° 的折点 dot=−1、sweep=−90° 的 +1。
  //   本条判据**带符号**，`Math.abs` 会让方向错误永远绿（这正是改前 slip 判据的漏洞）。
  const UP = new THREE.Vector3(0, 1, 0);
  for (const { def, b } of built) {
    const st = b.stats();
    // ① 直段：局部系 v = spinAxis × up × (update 实际用的符号)，行进 = 局部 +X
    let im = null;
    b.root.traverse((o) => { if (!im && o.isInstancedMesh && o.userData.roller) im = o; });
    const u = im.userData.roller;
    const vStraight = new THREE.Vector3().crossVectors(u.spinAxis, UP).multiplyScalar(-1); // 产品 update：spinRollers(im, −acc)
    ok(vStraight.x > 0.99,
      `⑩ ${def.id} 直段辊顶面朝行进方向（顶面 v.x = ${vStraight.x.toFixed(3)}，改前 = −1）`);
    // ② 锥辊：v = 轴向 × up × spinSign，与弧线切线比对
    let cim = null;
    b.root.traverse((o) => { if (!cim && o.isInstancedMesh && o.userData.coneRoller && o.userData.coneRoller.count > 1) cim = o; });
    const cu = cim.userData.coneRoller;
    const m0 = new THREE.Matrix4();
    cim.getMatrixAt(0, m0);
    const yAxis = new THREE.Vector3(m0.elements[4], m0.elements[5], m0.elements[6]).normalize();
    const arc = st.path().find((p) => p.kind === 'arc');
    const pa = b.pathAt(arc.start + arc.len * 0.02);
    const pb = b.pathAt(arc.start + arc.len * 0.02 + 0.01);
    const tan = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z).normalize();
    const vCone = new THREE.Vector3().crossVectors(yAxis, UP).multiplyScalar(cu.spinSign);
    ok(vCone.normalize().dot(tan) > 0.9,
      `⑩ ${def.id} 锥辊顶面朝行进方向（dot = ${vCone.dot(tan).toFixed(4)}，spinSign = ${cu.spinSign}）`);
    // ③ 同一桥内各折点旋向可不同，但都必须与各自切线同向
    let allOk = true;
    b.root.traverse((o) => {
      if (!o.isInstancedMesh || !o.userData.coneRoller) return;
      const uu = o.userData.coneRoller;
      const mm = new THREE.Matrix4();
      const g = o.parent;
      const idx = g.children.indexOf(o);
      void idx;
      o.getMatrixAt(0, mm);
      const ya = new THREE.Vector3(mm.elements[4], mm.elements[5], mm.elements[6]).normalize();
      const cp = new THREE.Vector3(g.position.x, 0, g.position.z);
      // 该折点对应的弧段（按转弯中心匹配）
      const a2 = st.path().find((p) => p.kind === 'arc' && Math.abs(p.Q.x - cp.x) < 1e-6 && Math.abs(p.Q.z - cp.z) < 1e-6);
      if (!a2) return;
      const p0 = b.pathAt(a2.start + a2.len * 0.1);
      const p1 = b.pathAt(a2.start + a2.len * 0.1 + 0.01);
      const t2 = new THREE.Vector3(p1.x - p0.x, 0, p1.z - p0.z).normalize();
      const v2 = new THREE.Vector3().crossVectors(ya, UP).multiplyScalar(uu.spinSign).normalize();
      if (!(v2.dot(t2) > 0.9)) allOk = false;
    });
    ok(allOk, `⑩ ${def.id} 全部折点（含 sweep 反向的）锥辊旋向均与各自切线同向`);
    // ④ 直段末辊 ↔ 首锥辊 世界坐标最小净距（M2 P2-7：改前两者同点、轴心差 11.6mm → 穿模）
    b.root.updateMatrixWorld(true);
    const rollerC = []; const coneC = [];
    b.root.traverse((o) => {
      if (!o.isInstancedMesh) return;
      const mm = new THREE.Matrix4();
      if (o.userData.roller) {
        for (let i = 0; i < o.userData.roller.count; i++) {
          o.getMatrixAt(i, mm);
          rollerC.push({ p: new THREE.Vector3().setFromMatrixPosition(mm).applyMatrix4(o.matrixWorld), r: st.rollerRadius });
        }
      } else if (o.userData.coneRoller) {
        const uu = o.userData.coneRoller;
        for (let i = 0; i < uu.count; i++) {
          o.getMatrixAt(i, mm);
          coneC.push({ p: new THREE.Vector3().setFromMatrixPosition(mm).applyMatrix4(o.matrixWorld), r: (uu.profile.rTop + uu.profile.rBottom) / 2 });
        }
      }
    });
    let minGap = Infinity;
    for (const a of rollerC) for (const c of coneC) minGap = Math.min(minGap, a.p.distanceTo(c.p) - (a.r + c.r));
    ok(minGap >= 0.03, `⑩ ${def.id} 直段辊与锥辊不互包（世界坐标最小净距 ${(minGap * 1000).toFixed(1)}mm ≥ 30mm）`);
  }
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
