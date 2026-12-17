// 报警面板(T-050,M5 数据驾驶舱第五任务):SCADA 风格报警列表(底部中央)
// P1 ⑤b(2026-11-09):告警等级色改由 config/alarm-palette.js 单一事实源派生,
//   本文件与 device-panel.js 报警区不再各自硬编码 var(--scada-*) 等级映射(零视觉变化)。
// 布局:工业深色风(与 KPI/产线看板/时钟条同系列),底部中央常驻:
//       标题行 = ⚠ 报警系统 · ALARM + [全部确认按钮(有未确认时出现)] + 状态徽标;
//       列表区 = 最近 6 条报警,每行:
//         [HH:MM:SS 仿真时间] [级别灯] [设备名] [报警内容] [定位] [确认按钮];
//       事件生命周期视觉(2026-11-09 订正:原注释对「已确认态」的黄色描述与代码不符,
//         代码只判 resolved,已确认态仍沿用等级色 —— 本轮保持行为逐位一致、只订正描述):
//         active(产生)→ 等级本色灯快速闪烁 + 等级色文字 + "确认"按钮;
//         acked(已确认)→ 沿用等级色、停止闪烁 + "已确认"标签;
//         resolved(自动恢复)→ 灰灯 + 灰字(进历史,不再醒目)。
import {
  alarmLevelVar, alarmStateVar, alarmNormalVar,
} from '../config/alarm-palette.js';
// P2 ⑧ 首子项(2026-11-14 22:20):告警优先级分组 + 处置建议改由
// config/alarm-advice.js 单一事实源派生。本层只消费零 DOM 纯函数
// alarmAdviceRowAttrs(e),不自行登记任何分组键或处置文本(防悬空登记值)。
// 与告警等级色层是不同语义层,互不硬对照(见 params §16.5 边界)。
import { alarmAdviceRowAttrs } from '../config/alarm-advice.js';
// P2 ⑧ 第二子项(2026-11-15 18:13):告警去抖(同源抖振聚合显示)改由
// config/alarm-debounce.js 单一事实源派生。本层只消费零 DOM 纯函数,不自行登记
// 窗口 / 计数规则;告警产生·确认·恢复状态机(src/data/alarm.js)逐字节不动,
// 徽标活跃计数、声音、ANDON、3D 报警环口径均保持原值,仅列表显示行数按组收敛。
import {
  debounceAlarmRows, alarmDebounceRowAttrs, alarmDebounceStats,
} from '../config/alarm-debounce.js';
// P2 ⑧ 第三子项(2026-11-15 20:49):按优先级分组重排 + 同组折叠改由
// config/alarm-grouping.js 单一事实源派生。分组键由本层从 alarmAdviceRowAttrs()
// 注入,事实源不 import 任何其它语义层(见 params §16.5 边界);状态机口径不变,
// 折叠摘要可点击展开,确认动作仍覆盖整组 ids。
import {
  groupAlarmRows, alarmGroupSummaryAttrs, alarmGroupingStats, expandAlarmGroup,
} from '../config/alarm-grouping.js';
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
// O-05:原 top:56 与顶部中央提示条 #keyhintbar(top:54,高 25 px)在 1440 视口下
//   实测重叠 805 px²(35×23);下移到 88 px,与提示条留 9 px 净距,同时避开
//   contextbar(top:52),仍满足 ISA-101「高优先级警报置顶」。
export function buildAlarmPlacement() {
  return {
    top: 88,       // 顶部固定,避开品牌栏(top:12)/提示条(top:54~79)/上下文条(top:52)
    right: 12,     // 顶右锚点
    zIndex: 5,     // 高于边缘栏(4)/设备面板(3),低于上下文条(7)/模态(20)
    width: 520,
    maxWidth: '72vw',
    maxHeight: 'calc(100vh - 88px)',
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
    // P1 ⑤b(M2 P2-3 收口):初始徽标内联色同样取自事实源,
    // 避免「初始 DOM 硬编码 + refresh 派生」两处各写一遍(令牌若改会脱钩)。
    '<span id="albadge" style="display:flex;align-items:center;gap:5px;' +
    `font-size:11px;color:${alarmNormalVar()};">● 运行正常</span>` +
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
    // P2 ⑧:优先级分组徽标。统一中性弱色 + 中文文字区分,不新增任何等级色值,
    // 与告警等级色语义层保持独立;完整处置建议由 title / data-advice 承载。
    '#alarmpanel .al-pri{flex:none;font-size:9px;letter-spacing:.5px;color:var(--scada-text-dim);' +
    'border:1px solid var(--scada-line-soft);border-radius:2px;padding:0 3px;cursor:help;}' +
    // P2 ⑧ 去抖:合并计数徽标沿用同一中性弱色,不新增任何等级色值
    '#alarmpanel .al-rep{flex:none;font-size:9px;letter-spacing:.5px;color:var(--scada-text-dim);' +
    'border:1px solid var(--scada-line-soft);border-radius:2px;padding:0 3px;cursor:help;}' +
    // P2 ⑧ 分组折叠摘要:同样沿用中性弱色,点击展开(非快捷键)
    '#alarmpanel .al-more{cursor:pointer;color:var(--scada-text-dim);font-size:10px;}' +
    '#alarmpanel .al-more:hover{color:var(--scada-text);}' +
    '#alarmpanel .al-sum{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '@keyframes alarmBlink{0%,100%{opacity:1}50%{opacity:.15}}' +
    '@keyframes alarmBadgeBlink{0%,100%{opacity:1}50%{opacity:.45}}';
  document.head.appendChild(cs);

  const badge = root.querySelector('#albadge');
  const list = root.querySelector('#allist');
  const allSlot = root.querySelector('#alallslot');
  let ackHandler = null;
  let ackAllHandler = null;
  let locateHandler = null;
  // P2 ⑧ 分组折叠:展开态与最近一次快照留在闭包,摘要行点击后按同快照重绘。
  // 展开态由事实源纯函数 expandAlarmGroup() 派生新 Set,不在此自行登记分组规则。
  let expandedGroups = new Set();
  let lastSnap = null;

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
    lastSnap = snap; // 折叠摘要点击展开后按同一快照重绘,不改动状态机数据
    // P2 ⑧ 去抖:列表按「同源 + 同等级 + 同生命周期态 + 窗口内相邻」聚合显示。
    // 状态机活跃计数 / 徽标 / 声音 / 3D 报警环口径不变;root 两个属性供真机探针取证,
    // 且使 alarmDebounceStats() 成为产品侧真实消费点(非悬空登记值)。
    const stats = alarmDebounceStats(snap.events);
    root.setAttribute('data-debounced', String(stats.suppressed));
    root.setAttribute('data-displayed', String(stats.displayed));
    // P2 ⑧ 第三子项:给每个去抖显示行注入处置分组键,再由事实源重排 / 折叠。
    // root 两属性使 alarmGroupingStats() 成为产品侧真实消费点(防悬空登记值)。
    const debounced = debounceAlarmRows(snap.events).map((g) => ({
      ...g, group: alarmAdviceRowAttrs(g.event).group,
    }));
    const gStats = alarmGroupingStats(debounced, { expanded: expandedGroups });
    root.setAttribute('data-grouped', String(gStats.displayed));
    root.setAttribute('data-collapsed', String(gStats.collapsed));
    const grouped = groupAlarmRows(debounced, { expanded: expandedGroups });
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
    // 徽标:有未确认报警 → 报警级本色"⚠ 活跃 N"(闪烁);无 → 正常态绿"运行正常"
    // P1 ⑤b:两处色值均由 alarm-palette.js 派生,不在渲染层各写一遍 var(--scada-*)
    if (unacked > 0) {
      const alarmVar = alarmLevelVar('alarm', 'dot');
      badge.innerHTML =
        `<i style="width:7px;height:7px;border-radius:50%;background:${alarmVar};` +
        `box-shadow:0 0 6px ${alarmVar};animation:alarmBadgeBlink .8s steps(2,start) infinite;display:inline-block;"></i>` +
        `<b style="color:${alarmVar};">⚠ 活跃 ${snap.active} · 待处理 ${unacked}</b>`;
      badge.style.color = alarmVar;
    } else {
      const normalVar = alarmNormalVar();
      badge.innerHTML = `<i style="width:7px;height:7px;border-radius:50%;background:${normalVar};` +
        `box-shadow:0 0 6px ${normalVar};display:inline-block;"></i> 运行正常`;
      badge.style.color = normalVar;
    }
    // 列表:最近事件(active 红闪 / 已确认态沿用等级色 / resolved 灰,时间倒序)
    // 2026-11-09 M2 P2-4 收口:列表行注释旧版对生命周期态的配色描述与代码、
    //   头注释自相矛盾,现已统一;守卫 ③ 段按全文件扫描复核,不再只查头注释一处。
    list.innerHTML = '';
    if (!snap.events.length) {
      const empty = document.createElement('div');
      // P1 ⑤b:占位文字的弱色同样取自事实源(复用「已恢复/无异常」弱色档),
      // 使 refresh() 渲染体内不再出现任何硬编码 var(--scada-*) 等级色。
      const dimVar = alarmStateVar('resolved', 'warn', 'dot');
      empty.style.cssText = `color:${dimVar};font-size:11px;line-height:2;text-align:center;`;
      empty.textContent = '暂无报警记录';
      list.appendChild(empty);
      return;
    }
    for (const item of grouped) {
      // 同组超过阈值折叠为一条可展开摘要:中文标签 / title / data 全由事实源派生,
      // 标题明载状态机仍保留被折叠事件,不伪装告警总量下降。
      if (item.kind === 'summary') {
        const sm = alarmGroupSummaryAttrs(item);
        const more = document.createElement('div');
        more.className = 'al-row al-more';
        more.setAttribute('data-collapsed', sm.dataCollapsed);
        more.setAttribute('data-group', sm.dataGroup);
        more.innerHTML = `<span class="al-sum" title="${sm.title}">${sm.label} ${sm.group} 告警 · 点击展开</span>`;
        more.addEventListener('click', () => {
          expandedGroups = expandAlarmGroup(expandedGroups, sm.group);
          if (lastSnap) refresh(lastSnap);
        });
        list.appendChild(more);
        continue;
      }
      const grp = item.row;
      const e = grp.event; // 代表事件 = 组内最新一条,后续渲染与改造前逐字一致
      const row = document.createElement('div');
      row.className = 'al-row';
      // P1 ⑤b:等级色 × 生命周期态由单一事实源合成(与改造前逐位一致,零视觉变化)
      const dotColor = alarmStateVar(e.state, e.level, 'dot');
      const txtColor = alarmStateVar(e.state, e.level, 'text');
      const dotAnim = e.state === 'active' ? 'alarmBlink .7s steps(2,start) infinite' : 'none';
      // P2 ⑧:每行挂优先级分组徽标 + 完整处置建议(title 悬停 / data-advice 字段)。
      // 全部由零 DOM 纯函数 alarmAdviceRowAttrs(e) 从单一事实源派生,本层零硬编码。
      const adv = alarmAdviceRowAttrs(e);
      // P2 ⑧ 去抖:合并计数与整组确认 id 均由零 DOM 纯函数派生,本层零硬编码。
      const rep = alarmDebounceRowAttrs(grp);
      row.setAttribute('data-repeat', rep.dataRepeat);
      row.setAttribute('data-group', adv.group);
      // T-088 定位按钮:每行可一键聚焦报警关联设备(关联设备缺省时省略)
      const locBtn = e.device
        ? `<button class="al-loc" data-tip="定位报警设备" title="定位报警设备(聚焦 3D 场景)">定位</button>`
        : '';
      row.innerHTML =
        `<span class="al-pri" data-priority="${adv.group}" data-advice="${adv.advice}" title="${adv.title}">${adv.group}</span>` +
        (rep.repeat > 1 ? `<span class="al-rep" title="${rep.title}">${rep.label}</span>` : '') +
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
          // 合并显示后一次「确认」须覆盖整组事件,避免折叠行只确认代表一条
          if (ackHandler) for (const id of rep.ackIds) ackHandler(id);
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
