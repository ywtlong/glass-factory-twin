// 地坪镜面抛光区(T-061 纹理细节:地坪反射;B-102 运行时开关)
// 说明:
//  ① 采用 three/addons/objects/Reflector.js(Mesh 子类):onBeforeRender 钩子用镜像相机
//     把场景渲染到内部 WebGLRenderTarget(512×512 + MSAA 4),再以 textureMatrix 贴回平面,
//     实现"抛光环氧展示区"的真实倒影(钢化炉/风栅/天窗映于地坪);
//  ② 与 T-058 后处理管线兼容:Reflector 内部会保存/恢复 renderer 当前 RT(composer 的
//     HalfFloat RT 不受影响),反射 RT 是"干净"场景图(无 bloom/ao,视觉更真实);
//  ③ 四周加警示黄框(抛光区安全防护提示),边框会被反射(镜面边缘真实);
//  ④ 性能:每次反射 ≈ 一次小分辨率(512²)全场景渲染 —— 集成显卡的帧率杀手,故
//     FLOOR.reflect.enabled=false(T-102 默认关闭)时**不构建任何对象**(scene 无冗余、
//     零 VRAM、零每帧开销),完全退化为普通地坪;
//  ⑤ B-102 运行时开关:懒构建 + 显隐切换 —— 首次 setEnabled(true) 才真正 new Reflector
//     (创建一次),之后开关只切 group.visible。Three.js 对 visible=false 的对象直接跳过
//     遍历,故 onBeforeRender 不触发 → 关闭态每帧开销回到零,无需反复分配/释放 RT。
//     dispose() 用于彻底释放(反射 RT + 材质 + 几何),销毁后可再次构建。
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { FLOOR } from '../config/factory-layout.js';

// —— 配置默认值(运行时开关相关;缺项兜底,不改动既有几何参数口径)——
export const REFLECT_DEFAULTS = {
  enabled: false, // 开场是否启用(默认关,性能优先)
  runtimeToggle: true, // 是否允许运行时开关(演示机可一键开倒影)
  hotkey: 'J', // 运行时开关快捷键(镜面的"镜"J;不与既有键位冲突)
  w: 10, d: 6.5, x: 0, z: 0, y: 0.006,
  color: 0x93a3b2,
  textureWidth: 512, textureHeight: 512,
  clipBias: 0.003, multisample: 4,
  border: { w: 0.14, color: 0xc8a03c },
};

// 配置归一化(纯函数,node 可测):补齐缺项 + 收敛非法值,不修改入参
export function normalizeReflectCfg(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const num = (v, dft, min = 0) => (Number.isFinite(v) && v > min ? v : dft);
  const b = s.border && typeof s.border === 'object' ? s.border : {};
  return {
    enabled: s.enabled === true, // 只认显式 true(字符串/1 等不算开)
    runtimeToggle: s.runtimeToggle !== false, // 未显式关 → 允许运行时开关
    hotkey: typeof s.hotkey === 'string' && s.hotkey.length === 1
      ? s.hotkey.toUpperCase() : REFLECT_DEFAULTS.hotkey,
    w: num(s.w, REFLECT_DEFAULTS.w), d: num(s.d, REFLECT_DEFAULTS.d),
    x: Number.isFinite(s.x) ? s.x : REFLECT_DEFAULTS.x,
    z: Number.isFinite(s.z) ? s.z : REFLECT_DEFAULTS.z,
    y: Number.isFinite(s.y) ? s.y : REFLECT_DEFAULTS.y,
    color: Number.isFinite(s.color) ? s.color : REFLECT_DEFAULTS.color,
    // RT 分辨率取整并夹到 [64,2048](防手滑填 0 / 填 8192 拖死集显)
    textureWidth: clampRT(s.textureWidth, REFLECT_DEFAULTS.textureWidth),
    textureHeight: clampRT(s.textureHeight, REFLECT_DEFAULTS.textureHeight),
    clipBias: Number.isFinite(s.clipBias) ? s.clipBias : REFLECT_DEFAULTS.clipBias,
    multisample: Number.isFinite(s.multisample) && s.multisample >= 0
      ? Math.min(8, Math.round(s.multisample)) : REFLECT_DEFAULTS.multisample,
    border: {
      w: num(b.w, REFLECT_DEFAULTS.border.w),
      color: Number.isFinite(b.color) ? b.color : REFLECT_DEFAULTS.border.color,
    },
  };
}
function clampRT(v, dft) {
  if (!Number.isFinite(v) || v <= 0) return dft;
  return Math.max(64, Math.min(2048, Math.round(v)));
}

// —— 开关状态机(纯函数,node 可测)——
// 语义:懒构建 + 显隐切换。首次开启 action='build'(真正 new Reflector,分配反射 RT);
//      之后开启 action='show'、关闭 action='hide'(仅切 visible,不动 RT);同态 'noop'。
// 约定:disposed=true 后再次开启会重新 build(built 复位),即"销毁后可重建"。
export function nextReflectState(state, on) {
  const cur = state && typeof state === 'object' ? state : {};
  const next = {
    enabled: cur.enabled === true,
    built: cur.built === true,
    disposed: cur.disposed === true,
    toggles: Number.isFinite(cur.toggles) ? cur.toggles : 0,
    builds: Number.isFinite(cur.builds) ? cur.builds : 0,
    action: 'noop',
  };
  const want = on === true;
  if (want === next.enabled) return next; // 同态幂等:不计数、不动作
  next.enabled = want;
  next.toggles += 1;
  if (want) {
    next.action = next.built ? 'show' : 'build';
    if (!next.built) { next.built = true; next.builds += 1; }
    next.disposed = false;
  } else {
    next.action = 'hide'; // 关闭不销毁(避免反复分配 RT 造成卡顿)
  }
  return next;
}

// 销毁语义(纯函数,node 可测):释放反射 RT 后 built 复位,可重新构建
export function disposedReflectState(state) {
  const cur = state && typeof state === 'object' ? state : {};
  return {
    enabled: false,
    built: false,
    disposed: true,
    toggles: Number.isFinite(cur.toggles) ? cur.toggles : 0,
    builds: Number.isFinite(cur.builds) ? cur.builds : 0,
    action: 'dispose',
  };
}

export function createFloorReflect(scene, cfg = FLOOR) {
  const raw = cfg && cfg.reflect;
  if (!raw) return null; // 无 reflect 配置段 → 整体退化(普通地坪)
  const r = normalizeReflectCfg(raw);

  let built = null; // { group, reflector, borderMat, borderGeos }
  let st = {
    enabled: false, built: false, disposed: false, toggles: 0, builds: 0, action: 'noop',
  };

  // 真正构建镜面(仅首次开启时调用):Reflector 平面 + 四周警示黄框
  function build() {
    const group = new THREE.Group();
    group.name = '镜面抛光区(T-061)';

    // 镜面平面(Reflector):平铺地面,微抬防 z-fighting
    const reflector = new Reflector(new THREE.PlaneGeometry(r.w, r.d), {
      color: r.color,
      textureWidth: r.textureWidth,
      textureHeight: r.textureHeight,
      clipBias: r.clipBias,
      multisample: r.multisample,
    });
    reflector.name = '镜面抛光地面';
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(r.x, r.y, r.z);
    group.add(reflector);

    // 四周警示黄框(细长条,顶面略高于反射面 0.002 防 z-fighting;绕反射区中心布置)
    const borderMat = new THREE.MeshStandardMaterial({
      color: r.border.color,
      roughness: 0.5,
      metalness: 0.2,
      envMapIntensity: 0.5,
    });
    const borderGeos = [];
    const bw = r.border.w;
    const hx = r.w / 2;
    const hz = r.d / 2;
    const mk = (len, wid, dx, dz) => {
      const geo = new THREE.BoxGeometry(len, 0.012, wid);
      borderGeos.push(geo);
      const m = new THREE.Mesh(geo, borderMat);
      m.position.set(r.x + dx, r.y + 0.002, r.z + dz); // 跟随反射区中心(而非世界原点)
      m.receiveShadow = true;
      group.add(m);
    };
    mk(r.w + 2 * bw, bw, 0, -hz - bw / 2); // 北边
    mk(r.w + 2 * bw, bw, 0, hz + bw / 2); // 南边
    mk(bw, r.d, -hx - bw / 2, 0); // 西边
    mk(bw, r.d, hx + bw / 2, 0); // 东边

    scene.add(group);
    built = { group, reflector, borderMat, borderGeos };
  }

  // 运行时开关:返回新的 enabled 状态(true=倒影开)
  function setEnabled(on) {
    const want = on === true;
    if (!r.runtimeToggle && st.built) return st.enabled; // 配置禁用运行时开关 → 锁定当前态
    const next = nextReflectState(st, want);
    if (next.action === 'build') build();
    if (built) built.group.visible = next.enabled;
    st = next;
    return st.enabled;
  }
  const toggle = () => setEnabled(!st.enabled);

  // 彻底释放:反射 RT(HalfFloat 512² + MSAA,最大头)+ 材质 + 几何 + 移出场景
  function dispose() {
    if (built) {
      scene.remove(built.group);
      built.reflector.dispose(); // 内部:renderTarget.dispose() + material.dispose()
      built.reflector.geometry.dispose();
      built.borderMat.dispose();
      built.borderGeos.forEach((g) => g.dispose());
      built = null;
    }
    st = disposedReflectState(st);
    return st.enabled; // false
  }

  function snapshot() {
    return {
      enabled: st.enabled,
      built: st.built,
      disposed: st.disposed,
      toggles: st.toggles,
      builds: st.builds,
      runtimeToggle: r.runtimeToggle,
      hotkey: r.hotkey,
      visible: built ? built.group.visible : false,
      x: r.x,
      z: r.z,
      w: r.w,
      d: r.d,
      isReflector: built ? built.reflector.isReflector === true : false,
      rtWidth: r.textureWidth,
      rtHeight: r.textureHeight,
      borderColor: `#${r.border.color.toString(16).padStart(6, '0')}`,
      childCount: built ? built.group.children.length : 0,
    };
  }

  if (r.enabled) setEnabled(true); // 配置开场即开 → 立即构建(与 T-061 原行为一致)

  return {
    get group() { return built ? built.group : null; },
    get reflector() { return built ? built.reflector : null; },
    get enabled() { return st.enabled; },
    get state() { return { ...st }; },
    cfg: r,
    setEnabled,
    toggle,
    dispose,
    snapshot,
  };
}
