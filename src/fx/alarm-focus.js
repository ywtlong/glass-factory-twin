// 异常聚焦联动(U-11-09):新报警自动「切镜头 + 高亮设备 + 上下文过滤 + 报警面板展开」。
// 解决 O-15(无异常聚焦:新报警不自动切镜头/隐藏无关,观众可能错过现场报警)。
// 业界对标:SCADA / 数字孪生大屏的"报警自动跳转" —— 新报警即现场位置 + 上下文。
//
// 设计(纯逻辑可测,零 DOM 零 THREE):
//  ① 输入:alarmSnap() 返回 AlarmCenter.snapshot()(events 数组,最新在前);
//  ② 只聚焦 active 且 level=alarm 的报警(warn 警示不抢镜头,避免频繁打断);
//  ③ 指纹去重:"id|state" —— 同一报警只聚焦一次(ack 后不再重复打断);
//  ④ 用户主导:userActed() 后暂停 pauseMs(默认 15s)自动聚焦 —— 用户正在操作时不抢
//     镜头(拖拽/选设备/手动聚焦时由 main.js 调用 userActed());
//  ⑤ 回调注入:onFocusAlarm(ev) 由 main.js 执行实际动作(selectDevice + deviceFocus +
//     panelManager.setContext + 报警面板展开),本模块只编排"何时聚焦谁"。

export function normalizeAlarmFocusOpts(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    pauseMs: Number.isFinite(o.pauseMs) && o.pauseMs >= 0 ? o.pauseMs : 15000,
    // 仅 alarm 级自动聚焦(warn 不抢镜头;留参便于配置调整)
    focusLevels: Array.isArray(o.focusLevels) && o.focusLevels.length
      ? o.focusLevels.map(String) : ['alarm'],
  };
}

export function createAlarmFocus({ alarmSnap, onFocusAlarm, opts, now } = {}) {
  const o = normalizeAlarmFocusOpts(opts);
  const _now = typeof now === 'function' ? now : () => Date.now();
  const focused = new Set(); // "id|state" 指纹(已自动聚焦过的报警不重复打断)
  let pausedUntil = -1; // 真实时间戳:用户操作后的暂停截止

  // 用户主导:手动操作后暂停自动聚焦(拖拽/选设备/手动聚焦/点空白)
  function userActed() { pausedUntil = _now() + o.pauseMs; }

  // 每帧轮询:返回本次聚焦的报警事件(未触发返回 null;node 可测)
  function poll() {
    if (_now() < pausedUntil) return null;
    const snap = alarmSnap ? alarmSnap() : null;
    if (!snap || !Array.isArray(snap.events)) return null;
    for (const ev of snap.events) {
      if (!ev || ev.state !== 'active') continue; // 仅未确认报警
      if (!o.focusLevels.includes(ev.level)) continue; // 仅 alarm 级(警示不抢镜头)
      const fp = `${ev.id}|${ev.state}`;
      if (focused.has(fp)) continue; // 去重:同一报警只聚焦一次
      focused.add(fp);
      if (typeof onFocusAlarm === 'function') onFocusAlarm(ev);
      return ev;
    }
    return null;
  }

  function snapshot() {
    return {
      paused: _now() < pausedUntil,
      pauseMs: o.pauseMs,
      focusedCount: focused.size,
      focusLevels: o.focusLevels.slice(),
    };
  }

  return { poll, userActed, snapshot };
}
