// 日景/夜景模式切换冒烟测试(T-063,node 直接跑):node scripts/test-day-night.mjs
// 断言:
//   ① normalizeDayNightSettings:默认值/部分覆盖/非法值防御;
//   ② describeMode('day'):与 ENV 配置逐项一致(单一数据源);
//   ③ describeMode('night'):sky 更暗、主光强度骤降、天窗光收敛、工矿灯增强、IBL 降低、
//     曝光略降;night 段缺省字段回退日景值;
//   ④ easeProgress:0→0 / 1→1 / 单调 / easeInOut 中点 = 0.5;
//   ⑤ createDayNight 工厂(注入假 scene/lights/renderer):初始日景落位、setMode('night')
//     中间态插值、update 推进到夜景目标(容差)、toggle 回日景、幂等 setMode、
//     worklightBase() 跟随插值、snapshot 无 NaN。
import { ENV, DAYNIGHT } from '../src/config/factory-layout.js';
import { describeMode, normalizeDayNightSettings, easeProgress, createDayNight } from '../src/fx/day-night.js';
import * as THREE from 'three';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}
const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

// —— ① normalizeDayNightSettings ——
const d1 = normalizeDayNightSettings();
ok(d1.mode === 'day', `默认 mode='day'(实际 ${d1.mode})`);
ok(d1.transition >= 0.05, `默认 transition=${d1.transition} ≥0.05`);
ok(d1.night === DAYNIGHT.night, `默认 night 引用配置段`);
const d2 = normalizeDayNightSettings({ mode: 'night', transition: 2 });
ok(d2.mode === 'night', `覆盖 mode='night'`);
ok(d2.transition === 2, `覆盖 transition=2`);
ok(normalizeDayNightSettings({ transition: 0.01 }).transition === 0.05, `非法 transition=0.01 → 钳 0.05`);
ok(normalizeDayNightSettings({ mode: 'x' }).mode === 'day', `非法 mode 回退 'day'`);

// —— ② describeMode('day') 与 ENV 逐项一致 ——
const day = describeMode('day');
ok(day.sky === ENV.skyColor, `日景 sky = ENV.skyColor(0x${day.sky.toString(16)})`);
ok(day.hemi.sky === ENV.hemi.sky && day.hemi.ground === ENV.hemi.ground, `日景 hemi 色 = ENV`);
ok(day.hemi.intensity === ENV.hemi.intensity, `日景 hemi.intensity = ${ENV.hemi.intensity}`);
ok(day.sun.color === ENV.sun.color && day.sun.intensity === ENV.sun.intensity, `日景 sun = ENV(${ENV.sun.intensity})`);
ok(day.skylight.color === ENV.indoor.skylight.color && day.skylight.intensity === ENV.indoor.skylight.intensity, `日景天窗光 = ENV(${ENV.indoor.skylight.intensity})`);
ok(day.worklight.intensity === ENV.indoor.worklight.intensity, `日景工矿灯 = ENV(${ENV.indoor.worklight.intensity})`);
ok(day.ibl.intensity === ENV.ibl.intensity && day.exposure === ENV.exposure, `日景 IBL/曝光 = ENV(${ENV.ibl.intensity}/${ENV.exposure})`);

// —— ③ describeMode('night') 语义 ——
const night = describeMode('night');
ok(night.sky < day.sky, `夜景 sky 0x${night.sky.toString(16)} 比日景 0x${day.sky.toString(16)} 更暗(夜空)`);
ok(night.hemi.intensity < day.hemi.intensity, `夜景 hemi.intensity ${night.hemi.intensity} < 日景(天光收敛)`);
ok(night.sun.intensity < day.sun.intensity * 0.5, `夜景 sun.intensity ${night.sun.intensity} 骤降(月光,<日景一半)`);
ok(night.skylight.intensity < day.skylight.intensity, `夜景天窗光 ${night.skylight.intensity} < 日景(收敛)`);
ok(night.worklight.intensity > day.worklight.intensity, `夜景工矿灯 ${night.worklight.intensity} > 日景(夜景主照明增强)`);
ok(night.ibl.intensity < day.ibl.intensity, `夜景 IBL ${night.ibl.intensity} < 日景(环境反射降低)`);
ok(night.exposure <= day.exposure, `夜景曝光 ${night.exposure} ≤ 日景(更暗衬灯亮)`);
// night 段缺省字段回退日景值
const fallback = describeMode('night', ENV, {});
ok(fallback.sky === ENV.skyColor && fallback.sun.intensity === ENV.sun.intensity && fallback.worklight.intensity === ENV.indoor.worklight.intensity, `night 空段 → 全部回退日景值`);

// —— ④ easeProgress ——
ok(easeProgress(0, 0.6) === 0, `easeProgress(0)=0`);
ok(easeProgress(0.6, 0.6) === 1, `easeProgress(duration)=1`);
ok(easeProgress(1, 0.6) === 1, `elapsed 超时长钳 1`);
ok(easeProgress(0.3, 0.6) > 0 && easeProgress(0.3, 0.6) < 1, `中间进度 ∈(0,1)`);
ok(easeProgress(0.3, 0.6) > 0.3, `easeInOut 中点前加速(0.3s/0.6s → >0.5 线性值)`);
ok(near(easeProgress(0.3, 0.6), 0.5), `easeInOut 中点 = 0.5(实际 ${easeProgress(0.3, 0.6).toFixed(4)})`);

// —— ⑤ createDayNight 工厂(注入假对象,node 安全) ——
const scene = { background: new THREE.Color(), fog: { color: new THREE.Color() }, environmentIntensity: 0 };
const lights = {
  hemi: { color: new THREE.Color(), groundColor: new THREE.Color(), intensity: 0 },
  sun: { color: new THREE.Color(), intensity: 0 },
  skylights: [{ color: new THREE.Color(), intensity: 0 }],
  indoorLights: [{ intensity: 0 }],
};
const renderer = { toneMappingExposure: 0 };
const dn = createDayNight({ scene, lights, renderer, settings: DAYNIGHT });

const s0 = dn.snapshot();
ok(s0.mode === 'day' && s0.settled === true && s0.k === 1, `初始快照:day/已落位/k=1`);
ok(s0.sky === day.sky, `初始 sky = 日景(0x${s0.sky.toString(16)})`);
ok(near(s0.sunIntensity, ENV.sun.intensity), `初始 sunIntensity = ${ENV.sun.intensity}`);
ok(near(s0.worklightIntensity, ENV.indoor.worklight.intensity), `初始 worklightIntensity = ${ENV.indoor.worklight.intensity}`);
ok(near(dn.worklightBase(), ENV.indoor.worklight.intensity), `初始 worklightBase = 日景基准`);
// 实算值已落位
ok(scene.background.getHex() === day.sky, `scene.background 已写日景色`);
ok(scene.fog.color.getHex() === day.sky, `scene.fog.color 已写日景色`);
ok(near(lights.sun.intensity, ENV.sun.intensity), `lights.sun.intensity 已写日景值`);
ok(near(lights.hemi.intensity, ENV.hemi.intensity), `lights.hemi.intensity 已写日景值`);
ok(near(lights.skylights[0].intensity, ENV.indoor.skylight.intensity), `天窗光已写日景值`);
ok(near(scene.environmentIntensity, ENV.ibl.intensity), `scene.environmentIntensity 已写日景值`);
ok(near(renderer.toneMappingExposure, ENV.exposure), `renderer 曝光已写日景值`);

// 切换夜景:中间态插值
dn.setMode('night');
ok(dn.snapshot().mode === 'night' && dn.snapshot().settled === false, `setMode('night') → mode=night/未落位`);
dn.update(0.3); // 推进 0.3s(transition 0.6s → 中段)
const sm = dn.snapshot();
ok(sm.k > 0 && sm.k < 1, `中间态 k=${sm.k} ∈(0,1)`);
ok(sm.sunIntensity > night.sun.intensity && sm.sunIntensity < day.sun.intensity, `中间态 sunIntensity ${sm.sunIntensity} 介于日/夜之间`);
ok(sm.worklightIntensity > day.worklight.intensity && sm.worklightIntensity < night.worklight.intensity, `中间态工矿灯 ${sm.worklightIntensity} 介于日/夜之间`);
ok(near(dn.worklightBase(), sm.worklightIntensity), `中间态 worklightBase 跟随插值`);

// 推进到底:夜景目标(容差)
dn.update(0.6);
const sn = dn.snapshot();
ok(sn.settled === true && sn.k === 1, `推进 0.9s → 落位夜景(k=1)`);
ok(near(sn.sunIntensity, night.sun.intensity, 0.01), `夜景 sunIntensity = ${night.sun.intensity}(实际 ${sn.sunIntensity})`);
ok(near(sn.worklightIntensity, night.worklight.intensity, 0.01), `夜景 worklightIntensity = ${night.worklight.intensity}(实际 ${sn.worklightIntensity})`);
ok(near(sn.skylightIntensity, night.skylight.intensity, 0.01), `夜景天窗光 = ${night.skylight.intensity}(实际 ${sn.skylightIntensity})`);
ok(near(sn.iblIntensity, night.ibl.intensity, 0.01), `夜景 IBL = ${night.ibl.intensity}(实际 ${sn.iblIntensity})`);
ok(sn.sky === night.sky, `夜景 sky = 0x${night.sky.toString(16)}`);
ok(scene.background.getHex() === night.sky, `scene.background 已写夜景色`);
ok(near(lights.sun.intensity, night.sun.intensity, 0.01), `lights.sun.intensity 已写夜景`);
ok(near(renderer.toneMappingExposure, night.exposure, 0.01), `renderer 曝光已写夜景 ${night.exposure}`);
ok(near(dn.worklightBase(), night.worklight.intensity, 0.01), `夜景 worklightBase = ${night.worklight.intensity}`);

// 幂等:同模式 setMode 无操作
dn.setMode('night');
ok(dn.snapshot().settled === true && dn.snapshot().mode === 'night', `重复 setMode('night') 幂等(状态不变)`);

// toggle 回日景
dn.toggle();
ok(dn.snapshot().mode === 'day', `toggle → mode=day`);
dn.update(0.3);
dn.update(0.6);
const sd = dn.snapshot();
ok(sd.settled === true && near(sd.sunIntensity, day.sun.intensity, 0.01), `回日景落位 sunIntensity = ${day.sun.intensity}(实际 ${sd.sunIntensity})`);
ok(scene.background.getHex() === day.sky, `scene.background 已回日景色`);

// 初始 night 模式(配置 mode='night')
const dn2 = createDayNight({ scene, lights, renderer, settings: { mode: 'night', night: DAYNIGHT.night } });
ok(dn2.snapshot().mode === 'night' && dn2.snapshot().settled === true, `初始配置 mode='night' → 直接夜景落位`);

// 无 NaN
const vals = Object.values(sn);
ok(vals.every((v) => typeof v !== 'number' || Number.isFinite(v)), `snapshot 数值全有限(无 NaN)`);

console.log(`\n全部通过:${n} 项`);
