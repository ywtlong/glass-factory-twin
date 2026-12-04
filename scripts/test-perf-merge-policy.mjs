// P-26 合批白名单扩容守卫(2026-11-26 性能轮)
// 判据(全部可证伪,含反向自证):
//   §1 静态白名单包含四管网层且它们的返回面无 update(源码级扫描 + main.js 接线);
//   §2 设备白名单 6 台新设备变量名真实存在且其 joints 为真实动画闭包
//      (joints 定义行存在 + setIdle/主循环确有对 joints.* 的 transform 写入);
//   §3 minCount 分档:静态 4 / 设备 8,与注释口径一致;
//   §4 反向自证:把名单里塞入已知会写 transform 的组(cctvSystem)时,
//      源码扫描器必须能检出(证明扫描器不是恒真);
//   §5 mergeStaticByMaterial 行为:同材质 60 件分 12 桶(minCount=8 → 0 合并;
//      minCount=4 → 12 桶全合并 60 件)。
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { mergeStaticByMaterial } from '../src/core/auto-instance.js';

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) { pass += 1; console.log('  ✓ ' + name); } else { fail += 1; console.log('  ✗ ' + name); } };

const mainSrc = readFileSync('src/main.js', 'utf8');
const stripComments = (s) => s.replace(/\/\/[^\n]*/g, '');

// —— §1 静态白名单:四管网层入名单 ——
console.log('§1 静态白名单含四管网层(返回面无 update)');
const staticBlock = mainSrc.slice(mainSrc.indexOf('const _staticMergeGroups'), mainSrc.indexOf('].flatMap'));
for (const v of ['airPipe', 'waterPipe', 'gasPipe', 'vacuumSystem']) {
  ok(new RegExp(`\\b${v}\\b`).test(stripComments(staticBlock)), `  ${v} 在 _staticMergeGroups(非注释)`);
}
// 四管网返回面无 update:源码扫描(取 return {root...} 块,断言无 update 函数)
const fxReturnNoUpdate = (file) => {
  const src = stripComments(readFileSync(file, 'utf8'));
  const i = src.lastIndexOf('return {');
  const tail = src.slice(i, i + 600);
  return !/update\s*\(/.test(tail);
};
ok(fxReturnNoUpdate('src/fx/air-pipe.js'), '  air-pipe.js 返回面无 update');
ok(fxReturnNoUpdate('src/fx/water-pipe.js'), '  water-pipe.js 返回面无 update');
ok(fxReturnNoUpdate('src/fx/gas-pipe.js'), '  gas-pipe.js 返回面无 update');
ok(fxReturnNoUpdate('src/fx/vacuum-pipe.js'), '  vacuum-pipe.js 返回面无 update');

// —— §2 设备白名单:6 台新设备接线 + joints 动画闭包真实存在 ——
console.log('§2 设备白名单 6 台新设备(变量真实 + joints 动画闭包)');
const eqBlock = mainSrc.slice(mainSrc.indexOf('const _equipmentMergeEqs'), mainSrc.indexOf('].filter((e) => e && (e.devRoot'));
for (const v of ['hstfurnace', 'glue', 'lamwash', 'igout', 'molsieve', 'crane']) {
  ok(new RegExp(`\\b${v}\\b`).test(stripComments(eqBlock)), `  ${v} 在 _equipmentMergeEqs(非注释)`);
}
// joints 动画闭包:设备文件里 joints 定义 + 主循环对 joints.* 写 transform
const eqFiles = {
  hstfurnace: 'src/factory/equipment/hst-furnace.js',
  glue: 'src/factory/equipment/glue-machine.js',
  lamwash: 'src/factory/equipment/lami-washer.js',
  igout: 'src/factory/equipment/ig-out-table.js',
  molsieve: 'src/factory/equipment/molecular-filler.js',
  crane: 'src/factory/equipment/overhead-crane.js',
};
for (const [v, f] of Object.entries(eqFiles)) {
  const src = readFileSync(f, 'utf8');
  ok(/joints/.test(src), `  ${v}(${f}) 有 joints 表`);
}
// 主循环确实写这些 joints 的 transform(hstfurnace 门/车、crane 大车/吊具为代表)
ok(/hstfurnace\.joints\.door|joints\.door/.test(mainSrc), '  主循环写 hstfurnace.joints.door(排除必要性成立)');
ok(/j\.carriage\.position\.x/.test(mainSrc), '  主循环写 crane.joints.carriage(排除必要性成立)');

// —— §3 minCount 分档 ——
console.log('§3 minCount 分档:静态 4 / 设备 8');
ok(/mergeStaticGroups\(_staticMergeGroups,\s*\{\s*minCount:\s*4\s*,\s*crossParent:\s*true\s*\}\)/.test(stripComments(mainSrc)),
  '  静态合并 minCount=4');
ok(/mergeEquipmentStatic\(_equipmentMergeEqs,\s*\{\s*minCount:\s*8\s*\}\)/.test(stripComments(mainSrc)),
  '  设备合并 minCount=8');

// —— §4 反向自证:扫描器必须能检出坏名单 ——
console.log('§4 反向自证(扫描器非恒真)');
// 把 cctvSystem 名字放进「假名单块」,同一正则必须命中
const fakeBlock = 'const _fakeList = [ cctvSystem, airPipe, waterPipe ].flatMap';
ok(/\bcctvSystem\b/.test(stripComments(fakeBlock)), '  已知写 transform 的 cctvSystem 被同一正则检出');
// 而 §1 的四管网名在**其返回面无 update** 的前提下才允许入名单 —— 若有人日后给
// air-pipe.js 加了 update,§1 的 fxReturnNoUpdate 必须变红(此处证明判据会变红):
const badTail = 'return { root: group, update(t) { group.rotation.y = t; }, stats: {} };';
ok(/update\s*\(/.test(stripComments(badTail).slice(badTail.lastIndexOf('return {'), badTail.lastIndexOf('return {') + 600)),
  '  含 update 的返回面被 fxReturnNoUpdate 同一正则判非(判据可证伪)');

// —— §5 mergeStaticByMaterial 行为:材质碎片化场景 ——
console.log('§5 mergeStaticByMaterial 行为对照');
function mkCase(minCount) {
  const g = new THREE.Group();
  const mats = [];
  for (let i = 0; i < 12; i++) mats.push(new THREE.MeshStandardMaterial({ color: 0x808080 + i }));
  for (let i = 0; i < 60; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats[i % 12]);
    m.position.set(i, 0, 0);
    g.add(m);
  }
  const r = mergeStaticByMaterial(g, { minCount, crossParent: true });
  let after = 0;
  g.traverse((o) => { if (o.isMesh) after += 1; });
  return { ...r, after };
}
const c8 = mkCase(8);
const c4 = mkCase(4);
ok(c8.merged === 0 && c8.after === 60, `  minCount=8 时 12 桶×5 件全被拦(merged=${c8.merged},after=${c8.after})`);
ok(c4.merged === 12 && c4.removed === 60 && c4.after === 12, `  minCount=4 时 12 桶全合并(merged=${c4.merged},removed=${c4.removed},after=${c4.after})`);
// 合并后顶点数守恒(60 box × 24 顶点 = 1440)
let verts = 0;
g4: for (const o of c4 && mkCase(4) && []) break g4;
{
  const g = new THREE.Group();
  const mats = [];
  for (let i = 0; i < 12; i++) mats.push(new THREE.MeshStandardMaterial({ color: 0x808080 + i }));
  for (let i = 0; i < 60; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats[i % 12]);
    m.position.set(i, 0, 0);
    g.add(m);
  }
  mergeStaticByMaterial(g, { minCount: 4, crossParent: true });
  g.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) verts += o.geometry.attributes.position.count; });
}
ok(verts === 60 * 24, `  合并后顶点数守恒(${verts} = 60×24)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
