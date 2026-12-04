// 设备故障可视化(I-05):异常引擎触发故障 → 设备 mesh 红色脉冲 glow
// 设计:为关键设备创建"故障包裹"emissive 层,故障激活时红色脉冲,恢复后指数衰减归零。
// 零 THREE 配置依赖,主循环每帧驱动。node 可测(纯逻辑 fault 表 + decay)。
//
// DT-203:注入的 root 不再限定"必须是 THREE.Group" —— main.js 现在既有原生 Equipment
// 实例、也有 wrapEq 包装对象、也有直接 Group。这里统一用 semantic-root.resolveRootObject
// 做兼容解析(Equipment → 其 root/devRoot;Object3D → 自身),解析不出可 traverse 的
// Object3D 时一律返回 null 而不是抛错(设备资产 404/尚未挂场景不得打断主循环)。
import * as THREE from 'three';
import { resolveRootObject } from '../core/semantic-root.js';

// 关键故障设备白名单(对应 anomaly-engine 的 device 字段 + 面板常用设备)
const FAULT_DEVICES = ['edging', 'furnace', 'iglight', 'vacpress', 'autoclave', 'cutting', 'asrs'];

// 设备 3D 根映射(由 main.js 接线注入):devKey → THREE.Group | Equipment | 包装对象
let _roots = {};

// fault 状态表:key = `${devKey}-${eventId}`
//   { mat, color, intensity, active, decay, at }
let _faults = new Map();

// 归零色常量：故障恢复与 reset 共用，避免每次 new Color。
const BLACK = new THREE.Color(0x000000);

/**
 * 注入设备 3D 根组(由 main.js 在设备创建后调用一次)
 * @param {Object} rootsMap - { [devKey]: THREE.Group | Equipment | 包装对象 }
 */
export function injectRoots(rootsMap) {
  if (rootsMap && typeof rootsMap === 'object') {
    _roots = { ..._roots, ...rootsMap };
  }
}

/**
 * 取出设备根对象(DT-203 兼容解析):Equipment 实例 / 包装对象 / Object3D 均可。
 * 解析不到可 traverse 的对象时返回 null,调用方据此静默跳过。
 * @param {string} devKey
 * @returns {Object|null}
 */
function rootOf(devKey) {
  const root = resolveRootObject(_roots[devKey]);
  if (!root || typeof root.traverse !== 'function') return null;
  return root;
}

/**
 * 触发设备故障 → 创建/激活 emissive 红色脉冲包裹
 * @param {string} devKey   - 设备键(如 'furnace')
 * @param {string} eventId  - 事件唯一标识(防重)
 * @param {number} duration - 故障持续时间(秒),默认 8s
 */
export function setFault(devKey, eventId, duration = 8) {
  if (!devKey || !eventId) return null;
  const key = `${devKey}::${eventId}`;
  if (_faults.has(key)) return null; // 已激活
  const root = rootOf(devKey);
  if (!root) return null;
  // 为 root 下所有 MeshStandardMaterial 收集(直接覆盖 emissive,故障恢复时 reset 归零)
  // DT-203:按材质实例去重 —— 同一材质常被多个零件共享,重复入表会让 update 反复写同一
  // 材质(浪费)且 reset/衰减计数口径失真;去重后 mats 长度 = 真正受影响的材质数。
  const mats = [];
  const seenMats = new Set();
  root.traverse((child) => {
    const mat = child && child.isMesh ? child.material : null;
    if (mat && mat.emissiveIntensity !== undefined && !seenMats.has(mat)) {
      seenMats.add(mat);
      mats.push(mat);
    }
  });
  if (!mats.length) return null;
  const fault = {
    mats,
    color: new THREE.Color(0xff3020), // 故障红
    intensity: 0.6,       // 初始即目标强度(故障立即可见)
    target: 0.6,        // 目标强度(故障激活)
    active: true,
    decay: 0,           // 恢复时衰减系数
    at: Date.now(),
    duration,
  };
  _faults.set(key, fault);
  return fault;
}

/**
 * 清除设备故障 → 触发指数衰减归零
 * @param {string} devKey
 * @param {string} eventId
 */
export function clearFault(devKey, eventId) {
  if (!devKey || !eventId) return;
  const key = `${devKey}::${eventId}`;
  const fault = _faults.get(key);
  if (!fault) return;
  fault.active = false;
  fault.target = 0;
  fault.decay = 3.0; // 3s 衰减归零
}

/**
 * 主循环每帧调用:驱动脉冲 + 衰减
 * @param {number} t       - 仿真时间(秒)
 * @param {number} delta   - 帧间隔(秒)
 */
export function update(t, delta = 0.016) {
  if (!_faults.size) return;
  const now = Date.now();
  for (const [key, f] of _faults) {
    if (f.active) {
      // 故障中:红色脉冲 sin(t*4)*0.3 + 基准 0.6
      f.intensity = 0.6 + 0.35 * Math.sin(t * 4.0 + hashKey(key) * 6.28);
    } else {
      // 恢复中:指数衰减
      f.intensity = Math.max(0, f.intensity - f.decay * delta);
      if (f.intensity < 0.01) {
        // 归零收尾:必须把最后一帧的 emissive 也写回 0,否则材质会停在
        // 最后一次 update 的红色微光上(故障已从表里删除,reset 也扫不到)。
        for (const mat of f.mats) {
          if (mat.emissive && mat.emissive.copy) mat.emissive.copy(BLACK);
          mat.emissiveIntensity = 0;
        }
        f.intensity = 0;
        _faults.delete(key);
        continue;
      }
    }
    // 应用到材质(直接改 emissive,不新建材质以省内存)
    for (const mat of f.mats) {
      mat.emissive.copy(f.color);
      mat.emissiveIntensity = f.intensity;
    }
  }
}

/**
 * 全局重置(随时钟 reset):清除所有故障,回退材质
 */
export function reset() {
  for (const [, f] of _faults) {
    for (const mat of f.mats) {
      if (mat.emissive && mat.emissive.copy) mat.emissive.copy(BLACK);
      mat.emissiveIntensity = 0;
    }
  }
  _faults.clear();
}

/**
 * 当前活跃故障快照(供测试和调试)
 */
export function snapshot() {
  const list = [];
  for (const [key, f] of _faults) {
    const [devKey, eventId] = key.split('::');
    list.push({ devKey, eventId, active: f.active, intensity: +f.intensity.toFixed(3) });
  }
  return { count: list.length, faults: list };
}

// 哈希辅助(纯函数,用于脉冲相位)
function hashKey(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) / 0x7fffffff;
}

// 导出公共设备列表(供 main.js 注册 roots)
export const FAULT_DEVICE_KEYS = FAULT_DEVICES;
