// 统一贴图工厂 + 落地立牌装配(T-061 纹理细节:设备铭牌 / 警示标识)
// 说明:
//  ① 三种程序化 CanvasTexture:铭牌(深蓝灰底 + 主题橙条 + 中文主名 + 英文副行,去品牌化,
//     风格与 T-023 钢化炉铭牌一致)、警示牌(黄底黑三角 + 感叹号 + 中文警示语)、
//     黄黑斜纹警示条(45°,与 T-030 墙脚警示线同款);
//  ② 全部纹理工厂带 DOM 守卫(`typeof document === 'undefined'` 返回 null)—— node 冒烟安全
//     (T-056 教训同族:Canvas 依赖须守卫);单例缓存(同 key 全局共享,不重复建 canvas);
//  ③ 装配为"落地立牌":底座 + 立柱 + 面板(DoubleSide,自发光式 MeshBasicMaterial 保证可读),
//     立于设备端部外侧空地(不穿模、整体可移动),位置/朝向/文本全部集中 DECALS 配置段。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
// 本轮仅补溯源注释,不改几何。官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置(相邻
//   2 个安全出口最近边缘水平距离≥5m);3.7.2 每个防火分区安全出口不应少于 2 个(强制性
//   条文);3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散门最小净宽≥0.90m、
//   疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 本模块定位:**地面划线/区域标识贴花**,依据 GB 2894-2025 安全色语义(黄=警告/注意、
//   红=禁止/危险、绿=安全通行)与真实工厂 5S 通道划线惯例(通道线、区域线、黄黑警戒带)。

import * as THREE from 'three';
import { DECALS } from '../config/factory-layout.js';

// ---------- 铭牌纹理(深蓝灰底 + 主题橙条 + 中文主名 + 英文副行,单例缓存) ----------
const _npCache = new Map();
export function makeNameplateTexture(text, sub, opts = {}) {
  if (typeof document === 'undefined') return null; // DOM 守卫(node 冒烟安全)
  const key = `${text}|${sub || ''}`;
  if (_npCache.has(key)) return _npCache.get(key);
  const w = 1024;
  const h = 256; // 面板宽高比 4:1
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  // 深蓝灰底(工业去品牌化基调)
  ctx.fillStyle = '#2c3a48';
  ctx.fillRect(0, 0, w, h);
  // 主题橙条(左侧)
  ctx.fillStyle = '#e0852f';
  ctx.fillRect(0, 0, 18, h);
  // 中文主名(白色粗体)
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${sub ? 84 : 116}px "Microsoft YaHei","PingFang SC",sans-serif`;
  ctx.fillText(text, 48, sub ? h * 0.37 : h / 2 + 4);
  // 英文副行(浅灰,小号)
  if (sub) {
    ctx.fillStyle = '#9fb2c4';
    ctx.font = '42px "Arial",sans-serif';
    ctx.fillText(sub, 50, h * 0.74);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _npCache.set(key, tex);
  return tex;
}

// ---------- 警示牌纹理(黄底黑三角 + 白色感叹号 + 中文警示语,单例缓存) ----------
const _warnCache = new Map();
export function makeWarningTexture(text) {
  if (typeof document === 'undefined') return null; // DOM 守卫
  const key = text;
  if (_warnCache.has(key)) return _warnCache.get(key);
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  // 警示黄底
  ctx.fillStyle = '#f2c53d';
  ctx.fillRect(0, 0, s, s);
  // 黑色内边框
  ctx.strokeStyle = '#1c1f24';
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, s - 32, s - 32);
  // 黑三角警告符号
  ctx.fillStyle = '#1c1f24';
  ctx.beginPath();
  ctx.moveTo(s / 2, 92);
  ctx.lineTo(s / 2 + 122, 300);
  ctx.lineTo(s / 2 - 122, 300);
  ctx.closePath();
  ctx.fill();
  // 白色感叹号(竖 + 圆点)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(s / 2 - 22, 150, 44, 96);
  ctx.beginPath();
  ctx.arc(s / 2, 294, 25, 0, Math.PI * 2);
  ctx.fill();
  // 中文警示语(底部,超长自动缩小字号)
  ctx.fillStyle = '#1c1f24';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px "Microsoft YaHei","PingFang SC",sans-serif';
  const m = ctx.measureText(text).width;
  if (m > s - 40) {
    ctx.font = `bold ${Math.floor((46 * (s - 40)) / m)}px "Microsoft YaHei","PingFang SC",sans-serif`;
  }
  ctx.fillText(text, s / 2, 404);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _warnCache.set(key, tex);
  return tex;
}

// ---------- 黄黑斜纹警示条纹理(45°,单例缓存,RepeatWrapping) ----------
let _hazardTex = null;
export function makeHazardStripeTexture() {
  if (typeof document === 'undefined') return null; // DOM 守卫
  if (_hazardTex) return _hazardTex;
  const w = 256;
  const h = 64;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e8b31a'; // 警示黄底
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#222a33'; // 黑斜条(45°)
  const n = 8;
  const step = w / n;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, h);
    ctx.lineTo(i * step + step * 0.55, h);
    ctx.lineTo(i * step + step * 0.55, 0);
    ctx.lineTo(i * step, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  _hazardTex = tex;
  return tex;
}

// ---------- 落地立牌(底座 + 立柱 + 面板;铭牌 / 警示牌两种) ----------
function createStand(def, kind) {
  const g = new THREE.Group();
  const isWarn = kind === 'warning';
  g.name = isWarn ? `警示牌-${def.text}` : `铭牌立牌-${def.text}`;
  const postH = isWarn ? 0.85 : 1.12; // 立柱高(面板中心 ≈ postH + h/2 + 0.04,视线高度)
  const panelY = postH + def.h / 2 + 0.04;
  // 底座(扁方台)
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.06, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x33414f, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.6 })
  );
  base.position.y = 0.03;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  // 立柱(烤漆金属)
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, postH, 10),
    new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.7 })
  );
  post.position.y = 0.06 + postH / 2;
  post.castShadow = true;
  g.add(post);
  // 面板(自发光式可读;DoubleSide 背面亦可见)
  const tex = isWarn ? makeWarningTexture(def.text) : makeNameplateTexture(def.text, def.sub);
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(def.w, def.h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })
  );
  panel.position.y = panelY;
  g.add(panel);
  // 定位与朝向
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.ry;
  return g;
}

// ---------- 地面警示条(黄黑斜纹贴地,提示检修/危险区) ----------
function createStripe(def) {
  const g = new THREE.Group();
  g.name = `地面警示条(${def.x},${def.z})`;
  const tex = makeHazardStripeTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: tex.clone(), // 独立 texture(共享画布 image,repeat 各自独立)
    roughness: 0.6,
    metalness: 0.1,
    envMapIntensity: 0.5,
  });
  // 沿条长方向重复,纹理周期 ≈0.55m
  mat.map.repeat.set(Math.max(1, Math.round(def.len / 0.55)), 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(def.len, def.w), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.005, 0);
  m.receiveShadow = true;
  g.add(m);
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.ry || 0;
  return g;
}

// ---------- 入口:构建设备铭牌与警示标识层 ----------
export function createDecals(scene) {
  const group = new THREE.Group();
  group.name = '设备铭牌与警示标识(T-061)';
  const nameplates = [];
  const warnings = [];
  const stripes = [];
  for (const d of DECALS.nameplates) {
    group.add(createStand(d, 'nameplate'));
    nameplates.push({ text: d.text, x: d.x, z: d.z, ry: d.ry });
  }
  for (const d of DECALS.warnings) {
    group.add(createStand(d, 'warning'));
    warnings.push({ text: d.text, x: d.x, z: d.z, ry: d.ry });
  }
  for (const d of DECALS.stripes) {
    group.add(createStripe(d));
    stripes.push({ x: d.x, z: d.z, len: d.len, w: d.w, ry: d.ry || 0 });
  }
  scene.add(group);
  return {
    group,
    nameplates,
    warnings,
    stripes,
    snapshot() {
      return {
        nameplates: nameplates.map((n) => ({ ...n })),
        warnings: warnings.map((w) => ({ ...w })),
        stripes: stripes.map((s) => ({ ...s })),
      };
    },
  };
}
