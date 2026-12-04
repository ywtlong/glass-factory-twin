// 性能档位切换(T-075,M7 演示体验第十任务):高 / 中 / 低三档一键切换画面质量与帧率。
// 架构:src/fx/ 效果层第十一模块;零 mesh 零 DOM(与 postfx/camera-fx 同构 ——
//       纯函数可测 + 工厂 + 参数集中),参数集中在 config/factory-layout.js QUALITY 段。
//
// 档位 = 一组"渲染旋钮预设",apply(id) 运行期即时写回:
//   - renderer.pixelRatio      渲染分辨率(× devicePixelRatio 封顶;setPixelRatio 后
//                              合成器内部渲染目标须重分配 → 经 resize 回调)
//   - renderer.shadowMap.enabled 阴影总开关(关 = 完全跳过阴影深度 pass,最大省项之一)
//   - sun.shadow.mapSize       主光阴影贴图分辨率(运行期改尺寸需按 r185 语义:
//                              WebGLShadowMap 仅当 shadow.map === null || typeChanged
//                              才重建贴图 → 先 dispose 旧 RT + depthTexture 再置空,
//                              下一帧按新 mapSize 自动重建)
//   - renderer.transmissionResolutionScale 玻璃透射采样分辨率(T-056 预留的精细档位旋钮)
//   - postfx 主开关/bloom/ssao(经既有 setter;TAA 属"演示手动开关"不进档位,
//                              避免档位覆盖演示者的暂停定格意图)
//   - cameraFX 暗角(档位基线)/景深(演示手动开关,不进档位)
//
// 语义:
//   - 档位只设基线不锁定 —— 切换后各控制条仍可单独微调(postfx/cameraFx 条继续可用);
//   - 默认档位 = QUALITY.default(high = 现默认视觉,默认值=现值原则,装配后零变化);
//   - 幂等:重复 apply 同档位无副作用(各 setter 本身幂等);
//   - 未知档位 / 总开关关 → apply 返回 false 且不改任何状态。
import { QUALITY } from '../config/factory-layout.js';

// ---------------------------------------------------------------------------
// T-196 低配设备自动降档:启动时探测硬件能力(内存/CPU 核数/GPU 类型/屏幕填充率),
// 弱设备自动以"低"档起步(关阴影/后处理/MSAA、1x 分辨率),中高配保持默认档位不升档。
// 纯函数(可注入环境),node 冒烟可测;无环境信号 → 返回 'medium'(保持现状,不误降)。
// ---------------------------------------------------------------------------

// 读取 GPU 渲染器名(WEBGL_debug_renderer_info,临时上下文用完即释放)
function detectGpu() {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    // 立即释放临时上下文,避免占满浏览器 WebGL 上下文池(主渲染器随后新建)
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return name || null;
  } catch {
    return null;
  }
}

// 探测建议起始档位:'low'(弱设备,需降档)| 'medium'(其余,保持默认不升档)。
// 只做"向下降档":中高配一律返回 'medium',高画质仍是演示者手动切 high(尊重 T-102 默认值=现值)。
export function detectDeviceTier(opts = {}) {
  const nav = opts.navigator !== undefined ? opts.navigator : (typeof navigator !== 'undefined' ? navigator : null);
  const win = opts.window !== undefined ? opts.window : (typeof window !== 'undefined' ? window : null);
  const gpu = opts.gpu !== undefined ? opts.gpu : detectGpu();
  let score = 0;

  // ① 内存(navigator.deviceMemory,GB;≤2 强降 / ≤4 降一档)
  const mem = nav && nav.deviceMemory ? nav.deviceMemory : 0;
  if (mem) {
    if (mem <= 2) score -= 2;
    else if (mem <= 4) score -= 1;
  }

  // ② CPU 逻辑核数(hardwareConcurrency;≤2 强降 / ≤4 降一档)
  const cores = nav && nav.hardwareConcurrency ? nav.hardwareConcurrency : 0;
  if (cores) {
    if (cores <= 2) score -= 2;
    else if (cores <= 4) score -= 1;
  }

  // ③ GPU 类型(软件渲染 → 无 GPU 加速,必卡,直接最低档;集成 → 弱;独显/苹果芯片 → 加分抵消)
  if (gpu) {
    if (/swiftshader|llvmpipe|software|basic render|gdi generic|angle \(software/i.test(gpu)) {
      return 'low'; // 软件渲染器(WebGL CPU 回退):任何硬件信号都无法挽救,直接最低档
    }
    if (/intel|mali|adreno|powervr|mesa/i.test(gpu)) {
      score -= 2;
    } else if (/nvidia|geforce|rtx|gtx|quadro|radeon|\brx\b|vega|apple m/i.test(gpu)) {
      score += 1;
    }
  }

  // ④ 屏幕填充率(高分/大屏 → 填充压力大)
  const dpr = win && win.devicePixelRatio ? win.devicePixelRatio : 1;
  const w = win && win.innerWidth ? win.innerWidth : 0;
  const h = win && win.innerHeight ? win.innerHeight : 0;
  const megapix = (w * h * dpr * dpr) / 1e6;
  if (megapix > 8) score -= 1; // >8M 有效像素(≈4K 或高分屏)

  if (score <= -3) return 'low';
  return 'medium';
}

// 归一化设置:与默认值合并(接受部分覆盖;node 冒烟/探针可直接用纯函数部分)
export function normalizeQualitySettings(settings = QUALITY) {
  const s = settings || {};
  const presets = {};
  for (const [id, p] of Object.entries(s.presets || {})) {
    const o = p || {};
    presets[id] = {
      label: o.label || id,
      pixelRatio: o.pixelRatio ?? 2,
      shadow: o.shadow !== false,
      shadowSize: o.shadowSize ?? 4096,
      transmission: o.transmission ?? 0.5,
      postfx: o.postfx !== false,
      bloom: o.bloom !== false,
      ssao: o.ssao !== false,
      vignette: o.vignette !== false,
      bokeh: o.bokeh === true,
      // 2026-11-09 性能旋钮:未配置时默认 true(向后兼容,保持旧视觉);
      // 中/低档在 QUALITY 中显式 false → 关闭透射二次全场景渲染。
      glassRefraction: o.glassRefraction !== false,
    };
  }
  const def = s.default && presets[s.default] ? s.default : Object.keys(presets)[0];
  return {
    enabled: s.enabled !== false,
    default: def,
    presets,
  };
}

// 纯函数:给定设置与档位 id → 该档期望旋钮描述(节点冒烟与无头探针共用同一描述,防漂移);
// 未知 id 回退默认档位(探针断言"当前档位"与"期望旋钮"双轨对照)。
export function describeQuality(settings, id) {
  const s = normalizeQualitySettings(settings);
  const p = s.presets[id] || s.presets[s.default];
  if (!p) return null;
  return {
    id: p === s.presets[id] ? id : s.default,
    label: p.label,
    pixelRatio: p.pixelRatio,
    shadow: p.shadow,
    shadowSize: p.shadowSize,
    transmission: p.transmission,
    postfx: p.postfx,
    bloom: p.bloom,
    ssao: p.ssao,
    vignette: p.vignette,
    bokeh: p.bokeh,
    glassRefraction: p.glassRefraction,
  };
}

// 工厂:创建性能档位管理器(浏览器环境;node 冒烟喂假 renderer/sun/postfx/cameraFX 全测)。
// 依赖:
//   renderer   WebGLRenderer(pixelRatio / shadowMap.enabled / transmissionResolutionScale)
//   sun        主方向光(shadow.mapSize / shadow.map —— 阴影贴图重建语义)
//   postfx     T-058 后处理(setEnabled/setBloom/setSSAO)
//   cameraFX   T-064 相机效果(setVignette/setBokeh)
//   resize     像素比变化后重分配合成器渲染目标的回调(main.js 注入 postfx.setSize)
export function createQualityPresets({ renderer, sun, postfx, cameraFX, settings, resize, autoTier, glassRefraction }) {
  const state = normalizeQualitySettings(settings); // 运行时档位配置
  let current = state.enabled ? state.default : ''; // 当前档位 id

  const dpr = () => (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1;

  // 阴影贴图分辨率重设:r185 中 WebGLShadowMap 仅当 shadow.map === null 才重建,
  // 须先 dispose 旧 RT(+depthTexture)再置空 —— 下一帧按新 mapSize 自动重建
  function resetShadowMap(light, size) {
    light.shadow.mapSize.set(size, size);
    if (light.shadow.map) {
      if (light.shadow.map.depthTexture) {
        light.shadow.map.depthTexture.dispose();
        light.shadow.map.depthTexture = null;
      }
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
  }

  // 应用档位(运行期即时生效;未知 id / 总开关关 → false 且零改动)
  function apply(id) {
    const p = state.presets[id];
    if (!p || !state.enabled) return false;
    // 渲染分辨率(按 devicePixelRatio 封顶)
    if (renderer) renderer.setPixelRatio(Math.min(dpr(), p.pixelRatio));
    // 阴影:总开关 + 主光贴图分辨率
    if (renderer) renderer.shadowMap.enabled = p.shadow;
    if (sun) resetShadowMap(sun, p.shadowSize);
    // 玻璃透射采样分辨率(T-056 预留旋钮)
    if (renderer) renderer.transmissionResolutionScale = p.transmission;
    // 后处理(主开关 + 辉光 + 环境遮蔽;TAA 手动开关不进档位)
    if (postfx) {
      postfx.setEnabled(p.postfx);
      postfx.setBloom(p.bloom);
      postfx.setSSAO(p.ssao);
    }
    // 相机效果(暗角档位基线;景深手动开关不进档位)
    if (cameraFX) {
      cameraFX.setVignette(p.vignette);
      cameraFX.setBokeh(p.bokeh);
    }
    // 玻璃物理折射(2026-11-09):关时把 transmissive 材质 transmission 归零,
    // three 不再触发 transmissionRenderTarget 二次全场景渲染。setter 为可选依赖,
    // node 冒烟不传该依赖时为空操作(保持旧测试用例零改动)。
    if (glassRefraction && typeof glassRefraction.set === 'function') {
      glassRefraction.set(p.glassRefraction);
    }
    // 像素比变化 → 合成器内部渲染目标按新比例重分配(composer 存在时)
    if (typeof resize === 'function') resize();
    current = id;
    return true;
  }

  // 快照(UI 同步 / __QUALITY__ 无头探针;旋钮读"实时真实值"作独立核对点)
  function snapshot() {
    const pf = postfx ? postfx.snapshot() : null;
    const cf = cameraFX ? cameraFX.snapshot() : null;
    return {
      enabled: state.enabled,
      current,
      default: state.default,
      autoTier: autoTier || null, // T-196 启动时设备能力探测结果('low'|'medium'|null=未启用自动降档)
      presets: Object.keys(state.presets).map((id) => ({ id, label: state.presets[id].label })),
      knobs: {
        // 实时真实旋钮(独立核对点,防"自描述与实现漂移")
        pixelRatio: renderer ? renderer.getPixelRatio() : -1,
        shadow: renderer ? !!renderer.shadowMap.enabled : false,
        shadowSize: sun ? sun.shadow.mapSize.x : 0,
        transmission: renderer ? renderer.transmissionResolutionScale : -1,
        postfx: pf ? pf.enabled : null,
        bloom: pf ? pf.bloom.enabled : null,
        ssao: pf ? pf.ssao.enabled : null,
        vignette: cf ? cf.vignette.enabled : null,
        // 实时真实值由材质开关回读(不取 preset 自描述),防"描述与实现漂移"
        glassRefraction: glassRefraction && typeof glassRefraction.get === 'function'
          ? !!glassRefraction.get() : null,
      },
      describe: describeQuality(state, current),
    };
  }

  return {
    apply,
    snapshot,
    get state() {
      return state;
    },
  };
}
