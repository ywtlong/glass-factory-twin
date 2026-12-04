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
// 2026-11-13 ⑥-1:规格默认值迁入 `src/config/label-governance.js` 单一事实源
//   (逐位迁移、零视觉变化);Sprite 型标识牌创建时集中登记台账,供纯净演示帧(U)
//   「一键全隐」与后续 §3.4 数量上限 / LOD 治理消费。
// 2026-11-13 ⑥-2:接入 §3.4 剩余三维 —— 统一窄条(画布高 ≤24px)、视距 LOD 缩放、
//   同时可见数量上限 ≤6;并补齐 M2 P2-10(全隐期间新建即隐藏、销毁移出台账)。
//   治理决策全部由事实源纯函数承担,本模块只做「世界坐标 → 决策 → Sprite 属性」桥接。
// 覆盖面口径(M2 收口统一):一键全隐仅 makeLabelSprite 产物。不纳入显隐台账的其它
//   语义层共 5 类 —— Plane 型 ANDON/GDAS LED 屏、src/factory/layout.js 厂区中文铭牌、
//   src/fx/glass-id-label.js 玻璃 ID 标签、src/fx/device-status-badge.js 状态徽章、
//   src/fx/ambient-tag.js 氛围标签;按「不同语义层不硬对照」纪律不归一、不误伤屏显。
// 2026-11-14 ⑥-3:接入 §3.4 最后一维「高级灰底 + 异常色描边」。绘制规格由事实源
//   labelToneSpec() 决定;tone 由 opts.tone / opts.state 经 labelToneOf() 归一,默认
//   normal 中性灰。Plane 型 LED 屏仍属另一语义层、不纳入样式治理面。
// ----------------------------------------------------------------------------
import * as THREE from 'three';
import {
  LABEL_GOVERNANCE,
  LABEL_TONE_GOVERNANCE,
  normalizeLabelStyle,
  narrowLabelStyle,
  labelToneOf,
  labelToneSpec,
  applyLabelVisibility,
  labelVisibilitySnapshot,
  selectLabelSlots,
  pureFrameLabelSpec,
} from '../config/label-governance.js';

// ---------- Sprite 型标识牌集中台账(⑥-1 治理面) ----------
// 只登记 makeLabelSprite 产物,「一键全隐」覆盖面亦仅 makeLabelSprite 产物;Plane 屏显、
// src/factory/layout.js 中文铭牌、玻璃 ID 标签、状态徽章、氛围标签属各自语义层,
// 按「不同语义层不硬对照」纪律不纳入。台账为运行时引用,零新增静态几何。
const labelSpriteRegistry = [];
const labelVisibilityCache = new Map();
let labelSpritesHidden = false;
let labelGovernanceApplied = false;
let labelGovVec = null;

// 每个 Sprite 携带的非枚举治理元数据(不写 userData,避免与各模块 mark() 归属标记混淆):
// 基准世界缩放、重要性、治理造成的隐藏及其原显隐态(恢复时逐位还原、尊重外部隐藏)。
function attachLabelGov(sp, style, priority, tone) {
  Object.defineProperty(sp, '__labelGov', {
    value: {
      baseScaleX: style.w,
      baseScaleY: style.h,
      priority,
      tone,
      govHidden: false,
      govPrev: true,
    },
    writable: true, configurable: true, enumerable: false,
  });
  return sp;
}

function registerLabelSprite(sp) {
  if (!sp) return sp;
  labelSpriteRegistry.push(sp);
  // M2 P2-10:纯净演示帧全隐期间新建的台账内牌立即隐藏,不出现「新牌漏全隐」。
  if (labelSpritesHidden) sp.visible = false;
  return sp;
}

// M2 P2-10:销毁时移出台账并清缓存,避免治理遍历已释放引用。
export function unregisterLabelSprite(sp) {
  const i = labelSpriteRegistry.indexOf(sp);
  if (i < 0) return false;
  labelSpriteRegistry.splice(i, 1);
  labelVisibilityCache.delete(sp);
  return true;
}

// 一键全隐 / 恢复:由 main.js 的 screenmark onToggle 真实消费(U 键 / ?clean=1),
// 恢复按缓存逐位还原(原本隐藏的牌子仍隐藏),不误写未登记的牌子。
// ⑥-2:开关由事实源 pureFrameLabelSpec().enabled 决定,消除 ⑥-1 的悬空登记值。
export function setLabelSpritesHidden(hidden) {
  if (!pureFrameLabelSpec().enabled) return 0;
  labelSpritesHidden = !!hidden;
  return applyLabelVisibility(labelSpriteRegistry, labelSpritesHidden, labelVisibilityCache);
}

// 调试 / 探针快照(自动化验证「真会触发」):总数 / 可见数 / 显隐态。
export function labelSpriteSnapshot() {
  return labelVisibilitySnapshot(labelSpriteRegistry, labelSpritesHidden);
}

// ⑥-2 治理摘要:探针核对「同时可见 ≤6」「LOD 已生效」。
export function labelGovernanceStats() {
  const s = labelSpriteSnapshot();
  return {
    count: s.count,
    visible: s.visible,
    hidden: s.hidden,
    maxVisible: LABEL_GOVERNANCE.maxVisible,
    applied: labelGovernanceApplied,
    capped: s.visible <= LABEL_GOVERNANCE.maxVisible,
  };
}

// 仅供守卫白盒取证:返回台账只读引用(不导出可变入口,避免外部绕过治理)。
export function labelSpriteRegistrySize() {
  return labelSpriteRegistry.length;
}

// ---------- ⑥-2 运行时治理(由 main.js 0.25s 节流驱动,非每帧) ----------
// 世界坐标经 getWorldPosition 取回(先刷父链),保证挂在带变换 group 下的牌子视距正确;
// 纯函数层零 THREE / 零 DOM,只接收 { key, dist, priority } 与相机坐标。
function worldPositionOf(sp) {
  if (!labelGovVec) labelGovVec = new THREE.Vector3();
  if (sp && typeof sp.getWorldPosition === 'function') {
    sp.updateWorldMatrix(true, false);
    sp.getWorldPosition(labelGovVec);
    return labelGovVec;
  }
  return sp && sp.position ? sp.position : { x: 0, y: 0, z: 0 };
}

export function updateLabelGovernance(cameraPos) {
  // 纯净演示帧全隐优先:不覆盖 setLabelSpritesHidden 的缓存语义,退出后由下一拍重新排布。
  if (labelSpritesHidden) return labelGovernanceStats();
  const cam = cameraPos && typeof cameraPos === 'object' ? cameraPos : { x: 0, y: 0, z: 0 };
  const items = [];
  for (let i = 0; i < labelSpriteRegistry.length; i += 1) {
    const sp = labelSpriteRegistry[i];
    const p = worldPositionOf(sp);
    const dx = (p.x || 0) - (cam.x || 0);
    const dy = (p.y || 0) - (cam.y || 0);
    const dz = (p.z || 0) - (cam.z || 0);
    const meta = sp.__labelGov;
    items.push({
      key: i,
      dist: Math.sqrt(dx * dx + dy * dy + dz * dz),
      priority: meta ? meta.priority : 0,
    });
  }
  const plan = new Map(selectLabelSlots(items).map((d) => [d.key, d]));
  for (let i = 0; i < labelSpriteRegistry.length; i += 1) {
    const sp = labelSpriteRegistry[i];
    const d = plan.get(i);
    const meta = sp.__labelGov;
    if (!d || !meta) continue;
    if (!d.visible) {
      if (!meta.govHidden) {
        meta.govPrev = sp.visible; // 缓存原显隐态,恢复时不误显外部隐藏的牌子
        sp.visible = false;
        meta.govHidden = true;
      }
    } else if (meta.govHidden) {
      sp.visible = meta.govPrev !== false;
      meta.govHidden = false;
    }
    // 视距 LOD:近距 1.0,远距收敛到 lodMinScale(点标注),xy 同比例缩保证不变形。
    sp.scale.set(meta.baseScaleX * d.scale, meta.baseScaleY * d.scale, 1);
  }
  labelGovernanceApplied = true;
  return labelGovernanceStats();
}

// Sprite 型标识牌(始终朝向相机,占 19/21 的既有用法)
// opts: { px, py, bg, lineWidth, fontPx, fontFamily, w, h, radius, priority, tone, state }
// ⑥-3:底色 / 描边 / 文字色统一由事实源 labelToneSpec() 决定;传入的 color 仅在
//   治理关闭态下逐位复现改造前渲染指令(守卫 ⑤ 段取证),启用态不再把彩色当文字色。
export function makeLabelSprite(text, color, opts = {}) {
  if (typeof document === 'undefined') return null;
  const style = narrowLabelStyle('sprite', normalizeLabelStyle('sprite', opts));
  const {
    px, py, fontPx, fontFamily, w, h, radius,
  } = style;
  const tone = labelToneOf(opts && (opts.tone ?? opts.state));
  const palette = labelToneSpec(tone, color, style, LABEL_TONE_GOVERNANCE);
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  // 圆角矩形底
  const r = radius, x = 3, y = 3, bw = px - 6, bh = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + bw, y, x + bw, y + bh, r);
  ctx.arcTo(x + bw, y + bh, x, y + bh, r);
  ctx.arcTo(x, y + bh, x, y, r);
  ctx.arcTo(x, y, x + bw, y, r);
  ctx.closePath();
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.lineWidth = palette.lineWidth;
  ctx.strokeStyle = palette.stroke;
  ctx.stroke();
  // 文字(高对比浅字,深灰底上远距可读)
  ctx.fillStyle = palette.text;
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
  const priority = opts && Number.isFinite(opts.priority) ? opts.priority : 0;
  attachLabelGov(sp, style, priority, tone);
  return registerLabelSprite(sp);
}

// ⑥-3 样式治理摘要(纯读取台账元数据,供 __LABELGOV__ 调试钩子与真机探针取证)。
// 统计各 tone 的台账内牌数,证明异常色描边不是「悬空登记值」而是真实消费的绘制分支。
export function labelToneStats() {
  const out = {
    total: labelSpriteRegistry.length,
    normal: 0, info: 0, warn: 0, alarm: 0,
    enabled: LABEL_TONE_GOVERNANCE.toneEnabled === true,
  };
  for (const sp of labelSpriteRegistry) {
    const t = sp && sp.__labelGov ? sp.__labelGov.tone : null;
    if (t && Object.prototype.hasOwnProperty.call(out, t)) out[t] += 1;
  }
  return out;
}

// Plane 型标识牌(固定朝向平面,andon/gdas 两处既有用法)
// ⑥-2 窄条治理只作用于 Sprite 台账面;Plane LED 屏属另一语义层,按边界不硬归一。
// opts: { px, py, bg, lineWidth, fontPx, w, h, userData }
export function makeLabelPlane(text, color, opts = {}) {
  if (typeof document === 'undefined') return null;
  const {
    px, py, bg, lineWidth, fontPx, w, h,
  } = normalizeLabelStyle('plane', opts);
  const userData = opts && typeof opts === 'object' && opts.userData !== undefined ? opts.userData : null;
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
