// 第 11 轮守卫:压缩空气站真实构件 —— 机房百叶/勒脚/铭牌 + 空压机控制/进气/排气 + 储气罐安全阀/压力表/排污 + 冷干机排水器/表/百叶 + 过滤器排水阀/压差表 + 出气截止阀
// 覆盖:src/factory/equipment/air-station.js(node 直构 + 布局 oracle + 构造输入变异)
// 用法:node scripts/test-airstation-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { AIR_STATIONS } from '../src/config/factory-layout.js';
import { createAirStation } from '../src/factory/equipment/air-station.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/air-station.js', import.meta.url), 'utf8');
const cfg = AIR_STATIONS[0];

// 独立 oracle(从 cfg 派生,与产品同口径但不引用产品变量)
const roomW = cfg.roomW, roomD = cfg.roomD, roomH = cfg.roomH;
const tankH = cfg.tankH, tankR = cfg.tankR;
const compZ = roomD / 2 + 0.6;
const compFrontZ = compZ + 0.5;
const midZ = roomD / 2 + 2.0;
const domeTop = 0.2 + tankH + tankR;
const tankFaceZ = midZ + tankR;
const gy = 0.2 + tankH * 0.7;
const linkY = 0.2 + tankH * 0.5;
const dryCfg = cfg.dryer || {};
const dryW = dryCfg.w ?? 1.4, dryD = dryCfg.d ?? 1.0, dryH = dryCfg.h ?? 1.6;
const dryZ = midZ + 1.0;
const dryOutZ = dryZ + dryD / 2;
const filCfg = cfg.filters || {};
const filR = filCfg.r ?? 0.16, filH = filCfg.h ?? 0.8, filPitch = filCfg.spacing ?? 0.5;
const filZ = dryOutZ + 0.9;

const scene = new THREE.Scene();
const inst = createAirStation(scene, cfg);
const root = inst.root;
const named = {};
let meshCount = 0;
root.traverse((o) => {
  if (o.isMesh) meshCount += 1;
  if (o.name) (named[o.name] ||= []).push(o);
});
const one = (n) => (named[n] && named[n].length === 1 ? named[n][0] : null);
const all = (n) => named[n] || [];

console.log('① 命名覆盖与旧 stub 替换');
{
  const expect = { 空压机房: 1, 空压机房屋面: 1, 空压机房检修门: 1, 螺杆空压机箱体: 1, 空压机电机: 1,
    储气罐: 2, 储气罐上封头: 2, 储气罐基座: 2, 储气罐支腿: 8, 储气罐联通管: 1, 回机房供气干管: 1,
    冷干机柜体: 1, 冷干机操作面板: 1, 冷干机进气管: 1, 冷干机出气管: 1,
    精密过滤器滤筒: 3, 滤筒上封头: 3, 滤筒底座: 3, 滤筒串接管: 2, 后处理出气管: 1,
    机房排风扇轮毂: 1, 冷干机冷凝风机轮毂: 1 };
  let allOk = true; const bad = [];
  for (const [n, c] of Object.entries(expect)) {
    if (all(n).length !== c) { allOk = false; bad.push(`${n}=${all(n).length}≠${c}`); }
  }
  ok(allOk, `既有构件全部命名且件数正确(${Object.keys(expect).length} 类;${bad.join(',') || '无差异'})`);
  ok(meshCount >= 90, `node 直构网格总数 ${meshCount} ≥ 90(含新增 40+ 件)`);
  ok(!SRC.includes('new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8)'), '旧安全阀 stub(Cylinder 0.05/0.3)已移除');
  const oldStubTop = 0.2 + tankH + tankR * 0.5 + 0.15 + 0.15; // 旧 stub 中心 + 半高 = 2.95
  const cap = all('安全阀阀帽')[0];
  const newTop = cap ? cap.position.y + cap.geometry.parameters.height / 2 : 0;
  ok(newTop - domeTop > 3 * (oldStubTop - domeTop), `缺陷留证:安全阀总高顶 ${newTop.toFixed(2)} 高出封头顶点 ${domeTop} 达 ${(newTop - domeTop).toFixed(2)}m(旧 stub 仅 ${(oldStubTop - domeTop).toFixed(2)}m)`);
}

console.log('② 空压机房:勒脚 / 门把手 / 进风百叶 IM / 铭牌');
{
  const plinth = one('空压机房勒脚');
  const pp = plinth.geometry.parameters;
  ok(near(pp.width, roomW + 0.08) && near(pp.depth, roomD + 0.08) && near(pp.height, 0.24) && near(plinth.position.y, 0.12),
    `勒脚 ${pp.width}×0.24×${pp.depth} 落地(y=0.12),四周出墙 0.04m`);
  const handle = one('检修门把手');
  const door = one('空压机房检修门');
  const doorFront = door.position.z + door.geometry.parameters.depth / 2;
  ok(handle.position.x > 0 && handle.position.x < 0.45 && handle.position.z > doorFront,
    `门把手在门扇正面偏右(x=${handle.position.x} ∈ (0, 0.45),z=${handle.position.z.toFixed(2)} > 门面 ${doorFront.toFixed(2)})`);
  const lv = one('机房进风百叶(InstancedMesh)');
  ok(lv && lv.isInstancedMesh && lv.count === 10, `进风百叶 InstancedMesh count=${lv ? lv.count : '-'}(两侧×5 片)`);
  const m = new THREE.Matrix4(); let lvOk = true; const sxCount = { '-1': 0, '1': 0 };
  for (let i = 0; i < lv.count; i++) {
    lv.getMatrixAt(i, m);
    const px = m.elements[12], py = m.elements[13], pz = m.elements[14];
    const side = px < 0 ? -1 : 1;
    const k = sxCount[side < 0 ? '-1' : '1']++;
    const ez = px - side * (roomW / 2 + 0.02);
    const ey = py - (0.95 + k * 0.09);
    if (Math.abs(ez) > 1e-5 || Math.abs(ey) > 1e-5 || Math.abs(pz) > 1e-5) lvOk = false;
    if (py < 0 || py > roomH) lvOk = false;
  }
  ok(lvOk && sxCount['-1'] === 5 && sxCount['1'] === 5, `百叶 x=±(roomW/2+0.02)=±${(roomW / 2 + 0.02).toFixed(2)}、每侧 5 片、y=0.95+k·0.09、z=0`);
  const plate = one('空压站铭牌');
  const pp2 = plate.geometry.parameters;
  ok(pp2.width === 0.5 && pp2.height === 0.26 && near(plate.position.z - pp2.depth / 2, roomD / 2) && Math.abs(plate.position.x) > 0.45 && Math.abs(plate.position.x) < roomW / 2 && plate.position.y < roomH,
    `空压站铭牌 0.5×0.26 贴机房前脸(z-半厚=${(plate.position.z - pp2.depth / 2).toFixed(2)} = 墙面),避开检修门,x=${plate.position.x}`);
}

console.log('③ 螺杆空压机:控制器 / 指示灯 / 散热百叶 / 进气过滤器 / 排气立管支管');
{
  const body = one('螺杆空压机箱体');
  const bodyTop = body.position.y + 0.5;
  const panel = one('空压机控制器面板');
  const pp = panel.geometry.parameters;
  ok(near(panel.position.z - pp.depth / 2, compFrontZ) && Math.abs(panel.position.x) + pp.width / 2 < 0.8 && panel.position.y + pp.height / 2 < bodyTop,
    `控制器面板贴箱体前脸(背面 ${(panel.position.z - pp.depth / 2).toFixed(2)} = ${compFrontZ}),完整落在箱体正面内`);
  const g1 = one('控制器运行指示灯'), r1 = one('控制器故障指示灯');
  ok(g1 && r1 && g1.material.color.getHex() !== r1.material.color.getHex() && g1.position.z > panel.position.z + pp.depth / 2 - 0.03,
    `运行/故障指示灯异色(0x${g1.material.color.getHex().toString(16)} / 0x${r1.material.color.getHex().toString(16)}),凸出于面板`);
  const g1y = g1.position.y, r1y = r1.position.y;
  ok(near(g1y, 0.61) && near(r1y, 0.61) && Math.abs(g1.position.x - 0.30) < 0.02 && Math.abs(r1.position.x - 0.56) < 0.02 && Math.abs(g1y - panel.position.y) < pp.height / 2,
    '两指示灯在面板纵向范围内、左右分列 0.26m、同高');
  const cl = one('空压机散热百叶(InstancedMesh)');
  ok(cl && cl.count === 6 && cl.geometry.parameters.width === 0.5, `散热百叶 IM count=${cl ? cl.count : '-'}、宽 0.5m`);
  const cm = new THREE.Matrix4(); let clOk = true;
  for (let k = 0; k < cl.count; k++) {
    cl.getMatrixAt(k, cm);
    if (Math.abs(cm.elements[12] + 0.42) > 1e-5 || Math.abs(cm.elements[13] - (0.28 + k * 0.08)) > 1e-5 || Math.abs(cm.elements[14] - (compFrontZ + 0.015)) > 1e-5) clOk = false;
  }
  ok(clOk, '百叶逐实例 (x=-0.42, y=0.28+k·0.08, z=前脸+0.015) 与控制器面板横向净距 0.38m 不重叠');
  const intake = one('空压机进气过滤器');
  const iCap = one('进气过滤器顶盖');
  const iH = intake.geometry.parameters.height;
  ok(near(intake.position.y - iH / 2, bodyTop, 1e-6) && near(iCap.position.y - iCap.geometry.parameters.height / 2, intake.position.y + iH / 2) && iCap.geometry.parameters.radiusTop > intake.geometry.parameters.radiusBottom,
    `进气过滤器坐在箱体顶(底 ${(intake.position.y - iH / 2).toFixed(2)} = 顶 ${bodyTop}),顶盖盖住筒口且外径更大`);
  const riser = one('空压机排气立管');
  const branch = one('空压机排气支管');
  const rH = riser.geometry.parameters.height;
  ok(near(riser.position.y - rH / 2, bodyTop, 1e-6) && riser.position.y + rH / 2 > linkY - 0.05 && near(branch.rotation.z, Math.PI / 2, 1e-9),
    `排气立管自箱顶起(底 ${(riser.position.y - rH / 2).toFixed(2)} = 顶),顶端 ${(riser.position.y + rH / 2).toFixed(2)} 接及支管 y=${branch.position.y}`);
  const bLen = branch.geometry.parameters.height;
  const bx0 = branch.position.x - bLen / 2, bx1 = branch.position.x + bLen / 2;
  const feed = one('回机房供气干管');
  ok(near(branch.position.y, linkY) && bx0 < -0.4 && bx1 >= 0 && near(branch.position.z, compZ),
    `排气支管 y=${branch.position.y}=供气干管高, x∈[${bx0.toFixed(2)},${bx1.toFixed(2)}] 接入 x=0 干管, z=${compZ} 在干管 z 跨度内`);
}

console.log('④ 储气罐 ×2:安全阀 / 压力表 / 铭牌 / 排污');
{
  const tx = [-1.6, 1.6];
  const svB = all('安全阀阀体'), svC = all('安全阀阀帽'), svO = all('安全阀排放管');
  ok(svB.length === 2 && svC.length === 2 && svO.length === 2, `两罐各 3 件安全阀构件(实际 ${svB.length}/${svC.length}/${svO.length})`);
  const bH = svB[0].geometry.parameters.height, cH = svC[0].geometry.parameters.height;
  ok(near(svB[0].position.y - bH / 2, domeTop - 0.03, 1e-6) && near(svC[0].position.y - cH / 2, svB[0].position.y + bH / 2) && near(svB[0].position.x, tx[0]) && near(svB[1].position.x, tx[1]),
    `阀体骑在封头顶点(底 ${(svB[0].position.y - bH / 2).toFixed(2)}),阀帽坐在阀体顶(${(svC[0].position.y - cH / 2).toFixed(2)} = 阀体顶 ${(svB[0].position.y + bH / 2).toFixed(2)})`);
  ok(near(svO[0].rotation.z, Math.PI / 2, 1e-9) && svO[0].position.x - 0.12 > svB[0].position.x && svO[0].position.x + 0.12 < svB[0].position.x + 0.4 && neary(svO[0].position.y, svB[0].position.y),
    `排放管水平朝外(x∈[${(svO[0].position.x - 0.12).toFixed(2)},${(svO[0].position.x + 0.12).toFixed(2)}]),与阀体同高`);
  const pgs = all('储气罐压力表'), pgf = all('储气罐压力表盘'), pgst = all('压力表接管');
  ok(pgs.length === 2 && pgf.length === 2 && pgst.length === 2, '两罐各 1 组压力表(接管/表壳/表盘)');
  const stemZ0 = pgst[0].position.z - pgst[0].geometry.parameters.height / 2;
  const caseFront = pgs[0].position.z + pgs[0].geometry.parameters.height / 2;
  const faceFront = pgf[0].position.z + pgf[0].geometry.parameters.height / 2;
  ok(near(stemZ0, tankFaceZ) && near(pgs[0].position.z, tankFaceZ + 0.06) && near(pgf[0].position.z, tankFaceZ + 0.086) && near(pgf[0].position.y, gy),
    `压力表贴罐壁:接管起于 ${stemZ0.toFixed(2)}=罐壁面,表壳 z=${pgs[0].position.z.toFixed(3)},表盘 z=${pgf[0].position.z.toFixed(3)}`);
  ok(faceFront > caseFront && pgf[0].geometry.parameters.radiusTop < pgs[0].geometry.parameters.radiusTop && pgf[0].geometry.parameters.radiusTop > 0.06,
    `表盘正面凸出于表壳 ${(faceFront - caseFront).toFixed(3)}m 且半径 ${pgf[0].geometry.parameters.radiusTop} < 表壳 ${pgs[0].geometry.parameters.radiusTop}`);
  ok(gy > 0.2 && gy < tankTop(0.2 + tankH) && near(gy, 0.2 + tankH * 0.7), `压力表读数高度 y=${gy.toFixed(2)} 位于罐体中段(0.2~${(0.2 + tankH).toFixed(2)})`);
  const plates = all('储气罐铭牌');
  const plp = plates[0].geometry.parameters;
  ok(plates.length === 2 && near(plates[0].position.z - plp.depth / 2, tankFaceZ - 0.001, 0.005) && plates[0].position.y < gy && plp.width < tankR * 2,
    `铭牌 2 块贴罐体正面(y=${plates[0].position.y} < 压力表 y=${gy}),宽 ${plp.width} < 罐径 ${tankR * 2}`);
  const dp = all('储气罐排污管'), dv = all('储气罐排污阀'), dh = all('排污阀手柄');
  ok(dp.length === 2 && dv.length === 2 && dh.length === 2, '两罐各 1 组排污(管/阀/手柄)');
  const dpLen = dp[0].geometry.parameters.height;
  ok(near(dp[0].rotation.x, Math.PI / 2, 1e-9) && near(dp[0].position.z - dpLen / 2, tankFaceZ) && near(dp[0].position.y, 0.34) && dp[0].position.y > 0.2 && dp[0].position.y < 0.2 + tankH,
    `排污管自罐壁(起 ${(dp[0].position.z - dpLen / 2).toFixed(2)})水平接出,高 0.34 在罐体下段且高于基座顶 0.2`);
  const dvH = dv[0].geometry.parameters.height, dvBot = dv[0].position.y - dvH / 2, dvTop = dv[0].position.y + dvH / 2;
  ok(near(dv[0].position.z, dp[0].position.z + dpLen / 2) && near(dv[0].position.x, dp[0].position.x) && dvBot > 0 && near(dvTop, 0.39) && near(dh[0].position.y, 0.41),
    `排污阀接在管端 z=${dv[0].position.z.toFixed(2)},阀底 ${dvBot.toFixed(2)} 离地、手柄在阀顶上方 y=0.41`);
}

console.log('⑤ 冷干机:电子排水器 / 面板压力表 ×2 / 散热百叶');
{
  const cab = one('冷干机柜体');
  ok(near(cab.position.z, dryZ) && near(cab.position.y, dryH / 2), `冷干机柜体 (0, ${cab.position.y}, ${cab.position.z})`);
  const dr = one('冷干机电子排水器');
  const drp = dr.geometry.parameters;
  ok(dr.position.z - drp.depth / 2 >= dryOutZ - 1e-9 && dr.position.y - drp.height / 2 > 0 && dr.position.y + drp.height / 2 < dryH * 0.55 - dryH * 0.46 / 2,
    `电子排水器在柜底前侧(底 ${(dr.position.y - drp.height / 2).toFixed(2)} 离地,顶 ${(dr.position.y + drp.height / 2).toFixed(2)} 低于面板下沿 ${(dryH * 0.55 - dryH * 0.46 / 2).toFixed(3)})`);
  const gc = all('冷干机压力表'), gf = all('冷干机压力表盘');
  const panelFront = dryOutZ + 0.04;
  ok(gc.length === 2 && gf.length === 2, '冷干机压力表 ×2(表壳+表盘)');
  const cBack = gc[0].position.z - gc[0].geometry.parameters.height / 2;
  ok(near(cBack, panelFront) && near(gc[0].position.x, -0.28) && near(gc[1].position.x, 0.28) && gc[0].position.x >= -dryW * 0.66 / 2 && gc[1].position.x <= dryW * 0.66 / 2,
    `表壳贴面板(z-半厚=${cBack.toFixed(2)}=面板面 ${panelFront.toFixed(2)}),左右对称 ±0.28 在面板宽 ±${(dryW * 0.66 / 2).toFixed(2)} 内`);
  const gyC = gc[0].position.y, pySpan = [dryH * 0.55 - dryH * 0.46 / 2, dryH * 0.55 + dryH * 0.46 / 2];
  ok(gyC > pySpan[0] + 0.06 && gyC < pySpan[1] - 0.06, `表盘 y=${gyC.toFixed(3)} 落在面板纵向上沿内(${pySpan.map((v) => v.toFixed(2)).join('~')})`);
  ok(gf[0].position.z + gf[0].geometry.parameters.height / 2 > gc[0].position.z + gc[0].geometry.parameters.height / 2,
    '冷干机表盘正面凸出于表壳');
  const dl = one('冷干机散热百叶(InstancedMesh)');
  const dm = new THREE.Matrix4(); let dlOk = dl && dl.count === 5;
  for (let k = 0; dl && k < dl.count; k++) {
    dl.getMatrixAt(k, dm);
    if (Math.abs(dm.elements[12] + (dryW / 2 + 0.02)) > 1e-5 || Math.abs(dm.elements[13] - (0.5 + k * 0.08)) > 1e-5 || Math.abs(dm.elements[14] - dryZ) > 1e-5) dlOk = false;
  }
  ok(dlOk, `冷干机散热百叶 IM count=${dl ? dl.count : '-'} 逐实例 (x=-${(dryW / 2 + 0.02).toFixed(2)}, y=0.5+k·0.08, z=${dryZ})`);
}

console.log('⑥ 过滤器组:排水阀 ×3 / 中间滤筒压差表');
{
  const drains = all('过滤器排水阀');
  ok(drains.length === 3, `过滤器排水阀 = 3(实际 ${drains.length}),每滤筒 1 只`);
  const xs = drains.map((d) => +d.position.x.toFixed(2)).sort((a, b) => a - b);
  ok(xs.join(',') === '-0.5,0,0.5', `排水阀 x = 滤筒列位(${xs.join('/')})`);
  let dOk = true;
  for (const d of drains) {
    if (!near(d.rotation.x, Math.PI / 2, 1e-9)) dOk = false;
    if (!near(d.position.z - d.geometry.parameters.height / 2, filZ + filR - 0.02, 1e-6)) dOk = false;
    if (!(d.position.y > 0.1 && d.position.y < filH)) dOk = false; // 高于底座顶 0.1、在筒体高度内
  }
  ok(dOk, `排水阀水平朝前(前端面入筒壁 0.02m:起 z=${(filZ + filR - 0.02).toFixed(2)}),y=0.16 ∈(底座顶 0.1, 筒高 ${filH})`);
  const dc = one('过滤器压差表'), df = one('过滤器压差表盘');
  ok(dc && df && near(dc.position.x, 0) && near(dc.position.y, filH * 0.78) && near(dc.position.z - dc.geometry.parameters.height / 2, filZ + filR),
    `压差表装在中间滤筒(z=${dc ? dc.position.z.toFixed(3) : '-'}, y=${dc ? dc.position.y : '-'}=0.78×筒高),表壳背面贴筒壁 ${(filZ + filR).toFixed(2)}`);
  ok(df.position.z + df.geometry.parameters.height / 2 > dc.position.z + dc.geometry.parameters.height / 2 && df.geometry.parameters.radiusTop < dc.geometry.parameters.radiusTop,
    '压差表盘正面凸出表壳、半径小于表壳');
}

console.log('⑦ 后处理出气管截止阀(阀体/阀杆/手轮)与运行行为');
{
  const vx = 0.5, vz = filZ + 0.72, vy = filH * 0.5;
  const body = one('供气截止阀阀体'), stem = one('供气截止阀阀杆'), wheel = one('供气截止阀手轮');
  const bH = body.geometry.parameters.height, bR = body.geometry.parameters.radiusTop;
  ok(near(body.position.x, vx) && near(body.position.y, vy) && near(body.position.z, vz) && near(body.rotation.x, Math.PI / 2, 1e-9),
    `截止阀阀体位于出气管末段(z=${vz} ∈ 出气管 [6.10, 6.80]),中心高=管中心 ${vy}`);
  ok(near(stem.position.y - stem.geometry.parameters.height / 2, vy + bR) && near(stem.position.x, vx) && near(stem.position.z, vz),
    `阀杆自阀体顶(半径 ${bR})竖直向上(y∈[${(stem.position.y - stem.geometry.parameters.height / 2).toFixed(2)}, ${(stem.position.y + stem.geometry.parameters.height / 2).toFixed(2)}])`);
  const whp = wheel.geometry.parameters;
  ok(near(wheel.position.y, stem.position.y + stem.geometry.parameters.height / 2) && near(wheel.rotation.x, Math.PI / 2, 1e-9) && whp.radius > 0.05,
    `手轮水平装在阀杆顶端(y=${wheel.position.y.toFixed(2)}),轮径 ${(whp.radius + whp.tube) * 2}m`);

  const fan1 = one('机房排风扇'), fan2 = one('冷干机冷凝风机');
  inst.update(0.25);
  const spin = cfg.fanSpin ?? 4;
  ok(fan1 && fan2 && near(fan1.rotation.y, 0.25 * spin, 1e-9) && near(fan2.rotation.y, 0.25 * spin, 1e-9),
    `update(0.25) 两台风机增量均为 ${(0.25 * spin).toFixed(2)} rad`);
  let nan = 0, minY = Infinity;
  root.traverse((o) => {
    if (!Number.isFinite(o.position.x + o.position.y + o.position.z + o.rotation.x + o.rotation.y + o.rotation.z)) nan += 1;
    if (o.isMesh) minY = Math.min(minY, o.position.y);
  });
  ok(nan === 0 && minY >= 0, `全体节点无 NaN(${nan}),最低网格中心 y=${minY} ≥ 0`);
}

console.log('⑧ 源码约束');
{
  ok(SRC.includes("louvers.name = '机房进风百叶(InstancedMesh)'") && SRC.includes("cLouver.name = '空压机散热百叶(InstancedMesh)'") && SRC.includes("dLouver.name = '冷干机散热百叶(InstancedMesh)'"),
    '三处百叶均用 InstancedMesh 合批命名');
  ok(SRC.includes("drainValve.name = '储气罐排污阀'") && SRC.includes("shutWheel.name = '供气截止阀手轮'") && SRC.includes("stationPlate.name = '空压站铭牌'"),
    '排污阀/截止阀手轮/空压站铭牌命名在源码中');
  ok(!SRC.includes('// 安全阀 stub'), '旧「安全阀 stub」注释已更新(不残留 stub 描述)');
}

console.log('⑨ 构造输入变异(改配置 ⇒ 派生构件同步移动/增减)');
{
  const c2 = { ...cfg, roomW: 5.0, roomD: 4.0, roomH: 3.2, tankH: 3.0, tankR: 0.6, filters: { ...(cfg.filters || {}), count: 4, spacing: 0.6 } };
  const s2 = new THREE.Scene();
  const i2 = createAirStation(s2, c2);
  const n2 = {};
  i2.root.traverse((o) => { if (o.isMesh && o.name) (n2[o.name] ||= []).push(o); });
  const dome2 = 0.2 + 3.0 + 0.6;
  ok(near(n2['安全阀阀体'][0].position.y, dome2 + 0.04) && near(n2['安全阀阀体'][0].position.z, 2.0 + 2.0),
    `tankH=3.0/tankR=0.6/roomD=4 ⇒ 安全阀 y=${n2['安全阀阀体'][0].position.y.toFixed(2)} = 封头顶点 ${dome2}+0.04, z=4.00`);
  ok(near(n2['储气罐压力表'][0].position.y, 0.2 + 3.0 * 0.7) && near(n2['储气罐压力表'][0].position.z, 2.0 + 2.0 + 0.6 + 0.06),
    `压力表随罐体变高变粗(y=${n2['储气罐压力表'][0].position.y.toFixed(2)}, z=${n2['储气罐压力表'][0].position.z.toFixed(2)})`);
  ok(near(n2['空压机房勒脚'][0].geometry.parameters.width, 5.08), `roomW=5 ⇒ 勒脚宽 ${n2['空压机房勒脚'][0].geometry.parameters.width} = 5.08`);
  ok(n2['过滤器排水阀'].length === 4 && n2['精密过滤器滤筒'].length === 4, `filters.count=4 ⇒ 滤筒/排水阀各 4 件`);
  ok(near(n2['过滤器压差表'][0].position.x, 0.3), `4 滤筒间距 0.6 ⇒ 压差表落在第 3 筒 x=${n2['过滤器压差表'][0].position.x}(列位 -0.9/-0.3/0.3/0.9)`);
  ok(near(n2['冷干机压力表'][0].position.y, 1.6 * 0.66), '冷干机表高随 dryh 派生(y=1.056)');
}

function tankTop(v) { return v; }
function neary(a, b) { return Math.abs(a - b) < 1e-6; }

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
