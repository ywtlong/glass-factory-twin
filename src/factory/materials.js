// 全厂统一材质库(T-021):拉丝不锈钢 / 烤漆金属 / 玻璃高光 / 橡胶 / 塑料
// 用途:M3 起各设备/厂房共用材质体系,质感基调参数集中在 config/materials-config.js。
// 设计:
//   ① 每个类别一个"工厂函数"(brushedMetal / paintedMetal / glassMaterial / rubber / plastic),
//      按需传入颜色/粗糙度等覆盖默认基调,返回**独立材质实例**(避免跨设备串扰);
//   ② 拉丝不锈钢带程序化拉丝纹理(CanvasTexture,同时作 roughnessMap 明暗条纹 +
//      bumpMap 方向性微凸起),缓存单例纹理避免重复创建;
//   ③ createMaterials() 提供"标准单例集"(默认中性色),供通用件/样板直接复用。
// 注:roughnessMap 乘性调制 base roughness(条纹 0.78~0.98 → 0.31~0.39 微差),
//    金属反光靠 envMapIntensity + IBL(T-005 环境贴图)呈现,勿用纯色平铺替代。
import * as THREE from 'three';
import { MATERIALS } from '../config/materials-config.js';

// ---------- 拉丝纹理(程序化 CanvasTexture,单例缓存) ----------
let _brushTex = null;
function makeBrushTexture() {
  if (_brushTex) return _brushTex;
  if (typeof document === 'undefined') return null; // node 冒烟测试无 DOM,返回 null(调用方忽略)
  const b = MATERIALS.brushed.brush;
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  // 基底(糙条纹):浅灰
  ctx.fillStyle = `rgb(${(b.light * 255) | 0},${(b.light * 255) | 0},${(b.light * 255) | 0})`;
  ctx.fillRect(0, 0, size, size);
  // 细密拉丝条纹(光条纹):沿 U 方向画水平细条,间距抖动模拟真实拉丝
  ctx.fillStyle = `rgb(${(b.dark * 255) | 0},${(b.dark * 255) | 0},${(b.dark * 255) | 0})`;
  const step = size / b.lines;
  let y = 0;
  for (let i = 0; i < b.lines; i++) {
    const h = Math.max(1, step * 0.55);
    const off = (Math.random() - 0.5) * step * 0.6; // 条纹错位抖动,更真实
    ctx.fillRect(0, y + off, size, h);
    y += step;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  _brushTex = tex;
  return tex;
}

// ---------- 玻璃表面法线纹理(T-056,程序化 CanvasTexture 单例缓存) ----------
// 真实玻璃表面并非完美平面:细密波纹(拉引/吹制残留) + 少量微瑕,产生柔和反射失真;
// 切线空间法线贴图 R=X / G=Y / B=Z,(128,128,255)=无扰动,本贴图仅微幅起伏
// (normalScale 由 config 控制,默认 0.03,肉眼"活"而不糊)。
let _glassNormalTex = null;
function makeGlassNormalTexture() {
  if (_glassNormalTex) return _glassNormalTex;
  if (typeof document === 'undefined') return null; // node 冒烟测试无 DOM,返回 null(调用方忽略)
  const n = MATERIALS.glass.normal;
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = (i / size) | 0;
    const u = x / size;
    const v = y / size;
    // 主波纹(沿 V 的细密横纹) + 次波纹(斜向低频、错相位,避免呆板)
    const wave =
      Math.sin(v * Math.PI * 2 * n.waves) * n.amp * 46 +
      Math.sin(u * Math.PI * 2 * n.waves * 0.6 + v * 7.0) * n.amp * 30;
    // 确定性微瑕(哈希,不闪烁):约千分之六概率的随机小凹点,模拟表面瑕疵
    const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
    const speck = h % 1000 < 6 ? (((h >>> 8) % 200) - 100) * 0.5 : 0;
    const gv = 128 + wave + speck;
    d[i * 4] = 128 + wave * 0.25; // R:X 分量(弱,主扰动在 Y 波纹方向)
    d[i * 4 + 1] = gv; // G:Y 分量(波纹主方向)
    d[i * 4 + 2] = 255; // B:Z 恒正(法线朝外)
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  _glassNormalTex = tex;
  return tex;
}

// ---------- ① 拉丝不锈钢(高金属度 + 拉丝 roughness/bump 纹理) ----------
// opts: { color, metalness, roughness, envMapIntensity, repeat(拉丝纹理重复次数) }
export function brushedMetal(opts = {}) {
  const b = MATERIALS.brushed;
  const m = new THREE.MeshStandardMaterial({
    color: opts.color ?? b.base,
    metalness: opts.metalness ?? b.metalness,
    roughness: opts.roughness ?? b.roughness,
    roughnessMap: makeBrushTexture(),
    bumpMap: makeBrushTexture(),
    bumpScale: b.bumpScale,
    envMapIntensity: opts.envMapIntensity ?? 1.2,
  });
  const r = opts.repeat ?? 1;
  m.roughnessMap.repeat.set(r, r);
  m.bumpMap.repeat.set(r, r);
  return m;
}

// ---------- ② 烤漆金属(高金属度 + 低粗糙度 + 强环境反射,工业烤漆清漆质感) ----------
// opts: { color, metalness, roughness, envMapIntensity }
export function paintedMetal(opts = {}) {
  const p = MATERIALS.painted;
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x8896a8,
    metalness: opts.metalness ?? p.metalness,
    roughness: opts.roughness ?? p.roughness,
    envMapIntensity: opts.envMapIntensity ?? 1.0,
  });
}

// ---------- ③ 玻璃高光(T-021 → T-056 升级为物理 PBR 玻璃) ----------
// MeshPhysicalMaterial + transmission 真实折射/反射(透过玻璃看到背景折射像);
// 厚度感/边缘青绿 = Beer 定律体积衰减(衰减色 attenuationColor 青绿 × 感知厚度
//   thickness,掠射角穿行距离大 → 边缘/厚处更绿,与浮法玻璃铁杂质特性一致);
// 表面微起伏 = 程序化法线贴图(normalMap);缠绕膜/PVB 等"非玻璃半透明件"调用时
//   显式传 transmission:0 回退为普通半透明(与 T-021 旧行为一致)。
// opts: { color, opacity, roughness, metalness, envMapIntensity,
//         transmission, ior, thickness, attenuationColor, attenuationDistance }

// ---------------------------------------------------------------------------
// 2026-11-09 性能收口:玻璃物理折射总开关(默认 true = 旧视觉,零回归)。
// 为什么必须放在「材质工厂」而不是只遍历既有场景:
//   仿真运行时会持续新建玻璃片(conv-GL-xxxx),建场时它们并不存在;只要场景里
//   还剩 1 个 transmission>0 的材质,three 就会为它再跑一遍全场景透射通道。
//   本开关让**此后出生的**玻璃材质直接以 transmission:0 落地,从源头断掉残留。
// 由 fx/glass-refraction.js 的 onDesiredChange 回调同步(单向:档位 → 工厂)。
// ---------------------------------------------------------------------------
let _glassRefractionEnabled = true;
// 设计值台账(WeakMap:材质被 GC 时条目自动消失,长时间仿真不泄漏)。
// 关档时出生的玻璃片 transmission=0,切回高档须靠此表精确还原各自原值,
// 不能一律写回配置默认值(调用点可显式传 0.85 等自定义值)。
const _glassDesign = new WeakMap();
export function setGlassRefractionEnabled(on) {
  _glassRefractionEnabled = !!on;
  return _glassRefractionEnabled;
}
export function isGlassRefractionEnabled() { return _glassRefractionEnabled; }
export function glassDesignTransmission(material) { return _glassDesign.get(material); }
// 纯函数:给定调用点覆盖值 → 实际 transmission(零 THREE 实例,node 可直测)
export function glassTransmissionValue(opts = {}) {
  return _glassRefractionEnabled ? (opts.transmission ?? MATERIALS.glass.transmission) : 0;
}

export function glassMaterial(opts = {}) {
  const g = MATERIALS.glass;
  const designTransmission = opts.transmission ?? g.transmission; // 不受档位影响的设计值
  const material = new THREE.MeshPhysicalMaterial({
    color: opts.color ?? 0xacd6cc,
    transparent: true,
    opacity: opts.opacity ?? g.opacity,
    metalness: opts.metalness ?? g.metalness,
    roughness: opts.roughness ?? g.roughness,
    envMapIntensity: opts.envMapIntensity ?? g.envMapIntensity,
    side: THREE.DoubleSide,
    // —— T-056 PBR 物理玻璃 ——
    transmission: glassTransmissionValue(opts), // 真实折射/反射(受性能档位总开关约束)
    ior: opts.ior ?? g.ior, // 折射率 1.5
    thickness: opts.thickness ?? g.thickness, // 感知厚度(体积衰减距离)
    attenuationColor: new THREE.Color(opts.attenuationColor ?? g.attenuationColor), // 青绿衰减色
    attenuationDistance: opts.attenuationDistance ?? g.attenuationDistance, // 衰减距离
    normalMap: makeGlassNormalTexture(), // 表面微起伏法线(贴图法线)
    normalScale: new THREE.Vector2(g.normal.scale, g.normal.scale),
  });
  _glassDesign.set(material, designTransmission);
  return material;
}

// ---------- ④ 橡胶(哑光高粗糙,轮胎/安全触边/缓冲垫) ----------
// opts: { color, roughness, envMapIntensity }
export function rubberMaterial(opts = {}) {
  const r = MATERIALS.rubber;
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x1c2126,
    metalness: 0,
    roughness: opts.roughness ?? r.roughness,
    envMapIntensity: opts.envMapIntensity ?? 0.25,
  });
}

// ---------- ⑤ 塑料(半光泽工程塑料,电控柜/灯罩等) ----------
// opts: { color, roughness, envMapIntensity }
export function plasticMaterial(opts = {}) {
  const p = MATERIALS.plastic;
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xd8dde2,
    metalness: 0,
    roughness: opts.roughness ?? p.roughness,
    envMapIntensity: opts.envMapIntensity ?? p.envMapIntensity,
  });
}

// ---------- 标准单例集(默认中性色,通用件/样板直接复用) ----------
export function createMaterials() {
  return {
    brushed: brushedMetal(), // 拉丝不锈钢(浅钢灰)
    painted: paintedMetal(), // 烤漆金属(灰蓝)
    glass: glassMaterial(), // 玻璃高光(淡蓝透明)
    rubber: rubberMaterial(), // 橡胶(黑)
    plastic: plasticMaterial(), // 塑料(浅灰)
  };
}
