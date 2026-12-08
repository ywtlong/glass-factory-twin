// 地面油污贴面旁路入口（不修改 main.js —— 纪律 F）
// ---------------------------------------------------------------------------
// 为什么单独一个入口：
//   `main.js` 被 9 个守卫「剥离后与备份逐字节一致」锁死，任何增量都必须走独立
//   module script（`dt-boot.js` 是先例）。本入口只读 `window.__SCENE__`，
//   不改主场景的任何既有对象。
//
// 占地从哪来（关键决策）：
//   **从场景里按 devKey 读设备根组的实际占地包围盒**（Box3.setFromObject），
//   不查任何布局表。厂里设备坐标有多个来源（ANDON.stations / 标签表 / 管网点位表 /
//   main.js 建场入参），没有单一权威源；再引一份进来，设备挪位时贴面会与真实位置
//   悄悄分叉。读场景 = 永远与画面对齐。
//   用包围盒而不是「根组坐标 + 偏移」：后者隐含设备尺寸，设备改尺寸后贴面会钻回
//   设备底下（首版就是这么翻车的，5 张贴面全被设备盖住）。
//   precise=false（用几何包围盒而非逐顶点）是**上近似**：占地只会算得偏大，
//   贴面因此只会离设备更远，不会压到设备上 —— 保守方向正确。
//
// 找不到设备怎么办：**不建贴面并记录原因**，不抛错 ——
//   旁路入口的纪律是「任何异常都吞掉，不阻断主场景」（见 dt-boot.js 头部）。
//   但原因必须落到 window.__FLOOR_STAINS__.error，供探针与守卫断言，不静默。
import * as THREE from 'three';
import { createFloorStains, STAIN_SITES } from './factory/floor-stains.js';

// devKey → 油污站点用到的工位中文名。devKey 是 main.js 挂在设备根组上的英文键
// （见 main.js:3178 `devRoot.userData.devKey = key`），中文名表在 main.js 内联数据里
// 旁路入口读不到，所以这里只能按 devKey 匹配。
// 键名取自 main.js 的 deviceReg 实测值（不是按中文名猜的）：
//   edging=四边磨边机 / washing=玻璃清洗机 / vwash=立式清洗干燥 / autoclave=高压釜
const STATION_DEVKEYS = Object.freeze({
  四边磨边机: 'edging',
  玻璃清洗机: 'washing',
  立式清洗干燥: 'vwash',
  高压釜: 'autoclave',
});

function collectStationFootprints(scene) {
  const want = new Map();
  for (const [cn, key] of Object.entries(STATION_DEVKEYS)) want.set(key, cn);

  const found = {};
  const seen = new Set();
  scene.traverse((o) => {
    const key = o && o.userData && typeof o.userData.devKey === 'string' ? o.userData.devKey : null;
    if (!key || !want.has(key) || seen.has(key)) return;
    if (o.isMesh) return; // 只收设备根组，不收零件
    seen.add(key);
    // 设备根组的世界占地：先刷新矩阵链，再取整棵子树的世界包围盒。
    o.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(o, false);
    if (box.isEmpty()) return;
    found[want.get(key)] = {
      minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z,
      topY: box.max.y,
    };
  });
  return found;
}

function boot() {
  const scene = window.__SCENE__;
  if (!scene || typeof scene.traverse !== 'function') return false;

  const footprints = collectStationFootprints(scene);
  const missing = [...new Set(STAIN_SITES.map((s) => s.station))].filter((n) => !footprints[n]);
  if (missing.length > 0) {
    // 不阻断主场景，但把缺口写出来（不静默少一块）。
    window.__FLOOR_STAINS__ = {
      ok: false, count: 0,
      error: `设备未在场景中找到：${missing.join('、')}`,
      expected: [...new Set(STAIN_SITES.map((s) => s.station))],
    };
    return true;
  }

  try {
    const built = createFloorStains(scene, footprints);
    window.__FLOOR_STAINS__ = {
      ok: !!built,
      count: built ? built.count : 0,
      stations: Object.keys(footprints),
      footprints,
      anchors: built ? built.anchors : [],
      slot: built && built.material ? built.material.userData.pbrSlot : null,
      signature: built && built.material ? built.material.userData.pbrSignature : null,
      error: null,
    };
  } catch (err) {
    window.__FLOOR_STAINS__ = {
      ok: false, count: 0,
      error: String(err && err.message ? err.message : err),
    };
  }
  return true;
}

// 与其它旁路入口一致的等待方式：轮询到场景就绪再挂载，最多等 60 秒。
// （不用 rAF —— headless 探针里 rAF 可能不触发，见项目既有纪律）
let waited = 0;
const timer = setInterval(() => {
  waited += 200;
  if (boot() || waited >= 60000) {
    clearInterval(timer);
    if (!window.__FLOOR_STAINS__) {
      window.__FLOOR_STAINS__ = { ok: false, count: 0, error: '等待场景超时（60s）' };
    }
  }
}, 200);
