// 过桥输送辊道(T-107 · 真实性提升 P0 物流骨架)
// ---------------------------------------------------------------------------
// 2026-11-25 用户点名重做「转角接续 + 辊道构造」（U-16）：
//   缺陷① 折点处只有一块 45° 斜置的板，两段辊道各自收尾 —— 玻璃到折点"断头"，
//          护栏也在折点断开，视觉上是两截互不相干的辊道；
//   缺陷② 辊子是 φ120 光滑圆柱，无轴承座、无传动侧链条护罩、侧梁是单根方管，
//          不符合玻璃深加工辊道的真实构造（包胶辊 + UCP 带座轴承 + 链传动护罩 +
//          C 型槽钢侧梁）。
//
// 真实设备依据（玻璃深加工输送辊道通用构造，见 docs/modeling-provenance.md MP-23）：
//   · 辊筒：φ50 / φ60 / φ76 / φ89 包胶辊（防划伤），辊面略高于机架；辊距 250~350mm，
//     按最小片长保证至少 3 根托举；
//   · 机架：两侧 C 型槽钢侧梁，辊轴两端由 UCP 带座轴承用螺栓固定于侧梁；
//   · 传动：单侧链传动（链轮 + 链条 + 钢板折弯护罩），段端减速电机；
//   · 90° 转向（**2026-11-28 U-19-B 订正**）：原写"短距转向取万向球转接台"**是错的** ——
//     万向球台是仓储/物流线做法，玻璃冷端 90° 转弯用的是**锥形辊扇形辊道**：细端朝转弯
//     中心、粗端朝外，同一角速度下内外缘线速度按半径比分配，玻璃整幅宽度纯滚动、无滑移；
//     标准锥度 3.6°（专利 CN203393022U / 格瓦传动「锥形滚筒」），折点辊装超越离合器。
//     见 `docs/2026-11-27-0810-流转与仓储真实性审计.md` §2.1/§2.3（B2/B3 偏离）。
//     几何与判据同源：`src/sim/turn-cone-roller.js`（零 THREE / 零 DOM）。
//   · 安全：转向段两侧黄黑警示，桥两侧黄护栏在转角处必须连续（不得断开）。
//
// 结构（每座桥）：
//   折线段 → 每段一个 group（位置=段中点、rotation.y=段向）：
//     侧梁×2（C 型槽钢剖面） / 辊 InstancedMesh（复用 roller-helper，含纵向凸筋）/
//     轴承座 InstancedMesh（每辊两端 UCP）/ 链条护罩 / 减速电机 / 黄护栏×2
//   折点 → **锥形辊扇形辊道**：N 根锥辊（InstancedMesh，锥顶落在转弯中心、辊轴下倾 3.6°）
//     + 两端 UCP 轴承座（InstancedMesh）+ 内/外弧形侧梁（合并 1 mesh）+ 黄黑警示弧条
//     + 超越离合器 + 护栏拐角连接。直段辊道在切点处退让，玻璃沿弧线过弯。
//
// 性能：辊子全部走 InstancedMesh（原为逐根 Mesh，约 85 根/桥 × 4 桥）；轴承座、万向球
//   同样合并。静态细节件在段内按材质合并，避免 draw call 回涨。
// ---------- 溯源与语义澄清（原文保留，勿删：守卫按片段校验）----------
// 真实性(【真实度 A】):R1 恒玻嘉昱"切割→磨边→清洗→钢化"连线、R3 赋腾"切割完
//      直接传送磨边"、R10 银锐磨钢连线汇流输送 —— 过桥是连线工厂必备物理形态。
// 官方依据(MP-21,U-13 溯源 §3.3 P2,台账 docs/modeling-provenance.md):本厂布局依据
//      **docs/reality-upgrade-plan.md §1.2「真实工厂布局核心规律」** —— "**切割-磨边-清洗
//      常连成一线**:真实工厂中切割台、掰片台、磨边机、清洗机往往**首尾相接或通过过桥
//      输送线连接**,玻璃平放连续流转";"产线以**长轴平行排列**,中间以**输送过桥和缓存架
//      连接**,物流主干道贯通各线,整体呈'一字型'或'L 型'展开,**而非放射状或孤立区块**";
//      同文件 §整改项 P0-1"在切割线末端(掰片台)→ 磨边线前端之间增加**过桥输送线**
//      (辊道/皮带桥),玻璃平放连续流转",并指出"仅 AGV 主干道、缺少连接产线的输送桥/
//      过桥"是主要不真实项 —— 本模块即为该依据的落地形态(结构自 T-107 起未改,MP-21
//      仅补溯源锚点)。
// —— U-12 批② 子项④ 语义澄清(与 transfer-conveyor 转运辊道层的并存关系) ——
// 本模块 4 座过桥(含 BRIDGES[2] 钢化→中空、BRIDGES[3] 钢化→夹胶)为 T-107 时代的
// **装饰性演示层**:自带循环玻璃片(节奏与状态机无关),拓扑走 factory-layout 的
// BRIDGES 点列(起点 z=29.3 / 桥④ U-18b 起 z=29.73);而 src/fx/transfer-conveyor.js 转运辊道层(T-151)是
// **承载真实状态机玻璃的物理层**:沿 world-model.transferPaths(起点 z=28.8 = 
// temperExit)派生,链上玻璃 = 真实 GlassPiece。两者并存分工:装饰桥填满产线间隙的
// "活物流"观感(演示镜头),转运辊道承载真片(物理审计 R3/R4)。避免观众误解
// "两条平行辊道",BRIDGES[2]/[3] 的 points 首段与 transferPaths 前段平行错开
// 0.5m / 0.93m(29.3、29.73 vs 28.8;桥④ 取 0.93 是让桥面北沿 28.80 贴住下片台端面),
// 拍摄时转运辊道真片与装饰桥假片肉眼可分。

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glassMaterial } from '../materials.js';
import { createRollerInstanced, spinRollers } from './roller-helper.js';
import {
  CONE_TURN_SPEC,
  coneTurnGeometry,
  coneTurnRowCount,
  coneRadiusAt,
  coneAxisY,
  coneTurnVerdict,
  turnCenter,
} from '../../sim/turn-cone-roller.js';

// ---------- 真实构造参数（唯一事实源，guard 按此逐项对照） ----------
export const CONVEYOR_SPEC = Object.freeze({
  rollerDiameter: 0.09,      // 辊径 φ90（包胶辊 φ60~φ89 常用区间上限，兼顾可见性）
  rollerPitch: 0.33,         // 辊距 330mm（250~350 标准区间内，小片至少 3 根托举）
  sideBeamHeight: 0.14,      // 侧梁高（C 型槽钢 140）
  sideBeamThickness: 0.05,   // 侧梁腹板厚
  flangeThickness: 0.012,    // 槽钢翼缘厚
  bearingSize: [0.075, 0.055, 0.045], // UCP 带座轴承外形（长×高×宽）
  guardStripH: 0.035,        // 链条护罩板厚/高
  // ---- 转角：锥形辊扇形辊道（U-19-B，规格本体在 src/sim/turn-cone-roller.js） ----
  turnTaperDeg: CONE_TURN_SPEC.taperDeg,       // 锥度 3.6°
  turnWidth: CONE_TURN_SPEC.turnWidth,         // 转弯段径向宽 = 桥宽 1.6
  turnInnerRadius: CONE_TURN_SPEC.innerRadius, // 内半径 0.30（锥顶所在环带内侧）
  turnGlassWidth: CONE_TURN_SPEC.glassWidth,   // 桥上玻璃宽 1.10（口径见注释）
  turnGlassClearance: CONE_TURN_SPEC.glassClearance,
  turnArcPitch: CONE_TURN_SPEC.arcPitch,       // 中径辊距 0.32
  coneMarkRelief: 0.003,     // 辊面涂装色带相对母线的径向凸出（改前是方盒，实际凸出 10.3mm）
  fanBuffer: 0.16,           // 直段实体在切点后再退 0.16m（防末辊与首锥辊之间露出断口；玻璃路径仍走切点）
  turnClutch: true,                            // 折点辊超越离合器
  turnFrameHeight: 0.16,     // 转角弧形侧梁高（C 型槽钢等高）
  turnFrameWidth: CONE_TURN_SPEC.frameWidth, // 转角弧形侧梁宽（径向，取自 CONE_TURN_SPEC）
  clutchRadius: 0.052,       // 超越离合器外壳半径
  clutchLen: 0.09,           // 超越离合器外壳长
});

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _coneM = new THREE.Matrix4();   // 锥辊逐实例矩阵复用的临时对象（避免每帧分配）
const _coneSpin = new THREE.Matrix4(); // 锥辊自转矩阵（每折点旋向不同，逐折点重算）

// C 型槽钢剖面（腹板 + 上下翼缘），合并为单一几何 → 每侧梁 1 个 mesh
function channelGeometry(len, h, tThick, flange) {
  const web = new THREE.BoxGeometry(len, h, tThick);
  const top = new THREE.BoxGeometry(len, flange, tThick + 0.05);
  top.translate(0, h / 2 - flange / 2, 0.012);
  const bot = new THREE.BoxGeometry(len, flange, tThick + 0.05);
  bot.translate(0, -h / 2 + flange / 2, 0.012);
  const merged = mergeGeometries([web, top, bot]);
  web.dispose(); top.dispose(); bot.dispose();
  return merged;
}

// 单段静态细节（侧梁 / 护罩 / 电机）：同材质合并成 1 个 mesh，控制 draw call
function buildSegmentFrame(len, width, topY) {
  const S = CONVEYOR_SPEC;
  const sideZ = width / 2 + 0.055; // 侧梁中心相对段中心线的偏移
  const geoms = [];
  for (const s of [-1, 1]) {
    const g = channelGeometry(len, S.sideBeamHeight, S.sideBeamThickness, S.flangeThickness);
    g.translate(0, topY - S.sideBeamHeight / 2 - 0.012, sideZ * s);
    geoms.push(g);
  }
  // 底部横撑（每 ~1.6m 一道，模拟辊道支腿横梁）
  const braces = Math.max(1, Math.round(len / 1.6));
  for (let i = 0; i <= braces; i++) {
    const x = -len / 2 + (len / braces) * i;
    const g = new THREE.BoxGeometry(0.08, 0.06, width + 0.22);
    g.translate(x, topY - S.sideBeamHeight - 0.02, 0);
    geoms.push(g);
  }
  const merged = mergeGeometries(geoms);
  geoms.forEach((g) => g.dispose());
  return merged;
}

export function createConveyorBridge(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'conveyor-bridge';

  const topY = cfg.topY ?? 0.92;              // 辊顶面高度（与产线台面等高）
  const width = cfg.width ?? 1.6;             // 桥宽（垂直行进方向）
  const rollerR = cfg.rollerR ?? CONVEYOR_SPEC.rollerDiameter / 2;
  const pitch = cfg.rollerPitch ?? CONVEYOR_SPEC.rollerPitch;
  const sideOff = width / 2 + 0.10;           // 护栏外侧偏移

  const mat = {
    frame: new THREE.MeshStandardMaterial({ color: cfg.frameColor ?? 0x4a5560, metalness: 0.55, roughness: 0.5 }),
    roller: new THREE.MeshStandardMaterial({ color: cfg.rollerColor ?? 0x9aa6b2, metalness: 0.7, roughness: 0.4 }),
    guard: new THREE.MeshStandardMaterial({ color: cfg.guardColor ?? 0xc8a03c, metalness: 0.3, roughness: 0.6 }),
    // 2026-11-25：包胶辊端面与轴承座偏暗（铸铁/橡胶），链条护罩深灰钢板
    dark: new THREE.MeshStandardMaterial({ color: 0x2f3740, metalness: 0.45, roughness: 0.65 }),
    shield: new THREE.MeshStandardMaterial({ color: 0x3d454f, metalness: 0.5, roughness: 0.55 }),
    warn: new THREE.MeshStandardMaterial({ color: 0xd8a01e, metalness: 0.2, roughness: 0.7 }),
  };

  // 折线分段（累计弧长）
  const pts = cfg.points.map((p) => new THREE.Vector2(p.x, p.z));
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    segs.push({ a, b, len, dir, start: 0, end: len });
  }
  const angOf = (seg) => Math.atan2(-seg.dir.y, seg.dir.x);

  // ---------- 转角预计算：锥形辊扇形辊道（U-19-B） ----------
  // 真实 90° 转弯 = 锥形辊扇形辊道：**切点**处直段收尾、扇形接驳，玻璃沿半径 R_中 的
  //   圆弧过弯。改前是"直线切角 + 原地旋转"，玻璃会越过辊道边缘 0.2~0.3m（俯视可见）。
  const turnGeom = coneTurnGeometry({
    taperDeg: cfg.turnTaperDeg ?? CONVEYOR_SPEC.turnTaperDeg,
    innerRadius: cfg.turnInnerRadius ?? CONVEYOR_SPEC.turnInnerRadius,
    turnWidth: Math.min(cfg.turnWidth ?? CONVEYOR_SPEC.turnWidth, width), // 转弯段不比桥宽宽
  });
  const turns = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const P = pts[i];
    const u = segs[i - 1].dir, v = segs[i].dir;
    const t = turnCenter({ x: P.x, z: P.y }, { x: u.x, z: u.y }, { x: v.x, z: v.y }, turnGeom.R_c);
    turns.push(t ? { i, P, t } : null);
  }

  // ---------- 行进路径：直段（切点之间）+ 转角圆弧 ----------
  // 单一事实源 = 同一个 path 数组，玻璃位置/朝向与"路径是否落在扇形环带内"的判据共用。
  const path = [];
  let total = 0;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    // 切点退让：几何路径到切点为止（弧段从切点起步，路径必须连续、不得留缝）
    const trimA = i === 0 || !turns[i - 1] ? 0 : turns[i - 1].t.trimNext;
    const trimB = i === segs.length - 1 || !turns[i] ? 0 : turns[i].t.trimPrev;
    seg.trimA = trimA;
    seg.trimB = trimB;
    seg.usable = Math.max(0, seg.len - trimA - trimB);
    const ax = seg.a.x + seg.dir.x * seg.trimA;
    const az = seg.a.y + seg.dir.y * seg.trimA;
    const bx = seg.b.x - seg.dir.x * seg.trimB;
    const bz = seg.b.y - seg.dir.y * seg.trimB;
    seg.cx = (ax + bx) / 2; seg.cz = (az + bz) / 2;
    // **扇形缓冲区**（只作用于实体，不动路径）：直段末辊若正好落在切点，会与第一根锥辊同点相撞
    //   （锥辊在切点处半径 0.057、直段辊 0.045，轴心仅差 11.6mm → 2026-11-28 M2 P2-7 实测穿模）。
    //   故实体在切点之后再退 FAN_BUFFER，末辊与首锥辊留出 ≥0.12m 净距；玻璃路径仍走切点。
    const FAN_BUFFER = CONVEYOR_SPEC.fanBuffer;
    seg.buildA = i === 0 ? 0 : trimA + FAN_BUFFER;
    seg.buildB = i === segs.length - 1 ? 0 : trimB + FAN_BUFFER;
    seg.buildLen = Math.max(0, seg.len - seg.buildA - seg.buildB);
    seg.bcx = seg.a.x + seg.dir.x * (seg.buildA + seg.buildLen / 2);
    seg.bcz = seg.a.y + seg.dir.y * (seg.buildA + seg.buildLen / 2);
    path.push({ kind: 'line', x0: ax, z0: az, x1: bx, z1: bz, len: seg.usable, ang: angOf(seg), start: total });
    total += seg.usable;
    if (turns[i] && i < segs.length - 1) {
      const tt = turns[i].t;
      path.push({ kind: 'arc', Q: tt.Q, R: turnGeom.R_c, a0: tt.a0, sweep: tt.sweep, len: tt.arcLen, start: total });
      total += tt.arcLen;
    }
  }

  // 弧长 → 世界坐标 + 玻璃朝向（直段方向 / 圆弧切线）
  const pointAt = (s) => {
    const clampS = Math.max(0, Math.min(total, s));
    for (const it of path) {
      if (clampS <= it.start + it.len + 1e-9) {
        const t = it.len > 0 ? Math.min(1, Math.max(0, (clampS - it.start) / it.len)) : 0;
        if (it.kind === 'line') {
          return { x: it.x0 + (it.x1 - it.x0) * t, z: it.z0 + (it.z1 - it.z0) * t, ang: it.ang };
        }
        const phi = it.a0 + it.sweep * t;
        const sgn = it.sweep >= 0 ? 1 : -1;
        const tx = -Math.sin(phi) * sgn, tz = Math.cos(phi) * sgn; // 切线方向（沿 sweep 前进）
        return {
          x: it.Q.x + it.R * Math.cos(phi),
          z: it.Q.z + it.R * Math.sin(phi),
          ang: Math.atan2(-tz, tx),
        };
      }
    }
    const last = path[path.length - 1];
    if (!last) return { x: 0, z: 0, ang: 0 };
    if (last.kind === 'line') return { x: last.x1, z: last.z1, ang: last.ang };
    const phi = last.a0 + last.sweep;
    const sgn = last.sweep >= 0 ? 1 : -1;
    return {
      x: last.Q.x + last.R * Math.cos(phi),
      z: last.Q.z + last.R * Math.sin(phi),
      ang: Math.atan2(-Math.cos(phi) * sgn, -Math.sin(phi) * sgn),
    };
  };

  const rollerIMs = []; // InstancedMesh 列表（update 时 spinRollers）
  // 2026-11-27 运动学闭环（用户 08:09 点名「玻璃在传输滚轴上的运输」仍偏离实际）：
  //   真实辊道是**纯滚动接触** —— 玻璃线速度 = 辊子母线（外圆）线速度 v = ω·r，两者之间
  //   不允许持续相对滑移（滑移 = 划伤镀膜面 + 胶辊磨损 + 噪声，是辊道设计的基本约束）。
  //   改前：`rollerSpin` 在 config 里**硬写 6 rad/s**，而 glassSpeed = 0.35 m/s、r = 0.045 m
  //   → 辊面线速度只有 **0.27 m/s**，玻璃以 0.35 m/s 前进 → **滑移 23%**（观感即"玻璃在打滑"）。
  //   改后：缺省由 v/r **反解** ω（单一事实源 = 玻璃线速度）；`cfg.rollerSpin` 仅在需要
  //   故意表现"堵转/打滑"时才显式给出（守卫以 slipRatio 判据抓这种偏离）。
  const glassSpeed = cfg.glassSpeed ?? 0.35;                   // 玻璃前进线速度（m/s ≈ 21 m/min）
  const spinPerSec = cfg.rollerSpin ?? (glassSpeed / rollerR); // ω = v / r（无滑移）
  const rollerSurfaceSpeed = spinPerSec * rollerR;             // 辊面线速度（m/s）
  const slipRatio = glassSpeed > 0 ? (glassSpeed - rollerSurfaceSpeed) / glassSpeed : 0;
  let rollerCount = 0;
  let bearingCount = 0;
  let spinAcc = 0;      // 直段辊自转累计角（闭包持有，避免依赖 this）
  let coneSpinAcc = 0;  // 转角锥辊自转累计角（ω_辊 与直段不同：ω = v/(R_c·k)）

  // ---------- 直段 ----------
  let segBuilt = 0;    // 实际建出直段结构的段数（整段被转弯扇形吃掉时不再建，见下）
  for (const seg of segs) {
    // U-19-B：直段在**切点**处收尾（退让给锥形辊扇形段），而不是一路铺到折点 ——
    //   否则直段的辊子/侧梁会插进扇形辊道里，玻璃过弯时两套机构互相打架。
    //   若整段都被转弯吃掉（usable≈0，如 1.1m 的末端接驳段），该段不再建结构。
    if (seg.buildLen < 0.05) continue;
    segBuilt += 1;
    const len = seg.buildLen;
    const ry = Math.atan2(-seg.dir.y, seg.dir.x);
    const g = new THREE.Group();
    g.position.set(seg.bcx, 0, seg.bcz);
    g.rotation.y = ry;
    root.add(g);

    // 侧梁 + 横撑（1 个合并 mesh）
    const frame = new THREE.Mesh(buildSegmentFrame(len, width, topY), mat.frame);
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);

    // 辊道：长度即切点间的可用长度（两端已退让给转角扇形段）
    const usable = len;
    // 用 ceil 保证「实际辊距 = usable/(n-1) ≤ 设计辊距」——round 会让实际值偶尔大于设计值(暗缝)
    const n = Math.max(2, Math.ceil(usable / pitch) + 1);
    const im = createRollerInstanced({
      r: rollerR, len: width, count: n,
      gap: n > 1 ? usable / (n - 1) : 0,
      start: -usable / 2, topY,
      axis: 'z',        // 辊轴沿段法向（横跨输送方向）
      along: 'x',       // 沿段排布
      mat: mat.roller, segments: 12, rib: true,
      name: `${cfg.id || 'bridge'}-辊道`,
    });
    if (im) {
      // InstancedMesh 整体不参与逐根 rotation;自转由 spinRollers 逐实例写矩阵
      im.userData.noInstance = true; // 防静态自动合批把 InstancedMesh 再次合掉
      g.add(im);
      rollerIMs.push(im);
      rollerCount += n;

      // 轴承座（每辊两端 UCP）：InstancedMesh，一次 draw
      const bs = CONVEYOR_SPEC.bearingSize;
      const bGeo = new THREE.BoxGeometry(bs[0], bs[1], bs[2]);
      const bIM = new THREE.InstancedMesh(bGeo, mat.dark, n * 2);
      bIM.name = `${cfg.id || 'bridge'}-轴承座`;
      const m4 = new THREE.Matrix4();
      const bearings = [];
      for (let i = 0; i < n; i++) {
        const x = -usable / 2 + (n > 1 ? (usable / (n - 1)) * i : 0);
        for (const s of [-1, 1]) {
          const z = (width / 2 + 0.02) * s;
          m4.makeTranslation(x, topY - rollerR - 0.02, z);
          bIM.setMatrixAt(bearings.length, m4);
          bearings.push([x, z]);
        }
      }
      bIM.instanceMatrix.needsUpdate = true;
      bIM.userData.noInstance = true;
      g.add(bIM);
      bearingCount += n * 2;
      bIM.userData.localBearings = bearings; // 供探针核对"每辊两端各一座"
    }

    // 传动侧：链条护罩（沿段全长）+ 段端减速电机（真实链传动的可见特征）
    const shieldZ = -(width / 2 + 0.115);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(len, CONVEYOR_SPEC.guardStripH, 0.035), mat.shield);
    // U-19-B2：命名后守卫按名字逐段计数（改前靠"细长条"包围盒特征推断，短段 <1m 会被漏数，
    //   而转角补杆恰好被误当成链罩 —— 那个计数是假绿）
    shield.name = `${cfg.id || 'bridge'}-链罩`;
    shield.position.set(0, topY - rollerR - 0.075, shieldZ);
    shield.castShadow = true;
    g.add(shield);

    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.18), mat.dark);
    motor.position.set(len / 2 - 0.16, topY - rollerR - 0.16, shieldZ - 0.02);
    motor.castShadow = true;
    g.add(motor);
    // 减速机轮廓（小圆柱，读作"摆线针轮减速机"）
    const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.10, 10), mat.dark);
    gearbox.name = `${cfg.id || 'bridge'}-减速机`;
    gearbox.rotation.z = Math.PI / 2;
    gearbox.position.set(len / 2 - 0.30, topY - rollerR - 0.16, shieldZ - 0.02);
    g.add(gearbox);

    // 黄护栏（两侧）：横杆 + 立柱合并为 1 个几何/侧 —— 真实护栏不是悬空横杆，
    //   但逐根立柱独立成 mesh 会让 4 桥 × 4 段 × 20 根暴增，故按材质合并。
    for (const s of [-1, 1]) {
      const parts = [];
      const railGeo = new THREE.BoxGeometry(len, 0.045, 0.045);
      railGeo.translate(0, topY + 0.30, sideOff * s);
      parts.push(railGeo);
      const posts = Math.max(2, Math.round(len / 1.5));
      for (let pi = 0; pi <= posts; pi++) {
        const px = -len / 2 + (len / posts) * pi;
        const pg = new THREE.BoxGeometry(0.035, 0.30, 0.035);
        pg.translate(px, topY + 0.15, sideOff * s);
        parts.push(pg);
      }
      const merged = mergeGeometries(parts);
      parts.forEach((x) => x.dispose());
      const guardMesh = new THREE.Mesh(merged, mat.guard);
      guardMesh.castShadow = true;
      g.add(guardMesh);
    }
  }

  // ---------- 折点：锥形辊扇形辊道（U-19-B） ----------
  // 真实构造（专利 CN203393022U / 格瓦传动「锥形滚筒」，见审计 §2.1）：
  //   · 锥辊沿径向排开，**细端朝转弯中心、粗端朝外**；锥度 3.6°；
  //   · 辊轴下倾 = 锥度 → 辊顶母线保持水平（玻璃平放，不随锥面起伏）；
  //   · 同角速度下内外缘线速度按半径比分配 → 玻璃整幅宽度纯滚动（内外缘都不打滑）；
  //   · 折点辊（进料侧第一根）装**超越离合器**，玻璃卡滞时胶辊不被反向拖动；
  //   · 两侧弧形侧梁 + UCP 带座轴承 + 黄黑警示弧条。
  // 全部几何由 src/sim/turn-cone-roller.js 推出（锥顶落在转弯中心：r = k·R）。
  const coin = turnGeom;                              // 转角几何事实源
  const alpha = coin.taperDeg * (Math.PI / 180);       // 锥度（弧度）= 辊轴下倾角
  const rowN = coneTurnRowCount(coin, { arcPitch: CONVEYOR_SPEC.turnArcPitch });
  // ω_辊 = ω_玻璃 / k（k = tan 锥度）——由"整幅宽度零滑移"反解，不是独立常量
  const omegaCone = glassSpeed / (coin.R_c * coin.k);
  // 一根锥辊几何（细端 rIn / 粗端 rOut + 辊面色标）—— 四桥所有折点共用同一套尺寸
  //   （锥度恒定 ⇒ 各折点的锥辊完全相同，才能走 1 个 InstancedMesh）
  const coneBody = new THREE.CylinderGeometry(coin.rIn, coin.rOut, coin.rollerLen, 14, 1, false);
  const coneProfile = {
    rTop: coneBody.parameters.radiusTop,
    rBottom: coneBody.parameters.radiusBottom,
    height: coneBody.parameters.height,
  };
  // 辊面涂装色带（U-19-B2 销账）：改前是 0.018m 厚的**方盒**贴在锥面上，盒厚的一半露在
  //   母线外 → 实测最厚处高出辊面 10.3mm（M2 R-18）；俯视看不出来，侧视是一道台阶。
  //   现改为与锥面**同锥度**的环带，径向只凸出 CONVEYOR_SPEC.coneMarkRelief = 3mm
  //   （真实辊面是"喷砂/涂装色带"，与辊面同形、不改变母线；§3b 直接量这个凸出量）。
  const coneGeoMerged = (() => {
    const rel = CONVEYOR_SPEC.coneMarkRelief;
    const t0 = 0.83, t1 = 0.89;                       // 沿辊长的相对位置（0 = 细端）
    const y0 = coin.rollerLen / 2 - t0 * coin.rollerLen;
    const y1 = coin.rollerLen / 2 - t1 * coin.rollerLen;
    const radAt = (t) => coin.rIn + t * (coin.rOut - coin.rIn);
    const band = new THREE.CylinderGeometry(radAt(t0) + rel, radAt(t1) + rel, Math.abs(y1 - y0), 14, 1, true);
    band.translate(0, (y0 + y1) / 2, 0);
    const m = mergeGeometries([coneBody, band]);
    band.dispose();
    coneBody.dispose();
    return m;
  })();
  const corners = [];
  const coneIMs = [];                                  // 逐帧自转的锥辊 InstancedMesh
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = segs[i - 1], next = segs[i];
    const tn = turns[i - 1];
    if (!tn) continue;                                 // 共线段无扇形段（本厂四桥均无）
    const tt = tn.t;
    const px = pts[i].x, pz = pts[i].y;

    const cg = new THREE.Group();                      // 以转弯中心为原点（锥顶即在此）
    cg.position.set(tt.Q.x, 0, tt.Q.z);
    root.add(cg);

    // ① 锥辊：1 根几何 → 1 个 InstancedMesh（rowN 根沿弧线排开）
    const coneIM = new THREE.InstancedMesh(coneGeoMerged, mat.roller, rowN);
    coneIM.name = `${cfg.id || 'bridge'}-转角锥辊`;
    coneIM.userData.noInstance = true;
    const baseM = [];
    const axisDirs = [];
    for (let r = 0; r < rowN; r++) {
      const phi = tt.a0 + tt.sweep * (rowN > 1 ? r / (rowN - 1) : 0);
      const cy = coneAxisY(coin, coin.R_c, topY);      // 辊心高度（辊顶 = topY）
      // 正交基：+Y = 辊轴指向**细端**（内上），+Z = 切向，+X = Y×Z
      //   辊轴下倾 α 后，辊顶母线正好保持水平（玻璃平放不随锥面起伏）。
      const yAxis = new THREE.Vector3(
        -Math.cos(alpha) * Math.cos(phi), Math.sin(alpha), -Math.cos(alpha) * Math.sin(phi)
      ).normalize();
      const zAxis = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi)).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const mOrient = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      mOrient.setPosition(coin.R_c * Math.cos(phi), cy, coin.R_c * Math.sin(phi));
      baseM.push(mOrient);
      coneIM.setMatrixAt(r, mOrient);
      axisDirs.push(yAxis.clone().negate());           // 由内指向外（轴向）
    }
    coneIM.instanceMatrix.needsUpdate = true;
    // 相邻锥辊净距（实测：相邻实例轴线距离 − 两端半径和）
    let gapIn = Infinity; let gapOut = Infinity;
    for (let r = 1; r < rowN; r++) {
      const p0in = new THREE.Vector3(0, coin.rollerLen / 2, 0).applyMatrix4(baseM[r - 1]);
      const p1in = new THREE.Vector3(0, coin.rollerLen / 2, 0).applyMatrix4(baseM[r]);
      const p0out = new THREE.Vector3(0, -coin.rollerLen / 2, 0).applyMatrix4(baseM[r - 1]);
      const p1out = new THREE.Vector3(0, -coin.rollerLen / 2, 0).applyMatrix4(baseM[r]);
      gapIn = Math.min(gapIn, p0in.distanceTo(p1in) - 2 * coin.rIn);
      gapOut = Math.min(gapOut, p0out.distanceTo(p1out) - 2 * coin.rOut);
    }
    if (!Number.isFinite(gapIn)) { gapIn = 0; gapOut = 0; }   // 单辊（不可能，minRollers≥8）
    // 旋向：锥辊顶面线速度必须与行进方向同向。几何上绕 +Y(细端朝内) 正转时顶面朝 −切向，
    //   故旋向 = −sign(sweep)；改前整桥共用一个累加器且未取符号 → 2026-11-28 M2 P1-2（方向反且折点间不一致）。
    const spinSign = tt.sweep >= 0 ? -1 : 1;
    coneIM.userData.coneRoller = { base: baseM, count: rowN, spin: 0, alpha, profile: coneProfile, spinSign };
    cg.add(coneIM);
    coneIMs.push(coneIM);
    rollerCount += rowN;

    // ② 每根锥辊两端 UCP 带座轴承（真实辊道没有悬臂辊）→ 1 个 InstancedMesh
    const bs = CONVEYOR_SPEC.bearingSize;
    const bGeo = new THREE.BoxGeometry(bs[0], bs[1], bs[2]);
    const bIM = new THREE.InstancedMesh(bGeo, mat.dark, rowN * 2);
    bIM.name = `${cfg.id || 'bridge'}-转角轴承座`;
    const bm = new THREE.Matrix4();
    let bi = 0;
    for (let r = 0; r < rowN; r++) {
      const phi = tt.a0 + tt.sweep * (rowN > 1 ? r / (rowN - 1) : 0);
      for (const [rad, dir] of [[coin.R_in, -1], [coin.R_out, 1]]) {
        bm.makeTranslation(
          rad * Math.cos(phi), coneAxisY(coin, rad, topY) - 0.02, rad * Math.sin(phi)
        );
        bIM.setMatrixAt(bi, bm);
        bi += 1;
      }
    }
    bIM.instanceMatrix.needsUpdate = true;
    bIM.userData.noInstance = true;
    cg.add(bIM);
    bearingCount += rowN * 2;

    // ③ 内/外弧形侧梁（每段短箱体沿弧线拼接 → 合并成 1 个 mesh，读作"弧形槽钢侧梁"）
    const beamParts = [];
    const ARC_SEG = 16;
    for (const rad of [coin.R_in, coin.R_out]) {
      const yTop = coneAxisY(coin, rad, topY) - 0.02;
      for (let j = 0; j < ARC_SEG; j++) {
        const ph = tt.a0 + tt.sweep * ((j + 0.5) / ARC_SEG);
        const chord = Math.abs(tt.sweep) * rad / ARC_SEG + 0.012;
        const bg = new THREE.BoxGeometry(chord, CONVEYOR_SPEC.turnFrameHeight, CONVEYOR_SPEC.turnFrameWidth);
        bg.rotateY(Math.atan2(-(Math.cos(ph) * Math.sign(tt.sweep)), -Math.sin(ph) * Math.sign(tt.sweep)));
        bg.translate(rad * Math.cos(ph), yTop - CONVEYOR_SPEC.turnFrameHeight / 2, rad * Math.sin(ph));
        beamParts.push(bg);
      }
    }
    const beam = new THREE.Mesh(mergeGeometries(beamParts), mat.frame);
    beamParts.forEach((x) => x.dispose());
    beam.name = `${cfg.id || 'bridge'}-转角弧形侧梁`;
    beam.castShadow = true;
    cg.add(beam);

    // ④ 黄黑警示弧条（沿外弧内侧、辊面以下，转向区醒目；不铺满盘面）
    const warnParts = [];
    const WR = coin.R_out - 0.05;
    for (let j = 0; j < ARC_SEG; j++) {
      const ph = tt.a0 + tt.sweep * ((j + 0.5) / ARC_SEG);
      const chord = Math.abs(tt.sweep) * WR / ARC_SEG + 0.01;
      const wg = new THREE.BoxGeometry(chord, 0.02, 0.05);
      wg.rotateY(Math.atan2(-(Math.cos(ph) * Math.sign(tt.sweep)), -Math.sin(ph) * Math.sign(tt.sweep)));
      wg.translate(WR * Math.cos(ph), coneAxisY(coin, WR, topY) - 0.005, WR * Math.sin(ph));
      warnParts.push(wg);
    }
    const warn = new THREE.Mesh(mergeGeometries(warnParts), mat.warn);
    warnParts.forEach((x) => x.dispose());
    cg.add(warn);

    // ⑤ 折点辊超越离合器（装于进料侧第一根锥辊细端外侧）
    let clutchN = 0;
    if (CONVEYOR_SPEC.turnClutch) {
      const phi = tt.a0;
      const clutch = new THREE.Mesh(
        new THREE.CylinderGeometry(CONVEYOR_SPEC.clutchRadius, CONVEYOR_SPEC.clutchRadius, CONVEYOR_SPEC.clutchLen, 12),
        mat.dark
      );
      clutch.name = `${cfg.id || 'bridge'}-折点辊超越离合器`;
      const rad = coin.R_in - CONVEYOR_SPEC.clutchLen / 2 - 0.03;
      clutch.position.set(rad * Math.cos(phi), coneAxisY(coin, coin.R_in, topY), rad * Math.sin(phi));
      clutch.quaternion.setFromUnitVectors(Y_AXIS, axisDirs[0]);
      cg.add(clutch);
      clutchN = 1;
    }

    // ⑥ 实测回填（判据吃"实测值"，不吃建模声明值，避免判据与建模同源退化成恒等式）
    const m0 = baseM[0];
    const yAxisLen = Math.hypot(m0.elements[4], m0.elements[5], m0.elements[6]);
    const tiltMeas = Math.asin(Math.min(1, Math.abs(m0.elements[5] / yAxisLen))) * (180 / Math.PI);
    const innerEnd = new THREE.Vector3(0, coin.rollerLen / 2, 0).applyMatrix4(m0);
    const outerEnd = new THREE.Vector3(0, -coin.rollerLen / 2, 0).applyMatrix4(m0);
    const R_inMeas = Math.hypot(innerEnd.x, innerEnd.z);
    const R_outMeas = Math.hypot(outerEnd.x, outerEnd.z);
    const arcPitchMeas = rowN > 1 ? (Math.abs(tt.sweep) / (rowN - 1)) * coin.R_out : 0; // 外缘辊距
    const measure = {
      rIn: coneProfile.rTop,
      rOut: coneProfile.rBottom,
      R_in: R_inMeas,
      R_out: R_outMeas,
      axisTiltDeg: tiltMeas,
      ballCount: 0,
      rollerCount: rowN,
      rowCount: rowN,
      arcPitch: arcPitchMeas,
      turnWidth: R_outMeas - R_inMeas,
      glassWidth: CONVEYOR_SPEC.turnGlassWidth,
      clearance: CONVEYOR_SPEC.turnGlassClearance,
      clutch: clutchN,
      glassSpeed,
      omegaRoller: omegaCone,
      adjacentGapIn: gapIn,
      adjacentGapOut: gapOut,
    };
    const verdict = coneTurnVerdict(measure);

    corners.push({
      x: px, z: pz,
      bis: Math.atan2(-(next.dir.y - prev.dir.y), next.dir.x - prev.dir.x),
      radius: coin.R_out,            // 外半径（兼容旧字段语义：转角最外缘）
      R_in: R_inMeas, R_out: R_outMeas, R_c: coin.R_c,
      coneRollers: rowN, rInner: measure.rIn, rOuter: measure.rOut,
      taperDeg: coin.taperDeg, axisTiltDeg: tiltMeas,
      balls: 0, clutch: clutchN,
      omegaCone, arcLen: tt.arcLen,
      adjacentGapIn: gapIn, adjacentGapOut: gapOut, spinSign,
      Q: { x: tt.Q.x, z: tt.Q.z },
      a0: tt.a0, a1: tt.a1, sweep: tt.sweep,   // 扇环起止角与张角（守卫/探针取证用，U-19-B2）
      t1: { x: tt.t1.x, z: tt.t1.z },
      t2: { x: tt.t2.x, z: tt.t2.z },
      measure, verdict,
    });
  }

  // ---------- 转角护栏（U-19-B2：随弧 + 斜接直段真实端点，两侧都不开口） ----------
  // 改前（2026-11-28 M2 R-18 取证）：两侧各用**一根直线杆**连接两个切点的护栏端点 ——
  //   · 外侧：两端点在半径 1.80m、弦中点只到 1.273m，杆身自 R_out(1.55) 向扇环里切进
  //     0.277m（相对它自己 1.80m 的弧线下垂 0.53m），等于从辊道外缘斜跨过整个转弯区；
  //   · 内侧：两个端点都落在**转弯中心**（杆长 0）→ 直接跳过，内弧护栏根本不存在，端头悬空。
  // 现构造（与直段护栏同高 topY+0.30、同截面 45mm）：
  //   · 外护栏 = 半径 R_out+0.10 的 12 段折线弧 + 立柱；
  //   · 内护栏 = 半径 R_in−0.10 的 12 段折线弧 + 立柱；
  //   · 两端**斜接**到直段护栏的**真实端点**：直段实体在切点基础上再退 FAN_BUFFER(0.16m)
  //     （见 buildA/buildB），所以护栏端点并不在切点上 —— 先补 1 根切向短杆（0.16m）
  //     接回切点，再用 1 根径向杆接到弧护栏半径。2026-11-28 M2 F-01 实测：只做径向杆时，
  //     转角护栏与直段护栏最小顶点距 **0.1228m**（每折点 4 处断口、全厂 40 处）。
  const BF = CONVEYOR_SPEC.fanBuffer;
  const RAIL_SEC = CONE_TURN_SPEC.railSection;   // 护栏截面（45mm 方管，F-10 起与足迹口径同源）
  for (let i = 1; i < pts.length - 1; i++) {
    const tn = turns[i - 1];
    if (!tn) continue;
    const tt = tn.t;
    const Q = tt.Q;                                    // 转弯中心（护栏弧以此为圆心）
    const prev = segs[i - 1], next = segs[i];
    const RAIL_SEG = 12;
    for (const s of [-1, 1]) {
      // 直段护栏端点的**真实半径**必须按几何算，不能按 |R_c − s·sideOff| 推 ——
      //   侧向单位向量 n = (−dir.z, dir.x) 的朝向随"左转/右转"翻转，同一个 s 在不同折点
      //   会分别落在内/外侧（2026-11-28 M2 F-01 复算：只按公式分类，会把外护栏画到
      //   半径 0.025m 的内侧去，斜接杆被迫横穿整个扇环）。
      const nIn = { x: -prev.dir.y, z: prev.dir.x };
      const ptIn = { x: tt.t1.x + nIn.x * sideOff * s, z: tt.t1.z + nIn.z * sideOff * s };
      const rStraight = Math.hypot(ptIn.x - Q.x, ptIn.z - Q.z);
      const outer = rStraight > coin.R_c;
      const radRail = outer ? coin.R_out + CONE_TURN_SPEC.railOffset : coin.R_in - CONE_TURN_SPEC.railOffset;
      const parts = [];
      // ① 弧段横杆（12 段折线逼近圆弧，每段弦长按该半径的弧长取；顶点半径 1.6539m =
      //    名义 1.65 外凸 3.9mm，是"切线多边形"而非内接折线 —— 内接弦高才是 3.53mm）
      for (let j = 0; j < RAIL_SEG; j++) {
        const ph = tt.a0 + tt.sweep * ((j + 0.5) / RAIL_SEG);
        const chord = Math.abs(tt.sweep) * radRail / RAIL_SEG + 0.012;
        const rg = new THREE.BoxGeometry(chord, RAIL_SEC, RAIL_SEC);
        rg.rotateY(Math.atan2(-(Math.cos(ph) * Math.sign(tt.sweep)), -Math.sin(ph) * Math.sign(tt.sweep)));
        rg.translate(Q.x + radRail * Math.cos(ph), topY + 0.30, Q.z + radRail * Math.sin(ph));
        parts.push(rg);
      }
      // ② 立柱（每 4 段 1 根 + 两端）
      for (let j = 0; j <= RAIL_SEG; j += 4) {
        const ph = tt.a0 + tt.sweep * (j / RAIL_SEG);
        const pg = new THREE.BoxGeometry(0.035, 0.30, 0.035);
        pg.translate(Q.x + radRail * Math.cos(ph), topY + 0.15, Q.z + radRail * Math.sin(ph));
        parts.push(pg);
      }
      // ③ 斜接：切向短杆（接回直段护栏真实端点）+ 径向杆（接到弧护栏半径）
      //    进料端用 prev.dir / 出料端用 next.dir；侧向偏移 n = (-dir.z, dir.x)
      for (const [dir, tPt, ph] of [[prev.dir, tt.t1, tt.a0], [next.dir, tt.t2, tt.a1]]) {
        const sgn = dir === prev.dir ? -1 : 1;           // 进料端沿 -dir 退回，出料端沿 +dir 前进
        const nx = -dir.y, nz = dir.x;
        const railEnd = {
          x: tPt.x + sgn * dir.x * BF + nx * sideOff * s,
          z: tPt.z + sgn * dir.y * BF + nz * sideOff * s,
        };
        const tangent = { x: tPt.x + nx * sideOff * s, z: tPt.z + nz * sideOff * s };
        const rThis = Math.hypot(tangent.x - Q.x, tangent.z - Q.z);
        // 切向短杆
        const stub = new THREE.BoxGeometry(BF + 0.02, RAIL_SEC, RAIL_SEC);
        stub.rotateY(Math.atan2(-dir.y, dir.x));
        stub.translate((railEnd.x + tangent.x) / 2, topY + 0.30, (railEnd.z + tangent.z) / 2);
        parts.push(stub);
        // 径向杆（切点 → 弧护栏半径；两半径相同时跳过）；用本端实测半径 rThis
        const dRad = Math.abs(rThis - radRail);
        if (dRad > 0.02) {
          const rm = (rThis + radRail) / 2;
          const tg = new THREE.BoxGeometry(dRad, RAIL_SEC, RAIL_SEC);
          tg.rotateY(-ph);                                // 局部 +X → 径向
          tg.translate(Q.x + rm * Math.cos(ph), topY + 0.30, Q.z + rm * Math.sin(ph));
          parts.push(tg);
        }
      }
      const rail = new THREE.Mesh(mergeGeometries(parts), mat.guard);
      parts.forEach((x) => x.dispose());
      rail.name = `${cfg.id || 'bridge'}-转角护栏${outer ? '外' : '内'}#${i}`;
      rail.castShadow = true;
      root.add(rail);
    }
  }

  // 演示玻璃片（沿 path 流动，纯视觉示意）
  const glasses = [];
  const gCount = cfg.glassCount ?? 1;
  for (let i = 0; i < gCount; i++) {
    const g = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.02, 1.1),
      glassMaterial({ color: cfg.glassColor ?? 0x9fc4dc, opacity: 0.5 })
    );
    g.position.y = topY + 0.02;
    root.add(g);
    glasses.push({ mesh: g, s: (total / Math.max(1, gCount)) * i, speed: glassSpeed });
  }

  scene.add(root);

  return {
    root,
    total,
    // 探针/守卫用：几何统计（辊数、轴承座数、转角数、每桥 mesh 数）
    stats: () => ({
      segments: segs.length,
      segmentsBuilt: segBuilt,   // 实际建结构的段数（全被转弯吃掉的段不建）
      corners: corners.length,
      rollers: rollerCount,
      bearings: bearingCount,
      rollerInstancedMeshes: rollerIMs.length,
      cornerDetail: corners,
      rollerRadius: rollerR,
      rollerPitch: pitch,
      // 2026-11-27 运动学闭环：辊面线速度必须等于玻璃线速度（纯滚动，slipRatio → 0）
      glassSpeed,
      rollerSpin: spinPerSec,
      rollerSurfaceSpeed,
      slipRatio,
      meshCount: (() => { let n = 0; root.traverse((o) => { if (o.isMesh) n += 1; }); return n; })(),
      // U-19-B 转角锥形辊：整桥是否全部折点都满足纯滚动锥辊判据
      coneTurn: {
        taperDeg: coin.taperDeg,
        R_in: coin.R_in,
        R_out: coin.R_out,
        R_c: coin.R_c,
        rIn: coneProfile.rTop,
        rOut: coneProfile.rBottom,
        rowN,
        omegaCone,
        allPass: corners.every((c) => c.verdict && c.verdict.pass),
      },
      // 行进路径（直段 + 圆弧）：供守卫/探针核对"玻璃确实沿弧过弯"
      path: () => path.map((it) => ({
        kind: it.kind, len: it.len, start: it.start,
        ...(it.kind === 'line'
          ? { x0: it.x0, z0: it.z0, x1: it.x1, z1: it.z1 }
          : { Q: { x: it.Q.x, z: it.Q.z }, R: it.R, a0: it.a0, sweep: it.sweep }),
      })),
    }),
    // 弧长 → 位置（守卫/探针用同一条路径取证，不另写一套）
    pathAt: (s) => pointAt(s),
    update(dt) {
      spinAcc += dt * spinPerSec;
      coneSpinAcc += dt * omegaCone;
      // 直段：绕自身纵轴自转。**取负号** —— 轴向 +X/+Z 正转时辊顶面朝 −行进方向，
      //   改前 spinRollers(im, +acc) 让顶面逆着玻璃走（2026-11-28 M2 P1-2 实测 dot=−1.0000）。
      for (const im of rollerIMs) spinRollers(im, -spinAcc);
      // 锥辊：每个折点按自身旋向（sweep 反向则旋向相反），整桥不共用一个无符号累加器
      for (const im of coneIMs) {
        const u = im.userData.coneRoller;
        if (!u) continue;
        const rSpin = _coneSpin.makeRotationY(coneSpinAcc * (u.spinSign ?? 1));
        for (let r = 0; r < u.count; r++) {
          _coneM.copy(u.base[r]).multiply(rSpin);
          im.setMatrixAt(r, _coneM);
        }
        im.instanceMatrix.needsUpdate = true;
      }
      for (const gm of glasses) {
        gm.s += gm.speed * dt;
        if (gm.s > total) gm.s -= total;
        const p = pointAt(gm.s);
        gm.mesh.position.x = p.x;
        gm.mesh.position.z = p.z;
        gm.mesh.rotation.y = p.ang; // 直段方向 / 转弯圆弧切线（连续，非瞬转）
      }
    },
  };
}

// 批量实例化（供 main.js 调用）
export function createBridges(scene, defs) {
  return defs.map((d) => createConveyorBridge(scene, d));
}
