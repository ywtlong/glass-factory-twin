// LOD 运行时旁路入口(DT-204 产品侧接线)
// ---------------------------------------------------------------------------
// 结构:
//   · 独立 module script(与 dt-boot / sel-boot / drift-boot / cap-boot 同模式),
//     只读 window 钩子,不 import main.js、不修改 main.js;
//   · 设备台账从 window.__PRODEVICES__ 读(main.js 里那一段由 dt-boot 的 LOD 标记块提供),
//     读不到就**不启用**并写明原因 —— 不猜设备、不硬编码键名;
//   · 每帧真正推进的地方在 dt-boot.js 的 LOD 定时器里(它已经在跑 1s interval,
//     且带"离开页面即停"的守卫),这里只负责装配与暴露钩子;
//   · `?lod=1` 时才自动启用。默认**关闭**,保证默认场景与改前逐位一致。
//
// 为什么不在 index.html 再加一个 script 标签:
//   那个标签已经加了(入口唯一性由 test-lod-runtime 断言),但为了不引入"多个
//   setInterval 抢主线程"的问题,节拍复用 dt-boot 的既有 interval。
import { createLodRuntime } from './core/lod-runtime.js';

export const LOD_QUERY_AUTO = 'lod';

let runtime = null;
let booted = false;

function _autoEnabled() {
  try {
    const q = new URLSearchParams(window.location.search || '');
    const v = q.get(LOD_QUERY_AUTO);
    return v === '1' || v === 'true';
  } catch {
    return false;
  }
}

async function boot() {
  if (booted) return;
  booted = true;
  const t0 = Date.now();
  // 与 dt-boot 同口径:最多等 60s 钩子就绪
  while (Date.now() - t0 < 60000) {
    if (window.__SCENE__ && window.__CAMERA__ && Array.isArray(window.__PRODEVICES__)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const scene = window.__SCENE__;
  const camera = window.__CAMERA__;
  const devices = window.__PRODEVICES__;
  if (!scene || !camera || !Array.isArray(devices)) {
    window.__LODRX__ = {
      ready: false,
      enabled: false,
      lastError: 'SCENE/CAMERA/PRODEVICES 未就绪',
      enable: () => ({ ok: false, reason: 'NOT_READY' }),
      disable: () => ({ ok: false, reason: 'NOT_READY' }),
      update: () => ({ enabled: false, computed: false }),
      snapshot: () => ({ enabled: false, lastError: 'NOT_READY' }),
    };
    return;
  }
  try {
    runtime = createLodRuntime({
      sceneOf: () => window.__SCENE__,
      cameraOf: () => window.__CAMERA__,
      rendererOf: () => window.__RENDERER__ || null,
      devicesOf: () => window.__PRODEVICES__,
    });
    window.__LODRX__ = {
      ready: true,
      get enabled() { return runtime.enabled; },
      enable: (opts) => (opts && opts.tier ? (runtime.setTier(opts.tier), runtime.enable()) : runtime.enable()),
      disable: () => runtime.disable(),
      update: () => runtime.update(),
      setTier: (t) => runtime.setTier(t),
      snapshot: () => runtime.snapshot(),
      startCapture: () => runtime.startCapture(),
      stopCapture: () => runtime.stopCapture(),
      captured: () => runtime.captured(),
      // 面板文案口径:本模块只做**程序化 fake-LOD**,不是实测资产
      basis: '程序化 fake-LOD（无 glTF 资产，按零件比例分组）',
    };
    if (_autoEnabled()) runtime.enable();
  } catch (e) {
    window.__LODRX__ = {
      ready: false,
      enabled: false,
      lastError: String(e && e.message ? e.message : e),
      enable: () => ({ ok: false, reason: 'BOOT_FAILED' }),
      snapshot: () => ({ enabled: false, lastError: String(e && e.message ? e.message : e) }),
    };
  }
}

boot();
