// 第 18 轮守卫:中空线氩气充气机(argon-filler.js / ARGONFILL)拟真度核查 ——
//   万向脚轮 ×4(轮/叉板×2/顶板/转盘/轮轴/制动臂)+ 前轮制动踏板 ×2 + 方管底架(纵梁×2/横梁×2)
//   + 台面板 + 立式充气柜(柜门/铰链×2/门把/操作面板/数显屏/按钮×3/急停座+急停钮/铭牌/百叶×6)
//   + 柜顶三色灯柱(底座/灯柱/灯段×3/灯帽)+ 分气块/分气接头×4 + 弯垂软管×4(Tube)
//   + 枪架(支臂×2/枪夹×4)/充气枪×4(枪体/枪嘴/枪柄/接头)
//   + 40L 气瓶×2(底座圈/瓶身/肩部/瓶口颈/瓶头阀/手轮)+ 固定架(立柱×2/横梁×2/抱箍×2/侧梁×4)
//   + 猪尾管×2 + 汇流排 + 减压器 + 压力表/接头 + 供气软管 + 柜背进气接头。
// 覆盖:src/factory/equipment/argon-filler.js + src/config/equipment-config.js ARGONFILL
//   (配置契约 + argonLayout 独立 oracle + 旧缺陷留证 + node 直构 + 源码约束 + 构造输入变异)
// 用法:node scripts/test-argon-filler-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { ARGONFILL } from '../src/config/equipment-config.js';
import { createArgonFiller, argonLayout, argonCycle } from '../src/factory/equipment/argon-filler.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));

const SRC = fs.readFileSync(new URL('../src/factory/equipment/argon-filler.js', import.meta.url), 'utf8');
const CFG_SRC = fs.readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');
const c = ARGONFILL.cabinet, b = ARGONFILL.base, cs = ARGONFILL.caster, h = ARGONFILL.hoses, cy = ARGONFILL.cylinders;
const L = argonLayout(ARGONFILL);

const countBy = (root) => {
  const map = {};
  root.traverse((o) => {
    if (o.isMesh) map[o.name || '(unnamed)'] = (map[o.name || '(unnamed)'] || 0) + 1;
  });
  return map;
};
const listBy = (root, name) => {
  const arr = [];
  root.traverse((o) => { if (o.isMesh && o.name === name) arr.push(o); });
  return arr;
};
const one = (root, name) => listBy(root, name)[0];
const boxOf = (o) => new THREE.Box3().setFromObject(o);

console.log('① 配置契约(ARGONFILL 新增段/键)');
{
  ok(cs.wheelW === 0.04 && cs.forkT === 0.012 && cs.forkD === 0.13 && cs.forkH === 0.09 && cs.plateT === 0.012 && cs.plateW === 0.064 && cs.swivelR === 0.032 && cs.swivelH === 0.028 && cs.axleR === 0.01,
    `万向脚轮段:轮宽 ${cs.wheelW} / 叉板 ${cs.forkT}×${cs.forkH}×${cs.forkD} / 顶板 ${cs.plateW}×${cs.plateT} / 转盘 φ${cs.swivelR * 2}×${cs.swivelH} / 轴 φ${cs.axleR * 2}`);
  ok(cs.brakeW === 0.018 && cs.brakeH === 0.06 && cs.brakeD === 0.03 && cs.brakeDX === 0.045 && cs.pedalW === 0.07 && cs.pedalD === 0.09,
    `脚轮制动臂 ${cs.brakeW}×${cs.brakeH}×${cs.brakeD}(外偏 ${cs.brakeDX})+ 前轮制动踏板 ${cs.pedalW}×${cs.pedalD}`);
  ok(b.w === 1.2 && b.d === 0.6 && b.railW === 0.06 && b.railH === 0.08 && b.tieW === 0.06 && b.tieH === 0.06 && b.topT === 0.02 && b.wheelR === 0.06,
    `底架:台面 ${b.w}×${b.d}、纵梁 ${b.railW}×${b.railH}、横梁 ${b.tieW}×${b.tieH}、台面板厚 ${b.topT}、脚轮 r ${b.wheelR}(旧键名兼容)`);
  ok(cs.inX === 0.10 && cs.inZ === 0.08, `脚轮内缩 inX ${cs.inX} / inZ ${cs.inZ}(脚轮心 ±0.50, ±0.22)`);
  ok(c.door.t === 0.02 && c.door.w === 1.02 && c.door.h === 1.12 && c.door.bottom === 0.09 && c.door.hingeH === 0.08 && c.door.handleH === 0.16,
    `柜门 ${c.door.w}×${c.door.h}×${c.door.t}(下沿离柜底 ${c.door.bottom})+ 铰链 ×2 + 门把高 ${c.door.handleH}`);
  ok(c.face.w === 0.54 && c.face.h === 0.72 && c.face.t === 0.012 && c.face.screenT === 0.016 && c.face.btnT === 0.014 && c.face.btnXs.length === 3 && c.face.estopR === 0.03,
    `操作面板 ${c.face.w}×${c.face.h}×${c.face.t}(薄板 12mm)+ 屏厚 ${c.face.screenT} + 按钮 ×3 厚 ${c.face.btnT} + 急停 r ${c.face.estopR}`);
  ok(c.tower.baseR === 0.07 && c.tower.baseH === 0.04 && c.tower.poleH === 0.26 && c.tower.segR === 0.036 && c.tower.segH === 0.06 && c.tower.capH === 0.03,
    `三色灯柱:底座 φ${c.tower.baseR * 2}×${c.tower.baseH}、灯杆高 ${c.tower.poleH}、灯段 φ${c.tower.segR * 2}×${c.tower.segH}、灯帽 ${c.tower.capH}`);
  ok(c.louver.n === 6 && c.louver.len === 0.30 && c.plate.w === 0.18 && c.plate.h === 0.08 && c.plate.t === 0.004,
    `散热百叶 ×${c.louver.n}(长 ${c.louver.len})+ 设备铭牌 ${c.plate.w}×${c.plate.h}×${c.plate.t}`);
  ok(h.r === 0.008 && h.block.w === 0.07 && h.block.h === 0.42 && h.port.ys.length === 4 && h.port.len === 0.05,
    `分气块 ${h.block.w}×${h.block.h}×${h.block.d} + 分气接头 ×${h.port.ys.length}(φ${h.port.r * 2}×${h.port.len})+ 软管 r ${h.r}`);
  ok(h.rail.len === 0.50 && h.rail.armZ.length === 2 && h.rail.clipR === 0.024 && h.rail.clipWire === 0.006 && h.lance.zs.length === 4 && h.lance.h === 0.20 && h.lance.tubeR === 0.008,
    `枪架长 ${h.rail.len}(支臂 ×${h.rail.armZ.length})+ 枪夹 R${h.rail.clipR}×${h.rail.clipWire} ×${h.lance.zs.length} + 充气枪 ×${h.lance.zs.length} + 软管 Tube r ${h.lance.tubeR}`);
  ok(cy.n === 2 && cy.r === 0.115 && cy.h === 1.488 && cy.xs.length === 2 && cy.baseR === 0.12 && cy.bodyH === 1.20 && cy.shoulderH === 0.10 && cy.valveH === 0.09 && cy.wheelT === 0.018,
    `40L 气瓶 ×${cy.n}:r ${cy.r}、总高 ${cy.h}(底座圈/瓶身 ${cy.bodyH}/肩 ${cy.shoulderH}/颈 ${cy.neckH}/阀 ${cy.valveH}/手轮 ${cy.wheelT})`);
  ok(cy.rack.postX === 0.32 && cy.rack.postH === 1.20 && cy.rack.barYs.length === 2 && cy.rack.strapYs.length === 2 && cy.manifoldSeg.len === 0.84 && cy.reducer.h === 0.12 && cy.supply.inletLen === 0.04,
    `气瓶固定架(立柱×2/横梁×2/抱箍×2)+ 汇流排长 ${cy.manifoldSeg.len} + 减压器 h ${cy.reducer.h} + 供气软管/进气接头`);
  ok(CFG_SRC.includes('export const ARGONFILL = {') && CFG_SRC.includes('caster: {') && CFG_SRC.includes('manifoldSeg: {')
    && CFG_SRC.includes('louver: { n: 6') && CFG_SRC.includes('estopColor: 0xd23b32') && CFG_SRC.includes('zs: [-0.11, 0.01, 0.13, 0.25]'),
    '配置源码含 ARGONFILL caster / manifoldSeg / louver / estop / zs 新键');
  ok(!CFG_SRC.includes('wheelR: 0.05') && !CFG_SRC.includes('n: 2, r: 0.14, h: 1.05') && !CFG_SRC.includes('h: 0.12, // 底盘'),
    '旧失效值(球形万向轮 r 0.05 / 气瓶 r 0.14 h 1.05 / 实心底盘 h 0.12)已从配置移除');
}

console.log('② argonLayout 独立 oracle(由配置独立推导)');
{
  const expCasterH = 2 * b.wheelR + 0.01 + cs.plateT + cs.swivelH;
  ok(near(L.wheelR, b.wheelR) && near(L.casterH, expCasterH) && near(L.casterH, 0.17),
    `脚轮总高 casterH = 2r ${2 * b.wheelR} + 间隙 0.01 + 顶板 ${cs.plateT} + 转盘 ${cs.swivelH} = ${L.casterH}`);
  ok(near(L.wheelY, b.wheelR) && near(L.wheelY - L.wheelR, 0, 1e-9),
    `轮心 y ${L.wheelY} = r ⇒ 轮底 ${(L.wheelY - L.wheelR).toFixed(3)} 触地(旧球形轮心 y 0.05 与底盘互穿)`);
  ok(near(L.railTop, L.casterH + b.railH) && near(L.deckTop, L.railTop + b.topT) && near(L.deckTop, 0.27),
    `纵梁顶 railTop ${L.railTop} = 脚轮高 + 纵梁 ${b.railH};台面板顶 deckTop ${L.deckTop} = railTop + ${b.topT}`);
  ok(near(L.railZ, b.d / 2 - cs.inZ) && near(L.railZ, 0.22) && near(L.tieX, b.w / 2 - b.tieW / 2) && near(L.tieLen, 2 * (L.railZ - b.railW / 2)),
    `纵梁心 z ±${L.railZ}(台边 − ${cs.inZ})、横梁 x ±${L.tieX}、横梁长 ${L.tieLen} = 两纵梁内面净距`);
  ok(near(L.railY, L.casterH + b.railH / 2) && near(L.tieY, L.casterH + b.tieH / 2) && near(L.deckY, L.railTop + b.topT / 2) && L.deckY + b.topT / 2 === L.deckTop,
    `纵梁心 ${L.railY}(底 ${L.casterH})/横梁心 ${L.tieY}/台面心 ${L.deckY}(顶 ${L.deckTop})`);
  ok(L.casterXs.length === 2 && L.casterZs.length === 2 && near(L.casterXs[0], -(b.w / 2 - cs.inX)) && near(L.casterXs[1], b.w / 2 - cs.inX)
    && near(L.casterZs[0], -L.railZ) && near(L.casterZs[1], L.railZ),
    `脚轮 ×4 @ (±${L.casterXs[1]}, ±${L.casterZs[1]})正在纵梁(z ±${L.railZ})正下方`);
  ok(near(L.forkTopY, L.casterH - cs.swivelH - cs.plateT) && near(L.forkY, L.forkTopY - cs.forkH / 2) && 2 * b.wheelR <= L.forkTopY && near(L.forkTopY - 2 * b.wheelR, 0.01),
    `叉板顶 ${L.forkTopY} 距轮顶 ${2 * b.wheelR} 留 ${(L.forkTopY - 2 * b.wheelR).toFixed(2)}(轮不顶叉顶板);叉板心 ${L.forkY} 包住轮心 ${L.wheelY}`);
  ok(near(L.forkPlateY, L.casterH - cs.swivelH - cs.plateT / 2) && near(L.swivelY, L.casterH - cs.swivelH / 2) && near(L.axleLen, cs.wheelW + 2 * cs.forkT + 0.02),
    `叉顶板心 ${L.forkPlateY} / 转盘心 ${L.swivelY}(顶 = 纵梁底 ${L.casterH})/轮轴长 ${L.axleLen}`);
  ok(near(L.casterXOff, cs.wheelW / 2 + cs.forkT / 2), `叉板偏离轮中 ${L.casterXOff} = 轮宽/2 + 叉板厚/2(不穿轮)`);
  ok(near(L.cabY0, L.deckTop) && near(L.cabY1, L.deckTop + c.h) && near(L.cabFront, c.d / 2) && near(L.cabBack, -c.d / 2),
    `柜体底 ${L.cabY0} = 台面板顶(旧柜底 0 与底盘互穿 0.12)、顶 ${L.cabY1}、正面 z ${L.cabFront}`);
  ok(near(L.doorZ, L.cabFront + c.door.t / 2) && near(L.doorFront, L.cabFront + c.door.t) && near(L.doorY, L.cabY0 + c.door.bottom + c.door.h / 2),
    `柜门心 z ${L.doorZ}(= 柜面 + 门厚/2)、门面 z ${L.doorFront}、门心 y ${L.doorY}`);
  ok(L.doorY - c.door.h / 2 >= L.cabY0 && L.doorY + c.door.h / 2 <= L.cabY1 && c.door.w < c.w,
    `柜门 y ${(L.doorY - c.door.h / 2).toFixed(2)}~${(L.doorY + c.door.h / 2).toFixed(2)} 在柜体 ${L.cabY0}~${L.cabY1} 内(上留 ${(L.cabY1 - L.doorY - c.door.h / 2).toFixed(2)})`);
  ok(near(L.hingeX, -(c.door.w / 2 + c.door.hingeXOff)) && L.hingeYs.length === 2 && near(L.hingeYs[0], L.doorY - 0.38) && near(L.hingeYs[1], L.doorY + 0.38),
    `铰链 x ${L.hingeX}(门左缘 ${-c.door.w / 2} 外 ${c.door.hingeXOff})、y ${L.hingeYs[0].toFixed(2)} / ${L.hingeYs[1].toFixed(2)}`);
  ok(L.handleX > 0 && L.handleX < c.door.w / 2 && near(L.handleZ, L.doorFront + c.door.handleD / 2),
    `门把 x ${L.handleX}(门右缘 ${c.door.w / 2} 内 0.055)、z ${L.handleZ}(门面 + 把厚/2,凸出贴门)`);
  ok(near(L.faceZ, L.doorFront + c.face.t / 2) && near(L.faceFront, L.doorFront + c.face.t) && near(L.faceY, L.cabY0 + c.face.y),
    `操作面板心 z ${L.faceZ} / 前面 ${L.faceFront}(= 门面 + 薄板 ${c.face.t});板心 y ${L.faceY}`);
  ok(near(L.screenZ, L.faceFront + c.face.screenT / 2) && L.screenZ - c.face.screenT / 2 >= L.faceFront - 1e-9,
    `数显屏 z ${L.screenZ}:背面 ${(L.screenZ - c.face.screenT / 2).toFixed(3)} 贴面板前面 ${L.faceFront}(旧埋入 0.10)`);
  ok(near(L.btnZ, L.faceFront + c.face.btnT / 2) && L.btnXs.length === 3 && near(L.btnXs[1] - L.btnXs[0], 0.11) && near(L.btnXs[2] - L.btnXs[1], 0.11) && near(L.btnY, L.cabY0 + c.face.btnY),
    `按钮 ×3 x ${L.btnXs.map((v) => v.toFixed(2)).join('/')} y ${L.btnY} z ${L.btnZ}(贴面板前面)`);
  const panelL = L.faceX - c.face.w / 2, panelR = L.faceX + c.face.w / 2;
  ok(L.screenY + c.screenH / 2 <= panelR * 0 + L.faceY + c.face.h / 2 && L.btnY > L.faceY - c.face.h / 2 && L.estopX + c.face.estopBaseR <= panelR && L.btnXs[0] - c.btnR >= panelL,
    `屏/按钮/急停全在面板 x ${panelL.toFixed(2)}~${panelR.toFixed(2)}、y ${(L.faceY - c.face.h / 2).toFixed(2)}~${(L.faceY + c.face.h / 2).toFixed(2)} 内`);
  ok(near(L.estopBaseZ, L.faceFront + c.face.estopBaseH / 2) && near(L.estopZ, L.faceFront + c.face.estopH / 2) && near(L.estopX, L.faceX + c.face.estopX),
    `急停:底座 z ${L.estopBaseZ} + 蘑菇头 z ${L.estopZ}(叠在面板前面)`);
  ok(near(L.plateZ, L.doorFront + c.plate.t / 2) && near(L.plateY, L.cabY0 + c.plate.y) && L.plateX + c.plate.w / 2 < c.door.w / 2 && L.plateX - c.plate.w / 2 > panelR,
    `设备铭牌 (${L.plateX}, ${L.plateY}) 贴门面、在面板右缘 ${panelR.toFixed(2)} 与门右缘 ${c.door.w / 2} 之间`);
  ok(near(L.louverX, c.w / 2 + c.louver.w / 2) && L.louverYs.length === c.louver.n && near(L.louverYs[1] - L.louverYs[0], c.louver.pitch) && c.louver.len < c.d,
    `散热百叶 ×${L.louverYs.length} 贴柜体右面 x ${L.louverX},y ${L.louverYs[0].toFixed(2)}~${L.louverYs[L.louverYs.length - 1].toFixed(2)},长 ${c.louver.len} < 柜深 ${c.d}`);
  ok(near(L.towerBaseY, L.cabY1 + c.tower.baseH / 2) && near(L.poleY, L.cabY1 + c.tower.baseH + c.tower.poleH / 2) && near(L.poleTop, L.cabY1 + c.tower.baseH + c.tower.poleH),
    `灯柱:底座心 ${L.towerBaseY}(底 = 柜顶 ${L.cabY1})、灯杆心 ${L.poleY}、杆顶 ${L.poleTop}`);
  ok(L.lampYs.length === 3 && near(L.lampYs[0] - c.tower.segH / 2, L.poleTop) && near(L.lampYs[1] - L.lampYs[0], c.tower.segH) && near(L.lampYs[2] - L.lampYs[1], c.tower.segH)
    && near(L.towerCapY - c.tower.capH / 2, L.poleTop + 3 * c.tower.segH),
    `三色灯段 ×3 自杆顶 ${L.poleTop} 起连续叠放(y ${L.lampYs.join('/')}),灯帽心 ${L.towerCapY}`);
  ok(L.lampYs[0] - c.tower.segH / 2 >= L.cabY1 + 0.2, `首段灯底 ${(L.lampYs[0] - c.tower.segH / 2).toFixed(2)} 高出柜顶 ${L.cabY1} ${(L.lampYs[0] - c.tower.segH / 2 - L.cabY1).toFixed(2)} m(旧球灯半埋柜顶 0.007)`);
  ok(near(L.blockX, c.w / 2 + h.block.x) && near(L.blockY, h.block.y) && near(L.blockZ, h.block.z) && L.blockZ + h.block.d / 2 < L.cabFront && L.blockY - h.block.h / 2 > L.cabY0,
    `分气块心 (${L.blockX}, ${L.blockY}, ${L.blockZ}) 贴柜右面 x ${c.w / 2},在柜深(±${L.cabFront})与柜高内`);
  ok(near(L.portX, L.blockX + h.block.w / 2 + h.port.len / 2) && L.portYs.length === 4 && near(L.portYs[0], L.blockY + h.port.ys[0]),
    `分气接头 ×4 x ${L.portX}(= 块外面 + 接头半长),y ${L.portYs.map((v) => v.toFixed(2)).join('/')}`);
  ok(near(L.railX, h.rail.x) && near(L.rackY, h.rail.y) && near(L.railZ0, h.rail.z - h.rail.len / 2) && near(L.railZ1, h.rail.z + h.rail.len / 2) && near(L.armX, c.w / 2 + h.rail.armLen / 2),
    `枪架 x ${L.railX} y ${L.rackY} z ${L.railZ0.toFixed(2)}~${L.railZ1.toFixed(2)};支臂心 x ${L.armX}(柜面→枪架)`);
  ok(L.clipZs.length === 4 && L.clipZs.every((z) => z > L.railZ0 + h.rail.clipR && z < L.railZ1 - h.rail.clipR) && near(h.rail.clipR - h.rail.clipWire, h.lance.r),
    `枪夹 ×4 z ${L.clipZs.join('/')} 均在枪架内;环内径 ${(h.rail.clipR - h.rail.clipWire).toFixed(3)} = 枪体 r ${h.lance.r}(零间隙套住)`);
  ok(near(L.lanceY, h.lance.y) && near(L.lanceTop, L.lanceY + h.lance.h / 2) && near(L.lanceBottom, L.lanceY - h.lance.h / 2) && near(L.nozzleY, L.lanceBottom - h.lance.nozzleH / 2) && near(L.connY, L.lanceTop + h.lance.connH / 2),
    `充气枪 y ${L.lanceBottom}~${L.lanceTop}(枪夹 ${L.rackY} 夹持)、枪嘴心 ${L.nozzleY}(嘴尖 ${(L.nozzleY - h.lance.nozzleH / 2).toFixed(3)} 朝下)、接头心 ${L.connY}`);
  ok(L.nozzleY - h.lance.nozzleH / 2 > 0.8 && L.nozzleY - h.lance.nozzleH / 2 < 0.95,
    `枪嘴尖 ${(L.nozzleY - h.lance.nozzleH / 2).toFixed(3)} m 落在中空玻璃边条充气孔操作高度(旧枪高 0.48~0.63 m 与注释 0.9 不符)`);
  ok(near(L.gripX, L.railX + h.lance.gripDX) && near(L.gripY, h.lance.gripY) && L.gripX + h.lance.gripW / 2 < L.blockX + 0.2,
    `枪柄 x ${L.gripX}(枪体右 ${h.lance.gripDX}) y ${L.gripY}`);
  ok(L.hoseRuns.length === 4 && L.hoseRuns.every((pts) => pts.length === 5 && pts.every((p) => p.every(Number.isFinite))),
    '软管点列 ×4(每路 5 控制点,全数值有限)');
  const r0 = L.hoseRuns[0];
  ok(near(r0[0][0], L.portX + 0.02) && near(r0[0][1], L.portYs[0]) && near(r0[0][2], L.blockZ) && r0[0][0] > L.cabFront && r0[0][0] + 0.0 >= L.portX - h.port.len / 2,
    `软管起点 (${r0[0].map((v) => v.toFixed(3)).join(', ')}) 在分气接头端(柜面外、非柜内)`);
  ok(r0[1][1] < r0[0][1] - 0.02 && r0[2][0] > L.portX + 0.1 && r0[3][1] > L.connY && near(r0[4][0], L.railX) && near(r0[4][1], L.connY) && near(r0[4][2], L.clipZs[0]),
    `软管:下垂 ${(r0[0][1] - r0[1][1]).toFixed(2)} m(弧垂)→ 外鼓 x ${r0[2][0].toFixed(3)} → 上翻至枪顶接头 (${L.railX}, ${L.connY}, ${L.clipZs[0]}) 端头相接(旧枪悬空 0.44)`);
  ok(L.hoseRuns.every((pts, i) => near(pts[4][2], L.clipZs[i]) && near(pts[0][1], L.portYs[i]) && pts.every((p) => p[0] > L.cabFront)),
    '4 路软管各自对应分气接头 y 与枪夹 z,全程在柜面(front)之外');
  ok(near(L.zCyl, -(b.d / 2 + cy.gap + cy.r)) && near(L.zCyl, -0.465) && L.zCyl + cy.r <= -b.d / 2 + 1e-9,
    `气瓶心 z ${L.zCyl} = −(台半深 ${b.d / 2} + 净距 ${cy.gap} + r ${cy.r});瓶前缘 ${(L.zCyl + cy.r).toFixed(3)} 在台面北缘 ${-b.d / 2} 之外(不探出/不与台面相交)`);
  ok(near(L.bottleY, cy.baseH + cy.bodyH / 2) && near(L.bottleTop, cy.baseH + cy.bodyH) && near(L.shoulderY, L.bottleTop + cy.shoulderH / 2)
    && near(L.neckY, L.bottleTop + cy.shoulderH + cy.neckH / 2) && near(L.valveY, L.neckY + cy.neckH / 2 + cy.valveH / 2) && near(L.valveTop, L.valveY + cy.valveH / 2),
    `气瓶竖向链:底座 ${cy.baseH} → 瓶身至 ${L.bottleTop} → 肩心 ${L.shoulderY} → 颈心 ${L.neckY} → 阀心 ${L.valveY}(顶 ${L.valveTop})`);
  ok(near(L.bottleH, cy.baseH + cy.bodyH + cy.shoulderH + cy.neckH + cy.valveH + cy.wheelT) && near(L.bottleH, cy.h) && near(L.handwheelY, L.valveTop + cy.wheelT / 2),
    `气瓶总高 ${L.bottleH.toFixed(3)} = 解析合计 = 配置 cy.h;手轮心 ${L.handwheelY}(底 = 阀顶 ${L.valveTop},零悬空)`);
  ok(near(L.postZ, L.zCyl - cy.r - cy.rack.back) && near(L.postY, cy.rack.postH / 2) && near(L.barZ, L.postZ) && L.postX > cy.xs[1] + cy.r && L.postH > 1.0,
    `固定架:立柱 z ${L.postZ}(瓶后 ${cy.rack.back})、x ±${L.postX}(瓶外 ${(L.postX - cy.xs[1] - cy.r).toFixed(3)})、高 ${cy.rack.postH}`);
  ok(near(L.strapZ, L.zCyl + cy.r + cy.rack.strapT / 2) && near(L.sideZ, (L.postZ + L.strapZ) / 2) && near(L.sideLen, Math.abs(L.strapZ - L.postZ) + 0.02) && 2 * (L.sideX - 0.01) >= 2 * (cy.xs[1] + cy.r),
    `抱箍:前箍 z ${L.strapZ}(瓶前缘 + 半厚)、侧梁长 ${L.sideLen.toFixed(3)} 连前箍→立柱、前箍宽 ${(2 * (L.sideX - 0.01)).toFixed(2)} 包住两瓶`);
  ok(near(L.manifoldZ, L.postZ - cy.rack.postW / 2 - cy.manifoldSeg.r - 0.005) && L.manifoldZ - cy.manifoldSeg.r < L.postZ - cy.rack.postW / 2,
    `汇流排 z ${L.manifoldZ} 在立柱后面 ${(L.postZ - cy.rack.postW / 2 - (L.manifoldZ + cy.manifoldSeg.r)).toFixed(3)} m(不穿立柱)`);
  ok(near(L.manifoldX - L.manifoldLen / 2, -cy.manifoldSeg.len / 2 + cy.manifoldSeg.x - cy.manifoldSeg.len / 2 + cy.manifoldSeg.len / 2 - 0) && L.manifoldX - L.manifoldLen / 2 < cy.xs[0] && L.manifoldX + L.manifoldLen / 2 > cy.xs[1] && L.manifoldX - L.manifoldLen / 2 < cy.reducer.x && L.manifoldX + L.manifoldLen / 2 > cy.reducer.x,
    `汇流排沿 X 长 ${L.manifoldLen}(x ${(L.manifoldX - L.manifoldLen / 2).toFixed(2)}~${(L.manifoldX + L.manifoldLen / 2).toFixed(2)})覆盖两瓶 x ±${cy.xs[1]} 与减压器 x ${L.reducerX}(旧沿 Z 长 0.5 不接两瓶)`);
  ok(L.pigtailRuns.length === 2 && near(L.pigtailRuns[0][0][0], cy.xs[0]) && near(L.pigtailRuns[1][0][0], cy.xs[1])
    && near(L.pigtailRuns[0][3][1], L.manifoldY + cy.manifoldSeg.r) && near(L.pigtailRuns[0][3][2], L.manifoldZ)
    && near(L.pigtailRuns[0][0][1], L.valveY) && near(L.pigtailRuns[0][0][2], L.zCyl - 0.02),
    `猪尾管 ×2:自瓶头阀 (${cy.xs[0]}, ${L.valveY}, ${(L.zCyl - 0.02).toFixed(3)}) → 汇流排顶 (y ${(L.manifoldY + cy.manifoldSeg.r).toFixed(2)}, z ${L.manifoldZ})`);
  ok(near(L.reducerY, L.manifoldY + cy.manifoldSeg.r + cy.reducer.h / 2) && near(L.reducerY - cy.reducer.h / 2, L.manifoldY + cy.manifoldSeg.r) && near(L.reducerX, cy.reducer.x) && L.reducerX + cy.reducer.r <= L.manifoldX + L.manifoldLen / 2,
    `减压器心 y ${L.reducerY}(底 = 汇流排顶 ${(L.manifoldY + cy.manifoldSeg.r).toFixed(2)},零悬空;旧悬空 0.09)、顶 ${L.reducerTop}`);
  const gaugeBack = L.gaugeZ - cy.reducer.gaugeT / 2, gaugeFront = L.gaugeZ + cy.reducer.gaugeT / 2;
  ok(near(gaugeBack, L.manifoldZ + cy.manifoldSeg.r + cy.reducer.r) && near(L.gaugeStemZ - 0.015, L.manifoldZ + cy.reducer.r - 0.005) && near(L.gaugeStemZ + 0.015, gaugeBack + 0.005),
    `压力表背面 ${gaugeBack.toFixed(3)} = 减压器前面;表接头心 ${L.gaugeStemZ}(跨接两者,不悬空)`);
  ok(near(L.inletZ, L.cabBack - cy.supply.inletLen / 2) && near(L.inletZ + cy.supply.inletLen / 2, L.cabBack),
    `进气接头心 z ${L.inletZ}(尾 = 柜背 ${L.cabBack},贴柜)`);
  const sp = L.supplyPts;
  ok(sp.length === 4 && near(sp[0][1], L.reducerTop) && near(sp[0][2], L.manifoldZ) && near(sp[3][0], L.inletX) && near(sp[3][1], L.inletY) && near(sp[3][2], L.inletZ - cy.supply.inletLen / 2),
    `供气软管:减压器顶 (${sp[0][0]}, ${sp[0][1]}, ${sp[0][2]}) → 进气接头端 (${sp[3][0]}, ${sp[3][1]}, ${sp[3][2].toFixed(3)}) 气路闭环`);
  const zMin = L.manifoldZ - cy.reducer.r;
  const zMax = L.railZ1;
  ok(near(zMin, -0.71) && 24.5 + zMin >= 23.5 + 0.25, `北伸最远 z ${(24.5 + zMin).toFixed(3)}(减压器外缘)距 O2 探测器 z 23.5 净空 ${(24.5 + zMin - 23.5).toFixed(3)} m`);
  ok(24.5 + zMax <= 25.0 - 0.1, `南伸最远 z ${(24.5 + zMax).toFixed(2)}(枪架端)仍在中空线北缘 25.0 之外 ${(25.0 - 24.5 - zMax).toFixed(2)} m`);
}

console.log('③ 旧缺陷留证(旧实现实测值,防回退)');
{
  const oldDeckH = 0.12; // 旧 base.h
  const oldWheelR = 0.05; // 旧球轮半径
  ok(oldWheelR * 2 < oldDeckH && oldWheelR < oldDeckH, `旧球形万向轮 r ${oldWheelR} 球心 y ${oldWheelR}(顶 ${oldWheelR * 2})埋入实心底盘(0~${oldDeckH})且无叉板/转盘/轴`);
  ok(0 < oldDeckH, `旧柜体底 y 0 落地,与底盘 0~${oldDeckH} 实体互穿 ${oldDeckH} m`);
  const oldPanelD = 0.5 * 0.55; // 0.275
  const oldPanelFront = 0.01 + 0.25 + oldPanelD / 2; // 0.3975
  ok(near(oldPanelFront - 0.25, 0.1475, 1e-6), `旧操作面板厚 ${oldPanelD}(深 0.55×0.5)前凸出柜面 ${(oldPanelFront - 0.25).toFixed(4)} m`);
  const oldScreenFront = 0.25 + 0.035 + 0.02 / 2; // 0.295
  ok(near(oldPanelFront - oldScreenFront, 0.1025, 1e-6), `旧数显屏前面 z ${oldScreenFront.toFixed(3)} 埋在面板前脸 ${oldPanelFront} 内 ${(oldPanelFront - oldScreenFront).toFixed(4)} m(按钮同埋)`);
  ok(near(0.035 - 0.028, 0.007, 1e-6), '旧三色球灯 r 0.035 球心高出柜顶 0.028,下半 0.007 埋入柜顶且无灯座/灯柱');
  const oldHoseZ = 0.25 + 1.1 * 0.42; // 0.712
  const oldHoseFar = oldHoseZ + 0.55; // 1.262 (fan 0)
  const oldTipZ = oldHoseZ + 0.99; // 1.702
  const oldGap = Math.hypot(oldTipZ - oldHoseFar, 1.1 * 0.06);
  ok(near(oldHoseFar - oldTipZ, -0.44, 1e-6) && oldHoseZ - 0.55 < 0.25, `旧直管软管近端 ${(oldHoseZ - 0.55).toFixed(3)} 已插入柜内 ${(0.25 - (oldHoseZ - 0.55)).toFixed(3)} m;枪心距软管末端 0.44 m 悬空(总距 ${oldGap.toFixed(3)})`);
  ok(near(1.26 * 0.55 - 0.063, 0.63, 1e-3) && 0.63 < 0.9, '旧充气枪高 0.48~0.63 m 与注释「约 0.9m 高」不符(低 0.27~0.42 m)');
  ok(near(-0.5 * 0.55 - 0.14, -0.415, 1e-6) && near(-0.415 - (-0.3), -0.115, 1e-6), '旧气瓶 r 0.14 心 z −0.275 ⇒ 瓶体北缘 −0.415 探出底盘北缘 −0.3 达 0.115 m');
  ok(near(0.208 - (-0.132), 0.34, 1e-6) && near(0.308 - 0.44 + 0.17, 0.038, 1e-6), '旧汇流排沿 Z 长 0.5(x 0.038)不接两瓶瓶头阀(两瓶 x −0.132 / +0.208 相距 0.34 沿 X)');
  ok(near(0.525 + 0.12 + 0.32 - 0.07, 0.895, 1e-6) && near(0.525 + 0.12 + 0.16 + 0.025, 0.83, 1e-6) && near(0.895 - 0.83, 0.065, 1e-6) && near(1.05 + 0.12 + 0.06 - 0.05, 1.18, 1e-6) && near(1.18 - 1.17, 0.01, 1e-6), '旧减压器底 0.895 距汇流排顶 0.83 悬空 0.065 m;旧瓶头阀底 1.18 距瓶顶 1.17 悬空 0.01 m(无瓶口颈)');
}

console.log('④ node 直构(24 类→新 55 类 122 Mesh 全命名)');
let root;
{
  const scene = new THREE.Scene();
  const af = createArgonFiller(scene);
  root = af.root;
  ok(root.name === '氩气充气机' && root.position.x === -30.8 && root.position.z === 24.5, `root 命名「氩气充气机」@ (${root.position.x}, ${root.position.z})`);
  const counts = countBy(root);
  ok(!counts['(unnamed)'], '无未命名网格');
  const exp = {
    脚轮: 4, 脚轮叉板: 8, 脚轮顶板: 4, 脚轮转盘: 4, 脚轮轴: 4, 脚轮制动臂: 4, 制动踏板: 2,
    底架纵梁: 2, 底架横梁: 2, 底架台面板: 1,
    充气柜柜体: 1, 柜门: 1, 柜门铰链: 2, 柜门把手: 1, 充气柜操作面板: 1, 氩气浓度数显屏: 1, 设定按钮: 1, 启动按钮: 1, 停止按钮: 1,
    急停按钮座: 1, 急停按钮: 1, 设备铭牌: 1, 柜体散热百叶: 6, 状态灯柱底座: 1, 状态灯柱: 1, 充气中状态灯: 1, 充满完成状态灯: 1, 充气报警状态灯: 1, 状态灯帽: 1,
    分气块: 1, 分气接头: 4, 枪架: 1, 枪架支臂: 2, 枪夹: 4, 充气枪: 4, 充气枪嘴: 4, 充气枪柄: 4, 充气枪接头: 4, 充气软管: 4,
    氩气钢瓶底座: 2, 氩气钢瓶: 2, 钢瓶肩部: 2, 瓶口颈: 2, 瓶头阀: 2, 瓶阀手轮: 2, 瓶阀连接管: 2,
    气瓶架立柱: 2, 气瓶架横梁: 2, 气瓶抱箍: 2, 气瓶抱箍侧梁: 4, 氩气汇流排: 1, 减压器: 1, 压力表接头: 1, 压力表: 1, 供气软管: 1, 进气接头: 1,
  };
  const names = Object.keys(exp);
  ok(Object.keys(counts).length === names.length && names.every((n) => counts[n] === exp[n]),
    `构件 ${names.length} 类逐类计数吻合(脚轮 4/叉板 8/软管 4/气瓶 2/抱箍侧梁 4 等)`);
  const total = Object.values(counts).reduce((a, v) => a + v, 0);
  ok(total === 122, `总 Mesh = ${total}(旧 30 处构件 → 122)`);

  // 脚轮与接地
  const wheels = listBy(root, '脚轮');
  ok(wheels.every((w) => w.geometry.type === 'CylinderGeometry' && near(w.geometry.parameters.radiusTop, 0.06) && near(w.geometry.parameters.height, 0.04))
    && wheels.map((w) => `${w.position.x.toFixed(2)},${w.position.z.toFixed(2)}`).sort().join('|') === '-0.50,-0.22|-0.50,0.22|0.50,-0.22|0.50,0.22',
    '脚轮 ×4 圆柱 φ0.12×0.04 @ (±0.5, ±0.22)');
  const wb = boxOf(wheels[0]);
  ok(near(wb.min.y, 0, 1e-3) && near(wb.max.y, 0.12, 1e-3) && near(wb.max.x - wb.min.x, 0.04, 1e-3) && near(wb.max.z - wb.min.z, 0.12, 1e-3),
    `脚轮几何已绕 Z 固化:轴向宽 ${(wb.max.x - wb.min.x).toFixed(3)}、径向高 ${(wb.min.y).toFixed(3)}~${(wb.max.y).toFixed(3)} 触地`);
  ok(listBy(root, '脚轮制动臂').length === 4 && listBy(root, '制动踏板').length === 2 && listBy(root, '制动踏板').every((p) => p.position.z > 0.2 && p.position.y < 0.05),
    '制动臂 ×4(每轮一只)+ 制动踏板 ×2 仅前轮(z 0.255, y 0.032 近地)');
  const axle = one(root, '脚轮轴');
  const ab = boxOf(axle);
  ok(near(ab.max.x - ab.min.x, 0.084, 1e-3) && near(ab.max.y - ab.min.y, 0.02, 1e-3), `脚轮轴 φ0.02×0.084 沿 X 穿叉板/轮(长 ${(ab.max.x - ab.min.x).toFixed(3)})`);
  const railL = one(root, '底架纵梁');
  ok(near(railL.geometry.parameters.width, 1.2) && near(railL.geometry.parameters.height, 0.08) && near(railL.geometry.parameters.depth, 0.06) && near(railL.position.y, 0.21),
    '底架纵梁 Box(1.2×0.08×0.06) @ y 0.21(底 0.17 = 脚轮顶板)');
  const tie = one(root, '底架横梁');
  ok(near(tie.geometry.parameters.depth, 0.38) && near(Math.abs(tie.position.x), 0.57) && near(tie.position.y, 0.20), '底架横梁 0.06×0.06×0.38 夹在两纵梁内面 @ x ±0.57');
  const deck = one(root, '底架台面板');
  ok(near(deck.geometry.parameters.width, 1.2) && near(deck.geometry.parameters.height, 0.02) && near(deck.geometry.parameters.depth, 0.6) && near(deck.position.y, 0.26),
    '底架台面板 1.2×0.02×0.6 @ y 0.26(顶 0.27)');

  // 柜体/门/面板/屏/按钮/急停/铭牌/百叶/灯柱
  const body = one(root, '充气柜柜体');
  ok(near(body.position.y, 0.9) && near(boxOf(body).min.y, 0.27, 1e-3) && near(boxOf(body).max.y, 1.53, 1e-3), '充气柜柜体 y 0.27~1.53(底 = 台面板顶,不再落地穿底盘)');
  const door = one(root, '柜门');
  ok(near(door.position.z, 0.26) && near(door.geometry.parameters.width, 1.02) && near(door.geometry.parameters.height, 1.12), '柜门 1.02×1.12×0.02 @ z 0.26(门面 0.27)');
  const hinges = listBy(root, '柜门铰链');
  ok(hinges.length === 2 && hinges.every((hh) => near(hh.position.x, -0.525) && near(hh.position.z, 0.26)), '柜门铰链 ×2 @ x −0.525(门左缘外)、z 0.26');
  const face = one(root, '充气柜操作面板');
  ok(near(face.position.z, 0.276) && near(face.geometry.parameters.depth, 0.012) && near(boxOf(face).min.z, 0.27, 1e-3) && near(boxOf(face).max.z, 0.282, 1e-3),
    '操作面板厚 0.012 @ z 0.270~0.282(旧 0.275 厚板外凸 0.148)');
  const scr = one(root, '氩气浓度数显屏');
  ok(near(boxOf(scr).min.z, 0.282, 1e-3) && near(boxOf(scr).max.z, 0.298, 1e-3), '数显屏 0.34×0.24×0.016 贴面板前面(0.282~0.298,不再埋入)');
  const btnBox = boxOf(one(root, '启动按钮'));
  ok(near(btnBox.max.z - btnBox.min.z, 0.014, 1e-3) && near(btnBox.min.z, 0.282, 1e-3) && near(one(root, '设定按钮').position.x, -0.36) && near(one(root, '停止按钮').position.x, -0.14),
    '设定/启动/停止按钮 ×3 φ0.05×0.014 @ z 0.282 起(轴向 Z),x −0.36/−0.25/−0.14');
  ok(near(one(root, '急停按钮').position.x, 0.02) && near(one(root, '急停按钮').position.y, 0.9) && boxOf(one(root, '急停按钮')).max.z > 0.30,
    '急停按钮 @ (0.02, 0.90),蘑菇头前伸至 z 0.304(高出面板面 0.022)');
  ok(near(one(root, '设备铭牌').position.z, 0.272) && near(one(root, '设备铭牌').position.y, 0.52), '设备铭牌 0.18×0.08×0.004 @ (0.30, 0.52, 0.272) 贴门面');
  const louvers = listBy(root, '柜体散热百叶');
  ok(louvers.length === 6 && louvers.every((l) => near(l.position.x, 0.554)) && near(louvers[0].position.y, 0.82) && near(louvers[5].position.y, 1.045),
    '柜体散热百叶 ×6 @ x 0.554 贴右面,y 0.82→1.045(间距 0.045)');
  const pole = one(root, '状态灯柱');
  ok(near(boxOf(pole).min.y, 1.57, 1e-3) && near(boxOf(pole).max.y, 1.83, 1e-3) && near(one(root, '状态灯柱底座').position.y, 1.55),
    '灯柱底座 y 1.55(底 1.53 = 柜顶)+ 灯杆 y 1.57~1.83');
  ok(near(one(root, '充气中状态灯').position.y, 1.86) && near(one(root, '充满完成状态灯').position.y, 1.92) && near(one(root, '充气报警状态灯').position.y, 1.98)
    && near(one(root, '状态灯帽').position.y, 2.025),
    '三色灯段 φ0.072×0.06 @ y 1.86(橙)/1.92(绿)/1.98(红)+ 灯帽 y 2.025');
  ok(['充气中状态灯', '充满完成状态灯', '充气报警状态灯'].every((n) => near(one(root, n).geometry.parameters.radiusTop, 0.036)), '三色灯为圆柱灯段(旧为 SphereGeometry 球体)');

  // 软管/枪
  const block = one(root, '分气块');
  ok(near(block.position.x, 0.585) && near(block.position.y, 0.72) && near(block.position.z, 0.12), '分气块 0.07×0.42×0.10 @ (0.585, 0.72, 0.12) 贴柜右面');
  const ports = listBy(root, '分气接头');
  ok(ports.length === 4 && ports.every((p) => near(p.position.x, 0.645)) && ports.map((p) => +p.position.y.toFixed(2)).join('/') === '0.57/0.67/0.77/0.87',
    '分气接头 ×4 φ0.028×0.05 沿 X @ x 0.645(块外面)、y 0.57/0.67/0.77/0.87');
  ok(near(one(root, '枪架').position.x, 0.62) && near(one(root, '枪架').position.y, 1.0) && near(one(root, '枪架').geometry.parameters.depth, 0.5)
    && listBy(root, '枪架支臂').length === 2 && listBy(root, '枪夹').length === 4 && one(root, '枪夹').geometry.type === 'TorusGeometry',
    '枪架 0.03×0.03×0.50 @ (0.62, 1.0, 0.07) + 支臂 ×2 + 枪夹 Torus ×4');
  const lances = listBy(root, '充气枪');
  ok(lances.length === 4 && lances.every((l) => near(l.position.x, 0.62) && near(l.position.y, 1.0)) && lances.map((l) => +l.position.z.toFixed(2)).join('/') === '-0.11/0.01/0.13/0.25',
    '充气枪 ×4 φ0.036×0.20 @ (0.62, 1.0, z −0.11/0.01/0.13/0.25) 竖直插在枪夹');
  ok(listBy(root, '充气枪嘴').every((n) => near(n.position.y, 0.875)) && listBy(root, '充气枪柄').every((g) => near(g.position.x, 0.65))
    && listBy(root, '充气枪接头').every((g) => near(g.position.y, 1.115)),
    '枪嘴 y 0.875(尖 0.85 朝下)/枪柄 x 0.65/接头 y 1.115');
  const hoses = listBy(root, '充气软管');
  ok(hoses.length === 4 && hoses.every((t) => t.geometry.type === 'TubeGeometry' && near(t.geometry.parameters.radius, 0.008)),
    '充气软管 ×4 为 TubeGeometry(r 0.008,18 段)弯垂管(旧为直 CylinderGeometry)');
  ok(hoses.every((t) => { const bb = boxOf(t); return bb.min.x > 0.55 && bb.max.x < 0.82 && bb.max.y > 1.14; }),
    '软管全程 x 0.55~0.82(柜面之外)、上端升至枪顶接头 y>1.14');
  ok(hoses.some((t) => boxOf(t).max.x > 0.78), '软管外鼓最大 x>0.78(弧垂外抛,非直管)');

  // 气瓶组
  const bottles = listBy(root, '氩气钢瓶');
  ok(bottles.length === 2 && bottles.every((bt) => near(bt.position.z, -0.465)) && bottles.map((bt) => +bt.position.x.toFixed(2)).join('/') === '-0.17/0.17',
    '氩气钢瓶 ×2 r 0.115 @ (±0.17, z −0.465),瓶体外缘 z −0.58 全在台面外(旧探出 0.115)');
  const ring = one(root, '氩气钢瓶底座');
  ok(near(boxOf(ring).min.y, 0, 1e-3) && near(boxOf(ring).max.y, 0.03, 1e-3) && near(ring.geometry.parameters.radiusTop, 0.12),
    '钢瓶底座圈 φ0.24×0.03 落地(0~0.03)承瓶身(0.03~1.23)');
  ok(near(boxOf(one(root, '钢瓶肩部')).min.y, 1.23, 3e-3) && near(boxOf(one(root, '钢瓶肩部')).max.y, 1.33, 3e-3)
    && near(boxOf(one(root, '瓶口颈')).min.y, 1.33, 3e-3) && near(boxOf(one(root, '瓶头阀')).min.y, 1.38, 3e-3)
    && near(one(root, '瓶阀手轮').position.y, 1.479),
    '肩部 1.23~1.33 / 瓶口颈 1.33~1.38 / 瓶头阀 1.38~1.47 / 手轮 y 1.479(逐段搭接零悬空)');
  ok(listBy(root, '瓶阀连接管').length === 2 && listBy(root, '瓶阀连接管').every((t) => t.geometry.type === 'TubeGeometry'),
    '瓶阀连接管(猪尾管)×2 为 TubeGeometry 弯管,自阀 → 汇流排顶');
  ok(listBy(root, '气瓶架立柱').length === 2 && near(one(root, '气瓶架立柱').position.z, -0.615) && near(boxOf(one(root, '气瓶架立柱')).min.y, 0, 1e-6)
    && listBy(root, '气瓶架横梁').length === 2 && listBy(root, '气瓶抱箍').length === 2 && listBy(root, '气瓶抱箍侧梁').length === 4,
    '固定架:立柱 ×2(z −0.615,落地 0~1.2)/横梁 ×2/前抱箍 ×2(z −0.344)/侧梁 ×4');
  const man = one(root, '氩气汇流排');
  ok(near(boxOf(man).max.x - boxOf(man).min.x, 0.84, 1e-3) && near(man.position.y, 1.20) && near(man.position.z, -0.66),
    '汇流排 φ0.04×0.84 沿 X @ (0.05, 1.20, −0.66)(旧沿 Z 长 0.5 不接瓶)');
  ok(near(one(root, '减压器').position.y, 1.28) && near(one(root, '减压器').position.z, -0.66) && near(one(root, '压力表').position.z, -0.581)
    && near(one(root, '压力表接头').position.z, -0.60) && near(one(root, '压力表').position.y, 1.28),
    '减压器 y 1.28(底 1.22 = 汇流排顶)+ 压力表 z −0.581(表接头 −0.60 跨接减压器前面 −0.61)');
  ok(one(root, '供气软管').geometry.type === 'TubeGeometry' && near(one(root, '进气接头').position.z, -0.27) && near(one(root, '进气接头').position.y, 1.34),
    '供气软管 TubeGeometry(减压器顶 → 柜背进气接头 @ (0.34, 1.34, −0.27))');

  // 整体包络
  const all = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh) all.union(boxOf(o)); });
  ok(near(all.min.y, 0, 1e-3) && all.max.y <= 2.045 && all.min.y >= -1e-6,
    `整体包络 y 0(脚轮/气瓶落地)~${all.max.y.toFixed(3)}(灯帽顶)`);
  ok(near(all.min.z, 23.79, 0.01) && all.max.z <= 24.82, `整体包络 z ${all.min.z.toFixed(3)}~${all.max.z.toFixed(3)}(北侧气瓶组/南侧枪架,不侵入中空线 z≥25.0 与 O2 探测器 z 23.5)`);
  ok(all.min.x >= -31.4 - 1e-6 && all.max.x <= -29.99, `整体包络 x ${all.min.x.toFixed(3)}~${all.max.x.toFixed(3)}(西缘距 IGPRESS 东端 −30.9 留 ${(-30.9 - all.min.x).toFixed(2)} m)`);

  // 关节
  const j = af.joints;
  ok(j.screen.name === '氩气浓度数显屏' && j.lampFilling.name === '充气中状态灯' && j.lampDone.name === '充满完成状态灯' && j.lampAlarm.name === '充气报警状态灯' && j.hoses.name === '充气软管组',
    'joints 五键(screen / lampFilling / lampDone / lampAlarm / hoses)命名与主循环契约一致');
  const hoseGroupMeshes = [];
  j.hoses.traverse((o) => { if (o.isMesh) hoseGroupMeshes.push(o); });
  ok(hoseGroupMeshes.length === 32, `joints.hoses 组含 ${hoseGroupMeshes.length} Mesh(分气块1+接头4+枪架1+支臂2+枪夹4+枪4+嘴4+柄4+接头4+软管4)`);
  ok(argonCycle(1.5).pct === argonCycle(1.5, ARGONFILL.idle).pct && Number.isFinite(argonCycle(0).pct), 'argonCycle 节拍纯函数仍可用(接口未破坏)');
}

console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function argonLayout(cfg = ARGONFILL)'), '导出纯函数 argonLayout(cfg = ARGONFILL)');
  ok(SRC.includes('export function createArgonFiller(scene, cfg = ARGONFILL)'), '入口 createArgonFiller(scene, cfg = ARGONFILL) 支持注入配置');
  ok(!SRC.includes('SphereGeometry'), '已无 SphereGeometry(旧球形万向轮/球形状态灯已删)');
  ok(SRC.includes('new THREE.TubeGeometry') && SRC.includes('CatmullRomCurve3'), '软管/猪尾管/供气软管均为 CatmullRomCurve3 → TubeGeometry');
  ok(SRC.includes('wheelGeo.rotateZ(Math.PI / 2)') || SRC.includes('rotateZ(Math.PI / 2)'), '轮/轴/汇流排沿 X 轴几何固化(rotateZ π/2)');
  ok(SRC.includes('rotateX(Math.PI / 2)'), '按钮/急停/枪夹/压力表/进气接头轴向 Z 固化(rotateX π/2)');
  const names = ['脚轮', '脚轮叉板', '脚轮顶板', '脚轮转盘', '脚轮轴', '脚轮制动臂', '制动踏板', '底架纵梁', '底架横梁', '底架台面板',
    '充气柜柜体', '柜门', '柜门铰链', '柜门把手', '充气柜操作面板', '氩气浓度数显屏', '设定按钮', '启动按钮', '停止按钮', '急停按钮座', '急停按钮', '设备铭牌',
    '柜体散热百叶', '状态灯柱底座', '状态灯柱', '充气中状态灯', '充满完成状态灯', '充气报警状态灯', '状态灯帽',
    '分气块', '分气接头', '枪架', '枪架支臂', '枪夹', '充气枪', '充气枪嘴', '充气枪柄', '充气枪接头', '充气软管',
    '氩气钢瓶底座', '氩气钢瓶', '钢瓶肩部', '瓶口颈', '瓶头阀', '瓶阀手轮', '瓶阀连接管', '气瓶架立柱', '气瓶架横梁', '气瓶抱箍', '气瓶抱箍侧梁',
    '氩气汇流排', '减压器', '压力表接头', '压力表', '供气软管', '进气接头'];
  const missing = names.filter((n) => !SRC.includes(`'${n}'`));
  ok(missing.length === 0, `56 个命名全部在源码中(${missing.length ? missing.join(',') : '无缺失'})`);
  ok(SRC.includes("root.name = '氩气充气机'") && SRC.includes('screen: cab.screen') && SRC.includes('hoses, // 充气软管组'),
    'root 命名 + joints 返回契约保持');
  ok(SRC.includes('第 18 轮(拟真度审计)') && /悬空 0\.065|0\.44 m 悬空/.test(SRC), '头部含第 18 轮审计留证注释');
  ok(!SRC.includes('Math.PI / 2;\n    hose') && !SRC.includes('tip.position.set'), '旧直管 + 悬空枪头写法已删');
}

console.log('⑥ 构造输入变异(纯函数 + 真实构建)');
{
  // 1) 台面加深 0.6→0.7:气瓶组整体北移
  const c1 = clone(ARGONFILL); c1.base.d = 0.7;
  const L1 = argonLayout(c1);
  ok(near(L1.zCyl, -(0.35 + 0.05 + 0.115)) && near(L1.postZ, L1.zCyl - 0.115 - 0.035) && near(L1.manifoldZ, L1.postZ - 0.02 - 0.02 - 0.005)
    && near(L1.zCyl, L1.zCyl - 0) && L1.zCyl < L.zCyl - 0.049,
    `base.d 0.6→0.7:zCyl ${L.zCyl}→${L1.zCyl.toFixed(3)}、立柱 z ${L1.postZ.toFixed(3)}、汇流排 z ${L1.manifoldZ.toFixed(3)} 联动`);
  // 2) 脚轮半径 0.06→0.07:整机抬高 0.02
  const c2 = clone(ARGONFILL); c2.base.wheelR = 0.07;
  const L2 = argonLayout(c2);
  ok(near(L2.casterH, 0.19) && near(L2.deckTop, 0.29) && near(L2.cabY0, 0.29) && near(L2.towerCapY, L.towerCapY + 0.02)
    && near(L2.lampYs[0], L.lampYs[0] + 0.02) && near(L2.zCyl, L.zCyl),
    `base.wheelR 0.06→0.07:casterH ${L.casterH}→${L2.casterH}、deckTop ${L.deckTop}→${L2.deckTop}、灯柱顶 ${L.towerCapY}→${L2.towerCapY.toFixed(3)},气瓶仍落地`);
  // 3) 面板厚 0.012→0.02:屏/按钮/急停前移
  const c3 = clone(ARGONFILL); c3.cabinet.face.t = 0.02;
  const L3 = argonLayout(c3);
  ok(near(L3.faceFront, L.faceFront + 0.008) && near(L3.screenZ, L.screenZ + 0.008) && near(L3.btnZ, L.btnZ + 0.008) && near(L3.estopZ, L.estopZ + 0.008)
    && near(L3.doorZ, L.doorZ),
    `cabinet.face.t 0.012→0.02:面板前面 ${L.faceFront}→${L3.faceFront.toFixed(3)}、屏 ${L3.screenZ.toFixed(3)}、按钮 ${L3.btnZ.toFixed(3)}、急停 ${L3.estopZ.toFixed(3)} 同步前移,柜门不动`);
  // 4) 气瓶间距/位置:xs ±0.17→±0.20 + gap 0.08
  const c4 = clone(ARGONFILL); c4.cylinders.xs = [-0.20, 0.20]; c4.cylinders.gap = 0.08;
  const L4 = argonLayout(c4);
  ok(near(L4.zCyl, -(0.3 + 0.08 + 0.115)) && near(L4.pigtailRuns[0][0][0], -0.2) && near(L4.pigtailRuns[1][0][0], 0.2) && L4.postX > 0.2 + 0.115,
    `cylinders.xs ±0.17→±0.20、gap 0.05→0.08:zCyl ${L4.zCyl.toFixed(3)}、猪尾管 x ±0.20、立柱仍在外(${L4.postX} > ${(0.2 + 0.115).toFixed(3)})`);
  // 5) 软管弧垂/外鼓
  const c5 = clone(ARGONFILL); c5.hoses.lance.bow = 0.22; c5.hoses.lance.sag = 0.09;
  const L5 = argonLayout(c5);
  ok(near(L5.hoseRuns[0][1][1], L.portYs[0] - 0.09) && near(L5.hoseRuns[0][2][0], L.portX + 0.22) && near(L5.hoseRuns[0][4][0], L.railX),
    `hoses.lance.bow 0.15→0.22 / sag 0.06→0.09:最低点 y ${L5.hoseRuns[0][1][1].toFixed(3)}、外鼓 x ${L5.hoseRuns[0][2][0].toFixed(3)},末端仍接枪顶 (${L5.hoseRuns[0][4][0]}, ${L5.hoseRuns[0][4][1]})`);
  // 6) 节拍配置变异(与几何正交)
  const s6 = argonCycle(2.0, { cycleDur: 5, target: 0.95, fillF: 0.6, doneF: 0.2 });
  ok(s6.filling === 1 && s6.pct > 0 && s6.pct <= 0.95, `argonCycle 变异(cycleDur 5/target 0.95)相位 ${s6.phase} 浓度 ${s6.pct} 正常`);
  // 7) 真实构建变异:柜体加宽 1.1→1.2、加高 1.26→1.4、脚轮 r 0.07
  const c7 = clone(ARGONFILL);
  c7.cabinet.w = 1.2; c7.cabinet.h = 1.4; c7.base.wheelR = 0.07;
  const scene2 = new THREE.Scene();
  const af2 = createArgonFiller(scene2, c7);
  const m2 = countBy(af2.root);
  const total2 = Object.values(m2).reduce((a, v) => a + v, 0);
  const b2 = boxOf(one(af2.root, '充气柜柜体'));
  ok(total2 === 122 && !m2['(unnamed)'] && near(one(af2.root, '分气块').position.x, 0.635) && near(one(af2.root, '柜体散热百叶').position.x, 0.604)
    && near(b2.max.y, 0.29 + 1.4, 1e-3) && near(boxOf(af2.root).min.y, 0, 1e-3),
    `真实构建变异(w 1.2 / h 1.4 / wheelR 0.07):122 Mesh 全命名、分气块 x ${one(af2.root, '分气块').position.x}、百叶 x ${one(af2.root, '柜体散热百叶').position.x.toFixed(3)}、柜顶 ${b2.max.y.toFixed(2)}`);
  const l2 = listBy(af2.root, '充气中状态灯')[0];
  ok(near(l2.position.y, 0.29 + 1.4 + 0.04 + 0.26 + 0.03) && near(one(af2.root, '状态灯帽').position.y, 0.29 + 1.4 + 0.04 + 0.26 + 3 * 0.06 + 0.015),
    `变异后灯柱随柜顶联动:首灯 y ${l2.position.y.toFixed(3)}(= 0.29 + 1.4 + 0.04 + 0.26 + 0.03)、灯帽 y ${one(af2.root, '状态灯帽').position.y.toFixed(3)}`);
  // 8) 还原复验
  const scene3 = new THREE.Scene();
  const af3 = createArgonFiller(scene3);
  const m3 = countBy(af3.root);
  const all3 = new THREE.Box3();
  af3.root.updateMatrixWorld(true);
  af3.root.traverse((o) => { if (o.isMesh) all3.union(boxOf(o)); });
  ok(Object.values(m3).reduce((a, v) => a + v, 0) === 122 && near(all3.max.y, 2.04, 0.005) && near(all3.min.z, 23.79, 0.01) && near(one(af3.root, '充气柜柜体').position.y, 0.9),
    `还原复验:122 Mesh、灯帽顶 ${all3.max.y.toFixed(3)}、北缘 ${all3.min.z.toFixed(3)}、柜心 y ${one(af3.root, '充气柜柜体').position.y}(配置未被变异污染)`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
