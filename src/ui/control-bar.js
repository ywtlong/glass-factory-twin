// 统一控制栏(T-138 浮窗重调):把演示控制台(#clockbar)与 5 条控制条(后期效果/相机效果/
// 多视角/日景夜景/性能)合并为一个可收起的底部控制栏 #controlbar,内部按功能分三组:
//   · 演示组(#clockbar):播放/暂停 · 1x/5x/30x · 重置 · 剧本 · 音效 · 全屏
//   · 视角组(#cb-view):相机复位(home) · 自动导览(tour) · 全流程跟随(follow) · 多视角(#viewpresetbar 1-4)
//   · 画面组:后期效果(#postfxbar P/B/O/T) · 相机效果(#camerafxbar V/F) · 模式(#daynightbar N) · 性能(#qualitybar)
// 设计:保留原元素 id 与 data-* 属性(探针选择器和既有接线零改动);相机类操作从 4 处碎片
//   收拢到视角组,消除"散落"重复;P/B/O/T/V/F/N 快捷键原由各自模块处理,现统一收归本栏;
//   纯逻辑(collectHomeView/fmtClock)与 DOM 装配分离;暴露 syncUI/resetView/snapshot 兼容
//   window.__DEMOCONSOLE__,并新增 syncPostFX/syncCameraFX/syncViewPreset/syncDayNight/syncQuality
//   供外部(keydown/主循环)调用。
export function collectHomeView(camera, controls) {
  return {
    position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
    target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
  };
}

export function fmtClock(sec) {
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 控制栏样式(唯一数据源,纯函数 node 可测)。
// U-11-10:窄视口(≤640px)下「画面」组(#cb-auxwrap)默认收起,仅核心(演示/视角)常驻,
// 「更多 ▼」(#cb-more)按钮出现;点击切换 .cb-aux-open 经弹层展开次要控件,
// 避免底部 dock 换行挤压 3D 场景。默认(宽屏)行为不变。
export function buildControlBarCss() {
  return (
    // O-01 触控目标治理(GB/T 25000.51 易用性 / WCAG 2.5.5):原按钮实测高 27 px,
    //   28/28 全部低于 44 px 建议值。用 min-height 提升点击目标而不改 padding/字宽,
    //   保证按钮**宽度不变**(底部 dock 已占满 1416 px,变宽会引发换行挤压 3D 场景);
    //   inline-flex 使文字在增高的按钮内垂直居中,视觉结构不换骨。
    '#controlbar button{background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);' +
    'color:var(--scada-text);font:12px var(--scada-font);padding:3px 10px;min-height:44px;' +
    'box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;' +
    'border-radius:var(--scada-radius-sm);cursor:pointer;letter-spacing:.5px;line-height:1.6;}' +
    '#controlbar button:hover{background:var(--scada-btn-hover);}' +
    '#controlbar button.on{background:var(--scada-orange);border-color:var(--scada-orange);color:#141a22;font-weight:600;}' +
    '#controlbar button.armed{background:var(--scada-red);border-color:var(--scada-red);color:#fff;font-weight:600;}' +
    '#controlbar button.off{opacity:.45;}' +
    '#controlbar.collapsed .cb-body{display:none;}' +
    // P0-2 视口钳制:cb-body 换行时总宽不得超过视口(容器 max-width 已由 bottomdock 钳制,
    // 这里让 body 自身也限宽,组内条目 min-width:0 允许收缩,防止 max-content 撑破视口左缘)
    '#controlbar .cb-body{max-width:calc(100vw - 24px);min-width:0;}' +
    '#controlbar .cb-body>*{min-width:0;}' +
    // U-11-10:窄视口单行化
    '#controlbar .cb-more{display:none;}' +
    '@media (max-height:640px){' +
    '#controlbar #cb-auxwrap{display:none;}' +
    '#controlbar.cb-aux-open #cb-auxwrap{position:absolute;bottom:calc(100% + 8px);' +
    'left:50%;transform:translateX(-50%);background:var(--scada-bg);border:1px solid var(--scada-line-strong);' +
    'border-radius:var(--scada-radius);padding:8px 10px;box-shadow:var(--scada-shadow);z-index:5;' +
    'display:flex;flex-direction:column;gap:6px;align-items:center;}' +
    '#controlbar .cb-more{display:inline-flex;}' +
    '}' +
    // O-01:触摸/投屏触控设备补齐水平目标尺寸(桌面鼠标态宽度不变,避免 dock 换行)
    '@media (pointer:coarse){#controlbar button{min-width:44px;}}'
  );
}

function mkBtn(act, label, tip) {
  return `<button data-act="${act}" data-tip="${tip}" aria-label="${tip}">${label}</button>`;
}
function mkFx(fx, label, tip) {
  return `<button data-fx="${fx}" data-tip="${tip}">${label}</button>`;
}

export function createControlBar({ clock, camera, controls, homeView, tour, follow, followFlowCfg, viewPresets, deviceFocus, script, sound, postfx, cameraFX, dayNight, quality } = {}) {
  const home = homeView || collectHomeView(camera, controls);

  const root = document.createElement('div');
  root.id = 'controlbar';
  root.style.cssText =
    'position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:4;' +
    'user-select:none;max-width:calc(100vw - 16px);min-width:0;';
  root.innerHTML =
    '<div class="cb-head" style="display:flex;align-items:center;justify-content:space-between;gap:10px;' +
    'background:var(--scada-bg);border:1px solid var(--scada-line);border-radius:var(--scada-radius);' +
    'padding:2px 10px;cursor:pointer;pointer-events:auto;">' +
    '<span style="color:var(--scada-text-soft);font:600 11px/1.3 var(--scada-font);letter-spacing:2px;">控制栏</span>' +
    '<span style="display:flex;align-items:center;gap:8px;">' +
    '<button id="cb-more" class="cb-more" data-tip="展开/收起次要控件(后期/相机/模式/性能)" title="展开/收起次要控件" ' +
    'style="background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);color:var(--scada-text);' +
    // O-01 附带修复:按钮标签里写死的内联隐藏样式会压过 @media 里的 .cb-more{display:inline-flex},
    //   导致窄视口下「更多 ▼」永远不出现。显示与否统一交回 buildControlBarCss()。
    'font:11px var(--scada-font);padding:1px 8px;border-radius:var(--scada-radius-sm);cursor:pointer;line-height:1.5;">更多 ▼</button>' +
    '<span class="cb-caret" style="color:var(--scada-text-faint);font:11px/1 var(--scada-font);transition:transform .18s ease;">▾</span>' +
    '</span>' +
    '</div>' +
    '<div class="cb-body" style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;row-gap:4px;' +
    'align-items:flex-end;margin-top:4px;pointer-events:auto;"></div>';

  const body = root.querySelector('.cb-body');
  const head = root.querySelector('.cb-head');
  const caret = root.querySelector('.cb-caret');
  head.addEventListener('click', () => {
    const c = root.classList.toggle('collapsed');
    caret.style.transform = c ? 'rotate(-90deg)' : '';
    body.style.display = c ? 'none' : 'flex';
  });
  // U-11-10:「更多 ▼」切换次要控件(画面组)弹层;阻止冒泡到 head 折叠逻辑
  const cbMore = root.querySelector('#cb-more');
  if (cbMore) cbMore.addEventListener('click', (e) => {
    e.stopPropagation();
    root.classList.toggle('cb-aux-open');
  });

  // O-03:O-01 把按钮提升到 44px 后底部 dock 由 153→186px,压缩组内间距与内边距
  //   回收约 18px(不改字号、不删控件、不动分组结构),使四条带回到 ISA-101 目标区间。
  function sub(id, label) {
    const d = document.createElement('div');
    d.id = id;
    d.style.cssText = 'background:var(--scada-bg);border:1px solid var(--scada-line);' +
      'border-radius:var(--scada-radius);padding:4px 8px;font:12px/1.4 var(--scada-font);' +
      'color:var(--scada-text);letter-spacing:.5px;display:flex;gap:6px;align-items:center;';
    if (label) {
      const l = document.createElement('span');
      l.style.cssText = 'color:var(--scada-text-dim);font-size:11px;';
      l.textContent = label;
      d.appendChild(l);
    }
    return d;
  }
  function group(title) {
    const g = document.createElement('div');
    g.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
    const t = document.createElement('div');
    t.style.cssText = 'color:var(--scada-text-faint);font-size:10px;letter-spacing:3px;text-align:center;';
    t.textContent = title;
    g.appendChild(t);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;align-items:flex-end;';
    g.appendChild(row);
    return { g, row };
  }

  // 演示组
  const gDemo = group('演示');
  const clk = sub('clockbar');
  clk.innerHTML +=
    '<div id="clocktime" style="color:var(--scada-cyan);font:13px/1.7 var(--scada-mono);letter-spacing:1px;' +
    'text-shadow:0 0 6px rgba(143,208,255,.35);min-width:62px;text-align:right;">00:00:00</div>' +
    '<span id="pausetag" hidden style="color:#e8943f;background:rgba(214,116,45,.14);border:1px solid rgba(214,116,45,.55);' +
    'border-radius:4px;padding:1px 7px;font:10px/1.6 var(--scada-font);letter-spacing:1px;white-space:nowrap;">⏸ 已暂停</span>' +
    mkBtn('toggle', '⏸', '播放 / 暂停(空格)') +
    mkBtn('1x', '1x', '实时 1 倍速') + mkBtn('5x', '5x', '5 倍快进') + mkBtn('30x', '30x', '30 倍快进') +
    mkBtn('reset', '↺', '重置(回到开场状态,R)') + mkBtn('script', '剧本', '生产演示剧本(Q)') +
    mkBtn('sound', '音效', '按钮音效开关') + mkBtn('fullscreen', '⛶', '全屏演示(F11)');
  gDemo.row.appendChild(clk);
  body.appendChild(gDemo.g);

  // 视角组
  const gView = group('视角');
  const cbView = sub('cb-view');
  cbView.innerHTML += mkBtn('home', '⌂', '相机复位(回到初始鸟瞰视角)') +
    mkBtn('tour', '导览', '自动导览(E)') + mkBtn('follow', '跟随', '全流程跟随演示(G)');
  gView.row.appendChild(cbView);
  const vp = sub('viewpresetbar');
  // viewPresets 暴露的是快照接口 snapshot().presets(createViewPresets 不挂 .presets 属性),
  // 这里经快照取预设清单生成 1-4 飞往按钮(T-138 修正:此前误用 .presets 导致按钮缺失)
  if (viewPresets && viewPresets.snapshot) {
    const vps = viewPresets.snapshot().presets || [];
    if (vps.length) {
      vp.innerHTML += vps.map((p) =>
        `<button data-view="${p.id}" data-tip="飞往「${p.name}」讲解机位(1-4)">${p.name}</button>`).join('');
    }
  }
  gView.row.appendChild(vp);
  body.appendChild(gView.g);

  // 画面组
  const gFx = group('画面');
  const fx = sub('postfxbar');
  fx.innerHTML += '<span style="color:var(--scada-text-dim);font-size:11px;">后期</span>' +
    mkFx('master', '开', '后期总开关(P)') + mkFx('bloom', '辉光', '辉光 Bloom(B)') +
    mkFx('ssao', '环境遮蔽', '环境光遮蔽 GTAO(O)') + mkFx('taa', 'TAA', '时间抗锯齿(T)');
  gFx.row.appendChild(fx);
  const cfx = sub('camerafxbar');
  cfx.innerHTML += '<span style="color:var(--scada-text-dim);font-size:11px;">相机</span>' +
    mkFx('vignette', '暗角', '暗角(V)') + mkFx('bokeh', '景深', '景深 Bokeh(F)');
  gFx.row.appendChild(cfx);
  const dn = sub('daynightbar');
  dn.innerHTML += '<span style="color:var(--scada-text-dim);font-size:11px;">模式</span>' +
    '<button id="dntoggle" data-mode="day" data-tip="日景/夜景切换(N)">日景</button>';
  gFx.row.appendChild(dn);
  const qb = sub('qualitybar');
  qb.innerHTML += '<span style="color:var(--scada-text-dim);font-size:11px;">性能</span>' +
    '<button data-q="high" data-tip="高档:全特效+4096 阴影(默认)">高</button>' +
    '<button data-q="medium" data-tip="中档:阴影降 2048+关环境遮蔽">中</button>' +
    '<button data-q="low" data-tip="低档:1x 渲染+关阴影/后处理/暗角">低</button>';
  gFx.row.appendChild(qb);
  // U-11-10:「画面」组(后期/相机/模式/性能)为次要控件,包进 #cb-auxwrap,
  // 窄视口(≤640px)下默认收起,经「更多 ▼」弹层展开,避免底部 dock 换行挤压场景
  const auxwrap = document.createElement('div');
  auxwrap.id = 'cb-auxwrap';
  auxwrap.className = 'cb-aux';
  auxwrap.appendChild(gFx.g);
  body.appendChild(auxwrap);

  // 剧本/跟随字幕条(归入演示组)
  const scriptnote = document.createElement('div');
  scriptnote.id = 'scriptnote'; scriptnote.hidden = true;
  scriptnote.style.cssText = 'color:var(--scada-cyan);background:rgba(143,208,255,.08);' +
    'border:1px solid rgba(143,208,255,.22);border-radius:4px;padding:2px 8px;margin-top:5px;' +
    'font:10px/1.5 var(--scada-font);letter-spacing:.5px;max-width:470px;overflow:hidden;' +
    'text-overflow:ellipsis;white-space:nowrap;text-align:left;';
  const flownote = document.createElement('div');
  flownote.id = 'flownote'; flownote.hidden = true;
  flownote.style.cssText = scriptnote.style.cssText;
  clk.appendChild(scriptnote); clk.appendChild(flownote);

  const cs = document.createElement('style');
  cs.textContent = buildControlBarCss();
  document.head.appendChild(cs);
  document.body.appendChild(root);

  // ---------- 点击分发 ----------
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.act) handleAct(btn);
    else if (btn.dataset.fx) handleFx(btn);
    else if (btn.dataset.cfx) handleCfx(btn);
    else if (btn.dataset.view) handleView(btn);
    else if (btn.dataset.mode) handleMode(btn);
    else if (btn.dataset.q) handleQ(btn);
    syncUI();
  });

  function handleAct(btn) {
    const act = btn.dataset.act;
    if (act === 'toggle') clock.togglePause();
    else if (act === '1x' || act === '5x' || act === '30x') clock.setSpeed(Number(act.replace('x', '')));
    else if (act === 'reset') { if (resetArmed) { disarmReset(btn); doReset(); } else armReset(btn); }
    else if (act === 'home') resetView();
    else if (act === 'tour') { if (tour) tour.toggle(); }
    else if (act === 'follow') { if (tour) tour.stop(); if (follow) follow.toggle(); }
    else if (act === 'script') { if (script) script.toggle(); }
    else if (act === 'sound') { if (sound) sound.toggle(); }
    else if (act === 'fullscreen') toggleFullscreen();
  }
  function handleFx(btn) {
    const f = btn.dataset.fx; const s = postfx.snapshot();
    if (f === 'master') postfx.setEnabled(!s.enabled);
    else if (f === 'bloom') postfx.setBloom(!s.bloom.enabled);
    else if (f === 'ssao') postfx.setSSAO(!s.ssao.enabled);
    else if (f === 'taa') postfx.setTAA(!s.taa.enabled);
  }
  function handleCfx(btn) {
    const f = btn.dataset.cfx; const s = cameraFX.snapshot();
    if (f === 'vignette') cameraFX.setVignette(!s.vignette.enabled);
    else if (f === 'bokeh') cameraFX.setBokeh(!s.bokeh.enabled);
  }
  function handleView(btn) {
    if (deviceFocus) deviceFocus.stop();
    if (viewPresets) viewPresets.flyTo(btn.dataset.view);
  }
  function handleMode() { if (dayNight) dayNight.toggle(); }
  function handleQ(btn) { if (quality) quality.apply(btn.dataset.q); }

  // ---------- 重置二次确认 ----------
  const RESET_ARM_MS = 2500;
  let resetArmed = false; let resetArmTimer = null;
  function doReset() { clock.reset(); if (script) script.stop(); }
  function armReset(btn) {
    resetArmed = true; btn.classList.add('armed'); btn.dataset.armed = '1';
    btn.textContent = '确认?'; btn.dataset.tip = '再点一次确认重置(2.5 秒后自动取消);键盘 R 一键直达';
    clearTimeout(resetArmTimer);
    resetArmTimer = setTimeout(() => disarmReset(btn), RESET_ARM_MS);
  }
  function disarmReset(btn) {
    resetArmed = false; btn.classList.remove('armed'); btn.dataset.armed = '0';
    btn.textContent = '↺'; btn.dataset.tip = '重置(回到开场状态,R)';
  }

  // ---------- 全屏 ----------
  const FS_TIP = '全屏演示(投影/大屏演示刚需;退出按 Esc)';
  let fsFail = false; let fsTries = 0; let fsFlashTimer = null;
  function fsButton() { return root.querySelector('[data-act="fullscreen"]'); }
  function flashFsFail() {
    fsFail = true; const b = fsButton();
    if (b) { b.textContent = '!'; b.dataset.tip = '当前环境不支持全屏,请按浏览器 F11'; }
    clearTimeout(fsFlashTimer);
    fsFlashTimer = setTimeout(() => { fsFail = false; const bb = fsButton(); if (bb) bb.dataset.tip = FS_TIP; syncUI(); }, 1500);
  }
  function toggleFullscreen() {
    fsTries += 1; const doc = document;
    if (doc.fullscreenElement) { const p = doc.exitFullscreen ? doc.exitFullscreen() : null; if (p && p.catch) p.catch(() => {}); return; }
    const el = doc.documentElement;
    const p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen ? el.webkitRequestFullscreen() : null;
    if (!p || !p.catch) { flashFsFail(); return; }
    p.catch(() => flashFsFail());
  }
  document.addEventListener('fullscreenchange', () => syncUI());

  // ---------- 相机复位 ----------
  function resetView() {
    if (tour) tour.stop();
    if (follow) follow.stop();
    if (viewPresets) viewPresets.stop();
    if (deviceFocus) deviceFocus.stop();
    camera.position.set(home.position.x, home.position.y, home.position.z);
    controls.target.set(home.target.x, home.target.y, home.target.z);
    controls.update();
  }

  // ---------- UI 同步 ----------
  function setOn(el, on) { if (el) { el.classList.toggle('on', !!on); el.classList.toggle('off', !on); } }
  function syncUI() {
    const cur = `${clock.speed}x`;
    const soundOn = !!(sound && sound.snapshot().enabled);
    const fsOn = !!document.fullscreenElement;
    root.querySelectorAll('button').forEach((b) => {
      const act = b.dataset.act;
      const on = act === 'toggle' ? clock.paused : act === 'tour' ? !!(tour && tour.isActive())
        : act === 'follow' ? !!(follow && follow.isActive()) : act === 'script' ? !!(script && script.isActive())
        : act === 'sound' ? soundOn : act === 'fullscreen' ? fsOn
        : act === 'reset' || act === 'home' ? false : act === cur;
      b.classList.toggle('on', on);
      if (act === 'toggle') b.textContent = clock.paused ? '▶' : '⏸';
      if (act === 'fullscreen') b.textContent = fsFail ? '!' : (fsOn ? '⧉' : '⛶');
    });
    const ct = root.querySelector('#clocktime'); if (ct) ct.textContent = fmtClock(clock.simTime);
    const tag = root.querySelector('#pausetag'); if (tag) tag.hidden = !clock.paused;
    if (viewPresets) { const vp = viewPresets.snapshot(); root.querySelectorAll('[data-view]').forEach((b) => setOn(b, b.dataset.view === vp.currentId)); }
    if (postfx) { const s = postfx.snapshot();
      setOn(root.querySelector('[data-fx="master"]'), s.enabled);
      setOn(root.querySelector('[data-fx="bloom"]'), s.bloom.enabled && s.enabled);
      setOn(root.querySelector('[data-fx="ssao"]'), s.ssao.enabled && s.enabled);
      setOn(root.querySelector('[data-fx="taa"]'), s.taa.enabled && s.enabled);
      const m = root.querySelector('[data-fx="master"]'); if (m) m.textContent = s.enabled ? '开' : '关';
    }
    if (cameraFX) { const s = cameraFX.snapshot();
      setOn(root.querySelector('[data-cfx="vignette"]'), s.vignette.enabled);
      setOn(root.querySelector('[data-cfx="bokeh"]'), s.bokeh.enabled);
    }
    if (dayNight) { const s = dayNight.snapshot(); const btn = root.querySelector('#dntoggle');
      if (btn) { btn.dataset.mode = s.mode; btn.textContent = s.mode === 'night' ? '夜景' : '日景'; setOn(btn, s.mode === 'night'); } }
    if (quality) { const c = quality.snapshot().current; root.querySelectorAll('[data-q]').forEach((b) => setOn(b, b.dataset.q === c)); }
    const sn = script && script.snapshot();
    if (scriptnote) { const active = !!(sn && sn.active); scriptnote.hidden = !active; if (active && sn.note) scriptnote.textContent = '▶ ' + sn.note; }
    const fl = follow && follow.snapshot();
    if (flownote) { const active = !!(fl && fl.active); flownote.hidden = !active;
      if (active && fl.segIndex >= 0) { const kf = (followFlowCfg && followFlowCfg.keyframes) || []; const cap = kf[fl.segIndex] && kf[fl.segIndex].caption; if (cap) flownote.textContent = '➤ ' + cap; } }
  }

  function syncPostFX() { if (postfx) { const s = postfx.snapshot();
    setOn(root.querySelector('[data-fx="master"]'), s.enabled);
    setOn(root.querySelector('[data-fx="bloom"]'), s.bloom.enabled && s.enabled);
    setOn(root.querySelector('[data-fx="ssao"]'), s.ssao.enabled && s.enabled);
    setOn(root.querySelector('[data-fx="taa"]'), s.taa.enabled && s.enabled);
    const m = root.querySelector('[data-fx="master"]'); if (m) m.textContent = s.enabled ? '开' : '关'; } }
  function syncCameraFX() { if (cameraFX) { const s = cameraFX.snapshot();
    setOn(root.querySelector('[data-cfx="vignette"]'), s.vignette.enabled);
    setOn(root.querySelector('[data-cfx="bokeh"]'), s.bokeh.enabled); } }
  function syncViewPreset() { if (viewPresets) { const vp = viewPresets.snapshot(); root.querySelectorAll('[data-view]').forEach((b) => setOn(b, b.dataset.view === vp.currentId)); } }
  function syncDayNight() { if (dayNight) { const s = dayNight.snapshot(); const btn = root.querySelector('#dntoggle');
    if (btn) { btn.dataset.mode = s.mode; btn.textContent = s.mode === 'night' ? '夜景' : '日景'; setOn(btn, s.mode === 'night'); } } }
  function syncQuality() { if (quality) { const c = quality.snapshot().current; root.querySelectorAll('[data-q]').forEach((b) => setOn(b, b.dataset.q === c)); } }

  // 快捷键 P/B/O/T/V/F/N(输入框聚焦时不响应;统一收归本栏)
  addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (postfx && ['p', 'b', 'o', 't'].includes(k)) { const b = fxBtn(k); if (b) handleFx(b); syncPostFX(); }
    else if (cameraFX && ['v', 'f'].includes(k)) { const b = cfxBtn(k); if (b) handleCfx(b); syncCameraFX(); }
    else if (dayNight && k === 'n') { dayNight.toggle(); syncDayNight(); }
    else return;
  });
  function fxBtn(k) { const map = { p: 'master', b: 'bloom', o: 'ssao', t: 'taa' }; return root.querySelector(`[data-fx="${map[k]}"]`); }
  function cfxBtn(k) { const map = { v: 'vignette', f: 'bokeh' }; return root.querySelector(`[data-cfx="${map[k]}"]`); }

  syncUI();

  function snapshot() {
    const has = (sel) => !!root.querySelector(sel);
    const sn = script && script.snapshot();
    const fl = follow && follow.snapshot();
    return {
      home, cam: collectHomeView(camera, controls),
      clock: { speed: clock.speed, paused: clock.paused, simTime: clock.simTime },
      buttons: root.querySelectorAll('button').length,
      hasHome: has('[data-act="home"]'), hasTour: has('[data-act="tour"]'),
      hasFollow: has('[data-act="follow"]'), hasScript: has('[data-act="script"]'),
      hasSound: has('[data-act="sound"]'), hasFullscreen: has('[data-act="fullscreen"]'),
      soundOn: !!(sound && sound.snapshot().enabled),
      fullscreenOn: !!document.fullscreenElement ? 1 : 0,
      fsTries, resetArmed: resetArmed ? 1 : 0,
      hasPauseTag: has('#pausetag'),
      pauseTagHidden: (() => { const t = root.querySelector('#pausetag'); return t ? (t.hidden ? 1 : 0) : -1; })(),
      hasScriptNote: has('#scriptnote'),
      scriptNoteHidden: (() => { const n = root.querySelector('#scriptnote'); return n ? (n.hidden ? 1 : 0) : -1; })(),
      scriptNoteText: (() => { const n = root.querySelector('#scriptnote'); return n ? n.textContent : ''; })(),
      hasFlowNote: has('#flownote'),
      flowNoteHidden: (() => { const n = root.querySelector('#flownote'); return n ? (n.hidden ? 1 : 0) : -1; })(),
      flowNoteText: (() => { const n = root.querySelector('#flownote'); return n ? n.textContent : ''; })(),
      hasDemoGroup: has('#clockbar'), hasViewGroup: has('#cb-view'), hasViewPreset: has('#viewpresetbar'),
      hasPostFX: has('#postfxbar'), hasCameraFX: has('#camerafxbar'), hasDayNight: has('#daynightbar'), hasQuality: has('#qualitybar'),
      collapsed: root.classList.contains('collapsed') ? 1 : 0,
    };
  }

  return { root, syncUI, resetView, snapshot, syncPostFX, syncCameraFX, syncViewPreset, syncDayNight, syncQuality };
}
