// T-087 按钮音效反馈 + T-097 报警声音 —— 冒烟测试(纯逻辑,零 THREE 零 DOM)
// 覆盖:normalizeSoundSettings 默认/覆盖/非法回退 / buildTonePlan 音型参数 /
//   createSoundFX 惰性 AudioContext(注入假对象)/ 发声一次(振荡器参数核对)/
//   30ms 防抖(快速连点不叠加)/ 开关(setEnabled/toggle)/ 无 createCtx 静默降级 /
//   snapshot 结构(含 ctxReady)+ T-097 报警音(buildAlarmPlan 归一 / alarm 连响 /
//   minGap 防爆音 / 跟随总开关)。
import {
  normalizeSoundSettings, buildTonePlan, normalizeAlarmSettings, buildAlarmPlan, createSoundFX,
} from '../src/fx/sound-fx.js';
import { SOUNDFX, ALARMSOUND } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`  ✗ ${msg}`); }
};

// ① normalizeSoundSettings:缺省回退 / 显式覆盖 / 非法值防御
{
  const n = normalizeSoundSettings();
  ok(n.enabled === true, '缺省 enabled=true(显式 false 才关)');
  ok(n.type === 'click', '缺省 type=click');
  ok(n.freq === 620 && n.dur === 0.06 && n.gain === 0.045 && n.wave === 'square', '缺省音型参数(620Hz/0.06s/0.045/方波)');
  const o = normalizeSoundSettings({ enabled: false, freq: 880, dur: 0.1, gain: 0.02, wave: 'sine' });
  ok(o.enabled === false, '显式 enabled=false 关闭');
  ok(o.freq === 880 && o.dur === 0.1 && o.gain === 0.02 && o.wave === 'sine', '显式覆盖生效');
  const bad = normalizeSoundSettings({ freq: -5, dur: 'x', gain: NaN, wave: '' });
  ok(bad.freq === 620 && bad.dur === 0.06 && bad.gain === 0.045 && bad.wave === 'square', '非法值回退默认(防脏配置)');
}

// ② buildTonePlan:纯函数产物(工厂/探针共用断言,防自描述漂移)
{
  const p = buildTonePlan(SOUNDFX);
  ok(p.wave === 'square' && p.freq > 0 && p.dur > 0 && p.gain > 0, `配置音型参数有效(${JSON.stringify(p)})`);
  const p2 = buildTonePlan({ freq: 440, wave: 'triangle' });
  ok(p2.freq === 440 && p2.wave === 'triangle', '覆盖参数生效');
}

// ③ 假 AudioContext:惰性创建 + 发声一次(振荡器/增益链核对)
function makeFakeCtx() {
  const calls = { osc: 0, oscParams: [] };
  const gainNode = {
    gain: {
      setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {},
    },
    connect: () => dest, disconnect: () => {},
  };
  const dest = { connect: () => dest };
  const osc = {
    type: '', frequency: { value: 0 },
    connect: () => gainNode, start: () => {}, stop: () => {}, onended: null,
    disconnect: () => {},
  };
  return {
    state: 'running', currentTime: 1.0, destination: dest,
    createOscillator: () => { calls.osc += 1; calls.oscParams.push(osc); return osc; },
    createGain: () => gainNode,
    calls,
  };
}

{
  const fc = makeFakeCtx();
  const s = createSoundFX({ createCtx: () => fc, settings: SOUNDFX });
  ok(s.snapshot().ctxReady === false, '初始未创建 AudioContext(惰性)');
  s.click();
  ok(fc.calls.osc === 1, '首次 click 惰性创建并发声一次');
  ok(fc.calls.oscParams[0].frequency.value === SOUNDFX.freq, `振荡器频率 = 配置值(${SOUNDFX.freq}Hz)`);
  ok(fc.calls.oscParams[0].type === SOUNDFX.wave, `振荡器波形 = 配置值(${SOUNDFX.wave})`);
  ok(s.snapshot().ctxReady === true, 'click 后 AudioContext 就绪(ctxReady)');
  // 30ms 防抖:立即再点不叠加
  s.click();
  ok(fc.calls.osc === 1, '30ms 防抖:快速连点不叠加(仍 1 次)');
}

// ④ 开关:setEnabled/toggle 生效(关闭后 click 零发声)
{
  const fc = makeFakeCtx();
  const s = createSoundFX({ createCtx: () => fc, settings: { enabled: false } });
  s.click();
  ok(fc.calls.osc === 0, 'enabled=false 时 click 零发声(总开关生效)');
  ok(s.toggle() === true, 'toggle 开启返回 true');
  s.click();
  ok(fc.calls.osc === 1, 'toggle 开启后 click 发声');
  s.setEnabled(false);
  s.click();
  ok(fc.calls.osc === 1, 'setEnabled(false) 后不再发声');
  ok(s.snapshot().enabled === false, 'snapshot 反映关闭态');
}

// ⑤ 无 createCtx:静默降级不报错(离线/不支持环境)
{
  const s = createSoundFX({ settings: SOUNDFX });
  s.click();
  ok(s.snapshot().ctxReady === false, '无 createCtx 时 click 零操作且不抛错');
}

// ⑥ createCtx 抛异常:降级不崩溃
{
  const s = createSoundFX({ createCtx: () => { throw new Error('no audio'); }, settings: SOUNDFX });
  s.click();
  ok(s.snapshot().ctxReady === false, 'createCtx 抛异常被捕获,静默降级');
}

// ⑦ 配置段与工厂默认一致(参数集中:config 是唯一数据源)
{
  const fromCfg = createSoundFX({ settings: SOUNDFX });
  ok(fromCfg.snapshot().freq === 620 && fromCfg.snapshot().dur === 0.06, 'SOUNDFX 配置段默认音型参数一致');
}

// ⑧ T-097 报警音型:normalizeAlarmSettings 默认/覆盖/非法回退 + buildAlarmPlan 产物
{
  const n = normalizeAlarmSettings();
  ok(n.type === 'alert' && n.freq === 880 && n.dur === 0.22 && n.gap === 0.09 && n.repeat === 3 && n.minGap === 4,
    `报警音型缺省(880Hz/0.22s/间隙0.09/连响3/minGap4,实际 ${JSON.stringify(n)})`);
  const bad = normalizeAlarmSettings({ freq: -1, repeat: 0, minGap: -3, dur: 'x' });
  ok(bad.freq === 880 && bad.repeat === 3 && bad.minGap === 4 && bad.dur === 0.22, '非法值回退默认(防御脏配置)');
  const p = buildAlarmPlan(ALARMSOUND);
  ok(p.wave === 'square' && p.freq === ALARMSOUND.freq && p.repeat === ALARMSOUND.repeat && p.gain > 0,
    `ALARMSOUND 配置段报警音型参数一致(${JSON.stringify(p)})`);
}

// ⑨ T-097 alarm():三连短鸣(Web Audio 排程)+ minGap 防爆音 + 振荡器频率核对
{
  const fc = makeFakeCtx();
  const s = createSoundFX({ createCtx: () => fc, settings: SOUNDFX, alarmSettings: ALARMSOUND });
  ok(s.snapshot().alarm && s.snapshot().alarm.repeat === ALARMSOUND.repeat, 'snapshot 含报警音型参数(alarm.repeat)');
  s.alarm();
  ok(fc.calls.osc === ALARMSOUND.repeat, `alarm 连响 ${ALARMSOUND.repeat} 次(振荡器 ${fc.calls.osc})`);
  ok(fc.calls.oscParams[0].frequency.value === ALARMSOUND.freq, `报警音频率 = 配置值(${ALARMSOUND.freq}Hz)`);
  ok(fc.calls.oscParams[0].type === ALARMSOUND.wave, `报警音波形 = 配置值(${ALARMSOUND.wave})`);
  s.alarm(); // minGap(4s)内重复触发 → 防报警风暴爆音跳过
  ok(fc.calls.osc === ALARMSOUND.repeat, `minGap 防爆音:4s 内重复报警不叠加(仍 ${ALARMSOUND.repeat})`);
}

// ⑩ T-097 alarm() 跟随「音效」总开关:关闭后零发声
{
  const fc = makeFakeCtx();
  const s = createSoundFX({ createCtx: () => fc, settings: { enabled: false }, alarmSettings: ALARMSOUND });
  s.alarm();
  ok(fc.calls.osc === 0, '总开关关闭时 alarm 零发声(报警音跟随音效开关)');
  s.toggle(); // 重新开启
  s.alarm();
  ok(fc.calls.osc === ALARMSOUND.repeat, '总开关开启后 alarm 恢复连响');
}

// ⑪ T-097 alarm() 无 createCtx 静默降级(离线/不支持环境不报错)
{
  const s = createSoundFX({ settings: SOUNDFX, alarmSettings: ALARMSOUND });
  s.alarm();
  ok(s.snapshot().ctxReady === false, '无 createCtx 时 alarm 零操作且不抛错');
}

console.log(`test-sound-fx: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
