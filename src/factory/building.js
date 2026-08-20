// 厂房建筑(T-003):钢结构厂房真实建模
// 组成:周边钢柱网 + 檐口连梁 + 人字屋架(下弦/上弦/竖杆)+ 彩钢屋面 + 天窗采光带
//      + 半透明外墙(彩钢墙裙 + 采光玻璃带)+ 端部山墙封板
// 设计原则:外墙与屋面均半透明,便于"透视观察内部"设备与布局(演示核心需求);
//          所有尺寸/颜色参数集中在 src/config/factory-layout.js 的 BUILDING 段。
import * as THREE from 'three';
import { SITE, BUILDING } from '../config/factory-layout.js';

// ---------- 材质 ----------
function createMaterials() {
  const steel = new THREE.MeshStandardMaterial({
    color: BUILDING.steel.color,
    metalness: BUILDING.steel.metalness,
    roughness: BUILDING.steel.roughness,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: BUILDING.roof.color,
    transparent: true,
    opacity: BUILDING.roof.opacity,
    side: THREE.DoubleSide,
    metalness: BUILDING.roof.metalness,
    roughness: BUILDING.roof.roughness,
  });
  const skylight = new THREE.MeshStandardMaterial({
    color: BUILDING.skylight.color,
    transparent: true,
    opacity: BUILDING.skylight.opacity,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(BUILDING.skylight.emissive),
    emissiveIntensity: BUILDING.skylight.emissiveIntensity,
    roughness: 0.2,
  });
  const dado = new THREE.MeshStandardMaterial({
    color: BUILDING.wall.dadoColor,
    transparent: true,
    opacity: BUILDING.wall.dadoOpacity,
    side: THREE.DoubleSide,
    metalness: 0.35,
    roughness: 0.6,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: BUILDING.wall.glassColor,
    transparent: true,
    opacity: BUILDING.wall.glassOpacity,
    side: THREE.DoubleSide,
    metalness: 0.1,
    roughness: 0.15,
  });
  return { steel, roof, skylight, dado, glass };
}

// ---------- 钢柱网(周边一圈 + 屋脊中柱,柱距 bay) ----------
function addColumns(group, mats) {
  const { w, d } = BUILDING.column;
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const bay = BUILDING.bay;
  const h = BUILDING.eaveHeight;
  const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.steel);
  col.castShadow = true;
  col.name = '钢柱';

  const add = (x, z) => {
    const c = col.clone();
    c.position.set(x, h / 2, z);
    group.add(c);
  };
  const zs = [-D / 2, D / 2];
  // 四周一圈
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += bay) {
    for (const z of zs) add(x, z);
  }
  for (let z = -D / 2 + bay; z <= D / 2 - bay + 1e-6; z += bay) {
    for (const x of [-W / 2, W / 2]) add(x, z);
  }
  // 屋脊中柱(支撑屋架下弦,防止屋面中部悬空感)
  for (let x = -W / 2 + bay; x <= W / 2 - bay + 1e-6; x += bay) {
    add(x, 0);
  }
  col.geometry.dispose(); // 克隆后释放模板几何
}

// ---------- 檐口连梁(顶部一圈) ----------
function addEaveBeams(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const y = BUILDING.eaveHeight - BUILDING.beam.h / 2;
  const mk = (w, h, len, x, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mats.steel);
    b.position.set(x, y, z);
    b.castShadow = true;
    group.add(b);
  };
  // 沿 X 两长边
  mk(W, BUILDING.beam.h, BUILDING.beam.w, 0, -D / 2);
  mk(W, BUILDING.beam.h, BUILDING.beam.w, 0, D / 2);
  // 沿 Z 两端
  mk(BUILDING.beam.w, BUILDING.beam.h, D, -W / 2, 0);
  mk(BUILDING.beam.w, BUILDING.beam.h, D, W / 2, 0);
}

// ---------- 人字屋架(沿 X 每隔 bay 一榀,跨 Z 方向) ----------
function addRoofTrusses(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const bay = BUILDING.bay;
  const eave = BUILDING.eaveHeight;
  const rise = BUILDING.roofRise;
  const half = D / 2;
  const slope = Math.atan2(rise, half); // 屋面坡角
  const rafterLen = Math.hypot(half, rise); // 上弦长度
  const { w: rw, h: rh } = BUILDING.rafter;

  const nTruss = Math.round(W / bay) + 1; // 榀数
  for (let i = 0; i < nTruss; i++) {
    const x = -W / 2 + i * bay;
    const t = new THREE.Group();
    t.name = '屋架';
    // 下弦(水平,沿 Z)
    const chord = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, D), mats.steel);
    chord.position.y = eave;
    chord.castShadow = true;
    t.add(chord);
    // 上弦 ×2(斜梁:从檐口到屋脊)
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rafterLen), mats.steel);
    rafter.castShadow = true;
    const r1 = rafter.clone();
    r1.position.set(0, eave + rise / 2, -half / 2);
    r1.rotation.x = -slope; // -Z 端(檐口)低,+Z 端(屋脊)高
    const r2 = rafter.clone();
    r2.position.set(0, eave + rise / 2, half / 2);
    r2.rotation.x = slope; // +Z 端(檐口)低
    t.add(r1, r2);
    // 竖杆(下弦→上弦):屋脊 + 两侧
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(BUILDING.post.w, 1, BUILDING.post.w),
      mats.steel
    );
    post.castShadow = true;
    const midH = eave + rise / 2;
    const pMid = post.clone();
    pMid.scale.y = rise;
    pMid.position.set(0, midH, 0);
    const pSide1 = post.clone();
    pSide1.scale.y = rise / 2;
    pSide1.position.set(0, eave + rise / 4, -half / 2);
    const pSide2 = pSide1.clone();
    pSide2.position.z = half / 2;
    t.add(pMid, pSide1, pSide2);

    t.position.x = x;
    group.add(t);
  }
}

// ---------- 彩钢屋面(两块坡面 + 天窗采光带) ----------
function addRoof(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const eave = BUILDING.eaveHeight;
  const rise = BUILDING.roofRise;
  const half = D / 2;
  const slope = Math.atan2(rise, half);
  const slopeLen = Math.hypot(half, rise);

  // 坡面几何:先水平放置(绕 X -90°),再绕 X 倾斜
  const panelGeo = new THREE.PlaneGeometry(W, slopeLen);
  panelGeo.rotateX(-Math.PI / 2); // 水平:宽沿 X,长沿 Z
  const mkPanel = (zCenter, tilt) => {
    const g = panelGeo.clone();
    g.rotateX(tilt); // 倾斜:一端抬升
    const p = new THREE.Mesh(g, mats.roof);
    p.position.set(0, eave + rise / 2, zCenter);
    p.receiveShadow = true;
    group.add(p);
  };
  // 左坡(z∈[-half,0]):-Z 端低,+Z 端(屋脊)高 → rotateX(-slope) 使 z>0 抬升
  mkPanel(-half / 2, -slope);
  // 右坡(z∈[0,half])+ 端低 → rotateX(+slope)
  mkPanel(half / 2, slope);

  // 天窗采光带:屋脊两侧沿 X 长条,平行屋面
  const skylightGeo = new THREE.PlaneGeometry(W, BUILDING.skylight.width);
  skylightGeo.rotateX(-Math.PI / 2);
  const mkSkylight = (zCenter, tilt) => {
    const g = skylightGeo.clone();
    g.rotateX(tilt);
    const s = new THREE.Mesh(g, mats.skylight);
    const dz = BUILDING.skylight.offsetZ;
    // 屋面板在 z 处高度 = eave + (half - |z|)/half * rise
    const y = eave + ((half - Math.abs(zCenter)) / half) * rise;
    s.position.set(0, y + 0.05, zCenter);
    group.add(s);
  };
  mkSkylight(-BUILDING.skylight.offsetZ, -slope);
  mkSkylight(BUILDING.skylight.offsetZ, slope);
}

// ---------- 外墙(彩钢墙裙 + 采光玻璃带) ----------
function addWalls(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const h = BUILDING.eaveHeight;
  const dadoH = BUILDING.wall.dadoHeight;

  // 墙裙:四面板(半透明彩钢)
  const mkPanel = (w, hh, x, z, ry) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mats.dado);
    p.rotation.y = ry;
    p.position.set(x, hh / 2, z);
    group.add(p);
  };
  // 沿 X 长边(z=±D/2),面朝外(绕 Y ±90°)
  mkPanel(W, dadoH, 0, -D / 2 - 0.05, 0);
  mkPanel(W, dadoH, 0, D / 2 + 0.05, Math.PI);
  // 沿 Z 端边(x=±W/2)
  mkPanel(D, dadoH, -W / 2 - 0.05, 0, Math.PI / 2);
  mkPanel(D, dadoH, W / 2 + 0.05, 0, -Math.PI / 2);

  // 上部采光玻璃带(3.5m → 檐口,半透明可透视内部)
  const glassH = h - dadoH;
  const mkGlass = (w, x, z, ry) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, glassH), mats.glass);
    p.rotation.y = ry;
    p.position.set(x, dadoH + glassH / 2, z);
    group.add(p);
  };
  mkGlass(W, 0, -D / 2 - 0.05, 0);
  mkGlass(W, 0, D / 2 + 0.05, Math.PI);
  mkGlass(D, -W / 2 - 0.05, 0, Math.PI / 2);
  mkGlass(D, W / 2 + 0.05, 0, -Math.PI / 2);
}

// ---------- 端部山墙封板(坡屋顶三角形) ----------
function addGables(group, mats) {
  const D = SITE.buildingDepth;
  const W = SITE.buildingWidth;
  const eave = BUILDING.eaveHeight;
  const rise = BUILDING.roofRise;
  const half = D / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  g.rotateY(Math.PI / 2); // XY 平面 → ZY 平面,面朝 ±X
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(g.clone(), mats.dado);
    m.position.set((sx * W) / 2 + sx * 0.05, eave, 0);
    group.add(m);
  }
}

// ---------- 入口:构建厂房 ----------
export function createBuilding(scene) {
  const group = new THREE.Group();
  group.name = '钢结构厂房';
  const mats = createMaterials();

  addColumns(group, mats);
  addEaveBeams(group, mats);
  addRoofTrusses(group, mats);
  addRoof(group, mats);
  addWalls(group, mats);
  addGables(group, mats);

  scene.add(group);
  return group;
}
