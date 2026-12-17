// 统一标识牌(Sprite)工厂 —— 2026-08-31 瘦身轮 S1
// ----------------------------------------------------------------------------
// 背景:全项目 21 个 fx/factory 模块各自持有一份 makeLabel 实现(合计约 650 行),
//   逻辑雷同(画布圆角矩形 + 描边 + 中文字 → CanvasTexture → Sprite),差异仅在
//   画布尺寸 / 底色 / 描边宽 / 字号 / 缩放。属典型复制粘贴债:改一处样式要动 21 个文件。
// 方案:抽为本模块,全部差异参数化;各调用方传入原有数值,保证**视觉零变化**。
// 约定:
//  ① node 无 DOM 时返回 null(与历史实现一致,冒烟测试安全);
//  ② 不写 userData —— 归属标记(diagram/diagramTitle)仍由各模块 mark() 负责,
//     避免责任混淆;
//  ③ depthTest:false + toneMapped:false 保持:标识牌始终可读、不受色调映射压暗。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// Sprite 型标识牌(始终朝向相机,占 19/21 的既有用法)
// opts: { px, py, bg, lineWidth, fontPx, fontFamily, w, h, radius }
export function makeLabelSprite(text, color, opts = {}) {
  if (typeof document === 'undefined') return null;
  const {
    px = 256, py = 64,
    bg = 'rgba(14,23,34,0.82)',
    lineWidth = 3,
    fontPx = 30,
    fontFamily = '"Microsoft YaHei", sans-serif',
    w = 2.2, h = 0.55,
    radius = 10,
  } = opts;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + (Number.isInteger(color) ? color : 0xffffff).toString(16).padStart(6, '0');
  // 圆角矩形底
  const r = radius, x = 3, y = 3, bw = px - 6, bh = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + bw, y, x + bw, y + bh, r);
  ctx.arcTo(x + bw, y + bh, x, y + bh, r);
  ctx.arcTo(x, y + bh, x, y, r);
  ctx.arcTo(x, y, x + bw, y, r);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = hex;
  ctx.stroke();
  // 文字
  ctx.fillStyle = hex;
  ctx.font = `bold ${fontPx}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, toneMapped: false,
  }));
  sp.scale.set(w, h, 1);
  return sp;
}

// Plane 型标识牌(固定朝向平面,andon/gdas 两处既有用法)
// opts: { px, py, bg, lineWidth, fontPx, w, h, userData }
export function makeLabelPlane(text, color, opts = {}) {
  if (typeof document === 'undefined') return null;
  const {
    px = 256, py = 64,
    bg = '#0a0e14',
    lineWidth = 2,
    fontPx = 18,
    w = 1.6, h = 0.4,
    userData = null,
  } = opts;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + (Number.isInteger(color) ? color : 0xffffff).toString(16).padStart(6, '0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, px, py);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = hex;
  ctx.strokeRect(lineWidth / 2, lineWidth / 2, px - lineWidth, py - lineWidth);
  ctx.fillStyle = hex;
  ctx.font = `bold ${fontPx}px "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  if (userData) Object.assign(mesh.userData, userData);
  return mesh;
}
