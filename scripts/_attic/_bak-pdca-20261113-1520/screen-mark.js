// 截图/演示帧标记辅助(T-073,M7 演示体验第八任务):演示/录屏/截图时一键隐藏
// 全部 UI(数据面板/控制条/提示条/浮层/引导层),只留纯净 3D 画面;右上角保留
// 一个轻量"演示帧标记条"(● 纯净演示帧 + 仿真时间,录屏帧一眼可辨),再按一次
// 恢复全部 UI(各元素显隐状态逐一还原,设备面板/帮助浮层等"打开中"不丢状态)。
// 组成:
//  ① 纯净帧模式:快捷键 U(经 T-071 快捷键体系 KEYHINTS 表分发,main.js 注入动作,
//     本模块不自行监听 keydown —— 避免双分发)或 __SCREENMARK__.toggle() →
//     隐藏全部 UI 根元素(id 表集中 SCREENMARK.roots,每次隐藏时动态按 id 收集,
//     未挂载的跳过 —— 引导层"已看过"未创建时自然跳过;隐藏前逐一缓存原 display,
//     恢复时写回缓存,显隐状态不丢);
//  ② 演示帧标记条 #screenmark:进入纯净模式时创建(右上角,半透明小标签,不打扰
//     画面),显示固定文案 + 仿真时间(与演示控制台同源 HH:MM:SS,主循环 0.25s
//     节流刷新);SCREENMARK.mark.enabled=false 则完全纯净(零 UI);
//  ③ URL ?clean=1:加载即进入纯净帧模式(自动化截图/录帧直接 open ?clean=1 得到
//     无 UI 纯净画面),同时引导层不自动弹出(配合 createOnboardGuide auto:false);
// 边界:纯净模式下用户主动点击 3D 设备仍会弹出设备参数面板(用户交互优先,录帧
//     时一般不动;恢复 UI 时该面板回到"进入纯净模式前"的显隐状态)。
// 架构(与 onboard-guide/shortcut-hints 同构):纯函数(node 可测,零 DOM 零 THREE)
//   normalizeScreenmarkSettings / collectUiRoots / applyUiVisible / buildMarkText
//   与 createScreenMark 工厂(浏览器装配,clock 可选注入用于标记条显示仿真时间)。

// 仿真时间 → "HH:MM:SS"(与演示控制台同源:复用 T-066 demo-console 的 fmtClock)
import { fmtClock } from './control-bar.js';

// 默认配置(仅兜底;真实配置集中在 src/config/factory-layout.js 的 SCREENMARK 段)
const DEFAULTS = {
  enabled: true, // 总开关(false 不创建纯净帧辅助;快捷键与 ?clean=1 均失效)
  key: 'U', // 快捷键规范名(与 KEYHINTS.shortcuts 中 act=screenmark 条目同口径)
  roots: [], // 纯净帧模式隐藏的 UI 根元素 id 列表(未挂载的自动跳过)
  mark: { enabled: true, text: '', showClock: true }, // 演示帧标记条
  cleanParam: 'clean', // 地址参数 ?clean=1:加载即进入纯净帧模式
};

// 部分覆盖合并:调用方只传要改的字段,未提供项用默认值(与 KEYHINTS/ONBOARD 同模式)
export function normalizeScreenmarkSettings(overrides) {
  const src = overrides && typeof overrides === 'object' ? overrides : {};
  const mark = { ...DEFAULTS.mark, ...(src.mark || {}) };
  return {
    enabled: src.enabled !== undefined ? !!src.enabled : DEFAULTS.enabled,
    key: String((src.key !== undefined ? src.key : DEFAULTS.key) || 'U'),
    roots: Array.isArray(src.roots) ? src.roots.map((r) => String(r)).filter(Boolean) : [],
    mark: {
      enabled: mark.enabled !== undefined ? !!mark.enabled : true,
      text: String(mark.text || ''),
      showClock: mark.showClock !== undefined ? !!mark.showClock : true,
    },
    cleanParam: String((src.cleanParam !== undefined ? src.cleanParam : DEFAULTS.cleanParam) || 'clean'),
  };
}

// 按 id 收集 UI 根元素(doc 参数化 —— node 冒烟传假对象即可测):
// 返回 [{id, el}],未挂载的 id 自动跳过(如引导层"已看过"未创建)
export function collectUiRoots(doc, ids) {
  if (!doc || typeof doc.getElementById !== 'function') return [];
  return (ids || [])
    .map((id) => ({ id, el: doc.getElementById(id) }))
    .filter((r) => r.el);
}

// 显隐应用(纯逻辑,缓存语义):visible=true 隐藏(缓存原 display 到 cache Map);
// visible=false 恢复(写回缓存的原 display,缓存无记录的元素保持现状);
// 返回实际作用的元素数(隐藏/恢复数量一致 —— 恢复只作用于曾隐藏的元素)
export function applyUiVisible(roots, visible, cache) {
  if (!roots || !cache) return 0;
  let n = 0;
  for (const r of roots) {
    if (visible) {
      if (!cache.has(r.id)) cache.set(r.id, r.el.style.display || '');
      r.el.style.display = 'none';
      n += 1;
    } else if (cache.has(r.id)) {
      r.el.style.display = cache.get(r.id);
      cache.delete(r.id);
      n += 1;
    }
  }
  return n;
}

// 演示帧标记条文本(纯数据):text + (showClock ? ' · HH:MM:SS' : '');
// sec 无效(< 0 或非数字)时只显示固定文案 —— clock 未注入也能安全构建
export function buildMarkText(text, showClock, sec) {
  let t = String(text || '');
  if (showClock && Number.isFinite(sec) && sec >= 0) {
    t += (t ? ' · ' : '') + fmtClock(sec);
  }
  return t;
}

// 纯净演示帧装配工厂(浏览器):U 键经 main.js 注入动作调用 toggle();
// ?clean=1 时 main.js 在装配后调用一次 toggle() 进入纯净模式。
// 返回 { toggle, hide, restore, syncMark, snapshot } 供 main.js 与自动化钩子。
export function createScreenMark({ settings, clock, onToggle } = {}) {
  const s = normalizeScreenmarkSettings(settings);
  let pure = false; // 当前是否处于纯净帧模式
  let markEl = null; // 标记条(惰性创建,恢复时移除)
  const displayCache = new Map(); // id → 隐藏前的原 display

  // 收集当前 DOM 中的全部 UI 根元素(每次隐藏时动态收集 —— 引导层等后创建的元素
  // 也能被隐藏;恢复时同样动态收集,只处理缓存中"曾隐藏"的元素)
  function collect() {
    return collectUiRoots(typeof document !== 'undefined' ? document : null, s.roots);
  }

  // 创建演示帧标记条(右上角小标签,录屏/截图帧一眼可见;mark.enabled=false 不创建)
  function buildMark() {
    if (!s.mark.enabled) return;
    markEl = document.createElement('div');
    markEl.id = 'screenmark';
    markEl.style.cssText =
      'position:fixed;top:12px;right:12px;z-index:5;user-select:none;pointer-events:none;' +
      'background:rgba(4,7,12,.62);border:1px solid rgba(143,208,255,.35);' +
      'border-radius:4px;color:rgba(143,208,255,.92);font:11px/1.6 var(--scada-mono);' +
      'letter-spacing:1px;padding:3px 10px;white-space:nowrap;';
    document.body.appendChild(markEl);
    syncMark();
  }

  // 标记条刷新(主循环 0.25s 节流调用):更新仿真时间(与演示控制台同源)
  function syncMark() {
    if (!markEl) return;
    const sec = clock && Number.isFinite(clock.simTime) ? clock.simTime : -1;
    markEl.textContent = buildMarkText(s.mark.text, s.mark.showClock, sec);
  }

  // 隐藏全部 UI(进入纯净帧模式):缓存原 display → 设 none → 建标记条
  function hide() {
    if (pure) return;
    applyUiVisible(collect(), true, displayCache);
    pure = true;
    buildMark();
    if (typeof onToggle === 'function') onToggle(true);
  }

  // 恢复全部 UI:写回缓存的原 display(显隐状态逐一还原),移除标记条
  function restore() {
    if (!pure) return;
    applyUiVisible(collect(), false, displayCache);
    displayCache.clear();
    if (markEl) { markEl.remove(); markEl = null; }
    pure = false;
    if (typeof onToggle === 'function') onToggle(false);
  }

  function toggle() {
    if (pure) restore();
    else hide();
  }

  // 快照(自动化验证:纯净态/根元素表/隐藏数/标记条/快捷键/文案)
  function snapshot() {
    return {
      enabled: s.enabled,
      pure: pure ? 1 : 0,
      rootCount: s.roots.length,
      hiddenCount: displayCache.size,
      markVisible: markEl ? 1 : 0,
      markText: markEl ? markEl.textContent : '',
      key: s.key,
      markEnabled: s.mark.enabled ? 1 : 0,
      showClock: s.mark.showClock ? 1 : 0,
    };
  }

  // 总开关关:全部 no-op(与 ONBOARD.enabled=false 同语义,零 DOM 零开销)
  if (!s.enabled) {
    return { toggle() {}, hide() {}, restore() {}, syncMark() {}, snapshot: () => ({ enabled: false, pure: 0, rootCount: 0, hiddenCount: 0, markVisible: 0, markText: '', key: '', markEnabled: 0, showClock: 0 }) };
  }

  return { toggle, hide, restore, syncMark, snapshot };
}
