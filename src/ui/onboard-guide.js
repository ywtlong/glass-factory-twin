// 首次进入操作引导(T-072,M7 演示体验第七任务):观众/演示者首次打开页面时,
// 显示"欢迎 + 核心操作"引导层(全屏半透明遮罩 + 居中步骤卡),点「开始体验」
// 进入演示;localStorage 记忆"已看过",后续访问零打扰 —— 演示者可在地址加
// ?guide=1 强制重开(演示前预热),或经 __GUIDE__.open() 随时重新唤起。
// 组成:
//  ① 左下角小卡 #guideoverlay(z-index 30,无全屏遮罩):U-11-02 不再"腰斩"3D 场景,
//     小卡仅 280×120 锚定视口左下角,背景可见 30 秒开场镜头正常播放;
//  ② 小卡 #guidecard:标题 + 4 步核心操作(旋转/平移缩放/点击设备/一键演示)+
//     「开始体验」按钮;显示 autoCollapseMs 后自动收为左下角"?"把手(click 重新呼出);
//     点「开始体验」写入 seen 记忆(带异常守卫:隐私模式/file:// 下 localStorage
//     不可用不抛错,仅本次会话不再自动弹出),后续访问零打扰;
//  ③ 已看过且非强制:DOM 零创建(零开销),open() 惰性创建 —— 演示者可随时重开。
// 架构(与 shortcut-hints/demo-console 同构):纯逻辑(node 可测,零 DOM 零 THREE)与
// DOM 装配分离 —— normalizeGuideSettings/buildGuideSteps/readGuideSeen/
// writeGuideSeen/shouldShowGuide 为纯函数,createOnboardGuide 工厂浏览器装配
// (storage 可注入假对象,node 冒烟直接测读写语义;步骤文案集中 ONBOARD 段)。
// 与 T-071 联动:关闭引导 = 一次交互 → main.js 在 onDone 里调 shortcutHints.
// markInteracted(),顶部提示条淡隐,引导无缝过渡到"操作提示"。

// 默认配置(仅兜底;真实配置集中在 src/config/factory-layout.js 的 ONBOARD 段)
const DEFAULTS = {
  enabled: true, // 总开关(false 不创建引导层;open() 亦 no-op)
  storageKey: 'glass-factory-twin.guideSeen', // localStorage 记忆键
  showDelay: 0.8, // 秒:页面加载后延迟显示(等场景首帧/导览开场,遮罩不挡首帧)
  title: '玻璃加工厂数字孪生演示', // 引导卡标题
  subtitle: '', // 副标题(可空)
  steps: [], // 步骤列表 [{title 步骤名, desc 中文说明}]
  doneText: '开始体验', // 进入按钮文案
  autoCollapseMs: 3000, // 秒→毫秒:小卡显示后自动收为"?"把手(不挡场景)
};

// 部分覆盖合并:调用方只传要改的字段,未提供项用默认值(与 KEYHINTS/DEMOSCRIPT 同模式)
export function normalizeGuideSettings(overrides) {
  const src = overrides && typeof overrides === 'object' ? overrides : {};
  return {
    enabled: src.enabled !== undefined ? !!src.enabled : DEFAULTS.enabled,
    storageKey: String((src.storageKey !== undefined ? src.storageKey : DEFAULTS.storageKey) || ''),
    showDelay: Number(src.showDelay !== undefined ? src.showDelay : DEFAULTS.showDelay),
    title: String(src.title !== undefined ? src.title : DEFAULTS.title),
    subtitle: String(src.subtitle !== undefined ? src.subtitle : DEFAULTS.subtitle),
    steps: Array.isArray(src.steps)
      ? src.steps.map((st) => ({ title: String(st.title || ''), desc: String(st.desc || '') }))
      : [],
    doneText: String(src.doneText !== undefined ? src.doneText : DEFAULTS.doneText),
    autoCollapseMs: Number.isFinite(Number(src.autoCollapseMs !== undefined ? src.autoCollapseMs : DEFAULTS.autoCollapseMs))
      ? Number(src.autoCollapseMs !== undefined ? src.autoCollapseMs : DEFAULTS.autoCollapseMs)
      : DEFAULTS.autoCollapseMs,
  };
}

// 引导内容归集(纯数据):{title, subtitle, steps[{index,title,desc}], doneText} ——
// 工厂渲染用,node 直接断言(与 buildHelpSections 同模式)
export function buildGuideSteps(settings) {
  const s = normalizeGuideSettings(settings);
  return {
    title: s.title,
    subtitle: s.subtitle,
    steps: s.steps.map((st, i) => ({ index: i + 1, title: st.title, desc: st.desc })),
    doneText: s.doneText,
  };
}

// 记忆读取:storage 注入假对象(node 可测);异常(隐私模式/file:// 无 localStorage)
// 一律视为"未看过"返回 false —— 首次语义优先,绝不因存储异常抛错
export function readGuideSeen(storage, key) {
  try {
    if (!storage || typeof storage.getItem !== 'function' || !key) return false;
    return storage.getItem(key) === '1';
  } catch { return false; }
}

// 记忆写入:返回是否成功(异常时 false,调用方无需感知 —— 仅本次会话不再自动弹)
export function writeGuideSeen(storage, key, seen) {
  try {
    if (!storage || typeof storage.setItem !== 'function' || !key) return false;
    storage.setItem(key, seen ? '1' : '0');
    return true;
  } catch { return false; }
}

// 是否应自动显示(纯判定):总开关关 → false;未看过或强制 → true
export function shouldShowGuide(settings, seen, force) {
  const s = normalizeGuideSettings(settings);
  if (!s.enabled) return false;
  return !seen || !!force;
}

// 首次进入引导装配工厂(浏览器):首次(或 force)延迟自动显示;已看过零创建,
// open() 惰性创建。返回 { open, close, resetSeen, snapshot } 供 main.js 与自动化钩子。
// auto=false(默认 true):构造期不自动显示(open() 仍可用)——
// 配合 T-073 ?clean=1 纯净帧模式:截图/录帧页面加载时引导层零创建,不污染画面。
export function createOnboardGuide({ settings, storage, onDone, force, auto = true } = {}) {
  const s = normalizeGuideSettings(settings);
  const st = storage || null; // 浏览器 main.js 传 window.localStorage;node 冒烟不调工厂
  let overlay = null; // 惰性创建(已看过时零 DOM)
  let handle = null; // 收起后的"?"把手
  let timer = null;
  let collapseTimer = null;
  let shown = false;

  function build() {
    const g = buildGuideSteps(s);
    // 左下角非挡场景容器(无全屏遮罩,不再腰斩 3D 场景 —— U-11-02 解决 O-01)
    overlay = document.createElement('div');
    overlay.id = 'guideoverlay';
    overlay.style.cssText =
      'position:fixed;left:16px;bottom:16px;z-index:30;display:none;pointer-events:none;' +
      'max-width:300px;';
    const stepHtml = (st) =>
      '<div style="display:flex;gap:8px;align-items:flex-start;padding:3px 0;">' +
      '<span style="flex:0 0 18px;height:18px;border-radius:50%;background:var(--scada-cyan);' +
      'color:#0a0e14;font:bold 11px/18px var(--scada-mono);text-align:center;">' + st.index + '</span>' +
      '<span style="flex:1;color:var(--scada-text);font:11px/1.5 var(--scada-font);letter-spacing:.4px;">' +
      '<b style="color:var(--scada-text-bright);font-weight:600;">' + st.title + '</b>' +
      '<span style="color:var(--scada-text-dim);"> — ' + st.desc + '</span></span>' +
      '</div>';
    overlay.innerHTML =
      '<div id="guidecard" style="width:280px;background:var(--scada-bg-strong);' +
      'border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);' +
      'box-shadow:var(--scada-shadow);padding:11px 13px 10px;pointer-events:auto;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;">' +
      '<div style="color:var(--scada-cyan);font-size:9px;letter-spacing:2px;">DIGITAL TWIN</div>' +
      '<div id="guidetitle" style="color:var(--scada-text-bright);font-size:13px;font-weight:700;letter-spacing:1px;">' + g.title + '</div>' +
      '</div>' +
      '<div id="guidesteps" style="max-height:84px;overflow:auto;border-top:1px solid var(--scada-line-soft);padding-top:5px;margin-bottom:8px;">' +
      g.steps.map(stepHtml).join('') +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
      '<span style="color:var(--scada-text-faint);font-size:9px;letter-spacing:.3px;white-space:nowrap;">引导仅显示一次 · 点 ? 可再开</span>' +
      '<button id="guidedone" style="background:var(--scada-cyan);border:none;border-radius:var(--scada-radius-sm);' +
      'color:#0a0e14;font:600 12px/1 var(--scada-font);letter-spacing:2px;padding:6px 18px;cursor:pointer;flex:none;">' + g.doneText + '</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.querySelector('#guidedone').addEventListener('click', () => close());

    // 收起后的"?"把手(左下角小圆点,点击重新呼出小卡)
    handle = document.createElement('div');
    handle.id = 'guidehandle';
    handle.style.cssText =
      'position:fixed;left:16px;bottom:16px;z-index:30;display:none;width:34px;height:34px;' +
      'border-radius:50%;background:var(--scada-bg);border:1px solid var(--scada-line-strong);' +
      'color:var(--scada-cyan);font:16px/32px var(--scada-font);text-align:center;cursor:pointer;' +
      'box-shadow:var(--scada-shadow);pointer-events:auto;user-select:none;';
    handle.textContent = '?';
    handle.title = '查看操作引导';
    handle.addEventListener('click', () => { if (handle) handle.style.display = 'none'; open(); });
    document.body.appendChild(handle);
  }

  function startCollapseTimer() {
    clearTimeout(collapseTimer);
    const ms = Math.max(0, Number.isFinite(s.autoCollapseMs) ? s.autoCollapseMs : 0);
    if (ms > 0) collapseTimer = setTimeout(collapseToHandle, ms);
  }
  function collapseToHandle() {
    if (!overlay || overlay.style.display === 'none') return;
    overlay.style.display = 'none';
    if (handle) handle.style.display = 'block';
  }

  function open() {
    if (!s.enabled) return;
    if (!overlay) build();
    shown = true;
    if (handle) handle.style.display = 'none';
    overlay.style.display = 'block';
    startCollapseTimer();
  }

  function close() {
    if (overlay) overlay.style.display = 'none';
    if (handle) handle.style.display = 'none';
    clearTimeout(collapseTimer);
    shown = false;
    writeGuideSeen(st, s.storageKey, true); // 关闭即"已看过"(异常时静默失败)
    if (typeof onDone === 'function') onDone();
  }

  // 清除记忆:下次加载(或 ?guide=1)重新自动显示
  function resetSeen() {
    writeGuideSeen(st, s.storageKey, false);
  }

  // 构造期:auto(默认 true)且首次(或 force)且 enabled → 延迟自动显示;
  // auto=false(如 ?clean=1 纯净帧模式)不自动显示,open() 仍可手动唤起;
  // 已看过零创建(零开销)
  if (auto && s.enabled && shouldShowGuide(s, readGuideSeen(st, s.storageKey), !!force) && typeof document !== 'undefined') {
    const delay = Math.max(0, Number.isFinite(s.showDelay) ? s.showDelay * 1000 : 0);
    timer = setTimeout(open, delay);
  }

  function snapshot() {
    return {
      enabled: s.enabled,
      shown,
      hasOverlay: !!overlay,
      hasHandle: !!handle,
      title: s.title,
      stepCount: s.steps.length,
      doneText: s.doneText,
      delayMs: Math.round((Number.isFinite(s.showDelay) ? s.showDelay : 0) * 1000),
      autoCollapseMs: Math.round((Number.isFinite(s.autoCollapseMs) ? s.autoCollapseMs : 0)),
      seen: readGuideSeen(st, s.storageKey),
    };
  }

  // 未使用 timer 变量引用会触发 lint 告警,这里显式占用(组件生命周期=页面,无需 clear,
  // 但保留句柄便于未来扩展/测试注入)
  void timer;

  return { open, close, resetSeen, snapshot };
}
