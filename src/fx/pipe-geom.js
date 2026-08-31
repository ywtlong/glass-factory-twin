// 管网几何公共工具 —— 2026-08-31 瘦身轮 S2
// ----------------------------------------------------------------------------
// 背景:6 个管网/母线模块各自持有一份 nearestRing(逐字符相同),4 个管网模块各自持有
//   一份 addPipe(逐字符相同)—— 复制粘贴债,改一处要动 6~4 个文件。
// 方案:抽为本模块,各调用方改为 import。函数体与既有实现**逐字符一致**,行为零变化。
// 注:addStrut 虽也有 8 份副本,但存在真实语义差异(cctv 的 diagramMark 开关、
//    返回值 mesh/undefined/null 不一),强行统一风险高于收益,本轮不动。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

const _Y = new THREE.Vector3(0, 1, 0);

// 单段管(圆柱,沿 a→b 定向;水平/竖直通用)
// title/sub:各模块私有常量(TITLE/SUB),由模块侧薄封装传入 —— 拾取辨识显示
// "XX管网(示意)"而非"漂浮";不传则只标 diagram 布尔(降级不报错)。
export function addPipe(group, a, b, radius, mat, title, sub) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  if (title) mesh.userData.diagramTitle = title;
  if (sub) mesh.userData.diagramSub = sub;
  group.add(mesh);
}

// 矩形环网上距 (x,z) 最近的落点(用于支管/落点接入环网)
export function nearestRing(x, z, r) {
  const cx = Math.min(Math.max(x, r.xMin), r.xMax);
  const cz = Math.min(Math.max(z, r.zMin), r.zMax);
  const dl = x - r.xMin, dr = r.xMax - x, db = z - r.zMin, dt = r.zMax - z;
  const m = Math.min(dl, dr, db, dt);
  if (m === dl) return { x: r.xMin, z: cz };
  if (m === dr) return { x: r.xMax, z: cz };
  if (m === db) return { x: cx, z: r.zMin };
  return { x: cx, z: r.zMax };
}
