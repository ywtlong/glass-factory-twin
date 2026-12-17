// 第 4 轮拟真度审计:气浮掰片台气浮孔密布方阵(4×3 示意 → InstancedMesh 均布方阵)
// node scripts/test-break-airholes.mjs
// 依据:CN203545878U(台面平均每 100mm² 一个通气孔)、CN102363562A(圆形小气孔均匀方阵分布)
import fs from 'fs';
import { BREAKTABLE } from '../src/config/equipment-config.js';
import { airHolePositions } from '../src/factory/equipment/break-table.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ ${m}`); } };

const t = BREAKTABLE.table, f = BREAKTABLE.frame, rods = BREAKTABLE.rods;
console.log('① 孔阵配置');
ok(t.holeGapX === undefined && t.holeGapZ === undefined, '旧的 4×3 示意间距字段已移除(防双源)');
ok(t.holePitchX > 0 && t.holePitchZ > 0 && t.holePitchX < 0.12 && t.holePitchZ < 0.12, `孔距 ${t.holePitchX}/${t.holePitchZ}m 密集(远小于旧 0.55/0.45 示意)`);
ok(t.holeBand > rods.gap / 2, `顶杆禁布带 ${t.holeBand} > 缝半宽 ${rods.gap / 2}(孔不压缝)`);

console.log('② 孔位纯函数(独立 oracle)');
const pts = airHolePositions(t, f, rods);
ok(pts.length > 400, `孔数 ${pts.length} > 400(真实密布,非 12 孔示意)`);
const innerX = (f.len - 0.16) / 2 - t.holeMargin;
const innerZ = (f.wid - 0.16) / 2 - t.holeMargin;
ok(pts.every(([x, z]) => Math.abs(x) <= innerX + 1e-9 && Math.abs(z) <= innerZ + 1e-9), '全部孔位落在毛毡内缩留边范围内');
const band = rods.gap / 2 + t.holeBand;
ok(pts.every(([x]) => rods.verticals.every((v) => Math.abs(x - v.x) >= band - 1e-9)), '全部孔位避开纵顶杆缝隙带');
ok(pts.every(([, z]) => Math.abs(z - rods.cross.z) >= band - 1e-9), '全部孔位避开横顶杆缝隙带');
const uniq = new Set(pts.map(([x, z]) => `${x.toFixed(4)},${z.toFixed(4)}`)).size;
ok(uniq === pts.length, `孔位无重复(${uniq}/${pts.length})`);
const sx = pts.reduce((a, p) => a + p[0], 0), sz = pts.reduce((a, p) => a + p[1], 0);
ok(Math.abs(sx) < 1e-6 && Math.abs(sz) < 1e-6, `孔阵关于台面中心对称(Σx=${sx.toExponential(1)}, Σz=${sz.toExponential(1)})`);
const cols = Math.floor((f.len - 0.16 - 2 * t.holeMargin) / t.holePitchX) + 1;
const rows = Math.floor((f.wid - 0.16 - 2 * t.holeMargin) / t.holePitchZ) + 1;
const expPx = (f.len - 0.16 - 2 * t.holeMargin) / (cols - 1);
ok(expPx >= t.holePitchX * 0.98 && expPx < t.holePitchX * 1.08, `实际列距 ${expPx.toFixed(4)} ≈ 配置孔距 ${t.holePitchX}(居中均布)`);
const sparse = airHolePositions({ ...t, holePitchX: 0.2, holePitchZ: 0.2 }, f, rods);
ok(sparse.length < pts.length / 3, `孔距放大到 0.2m 孔数 ${sparse.length} 显著减少(参数响应,非常量)`);

console.log('③ 源码接线');
const src = fs.readFileSync('src/factory/equipment/break-table.js', 'utf8');
ok(src.includes("holes.name = '气浮孔(密布点阵 InstancedMesh)'"), '孔阵 InstancedMesh 已命名');
ok(src.includes('new THREE.InstancedMesh(holeGeo, mats.hole, pts.length)'), '1 个 InstancedMesh 承载全部孔位(非逐孔 mesh)');
ok(src.includes('airHolePositions(t, f, BREAKTABLE.rods)'), '建模消费纯函数孔位');
ok(!src.includes('for (let ix = 0; ix < 4; ix++)'), '旧的 4×3 双循环已移除');
ok(src.includes('CN203545878U') && src.includes('CN102363562A'), '注释含两份专利出处');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账');
console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
