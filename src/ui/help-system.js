// 统一帮助系统(T-138 合并 onboard-guide + shortcut-hints 为单一浮层)
// 设计目标(用户需求"合并为单一帮助 / 重复功能删除"):
//   · 单一浮层 #keyhelp:首次进入显示"欢迎 + 4 步核心操作 + 开始体验";之后 H 键随时
//     打开同一浮层(含完整鼠标操作 + 全部快捷键 + 当前激活高亮)—— 两处不再重复;
//   · 顶部常驻提示条 #keyhintbar(首次交互淡隐)保留为轻量环境提示;
//   · 复用 onboard-guide.js / shortcut-hints.js 的纯函数(保持 node 冒烟测试零改动),
//     本模块只负责"单一浮层装配 + 合并渲染 + 首次自动显示 + 记忆";
//   · 暴露兼容钩子:window.__HELP__ / 别名 window.__KEYHINTS__ / window.__GUIDE__
//     (open/close/resetSeen/toggleHelp/openHelp/closeHelp/markInteracted/updateHighlights/snapshot
//      全部齐备,snapshot 为两者超集,旧探针零改动)。
import {
  normalizeGuideSettings, buildGuideSteps, readGuideSeen, writeGuideSeen, shouldShowGuide,
} from './onboard-guide.js';
import {
  normalizeKeyhintSettings, normalizeKey, resolveShortcut, buildHelpSections,
} from './shortcut-hints.js';

// O-02 纯函数(node 可直测):帮助卡片内容是否还有未滚到的部分。
// 依据:卡片 max-height:84vh,快捷键表实测 scrollHeight 1281 / clientHeight 710,
//   原先既无滚动提示也无滚动条样式暗示,后半段内容不易被发现(GB/T 25000.51 可发现性)。
// 阈值 8 px 容忍小数滚动余量,避免到底时提示闪烁。
export function shouldShowScrollHint({ scrollTop = 0, clientHeight = 0, scrollHeight = 0 } = {}) {
  return scrollHeight - scrollTop - clientHeight > 8;
}

export function createHelpSystem({
  guideSettings, keySettings, storage, actions = {}, afterAction, onDone, force, auto = true,
} = {}) {
  const gs = normalizeGuideSettings(guideSettings);
  const ks = normalizeKeyhintSettings(keySettings);
  const st = storage || null;

  // ---------- ① 顶部中央提示条(首次交互后淡隐) ----------
  let bar = null;
  if (ks.bar.enabled) {
    bar = document.createElement('div');
    bar.id = 'keyhintbar';
    bar.textContent = ks.bar.text;
    bar.style.cssText =
      'position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:2;user-select:none;' +
      'pointer-events:none;max-width:82vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
      'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius-sm);' +
      'color:var(--scada-text-dim);font:11px/1.5 var(--scada-font);padding:3px 12px;' +
      'letter-spacing:.5px;opacity:.85;transition:opacity .6s ease;';
    bar.dataset.interacted = '0';
    document.body.appendChild(bar);
  }

  // ---------- ② 单一帮助浮层 #keyhelp(欢迎 + 鼠标操作 + 快捷键,惰性创建) ----------
  let overlay = null;
  let shown = false;
  function build() {
    const guide = buildGuideSteps(gs);
    const help = buildHelpSections(ks);
    overlay = document.createElement('div');
    overlay.id = 'keyhelp';
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;' +
      'background:rgba(6,9,14,.45);';
    const stepHtml = (st) =>
      '<div style="display:flex;gap:12px;align-items:flex-start;padding:7px 2px;">' +
      '<span style="flex:0 0 22px;height:22px;border-radius:50%;background:var(--scada-cyan);' +
      'color:#0a0e14;font:bold 12px/22px var(--scada-mono);text-align:center;">' + st.index + '</span>' +
      '<span style="flex:1;color:var(--scada-text);font:12px/1.7 var(--scada-font);letter-spacing:.5px;">' +
      '<b style="color:var(--scada-text-bright);font-weight:600;">' + st.title + '</b>' +
      '<span style="color:var(--scada-text-dim);"> — ' + st.desc + '</span></span></div>';
    const rowHtml = (e) => {
      const label = e.label || e.key;
      return '<div data-key="' + normalizeKey(e.key) + '" style="display:flex;gap:10px;align-items:baseline;padding:3px 0;' +
        'border-left:3px solid transparent;padding-left:8px;transition:background .25s ease,border-color .25s ease;">' +
        '<span style="flex:0 0 86px;color:var(--scada-cyan);font:11px var(--scada-mono);letter-spacing:1px;">' + label + '</span>' +
        '<span style="flex:1;color:var(--scada-text);font:12px var(--scada-font);letter-spacing:.5px;">' + e.desc + '</span></div>';
    };
    overlay.innerHTML =
      '<div id="keyhelpcard" style="width:460px;max-width:90vw;max-height:84vh;overflow:auto;background:var(--scada-bg-strong);' +
      'border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);' +
      'padding:14px 18px 16px;">' +
      // 欢迎段(首访 + H 均可见;核心操作引导)
      '<div style="text-align:center;margin-bottom:6px;">' +
      '<div style="color:var(--scada-cyan);font-size:10px;letter-spacing:3px;margin-bottom:4px;">DIGITAL TWIN · GLASS FACTORY</div>' +
      '<div style="color:var(--scada-text-bright);font-size:15px;font-weight:700;letter-spacing:2px;">' + guide.title + '</div>' +
      (guide.subtitle ? '<div style="color:var(--scada-text-dim);font-size:11px;letter-spacing:1px;margin-top:3px;">' + guide.subtitle + '</div>' : '') +
      '</div>' +
      '<div id="guidesteps" style="margin:10px 0 8px;border-top:1px solid var(--scada-line-soft);padding-top:8px;">' +
      guide.steps.map(stepHtml).join('') + '</div>' +
      '<div style="display:flex;justify-content:center;margin-bottom:10px;">' +
      '<button id="guidedone" style="background:var(--scada-cyan);border:none;border-radius:var(--scada-radius-sm);' +
      'color:#0a0e14;font:600 13px/1 var(--scada-font);letter-spacing:3px;padding:9px 30px;min-height:44px;cursor:pointer;">' + gs.doneText + '</button></div>' +
      // 鼠标操作段
      '<div style="color:var(--scada-text-dim);font-size:11px;letter-spacing:2px;margin:8px 0 4px;">鼠标操作</div>' +
      help.mouse.map((m) => '<div style="color:var(--scada-text);font:12px/1.9 var(--scada-font);letter-spacing:.5px;">· ' + m + '</div>').join('') +
      // 快捷键段
      '<div style="color:var(--scada-text-dim);font-size:11px;letter-spacing:2px;margin:10px 0 4px;">快捷键</div>' +
      help.shortcuts.map(rowHtml).join('') +
      '<div style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;margin-top:10px;border-top:1px solid var(--scada-line-soft);padding-top:6px;">' +
      '输入框聚焦时快捷键不响应;点击设备可查看实时参数。高亮条目 = 当前激活的功能。Esc 关闭。</div>' +
      // O-02:滚动提示条。sticky 贴在卡片内容区底部,随滚动始终可见;
      //   滚到底部后由 updateScrollHint() 自动隐藏,避免"还有内容"的错误暗示。
      '<div id="helpscrollhint" role="status" style="position:sticky;bottom:0;text-align:center;' +
      'background:var(--scada-bg-strong);border-top:1px solid var(--scada-line-soft);' +
      'color:var(--scada-cyan);font:11px/1.5 var(--scada-font);letter-spacing:1px;' +
      'padding:6px 0 2px;margin-top:8px;">↓ 下方还有更多内容，滚动查看</div>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.querySelector('[id="guidedone"]').addEventListener('click', () => close());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeHelp(); }); // 点背景关闭
    // O-02:卡片滚动时同步提示显隐;open() 时再按真实 clientHeight 复算一次
    //   (build 阶段 overlay 为 display:none,clientHeight=0,此处结果不可信)。
    const card = overlay.querySelector('#keyhelpcard');
    if (card && card.addEventListener) card.addEventListener('scroll', updateScrollHint, { passive: true });
  }
  function updateScrollHint() {
    if (!overlay) return;
    const card = overlay.querySelector('#keyhelpcard');
    const hint = overlay.querySelector('#helpscrollhint');
    if (!card || !hint) return;
    const show = shouldShowScrollHint({
      scrollTop: card.scrollTop || 0,
      clientHeight: card.clientHeight || 0,
      scrollHeight: card.scrollHeight || 0,
    });
    hint.style.display = show ? 'block' : 'none';
  }
  build(); // T-138:统一帮助浮层由惰性创建改为启动即创建(display:none)。保证纯净帧模式下
           // 该根元素始终挂载 → SCREENMARK.hiddenCount 与 ?clean=1 语义确定性(对齐旧 guideoverlay 行为)

  // ---------- ④ 动态高亮(当前激活功能键位) ----------
  let activeKeys = [];
  function applyHighlights() {
    if (!overlay) return;
    const set = new Set(activeKeys);
    const rows = overlay.querySelectorAll('[data-key]');
    for (const row of rows) {
      const on = set.has(row.dataset.key);
      row.style.background = on ? 'rgba(217,108,63,.16)' : '';
      row.style.borderLeftColor = on ? 'var(--scada-cyan, #4fd2c8)' : 'transparent';
    }
  }
  function updateHighlights(keys) {
    activeKeys = Array.isArray(keys) ? keys.map(normalizeKey).filter(Boolean) : [];
    if (shown) applyHighlights();
  }

  // ---------- 浮层开关 ----------
  function open() {
    if (!gs.enabled && !ks.enabled) return;
    if (!overlay) build();
    shown = true;
    overlay.style.display = 'flex';
    applyHighlights();
    updateScrollHint(); // O-02:显示后再按真实卡片高度判定是否需要滚动提示
  }
  function openHelp() { open(); }
  function closeHelp() { close(); }
  function close() {
    if (!overlay) return;
    shown = false;
    overlay.style.display = 'none';
    writeGuideSeen(st, gs.storageKey, true); // 关闭即"已看过"
    if (typeof onDone === 'function') onDone();
  }
  function toggleHelp() { if (shown) close(); else open(); }

  // ---------- ③ keydown 监听(输入框守卫 + 键位解析 + 动作分发) ----------
  addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    // H / Esc:帮助开关
    const nk = normalizeKey(e.key);
    if (nk === 'H' || nk === 'ESC') {
      if (nk === 'ESC') { if (shown) close(); }
      else toggleHelp();
      e.preventDefault();
      return;
    }
    const entry = resolveShortcut(ks, e.key);
    if (!entry) return;
    if (entry.builtin) return; // 既有键由各自模块处理
    if (entry.act && typeof actions[entry.act] === 'function') actions[entry.act]();
    else if (entry.view && typeof actions.flyTo === 'function') actions.flyTo(entry.view);
    else return;
    if (e.key === ' ') e.preventDefault();
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
    if (afterAction) afterAction();
  });

  // ---------- 首次交互后提示条淡隐 ----------
  let interacted = false;
  function markInteracted() {
    if (interacted || !bar) return;
    interacted = true;
    bar.dataset.interacted = '1';
    bar.style.opacity = String(ks.bar.fadedOpacity);
  }
  document.addEventListener('pointerdown', markInteracted, { once: true, passive: true });
  document.addEventListener('wheel', markInteracted, { once: true, passive: true });

  // ---------- 首次自动显示(延迟,不挡场景首帧/开场) ----------
  let timer = null;
  if (auto && shouldShowGuide(gs, readGuideSeen(st, gs.storageKey), !!force) && typeof document !== 'undefined') {
    const delay = Math.max(0, Number.isFinite(gs.showDelay) ? gs.showDelay * 1000 : 0);
    timer = setTimeout(open, delay);
  }
  void timer;

  function resetSeen() { writeGuideSeen(st, gs.storageKey, false); }

  function snapshot() {
    return {
      // guide 维度
      enabled: gs.enabled || ks.enabled,
      shown, hasOverlay: !!overlay,
      title: gs.title, stepCount: gs.steps.length, doneText: gs.doneText,
      seen: readGuideSeen(st, gs.storageKey),
      delayMs: Math.round((Number.isFinite(gs.showDelay) ? gs.showDelay : 0) * 1000),
      // keyhint 维度
      hasBar: !!bar, barText: bar ? bar.textContent : '',
      faded: interacted, helpOpen: shown,
      shortcutCount: ks.shortcuts.length,
      builtinCount: ks.shortcuts.filter((e) => e.builtin).length,
      activeHighlights: activeKeys.slice(),
    };
  }

  return {
    open, close, resetSeen, toggleHelp, openHelp, closeHelp, markInteracted, updateHighlights, snapshot,
  };
}
