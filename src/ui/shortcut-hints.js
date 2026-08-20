// 快捷键与鼠标提示(T-071,M7 演示体验第六任务):把散落各模块的快捷键收拢成完整体系,
// 演示者/观众"一看就会"地操作数字孪生。组成:
//  ① 顶部中央常驻提示条(#keyhintbar):一行浅色文字(左键旋转/右键平移/滚轮缩放/空格/H),
//     首次交互(拖拽/缩放/点击)后淡隐 —— 不挡演示画面,按 H 打开帮助可再次唤起;
//  ② H 键帮助浮层(#keyhelp):居中"操作指南"卡片(鼠标操作 + 全部快捷键,含既有
//     P/B/O/T 后处理、V/F 相机效果、N 日景夜景 —— 动作由各自模块处理,这里只归集文案);
//  ③ keydown 全局监听:空格 播放暂停 / R 重置 / E 导览 / Q 剧本 / 1-4 多视角预设 /
//     H·Esc 帮助开关;输入框聚焦(追踪面板打字)不响应(与 T-058/T-063/T-064 同守卫)。
// 架构(与 demo-console 同构):纯逻辑(node 可测,零 DOM 零 THREE)与 DOM 装配分离 ——
//  normalizeKey/resolveShortcut/buildHelpSections 为纯函数,createShortcutHints 工厂
//  浏览器装配(动作由 main.js 注入闭包,模块不感知业务实现;键位表集中 KEYHINTS 段)。

// 默认配置(仅兜底;真实配置集中在 src/config/factory-layout.js 的 KEYHINTS 段)
const DEFAULTS = {
  enabled: true,
  bar: { enabled: true, text: '', fadedOpacity: 0.25 },
  help: { title: '操作指南', mouse: [] },
  shortcuts: [],
};

// 部分覆盖合并:调用方只传要改的字段,未提供项用默认值(与 AUTOTOUR/DEMOSCRIPT 同模式)
export function normalizeKeyhintSettings(overrides) {
  const src = overrides && typeof overrides === 'object' ? overrides : {};
  const bar = { ...DEFAULTS.bar, ...(src.bar || {}) };
  const help = { ...DEFAULTS.help, ...(src.help || {}) };
  return {
    enabled: src.enabled !== undefined ? !!src.enabled : DEFAULTS.enabled,
    bar: { enabled: bar.enabled !== undefined ? !!bar.enabled : true, text: String(bar.text || ''), fadedOpacity: Number(bar.fadedOpacity) },
    help: { title: String(help.title || DEFAULTS.help.title), mouse: Array.isArray(help.mouse) ? help.mouse.slice() : [] },
    shortcuts: Array.isArray(src.shortcuts) ? src.shortcuts.map((s) => ({ ...s })) : [],
  };
}

// 按键规范化:空格 ' '→'Space'、'Escape'→'Esc'、单字符大写、其余原样 ——
// 帮助表键名与 KeyboardEvent.key 统一口径,匹配不受浏览器键名差异影响
export function normalizeKey(k) {
  const raw = k == null ? '' : String(k);
  if (raw === ' ') return 'Space'; // 空格先于 trim 判定(trim 会把空格吞掉)
  const s = raw.trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (low === 'escape') return 'Esc';
  if (low === 'spacebar') return 'Space';
  if (s.length === 1) return s.toUpperCase();
  return s;
}

// 按键 → 快捷键条目:按规范名匹配 KEYHINTS.shortcuts(未命中返回 null)
export function resolveShortcut(settings, key) {
  const s = normalizeKeyhintSettings(settings);
  const nk = normalizeKey(key);
  if (!nk) return null;
  for (const entry of s.shortcuts) {
    if (normalizeKey(entry.key) === nk) return entry;
  }
  return null;
}

// 帮助浮层内容(纯数据):{title, mouse[], shortcuts[]} —— 工厂渲染用,node 直接断言
export function buildHelpSections(settings) {
  const s = normalizeKeyhintSettings(settings);
  return {
    title: s.help.title,
    mouse: s.help.mouse.slice(),
    // 展示顺序:先"基础操作 + 多视角"(无 builtin),后"画面效果"(builtin 归集段)
    shortcuts: s.shortcuts.filter((e) => !e.builtin).concat(s.shortcuts.filter((e) => e.builtin)),
  };
}

// 快捷键/提示装配工厂(浏览器):创建提示条 + 帮助浮层 + keydown 监听,返回
// { toggleHelp, openHelp, closeHelp, markInteracted, snapshot } 供 main.js 与自动化钩子。
export function createShortcutHints({ settings, actions = {}, afterAction } = {}) {
  const s = normalizeKeyhintSettings(settings);
  if (!s.enabled) {
    return { toggleHelp() {}, openHelp() {}, closeHelp() {}, markInteracted() {}, updateHighlights() {}, snapshot: () => ({ enabled: false, hasBar: false, helpOpen: false, shortcutCount: s.shortcuts.length, activeHighlights: [] }) };
  }

  // ---------- ① 顶部中央提示条(首次交互后淡隐) ----------
  let bar = null;
  if (s.bar.enabled) {
    bar = document.createElement('div');
    bar.id = 'keyhintbar';
    bar.textContent = s.bar.text;
    bar.style.cssText =
      // T-074:顶部中央已由品牌栏 #brandbar 占用(top:12),提示条下移至其下方(top:54)
      'position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:2;user-select:none;' +
      'pointer-events:none;max-width:82vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
      'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius-sm);' +
      'color:var(--scada-text-dim);font:11px/1.5 var(--scada-font);padding:3px 12px;' +
      'letter-spacing:.5px;opacity:.85;transition:opacity .6s ease;';
    bar.dataset.interacted = '0';
    document.body.appendChild(bar);
  }

  // ---------- ② H 键帮助浮层(居中卡片,默认隐藏) ----------
  const help = buildHelpSections(s);
  const overlay = document.createElement('div');
  overlay.id = 'keyhelp';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;' +
    'background:rgba(6,9,14,.45);';
  // 行带 data-key(规范键名)——T-082:updateHighlights 据此高亮"当前激活"的功能键位
  const rowHtml = (e) => {
    const label = e.label || e.key;
    return '<div data-key="' + normalizeKey(e.key) + '" style="display:flex;gap:10px;align-items:baseline;padding:3px 0;' +
      'border-left:3px solid transparent;padding-left:8px;transition:background .25s ease,border-color .25s ease;">' +
      '<span style="flex:0 0 86px;color:var(--scada-cyan);font:11px var(--scada-mono);letter-spacing:1px;">' + label + '</span>' +
      '<span style="flex:1;color:var(--scada-text);font:12px var(--scada-font);letter-spacing:.5px;">' + e.desc + '</span>' +
      '</div>';
  };
  overlay.innerHTML =
    '<div style="width:420px;max-width:88vw;max-height:80vh;overflow:auto;background:var(--scada-bg-strong);' +
    'border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);box-shadow:var(--scada-shadow);' +
    'padding:14px 18px 16px;">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">' +
    '<b style="color:var(--scada-text-bright);font-size:13px;letter-spacing:2px;">' + help.title + '</b>' +
    '<button data-act="close" title="关闭(Esc)">✕</button>' +
    '</div>' +
    '<div style="color:var(--scada-text-dim);font-size:11px;letter-spacing:2px;margin:8px 0 4px;">鼠标操作</div>' +
    help.mouse.map((m) => '<div style="color:var(--scada-text);font:12px/1.9 var(--scada-font);letter-spacing:.5px;">· ' + m + '</div>').join('') +
    '<div style="color:var(--scada-text-dim);font-size:11px;letter-spacing:2px;margin:10px 0 4px;">快捷键</div>' +
    help.shortcuts.map(rowHtml).join('') +
    '<div style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;margin-top:10px;border-top:1px solid var(--scada-line-soft);padding-top:6px;">' +
    '输入框聚焦时快捷键不响应;点击设备可查看实时参数。高亮条目 = 当前激活的功能。</div>' +
    '</div>';
  document.body.appendChild(overlay);
  overlay.querySelector('[data-act="close"]').style.cssText =
    'background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);color:var(--scada-text);' +
    'font:12px var(--scada-font);padding:1px 8px;border-radius:var(--scada-radius-sm);cursor:pointer;';
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeHelp(); }); // 点背景关闭

  // ---------- ④ 动态高亮(T-082):当前激活的功能键位在帮助浮层中高亮 ----------
  // main.js 每 500ms 汇总各模块状态(导览/剧本/夜景/后处理/相机效果/视角/时钟)传入;
  // 浮层关闭时仅记录,打开时一次性应用 —— 演示者按 H 即见"系统正在跑什么"。
  let activeKeys = [];
  function applyHighlights() {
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
    if (helpOpen) applyHighlights(); // 浮层可见时即时刷新
  }

  let helpOpen = false;
  function openHelp() { if (!helpOpen) { helpOpen = true; overlay.style.display = 'flex'; applyHighlights(); } }
  function closeHelp() { if (helpOpen) { helpOpen = false; overlay.style.display = 'none'; } }
  function toggleHelp() { if (helpOpen) closeHelp(); else openHelp(); }

  // ---------- ③ keydown 监听(输入框守卫 + 键位解析 + 动作分发) ----------
  addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return; // 打字不误触
    const entry = resolveShortcut(s, e.key);
    if (!entry) return;
    if (entry.builtin) return; // 既有键(P/B/O/T/V/F/N)由各自模块处理,这里仅帮助归集
    if (entry.act === 'help') { // H / Esc:帮助开关(Esc 时关闭;退镜头动作在 main.js 既有监听)
      if (e.key === 'Escape' || normalizeKey(e.key) === 'Esc') { if (helpOpen) closeHelp(); else return; }
      else toggleHelp();
      e.preventDefault();
      return;
    }
    if (entry.act && typeof actions[entry.act] === 'function') { actions[entry.act](); }
    else if (entry.view && typeof actions.flyTo === 'function') { actions.flyTo(entry.view); }
    else { return; }
    if (e.key === ' ') e.preventDefault(); // 空格防页面滚动(overflow:hidden 兜底)
    // 已处理按键后 blur 掉焦点按钮 —— 否则空格会同时"再点一次"刚点击过的控制台按钮(双触发)
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
    if (afterAction) afterAction(); // 时钟/镜头类操作后立即同步控制台 UI(暂停时节流不跑)
  });

  // ---------- 首次交互后提示条淡隐(不挡演示画面;按 H 打开帮助可唤起) ----------
  let interacted = false;
  function markInteracted() {
    if (interacted || !bar) return;
    interacted = true;
    bar.dataset.interacted = '1';
    bar.style.opacity = String(s.bar.fadedOpacity);
  }
  document.addEventListener('pointerdown', markInteracted, { once: true, passive: true });
  document.addEventListener('wheel', markInteracted, { once: true, passive: true });

  // 快照(自动化验证:提示条文本/交互淡隐/帮助开关/键位表规模/激活高亮键)
  function snapshot() {
    return {
      enabled: true,
      hasBar: !!bar,
      barText: bar ? bar.textContent : '',
      faded: interacted,
      helpOpen,
      shortcutCount: s.shortcuts.length,
      builtinCount: s.shortcuts.filter((e) => e.builtin).length,
      activeHighlights: activeKeys.slice(), // T-082:当前高亮键位(探针独立断言)
    };
  }

  return { toggleHelp, openHelp, closeHelp, markInteracted, updateHighlights, snapshot };
}
