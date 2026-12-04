// 玻璃物理折射档位开关(2026-11-09 性能改进,零 THREE / 零 DOM,node 可直测)
// ---------------------------------------------------------------------------
// 背景:MeshPhysicalMaterial.transmission > 0 时,three r185 会为透射材质额外执行
//   一次「全场景不透明物体」渲染(transmissionRenderTarget)。真机取证
//   docs/screenshots/perf-diag.json:本厂仅 102 个玻璃网格引用(74 个唯一材质),
//   却让每帧 drawCalls 从 8667 涨到 16343(+7676 ≈ +88%),三角形数同步翻倍。
// 处置:把「是否启用折射」纳入性能档位。高画质档保留 PBR 折射(演示特写看玻璃
//   质感);中/低档把 transmission 归零 → 玻璃仍按 opacity 半透明(视觉不退化为
//   不透明块),只是不再折射背景,同时省掉整遍场景重渲与相应着色器变体。
// 设计:
//   · 只收建场时 transmission>0 的材质并记住原值,切回高档可精确还原;
//   · 幂等:重复 set 同值不写材质、不触发 needsUpdate(避免无谓重编译);
//   · get() 回读材质真实状态而非内部标志,供 __QUALITY__.snapshot() 做独立核对点;
//   · collect() 在每次 set 时重跑,兼容首帧之后才创建的玻璃材质(T-102 惰性层)。
// ---------------------------------------------------------------------------

/**
 * @param {object} scene 具备 traverse(fn) 的 THREE.Scene(或 node 测试的等价桩)
 * @param {object} [opts] onDesiredChange(on) 同步材质工厂开关,覆盖此后新建的玻璃片;
 *                        designTransmissionOf(m) 回读玻璃「设计值」供高档精确还原
 * @returns {{set:(on:boolean)=>boolean, get:()=>boolean, stats:()=>object}}
 */
export function createGlassRefractionToggle(scene, opts = {}) {
  // 材质对象 → 原始 transmission 值(唯一事实源,去重后按引用保存)
  const originals = new Map();
  let desired = true;

  function collect() {
    if (!scene || typeof scene.traverse !== 'function') return;
    scene.traverse((obj) => {
      const mats = Array.isArray(obj.material)
        ? obj.material
        : (obj.material ? [obj.material] : []);
      for (const m of mats) {
        if (!m) continue;
        // 优先取「设计值」(关档时出生的玻璃片当前值已是 0,但仍需可还原);
        // 无设计值台账的材质(其他创建路径)退回当前 transmission,兼容旧行为。
        const design = opts && typeof opts.designTransmissionOf === 'function'
          ? opts.designTransmissionOf(m) : undefined;
        const original = (typeof design === 'number' && design > 0) ? design : m.transmission;
        if (typeof original === 'number' && original > 0 && !originals.has(m)) {
          originals.set(m, original);
        }
      }
    });
  }

  function get() {
    if (originals.size === 0) return desired;
    for (const [m] of originals) {
      if (m.transmission > 0) return true;
    }
    return false;
  }

  function set(on) {
    desired = !!on;
    // 先同步材质工厂:此后运行时新建的玻璃片直接以 transmission:0 出生,
    // 否则只要残留 1 个 transmissive 材质,three 仍会跑整遍透射通道(实测 5 片即复燃)。
    if (opts && typeof opts.onDesiredChange === 'function') opts.onDesiredChange(desired);
    collect(); // 捕获首帧之后惰性创建的玻璃材质
    for (const [m, original] of originals) {
      const target = desired ? original : 0;
      if (m.transmission !== target) {
        m.transmission = target;
        m.needsUpdate = true; // 切换 USE_TRANSMISSION 着色器变体
      }
    }
    return get();
  }

  function stats() {
    let active = 0;
    for (const [m] of originals) if (m.transmission > 0) active += 1;
    return { materials: originals.size, active, desired };
  }

  collect();
  return { set, get, stats };
}
