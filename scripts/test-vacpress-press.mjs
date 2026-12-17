// 第 13 轮守卫(2026-12-17):真空辊压机 压辊端轴承座 + 压紧调节机构 + 龙门立柱净空
// 缺陷:① 压辊两端只有两根悬空短轴(无轴承座/端盖),辊压载荷无支承;
//       ② 无压紧调节机构(压缩弹簧预紧 + 丝杠 + 锁母 + 手轮),无法按夹层单元厚度设定辊压;
//       ③ 龙门立柱 postX 1.55 / postZ 1.25:内侧面 x=±1.48 / z=±1.18,压辊架横梁(半宽 0.07、
//          半长 1.20)在行程 ±1.7 内穿过立柱(X 向侵入 0.29 m、Z 向侵入 0.02 m);
//       ④ 上红外加热管底 1.558 低于横梁顶 1.57(干涉 12 mm);温度牌立柱与轴承座端盖相碰。
// 用法:node scripts/test-vacpress-press.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { VACPRESS } from '../src/config/equipment-config.js';
import { pressAdjustLayout, createVacuumPress } from '../src/factory/equipment/vacuum-press.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const p = VACPRESS.press;
const r = VACPRESS.roller;
const rig = VACPRESS.rig;
const h = VACPRESS.heater;
const cfgSrc = fs.readFileSync('src/config/equipment-config.js', 'utf8');
const src = fs.readFileSync('src/factory/equipment/vacuum-press.js', 'utf8');

console.log('① 配置契约(VACPRESS.press)');
{
  ok(!!p && typeof p === 'object', 'press 段存在');
  ok(Number.isFinite(p.blockW) && p.blockW > 0 && Number.isFinite(p.blockH) && p.blockH > 0 && Number.isFinite(p.blockD) && p.blockD > 0, `轴承座 blockW/H/D=${p.blockW}/${p.blockH}/${p.blockD}`);
  ok(Number.isInteger(p.springRings) && p.springRings >= 3, `压缩弹簧环数 springRings=${p.springRings}(整数 ≥3)`);
  ok(Number.isInteger(p.spokes) && p.spokes >= 3, `手轮轮辐数 spokes=${p.spokes}(整数 ≥3)`);
  ok(p.coverR > 0.02 && p.coverR < p.blockW / 2, `端盖半径 coverR=${p.coverR} < blockW/2(不越出轴承座)`);
  // 轴承座顶贴横梁底:rollerY + blockH/2 = -0.07
  const beamBot = -0.07;
  const blockTop = -(r.r + 0.08) + p.blockH / 2;
  ok(near(blockTop, beamBot), `轴承座顶 ${blockTop.toFixed(4)} = 横梁底 ${beamBot}(高 blockH=2×(r.r+0.08)−0.14)`);
  // 弹簧外径可容于门架两立柱之间:springR + springTube < plateW/2 - ribW
  const ribInner = p.plateW / 2 - p.ribW;
  ok(p.springR + p.springTube < ribInner, `弹簧外缘 ${(p.springR + p.springTube).toFixed(3)} < 门架立柱内侧面 ${ribInner.toFixed(3)}`);
  ok(p.nutR > p.rodR && p.hubR > p.rodR, `锁母 nutR=${p.nutR} / 轮毂 hubR=${p.hubR} 均大于丝杠 rodR=${p.rodR}(丝杠端入轮毂)`);
  ok(p.wheelR > p.nutR * 2 && p.wheelTube > 0, `手轮 wheelR=${p.wheelR} > 2×nutR(可握持)`);
}

console.log('② pressAdjustLayout 纯函数(独立 oracle 复算)');
{
  const carrierH = 0.14;
  const beamTop = carrierH / 2;
  const beamBot = -carrierH / 2;
  const rollerY = -(r.r + 0.08);
  const zB = r.len / 2 + p.slotZ;
  const expSpringY = [];
  for (let i = 0; i < p.springRings; i++) expSpringY.push(beamTop + p.springTube + i * p.springGap);
  const springTop = beamTop + p.springTube * 2 + (p.springRings - 1) * p.springGap;
  const supportY = beamTop + p.frameH;
  const plateTop = supportY + p.plateT;
  const nutTop = plateTop + p.nutH;
  const lay = pressAdjustLayout();
  ok(near(lay.beamTopY, beamTop) && near(lay.beamBottomY, beamBot), `梁顶 ${lay.beamTopY} / 梁底 ${lay.beamBottomY}`);
  ok(near(lay.rollerY, rollerY) && near(lay.rollerY, -0.2) && near(lay.zB, zB) && near(lay.zB, 1.15), `辊心 y=${lay.rollerY} / 轴承座 z=±${lay.zB}`);
  ok(near(lay.blockTopY, beamBot), `轴承座顶 ${lay.blockTopY} 与梁底 ${beamBot} 无缝`);
  ok(lay.springY.length === p.springRings && lay.springY.every((y, i) => near(y, expSpringY[i])), `弹簧环 y=${lay.springY.map((y) => y.toFixed(3)).join('/')}(节距 ${p.springGap})`);
  ok(near(lay.springY[0] - p.springTube, beamTop) && near(lay.springTopY, springTop) && near(lay.springTopY, 0.158), `最低环底 ${(lay.springY[0] - p.springTube).toFixed(3)} = 梁顶,弹簧顶 ${lay.springTopY.toFixed(3)}`);
  ok(near(lay.supportY, supportY) && near(lay.supportY, 0.39) && near(lay.ribX, p.plateW / 2 - p.ribW / 2) && near(lay.ribY, beamTop + p.frameH / 2), `门架立柱顶 ${lay.supportY} / x=±${lay.ribX.toFixed(3)} / y=${lay.ribY.toFixed(3)}`);
  ok(near(lay.ribY + p.frameH / 2, lay.plateY - p.plateT / 2), `立柱顶 ${(lay.ribY + p.frameH / 2).toFixed(3)} = 顶板底 ${(lay.plateY - p.plateT / 2).toFixed(3)}(托住顶板)`);
  ok(near(lay.plateY, 0.40) && near(lay.plateTopY, plateTop) && near(lay.nutY, plateTop + p.nutH / 2), `顶板 y=${lay.plateY} / 锁母 y=${lay.nutY}`);
  ok(near(lay.nutY + p.nutH / 2, nutTop) && near(lay.wheelY - p.hubH / 2, nutTop), `锁母顶 ${(lay.nutY + p.nutH / 2).toFixed(3)} = 轮毂底 ${(lay.wheelY - p.hubH / 2).toFixed(3)}(手轮坐在锁母上)`);
  ok(near(lay.rodY, springTop + p.rodH / 2) && near(lay.rodTopY, springTop + p.rodH) && near(lay.rodTopY, 0.458), `丝杠 y=${lay.rodY} 顶 ${lay.rodTopY}(自弹簧顶向上 ${p.rodH})`);
  ok(lay.rodTopY > lay.plateTopY && lay.rodTopY <= lay.wheelTopY, `丝杠顶 ${lay.rodTopY} 穿出顶板 ${lay.plateTopY} 且进入轮毂(≤${lay.wheelTopY})`);
  ok(lay.springTopY < lay.supportY, `弹簧顶 ${lay.springTopY} < 门架顶 ${lay.supportY}(弹簧不顶板)`);
  ok(near(lay.wheelY, 0.4625) && near(lay.wheelTopY, 0.485), `手轮 y=${lay.wheelY} 顶 ${lay.wheelTopY}`);
  ok(near(lay.coverZ, 1.2075) && near(lay.wheelRimOutZ, 1.247), `端盖 z=±${lay.coverZ}(外端面 ${(lay.coverZ + p.coverT / 2).toFixed(3)}) / 手轮外缘 z=±${lay.wheelRimOutZ.toFixed(3)}`);
}

console.log('③ 龙门立柱净空(压辊架行程 ±travelAmp 不再穿柱)');
{
  const carrierHalfW = 0.07; // 横梁 Box(0.14,0.14,len+0.2)
  const carrierHalfL = (r.len + 0.2) / 2; // 1.20
  const travel = VACPRESS.idle.travelAmp;
  const postInnerX = rig.postX - rig.post / 2;
  const postInnerZ = rig.postZ - rig.post / 2;
  const sweepX = travel + carrierHalfW;
  const clearX = postInnerX - sweepX;
  const clearZ = postInnerZ - carrierHalfL;
  ok(clearX > 0.05 && clearX < 0.15, `X 向:行程扫掠 ±${sweepX.toFixed(2)} < 立柱内侧面 ±${postInnerX.toFixed(2)}(净空 ${clearX.toFixed(3)} m)`);
  ok(clearZ > 0.02 && clearZ < 0.10, `Z 向:横梁半长 ${carrierHalfL} < 立柱内侧面 ±${postInnerZ.toFixed(2)}(净空 ${clearZ.toFixed(3)} m)`);
  ok(near(rig.postX * 2 + 0.3, 4.14), `顶梁长 ${(rig.postX * 2 + 0.3).toFixed(2)} = 2×postX+0.3(随立柱外移加长)`);
  // 旧缺陷留证(改前 postX 1.55 / postZ 1.25)
  const oldInnerX = 1.55 - 0.07;
  const oldInnerZ = 1.25 - 0.07;
  const oldIntrX = sweepX - oldInnerX;
  const oldIntrZ = carrierHalfL - oldInnerZ;
  ok(near(oldIntrX, 0.29) && near(oldIntrZ, 0.02), `缺陷留证:改前立柱内侧面 x=${oldInnerX.toFixed(2)}/z=${oldInnerZ.toFixed(2)},横梁扫掠侵入 X ${oldIntrX.toFixed(2)} m / Z ${oldIntrZ.toFixed(2)} m`);
  ok(cfgSrc.includes('postH: 2.4, postX: 1.92, postZ: 1.31, post: 0.14') && !cfgSrc.includes('postX: 1.55, postZ: 1.25'), '配置已改 postX 1.92 / postZ 1.31,旧组合 1.55/1.25 缺席');
  // 外移后不撞电控柜/真空泵
  const cabEdge = VACPRESS.cabinet.z + VACPRESS.cabinet.d / 2;
  const postNorth = -(rig.postZ + rig.post / 2);
  ok(postNorth - cabEdge > 0.1, `北立柱北面 ${postNorth.toFixed(2)} 与电控柜南缘 ${cabEdge.toFixed(2)} 净空 ${(postNorth - cabEdge).toFixed(2)} m`);
  const pumpEdge = VACPRESS.pump.z + VACPRESS.pump.d / 2;
  ok(postNorth - pumpEdge > 0.2, `北立柱北面 ${postNorth.toFixed(2)} 与真空泵南缘 ${pumpEdge.toFixed(2)} 净空 ${(postNorth - pumpEdge).toFixed(2)} m`);
}

console.log('④ 上红外加热管 / 温度牌 净空');
{
  const topTubeY = r.baseY - 0.08 + h.tubeGap;
  const tubeBottom = topTubeY - h.tubeR;
  const beamTopWorld = r.baseY + 0.07;
  ok(tubeBottom - beamTopWorld > 0.02, `上加热管底 ${tubeBottom.toFixed(3)} 高于横梁顶 ${beamTopWorld.toFixed(3)}(净空 ${((tubeBottom - beamTopWorld) * 1000).toFixed(0)} mm,tubeGap=${h.tubeGap})`);
  // 旧值留证(tubeGap 0.16)
  const oldTubeBottom = r.baseY - 0.08 + 0.16 - h.tubeR;
  ok(beamTopWorld - oldTubeBottom > 0.01, `缺陷留证:改前管底 ${oldTubeBottom.toFixed(3)} 低于横梁顶 ${beamTopWorld.toFixed(3)}(干涉 ${((beamTopWorld - oldTubeBottom) * 1000).toFixed(0)} mm)`);
  // 手轮轮缘内缘在加热管 z 范围之外
  const tubeEdgeZ = h.tubeLen / 2 + h.tubeR;
  const lay = pressAdjustLayout();
  const rimInnerZ = lay.zB - p.wheelR - p.wheelTube;
  ok(rimInnerZ - tubeEdgeZ > 0.02, `手轮轮缘内缘 z=${rimInnerZ.toFixed(3)} 在加热管端 ${tubeEdgeZ.toFixed(3)} 之外(净空 ${((rimInnerZ - tubeEdgeZ) * 1000).toFixed(0)} mm)`);
  // 压紧机构顶低于顶梁底
  const beamUnderside = rig.postH - rig.beamH;
  const wheelTopWorld = r.baseY + lay.wheelTopY;
  ok(beamUnderside - wheelTopWorld > 0.2, `手轮顶 world y=${wheelTopWorld.toFixed(3)} < 顶梁底 ${beamUnderside.toFixed(2)}(净空 ${(beamUnderside - wheelTopWorld).toFixed(3)} m)`);
  // 温度牌立柱让开轴承座端盖
  const indZ = r.len / 2 + 0.16;
  const coverFront = lay.coverZ + p.coverT / 2;
  ok(indZ - 0.025 / 2 - coverFront > 0.03, `温度牌立柱后端 ${(indZ - 0.0125).toFixed(3)} 让开端盖前端 ${coverFront.toFixed(3)}(净空 ${((indZ - 0.0125 - coverFront) * 1000).toFixed(0)} mm)`);
  ok(src.includes('const indZ = r.len / 2 + 0.16;') && !src.includes('r.len / 2 + 0.12'), '源码温度牌 z 已外移(len/2+0.16),旧 len/2+0.12 缺席');
}

console.log('⑤ 真机构建(node:逐件计数/坐标/几何)');
{
  let root = null;
  try { root = createVacuumPress(new THREE.Scene()).root; } catch (e) { console.log(`    (构造异常:${e.message})`); }
  if (!root) {
    ok(false, 'createVacuumPress 在 node 中可构建');
  } else {
    let rigGroup = null;
    root.traverse((o) => { if (o.name === '压辊架(升降+往复)') rigGroup = o; });
    ok(!!rigGroup, '定位到压辊架组(升降+往复)');
    ok(rigGroup && rigGroup.children.some((c) => c.name === '压辊端轴承座与压紧调节机构'), '压辊端轴承座与压紧调节机构组挂在压辊架组下(随升降/往复)');
    const byName = {};
    rigGroup.traverse((o) => { if (o.isMesh) (byName[o.name] = byName[o.name] || []).push(o); });
    const expectCounts = {
      '压辊端轴承座': 2, '轴承座端盖': 2, '压紧门架立柱': 4, '压紧门架顶板': 2,
      '压紧调节丝杠': 2, '压紧锁紧螺母': 2, '压紧调节手轮轮毂': 2, '压紧调节手轮轮缘': 2, '压紧调节手轮轮辐': 6,
      '压紧弹簧(InstancedMesh)': 1,
    };
    for (const [nm, cnt] of Object.entries(expectCounts)) {
      ok((byName[nm] || []).length === cnt, `${nm} × ${cnt}(实际 ${(byName[nm] || []).length})`);
    }
    const all = Object.values(byName).flat();
    ok(all.every((o) => Number.isFinite(o.position.x) && Number.isFinite(o.position.y) && Number.isFinite(o.position.z)), `全部 ${all.length} 件坐标有限(无 NaN)`);
    const lay = pressAdjustLayout();
    const ends = [-1, 1];

    // 轴承座:辊心 y、z=±zB、Box(blockW,blockH,blockD)
    const blocks = byName['压辊端轴承座'] || [];
    ok(blocks.length === 2 && ends.every((sz) => blocks.some((b) => near(b.position.y, lay.rollerY) && near(b.position.z, sz * lay.zB)
      && near(b.geometry.parameters.width, p.blockW) && near(b.geometry.parameters.height, p.blockH) && near(b.geometry.parameters.depth, p.blockD))),
      `轴承座 y=${lay.rollerY}/z=±${lay.zB},Box(${p.blockW},${p.blockH},${p.blockD})`);

    // 端盖:y=rollerY、|z|=coverZ、Cyl(coverR, coverR, coverT,16)、轴沿 Z
    const covers = byName['轴承座端盖'] || [];
    ok(covers.length === 2 && ends.every((sz) => covers.some((c) => near(c.position.y, lay.rollerY) && near(Math.abs(c.position.z), lay.coverZ)
      && near(c.rotation.x, Math.PI / 2) && near(c.geometry.parameters.radiusTop, p.coverR) && near(c.geometry.parameters.height, p.coverT))),
      `端盖 y=${lay.rollerY}/|z|=${lay.coverZ},竖轴转 π/2 盖面朝外,φ${(p.coverR * 2000).toFixed(0)}×${p.coverT}`);

    // 门架立柱:每端 2 根 x=±ribX、y=ribY
    const ribs = byName['压紧门架立柱'] || [];
    ok(ribs.length === 4 && ends.every((sz) => [-1, 1].every((sx) => ribs.some((m) => near(m.position.x, sx * lay.ribX) && near(m.position.y, lay.ribY) && near(m.position.z, sz * lay.zB)
      && near(m.geometry.parameters.width, p.ribW) && near(m.geometry.parameters.height, p.frameH) && near(m.geometry.parameters.depth, p.ribD)))),
      `门架立柱 4 根(每端 ±${lay.ribX}) y=${lay.ribY} 高 ${p.frameH}`);

    // 顶板
    const plates = byName['压紧门架顶板'] || [];
    ok(plates.length === 2 && ends.every((sz) => plates.some((m) => near(m.position.y, lay.plateY) && near(m.position.z, sz * lay.zB)
      && near(m.geometry.parameters.width, p.plateW) && near(m.geometry.parameters.height, p.plateT) && near(m.geometry.parameters.depth, p.plateD))),
      `门架顶板 y=${lay.plateY}/z=±${lay.zB},Box(${p.plateW},${p.plateT},${p.plateD})`);

    // 丝杠 / 锁母 / 轮毂 / 轮缘
    const rods = byName['压紧调节丝杠'] || [];
    ok(rods.length === 2 && ends.every((sz) => rods.some((m) => near(m.position.y, lay.rodY) && near(m.position.z, sz * lay.zB)
      && near(m.position.x, 0) && near(m.geometry.parameters.radiusTop, p.rodR) && near(m.geometry.parameters.height, p.rodH))),
      `调节丝杠 y=${lay.rodY}(顶 ${lay.rodTopY}) 高 ${p.rodH} r=${p.rodR}`);
    const nuts = byName['压紧锁紧螺母'] || [];
    ok(nuts.length === 2 && ends.every((sz) => nuts.some((m) => near(m.position.y, lay.nutY) && near(m.position.z, sz * lay.zB)
      && near(m.geometry.parameters.radiusTop, p.nutR) && near(m.geometry.parameters.height, p.nutH) && m.geometry.parameters.radialSegments === 6)),
      `锁紧螺母 y=${lay.nutY} 六角(radialSegments=6) r=${p.nutR}`);
    const hubs = byName['压紧调节手轮轮毂'] || [];
    ok(hubs.length === 2 && ends.every((sz) => hubs.some((m) => near(m.position.y, lay.wheelY) && near(m.position.z, sz * lay.zB)
      && near(m.geometry.parameters.radiusTop, p.hubR) && near(m.geometry.parameters.height, p.hubH))),
      `手轮轮毂 y=${lay.wheelY} r=${p.hubR} 高 ${p.hubH}`);
    const rims = byName['压紧调节手轮轮缘'] || [];
    ok(rims.length === 2 && ends.every((sz) => rims.some((m) => near(m.position.y, lay.wheelY) && near(m.position.z, sz * lay.zB)
      && near(m.rotation.x, Math.PI / 2) && near(m.geometry.parameters.radius, p.wheelR) && near(m.geometry.parameters.tube, p.wheelTube))),
      `手轮轮缘 Torus(${p.wheelR},${p.wheelTube}) 水平套于 y=${lay.wheelY}`);
    const spokes = byName['压紧调节手轮轮辐'] || [];
    ok(spokes.length === 2 * p.spokes && ends.every((sz) => spokes.filter((m) => near(m.position.z, sz * lay.zB) && near(m.position.y, lay.wheelY)).length === p.spokes)
      && spokes.every((m) => near(m.geometry.parameters.height, p.wheelR)),
      `轮辐 每端 ${p.spokes} 根、长 = wheelR(${p.wheelR})、y=${lay.wheelY}`);

    // 压缩弹簧 IM:count=8,逐实例位置 = (0, springY[i], ±zB),环面水平(TorusGeometry 已 rotateX)
    const im = (byName['压紧弹簧(InstancedMesh)'] || [])[0];
    ok(im && im.isInstancedMesh && im.count === 2 * p.springRings, `压紧弹簧 IM count=${im && im.count}(2×${p.springRings})`);
    if (im) {
      ok(im.geometry.type === 'TorusGeometry' && near(im.geometry.parameters.radius, p.springR) && near(im.geometry.parameters.tube, p.springTube), `弹簧环 Torus(${p.springR},${p.springTube})`);
      const m = new THREE.Matrix4();
      const seen = new Set();
      let bad = 0;
      let minD = Infinity;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        const x = m.elements[12];
        const y = m.elements[13];
        const z = m.elements[14];
        if (Math.abs(x) > 1e-6) bad += 1;
        let hit = false;
        for (const sz of [-1, 1]) {
          for (let k = 0; k < p.springRings; k++) {
            if (near(y, lay.springY[k], 1e-6) && near(z, sz * lay.zB, 1e-6)) { hit = true; seen.add(`${sz}|${k}`); }
          }
        }
        if (!hit) bad += 1;
        minD = Math.min(minD, Math.abs(y - lay.springY[0]));
      }
      ok(bad === 0 && seen.size === 2 * p.springRings, `8 个实例矩阵逐一对位(不符 ${bad},命中 ${seen.size}/${2 * p.springRings})`);
    }
  }
}

console.log('⑥ 源码约束');
{
  ok(src.includes('export function pressAdjustLayout'), '导出纯函数 pressAdjustLayout');
  ok(src.includes('addPressAdjust(rig, mats)') && src.includes('const lay = pressAdjustLayout(p, r);'), 'addPressAdjust 挂到压辊架组并消费布局纯函数(不手抄坐标)');
  ok(src.includes('new THREE.InstancedMesh(ringGeo, mats.press, 2 * p.springRings)'), '弹簧环 IM 合批(2×springRings)');
  ok(src.includes("ringGeo.rotateX(Math.PI / 2)") && src.includes('sm.makeTranslation(0, lay.springY[i], sz * lay.zB)'), '弹簧环面水平 + 逐实例落位');
  const names = ['压辊端轴承座', '轴承座端盖', '压紧门架立柱', '压紧门架顶板', '压紧调节丝杠', '压紧锁紧螺母', '压紧调节手轮轮毂', '压紧调节手轮轮缘', '压紧调节手轮轮辐', '压紧弹簧(InstancedMesh)', '压辊端轴承座与压紧调节机构'];
  ok(names.every((nm) => src.includes(nm)), `全部 ${names.length} 个构件/组名在源码中`);
}

console.log('⑦ 构造输入变异(改配置 → 响应)');
{
  // 纯函数:springRings=6 / springGap=0.03 / slotZ=0.08 / len=3.0 / r=0.15
  const pm = pressAdjustLayout({ ...p, springRings: 6, springGap: 0.03, slotZ: 0.08 }, { ...r, len: 3.0, r: 0.15 });
  ok(pm.springY.length === 6 && near(pm.springY[5], 0.07 + 0.008 + 5 * 0.03), `springRings=6 → 环 6 个、末环 y=${pm.springY[5].toFixed(3)}(0.228)`);
  ok(near(pm.zB, 1.58) && near(pm.rollerY, -0.23) && near(pm.blockTopY, -0.1), `len=3.0/r=0.15 → 轴承座 z=±${pm.zB}、辊心 ${pm.rollerY}、座顶 ${pm.blockTopY.toFixed(3)}`);
  ok(near(pm.springTopY, 0.236) && near(pm.rodTopY, 0.536) && near(pm.wheelY, 0.4625), `springGap=0.03 → 弹簧顶 ${pm.springTopY}、丝杠顶 ${pm.rodTopY}、轮位 ${pm.wheelY}(门架不变)`);

  // 真机构建:临时改 VACPRESS.press.springRings / spokes / roller.len → 重建 → 还原
  const orig = { springRings: p.springRings, spokes: p.spokes, len: r.len };
  try {
    p.springRings = 5;
    p.spokes = 4;
    r.len = 2.8;
    const root2 = createVacuumPress(new THREE.Scene()).root;
    let rg2 = null;
    root2.traverse((o) => { if (o.name === '压辊架(升降+往复)') rg2 = o; });
    const cnt = {};
    let im2 = null;
    const zs2 = [];
    rg2.traverse((o) => {
      if (o.isMesh) cnt[o.name] = (cnt[o.name] || 0) + 1;
      if (o.isInstancedMesh) im2 = o;
      if (o.name === '压辊端轴承座') zs2.push(Math.abs(o.position.z));
    });
    ok(im2 && im2.count === 10, `变异 springRings=5 → 弹簧实例 ${im2 && im2.count}(2×5)`);
    ok(cnt['压紧调节手轮轮辐'] === 8, `变异 spokes=4 → 轮辐 ${cnt['压紧调节手轮轮辐']}(2×4)`);
    ok(zs2.length === 2 && zs2.every((z) => near(z, 1.4 + 0.05, 1e-9)), `变异 roller.len=2.8 → 轴承座 z=±${zs2.map((z) => z.toFixed(2)).join('/')}(1.4+slotZ)`);
  } finally {
    p.springRings = orig.springRings;
    p.spokes = orig.spokes;
    r.len = orig.len;
  }
  ok(p.springRings === orig.springRings && p.spokes === orig.spokes && r.len === orig.len, `配置已还原(springRings=${p.springRings}/spokes=${p.spokes}/len=${r.len})`);
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
