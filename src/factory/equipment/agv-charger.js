// AGV 充电站(T-095,质量巡检第 10 项 · 真实性改进)
// 依据(Web 搜索 2026-08-07):智能车间 AGV 充电站 = "保障 AGV 持续作业的核心能源
//   补给设施"(太行佳信);"固定式充电桩通常部署在仓库角落、生产线旁或专门的充电
//   区域,AGV 完成批次任务或电量不足时自动导航至预设'休眠点'补电"(上海 AGV);
//   艾吉威光伏玻璃项目"无人叉车与智能充电站联动,搬运-充电闭环生态"。
// 结构(1:1 简化建模,去品牌化):地面充电位(齐平钢过渡板 + 黄黑警示边框 + 对位
//   引导线 + 紫铜接触电极条 ×2)+ 立柱式充电机柜(混凝土基座 + 柜体 + 背板 + 柜门 +
//   铰链 + 门把 + 散热百叶 + 数显屏 + 急停按钮 + 铭牌 + 当心触电警示牌 + 柜顶吊环 +
//   三色状态灯 + 枪座(背板/下托/上钩)+ 充电枪(枪头/握把/前端插针/出线护套)+
//   弯垂充电缆 + 侧出线接头)+ 柜前防撞柱 ×2。
// 动画:状态灯随 AGV-02 实时位置联动 —— 北道 AGV 进入充电半径 → 数显屏点亮
//   "充电中" + 橙色灯呼吸(过站补能示意,复刻"搬运-充电"闭环);离开 → 回待机
//   绿。状态计算走 chargerState 纯函数(node 可测,main.js 与冒烟测试共用防漂移)。
// 定位:厂房级配套设施(与行车同级),不进可点击设备清单(DEVICE_DEFS)。
// 第 15 轮(拟真度审计 2026-12-17):对照现场既有设施重排落位 + 补全构件 ——
//   ① 落位冲突:原 16 cm 高充电台压在北道 AGV-02 行进线上(车轮下沿 y=0 整轮陷入);
//      2.2 m 宽台面西压 x=-46 北道减速带(顶高 6 cm,东缘 -45.825)、东压西侧参观
//      通道绿带(x∈[-44.65,-43.35]);原机柜就立在 (-45,-25) 车道正中(与 AGV-02
//      起点车体互穿,上半还与照明配电柜 lc-06 重叠)。本轮:充电位改 0.9×1.6 m ×
//      8 mm 齐平过渡板,中心西偏 0.24 m 落在减速带与参观通道之间 1.175 m 净带内;
//      机柜移至落位点东北 (x+2.3, z-2.0):北道 3 m 标线带外 0.22 m、参观通道东
//      0.17 m、原片堆场标线区东 1.82 m;柜前防撞柱立于基座与车道标线之间。
//   ② 柜体补基座/柜门/铰链/门把/散热百叶/急停(GB/T 5226.1)/铭牌/当心触电警示牌/
//      吊环/背板;③ 充电枪补枪座(下托承枪头底、上钩压枪头顶留 2 mm)、枪头前端
//      紫铜插针、握把底出线护套,充电缆改弯垂曲面管接握把底(旧直圆管穿柜悬空);
//      ④ 柜前防撞柱 ×2;⑤ 充电位底部接触电极条 ×2(顶面 16 mm < AGV 车底 160 mm)。
//   布局由 chargerLayout 纯函数从配置派生(守卫独立 oracle)。
import * as THREE from 'three';
import { AGVCHARGER } from '../../config/factory-layout.js';

// ---------- 充电状态纯函数(T-095,node 可测零 THREE) ----------
// 输入 AGV 当前世界坐标 (agvX, agvZ) 与充电站配置,输出:
//   charging = AGV 进入充电联动半径 ? 1 : 0(过站补能语义)
//   dist     = AGV 距充电位中心距离(m)
// 非法/退化配置防御:坐标非有限 → dist=Infinity(恒不充电);半径非有限或 ≤0 → 回退默认 4.5。
export function chargerState(agvX, agvZ, cfg = AGVCHARGER) {
  const px = Number(agvX);
  const pz = Number(agvZ);
  const cx = Number(cfg.pos.x);
  const cz = Number(cfg.pos.z);
  const validP = Number.isFinite(px) && Number.isFinite(pz);
  const dx = validP ? px - cx : Infinity;
  const dz = validP ? pz - cz : Infinity;
  const dist = Math.hypot(dx, dz);
  const radius = Number.isFinite(cfg.radius) && cfg.radius > 0 ? cfg.radius : 4.5;
  return { charging: dist <= radius ? 1 : 0, dist: +dist.toFixed(3) };
}

// ---------- 充电站布局纯函数(第 15 轮,node 可测零 THREE) ----------
// 输入 AGVCHARGER(geom + detail),输出相对充电站 root(落位点 (-45,-25))的全部构件坐标:
//   pad 充电位板中心/宽深/顶面(中心西偏 padX,避开减速带与参观通道);
//   cabX/cabZ 机柜中心;backZ/frontZ 柜体北/南面;plinthTop 基座顶;bodyY 柜体中心 y;
//   cabTopY 柜顶;doorY/doorZ/doorFrontZ 柜门中心/中心 z/正面 z;
//   hinges 铰链 ×2(门左缘);lock 门把;louvers 散热百叶 ×n;screen 数显屏;
//   estop 急停(底圈/蘑菇头 z 递进);plate 铭牌;warn 警示牌;bolt 闪电标;
//   lamps 三色灯 ×3;liftRings 柜顶吊环 ×2;
//   holster 枪座(背板/下托[承枪头底]/上钩[压枪头顶,留 hookGap]);
//   gun 充电枪(枪头/握把/前端插针[轴沿 +Z 自枪头前面伸出]/握把底出线护套/护套末端);
//   gland 侧出线接头;cablePts 充电缆 5 控制点(接头 → 下垂弧 → 握把底护套末端);
//   bollards 防撞柱 ×2(柜前两角,基座与车道标线带之间);
//   electrodes 底部接触电极条 ×2(沿 X 铺在充电位板顶面)。
export function chargerLayout(cfg = AGVCHARGER) {
  const g = cfg.geom;
  const d = cfg.detail;
  const halfW = g.cabW / 2;
  const halfD = g.cabD / 2;
  const pad = { x: d.padX, z: d.padZ, w: g.baseW, d: g.baseD, top: g.baseH };
  const cabX = d.cabX;
  const cabZ = d.cabZ;
  const backZ = cabZ - halfD;
  const frontZ = cabZ + halfD;
  const plinthTop = d.plinth.h;
  const bodyY = plinthTop + g.cabH / 2;
  const cabTopY = plinthTop + g.cabH;
  const doorZ = frontZ + d.door.t / 2 + 0.001;
  const doorFrontZ = doorZ + d.door.t / 2;
  const doorY = d.door.y0 + d.door.h / 2;
  const hingeX = cabX - d.door.w / 2 - d.hinge.dx;
  const hinges = [-d.hinge.dy, d.hinge.dy].map((dy) => ({ x: hingeX, y: doorY + dy, z: doorZ }));
  const lock = { x: cabX + d.lock.x, y: d.lock.y, z: doorFrontZ + d.lock.t / 2 };
  const louvers = [];
  for (let i = 0; i < d.louver.n; i++) {
    louvers.push({ x: cabX + d.louver.x, y: d.louver.y0 + i * d.louver.gap, z: doorFrontZ + d.louver.d / 2 });
  }
  const screen = { x: cabX, y: plinthTop + g.cabH * 0.62, z: doorFrontZ + 0.011, w: g.screenW, h: g.screenH, t: 0.02 };
  const estop = {
    x: cabX + d.estop.x,
    y: d.estop.y,
    baseZ: doorFrontZ + d.estop.baseH / 2,
    headZ: doorFrontZ + d.estop.baseH + d.estop.headH / 2,
  };
  const plate = { x: cabX + d.plate.x, y: d.plate.y, z: doorFrontZ + d.plate.t / 2 };
  const warn = { x: cabX + d.warn.x, y: d.warn.y, z: doorFrontZ + d.warn.t / 2 };
  const bolt = { x: cabX + d.warn.x, y: d.warn.y, z: doorFrontZ + d.warn.t + 0.003 };
  const lamps = [-0.12, 0, 0.12].map((dx) => ({ x: cabX + dx, y: cabTopY - 0.14, z: frontZ + 0.02 }));
  const liftRings = [-d.lift.x, d.lift.x].map((x) => ({ x: cabX + x, y: cabTopY + d.lift.r, z: cabZ }));
  const hz = cabZ + d.holster.zOff;
  const gunTop = d.gun.y + d.gun.headH / 2;
  const gunBottom = d.gun.y - d.gun.headH / 2;
  const holster = {
    z: hz,
    back: { x: cabX + halfW + d.holster.backW / 2, y: d.holster.y, w: d.holster.backW, h: d.holster.backH, d: d.holster.d },
    lip: { x: cabX + halfW + d.holster.lipW / 2, y: d.holster.lipY, w: d.holster.lipW, h: d.holster.lipT, d: d.holster.d, top: d.holster.lipY + d.holster.lipT / 2 },
    hook: { x: cabX + halfW + d.holster.hookW / 2, y: gunTop + d.holster.hookGap + d.holster.lipT / 2, w: d.holster.hookW, h: d.holster.lipT, d: d.holster.d },
  };
  // 握把底端(沿握把轴向下) → 出线护套(沿握把轴续接)→ 护套末端(缆线接入点)
  const sinG = Math.sin(d.gun.gripRot);
  const cosG = Math.cos(d.gun.gripRot);
  const gripBottom = {
    x: cabX + d.gun.gripX + (d.gun.gripH / 2) * sinG,
    y: d.gun.gripY - (d.gun.gripH / 2) * cosG,
  };
  const sleeve = {
    x: gripBottom.x + (d.gun.srH / 2) * sinG,
    y: gripBottom.y - (d.gun.srH / 2) * cosG,
    r: d.gun.srR,
    h: d.gun.srH,
    rotZ: d.gun.gripRot,
  };
  const sleeveTip = {
    x: gripBottom.x + d.gun.srH * sinG,
    y: gripBottom.y - d.gun.srH * cosG,
  };
  const gun = {
    z: hz,
    head: { x: cabX + d.gun.x, y: d.gun.y, w: d.gun.headW, h: d.gun.headH, d: d.gun.headD, top: gunTop, bottom: gunBottom },
    grip: { x: cabX + d.gun.gripX, y: d.gun.gripY, w: d.gun.gripW, h: d.gun.gripH, d: d.gun.gripD, rotZ: d.gun.gripRot },
    pin: { x: cabX + d.gun.x, y: d.gun.pinY, z: hz + d.gun.headD / 2 + d.gun.pinL / 2, r: d.gun.pinR, h: d.gun.pinL },
    sleeve,
    sleeveTip,
  };
  const gland = { x: cabX + halfW + d.cable.glandH / 2, y: d.cable.glandY, z: cabZ + d.cable.glandZOff, r: d.cable.glandR, h: d.cable.glandH };
  const cablePts = [
    [cabX + halfW + d.cable.glandH, d.cable.glandY, gland.z],
    [cabX + halfW + d.cable.glandH + 0.14, d.cable.sagY, gland.z - 0.02],
    [cabX + d.cable.bowX, 0.40, gland.z + 0.04],
    [cabX + d.cable.bowX - 0.005, 0.78, hz - 0.03],
    [sleeveTip.x, sleeveTip.y, hz - 0.012],
  ];
  const bollards = [-d.bollard.dx, d.bollard.dx].map((dx) => ({
    x: cabX + dx, z: cabZ + d.bollard.dz, y: d.bollard.h / 2, capY: d.bollard.h, bands: d.bollard.bandY,
  }));
  const electrodes = [-d.electrode.z, d.electrode.z].map((z) => ({
    x: pad.x, y: g.baseH + d.electrode.h / 2, z: pad.z + z, len: d.electrode.len, w: d.electrode.w, h: d.electrode.h,
  }));
  return {
    pad, cabX, cabZ, backZ, frontZ, plinthTop, bodyY, cabTopY, doorY, doorZ, doorFrontZ,
    hinges, lock, louvers, screen, estop, plate, warn, bolt, lamps, liftRings, holster, gun, gland, cablePts, bollards, electrodes,
  };
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const c = AGVCHARGER.colors;
  const d = AGVCHARGER.detail;
  return {
    base: new THREE.MeshStandardMaterial({ color: c.base, metalness: 0.45, roughness: 0.55 }),
    baseLine: new THREE.MeshStandardMaterial({ color: c.baseLine, roughness: 0.6 }),
    cabinet: new THREE.MeshStandardMaterial({ color: c.cabinet, metalness: 0.65, roughness: 0.4 }),
    cabinetAccent: new THREE.MeshStandardMaterial({ color: c.cabinetAccent, metalness: 0.6, roughness: 0.45 }),
    screen: new THREE.MeshStandardMaterial({ color: c.screen, emissive: c.screenLit, emissiveIntensity: 0.15, roughness: 0.35 }),
    lampGreen: new THREE.MeshStandardMaterial({ color: c.lampGreen, emissive: c.lampGreen, emissiveIntensity: 1.0, roughness: 0.3 }),
    lampOrange: new THREE.MeshStandardMaterial({ color: c.lampOrange, emissive: c.lampOrange, emissiveIntensity: 0.12, roughness: 0.3 }),
    lampRed: new THREE.MeshStandardMaterial({ color: c.lampRed, emissive: c.lampRed, emissiveIntensity: 0.1, roughness: 0.3 }),
    gun: new THREE.MeshStandardMaterial({ color: c.gun, metalness: 0.5, roughness: 0.45 }),
    cable: new THREE.MeshStandardMaterial({ color: c.cable, metalness: 0.75, roughness: 0.4 }),
    // 第 15 轮新增
    copper: new THREE.MeshStandardMaterial({ color: d.copper, metalness: 0.85, roughness: 0.3 }),
    warnYellow: new THREE.MeshStandardMaterial({ color: d.warnYellow, metalness: 0.2, roughness: 0.55 }),
    estopRed: new THREE.MeshStandardMaterial({ color: d.estopRed, metalness: 0.3, roughness: 0.45 }),
    bandDark: new THREE.MeshStandardMaterial({ color: d.bandDark, metalness: 0.4, roughness: 0.55 }),
  };
}

// ---------- ① 地面充电位(8 mm 齐平板 + 黄黑警示边框 + 对位引导线 + 接触电极条) ----------
function addChargingPad(group, mats, lay) {
  const g = new THREE.Group();
  g.name = '充电位地面';
  const pad = lay.pad;
  const edge = 0.06;
  const paintT = 0.003;
  const yPaint = pad.top + paintT / 2;

  // 基座(8 mm 齐平钢过渡板,AGV 平顺驶过;顶面低于车底 160 mm)
  const base = mesh(new THREE.BoxGeometry(pad.w, pad.top, pad.d), mats.base, { receiveShadow: true });
  base.name = '充电位基座';
  base.position.set(pad.x, pad.top / 2, pad.z);
  g.add(base);

  // 黄黑警示边框(四边细条 + 四角,贴板面边缘 —— 危险区域目视化 GB 2893)
  const borderGeoX = new THREE.BoxGeometry(pad.w - edge * 2, paintT, edge);
  const borderGeoZ = new THREE.BoxGeometry(edge, paintT, pad.d - edge * 2);
  for (const s of [-1, 1]) {
    const bx = mesh(borderGeoX, mats.baseLine, { castShadow: false });
    bx.name = '充电位警示边框';
    bx.position.set(pad.x, yPaint, pad.z + s * (pad.d / 2 - edge / 2));
    g.add(bx);
    const bz = mesh(borderGeoZ, mats.baseLine, { castShadow: false });
    bz.name = '充电位警示边框';
    bz.position.set(pad.x + s * (pad.w / 2 - edge / 2), yPaint, pad.z);
    g.add(bz);
  }
  const cornerGeo = new THREE.BoxGeometry(edge, paintT, edge);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const corner = mesh(cornerGeo, mats.baseLine, { castShadow: false });
    corner.name = '充电位警示边框';
    corner.position.set(pad.x + sx * (pad.w / 2 - edge / 2), yPaint, pad.z + sz * (pad.d / 2 - edge / 2));
    g.add(corner);
  }

  // 对位引导线(板面中心十字线,AGV 停靠对位参照)
  const gx = mesh(new THREE.BoxGeometry(pad.w * 0.5, paintT, 0.045), mats.baseLine, { castShadow: false });
  gx.name = '充电位对位引导线';
  gx.position.set(pad.x, yPaint, pad.z);
  g.add(gx);
  const gz = mesh(new THREE.BoxGeometry(0.045, paintT, pad.d * 0.5), mats.baseLine, { castShadow: false });
  gz.name = '充电位对位引导线';
  gz.position.set(pad.x, yPaint, pad.z);
  g.add(gz);

  // 底部接触充电电极条 ×2(紫铜,沿 AGV 行进 X 铺设;顶面 16 mm,AGV 过站时车底集电刷滑过取电)
  const eg = new THREE.Group();
  eg.name = '充电接触电极';
  lay.electrodes.forEach((e) => {
    const strip = mesh(new THREE.BoxGeometry(e.len, e.h, e.w), mats.copper, { receiveShadow: true });
    strip.name = '充电接触电极条';
    strip.position.set(e.x, e.y, e.z);
    eg.add(strip);
  });
  g.add(eg);

  group.add(g);
}

// ---------- ② 立柱式充电机柜(基座/柜体/背板/柜门/急停/百叶/铭牌/吊环/枪座/充电枪/充电缆) ----------
function addCabinet(group, mats, lay) {
  const g = new THREE.Group();
  g.name = '充电机柜';
  const geom = AGVCHARGER.geom;
  const det = AGVCHARGER.detail;
  const cabX = lay.cabX;
  const cabZ = lay.cabZ;

  // 柜体基座(混凝土墩,柜体坐于其上)
  const plinth = mesh(new THREE.BoxGeometry(det.plinth.w, det.plinth.h, det.plinth.d), mats.base, { receiveShadow: true });
  plinth.name = '充电机柜基座';
  plinth.position.set(cabX, det.plinth.h / 2, cabZ);
  g.add(plinth);

  // 柜体(立柱式,落地于基座顶;深灰蓝)
  const body = mesh(new THREE.BoxGeometry(geom.cabW, geom.cabH, geom.cabD), mats.cabinet);
  body.name = '充电机柜柜体';
  body.position.set(cabX, lay.bodyY, cabZ);
  g.add(body);

  // 背板(柜体北面外凸分缝板;第 15 轮:旧"侧板"整个嵌在柜体内部不可见 → 改背面外凸)
  const back = mesh(new THREE.BoxGeometry(geom.cabW * 0.86, geom.cabH * 0.9, 0.02), mats.cabinetAccent);
  back.name = '充电机柜背板';
  back.position.set(cabX, lay.bodyY + 0.02, lay.backZ - 0.011);
  g.add(back);

  // 柜门(正面 +z)
  const door = mesh(new THREE.BoxGeometry(det.door.w, det.door.h, det.door.t), mats.cabinetAccent);
  door.name = '柜门';
  door.position.set(cabX, lay.doorY, lay.doorZ);
  g.add(door);
  lay.hinges.forEach((h) => {
    const hinge = mesh(new THREE.CylinderGeometry(det.hinge.r, det.hinge.r, det.hinge.h, 8), mats.cabinet);
    hinge.name = '柜门铰链';
    hinge.position.set(h.x, h.y, h.z);
    g.add(hinge);
  });
  const lock = mesh(new THREE.BoxGeometry(det.lock.w, det.lock.h, det.lock.t), mats.cabinet);
  lock.name = '柜门把手';
  lock.position.set(lay.lock.x, lay.lock.y, lay.lock.z);
  g.add(lock);

  // 散热百叶 ×n(柜门下部,水平百叶条)
  lay.louvers.forEach((l) => {
    const slat = mesh(new THREE.BoxGeometry(det.louver.w, det.louver.h, det.louver.d), mats.bandDark);
    slat.name = '散热百叶';
    slat.position.set(l.x, l.y, l.z);
    g.add(slat);
  });

  // 数显屏(柜门正面中上部:状态 / 电压 / 电流;充电时点亮青光)
  const screen = mesh(new THREE.BoxGeometry(lay.screen.w, lay.screen.h, lay.screen.t), mats.screen);
  screen.name = '充电状态屏';
  screen.position.set(lay.screen.x, lay.screen.y, lay.screen.z);
  g.add(screen);

  // 急停按钮(黄底圈 + 红蘑菇头,轴沿 Z 凸出柜门;GB/T 5226.1)
  const eBase = mesh(new THREE.CylinderGeometry(det.estop.baseR, det.estop.baseR, det.estop.baseH, 14), mats.warnYellow);
  eBase.name = '急停按钮底座';
  eBase.rotation.x = Math.PI / 2;
  eBase.position.set(lay.estop.x, lay.estop.y, lay.estop.baseZ);
  g.add(eBase);
  const eHead = mesh(new THREE.CylinderGeometry(det.estop.headR, det.estop.headR, det.estop.headH, 12), mats.estopRed);
  eHead.name = '急停按钮';
  eHead.rotation.x = Math.PI / 2;
  eHead.position.set(lay.estop.x, lay.estop.y, lay.estop.headZ);
  g.add(eHead);

  // 设备铭牌 + 当心触电警示牌(黄底 + 黑闪电标)
  const plate = mesh(new THREE.BoxGeometry(det.plate.w, det.plate.h, det.plate.t), mats.baseLine);
  plate.name = '设备铭牌';
  plate.position.set(lay.plate.x, lay.plate.y, lay.plate.z);
  g.add(plate);
  const warn = mesh(new THREE.BoxGeometry(det.warn.w, det.warn.h, det.warn.t), mats.warnYellow);
  warn.name = '当心触电警示牌';
  warn.position.set(lay.warn.x, lay.warn.y, lay.warn.z);
  g.add(warn);
  const bolt = mesh(new THREE.BoxGeometry(0.026, 0.08, 0.006), mats.bandDark);
  bolt.name = '警示牌闪电标';
  bolt.rotation.z = 0.5;
  bolt.position.set(lay.bolt.x, lay.bolt.y, lay.bolt.z);
  g.add(bolt);

  // 柜顶吊环 ×2(安装/检修起吊用)
  lay.liftRings.forEach((r) => {
    const ring = mesh(new THREE.TorusGeometry(det.lift.r, det.lift.tube, 6, 16), mats.cabinetAccent);
    ring.name = '柜顶吊环';
    ring.position.set(r.x, r.y, r.z);
    g.add(ring);
  });

  // 三色状态灯(柜体正面顶部:待机绿 / 充电橙 / 故障红;与 SCADA 状态灯语义一致)
  const lampGeo = new THREE.SphereGeometry(geom.lampR, 12, 10);
  const mkLamp = (name, mat, idx) => {
    const l = new THREE.Mesh(lampGeo, mat);
    l.name = name;
    l.position.set(lay.lamps[idx].x, lay.lamps[idx].y, lay.lamps[idx].z);
    g.add(l);
    return l;
  };
  const lampReady = mkLamp('充电待机状态灯', mats.lampGreen, 0);
  const lampCharging = mkLamp('充电中状态灯', mats.lampOrange, 1);
  const lampFault = mkLamp('充电故障状态灯', mats.lampRed, 2);

  // 枪座(柜体右侧 +x:背板 + 下托(承枪头底) + 上钩(压枪头顶,留 2 mm))
  const hz = lay.holster.z;
  const hBack = mesh(new THREE.BoxGeometry(lay.holster.back.w, lay.holster.back.h, lay.holster.back.d), mats.cabinet);
  hBack.name = '充电枪座背板';
  hBack.position.set(lay.holster.back.x, lay.holster.back.y, hz);
  g.add(hBack);
  const hLip = mesh(new THREE.BoxGeometry(lay.holster.lip.w, lay.holster.lip.h, lay.holster.lip.d), mats.cabinet);
  hLip.name = '充电枪座下托';
  hLip.position.set(lay.holster.lip.x, lay.holster.lip.y, hz);
  g.add(hLip);
  const hHook = mesh(new THREE.BoxGeometry(lay.holster.hook.w, lay.holster.hook.h, lay.holster.hook.d), mats.cabinet);
  hHook.name = '充电枪座上钩';
  hHook.position.set(lay.holster.hook.x, lay.holster.hook.y, hz);
  g.add(hHook);

  // 充电枪(枪头 + 握把 + 前端紫铜插针 + 握把底出线护套,立于枪座)
  const gunHead = mesh(new THREE.BoxGeometry(det.gun.headW, det.gun.headH, det.gun.headD), mats.gun);
  gunHead.name = '充电枪枪头';
  gunHead.position.set(lay.gun.head.x, lay.gun.head.y, lay.gun.z);
  g.add(gunHead);
  const grip = mesh(new THREE.BoxGeometry(det.gun.gripW, det.gun.gripH, det.gun.gripD), mats.gun);
  grip.name = '充电枪握把';
  grip.position.set(lay.gun.grip.x, lay.gun.grip.y, lay.gun.z);
  grip.rotation.z = det.gun.gripRot;
  g.add(grip);
  const pin = mesh(new THREE.CylinderGeometry(det.gun.pinR, det.gun.pinR, det.gun.pinL, 8), mats.copper);
  pin.name = '充电枪插针';
  pin.rotation.x = Math.PI / 2; // 轴沿 +Z(自枪头前面伸出)
  pin.position.set(lay.gun.pin.x, lay.gun.pin.y, lay.gun.pin.z);
  g.add(pin);
  const sr = mesh(new THREE.CylinderGeometry(lay.gun.sleeve.r, lay.gun.sleeve.r * 1.2, lay.gun.sleeve.h, 8), mats.gun);
  sr.name = '充电枪出线护套';
  sr.rotation.z = lay.gun.sleeve.rotZ; // 沿握把轴线续接于握把底端
  sr.position.set(lay.gun.sleeve.x, lay.gun.sleeve.y, lay.gun.z);
  g.add(sr);

  // 侧出线接头(柜体右侧板下部)
  const gland = mesh(new THREE.CylinderGeometry(lay.gland.r, lay.gland.r, lay.gland.h, 10), mats.cabinetAccent);
  gland.name = '充电缆出线接头';
  gland.rotation.z = Math.PI / 2; // 轴沿 X
  gland.position.set(lay.gland.x, lay.gland.y, lay.gland.z);
  g.add(gland);

  // 充电缆(CatmullRom 曲面管:侧出线接头 → 下垂弧 → 握把底出线护套末端)
  const curve = new THREE.CatmullRomCurve3(lay.cablePts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const cable = mesh(new THREE.TubeGeometry(curve, 24, det.cable.r, 8, false), mats.cable, { castShadow: false });
  cable.name = '充电缆';
  g.add(cable);

  group.add(g);
  return { lampReady, lampCharging, lampFault, screen };
}

// ---------- ③ 柜前防撞柱 ×2(黄柱身 + 深色反光带 ×2 + 柱帽) ----------
function addBollards(group, mats, lay) {
  const det = AGVCHARGER.detail.bollard;
  const g = new THREE.Group();
  g.name = '防撞柱(柜前)';
  lay.bollards.forEach((b) => {
    const post = mesh(new THREE.CylinderGeometry(det.r, det.r, det.h, 12), mats.baseLine);
    post.name = '防撞柱';
    post.position.set(b.x, b.y, b.z);
    g.add(post);
    b.bands.forEach((by) => {
      const band = mesh(new THREE.CylinderGeometry(det.bandR, det.bandR, det.bandH, 12), mats.bandDark);
      band.name = '防撞柱反光带';
      band.position.set(b.x, by, b.z);
      g.add(band);
    });
    const cap = mesh(new THREE.SphereGeometry(det.capR, 12, 8), mats.baseLine);
    cap.name = '防撞柱柱帽';
    cap.position.set(b.x, b.capY, b.z);
    g.add(cap);
  });
  group.add(g);
}

// ---------- 入口:构建 AGV 充电站 ----------
// 落位:北道中段 (-45,-25)(AGV-02 必经路径节点旁);充电位板为 0.9×1.6 m × 8 mm
// 齐平过渡板平铺在车道 z=-25 上(不挡车道、不压减速带/参观通道),机柜在落位点东北
// (detail.cabX=2.3, cabZ=-2.0)北道 3 m 标线带外,柜前防撞柱立于柜体与车道之间。
export function createAgvCharger(scene) {
  const root = new THREE.Group();
  root.name = 'AGV 充电站';
  const mats = createMaterials();
  const lay = chargerLayout(AGVCHARGER);

  addChargingPad(root, mats, lay);
  const cab = addCabinet(root, mats, lay);
  addBollards(root, mats, lay);

  root.position.set(AGVCHARGER.pos.x, 0, AGVCHARGER.pos.z);
  scene.add(root);
  return {
    root,
    joints: {
      lampReady: cab.lampReady, // 待机绿灯
      lampCharging: cab.lampCharging, // 充电橙灯
      lampFault: cab.lampFault, // 故障红灯(常暗)
      screen: cab.screen, // 数显屏(充电时点亮)
    },
  };
}
