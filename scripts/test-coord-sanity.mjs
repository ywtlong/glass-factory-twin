// 通用元守卫(2026-12-18 全项目审查新增):坐标量级理性检查
// 起因:vacuum-press.js 把 VACPRESS.platen.top(颜色值 0xb8c2cc)当台面高度用,
//   下红外加热管被放到 y=12108491.92 m(1200 万米高空);glass-drill.js 读 s.ringR
//   (ringR 在 coolant 块,spindle 里没有)→ undefined → TorusGeometry 默认半径 1 → 2 m 圆环。
// 这类"配置键取错/当错类型"的缺陷靠逐字段 oracle 很难全挡;量级断言能一把抓出:
//   设备构造后其包围盒必须在合理量级内(|minY| < 40 且 |maxY| < 40,厂房檐口 12m / 屋脊 17m)。
// 本守卫对「可无参直构」的设备模块批量构造并断言量级。需要特殊参数才 enabled 的模块
// (agv/asrs/autoclave/conveyor-bridge/cutting-machine/edging-machine/glue-machine/hst-furnace/
//  ig-out-table/lamination-room/quench-section/tempering-furnace 等)由各自的守卫覆盖。
import * as THREE from 'three';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/factory/equipment');
const SKIP = new Set(['roller-helper.js', 'equipment-base.js']);
const files = readdirSync(DIR).filter((f) => f.endsWith('.js') && !SKIP.has(f));

// 单个设备:构造 → 遍历 → 取包围盒 y 量级。
// 构造失败或 0 个 Mesh 的模块视为「需要参数/非独立设备」跳过(不判失败)。
function measure(mod, fn) {
  const scene = new THREE.Scene();
  let ret;
  try { ret = fn(scene, { enabled: false }); } catch (e) { return { skip: true, why: e.message.slice(0, 60) }; }
  if (!ret || (!ret.root && !ret.isObject3D)) {
    try { ret = fn(scene); } catch (e) { return { skip: true, why: e.message.slice(0, 60) }; }
  }
  if (!ret) return { skip: true, why: 'no return' };
  scene.updateMatrixWorld(true);
  let n = 0, mn = Infinity, mx = -Infinity;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    n++;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    if (bb.min.y < mn) mn = bb.min.y;
    if (bb.max.y > mx) mx = bb.max.y;
  });
  if (n === 0) return { skip: true, why: '0 mesh' };
  return { n, mn, mx };
}

const Y_LIMIT = 40; // 厂房檐口 12m / 屋脊 17m;设备自身不可能到 40m 量级
let checked = 0, skipped = 0;
for (const f of files) {
  const mod = await import(pathToFileURL(path.join(DIR, f)).href);
  const names = Object.keys(mod).filter((n) => /^create[A-Z]/.test(n));
  if (!names.length) { skipped++; continue; }
  const m = measure(mod, mod[names[0]]);
  if (m.skip) { skipped++; continue; }
  checked++;
  const bad = !(Math.abs(m.mn) < Y_LIMIT && Math.abs(m.mx) < Y_LIMIT);
  ok(!bad, `${f}: 包围盒 y 量级合理 (${m.mn.toFixed(2)} ~ ${m.mx.toFixed(2)}, ${m.n} mesh)`);
  if (bad) {
    console.error(`    ✗ 异常: 配置键取错/当错类型嫌疑 → 检查该模块的 .xxx.top / .ringR 等取值`);
  }
}

console.log(`\n覆盖: ${checked} 个可直构模块 / ${skipped} 个需参数或非独立设备(跳过)`);
console.log(`结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
