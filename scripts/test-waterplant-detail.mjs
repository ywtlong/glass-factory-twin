// 第 10 轮守卫:水处理站(三级沉淀池)运行/检修真实件 —— 混凝加药装置 + 池顶格栅走道/护栏 + 液位标尺
// 覆盖:src/factory/equipment/water-plant.js 的 ⑤/⑥/⑦ 段(node 直构 + 布局 oracle + 构造输入变异)
// 用法:node scripts/test-waterplant-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { WATERPLANT } from '../src/config/factory-layout.js';
import { createWaterPlant, createWaterPlants } from '../src/factory/equipment/water-plant.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/water-plant.js', import.meta.url), 'utf8');
const c = WATERPLANT[0];

// —— 独立 oracle:从配置派生布局(与产品同一套口径,但不引用产品内部变量) ——
const n = 3;
const basinW = c.basinW, basinL = c.basinL, basinH = c.basinH, gap = c.gap;
const span = n * basinW + (n - 1) * gap;
const x0 = -span / 2 + basinW / 2;
const t = 0.18;
const doseX = x0 - 0.7;
const doseZ = -basinL / 2 - 0.85;
const wallZ = -basinL / 2;
const runZ1 = wallZ + t / 2;
const lastCx = x0 + (n - 1) * (basinW + gap);
const gaugeX = lastCx + basinW * 0.25;
const gaugeZ = basinL / 2 + t / 2 + 0.01;
const walkL = basinL + 0.2;
const walkW = gap + 0.3;
const barCount = Math.floor((walkL - 0.12) / 0.12) + 1;
const houseX = span / 2 + 2.6;
const pumpX = houseX - 1.6 - 1.4; // houseX - houseW/2 - 1.4

// —— node 直构 ——
const scene = new THREE.Scene();
const wp = createWaterPlant(scene, c);
const root = wp.root;
const named = {};
root.traverse((o) => { if (o.name) (named[o.name] ||= []).push(o); });
const one = (name) => (named[name] && named[name].length === 1 ? named[name][0] : null);

console.log('① 混凝加药装置(加药桶/桶盖/搅拌电机/计量泵/立管/横管/加药口)');
{
  const tank = one('加药桶');
  const lid = one('加药桶盖');
  const mixer = one('搅拌电机');
  const pump = one('计量泵');
  const riser = one('加药管立管');
  const run = one('加药管横管');
  const tip = one('加药口');
  ok(tank && lid && mixer && pump && riser && run && tip, '七个加药件各恰好 1 件');

  const th = tank.geometry.parameters.height;
  const tr = tank.geometry.parameters.radiusBottom;
  ok(near(tank.position.x, doseX) && near(tank.position.z, doseZ), `加药桶落位 = 独立 oracle(doseX=${doseX}, doseZ=${doseZ})`);
  ok(near(tank.position.y - th / 2, 0), `加药桶底面落地(y-h/2=${(tank.position.y - th / 2).toFixed(4)})`);
  ok(doseZ + 0.41 < wallZ - t / 2, `加药桶(含盖半径 0.41)在北壁外不穿墙(桶北缘 ${(doseZ + 0.41).toFixed(2)} < 壁外 ${(wallZ - t / 2).toFixed(2)})`);
  ok(Math.abs(doseX - x0) < basinW / 2, `加药桶水平落在第一池跨度内(|Δx|=${Math.abs(doseX - x0).toFixed(2)} < ${basinW / 2})`);

  const lidH = lid.geometry.parameters.height;
  ok(near(lid.position.y - lidH / 2, tank.position.y + th / 2) && lid.geometry.parameters.radiusTop > tr,
    `桶盖坐落在桶口(盖底 ${(lid.position.y - lidH / 2).toFixed(3)} = 桶顶 ${(tank.position.y + th / 2).toFixed(3)};盖径 ${lid.geometry.parameters.radiusTop} > 桶径 ${tr})`);
  const lidTop = lid.position.y + lidH / 2;
  const mixH = mixer.geometry.parameters.height;
  ok(near(mixer.position.y - mixH / 2, lidTop, 1e-6) && mixer.position.y + mixH / 2 > lidTop, `搅拌电机立在桶盖顶(mix底 ${(mixer.position.y - mixH / 2).toFixed(3)} = 盖顶 ${lidTop.toFixed(3)},顶高出 ${(mixer.position.y + mixH / 2 - lidTop).toFixed(3)}m)`);
  ok(near(mixer.position.x, doseX) && near(mixer.position.z, doseZ), '搅拌电机与加药桶同轴(x/z 一致)');

  const pH = pump.geometry.parameters.height;
  ok(near(pump.position.x, doseX + 0.9) && near(pump.position.z, doseZ), '计量泵在加药桶东侧 0.9m、同 z');
  ok(near(pump.position.y - pH / 2, 0.08), `计量泵坐在泵座顶面(pump底 ${(pump.position.y - pH / 2).toFixed(3)} = 座顶 0.080)`);

  const rH = riser.geometry.parameters.height;
  const riserBot = riser.position.y - rH / 2, riserTop = riser.position.y + rH / 2;
  ok(near(riser.position.x, doseX) && near(riser.position.z, doseZ), '加药管立管与桶同轴(x/z 一致)');
  ok(near(run.rotation.x, Math.PI / 2, 1e-9), '加药管横管绕 x 转 90°(沿 z 走向)');
  const runH = run.geometry.parameters.height;
  const runZ0 = run.position.z - runH / 2, runZ1End = run.position.z + runH / 2;
  ok(near(runZ0, doseZ) && near(runZ1End, runZ1 + 0.22), `横管起点=加药桶 z(${runZ0.toFixed(3)})、终点入池内 ${runZ1End.toFixed(3)} = 内沿+0.22`);
  ok(runZ1End > wallZ + t / 2 && runZ0 < wallZ - t / 2, `横管跨越一级池北壁(壁外 ${(wallZ - t / 2).toFixed(2)} ~ 壁内 ${(wallZ + t / 2).toFixed(2)})`);
  ok(run.position.y > riserBot && run.position.y < riserTop && Math.abs(riserTop - run.position.y) < 0.05, `立管顶端(${riserTop.toFixed(2)})与横管(y=${run.position.y.toFixed(2)})相接`);
  ok(near(tip.position.z, runZ1 + 0.16) && tip.position.z > wallZ + t / 2, `加药口伸入池内(z=${tip.position.z.toFixed(2)} > 内沿 ${(wallZ + t / 2).toFixed(2)})`);
  const tipH = tip.geometry.parameters.height;
  ok(near(tip.position.y + tipH / 2, run.position.y) && tip.position.y < run.position.y, `加药口顶端(${(tip.position.y + tipH / 2).toFixed(2)})接横管底,向下出料`);
}

console.log('② 池顶检修格栅走道 ×2(跨溢流堰)+ 走道护栏');
{
  const walks = named['池顶格栅走道'] || [];
  ok(walks.length === n - 1, `池顶格栅走道 = ${n - 1} 道(实际 ${walks.length})`);
  const weirTop = basinH * 0.7;
  const deckTop = basinH + 0.06 + 0.015;
  ok(deckTop - weirTop > 0.4, `走道面(y=${deckTop.toFixed(3)})高于溢流堰顶(${weirTop.toFixed(3)})净空 ${(deckTop - weirTop).toFixed(3)}m`);

  let framesOk = true, barsOk = true, postOk = true, railOk = true;
  const details = [];
  for (let i = 0; i < walks.length; i++) {
    const g = walks[i];
    const leftWallX = x0 + i * (basinW + gap) + basinW / 2;
    const rightWallX = x0 + (i + 1) * (basinW + gap) - basinW / 2;
    const wcx = (leftWallX + rightWallX) / 2;
    const kids = { frame: [], bars: [], post: [], rail: [] };
    g.traverse((o) => {
      if (!o.name) return;
      if (o.name === '格栅走道边框') kids.frame.push(o);
      else if (o.name === '格栅横条(InstancedMesh)') kids.bars.push(o);
      else if (o.name === '走道护栏立柱') kids.post.push(o);
      else if (o.name === '走道护栏横杆') kids.rail.push(o);
    });
    // 边框:2 根,对称于 wcx,间距 = walkW-0.06
    if (kids.frame.length !== 2) framesOk = false;
    else {
      const xs = kids.frame.map((f) => f.position.x);
      const ys = kids.frame.map((f) => f.position.y);
      const dz = kids.frame.map((f) => f.geometry.parameters.depth);
      if (!xs.every((x) => near(Math.abs(x - wcx), walkW / 2 - 0.03))) framesOk = false;
      if (!ys.every((y) => near(y, basinH + 0.03))) framesOk = false;
      if (!dz.every((d) => near(d, walkL))) framesOk = false;
    }
    // 横条 IM:count=oracle、宽=walkW-0.12、y、逐实例 z 等距 0.12、全部落在 ±walkL/2 内
    if (kids.bars.length !== 1) barsOk = false;
    else {
      const b = kids.bars[0];
      if (!b.isInstancedMesh || b.count !== barCount) barsOk = false;
      const gp = b.geometry.parameters;
      if (!near(gp.width, walkW - 0.12) || !near(gp.height, 0.03) || !near(gp.depth, 0.045)) barsOk = false;
      const m = new THREE.Matrix4();
      for (let k = 0; k < b.count; k++) {
        b.getMatrixAt(k, m);
        const px = m.elements[12], py = m.elements[13], pz = m.elements[14];
        const ez = -(walkL - 0.12) / 2 + k * 0.12;
        if (!near(px, wcx) || !near(py, basinH + 0.06) || !near(pz, ez)) barsOk = false;
        if (pz < -walkL / 2 - 1e-6 || pz > walkL / 2 + 1e-6) barsOk = false;
      }
    }
    // 立柱 4 根:两侧(x=wcx±(walkW/2-0.03))× 两端 z=±(walkL/2-0.06);y=basinH+0.06+0.475,高 0.95
    if (kids.post.length !== 4) postOk = false;
    else {
      const seen = new Set();
      for (const p of kids.post) {
        const sx = near(p.position.x - wcx, walkW / 2 - 0.03) ? 1 : near(p.position.x - wcx, -(walkW / 2 - 0.03)) ? -1 : 0;
        const sz = near(p.position.z, walkL / 2 - 0.06) ? 1 : near(p.position.z, -(walkL / 2 - 0.06)) ? -1 : 0;
        if (!sx || !sz) postOk = false;
        seen.add(`${sx},${sz}`);
        if (!near(p.position.y, basinH + 0.06 + 0.475)) postOk = false;
        if (!near(p.geometry.parameters.height, 0.95)) postOk = false;
        if (!near(p.geometry.parameters.width, 0.04) || !near(p.geometry.parameters.depth, 0.04)) postOk = false;
      }
      if (seen.size !== 4) postOk = false;
    }
    // 横杆 4 根:两侧 × 双层(y=basinH+0.06+{0.5,0.95}),深 walkL
    if (kids.rail.length !== 4) railOk = false;
    else {
      const levels = new Set();
      for (const r of kids.rail) {
        const sx = near(r.position.x - wcx, walkW / 2 - 0.03) ? 1 : near(r.position.x - wcx, -(walkW / 2 - 0.03)) ? -1 : 0;
        const lv = near(r.position.y, basinH + 0.06 + 0.5) ? 0.5 : near(r.position.y, basinH + 0.06 + 0.95) ? 0.95 : 0;
        if (!sx || !lv) railOk = false;
        levels.add(`${sx}|${lv}`);
        if (!near(r.geometry.parameters.depth, walkL)) railOk = false;
      }
      if (levels.size !== 4) railOk = false;
    }
    details.push({ wcx, leftWallX, rightWallX });
  }
  ok(framesOk, `每道走道 2 根边框:对称于中心、y=${(basinH + 0.03).toFixed(2)}、长=walkL(${walkL})`);
  ok(barsOk, `每道 ${barCount} 根格栅横条(InstancedMesh):宽 ${(walkW - 0.12).toFixed(2)}、y=${(basinH + 0.06).toFixed(2)}、z 向等距 0.12 逐实例核对`);
  ok(postOk, `每道 4 根立柱:两侧×两端,y=${(basinH + 0.06 + 0.475).toFixed(3)}、高 0.95`);
  ok(railOk, `每道 4 根横杆:两侧×双层(离走道面 0.50/0.95m)`);
  // 跨堰自洽(独立 oracle)
  ok(walkW - 0.12 > gap, `横条宽 ${(walkW - 0.12).toFixed(2)} > 隔墙间隙 ${gap}(确实跨过溢流堰)`);
  ok(near(walkW - 0.12, (details[0].rightWallX - details[0].leftWallX) + 0.18), `横条覆盖两侧池壁各 0.09m(净跨 ${(details[0].rightWallX - details[0].leftWallX).toFixed(2)} + 0.18 = ${(walkW - 0.12).toFixed(2)})`);
  ok(near(details[0].wcx, (details[0].leftWallX + details[0].rightWallX) / 2) && near(details[1].wcx - details[0].wcx, basinW + gap),
    '两道走道中心分别落在两处隔墙中点、间距 = basinW+gap');
  // 护栏顶 = 立柱顶
  const postTop = basinH + 0.06 + 0.475 + 0.95 / 2;
  const railTop = basinH + 0.06 + 0.95;
  ok(near(postTop, railTop), `护栏上横杆与立柱顶平齐(y=${railTop.toFixed(3)})`);
}

console.log('③ 三级清水池液位标尺 + 刻度');
{
  const gauge = one('液位标尺');
  const ticks = named['液位标尺刻度'] || [];
  ok(gauge && ticks.length === 5, `液位标尺 1 件 + 刻度 5 件(实际 ${ticks.length})`);
  const gp = gauge.geometry.parameters;
  ok(near(gauge.position.x, gaugeX) && gauge.position.x > lastCx - basinW / 2 && gauge.position.x < lastCx + basinW / 2,
    `标尺落在第三级池 x 跨度内(x=${gauge.position.x} ∈ [${(lastCx - basinW / 2).toFixed(1)}, ${(lastCx + basinW / 2).toFixed(1)}])`);
  const outerFace = basinL / 2 + t / 2;
  ok(near(gauge.position.z - gp.depth / 2, outerFace), `标尺贴南壁外立面(内表面 ${(gauge.position.z - gp.depth / 2).toFixed(3)} = 壁外表面 ${outerFace.toFixed(3)})`);
  ok(near(gauge.position.z, gaugeZ), `标尺 z = oracle(${gaugeZ}) —— 含半壁厚,不嵌入壁内`);
  ok(gauge.position.x + gp.width / 2 < pumpX - 0.45, `标尺不与循环泵相碰(右缘 ${(gauge.position.x + gp.width / 2).toFixed(2)} < 泵体左缘 ${(pumpX - 0.45).toFixed(2)})`);

  // 刻度:z 在标尺板外侧、y 自 t+0.15 每 0.2、宽交替 0.14/0.08
  let tickOk = true; const widths = [];
  for (let k = 0; k < ticks.length; k++) {
    const tk = ticks[k];
    const tp = tk.geometry.parameters;
    widths.push(tp.width);
    if (!near(tk.position.x, gaugeX)) tickOk = false;
    if (!near(tk.position.y, t + 0.15 + k * 0.2)) tickOk = false;
    if (!near(tk.position.z, gauge.position.z + 0.016)) tickOk = false;
    if (tk.position.z - tp.depth / 2 < gauge.position.z + gp.depth / 2 - 1e-9) tickOk = false; // 不嵌入标尺板
    if (tk.position.z + tp.depth / 2 <= gauge.position.z + gp.depth / 2) tickOk = false; // 正面突出于标尺板
    if (!near(tp.height, 0.02) || !near(tp.depth, 0.012)) tickOk = false;
    if (!near(tp.width, k % 2 === 0 ? 0.14 : 0.08)) tickOk = false;
  }
  ok(tickOk, `刻度 5 件:同 x、y = t+0.15+k·0.2、贴在标尺板正面(不嵌入/正面突出)、宽交替 ${widths.join('/')}`);
  ok(ticks[1].position.y - ticks[0].position.y === 0.2 || near(ticks[1].position.y - ticks[0].position.y, 0.2), '刻度间距 0.2m(20cm 一档)');
  const gTop = gauge.position.y + gp.height / 2, gBot = gauge.position.y - gp.height / 2;
  ok(ticks.every((tk) => tk.position.y > gBot && tk.position.y < gTop), `刻度全部落在标尺板纵向范围内(y∈(${gBot.toFixed(2)}, ${gTop.toFixed(2)}))`);
  const level3 = basinH * (0.9 - 2 * 0.16);
  const surfY = t + level3;
  ok(gBot < surfY && gTop > surfY, `标尺跨过三级池清水面(水面 y=${surfY.toFixed(3)} ∈ [${gBot.toFixed(2)}, ${gTop.toFixed(2)}])`);
  const below = ticks.filter((tk) => tk.position.y <= surfY).map((tk) => tk.position.y);
  const above = ticks.filter((tk) => tk.position.y > surfY).map((tk) => tk.position.y);
  ok(below.length > 0 && above.length > 0 && Math.min(...above) - Math.max(...below) <= 0.21,
    `水面上下均邻刻度(下 ${Math.max(...below).toFixed(2)} / 上 ${Math.min(...above).toFixed(2)}),可读数`);
}

console.log('④ 运行行为与源码约束');
{
  ok(typeof wp.update === 'function', 'update(dt) 存在');
  let imp = null;
  root.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xc8a03c) imp = o; });
  ok(!!imp, '泵叶轮可定位(0xc8a03c 法兰盘)');
  const before = imp ? imp.rotation.y : 0;
  wp.update(0.25);
  ok(imp && near(imp.rotation.y - before, 0.25 * (c.impellerSpin ?? 3), 1e-9), `update(0.25) 叶轮增量 = 0.25×${c.impellerSpin ?? 3}`);
  let nan = 0;
  root.traverse((o) => {
    if (!Number.isFinite(o.position.x + o.position.y + o.position.z + o.rotation.x + o.rotation.y + o.rotation.z)) nan += 1;
  });
  ok(nan === 0, '全体节点位置/旋转无 NaN');

  ok(SRC.includes("bars.name = '格栅横条(InstancedMesh)'") && SRC.includes('new THREE.InstancedMesh(barGeo'), '格栅横条用 InstancedMesh 合批');
  ok(SRC.includes('const gaugeZ = basinL / 2 + t / 2 + 0.01'), '标尺 z 含半壁厚(防回退为贴壁心嵌入)');
  ok(SRC.includes("run.name = '加药管横管'") && SRC.includes('run.rotation.x = Math.PI / 2'), '横管命名与走向在源码中');
  ok(SRC.includes('const walkL = basinL + 0.2') && SRC.includes('const walkW = rightWallX - leftWallX + 0.3'), '走道宽/长由 basinL 与相邻池壁派生(不写死常量)');
  const scene2 = new THREE.Scene();
  const arr = createWaterPlants(scene2, WATERPLANT);
  ok(Array.isArray(arr) && arr.length === WATERPLANT.length, `createWaterPlants 返回 ${WATERPLANT.length} 个实例`);
}

console.log('⑤ 构造输入变异(改配置 ⇒ 派生布局随之变化,证明非硬编码)');
{
  const c2 = { ...c, basinW: 6, basinL: 5 };
  const s2 = new THREE.Scene();
  const w2 = createWaterPlant(s2, c2);
  const m2 = {};
  w2.root.traverse((o) => { if (o.name) (m2[o.name] ||= []).push(o); });
  const x0b = -(3 * 6 + 2 * gap) / 2 + 6 / 2; // -6.5
  const spanB = 3 * 6 + 2 * gap;
  const x0m = -spanB / 2 + 6 / 2;
  ok(near(m2['加药桶'][0].position.x, x0m - 0.7) && near(m2['加药桶'][0].position.z, -5 / 2 - 0.85),
    `basinW=6/basinL=5 ⇒ 加药桶 (${m2['加药桶'][0].position.x}, ${m2['加药桶'][0].position.z}) = (${x0m - 0.7}, ${-3.35})`);
  const gauge2 = m2['液位标尺'][0];
  ok(near(gauge2.position.z, 5 / 2 + 0.18 / 2 + 0.01), `basinL=5 ⇒ 标尺 z = ${gauge2.position.z} = 2.6`);
  const walkL2 = 5.2;
  const count2 = Math.floor((walkL2 - 0.12) / 0.12) + 1; // 43
  const im2 = m2['格栅横条(InstancedMesh)'][0];
  ok(im2.count === count2 && count2 !== barCount, `basinL=5 ⇒ 格栅横条 ${im2.count} 根(≠ 基准 ${barCount})`);
  ok(near(im2.geometry.parameters.width, gap + 0.3 - 0.12), '横条宽 = gap+0.3-0.12(随 gap 变)');

  const c3 = { ...c, gap: 0.8 };
  const s3 = new THREE.Scene();
  const w3 = createWaterPlant(s3, c3);
  const spanC = 3 * basinW + 2 * 0.8;
  const x0c = -spanC / 2 + basinW / 2;
  const wcxC = (x0c + basinW / 2 + (x0c + basinW + 0.8 - basinW / 2)) / 2;
  const im3 = [];
  const fr3 = [];
  w3.root.traverse((o) => { if (o.name === '格栅横条(InstancedMesh)') im3.push(o); else if (o.name === '格栅走道边框') fr3.push(o); });
  ok(near(im3[0].geometry.parameters.width, 0.8 + 0.3 - 0.12), `gap=0.8 ⇒ 横条宽 ${im3[0].geometry.parameters.width.toFixed(2)} = 0.98(随隔墙间隙变)`);
  const mtx = new THREE.Matrix4(); im3[0].getMatrixAt(0, mtx);
  ok(near(mtx.elements[12], wcxC), `gap=0.8 ⇒ 首道走道中心 x=${mtx.elements[12].toFixed(3)} = oracle ${wcxC.toFixed(3)}`);
  ok(near(Math.abs(fr3[0].position.x - wcxC), (0.8 + 0.3) / 2 - 0.03), `gap=0.8 ⇒ 边框半间距 ${Math.abs(fr3[0].position.x - wcxC).toFixed(3)} = 0.52`);
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
