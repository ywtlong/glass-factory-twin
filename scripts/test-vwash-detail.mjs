// 第 16 轮守卫:立式清洗干燥段(vertical-washing.js / VWASH)拟真度核查 ——
//   接地底架(边梁/横梁/调整地脚)+ 输送轮轴/轴承座 + 刷辊上轴承座 + 上缘夹送轮重构
//   (骑玻璃顶缘压紧 / 轴系修正 / 叉架 / 轮轴 / 真螺旋压紧弹簧 / 单梁 / 横担 / 吊杆)
//   + 喷淋全高竖管/5 喷嘴/供水管路 + 水泵重构(泵座/泵体/联轴器/电机/底脚)
//   + 风刀分配箱/供风立管 + 门架立柱补至 4 根 + 导向轮支臂/立柱 + 水箱液位管/排水阀
//   + 电控柜柜门/铰链/门把/铭牌/信号灯座。
// 覆盖:src/factory/equipment/vertical-washing.js + src/config/equipment-config.js VWASH
//   (配置契约 + vwashLayout 独立 oracle + 旧缺陷留证 + node 直构 + 源码约束 + 构造输入变异)
// 用法:node scripts/test-vwash-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { VWASH } from '../src/config/equipment-config.js';
import { createVerticalWashing, vwashLayout } from '../src/factory/equipment/vertical-washing.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/vertical-washing.js', import.meta.url), 'utf8');
const CFG_PATH = new URL('../src/config/equipment-config.js', import.meta.url);
const CFG_SRC = fs.readFileSync(CFG_PATH, 'utf8');
const f = VWASH.frame, c = VWASH.conveyor, b = VWASH.base, br = VWASH.brush, p = VWASH.pinch;
const r = VWASH.rinse, a = VWASH.air, t = VWASH.tank, pu = VWASH.pump, gl = VWASH.guide, cab = VWASH.cabinet, tw = VWASH.tower;
const LAY = vwashLayout(VWASH);
const GLASS_TOP = f.topY + VWASH.glass.h; // 1.9

console.log('① 配置契约');
{
  ok(b.railW === 0.14 && b.railH === 0.12 && b.railZ === 0.55 && b.railY0 === 0.02 && b.railLen === 5.9,
    `底架边梁:宽 ${b.railW} / 高 ${b.railH} / z ±${b.railZ} / 底 ${b.railY0}(顶 ${b.railY0 + b.railH} = 基座板顶 ${f.baseH})`);
  ok(b.tieLen === 1.24 && b.tieW === 0.12 && b.tieH === 0.10 && b.feetX.length === 6 && b.footH === 0.02,
    `横梁 0.12×0.10×1.24 跨接两边梁;地脚 ×${b.feetX.length * 2} 高 ${b.footH}(离地冲洗间隙)`);
  ok(c.axleR === 0.012 && c.axleLen === 0.17 && c.blkH === 0.10 && c.blkZ === 0.072,
    `输送轮轴 φ${c.axleR * 2}×${c.axleLen} + 轴承座 ×2/轮(z ±${c.blkZ})`);
  ok(br.bearingR === 0.06 && br.bearingH === 0.08 && br.motorH === 0.16,
    `刷辊上轴承座 φ${br.bearingR * 2}×${br.bearingH}(补旧电机底 1.77 与刷辊顶 1.75 间 0.02 m 悬空)`);
  ok(p.z === 0.018 && p.y === 1.938 && p.press === 0.012 && near(p.y, GLASS_TOP + p.r - p.press),
    `夹送轮:z ±${p.z}(双轮并排骑顶缘)、轮心 ${p.y} = 玻璃顶 ${GLASS_TOP} + r ${p.r} − 压紧 ${p.press}`);
  ok(p.beamY === 2.06 && p.beamH === 0.08 && p.beamD === 0.12 && p.forkH === 0.11 && p.springTurns === 3 && p.springH === 0.03,
    `夹送悬梁 2.06(单梁 0.08×0.12)、叉架高 ${p.forkH}、压紧弹簧 ${p.springTurns} 圈 高 ${p.springH}`);
  ok(p.hangerX === 2.4 && p.hangerBarLen === 1.1 && p.hangerR === 0.018, '悬梁横担 1.1 跨 z ±0.55 + 吊杆 φ0.036 ×4');
  ok(r.y0 === 0.35 && r.h === 1.62 && r.nozzles === 5 && r.nozzleY0 === 0.55 && r.nozzleY1 === 1.65 && r.topY === 1.97 && r.feedY === 0.95,
    `喷淋竖管 ${r.y0}~${r.y0 + r.h} 全高、喷嘴 ${r.nozzles} 只 ${r.nozzleY0}~${r.nozzleY1}、上横管 ${r.topY}、供水 ${r.feedY}`);
  ok(a.manifoldW === 1.13 && a.manifoldH === 0.1 && a.manifoldD === 0.36 && a.ductR === 0.07 && a.fanBoxH === 0.34,
    `风刀分配箱 ${a.manifoldW}×${a.manifoldH}×${a.manifoldD} + 供风立管 φ${a.ductR * 2} + 风机箱高 ${a.fanBoxH}`);
  ok(tw.colX.length === 4 && tw.colX.join(',') === '-2.4,-0.7,0.6,2.4', `门架立柱 ×${tw.colX.length} 沿 X(${tw.colX.join('/')})`);
  ok(gl.armLen === 0.30 && gl.armH === 0.06 && gl.postR === 0.024 && gl.postZ === 0.34, `导向轮支臂 0.30 + 立柱 φ${gl.postR * 2}`);
  ok(t.level.r === 0.016 && t.level.h === 0.5 && t.drain.len === 0.1 && t.drain.wheelR === 0.045, '水箱液位管 + 排水阀 + 手轮配置在位');
  ok(pu.x === -1.0 && pu.baseW === 0.6 && pu.baseH === 0.06 && pu.bodyR === 0.13 && pu.motorL === 0.26 && pu.footH === 0.03,
    `水泵:泵座 ${pu.baseW}×${pu.baseH}×${pu.baseD}、泵体 r ${pu.bodyR}、电机长 ${pu.motorL}、底脚 ${pu.footH}`);
  ok(cab.door.t === 0.02 && cab.door.h === 1.56 && cab.hinge.dy === 0.55 && cab.handle.h === 0.14 && cab.lampBase.h === 0.06,
    '电控柜:柜门 0.02×1.56×0.72 + 铰链 ×2 + 门把 + 铭牌 + 信号灯座');
  ok(CFG_SRC.includes('railW: 0.14, railH: 0.12, railZ: 0.55, railY0: 0.02') && CFG_SRC.includes('z: 0.018, // 轮中心 Z')
    && CFG_SRC.includes('y: 1.938, // 轮心高') && CFG_SRC.includes('colX: [-2.4, -0.7, 0.6, 2.4]')
    && CFG_SRC.includes('baseW: 0.6, baseH: 0.06, baseD: 0.4'),
    '配置源码含本轮新键(边梁/夹送轮位/4 立柱/泵座)');
  ok(!CFG_SRC.includes('z: 0.1, // 轮中心 Z(贴玻璃面两侧)') && !CFG_SRC.includes('y: 2.05, // 轮中心高(玻璃顶缘 1.9 上方夹送)')
    && !CFG_SRC.includes('y: 1.2,\n    nozzles: 3,') && !CFG_SRC.includes('colX: [-2.4, -0.7], // 立柱沿 X(清洗段塔体)'),
    '旧失效值已移除(夹送轮 z 0.1 / y 2.05、喷淋 h 1.2 & 3 喷嘴、2 立柱)');
}

console.log('② vwashLayout 独立 oracle(由配置独立推导)');
{
  ok(near(LAY.rollerY, f.topY - c.r) && LAY.rollerXs.length === 10 && near(LAY.rollerXs[0], c.start) && near(LAY.rollerXs[9], c.start + 9 * c.gap),
    `输送轮心 y=${LAY.rollerY}(顶 ${f.topY} = 玻璃底)、10 轮 x ${LAY.rollerXs[0]}→${LAY.rollerXs[9]}`);
  ok(near(LAY.blkY, f.baseH + c.blkH / 2) && near(LAY.blkY - c.blkH / 2, f.baseH) && LAY.rollerY >= LAY.blkY - c.blkH / 2 && LAY.rollerY <= LAY.blkY + c.blkH / 2,
    `轴承座 y=${LAY.blkY}(底 ${(LAY.blkY - c.blkH / 2).toFixed(3)} = 基座板顶)内含轮心 ${LAY.rollerY}`);
  ok(near(LAY.railTop, f.baseH) && near(LAY.railY, b.railY0 + b.railH / 2) && near(LAY.tieY + b.tieH / 2, f.baseH),
    `边梁顶 ${LAY.railTop} = 基座板顶;横梁顶 ${(LAY.tieY + b.tieH / 2).toFixed(3)} 齐平`);
  const colInner = tw.z - 0.06, colOuter = tw.z + 0.06;
  ok(near(colInner, tw.z - 0.06) && b.railZ - b.railW / 2 <= colInner && b.railZ + b.railW / 2 >= colOuter,
    `立柱 z∈[${colInner.toFixed(2)}, ${colOuter.toFixed(2)}] 完全落在边梁 z∈[${(b.railZ - b.railW / 2).toFixed(2)}, ${(b.railZ + b.railW / 2).toFixed(2)}] 上(旧:板半宽 0.45 外悬 ${(colInner - 0.45).toFixed(3)} m)`);
  ok(LAY.feetX === undefined && b.feetX.every((x) => Math.abs(x) <= b.railLen / 2 && Math.abs(x) <= f.len / 2),
    `地脚 x 全部落在边梁(${b.railLen} m)内`);
  ok(near(LAY.brushTop, br.y + br.len / 2) && near(LAY.bearingY - br.bearingH / 2, LAY.brushTop) && near(LAY.motorY - br.motorH / 2, LAY.bearingY + br.bearingH / 2),
    `刷辊顶 ${LAY.brushTop} → 轴承座 ${(LAY.bearingY - br.bearingH / 2).toFixed(2)}~${(LAY.bearingY + br.bearingH / 2).toFixed(2)} → 电机底 ${(LAY.motorY - br.motorH / 2).toFixed(2)}(零间隙)`);
  ok(near(LAY.glassTop, GLASS_TOP) && near(p.y - p.r, GLASS_TOP - p.press),
    `夹送轮底 ${(p.y - p.r).toFixed(3)} = 玻璃顶 ${GLASS_TOP} − 压紧 ${p.press}(实压,非悬空)`);
  ok(p.z - p.h / 2 <= VWASH.glass.t / 2 && p.z + p.h / 2 > VWASH.glass.t / 2 && p.z > 0,
    `轮 z∈[${(p.z - p.h / 2).toFixed(4)}, ${(p.z + p.h / 2).toFixed(4)}] 覆盖玻璃顶缘半厚 ${VWASH.glass.t / 2}(双轮并排骑顶)`);
  ok(near(LAY.beamBottom, p.beamY - p.beamH / 2) && p.y + p.r < LAY.beamBottom,
    `轮顶 ${(p.y + p.r).toFixed(3)} < 悬梁底 ${LAY.beamBottom}(净空 ${(LAY.beamBottom - p.y - p.r).toFixed(3)} m)`);
  ok(near(LAY.springY, LAY.beamBottom - p.springH / 2) && near(LAY.forkTop, LAY.beamBottom - p.springH) && near(LAY.springY + p.springH / 2, LAY.beamBottom),
    `压紧弹簧 y=${LAY.springY}(叉架顶 ${LAY.forkTop} → 悬梁底 ${LAY.beamBottom})`);
  ok(near(LAY.forkY, LAY.forkTop - p.forkH / 2) && LAY.forkY - p.forkH / 2 < p.y && LAY.forkY + p.forkH / 2 >= p.y,
    `叉架 y∈[${(LAY.forkY - p.forkH / 2).toFixed(3)}, ${(LAY.forkY + p.forkH / 2).toFixed(3)}] 包住轮心 ${p.y}`);
  ok(near(LAY.forkZ, p.z + p.h / 2 + p.forkT / 2) && LAY.forkZ - p.forkT / 2 >= p.z + p.h / 2 - 1e-9,
    `叉架 z=${LAY.forkZ}(内面 ${(LAY.forkZ - p.forkT / 2).toFixed(4)} ≥ 轮外面 ${(p.z + p.h / 2).toFixed(4)},不穿轮)`);
  ok(near(p.axleL, 0.05) && p.axleL >= LAY.forkZ + p.forkT / 2 - 1e-6, `轮轴长 ${p.axleL} ≥ 叉架外面 ${(LAY.forkZ + p.forkT / 2).toFixed(4)}(穿入叉架)`);
  ok(near(LAY.knifeTop, a.y + a.h / 2) && near(LAY.manifoldY - a.manifoldH / 2, LAY.knifeTop),
    `风刀顶 ${LAY.knifeTop} = 分配箱底 ${(LAY.manifoldY - a.manifoldH / 2).toFixed(2)}(箱坐落刀顶)`);
  ok(near(LAY.manifoldX, (a.xs[0] + a.xs[1]) / 2) && a.manifoldW / 2 >= (a.xs[1] - a.xs[0]) / 2 + a.w / 2 && a.manifoldD / 2 >= a.z + a.wedgeD / 2 - 0.04,
    `分配箱 x 半宽 ${a.manifoldW / 2} 覆盖两排风刀 x ±${(a.xs[1] - a.xs[0]) / 2}(刀宽 ${a.w}), z 半深 ${a.manifoldD / 2} 覆盖 ±${a.z}`);
  ok(near(LAY.fanBoxBottom, LAY.fanBoxY - a.fanBoxH / 2) && near(LAY.ductY + LAY.ductH / 2, LAY.fanBoxBottom) && near(LAY.ductY - LAY.ductH / 2, LAY.manifoldY + a.manifoldH / 2),
    `供风立管 y∈[${(LAY.ductY - LAY.ductH / 2).toFixed(2)}, ${(LAY.ductY + LAY.ductH / 2).toFixed(2)}] 接分配箱顶 → 风机箱底 ${LAY.fanBoxBottom}`);
  ok(near(LAY.armY, gl.y + gl.h / 2 + gl.armH / 2) && near(LAY.armY - gl.armH / 2, gl.y + gl.h / 2),
    `导向轮支臂底 ${(LAY.armY - gl.armH / 2).toFixed(3)} = 轮顶 ${gl.y + gl.h / 2}(实接)`);
  ok(near(LAY.postY - LAY.postH / 2, f.baseH) && near(LAY.postY + LAY.postH / 2, LAY.armY) && gl.postZ <= f.wid / 2,
    `导向轮立柱 ${(LAY.postY - LAY.postH / 2).toFixed(2)}~${(LAY.postY + LAY.postH / 2).toFixed(2)}(基座板顶 → 支臂)、z ${gl.postZ} 在机身内`);
  ok(near(LAY.pumpCenterY, pu.baseH + pu.bodyR) && near(LAY.pumpCenterY - pu.bodyR, pu.baseH) && near(LAY.pumpCenterY + pu.bodyR, LAY.outY),
    `泵轴心 y=${LAY.pumpCenterY}(泵体 ${(LAY.pumpCenterY - pu.bodyR).toFixed(2)}~${LAY.outY} 坐于泵座顶 ${pu.baseH})`);
  ok(near(pu.x - pu.baseW / 2, t.x + t.w / 2) && near(LAY.pumpBodyX, pu.x - 0.08) && near(LAY.pumpMotorX, pu.x + 0.15),
    `泵座西缘 ${(pu.x - pu.baseW / 2).toFixed(2)} = 水箱东面 ${t.x + t.w / 2};泵体 x=${LAY.pumpBodyX}、电机 x=${LAY.pumpMotorX}`);
  ok(near(LAY.pumpFootY, pu.baseH + pu.footH / 2) && LAY.pumpCenterY - pu.motorR <= pu.baseH + pu.footH,
    `电机底 ${(LAY.pumpCenterY - pu.motorR).toFixed(2)} = 底脚顶 ${(pu.baseH + pu.footH).toFixed(2)}(底脚填泵座顶 → 电机底)`);
  ok(near(LAY.pumpRiserYc - LAY.pumpRiserH / 2, LAY.outY) && near(LAY.pumpRiserYc + LAY.pumpRiserH / 2, r.feedY),
    `泵出口立管 ${LAY.outY}~${r.feedY}(泵体顶 → 出水横管)`);
  ok(near(LAY.feedZ0, t.z) && near(LAY.feedZ1, -r.z) && near(LAY.feedLen, Math.abs(-r.z - t.z)) && r.feedY > t.h,
    `下引管 z ${LAY.feedZ0}→${LAY.feedZ1} 长 ${LAY.feedLen.toFixed(2)}、高 ${r.feedY} > 水箱顶 ${t.h}(跨过水箱)`);
  ok(near(LAY.crossXc, (LAY.pumpBodyX + r.x) / 2) && near(LAY.crossLen, Math.abs(LAY.pumpBodyX - r.x)) && near(LAY.crossXc - LAY.crossLen / 2, r.x)
    && near(LAY.crossXc + LAY.crossLen / 2, LAY.pumpBodyX),
    `出水横管 x ${r.x}→${LAY.pumpBodyX}(长 ${LAY.crossLen.toFixed(2)},接泵出口立管)`);
  ok(r.topLen / 2 >= r.z && near(r.topY, r.y0 + r.h) && r.topY > GLASS_TOP,
    `上横管半长 ${r.topLen / 2} = 竖管 z ${r.z};上横管 ${r.topY} > 玻璃顶 ${GLASS_TOP}(跨顶 ${(r.topY - GLASS_TOP).toFixed(2)} m)`);
  ok(near(LAY.level.x, t.x + t.level.xOff) && near(LAY.level.z, t.z + t.d / 2 + t.level.zOff) && LAY.level.y + t.level.h / 2 <= t.h,
    `液位管 @ (${LAY.level.x}, ${LAY.level.z}) y ${(LAY.level.y - t.level.h / 2).toFixed(2)}~${(LAY.level.y + t.level.h / 2).toFixed(2)} 在箱高内`);
  ok(near(LAY.drain.z, t.z + t.d / 2 + t.drain.len / 2) && near(LAY.drainWheelZ, t.z + t.d / 2 + t.drain.len + 0.01) && LAY.drain.y < 0.2,
    `排水阀 z ${LAY.drain.z}(箱正面 ${(t.z + t.d / 2).toFixed(2)} 外凸)、y ${LAY.drain.y}(箱底)、手轮 z ${LAY.drainWheelZ.toFixed(2)}`);
  ok(near(LAY.cabFront, cab.x + cab.w / 2) && near(LAY.doorX, LAY.cabFront + cab.door.t / 2) && near(LAY.doorFront, LAY.cabFront + cab.door.t)
    && near(LAY.screenX, LAY.doorFront + 0.011) && LAY.screenX - 0.01 > LAY.doorFront,
    `柜门 x ${(LAY.cabFront).toFixed(2)}~${LAY.doorFront}、触控屏 x ${LAY.screenX}(屏背 ${(LAY.screenX - 0.01).toFixed(3)} > 门面 ${LAY.doorFront})`);
  ok(LAY.hingeYs[0] < LAY.hingeYs[1] && near(LAY.hingeYs[0], cab.door.y - cab.hinge.dy) && near(LAY.hingeZ, cab.z - cab.hinge.dz)
    && near(LAY.handleZ, cab.z + cab.handle.dz) && near(LAY.nameplateZ, cab.z + cab.nameplate.dz),
    `铰链 y ${LAY.hingeYs.map((v) => v.toFixed(2)).join('/')} @ z ${LAY.hingeZ};门把 z ${LAY.handleZ};铭牌 z ${LAY.nameplateZ}`);
  ok(near(LAY.lampBaseY, cab.h + cab.lampBase.h / 2) && near(LAY.lampBaseY + cab.lampBase.h / 2, cab.h + cab.lampBase.h)
    && cab.h + 0.1 - 0.04 >= cab.h + cab.lampBase.h,
    `信号灯座 ${(cab.h).toFixed(2)}~${(cab.h + cab.lampBase.h).toFixed(2)};首灯底 ${(cab.h + 0.1 - 0.04).toFixed(2)} = 灯座顶(旧悬空 0.06)`);
}

console.log('③ 旧缺陷留证(数值对照)');
{
  const oldPlateHalf = 0.9 / 2;
  ok(tw.z - 0.06 > oldPlateHalf, `旧:立柱内面 z=${(tw.z - 0.06).toFixed(2)} 超出基座板半宽 ${oldPlateHalf} → 悬空 ${(tw.z - 0.06 - oldPlateHalf).toFixed(3)} m(现边梁 z ${(b.railZ - b.railW / 2).toFixed(2)}~${(b.railZ + b.railW / 2).toFixed(2)} 承接)`);
  const oldCol = [-2.4, -0.7];
  ok(oldCol.length === 2 && (f.len / 2 - 0.2) - oldCol[1] > 3, `旧:仅 2 根立柱(x ${oldCol.join('/')}),纵梁东端 ${(f.len / 2 - 0.2).toFixed(1)} 悬臂 ${((f.len / 2 - 0.2) - oldCol[1]).toFixed(1)} m(现 4 根立柱,最大悬臂 ${((f.len / 2 - 0.2) - tw.colX[tw.colX.length - 1]).toFixed(1)} m)`);
  const oldPinchY = 2.05, oldPinchZ = 0.1, oldPinchR = 0.05, oldPinchH = 0.035;
  ok(near(oldPinchY - oldPinchR - GLASS_TOP, 0.10, 1e-9), `旧:夹送轮底 ${oldPinchY - oldPinchR} 距玻璃顶 ${GLASS_TOP} = 0.10 m(悬空不夹)`);
  ok(oldPinchZ - oldPinchH / 2 - VWASH.glass.t / 2 > 0.07, `旧:轮内面 z=${(oldPinchZ - oldPinchH / 2).toFixed(4)} 距玻璃面 ${VWASH.glass.t / 2} 达 ${(oldPinchZ - oldPinchH / 2 - VWASH.glass.t / 2).toFixed(3)} m`);
  // 旧轴系:Euler(XYZ) = Rx(π/2)·Rz(θ) → 轮自身轴(local Y)方向随 θ 变 ⇒ 绕 Y 水平打转
  const axisAt = (th) => new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(Math.PI / 2, 0, th));
  const a0 = axisAt(0), a45 = axisAt(Math.PI / 4), a9 = axisAt(Math.PI / 2);
  ok(near(a0.z, 1) && near(a9.x, -1) && Math.abs(a45.x + Math.SQRT1_2) < 1e-9,
    `旧缺陷:rotation.x=π/2 + 主循环 rotation.z=θ ⇒ 轮轴由 +Z 转到 −X(θ=π/2),轴随 θ 变 ⇒ 轮绕 Y 翻转不滚动(新:几何 rotateX 固化轴向 Z,rotation.z 即自转)`);
  ok(br.y + br.len / 2 === 1.75 && (br.y + br.len / 2 + 0.1) - br.motorH / 2 === 1.77,
    `旧:驱动电机底 1.77 距刷辊顶 1.75 悬空 0.02 m(现轴承座 ${LAY.brushTop}~${(LAY.bearingY + br.bearingH / 2).toFixed(2)} 接通)`);
  ok(near(1.2 / 2, 0.6) && near(0.35 + (1.2 - 0.7) / 2, 0.6) && near(0.35 + (1.2 - 0.7), 0.85),
    '旧:喷淋竖管 0~1.2 m(自地面起)、3 喷嘴仅 0.35/0.60/0.85(只覆盖玻璃下半);现 0.35~1.97、5 喷嘴 0.55~1.65');
  ok(near(0.24 / 2, 0.12) && near(0.35 - 0.12, 0.23), '旧:水泵为 0.24×0.24×0.3 方块,底 0.23 悬空、无泵座/泵体/电机');
  ok((tw.topY + 0.72 - a.fanBoxH / 2) - (a.y + a.h / 2) > 0.8 && LAY.ductH > 0.8,
    `旧:风机箱底 ${(tw.topY + 0.72 - a.fanBoxH / 2).toFixed(2)} 距风刀顶 ${(a.y + a.h / 2).toFixed(2)} 空 ${((tw.topY + 0.72 - a.fanBoxH / 2) - (a.y + a.h / 2)).toFixed(2)} m 无风道(现 G 风管 ${LAY.ductH.toFixed(2)} m)`);
  ok(near(1.7 + 0.1 - 0.04 - 1.7, 0.06), '旧:三色灯最底 1.76 距柜顶 1.70 悬空 0.06 m(现灯座 1.70~1.76)');
  ok(near(gl.y - gl.h / 2, 0.93) && 0.93 > 0.5, '旧:导向轮底 0.93 悬空且无支臂/立柱(现支臂+立柱接至基座板顶)');
}

console.log('④ node 直构逐件核对(名称 × 数量 × 几何 × 落位)');
const scene = new THREE.Scene();
const api = createVerticalWashing(scene);
const named = {};
let unnamed = 0;
const skip = (o) => {
  let cur = o;
  while (cur) {
    if (cur.name && (cur.name.includes('HMI 操作台') || cur.name.includes('就地按钮站'))) return true;
    cur = cur.parent;
  }
  return false;
};
api.root.traverse((o) => {
  if (!o.isMesh || skip(o)) return;
  if (!o.name) unnamed += 1;
  else (named[o.name] ||= []).push(o);
});
const one = (n) => (named[n] && named[n].length === 1 ? named[n][0] : null);
const all = (n) => named[n] || [];
{
  const expect = {
    '输送机基座板': 1, '底架边梁': 2, '底架横梁': 4, '调整地脚': 12, '立式输送轮': 1, '输送轮轴': 10, '输送轮轴承座': 20,
    '塔体立柱': 8, '竖直刷辊': 6, '刷轴': 6, '刷辊上轴承座': 6, '塔顶驱动电机': 6, '喷淋竖管': 2, '喷淋喷嘴': 10,
    '喷淋上横管': 1, '喷淋下引管': 1, '泵出水横管': 1, '泵出口立管': 1,
    '风刀': 4, '风刀电热管': 4, '风刀分配箱': 1, '风刀供风立管': 1, '干燥段顶罩': 1, '风机箱': 1, '风机风筒': 1, '叶轮轮毂': 1, '风机叶片': 3,
    '夹送轮': 12, '夹送轮叉架': 12, '夹送轮轴': 12, '夹送轮压紧弹簧': 12, '夹送悬梁': 1, '悬梁横担': 2, '夹送悬梁吊杆': 4,
    '顶部纵梁': 2, '门架横撑': 4, '清洗段顶罩': 1,
    '侧导向轮': 4, '导向轮支臂': 4, '导向轮立柱': 4,
    '清洗水箱': 1, '水箱液位管': 1, '排水阀': 1, '排水阀手轮': 1,
    '水泵座': 1, '水泵体': 1, '联轴器护罩': 1, '水泵电机底脚': 1, '水泵电机': 1,
    '电控柜柜体': 1, '柜门': 1, '柜门铰链': 2, '柜门把手': 1, '设备铭牌': 1, '触控屏': 1, '信号灯座': 1, '三色信号灯': 3,
    '中空线立式玻璃': 1,
  };
  const keys = Object.keys(expect);
  const total = Object.values(expect).reduce((s, n) => s + n, 0);
  ok(unnamed === 0, '机内构件无未命名网格(操作台/按钮站为其模块自有,已排除)');
  ok(keys.every((k) => all(k).length === expect[k]) && Object.keys(named).length === keys.length,
    `58 类构件计数全中,共 ${total} 个 Mesh(含 1 个 InstancedMesh)`);
  ok(api.root.name === '中空线立式清洗干燥段' && near(api.root.position.x, -47) && near(api.root.position.z, 26), 'root 名称与落位 (-47, 26) 不变');
  ok(['rollers', 'brushes', 'glass', 'fan', 'pinch'].every((k) => api.joints[k]) && api.joints.pinch.length === 12 && api.joints.brushes.length === 6,
    'joints 接口不变:rollers/brushes[6]/glass/fan/pinch[12]');
  let nonFinite = 0;
  api.root.traverse((o) => { if (o.isMesh && ![o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite)) nonFinite += 1; });
  ok(nonFinite === 0, '全部网格坐标/旋转有限');

  // 底架
  const plate = one('输送机基座板'), rails = all('底架边梁'), ties = all('底架横梁'), feet = all('调整地脚');
  ok(near(plate.geometry.parameters.width, 0.9) && near(plate.geometry.parameters.height, f.baseH) && near(plate.geometry.parameters.depth, f.len),
    '基座板 0.9×0.14×6.0(沿 X 通长)');
  ok(rails.every((rl) => near(rl.geometry.parameters.width, b.railLen) && near(rl.geometry.parameters.height, b.railH) && near(rl.geometry.parameters.depth, b.railW) && near(rl.position.y, 0.08))
    && near(rails[0].position.z, -0.55) && near(rails[1].position.z, 0.55),
    '边梁 ×2:5.9×0.12×0.14 @ y 0.08、z ±0.55(顶 0.14 = 板顶)');
  ok(ties.length === 4 && ties.every((ti) => near(ti.geometry.parameters.depth, 1.24) && near(ti.position.y, 0.09)) && ties.map((ti) => +(ti.position.x).toFixed(1)).join(',') === '-2.4,-0.7,0.6,2.4',
    '横梁 ×4 @ x -2.4/-0.7/0.6/2.4,y 0.09,沿 Z 长 1.24 跨两边梁');
  ok(feet.length === 12 && feet.every((ft) => near(ft.geometry.parameters.radiusTop, 0.035) && near(ft.geometry.parameters.height, 0.02) && near(ft.position.y, 0.01)) && new Set(feet.map((ft) => ft.position.x.toFixed(2))).size === 6,
    '调整地脚 ×12(6 x 位 ×2 侧)φ0.07×0.02 @ y 0.01 垫于边梁下');
  const cols = all('塔体立柱');
  ok(cols.length === 8 && cols.every((cl) => near(cl.position.y, f.baseH + tw.colH / 2)) && cols.some((cl) => near(cl.position.x, 2.4)) && cols.some((cl) => near(cl.position.x, 0.6)),
    `塔体立柱 ×8(4 x 位 ×2 侧)@ y ${f.baseH + tw.colH / 2};新增 x 0.6/2.4 两根立柱`);

  // 输送轮轴/座
  const axles = all('输送轮轴'), blks = all('输送轮轴承座');
  ok(axles.length === 10 && axles.every((ax) => near(ax.geometry.parameters.radiusTop, c.axleR) && near(ax.geometry.parameters.height, c.axleLen) && near(ax.rotation.x, Math.PI / 2) && near(ax.position.y, 0.22)),
    '输送轮轴 ×10 φ0.024×0.17 绕 X 90°(沿 Z)@ y 0.22 = 轮心');
  ok(blks.length === 20 && blks.every((bk) => near(bk.geometry.parameters.height, 0.10) && near(bk.position.y, 0.19) && Math.abs(bk.position.z) === 0.072),
    '轴承座 ×20 0.05×0.10×0.04 @ y 0.19、z ±0.072(顶 0.24 > 轮心,底 0.14 = 板顶)');

  // 刷辊/轴承/电机
  const bears = all('刷辊上轴承座'), motors = all('塔顶驱动电机'), brushes = all('竖直刷辊');
  ok(bears.length === 6 && bears.every((be) => near(be.geometry.parameters.radiusTop, br.bearingR) && near(be.geometry.parameters.height, br.bearingH) && near(be.position.y, 1.79)),
    '刷辊上轴承座 ×6 φ0.12×0.08 @ y 1.79(1.75~1.83)');
  ok(motors.length === 6 && motors.every((mo) => near(mo.position.y, 1.91)) && brushes.every((bsu) => near(bsu.geometry.parameters.height, br.len)),
    '塔顶驱动电机 ×6 @ y 1.91(底 1.83 = 轴承座顶)');
  const nozzles = all('喷淋喷嘴'), pipes = all('喷淋竖管');
  ok(pipes.length === 2 && pipes.every((pp) => near(pp.geometry.parameters.height, r.h) && near(pp.position.y, r.y0 + r.h / 2) && near(Math.abs(pp.position.z), r.z)),
    `喷淋竖管 ×2 高 ${r.h} @ y ${(r.y0 + r.h / 2).toFixed(2)}(0.35~1.97)、z ±${r.z}`);
  ok(nozzles.length === 10 && nozzles.every((nz) => near(nz.geometry.parameters.height, r.nozzleLen)) && nozzles.some((nz) => near(nz.position.y, r.nozzleY0)) && nozzles.some((nz) => near(nz.position.y, r.nozzleY1))
    && nozzles.filter((nz) => nz.position.z > 0).every((nz) => near(nz.rotation.x, -Math.PI / 2)) && nozzles.filter((nz) => nz.position.z < 0).every((nz) => near(nz.rotation.x, Math.PI / 2)),
    `喷淋喷嘴 ×10(5/侧)y ${r.nozzleY0}~${r.nozzleY1}、窄口朝玻璃(轴沿 Z 指向中面)`);

  // 供水管路
  const topPipe = one('喷淋上横管'), dropPipe = one('喷淋下引管'), crossPipe = one('泵出水横管'), riserPipe = one('泵出口立管');
  ok(near(topPipe.geometry.parameters.height, r.topLen) && near(topPipe.rotation.x, Math.PI / 2) && near(topPipe.position.y, r.topY) && near(topPipe.position.z, 0) && near(topPipe.position.x, r.x),
    `上横管 长 ${r.topLen} 沿 Z @ (${r.x}, ${r.topY}, 0)(跨 ±${r.z},过玻璃顶)`);
  ok(near(dropPipe.geometry.parameters.height, LAY.feedLen, 1e-3) && near(dropPipe.rotation.x, Math.PI / 2) && near(dropPipe.position.z, LAY.feedZc) && near(dropPipe.position.y, r.feedY),
    `下引管 长 ${LAY.feedLen.toFixed(3)} 沿 Z @ z ${LAY.feedZc.toFixed(3)}(-1.35 → -0.32),y ${r.feedY}`);
  ok(near(crossPipe.geometry.parameters.height, LAY.crossLen, 1e-3) && near(crossPipe.rotation.z, Math.PI / 2) && near(crossPipe.position.x, LAY.crossXc) && near(crossPipe.position.z, t.z),
    `出水横管 长 ${LAY.crossLen.toFixed(3)} 沿 X @ x ${LAY.crossXc.toFixed(3)}、z ${t.z}(水箱水面之上 0.95)`);
  ok(near(riserPipe.geometry.parameters.height, LAY.pumpRiserH, 1e-3) && near(riserPipe.position.x, LAY.pumpBodyX) && near(riserPipe.position.y, LAY.pumpRiserYc),
    `泵出口立管 长 ${LAY.pumpRiserH.toFixed(3)} @ x ${LAY.pumpBodyX}(泵体顶 0.32 → 0.95)`);

  // 风刀/风机
  const manifold = one('风刀分配箱'), duct = one('风刀供风立管'), knives = all('风刀'), heaters = all('风刀电热管');
  ok(near(manifold.geometry.parameters.width, a.manifoldW) && near(manifold.geometry.parameters.height, a.manifoldH) && near(manifold.geometry.parameters.depth, a.manifoldD)
    && near(manifold.position.y, 1.85) && near(manifold.position.x, 1.575),
    '风刀分配箱 1.13×0.10×0.36 @ (1.575, 1.85, 0)(底 1.80 = 刀顶)');
  ok(near(duct.geometry.parameters.radiusTop, a.ductR) && near(duct.geometry.parameters.height, LAY.ductH, 1e-3) && near(duct.position.y, LAY.ductY, 1e-3) && near(duct.position.x, 1.575),
    `供风立管 φ0.14 长 ${LAY.ductH.toFixed(3)} @ y ${LAY.ductY.toFixed(3)}(1.90 → 2.73 风机箱底)`);
  ok(knives.length === 4 && heaters.length === 4 && heaters.every((ht) => near(ht.position.y, 1.1) && near(ht.geometry.parameters.height, a.h)),
    '风刀 ×4 + 电热管 ×4 保持原位(y 1.1、高 1.4)');
  ok(near(one('风机箱').geometry.parameters.height, a.fanBoxH) && near(one('风机箱').position.y, 2.9) && all('风机叶片').every((bl2) => near(bl2.geometry.parameters.width, 0.17)),
    '风机箱 高 0.34 @ y 2.9(底 2.73);叶片长 0.17 径向');

  // 夹送轮组
  const wheels = all('夹送轮'), forks = all('夹送轮叉架'), paxles = all('夹送轮轴'), springs = all('夹送轮压紧弹簧');
  ok(wheels.length === 12 && wheels.every((wh) => near(wh.geometry.parameters.radiusTop, p.r) && near(wh.position.y, p.y) && Math.abs(Math.abs(wh.position.z) - p.z) < 1e-9),
    '夹送轮 ×12 φ0.10×0.035 @ y 1.938、z ±0.018');
  ok(wheels.every((wh) => near(wh.rotation.x, 0) && near(wh.rotation.z, 0)), '夹送轮静态旋转为零(轴向由几何 rotateX 固化,主循环 rotation.z 即自转)');
  const geoBox = new THREE.Box3().setFromBufferAttribute(wheels[0].geometry.attributes.position);
  ok(near(geoBox.max.z - geoBox.min.z, p.h, 1e-6) && near(geoBox.max.y - geoBox.min.y, p.r * 2, 1e-6),
    `轮几何包围盒:轴向(Z)厚 ${(geoBox.max.z - geoBox.min.z).toFixed(4)} = 轮宽、径向(Y)高 ${(geoBox.max.y - geoBox.min.y).toFixed(3)} = 2r`);
  ok(forks.length === 12 && forks.every((fk) => near(fk.geometry.parameters.height, p.forkH) && near(fk.position.y, LAY.forkY) && near(Math.abs(fk.position.z), LAY.forkZ)),
    `叉架 ×12 高 ${p.forkH} @ y ${LAY.forkY}(1.88~1.99)、z ±${LAY.forkZ}`);
  ok(paxles.length === 12 && paxles.every((ax) => near(ax.rotation.x, Math.PI / 2) && near(ax.geometry.parameters.height, p.axleL) && near(ax.position.y, p.y)),
    '夹送轮轴 ×12 长 0.05 沿 Z @ 轮心(自中面穿入叉架)');
  ok(springs.length === 12 && springs.every((sp) => near(sp.position.y, LAY.springY) && sp.geometry.type === 'TubeGeometry' && Math.abs(Math.abs(sp.position.z) - LAY.forkZ) < 1e-9),
    `压紧弹簧 ×12 TubeGeometry(真螺旋)@ y ${LAY.springY}(1.99~2.02)`);
  const spBox = new THREE.Box3().setFromBufferAttribute(springs[0].geometry.attributes.position);
  ok(spBox.max.y - spBox.min.y > 0.02 && spBox.max.x - spBox.min.x > 0.02, `弹簧几何包围盒 ${(spBox.max.x - spBox.min.x).toFixed(3)}×${(spBox.max.y - spBox.min.y).toFixed(3)}×${(spBox.max.z - spBox.min.z).toFixed(3)}(真螺旋空间占位)`);
  const beam = one('夹送悬梁'), bars = all('悬梁横担'), rods = all('夹送悬梁吊杆');
  ok(near(beam.geometry.parameters.width, f.len - 0.8) && near(beam.geometry.parameters.height, p.beamH) && near(beam.geometry.parameters.depth, p.beamD) && near(beam.position.y, p.beamY) && near(beam.position.z, 0),
    '夹送悬梁 5.2×0.08×0.12 @ (0, 2.06, 0)(单梁居中,旧为 z ±0.1 双梁)');
  ok(bars.length === 2 && bars.every((br2) => near(br2.geometry.parameters.depth, p.hangerBarLen) && near(Math.abs(br2.position.x), p.hangerX) && near(br2.position.y, p.beamY)),
    '悬梁横担 ×2 @ x ±2.4,长 1.10 跨 z ±0.55');
  ok(rods.length === 4 && rods.every((rd) => near(rd.geometry.parameters.height, tw.topY - p.beamY) && near(Math.abs(rd.position.z), tw.z) && near(Math.abs(rd.position.x), p.hangerX)),
    `吊杆 ×4 长 ${(tw.topY - p.beamY).toFixed(2)} @ x ±2.4、z ±${tw.z}(悬梁 → 顶纵梁)`);

  // 导向轮
  const gw = all('侧导向轮'), arms = all('导向轮支臂'), posts = all('导向轮立柱');
  ok(gw.length === 4 && arms.length === 4 && posts.length === 4 && arms.every((ar) => near(ar.geometry.parameters.depth, gl.armLen) && near(ar.position.y, LAY.armY))
    && posts.every((po) => near(po.geometry.parameters.height, LAY.postH) && near(po.position.y, LAY.postY)),
    `导向轮 ×4 + 支臂 ×4(长 ${gl.armLen} @ y ${LAY.armY}) + 立柱 ×4(高 ${LAY.postH} @ y ${LAY.postY})`);

  // 水箱/水泵
  const tankBox = one('清洗水箱'), lv = one('水箱液位管'), dr = one('排水阀'), hw = one('排水阀手轮');
  ok(near(tankBox.geometry.parameters.width, t.w) && near(tankBox.geometry.parameters.height, t.h) && near(tankBox.geometry.parameters.depth, t.d) && near(tankBox.position.y, t.h / 2),
    `清洗水箱 ${t.w}×${t.h}×${t.d}(保持原位)`);
  ok(near(lv.geometry.parameters.radiusTop, t.level.r) && near(lv.geometry.parameters.height, t.level.h) && near(lv.position.x, LAY.level.x) && near(lv.position.z, LAY.level.z),
    `液位管 φ0.032×0.50 @ (${LAY.level.x}, ${LAY.level.y}, ${LAY.level.z})(半嵌箱正面)`);
  ok(near(dr.geometry.parameters.height, t.drain.len) && near(dr.rotation.x, Math.PI / 2) && near(dr.position.y, 0.1) && near(dr.position.x, LAY.drain.x),
    `排水阀 φ0.056×0.10 沿 Z @ (${LAY.drain.x}, 0.10, ${LAY.drain.z})(箱底外凸)`);
  ok(near(hw.geometry.parameters.radius, t.drain.wheelR) && near(hw.position.z, LAY.drainWheelZ), `排水阀手轮 Torus r ${t.drain.wheelR} @ z ${LAY.drainWheelZ.toFixed(2)}`);
  const pBase = one('水泵座'), pBody = one('水泵体'), pCoup = one('联轴器护罩'), pFoot = one('水泵电机底脚'), pMotor = one('水泵电机');
  ok(near(pBase.geometry.parameters.width, pu.baseW) && near(pBase.position.x, pu.x) && near(pBase.position.y, 0.03),
    `水泵座 0.6×0.06×0.4 @ (${pu.x}, 0.03, ${pu.z}) 落地`);
  ok(near(pBody.geometry.parameters.radiusTop, pu.bodyR) && near(pBody.rotation.z, Math.PI / 2) && near(pBody.position.x, LAY.pumpBodyX) && near(pBody.position.y, LAY.pumpCenterY),
    `水泵体 φ0.26×0.12 沿 X @ x ${LAY.pumpBodyX}, y ${LAY.pumpCenterY}`);
  ok(near(pCoup.geometry.parameters.radiusTop, pu.couplingR) && near(pCoup.position.x, LAY.pumpCouplingX) && near(pCoup.rotation.z, Math.PI / 2),
    '联轴器护罩 φ0.10×0.06 沿 X @ x -1.0(泵体与电机之间)');
  ok(near(pFoot.geometry.parameters.height, pu.footH) && near(pFoot.position.y, LAY.pumpFootY) && near(pFoot.position.x, LAY.pumpMotorX),
    `电机底脚 0.18×0.03×0.16 @ y ${LAY.pumpFootY}(0.06~0.09 填泵座顶 → 电机底)`);
  ok(near(pMotor.geometry.parameters.radiusTop, pu.motorR) && near(pMotor.geometry.parameters.height, pu.motorL) && near(pMotor.rotation.z, Math.PI / 2) && near(pMotor.position.x, LAY.pumpMotorX),
    '水泵电机 φ0.20×0.26 沿 X @ x -0.85');

  // 电控柜
  const cabBox = one('电控柜柜体'), cabDoor = one('柜门'), hinges = all('柜门铰链'), handle = one('柜门把手'), nameplate = one('设备铭牌'), screen = one('触控屏'), lampBase = one('信号灯座'), lamps = all('三色信号灯');
  ok(near(cabBox.geometry.parameters.width, cab.w) && near(cabBox.position.x, cab.x) && near(cabBox.position.y, cab.h / 2),
    `电控柜柜体 ${cab.w}×${cab.h}×${cab.d} @ (${cab.x}, ${cab.h / 2}, ${cab.z})`);
  ok(near(cabDoor.geometry.parameters.width, cab.door.t) && near(cabDoor.geometry.parameters.height, cab.door.h) && near(cabDoor.geometry.parameters.depth, cab.door.w)
    && near(cabDoor.position.x, LAY.doorX) && near(cabDoor.position.y, cab.door.y),
    `柜门 0.02×1.56×0.72 @ (${LAY.doorX}, ${cab.door.y}, ${cab.z})(x 2.30~2.32 贴柜面)`);
  ok(hinges.length === 2 && hinges.every((hg) => near(hg.geometry.parameters.radiusTop, cab.hinge.r) && near(hg.position.x, LAY.hingeX) && near(hg.position.z, LAY.hingeZ)) && near(hinges[0].position.y, 0.3) && near(hinges[1].position.y, 1.4),
    '柜门铰链 ×2 φ0.024×0.08 @ y 0.30/1.40、z -1.83(门轴侧)');
  ok(near(handle.position.x, LAY.doorFront + cab.handle.t / 2) && near(handle.position.z, LAY.handleZ) && near(handle.position.y, cab.handle.y),
    `柜门把手 0.03×0.14×0.03 @ (${(LAY.doorFront + cab.handle.t / 2).toFixed(3)}, ${cab.handle.y}, ${LAY.handleZ})`);
  ok(near(nameplate.geometry.parameters.width, cab.nameplate.t) && near(nameplate.position.z, LAY.nameplateZ) && near(nameplate.position.y, cab.nameplate.y),
    `设备铭牌 0.006×0.08×0.16 @ (${(LAY.doorFront + cab.nameplate.t / 2).toFixed(3)}, ${cab.nameplate.y}, ${LAY.nameplateZ})`);
  ok(near(screen.position.x, 2.331) && near(screen.geometry.parameters.height, 0.24), '触控屏 0.02×0.24×0.34 @ x 2.331(门外 11 mm,不埋入门板)');
  ok(near(lampBase.geometry.parameters.height, cab.lampBase.h) && near(lampBase.position.y, LAY.lampBaseY) && near(lampBase.position.x, cab.x),
    `信号灯座 φ0.10×0.06 @ y ${LAY.lampBaseY}(1.70~1.76)`);
  ok(lamps.length === 3 && near(lamps[0].position.y, 1.8) && near(lamps[0].position.y - 0.04, LAY.lampBaseY + cab.lampBase.h / 2),
    '三色信号灯 ×3 首灯底 1.76 = 灯座顶');
  const glassMesh = one('中空线立式玻璃');
  ok(near(glassMesh.position.y, f.topY + VWASH.glass.h / 2) && near(glassMesh.position.x, 0), '立式玻璃底缘搁于输送轮顶 0.30(高 1.6 → 顶 1.90)');
}

console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function vwashLayout(cfg = VWASH)'), '导出布局纯函数 vwashLayout(cfg = VWASH)');
  ok(SRC.includes('wheelGeo.rotateX(Math.PI / 2);'), '夹送轮几何 rotateX(π/2) 固化轴向 Z(修旧轴系错位)');
  ok(!SRC.includes('wheel.rotation.x = Math.PI / 2'), '旧「wheel.rotation.x = Math.PI / 2」写法已删(否则与主循环 rotation.z 合成绕 Y 翻转)');
  ok(SRC.includes('function coilGeometry(') && SRC.includes('new THREE.TubeGeometry(curve, n, wire, 6, false)'), '真螺旋弹簧 coilGeometry 以 TubeGeometry 生成');
  ok(SRC.includes('addSprayFeed(root, mats, lay)') && SRC.includes("g.name = '喷淋供水管路'"), '喷淋供水管路组已挂载');
  const names = ['底架边梁', '底架横梁', '调整地脚', '输送轮轴', '输送轮轴承座', '刷辊上轴承座', '刷辊上轴承座', '喷淋上横管', '喷淋下引管', '泵出水横管', '泵出口立管',
    '风刀分配箱', '风刀供风立管', '夹送轮叉架', '夹送轮轴', '夹送轮压紧弹簧', '夹送悬梁', '悬梁横担', '夹送悬梁吊杆', '导向轮支臂', '导向轮立柱',
    '水箱液位管', '排水阀', '排水阀手轮', '水泵座', '水泵体', '联轴器护罩', '水泵电机底脚', '水泵电机', '柜门', '柜门铰链', '柜门把手', '设备铭牌', '信号灯座'];
  const missing = names.filter((n) => !SRC.includes(`'${n}'`));
  ok(missing.length === 0, `34 个新构件名称全部写入源码${missing.length ? ' 缺:' + missing.join(',') : ''}`);
  ok(SRC.includes('const lay = vwashLayout(VWASH)') && SRC.includes('addBase(root, mats, lay)'), '入口由 vwashLayout 统一派生布局');
  ok(SRC.includes('docs/modeling-provenance.md') && SRC.includes('joints.pinch') && SRC.includes('addPinchRolls'), '溯源注释/关节/函数名保持(旧守卫兼容)');
}

console.log('⑥ 构造输入变异(纯函数 + 真实构建,改配置 ⇒ 布局联动,finally 还原)');
{
  const tryMut = (mut, fn) => {
    const undo = [];
    for (const [k, v] of Object.entries(mut)) {
      const segs = k.split('.');
      let obj = VWASH;
      for (let i = 0; i < segs.length - 1; i += 1) obj = obj[segs[i]];
      const last = segs[segs.length - 1];
      undo.push({ obj, last, had: Object.prototype.hasOwnProperty.call(obj, last), old: obj[last] });
      obj[last] = v;
    }
    try { fn(); } finally {
      for (const rec of undo.reverse()) {
        if (rec.had) rec.obj[rec.last] = rec.old;
        else delete rec.obj[rec.last];
      }
    }
  };
  tryMut({ 'pinch.z': 0.03, 'pinch.springH': 0.05 }, () => {
    const l = vwashLayout(VWASH);
    ok(near(l.forkZ, 0.03 + p.h / 2 + p.forkT / 2) && near(l.forkTop, p.beamY - p.beamH / 2 - 0.05) && near(l.forkY, p.beamY - p.beamH / 2 - 0.05 - p.forkH / 2),
      `变异 pinch.z=0.03 / springH=0.05 ⇒ forkZ ${l.forkZ.toFixed(4)} / 叉架顶 ${l.forkTop.toFixed(3)} / 叉架心 ${l.forkY.toFixed(3)} 联动`);
  });
  tryMut({ 'rinse.z': 0.36, 'rinse.feedY': 1.02, 'pump.bodyR': 0.15 }, () => {
    const l = vwashLayout(VWASH);
    ok(near(l.feedZ1, -0.36) && near(l.feedLen, Math.abs(-0.36 - t.z)) && near(l.feedZc, (t.z - 0.36) / 2)
      && near(l.outY, pu.baseH + 0.30) && near(l.pumpRiserH, 1.02 - (pu.baseH + 0.30)),
      `变异 rinse.z=0.36 / feedY=1.02 / bodyR=0.15 ⇒ 下引管 ${l.feedZ0}→${l.feedZ1}、出口顶 ${l.outY.toFixed(3)}、立管长 ${l.pumpRiserH.toFixed(3)} 联动`);
  });
  tryMut({ 'conveyor.gap': 0.5, 'conveyor.start': -2.25 }, () => {
    const l = vwashLayout(VWASH);
    ok(l.rollerXs.length === 10 && near(l.rollerXs[0], -2.25) && near(l.rollerXs[9], -2.25 + 9 * 0.5) && near(l.rollerY, f.topY - c.r),
      `变异 conveyor.gap=0.5 / start=-2.25 ⇒ 10 轮 x ${l.rollerXs[0]}→${l.rollerXs[9]} 联动`);
  });
  tryMut({ 'cabinet.w': 1.0, 'cabinet.door.t': 0.03, 'tank.z': -1.2 }, () => {
    const l = vwashLayout(VWASH);
    ok(near(l.cabFront, cab.x + 0.5) && near(l.doorX, cab.x + 0.5 + 0.015) && near(l.screenX, cab.x + 0.5 + 0.03 + 0.011)
      && near(l.feedZ0, -1.2) && near(l.drain.z, -1.2 + t.d / 2 + t.drain.len / 2),
      `变异 cabinet.w=1.0 / door.t=0.03 / tank.z=-1.2 ⇒ 柜前 ${l.cabFront}、门心 ${l.doorX}、屏 ${l.screenX}、下引管起点 ${l.feedZ0} 联动`);
  });
  // 真实构建变异
  tryMut({ 'pinch.z': 0.026, 'pinch.y': 1.95, 'base.feetX': [-2.8, 0, 2.8] }, () => {
    const sc = new THREE.Scene();
    createVerticalWashing(sc);
    const cnt = {};
    let unnamed2 = 0;
    sc.traverse((o) => {
      if (!o.isMesh) return;
      let cur = o, skip2 = false;
      while (cur) { if (cur.name && (cur.name.includes('HMI 操作台') || cur.name.includes('就地按钮站'))) skip2 = true; cur = cur.parent; }
      if (skip2) return;
      if (!o.name) unnamed2 += 1; else cnt[o.name] = (cnt[o.name] || 0) + 1;
    });
    let wz = [];
    sc.traverse((o) => { if (o.isMesh && o.name === '夹送轮') wz.push(o); });
    ok(cnt['调整地脚'] === 6 && unnamed2 === 0, `真实构建变异 feetX 3 位 ⇒ 调整地脚 6 只(2 侧)、无未命名`);
    ok(wz.length === 12 && wz.every((w2) => near(w2.position.y, 1.95) && Math.abs(Math.abs(w2.position.z) - 0.026) < 1e-9),
      '真实构建变异 pinch.z=0.026 / y=1.95 ⇒ 12 夹送轮全体随新轮位落位');
    ok(cnt['夹送轮叉架'] === 12 && cnt['夹送轮压紧弹簧'] === 12, '叉架/弹簧仍 12 件(随轮位联动)');
  });
  const l2 = vwashLayout(VWASH);
  ok(near(l2.forkZ, LAY.forkZ) && near(l2.feedZ0, t.z) && near(l2.doorX, 2.31), '变异后配置已完整还原(forkZ/feedZ0/doorX 与初值一致)');
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
