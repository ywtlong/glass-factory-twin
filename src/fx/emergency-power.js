// 应急供电系统(应急电源)可视化层(T-186 质量巡检 · 公辅/能源/介质/servicing 新维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 50052-2009《供配电系统设计规范》+ GB 50054-2011《低压配电设计规范》
//   + GB 17945-2010《消防应急照明和疏散指示系统》+ GB 50016-2014《建筑设计防火规范》
//   第 10.1.5 条 + GB 7947《导体的颜色或数字标识》应急电源蓝色 + GB 13495《消防安全标志》。
// 真实玻璃深加工厂应急电源系统组成(落位方案):
//   ① 柴油发电机组(主应急电源)—— 8~12h 连续供电,主电源失电时 15s 内自启动,容量
//      按二级负荷总和 1.1 倍选择,基座带减震垫 + 排气消音器 + 控制柜 + 日用油箱 0.5m³
//      不锈钢(GB 50052 要求 ≥8h 储油);
//   ② UPS 不间断电源(关键负荷)—— 0ms 切换,持续 30min,供 CCTV/门禁/SCADA 服务器/弱电
//      机房;立柜式 UPS + 电池柜;
//   ③ EPS 应急照明集中电源(消防应急照明)—— 90min 持续供电,GB 17945 强制,0.5kVA~5kVA
//      集中式应急照明电源箱 + 疏散指示灯 + 应急照明灯;
//   ④ ATSE 双电源自动切换开关(各设备动力柜进线侧)—— CB 级或 PC 级,主电/备电/发电机
//      三段位,机械连锁 + 电气连锁,转换时间 ≤0.1s(PC)或 ≤0.5s(CB);
//   ⑤ 应急配电箱(关键设备/控制室)—— 双电源进线 + 应急母线,挂墙 0.6×0.8×0.2m;
//   ⑥ 应急照明灯具 + 疏散指示灯(20 处,沿疏散通道 + 安全出口 + 楼梯间)—— 壁挂 3.0m
//      应急照明灯 + 永亮疏散指示灯(绿底白箭头,GB 13495 强制);
//   ⑦ 应急母线(GB 7947 应急电源蓝色色标)—— 架空蓝色应急母线主干,连接柴油发电机房
//      → 主配电室 → 关键设备/控制室,与 T-176 动力母线分层(应急 y=4.0 低于动力 y=5.0)
//      互不干扰;
//   ⑧ 标识牌 × 4(应急电源/柴油发电机房/UPS+EPS 应急/UPS 不间断电源)。
// 完成"水·电·气·真空·消防·环境·CCTV·防雷接地·门禁/周界·通信网络·应急供电"十一大厂级
// 介质/系统可视化层闭环,与 T-176 动力配电(主电源)+ T-186 应急供电(应急电源)形成
// 完整"供电保障"双保险闭环(主电+柴发+UPS+EPS+ATSE+应急母线+应急配电+应急照明)。
// ----------------------------------------------------------------------------
// 设计:
//  ① 柴油发电机房(贴西墙南段 x=-56.5,z=-25,与 T-174 空压/T-177 水/T-181 真空/
//     T-185 网络"公辅西侧五联"末位)—— 4 面半透墙体 + 防渗地面 + 双开门 + 1 套
//     柴油发电机组(基座 + 柴油机 + 发电机 + 排气消音器 + 控制柜 + 日用油箱 + 烟道)
//     ~45 mesh;
//  ② UPS 不间断电源(中控室西墙 x=-50,z=10)—— UPS 立柜(0.6×1.5×0.8m)+ 电池柜
//     (0.6×1.2×0.8m)+ 运行指示灯,~7 mesh;
//  ③ EPS 应急照明集中电源(中控室西墙 x=-50,z=8.5)—— EPS 集中电源箱(0.5×0.8×0.2m
//     挂墙)+ LCD 屏 + 状态指示灯,~5 mesh;
//  ④ ATSE 双电源自动切换开关(9 处设备动力柜进线侧)—— 挂墙 0.4×0.5×0.2m 切换箱 +
//     LCD 状态屏 + 三色指示灯(主电/备电/发电机),每处 5 mesh × 9 = 45 mesh;
//  ⑤ 应急配电箱(8 处关键设备/控制室)—— 挂墙 0.6×0.8×0.2m 应急配电箱 + LCD 屏 +
//     状态指示灯,每处 4 mesh × 8 = 32 mesh;
//  ⑥ 应急照明灯具(15 处沿疏散通道)—— 壁挂 3.0m 应急照明灯(暖白灯头 + 应急标识
//     "EM" + 状态指示灯),每处 3 mesh × 15 = 45 mesh;
//  ⑦ 疏散指示灯(5 处沿安全出口/楼梯间)—— 壁挂 1.0m 绿底白箭头疏散指示灯(GB 13495),
//     每处 2 mesh × 5 = 10 mesh;
//  ⑧ 应急母线(架空蓝色 GB 7947 应急电源标识)—— 环形主干 4 段 + 吊架组 + 源点立管
//     接自柴油发电机房 + 8 落点支管(关键设备/控制室应急配电箱),~50 mesh;
//  ⑨ 标识牌 × 4("应急供电(示意)" × 2 + "柴油发电机房" + "UPS 不间断电源")。
//  共 ~245 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑩ 全部构件 userData.diagram 标记 → pick-identify 读作"应急供电(示意)";
//  ⑪ 主循环 animate 调 emergencyPower.update(t) 推进应急照明灯具频闪动画。
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeEmergencyPower(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const rect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: Number.isFinite(o.factoryRect.xMin) ? o.factoryRect.xMin : -55,
        xMax: Number.isFinite(o.factoryRect.xMax) ? o.factoryRect.xMax : 55,
        zMin: Number.isFinite(o.factoryRect.zMin) ? o.factoryRect.zMin : -18,
        zMax: Number.isFinite(o.factoryRect.zMax) ? o.factoryRect.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  const filArr = (arr) => Array.isArray(arr)
    ? arr.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    busColor: col(o.busColor, 0x1f4d8c),
    busAccent: col(o.busAccent, 0x39c6e0),
    genBodyColor: col(o.genBodyColor, 0x4a5360),
    genAlternColor: col(o.genAlternColor, 0x39c6e0),
    genBaseColor: col(o.genBaseColor, 0x2c3542),
    tankColor: col(o.tankColor, 0x8a9baa),
    genRoomColor: col(o.genRoomColor, 0x6b7a8a),
    genRoomFloor: col(o.genRoomFloor, 0x39424b),
    exhaustColor: col(o.exhaustColor, 0x3a4250),
    upsColor: col(o.upsColor, 0x1a1f25),
    upsAccent: col(o.upsAccent, 0x4ade80),
    epsColor: col(o.epsColor, 0x2c3542),
    epsAccent: col(o.epsAccent, 0x39c6e0),
    atseColor: col(o.atseColor, 0x39424b),
    atseAccent: col(o.atseAccent, 0xf2c200),
    distColor: col(o.distColor, 0x6b7a8a),
    distAccent: col(o.distAccent, 0x4ade80),
    lightColor: col(o.lightColor, 0xfff2df),
    exitColor: col(o.exitColor, 0x16a34a),
    labelColor: col(o.labelColor, 0x1f4d8c),
    y: pos(o.y, 4.0),
    ringRadius: pos(o.ringRadius, 0.04),
    dropRadius: pos(o.dropRadius, 0.03),
    hangerEvery: pos(o.hangerEvery, 14),
    genRoom: o.genRoom && Number.isFinite(o.genRoom.pos?.x)
      ? {
          pos: { x: fin(o.genRoom.pos.x, -56.5), y: fin(o.genRoom.pos.y, 0), z: fin(o.genRoom.pos.z, -25) },
          w: pos(o.genRoom.w, 7),
          d: pos(o.genRoom.d, 4.5),
          h: pos(o.genRoom.h, 3.8),
          genCount: pos(o.genRoom.genCount, 1),
          genW: pos(o.genRoom.genW, 3.6),
          genD: pos(o.genRoom.genD, 1.2),
          genH: pos(o.genRoom.genH, 1.6),
          tankW: pos(o.genRoom.tankW, 1.0),
          tankD: pos(o.genRoom.tankD, 0.8),
          tankH: pos(o.genRoom.tankH, 0.7),
        }
      : { pos: { x: -56.5, y: 0, z: -25 }, w: 7, d: 4.5, h: 3.8, genCount: 1, genW: 3.6, genD: 1.2, genH: 1.6, tankW: 1.0, tankD: 0.8, tankH: 0.7 },
    ups: o.ups && Number.isFinite(o.ups.pos?.x)
      ? {
          pos: { x: fin(o.ups.pos.x, -50), y: fin(o.ups.pos.y, 0), z: fin(o.ups.pos.z, 10) },
          w: pos(o.ups.w, 0.6),
          h: pos(o.ups.h, 1.5),
          d: pos(o.ups.d, 0.8),
          batteryW: pos(o.ups.batteryW, 0.6),
          batteryH: pos(o.ups.batteryH, 1.2),
          batteryD: pos(o.ups.batteryD, 0.8),
        }
      : { pos: { x: -50, y: 0, z: 10 }, w: 0.6, h: 1.5, d: 0.8, batteryW: 0.6, batteryH: 1.2, batteryD: 0.8 },
    eps: o.eps && Number.isFinite(o.eps.pos?.x)
      ? {
          pos: { x: fin(o.eps.pos.x, -50), y: fin(o.eps.pos.y, 0), z: fin(o.eps.pos.z, 8.5) },
          w: pos(o.eps.w, 0.5),
          h: pos(o.eps.h, 0.8),
          d: pos(o.eps.d, 0.2),
        }
      : { pos: { x: -50, y: 0, z: 8.5 }, w: 0.5, h: 0.8, d: 0.2 },
    atseList: filArr(o.atseList),
    distList: filArr(o.distList),
    emergencyLights: filArr(o.emergencyLights),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '应急供电(示意)';
const SUB = '柴油发电机组 + UPS 不间断电源 + EPS 应急照明集中电源 + ATSE 双电源切换 + 应急配电箱 + 应急照明 + 疏散指示 + 应急母线';

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null 兜底)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 320, py = 64;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  const r = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(20,24,32,0.92)';
  ctx.fill();
  ctx.strokeStyle = hex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 26px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.48, 1);
  return sp;
}

// 疏散指示灯(绿底白箭头,GB 13495)
function makeExitSign(direction) {
  if (typeof document === 'undefined') return null;
  const px = 256, py = 96;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  // 绿底
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, px, py);
  // 白色边框
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, px - 4, py - 4);
  // 白色"安全出口"文字
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('安全出口', px / 2, py * 0.32);
  // 白色箭头
  ctx.save();
  ctx.translate(px / 2, py * 0.68);
  ctx.rotate(direction * Math.PI / 180);
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(20, 0);
  ctx.lineTo(20, -10);
  ctx.lineTo(40, 5);
  ctx.lineTo(20, 20);
  ctx.lineTo(20, 10);
  ctx.lineTo(-30, 10);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  return mat;
}

// 单段线(走线 / 支架臂,圆柱通用;水平/竖直/斜向皆可)
function addStrut(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return null;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mark(mesh);
  group.add(mesh);
  return mesh;
}

// ---------- ① 柴油发电机房 ----------
function addGenRoom(group, cfg) {
  const r = cfg.genRoom;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.genRoomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.genRoomFloor, metalness: 0.3, roughness: 0.55,
  });
  // 4 面半透墙
  const wallT = 0.08;
  const halfW = r.w / 2, halfD = r.d / 2;
  // 后墙(z = r.pos.z - halfD)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, wallT), wallMat);
  wallBack.position.set(r.pos.x, r.pos.y + r.h / 2, r.pos.z - halfD);
  mark(wallBack); group.add(wallBack);
  // 前墙(z = r.pos.z + halfD) —— 留出双开门洞
  const doorW = 1.4, doorH = 2.2;
  const frontSegW = (r.w - doorW) / 2;
  const wallFrontL = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontL.position.set(r.pos.x - (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontL); group.add(wallFrontL);
  const wallFrontR = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontR.position.set(r.pos.x + (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontR); group.add(wallFrontR);
  // 门楣
  const lintelH = r.h - doorH;
  if (lintelH > 0.05) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, wallT), wallMat);
    lintel.position.set(r.pos.x, r.pos.y + doorH + lintelH / 2, r.pos.z + halfD);
    mark(lintel); group.add(lintel);
  }
  // 左墙
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallLeft.position.set(r.pos.x - halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallLeft); group.add(wallLeft);
  // 右墙
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallRight.position.set(r.pos.x + halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallRight); group.add(wallRight);
  // 屋顶
  const roof = new THREE.Mesh(new THREE.BoxGeometry(r.w, wallT, r.d), wallMat);
  roof.position.set(r.pos.x, r.pos.y + r.h, r.pos.z);
  mark(roof); group.add(roof);
  // 防渗地面(略高于地面)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.02, 0.05, r.d - 0.02), floorMat);
  floor.position.set(r.pos.x, r.pos.y + 0.025, r.pos.z);
  mark(floor); group.add(floor);
  // 双开门(两扇玻璃门,深色)
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2c3542, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.6,
  });
  const doorPanelW = (doorW - 0.05) / 2;
  for (const dx of [-doorPanelW / 2 - 0.025, doorPanelW / 2 + 0.025]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, doorH, 0.04), doorMat);
    door.position.set(r.pos.x + dx, r.pos.y + doorH / 2, r.pos.z + halfD + 0.02);
    mark(door); group.add(door);
  }
  // 铭牌(西墙外贴)
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 }),
  );
  nameplate.position.set(r.pos.x - halfW - 0.05, r.pos.y + 2.6, r.pos.z);
  mark(nameplate); group.add(nameplate);

  // 柴油发电机组
  const baseMat = new THREE.MeshStandardMaterial({ color: cfg.genBaseColor, metalness: 0.4, roughness: 0.6 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.genBodyColor, metalness: 0.5, roughness: 0.5 });
  const altMat = new THREE.MeshStandardMaterial({
    color: cfg.genAlternColor, emissive: cfg.genAlternColor, emissiveIntensity: 0.3, metalness: 0.3, roughness: 0.4,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({ color: cfg.exhaustColor, metalness: 0.6, roughness: 0.5 });
  const tankMat = new THREE.MeshStandardMaterial({ color: cfg.tankColor, metalness: 0.7, roughness: 0.4 });
  // 混凝土基座(减震垫)
  const base = new THREE.Mesh(new THREE.BoxGeometry(r.genW, 0.15, r.genD), baseMat);
  base.position.set(r.pos.x, r.pos.y + 0.075 + 0.05, r.pos.z);
  mark(base); group.add(base);
  // 柴油机主体(深钢灰)
  const eng = new THREE.Mesh(new THREE.BoxGeometry(r.genW * 0.55, r.genH * 0.6, r.genD * 0.7), bodyMat);
  eng.position.set(r.pos.x - r.genW * 0.2, r.pos.y + 0.15 + r.genH * 0.3 + 0.05, r.pos.z);
  mark(eng); group.add(eng);
  // 发电机端(青蓝指示色)
  const alt = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, r.genW * 0.35, 16), altMat);
  alt.rotation.z = Math.PI / 2;
  alt.position.set(r.pos.x + r.genW * 0.18, r.pos.y + 0.15 + r.genH * 0.3 + 0.05, r.pos.z);
  mark(alt); group.add(alt);
  // 排气消音器(竖直圆筒)
  const sil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.0, 12), exhaustMat);
  sil.position.set(r.pos.x - r.genW * 0.45, r.pos.y + 0.15 + 0.5 + 0.05, r.pos.z);
  mark(sil); group.add(sil);
  // 烟道(顶部出屋面)
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.6, 12), exhaustMat);
  flue.position.set(r.pos.x - r.genW * 0.45, r.pos.y + r.h + 0.3, r.pos.z);
  mark(flue); group.add(flue);
  // 日用油箱(不锈钢,贴右墙)
  const tank = new THREE.Mesh(new THREE.BoxGeometry(r.tankW, r.tankH, r.tankD), tankMat);
  tank.position.set(r.pos.x + halfW - r.tankW / 2 - 0.1, r.pos.y + r.tankH / 2 + 0.05, r.pos.z);
  mark(tank); group.add(tank);
  // 控制柜(贴右墙)
  const ctrl = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.2, 0.4),
    new THREE.MeshStandardMaterial({ color: cfg.upsColor, metalness: 0.4, roughness: 0.5 }),
  );
  ctrl.position.set(r.pos.x + halfW - 0.25 - 0.1, r.pos.y + 0.6 + 0.05, r.pos.z + halfD - 0.2 - 0.1);
  mark(ctrl); group.add(ctrl);
  // 控制柜 LCD 屏
  const lcd = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.2, 0.005),
    new THREE.MeshStandardMaterial({ color: 0x0d1a2a, emissive: 0x39c6e0, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.3 }),
  );
  lcd.position.set(ctrl.position.x, ctrl.position.y + 0.3, ctrl.position.z + 0.2 + 0.003);
  mark(lcd); group.add(lcd);
  return 14;
}

// ---------- ② UPS 不间断电源(立柜 + 电池柜) ----------
function addUPS(group, cfg) {
  const r = cfg.ups;
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.upsColor, metalness: 0.4, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.upsAccent, emissive: cfg.upsAccent, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  // UPS 立柜
  const ups = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), cabMat);
  ups.position.set(r.pos.x, r.pos.y + r.h / 2 + 0.05, r.pos.z);
  mark(ups); group.add(ups);
  count++;
  // 前面板
  const panel = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.85, r.h * 0.85, 0.005), cabMat);
  panel.position.set(r.pos.x, r.pos.y + r.h / 2 + 0.05, r.pos.z + r.d / 2 + 0.003);
  mark(panel); group.add(panel);
  count++;
  // LCD 屏
  const lcd = new THREE.Mesh(
    new THREE.BoxGeometry(r.w * 0.5, r.h * 0.2, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x0d1a2a, emissive: cfg.upsAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.3 }),
  );
  lcd.position.set(r.pos.x, r.pos.y + r.h * 0.7 + 0.05, r.pos.z + r.d / 2 + 0.012);
  mark(lcd); group.add(lcd);
  count++;
  // 状态指示灯(4 个)
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      accentMat,
    );
    led.position.set(r.pos.x - r.w * 0.3 + i * (r.w * 0.2), r.pos.y + r.h * 0.45 + 0.05, r.pos.z + r.d / 2 + 0.013);
    mark(led); group.add(led);
  }
  count++;
  // 电池柜(贴右)
  const bat = new THREE.Mesh(new THREE.BoxGeometry(r.batteryW, r.batteryH, r.batteryD), cabMat);
  bat.position.set(r.pos.x + r.w / 2 + r.batteryW / 2 + 0.05, r.pos.y + r.batteryH / 2 + 0.05, r.pos.z);
  mark(bat); group.add(bat);
  count++;
  // 电池柜面板
  const batPanel = new THREE.Mesh(new THREE.BoxGeometry(r.batteryW * 0.85, r.batteryH * 0.85, 0.005), cabMat);
  batPanel.position.set(r.pos.x + r.w / 2 + r.batteryW / 2 + 0.05, r.pos.y + r.batteryH / 2 + 0.05, r.pos.z + r.batteryD / 2 + 0.003);
  mark(batPanel); group.add(batPanel);
  count++;
  // 电池柜散热百叶(顶部)
  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(
      new THREE.BoxGeometry(r.batteryW * 0.18, 0.008, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x14191f }),
    );
    louver.position.set(
      r.pos.x + r.w / 2 + r.batteryW / 2 + 0.05 - r.batteryW * 0.27 + i * r.batteryW * 0.18,
      r.pos.y + r.batteryH + 0.06,
      r.pos.z + r.batteryD / 2 - 0.04,
    );
    mark(louver); group.add(louver);
  }
  count++;
  return count;
}

// ---------- ③ EPS 应急照明集中电源(挂墙 0.5×0.8×0.2m) ----------
function addEPS(group, cfg) {
  const r = cfg.eps;
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.epsColor, metalness: 0.4, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.epsAccent, emissive: cfg.epsAccent, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
  });
  // 箱体(挂墙,1.0m 高度)
  const box = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), cabMat);
  box.position.set(r.pos.x, r.pos.y + r.h / 2 + 1.0, r.pos.z);
  mark(box); group.add(box);
  // 前面板
  const panel = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.85, r.h * 0.85, 0.005), cabMat);
  panel.position.set(r.pos.x, r.pos.y + r.h / 2 + 1.0, r.pos.z + r.d / 2 + 0.003);
  mark(panel); group.add(panel);
  // LCD 屏
  const lcd = new THREE.Mesh(
    new THREE.BoxGeometry(r.w * 0.6, r.h * 0.3, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x0d1a2a, emissive: cfg.epsAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.3 }),
  );
  lcd.position.set(r.pos.x, r.pos.y + r.h * 0.65 + 1.0, r.pos.z + r.d / 2 + 0.012);
  mark(lcd); group.add(lcd);
  // 状态指示灯(3 个:主电/充电/故障)
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      accentMat,
    );
    led.position.set(r.pos.x - r.w * 0.3 + i * r.w * 0.3, r.pos.y + r.h * 0.32 + 1.0, r.pos.z + r.d / 2 + 0.013);
    mark(led); group.add(led);
  }
  return 5;
}

// ---------- ④ ATSE 双电源自动切换开关(挂墙 0.4×0.5×0.2m) ----------
function addATSE(group, cfg) {
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.atseColor, metalness: 0.4, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.atseAccent, emissive: cfg.atseAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const ledMats = [
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4 }), // 主电绿
    new THREE.MeshStandardMaterial({ color: 0x39c6e0, emissive: 0x39c6e0, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4 }), // 备电青
    new THREE.MeshStandardMaterial({ color: 0xf2c200, emissive: 0xf2c200, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4 }), // 发电机黄
  ];
  const w = 0.4, h = 0.5, d = 0.2;
  let count = 0;
  for (const at of cfg.atseList) {
    // 箱体(挂墙 1.4m)
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    box.position.set(at.pos.x, at.pos.y + h / 2 + 1.4, at.pos.z);
    mark(box); group.add(box);
    // 前面板
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.85, 0.005), cabMat);
    panel.position.set(at.pos.x, at.pos.y + h / 2 + 1.4, at.pos.z + d / 2 + 0.003);
    mark(panel); group.add(panel);
    // LCD 屏
    const lcd = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.7, h * 0.35, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x0d1a2a, emissive: cfg.atseAccent, emissiveIntensity: 0.4, metalness: 0.0, roughness: 0.3 }),
    );
    lcd.position.set(at.pos.x, at.pos.y + h * 0.65 + 1.4, at.pos.z + d / 2 + 0.012);
    mark(lcd); group.add(lcd);
    // 三色指示灯(主电/备电/发电机)
    for (let i = 0; i < 3; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        ledMats[i],
      );
      led.position.set(at.pos.x - w * 0.25 + i * w * 0.25, at.pos.y + h * 0.32 + 1.4, at.pos.z + d / 2 + 0.013);
      mark(led); group.add(led);
    }
    count++;
  }
  return count * 5;  // 每 ATSE 5 mesh
}

// ---------- ⑤ 应急配电箱(挂墙 0.6×0.8×0.2m) ----------
function addDistBox(group, cfg) {
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.distColor, metalness: 0.4, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.distAccent, emissive: cfg.distAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const w = 0.6, h = 0.8, d = 0.2;
  let count = 0;
  for (const dp of cfg.distList) {
    // 箱体(挂墙 1.3m)
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    box.position.set(dp.pos.x, dp.pos.y + h / 2 + 1.3, dp.pos.z);
    mark(box); group.add(box);
    // 前面板
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.85, 0.005), cabMat);
    panel.position.set(dp.pos.x, dp.pos.y + h / 2 + 1.3, dp.pos.z + d / 2 + 0.003);
    mark(panel); group.add(panel);
    // LCD 屏
    const lcd = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.6, h * 0.3, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x0d1a2a, emissive: cfg.distAccent, emissiveIntensity: 0.4, metalness: 0.0, roughness: 0.3 }),
    );
    lcd.position.set(dp.pos.x, dp.pos.y + h * 0.65 + 1.3, dp.pos.z + d / 2 + 0.012);
    mark(lcd); group.add(lcd);
    // 状态指示灯(2 个)
    for (let i = 0; i < 2; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        accentMat,
      );
      led.position.set(dp.pos.x - w * 0.2 + i * w * 0.4, dp.pos.y + h * 0.3 + 1.3, dp.pos.z + d / 2 + 0.013);
      mark(led); group.add(led);
    }
    count++;
  }
  return count * 4;  // 每配电箱 4 mesh
}

// ---------- ⑥ 应急照明灯具(壁挂 3.0m,暖白灯头 + 应急标识 "EM" + 状态指示灯) ----------
function addEmergencyLights(group, cfg, lights) {
  const lightMat = new THREE.MeshStandardMaterial({
    color: cfg.lightColor, emissive: cfg.lightColor, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.4,
  });
  const exitLightMat = new THREE.MeshStandardMaterial({
    color: cfg.exitColor, emissive: cfg.exitColor, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const l of lights) {
    if (l.kind === 'light') {
      // 灯具底座(深色支架)
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.04, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.5 }),
      );
      base.position.set(l.pos.x, l.pos.y, l.pos.z);
      mark(base); group.add(base);
      // 灯罩(矩形半透,朝下发光)
      const shade = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.02, 0.14),
        new THREE.MeshStandardMaterial({
          color: cfg.lightColor, emissive: cfg.lightColor, emissiveIntensity: 0.9,
          metalness: 0.0, roughness: 0.3, transparent: true, opacity: 0.9,
        }),
      );
      shade.position.set(l.pos.x, l.pos.y - 0.03, l.pos.z);
      mark(shade); group.add(shade);
      // 状态指示灯(小绿点)
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.008, 6, 4),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 1.0 }),
      );
      led.position.set(l.pos.x, l.pos.y + 0.04, l.pos.z + 0.045);
      led.userData.emergencyLED = true;
      mark(led); group.add(led);
      count++;
    } else if (l.kind === 'exit') {
      // 疏散指示灯(GB 13495 绿底白箭头,壁挂 1.0m)
      const dir = l.dir || 0;
      const mat = makeExitSign(dir);
      if (mat) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.16, 0.015),
          mat,
        );
        panel.position.set(l.pos.x, l.pos.y, l.pos.z);
        // 旋转面板使其方向正确(箭头朝 dir 方向)
        panel.rotation.y = -dir * Math.PI / 180;
        mark(panel); group.add(panel);
      }
      count++;
    }
  }
  return count;
}

// ---------- ⑦ 应急母线(架空蓝色 GB 7947 应急电源标识) ----------
function addBusBackbone(group, cfg) {
  const rect = cfg.factoryRect;
  const y = cfg.y;
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.busColor, metalness: 0.05, roughness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.busAccent, emissive: cfg.busAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const hangerMat = new THREE.MeshStandardMaterial({
    color: 0x6b7a88, metalness: 0.5, roughness: 0.5,
  });
  // 矩形环形主干(4 段:西-南-东-北)
  const corners = [
    { x: rect.xMin, z: rect.zMin },
    { x: rect.xMax, z: rect.zMin },
    { x: rect.xMax, z: rect.zMax },
    { x: rect.xMin, z: rect.zMax },
  ];
  let segCount = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const va = new THREE.Vector3(a.x, y, a.z);
    const vb = new THREE.Vector3(b.x, y, b.z);
    addStrut(group, va, vb, cfg.ringRadius, mat);
    segCount++;
    // 吊架组(每 hangerEvery 米一组)
    const len = va.distanceTo(vb);
    const n = Math.max(1, Math.floor(len / cfg.hangerEvery));
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const px = va.x + (vb.x - va.x) * t;
      const pz = va.z + (vb.z - va.z) * t;
      // 吊架顶板夹(短竖杆挂屋架/桥架)
      const top = new THREE.Vector3(px, y + 0.15, pz);
      const bot = new THREE.Vector3(px, y, pz);
      addStrut(group, top, bot, 0.012, hangerMat);
      // 抱箍环
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.ringRadius * 1.4, 0.008, 6, 10),
        hangerMat,
      );
      ring.position.set(px, y, pz);
      ring.lookAt(new THREE.Vector3(px, y + 1, pz));
      mark(ring); group.add(ring);
    }
  }
  // 源点立管(从柴油发电机房顶上行接入主干)
  const sr = cfg.genRoom.pos;
  const srcTop = new THREE.Vector3(sr.x, y, sr.z);
  const srcBot = new THREE.Vector3(sr.x, sr.y + cfg.genRoom.h, sr.z);
  addStrut(group, srcBot, srcTop, cfg.dropRadius, mat);
  segCount++;
  // 落点支管(8 处设备动力柜进线侧应急配电箱)—— 与 ATSE 落点对齐
  for (const c of cfg.distList) {
    // 找到最近的主干点(沿外环 X/Z)
    const cx = Math.min(Math.max(c.pos.x, rect.xMin), rect.xMax);
    const cz = Math.min(Math.max(c.pos.z, rect.zMin), rect.zMax);
    const top = new THREE.Vector3(cx, y, cz);
    const bottomCab = new THREE.Vector3(c.pos.x, c.pos.y + 1.3 + 0.4, c.pos.z);
    // 水平支管(主干 → 落点立管顶部)
    addStrut(group, top, new THREE.Vector3(c.pos.x, y, c.pos.z), cfg.dropRadius, mat);
    segCount++;
    // 下行立管
    addStrut(group, new THREE.Vector3(c.pos.x, y, c.pos.z), bottomCab, cfg.dropRadius, mat);
    segCount++;
  }
  return segCount;
}

// ---------- 主入口:createEmergencyPower ----------
export function createEmergencyPower(scene, rawCfg) {
  const cfg = normalizeEmergencyPower(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: { enabled: false, atseCount: 0, distCount: 0, lights: 0, exits: 0, busSegments: 0, genRoomParts: 0, upsParts: 0, epsParts: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '应急供电系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, update() {}, stats: { enabled: true, parts: 0 } };
  }
  // 收集需要动画的应急照明灯
  const animLights = [];
  let partCount = 0;
  // ① 柴油发电机房
  partCount += addGenRoom(group, cfg);
  // ② UPS
  partCount += addUPS(group, cfg);
  // ③ EPS
  partCount += addEPS(group, cfg);
  // ④ ATSE(9 处)
  partCount += addATSE(group, cfg);
  const atseCount = cfg.atseList.length;
  // ⑤ 应急配电箱(8 处)
  partCount += addDistBox(group, cfg);
  const distCount = cfg.distList.length;
  // ⑥ 应急照明 + 疏散指示
  const before = group.children.length;
  for (const l of cfg.emergencyLights) {
    if (l.kind === 'light') {
      // 应急照明灯(3 mesh:底座+灯罩+LED)
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.04, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.5 }),
      );
      base.position.set(l.pos.x, l.pos.y, l.pos.z);
      mark(base); group.add(base);
      const shade = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.02, 0.14),
        new THREE.MeshStandardMaterial({
          color: cfg.lightColor, emissive: cfg.lightColor, emissiveIntensity: 0.9,
          metalness: 0.0, roughness: 0.3, transparent: true, opacity: 0.9,
        }),
      );
      shade.position.set(l.pos.x, l.pos.y - 0.03, l.pos.z);
      mark(shade); group.add(shade);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.008, 6, 4),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 1.0 }),
      );
      led.position.set(l.pos.x, l.pos.y + 0.04, l.pos.z + 0.045);
      led.userData.emergencyLED = true;
      mark(led); group.add(led);
      animLights.push(led);
    } else if (l.kind === 'exit') {
      const dir = l.dir || 0;
      const mat = makeExitSign(dir);
      if (mat) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.16, 0.015),
          mat,
        );
        panel.position.set(l.pos.x, l.pos.y, l.pos.z);
        panel.rotation.y = -dir * Math.PI / 180;
        mark(panel); group.add(panel);
      }
    }
  }
  const lights = cfg.emergencyLights.filter((l) => l.kind === 'light').length;
  const exits = cfg.emergencyLights.filter((l) => l.kind === 'exit').length;
  partCount += group.children.length - before;
  // ⑦ 应急母线
  const busSegs = addBusBackbone(group, cfg);
  partCount += busSegs;
  // ⑧ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '应急供电(示意)', pos: { x: cfg.factoryRect.xMax + 1.0, y: 4.2, z: -25 } },
      { text: '应急供电·柴油发电机房', pos: { x: cfg.genRoom.pos.x, y: 4.2, z: cfg.genRoom.pos.z } },
      { text: '应急供电·UPS+EPS', pos: { x: cfg.ups.pos.x, y: 2.2, z: cfg.ups.pos.z } },
      { text: '应急供电·应急母线', pos: { x: 0, y: 4.2, z: cfg.factoryRect.zMin - 1.5 } },
    ];
    for (const lt of labels) {
      const lab = makeLabel(lt.text, cfg.labelColor);
      if (lab) {
        lab.position.set(lt.pos.x, lt.pos.y, lt.pos.z);
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        partCount++;
        labelCount++;
      }
    }
  }
  scene.add(group);
  return {
    root: group,
    enabled: true,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    update(t) {
      // 应急照明 LED 频闪动画(测试态每秒闪 2 次,正常态常亮)
      // 这里做成微呼吸 0.7+0.3*sin(t*2) 体现"应急状态可见性"
      const k = 0.7 + 0.3 * Math.sin(t * 2);
      for (const led of animLights) {
        if (led.material) {
          led.material.emissiveIntensity = k;
        }
      }
    },
    stats: {
      enabled: true,
      atseCount,
      distCount,
      lights,
      exits,
      busSegments: busSegs,
      genRoomParts: 0,
      upsParts: 0,
      epsParts: 0,
      labels: labelCount,
      parts: partCount,
    },
  };
}
