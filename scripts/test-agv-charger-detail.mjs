// 第 15 轮守卫:AGV 充电站落位避让 + 构件补全 —— 齐平充电位板 / 接触电极条 / 基座 / 柜门 + 铰链 +
//   门把 + 散热百叶 / 急停按钮 / 铭牌 + 当心触电警示牌 / 吊环 / 背板 / 枪座(背板 + 下托 + 上钩) /
//   充电枪(枪头 + 握把 + 前端插针 + 握把底出线护套) / 弯垂充电缆 / 防撞柱 ×2;
//   并核对与北道减速带、西侧参观通道、AGV 车道标线带、AGV-02 车体、照明配电柜 lc-06 的净空。
// 覆盖:src/factory/equipment/agv-charger.js + src/config/factory-layout.js AGVCHARGER(纯函数 oracle +
//   node 直构 + 源码约束 + 构造输入变异 + 旧缺陷留证)
// 用法:node scripts/test-agv-charger-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { AGVCHARGER, AGV, SAFETY, STOCKYARD, ROADTRAFFIC, LIGHTING } from '../src/config/factory-layout.js';
import { AGV as AGV_VEH } from '../src/config/equipment-config.js';
import { createAgvCharger, chargerLayout, chargerState } from '../src/factory/equipment/agv-charger.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/agv-charger.js', import.meta.url), 'utf8');
const CFG_PATH = new URL('../src/config/factory-layout.js', import.meta.url);
const CFG_SRC = fs.readFileSync(CFG_PATH, 'utf8');
const g = AGVCHARGER.geom;
const d = AGVCHARGER.detail;
const LAY = chargerLayout(AGVCHARGER);

console.log('① 配置契约');
{
  ok(g.baseW === 0.9 && g.baseD === 1.6 && g.baseH === 0.008,
    `充电位板 0.9×1.6 m、厚 8 mm(齐平钢过渡板,非 16 cm 高台)`);
  ok(g.cabW === 0.9 && g.cabD === 0.5 && g.cabH === 1.9 && g.lampR > 0 && g.screenW > 0.4,
    `机柜 ${g.cabW}×${g.cabD}×${g.cabH} m / 状态灯 r=${g.lampR} / 数显屏 ${g.screenW}×${g.screenH}`);
  ok(d.padX === -0.24 && d.padZ === 0 && d.cabX === 2.3 && d.cabZ === -2.0,
    `落位重排参数:充电板中心 (${d.padX}, ${d.padZ})、机柜中心 (${d.cabX}, ${d.cabZ})(相对落位点)`);
  ok(d.electrode.n === 2 && d.electrode.len === 0.8 && d.electrode.h === 0.008 && d.electrode.z === 0.46,
    `接触电极条 ×2:0.8×0.04 m、厚 8 mm、z=±${d.electrode.z}`);
  ok(d.holster.lipW === 0.12 && d.holster.hookW === 0.06 && d.holster.hookGap === 0.002,
    `枪座:下托宽 ${d.holster.lipW} ≥ 枪头宽 ${d.gun.headW}(全宽承托)、上钩宽 ${d.holster.hookW}、压顶间隙 ${d.holster.hookGap * 1000} mm`);
  ok(!('hookY' in d.holster) && !('srX' in d.gun) && !('srY' in d.gun),
    '上钩/护套位置改由枪头/握把几何派生(旧写死 hookY/srX/srY 已移除)');
  ok(d.gun.pinL === 0.045 && d.gun.pinR === 0.016 && d.gun.pinY === 1.09,
    `插针 φ${d.gun.pinR * 2}×${d.gun.pinL} m、y=${d.gun.pinY}(位于枪头前面而非穿透下托)`);
  ok(d.cable.r === 0.02 && d.cable.sagY === 0.26 && d.gun.srH === 0.05,
    `充电缆 φ${d.cable.r * 2} m、下垂弧控制点 y=${d.cable.sagY}、握把底护套长 ${d.gun.srH}`);
  ok(d.bollard.dx === 0.52 && d.bollard.dz === 0.4 && d.bollard.h === 0.74,
    `防撞柱 ×2:高 ${d.bollard.h} m、x=±${d.bollard.dx}、柜前 +${d.bollard.dz} m`);
  ok(d.plinth.w === 0.96 && d.plinth.h === 0.1 && d.louver.n === 6 && d.lift.x === 0.3,
    `基座 ${d.plinth.w}×${d.plinth.d}×${d.plinth.h} / 百叶 ×${d.louver.n} / 吊环 x=±${d.lift.x}`);
  ok(CFG_SRC.includes('baseH: 0.008') && !CFG_SRC.includes('baseH: 0.16'),
    '配置源码:baseH 0.16 → 0.008(旧高台值已移除)');
  ok(CFG_SRC.includes('cabX: 2.3, cabZ: -2.0') && !CFG_SRC.includes('cabZ: -1.35'),
    '配置源码:cabX/cabZ 重排(旧 cabZ -1.35 北移版已替换)');
}

console.log('② chargerLayout 纯函数 oracle(独立按配置推导)');
{
  const cx = d.cabX, cz = d.cabZ, halfW = g.cabW / 2, halfD = g.cabD / 2;
  ok(near(LAY.pad.x, -0.24) && near(LAY.pad.z, 0) && near(LAY.pad.w, 0.9) && near(LAY.pad.d, 1.6) && near(LAY.pad.top, 0.008),
    `pad = {x:${LAY.pad.x}, z:${LAY.pad.z}, w:${LAY.pad.w}, d:${LAY.pad.d}, top:${LAY.pad.top}}`);
  const backZ = cz - halfD, frontZ = cz + halfD;
  ok(near(LAY.cabX, 2.3) && near(LAY.cabZ, -2.0) && near(LAY.backZ, -2.25) && near(LAY.frontZ, -1.75),
    `机柜中心 (${LAY.cabX}, ${LAY.cabZ}),柜北面 ${LAY.backZ} / 南面 ${LAY.frontZ}`);
  ok(near(LAY.plinthTop, 0.1) && near(LAY.bodyY, 1.05) && near(LAY.cabTopY, 2.0),
    `基座顶 0.1 / 柜体中心 y=1.05 / 柜顶 2.0`);
  const doorZ = frontZ + d.door.t / 2 + 0.001, doorFrontZ = doorZ + d.door.t / 2, doorY = d.door.y0 + d.door.h / 2;
  ok(near(LAY.doorY, 0.96) && near(LAY.doorZ, -1.739) && near(LAY.doorFrontZ, -1.729),
    `柜门中心 y=${LAY.doorY}, z=${LAY.doorZ} 正面 z=${LAY.doorFrontZ}`);
  const hingeX = cx - d.door.w / 2 - d.hinge.dx;
  ok(LAY.hinges.length === 2 && LAY.hinges.every((h, i) => near(h.x, hingeX) && near(h.y, doorY + (i ? d.hinge.dy : -d.hinge.dy)) && near(h.z, doorZ)),
    `铰链 ×2 @ x=${hingeX}, y=${doorY - d.hinge.dy}/${doorY + d.hinge.dy}(门左缘,在门高 ${d.door.y0}..${d.door.y0 + d.door.h} 内)`);
  ok(near(LAY.lock.x, cx + d.lock.x) && near(LAY.lock.y, d.lock.y) && near(LAY.lock.z, doorFrontZ + d.lock.t / 2),
    `门把 (${LAY.lock.x.toFixed(3)}, ${LAY.lock.y}, ${LAY.lock.z.toFixed(4)}) 贴柜门正面右缘`);
  const louverOk = LAY.louvers.length === d.louver.n && LAY.louvers.every((l, i) => near(l.x, cx + d.louver.x) && near(l.y, d.louver.y0 + i * d.louver.gap) && near(l.z, doorFrontZ + d.louver.d / 2));
  ok(louverOk && near(LAY.louvers[0].y, 0.34) && near(LAY.louvers[5].y, 0.565),
    `散热百叶 ×${LAY.louvers.length}:x=${(cx + d.louver.x).toFixed(2)}, y ${LAY.louvers[0].y}→${LAY.louvers[5].y}(步距 ${d.louver.gap}),贴门面`);
  const scrY = LAY.plinthTop + g.cabH * 0.62;
  ok(near(LAY.screen.x, cx) && near(LAY.screen.y, scrY) && near(LAY.screen.z, doorFrontZ + 0.011) && near(LAY.screen.w, 0.52) && near(LAY.screen.h, 0.3) && near(LAY.screen.t, 0.02),
    `数显屏 (${LAY.screen.x}, ${LAY.screen.y.toFixed(3)}, ${LAY.screen.z.toFixed(4)}) ${LAY.screen.w}×${LAY.screen.h}`);
  ok(near(LAY.estop.x, cx + d.estop.x) && near(LAY.estop.y, d.estop.y) && near(LAY.estop.baseZ, doorFrontZ + d.estop.baseH / 2) && near(LAY.estop.headZ, doorFrontZ + d.estop.baseH + d.estop.headH / 2),
    `急停 (${LAY.estop.x}, ${LAY.estop.y}):底圈 z=${LAY.estop.baseZ.toFixed(4)} → 蘑菇头 z=${LAY.estop.headZ.toFixed(4)}(轴沿 Z 凸出门面)`);
  ok(near(LAY.plate.x, cx + d.plate.x) && near(LAY.warn.x, cx + d.warn.x) && near(LAY.bolt.z, doorFrontZ + d.warn.t + 0.003) && near(LAY.plate.z, doorFrontZ + d.plate.t / 2),
    `铭牌 x=${LAY.plate.x.toFixed(2)} / 警示牌 x=${LAY.warn.x.toFixed(2)} / 闪电标凸出警示牌面 3 mm(z=${LAY.bolt.z.toFixed(4)})`);
  ok(LAY.lamps.length === 3 && LAY.lamps.every((l, i) => near(l.x, cx - 0.12 + i * 0.12) && near(l.y, LAY.cabTopY - 0.14) && near(l.z, frontZ + 0.02)),
    `三色灯 ×3 @ x = ${LAY.lamps.map((l) => l.x.toFixed(2)).join('/')}, y=${LAY.lamps[0].y}(柜顶下 0.14)`);
  ok(LAY.liftRings.length === 2 && near(LAY.liftRings[0].x, cx - d.lift.x) && near(LAY.liftRings[1].x, cx + d.lift.x) && near(LAY.liftRings[0].y, LAY.cabTopY + d.lift.r) && near(LAY.liftRings[0].z, cz),
    `吊环 ×2 @ x=${LAY.liftRings[0].x.toFixed(2)}/${LAY.liftRings[1].x.toFixed(2)}, y=${LAY.liftRings[0].y}(环底 ${LAY.liftRings[0].y - d.lift.r} = 柜顶)`);
  const hz = cz + d.holster.zOff;
  ok(near(hz, -1.95) && near(LAY.holster.back.x, cx + halfW + d.holster.backW / 2) && near(LAY.holster.lip.x, cx + halfW + d.holster.lipW / 2) && near(LAY.holster.hook.x, cx + halfW + d.holster.hookW / 2),
    `枪座 z=${hz}:背板 x=${LAY.holster.back.x.toFixed(2)} / 下托 x=${LAY.holster.lip.x.toFixed(2)} / 上钩 x=${LAY.holster.hook.x.toFixed(2)}`);
  ok(near(LAY.holster.lip.top, 0.99) && near(LAY.gun.head.bottom, 0.99) && near(LAY.gun.head.top, 1.15),
    `枪头底 ${LAY.gun.head.bottom} = 下托顶 ${LAY.holster.lip.top}(实承托,零悬空)`);
  ok(near(LAY.holster.hook.y, 1.162) && near(LAY.holster.hook.y - d.holster.lipT / 2 - LAY.gun.head.top, d.holster.hookGap),
    `上钩 y=${LAY.holster.hook.y}:钩底 ${(LAY.holster.hook.y - d.holster.lipT / 2).toFixed(3)} = 枪头顶 ${LAY.gun.head.top} + ${d.holster.hookGap} m`);
  ok(near(LAY.gun.head.x, 2.815) && near(LAY.gun.z, hz) && near(LAY.gun.head.w, 0.085) && near(LAY.gun.head.d, 0.1),
    `枪头 (${LAY.gun.head.x}, ${LAY.gun.head.y}, ${LAY.gun.z}) ${LAY.gun.head.w}×${LAY.gun.head.h}×${LAY.gun.head.d}`);
  const lipL = LAY.holster.lip.x - LAY.holster.lip.w / 2, lipR = LAY.holster.lip.x + LAY.holster.lip.w / 2;
  const headL = LAY.gun.head.x - LAY.gun.head.w / 2, headR = LAY.gun.head.x + LAY.gun.head.w / 2;
  ok(lipL <= headL + 1e-9 && lipR >= headR - 1e-9 && near(lipL, cx + halfW),
    `下托 x∈[${lipL.toFixed(3)}, ${lipR.toFixed(3)}] 全宽覆盖枪头 x∈[${headL.toFixed(4)}, ${headR.toFixed(4)}](西端接背板/柜侧 x=${cx + halfW})`);
  const hookL = LAY.holster.hook.x - LAY.holster.hook.w / 2, hookR = LAY.holster.hook.x + LAY.holster.hook.w / 2;
  ok(near(hookL, cx + halfW) && hookR > headL + 0.02 && hookR < headR, `上钩 x∈[${hookL.toFixed(3)}, ${hookR.toFixed(3)}] 自柜侧搭过枪头顶部左侧 ${(hookR - headL).toFixed(3)} m(不与右侧护套干涉)`);
  ok(near(LAY.gun.grip.x, 2.885) && near(LAY.gun.grip.rotZ, 0.3) && near(LAY.gun.grip.y, 1.04),
    `握把 (${LAY.gun.grip.x}, ${LAY.gun.grip.y}) 绕 Z 转 ${LAY.gun.grip.rotZ} rad`);
  const headFront = hz + d.gun.headD / 2;
  ok(near(LAY.gun.pin.x, LAY.gun.head.x) && near(LAY.gun.pin.y, 1.09) && near(LAY.gun.pin.z - d.gun.pinL / 2, headFront) && near(LAY.gun.pin.r, 0.016),
    `插针自枪头前面 z=${headFront}(自 ${(LAY.gun.pin.z - d.gun.pinL / 2).toFixed(4)} 伸至 ${(LAY.gun.pin.z + d.gun.pinL / 2).toFixed(4)},轴沿 +Z)`);
  const pinBot = LAY.gun.pin.y - LAY.gun.pin.r, pinTop = LAY.gun.pin.y + LAY.gun.pin.r;
  ok(pinBot > LAY.holster.lip.top + 0.05 && pinTop < LAY.holster.hook.y - d.holster.lipT / 2,
    `插针 y∈[${pinBot.toFixed(3)}, ${pinTop.toFixed(3)}] 高于下托顶 ${LAY.holster.lip.top} 且低于上钩底(不穿托、不顶钩)`);
  const sinG = Math.sin(d.gun.gripRot), cosG = Math.cos(d.gun.gripRot);
  const gb = { x: cx + d.gun.gripX + (d.gun.gripH / 2) * sinG, y: d.gun.gripY - (d.gun.gripH / 2) * cosG };
  const sl = { x: gb.x + (d.gun.srH / 2) * sinG, y: gb.y - (d.gun.srH / 2) * cosG };
  const tip = { x: gb.x + d.gun.srH * sinG, y: gb.y - d.gun.srH * cosG };
  ok(near(gb.x, 2.907164, 1e-5) && near(gb.y, 0.96835, 1e-5) && near(LAY.gun.sleeve.x, sl.x) && near(LAY.gun.sleeve.y, sl.y) && near(LAY.gun.sleeve.rotZ, d.gun.gripRot),
    `出线护套位于握把底端(${sl.x.toFixed(4)}, ${sl.y.toFixed(4)}),沿握把轴续接(rotZ=${LAY.gun.sleeve.rotZ})`);
  ok(near(LAY.gun.sleeveTip.x, tip.x) && near(LAY.gun.sleeveTip.y, tip.y) && near(tip.x, 2.92194, 1e-5) && near(tip.y, 0.920583, 1e-5),
    `护套末端(缆线接入点)(${tip.x.toFixed(4)}, ${tip.y.toFixed(4)})`);
  ok(near(LAY.gland.x, cx + halfW + d.cable.glandH / 2) && near(LAY.gland.y, 0.32) && near(LAY.gland.z, cz + d.cable.glandZOff),
    `侧出线接头 (${LAY.gland.x}, ${LAY.gland.y}, ${LAY.gland.z}) 贴柜体右侧板 x=${cx + halfW}`);
  const cp = LAY.cablePts;
  ok(cp.length === 5 && near(cp[0][0], cx + halfW + d.cable.glandH) && near(cp[0][1], 0.32) && near(cp[0][2], -2.08)
    && near(cp[1][1], d.cable.sagY) && near(cp[2][1], 0.4) && near(cp[3][1], 0.78)
    && near(cp[4][0], tip.x) && near(cp[4][1], tip.y),
    `充电缆 5 控制点:接头外端 (${cp[0][0].toFixed(2)}, ${cp[0][1]}, ${cp[0][2]}) → 下垂 ${cp[1][1]} → 爬升 → 护套末端 (${cp[4][0].toFixed(3)}, ${cp[4][1].toFixed(3)})`);
  ok(LAY.bollards.length === 2 && near(LAY.bollards[0].x, 1.78) && near(LAY.bollards[1].x, 2.82) && near(LAY.bollards[0].z, -1.6) && near(LAY.bollards[0].y, 0.37) && near(LAY.bollards[0].capY, 0.74),
    `防撞柱 ×2 @ (1.78, -1.6) / (2.82, -1.6),柱高 0.74`);
  ok(LAY.electrodes.length === 2 && near(LAY.electrodes[0].x, -0.24) && near(LAY.electrodes[0].z, -0.46) && near(LAY.electrodes[1].z, 0.46) && near(LAY.electrodes[0].y, 0.012) && near(LAY.electrodes[0].len, 0.8),
    `电极条 ×2 @ (-0.24, 0.012, ±0.46),长 0.8`);
}

console.log('③ 与现场既有设施的净空(独立取 AGV/SAFETY/ROADTRAFFIC/STOCKYARD/LIGHTING 配置)');
{
  const P = AGVCHARGER.pos;
  const padW = LAY.pad.w;
  const padWest = P.x + LAY.pad.x - padW / 2;
  const padEast = P.x + LAY.pad.x + padW / 2;
  // 北道减速带(ROADTRAFFIC,ry=π/2 → 长边沿 Z,length 沿 X)
  const bump = ROADTRAFFIC.speedBump;
  const bp = bump.points.find((p) => p.name && p.name.includes('北道'));
  const bpCos = Math.abs(Math.cos(bp.ry));
  const bumpHalfX = bpCos < 1e-6 ? bump.length / 2 : bump.width / 2;
  const bumpEast = bp.pos.x + bumpHalfX;
  ok(near(bp.pos.x, -46) && near(bp.pos.z, -25) && near(bumpEast, -45.825, 1e-9),
    `北道减速带位于 x=${bp.pos.x}、顶高 ${bump.height} m,东缘 x=${bumpEast}`);
  ok(padWest - bumpEast >= 0.05,
    `充电板西缘 ${padWest.toFixed(3)} 让开减速带东缘 ${bumpEast}(净空 ${(padWest - bumpEast).toFixed(3)} m)`);
  // 西侧参观通道绿带(SAFETY.lanes,纵向 x±w/2)
  const lane = SAFETY.lanes.find((l) => l.name && l.name.includes('西侧'));
  const walkW = lane.x - lane.w / 2, walkE = lane.x + lane.w / 2;
  ok(near(lane.x, -44) && near(walkW, -44.65) && near(walkE, -43.35),
    `西侧参观通道 x∈[${walkW}, ${walkE}](宽 ${lane.w} m)`);
  ok(walkW - padEast >= 0.05,
    `充电板东缘 ${padEast.toFixed(3)} 让开参观通道西缘 ${walkW}(净空 ${(walkW - padEast).toFixed(3)} m)`);
  // AGV 车道标线带(北道 z=-25,半宽 AGV.halfWidth)
  const laneNorth = P.z - AGV.halfWidth;
  const cabSouth = Math.max(
    P.z + LAY.cabZ + d.plinth.d / 2,
    P.z + LAY.estop.headZ + d.estop.headH / 2,
    P.z + LAY.screen.z + LAY.screen.t / 2,
  );
  ok(near(laneNorth, -26.5), `北道 3 m 标线带北缘 z=${laneNorth}`);
  ok(laneNorth - cabSouth >= 0.15,
    `机柜最南挑出点(急停蘑菇头/基座)z=${cabSouth.toFixed(3)} 在标线带北缘 ${laneNorth} 以北 ${(laneNorth - cabSouth).toFixed(3)} m`);
  // 机柜/防撞柱 vs 参观通道东缘
  const plinthW = P.x + LAY.cabX - d.plinth.w / 2;
  ok(plinthW - walkE >= 0.15, `柜基座西缘 ${plinthW.toFixed(3)} 在参观通道东缘 ${walkE} 以东 ${(plinthW - walkE).toFixed(3)} m`);
  const bW = LAY.bollards[0];
  ok(bW.x - d.bollard.bandR - walkE >= 0.05, `西防撞柱西缘 ${(bW.x - d.bollard.bandR).toFixed(3)} 在参观通道东缘 ${walkE} 以东 ${(bW.x - d.bollard.bandR - walkE).toFixed(3)} m`);
  const bSouthW = P.z + bW.z + d.bollard.bandR;
  ok(laneNorth - bSouthW >= 0.03, `防撞柱南缘 z=${bSouthW.toFixed(3)} 在标线带北缘 ${laneNorth} 以北 ${(laneNorth - bSouthW).toFixed(3)} m`);
  const plinthSouth = LAY.cabZ + d.plinth.d / 2;
  const bNorthW = P.z + bW.z - d.bollard.bandR;
  ok(bNorthW - (P.z + plinthSouth) >= 0.04, `防撞柱北缘 z=${bNorthW.toFixed(3)} 与柜基座南缘 z=${(P.z + plinthSouth).toFixed(3)} 净距 ${(P.z + plinthSouth - bNorthW).toFixed(3)} m`);
  // 原片堆场标线区(STOCKYARD: x=-49,length=8,axis=x → 东缘 -45)
  const stockEast = STOCKYARD.x + STOCKYARD.length / 2;
  ok(near(stockEast, -45) && plinthW - stockEast >= 0.5, `柜基座西缘 ${plinthW.toFixed(2)} 在原片堆场标线区东缘 ${stockEast} 以东 ${(plinthW - stockEast).toFixed(2)} m(不与堆场标线重叠)`);
  // AGV-02 车体(z=-25 居中,宽 AGV_VEH.body.wid)
  const bodyHalf = AGV_VEH.body.wid / 2;
  const bodyNorth = P.z - bodyHalf;
  ok(near(bodyHalf, 0.575) && (bodyNorth - bSouthW) >= 0.9,
    `AGV-02 车体北侧 z=${bodyNorth},至最近障碍(防撞柱南缘 ${bSouthW.toFixed(3)})净距 ${(bodyNorth - bSouthW).toFixed(3)} m(> 0.9 m)`);
  // AGV 车轮/车底 vs 充电板 + 电极条
  const elecTop = g.baseH + d.electrode.h;
  ok(near(elecTop, 0.016) && AGV_VEH.body.ground - elecTop >= 0.1,
    `电极顶面 ${elecTop.toFixed(3)} < AGV 车底 ${AGV_VEH.body.ground}(净空 ${(AGV_VEH.body.ground - elecTop).toFixed(3)} m)`);
  ok(g.baseH / AGV_VEH.wheels.driveR <= 0.1,
    `充电板厚 ${g.baseH} m 仅驱动轮半径 ${AGV_VEH.wheels.driveR} 的 ${(g.baseH / AGV_VEH.wheels.driveR * 100).toFixed(1)}%(车轮轻碾,不再整轮陷入)`);
  ok(LAY.pad.d / 2 >= AGV_VEH.wheels.driveZ + AGV_VEH.wheels.driveW / 2 && LAY.electrodes.every((e) => Math.abs(e.z) + e.w / 2 < AGV_VEH.wheels.driveZ - AGV_VEH.wheels.driveW / 2),
    `板宽 ${LAY.pad.d} m 覆盖轮距 ±${AGV_VEH.wheels.driveZ}±${AGV_VEH.wheels.driveW / 2};电极条外缘 z=±${(d.electrode.z + d.electrode.w / 2).toFixed(2)} 在驱动轮内缘 ±${(AGV_VEH.wheels.driveZ - AGV_VEH.wheels.driveW / 2).toFixed(3)} 内侧(轮不压电极)`);
  // 照明配电柜 lc-06(与旧机柜同位)
  const lc = LIGHTING.cabinets.find((c) => c.id === 'lc-06');
  const lcX0 = lc.pos.x - 0.3, lcX1 = lc.pos.x + 0.3, lcZ0 = lc.pos.z - 0.1, lcZ1 = lc.pos.z + 0.1;
  const cabX0 = P.x + LAY.cabX - g.cabW / 2, cabX1 = P.x + LAY.cabX + g.cabW / 2;
  const cabZ1 = P.z + LAY.cabZ + g.cabD / 2;
  ok(lc.pos.x === -45 && lc.pos.z === -25 && (cabX0 - lcX1) >= 1.0 && (lcZ0 - cabZ1) >= 1.0,
    `机柜与照明配电柜 lc-06 (${lc.pos.x}, ${lc.pos.z}) 双向分离:x 向 ${(cabX0 - lcX1).toFixed(2)} m、z 向 ${(lcZ0 - cabZ1).toFixed(2)} m`);
  // 充电状态联动仍成立(起点/过站)
  const s0 = chargerState(-45, -25, AGVCHARGER), s1 = chargerState(-49, -25, AGVCHARGER), s2 = chargerState(-41, -25, AGVCHARGER);
  ok(s0.charging === 1 && s1.charging === 1 && s2.charging === 1, `AGV-02 过站区段 x∈[-49,-41] 均在联动半径内(起点 ${s0.dist} m / 西端 ${s1.dist} m / 废料支线口 ${s2.dist} m)`);
  // 旧缺陷留证
  const oldBaseW = 2.2, oldBaseH = 0.16, oldCab = { x0: -45.45, x1: -44.55, z0: -25.25, z1: -24.75, top: 1.9 };
  const oldPad = { x0: -45 - oldBaseW / 2, x1: -45 + oldBaseW / 2 };
  ok(oldPad.x0 < bumpEast && oldPad.x1 > walkW,
    `旧缺陷:2.2 m 台面 x∈[${oldPad.x0}, ${oldPad.x1}] 同时压入减速带 ${(bumpEast - oldPad.x0).toFixed(3)} m 与参观通道 ${(oldPad.x1 - walkW).toFixed(3)} m`);
  ok(oldBaseH >= AGV_VEH.body.ground && oldBaseH > elecTop * 5,
    `旧缺陷:台高 ${oldBaseH} m = 车底 ${AGV_VEH.body.ground} m(车底刮台、车轮陷入 ${(oldBaseH / AGV_VEH.wheels.driveR * 100).toFixed(0)}% 轮径)`);
  const agvBody = { x0: -45 - AGV_VEH.body.len / 2, x1: -45 + AGV_VEH.body.len / 2, z0: -25 - bodyHalf, z1: -25 + bodyHalf };
  ok(oldCab.x0 > agvBody.x0 && oldCab.x1 < agvBody.x1 && oldCab.z0 > agvBody.z0 && oldCab.z1 < agvBody.z1,
    `旧缺陷:旧机柜占地 x∈[${oldCab.x0}, ${oldCab.x1}] z∈[${oldCab.z0}, ${oldCab.z1}] 完全落在 AGV-02 起点车体 x∈[${agvBody.x0}, ${agvBody.x1}] z∈[${agvBody.z0}, ${agvBody.z1}] 内(实体互穿)`);
  ok(Math.min(oldCab.x1, lcX1) - Math.max(oldCab.x0, lcX0) > 0 && Math.min(oldCab.z1, lcZ1) - Math.max(oldCab.z0, lcZ0) > 0 && oldCab.top > 1.6,
    `旧缺陷:旧机柜(y 0..${oldCab.top})与 lc-06 壁挂柜(y 1.6..2.4)在 x/z 双向重叠(重叠高 ${(oldCab.top - 1.6).toFixed(2)} m)`);
  const oldPinThrough = 0.99 - 0.925; // 旧插针底 0.925 穿出下托底 0.97 并下垂
  ok(oldPinThrough > 0 && LAY.gun.pin.y - LAY.gun.pin.r > LAY.holster.lip.top,
    `旧缺陷:旧插针 y 0.925..0.985 穿透下托(y 0.97..0.99)下垂 ${(0.97 - 0.925).toFixed(3)} m;新插针改枪头前伸,高于下托顶`);
}

console.log('④ node 直构逐件核对(名称 × 数量 × 几何 × 落位)');
const scene = new THREE.Scene();
const api = createAgvCharger(scene);
const named = {};
let unnamed = 0;
api.root.traverse((o) => {
  if (!o.isMesh) return;
  if (!o.name) unnamed += 1;
  else (named[o.name] ||= []).push(o);
});
const one = (n) => (named[n] && named[n].length === 1 ? named[n][0] : null);
const all = (n) => named[n] || [];
{
  const expect = {
    '充电位基座': 1, '充电位警示边框': 8, '充电位对位引导线': 2, '充电接触电极条': 2,
    '充电机柜基座': 1, '充电机柜柜体': 1, '充电机柜背板': 1, '柜门': 1, '柜门铰链': 2, '柜门把手': 1,
    '散热百叶': 6, '充电状态屏': 1, '急停按钮底座': 1, '急停按钮': 1, '设备铭牌': 1, '当心触电警示牌': 1,
    '警示牌闪电标': 1, '柜顶吊环': 2, '充电待机状态灯': 1, '充电中状态灯': 1, '充电故障状态灯': 1,
    '充电枪座背板': 1, '充电枪座下托': 1, '充电枪座上钩': 1, '充电枪枪头': 1, '充电枪握把': 1, '充电枪插针': 1,
    '充电枪出线护套': 1, '充电缆出线接头': 1, '充电缆': 1, '防撞柱': 2, '防撞柱反光带': 4, '防撞柱柱帽': 2,
  };
  const keys = Object.keys(expect);
  ok(unnamed === 0, '无未命名网格(全部构件可巡检)');
  ok(keys.every((k) => all(k).length === expect[k]) && Object.keys(named).length === keys.length,
    `33 类构件计数全中,共 ${Object.values(expect).reduce((a, b) => a + b, 0)} 个 Mesh`);
  ok(api.root.name === 'AGV 充电站' && near(api.root.position.x, -45) && near(api.root.position.y, 0) && near(api.root.position.z, -25),
    `root ${api.root.name} 落位 (${api.root.position.x}, ${api.root.position.y}, ${api.root.position.z})`);
  ok(['lampReady', 'lampCharging', 'lampFault', 'screen'].every((k) => api.joints[k] && api.joints[k].isMesh && api.joints[k].name),
    'joints 4 件齐备(待机/充电/故障灯 + 数显屏,main.js 联动接口不变)');
  const jointsOk = api.joints.lampReady.name === '充电待机状态灯' && api.joints.lampCharging.name === '充电中状态灯'
    && api.joints.lampFault.name === '充电故障状态灯' && api.joints.screen.name === '充电状态屏';
  ok(jointsOk, 'joints 指向对应命名网格');
  let nonFinite = 0;
  api.root.traverse((o) => { if (![o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite)) nonFinite += 1; });
  ok(nonFinite === 0, '全体节点位置/旋转有限(无 NaN)');
}
{
  const b = one('充电位基座');
  const bp = b.geometry.parameters;
  ok(near(bp.width, 0.9) && near(bp.height, 0.008) && near(bp.depth, 1.6) && near(b.position.x, -0.24) && near(b.position.y, 0.004) && near(b.position.z, 0),
    `充电位基座 Box(${bp.width}, ${bp.height}, ${bp.depth}) @ (-0.24, 0.004, 0)(顶面 y=0.008)`);
  const borders = all('充电位警示边框');
  const yPaint = g.baseH + 0.003 / 2;
  ok(borders.every((m) => near(m.position.y, yPaint) && near(m.geometry.parameters.height, 0.003)),
    `警示边框 ×${borders.length} 贴板面(y=${yPaint.toFixed(4)},厚 3 mm)`);
  const bx = borders.filter((m) => m.geometry.parameters.width > m.geometry.parameters.depth);
  const bz = borders.filter((m) => m.geometry.parameters.depth > m.geometry.parameters.width);
  const corners = borders.filter((m) => near(m.geometry.parameters.width, 0.06) && near(m.geometry.parameters.depth, 0.06));
  ok(bx.length === 2 && bz.length === 2 && corners.length === 4
    && bx.every((m) => near(m.geometry.parameters.width, 0.78) && near(Math.abs(m.position.z), 0.77) && near(m.position.x, -0.24))
    && bz.every((m) => near(m.geometry.parameters.depth, 1.48) && near(Math.abs(m.position.x + 0.24), 0.42) && near(m.position.z, 0)),
    '边框构成:2×X 条(0.78) + 2×Z 条(1.48) + 4 角块(0.06),均布在 0.9×1.6 板面四周(无重叠)');
  const guides = all('充电位对位引导线');
  ok(guides.length === 2 && guides.some((m) => near(m.geometry.parameters.width, 0.45) && near(m.geometry.parameters.depth, 0.045))
    && guides.some((m) => near(m.geometry.parameters.width, 0.045) && near(m.geometry.parameters.depth, 0.8))
    && guides.every((m) => near(m.position.x, -0.24) && near(m.position.z, 0) && near(m.position.y, yPaint)),
    '对位引导线 ×2:十字线 0.45×0.045 / 0.045×0.8,居中板面 x=-0.24');
  const es = all('充电接触电极条');
  ok(es.length === 2 && es.every((e) => near(e.geometry.parameters.width, 0.8) && near(e.geometry.parameters.height, 0.008) && near(e.geometry.parameters.depth, 0.04) && near(e.position.x, -0.24) && near(e.position.y, 0.012))
    && near(Math.abs(es[0].position.z), 0.46) && near(Math.abs(es[1].position.z), 0.46) && es[0].position.z * es[1].position.z < 0,
    '电极条 ×2:0.8×0.008×0.04,顶面 y=0.016,分列 z=±0.46(铜质)');
  const em = es[0].material;
  ok(em.color && em.color.getHex() === d.copper && em.metalness > 0.7, `电极材质紫铜 #${em.color.getHex().toString(16)}(metalness ${em.metalness})`);
}
{
  const plinth = one('充电机柜基座'), body = one('充电机柜柜体'), back = one('充电机柜背板'), door = one('柜门');
  ok(near(plinth.geometry.parameters.width, 0.96) && near(plinth.geometry.parameters.height, 0.1) && near(plinth.geometry.parameters.depth, 0.56) && near(plinth.position.x, 2.3) && near(plinth.position.y, 0.05) && near(plinth.position.z, -2.0),
    '机柜基座 0.96×0.1×0.56 @ (2.3, 0.05, -2.0)');
  ok(near(body.geometry.parameters.width, 0.9) && near(body.geometry.parameters.height, 1.9) && near(body.geometry.parameters.depth, 0.5) && near(body.position.x, 2.3) && near(body.position.y, 1.05) && near(body.position.z, -2.0) && near(body.position.y - 0.95, 0.1),
    '柜体 0.9×1.9×0.5 @ (2.3, 1.05, -2.0),底面 = 基座顶 0.1');
  ok(near(back.geometry.parameters.width, 0.774) && near(back.geometry.parameters.height, 1.71) && near(back.position.x, 2.3) && near(back.position.y, 1.07) && near(back.position.z, -2.261) && near(back.position.z - 0.01, -2.271),
    '背板 0.774×1.71×0.02 @ (2.3, 1.07, -2.261):贴柜体北面外凸 1 mm(旧侧板嵌在柜内不可见)');
  ok(near(door.geometry.parameters.width, 0.74) && near(door.geometry.parameters.height, 1.52) && near(door.geometry.parameters.depth, 0.02) && near(door.position.x, 2.3) && near(door.position.y, 0.96) && near(door.position.z, -1.739),
    '柜门 0.74×1.52×0.02 @ (2.3, 0.96, -1.739)(y 0.2..1.72,底面高于柜底 0.1)');
  const hs = all('柜门铰链');
  ok(hs.length === 2 && hs.every((h) => near(h.geometry.parameters.radiusTop, 0.012) && near(h.geometry.parameters.height, 0.1) && near(h.position.x, 1.92) && near(h.position.z, -1.739))
    && near(Math.min(...hs.map((h) => h.position.y)), 0.41) && near(Math.max(...hs.map((h) => h.position.y)), 1.51),
    '铰链 ×2 @ x=1.92(门左缘 -0.37 - 0.01), y=0.41/1.51(在门高内,轴贴门缝)');
  const lock = one('柜门把手');
  ok(near(lock.geometry.parameters.width, 0.03) && near(lock.geometry.parameters.height, 0.12) && near(lock.geometry.parameters.depth, 0.025) && near(lock.position.x, 2.61) && near(lock.position.y, 0.8) && near(lock.position.z - 0.0125, -1.729),
    '门把 0.03×0.12×0.025 @ (2.61, 0.8) 背面贴门面 -1.729(位于门右缘 0.31 < 0.37)');
  const lv = all('散热百叶');
  ok(lv.length === 6 && lv.every((l, i) => near(l.geometry.parameters.width, 0.34) && near(l.geometry.parameters.height, 0.018) && near(l.geometry.parameters.depth, 0.015)
    && near(l.position.x, 2.13) && near(l.position.y, 0.34 + i * 0.045) && near(l.position.z - 0.0075, -1.729)),
    '散热百叶 ×6:0.34×0.018×0.015, x=2.13, y 0.34→0.565(步距 0.045),贴门面');
  const scr = one('充电状态屏');
  ok(near(scr.geometry.parameters.width, 0.52) && near(scr.geometry.parameters.height, 0.3) && near(scr.geometry.parameters.depth, 0.02) && near(scr.position.x, 2.3) && near(scr.position.y, 1.278) && near(scr.position.z, -1.718)
    && scr.position.y - 0.15 > 0.2 + 0.2 && scr.position.y + 0.15 < 1.72,
    '数显屏 0.52×0.3×0.02 @ (2.3, 1.278, -1.718)(屏内嵌门幅内)');
  const eb = one('急停按钮底座'), eh = one('急停按钮');
  ok(near(eb.geometry.parameters.radiusTop, 0.052) && near(eb.geometry.parameters.height, 0.014) && near(eb.rotation.x, Math.PI / 2) && near(eb.position.x, 2.55) && near(eb.position.y, 1.02) && near(eb.position.z, -1.722)
    && near(eh.geometry.parameters.radiusTop, 0.034) && near(eh.geometry.parameters.height, 0.03) && near(eh.rotation.x, Math.PI / 2) && near(eh.position.x, 2.55) && near(eh.position.z, -1.7),
    '急停底圈 φ0.104×0.014(z=-1.722) + 红蘑菇头 φ0.068×0.03(z=-1.700),轴沿 Z 凸出门面 4.4 cm');
  const pl = one('设备铭牌'), wn = one('当心触电警示牌'), bt = one('警示牌闪电标');
  ok(near(pl.geometry.parameters.width, 0.22) && near(pl.geometry.parameters.height, 0.08) && near(pl.position.x, 2.12) && near(pl.position.y, 1.53) && near(pl.position.z - 0.004, -1.729),
    '设备铭牌 0.22×0.08×0.008 @ (2.12, 1.53) 贴门面');
  ok(near(wn.geometry.parameters.width, 0.14) && near(wn.geometry.parameters.height, 0.14) && near(wn.position.x, 2.48) && near(wn.position.y, 1.53) && near(wn.position.z - 0.004, -1.729),
    '当心触电警示牌 0.14×0.14×0.008 @ (2.48, 1.53) 贴门面');
  ok(near(bt.geometry.parameters.width, 0.026) && near(bt.geometry.parameters.height, 0.08) && near(bt.rotation.z, 0.5) && near(bt.position.x, 2.48) && near(bt.position.z - 0.003, wn.position.z + 0.004),
    '警示牌闪电标 0.026×0.08 绕 Z 斜 0.5 rad,背面贴警示牌正面');
  const lamps = [one('充电待机状态灯'), one('充电中状态灯'), one('充电故障状态灯')];
  ok(lamps.every((l, i) => near(l.geometry.parameters.radius, 0.05) && near(l.position.x, 2.18 + i * 0.12) && near(l.position.y, 1.86) && near(l.position.z, -1.73)),
    '三色灯 φ0.1 球 @ x=2.18/2.30/2.42, y=1.86(柜顶下 0.14), z=-1.73 凸出柜面');
  const rings = all('柜顶吊环');
  ok(rings.length === 2 && rings.every((r) => near(r.geometry.parameters.radius, 0.035) && near(r.geometry.parameters.tube, 0.008) && near(r.position.y, 2.035) && near(r.position.z, -2.0))
    && near(rings[0].position.x, 2.0) && near(rings[1].position.x, 2.6),
    '吊环 ×2:环径 0.035/管径 0.008 @ x=2.0/2.6, y=2.035(环底 2.0 = 柜顶)');
}
{
  const hb = one('充电枪座背板'), hl = one('充电枪座下托'), hk = one('充电枪座上钩');
  ok(near(hb.geometry.parameters.width, 0.02) && near(hb.geometry.parameters.height, 0.22) && near(hb.geometry.parameters.depth, 0.16) && near(hb.position.x, 2.76) && near(hb.position.y, 1.06) && near(hb.position.z, -1.95)
    && near(hb.position.x - 0.01, 2.75),
    '枪座背板 0.02×0.22×0.16 @ (2.76, 1.06, -1.95):贴柜体右侧板 x=2.75');
  ok(near(hl.geometry.parameters.width, 0.12) && near(hl.geometry.parameters.height, 0.02) && near(hl.geometry.parameters.depth, 0.16) && near(hl.position.x, 2.81) && near(hl.position.y, 0.98) && near(hl.position.z, -1.95),
    '下托 0.12×0.02×0.16 @ (2.81, 0.98):顶面 0.99 全宽承枪头底');
  ok(near(hk.geometry.parameters.width, 0.06) && near(hk.geometry.parameters.height, 0.02) && near(hk.geometry.parameters.depth, 0.16) && near(hk.position.x, 2.78) && near(hk.position.y, 1.162) && near(hk.position.z, -1.95),
    '上钩 0.06×0.02×0.16 @ (2.78, 1.162):钩底 1.152 压枪头顶 1.15(留 2 mm)');
  const gh = one('充电枪枪头'), gp = one('充电枪握把'), pn = one('充电枪插针'), sr = one('充电枪出线护套');
  ok(near(gh.geometry.parameters.width, 0.085) && near(gh.geometry.parameters.height, 0.16) && near(gh.geometry.parameters.depth, 0.1) && near(gh.position.x, 2.815) && near(gh.position.y, 1.07) && near(gh.position.z, -1.95),
    '枪头 0.085×0.16×0.1 @ (2.815, 1.07, -1.95):底面 0.99 落于下托顶');
  ok(near(gp.geometry.parameters.width, 0.04) && near(gp.geometry.parameters.height, 0.15) && near(gp.geometry.parameters.depth, 0.06) && near(gp.position.x, 2.885) && near(gp.position.y, 1.04) && near(gp.position.z, -1.95) && near(gp.rotation.z, 0.3),
    '握把 0.04×0.15×0.06 @ (2.885, 1.04, -1.95) 绕 Z 0.3 rad(顶端搭入枪头右侧 x≤2.8575)');
  const gTopCornerX = gp.position.x - 0.075 * Math.sin(0.3) - 0.02 * Math.cos(0.3);
  ok(gTopCornerX < gh.position.x + 0.0425, `握把顶端左角 x=${gTopCornerX.toFixed(4)} 嵌入枪头右侧(≤ ${(gh.position.x + 0.0425).toFixed(4)})—— 握把与枪头实体相接`);
  ok(near(pn.geometry.parameters.radiusTop, 0.016) && near(pn.geometry.parameters.height, 0.045) && near(pn.rotation.x, Math.PI / 2) && near(pn.position.x, 2.815) && near(pn.position.y, 1.09) && near(pn.position.z, -1.8775),
    '插针 φ0.032×0.045 绕 X 转 90°(轴沿 Z)@ (2.815, 1.09, -1.8775):自枪头前面 -1.90 伸至 -1.855');
  ok(near(sr.geometry.parameters.radiusTop, 0.018) && near(sr.geometry.parameters.radiusBottom, 0.0216) && near(sr.geometry.parameters.height, 0.05) && near(sr.rotation.z, 0.3) && near(sr.position.x, 2.914552, 1e-5) && near(sr.position.y, 0.944466, 1e-5) && near(sr.position.z, -1.95),
    '出线护套 φ0.036→0.0432×0.05 绕 Z 0.3 rad @ (2.9146, 0.9445, -1.95):接握把底端、下端渐扩');
  ok(sr.position.x - Math.abs(Math.sin(0.3)) * 0.025 - 0.022 > hl.position.x + 0.06 - 0.001,
    `护套西缘 x≈${(sr.position.x - 0.049).toFixed(3)} > 下托东缘 ${(hl.position.x + 0.06).toFixed(3)} + 0.001(护套绕开下托,不穿托)`);
  const gl = one('充电缆出线接头');
  ok(near(gl.geometry.parameters.radiusTop, 0.022) && near(gl.geometry.parameters.height, 0.04) && near(gl.rotation.z, Math.PI / 2) && near(gl.position.x, 2.77) && near(gl.position.y, 0.32) && near(gl.position.z, -2.08),
    '侧出线接头 φ0.044×0.04 绕 Z 90° @ (2.77, 0.32, -2.08):内端 2.75 = 柜体右侧板');
  const cab = one('充电缆');
  ok(near(cab.geometry.parameters.tubularSegments, 24) && near(cab.geometry.parameters.radius, 0.02) && near(cab.geometry.parameters.radialSegments, 8),
    '充电缆 TubeGeometry(24 段, φ0.04, 8 边)');
  cab.geometry.computeBoundingBox();
  const bb = cab.geometry.boundingBox;
  ok(bb.min.y > 0.2 && bb.min.x > 2.75 + 0.02 && bb.max.x < 3.0 && bb.max.z < -1.9 && bb.min.z > -2.15,
    `缆包围盒 x[${bb.min.x.toFixed(3)}, ${bb.max.x.toFixed(3)}] y[${bb.min.y.toFixed(3)}, ${bb.max.y.toFixed(3)}] z[${bb.min.z.toFixed(3)}, ${bb.max.z.toFixed(3)}]:离地 ≥0.2 m、绕行柜外(不穿柜)`);
  ok(Math.abs(bb.max.y - LAY.gun.sleeveTip.y) < 0.01 && bb.max.x > 2.9,
    `缆最高点 y=${bb.max.y.toFixed(3)} 接至护套末端(握把底出线 y=${LAY.gun.sleeveTip.y.toFixed(3)}),端部在柜外`);
}
{
  const posts = all('防撞柱'), bands = all('防撞柱反光带'), caps = all('防撞柱柱帽');
  ok(posts.length === 2 && posts.every((p, i) => near(p.geometry.parameters.radiusTop, 0.055) && near(p.geometry.parameters.height, 0.74) && near(p.position.x, i ? 2.82 : 1.78) && near(p.position.y, 0.37) && near(p.position.z, -1.6)),
    '防撞柱 ×2:φ0.11×0.74 @ (1.78/-1.6)、(2.82/-1.6)(立于基座南侧、车道标线带外)');
  ok(bands.length === 4 && bands.every((b) => near(b.geometry.parameters.radiusTop, 0.058) && near(b.geometry.parameters.height, 0.06) && near(b.position.z, -1.6))
    && [0.5, 0.62].every((y) => bands.filter((b) => near(b.position.y, y)).length === 2),
    '反光带 ×4(每柱 2 道,y=0.5/0.62)');
  ok(caps.length === 2 && caps.every((c, i) => near(c.geometry.parameters.radius, 0.055) && near(c.position.x, i ? 2.82 : 1.78) && near(c.position.y, 0.74) && near(c.position.z, -1.6)),
    '柱帽 ×2 φ0.11 球冠 @ y=0.74');
}

console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function chargerLayout(cfg = AGVCHARGER)'), '导出 chargerLayout 纯函数');
  ok(SRC.includes('const pad = { x: d.padX, z: d.padZ, w: g.baseW, d: g.baseD, top: g.baseH };'), 'pad 由 detail.padX/padZ 与 geom 派生');
  ok(SRC.includes('const cabX = d.cabX;') && SRC.includes('const cabZ = d.cabZ;'), '机柜全部构件随 cabX/cabZ 平移');
  ok(SRC.includes('pin.rotation.x = Math.PI / 2; // 轴沿 +Z(自枪头前面伸出)'), '插针轴沿 +Z(枪头前面)');
  ok(SRC.includes('sr.rotation.z = lay.gun.sleeve.rotZ; // 沿握把轴线续接于握把底端'), '出线护套随握把轴转角');
  ok(SRC.includes('const sleeveTip = {') && SRC.includes('cablePts = [') && SRC.includes('[sleeveTip.x, sleeveTip.y, hz - 0.012]'), '缆线终点取护套末端(派生,非写死)');
  ok(!SRC.includes('gun.position.set(0, geom.cabH * 0.28') && !SRC.includes('cable.rotation.z = Math.PI / 2;'), '旧直枪/直缆写法已移除');
  ok(!SRC.includes('geom.cabD * 0.5') && !SRC.includes('geom.cabW * 0.86, geom.cabH * 0.9, geom.cabD * 0.5'), '旧柜内隐形侧板已移除');
  ok(['充电位基座', '充电接触电极条', '柜门铰链', '散热百叶', '急停按钮', '设备铭牌', '当心触电警示牌', '柜顶吊环', '充电枪座上钩', '充电枪插针', '充电枪出线护套', '充电缆出线接头', '防撞柱'].every((n) => SRC.includes(`'${n}'`)),
    '13 个新构件名称均写入源码');
  ok(SRC.includes("g.name = '防撞柱(柜前)'") && SRC.includes("eg.name = '充电接触电极'"), '新增分组:防撞柱(柜前) / 充电接触电极');
}

console.log('⑥ 构造输入变异(纯函数 + 真实构建,改配置 ⇒ 布局联动)');
{
  const c2 = {
    ...AGVCHARGER,
    geom: { ...AGVCHARGER.geom, baseW: 1.2, baseH: 0.02, cabH: 2.4 },
    detail: {
      ...AGVCHARGER.detail,
      padX: 0.1, cabX: 3.0, cabZ: -2.5,
      gun: { ...AGVCHARGER.detail.gun, gripH: 0.25, gripRot: 0.6 },
      holster: { ...AGVCHARGER.detail.holster, hookGap: 0.01 },
    },
  };
  const L2 = chargerLayout(c2);
  ok(near(L2.pad.x, 0.1) && near(L2.pad.w, 1.2) && near(L2.pad.top, 0.02) && near(L2.electrodes[0].x, 0.1) && near(L2.electrodes[0].y, 0.024),
    '变异 geom.baseW=1.2/baseH=0.02/padX=0.1 ⇒ pad {x:0.1,w:1.2,top:0.02}、电极随板 x=0.1/y=0.024');
  ok(near(L2.cabX, 3.0) && near(L2.cabZ, -2.5) && near(L2.cabTopY, 0.1 + 2.4) && near(L2.lamps[0].x, 2.88) && near(L2.liftRings[0].x, 2.7) && near(L2.holster.back.x, 3.46) && near(L2.bollards[0].x, 2.48) && near(L2.bollards[0].z, -2.1),
    '变异 cabX=3/cabZ=-2.5/cabH=2.4 ⇒ 柜顶 2.5、灯/吊环/枪座/防撞柱全体随之平移');
  const cos6 = Math.cos(0.6), sin6 = Math.sin(0.6);
  const gb2 = { x: 3.0 + 0.585 + 0.125 * sin6, y: 1.04 - 0.125 * cos6 };
  const sl2 = { x: gb2.x + 0.025 * sin6, y: gb2.y - 0.025 * cos6 };
  const tip2 = { x: gb2.x + 0.05 * sin6, y: gb2.y - 0.05 * cos6 };
  ok(near(L2.gun.sleeve.x, sl2.x) && near(L2.gun.sleeve.y, sl2.y) && near(L2.gun.sleeveTip.x, tip2.x) && near(L2.gun.sleeveTip.y, tip2.y, 1e-9),
    `变异握把长 0.25/倾角 0.6 ⇒ 护套随握把底端重算 (${sl2.x.toFixed(4)}, ${sl2.y.toFixed(4)}),末端 (${tip2.x.toFixed(4)}, ${tip2.y.toFixed(4)})`);
  ok(near(L2.holster.hook.y, 1.17) && near(L2.holster.hook.y - 0.01 - 1.15, 0.01),
    `变异 hookGap=0.01 ⇒ 上钩 y=${L2.holster.hook.y}(钩底 1.15 + 0.01)`);
  ok(near(L2.cablePts[4][0], tip2.x) && near(L2.cablePts[4][1], tip2.y), '变异后缆线终点联动至新护套末端');
  // 真实构建变异(临时改 AGVCHARGER,finally 还原)
  const saved = {
    padX: AGVCHARGER.detail.padX, cabX: AGVCHARGER.detail.cabX, cabH: AGVCHARGER.geom.cabH,
    pinL: AGVCHARGER.detail.gun.pinL, pinY: AGVCHARGER.detail.gun.pinY,
  };
  let m = null;
  try {
    AGVCHARGER.detail.padX = 0.2;
    AGVCHARGER.detail.cabX = 3.4;
    AGVCHARGER.geom.cabH = 2.2;
    AGVCHARGER.detail.gun.pinL = 0.08;
    AGVCHARGER.detail.gun.pinY = 1.12;
    const s3 = new THREE.Scene();
    const a3 = createAgvCharger(s3);
    const n3 = {};
    a3.root.traverse((o) => { if (o.isMesh && o.name) (n3[o.name] ||= []).push(o); });
    const p3 = n3['充电位基座'][0], b3 = n3['充电机柜柜体'][0], pin3 = n3['充电枪插针'][0];
    m = {
      padX: p3.position.x,
      bodyX: b3.position.x, bodyY: b3.position.y, bodyTop: b3.position.y + b3.geometry.parameters.height / 2,
      pinH: pin3.geometry.parameters.height, pinY: pin3.position.y, pinZ: pin3.position.z,
      count: Object.values(n3).reduce((a, b) => a + b.length, 0),
    };
  } finally {
    AGVCHARGER.detail.padX = saved.padX;
    AGVCHARGER.detail.cabX = saved.cabX;
    AGVCHARGER.geom.cabH = saved.cabH;
    AGVCHARGER.detail.gun.pinL = saved.pinL;
    AGVCHARGER.detail.gun.pinY = saved.pinY;
  }
  ok(m && near(m.padX, 0.2) && near(m.bodyX, 3.4) && near(m.bodyY, 0.1 + 1.1) && near(m.bodyTop, 2.3) && m.count === 54,
    `真实构建变异:padX=0.2 ⇒ 基座 x=${m && m.padX};cabX=3.4/cabH=2.2 ⇒ 柜体 x=${m && m.bodyX},顶 ${m && m.bodyTop};仍 54 Mesh`);
  ok(m && near(m.pinH, 0.08) && near(m.pinY, 1.12) && near(m.pinZ, -1.95 + 0.05 + 0.04),
    `真实构建变异:pinL=0.08/pinY=1.12 ⇒ 插针长 ${m && m.pinH}/y=${m && m.pinY}/z=${m && m.pinZ.toFixed(4)}(自动外移)`);
  const rL = chargerLayout(AGVCHARGER);
  ok(near(AGVCHARGER.detail.padX, saved.padX) && near(AGVCHARGER.detail.cabX, saved.cabX) && near(AGVCHARGER.geom.cabH, saved.cabH) && near(rL.pad.x, -0.24) && near(rL.pad.top, 0.008),
    '变异后配置已完整还原(pad.x=-0.24 / pad.top=0.008)');
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
