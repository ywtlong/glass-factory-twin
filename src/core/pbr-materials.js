// PBR 材质库:材质槽常量 + 描述符工厂(DT-208)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 10 章
// 核心纪律:
//   · 本模块**不创建 three 对象**(没有 new Color / new MeshPhysicalMaterial),
//     只产出纯数据描述符 —— 所以能在 node 里直接断言数值,也不会制造共享材质污染。
//   · 分三层:Geometry 可共享 / Texture 可共享 / Material 按完整 PBR 签名共享;
//     mutable 槽(状态灯、数显屏、故障发光、动态玻璃色)必须**按设备克隆**,
//     因为 device-fault 与 setIdle 会直接改 emissive(03 文档 10.2)。
//   · signature 覆盖 clearcoat/transmission/thickness/attenuation/sheen/iridescence/
//     alphaTest/depthWrite 等现行 shareMaterials 漏掉的字段(03 文档 10.3 风险)。
//   · 落地时由调用方把描述符映射成 three 材质参数;本模块只保证数值一致可复现。

// 材质槽清单(8 个必备外观槽 + 4 个动态槽)
export const MATERIAL_SLOTS = Object.freeze([
  'glass', // 超白浮法玻璃(透射)
  'glass_coated', // 镀膜/Low-E 玻璃
  'stainless_steel', // 不锈钢
  'aluminum', // 铝合金型材
  'rubber', // 橡胶辊/密封条
  'concrete_floor', // 地面/环氧地坪
  'oil_stain', // 油污/积水贴面(半透明)
  'signage', // 标识/警示牌
  'paint_body', // 设备喷漆外罩(不可变)
  'status_lamp', // 状态灯(可变)
  'fault_glow', // 故障发光(可变)
  'screen', // 数显屏(可变)
]);

// 必须按设备实例克隆的槽:任何会被 device-fault / setIdle / 动画改写的材质
export const MUTABLE_SLOTS = Object.freeze(['status_lamp', 'fault_glow', 'screen', 'glass']);

// 材质类型:physical 支持透射/清漆等扩展参数,standard 只走基础 PBR
const SLOT_DEFS = Object.freeze({
  glass: {
    kind: 'physical',
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 0.94,
    thickness: 0.012,
    ior: 1.52,
    attenuationColor: 0x9fd6c8,
    attenuationDistance: 2.4,
    transparent: true,
    opacity: 1,
    side: 'double',
    depthWrite: false,
    envMapIntensity: 1.25,
    clearcoat: 0,
    clearcoatRoughness: 0,
    iridescence: 0,
    iridescenceIOR: 1.3,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  glass_coated: {
    kind: 'physical',
    color: 0xdfeef2,
    metalness: 0.18,
    roughness: 0.07,
    transmission: 0.62,
    thickness: 0.02,
    ior: 1.52,
    attenuationColor: 0x8fb8c0,
    attenuationDistance: 1.8,
    transparent: true,
    opacity: 1,
    side: 'double',
    depthWrite: false,
    envMapIntensity: 1.35,
    clearcoat: 0.25,
    clearcoatRoughness: 0.08,
    iridescence: 0.38,
    iridescenceIOR: 1.42,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  stainless_steel: {
    kind: 'standard',
    color: 0xc9ced2,
    metalness: 1,
    roughness: 0.26,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 1.1,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  aluminum: {
    kind: 'standard',
    color: 0xb4b9bd,
    metalness: 0.94,
    roughness: 0.42,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 1,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  rubber: {
    kind: 'standard',
    color: 0x2a2c2e,
    metalness: 0,
    roughness: 0.92,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 0.35,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  concrete_floor: {
    kind: 'standard',
    color: 0x9aa0a4,
    metalness: 0.02,
    roughness: 0.88,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 0.45,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  oil_stain: {
    kind: 'standard',
    color: 0x2b2622,
    metalness: 0.06,
    roughness: 0.38,
    transparent: true,
    opacity: 0.82,
    side: 'double',
    depthWrite: false,
    envMapIntensity: 0.6,
    emissive: 0x000000,
    emissiveIntensity: 0,
    // 贴面必须压过地面深度的 z-fighting,否则远处出现条纹闪烁
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  },
  signage: {
    kind: 'standard',
    color: 0xf2c31b,
    metalness: 0.1,
    roughness: 0.55,
    transparent: false,
    opacity: 1,
    side: 'double',
    depthWrite: true,
    envMapIntensity: 0.8,
    emissive: 0x1a1200,
    emissiveIntensity: 0.15,
  },
  paint_body: {
    kind: 'standard',
    color: 0x8c9499,
    metalness: 0.32,
    roughness: 0.46,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 0.85,
    emissive: 0x000000,
    emissiveIntensity: 0,
  },
  status_lamp: {
    kind: 'standard',
    color: 0x111315,
    metalness: 0,
    roughness: 0.4,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 0.5,
    emissive: 0x22c55e,
    emissiveIntensity: 1.2,
  },
  fault_glow: {
    kind: 'standard',
    color: 0x1a1414,
    metalness: 0,
    roughness: 0.5,
    transparent: true,
    opacity: 0.9,
    side: 'front',
    depthWrite: false,
    envMapIntensity: 0.4,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  },
  screen: {
    kind: 'standard',
    color: 0x05080a,
    metalness: 0.1,
    roughness: 0.22,
    transparent: false,
    opacity: 1,
    side: 'front',
    depthWrite: true,
    envMapIntensity: 0.9,
    emissive: 0x0a2a3a,
    emissiveIntensity: 0.9,
  },
});

// 描述符固定字段顺序:signature 依赖它,乱序会导致缓存键漂移
const SIGNATURE_FIELDS = Object.freeze([
  'slot', 'kind', 'color', 'metalness', 'roughness', 'transparent', 'opacity', 'side',
  'transmission', 'thickness', 'ior', 'attenuationColor', 'attenuationDistance',
  'clearcoat', 'clearcoatRoughness', 'iridescence', 'iridescenceIOR',
  'emissive', 'emissiveIntensity', 'envMapIntensity', 'depthWrite', 'alphaTest',
  'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits',
]);

function _hex(value) {
  return `0x${(value >>> 0).toString(16).padStart(6, '0')}`;
}

/** 槽名是否合法 */
export function isMaterialSlot(slot) {
  return typeof slot === 'string' && Object.prototype.hasOwnProperty.call(SLOT_DEFS, slot);
}

/** 是否可变槽(必须按设备克隆) */
export function isMutableSlot(slot) {
  return MUTABLE_SLOTS.includes(slot);
}

/** 缓存策略:shared = 按签名共享;clone = 每设备一份 */
export function clonePolicy(slot) {
  if (!isMaterialSlot(slot)) throw RangeError(`未知材质槽:${slot}`);
  return isMutableSlot(slot) ? 'clone' : 'shared';
}

/** 列出全部槽名(副本,调用方改不到内部常量) */
export function listMaterialSlots() {
  return [...MATERIAL_SLOTS];
}

/**
 * 创建材质描述符(纯数据)。
 * @param {string} slot
 * @returns {object} 描述符;未知槽抛 RangeError(code='MATERIAL_SLOT_UNKNOWN')
 */
export function createMaterialDescriptor(slot) {
  if (typeof slot !== 'string') {
    throw new TypeError('createMaterialDescriptor: slot 必须是字符串');
  }
  if (!isMaterialSlot(slot)) {
    const err = new RangeError(`createMaterialDescriptor: 未知材质槽 ${slot}`);
    err.code = 'MATERIAL_SLOT_UNKNOWN';
    throw err;
  }
  const def = SLOT_DEFS[slot];
  const mutable = isMutableSlot(slot);
  const descriptor = {
    slot,
    kind: def.kind,
    color: def.color,
    metalness: def.metalness === undefined ? 0 : def.metalness,
    roughness: def.roughness === undefined ? 0.5 : def.roughness,
    transparent: def.transparent === true,
    opacity: def.opacity === undefined ? 1 : def.opacity,
    side: def.side || 'front',
    // physical 专属字段:standard 槽统一给 0,保证描述符形状一致
    transmission: def.transmission === undefined ? 0 : def.transmission,
    thickness: def.thickness === undefined ? 0 : def.thickness,
    ior: def.ior === undefined ? 1.5 : def.ior,
    attenuationColor: def.attenuationColor === undefined ? 0xffffff : def.attenuationColor,
    attenuationDistance: def.attenuationDistance === undefined ? Infinity : def.attenuationDistance,
    clearcoat: def.clearcoat === undefined ? 0 : def.clearcoat,
    clearcoatRoughness: def.clearcoatRoughness === undefined ? 0 : def.clearcoatRoughness,
    iridescence: def.iridescence === undefined ? 0 : def.iridescence,
    iridescenceIOR: def.iridescenceIOR === undefined ? 1.3 : def.iridescenceIOR,
    emissive: def.emissive === undefined ? 0x000000 : def.emissive,
    emissiveIntensity: def.emissiveIntensity === undefined ? 0 : def.emissiveIntensity,
    envMapIntensity: def.envMapIntensity === undefined ? 1 : def.envMapIntensity,
    depthWrite: def.depthWrite !== false,
    alphaTest: def.alphaTest === undefined ? 0 : def.alphaTest,
    polygonOffset: def.polygonOffset === true,
    polygonOffsetFactor: def.polygonOffsetFactor === undefined ? 0 : def.polygonOffsetFactor,
    polygonOffsetUnits: def.polygonOffsetUnits === undefined ? 0 : def.polygonOffsetUnits,
    mutable,
    cachePolicy: mutable ? 'clone' : 'shared',
  };
  descriptor.signature = materialSignature(descriptor);
  return descriptor;
}

/**
 * 完整 PBR 签名:同签名才允许共享材质(03 文档 10.3)。
 * 非数值字段统一走字符串,保证跨设备/跨会话稳定。
 * @param {object} descriptor
 * @returns {string}
 */
export function materialSignature(descriptor) {
  if (descriptor === null || typeof descriptor !== 'object') {
    throw new TypeError('materialSignature: 入参必须是描述符对象');
  }
  const parts = SIGNATURE_FIELDS.map((field) => {
    const v = descriptor[field];
    if (field === 'color' || field === 'emissive' || field === 'attenuationColor') {
      return `${field}=${typeof v === 'number' ? _hex(v) : String(v)}`;
    }
    if (typeof v === 'number') return `${field}=${Number.isFinite(v) ? v : 'inf'}`;
    if (typeof v === 'boolean') return `${field}=${v ? 1 : 0}`;
    return `${field}=${v === undefined ? 'undefined' : String(v)}`;
  });
  return parts.join('|');
}

/**
 * 批量生成描述符(资产装配期一次性准备,避免每台设备重复计算签名)。
 * @param {string[]} slots
 * @returns {Array<object>}
 */
export function createMaterialLibrary(slots = MATERIAL_SLOTS) {
  if (!Array.isArray(slots)) throw new TypeError('createMaterialLibrary: slots 必须是数组');
  return slots.map((slot) => createMaterialDescriptor(slot));
}

/**
 * 按设备状态改可变槽的颜色/发光(返回新描述符,不改原对象)。
 * 供状态灯、故障发光、数显屏在运行时切换,避免共享材质串扰。
 * @param {string} slot
 * @param {{emissive?:number, emissiveIntensity?:number, color?:number, opacity?:number}} patch
 * @returns {object}
 */
export function tintMaterialDescriptor(slot, patch = {}) {
  const base = createMaterialDescriptor(slot);
  if (!isMutableSlot(slot)) {
    // 不可变槽不允许改:改了就会污染所有共用该材质的设备
    const err = new Error(`tintMaterialDescriptor: 槽 ${slot} 不可变,不能就地改色`);
    err.code = 'MATERIAL_SLOT_IMMUTABLE';
    throw err;
  }
  const next = { ...base };
  if (typeof patch.emissive === 'number') next.emissive = patch.emissive;
  if (typeof patch.emissiveIntensity === 'number') next.emissiveIntensity = patch.emissiveIntensity;
  if (typeof patch.color === 'number') next.color = patch.color;
  if (typeof patch.opacity === 'number') next.opacity = Math.min(1, Math.max(0, patch.opacity));
  next.signature = materialSignature(next);
  return next;
}
