// 玻璃连续流转 3D ID 标签(T-147,M9-② 设备真实性第 10 项 / 数字孪生价值第 1 项)
// 说明:数字孪生最直观的卖点 = "每片玻璃可追溯",但场景中只有 conveyor 玻璃 mesh /
//   IGU/LAM 线体玻璃 mesh 自身,无 ID 标识 —— 观众看到一片玻璃"在动"但不知"是哪一片"。
//   T-135 暴露了 __POSE__ 真实数据接入接口(每片玻璃 ID + 状态 + 连续世界坐标),
//   T-053 已有"片级追踪"面板,但 3D 场景里玻璃本体的 ID 标签此前为零可视化。
//   本模块:在每片 in-flight 玻璃 mesh 上方挂一个 3D Sprite 标签,显示
//   "GL-XXXX" 玻璃 ID(主)+ 短状态名(副,2 字缩写如"钢"/"中"/"夹")。
// 设计:
//  ① 纯逻辑 + 极小三 API:
//     · makeIdLabelTexture(text, sub?, opts?) → CanvasTexture(标签纹理)
//     · createIdLabel(text, sub?, opts?) → THREE.Sprite(挂场景,默认隐藏)
//     · refreshIdLabel(sprite, text, sub?, opts?) → 更新纹理(零重建 mesh)
//  ② DOM 缺失返回 null 兜底(node 冒烟安全);
//  ③ 颜色/字号/缩放/副行/像素比 = 配置 + 工厂参数双源;
//  ④ 标签随玻璃位置移动由 main.js 主循环驱动(每帧读 __POSE__.all() 同步位置),
//    标签自身不含位置逻辑(单职责,易测)。
import * as THREE from 'three';

// ---------- 标签纯数据归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeIdLabelOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    // 主行(ID,如 "GL-0001")字号:正有限整数,缺省 56
    mainPx: Number.isFinite(o.mainPx) && o.mainPx > 0 ? Math.floor(o.mainPx) : 56,
    // 副行(状态缩写,如 "钢/中/夹/磨/清/待/成")字号:正有限整数,缺省 28
    subPx: Number.isFinite(o.subPx) && o.subPx > 0 ? Math.floor(o.subPx) : 28,
    // 主行颜色:0..0xFFFFFF 整数,缺省 0x9fdcff(青白,在玻璃上方对比清晰)
    mainColor: Number.isInteger(o.mainColor) && o.mainColor >= 0 && o.mainColor <= 0xffffff
      ? o.mainColor : 0x9fdcff,
    // 副行颜色:0..0xFFFFFF 整数,缺省 0xa9b4c0(浅灰蓝)
    subColor: Number.isInteger(o.subColor) && o.subColor >= 0 && o.subColor <= 0xffffff
      ? o.subColor : 0xa9b4c0,
    // 底色:0..0xFFFFFF 整数,缺省 0x0e1722(深底与 SCADA 主题统一)
    bgColor: Number.isInteger(o.bgColor) && o.bgColor >= 0 && o.bgColor <= 0xffffff
      ? o.bgColor : 0x0e1722,
    // 底色透明度 0..1,缺省 0.78
    bgAlpha: Number.isFinite(o.bgAlpha) ? Math.max(0, Math.min(1, o.bgAlpha)) : 0.78,
    // 标签宽×高(米,世界尺寸),缺省 0.7×0.26(Sprite scale 等比放缩)
    width: Number.isFinite(o.width) && o.width > 0 ? o.width : 0.7,
    height: Number.isFinite(o.height) && o.height > 0 ? o.height : 0.26,
  };
}

// 状态键 → 2 字缩写(供副行显示)
// 与 src/simulation/glass-sim.js states 字段一致:
//   PENDING_CUT 待切割 / CUTTING 切割 / EDGING 磨边 / WASHING 清洗 /
//   TEMPERING 钢化 / INSULATING 中空 / LAMINATING 夹胶 / FINISHED 成品
const STATE_ABBR = {
  PENDING_CUT: '待',
  CUTTING: '切',
  EDGING: '磨',
  WASHING: '清',
  TEMPERING: '钢',
  INSULATING: '中',
  LAMINATING: '夹',
  FINISHED: '成',
};

// 状态键 → 副行缩写(纯函数,node 可测;非法返回 '?')
// A3 第 2 轮:第二参 scrapped —— 报废片标签副行显示"废"(ID 标签仍随报废片
//   移到报废区,副行若还写工序缩写"钢/中"会与"已报废"的追踪事实矛盾)。
export function stateAbbr(state, scrapped = false) {
  if (scrapped) return '废';
  if (typeof state !== 'string') return '?';
  return STATE_ABBR[state] || '?';
}

// ---------- 标签纹理工厂(CanvasTexture,可被 refreshIdLabel 复用) ----------
// 画布尺寸按主/副字号等比放大,256×96 起步;Canvas 文档缺失返回 null。
// text = 主行(ID),sub = 副行(状态缩写,可空),opts = 归一化配置。
export function makeIdLabelTexture(text, sub, opts) {
  if (typeof document === 'undefined') return null;
  const o = normalizeIdLabelOpts(opts);
  const safeText = typeof text === 'string' && text.trim() ? text.trim() : 'GL-?';
  const safeSub = typeof sub === 'string' && sub.trim() ? sub.trim() : '';
  // 画布:宽度按主行字号 4 倍,高度按两行布局
  const W = Math.max(256, o.mainPx * 4);
  const H = Math.max(96, o.mainPx + o.subPx + 18);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 底色(圆角矩形,带细描边,与 SCADA 深色主题统一)
  const r = 10;
  ctx.fillStyle = hexCSS(o.bgColor, o.bgAlpha);
  roundRect(ctx, 1, 1, W - 2, H - 2, r);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = hexCSS(o.mainColor, 0.55);
  ctx.stroke();
  // 主题色细顶条(5px,呼应 SCADA 顶条)
  ctx.fillStyle = hexCSS(o.mainColor, 0.95);
  ctx.fillRect(r, 1, W - 2 * r, 3);
  // 主行(ID 居中略偏上)
  ctx.fillStyle = hexCSS(o.mainColor, 1.0);
  ctx.font = `bold ${o.mainPx}px ui-monospace,Consolas,Menlo,monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeText, W / 2, H * 0.42);
  // 副行(状态缩写,靠下小字)
  if (safeSub) {
    ctx.fillStyle = hexCSS(o.subColor, 1.0);
    ctx.font = `${o.subPx}px ui-monospace,Consolas,Menlo,monospace`;
    ctx.fillText(safeSub, W / 2, H * 0.82);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------- 标签 Sprite 工厂 ----------
// 一次性创建,纹理可由 refreshIdLabel 更新(零重建 Sprite,主循环零分配)。
// opts 接受 width/height 控制 Sprite 世界尺寸(影响视觉大小)。
export function createIdLabel(text, sub, opts) {
  const o = normalizeIdLabelOpts(opts);
  const tex = makeIdLabelTexture(text, sub, o);
  if (!tex) return null;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    sizeAttenuation: true,
  });
  const sp = new THREE.Sprite(mat);
  // Sprite 默认 scale (1,1,1) 表示"1 米宽高";按配置覆盖
  sp.scale.set(o.width, o.height, 1);
  sp.userData.text = text;
  sp.userData.sub = sub;
  sp.userData.opts = o;
  sp.userData.kind = 'glass-id-label';
  return sp;
}

// 刷新标签纹理(Sprite 引用稳定,主循环零分配);opts 缺省沿用 userData。
export function refreshIdLabel(sprite, text, sub, opts) {
  if (!sprite || !sprite.material) return null;
  const o = opts ? normalizeIdLabelOpts(opts) : (sprite.userData.opts || normalizeIdLabelOpts());
  const newTex = makeIdLabelTexture(text, sub, o);
  if (!newTex) return null;
  // 释放旧纹理(防内存泄漏)
  if (sprite.material.map && typeof sprite.material.map.dispose === 'function') {
    sprite.material.map.dispose();
  }
  sprite.material.map = newTex;
  sprite.material.needsUpdate = true;
  if (Number.isFinite(opts?.width)) sprite.scale.x = o.width;
  if (Number.isFinite(opts?.height)) sprite.scale.y = o.height;
  sprite.userData.text = text;
  sprite.userData.sub = sub;
  return sprite;
}

// ---------- 内部:hex 整数 + 透明度 → CSS rgba ----------
function hexCSS(hex, a) {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return `rgba(${r},${g},${b},${a})`;
}

// ---------- 内部:Canvas 2D 圆角矩形路径 ----------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
