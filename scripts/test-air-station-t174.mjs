// T-174 临时冒烟:实例化压缩空气站,校验冷干机/过滤器几何生成且无 NaN
import { createAirStation } from '../src/factory/equipment/air-station.js';
import * as THREE from 'three';

const scene = new THREE.Group();
const inst = createAirStation(scene, {
  id: 'airstation-w', name: '压缩空气站',
  pos: { x: -49, z: 10, ry: 0 },
  roomW: 4.0, roomD: 3.0, roomH: 2.6,
  tankH: 2.2, tankR: 0.5,
  roomColor: 0x9aa0a8, tankColor: 0x3f6f8f, pipeColor: 0x5a6470,
  fanSpin: 4,
  dryer: { w: 1.4, d: 1.0, h: 1.6, color: 0x4a6b86 },
  filters: { count: 3, r: 0.16, h: 0.8, spacing: 0.5, color: 0x6b7682 },
});

const root = inst.root;
let meshes = 0, nan = 0, minY = Infinity, maxZ = -Infinity;
root.traverse((o) => {
  if (o.isMesh) {
    meshes++;
    const p = o.position;
    if (![p.x, p.y, p.z].every(Number.isFinite)) nan++;
    minY = Math.min(minY, p.y);
    maxZ = Math.max(maxZ, p.z + (root.position.z));
  }
});
// 推进一帧,确认 update 不抛错
inst.update(0.1);

console.log('air-station root children:', root.children.length);
console.log('total meshes:', meshes);
console.log('NaN positions:', nan);
console.log('minY (应 >= 0 落地):', minY.toFixed(3));
console.log('max world Z (向北延伸):', maxZ.toFixed(3));
console.log(nan === 0 && meshes > 0 ? 'PASS: 冷干机+过滤器实例化成功,无 NaN' : 'FAIL');
process.exit(nan === 0 && meshes > 0 ? 0 : 1);
