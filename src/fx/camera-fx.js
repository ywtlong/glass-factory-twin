// 相机效果(T-064):暗角(默认开,零开销)+ 景深 Bokeh(默认关,保性能)。
// 架构:src/fx/ 效果层第六模块(M6"层升级"模式 —— 材质→光照→后处理→粒子→热辐射→纹理→
//       玻璃堆栈→日景夜景→相机效果);本模块零 mesh 零 DOM,两个 pass 经
//       postfx.registerFXPass 注入合成器链尾(OutputPass 之前):
//         - 暗角 = ShaderPass + three 官方 VignetteShader(全屏单 pass,几乎零开销,
//           画面四角压暗 → 视觉聚焦中心主体,工业展示"镜头感");
//         - 景深 = three 官方 BokehPass(scene, camera):焦点内清晰、焦外弥散圆,电影感;
//           内部每次渲染"深度 pass + 全屏合成",开销显著 → 默认关闭(保性能纪律),
//           演示特写镜头时按 F 开启;
//       参数集中在 config/factory-layout.js CAMERAFX 段(唯一数据源)。
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { CAMERAFX } from '../config/factory-layout.js';

// 归一化设置:与默认值合并(接受部分覆盖;node 冒烟/探针可直接用纯函数部分)
export function normalizeCameraFxSettings(settings = CAMERAFX) {
  const s = settings || {};
  const v = s.vignette || {};
  const b = s.bokeh || {};
  return {
    vignette: {
      enabled: v.enabled !== false,
      offset: v.offset ?? 1.15,
      darkness: v.darkness ?? 0.55,
    },
    bokeh: {
      enabled: b.enabled === true, // 景深默认关(开销大)
      focus: b.focus ?? 60,
      aperture: b.aperture ?? 0.02,
      maxblur: b.maxblur ?? 0.012,
    },
  };
}

// 纯函数:给定设置 → 期望相机效果链(节点冒烟与无头探针共用同一描述,防实现/断言漂移)
export function describeCameraFx(settings) {
  const s = normalizeCameraFxSettings(settings);
  const chain = [];
  if (s.bokeh.enabled) chain.push('bokeh');
  if (s.vignette.enabled) chain.push('vignette');
  return chain;
}

// 工厂:创建相机效果管理器(浏览器环境;node 冒烟仅测纯函数部分,不构造 WebGL 对象)。
// 依赖 host 提供 registerFXPass(pass, {enabled}) —— postfx 的外部 pass 注册机制,
// 外部 pass 插到 OutputPass 之前,enabled 由本模块自管(见 postfx.js 注释)。
export function createCameraFX({ scene, camera, host, settings }) {
  const state = normalizeCameraFxSettings(settings); // 运行时开关状态
  let vignettePass = null; // ShaderPass(VignetteShader)
  let bokehPass = null; // BokehPass

  // 惰性建 pass(仅注册,不触碰 WebGL 构造 —— pass 对象本身无 GPU 资源,
  // 首次 composer.render 时才真正编译着色器)
  function ensurePasses() {
    if (vignettePass && bokehPass) return;
    if (!vignettePass) {
      vignettePass = new ShaderPass(VignetteShader);
      vignettePass.uniforms['offset'].value = state.vignette.offset;
      vignettePass.uniforms['darkness'].value = state.vignette.darkness;
    }
    if (!bokehPass) {
      bokehPass = new BokehPass(scene, camera, {
        focus: state.bokeh.focus,
        aperture: state.bokeh.aperture,
        maxblur: state.bokeh.maxblur,
      });
    }
    if (host && typeof host.registerFXPass === 'function') {
      host.registerFXPass(vignettePass, { enabled: state.vignette.enabled });
      host.registerFXPass(bokehPass, { enabled: state.bokeh.enabled });
    }
  }

  // 暗角开关(off 时 pass.enabled=false,composer 渲染时跳过,零开销)
  function setVignette(v) {
    state.vignette.enabled = !!v;
    if (vignettePass) vignettePass.enabled = state.vignette.enabled;
  }

  // 景深开关(默认关;开启时才产生深度 pass 开销)
  function setBokeh(v) {
    state.bokeh.enabled = !!v;
    if (bokehPass) bokehPass.enabled = state.bokeh.enabled;
  }

  // 运行时调参(演示可选;focus/aperture/maxblur 立即生效)
  function applyBokehParams(params) {
    const p = params || {};
    if (p.focus !== undefined) state.bokeh.focus = p.focus;
    if (p.aperture !== undefined) state.bokeh.aperture = p.aperture;
    if (p.maxblur !== undefined) state.bokeh.maxblur = p.maxblur;
    if (bokehPass) {
      if (p.focus !== undefined) bokehPass.uniforms['focus'].value = state.bokeh.focus;
      if (p.aperture !== undefined) bokehPass.uniforms['aperture'].value = state.bokeh.aperture;
      if (p.maxblur !== undefined) bokehPass.uniforms['maxblur'].value = state.bokeh.maxblur;
    }
  }

  // 快照(UI 同步 / __CAMERAFX__ 无头探针)
  function snapshot() {
    ensurePasses(); // 保证 pass 已创建并注册(宿主存在时)
    return {
      vignette: {
        enabled: state.vignette.enabled,
        offset: state.vignette.offset,
        darkness: state.vignette.darkness,
        // 真实 pass 状态(独立核对点,防"自描述与实现漂移")
        passEnabled: vignettePass ? vignettePass.enabled : false,
        uniformOffset: vignettePass ? vignettePass.uniforms['offset'].value : -1,
        uniformDarkness: vignettePass ? vignettePass.uniforms['darkness'].value : -1,
        active: state.vignette.enabled && !!vignettePass,
      },
      bokeh: {
        enabled: state.bokeh.enabled,
        focus: state.bokeh.focus,
        aperture: state.bokeh.aperture,
        maxblur: state.bokeh.maxblur,
        passEnabled: bokehPass ? bokehPass.enabled : false,
        uniformFocus: bokehPass ? bokehPass.uniforms['focus'].value : -1,
        uniformAperture: bokehPass ? bokehPass.uniforms['aperture'].value : -1,
        active: state.bokeh.enabled && !!bokehPass,
      },
      chain: describeCameraFx(state),
      passesInComposer: host && host.listFXPasses ? host.listFXPasses() : [],
    };
  }

  return {
    setVignette,
    setBokeh,
    applyBokehParams,
    snapshot,
    get state() {
      return state;
    },
  };
}
