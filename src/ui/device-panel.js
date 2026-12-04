// 设备参数面板(T-049,M5 数据驾驶舱第四任务):点击设备弹出的实时参数面板
// 布局:右侧中部浮动面板(工业深色风,与 KPI/产线看板/时钟条同系列):
//       标题行 = 状态灯(呼吸)+ 设备名 + 组别 + 关闭按钮 ×;
//       参数区 = 每行"中文名(灰)| 实时值+单位(等宽字体,橙/青)"
//       报警区 = 红色报警 / 黄色警示(有报警时显示,可多条);
//       底行   = 运行时间 HH:MM:SS(0.25s 节流跳动,暂停冻结,重置归零)。
// 交互:show(snap) 打开并渲染;refresh(snap) 节流刷新;hide() 关闭;
//      isOpen() 查询状态 —— 主循环节流块仅在打开时刷新(零开销)。
// 视觉:与 T-046 KPI 面板同"深色半透明 + 蓝灰描边 + 橙/红强调"风;
//       样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
//
// U-11-05 3D 锚定(解决 O-06:设备面板与 3D 场景脱节,不跟随):
//   · anchorScreen({x,y,dist}) 由 main.js 每帧调用 —— 把设备世界坐标投影为屏幕
//     坐标传入,面板定位从"固定右侧"改为"跟随设备屏幕位置"(相机旋转/移动跟随);
//   · 相机距离 > maxDist(默认 10m,鸟瞰/拉远)→ 折叠为迷你条(仅状态灯 + 设备名),
//     拉近自动展开 —— 远看设备小,迷你条不遮场景;近看参数全展开;
//   · 设备在视口外 → 屏幕坐标钳制贴边(边缘 12px),保证可点;未锚定(设备不可投影)
//     回退固定右侧中部(原布局,不破坏旧行为)。

// P1 ⑤ 首子项(2026-11-08 23:01 M2 收口):状态灯色由 ISA-101 单一事实源派生,
// 不再消费任意注入 hex(M2 P2-2 DOM 侧);初始灯色不再残留「就绪绿」(M2 P2-8)。
import { hexOfStatus } from '../config/status-palette.js';
// P1 ⑤b(2026-11-09):报警区等级色改由告警等级色单一事实源派生,与 alarm-panel.js 同源
import { alarmLevelVar } from '../config/alarm-palette.js';

// P1 ⑤b / M2 P2-7 收口:报警区单行 HTML 抽为**零 DOM 纯函数**。
// 动因:本轮唯一新增的渲染路径是 refresh() 里的 snap.alerts 分支,而既有
// test-device-anchor.mjs 在 node 下跳过整段 DOM 冒烟(夹具也无 alerts 字段),
// 该分支在 node 回归里从未执行。抽纯函数后可由守卫直接 import 并真实调用,
// 同时由下方 refresh() 消费(非只写不读的死代码)。
export function alertRowHtml(a) {
  const color = alarmLevelVar(a && a.level);
  const text = a && a.text != null ? a.text : '';
  return `<i style="background:${color};box-shadow:0 0 5px ${color};"></i>` +
    `<span style="color:${color};">${text}</span>`;
}

// ---------- U-11-05 3D 锚定样式(纯函数,node 可断言) ----------
// mini 态:远距离(>maxDist)折叠为迷你条 —— 仅状态灯 + 设备名 + 关闭,
// 参数/报警/运行时间/导航/组别隐藏;拉近自动展开(移除类即恢复)。
export function buildDevicePanelAnchorCss() {
  return (
    '#devicepanel.dp-anchored{position:fixed;left:auto;right:auto;top:auto;transform:none;' +
    'transition:left .12s ease,top .12s ease;}' +
    // 迷你态:远看设备小,迷你条不遮场景(宽 150px,只留状态灯+设备名+关闭)
    '#devicepanel.dp-mini{width:150px;}' +
    '#devicepanel.dp-mini #dpdesc,#devicepanel.dp-mini #dpparams,' +
    '#devicepanel.dp-mini #dpalerts,#devicepanel.dp-mini #dpuptime,' +
    '#devicepanel.dp-mini #dpnavprev,#devicepanel.dp-mini #dpnavnext,' +
    '#devicepanel.dp-mini #dpgp{display:none!important;}' +
    '#devicepanel.dp-mini #dpname{max-width:108px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}'
  );
}

// 锚定参数归一(防御非法/残缺配置;供 main.js 传覆盖与 node 断言)
export function normalizeAnchorOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    // 相机距离阈值(米):>maxDist 折叠迷你条;<minDist 隐藏(太近被设备遮挡,无意义)
    maxDist: Number.isFinite(o.maxDist) && o.maxDist > 0 ? o.maxDist : 10,
    minDist: Number.isFinite(o.minDist) && o.minDist > 0 ? o.minDist : 1.2,
    // 屏幕边缘内缩(px):设备投影贴边时保证面板可点
    margin: Number.isFinite(o.margin) && o.margin >= 0 ? o.margin : 12,
  };
}

export function createDevicePanel() {
  const root = document.createElement('div');
  root.id = 'devicepanel';
  root.style.cssText =
    'position:fixed;right:12px;top:50%;transform:translateY(-50%);z-index:3;' +
    'display:none;width:232px;user-select:none;' +
    // T-094 弹出面板视口自适应(GB/T 25000.51 界面美观性/浏览器适配,T-093 视口适配
    // 在"弹出面板"上的互补):窄高视口(设备参数多/报警多/浏览器缩放)面板上下溢出
    // 且不可滚动 → max-height 限高 + overflow-y 滚动;窄宽视口 max-width 防横向溢出
    'max-height:calc(100vh - 40px);max-width:calc(100vw - 24px);overflow-y:auto;' +
    'background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);' +
    'padding:8px 10px 9px;color:var(--scada-text);font:12px var(--scada-font);' +
    'letter-spacing:.5px;box-shadow:var(--scada-shadow);';
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">' +
    '<span id="dplamp" style="width:8px;height:8px;border-radius:50%;background:' + hexOfStatus('idle') + ';' +
    'box-shadow:0 0 6px ' + hexOfStatus('idle') + ';flex:none;"></span>' +
    '<span id="dpname" style="color:var(--scada-text-bright);font-weight:600;letter-spacing:1px;font-size:12px;">设备</span>' +
    '<span id="dpgp" style="color:var(--scada-text-faint);font-size:10px;letter-spacing:1px;">—</span>' +
    // T-101 易用性改进(GB/T 25000.51 操作效率):◀ 上一台 / ▶ 下一台 —— 演示沿
    // 产线讲解时面板内一键切换相邻设备(按厂区空间顺序),无需关闭面板反复漫游
    // 点击;真实 SCADA 设备监控页(WinCC/组态)均有设备切换导航。
    '<span style="margin-left:auto;display:flex;gap:2px;">' +
    '<button id="dpnavprev" title="上一台设备" style="background:none;border:1px solid var(--scada-line);' +
    'border-radius:4px;color:var(--scada-text-dim);font:11px/1 var(--scada-font);cursor:pointer;' +
    'padding:2px 5px;letter-spacing:0;">◀</button>' +
    '<button id="dpnavnext" title="下一台设备" style="background:none;border:1px solid var(--scada-line);' +
    'border-radius:4px;color:var(--scada-text-dim);font:11px/1 var(--scada-font);cursor:pointer;' +
    'padding:2px 5px;letter-spacing:0;">▶</button>' +
    '</span>' +
    '<button id="dpclose" title="关闭" style="background:none;border:none;color:var(--scada-text-faint);' +
    'font:13px var(--scada-font);cursor:pointer;line-height:1;padding:0 2px;">×</button>' +
    '</div>' +
    '<div id="dpstatus" style="font-size:10px;color:var(--scada-text-mid);margin-bottom:4px;">设备状态:待机</div>' +
    '<div id="dpdesc" style="border-top:1px solid var(--scada-line-soft);padding-top:4px;margin-bottom:4px;' +
    'font-size:10px;line-height:1.6;color:var(--scada-text-dim);letter-spacing:.5px;"></div>' +
    '<div id="dpparams" style="border-top:1px solid var(--scada-line-soft);padding-top:5px;margin-bottom:4px;"></div>' +
    '<div id="dpalerts" style="display:none;border-top:1px solid var(--scada-line-soft);padding-top:5px;' +
    'margin-bottom:4px;font-size:11px;line-height:1.7;"></div>' +
    '<div style="border-top:1px solid var(--scada-line-soft);padding-top:5px;color:var(--scada-text-dim);font-size:10px;">' +
    '运行时间 <b id="dpuptime" style="color:var(--scada-cyan);font-family:var(--scada-mono);letter-spacing:1px;">00:00:00</b>' +
    '</div>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#devicepanel .dp-row{display:flex;align-items:center;gap:6px;line-height:1.9;}' +
    '#devicepanel .dp-row .n{color:var(--scada-text-dim);font-size:11px;}' +
    '#devicepanel .dp-row .v{margin-left:auto;color:var(--scada-text-bright);font-family:var(--scada-mono);' +
    'font-size:12px;font-weight:600;letter-spacing:.5px;}' +
    '#devicepanel .dp-row .u{color:var(--scada-text-faint);font-size:10px;width:34px;text-align:right;flex:none;}' +
    '#devicepanel .dp-alert{display:flex;align-items:center;gap:5px;}' +
    '#devicepanel .dp-alert i{width:6px;height:6px;border-radius:50%;flex:none;}' +
    '#devicepanel .dp-close:hover{color:var(--scada-orange);}' +
    // T-101 设备切换导航按钮(◀ ▶):悬停青色高亮(与 SCADA 操作元素同反馈)
    '#devicepanel #dpnavprev:hover,#devicepanel #dpnavnext:hover{color:var(--scada-cyan);' +
    'border-color:var(--scada-cyan);}' +
    // T-085 聚焦讲解高亮:工艺说明行青底呼吸(观众先读工艺再看数据),到达聚焦自动触发
    '#devicepanel .dp-flash{color:var(--scada-cyan)!important;border-radius:3px;padding:3px 5px;margin-left:-5px;margin-right:-5px;' +
    'animation:dpFlash 1.1s ease-in-out infinite;}' +
    '@keyframes dpFlash{0%,100%{background:rgba(90,190,255,.07)}50%{background:rgba(90,190,255,.24)}}' +
    // T-100 易用性改进(GB/T 25000.51 可理解性/反馈及时性):参数值相对上次刷新
    // 变化 → 该行青底高亮 2.5s —— 观众一眼看出"哪项数据在动"(SCADA 数值变化
    // 可感知),而非盯整屏数字对比;暂停时参数冻结 → 无高亮(静止即无变化)
    // 注意:参数行每次刷新全量重建 → 高亮不能走 CSS 动画(重建即重启动画,肉眼
    // 不可见);改用"变化时刻 + 保持窗口"静态底色 + 过渡淡出,刷新频率无关。
    '#devicepanel .dp-chg{background:rgba(90,190,255,.16);border-radius:3px;transition:background .6s ease;}' +
    '@keyframes dplampPulse{0%,100%{opacity:1}50%{opacity:.3}}';
  document.head.appendChild(cs);
  // U-11-05 3D 锚定样式(独立注入,与既有样式同源共存;抽纯函数供 node 断言)
  const acs = document.createElement('style');
  acs.id = 'device-panel-anchor-css';
  acs.textContent = buildDevicePanelAnchorCss();
  document.head.appendChild(acs);

  const paramsHost = root.querySelector('#dpparams');
  const alertsHost = root.querySelector('#dpalerts');
  // T-100 参数变化高亮:上次刷新各参数文本(key → text)为基线,refresh 对比标记变化行;
  // 变化时刻记入 changedAt,保持窗口内持续高亮(行重建不清除),窗口过后自然淡出。
  const CHG_KEEP_MS = 2500; // 高亮保持时长(ms):SCADA 数值变化可感知,又不喧宾夺主
  let lastVals = new Map(); // key → 上次文本(基线)
  let changedAt = new Map(); // key → 最近一次值变化时刻(performance.now)
  let lastDevKey = ''; // 当前面板设备(切换设备 → 清空基线,防跨设备误闪)
  let chgCount = 0; // 高亮触发累计(探针钩子,验证机制时序无关)

  // 秒 → "HH:MM:SS"(与时钟条 fmtClock 同格式,运行时长展示)
  function fmtUptime(sec) {
    const s = Math.floor(sec % 60);
    const m = Math.floor(sec / 60) % 60;
    const h = Math.floor(sec / 3600);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // 渲染(snap 来自 DeviceMonitor.snapshot(devKey)):
  //   标题/组别/状态灯与文本/参数行/报警区/运行时间
  function refresh(snap) {
    if (!snap) return;
    // 切换设备 → 清空变化基线(不同设备参数集不同,防跨设备误闪)
    if (snap.key && snap.key !== lastDevKey) {
      lastVals.clear();
      changedAt.clear();
      lastDevKey = snap.key;
    }
    root.querySelector('#dpname').textContent = snap.name;
    root.querySelector('#dpgp').textContent = snap.group;
    const lamp = root.querySelector('#dplamp');
    // P1 ⑤ 首子项:灯色/描边/状态文本色一律由状态词经单一事实源派生,
    // 不消费 snap.status.color(调用方可注入任意合法 hex → 第 5 种状态色,M2 P2-2)。
    const statusColor = hexOfStatus(snap.status.cls);
    lamp.style.background = statusColor;
    lamp.style.boxShadow = `0 0 6px ${statusColor}`;
    lamp.style.animation = snap.status.cls === 'idle' ? 'none' : 'dplampPulse 1.6s ease-in-out infinite';
    root.querySelector('#dpstatus').textContent = `设备状态:${snap.status.text}`;
    root.querySelector('#dpstatus').style.color = statusColor;
    // 工艺说明(T-081 易用性改进:点设备不仅看数据,还能讲工艺)
    root.querySelector('#dpdesc').textContent = snap.desc ? `工艺 · ${snap.desc}` : '';
    // 参数行(每次全量重建,行数少开销可忽略;文本/值实时跳动)
    paramsHost.innerHTML = '';
    for (const p of snap.params) {
      const row = document.createElement('div');
      row.className = 'dp-row';
      row.innerHTML =
        `<span class="n">${p.name}</span>` +
        `<span class="v">${p.text}</span>` +
        (p.unit ? `<span class="u">${p.unit}</span>` : '');
      // T-100 参数变化高亮:值相对上次刷新不同 → 记录变化时刻(保持窗口内持续
      // 高亮,行重建不清除);首刷(无上次值)/切换设备(基线已清)不标记,防误闪
      const now = performance.now();
      if (lastVals.has(p.key) && lastVals.get(p.key) !== p.text) {
        changedAt.set(p.key, now);
        chgCount += 1;
      }
      lastVals.set(p.key, p.text);
      if (changedAt.has(p.key) && now - changedAt.get(p.key) < CHG_KEEP_MS) row.classList.add('dp-chg');
      paramsHost.appendChild(row);
    }
    // 报警区(无报警隐藏;等级色由 P1 ⑤b 单一事实源派生,与报警面板逐位同源)
    if (snap.alerts && snap.alerts.length) {
      alertsHost.style.display = 'block';
      alertsHost.innerHTML = '';
      for (const a of snap.alerts) {
        const div = document.createElement('div');
        div.className = 'dp-alert';
        div.innerHTML = alertRowHtml(a);
        alertsHost.appendChild(div);
      }
    } else {
      alertsHost.style.display = 'none';
    }
    root.querySelector('#dpuptime').textContent = fmtUptime(snap.uptime);
    // 探针钩子:高亮机制时序无关断言(计数累计 + 保持窗口 + 当前高亮行数)
    window.__DPCHG__ = {
      count: chgCount,
      keepMs: CHG_KEEP_MS,
      nowKeys: Array.from(changedAt.keys()).filter((k) => performance.now() - changedAt.get(k) < CHG_KEEP_MS),
    };
  }

  function show(snap) {
    root.style.display = 'block';
    anchored = true; // U-11-05 打开 → 进入 3D 锚定(跟随设备屏幕投影)
    if (snap) refresh(snap);
  }

  function hide() {
    root.style.display = 'none';
    anchored = false; // U-11-05 关闭 → 退出锚定(回退固定右侧布局)
    root.classList.remove('dp-anchored', 'dp-mini');
  }

  function isOpen() {
    return root.style.display !== 'none';
  }

  // ---------- U-11-05 3D 锚定(每帧由 main.js 驱动) ----------
  // anchored 开关:show() 时开启(跟随设备),hide() 关闭(回退固定右侧)。
  // anchorScreen({x,y,dist}):x/y = 设备世界坐标投影的屏幕像素,dist = 相机距离。
  //   · dist > maxDist → 迷你条;dist < minDist → 隐藏(太近);
  //   · 设备在视口外 → 钳制贴边(margin 内缩),保证可点;
  //   · 未锚定(设备不可投影 / hide 后)→ 回退原固定布局。
  let anchored = false;
  let aOpts = normalizeAnchorOpts();

  function setAnchorOpts(opts) { aOpts = normalizeAnchorOpts(opts); }

  function anchorScreen({ x, y, dist } = {}) {
    if (!anchored || !isOpen()) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return; // 非法投影 → 维持原位
    const d = Number.isFinite(dist) ? dist : Infinity;
    if (d < aOpts.minDist) { root.style.display = 'none'; return; } // 太近 → 隐藏
    root.style.display = 'block';
    root.classList.add('dp-anchored');
    root.classList.toggle('dp-mini', d > aOpts.maxDist); // 远 → 迷你条
    const M = aOpts.margin;
    // 边缘钳制(内缩 margin):设备在屏幕外时贴边,保证面板完整可见可点
    const cx = Math.max(M, Math.min(innerWidth - root.offsetWidth - M, x));
    const cy = Math.max(M, Math.min(innerHeight - root.offsetHeight - M, y));
    root.style.left = `${Math.round(cx)}px`;
    root.style.top = `${Math.round(cy)}px`;
  }

  function anchorSnapshot() {
    return {
      anchored,
      mini: anchored && root.classList.contains('dp-mini'),
      hiddenTooClose: anchored && isOpen() === false && root.style.display === 'none',
      maxDist: aOpts.maxDist,
      minDist: aOpts.minDist,
      margin: aOpts.margin,
    };
  }

  // T-085 聚焦讲解高亮:工艺说明行青底呼吸 dur 毫秒(聚焦飞行到达后自动触发,
  // 幂等:重复调用重置计时;面板关闭/换设备不影响计时,超时自动移除)
  let flashTimer = null;
  function flashDesc(dur) {
    const desc = root.querySelector('#dpdesc');
    if (!desc) return;
    desc.classList.add('dp-flash');
    clearTimeout(flashTimer);
    const ms = Number(dur) > 0 ? Number(dur) : 3000;
    flashTimer = setTimeout(() => desc.classList.remove('dp-flash'), ms);
  }

  // 关闭按钮(点击 × 收起面板)
  root.querySelector('#dpclose').addEventListener('click', (e) => {
    e.stopPropagation();
    hide();
  });

  // T-101 设备切换导航:◀ 上一台 / ▶ 下一台(按厂区空间顺序,main.js 接线
  // selectDeviceNav(dir);dir = -1 上一台 / +1 下一台;未接线时按钮无效果)
  let navCb = null;
  function setNavHandler(cb) {
    navCb = cb;
  }
  root.querySelector('#dpnavprev').addEventListener('click', (e) => {
    e.stopPropagation();
    if (navCb) navCb(-1);
  });
  root.querySelector('#dpnavnext').addEventListener('click', (e) => {
    e.stopPropagation();
    if (navCb) navCb(1);
  });

  return { root, show, hide, refresh, isOpen, flashDesc, setNavHandler, anchorScreen, setAnchorOpts, anchorSnapshot };
}
