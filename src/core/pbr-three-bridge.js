// PBR 描述符 → three 材质映射层（DT-208 落地缺口）
// ---------------------------------------------------------------------------
// 为什么需要这个模块：
//   `core/pbr-materials.js` 的设计是**纯数据描述符**（头部注释写明「本模块不创建 three 对象」
//   「落地时由调用方把描述符映射成 three 材质参数」）。但该映射层从未写过 ——
//   于是 12 个材质槽在产品侧**零消费**（唯一消费者是 scripts/test-pbr-compat.mjs）。
//   DT-208 的 WBS 验收句是「玻璃/金属/橡胶/地面/油污/标识」，其中「油污」
//   在产品侧完全没有对应表现 —— 这是一个**验收句未真正达成却被标记完成**的缺陷。
//
// 本模块只做一件事：把描述符的数值字段搬进 three 材质。
//   · 不新增任何材质参数来源：数值**只从描述符读**，不在这里另写一份默认表
//     （否则 pbr-materials.js 就不是单一事实源了）；
//   · 不缓存 three 材质：缓存策略由描述符的 `cachePolicy` 决定（mutable 槽必须按设备克隆），
//     是否共享交给调用方，避免跨设备串扰；
//   · node 环境（无 three 实例）下不做任何事，测试可直接断言描述符映射结果。
import * as THREE from 'three';
import { createMaterialDescriptor, isMaterialSlot, MATERIAL_SLOTS } from './pbr-materials.js';

// 描述符 → three 材质构造参数。字段名与 three 的 MeshStandardMaterial /
// MeshPhysicalMaterial 参数同名，可直接展开。
const DESCRIPTOR_TO_THREE = Object.freeze([
  'color', 'metalness', 'roughness', 'transparent', 'opacity',
  'emissive', 'emissiveIntensity', 'envMapIntensity',
  'transmission', 'thickness', 'ior', 'attenuationColor', 'attenuationDistance',
  'clearcoat', 'clearcoatRoughness', 'iridescence', 'iridescenceIOR',
  'depthWrite', 'alphaTest',
]);

// 只在 MeshPhysicalMaterial 上有意义的字段。必须声明在 descriptorToThreeParams 之前：
// 该函数体引用它，若声明在后会落进 TDZ（模块顶层 const 在求值前不可访问）。
const PHYSICAL_ONLY = new Set([
  'transmission', 'thickness', 'ior', 'attenuationColor', 'attenuationDistance',
  'clearcoat', 'clearcoatRoughness', 'iridescence', 'iridescenceIOR',
]);

const SIDE_MAP = Object.freeze({
  front: THREE.FrontSide,
  back: THREE.BackSide,
  double: THREE.DoubleSide,
});

/**
 * 描述符 → three 材质构造参数（纯数据，不创建材质）。
 * physical 槽带上 transmission/thickness/clearcoat 等扩展字段，standard 槽不带。
 * @param {object} descriptor createMaterialDescriptor() 的返回值
 * @returns {object} 可直接传给 THREE.Mesh*Material 的参数对象
 */
export function descriptorToThreeParams(descriptor) {
  if (descriptor === null || typeof descriptor !== 'object') {
    throw new TypeError('descriptorToThreeParams: 入参必须是描述符对象');
  }
  if (typeof descriptor.slot !== 'string' || !isMaterialSlot(descriptor.slot)) {
    throw new RangeError(`descriptorToThreeParams: 未知材质槽 ${String(descriptor.slot)}`);
  }
  const params = {};
  const isPhysical = descriptor.kind === 'physical';
  for (const field of DESCRIPTOR_TO_THREE) {
    const v = descriptor[field];
    if (v === undefined) continue;
    // standard 材质不认识 transmission/thickness/ior/clearcoat 等字段，
    // 传进去会被 three 忽略但会打警告；这里按 kind 过滤，standard 槽只给基础 PBR。
    if (!isPhysical && PHYSICAL_ONLY.has(field)) continue;
    params[field] = v;
  }
  if (descriptor.side) params.side = SIDE_MAP[descriptor.side] ?? THREE.FrontSide;
  if (descriptor.polygonOffset === true) {
    params.polygonOffset = true;
    params.polygonOffsetFactor = descriptor.polygonOffsetFactor;
    params.polygonOffsetUnits = descriptor.polygonOffsetUnits;
  }
  return params;
}

/**
 * 描述符 → three 材质实例。
 * mutable 槽（状态灯/故障发光/数显屏/玻璃）**每次调用都返回新实例**，
 * 因为 device-fault / setIdle 会直接改 emissive；不可变槽由调用方决定是否复用。
 * @param {string} slot
 * @returns {THREE.MeshStandardMaterial|THREE.MeshPhysicalMaterial}
 */
export function createThreeMaterial(slot) {
  const descriptor = createMaterialDescriptor(slot);
  const params = descriptorToThreeParams(descriptor);
  const material = descriptor.kind === 'physical'
    ? new THREE.MeshPhysicalMaterial(params)
    : new THREE.MeshStandardMaterial(params);
  // 记下来源槽，运行时排查「这个材质是哪套参数来的」不必反查颜色。
  material.userData.pbrSlot = descriptor.slot;
  material.userData.pbrSignature = descriptor.signature;
  material.userData.pbrMutable = descriptor.mutable === true;
  return material;
}

/**
 * 列出本映射层覆盖的槽（供守卫断言「库里每个槽都能映射」，防止新增槽漏实现）。
 * 槽名清单**从 MATERIAL_SLOTS 读**，不在这里另抄一份 —— 抄一份就是第二份事实源，
 * 库里加槽时这里会静默漏掉，守卫也就再也发现不了。
 * @returns {string[]}
 */
export function mappedSlots() {
  return [...MATERIAL_SLOTS];
}
