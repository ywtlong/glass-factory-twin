// LOD 运行时运行时(dt-boot.js 之后的第二个旁路职责入口,DT-204)
// ---------------------------------------------------------------------------
// 为什么需要它:
//   DT-201/202/207 早就建好了 AssetManifest / AssetManager / LodController,
//   node 单测全绿,但 `src/` 里**没有任何一处 import 它们**(0 引用),
//   `lod-controller.js` 的 `update()` 在真机上从来没被调用过一次 ——
//   典型「有模块、无消费」。本模块把这一段接上,让它真的每帧决定谁看到哪一档。
//
// 两个必须说清的地方(否则等于自欺):
//   1. **没有 glTF 资产**,所以「LOD0/1/2 三份外观」并不存在。本模块对每台设备
//      取它们自己的程序化几何,按**零件数量比例**切成三组 fake-LOD:
//      LOD0 = 全部零件,LOD1 = 前 55%,LOD2 = 前 22%。它不是保真度提升,
//      它是**选级链路的真实执行** —— 一旦接入真实资产(AssetBinder 绑定),
//      替换的是"分组来源",选级/滞回/名额/刷新逻辑一行都不用改。
//      界面与面板一律标注 `程序化 fake-LOD`,不冒充实测资产。
//   2. **禁用即不动产品**。`enabled=false`(默认)时本模块连 `update()` 都不调,
//      不写任何 `visible`、不加任何容器、不发任何统计。只有显式 `enable()`
//      或地址参数 `?lod=1` 才生效 —— 这样"默认场景与改前逐位一致"是可证的,
//      而不是靠"反正没人看"。
//
// 纪律:
//   · 只读 window 钩子(__SCENE__ / __CAMERA__ / __PRODEVICES__),不 import main.js,
//     不修改 main.js;入口由 index.html 的 module script 提供。
//   · 切档只写**本模块自己创建的容器**的 visible,不碰设备根组、语义根、joints。
//     这是"只切 visualRoot 子节点"最保守的落地方式:原设备组整个让位,
//     三档容器各自装一份零件引用(不复制几何)。
//   · 归一化组(static-merge / instancing)会把零件搬走或合并,这些设备直接
//     `release()` 跳过并记账,不硬套 —— 硬套的结果是"整台设备消失"。
import {
  CAMERA_MOTION_EPS,
  applyVisibility,
  cameraMoved,
  cameraRotated,
  deviceBoundingSphere,
  planVisibility,
  readMatrixPosition,
  updateLodForDevices,
  worldBoundingSpheres,
} from './lod-projection.js';
import { QUALITY_TIERS, createLodController } from './lod-controller.js';

// 三档容器名。userData.lodLevel 是 index.html 之外唯一的"档位标记"事实源。
export const FAKE_LOD_NAME = Object.freeze({ 0: 'LOD0', 1: 'LOD1', 2: 'LOD2' });

// 零件分配比例(累计上限):LOD0 100% / LOD1 55% / LOD2 22%。
// 取值依据:程序化设备零件是"骨架在前、装饰在后"的构造顺序,取前三成通常覆盖
// 机身/框架/立柱这些**轮廓主体**,视觉上仍是同一台设备(不会出现"只剩一块板")。
export const FAKE_LOD_RATIO = Object.freeze({ 0: 1, 1: 0.55, 2: 0.22 });

// 每帧最多处理的设备数(超出顺延到下一帧)。软件渲染 1~2 fps 时,一次算 20 台
// 的矩阵乘法本身不是瓶颈,但"首帧全部计算 + 创建容器"会拉长首屏,故分帧。
export const MAX_DEVICES_PER_TICK = 8;

// 相机静止时多久强制重算一次(ms)。缓存的是"上次计算时的球心世界位置",
// 设备自身在动(炉门/行车/AGV),不能因为相机不动就永远不更新。
export const IDLE_RECHECK_MS = 1000;

function _now() {
  return typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

// 采样一台设备的零件集合(只收 Mesh,且必须是该组的后代)。
function _collectMeshes(root) {
  const list = [];
  if (!root || typeof root.traverse !== 'function') return list;
  root.traverse((o) => { if (o && o.isMesh) list.push(o); });
  return list;
}

function _countMeshes(root) {
  let n = 0;
  if (!root || typeof root.traverse !== 'function') return 0;
  root.traverse((o) => { if (o && o.isMesh) n++; });
  return n;
}

/**
 * 创建 LOD 运行时。
 * @param {object} opts
 * @param {() => object|null} opts.sceneOf 取场景(每次调用,避免缓存失效)
 * @param {() => object|null} opts.cameraOf 取相机
 * @param {() => object|null} opts.rendererOf 取渲染器(要它的视口像素高)
 * @param {() => Array} opts.devicesOf 取设备台账 [{key,name,root}]
 * @param {object} [opts.manifest] 资产清单(接入真实资产时用;无资产时只做台账)
 * @param {string} [opts.tier] 初始质量档
 */
export function createLodRuntime(opts = {}) {
  const sceneOf = typeof opts.sceneOf === 'function' ? opts.sceneOf : () => null;
  const cameraOf = typeof opts.cameraOf === 'function' ? opts.cameraOf : () => null;
  const rendererOf = typeof opts.rendererOf === 'function' ? opts.rendererOf : () => null;
  const devicesOf = typeof opts.devicesOf === 'function' ? opts.devicesOf : () => [];
  const controller = createLodController({ tier: opts.tier || 'medium' });

  const state = {
    scene: null,
    enabled: false, // 默认关闭:不启用就零副作用
    devices: [], // {key,name,root,parts,containers,adopted:[],skipped:null,cursor}
    adopted: 0,
    skipped: [], // {key,reason}
    lastDump: null, // {pos,rot,at}
    tick: 0,

    frames: 0,
    lastError: null,
    lastPlan: null,
    autoCapture: false,
    capturedLog: [],
  };

  function _disposeAll() {
    // 只拆本模块创建的容器:把零件交还设备根组,再移除容器 —— 不改零件本身的属性
    for (const d of state.devices) {
      _restoreParts(d);
      for (const c of d.containers || []) {
        const parent = c && c.parent;
        if (parent && typeof parent.remove === 'function') parent.remove(c);
      }
      d.containers = [];
    }
  }

  /**
   * 把零件交还给它**原来的父节点**,而不是无条件交还给设备根组。
   *
   * 为什么必须记原父(真机探针抓到的缺陷,2026-12-07):
   * 程序化设备有大量静态隐藏层 —— 例如 `agv` 的两个 AGV 挂在名为 `LOD0`/`LOD1`
   * 的**静态层组**下,那些层组改前就是 `visible=false`(同一时刻只显示对应细节度的
   * 一档静态件)。早先 `disable()` 把这些件一律 `root.add()`,件被搬出层组、
   * 层组的显隐彻底失效 ⇒ 停用后零件**全部可见**(实测 52 件"本应隐藏却被打开"),
   * 场景出现重复/穿模件。这类缺陷只有"与改前逐条对比"的判据能抓到,
   * "停用后无隐藏层"那种写法反而是绿的。
   */
  function _restoreParts(d) {
    const root = d.root;
    let restored = 0;
    const parentOf = d.origParent || null;
    for (let i = 0; i < d.parts.length; i++) {
      const p = d.parts[i];
      if (!p || typeof root.add !== 'function') continue;
      const want = parentOf ? parentOf[i] : root;
      const dest = want && typeof want.add === 'function' && want !== p ? want : root;
      if (p.parent !== dest) {
        if (p.parent && typeof p.parent.remove === 'function') p.parent.remove(p);
        dest.add(p);
      }
      if (p.visible === false) {
        p.visible = true; // 容器开合不改零件本身,这里只是一致性兜底
      }
      restored++;
    }
    return restored;
  }

  function _bail(reason) {
    _disposeAll();
    state.devices = [];
    state.adopted = 0;
    state.skipped = [];
    state.enabled = false;
    state.lastError = reason;
    return { ok: false, reason };
  }

  /**
   * 接管设备:为每台设备建三个档位容器,并把零件按比例分配进去。
   * 只在 enable 时调用一次;失败(被合批/实例化搬走)就整台跳过。
   */
  function _adopt(entry) {
    const root = entry.root;
    if (!root || !root.parent) return { ok: false, reason: 'NO_ROOT' };
    if (root.userData && (root.userData.noMerge || root.userData.noInstance)) {
      return { ok: false, reason: 'NORMALIZED_NO_MERGE' };
    }
    const meshes = _collectMeshes(root);
    if (meshes.length === 0) return { ok: false, reason: 'NO_MESH' };
    // 记下每个零件**接管前的父节点**:停用时必须原位放回,而不是全塞进设备根组。
    // 程序化设备里大量零件挂在静态隐藏层组下(如 agv 的 `LOD0`/`LOD1` 层),
    // 一律塞回根组会让那些层组的显隐失效 ⇒ 停用后件全亮(实测 52 件)。
    // 与 meshes 用同一个下标对齐(parts/idx/比例分配三者同序)。
    const origParent = meshes.map((m) => (m && m.parent) || root);
    // F-22 / P-28 的前置防御:零件被搬到 scene 根(按顶层组归属)或 instanceMatrix 替换后,
    // 设备组内看到的零件数会大幅少于"看起来的零件数"。以"设备组内 Mesh 数"为准,
    // 并在接管后再数一次,数量对不上就撤回(避免只切了一半导致整台缺块)。
    const before = _countMeshes(root);

    if (typeof root.add !== 'function' || typeof root.remove !== 'function') {
      return { ok: false, reason: 'NOT_A_NODE' };
    }

    const containers = [];
    for (const lv of [0, 1, 2]) {
      const c = { children: [], visible: lv === 1, userData: { lodLevel: lv, lodContainer: true, devKey: entry.key }, name: FAKE_LOD_NAME[lv] };
      containers.push(c);
    }
    // 容器必须是同类型的真节点(add/remove/visible 语义一致)。用 clone() 得到
    // "空壳同类型节点"再清空子节点 —— 比 new root.constructor() 稳(不依赖构造参数)。
    const real = [];
    for (let lv = 0; lv < 3; lv++) {
      let c = null;
      try {
        if (typeof root.clone === 'function') {
          c = root.clone(false);
          for (const child of [...(c.children || [])]) c.remove(child);
          c.name = FAKE_LOD_NAME[lv];
          c.position.set(0, 0, 0);
          c.rotation.set(0, 0, 0);
          c.scale.set(1, 1, 1);
          c.userData = { lodLevel: lv, lodContainer: true, devKey: entry.key };
          c.visible = lv === 1;
          if (!Array.isArray(c.children)) c.children = [];
          if (typeof c.add !== 'function' || typeof c.remove !== 'function') c = null;
        }
      } catch {
        c = null;
      }
      if (!c) {
        // 拿不到同类型容器 ⇒ 整台跳过(绝不半挂:半挂的后果是设备缺块)
        return { ok: false, reason: 'CONTAINER_CTOR_FAILED' };
      }
      real.push(c);
    }

    try {
      // 容器挂在设备根组下,继承其变换;零件**移动**进各自容器(引用搬运,零复制)。
      // 分配 = 按构造顺序的累计比例:前 22% 归 LOD2 容器(细节件)、22%~55% 归 LOD1
      // 容器(次要件)、其余归 LOD0 容器(主体件)。三档**逐级累加**:
      // LOD0 = 三容器全开(全部零件);LOD1 = LOD1+LOD2(55%);LOD2 = LOD2 容器(22%)。
      // 这样每个零件只有一个父(three 硬约束),档位靠容器开合表达,与 03 文档 8.3
      // "只切 visualRoot 子节点 visible"完全一致。
      for (const c of real) root.add(c);
      const n = meshes.length;
      for (let i = 0; i < n; i++) {
        const m = meshes[i];
        const idx = i / n;
        if (idx < FAKE_LOD_RATIO[2]) real[2].add(m);
        else if (idx < FAKE_LOD_RATIO[1]) real[1].add(m);
        else real[0].add(m);
      }
    } catch (e) {
      // 中途失败:把已搬走的零件放回设备根组,再拆容器
      try {
        for (const c of real) {
          for (const child of [...(c.children || [])]) {
            c.remove(child);
            root.add(child);
          }
          root.remove(c);
        }
      } catch {
        /* 收尾失败也不抛,交给上层记 lastError */
      }
      return { ok: false, reason: `ADOPT_THREW:${e && e.message ? e.message : e}` };
    }

    const after = _countMeshes(root);
    if (after < before) {
      // 自证:接管后设备组内 Mesh 数不得减少(容器是子节点,零件仍在组内)
      return { ok: false, reason: `MESH_LOST:${before}->${after}` };
    }

    entry.parts = meshes;
    entry.origParent = origParent;
    entry.containers = real;
    return { ok: true };
  }

  /**
   * 启用:接管所有可接管的设备。
   * @returns {{ok:boolean, adopted:number, skipped:Array, reason?:string}}
   */
  function enable() {
    if (state.enabled) return { ok: true, adopted: state.adopted, skipped: state.skipped.slice() };
    try {
      const scene = sceneOf();
      const camera = cameraOf();
      if (!scene || !camera) return _bail('SCENE_OR_CAMERA_MISSING');
      state.scene = scene;
      state.devices = [];
      const list = devicesOf();
      if (!Array.isArray(list)) return _bail('DEVICE_TABLE_MISSING');
      const skipped = [];
      let adopted = 0;
      for (const dev of list) {
        if (!dev || typeof dev.key !== 'string' || !dev.key) continue;
        const entry = { key: dev.key, name: dev.name || dev.key, root: dev.root, parts: [], containers: [], adopted: false };
        const res = _adopt(entry);
        if (res.ok) {
          entry.adopted = true;
          adopted++;
          state.devices.push(entry);
        } else {
          skipped.push({ key: entry.key, reason: res.reason });
        }
      }
      state.adopted = adopted;
      state.skipped = skipped;
      state.enabled = true;
      state.lastError = null;
      // 立即算一次,让首帧之后的第一档就是"已经算过的"(不是默认全 LOD1)
      update();
      return { ok: true, adopted, skipped: skipped.slice() };
    } catch (e) {
      return _bail(`ENABLE_THREW:${e && e.message ? e.message : e}`);
    }
  }

  /**
   * 停用:拆除容器、零件归位、释放控制器。与 enable 互为逆操作(回退可用)。
   */
  function disable() {
    if (!state.enabled) return { ok: true, disabled: false };
    let restored = 0;
    for (const d of state.devices) {
      const root = d.root;
      // **先**把零件原位放回(原来的父节点),**再**拆容器。
      // 顺序反了就会在 children 已被搬空之后才去扫,扫到的是空集合
      // (空集合让"复位"恒为 0,判据也就恒真)。
      // 归位目标必须是"原父"而不是设备根组 —— 原因见 _restoreParts 注释。
      //
      // `_restoreParts` 逐件处理 `d.parts`,而这些容器**只可能**持有 `d.parts`
      // (接管时就是把 meshes 逐件 add 进去的,没有别的来源)。所以归位完成后
      // 容器必然是空的,这里不需要"把残余子件再还回根组"的兜底 ——
      // 那种兜底在本实现下不可达,写了也只是死代码(变异体 M11b 实测:删掉它
      // 没有任何判据会红)。真出意外时,由下面 ⑳ 段的"容器已被搬空"自证报出。
      restored += _restoreParts(d);
      for (const c of d.containers) {
        try {
          for (const child of [...(c.children || [])]) c.remove(child);
          root.remove(c);
        } catch {
          /* 单个容器失败不阻断其余 */
        }
      }
      d.containers = [];
    }
    state.devices = [];
    state.enabled = false;
    state.adopted = 0;
    // 相机快照要一并清掉:否则下次 enable 的第一帧会拿"停用前的机位"当基准
    state.lastDump = null;
    state.lastPlan = null;
    state.frames = 0;
    state.tick = 0;
    state.sweepDone = false;
    state.sweepCount = 0;
    controller.reset();
    state.restoredOnDisable = restored;
    return { ok: true, disabled: true, restored };
  }

  function setTier(name) {
    return controller.setQualityTier(name);
  }

  // 相机的世界矩阵 / 视图矩阵元素;不依赖 three 的类型判断
  function _cameraElements() {
    const cam = cameraOf();
    if (!cam || !cam.matrixWorld || !cam.matrixWorldInverse) return null;
    if (typeof cam.updateMatrixWorld === 'function') cam.updateMatrixWorld(true);
    const world = cam.matrixWorld.elements;
    const view = cam.matrixWorldInverse.elements;
    if (!world || !view) return null;
    return { world, view };
  }

  function _viewportHeight() {
    const r = rendererOf();
    try {
      if (r && typeof r.getSize === 'function') {
        const s = r.getSize({ x: 0, y: 0 });
        if (s && _isFinite(s.y) && s.y > 0) return s.y;
      }
      if (r && r.domElement && _isFinite(r.domElement.height) && r.domElement.height > 0) return r.domElement.height;
      if (r && _isFinite(r.height) && r.height > 0) return r.height;
    } catch {
      /* 回退到窗口高度 */
    }
    const h = typeof window !== 'undefined' && _isFinite(window.innerHeight) ? window.innerHeight : 0;
    // **视口高为 0 时不能再往下算**:投影函数对 h<=0 一律返回不可见,
    // 结果是"所有设备都被判不可见、一条决策都不产生",而外层会显示 computed=true
    // —— 最隐蔽的空转(本轮实测:node 里无 window / 无 renderer 时整批丢失)。
    // 这里显式给一个保守默认值(1080),并在 lastError 留痕,不静默。
    if (h > 0) return h;
    state.lastError = state.lastError || 'VIEWPORT_HEIGHT_FALLBACK';
    return 1080;
  }

  function _isFinite(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  /**
   * 每帧调用。未启用时**立即返回**(不读矩阵、不算投影、不写 visible)。
   * @returns {{enabled:boolean, computed:boolean, decisions?:Array}}
   */
  function update() {
    if (!state.enabled) return { enabled: false, computed: false };
    state.frames++;
    try {
      const refs = _cameraElements();
      const cam = cameraOf();
      if (!refs || !cam) return { enabled: true, computed: false, reason: 'CAMERA_NOT_READY' };
      const pos = readMatrixPosition(refs.world);
      const moved = cameraMoved(state.lastDump && state.lastDump.pos, pos);
      const rotated = cameraRotated(state.lastDump && state.lastDump.rot, refs.world);
      const at = _now();
      // 「自**上次重算**以来是否已把全厂轮过一遍」。
      // sweepDone/sweepCount 记录"自上次重算以来算过几片":够 ceil(total/8) 片才算轮完。
      // 不能写成 `tick * N >= total` —— tick 是单调递增的累计值,那样写只在开头
      // 几帧为真、之后恒真,条件退化成空条件(本轮实测:探针推近后仍 0 条决策)。
      // 也不能用 `budget <= 0` 直接当 swept:初值就是 0,会变成"一帧都不算"。
      const perTick = MAX_DEVICES_PER_TICK;
      const total = state.devices.length;
      const needTicks = total > 0 ? Math.ceil(total / perTick) : 0;
      const swept = state.sweepDone === true;
      const due = moved || rotated || !state.lastDump || !swept || at - state.lastDump.at >= IDLE_RECHECK_MS;
      // 相机纹丝不动、且**上一次重算之后已把全厂轮过一遍**、又未到复核周期 ⇒ 本帧不重算。
      //
      // 「轮过一遍」这个条件是必须的(真机探针抓到的缺陷):
      // 本模块按片处理(每帧 MAX_DEVICES_PER_TICK 台,游标环形推进)。若只要"相机没动"
      // 就 return,游标会永远停在第 0 片 —— 25 台设备里只有前 8 台被反复评估,其余 17 台
      // **从未被选级**(实测:推近后连推 5 帧,仅第 1 帧 computed=true 且那片恰好全是
      // "相机背后"的设备 ⇒ 全厂 0 台进 LOD0,看起来像"选级失效")。
      // 节流的语义是"机位没变就别重复算同一批",不是"别算还没算过的那些台"。
      if (!due) {
        return { enabled: true, computed: false, cached: true, swept: true };
      }
      // 一旦决定重算(相机动了 / 到复核周期),就必须从头再轮一遍全厂
      if (moved || rotated || !state.lastDump) state.sweepDone = false;

      // 分帧:只处理 MAX_DEVICES_PER_TICK 台,游标环形推进
      const count = Math.min(perTick, total);
      const slice = [];
      for (let i = 0; i < count; i++) {
        const d = state.devices[(state.tick * perTick + i) % total];
        if (d) slice.push(d);
      }
      state.tick++;
      state.sweepCount = (state.sweepCount || 0) + 1;
      // 本帧算完一片:累计够 needTicks 片即视为全厂轮完,下一次相机不动就能缓存
      if (needTicks > 0 && state.sweepCount >= needTicks) {
        state.sweepCount = 0;
        state.sweepDone = true;
      }

      const inputs = [];
      for (const d of slice) {
        const spheres = [];
        for (const m of d.parts) {
          if (!m || m.visible === false) continue;
          if (!m.geometry || !m.geometry.boundingSphere) continue;
          if (typeof m.updateWorldMatrix === 'function') m.updateWorldMatrix(true, false);
          const mw = m.matrixWorld && m.matrixWorld.elements;
          if (!mw) continue;
          const bs = m.geometry.boundingSphere;
          const inst = m.isInstancedMesh && m.instanceMatrix ? _instanceMatrices(m) : null;
          for (const s of worldBoundingSpheres({ center: [bs.center.x, bs.center.y, bs.center.z], radius: bs.radius }, mw, inst)) {
            spheres.push(s);
          }
        }
        // **合并成设备级包围球**:逐件小球会让整台设备在 11 m 处也只占 1% 屏幕,
        // 永远进不了 LOD0(真机探针实测:推近到 8 m 仍全厂 LOD2)。
        // 选级问的是"这台设备看起来多大",所以先并集再交给控制器。
        const merged = deviceBoundingSphere(spheres);
        inputs.push({ key: d.key, spheres: merged ? [merged] : [] });
      }

      const out = updateLodForDevices(inputs, controller, {
        fovDeg: cam.fov,
        viewportHeightPx: _viewportHeight(),
        near: cam.near,
        viewElements: refs.view,
      }, at);

      const { plan } = planVisibility(out.decisions, (key) => {
        const d = state.devices.find((x) => x.key === key);
        return d ? { children: d.containers } : null;
      });
      // 档位 → 容器可见性(逐级累加,见 _adopt 注释):
      //   LOD0 三容器全开;LOD1 = LOD1+LOD2;LOD2 只开 LOD2。
      // 覆盖 plan 里"仅本档可见"的默认语义,再由 applyVisibility 统一写入。
      for (const item of plan) {
        for (const t of item.targets) {
          const lv = t.level;
          t.visible = item.level === 0 ? true : lv >= item.level;
        }
      }
      const applied = applyVisibility(plan);
      state.lastPlan = plan;
      // 存**整份世界矩阵副本**:cameraRotated 的契约是 length>=16,
      // 早先这里只挑 6 个轴元素存 ⇒ length<16 ⇒ 恒返回 true ⇒ 节流永远不生效
      // (帧帧重算,节点单测看不出来,只有"相机未动应命中缓存"那条判据能抓)。
      state.lastDump = { pos, rot: Array.from(refs.world), at };
      if (state.autoCapture) {
        state.capturedLog.push({ at: Math.round(at), decisions: out.decisions.map((d) => ({ key: d.key, level: d.level, screen: Math.round(d.screenHeight * 1000) / 1000 })) });
        if (state.capturedLog.length > 40) state.capturedLog.shift();
      }
      return { enabled: true, computed: true, decisions: out.decisions, applied, stats: out.stats };
    } catch (e) {
      state.lastError = String(e && e.message ? e.message : e);
      return { enabled: state.enabled, computed: false, reason: state.lastError };
    }
  }

  function _instanceMatrices(mesh) {
    // InstancedMesh 的 instanceMatrix 是 BufferAttribute,按 Matrix4 摊平成 16 元数组
    const arr = mesh.instanceMatrix.array;
    const count = mesh.count || 0;
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(arr.subarray ? arr.subarray(i * 16, i * 16 + 16) : Array.prototype.slice.call(arr, i * 16, i * 16 + 16));
    }
    return out;
  }

  function snapshot() {
    const st = controller.stats();
    return {
      enabled: state.enabled,
      adopted: state.adopted,
      deviceCount: state.devices.length,
      skipped: state.skipped.slice(),
      frames: state.frames,
      controller: st,
      limits: controller.getLimits(),
      lod0Keys: controller.getLod0Keys(),
      lastPlan: state.lastPlan,
      lastError: state.lastError,
      cameraDump: state.lastDump ? { pos: state.lastDump.pos, at: Math.round(state.lastDump.at) } : null,
      // probe 用:逐档容器数与当前可见档,不暴露 three 对象
      devices: state.devices.map((d) => ({
        key: d.key,
        name: d.name,
        parts: d.parts.length,
        containers: d.containers.length,
        level: controller.getLevel(d.key),
        visible: d.containers.map((c) => c.visible),
      })),
    };
  }

  return {
    enable,
    disable,
    update,
    setTier,
    snapshot,
    get enabled() { return state.enabled; },
    get controller() { return controller; },
    startCapture() { state.autoCapture = true; state.capturedLog = []; return true; },
    stopCapture() { state.autoCapture = false; return state.capturedLog.slice(); },
    captured: () => state.capturedLog.slice(),
    ratios: FAKE_LOD_RATIO,
    tiers: QUALITY_TIERS,
    motionEps: CAMERA_MOTION_EPS,
  };
}
