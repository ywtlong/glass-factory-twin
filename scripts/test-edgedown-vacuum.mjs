// 第 14 轮守卫(2026-12-17):磨边联线自动下片台 卸片机械手吸盘架 真空回路(MP-11 同构)
// 背景:EDGEDOWN.manipulator 吸盘架只有 6 只单层黑橡胶碗 + 一根无名"装饰软管"
//   (CylinderGeometry(0.014,0.014,0.5,6) @ (0.18,-0.35,0) rot.x 0.4),软管整根挂在
//   玻璃下方(y -0.58..-0.12,低于玻璃顶 -0.0925)且不与任何吸盘/分配管相连;无双层
//   吸盘内层支撑杯、无吸盘杆、无真空分配管/总管、无独立气阀、无真空压力表。
// 本轮对照 MP-11(瑞龙 SY-4028「真空吸盘 NBR 双层吸附结构 + 每个吸盘独立阀门」;
//   晶菱 JLSP-3624「吸盘吹压缩空气快速释放玻璃」)补齐吸盘架真空回路。
// 用法:node scripts/test-edgedown-vacuum.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { EDGEDOWN } from '../src/config/equipment-config.js';
import { manipVacLayout, createEdgeDown } from '../src/factory/equipment/edge-down.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const M = EDGEDOWN.manipulator;
const V = M.vac;
const LAY = manipVacLayout(M);

console.log('① 配置契约:frameH 入配置 + vac 段齐备且量纲自洽');
{
  ok(M.frameH === 0.05, `吸盘架板厚入配置 frameH=${M.frameH}`);
  ok(!!V, 'manipulator.vac 段存在');
  ok(V.innerR > 0 && V.innerR < M.cupR * 0.7, `内层支撑杯半径 ${V.innerR} < 外层碗底半径 ${(M.cupR * 0.7).toFixed(4)}(可嵌入)`);
  ok(V.innerH > 0 && V.innerH < 0.07 && V.innerR > V.stemR, `内层杯高 ${V.innerH} < 外层碗高 0.07 且粗于吸盘杆 ${V.stemR}`);
  ok(V.stemR > 0 && V.manR > V.stemR, `吸盘杆 r=${V.stemR} < 支分配管 r=${V.manR}`);
  ok(V.headerR > V.manR, `总管 r=${V.headerR} > 支分配管 r=${V.manR}(汇流截面更大)`);
  ok(V.manGap > 0 && V.tail > 0, `管间隙 ${V.manGap}/端部余量 ${V.tail} 为正`);
  ok(V.valveR > V.manR && V.valveH > V.valveR, `气阀阀体 r=${V.valveR} > 管 r=${V.manR} 且长 ${V.valveH}`);
  ok(V.knobR > 0 && V.knobH > 0, `气阀旋钮 r=${V.knobR} h=${V.knobH}`);
  ok(V.gaugeR > 0 && V.gaugeT > 0 && V.hoseR > 0 && V.hoseR < V.gaugeR, `压力表 r=${V.gaugeR} t=${V.gaugeT};软管 r=${V.hoseR}`);
  ok(V.gaugeX < 0 && V.headerX < 0, `总管/压力表均在架西侧(x<0,避开悬臂梁端):headerX=${V.headerX}, gaugeX=${V.gaugeX}`);
  ok(V.steel !== undefined && V.face !== undefined && V.needle !== undefined && V.knob !== undefined && V.cup !== undefined, '真空回路配色齐备(cup/steel/face/needle/knob)');
}

console.log('② manipVacLayout 独立 oracle:双层吸盘/吸盘杆/分配管/总管/气阀/压力表');
{
  const frameTopY = M.frameH / 2;
  const frameBotY = -M.frameH / 2;
  const cupY = -0.055;
  const cupH = 0.07;
  const cupTopY = cupY + cupH / 2;
  const cupBotY = cupY - cupH / 2;
  const glassTopY = -0.1 + 0.015 / 2;
  ok(near(LAY.frameTopY, frameTopY) && near(LAY.frameBotY, frameBotY), `架板上下表面 ±${frameTopY}(实 ${LAY.frameTopY}/${LAY.frameBotY})`);
  ok(LAY.cupY === cupY && LAY.cupH === cupH && near(LAY.cupTopY, cupTopY) && near(LAY.cupBotY, cupBotY), `外层橡胶碗中心 ${LAY.cupY}/高 ${LAY.cupH}(顶 ${LAY.cupTopY},底 ${LAY.cupBotY})`);

  // 外层碗仍在玻璃上方(既有口径留证):碗底 -0.09 高于玻璃顶 -0.0925
  ok(cupBotY - glassTopY > 0 && cupBotY - glassTopY < 0.005, `外层碗底 ${cupBotY} 高于玻璃顶 ${glassTopY.toFixed(4)} 仅 ${((cupBotY - glassTopY) * 1000).toFixed(1)} mm(吸持贴合口径)`);

  // 吸盘阵列 2×3
  const expX = [0, 1, 2].map((j) => (j - (M.cols - 1) / 2) * M.gap * 0.5);
  const expZ = [0, 1].map((i) => (i - (M.rows - 1) / 2) * M.gap);
  ok(LAY.cupXs.length === M.cols && LAY.cupXs.every((x, j) => near(x, expX[j])), `吸盘列 x=${JSON.stringify(LAY.cupXs.map((x) => +x.toFixed(3)))}`);
  ok(LAY.rowZs.length === M.rows && LAY.rowZs.every((z, i) => near(z, expZ[i])), `吸盘行 z=${JSON.stringify(LAY.rowZs.map((z) => +z.toFixed(3)))}`);
  ok(LAY.cupXs.length * LAY.rowZs.length === 6, '吸盘共 2×3=6 只');

  // 内层支撑杯:嵌于外层碗内、底高于碗口、低于碗顶
  ok(LAY.innerCups.length === 6, `内层支撑杯 6 只(${LAY.innerCups.length})`);
  const innerBot = V.innerY - V.innerH / 2;
  const innerTop = V.innerY + V.innerH / 2;
  ok(LAY.innerCups.every((p) => near(p.y, V.innerY)), `内层杯中心 y=${V.innerY}`);
  ok(innerBot > cupBotY && innerTop < cupTopY, `内层杯 y∈[${innerBot.toFixed(3)},${innerTop.toFixed(3)}] 在外层碗 [${cupBotY.toFixed(3)},${cupTopY.toFixed(3)}] 内(底高于碗口 ${((innerBot - cupBotY) * 1000).toFixed(1)} mm)`);
  ok(innerBot - glassTopY > 0, `内层杯底 ${innerBot.toFixed(3)} 不触玻璃顶 ${glassTopY.toFixed(4)}`);
  ok(LAY.innerCups.every((p, k) => near(p.x, LAY.cupXs[k % M.cols]) && near(p.z, LAY.rowZs[Math.floor(k / M.cols)])), '内层杯与吸盘逐位同轴(x/z 一致)');

  // 支分配管 / 总管
  const manY = frameTopY + V.manGap + V.manR;
  const cx = ((M.cols - 1) / 2) * M.gap * 0.5;
  const cz = ((M.rows - 1) / 2) * M.gap;
  const branchX1 = cx + V.tail;
  ok(near(LAY.manY, manY), `分配管轴心 y = frameTopY+manGap+manR = ${manY.toFixed(4)}(架背面上方,不侵入 -y 玻璃侧)`);
  ok(LAY.branches.length === M.rows, `支分配管 ${M.rows} 根(每行一根)`);
  ok(LAY.branches.every((b, i) => near(b.y, manY) && near(b.z, LAY.rowZs[i]) && near(b.len, branchX1 - V.headerX)), `支分配管沿 X 跨 [${V.headerX}, ${branchX1.toFixed(3)}] 长 ${(branchX1 - V.headerX).toFixed(3)}`);
  ok(LAY.branches.every((b) => b.x - b.len / 2 <= V.headerX + 1e-9 && b.x + b.len / 2 >= branchX1 - 1e-9), '支分配管两端覆盖总管端与末列吸盘外侧');
  ok(expX.every((x) => x > V.headerX && x < branchX1), `各列吸盘 x∈(${V.headerX}, ${branchX1.toFixed(3)}) 均落在支分配管跨度内`);
  const headerZ = cz + V.tail;
  ok(LAY.header && near(LAY.header.x, V.headerX) && near(LAY.header.y, manY) && near(LAY.header.len, headerZ * 2), `真空总管沿 Z 长 ${(headerZ * 2).toFixed(3)} @ x=${LAY.header.x}`);
  ok(LAY.header.len / 2 >= cz + 1e-9, `总管半长 ${(LAY.header.len / 2).toFixed(3)} ≥ 行位 ${cz}(覆盖两行支管)`);

  // 吸盘杆:杯顶 → 分配管轴心
  ok(LAY.stems.length === 6, `吸盘杆 6 根(${LAY.stems.length})`);
  ok(LAY.stems.every((s) => near(s.len, manY - cupTopY) && near(s.y + s.len / 2, manY) && near(s.y - s.len / 2, cupTopY)), `吸盘杆 y∈[${cupTopY}, ${manY.toFixed(4)}] 长 ${(manY - cupTopY).toFixed(4)}:自杯顶穿架接支分配管`);
  ok(LAY.stems.every((s, k) => near(s.x, LAY.cupXs[k % M.cols]) && near(s.z, LAY.rowZs[Math.floor(k / M.cols)])), '吸盘杆与吸盘逐位同轴');

  // 每行独立气阀:阀体套支管东端、旋钮立阀体顶
  ok(LAY.rows.length === M.rows, `独立气阀 ${M.rows} 只(每行一只)`);
  const valveX = branchX1 - V.valveH / 2;
  ok(LAY.rows.every((r, i) => near(r.z, LAY.rowZs[i]) && near(r.valveX, valveX) && near(r.valveY, manY)), `阀体中心 x=${valveX.toFixed(3)} 轴沿 X 同支管轴心`);
  ok(LAY.rows.every((r) => r.valveX - V.valveH / 2 >= V.headerX && r.valveX + V.valveH / 2 <= branchX1 + 1e-9), `阀体 x∈[${(valveX - V.valveH / 2).toFixed(3)}, ${(valveX + V.valveH / 2).toFixed(3)}] 落在支分配管上`);
  ok(LAY.rows.every((r) => near(r.knobX, r.valveX) && near(r.knobY, manY + V.valveR + V.knobH / 2)), `旋钮底 ${(manY + V.valveR).toFixed(4)} = 阀体顶(立于阀体上)`);

  // 压力表:表盘贴架背面、表圈同轴、红针在盘面之上且不出盘
  const ga = LAY.gauge;
  ok(near(ga.x, V.gaugeX) && near(ga.z, V.gaugeZ) && near(ga.y, frameTopY + V.gaugeT / 2), `表盘中心 (${ga.x}, ${ga.y.toFixed(4)}, ${ga.z}) 贴架背面(y 底 = ${(ga.y - V.gaugeT / 2).toFixed(4)} = 架顶 ${frameTopY})`);
  ok(near(ga.ringY, ga.y), '表圈与表盘同轴同高');
  ok(near(ga.needleY, frameTopY + V.gaugeT + 0.002), `红针 y=${ga.needleY.toFixed(4)} 在表盘顶面 ${(frameTopY + V.gaugeT).toFixed(4)} 上方 2 mm`);
  const needleReach = Math.hypot(ga.needleX - ga.x, ga.needleZ - ga.z) + (V.gaugeR * 0.8) / 2;
  ok(needleReach < V.gaugeR, `指针最大外伸 ${needleReach.toFixed(4)} < 表盘半径 ${V.gaugeR}(不出盘)`);
  ok(Math.abs(ga.x) + V.gaugeR <= M.frameWid / 2, `表盘 x∈[${(ga.x - V.gaugeR).toFixed(3)}, ${(ga.x + V.gaugeR).toFixed(3)}] 不超架宽 ±${M.frameWid / 2}`);
  ok(Math.abs(ga.z) + V.gaugeR <= M.frameLen / 2, `表盘 z∈[${(ga.z - V.gaugeR).toFixed(3)}, ${(ga.z + V.gaugeR).toFixed(3)}] 不超架长 ±${M.frameLen / 2}`);
  ok(ga.z - V.gaugeR > LAY.header.len / 2, `表盘最小 z=${(ga.z - V.gaugeR).toFixed(3)} > 总管南端 ${(LAY.header.len / 2).toFixed(3)}:与总管净空 ${((ga.z - V.gaugeR) - LAY.header.len / 2).toFixed(3)}`);

  // 避开悬臂梁端(梁端局部 x≥0、|z|≤0.09、|y|≤0.11):本侧新件均落界外
  const beamHalfD = 0.09;
  const beamHalfH = 0.11;
  ok(V.headerX + V.headerR < 0 && V.gaugeX + V.gaugeR < 0, `总管/表全在 x<0(${(V.headerX + V.headerR).toFixed(3)} / ${(V.gaugeX + V.gaugeR).toFixed(3)}) 避开梁端`);
  ok(cz - Math.max(V.manR, V.valveR) > beamHalfD, `支管/阀体 z 内缘 ${(cz - Math.max(V.manR, V.valveR)).toFixed(3)} > 梁半深 ${beamHalfD}`);
  ok(LAY.rows.every((r) => r.knobY + V.knobH / 2 < beamHalfH), `旋钮顶 ${(LAY.rows[0].knobY + V.knobH / 2).toFixed(3)} < 梁高半深 ${beamHalfH}(且 z 已在梁外)`);

  // 软管控制点:总管北端 → 沿架背面 → 跨北端面;背面走线不涉玻璃
  const hp = LAY.hosePts;
  const z0 = -LAY.header.len / 2;
  ok(hp.length === 4, `软管 4 控制点(${hp.length})`);
  ok(near(hp[0][0], V.headerX) && near(hp[0][1], manY) && near(hp[0][2], z0), `起点 = 总管北端 (${V.headerX}, ${manY.toFixed(3)}, ${z0.toFixed(3)})`);
  ok(hp[3][2] < -(M.frameLen / 2), `终点 z=${hp[3][2]} 越过架北端面 -${M.frameLen / 2}(外引至真空泵)`);
  ok(hp.every((p) => p[1] - V.hoseR >= frameTopY - 0.015), `各控制点管底 ≥ 架背面附近(最低 ${Math.min(...hp.map((p) => p[1] - V.hoseR)).toFixed(4)})`);
  ok(hp.every((p) => p[1] - V.hoseR > glassTopY), '软管全在玻璃顶面之上(绝不从玻璃 -y 侧穿过)');
}

console.log('③ 缺陷留证:旧"装饰软管"整根挂在玻璃下方且不接任何吸盘/分配管');
{
  const glassTopY = -0.1 + 0.015 / 2;
  const glassBotY = -0.1 - 0.015 / 2;
  const oldHoseY = -0.35;
  const oldHoseHalfLen = 0.25; // Cylinder(0.014,0.014,0.5,6) 半长
  const oldTilt = 0.4;
  const oldTopY = oldHoseY + oldHoseHalfLen * Math.cos(oldTilt);
  const oldBotY = oldHoseY - oldHoseHalfLen * Math.cos(oldTilt);
  ok(oldTopY < glassBotY, `旧软管最高点 y=${oldTopY.toFixed(4)} < 玻璃底面 ${glassBotY.toFixed(4)}(整根悬在玻璃下方 ${((glassBotY - oldTopY) * 1000).toFixed(1)} mm)`);
  ok(oldHoseY - glassTopY < -0.2, `旧软管中心 y=${oldHoseY} 低于玻璃顶 ${glassTopY.toFixed(4)} 达 ${(glassTopY - oldHoseY).toFixed(2)} m`);
  ok(oldBotY < -0.5, `旧软管最低点 y=${oldBotY.toFixed(3)} 几乎触地(悬垂 0.58 m)`);
  // 旧构造与任何吸盘/管路的连接距离:旧软管顶端(-0.12 附近)离外层碗顶平面 0.10 m,
  // 且旧配置无 vac 段(无 innerR/manR/valveR/gaugeR 任何真空回路参数)
  const cupTopY = -0.02;
  ok(Math.abs(oldTopY - cupTopY) > 0.05, `旧软管顶端与吸盘碗顶(${cupTopY})相距 ${(Math.abs(oldTopY - cupTopY)).toFixed(3)} m,无任何连接`);
  // 旧软管顶端(轴线上端)到新总管北端的直线距离:旧件根本不在总管接头上
  const lay = manipVacLayout(M);
  const oldTop = { x: 0.18, y: -0.35 + 0.25 * Math.cos(0.4), z: 0 + 0.25 * Math.sin(0.4) };
  const hdEnd = { x: lay.hosePts[0][0], y: lay.hosePts[0][1], z: lay.hosePts[0][2] };
  const gapOld = Math.hypot(oldTop.x - hdEnd.x, oldTop.y - hdEnd.y, oldTop.z - hdEnd.z);
  ok(gapOld > 0.4, `旧软管顶端 (${oldTop.x}, ${oldTop.y.toFixed(3)}, ${oldTop.z.toFixed(3)}) 距总管北端接头 ${gapOld.toFixed(3)} m(未接管,非回路)`);
}

console.log('④ node 直构:逐件数量/位置/几何/朝向与纯函数布局吻合');
{
  const scene = new THREE.Scene();
  const api = createEdgeDown(scene);
  const root = api.root;
  const names = [];
  let flip = null;
  let vacGroup = null;
  root.traverse((o) => {
    if (o.name) names.push(o.name);
    if (o.name === '吸盘架(绕 X 翻转)') flip = o;
    if (o.name === '吸盘架真空回路') vacGroup = o;
  });
  const cnt = (n) => names.filter((x) => x === n).length;
  ok(cnt('吸盘架真空回路') === 1 && !!vacGroup && vacGroup.parent === flip, '真空回路组 ×1 挂在吸盘架(flip)组下');
  ok(cnt('真空吸盘(黑橡胶)') === 6, '外层橡胶碗仍为 6 只(既有件不动)');
  ok(cnt('真空吸盘内层支撑杯') === 6, '内层支撑杯 ×6');
  ok(cnt('吸盘杆') === 6, '吸盘杆 ×6');
  ok(cnt('真空支分配管') === 2, '支分配管 ×2(每行一根)');
  ok(cnt('真空总管') === 1, '真空总管 ×1');
  ok(cnt('真空气阀') === 2 && cnt('真空气阀旋钮') === 2, '气阀 ×2 + 旋钮 ×2');
  ok(cnt('真空压力表表盘') === 1 && cnt('真空压力表表圈') === 1 && cnt('真空压力表指针') === 1, '压力表:表盘/表圈/指针 各 1');
  ok(cnt('真空软管') === 1, '真空软管 ×1');
  ok(vacGroup.children.length === 23, `真空回路组内 23 件(${vacGroup.children.length})`);

  const pick = (n) => {
    const arr = [];
    root.traverse((o) => { if (o.name === n) arr.push(o); });
    return arr;
  };
  // 内层支撑杯 / 吸盘杆:逐位对 layout
  const innerSorted = pick('真空吸盘内层支撑杯').sort((a, b) => a.position.z - b.position.z || a.position.x - b.position.x);
  const layInner = [...LAY.innerCups].sort((a, b) => a.z - b.z || a.x - b.x);
  let e1 = 0;
  for (let i = 0; i < 6; i++) e1 = Math.max(e1, Math.abs(innerSorted[i].position.x - layInner[i].x), Math.abs(innerSorted[i].position.y - layInner[i].y), Math.abs(innerSorted[i].position.z - layInner[i].z));
  ok(e1 < 1e-9 && innerSorted.length === 6, `内层杯位置逐一吻合(最大偏差 ${e1.toExponential(2)})`);
  ok(innerSorted.every((m) => near(m.geometry.parameters.radiusTop, V.innerR) && near(m.geometry.parameters.height, V.innerH)), `内层杯几何 = Cyl(${V.innerR}, h ${V.innerH})`);
  const stems = pick('吸盘杆');
  ok(stems.length === 6 && stems.every((m) => near(m.geometry.parameters.height, LAY.stemLen) && near(m.geometry.parameters.radiusTop, V.stemR)), `吸盘杆几何 = Cyl(r ${V.stemR}, h ${LAY.stemLen.toFixed(3)})`);
  ok(stems.every((m) => near(m.position.y - m.geometry.parameters.height / 2, LAY.cupTopY) && near(m.position.y + m.geometry.parameters.height / 2, LAY.manY)), '吸盘杆下端 = 杯顶、上端 = 支分配管轴心');
  // 支分配管
  const branches = pick('真空支分配管');
  ok(branches.length === 2 && branches.every((m) => near(m.rotation.z, Math.PI / 2) && near(m.geometry.parameters.height, LAY.branches[0].len) && near(m.position.y, LAY.manY)), `支分配管 rotation.z=π/2 轴沿 X、长 ${LAY.branches[0].len.toFixed(3)}、y=${LAY.manY.toFixed(3)}`);
  ok(branches.every((m) => near(m.position.x, LAY.branches[0].x)), `支分配管中心 x=${LAY.branches[0].x}`);
  // 总管
  const header = pick('真空总管')[0];
  ok(near(header.rotation.x, Math.PI / 2) && near(header.geometry.parameters.height, LAY.header.len) && near(header.geometry.parameters.radiusTop, V.headerR), `真空总管 rotation.x=π/2 轴沿 Z、长 ${LAY.header.len.toFixed(3)}、r ${V.headerR}`);
  ok(near(header.position.x, V.headerX) && near(header.position.y, LAY.manY) && near(header.position.z, 0), '真空总管位于西侧(x=headerX,y=manY,z=0)');
  // 气阀 / 旋钮
  const valves = pick('真空气阀');
  const knobs = pick('真空气阀旋钮');
  ok(valves.length === 2 && valves.every((m) => near(m.rotation.z, Math.PI / 2) && near(m.geometry.parameters.radiusTop, V.valveR) && near(m.geometry.parameters.height, V.valveH)), `阀体 Cyl(r ${V.valveR}, h ${V.valveH}) 轴沿 X`);
  ok(knobs.length === 2 && knobs.every((m) => near(m.geometry.parameters.height, V.knobH) && near(m.position.y - V.knobH / 2, LAY.manY + V.valveR)), '旋钮底面 = 阀体顶面(manY+valveR)');
  ok(valves.every((v, i) => { const k = knobs.find((n) => near(n.position.z, v.position.z)); return k && near(k.position.x, v.position.x); }), '每行旋钮与阀体同 x/z');
  // 压力表
  const face = pick('真空压力表表盘')[0];
  const ring = pick('真空压力表表圈')[0];
  const needle = pick('真空压力表指针')[0];
  ok(near(face.position.x, V.gaugeX) && near(face.position.z, V.gaugeZ) && near(face.geometry.parameters.radiusTop, V.gaugeR) && near(face.geometry.parameters.height, V.gaugeT), `表盘 Cyl(r ${V.gaugeR}, t ${V.gaugeT}) @ (${face.position.x}, ${face.position.z})`);
  ok(near(face.position.y - V.gaugeT / 2, LAY.frameTopY) && face.rotation.x === 0, '表盘平贴架背面(轴沿 Y)');
  ok(near(ring.rotation.x, Math.PI / 2) && near(ring.geometry.parameters.radius, V.gaugeR) && near(ring.position.y, face.position.y), '表圈 Torus rotation.x=π/2、半径 = gaugeR、同轴');
  ok(near(needle.rotation.y, -0.5) && near(needle.geometry.parameters.width, V.gaugeR * 0.8) && near(needle.position.y - 0.002, face.position.y + V.gaugeT / 2), '红针偏转 -0.5 rad、长 0.8·gaugeR、位于表盘顶面上方 2 mm');
  // 软管:TubeGeometry 采样
  const hose = pick('真空软管')[0];
  ok(hose.geometry.type === 'TubeGeometry' && near(hose.geometry.parameters.radius, V.hoseR), `真空软管 TubeGeometry(r ${V.hoseR})`);
  const pos = hose.geometry.attributes.position;
  let minY = Infinity; let maxZ = -Infinity; let minZ = Infinity; let yInFrame = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
    minY = Math.min(minY, y); maxZ = Math.max(maxZ, z); minZ = Math.min(minZ, z);
    if (Math.abs(z) <= M.frameLen / 2 && Math.abs(x) <= M.frameWid / 2) yInFrame = Math.min(yInFrame, y);
  }
  ok(minY > LAY.frameTopY + 0.004, `软管全管顶点最低 y=${minY.toFixed(4)} > 架顶 ${LAY.frameTopY}(不穿架/不进玻璃侧)`);
  ok(yInFrame > LAY.frameTopY, `架投影内软管最低 y=${yInFrame.toFixed(4)} > 架顶(背面走线不贴穿)`);
  ok(minZ < -(M.frameLen / 2 + 0.04), `软管北伸至 z=${minZ.toFixed(3)} 越过架北端面 -${M.frameLen / 2}(外引成立)`);
  ok(maxZ < LAY.gauge.z - V.gaugeR, `软管最南 z=${maxZ.toFixed(3)} < 表盘北缘 ${(LAY.gauge.z - V.gaugeR).toFixed(3)}(不碰表)`);
  // 全体新件坐标有限
  const vacMeshes = [];
  vacGroup.traverse((o) => { if (o.isMesh) vacMeshes.push(o); });
  ok(vacMeshes.length === 23 && vacMeshes.every((m) => Number.isFinite(m.position.x) && Number.isFinite(m.position.y) && Number.isFinite(m.position.z)), '真空回路 23 个 mesh 位置全部有限');
}

console.log('⑤ 源码接线与命名');
{
  const src = fs.readFileSync('src/factory/equipment/edge-down.js', 'utf8');
  const cfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
  ok(src.includes('export function manipVacLayout'), '导出纯函数 manipVacLayout');
  ok(src.includes("g.name = '吸盘架真空回路'") && src.includes('addManipVacuum(flip, mats, m, lay)'), '回路组命名 + 挂载调用');
  ok(src.includes('const lay = manipVacLayout(m)') && src.includes('lay.cupXs[j], lay.cupY, lay.rowZs[i]'), '外层碗与内层杯/杆同源消费布局函数');
  ok(src.includes('new THREE.BoxGeometry(m.frameWid, m.frameH, m.frameLen)'), '吸盘架板厚取配置 frameH');
  const names = ['真空吸盘内层支撑杯', '吸盘杆', '真空支分配管', '真空总管', '真空气阀', '真空气阀旋钮', '真空压力表表盘', '真空压力表表圈', '真空压力表指针', '真空软管'];
  ok(names.every((n) => src.includes(`'${n}'`)), `10 类构件全部命名(${names.length})`);
  ok(src.includes('new THREE.CatmullRomCurve3') && src.includes('new THREE.TubeGeometry(curve, 20, v.hoseR, 8, false)'), '软管为 CatmullRom TubeGeometry');
  ok(!src.includes('hose.position.set(0.18, -0.35, 0)') && !src.includes('new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6)'), '旧"装饰软管"代码已移除');
  ok(src.includes('header.rotation.x = Math.PI / 2') && src.includes('pipe.rotation.z = Math.PI / 2') && src.includes('valve.rotation.z = Math.PI / 2'), '管/阀朝向写明(支管轴 X / 总管轴 Z)');
  ok(cfg.includes('frameH: 0.05') && cfg.includes('vac: {') && cfg.includes('gaugeZ: 0.255'), 'config 含 frameH 与 vac 段');
  ok(cfg.includes('innerR: 0.03, innerH: 0.03, innerY: -0.07') && cfg.includes('headerX: -0.235'), 'config vac 关键参数就位');
}

console.log('⑥ 构造输入变异:纯函数与真机构建均随配置响应');
{
  // 纯函数变异:3 行 ×4 列 / manGap 0.02 / headerX -0.26 / tail 0.06 / gaugeZ 0.34 / valveH 0.08
  const mv = { ...M, rows: 3, cols: 4, gap: 0.32, vac: { ...V, manGap: 0.02, headerX: -0.26, tail: 0.06, gaugeZ: 0.34, valveH: 0.08 } };
  const l2 = manipVacLayout(mv);
  const ex2 = [0, 1, 2, 3].map((j) => (j - 1.5) * 0.16);
  ok(l2.cupXs.length === 4 && l2.cupXs.every((x, j) => near(x, ex2[j])), `变异 4 列:cupXs=${JSON.stringify(l2.cupXs.map((x) => +x.toFixed(3)))}`);
  ok(l2.rowZs.length === 3 && l2.rowZs.every((z, i) => near(z, (i - 1) * 0.32)), `变异 3 行:rowZs=${JSON.stringify(l2.rowZs.map((z) => +z.toFixed(3)))}`);
  ok(l2.stems.length === 12 && l2.innerCups.length === 12, `变异后吸盘杆/内层杯各 12(${l2.stems.length}/${l2.innerCups.length})`);
  const manY2 = 0.025 + 0.02 + V.manR;
  ok(near(l2.manY, manY2) && near(l2.stemLen, manY2 + 0.02), `变异后 manY=${l2.manY.toFixed(4)} 杆长=${l2.stemLen.toFixed(4)}`);
  ok(l2.branches.length === 3 && near(l2.branches[0].len, (0.24 + 0.06) - (-0.26)) && near(l2.branches[0].x, (-0.26 + 0.30) / 2), `变异后支分配管 3 根:len=${l2.branches[0].len.toFixed(3)} x=${l2.branches[0].x.toFixed(3)}`);
  ok(near(l2.header.len, 2 * (0.32 + 0.06)), `变异后总管长=${l2.header.len.toFixed(3)}(=2×(0.32+0.06))`);
  const vx2 = 0.24 + 0.06 - 0.04;
  ok(l2.rows.every((r) => near(r.valveX, vx2) && near(r.knobY, manY2 + V.valveR + V.knobH / 2)), `变异后阀位 x=${vx2.toFixed(3)} 旋钮 y=${l2.rows[0].knobY.toFixed(4)}`);
  ok(near(l2.gauge.x, V.gaugeX) && near(l2.gauge.z, 0.34), `变异后表位 (${l2.gauge.x}, ${l2.gauge.z})`);

  // 真机构建变异:临时改配置 cols=4 / knobH=0.04,finally 还原并复验
  const snap = { cols: M.cols, knobH: V.knobH };
  let c4 = null; let c4ok = false; let back = null;
  try {
    M.cols = 4; V.knobH = 0.04;
    const sc = new THREE.Scene();
    const a = createEdgeDown(sc);
    const cnt = (n) => { let k = 0; a.root.traverse((o) => { if (o.name === n) k += 1; }); return k; };
    c4 = { inner: cnt('真空吸盘内层支撑杯'), stem: cnt('吸盘杆'), cup: cnt('真空吸盘(黑橡胶)'), branch: cnt('真空支分配管'), knob: cnt('真空气阀旋钮') };
    let knobY = null;
    a.root.traverse((o) => { if (o.name === '真空气阀旋钮') knobY = o.position.y; });
    c4.knobTop = knobY + 0.04 / 2;
    c4ok = c4.inner === 8 && c4.stem === 8 && c4.cup === 8 && c4.branch === 2 && c4.knob === 2 && near(c4.knobTop, 0.051 + 0.022 + 0.04);
  } finally {
    M.cols = snap.cols; V.knobH = snap.knobH;
    const sc2 = new THREE.Scene();
    const b = createEdgeDown(sc2);
    let k = 0;
    b.root.traverse((o) => { if (o.name === '真空吸盘内层支撑杯') k += 1; });
    back = k;
  }
  ok(c4ok, `真机变异(4 列/knobH 0.04):内层杯 ${c4?.inner} 杆 ${c4?.stem} 外碗 ${c4?.cup} 支管 ${c4?.branch} 旋钮 ${c4?.knob} 旋钮顶 ${c4?.knobTop?.toFixed(4)}`);
  ok(back === 6 && M.cols === snap.cols && V.knobH === snap.knobH, `finally 还原后重建:内层杯回到 ${back},配置复原(cols=${M.cols}, knobH=${V.knobH})`);
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
