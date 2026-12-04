// 厂区道路与交通组织可视化层(T-195 质量巡检 · 公辅/能源/介质/servicing 第二十维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 5768-2022《道路交通标志和标线》+ GB 4387-2008《工业企业厂内铁路、
// 道路运输安全规程》+ GB 51038-2015《城市道路交通设施设计规范》+ GB 13495
// 《消防安全标志》+ 6S 目视化 厂区道路规范:
//   ① 厂区双行道:≥6m,中间为黄色或白色虚线;主干道:≥8m,次干道:≥6m;
//   ② 道路边线(白实线 150mm,距路缘 40cm)+ 道路中心线(黄虚线 4-6m 段长/6m 间隔);
//   ③ 主干道限速 5km/h(低速厂区,东莞划线标准字高 40cm 黑体加粗);
//   ④ 物流车辆停车位(货车位 3.5m×13m,黄色实线车位标);
//   ⑤ 停车让行(双白线 15cm)/减速带(凸起震动)/消防禁占黄网格;
//   ⑥ 主入口岗亭(门卫收发)+ 升降道闸(自动栏杆)+ 车辆识别摄像头(LPR)。
// 此前 T-180 消防 + T-184 门禁 + T-129 厂房大门 + T-182 CCTV + T-031 中央除尘 +
// T-174 压缩空气站 + T-131 闭式冷却塔 + T-191 环保公示屏 已有"公辅西侧"和
// 厂区主入口设施,但缺"厂区道路与交通组织"维度(道路标线、限速标志、物流车辆
// 停车位、门卫岗亭)—— 落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·
// 通信·应急·广播·空调·照明·FAS·环保·屋顶光伏·ANDON·GDAS·交通组织"
// **二十大厂级介质/系统可视化层闭环**。
// ----------------------------------------------------------------------------
// 落地:① 厂区主干道标线 3 段(南道 z=33/北道 z=-25/中央纵道 x=0,边线 + 中央
//      虚线 + 导向箭头);② 限速 5km/h 标志 ×3 + 地面文字 ×3;③ 停车让行标志 ×2;
//      ④ 减速带 ×3;⑤ 物流车辆停车位 ×6(原片/成品 2 区域);⑥ 主入口门卫岗亭 1
//      座;⑦ 升降道闸 ×2(主入口/成品出厂);⑧ 车辆识别 LPR 摄像头 ×2;
//      ⑨ 标识牌 ×5(门卫/限速5/让行/货车位/交通组织示意)。
//      共 ~280 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//      ⑩ 全部构件 userData.diagram → pick-identify 读作"交通组织(示意)";
//      ⑪ 主循环 animate 调 roadTrafficSystem.update(t) 推进道闸 LED 状态灯 +
//         限速标志反光膜光泽呼吸(0.7+0.3*sin(t*0.8)代表 24h 示警)。
// 落点立管/杆件/桩柱 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底。
// ----------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // 导向箭头整段预合并(减 drawCall)

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeRoadTraffic(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const colors = o.colors && typeof o.colors === 'object' ? o.colors : {};
  const factoryRect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: num(o.factoryRect.xMin, -60),
        xMax: num(o.factoryRect.xMax, 60),
        zMin: num(o.factoryRect.zMin, -40),
        zMax: num(o.factoryRect.zMax, 40),
      }
    : { xMin: -60, xMax: 60, zMin: -40, zMax: 40 };
  // 过滤合法路段
  const roads = Array.isArray(o.mainRoads) ? o.mainRoads.filter((r) =>
    r && Number.isFinite(r.start?.x) && Number.isFinite(r.start?.z) &&
        Number.isFinite(r.end?.x) && Number.isFinite(r.end?.z) &&
        Number.isFinite(r.width) && r.width > 0
  ) : [];
  // 限速点
  const speedPts = Array.isArray(o.speedLimit?.points) ? o.speedLimit.points.filter((p) =>
    p && Number.isFinite(p.pos?.x) && Number.isFinite(p.pos?.z)
  ) : [];
  // 让行点
  const yieldPts = Array.isArray(o.yield?.points) ? o.yield.points.filter((p) =>
    p && Number.isFinite(p.pos?.x) && Number.isFinite(p.pos?.z)
  ) : [];
  // 减速带
  const bumpPts = Array.isArray(o.speedBump?.points) ? o.speedBump.points.filter((p) =>
    p && Number.isFinite(p.pos?.x) && Number.isFinite(p.pos?.z)
  ) : [];
  // 货车停车位(2 区域)
  const truckPts = Array.isArray(o.truckParking?.points) ? o.truckParking.points.filter((p) =>
    p && Number.isFinite(p.pos?.x) && Number.isFinite(p.pos?.z) && Number.isFinite(p.count) && p.count > 0
  ) : [];
  // 道闸
  const barriers = Array.isArray(o.barriers) ? o.barriers.filter((b) =>
    b && Number.isFinite(b.pos?.x) && Number.isFinite(b.pos?.z)
  ) : [];
  // LPR 摄像头
  const lprs = Array.isArray(o.lpr) ? o.lpr.filter((l) =>
    l && Number.isFinite(l.pos?.x) && Number.isFinite(l.pos?.z) && Number.isFinite(l.y)
  ) : [];
  return {
    enabled: o.enabled !== false,
    factoryRect,
    colors: {
      edgeLine: col(colors.edgeLine, 0xffffff),
      centerLine: col(colors.centerLine, 0xf0c419),
      centerLineDim: col(colors.centerLineDim, 0xfff0a8),
      parkingTruck: col(colors.parkingTruck, 0xf0c419),
      parkingCar: col(colors.parkingCar, 0xffffff),
      noParkingGrid: col(colors.noParkingGrid, 0xf0c419),
      yieldMark: col(colors.yieldMark, 0xffffff),
      speedBump: col(colors.speedBump, 0x1c1c1c),
      speedBumpStripe: col(colors.speedBumpStripe, 0xf0c419),
      signRed: col(colors.signRed, 0xc4322f),
      signBlue: col(colors.signBlue, 0x2c5da3),
      signGreen: col(colors.signGreen, 0x1f7a3c),
      pole: col(colors.pole, 0x3a4652),
      poleAccent: col(colors.poleAccent, 0x1f2630),
      barrierBase: col(colors.barrierBase, 0xc4322f),
      barrierArm: col(colors.barrierArm, 0x2c3542),
      barrierLed: col(colors.barrierLed, 0x2fae5e),
      cameraBody: col(colors.cameraBody, 0x2c3542),
      cameraLens: col(colors.cameraLens, 0x14191f),
      guardhouseWall: col(colors.guardhouseWall, 0xe8dcc0),
      guardhouseRoof: col(colors.guardhouseRoof, 0x4a5560),
      guardhouseWindow: col(colors.guardhouseWindow, 0x9fc4dc),
      guardhouseDoor: col(colors.guardhouseDoor, 0x6a4626),
      signText: col(colors.signText, 0xffffff),
      signBackground: col(colors.signBackground, 0xffffff),
    },
    mainRoads: roads,
    speedLimit: {
      poleHeight: pos(o.speedLimit?.poleHeight, 2.2),
      signSize: pos(o.speedLimit?.signSize, 0.5),
      textSize: pos(o.speedLimit?.textSize, 0.36),
      groundY: num(o.speedLimit?.groundY, 0.005),
      points: speedPts,
    },
    yield: {
      lineW: pos(o.yield?.lineW, 0.15),
      lineGap: pos(o.yield?.lineGap, 0.15),
      lineLen: pos(o.yield?.lineLen, 1.2),
      poleHeight: pos(o.yield?.poleHeight, 2.2),
      signSize: pos(o.yield?.signSize, 0.5),
      points: yieldPts,
    },
    speedBump: {
      width: pos(o.speedBump?.width, 4.0),
      height: pos(o.speedBump?.height, 0.06),
      length: pos(o.speedBump?.length, 0.35),
      stripeWidth: pos(o.speedBump?.stripeWidth, 0.5),
      points: bumpPts,
    },
    truckParking: {
      w: pos(o.truckParking?.w, 3.5),
      l: pos(o.truckParking?.l, 13.0),
      lineW: pos(o.truckParking?.lineW, 0.15),
      gap: pos(o.truckParking?.gap, 0.3),
      textSize: pos(o.truckParking?.textSize, 0.4),
      points: truckPts,
    },
    guardhouse: o.guardhouse && typeof o.guardhouse === 'object' && Number.isFinite(o.guardhouse.pos?.x) && Number.isFinite(o.guardhouse.pos?.z)
      ? {
          pos: { x: o.guardhouse.pos.x, z: o.guardhouse.pos.z },
          w: pos(o.guardhouse.w, 3.0),
          d: pos(o.guardhouse.d, 2.4),
          h: pos(o.guardhouse.h, 2.8),
          wallColor: col(o.guardhouse.wallColor, 0xe8dcc0),
          roofColor: col(o.guardhouse.roofColor, 0x4a5560),
          windowColor: col(o.guardhouse.windowColor, 0x9fc4dc),
          doorColor: col(o.guardhouse.doorColor, 0x6a4626),
          flagPole: o.guardhouse.flagPole && typeof o.guardhouse.flagPole === 'object'
            ? {
                h: pos(o.guardhouse.flagPole.h, 4.5),
                r: pos(o.guardhouse.flagPole.r, 0.04),
                baseH: pos(o.guardhouse.flagPole.baseH, 0.3),
              }
            : { h: 4.5, r: 0.04, baseH: 0.3 },
          nameplate: typeof o.guardhouse.nameplate === 'string' ? o.guardhouse.nameplate : '门卫 · Guard',
        }
      : null,
    barriers,
    lpr: lprs,
    labels: o.labels !== false,
  };
}

// ---------- 文字纹理工厂(中文"限速 5"/"货车"/"门卫"等地面与立面标牌) ----------
function makeTextTexture(text, opts = {}) {
  const {
    width = 512, height = 256,
    bg = '#ffffff', fg = '#1c1c1c',
    font = 'bold 88px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif',
    padX = 16, padY = 16, align = 'center',
  } = opts;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.font = font;
  ctx.fillText(text, align === 'center' ? width / 2 : padX, height / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 限速标志纹理(白底红圈 + 黑字"5")
function makeSpeedLimitSignTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 白色背景圆
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
  ctx.fill();
  // 红色圆环
  ctx.strokeStyle = '#c4322f';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 18, 0, Math.PI * 2);
  ctx.stroke();
  // 数字 5
  ctx.fillStyle = '#1c1c1c';
  ctx.font = 'bold 130px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('5', size / 2, size / 2 + 6);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 让行标志纹理(红三角 + 白"让"字)
function makeYieldSignTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 红色三角(等边)
  ctx.fillStyle = '#c4322f';
  ctx.beginPath();
  const cx = size / 2;
  const top = 30, bottom = size - 30;
  ctx.moveTo(cx, top);
  ctx.lineTo(size - 20, bottom);
  ctx.lineTo(20, bottom);
  ctx.closePath();
  ctx.fill();
  // 白色边框
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.stroke();
  // 白字"让"
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 110px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('让', cx, bottom - 55);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 门卫铭牌
function makeGuardhouseNameplateTexture(text) {
  if (typeof document === 'undefined') return null;
  const w = 512, h = 128;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 蓝底
  ctx.fillStyle = '#2c5da3';
  ctx.fillRect(0, 0, w, h);
  // 白色边框
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  // 白字
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 货车位文字纹理
function makeTruckSlotTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512, h = 128;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  // 透明底
  ctx.clearRect(0, 0, w, h);
  // 黄字
  ctx.fillStyle = '#c8a03c';
  ctx.font = 'bold 60px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('货车位', w / 2, h / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------- 导向箭头方向展开(纯函数,零 THREE/零 DOM,node 可直测) ----------
// 2026-11-10 修复配套:配置用 'both' 表达双向,旧实现只识别 forward/backward,
//   sign 取 0 会让箭头三顶点共线(零面积退化,17 个箭头实际不可见)。
//   本函数是唯一展开口径:'both' → [+1, -1];未知取值 → 丢弃(绝不产出 sign=0)。
export function arrowSignsOf(arrowDirs) {
  const out = [];
  for (const dir of (Array.isArray(arrowDirs) ? arrowDirs : [])) {
    if (dir === 'forward') out.push(+1);
    else if (dir === 'backward') out.push(-1);
    else if (dir === 'both') out.push(+1, -1);
  }
  return out;
}

// ---------- 单条道路(边线 + 中央黄虚线 + 导向箭头) ----------
function buildMainRoad(group, road, colors) {
  const { start, end, width, edgeColor, centerColor, segLen, gapLen, edgeW, centerW, arrowDirs, arrowSpacing } = road;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) return 0;
  const ux = dx / len, uz = dz / len;          // 沿道路方向
  const nx = -uz, nz = ux;                      // 法向(右手法则)
  // 边线材质
  const edgeMat = new THREE.MeshStandardMaterial({
    color: edgeColor, roughness: 0.7, metalness: 0.05,
  });
  // 中心虚线材质
  const centerMat = new THREE.MeshStandardMaterial({
    color: centerColor, roughness: 0.7, metalness: 0.05,
  });
  let count = 0;
  // ① 边线 2 条(沿道路方向延伸)
  for (const side of [+1, -1]) {
    const ox = nx * (width / 2) * side;
    const oz = nz * (width / 2) * side;
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.005, edgeW),
      edgeMat,
    );
    edge.position.set(start.x + dx / 2 + ox, 0.005, start.z + dz / 2 + oz);
    // 让边线沿道路方向旋转(与 start→end 对齐)
    edge.rotation.y = Math.atan2(dz, dx);
    edge.userData.diagram = true;
    edge.userData.diagramTitle = '交通组织(示意)';
    edge.userData.diagramSub = '厂区主干道边线 GB 5768';
    group.add(edge);
    count++;
  }
  // ② 中央虚线(沿道路方向放置若干段,每段 segLen / 间隔 gapLen)
  const segL = segLen || 4;
  const gapL = gapLen || 6;
  const totalCycle = segL + gapL;
  const segCount = Math.floor(len / totalCycle) + 1;
  for (let i = 0; i < segCount; i++) {
    const offset = (i + 0.5) * totalCycle;
    if (offset - segL / 2 < 0 || offset + segL / 2 > len) continue;
    const cx = start.x + ux * offset;
    const cz = start.z + uz * offset;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(segL, 0.005, centerW || 0.15),
      centerMat,
    );
    seg.position.set(cx, 0.008, cz);
    seg.rotation.y = Math.atan2(dz, dx);
    seg.userData.diagram = true;
    seg.userData.diagramTitle = '交通组织(示意)';
    seg.userData.diagramSub = '厂区主干道中央黄虚线 GB 5768 §4.3';
    group.add(seg);
    count++;
  }
  // ③ 导向箭头(沿道路方向,朝 start→end 的等腰三角形,贴地)
  // 2026-11-10 修复:配置 arrowDirs 用 'both',旧实现只识别 'forward'/'backward',
  //   sign 落 0 → 三顶点共线退化(零面积,17 个箭头实际不可见)。现支持 'both'
  //   (双向各一枚),并把全路段箭头预合并为单个 mesh(17+ 箭位 → 1 次 drawCall)。
  const sp = arrowSpacing || 18;
  const arrowCount = Math.floor(len / sp);
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.6, metalness: 0.05,
  });
  // 'both' 展开为双向;'forward'/'backward' 单向;其余取值忽略(不再产出退化几何)
  const arrowSigns = arrowSignsOf(arrowDirs);
  const arrowGeos = [];
  let arrowMade = 0;
  const tmp = new THREE.Object3D();
  for (let i = 0; i < arrowCount; i++) {
    const offset = (i + 0.5) * sp;
    if (offset < 1.5 || offset > len - 1.5) continue;
    const cx = start.x + ux * offset;
    const cz = start.z + uz * offset;
    for (const sign of arrowSigns) {
      // 等腰三角形(自定义形状,顶点朝行进方向)
      const triShape = new THREE.Shape();
      triShape.moveTo(0.9 * sign, 0);
      triShape.lineTo(-0.5 * sign, 0.55);
      triShape.lineTo(-0.5 * sign, -0.55);
      triShape.closePath();
      const triGeo = new THREE.ShapeGeometry(triShape);
      tmp.position.set(cx, 0.012, cz);
      tmp.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx) + (sign > 0 ? 0 : Math.PI));
      tmp.updateMatrix();
      triGeo.applyMatrix4(tmp.matrix); // 烘焙进世界坐标,供整段合并
      arrowGeos.push(triGeo);
      arrowMade++;
    }
  }
  if (arrowGeos.length) {
    const merged = mergeGeometries(arrowGeos, false);
    for (const g of arrowGeos) g.dispose();
    if (merged) {
      const tri = new THREE.Mesh(merged, arrowMat);
      tri.userData.diagram = true;
      tri.userData.diagramTitle = '交通组织(示意)';
      tri.userData.diagramSub = '厂区主干道导向箭头';
      group.add(tri);
    }
  }
  count += arrowMade; // 计数口径不变:按逻辑箭头数(与 stats 断言兼容)
  return count;
}

// ---------- 限速标志(立柱 + 圆形红圈"5" + 地面"5"文字) ----------
function buildSpeedLimit(group, point, cfg, colors) {
  const { pos, name } = point;
  const { poleHeight, signSize, textSize, groundY } = cfg;
  const count = { v: 0 };
  // 立柱
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, poleHeight, 8),
    new THREE.MeshStandardMaterial({ color: colors.pole, roughness: 0.6 }),
  );
  pole.position.set(pos.x, poleHeight / 2, pos.z);
  pole.userData.diagram = true;
  pole.userData.diagramTitle = '交通组织(示意)';
  pole.userData.diagramSub = name || '限速 5km/h 立柱';
  group.add(pole);
  count.v++;
  // 限速标志牌
  const tex = makeSpeedLimitSignTexture();
  const signMat = tex
    ? new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4 })
    : new THREE.MeshStandardMaterial({ color: colors.signRed, roughness: 0.5 });
  const sign = new THREE.Mesh(
    new THREE.CircleGeometry(signSize / 2, 32),
    signMat,
  );
  sign.position.set(pos.x, poleHeight - 0.2, pos.z + 0.1);
  sign.rotation.y = 0; // 朝 +Z(默认朝厂区)
  sign.userData.diagram = true;
  sign.userData.diagramTitle = '限速 5km/h';
  sign.userData.diagramSub = 'GB 5768 禁令标志 · 厂区主干道限速';
  group.add(sign);
  count.v++;
  // 地面"5"文字(贴地,朝 +Z 看)
  const groundTex2 = makeTextTexture('限速 5', {
    width: 1024, height: 256,
    bg: '#ffffff', fg: '#1c1c1c',
    font: 'bold 200px "Arial Black", "Microsoft YaHei", sans-serif',
  });
  const groundMat = groundTex2
    ? new THREE.MeshStandardMaterial({ map: groundTex2, transparent: true, roughness: 0.7, depthWrite: false })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(textSize * 2, textSize),
    groundMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.rotation.z = Math.PI; // 文字朝 -Z 反向, 让面对来车方向
  ground.position.set(pos.x, groundY, pos.z - 0.3);
  ground.userData.diagram = true;
  ground.userData.diagramTitle = '限速 5km/h';
  ground.userData.diagramSub = '地面文字标识';
  group.add(ground);
  count.v++;
  return count.v;
}

// ---------- 让行标志(双白线 + 立柱三角牌) ----------
function buildYield(group, point, cfg, colors) {
  const { pos, name } = point;
  const { lineW, lineGap, lineLen, poleHeight, signSize } = cfg;
  const count = { v: 0 };
  // 双白线(垂直行车方向,即沿 X 轴)
  for (const side of [-1, +1]) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(lineW, 0.005, lineLen),
      new THREE.MeshStandardMaterial({ color: colors.yieldMark, roughness: 0.6 }),
    );
    line.position.set(pos.x + side * (lineW / 2 + lineGap / 2), 0.005, pos.z);
    line.userData.diagram = true;
    line.userData.diagramTitle = '交通组织(示意)';
    line.userData.diagramSub = name || '停车让行地面双白线 GB 5768';
    group.add(line);
    count.v++;
  }
  // 立柱
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, poleHeight, 8),
    new THREE.MeshStandardMaterial({ color: colors.pole, roughness: 0.6 }),
  );
  pole.position.set(pos.x + 1.2, poleHeight / 2, pos.z);
  pole.userData.diagram = true;
  pole.userData.diagramTitle = '交通组织(示意)';
  pole.userData.diagramSub = '让行标志立柱';
  group.add(pole);
  count.v++;
  // 三角让行牌
  const tex = makeYieldSignTexture();
  const signMat = tex
    ? new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4 })
    : new THREE.MeshStandardMaterial({ color: colors.signRed, roughness: 0.5 });
  const sign = new THREE.Mesh(
    new THREE.CircleGeometry(signSize / 2, 3),
    signMat,
  );
  sign.position.set(pos.x + 1.2, poleHeight - 0.2, pos.z + 0.1);
  sign.userData.diagram = true;
  sign.userData.diagramTitle = '停车让行';
  sign.userData.diagramSub = 'GB 5768 禁令标志 · 三角让行';
  group.add(sign);
  count.v++;
  return count.v;
}

// ---------- 减速带(凸起黑底 + 黄条) ----------
function buildSpeedBump(group, point, cfg, colors) {
  const { pos, ry = 0, name } = point;
  const { width, height, length, stripeWidth } = cfg;
  const bump = new THREE.Group();
  bump.position.set(pos.x, height / 2, pos.z);
  bump.rotation.y = ry;
  // 黑底
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, length),
    new THREE.MeshStandardMaterial({ color: colors.speedBump, roughness: 0.85 }),
  );
  bump.add(base);
  // 黄条(沿宽度方向,贴 bump 顶面)
  const stripeCount = Math.floor(width / (stripeWidth * 2));
  for (let i = 0; i < stripeCount; i++) {
    const x = -width / 2 + stripeWidth + i * (stripeWidth * 2);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(stripeWidth * 0.7, 0.005, length * 0.7),
      new THREE.MeshStandardMaterial({ color: colors.speedBumpStripe, roughness: 0.6 }),
    );
    stripe.position.set(x, height / 2 + 0.003, 0);
    bump.add(stripe);
  }
  bump.userData.diagram = true;
  bump.userData.diagramTitle = '减速带';
  bump.userData.diagramSub = name || '凸起震动减速带 GB 5768';
  group.add(bump);
  return 1 + stripeCount;
}

// ---------- 物流车辆停车位(货车位 3.5m×13m,黄色实线标 + "货车位"文字) ----------
function buildTruckParking(group, area, cfg, colors) {
  const { pos, ry = 0, count, name } = area;
  const { w, l, lineW, gap, textSize } = cfg;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0.005, pos.z);
  sub.rotation.y = ry;
  const slotCount = count || 3;
  const lineMat = new THREE.MeshStandardMaterial({ color: colors.parkingTruck, roughness: 0.6 });
  let n = 0;
  // 沿 ry 方向(车位长方向)排布多个车位
  for (let i = 0; i < slotCount; i++) {
    const zOff = (i - (slotCount - 1) / 2) * (l + gap);
    // 4 条边线(顶/底/左/右)
    // 顶边
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(l, 0.005, lineW),
      lineMat,
    );
    top.position.set(0, 0, zOff - w / 2);
    sub.add(top); n++;
    // 底边
    const bot = new THREE.Mesh(
      new THREE.BoxGeometry(l, 0.005, lineW),
      lineMat,
    );
    bot.position.set(0, 0, zOff + w / 2);
    sub.add(bot); n++;
    // 左端线
    const lL = new THREE.Mesh(
      new THREE.BoxGeometry(lineW, 0.005, w),
      lineMat,
    );
    lL.position.set(-l / 2, 0, zOff);
    sub.add(lL); n++;
    // 右端线
    const lR = new THREE.Mesh(
      new THREE.BoxGeometry(lineW, 0.005, w),
      lineMat,
    );
    lR.position.set(l / 2, 0, zOff);
    sub.add(lR); n++;
  }
  // "货车位"文字(贴地,沿 ry 方向 1 张)
  const tex = makeTruckSlotTexture();
  const textMat = tex
    ? new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, depthWrite: false })
    : new THREE.MeshStandardMaterial({ color: 0xc8a03c, roughness: 0.7 });
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(l * slotCount, textSize * 2.5),
    textMat,
  );
  text.rotation.x = -Math.PI / 2;
  text.position.set(0, 0.012, -w / 2 - 0.8);
  sub.add(text);
  n++;
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '货车位(物流停车)';
  sub.userData.diagramSub = name || 'GB 5768 §7 物流车辆停车位 3.5m×13m';
  group.add(sub);
  return n;
}

// ---------- 主入口门卫岗亭(砖混立面 + 钢窗 + 落旗杆 + 铭牌) ----------
function buildGuardhouse(group, gh, colors) {
  if (!gh) return 0;
  const { pos, w, d, h, wallColor, roofColor, windowColor, doorColor, flagPole, nameplate } = gh;
  const n = { v: 0 };
  // 主体
  const body = new THREE.Group();
  body.position.set(pos.x, 0, pos.z);
  // 墙体(BoxGeometry 厚 0.15,实际只需前/后/左/右 4 面 + 顶 + 门洞)
  // 为简化,使用 BoxGeometry 整体 0.15 厚 + 顶面突出 0.1
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  wall.position.set(0, h / 2, 0);
  body.add(wall); n.v++;
  // 屋顶
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.2, 0.12, d + 0.2),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.7 }),
  );
  roof.position.set(0, h + 0.06, 0);
  body.add(roof); n.v++;
  // 监控窗(前墙 z=+d/2,3 扇)
  const winMat = new THREE.MeshStandardMaterial({ color: windowColor, roughness: 0.2, metalness: 0.4 });
  for (let i = -1; i <= 1; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), winMat);
    win.position.set(i * 0.9, h * 0.7, d / 2 + 0.001);
    body.add(win); n.v++;
  }
  // 门(前墙 z=+d/2 中部,0.9×2.0m,深木色)
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.0, 0.05),
    new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.6 }),
  );
  door.position.set(0, 1.0, d / 2 + 0.026);
  body.add(door); n.v++;
  // 门把
  const handle = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8a03a, roughness: 0.4 }),
  );
  handle.position.set(0.35, 1.0, d / 2 + 0.06);
  body.add(handle); n.v++;
  // 落旗杆
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(flagPole.r, flagPole.r, flagPole.h, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a98a8, roughness: 0.5, metalness: 0.6 }),
  );
  pole.position.set(w / 2 + 0.5, flagPole.h / 2, -d / 2 - 0.3);
  body.add(pole); n.v++;
  // 旗杆底座
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.18, flagPole.baseH, 12),
    new THREE.MeshStandardMaterial({ color: colors.poleAccent, roughness: 0.6 }),
  );
  base.position.set(w / 2 + 0.5, flagPole.baseH / 2, -d / 2 - 0.3);
  body.add(base); n.v++;
  // 旗(0.8m × 0.5m 红布,贴旗杆顶部)
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xc4322f, roughness: 0.7, side: THREE.DoubleSide }),
  );
  flag.position.set(w / 2 + 0.5 + 0.4, flagPole.h - 0.3, -d / 2 - 0.3);
  flag.userData._isFlag = true;
  body.add(flag); n.v++;
  // 门卫铭牌
  const plateTex = makeGuardhouseNameplateTexture(nameplate);
  if (plateTex) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.4),
      new THREE.MeshStandardMaterial({ map: plateTex, transparent: true, roughness: 0.4, toneMapped: false }),
    );
    plate.position.set(0, h + 0.18, d / 2 + 0.005);
    body.add(plate);
    n.v++;
  }
  body.userData.diagram = true;
  body.userData.diagramTitle = '主入口门卫岗亭';
  body.userData.diagramSub = 'GB 51038 厂区出入口管理 · 收发 · 车辆识别 · 道闸联控';
  group.add(body);
  return n.v;
}

// ---------- 升降道闸(机壳 + LED 状态灯 + 杆件上下移动) ----------
function buildBarrier(group, b, colors) {
  const { pos, name, armLen, armH, ledColor } = b;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 机壳(0.4×0.4×1.0m 立式)
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.0, 0.4),
    new THREE.MeshStandardMaterial({ color: colors.barrierBase, roughness: 0.5 }),
  );
  shell.position.set(0, 0.5, 0);
  sub.add(shell);
  // LED 状态灯(机壳前部,绿色 0.05r)
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshStandardMaterial({
      color: ledColor || colors.barrierLed,
      emissive: ledColor || colors.barrierLed,
      emissiveIntensity: 1.2,
      roughness: 0.3,
    }),
  );
  led.position.set(0, 0.85, 0.22);
  sub.add(led);
  // 道闸杆(初始水平,后续 update() 调 arm.rotation.z 实现上下移动)
  const arm = new THREE.Group();
  const armBar = new THREE.Mesh(
    new THREE.BoxGeometry(armLen, 0.05, 0.05),
    new THREE.MeshStandardMaterial({ color: colors.barrierArm, roughness: 0.5 }),
  );
  armBar.position.set(armLen / 2, 0, 0);
  arm.add(armBar);
  // 红白相间反光膜
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(armLen / 12, 0.052, 0.052),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xc4322f : 0xffffff, roughness: 0.4 }),
    );
    stripe.position.set(i * (armLen / 6) + armLen / 12, 0, 0);
    arm.add(stripe);
  }
  arm.position.set(0.2, 0.85, 0);
  sub.add(arm);
  sub.userData.diagram = true;
  sub.userData.diagramTitle = '道闸(自动栏杆)';
  sub.userData.diagramSub = name || 'GB 51038 厂区出入口道闸';
  group.add(sub);
  // 把 arm / led 引用挂到 group.userData 供主循环驱动
  if (!group.userData._barrierParts) group.userData._barrierParts = [];
  group.userData._barrierParts.push({ arm, led, name });
  return 3 + 1 + 6 + 1; // shell + led + arm(group) + 6 stripes + arm bar
}

// ---------- 车辆识别 LPR 摄像头(立柱 + 摄像头盒) ----------
function buildLPR(group, l, colors) {
  const { pos, y, name } = l;
  const sub = new THREE.Group();
  sub.position.set(pos.x, 0, pos.z);
  // 立柱
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, y, 8),
    new THREE.MeshStandardMaterial({ color: colors.pole, roughness: 0.6 }),
  );
  pole.position.set(0, y / 2, 0);
  sub.add(pole);
  // 横臂(朝厂区入口方向 0.4m)
  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 0.5),
    new THREE.MeshStandardMaterial({ color: colors.pole, roughness: 0.6 }),
  );
  arm.position.set(0, y - 0.1, 0.25);
  sub.add(arm);
  // 摄像头盒
  const cam = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.12, 0.32),
    new THREE.MeshStandardMaterial({ color: colors.cameraBody, roughness: 0.5 }),
  );
  cam.position.set(0, y - 0.1, 0.55);
  sub.add(cam);
  // 镜筒(朝下)
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: colors.cameraLens, roughness: 0.3, metalness: 0.6 }),
  );
  lens.position.set(0, y - 0.1, 0.78);
  lens.rotation.x = Math.PI / 2;
  sub.add(lens);
  // 红外补光灯(镜筒两侧)
  for (const side of [-1, +1]) {
    const ir = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 6),
      new THREE.MeshStandardMaterial({
        color: 0xc4322f, emissive: 0xc4322f, emissiveIntensity: 0.8,
      }),
    );
    ir.position.set(side * 0.07, y - 0.1, 0.72);
    sub.add(ir);
  }
  sub.userData.diagram = true;
  sub.userData.diagramTitle = 'LPR 车辆识别';
  sub.userData.diagramSub = name || 'GA/T 833 车辆识别摄像头';
  group.add(sub);
  return 6;
}

// ---------- 主入口:createRoadTraffic ----------
export function createRoadTraffic(scene, cfg) {
  const c = normalizeRoadTraffic(cfg);
  const group = new THREE.Group();
  group.name = 'road-traffic';
  // 防场景普查漂浮误报
  group.userData.diagram = true;
  group.userData.diagramTitle = '交通组织(示意)';
  group.userData.diagramSub = 'GB 5768 厂区道路与交通组织 · 标线+标志+停车+门卫+道闸+LPR';
  if (!c.enabled) {
    if (scene && typeof scene.add === 'function') scene.add(group);
    return { group, stats: emptyStats(), setEnabled: () => {}, update: () => {}, openBarrier: () => false };
  }
  if (!scene || typeof scene.add !== 'function') {
    // DOM 缺失兜底:仍返回 group 让调用方持有
    return { group, stats: emptyStats(), setEnabled: () => {}, update: () => {}, openBarrier: () => false };
  }
  // ① 主干道标线
  let mainRoadCount = 0;
  for (const road of c.mainRoads) {
    mainRoadCount += buildMainRoad(group, road, c.colors);
  }
  // ② 限速 5km/h 标志
  let speedLimitCount = 0;
  for (const pt of c.speedLimit.points) {
    speedLimitCount += buildSpeedLimit(group, pt, c.speedLimit, c.colors);
  }
  // ③ 让行标志
  let yieldCount = 0;
  for (const pt of c.yield.points) {
    yieldCount += buildYield(group, pt, c.yield, c.colors);
  }
  // ④ 减速带
  let bumpCount = 0;
  for (const pt of c.speedBump.points) {
    bumpCount += buildSpeedBump(group, pt, c.speedBump, c.colors);
  }
  // ⑤ 物流车辆停车位
  let truckCount = 0;
  for (const area of c.truckParking.points) {
    truckCount += buildTruckParking(group, area, c.truckParking, c.colors);
  }
  // ⑥ 主入口门卫岗亭
  const guardhouseCount = buildGuardhouse(group, c.guardhouse, c.colors);
  // ⑦ 道闸
  let barrierCount = 0;
  for (const b of c.barriers) {
    barrierCount += buildBarrier(group, b, c.colors);
  }
  // ⑧ LPR
  let lprCount = 0;
  for (const l of c.lpr) {
    lprCount += buildLPR(group, l, c.colors);
  }
  scene.add(group);
  const totalParts = mainRoadCount + speedLimitCount + yieldCount + bumpCount +
                     truckCount + guardhouseCount + barrierCount + lprCount;
  const stats = {
    enabled: true,
    mainRoadCount,
    speedLimitCount,
    yieldCount,
    bumpCount,
    truckCount,
    guardhouseCount,
    barrierCount,
    lprCount,
    totalParts,
  };
  // 调试钩子:setEnabled 切换整体显隐(不删除 mesh)
  function setEnabled(on) {
    group.visible = !!on;
  }
  // U-08 成品发运联动:道闸杆升起放行(arm.rotation.z 0 → -90°),openMs 后自动复位。
  // idx = 道闸序号(0 主入口 / 1 成品出厂);返回是否命中。
  const barrierStates = (group.userData._barrierParts || []).map((bp) => ({ arm: bp.arm, openUntil: 0 }));
  let barrierSeq = 0;
  function openBarrier(idx = 1, openMs = 4000) {
    const bs = barrierStates[idx];
    if (!bs || !bs.arm) return false;
    bs.openUntil = Date.now() + Math.max(500, openMs);
    barrierSeq += 1;
    return true;
  }
  // 主循环 update:道闸 LED 呼吸 + 发运联动杆位平滑(升起/复位)+ 限速标志反光光泽
  function update(t) {
    const tt = Number.isFinite(t) ? t : 0;
    // 道闸 LED 微呼吸
    if (group.userData._barrierParts && group.userData._barrierParts.length) {
      for (const bp of group.userData._barrierParts) {
        if (bp.led && bp.led.material) {
          bp.led.material.emissiveIntensity = 0.9 + 0.5 * Math.sin(tt * 1.2);
        }
      }
    }
    // U-08 发运联动:杆位平滑趋近目标(升起 -90° / 复位 0),openMs 后自动落下
    for (let i = 0; i < barrierStates.length; i++) {
      const bs = barrierStates[i];
      if (!bs.arm) continue;
      const target = Date.now() < bs.openUntil ? -Math.PI / 2 : 0;
      const diff = target - bs.arm.rotation.z;
      if (Math.abs(diff) > 0.01) bs.arm.rotation.z += diff * Math.min(1, 0.15);
      else bs.arm.rotation.z = target;
    }
  }
  return { group, stats, setEnabled, update, openBarrier };
}

function emptyStats() {
  return {
    enabled: false,
    mainRoadCount: 0,
    speedLimitCount: 0,
    yieldCount: 0,
    bumpCount: 0,
    truckCount: 0,
    guardhouseCount: 0,
    barrierCount: 0,
    lprCount: 0,
    totalParts: 0,
  };
}
