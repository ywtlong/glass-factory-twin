// 设备状态 3D 徽章(U-11-06):关键设备头顶挂 Billboard 状态徽章(Sprite,始终面向相机)。
// 解决 O-12(无 3D-Billboard 状态徽章,所有状态靠 2D 面板)+ O-05(数据面板常驻):
// 状态直接进 3D 场景,2D 面板可进一步减少常驻 —— 业界对标(3D-Billboard / UE WidgetComponent)。
//
// 设计:
//  ① 状态同源:4 态色码直接复用 device-monitor 快照的 status 字段 ——
//     run 运行(绿)/ idle 待机(灰)/ warn 警示(黄)/ alarm 报警(红),与 2D 状态灯零漂移;
//  ② 复用 glass-id-label 的 Sprite 模式:CanvasTexture + THREE.Sprite,scale 定世界尺寸,
//     Sprite 天然始终面向相机(Billboard);
//  ③ 徽章挂在设备根组上方(markerY + 0.9),随设备移动;仅状态变化才重建纹理(零每帧分配);
//  ④ DOM 缺失返回 null / no-op(node 冒烟安全);配置 + 参数双源归一,防御非法值。
import * as THREE from 'three';

// ---------- 状态键(4 态,纯函数,node 可测) ----------
export function badgeKeyOfStatus(st) {
  const cls = st && typeof st.cls === 'string' ? st.cls : 'idle';
  if (cls === 'run') return 'RUNNING';
  if (cls === 'alarm') return 'ALARM';
  if (cls === 'warn') return 'WARN';
  return 'STANDBY';
}

// 4 态色码表(与 SCADA 状态灯同源;导出供断言)
export const BADGE_COLORS = {
  RUNNING: { hex: 0x5ad06a, css: '#5ad06a', label: '运行' },
  STANDBY: { hex: 0x8a97a5, css: '#8a97a5', label: '待机' },
  WARN:    { hex: 0xffb03c, css: '#ffb03c', label: '警示' },
  ALARM:   { hex: 0xff5a5a, css: '#ff5a5a', label: '报警' },
};

// ---------- 徽章配置归一(防御非法/残缺配置) ----------
export function normalizeBadgeOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    // 主行(状态文字)字号:正有限整数,缺省 40
    textPx: Number.isFinite(o.textPx) && o.textPx > 0 ? Math.floor(o.textPx) : 40,
    // 色点直径(px):正有限整数,缺省 16
    dotPx: Number.isFinite(o.dotPx) && o.dotPx > 0 ? Math.floor(o.dotPx) : 16,
    // 底色:0..0xFFFFFF 整数,缺省 0x0e1722(深底与 SCADA 主题统一)
    bgColor: Number.isInteger(o.bgColor) && o.bgColor >= 0 && o.bgColor <= 0xffffff
      ? o.bgColor : 0x0e1722,
    // 底色透明度 0..1,缺省 0.82
    bgAlpha: Number.isFinite(o.bgAlpha) ? Math.max(0, Math.min(1, o.bgAlpha)) : 0.82,
    // 徽章宽×高(米,世界尺寸),缺省 0.85×0.3
    width: Number.isFinite(o.width) && o.width > 0 ? o.width : 0.85,
    height: Number.isFinite(o.height) && o.height > 0 ? o.height : 0.3,
    // 悬于设备根组上方的偏移(米),缺省 0.9(markerY 之上)
    lift: Number.isFinite(o.lift) ? o.lift : 0.9,
  };
}

// ---------- 徽章纹理工厂(CanvasTexture;Canvas 缺失返回 null) ----------
// st = device-monitor 快照的 status 字段 {text, cls, color}。色码优先取 st.color,
// 未提供按 cls 回退 BADGE_COLORS 表(双源防漂移)。
export function makeBadgeTexture(st, opts) {
  if (typeof document === 'undefined') return null;
  const o = normalizeBadgeOpts(opts);
  const key = badgeKeyOfStatus(st);
  const fallback = BADGE_COLORS[key] || BADGE_COLORS.STANDBY;
  const colorHex = typeof st?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(st.color)
    ? parseInt(st.color.slice(1), 16) : fallback.hex;
  const text = typeof st?.text === 'string' && st.text.trim()
    ? st.text.trim() : fallback.label;
  const W = Math.max(220, o.textPx * 5);
  const H = Math.max(72, o.textPx + 22);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 深色半透明底(圆角,带状态色细描边)
  const r = 12;
  ctx.fillStyle = hexCSS(o.bgColor, o.bgAlpha);
  roundRect(ctx, 1, 1, W - 2, H - 2, r);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexCSS(colorHex, 0.9);
  ctx.stroke();
  // 状态色点(左侧,与文字垂直居中)
  const dot = o.dotPx;
  ctx.fillStyle = hexCSS(colorHex, 1);
  ctx.beginPath();
  ctx.arc(18 + dot / 2, H / 2, dot / 2, 0, Math.PI * 2);
  ctx.fill();
  // 状态文字(色点右侧,状态色)
  ctx.fillStyle = hexCSS(colorHex, 1);
  ctx.font = `bold ${o.textPx}px ui-monospace,Consolas,Menlo,monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 18 + dot + 12, H / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------- 徽章 Sprite 工厂(一次性创建,纹理可刷新) ----------
export function createDeviceBadge(st, opts) {
  const o = normalizeBadgeOpts(opts);
  const tex = makeBadgeTexture(st, o);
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
  sp.scale.set(o.width, o.height, 1);
  sp.userData.kind = 'device-status-badge';
  sp.userData.opts = o;
  sp.visible = false; // 默认隐藏,由系统按设备挂载后显示
  return sp;
}

// 刷新徽章纹理(状态变化才调用;零重建 Sprite)
export function refreshDeviceBadge(sprite, st, opts) {
  if (!sprite || !sprite.material) return null;
  const o = opts ? normalizeBadgeOpts(opts) : (sprite.userData.opts || normalizeBadgeOpts());
  const newTex = makeBadgeTexture(st, o);
  if (!newTex) return null;
  if (sprite.material.map && typeof sprite.material.map.dispose === 'function') {
    sprite.material.map.dispose();
  }
  sprite.material.map = newTex;
  sprite.material.needsUpdate = true;
  return sprite;
}

// ---------- 徽章系统(挂载 + 每帧同步 + 状态变化刷新) ----------
// keys = 设备 key 列表;rootOf(key) = 设备根组(THREE.Object3D 或 null);
// statusOf(key) = device-monitor 快照的 status 字段(变化才刷新纹理);
// opts 供 normalizeBadgeOpts。update() 在主循环每帧调用:
//   · 设备根组缺失 → 徽章隐藏;存在 → 挂到根组上方(markerY 之上 lift 米),随设备移动;
//   · 状态变化(按 key|text|cls 指纹)才重建纹理 —— 静止画面零 canvas 开销。
export function createDeviceBadgeSystem({ keys = [], rootOf, statusOf, opts } = {}) {
  const kList = (Array.isArray(keys) ? keys : []).map(String).filter(Boolean);
  const o = normalizeBadgeOpts(opts);
  const badges = new Map(); // key -> Sprite
  const last = new Map(); // key -> "cls|text" 指纹

  function ensure(key) {
    let b = badges.get(key);
    if (!b) {
      b = createDeviceBadge(null, o);
      if (b) badges.set(key, b);
    }
    return b || null;
  }

  function update() {
    if (typeof document === 'undefined') return; // node 冒烟零 DOM
    for (const key of kList) {
      const b = ensure(key);
      if (!b) continue;
      let root = null;
      try { root = rootOf ? rootOf(key) : null; } catch { root = null; }
      if (!root) { b.visible = false; continue; }
      // 首次挂载:加到设备根组(随设备移动;THREE add 已挂对象会先摘再挂,故只在未挂时执行)
      if (b.parent !== root) {
        root.add(b);
        b.position.set(0, o.lift, 0);
      }
      b.visible = true;
      // 状态变化才刷新纹理(指纹比较,零每帧 canvas)
      let st = null;
      try { st = statusOf ? statusOf(key) : null; } catch { st = null; }
      const fp = st ? `${st.cls || ''}|${st.text || ''}` : '';
      if (fp && fp !== last.get(key)) {
        refreshDeviceBadge(b, st, o);
        last.set(key, fp);
      }
    }
  }

  function snapshot() {
    return {
      enabled: true,
      count: kList.length,
      keys: kList.slice(),
      visible: kList.filter((k) => { const b = badges.get(k); return !!b && b.visible; }),
      states: kList.map((k) => ({ key: k, fp: last.get(k) || '' })),
    };
  }

  return { update, snapshot };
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

// ---------- V2-09 全局状态色 / 高级灰(ISA-101,纯函数,node 可测) ----------
// 与设备徽章 4 态同源(同一状态词 run/idle/warn/alarm),但按 ISA-101 高表现 HMI
// 语义定义"面板级"呈现层:
//   · 正常态(IDLE/RUN)= 大面积极低饱和高级灰,不抢视觉(降噪);
//   · 异常态(WARN/FAULT)= 彩色高亮,集中警报。
// 注意:3D 徽章侧 RUN 用绿 #5ad06a(物理场景可读性),而 ISA-101 面板级 RUN 规范为蓝
// #3b82f6 —— 二者是"同一个状态词"的两种呈现层,由 mapBadgeToPanel 做语义映射,保持同源。

// 面板级 4 态色码表(ISA-101 高级灰语义,导出供断言)
export const PANEL_STATUS_COLORS = {
  idle:  '#565b64', // IDLE  待机 — 高级灰
  run:   '#3b82f6', // RUN   运行 — ISA-101 蓝
  warn:  '#eab308', // WARN  警示 — 黄
  alarm: '#ef4444', // FAULT 报警 — 红
};

// 4 态归一:仅接受 run/idle/warn/alarm,非法/空 一律回退 idle
export function normalizeStatusCls(cls) {
  if (cls === 'run' || cls === 'idle' || cls === 'warn' || cls === 'alarm') return cls;
  return 'idle';
}

// 返回 4 态色码表副本(导出供断言;返回副本避免外部误改源)
export function statusColorMap() {
  return { ...PANEL_STATUS_COLORS };
}

// 是否异常态(warn/alarm 为异常,idle/run 为正常);非法回退 idle → 非异常
export function isException(statusCls) {
  const n = normalizeStatusCls(statusCls);
  return n === 'warn' || n === 'alarm';
}

// 3D 徽章 cls → 面板级色码(同源:同一状态词、同一色码表;非法回退 idle)
// 返回 { cls: 面板归一态, color: 面板级色码 }
export function mapBadgeToPanel(cls) {
  const n = normalizeStatusCls(cls);
  return { cls: n, color: PANEL_STATUS_COLORS[n] };
}

// 高级灰判定(纯函数)。输入各面板状态 {panelId: statusCls},输出每面板:
//   { cls, dim: boolean, accent: color }
//  · 正常态(idle/run)→ dim=true(进入高级灰、低饱和)，accent=该态色(低强度边缘/描边);
//  · 异常态(warn/alarm)→ dim=false(不被灰化、保留高亮)，accent=彩色(黄/红)集中警报。
// 非法输入防御:非对象/空 → {}。
export function applyAdvancedGray(panelStatusMap) {
  const out = {};
  const src = panelStatusMap && typeof panelStatusMap === 'object' ? panelStatusMap : {};
  for (const key of Object.keys(src)) {
    const n = normalizeStatusCls(src[key]);
    out[key] = {
      cls: n,
      dim: !isException(n),
      accent: PANEL_STATUS_COLORS[n],
    };
  }
  return out;
}
