// 车间动力配电系统(能源介质可视化层)(T-176 质量巡检 · 公辅/介质/能源/servicing 系统普查)
// 说明:真实玻璃深加工厂是典型"用电大户"——钢化炉、空压机、各类电机/传动全部依赖电力,
//  其供配电系统 = 配电室(高/低压开关柜)→ 车间母线槽(架空主干,矩形金属外壳,IP 防护)→
//  各产线/设备的动力配电柜(落地式,含隔离开关/断路器/指示灯)→ 设备。据 Web 搜索
//  (新湘电力/大华电气/翔安电气等输配电设备厂商):现代车间供电普遍采用"密集型母线槽"
//  替代大截面电缆,沿厂房立柱/墙面架空敷设、防护等级可达 IP66,配合 GGD 型动力配电柜就近
//  为设备供电。本模块把这条"供电连线"以架空母线槽主干 + 设备动力配电柜落点显式呈现,使
//  "车间设备连接与布局连线"合理性(能源维度)一眼可读、可证,与 T-175 压缩空气管网(介质
//  维度)、T-14x 物流流向层(玻璃流转)互补。
// 设计:
//  ① 纯几何增量(配置 POWERNET + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 母线槽主干沿厂房四周净空(矩形,高度 y=5.0,高于压缩空气管网 y=3.4,分层互不干扰),
//     矩形金属外壳造型区别于细蓝气管,零新增路由风险;
//  ③ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture(Sprite 始终朝向相机);
//  ④ 所有构件 userData.diagram 标记 → pick-identify 识别为"动力配电系统(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizePowerNet(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const ring = o.ring && typeof o.ring === 'object'
    ? {
        xMin: Number.isFinite(o.ring.xMin) ? o.ring.xMin : -56,
        xMax: Number.isFinite(o.ring.xMax) ? o.ring.xMax : 56,
        zMin: Number.isFinite(o.ring.zMin) ? o.ring.zMin : -19,
        zMax: Number.isFinite(o.ring.zMax) ? o.ring.zMax : 31,
      }
    : { xMin: -56, xMax: 56, zMin: -19, zMax: 31 };
  const room = o.room && typeof o.room === 'object'
    ? {
        x: Number.isFinite(o.room.x) ? o.room.x : -56.5,
        z: Number.isFinite(o.room.z) ? o.room.z : -15,
        w: Number.isFinite(o.room.w) && o.room.w > 0 ? o.room.w : 7,
        d: Number.isFinite(o.room.d) && o.room.d > 0 ? o.room.d : 6,
        h: Number.isFinite(o.room.h) && o.room.h > 0 ? o.room.h : 4.2,
      }
    : { x: -56.5, z: -15, w: 7, d: 6, h: 4.2 };
  const drops = Array.isArray(o.drops)
    ? o.drops.filter((d) => d && Number.isFinite(d.x) && Number.isFinite(d.z))
    : [];
  return {
    enabled: o.enabled !== false,
    y: Number.isFinite(o.y) && o.y >= 4 ? o.y : 5.0,          // 母线槽架空高度(高于气管 3.4)
    busColor: col(o.busColor, 0x3f5a4a),                      // 母线槽外壳(墨绿金属,区别于蓝气管)
    cabinetColor: col(o.cabinetColor, 0xb9c2cb),             // 动力配电柜壳体(浅灰)
    baseColor: col(o.baseColor, 0x39424b),                   // 底座/支架(深灰)
    roomColor: col(o.roomColor, 0x8fa6b8),                   // 配电室墙体(半透蓝灰)
    indicatorColor: col(o.indicatorColor, 0x39c6e0),         // 运行指示灯(青蓝自发光)
    labelColor: col(o.labelColor, 0x9fe6c8),                 // 标识牌文字色
    busW: Number.isFinite(o.busW) && o.busW > 0 ? o.busW : 0.5,   // 母线槽宽
    busH: Number.isFinite(o.busH) && o.busH > 0 ? o.busH : 0.28,  // 母线槽高
    hangerEvery: Number.isFinite(o.hangerEvery) && o.hangerEvery > 0 ? o.hangerEvery : 14,
    ring, room, drops,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '动力配电系统(示意)';
const SUB = '车间供电 · 配电室→架空母线槽→设备动力配电柜(高/低压开关柜就近供电)';

// 单段长方体(局部 Y 轴对齐 a→b 方向,长度=段长,截面 cw×cd),用于母线槽/支架/立管
function addBox(group, a, b, cw, cd, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.BoxGeometry(cw, len, cd);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  mesh.userData.diagramTitle = TITLE;
  mesh.userData.diagramSub = SUB;
  group.add(mesh);
}

// 矩形母线槽单段(扁平长方体外壳,沿 a→b 水平铺设)
function addBus(group, a, b, cfg) {
  addBox(group, a, b, cfg.busW, cfg.busH,
    new THREE.MeshStandardMaterial({ color: cfg.busColor, metalness: 0.55, roughness: 0.4 }));
}

// 通用构件标记(柜体/指示灯/支架/插接箱 等)
function mark(obj, mat) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机、置顶可读)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 256, py = 64;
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
  ctx.fillStyle = 'rgba(14,23,34,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.2, 0.55, 1);
  return sp;
}

// 矩形环网最近边界点(落点支管由此接入)
function nearestRing(x, z, r) {
  const cx = Math.min(Math.max(x, r.xMin), r.xMax);
  const cz = Math.min(Math.max(z, r.zMin), r.zMax);
  const dl = x - r.xMin, dr = r.xMax - x, db = z - r.zMin, dt = r.zMax - z;
  const m = Math.min(dl, dr, db, dt);
  if (m === dl) return { x: r.xMin, z: cz };
  if (m === dr) return { x: r.xMax, z: cz };
  if (m === db) return { x: cx, z: r.zMin };
  return { x: cx, z: r.zMax };
}

// 配电室(半透墙体可见内部开关柜阵列)
function addSubstation(group, room, cfg) {
  const { x, z, w, d, h } = room;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.1, roughness: 0.8, transparent: true, opacity: 0.28, side: THREE.DoubleSide,
  });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x8a929b, metalness: 0.2, roughness: 0.7 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x6f7a84, metalness: 0.4, roughness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x59636d, metalness: 0.45, roughness: 0.45 });
  const indMat = new THREE.MeshStandardMaterial({ color: cfg.indicatorColor, emissive: cfg.indicatorColor, emissiveIntensity: 0.9, roughness: 0.4 });
  let n = 0;
  // 地坪
  const floor = mark(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), slabMat));
  floor.position.set(x, 0.06, z);
  group.add(floor); n++;
  // 半透墙体(后/左/右,留南向开口便于观察内部)
  const walls = [
    { sx: w, sz: 0.1, px: x, pz: z - d / 2 },        // 后(北)
    { sx: 0.1, sz: d, px: x - w / 2, pz: z },        // 左(西)
    { sx: 0.1, sz: d, px: x + w / 2, pz: z },        // 右(东)
  ];
  for (const wl of walls) {
    const wall = mark(new THREE.Mesh(new THREE.BoxGeometry(wl.sx, h, wl.sz), wallMat));
    wall.position.set(wl.px, h / 2 + 0.12, wl.pz);
    group.add(wall); n++;
  }
  // 屋面板
  const roof = mark(new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.16, d + 0.4), slabMat));
  roof.position.set(x, h + 0.2, z);
  group.add(roof); n++;
  // 南向门框(深色,标识可进入)
  const door = mark(new THREE.Mesh(new THREE.BoxGeometry(2.0, h * 0.8, 0.12), doorMat));
  door.position.set(x, h * 0.4 + 0.12, z + d / 2);
  group.add(door); n++;
  // 内部开关柜阵列:高压柜 ×2(靠左)+ 低压 GGD 柜 ×4(靠右)
  const cabW = 0.9, cabD = 0.7, cabH = 2.0;
  const cols = [
    { dx: -w / 2 + 1.0, kind: 'hv' }, { dx: -w / 2 + 1.0 + cabW + 0.25, kind: 'hv' },
    { dx: w / 2 - 1.0, kind: 'lv' }, { dx: w / 2 - 1.0 - cabW - 0.25, kind: 'lv' },
    { dx: w / 2 - 1.0 - (cabW + 0.25) * 2, kind: 'lv' }, { dx: w / 2 - 1.0 - (cabW + 0.25) * 3, kind: 'lv' },
  ];
  for (const c of cols) {
    const body = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), cabMat));
    body.position.set(x + c.dx, cabH / 2 + 0.12, z);
    group.add(body); n++;
    const doorP = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.86, cabH * 0.86, 0.04), doorMat));
    doorP.position.set(x + c.dx, cabH / 2 + 0.12, z + cabD / 2 + 0.02);
    group.add(doorP); n++;
    // 柜顶母线桥接盒
    const top = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.18, cabD), slabMat));
    top.position.set(x + c.dx, cabH + 0.12 + 0.09, z);
    group.add(top); n++;
    // 运行指示灯
    const ind = mark(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), indMat));
    ind.position.set(x + c.dx + cabW * 0.3, cabH * 0.7 + 0.12, z + cabD / 2 + 0.04);
    group.add(ind); n++;
  }
  // 配电室铭牌
  const lab = makeLabel('配电室', cfg.labelColor);
  if (lab) {
    lab.position.set(x, h + 0.7, z + d / 2);
    lab.userData.diagram = true;
    lab.userData.diagramTitle = TITLE;
    lab.userData.diagramSub = SUB;
    group.add(lab); n++;
  }
  return n;
}

// 设备动力配电柜(落地式:壳体 + 门缝 + 散热百叶 + 运行指示灯 + 铭牌)
function addCabinet(group, x, z, cfg) {
  const cabMat = new THREE.MeshStandardMaterial({ color: cfg.cabinetColor, metalness: 0.35, roughness: 0.5 });
  const baseMat = new THREE.MeshStandardMaterial({ color: cfg.baseColor, metalness: 0.3, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.4, roughness: 0.45 });
  const indMat = new THREE.MeshStandardMaterial({ color: cfg.indicatorColor, emissive: cfg.indicatorColor, emissiveIntensity: 0.9, roughness: 0.4 });
  const cabW = 0.9, cabD = 0.6, cabH = 1.9;
  let n = 0;
  const base = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.1, 0.18, cabD + 0.1), baseMat));
  base.position.set(x, 0.09, z);
  group.add(base); n++;
  const body = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), cabMat));
  body.position.set(x, cabH / 2 + 0.18, z);
  group.add(body); n++;
  const door = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.92, cabH * 0.9, 0.04), doorMat));
  door.position.set(x, cabH / 2 + 0.18, z + cabD / 2 + 0.02);
  group.add(door); n++;
  // 散热百叶(顶部两条横缝)
  for (const dy of [cabH * 0.72, cabH * 0.62]) {
    const louver = mark(new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.7, 0.06, 0.04), baseMat));
    louver.position.set(x, dy + 0.18, z + cabD / 2 + 0.03);
    group.add(louver); n++;
  }
  // 运行指示灯
  const ind = mark(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), indMat));
  ind.position.set(x + cabW * 0.32, cabH * 0.86 + 0.18, z + cabD / 2 + 0.04);
  group.add(ind); n++;
  const lab = makeLabel('动力配电', cfg.labelColor);
  if (lab) {
    lab.position.set(x, cabH + 0.5, z);
    lab.userData.diagram = true;
    lab.userData.diagramTitle = TITLE;
    lab.userData.diagramSub = SUB;
    group.add(lab); n++;
  }
  return n;
}

// 创建车间动力配电系统层(返回 { root, enabled, setEnabled, stats })
export function createPowerNet(scene, rawCfg) {
  const cfg = normalizePowerNet(rawCfg);
  const group = new THREE.Group();
  group.name = '动力配电系统层';
  const y = cfg.y;
  const r = cfg.ring;
  const v = (x, yy, z) => new THREE.Vector3(x, yy, z);
  let ringSegments = 0, branchSegments = 0, hangerCount = 0, tapBox = 0, feederCount = 0, cabinets = 0, labels = 0, roomMeshes = 0;

  // —— ① 配电室(半透墙体 + 内部高/低压开关柜阵列)——
  roomMeshes += addSubstation(group, cfg.room, cfg);

  // —— ② 母线槽主干(矩形环网四边,扁平金属外壳,高于气管)——
  const corners = [
    { x: r.xMin, z: r.zMin }, { x: r.xMax, z: r.zMin },
    { x: r.xMax, z: r.zMax }, { x: r.xMin, z: r.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    addBus(group, v(a.x, y, a.z), v(b.x, y, b.z), cfg);
    ringSegments++;
  }

  // —— ③ 母线槽吊架(沿四边,每 hangerEvery 米一组:顶板夹 + 抱箍)——
  const edges = [
    [corners[0], corners[1]], [corners[1], corners[2]],
    [corners[2], corners[3]], [corners[3], corners[0]],
  ];
  const hangMat = new THREE.MeshStandardMaterial({ color: cfg.baseColor, metalness: 0.3, roughness: 0.6 });
  for (const [a, b] of edges) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.floor(len / cfg.hangerEvery));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const hx = a.x + (b.x - a.x) * t;
      const hz = a.z + (b.z - a.z) * t;
      // 顶板夹(向上连屋面)
      const clamp = mark(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), hangMat), hangMat);
      clamp.position.set(hx, y + 0.18, hz);
      group.add(clamp); hangerCount++;
      // 抱箍
      const band = mark(new THREE.Mesh(new THREE.TorusGeometry(cfg.busH * 0.9, 0.02, 6, 12), hangMat), hangMat);
      band.position.set(hx, y, hz);
      band.rotation.x = Math.PI / 2;
      group.add(band); hangerCount++;
    }
  }

  // —— ④ 配电室→母线槽接入(立管上行 + 水平接入环网最近边)——
  const rm = cfg.room;
  const rp0 = nearestRing(rm.x, rm.z + rm.d / 2, r);
  addBus(group, v(rm.x, 0.5, rm.z + rm.d / 2), v(rm.x, y, rm.z + rm.d / 2), cfg); branchSegments++;
  addBus(group, v(rm.x, y, rm.z + rm.d / 2), v(rp0.x, y, rp0.z), cfg); branchSegments++;

  // —— ⑤ 各设备动力配电柜:支管(水平,环网点→柜上方)+ 落点立管 + 柜体 ——
  for (const d of cfg.drops) {
    const rp = nearestRing(d.x, d.z, r);
    addBus(group, v(rp.x, y, rp.z), v(d.x, y, d.z), cfg); branchSegments++;   // 水平支母线
    addBox(group, v(d.x, y, d.z), v(d.x, 2.26, d.z), cfg.busW * 0.5, cfg.busW * 0.5,
      new THREE.MeshStandardMaterial({ color: cfg.busColor, metalness: 0.5, roughness: 0.45 })); // 落点立管
    feederCount++;
    cabinets += addCabinet(group, d.x, d.z, cfg);
    labels++;
  }

  // —— ⑥ 插接箱(母线槽上周期取电箱,体现母线槽插接特性)——
  for (const p of [corners[0], corners[1], corners[2], corners[3]]) {
    const box = mark(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x55606a, metalness: 0.45, roughness: 0.5 })), hangMat);
    box.position.set(p.x, y - 0.05, p.z);
    group.add(box); tapBox++;
  }

  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;
  group.visible = cfg.enabled;
  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    stats: {
      ringSegments, branchSegments, hangers: hangerCount, tapBoxes: tapBox,
      feeders: feederCount, cabinets, labels, roomMeshes, enabled,
    },
  };
}
