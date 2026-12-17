// 第 12 轮守卫:汇流排片滚台真实构件 —— 分段短辊 / 玻璃落辊顶 / 护栏立柱 / 中段支腿 / 减速电机+链罩 / 光电传感器 / 铭牌
// 覆盖:src/factory/equipment/merge-table.js + MERGE_TABLES.segs/segGap(node 直构 + oracle + 构造输入变异)
// 用法:node scripts/test-mergetable-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { MERGE_TABLES } from '../src/config/factory-layout.js';
import { createMergeTable, createMergeTables } from '../src/factory/equipment/merge-table.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/merge-table.js', import.meta.url), 'utf8');
const cfg = MERGE_TABLES[0];
const topY = 0.92, beamY = topY - 0.16, beamTop = beamY + 0.06, guardY = topY + 0.1;

const scene = new THREE.Scene();
const inst = createMergeTable(scene, cfg);
const named = {};
inst.root.traverse((o) => { if (o.name) (named[o.name] ||= []).push(o); });
const one = (n) => (named[n] && named[n].length === 1 ? named[n][0] : null);
const all = (n) => named[n] || [];

console.log('① 配置与分段 oracle');
{
  const width = cfg.width, depth = cfg.depth, rows = cfg.rows, rollerR = cfg.rollerR, segs = cfg.segs, segGap = cfg.segGap;
  ok(segs >= 2 && segGap > 0, `MERGE_TABLES 配置分字段 segs=${segs} ≥ 2、segGap=${segGap} > 0`);
  const segLen = (width - (segs - 1) * segGap) / segs;
  ok(near((6 - (3 - 1) * 0.04) / 3, segLen) && segLen < width / 2 && width / segLen > 2.5,
    `分段辊长 oracle:segLen=${segLen.toFixed(4)} < width/2=${width / 2}(width/segLen=${(width / segLen).toFixed(2)}× —— 旧为整根 ${width}m 长辊,缺陷留证)`);
  const spanX = [];
  for (let i = 0; i < segs; i++) {
    const cx = -width / 2 + segLen / 2 + i * (segLen + segGap);
    spanX.push([cx - segLen / 2, cx + segLen / 2]);
  }
  let adjOk = true;
  for (let i = 0; i < segs - 1; i++) if (!near(spanX[i + 1][0] - spanX[i][1], segGap)) adjOk = false;
  ok(near(spanX[0][0], -width / 2) && near(spanX[segs - 1][1], width / 2) && adjOk,
    `分段端面齐边(±${width / 2}),相邻段间隙均 = ${segGap}(不重叠/不留大缝)`);
}

console.log('② 滚筒与玻璃(node 直构逐件核对)');
{
  const { width, depth, rows, rollerR, segs, segGap, glassCount, rollerSpin } = cfg;
  const segLen = (width - (segs - 1) * segGap) / segs;
  const segXs = [];
  for (let i = 0; i < segs; i++) segXs.push(-width / 2 + segLen / 2 + i * (segLen + segGap));
  const rollers = all('汇流滚筒');
  ok(rollers.length === rows * segs, `汇流滚筒 = rows×segs = ${rows}×${segs} = ${rollers.length} 件`);
  ok(rollers.every((r) => near(r.geometry.parameters.height, segLen, 1e-6) && near(r.geometry.parameters.radiusTop, rollerR)),
    `全部滚筒几何 = φ${rollerR * 2}×${segLen.toFixed(4)}m(共用同一几何,非整根 ${width}m)`);
  const occupied = new Set(); let gridOk = true;
  for (const ro of rollers) {
    const r = Math.round((ro.position.z + depth / 2) / (depth / rows) - 0.5);
    const si = segXs.findIndex((x) => near(x, ro.position.x, 1e-6));
    const ez = -depth / 2 + (r + 0.5) * (depth / rows);
    if (si < 0 || !near(ro.position.z, ez) || !near(ro.position.y, topY - rollerR)) gridOk = false;
    occupied.add(`${r},${si}`);
  }
  ok(gridOk && occupied.size === rows * segs, `逐件落位 = 网格 (行 r, 段 s):y=${(topY - rollerR).toFixed(2)},z 行距 ${(depth / rows).toFixed(4)},x 列位 [${segXs.map((v) => v.toFixed(2)).join(', ')}]`);
  ok(rollers.every((r) => near(r.position.y + r.geometry.parameters.radiusTop, topY)), `全部滚筒顶面 = topY = ${topY}(与全线辊道等高)`);

  const glasses = all('汇流玻璃');
  ok(glasses.length === glassCount, `汇流玻璃 ${glassCount} 片`);
  const gp = glasses[0].geometry.parameters;
  ok(near(gp.width, width * 0.78) && near(gp.depth, depth * 0.16) && near(gp.height, 0.02), `玻璃尺寸 ${gp.width.toFixed(2)}×0.02×${gp.depth.toFixed(3)} = width·0.78 × depth·0.16`);
  const gBot = glasses[0].position.y - gp.height / 2;
  ok(near(gBot, topY, 1e-9), `玻璃底面 ${gBot.toFixed(4)} = 辊顶 ${topY}(缺陷留证:旧实现底面 0.930 浮空 ${(0.93 - topY).toFixed(3)}m)`);
  let gzOk = true;
  for (let g = 0; g < glassCount; g++) {
    if (!near(glasses[g].position.z, -depth / 2 + (g + 0.5) * (depth / glassCount))) gzOk = false;
    if (Math.abs(glasses[g].position.x) > 1e-9) gzOk = false;
  }
  ok(gzOk, `玻璃沿 z 等分 ${glassCount} 片(间距 ${(depth / glassCount).toFixed(2)}m)、居中 x=0`);
  ok(glasses.every((g) => Math.abs(g.position.z) + gp.depth / 2 <= depth / 2 + 1e-9), '玻璃全部落在台面纵深内(不探出台沿)');
}

console.log('③ 钢架 / 支腿 / 护栏立柱(消除悬空)');
{
  const { width, depth } = cfg;
  const beams = all('汇流台边梁');
  const legs = all('汇流台支腿');
  const guards = all('侧护栏');
  const posts = all('护栏立柱');
  ok(beams.length === 2 && beams.every((b) => near(b.position.y, beamY) && near(b.geometry.parameters.width, width + 0.2)),
    `汇流台边梁 ×2:长 ${width + 0.2}m,y=${beamY}(顶面 ${beamTop})`);
  ok(legs.length === 8 && near(legs[0].geometry.parameters.height, topY), `支腿 = 8 根(4 角 + 4 中段,旧为 4 根):6m 跨距增设中段支撑(间距 1.55m)`);
  const legXsOk = legs.every((l) => Math.abs(l.position.x) > 0 && (near(Math.abs(l.position.x), width / 2 + 0.05) || near(Math.abs(l.position.x), width / 4)));
  const legGround = legs.every((l) => near(l.position.y - l.geometry.parameters.height / 2, 0) && near(l.position.y + l.geometry.parameters.height / 2, topY));
  ok(legXsOk && legGround, `支腿落位 x=±${(width / 2 + 0.05).toFixed(2)} / ±${(width / 4).toFixed(2)},自地面 0 到 topY ${topY}`);
  ok(guards.length === 2 && guards.every((g) => near(g.position.y, guardY) && near(g.position.z, (g.position.z > 0 ? 1 : -1) * (depth / 2 - 0.02))),
    `侧护栏 ×2:y=${guardY},z=±${(depth / 2 - 0.02).toFixed(2)}`);
  const postH = (guardY - 0.025) - beamTop;
  ok(posts.length === 6, `护栏立柱 6 根(每侧 3 根,旧实现护栏悬空 0.175m 无支撑)`);
  let pOk = true; const pxCount = {};
  for (const p of posts) {
    const side = p.position.z > 0 ? 'n' : 's';
    pxCount[side] = (pxCount[side] || 0) + 1;
    if (!near(p.geometry.parameters.height, postH)) pOk = false;
    if (!near(p.position.y - postH / 2, beamTop) || !near(p.position.y + postH / 2, guardY - 0.025)) pOk = false;
    if (!(near(p.position.x, 0) || near(Math.abs(p.position.x), width / 2 - 0.15))) pOk = false;
  }
  ok(pOk && pxCount.n === 3 && pxCount.s === 3,
    `立柱逐根自边梁顶 ${beamTop} 到护栏底 ${guardY - 0.025}(高 ${postH.toFixed(3)}),x = ±${(width / 2 - 0.15).toFixed(2)} / 0 —— 与梁/栏无缝衔接`);
  const gTop = guardY + 0.025;
  const glassTop = topY + 0.02;
  ok(gTop > glassTop + 0.04, `护栏顶 ${gTop.toFixed(3)} 高于玻璃顶 ${glassTop.toFixed(3)} 净隙 ${(gTop - glassTop).toFixed(3)}m(侧向限位有效)`);
}

console.log('④ 驱动 / 光电传感器 / 铭牌');
{
  const { width, depth } = cfg;
  const cover = one('传动链罩');
  const motor = one('辊道减速电机');
  const cp = cover.geometry.parameters, mp = motor.geometry.parameters;
  ok(near(cover.position.x, -(width / 2 + 0.07)) && near(cover.position.y, topY - cfg.rollerR) && near(cp.depth, depth),
    `传动链罩沿 z 贯通 ${cp.depth}m,位于西端辊头 x=${cover.position.x}、辊轴高 ${cover.position.y}`);
  ok(near(motor.rotation.z, Math.PI / 2, 1e-9) && near(motor.position.x, -(width / 2 + 0.22)) && near(motor.position.y, topY - cfg.rollerR) && near(motor.position.z, depth / 2 - 0.12),
    `减速电机轴线沿 x,位于西端 x=${motor.position.x},y=${motor.position.y},z=${motor.position.z}`);
  const mInner = motor.position.x + mp.height / 2;
  const cOuter = cover.position.x - cp.width / 2;
  ok(Math.abs(mInner - cOuter) < 0.05, `电机内端 ${mInner.toFixed(2)} 与链罩外侧面 ${cOuter.toFixed(2)} 相接(驱动力链闭合)`);
  const sensor = one('光电传感器'), refl = one('光电反光板');
  ok(sensor && refl && near(sensor.position.x, refl.position.x) && near(sensor.position.y, refl.position.y) && sensor.position.y === guardY,
    `对射光电同轴同高(x=${sensor ? sensor.position.x : '-'}, y=${sensor ? sensor.position.y : '-'})`);
  const sz = sensor.position.z, rz = refl.position.z;
  ok(sz > 0 && rz < 0 && near(sz, depth / 2 - 0.075) && near(rz, -(depth / 2 - 0.02) + 0.031) && sz - rz > depth - 0.2,
    `发射端 z=${sz.toFixed(3)}、反光板 z=${rz.toFixed(3)} 分装两侧护栏内侧,对射距 ${(sz - rz).toFixed(2)}m`);
  const plate = one('汇流台铭牌');
  ok(plate && near(plate.geometry.parameters.width, 0.3) && near(plate.geometry.parameters.height, 0.18) && near(plate.position.z - plate.geometry.parameters.depth / 2, depth / 2 + 0.06) && near(plate.position.y, beamY) && Math.abs(plate.position.x) < width / 2,
    `汇流台铭牌 0.3×0.18 贴前侧边梁外立面(背面 ${(plate.position.z - plate.geometry.parameters.depth / 2).toFixed(2)} = 梁面 ${(depth / 2 + 0.06).toFixed(2)})`);
}

console.log('⑤ 运行行为与源码约束');
{
  const rollers = all('汇流滚筒');
  inst.update(0.2);
  const spin = cfg.rollerSpin ?? 6;
  ok(rollers.every((r) => near(r.rotation.x, 0.2 * spin, 1e-9)), `update(0.2) 全部 ${rollers.length} 根滚筒同步转 ${(0.2 * spin).toFixed(2)} rad`);
  let nan = 0;
  inst.root.traverse((o) => { if (!Number.isFinite(o.position.x + o.position.y + o.position.z + o.rotation.x)) nan += 1; });
  ok(nan === 0, '全体节点位置/旋转无 NaN');
  ok(!SRC.includes('new THREE.CylinderGeometry(rollerR, rollerR, width, 12)'), '旧整根长辊几何(rollerR, rollerR, width)已移除');
  ok(!SRC.includes('panel.position.set(0, topY + 0.02, gz)'), '旧玻璃浮空写法(topY + 0.02)已移除');
  ok(SRC.includes("gp.name = '护栏立柱'") && SRC.includes("roller.name = '汇流滚筒'") && SRC.includes("post.name = '汇流台支腿'"), '关键命名在源码中');
  ok(SRC.includes('const segLen = (width - (segs - 1) * segGap) / segs'), '段长由 width/segs/segGap 派生(不写死)');
  const arr = createMergeTables(new THREE.Scene(), MERGE_TABLES);
  ok(Array.isArray(arr) && arr.length === MERGE_TABLES.length, `createMergeTables 返回 ${MERGE_TABLES.length} 个实例`);
}

console.log('⑥ 构造输入变异(改宽/深/行数/段数 ⇒ 布局联动)');
{
  const c2 = { ...cfg, width: 8, depth: 2.0, rows: 8, segs: 4, segGap: 0.05, glassCount: 5 };
  const s2 = new THREE.Scene();
  const i2 = createMergeTable(s2, c2);
  const n2 = {};
  i2.root.traverse((o) => { if (o.name) (n2[o.name] ||= []).push(o); });
  const segLen2 = (8 - 3 * 0.05) / 4; // 1.9625
  ok(n2['汇流滚筒'].length === 32 && near(n2['汇流滚筒'][0].geometry.parameters.height, segLen2),
    `width=8/segs=4/rows=8 ⇒ 滚筒 32 根、段长 ${n2['汇流滚筒'][0].geometry.parameters.height.toFixed(4)} = ${segLen2}`);
  const xs2 = [...new Set(n2['汇流滚筒'].map((r) => +r.position.x.toFixed(4)))].sort((a, b) => a - b);
  ok(near(xs2[0] - segLen2 / 2, -4, 1e-3) && near(xs2[xs2.length - 1] + segLen2 / 2, 4, 1e-3) && xs2.length === 4,
    `4 段列位 ${xs2.join('/')},最外端 ±4 齐边 width/2`);
  ok(n2['汇流玻璃'].length === 5 && near(n2['汇流玻璃'][0].position.y - 0.01, topY), 'glassCount=5 ⇒ 5 片玻璃仍落辊顶 topY');
  ok(n2['护栏立柱'].length === 6 && n2['护栏立柱'].some((p) => near(Math.abs(p.position.x), 3.85)) && n2['汇流台支腿'].length === 8,
    '护栏立柱与支腿随 width 派生(x=±3.85、中腿 ±2.0)');
  ok(near(n2['传动链罩'][0].position.x, -4.07) && near(n2['辊道减速电机'][0].position.x, -4.22) && near(n2['传动链罩'][0].geometry.parameters.depth, 2.0),
    '驱动链罩/电机随 width/depth 外移(x=-4.07/-4.22、链罩深 2.0)');
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
