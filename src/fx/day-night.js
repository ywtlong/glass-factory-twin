// 日景/夜景模式切换(T-063):灯光/背景/IBL/曝光的"两套目标值 + 缓动插值"。
// 架构:src/fx/ 效果层第五模块,与 postfx/particles/heat-haze/glass-stack 同构 ——
//   ① describeMode(mode, dayEnv, nightCfg):模式目标值推导(纯函数,node 可测)——
//      日景目标 = 当前 ENV 配置(单一数据源);夜景目标 = 日景 + DAYNIGHT.night 覆盖合并
//      (night 段缺省字段回退日景值:改配置只动 ENV/DAYNIGHT,代码零改动);
//   ② easeProgress(elapsed, duration):缓动进度(纯函数,easeInOut 平滑,0→1);
//   ③ createDayNight({scene, lights, renderer, settings}):工厂 —— 持有"当前应用值"状态,
//      setMode/toggle 切目标 + update(rawDelta) 按真实时间推进插值(暂停仿真时也可切换,
//      与 T-058 TAA 累积同用真实时间),applyState 每帧写回 scene/lights/renderer;
//   ④ snapshot():快照钩子(模式/进度/各通道当前值,供探针差分与冻结断言)。
// 夜景语义:主光降为"月光"(冷蓝低强度,投影近乎消失)、天窗光收敛、IBL 显著降低、
//          背景/雾色转深蓝黑;工矿灯点光源**增强**(夜景厂房"灯亮着",钢化炉红热、
//          工矿灯带、玻璃反光成为夜景视觉焦点)。
// 与主循环的配合:工矿灯呼吸由 main.js 每帧写 pl.intensity = 基准 × glowH,其中"基准"
// 改用本模块 worklightBase()(即插值后的夜景增强值)而非 ENV 常量 —— 日/夜景切换无缝联动。
import * as THREE from 'three';
import { ENV, DAYNIGHT } from '../config/factory-layout.js';

// ---------- ① 模式目标值推导(纯函数,node 可测) ----------
// 返回该模式的"目标状态":{sky, hemi{sky,ground,intensity}, sun{color,intensity},
//   skylight{color,intensity}, worklight{intensity}, ibl{intensity}, exposure}
export function describeMode(mode, dayEnv = ENV, nightCfg = DAYNIGHT.night) {
  const isNight = mode === 'night';
  const n = nightCfg || {};
  const hemi = n.hemi || {};
  const sun = n.sun || {};
  const sk = n.skylight || {};
  const wl = n.worklight || {};
  const ibl = n.ibl || {};
  return {
    sky: isNight ? (n.sky ?? dayEnv.skyColor) : dayEnv.skyColor,
    hemi: {
      sky: isNight ? (hemi.sky ?? dayEnv.hemi.sky) : dayEnv.hemi.sky,
      ground: isNight ? (hemi.ground ?? dayEnv.hemi.ground) : dayEnv.hemi.ground,
      intensity: isNight ? (hemi.intensity ?? dayEnv.hemi.intensity) : dayEnv.hemi.intensity,
    },
    sun: {
      color: isNight ? (sun.color ?? dayEnv.sun.color) : dayEnv.sun.color,
      intensity: isNight ? (sun.intensity ?? dayEnv.sun.intensity) : dayEnv.sun.intensity,
    },
    skylight: {
      color: isNight ? (sk.color ?? dayEnv.indoor.skylight.color) : dayEnv.indoor.skylight.color,
      intensity: isNight ? (sk.intensity ?? dayEnv.indoor.skylight.intensity) : dayEnv.indoor.skylight.intensity,
    },
    worklight: {
      intensity: isNight ? (wl.intensity ?? dayEnv.indoor.worklight.intensity) : dayEnv.indoor.worklight.intensity,
    },
    ibl: {
      intensity: isNight ? (ibl.intensity ?? dayEnv.ibl.intensity) : dayEnv.ibl.intensity,
    },
    exposure: isNight ? (n.exposure ?? dayEnv.exposure) : dayEnv.exposure,
  };
}

// 设置归一化:接受部分覆盖(与其余 fx 模块同构);mode/transition 合法化
export function normalizeDayNightSettings(settings = DAYNIGHT) {
  const s = settings || {};
  return {
    mode: s.mode === 'night' ? 'night' : 'day',
    transition: Math.max(0.05, s.transition ?? DAYNIGHT.transition),
    night: s.night || DAYNIGHT.night,
  };
}

// 缓动进度(纯函数):elapsed/duration 归一化后 easeInOut 平滑(起点/终点缓,中段快)
export function easeProgress(elapsed, duration) {
  const k = Math.min(1, Math.max(0, elapsed / Math.max(0.001, duration)));
  return k * k * (3 - 2 * k);
}

// ---------- ② 工厂:持有当前应用值,setMode/toggle/update/snapshot ----------
// 注意:本模块零 mesh 零 DOM,node 环境可注入假 scene/lights/renderer 直接测(见 test-day-night.mjs)
export function createDayNight({ scene, lights, renderer, settings }) {
  const norm = normalizeDayNightSettings(settings);

  // 目标状态 → 可插值状态(颜色字段为 THREE.Color,数值字段为 number)
  function toState(mode) {
    const t = describeMode(mode);
    return {
      sky: new THREE.Color(t.sky),
      hemiSky: new THREE.Color(t.hemi.sky),
      hemiGround: new THREE.Color(t.hemi.ground),
      hemiIntensity: t.hemi.intensity,
      sunColor: new THREE.Color(t.sun.color),
      sunIntensity: t.sun.intensity,
      skylightColor: new THREE.Color(t.skylight.color),
      skylightIntensity: t.skylight.intensity,
      worklightIntensity: t.worklight.intensity,
      iblIntensity: t.ibl.intensity,
      exposure: t.exposure,
    };
  }

  // 两状态按 k 插值(颜色 lerp / 数值线性;返回新对象,不改动 a/b)
  function lerpState(a, b, k) {
    const o = {};
    for (const key of Object.keys(a)) {
      o[key] = a[key].isColor ? a[key].clone().lerp(b[key], k) : a[key] + (b[key] - a[key]) * k;
    }
    return o;
  }

  // 当前应用值写回场景(每帧调用;scene.fog 缺省安全)
  function applyState() {
    scene.background.copy(cur.sky);
    if (scene.fog && scene.fog.color) scene.fog.color.copy(cur.sky);
    lights.hemi.color.copy(cur.hemiSky);
    lights.hemi.groundColor.copy(cur.hemiGround);
    lights.hemi.intensity = cur.hemiIntensity;
    lights.sun.color.copy(cur.sunColor);
    lights.sun.intensity = cur.sunIntensity;
    for (const s of lights.skylights) {
      s.color.copy(cur.skylightColor);
      s.intensity = cur.skylightIntensity;
    }
    // 工矿灯点光源:基强度由本模块插值(main.js 每帧叠加 glowH 呼吸时读 worklightBase())
    baseWorklight = cur.worklightIntensity;
    scene.environmentIntensity = cur.iblIntensity;
    if (renderer) renderer.toneMappingExposure = cur.exposure;
  }

  const day = toState('day');
  const night = toState('night');

  let mode = norm.mode; // 目标模式
  let from = toState(mode); // 过渡起点(切换瞬间的快照)
  let to = toState(mode); // 过渡终点(目标模式)
  let cur = lerpState(from, to, 1); // 当前应用值(初始即目标)
  let elapsed = norm.transition; // 已推进时间(初始化即完成)
  let settled = true;
  let baseWorklight = cur.worklightIntensity;

  // 切换到目标模式:幂等(同模式无操作);切换瞬间以当前值为过渡起点
  function setMode(m) {
    const target = m === 'night' ? 'night' : 'day';
    if (target === mode) return;
    from = lerpState(cur, cur, 1); // 快照当前值作为起点
    to = toState(target);
    mode = target;
    elapsed = 0;
    settled = false;
  }

  function toggle() {
    setMode(mode === 'night' ? 'day' : 'night');
  }

  // 每帧推进(真实时间 rawDelta —— 暂停仿真时过渡仍进行,与 T-058 TAA 同语义)
  function update(rawDelta) {
    if (settled) return;
    elapsed += Math.max(0, rawDelta || 0);
    const k = easeProgress(elapsed, norm.transition);
    cur = lerpState(from, to, k);
    if (k >= 1) settled = true;
    applyState();
  }

  function snapshot() {
    return {
      mode, // 目标模式(day/night)
      settled,
      k: settled ? 1 : +easeProgress(elapsed, norm.transition).toFixed(4), // 当前插值进度
      sky: cur.sky.getHex(),
      hemiIntensity: +cur.hemiIntensity.toFixed(4),
      sunIntensity: +cur.sunIntensity.toFixed(4),
      skylightIntensity: +cur.skylightIntensity.toFixed(4),
      worklightIntensity: +cur.worklightIntensity.toFixed(4),
      iblIntensity: +cur.iblIntensity.toFixed(4),
      exposure: +cur.exposure.toFixed(4),
    };
  }

  // 工矿灯点光源基准强度(main.js 呼吸叠加用:pl.intensity = worklightBase() × glowH)
  function worklightBase() {
    return baseWorklight;
  }

  // U-09 班制照明联动:班次引擎每帧传入 lightMul(白班 1.0 / 夜班 0.85),
  // 将班制系数乘入工矿灯基准,使"交班 → 夜班 → 灯暗 15%"与日/夜景切换无缝叠加
  function applyShiftLightMul(mul) {
    baseWorklight = (cur.worklightIntensity || 1) * Math.max(0.01, Math.min(1, mul ?? 1));
  }

  applyState(); // 初始落位(day 或配置的初始 night)
  return { setMode, toggle, update, snapshot, worklightBase, applyShiftLightMul };
}
