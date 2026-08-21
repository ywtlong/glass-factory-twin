// material-cache 后处理共享测试
import * as THREE from 'three';
import { shareMaterials } from '../src/core/material-cache.js';

let pass = 0, fail = 0;
function assert(cond, label) {
  if (cond) { pass++; } else { fail++; console.error('  ✗', label); }
}

// 场景 1:基础合并(同色+同参数 → 共享)
const g1 = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff0000, metalness: 0.5, roughness: 0.5 })
  );
  m.position.set(i, 0, 0);
  g1.add(m);
}
const r1 = shareMaterials(g1);
assert(r1.reduced === 4, `5 个同材质 → 减少 4(实测 ${r1.reduced})`);
const refs1 = new Set();
g1.traverse((o) => { if (o.isMesh) refs1.add(o.material); });
assert(refs1.size === 1, `合并后只有 1 个 material(实测 ${refs1.size})`);

// 场景 2:不同色 → 不合并
const g2 = new THREE.Group();
[0xff0000, 0x00ff00, 0x0000ff].forEach((c, i) => {
  g2.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: c, metalness: 0.5, roughness: 0.5 })));
});
const r2 = shareMaterials(g2);
assert(r2.reduced === 0, `不同色不合并(实测 ${r2.reduced})`);

// 场景 3:有贴图 → 不共享
const g3 = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff0000 })
  );
  m.material.map = new THREE.Texture();
  g3.add(m);
}
const r3 = shareMaterials(g3);
assert(r3.reduced === 0, `有 map 的材质不共享(实测 ${r3.reduced})`);

// 场景 4:emissive 不一致 → 不合并(防 I-05 设备故障)
const g4 = new THREE.Group();
for (let i = 0; i < 3; i++) {
  g4.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 1 })));
}
const r4 = shareMaterials(g4);
assert(r4.reduced === 0, `emissive 强度非 0 不共享(防故障态材质合并)(实测 ${r4.reduced})`);

// 场景 5:emissive 0 但有色 → 共享(发光色不影响合并)
const g5 = new THREE.Group();
for (let i = 0; i < 3; i++) {
  g5.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 0 })));
}
const r5 = shareMaterials(g5);
assert(r5.reduced === 2, `emissive=0 可共享(实测 ${r5.reduced})`);

// 场景 6:不同 metalness → 不合并
const g6 = new THREE.Group();
g6.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff0000, metalness: 0.5 })));
g6.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff0000, metalness: 0.8 })));
const r6 = shareMaterials(g6);
assert(r6.reduced === 0, `不同 metalness 不合并(实测 ${r6.reduced})`);

// 场景 7:数组材质(多 material mesh)
const g7 = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    [
      new THREE.MeshStandardMaterial({ color: 0xff0000 }),
      new THREE.MeshStandardMaterial({ color: 0xff0000 }),
    ]
  );
  g7.add(m);
}
const r7 = shareMaterials(g7);
// 6 个相同 material 槽位(3 mesh × 2 slot)→ 1 个 ref + 5 个替换 = reduced 5
assert(r7.reduced === 5, `数组材质合并(实测 ${r7.reduced},期望 5)`);
const refs7 = new Set();
g7.traverse((o) => { if (o.isMesh) o.material.forEach((m) => refs7.add(m)); });
assert(refs7.size === 1, `数组材质合并后只剩 1 个 material 引用(实测 ${refs7.size})`);

console.log(`\\nmaterial-cache: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
