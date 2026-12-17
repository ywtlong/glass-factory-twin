// 第 7 轮守卫(2026-12-17):真空辊压机 下台面真空吸附孔 5×3 示意点 → 满台面均布方阵(IM)
// 缺陷:旧实现台面中部 5×3 点(0.4×0.3m 间距)仅覆盖 1.6×0.6m(台面 5.4×1.9m 的 9.4%),
//   工件 1.4×0.9m 放在台面任意偏移位就无孔可吸;真实真空袋压机台面为整面吸附板。
// 用法:node scripts/test-vacpress-holes.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { VACPRESS } from '../src/config/equipment-config.js';
import { platenHolePositions, createVacuumPress } from '../src/factory/equipment/vacuum-press.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const p = VACPRESS.platen;

console.log('① 配置口径(孔距/留边/孔径)');
{
  ok(p.holePitch >= 0.08 && p.holePitch <= 0.16, `孔距 ${p.holePitch} 落 100~150mm 常规档`);
  ok(p.holeMargin >= 0.05 && p.holeMargin < p.len / 4, `四周留边 ${p.holeMargin} m`);
  ok(p.holeR > 0.004 && p.holeR < p.holePitch / 4, `孔径 r=${p.holeR} < 孔距/4(不连成片)`);
  ok(p.holeR * 2 < 0.025, `孔径 φ${(p.holeR * 2000).toFixed(0)}mm 属吸附小孔量级`);
}

console.log('② platenHolePositions:均布方阵(独立 oracle)');
{
  const pts = platenHolePositions(p);
  const spanX = p.len - 2 * p.holeMargin;
  const spanZ = p.wid - 2 * p.holeMargin;
  const nx = Math.floor(spanX / p.holePitch + 1e-9) + 1;
  const nz = Math.floor(spanZ / p.holePitch + 1e-9) + 1;
  ok(pts.length === nx * nz, `孔数 = nx·nz = ${nx}×${nz} = ${nx * nz}(${pts.length})`);
  ok(pts.length > 400, `孔数 ${pts.length} > 400(密布方阵)`);
  const limX = p.len / 2 - p.holeMargin + 1e-9;
  const limZ = p.wid / 2 - p.holeMargin + 1e-9;
  ok(pts.every(([x, z]) => Math.abs(x) <= limX && Math.abs(z) <= limZ), '全部孔位在留边以内(不钻孔到台缘)');
  const sx = pts.reduce((a, q) => a + q[0], 0) / pts.length;
  const sz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
  ok(Math.abs(sx) < 1e-9 && Math.abs(sz) < 1e-9, `孔阵关于台面中心对称(Σx/n=${sx.toExponential(1)}, Σz/n=${sz.toExponential(1)})`);
  const xs = [...new Set(pts.map((q) => +q[0].toFixed(6)))].sort((a, b) => a - b);
  const zs = [...new Set(pts.map((q) => +q[1].toFixed(6)))].sort((a, b) => a - b);
  ok(xs.length === nx && zs.length === nz, `列数 ${xs.length}/${nx} 行数 ${zs.length}/${nz}`);
  const px = xs[1] - xs[0];
  const pz = zs[1] - zs[0];
  ok(Math.abs(px - p.holePitch) < 0.01 && Math.abs(pz - p.holePitch) < 0.01, `列距 ${px.toFixed(4)} / 行距 ${pz.toFixed(4)} ≈ 孔距 ${p.holePitch}`);
  // 任意相邻孔最小间距(去重检查)
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < minD) minD = d;
    }
  }
  ok(minD > p.holePitch * 0.9, `最小孔间距 ${minD.toFixed(4)} ≥ 0.9×孔距(无重叠孔)`);
  // 布孔带覆盖台面比
  const cov = (spanX * spanZ) / (p.len * p.wid);
  const oldCov = (1.6 + 2 * 0.008) * (0.6 + 2 * 0.008) / (p.len * p.wid);
  ok(cov > 0.8 && oldCov < 0.12 && cov - oldCov > 0.6, `布孔带覆盖台面 ${(cov * 100).toFixed(1)}% vs 旧 5×3 示意 ${(oldCov * 100).toFixed(1)}%(+${((cov - oldCov) * 100).toFixed(0)}pp)`);
  // 构造输入:pitch 放大 0.2 → 孔数显著下降(响应配置)
  const coarse = platenHolePositions({ ...p, holePitch: 0.2 });
  ok(coarse.length < pts.length * 0.5, `构造输入 pitch=0.2 孔数 ${coarse.length} < 总数一半(${pts.length})`);
  // 构造输入:margin 0 → 孔贴边到 ±len/2
  const wide = platenHolePositions({ ...p, holeMargin: 0 });
  const wx = Math.max(...wide.map((q) => Math.abs(q[0])));
  ok(wx <= p.len / 2 + 1e-9 && wx > p.len / 2 - p.holePitch, `构造输入 margin=0 孔阵贴台缘(max|x|=${wx.toFixed(3)})`);
}

console.log('③ 源码接线与缺陷清除');
{
  const src = fs.readFileSync('src/factory/equipment/vacuum-press.js', 'utf8');
  ok(src.includes('export function platenHolePositions'), '导出纯函数 platenHolePositions');
  ok(src.includes("'真空吸附孔(均布方阵 InstancedMesh)'") && src.includes('new THREE.InstancedMesh(holeGeo, mats.hole, pts.length)'), 'IM 合批命名与构造');
  ok(src.includes('holeGeo.rotateX(-Math.PI / 2)') && src.includes('platenHolePositions(p)'), '贴台面朝向 + 消费纯函数');
  ok(!src.includes('for (let ix = 0; ix < 5; ix++)') && !src.includes('-0.8 + ix * 0.4'), '旧 5×3 示意点循环已移除');
  ok(src.includes('holePitch: 0.12') || fs.readFileSync('src/config/equipment-config.js', 'utf8').includes('holePitch: 0.12'), 'config 含 holePitch');
}

console.log('④ 真机构建(node:IM 实例数与矩阵位置核对)');
{
  let root = null;
  try { root = createVacuumPress(new THREE.Scene()).root; } catch (e) { console.log(`    (构造异常:${e.message})`); }
  if (!root) {
    ok(false, 'createVacuumPress 在 node 中可构建');
  } else {
    let im = null;
    const plainHoles = [];
    root.traverse((o) => {
      if (o.isInstancedMesh && o.name.includes('真空吸附孔')) im = o;
      if (o.isMesh && o.name.includes('真空吸附孔') && !o.isInstancedMesh) plainHoles.push(o);
    });
    ok(!!im, '存在真空吸附孔 InstancedMesh');
    ok(plainHoles.length === 0, '无逐孔散 mesh 残留');
    const pts = platenHolePositions(p);
    ok(im && im.count === pts.length, `IM count = ${pts.length}`);
    if (im) {
      const m = new THREE.Matrix4();
      let bad = 0;
      let yErr = 0;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        const x = m.elements[12];
        const y = m.elements[13];
        const z = m.elements[14];
        if (Math.abs(x - pts[i][0]) > 1e-6 || Math.abs(z - pts[i][1]) > 1e-6) bad += 1;
        yErr = Math.max(yErr, Math.abs(y - (VACPRESS.frame.topY + 0.002)));
      }
      ok(bad === 0, `全部实例矩阵位置与布局一致(不符 ${bad} 个)`);
      ok(yErr < 1e-6, `孔贴台面顶面 +2mm(偏差 ${yErr.toExponential(1)})`);
    }
    const geo = im && im.geometry;
    ok(geo && geo.type === 'CircleGeometry' && Math.abs(geo.parameters.radius - p.holeR) < 1e-9, `孔几何 CircleGeometry r=${p.holeR}`);
  }
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
