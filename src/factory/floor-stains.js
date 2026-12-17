// 地面油污/积水贴面（DT-208 验收句「玻璃/金属/橡胶/地面/油污/标识」中的「油污」）
// ---------------------------------------------------------------------------
// 为什么做这个：
//   DT-208 在 STATUS 里被标记为已完成，WBS 验收句（06-WBS与验收矩阵.md 第 79 行）写的是
//   「玻璃/金属/橡胶/地面/油污/标识」。但 `core/pbr-materials.js` 虽然定义了 `oil_stain` 槽，
//   **产品侧零消费** —— 12 个材质槽里 oil_stain / concrete_floor / aluminum / glass_coated
//   四个槽在 src/ 下没有任何引用（唯一消费者是 scripts/test-pbr-compat.mjs）。
//   也就是说「油污」这一项**从未真正落地**，属于验收句未达成却被标记完成的缺陷（纪律 E）。
//
// 物理依据（为什么这些位置会有油污/积水）：
//   · 四边磨边机 —— 湿磨工艺，磨削液/冷却水沿机身下沿外溢，在机身外侧地面形成水渍带；
//   · 玻璃清洗机 / 立式清洗干燥 —— 清洗段喷淋水沿辊道滴落，设备外侧地面有积水；
//   · 高压釜 —— 液压系统（快开门锁环油缸）渗油，釜体外侧地面常见油渍。
//   这些都是**湿加工工位**的共性现象，不是随机撒点。
//
// 设计：
//   ① 材质**走 `createThreeMaterial('oil_stain')`** —— 不在本文件另写一份颜色/粗糙度，
//      pbr-materials.js 保持单一事实源；
//   ② 用 InstancedMesh（一张圆片几何 × N 个实例），mesh 增量 = 1（远低于 300 预算）；
//   ③ 贴面 y 略高于地坪（+0.004）避免 z-fighting；
//   ④ **占地范围由调用方传入，不在本文件查表** —— 厂里设备坐标有多个来源
//      （ANDON.stations / 标签表 / 管网点位表 / main.js 建场入参），没有单一权威源；
//      在这里再查一次等于新增第二份事实源，设备挪位时会与真实位置悄悄分叉。
//      调用方给什么占地就贴什么位置，缺工位直接抛错而不是静默少一块。
//   ⑤ **锚在占地外侧，不写在设备中心偏移**（本轮返工的原因）：
//      首版用「设备中心 + dx/dz」，实测 5 个贴面**全部落在设备占地包围盒之内**——
//      高压釜那张被釜体整个盖住，垂直俯视截图里目标点邻域有/无贴面像素完全相同。
//      相对中心的偏移量隐含了「设备有多大」，设备一旦改尺寸贴面就会重新钻到设备底下，
//      而画面上只会表现为「油污不见了」。改为「占地边界 + margin 外侧 + 沿边比例定位」，
//      语义自解释，且与设备尺寸解耦。
//   ⑥ 边缘柔化（第 9 轮）：程序化 alphaMap（径向 smoothstep + 3/5 次谐波起伏边界）
//      让贴面边缘渐淡而非硬切；仍只补形状，材质数值全部来自 oil_stain 槽。
import * as THREE from 'three';
import { createThreeMaterial } from '../core/pbr-three-bridge.js';

// 油污成因分类：决定贴面的形状（油渍偏圆、积水偏长条）。
// kind 只影响布局，**不影响材质**（材质统一走 oil_stain 槽）。
// side  = 贴在设备占地的哪一条边外侧：S(+z 南) / N(−z 北) / E(+x 东) / W(−x 西)
// along = 沿该边的位置比例（0~1，0=minX/minZ 端，1=maxX/maxZ 端）
// margin= 贴面中心离该边的距离（米，必须 > 0：贴面落在设备外侧，不钻到设备底下）
// rx/rz = 椭圆半径（rx 沿世界 X、rz 沿世界 Z），rot = 贴地平面内旋转（弧度）
export const STAIN_SITES = Object.freeze([
  // 湿磨：磨削液外溢，机身南侧（操作侧）地面两摊
  { station: '四边磨边机', kind: 'coolant', side: 'S', along: 0.30, margin: 0.60, rx: 0.85, rz: 0.50, rot: 0.12 },
  { station: '四边磨边机', kind: 'coolant', side: 'S', along: 0.68, margin: 0.75, rx: 0.60, rz: 0.40, rot: -0.25 },
  // 清洗：喷淋水滴落，外侧积水带（长条，长轴沿机身方向）
  { station: '玻璃清洗机', kind: 'water', side: 'S', along: 0.55, margin: 0.60, rx: 1.20, rz: 0.42, rot: 0.04 },
  { station: '立式清洗干燥', kind: 'water', side: 'N', along: 0.40, margin: 0.75, rx: 0.95, rz: 0.42, rot: -0.10 },
  // 高压釜：液压渗油，釜体外侧地面
  { station: '高压釜', kind: 'oil', side: 'S', along: 0.35, margin: 0.95, rx: 0.55, rz: 0.38, rot: 0.30 },
]);

// 贴面离地高度：略高于地坪避免 z-fighting（地坪 y=0）。
const DECAL_Y = 0.004;

// 贴面边缘柔化（2026-12-17 第 9 轮 · DT-208 遗留「纯色椭圆、边缘生硬」）：
//   硬边椭圆（整张面 0.82 不透明、到几何边界一刀切）在俯视下像「贴纸」；
//   真实油渍/积水的边缘是渐淡的。此处**只补形状**（alpha 衰减）：
//   颜色 / 粗糙度 / 金属度 / 透明度仍全部来自 oil_stain 槽描述符，
//   不在本文件另写一份材质数值（pbr-materials.js 仍是单一事实源）。
//   衰减曲线抽成纯函数（node 无 DOM 也能直测）；画布像素生成见 makeStainAlphaTexture。
const STAIN_EDGE = Object.freeze({
  base: 0.86, // 基准边界半径（单位圆）
  amp3: 0.05, // 3 次谐波起伏（打破正圆）
  amp5: 0.03, // 5 次谐波起伏
  band: 0.40, // 过渡带宽度（占边界半径的比例）：从 ~0.52R 实心渐变到边界归零
});

/**
 * 贴面 alpha 衰减纯函数（单位圆坐标 u,v ∈ [-1,1]，返回不透明度系数 0~1）。
 * u,v 由 CircleGeometry 的 UV 线性映射而来：(x/r + 1)/2, (y/r + 1)/2。
 * @param {number} u
 * @param {number} v
 * @returns {number} 0~1（smoothstep 衰减；中心 = 1，边界外 = 0）
 */
export function stainAlphaAt(u, v) {
  const r = Math.sqrt(u * u + v * v);
  const ang = Math.atan2(v, u);
  const edgeR = STAIN_EDGE.base
    + STAIN_EDGE.amp3 * Math.sin(ang * 3 + 0.7)
    + STAIN_EDGE.amp5 * Math.sin(ang * 5 - 1.3);
  const t = Math.max(0, Math.min(1, (edgeR - r) / (edgeR * STAIN_EDGE.band)));
  return t * t * (3 - 2 * t);
}

// 程序化 alpha 贴图单例缓存（与 factory/materials.js 的程序化纹理同思路：
// 全厂 5 个实例共享 1 张 128×128 贴图，不额外增加网格）。
let _stainAlphaTex = null;
function makeStainAlphaTexture() {
  if (_stainAlphaTex) return _stainAlphaTex;
  if (typeof document === 'undefined') return null; // node 守卫/冒烟环境无 DOM：跳过贴图，材质仍可创建
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const g = Math.round(stainAlphaAt(u, v) * 255);
      const i = (y * size + x) * 4;
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; // alphaMap 是数据贴图（绿通道），不做 sRGB 解码
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.name = 'oil_stain_soft_edge';
  _stainAlphaTex = tex;
  return tex;
}

const SIDES = Object.freeze(['N', 'S', 'E', 'W']);

/**
 * 把「站点规格」解析成世界坐标锚点：贴在设备占地包围盒**外侧** margin 米处。
 * 供探针复用（探针不许手抄这套算法）。
 * @param {{side:string, along:number, margin:number}} site
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} footprint 设备占地世界包围盒
 * @returns {{x:number, z:number}}
 */
export function resolveStainAnchor(site, footprint) {
  const spanX = footprint.maxX - footprint.minX;
  const spanZ = footprint.maxZ - footprint.minZ;
  if (site.side === 'S') return { x: footprint.minX + site.along * spanX, z: footprint.maxZ + site.margin };
  if (site.side === 'N') return { x: footprint.minX + site.along * spanX, z: footprint.minZ - site.margin };
  if (site.side === 'E') return { x: footprint.maxX + site.margin, z: footprint.minZ + site.along * spanZ };
  if (site.side === 'W') return { x: footprint.minX - site.margin, z: footprint.minZ + site.along * spanZ };
  throw new Error(`floor-stains: 未知贴面边「${site.side}」（只支持 N/S/E/W）`);
}

/**
 * 创建地面油污/积水贴面。
 * @param {THREE.Scene} scene
 * @param {Record<string,{minX:number,maxX:number,minZ:number,maxZ:number}>} stationFootprints
 *        工位名 → 设备占地世界包围盒（调用方从场景实测提供）
 * @returns {{root:THREE.Group, count:number, material:THREE.Material, anchors:Array}|null}
 */
export function createFloorStains(scene, stationFootprints) {
  if (!scene || typeof scene.add !== 'function') return null;
  if (stationFootprints === null || typeof stationFootprints !== 'object') {
    throw new TypeError('createFloorStains: stationFootprints 必须是「工位名 → {minX,maxX,minZ,maxZ}」对象');
  }

  // 先全量校验再建模：缺工位**抛错**，不静默跳过 ——
  // 静默跳过会让「工位名改了」在画面上表现为「油污少了一块」，而真相是配置已漂移。
  for (const site of STAIN_SITES) {
    const fp = stationFootprints[site.station];
    const finite = !!fp && ['minX', 'maxX', 'minZ', 'maxZ'].every((k) => Number.isFinite(fp[k]));
    if (!finite || !(fp.maxX > fp.minX) || !(fp.maxZ > fp.minZ)) {
      throw new Error(`floor-stains: 缺少工位「${site.station}」的占地范围（调用方未提供或数值非法）`);
    }
    if (!SIDES.includes(site.side)) {
      throw new Error(`floor-stains: 工位「${site.station}」的贴面边「${site.side}」非法（只支持 N/S/E/W）`);
    }
    // margin 必须为正：贴面落在设备外侧。写成 ≤0 就是「贴面钻到设备底下」，
    // 画面上表现为油污消失，而根因在配置 —— 这里 fail-closed 拦下。
    if (!(site.margin > 0)) {
      throw new Error(`floor-stains: 工位「${site.station}」的 margin 必须 > 0（贴面不得压在设备占地内）`);
    }
  }

  const material = createThreeMaterial('oil_stain');
  // 贴面必须不写深度：它与地坪共面，靠 DECAL_Y 与 polygonOffset 分离。
  material.depthWrite = false;
  // 第 9 轮：柔边 —— alphaMap 只负责形状衰减（程序化径向渐变），
  // 颜色/粗糙度/金属度/opacity 仍来自 oil_stain 槽描述符。
  const softEdge = makeStainAlphaTexture();
  if (softEdge) {
    material.alphaMap = softEdge;
    material.needsUpdate = true;
  }

  // 圆片几何（单位半径），实例矩阵里做椭圆缩放 + 旋转。
  const geometry = new THREE.CircleGeometry(1, 24);

  const root = new THREE.Group();
  root.name = '地面油污贴面';

  const mesh = new THREE.InstancedMesh(geometry, material, STAIN_SITES.length);
  mesh.name = '油污/积水贴面(IM)';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // 贴面属于装饰层：不参与拾取（否则点地面会选中油污而不是地面）。
  mesh.userData.noPick = true;

  const dummy = new THREE.Object3D();
  const anchors = [];
  STAIN_SITES.forEach((site, i) => {
    const a = resolveStainAnchor(site, stationFootprints[site.station]);
    dummy.position.set(a.x, DECAL_Y, a.z);
    // CircleGeometry 默认在 XY 平面，绕 X 转 -90° 放平到 XZ 地面。
    dummy.rotation.set(-Math.PI / 2, 0, site.rot);
    dummy.scale.set(site.rx, site.rz, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    anchors.push({
      station: site.station, kind: site.kind, side: site.side,
      along: site.along, margin: site.margin,
      x: a.x, z: a.z, rx: site.rx, rz: site.rz, rot: site.rot,
    });
  });
  mesh.instanceMatrix.needsUpdate = true;

  root.add(mesh);
  scene.add(root);

  return { root, count: STAIN_SITES.length, material, anchors };
}
