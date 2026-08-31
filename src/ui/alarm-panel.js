// 报警面板(T-050,M5 数据驾驶舱第五任务):SCADA 风格报警列表(底部中央)
// 布局:工业深色风(与 KPI/产线看板/时钟条同系列),底部中央常驻:
//       标题行 = ⚠ 报警系统 · ALARM + [全部确认按钮(有未确认时出现)] + 状态徽标;
//       列表区 = 最近 6 条报警,每行:
//         [HH:MM:SS 仿真时间] [级别灯] [设备名] [报警内容] [定位] [确认按钮];
//       事件生命周期视觉:
//         active(产生)→ 红灯快速闪烁 + 红字 + "确认"按钮;
//         acked(已确认)→ 黄灯 + 黄字 + "已确认"标签;
//         resolved(自动恢复)→ 灰灯 + 灰字(进历史,不再醒目)。
// 交互:setAckHandler(fn) 注册确认回调(id → AlarmCenter.ack);
//      setAckAllHandler(fn) 注册全部确认回调(T-090,→ AlarmCenter.ackAll:
//      GB/T 25000.51 操作效率 —— 多条未确认报警一键批量确认,免逐条重复操作);
//      setLocateHandler(fn) 注册定位回调(T-088,devKey → 聚焦关联设备:
//      GB/T 25000.51 可操作性/操作效率 —— 报警不只提示,一键直达报警设备);
//      refresh(snap) 由主循环 0.25s 节流调用(列表/徽标实时刷新)。
// 语义:无报警时徽标绿色"运行正常";有未确认报警时徽标红色闪烁(异常闪烁);
// 样式走 T-054 统一主题变量(var(--scada-*),唯一数据源 config/ui-theme.js)。
// V2-03 报警面板移到顶右横幅区(最高优先级信息置顶):从底部中央改为顶部右侧横幅,
// 不再与底部 dock 争抢,符合 ISA-101「集中警报 + 高优先级置顶」惯例;顶部中央留给品牌栏/上下文条。
// 纯函数供 node 断言(P0 度量:顶右锚定 + 不与 dock 同区)。
export function buildAlarmPlacement() {
  return {
    top: 56,       // 顶部固定,避开品牌栏(top:12)/提示条(top:54)
    right: 12,     // 顶右锚点
    zIndex: 5,     // 高于边缘栏(4)/设备面板(3),低于上下文条(7)/模态(20)
    width: 520,
    maxWidth: '72vw',
    maxHeight: 'calc(100vh - 56px)',
  };
}
export function buildAlarmCssText() {
  const p = buildAlarmPlacement();
  return (
    'position:fixed;top:' + p.top + 'px;right:' + p.right + 'px;z-index:' + p.zIndex + ';' +
    'width:' + p.width + 'px;max-width:' + p.maxWidth + ';max-height:' + p.maxHeight + ';user-select:none;' +
    'display:flex;flex-direction:column;overflow:hidden;' +
    'background:var(--scada-bg-strong);border:1px solid var(--scada-line-strong);border-radius:var(--scada-radius);' +
    'padding:6px 10px 7px;color:var(--scada-text);font:12px var(--scada-font);' +
    'letter-spacing:.5px;box-shadow:var(--scada-shadow);'
  );
}

export function createAlarmPanel() {
  const root = document.createElement('div');
  root.id = 'alarmpanel';
  root.style.cssText = buildAlarmCssText();
  root.innerHTML =
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;">' +
    '<span style="color:var(--scada-orange);font-weight:600;letter-spacing:1px;">⚠ 报警系统</span>' +
    '<span style="color:var(--scada-text-faint);font-size:10px;letter-spacing:2px;">ALARM</span>' +
    '<span id="alallslot" style="margin-left:auto;display:flex;align-items:center;gap:8px;"></span>' +
    '<span id="albadge" style="display:flex;align-items:center;gap:5px;' +
    'font-size:11px;color:var(--scada-green-bright);">● 运行正常</span>' +
    '</div>' +
    '<div id="allist" style="border-top:1px solid var(--scada-line-soft);padding-top:4px;' +
    'min-height:20px;overflow-y:auto;flex:1 1 auto;"></div>';
  document.body.appendChild(root);

  const cs = document.createElement('style');
  cs.textContent =
    '#alarmpanel .al-row{display:flex;align-items:center;gap:7px;line-height:2;font-size:11px;}' +
    '#alarmpanel .al-t{color:var(--scada-text-faint);font-family:var(--scada-mono);font-size:10px;flex:none;}' +
    '#alarmpanel .al-dot{width:7px;height:7px;border-radius:50%;flex:none;}' +
    '#alarmpanel .al-dot.active{animation:alarmBlink .7s steps(2,start) infinite;}' +
    '#alarmpanel .al-n{color:var(--scada-text-dim);font-size:10px;flex:none;}' +
    '#alarmpanel .al-x{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '#alarmpanel .al-ack,#alarmpanel .al-loc,#alarmpanel .al-all{flex:none;background:var(--scada-btn-bg);border:1px solid var(--scada-btn-border);' +
    'color:var(--scada-text);font:10px var(--scada-font);padding:0 7px;border-radius:3px;cursor:pointer;line-height:1.8;}' +
    '#alarmpanel .al-ack:hover{background:var(--scada-btn-hover);color:#fff;}' +
    '#alarmpanel .al-loc{color:var(--scada-cyan);}' +
    '#alarmpanel .al-loc:hover{background:rgba(84,198,255,.18);border-color:var(--scada-cyan);color:var(--scada-cyan);}' +
    // T-090 全部确认(标题行批量按钮,绿色强调 = 确认语义;有未确认报警才出现)
    '#alarmpanel .al-all{color:var(--scada-green-bright);padding:0 9px;}' +
    '#alarmpanel .al-all:hover{background:rgba(47,174,94,.18);border-color:var(--scada-green-bright);color:var(--scada-green-bright);}' +
    '#alarmpanel .al-tag{flex:none;color:var(--scada-text-faint);font-size:9px;letter-spacing:1px;}' +
    '@keyframes alarmBlink{0%,100%{opacity:1}50%{opacity:.15}}' +
    '@keyframes alarmBadgeBlink{0%,100%{opacity:1}50%{opacity:.45}}';
  document.head.appendChild(cs);

  const badge = root.querySelector('#albadge');
  const list = root.querySelector('#allist');
  const allSlot = root.querySelector('#alallslot');
  let ackHandler = null;
  let ackAllHandler = null;
  let locateHandler = null;

  // 仿真时间(秒) → "HH:MM:SS"(与时钟条 fmtClock 同格式,报警产生时刻展示)
  function fmtClock(sec) {
    const s = Math.floor(sec % 60);
    const m = Math.floor(sec / 60) % 60;
    const h = Math.floor(sec / 3600);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // 渲染(snap 来自 AlarmCenter.snapshot()):徽标 + 最近列表(每次全量重建,
  // 行数 ≤ listMax 开销可忽略;active 行红灯闪烁 + 确认按钮)
  function refresh(snap) {
    if (!snap) return;
    // 标题行"全部确认"(T-090):有未确认报警(active+acked)时出现,一键全转 acked
    // —— GB/T 25000.51 操作效率:多条报警免逐条点击确认(SCADA 标准批量操作)
    const unacked = snap.active + snap.acked;
    if (snap.active > 0) {
      allSlot.innerHTML =
        '<button class="al-all" data-tip="一键确认全部报警" title="一键确认全部报警(批量操作)">全部确认</button>';
      allSlot.querySelector('.al-all').addEventListener('click', () => {
        if (ackAllHandler) ackAllHandler();
      });
    } else {
      allSlot.innerHTML = '';
    }
    // 徽标:有未确认报警 → 红色"⚠ 活跃 N"(闪烁);无 → 绿色"运行正常"
    if (unacked > 0) {
      badge.innerHTML =
        '<i style="width:7px;height:7px;border-radius:50%;background:var(--scada-red);' +
        'box-shadow:0 0 6px var(--scada-red);animation:alarmBadgeBlink .8s steps(2,start) infinite;display:inline-block;"></i>' +
        `<b style="color:var(--scada-red);">⚠ 活跃 ${snap.active} · 待处理 ${unacked}</b>`;
      badge.style.color = 'var(--scada-red)';
    } else {
      badge.innerHTML = '<i style="width:7px;height:7px;border-radius:50%;background:var(--scada-green-bright);' +
        'box-shadow:0 0 6px var(--scada-green-bright);display:inline-block;"></i> 运行正常';
      badge.style.color = 'var(--scada-green-bright)';
    }
    // 列表:最近事件(active 红闪 / acked 黄 / resolved 灰,时间倒序)
    list.innerHTML = '';
    if (!snap.events.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:var(--scada-text-faint);font-size:11px;line-height:2;text-align:center;';
      empty.textContent = '暂无报警记录';
      list.appendChild(empty);
      return;
    }
    for (const e of snap.events) {
      const row = document.createElement('div');
      row.className = 'al-row';
      const dotColor = e.state === 'resolved' ? 'var(--scada-text-faint)' : e.level === 'alarm' ? 'var(--scada-red)' : 'var(--scada-yellow)';
      const txtColor = e.state === 'resolved' ? 'var(--scada-text-faint)' : e.level === 'alarm' ? 'var(--scada-red-soft)' : 'var(--scada-yellow)';
      const dotAnim = e.state === 'active' ? 'alarmBlink .7s steps(2,start) infinite' : 'none';
      // T-088 定位按钮:每行可一键聚焦报警关联设备(关联设备缺省时省略)
      const locBtn = e.device
        ? `<button class="al-loc" data-tip="定位报警设备" title="定位报警设备(聚焦 3D 场景)">定位</button>`
        : '';
      row.innerHTML =
        `<span class="al-t">${fmtClock(e.time)}</span>` +
        `<i class="al-dot ${e.state}" style="background:${dotColor};box-shadow:0 0 5px ${dotColor};animation:${dotAnim}"></i>` +
        `<span class="al-n">${e.name}</span>` +
        `<span class="al-x" style="color:${txtColor};">${e.text}</span>` +
        locBtn +
        (e.state === 'active'
          ? '<button class="al-ack" title="确认报警">确认</button>'
          : e.state === 'acked'
            ? '<span class="al-tag">已确认</span>'
            : '');
      if (e.state === 'active') {
        row.querySelector('.al-ack').addEventListener('click', () => {
          if (ackHandler) ackHandler(e.id);
        });
      }
      if (locBtn) {
        row.querySelector('.al-loc').addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (locateHandler && e.device) locateHandler(e.device);
        });
      }
      list.appendChild(row);
    }
  }

  function setAckHandler(fn) {
    ackHandler = fn;
  }

  // T-090 注册全部确认回调:→ AlarmCenter.ackAll(批量操作)
  function setAckAllHandler(fn) {
    ackAllHandler = fn;
  }

  // T-088 注册定位回调:devKey → 聚焦关联设备(main.js 注入 selectDevice + focus)
  function setLocateHandler(fn) {
    locateHandler = fn;
  }

  return { root, refresh, setAckHandler, setAckAllHandler, setLocateHandler };
}
