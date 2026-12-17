// 3D 标签牌规格与显隐治理 · 单一事实源(U-14 / 驾驶舱 P1 ⑥-1)
// ----------------------------------------------------------------------------
// 背景:全项目 20 个 fx/factory 模块经 `src/fx/label-sprite.js` 的 makeLabelSprite /
//   makeLabelPlane 创建 3D 标识牌,其画布尺寸 / 底色 / 描边 / 字号 / 世界缩放等规格
//   此前以「解构默认值」硬编码在渲染模块内,既不受 src/config 参数集中纪律约束,
//   也无法作为 §3.4「3D 标签牌治理」的统一底座(改窄条高度要改 20 个调用点)。
// 本模块:零 THREE / 零 DOM 的纯函数事实源。规格逐位迁移自改造前的解构默认值
//   (取证见 scripts/_attic/_bak-pdca-20261113-1520/label-sprite.js),
//   Sprite / Plane 两类分别声明 —— 二者物理形态不同,不得别名化。
// ⑥-1 落地范围:规格单一事实源 + Sprite 型标识牌集中登记台账 + 纯净演示帧(U)
//   联动「一键全隐」(仅 makeLabelSprite 产物)。
// ⑥-2(2026-11-13 18:50 轮)落地范围:§3.4 其余三维 —— 数量上限 ≤6 / 视距 LOD /
//   统一窄条 ≤24px,以及 M2 P2-10(全隐期间新建即隐藏、销毁移出台账)。
//   LABEL_GOVERNANCE 由 ⑥-1 的**悬空登记值**转为真实运行时消费:
//   narrowHeightPx 由 makeLabelSprite 消费,nearDist/farDist/lodMinScale/maxVisible
//   由 selectLabelSlots() 与 labelLodScale() 消费(经 main.js 0.25s 节流接入主循环),
//   hideWithPureFrame/pureFrameKey 由 pureFrameLabelSpec() 消费于 fx 与 main.js。
// 口径边界:「窄条 ≤24px」指 Sprite **画布像素高度**上限,非 3D 世界高度或屏幕投影高度;
//   字号按高度比等比缩小(下限 12px 保可读),世界高同比例收窄以保证「变窄不变形」。
// 参数对照证据表见 docs/authenticity-params.md §22(⑥-1 十行)与 §23(⑥-2 十行)。
// ----------------------------------------------------------------------------

// ---------- 规格词表(冻结,禁止运行时改写) ----------
export const LABEL_STYLE = Object.freeze({
  // Sprite 型标识牌(始终朝向相机,占 19/21 的既有用法)
  sprite: Object.freeze({
    px: 256,
    py: 64,
    bg: 'rgba(14,23,34,0.82)',
    lineWidth: 3,
    fontPx: 30,
    fontFamily: '"Microsoft YaHei", sans-serif',
    w: 2.2,
    h: 0.55,
    radius: 10,
  }),
  // Plane 型标识牌(固定朝向平面,andon/gdas 两处既有用法)
  plane: Object.freeze({
    px: 256,
    py: 64,
    bg: '#0a0e14',
    lineWidth: 2,
    fontPx: 18,
    w: 1.6,
    h: 0.4,
  }),
});

// 显隐治理参数(⑥-1 时为悬空登记值,⑥-2 起全 7 键由本文件纯函数 / fx / main.js 真实消费)。
//   冻结表本身不改写:键名、键数、取值逐位沿用 ⑥-1 登记值,保证独立字面量判据不失效。
export const LABEL_GOVERNANCE = Object.freeze({
  hideWithPureFrame: true, // U 纯净演示帧进入时全隐,退出逐位还原(pureFrameLabelSpec 消费)
  pureFrameKey: 'U',       // 与 KEYHINTS.shortcuts 中 act=screenmark 条目同口径(消费于调试钩子)
  maxVisible: 6,           // §3.4 数量上限(selectLabelSlots 消费)
  nearDist: 18,            // §3.4 视距 LOD 近阈(labelLodScale 消费)
  farDist: 55,             // §3.4 视距 LOD 远阈(labelLodScale / selectLabelSlots 消费)
  lodMinScale: 0.45,       // §3.4 远距点标注缩放(labelLodScale 消费)
  narrowHeightPx: 24,      // §3.4 统一窄条高度上限(narrowLabelStyle 消费)
});

// ---------- 规格归一化(与改造前「解构默认值」同式,零行为变化) ----------
// 规则:仅当字段为 undefined 时取默认值,其余(含 null / NaN / 空串 / 0)原样透传,
// 与 ES 解构默认值逐位等价;非法 kind 回退 sprite 表;opts 非对象按空对象处理
// (改造前传 null 会抛 TypeError,此处为防御性增强,不纳入等价断言的正常态输入集)。
export function normalizeLabelStyle(kind, opts) {
  const table = kind === 'plane' ? LABEL_STYLE.plane : LABEL_STYLE.sprite;
  const src = opts && typeof opts === 'object' ? opts : {};
  const out = {};
  for (const key of Object.keys(table)) {
    out[key] = src[key] === undefined ? table[key] : src[key];
  }
  return out;
}

// ---------- 集中显隐(纯函数,零 THREE / 零 DOM;由 label-sprite.js 真实消费) ----------
// entries: 具备 visible 布尔字段的对象数组(Sprite / 假对象均可,便于 node 直测)。
// hidden=true  → 缓存每个对象的原 visible(仅首次),全部置 false,返回作用数;
// hidden=false → 只恢复缓存中登记过的对象并删除缓存,返回作用数;
// 缓存语义保证「原本 hidden 的牌子恢复后仍 hidden」「恢复不误写未登记的牌子」。
export function applyLabelVisibility(entries, hidden, cache) {
  if (!Array.isArray(entries) || !cache || typeof cache.set !== 'function') return 0;
  let n = 0;
  for (const el of entries) {
    if (!el || typeof el !== 'object') continue;
    if (hidden) {
      if (!cache.has(el)) cache.set(el, el.visible !== false);
      el.visible = false;
      n += 1;
    } else if (cache.has(el)) {
      el.visible = cache.get(el);
      cache.delete(el);
      n += 1;
    }
  }
  return n;
}

// 台账快照(纯函数):总数 / 当前可见数 / 显隐态,供调试钩子与自动化探针读取。
export function labelVisibilitySnapshot(entries, hidden) {
  if (!Array.isArray(entries)) return { count: 0, visible: 0, hidden: 0 };
  let visible = 0;
  for (const el of entries) if (el && el.visible === true) visible += 1;
  return { count: entries.length, visible, hidden: hidden ? 1 : 0 };
}

// ---------- ⑥-2 治理纯函数(零 THREE / 零 DOM,由 label-sprite.js 真实消费) ----------

// 统一窄条:仅作用于 Sprite 型(Plane 屏显属另一语义层,按 §16.5 边界不硬归一)。
// 画布高 py 钳制到 ≤ narrowHeightPx;字号按高度比等比缩小且下限 12px 保可读;
// 世界高 h 同比例收窄,保证「变窄不变形」。cap ≥ 原 py 时恒等返回(守卫关闭态取证用)。
export function narrowLabelStyle(kind, style, cfg = LABEL_GOVERNANCE) {
  const src = style && typeof style === 'object' ? style : {};
  const out = { ...src };
  const cap = Number(cfg && cfg.narrowHeightPx);
  if (kind !== 'sprite' || !Number.isFinite(cap) || cap <= 0) return out;
  const py0 = Number(src.py);
  if (!Number.isFinite(py0) || py0 <= cap) return out;
  const ratio = cap / py0;
  out.py = cap;
  out.fontPx = Math.max(12, Math.round((Number(src.fontPx) || 0) * ratio));
  if (Number.isFinite(Number(src.h))) out.h = Number(src.h) * ratio;
  return out;
}

// 视距 LOD 缩放系数:dist ≤ nearDist → 1;dist ≥ farDist → lodMinScale;中间线性插值。
// 非法输入(NaN / 负数 / 无穷)防御回退 1,不改调用方状态。
export function labelLodScale(dist, cfg = LABEL_GOVERNANCE) {
  const near = Number(cfg.nearDist), far = Number(cfg.farDist), min = Number(cfg.lodMinScale);
  if (!Number.isFinite(dist) || dist < 0) return 1;
  if (dist <= near) return 1;
  if (dist >= far) return min;
  return 1 + (min - 1) * (dist - near) / (far - near);
}

// 数量上限 + 按重要性 / 视距动态选取(确定性、可证伪)。
// items: [{ key, dist, priority }] —— key 稳定唯一标识,priority 数值越大越重要。
// 规则:① dist > farDist 直接判隐藏(§3.4「默认近距才显」);② 其余按 dist 升序 →
// priority 降序 → key 字典序 → 原始序稳定排序;③ 取前 maxVisible 个为可见;
// ④ 返回逐条目决策 [{ key, visible, scale }],scale 为视距 LOD 系数。
export function selectLabelSlots(items, cfg = LABEL_GOVERNANCE) {
  const max = Math.max(0, Number(cfg.maxVisible) || 0);
  const far = Number(cfg.farDist);
  const list = Array.isArray(items)
    ? items.filter((it) => it && Number.isFinite(it.dist)).map((it, i) => ({ ...it, _i: i }))
    : [];
  const ranked = list.filter((it) => it.dist <= far).sort((a, b) =>
    a.dist - b.dist
    || (Number(b.priority) || 0) - (Number(a.priority) || 0)
    || String(a.key ?? '').localeCompare(String(b.key ?? ''))
    || a._i - b._i);
  const picked = new Set(ranked.slice(0, max).map((it) => it.key));
  return list.map((it) => ({
    key: it.key,
    visible: it.dist <= far && picked.has(it.key),
    scale: labelLodScale(it.dist, cfg),
  }));
}

// 纯净演示帧联动规格:把 ⑥-1 的悬空登记值转为可消费事实源。
// enabled 由 fx 的 setLabelSpritesHidden 与 main.js 的 onToggle 共同消费;
// key 暴露于 __LABELGOV__ 调试钩子供真机探针与 KEYHINTS 一致性核对(不重复定义快捷键)。
export function pureFrameLabelSpec(cfg = LABEL_GOVERNANCE) {
  return Object.freeze({
    enabled: cfg.hideWithPureFrame === true,
    key: String(cfg.pureFrameKey || 'U'),
  });
}

// ---------- ⑥-3 样式治理:§3.4「高级灰底 + 异常色描边」(2026-11-14 18:57 轮) ----------
// 取证缺口:改造前 makeLabelSprite 把调用方传入的彩色 color **同时**用作描边色与文字色,
//   底色为各模块自带 rgba,与 §3.3「正常态一律灰、仅异常上色」及 §3.4 目标表相悖。
// 语义边界:3D 标签牌的底色 / 描边 / 文字属**标签治理层**,与设备四态色(status-palette)、
//   告警等级色(alarm-palette)、产线灯 / 安灯塔 / 订单灯色板属不同物理量,按 §16.5
//   「不同语义层不硬归一」独立声明、不别名化、不 import 其它色板;同值不同语义
//   (如正常态中性灰 #8a95a3)在此以独立字面量登记,仅作 ISA-101 视觉口径同源说明。
// 关闭态:cfg.toneEnabled !== true 时逐位返回改造前的 bg / hex 描边 / hex 文字 /
//   原 lineWidth,供守卫 ⑤ 段保住「⑥-1 规格逐位迁移零变化」历史结论(换据不削弱);
//   启用态的真实视觉差异由守卫 ⑩ 段独立验证,不以文本 diff 冒充证据。
export const LABEL_TONE = Object.freeze({
  normal: Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#8a95a3', text: '#f2f5f8' }),
  info:   Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#378ADD', text: '#f2f5f8' }),
  warn:   Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#BA7517', text: '#f2f5f8' }),
  alarm:  Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#E24B4A', text: '#f2f5f8' }),
});

export const LABEL_TONE_GOVERNANCE = Object.freeze({
  toneEnabled: true,      // 守卫 ⑤ 段注入 false 取关闭态
  defaultTone: 'normal',  // 未声明 tone / state 时一律中性灰(§3.3 正常态默认)
  strokeWidthPx: 2,       // 24px 窄条下统一描边宽度
});

// 状态词 → 四态词表键。已是键名时原样返回;未知 / 空值一律回退 normal(防御性)。
export function labelToneOf(state) {
  const s = String(state == null ? '' : state).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(LABEL_TONE, s)) return s;
  if (/alarm|danger|fire|estop|stop|故障|报警|停机|火警|急停/.test(s)) return 'alarm';
  if (/warn|caution|待料|预警|注意|换型|备用/.test(s)) return 'warn';
  if (/info|notice|提示|信息/.test(s)) return 'info';
  return 'normal';
}

// 画布绘制规格(纯函数,零 THREE / 零 DOM)。启用态统一高级灰底 + 状态描边 + 高对比浅字;
// 关闭态逐位等价于改造前解构默认值,用于历史结论「零变化」双边取证。
export function labelToneSpec(tone, color, style = {}, cfg = LABEL_TONE_GOVERNANCE) {
  const src = style && typeof style === 'object' ? style : {};
  const hex = '#' + (Number.isInteger(color) ? color : 0xffffff).toString(16).padStart(6, '0');
  if (!cfg || cfg.toneEnabled !== true) {
    return Object.freeze({ bg: src.bg, stroke: hex, text: hex, lineWidth: src.lineWidth });
  }
  const key = Object.prototype.hasOwnProperty.call(LABEL_TONE, tone) ? tone : cfg.defaultTone;
  const row = LABEL_TONE[key] || LABEL_TONE.normal;
  return Object.freeze({ bg: row.bg, stroke: row.stroke, text: row.text, lineWidth: cfg.strokeWidthPx });
}

// 规格快照(纯函数):供调试钩子 / 真机探针读取,避免探针自造字面量自证。
export function labelToneSnapshot(cfg = LABEL_TONE_GOVERNANCE) {
  return Object.freeze({
    enabled: !!cfg && cfg.toneEnabled === true,
    defaultTone: cfg ? cfg.defaultTone : 'normal',
    strokeWidthPx: cfg ? cfg.strokeWidthPx : 0,
    tones: LABEL_TONE,
  });
}
