// 厂房建筑(T-003):钢结构厂房真实建模
// 组成:周边钢柱网 + 檐口连梁 + 多跨人字屋架(下弦/上弦/竖杆)+ 彩钢屋面 + 天窗采光带
//      + 半透明外墙(彩钢墙裙 + 采光玻璃带)+ 端部山墙封板
// 设计原则:外墙与屋面均半透明,便于"透视观察内部"设备与布局(演示核心需求);
//          所有尺寸/颜色参数集中在 src/config/factory-layout.js 的 BUILDING 段。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
//   本轮仅补溯源注释,不改几何。官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置(相邻
//   2 个安全出口最近边缘水平距离≥5m);3.7.2 每个防火分区安全出口不应少于 2 个(强制性
//   条文);3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散门最小净宽≥0.90m、
//   疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 本模块定位:**厂房主体形态**(柱网/屋架/屋面/采光带/女儿墙),依据 reality-plan §1.2 的
//   真实厂房尺度与"一字型/L 型"展开规律;防火相关仅涉及**防火分区与安全出口布置**的几何
//   留位,规范条文见 GB 50016 3.7(安全疏散)。
// S4 · L2 结构修正(U-14 迭代策略):将"80m 单跨屋架"改为"多跨(默认 4 跨)+ 柱列落通道
//   轴线(谷线内柱)+ 檩条(每坡 perSlope 根)"。屋盖几何唯一事实源见 src/factory/roof-profile.js
//   (ROOF / roofY / roofSlope),本模块与 pv-system / vent-system 共用,杜绝"单脊 z=0"拓扑漂移。

import * as THREE from 'three';
import { SITE, BUILDING } from '../config/factory-layout.js';
import { ROOF, roofY, roofSlope } from './roof-profile.js';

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

// ---------- 通用构件(局部坐标:构件长轴向由参数显式给定) ----------
// 竖直钢柱(沿 Y)
function addColumn(group, mats, x, z, h) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(BUILDING.column.w, h, BUILDING.column.d),
    mats.steel
  );
  m.position.set(x, h / 2, z);
  m.castShadow = true;
  m.name = '钢柱';
  group.add(m);
  return m;
}

// 沿 X 的通长水平梁(檐口连梁 / 屋架下弦等),长度 len,截面 h(竖)× w(进深)
function addBeamX(group, mats, z, y, len, w, h, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, w), mats.steel);
  m.position.set(0, y, z);
  m.castShadow = true;
  if (name) m.name = name;
  group.add(m);
  return m;
}

// 斜杆/屋架弦杆:连接两点 p0→p1(局部坐标,dx 通常=0),自动绕 X 倾斜
function addRafter(group, mats, p0, p1, w, h, name) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mats.steel);
  m.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
  if (Math.abs(dy) > 1e-9 || Math.abs(dz) > 1e-9) m.rotation.x = -Math.atan2(dy, dz);
  if (Math.abs(dx) > 1e-9) m.rotation.y = Math.atan2(dx, Math.hypot(dy, dz));
  m.castShadow = true;
  if (name) m.name = name;
  group.add(m);
  return m;
}

// 檩条(沿 X 通长,随屋面坡度倾斜),位于 (z, y)
function addPurlin(group, mats, z, y, len, slopeTilt, pur, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, pur.h, pur.w), mats.steel);
  m.position.set(0, y, z);
  m.rotation.x = slopeTilt; // 随屋面坡向倾斜
  m.castShadow = true;
  if (name) m.name = name;
  group.add(m);
  return m;
}

// ---------- 钢柱网(周边一圈 + 谷线内柱) ----------
// S4 · L2:跨间谷线(z=各 valley)设内柱支承天沟,柱列落通道轴线。
function addColumns(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const bay = BUILDING.bay;
  const h = BUILDING.eaveHeight;

  // 四周一圈(沿 X 两长边 + 沿 Z 两端)
  const zs = [-D / 2, D / 2];
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += bay) {
    for (const z of zs) addColumn(group, mats, x, z, h);
  }
  for (let z = -D / 2 + bay; z <= D / 2 - bay + 1e-6; z += bay) {
    for (const x of [-W / 2, W / 2]) addColumn(group, mats, x, z, h);
  }
  // 谷线内柱(支承跨间天沟/内天沟,避免屋面中部悬空;仅取内部谷线,周边 ±D/2 已覆盖)
  for (const vz of ROOF.valleyZs) {
    if (Math.abs(vz + D / 2) < 1e-6 || Math.abs(vz - D / 2) < 1e-6) continue;
    for (let x = -W / 2 + bay; x <= W / 2 - bay + 1e-6; x += bay) {
      addColumn(group, mats, x, vz, h);
    }
  }
}

// ---------- 檐口连梁(各谷线 + 两端) ----------
function addEaveBeams(group, mats) {
  const W = SITE.buildingWidth;
  const D = SITE.buildingDepth;
  const y = BUILDING.eaveHeight - BUILDING.beam.h / 2;
  // 沿 X 两长边(周边)
  addBeamX(group, mats, -D / 2, y, W, BUILDING.beam.w, BUILDING.beam.h, '檐口连梁');
  addBeamX(group, mats, D / 2, y, W, BUILDING.beam.w, BUILDING.beam.h, '檐口连梁');
  // 各内部谷线沿 X 连梁(柱顶联系梁,贯通跨间)
  for (const vz of ROOF.valleyZs) {
    if (Math.abs(vz + D / 2) < 1e-6 || Math.abs(vz - D / 2) < 1e-6) continue;
    addBeamX(group, mats, vz, y, W, BUILDING.beam.w, BUILDING.beam.h, '檐口连梁');
  }
  // 沿 Z 两端(山墙顶联系)
  addBeamX(group, mats, 0, y, D, BUILDING.beam.w, BUILDING.beam.h, '檐口连梁');
  const endBeam = group.children[group.children.length - 1];
  endBeam.rotation.y = Math.PI / 2;
  endBeam.position.set(-W / 2, y, 0);
  const endBeam2 = endBeam.clone();
  endBeam2.position.set(W / 2, y, 0);
  group.add(endBeam2);
}

// ---------- 多跨人字屋架(沿 X 每隔 bay 一榀,每榀含 N 跨锯齿形剖面) ----------
function addRoofTrusses(group, mats) {
  const W = SITE.buildingWidth;
  const bay = BUILDING.bay;
  const eave = BUILDING.eaveHeight;
  const peak = ROOF.peakY;
  const { w: rw, h: rh } = BUILDING.rafter;

  const nTruss = Math.round(W / bay) + 1; // 榀数(同前)
  for (let i = 0; i < nTruss; i++) {
    const x = -W / 2 + i * bay;
    const t = new THREE.Group();
    t.name = '屋架';
    // 下弦(水平通长,沿 Z 于檐口高度)
    const chord = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, ROOF.D), mats.steel);
    chord.position.set(0, eave, 0);
    chord.castShadow = true;
    t.add(chord);
    // 逐跨:上弦 ×2 + 脊线竖杆
    for (const s of ROOF.spanDefs) {
      const ridge = new THREE.Vector3(0, peak, s.ridgeZ);
      const eL = new THREE.Vector3(0, eave, s.z0); // 左檐口
      const eR = new THREE.Vector3(0, eave, s.z1); // 右檐口
      addRafter(t, mats, eL, ridge, rw, rh, '屋架上弦');       // 左斜梁
      addRafter(t, mats, ridge, eR, rw, rh, '屋架上弦');       // 右斜梁
      // 脊线竖杆(下弦→脊顶)
      const post = new THREE.Mesh(new THREE.BoxGeometry(BUILDING.post.w, peak - eave, BUILDING.post.w), mats.steel);
      post.castShadow = true;
      post.position.set(0, (eave + peak) / 2, s.ridgeZ);
      t.add(post);
    }
    t.position.x = x;
    group.add(t);
  }
  return nTruss;
}

// ---------- 檩条(沿 X 通长,每坡 perSlope 根,随屋面倾斜) ----------
function addPurlins(group, mats) {
  const W = SITE.buildingWidth;
  const pur = BUILDING.purlin;
  const slope = ROOF.slope;
  for (const s of ROOF.spanDefs) {
    for (const side of ['L', 'R']) {
      const z0 = side === 'L' ? s.z0 : s.ridgeZ;
      const z1 = side === 'L' ? s.ridgeZ : s.z1;
      const tilt = side === 'L' ? -slope : slope; // 同屋面坡向
      for (let k = 1; k <= pur.perSlope; k++) {
        const f = k / (pur.perSlope + 1);
        const z = z0 + (z1 - z0) * f;
        const y = roofY(z) - 0.05;
        addPurlin(group, mats, z, y, W, tilt, pur, '檩条');
      }
    }
  }
}

// ---------- 彩钢屋面(每跨双坡面 + 天窗采光带) ----------
function addRoof(group, mats) {
  const W = SITE.buildingWidth;
  const eave = BUILDING.eaveHeight;
  const peak = ROOF.peakY;
  const slope = ROOF.slope;
  const slopeLen = Math.hypot(ROOF.half, ROOF.riseY); // 单坡面斜长

  // 坡面几何:先水平放置(绕 X -90°),再绕 X 倾斜
  const panelGeo = new THREE.PlaneGeometry(W, slopeLen);
  panelGeo.rotateX(-Math.PI / 2); // 水平:宽沿 X,长沿 Z
  const mkPanel = (zCenter, tilt, name) => {
    const g = panelGeo.clone();
    g.rotateX(tilt);
    const p = new THREE.Mesh(g, mats.roof);
    p.position.set(0, (eave + peak) / 2, zCenter);
    p.receiveShadow = true;
    p.name = name || '屋面';
    group.add(p);
  };
  // 逐跨:左坡(檐口→脊, +Z 端高 → tilt=-slope)、右坡(脊→檐口, +Z 端低 → tilt=+slope)
  for (const s of ROOF.spanDefs) {
    mkPanel((s.z0 + s.ridgeZ) / 2, -slope, '屋面');
    mkPanel((s.ridgeZ + s.z1) / 2, slope, '屋面');
  }

  // 天窗采光带:每跨脊线旁下移 offsetZ 设一条,平行屋面
  const skyGeo = new THREE.PlaneGeometry(W, BUILDING.skylight.width);
  skyGeo.rotateX(-Math.PI / 2);
  for (const s of ROOF.spanDefs) {
    const zc = s.ridgeZ + BUILDING.skylight.offsetZ; // 右坡下行
    const g = skyGeo.clone();
    g.rotateX(slope);
    const y = roofY(zc) + 0.05;
    const s2 = new THREE.Mesh(g, mats.skylight);
    s2.position.set(0, y, zc);
    s2.name = '天窗采光带';
    group.add(s2);
  }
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

  // 上部采光玻璃带(至檐口,半透明可透视内部)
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

// ---------- 端部山墙封板(多跨锯齿剖面) ----------
function addGables(group, mats) {
  const D = SITE.buildingDepth;
  const W = SITE.buildingWidth;
  const eave = BUILDING.eaveHeight;
  const peak = ROOF.peakY;

  // 沿屋顶剖面描出多峰三角形轮廓
  const shape = new THREE.Shape();
  shape.moveTo(-D / 2, 0);
  shape.lineTo(-D / 2, eave);
  for (const s of ROOF.spanDefs) {
    shape.lineTo(s.ridgeZ, peak); // 脊
    shape.lineTo(s.z1, eave);     // 谷(下一跨檐口)
  }
  shape.lineTo(D / 2, 0);
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  g.rotateY(Math.PI / 2); // XY 平面 → ZY 平面,面朝 ±X
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(g.clone(), mats.dado);
    m.position.set((sx * W) / 2 + sx * 0.05, 0, 0);
    m.name = '山墙封板';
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
  const nTruss = addRoofTrusses(group, mats);
  addPurlins(group, mats);
  addRoof(group, mats);
  addWalls(group, mats);
  addGables(group, mats);

  group.userData.buildingMeta = { spans: ROOF.spans, nTruss, ridgeZs: ROOF.ridgeZs.slice(), valleyZs: ROOF.valleyZs.slice() };
  scene.add(group);
  return group;
}
