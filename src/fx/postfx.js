// 后期处理管线(T-058):Bloom / 环境光遮蔽(GTAO)/ TAA,主开关 + 逐项开关,性能可切换。
// 架构:src/fx/ 为效果层(PLAN 约定);本模块零状态渲染逻辑,参数集中在
//       config/factory-layout.js POSTFX 段(唯一数据源)。
//
// 管线(开启时):[RenderPass | TAARenderPass] → GTAO(环境遮蔽)→ UnrealBloom(辉光)→ OutputPass
//   - TAA 渲染场景本身,开启时顶替 RenderPass 置于最前(两者互斥,仅其一 enabled);
//   - GTAO 为 three 官方 GTAOPass(比传统 SSAOPass 更稳定的实时接触阴影),读 readBuffer
//     颜色 + 自渲法线/深度生成 AO,泊松去噪后混合回场景;
//   - OutputPass 兜底 ACES 色调映射 + sRGB 输出(合成器路径下 renderer 自身不直接输出);
//   - 内部渲染目标:HalfFloat(HDR 供 Bloom)+ samples=4 MSAA(替代渲染器 antialias,
//     合成器路径不丢边缘质量;three 采样多采样目标时自动 resolve)。
//
// TAA 累积策略(防残影/防冻结):
//   - 暂停(时钟冻结)+ 相机静止 → accumulate=true,32 帧 jitter 累积收敛出干净抗锯齿
//     (场景冻结,累积结果正确且不闪烁);
//   - 产线动画运行或相机拖动 → accumulate=false,退化为单帧渲染(无累积残影,
//     也无"累积 32 帧后画面冻结不更新"的陷阱 —— TAARenderPass 累积收敛后不再重渲场景);
//   - 交互结束/重新暂停时置 accumulateIndex=-1 重新累积。
//
// 键盘(见 main.js):P 总开关 / B 辉光 / O 环境遮蔽 / T TAA(输入框聚焦时不响应)。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { TAARenderPass } from 'three/addons/postprocessing/TAARenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { POSTFX } from '../config/factory-layout.js';

// 归一化设置:与默认值合并(接受部分覆盖;node 冒烟/探针可直接用纯函数部分)
export function normalizeSettings(settings = POSTFX) {
  const s = settings || {};
  const b = s.bloom || {};
  const a = s.ssao || {};
  const t = s.taa || {};
  return {
    enabled: s.enabled !== false,
    bloom: {
      enabled: b.enabled !== false,
      strength: b.strength ?? 0.55,
      radius: b.radius ?? 0.4,
      threshold: b.threshold ?? 0.82,
    },
    ssao: {
      enabled: a.enabled !== false,
      radius: a.radius ?? 0.3,
      distanceExponent: a.distanceExponent ?? 1,
      thickness: a.thickness ?? 1,
      distanceFallOff: a.distanceFallOff ?? 1,
      scale: a.scale ?? 0.55,
      samples: a.samples ?? 16,
      blendIntensity: a.blendIntensity ?? 0.85,
      pdRings: a.pdRings ?? 2,
      pdRadiusExponent: a.pdRadiusExponent ?? 2,
      pdSamples: a.pdSamples ?? 16,
    },
    taa: {
      enabled: t.enabled === true, // TAA 默认关(运动残影),须显式开启
      sampleLevel: t.sampleLevel ?? 0,
    },
  };
}

// 纯函数:给定设置 → 期望 pass 链(节点冒烟与无头探针共用同一描述,防实现/断言漂移)
export function describePipeline(settings) {
  const s = normalizeSettings(settings);
  const chain = [];
  chain.push(s.taa.enabled ? 'taa' : 'render'); // 头部: TAA 顶替 RenderPass
  if (s.ssao.enabled) chain.push('ssao');
  if (s.bloom.enabled) chain.push('bloom');
  chain.push('output');
  return chain;
}

// 工厂:创建后处理管理器(浏览器环境;node 冒烟仅测纯函数部分,不构造 WebGL 对象)
export function createPostFX({ renderer, scene, camera, settings }) {
  const state = normalizeSettings(settings); // 运行时开关状态(可逐项切换)
  let composer = null;
  let renderPass = null;
  let taaPass = null;
  let gtaoPass = null;
  let bloomPass = null;
  let outputPass = null;
  let paused = false; // 时钟暂停(外部每帧 setPaused)
  let interacting = false; // 相机交互中(controls start/end)
  // 外部注册的效果 pass(T-064 相机效果等):插到 OutputPass 之前,enabled 由外部模块自管。
  // 注意:snapshot().passes 仍只反映"核心链"(render/taa/gtao/bloom/output),外部 pass
  // 经 listFXPasses() 独立查询 —— 保持 T-058 探针/describePipeline 语义稳定(只增量不破坏)。
  const fxPasses = [];

  // 外部模块注册 pass(暗角/景深等):返回该 pass 供链式操作
  function registerFXPass(pass, { enabled = true } = {}) {
    pass.enabled = !!enabled;
    fxPasses.push(pass);
    if (composer) {
      // composer 已存在:插到链尾(OutputPass 之前),保持注册顺序
      composer.insertPass(pass, composer.passes.length - 1);
    }
    return pass;
  }

  // 外部注册 pass 的真实状态(探针独立核对点,不进核心链 snapshot)
  function listFXPasses() {
    return fxPasses.map((p) => ({
      name: p.constructor.name,
      enabled: p.enabled,
    }));
  }

  // 惰性建链(首次启用才创建,禁用路径零开销)
  function ensureComposer() {
    if (composer) return;
    composer = new EffectComposer(renderer);
    // MSAA 4x:合成器路径替代渲染器 antialias(默认 RT 无采样,不设则边缘锯齿)
    composer.renderTarget1.samples = 4;
    composer.renderTarget2.samples = 4;
    renderPass = new RenderPass(scene, camera);
    taaPass = new TAARenderPass(scene, camera);
    taaPass.sampleLevel = state.taa.sampleLevel;
    taaPass.accumulate = false; // 由交互/暂停状态驱动
    gtaoPass = new GTAOPass(scene, camera, 1, 1);
    applyGtaoParams(gtaoPass, state.ssao);
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      state.bloom.strength,
      state.bloom.radius,
      state.bloom.threshold
    );
    outputPass = new OutputPass();
    // 顺序:头部(render|taa)→ ssao → bloom → output(见 describePipeline)
    composer.addPass(renderPass);
    composer.addPass(taaPass);
    composer.addPass(gtaoPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    // 外部注册的效果 pass 插到 OutputPass 之前,保持注册顺序
    for (const p of fxPasses) {
      composer.insertPass(p, composer.passes.length - 1);
    }
    syncEnabled();
  }

  // GTAO 材质参数(构造与 setSize 后几何尺寸由 composer.addPass 统一 setSize)
  function applyGtaoParams(pass, a) {
    pass.updateGtaoMaterial({
      radius: a.radius,
      distanceExponent: a.distanceExponent,
      thickness: a.thickness,
      distanceFallOff: a.distanceFallOff,
      scale: a.scale,
      samples: a.samples,
      screenSpaceRadius: false,
    });
    pass.blendIntensity = a.blendIntensity;
    pass.pdRings = a.pdRings;
    pass.pdRadiusExponent = a.pdRadiusExponent;
    pass.pdSamples = a.pdSamples;
  }

  // 按当前状态同步各 pass 启停(头部互斥:render 与 taa 仅其一)
  function syncEnabled() {
    if (!composer) return;
    renderPass.enabled = !state.taa.enabled;
    taaPass.enabled = state.taa.enabled;
    gtaoPass.enabled = state.ssao.enabled;
    bloomPass.enabled = state.bloom.enabled;
    outputPass.enabled = true;
  }

  // 主开关:false → 直接 renderer.render(零后处理,性能兜底)
  function setEnabled(v) {
    state.enabled = !!v;
    if (v) ensureComposer();
    syncEnabled();
  }
  function setBloom(v) {
    state.bloom.enabled = !!v;
    syncEnabled();
  }
  function setSSAO(v) {
    state.ssao.enabled = !!v;
    syncEnabled();
  }
  function setTAA(v) {
    state.taa.enabled = !!v;
    if (v) {
      if (taaPass) taaPass.accumulateIndex = -1; // 重新累积
    }
    syncEnabled();
  }

  // 每帧渲染:主开关关 → 直接渲染;开 → composer(内部按 TAA 策略决定累积/单帧)
  function render(rawDelta) {
    if (!state.enabled) {
      renderer.render(scene, camera);
      return;
    }
    ensureComposer();
    // TAA 累积策略:仅"暂停(场景冻结)+ 相机静止"时累积(防运动残影;
    // 累积收敛后 TAARenderPass 不再重渲场景,若在运动态累积会画面冻结 —— 故运动态必须单帧)
    taaPass.accumulate = state.taa.enabled && paused && !interacting;
    composer.render(rawDelta);
  }

  // 时钟暂停状态(外部每帧调用,驱动 TAA 累积)
  function setPaused(v) {
    const was = paused;
    paused = !!v;
    if (paused && !was && taaPass) taaPass.accumulateIndex = -1; // 重新累积
  }

  // 相机交互(OrbitControls start/end):交互中 TAA 降级单帧,结束后重新累积
  function onCameraStart() {
    interacting = true;
  }
  function onCameraEnd() {
    interacting = false;
    if (taaPass) taaPass.accumulateIndex = -1;
  }

  // 自适应窗口(composer.setSize 期望逻辑尺寸,内部乘 pixelRatio)
  function setSize(w, h) {
    if (composer) composer.setSize(w, h);
  }

  // 快照(UI 同步 / __POSTFX__ 无头探针)
  function snapshot() {
    return {
      enabled: state.enabled,
      usingComposer: state.enabled && !!composer,
      msaa: composer ? composer.renderTarget1.samples : 0,
      // 真实核心链(仅 enabled;排除外部注册的效果 pass —— 核心链语义稳定,
      // 外部 pass 经 listFXPasses() 独立核对;构造器名 = 独立核对点,防"自描述与实现漂移")
      passes: composer ? composer.passes.filter((p) => p.enabled && !fxPasses.includes(p)).map((p) => p.constructor.name) : [],
      pipeline: describePipeline(state),
      bloom: {
        enabled: state.bloom.enabled,
        strength: state.bloom.strength,
        radius: state.bloom.radius,
        threshold: state.bloom.threshold,
        active: state.enabled && state.bloom.enabled && !!composer,
      },
      ssao: {
        enabled: state.ssao.enabled,
        samples: state.ssao.samples,
        scale: state.ssao.scale,
        blendIntensity: state.ssao.blendIntensity,
        active: state.enabled && state.ssao.enabled && !!composer,
      },
      taa: {
        enabled: state.taa.enabled,
        sampleLevel: state.taa.sampleLevel,
        accumulate: taaPass ? taaPass.accumulate : false,
        paused,
        interacting,
        active: state.enabled && state.taa.enabled && !!composer,
      },
    };
  }

  return {
    setEnabled,
    setBloom,
    setSSAO,
    setTAA,
    registerFXPass,
    listFXPasses,
    render,
    setPaused,
    onCameraStart,
    onCameraEnd,
    setSize,
    snapshot,
    get state() {
      return state;
    },
  };
}
