// AGV 充电站(T-095,质量巡检第 10 项 · 真实性改进)
// 依据(Web 搜索 2026-08-07):智能车间 AGV 充电站 = "保障 AGV 持续作业的核心能源
//   补给设施"(太行佳信);"固定式充电桩通常部署在仓库角落、生产线旁或专门的充电
//   区域,AGV 完成批次任务或电量不足时自动导航至预设'休眠点'补电"(上海 AGV);
//   艾吉威光伏玻璃项目"无人叉车与智能充电站联动,搬运-充电闭环生态"。
// 结构(1:1 简化建模,去品牌化):地面充电位(基座 + 黄黑警示边框 + 对位引导线 +
//   "充电区"地面标识)+ 立柱式充电机柜(柜体 + 数显屏(状态/电压/电流)+ 三色
//   状态灯(待机绿 / 充电橙 / 故障红)+ 充电枪 + 充电缆)。
// 动画:状态灯随 AGV-02 实时位置联动 —— 北道 AGV 进入充电半径 → 数显屏点亮
//   "充电中" + 橙色灯呼吸(过站补能示意,复刻"搬运-充电"闭环);离开 → 回待机
//   绿。状态计算走 chargerState 纯函数(node 可测,main.js 与冒烟测试共用防漂移)。
// 定位:厂房级配套设施(与行车同级),不进可点击设备清单(DEVICE_DEFS)。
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
  };
}

// ---------- ① 地面充电位(基座 + 黄黑警示边框 + 对位引导线 + 充电区标识) ----------
function addChargingPad(group, mats) {
  const g = new THREE.Group();
  g.name = '充电位地面';

  // 基座(浅台,AGV 停靠对位)
  const base = mesh(new THREE.BoxGeometry(AGVCHARGER.geom.baseW, AGVCHARGER.geom.baseH, AGVCHARGER.geom.baseD), mats.base, { receiveShadow: true });
  base.name = '充电位基座';
  base.position.y = AGVCHARGER.geom.baseH / 2;
  g.add(base);

  // 黄黑警示边框(四边细条,贴基座顶面边缘 —— 危险区域目视化 GB 2893)
  const bW = AGVCHARGER.geom.baseW;
  const bD = AGVCHARGER.geom.baseD;
  const edge = 0.06;
  const borderGeo = new THREE.BoxGeometry(edge, 0.01, edge);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const corner = mesh(borderGeo, mats.baseLine);
    corner.name = '充电位警示边框';
    corner.position.set(sx * (bW / 2 - edge / 2), AGVCHARGER.geom.baseH + 0.006, sz * (bD / 2 - edge / 2));
    g.add(corner);
  }
  const lx = mesh(new THREE.BoxGeometry(bW - edge, 0.01, edge), mats.baseLine);
  lx.name = '充电位警示边框';
  lx.position.set(0, AGVCHARGER.geom.baseH + 0.006, -(bD / 2 - edge / 2));
  g.add(lx);
  const lx2 = lx.clone();
  lx2.name = '充电位警示边框';
  lx2.position.z = bD / 2 - edge / 2;
  g.add(lx2);
  const lz = mesh(new THREE.BoxGeometry(edge, 0.01, bD - edge), mats.baseLine);
  lz.name = '充电位警示边框';
  lz.position.set(-(bW / 2 - edge / 2), AGVCHARGER.geom.baseH + 0.006, 0);
  g.add(lz);
  const lz2 = lz.clone();
  lz2.name = '充电位警示边框';
  lz2.position.x = bW / 2 - edge / 2;
  g.add(lz2);

  // 对位引导线(基座顶面中心十字虚线,AGV 停靠对位参照)
  const dash = (len, w) => {
    const d = mesh(new THREE.BoxGeometry(len, 0.012, w), mats.baseLine);
    d.name = '充电位对位引导线';
    d.position.y = AGVCHARGER.geom.baseH + 0.012;
    return d;
  };
  const g1 = dash(bW * 0.5, 0.045);
  g.add(g1);
  const g2 = dash(0.045, bD * 0.5);
  g.add(g2);

  group.add(g);
}

// ---------- ② 立柱式充电机柜(柜体 + 数显屏 + 三色状态灯 + 充电枪) ----------
function addCabinet(group, mats) {
  const g = new THREE.Group();
  g.name = '充电机柜';
  const geom = AGVCHARGER.geom;

  // 柜体(立柱式,落地;深灰蓝 + 侧板加深分缝)
  const body = mesh(new THREE.BoxGeometry(geom.cabW, geom.cabH, geom.cabD), mats.cabinet);
  body.name = '充电机柜柜体';
  body.position.y = geom.cabH / 2;
  g.add(body);
  const side = mesh(new THREE.BoxGeometry(geom.cabW * 0.86, geom.cabH * 0.9, geom.cabD * 0.5), mats.cabinetAccent);
  side.position.y = geom.cabH / 2 + 0.02;
  g.add(side);

  // 数显屏(柜体正面中部:状态 / 电压 / 电流;充电时点亮青光)
  const screen = mesh(new THREE.BoxGeometry(geom.screenW, geom.screenH, 0.02), mats.screen);
  screen.name = '充电状态屏';
  screen.position.set(0, geom.cabH * 0.62, geom.cabD / 2 + 0.012);
  g.add(screen);

  // 三色状态灯(柜体正面顶部:待机绿 / 充电橙 / 故障红;与 SCADA 状态灯语义一致)
  const lampGeo = new THREE.SphereGeometry(geom.lampR, 12, 10);
  const mkLamp = (name, mat, idx) => {
    const l = new THREE.Mesh(lampGeo, mat);
    l.name = name;
    l.position.set(-0.12 + idx * 0.12, geom.cabH - 0.14, geom.cabD / 2 + 0.02);
    g.add(l);
    return l;
  };
  const lampReady = mkLamp('充电待机状态灯', mats.lampGreen, 0);
  const lampCharging = mkLamp('充电中状态灯', mats.lampOrange, 1);
  const lampFault = mkLamp('充电故障状态灯', mats.lampRed, 2);

  // 充电枪(挂柜体侧,枪头朝向充电位)+ 充电缆(枪尾至柜体,示意)
  const gun = mesh(new THREE.BoxGeometry(geom.gunW * 0.4, geom.gunW, geom.gunL), mats.gun);
  gun.name = '充电枪';
  gun.position.set(0, geom.cabH * 0.28, geom.cabD / 2 + geom.gunL / 2);
  g.add(gun);
  const cable = mesh(new THREE.CylinderGeometry(geom.cableR, geom.cableR, 0.5, 8), mats.cable);
  cable.name = '充电缆';
  cable.rotation.z = Math.PI / 2;
  cable.position.set(0, geom.cabH * 0.28 + 0.1, geom.cabD / 2 - 0.05);
  g.add(cable);

  group.add(g);
  return { lampReady, lampCharging, lampFault, screen };
}

// ---------- 入口:构建 AGV 充电站 ----------
// 落位:北道中段北侧(z=-28,AGV-02 必经路径节点旁;北道 z=-25 以北 3m 净空,
// 不占车道;基座西南角与仓储 z=-33 区域留安全间距)。
export function createAgvCharger(scene) {
  const root = new THREE.Group();
  root.name = 'AGV 充电站';
  const mats = createMaterials();

  addChargingPad(root, mats);
  const cab = addCabinet(root, mats);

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
