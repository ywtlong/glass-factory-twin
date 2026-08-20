// 按钮音效反馈(T-087,附录 A 收官):演示控制台 / 控制条按钮"轻提示音"
// —— 鼠标点击或键盘(回车/空格)激活按钮时给出短促可听确认(GB/T 25000.51
// 可操作性"操作反馈";低音量不干扰演示讲解,30ms 防抖防快速连点爆音)。
// 报警声音(T-097,SCADA 听觉告警标配):新报警产生 → "三连短鸣"告警音
// —— 真实 SCADA/工业组态报警必带听觉告警(工业现场噪声大,单靠面板闪烁与
// 3D 报警环不够),跟随「音效」总开关(演示者关音效即静音),minGap 防报警
// 风暴爆音;音型参数独立集中 config ALARMSOUND 段。
// 设计(与 src/fx/ 其余模块同构:纯函数可测 + 工厂 + 参数集中):
//  - Web Audio 程序化合成(零外部音频资源;无 AudioContext 的环境静默降级不报错);
//  - AudioContext 惰性创建:首次点击时经注入的 createCtx 创建(浏览器自动播放
//    策略下首次点击手势内创建/resume 才出声),node 冒烟不注入 createCtx 即零操作;
//  - 可选开关(setEnabled/toggle):演示控制台「音效」按钮经 main.js 注入控制,
//    报警音与按钮音共用该总开关;
//  - 音型参数集中在 config SOUNDFX / ALARMSOUND 段,模块不感知具体数值
//    (冒烟/探针共用 buildTonePlan / buildAlarmPlan 断言防"自描述与实现漂移")。
export function normalizeSoundSettings(settings) {
  const s = settings || {};
  return {
    enabled: s.enabled !== false, // 显式 false 才关(与 POSTFX 主开关同族语义)
    type: typeof s.type === 'string' && s.type ? s.type : 'click',
    freq: Number.isFinite(s.freq) && s.freq > 0 ? s.freq : 620,
    dur: Number.isFinite(s.dur) && s.dur > 0 ? s.dur : 0.06,
    gain: Number.isFinite(s.gain) && s.gain >= 0 ? s.gain : 0.045,
    wave: typeof s.wave === 'string' && s.wave ? s.wave : 'square',
  };
}

// 音型 → 振荡参数(纯函数,node 可测):click 短促方波"滴"(按钮确认);
// 工厂与探针只读本函数产物
export function buildTonePlan(settings) {
  const s = normalizeSoundSettings(settings);
  return { wave: s.wave, freq: s.freq, dur: s.dur, gain: s.gain };
}

// 报警音型归一(T-097,纯函数,node 可测):alert 三连短鸣(高音方波,SCADA 告警听感)
export function normalizeAlarmSettings(settings) {
  const s = settings || {};
  return {
    enabled: s.enabled !== false, // 参与报警音(实际发声仍受总开关控制,见 alarm())
    type: typeof s.type === 'string' && s.type ? s.type : 'alert',
    freq: Number.isFinite(s.freq) && s.freq > 0 ? s.freq : 880,
    dur: Number.isFinite(s.dur) && s.dur > 0 ? s.dur : 0.22,
    gap: Number.isFinite(s.gap) && s.gap >= 0 ? s.gap : 0.09,
    repeat: Number.isFinite(s.repeat) && s.repeat >= 1 ? Math.floor(s.repeat) : 3,
    gain: Number.isFinite(s.gain) && s.gain >= 0 ? s.gain : 0.055,
    wave: typeof s.wave === 'string' && s.wave ? s.wave : 'square',
    minGap: Number.isFinite(s.minGap) && s.minGap > 0 ? s.minGap : 4,
  };
}

// 报警音型 → 振荡序列参数(纯函数;工厂与探针共用断言防漂移)
export function buildAlarmPlan(settings) {
  const s = normalizeAlarmSettings(settings);
  return { wave: s.wave, freq: s.freq, dur: s.dur, gap: s.gap, repeat: s.repeat, gain: s.gain, minGap: s.minGap };
}

// 音效工厂:createCtx = () => AudioContext(惰性调用,可注入假对象测试;缺省静默)
export function createSoundFX({ createCtx, settings, alarmSettings }) {
  const cfg = normalizeSoundSettings(settings);
  const alarmCfg = normalizeAlarmSettings(alarmSettings);
  let ctx = null; // AudioContext(首次发声惰性创建)
  let enabled = cfg.enabled; // 当前开关(独立于配置默认,运行期可切;报警音共用)
  let lastAt = -Infinity; // 上次按钮音时间戳(30ms 防抖;初始 -∞ 保证"首次点击永不被吞",
  // 防抖只抑制快速连点 —— 进程/页面刚启动 30ms 内的首次点击若用 0 会被误吞,node 冒烟可复现)
  let lastAlarmAt = -Infinity; // 上次报警音时间戳(minGap 防报警风暴爆音;初始 -∞ 首次必响)

  function ensureCtx() {
    if (ctx) return ctx;
    if (typeof createCtx !== 'function') return null;
    try { ctx = createCtx(); } catch { ctx = null; } // 不支持/受限环境静默降级
    return ctx;
  }

  // 播放一次音(快起快落指数包络,无爆音;at 缺省 = 当前时刻,可传未来时刻排程连响)
  function playTone(c, wave, freq, dur, gain, at = null) {
    if (c.state === 'suspended') c.resume(); // 自动播放策略:手势内恢复
    const t0 = at !== null ? at : c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008); // 快起(8ms 防咔哒)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); // 指数衰减收尾
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => { // 播完释放节点,不积压
      try { osc.disconnect(); g.disconnect(); } catch { /* 已释放 */ }
    };
  }

  // 播放一次短促提示音(按钮确认)
  function click() {
    if (!enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastAt < 30) return; // 防抖:快速连点不叠加(演示者操作节奏下不爆音)
    lastAt = now;
    const c = ensureCtx();
    if (!c) return; // 无 AudioContext(node 冒烟 / 离线 / 不支持)零操作
    try {
      const p = buildTonePlan(cfg);
      playTone(c, p.wave, p.freq, p.dur, p.gain);
    } catch { /* 音频异常静默降级(演示不因音效中断) */ }
  }

  // 播放报警告警音(T-097):三连短鸣(Web Audio 排程,零定时器零 GC 压力);
  // 跟随总开关 enabled;minGap 秒内重复触发跳过(防报警风暴爆音);
  // 无用户手势前 AudioContext 未就绪/未恢复 → 静默跳过不报错(演示不因音效中断)
  function alarm() {
    if (!enabled) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastAlarmAt < alarmCfg.minGap * 1000) return;
    lastAlarmAt = now;
    const c = ensureCtx();
    if (!c) return;
    try {
      const p = buildAlarmPlan(alarmCfg);
      const t0 = c.currentTime;
      for (let i = 0; i < p.repeat; i++) {
        playTone(c, p.wave, p.freq, p.dur, p.gain, t0 + i * (p.dur + p.gap));
      }
    } catch { /* 音频异常静默降级 */ }
  }

  function setEnabled(v) { enabled = !!v; }
  function toggle() { enabled = !enabled; return enabled; }
  function snapshot() {
    return { enabled, ctxReady: !!ctx, ...buildTonePlan(cfg), alarm: buildAlarmPlan(alarmCfg) };
  }

  return { click, alarm, setEnabled, toggle, snapshot };
}
