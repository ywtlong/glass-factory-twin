// 第三轮「真实性 + 无效面数」验收闸门(2026-11-10)
// 目的:把改前/改后真机证据固化为可复算断言,而不是只在报告里写数字。
// 数据来源(同一台机器、同一无头环境、同一版探针):
//   改前 = docs/screenshots/{geometry-audit,perf-anatomy}-audit3-before.json
//   改后 = docs/screenshots/{geometry-audit,perf-anatomy}-audit3-after.json
// 判据取向:几何与绘制「只减不增」,加载与内存不得恶化,无效几何必须归零。
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CANDIDATE_DIRS = [
  path.join(ROOT, 'docs', 'screenshots'),
  path.resolve(ROOT, '..', 'docs', 'screenshots'), // 历史轮次曾把产物写到工作区根
];

let pass = 0; let fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass += 1; console.log(`  ✓ ${msg}`); }
  else { fail += 1; console.log(`  ✗ ${msg}${extra ? ` [${extra}]` : ''}`); }
}
function load(kind, tag) {
  for (const dir of CANDIDATE_DIRS) {
    const p = path.join(dir, `${kind}-${tag}.json`);
    if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8'));
  }
  throw new Error(`缺少证据文件: ${kind}-${tag}.json(已找 ${CANDIDATE_DIRS.join(' | ')})`);
}

const gB = load('geometry-audit', 'audit3-before');
const gA = load('geometry-audit', 'audit3-after');
const pB = load('perf-anatomy', 'audit3-before');
const pA = load('perf-anatomy', 'audit3-after');

console.log('=== 第三轮验收闸门 · 真实性 + 无效面数 ===\n');

console.log('① 无效/退化几何必须归零(导向箭头修复)');
ok((gB.invalid || []).length === 17, `改前确有 17 个退化几何(证据有效性),实际 ${(gB.invalid || []).length}`);
ok((gA.invalid || []).length === 0, `改后退化几何 = 0,实际 ${(gA.invalid || []).length}`);

console.log('\n② 基础几何去重(重复对象共用一份)');
ok(gB.totals.primitiveDuplicateGeometries === 5075,
  `改前 5075 个重复基础几何,实际 ${gB.totals.primitiveDuplicateGeometries}`);
ok(gA.totals.primitiveDuplicateGeometries <= 50,
  `改后重复基础几何 ≤ 50,实际 ${gA.totals.primitiveDuplicateGeometries}`);
ok(gA.totals.uniqueGeometries <= gB.totals.uniqueGeometries * 0.35,
  `唯一几何降至改前 35% 以下,实际 ${gB.totals.uniqueGeometries} → ${gA.totals.uniqueGeometries}`,
  `比值 ${(gA.totals.uniqueGeometries / gB.totals.uniqueGeometries).toFixed(3)}`);

console.log('\n③ 面数与 mesh 只减不增');
ok(gA.totals.logicalTriangles < gB.totals.logicalTriangles,
  `逻辑三角面下降,实际 ${gB.totals.logicalTriangles} → ${gA.totals.logicalTriangles}`);
ok(gA.totals.renderedTriangles < gB.totals.renderedTriangles,
  `实渲三角面下降,实际 ${gB.totals.renderedTriangles} → ${gA.totals.renderedTriangles}`);
ok(gA.totals.visibleMesh <= gB.totals.visibleMesh,
  `可见 mesh 数不增,实际 ${gB.totals.visibleMesh} → ${gA.totals.visibleMesh}`);
// 改前剖析件由旧版探针生成、无 sceneStats 字段 → 不做前后对比,改做**跨探针一致性**
// 校验(几何审计 vs 性能剖析两条独立采集链路,对同一量必须给出同一结论)。
ok(pA.scene && Number.isFinite(pA.scene.uniqueGeo),
  `剖析探针采集到唯一几何数,实际 ${pA.scene && pA.scene.uniqueGeo}`);
ok(pA.scene && Math.abs(pA.scene.uniqueGeo - gA.totals.uniqueGeometries) <= 5,
  `跨探针一致:剖析唯一几何 ≈ 几何审计唯一几何(${pA.scene && pA.scene.uniqueGeo} vs ${gA.totals.uniqueGeometries},容差 5 为采集时序内的池化差异)`);

console.log('\n④ 绘制与内存收益(不得靠降档换取)');
ok(pA.render.drawCalls <= pB.render.drawCalls,
  `drawCalls 不增,实际 ${pB.render.drawCalls} → ${pA.render.drawCalls}`);
ok(pA.heapMB <= pB.heapMB * 0.95,
  `堆占用下降 ≥5%,实际 ${pB.heapMB} → ${pA.heapMB} MB`);
ok(pA.quality.current === pB.quality.current && pA.quality.current === 'low',
  `画质档位未变(仍是 low,非靠降档换性能),实际 ${pA.quality.current}`);
ok(pA.render.canvas === pB.render.canvas, `画布分辨率未变,实际 ${pA.render.canvas}`);

console.log('\n⑤ 加载不得恶化');
ok(pA.timing.load <= pB.timing.load * 1.05,
  `load 事件未恶化(≤+5% 抖动容差),实际 ${pB.timing.load} → ${pA.timing.load} ms`);
ok(pA.longTaskMaxMs <= pB.longTaskMaxMs * 1.05,
  `最长长任务未恶化,实际 ${pB.longTaskMaxMs} → ${pA.longTaskMaxMs} ms`);

console.log('\n⑥ 运行健康(0 帧异常 / 0 PAGEERROR)');
ok((pA.pageErrors || []).length === 0 && (gA.pageErrors || []).length === 0, 'PAGEERROR = 0');
ok((pA.frameErrors || 0) === 0, `帧异常 = 0,实际 ${pA.frameErrors}`);

console.log('\n⑦ 结论摘要');
console.log(`  唯一几何 ${gB.totals.uniqueGeometries} → ${gA.totals.uniqueGeometries}`
  + `(−${(100 - (gA.totals.uniqueGeometries / gB.totals.uniqueGeometries) * 100).toFixed(1)}%)`);
console.log(`  drawCalls ${pB.render.drawCalls} → ${pA.render.drawCalls}`
  + `(−${(100 - (pA.render.drawCalls / pB.render.drawCalls) * 100).toFixed(1)}%)`);
console.log(`  三角面 ${pB.render.triangles} → ${pA.render.triangles}`);
console.log(`  堆 ${pB.heapMB} → ${pA.heapMB} MB · 加载 ${pB.timing.load} → ${pA.timing.load} ms`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
