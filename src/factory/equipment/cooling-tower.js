// 厂区闭式冷却塔(Cooling Tower,T-131 · 公辅设施)
// 定位:厂房东墙外(x=64, z=10,室外水泥地),为钢化炉电加热段、空压站、钻孔冷水机
//  等水冷设备提供循环冷却水。依据:闭式冷却塔厂商资料(旻浩/特菱)"应用于空压机、
//  变压器、玻璃设备等的冷却";内江玻璃瓶环评"闭式冷却塔 1台" —— 玻璃深加工厂
//  循环水冷却标准公辅设施,权威度【真实度 B】。
// 设计(方形横流式玻璃钢塔,参考横流塔"集水池/百叶窗/风机/收水器/喷淋系统"组成):
//  ① 混凝土基础(3.8×3.8×0.3);
//  ② 玻璃钢塔体(FRP 外壳 3.2×3.2×2.8,浅灰蓝)+ 顶部顶盖;
//  ③ 进风百叶:前后两面横流百叶(深灰斜条,塔体下部进风段);
//  ④ 集水盘:塔体正面下缘外露水槽(半透明浅蓝水面);
//  ⑤ 顶部风机:圆形风筒 + 4 叶风机(绕 Y 旋转,update 驱动);
//  ⑥ 进出水管:塔体侧面两根立管 + 顶部弯头(接冷却水回路);
//  ⑦ update(dt):顶部风机旋转(确定性、无 NaN,非法配置回退默认)。
//  ⑧ 第 9 轮(2026-12-17 拟真度审计)补齐停机坪/维护真实件:
//    - 风机防护网(风筒顶面环箍 ×3 + 径向栅条 ×6):真实冷却塔风筒口必装防坠/防异物网;
//    - 风机减速机 + 立轴 + 驱动电机(风筒内,原风机四叶悬空无驱动源);
//    - 检修梯(双梯梁 + 踏棍 ×9 + 护笼圈 ×3 + 立条 ×5 + 墙面支撑臂 ×2,塔体南面);
//    - 集水盘补水浮球阀 + 补水管 + 溢流管(横流塔集水盘标准水位控制件)。
// 演示级:悬停名称牌"闭式冷却塔(循环水冷却钢化空压)"。
import * as THREE from 'three';

// 数值防御:非法/非有限/非正 → 回退默认(def),杜绝 NaN(与 T-093 breakCycle 同族)
function num(v, def) {
  return Number.isFinite(v) && v > 0 ? v : def;
}

// 单座冷却塔:cfg = { id, name, pos:{x,z,ry}, baseW, baseD, baseH,
//                    towerW, towerD, towerH, fanR, fanSpin,
//                    frpColor, louverColor, waterColor, pipeColor }
export function createCoolingTower(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'cool-tower';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const baseW = num(cfg.baseW, 3.8);
  const baseD = num(cfg.baseD, 3.8);
  const baseH = num(cfg.baseH, 0.3);
  const towerW = num(cfg.towerW, 3.2);
  const towerD = num(cfg.towerD, 3.2);
  const towerH = num(cfg.towerH, 2.8);
  const fanR = num(cfg.fanR, 0.9);
  const frpColor = cfg.frpColor ?? 0x8fa3b5;
  const louverColor = cfg.louverColor ?? 0x3a4652;
  const waterColor = cfg.waterColor ?? 0x4a86a8;
  const pipeColor = cfg.pipeColor ?? 0x5a6470;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.05, roughness: 0.9 });
  const frpMat = new THREE.MeshStandardMaterial({ color: frpColor, metalness: 0.08, roughness: 0.45 }); // 玻璃钢哑光
  const louverMat = new THREE.MeshStandardMaterial({ color: louverColor, metalness: 0.2, roughness: 0.7 });
  const waterMat = new THREE.MeshStandardMaterial({ color: waterColor, transparent: true, opacity: 0.55, roughness: 0.2, metalness: 0.1 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: pipeColor, metalness: 0.6, roughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x40484f, metalness: 0.2, roughness: 0.7 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xb0b6bd, metalness: 0.3, roughness: 0.6 });

  // —— ① 混凝土基础 ——
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), concreteMat);
  base.name = '塔基'; // 混凝土基础
  base.position.set(0, baseH / 2, 0);
  root.add(base);

  // —— ② 玻璃钢塔体 + 顶盖 ——
  const towerY = baseH + towerH / 2;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(towerW, towerH, towerD), frpMat);
  tower.name = '塔体'; // 玻璃钢外壳
  tower.position.set(0, towerY, 0);
  root.add(tower);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.12, 0.14, towerD + 0.12), frpMat);
  cap.position.set(0, baseH + towerH + 0.07, 0);
  root.add(cap);

  // —— ③ 进风百叶(前后两面,塔体下部进风段,斜条)——
  const louverH = 0.7; // 百叶带高
  const louverTop = baseH + 1.15;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.2, 0.12, 0.05), louverMat);
      l.name = '进风百叶';
      const fy = louverTop - (i / 4) * louverH;
      l.position.set(0, fy, side * (towerD / 2 + 0.03));
      l.rotation.x = side * -0.5; // 斜置导流(前后对称)
      root.add(l);
    }
  }

  // —— ④ 集水盘(正面下缘外露水槽 + 水面)——
  const basin = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.4, 0.3, 0.34), concreteMat);
  basin.name = '集水盘';
  basin.position.set(0, baseH + 0.15, towerD / 2 + 0.18);
  root.add(basin);
  const water = new THREE.Mesh(new THREE.BoxGeometry(towerW - 0.55, 0.03, 0.24), waterMat);
  water.name = '集水盘水面';
  water.position.set(0, baseH + 0.3, towerD / 2 + 0.18);
  root.add(water);

  // —— ⑤ 顶部风机(风筒 + 4 叶,绕 Y 旋转)——
  const fanY = baseH + towerH + 0.2;
  const duct = new THREE.Mesh(new THREE.CylinderGeometry(fanR + 0.12, fanR + 0.12, 0.5, 20), darkMat);
  duct.name = '风机风筒';
  duct.position.set(0, fanY + 0.25, 0);
  root.add(duct);
  const fan = new THREE.Group();
  fan.name = '顶部风机';
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(fanR * 0.95, 0.03, 0.2), bladeMat);
    blade.position.set(fanR * 0.48, 0, 0);
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * Math.PI) / 2;
    pivot.add(blade);
    fan.add(pivot);
  }
  fan.position.set(0, fanY + 0.25, 0);
  root.add(fan);

  // —— ⑤b 第 9 轮:风机驱动(减速机 + 立轴 + 电机)与风筒顶防护网 ——
  const gear = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.36), darkMat);
  gear.name = '风机减速机';
  gear.position.set(0, fanY - 0.2, 0);
  root.add(gear);
  const fanShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 10), pipeMat);
  fanShaft.name = '风机主轴';
  fanShaft.position.set(0, fanY - 0.16 + 0.04, 0);
  root.add(fanShaft);
  const fanMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14), new THREE.MeshStandardMaterial({ color: 0x2f5f8a, metalness: 0.5, roughness: 0.45 }));
  fanMotor.name = '风机电机';
  fanMotor.rotation.z = Math.PI / 2; // 卧式电机,轴沿 X 接减速机
  fanMotor.position.set(0.42, fanY - 0.2, 0);
  root.add(fanMotor);
  // 防护网:风筒顶面(duck 顶 y = fanY + 0.5)环箍 + 径向栅条
  const guardY = fanY + 0.5 + 0.02;
  for (let i = 0; i < 3; i++) {
    const rr = fanR * [0.42, 0.72, 1.0][i];
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.022, 6, 24), pipeMat);
    ring.name = '风机防护网环';
    ring.rotation.x = Math.PI / 2; // 水平环
    ring.position.set(0, guardY, 0);
    root.add(ring);
  }
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry((fanR + 0.1) * 2 - 0.04, 0.025, 0.025), pipeMat);
    bar.name = '风机防护网栅';
    bar.rotation.y = (i * Math.PI) / 6; // 6 根过圆心 = 12 辐条
    bar.position.set(0, guardY, 0);
    root.add(bar);
  }

  // —— ⑤c 第 9 轮:检修梯(塔体南面 +z 侧,双梯梁 + 踏棍 + 半周护笼) ——
  const ladX = -towerW / 2 + 0.5;
  const ladZ = towerD / 2 + 0.38; // 离壁 0.38(护笼圈不穿塔壁)
  const ladBot = baseH;
  const ladTop = baseH + towerH;
  const ladH = ladTop - ladBot;
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, ladH, 0.04), pipeMat);
    rail.name = '检修梯梁';
    rail.position.set(ladX + sx * 0.22, ladBot + ladH / 2, ladZ);
    root.add(rail);
  }
  const rungN = 9;
  for (let i = 0; i < rungN; i++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8), pipeMat);
    rung.name = '检修梯踏棍';
    rung.rotation.z = Math.PI / 2; // 横踏棍(轴沿 X)
    rung.position.set(ladX, ladBot + 0.15 + i * ((ladH - 0.3) / (rungN - 1)), ladZ);
    root.add(rung);
  }
  // 护笼圈 ×3(自 1.5m 起,间距 0.6m)+ 立条 ×5(朝外半周,不穿墙)
  for (let i = 0; i < 3; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 6, 16), pipeMat);
    hoop.name = '护笼圈';
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(ladX, ladBot + 1.2 + i * 0.6, ladZ);
    root.add(hoop);
  }
  for (const a of [-1.05, -0.52, 0, 0.52, 1.05]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.6, 0.03), pipeMat);
    strip.name = '护笼立条';
    strip.position.set(ladX + Math.sin(a) * 0.36, ladBot + 1.5, ladZ + Math.cos(a) * 0.36);
    root.add(strip);
  }
  // 支撑臂 ×2(梯梁 → 塔壁)
  for (const y of [ladBot + 0.4, ladBot + 2.4]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.38), pipeMat);
    arm.name = '检修梯支撑臂';
    arm.position.set(ladX, y, towerD / 2 + 0.19);
    root.add(arm);
  }

  // —— ⑤d 第 9 轮:集水盘水位控制(补水管 + 浮球阀 + 溢流管) ——
  const basinZ = towerD / 2 + 0.18;
  const makeUp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8), pipeMat);
  makeUp.name = '补水管';
  makeUp.position.set(0.85, baseH + 0.55, basinZ);
  root.add(makeUp);
  const floatBall = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8a03c, metalness: 0.2, roughness: 0.5 }));
  floatBall.name = '浮球阀';
  floatBall.position.set(0.68, baseH + 0.36, basinZ);
  root.add(floatBall);
  const overflow = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 8), pipeMat);
  overflow.name = '溢流管';
  overflow.rotation.x = Math.PI / 2; // 沿 Z 伸出集水盘外
  overflow.position.set(-0.85, baseH + 0.24, basinZ + 0.3);
  root.add(overflow);

  // —— ⑥ 进出水管(塔体两侧立管 + 顶部弯头,接冷却水回路)——
  const pipeR = 0.07;
  for (const side of [-1, 1]) {
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, towerH + baseH + 0.3, 10), pipeMat);
    riser.name = side < 0 ? '进水管' : '回水管';
    riser.position.set(side * (towerW / 2 + 0.22), baseH + (towerH + 0.3) / 2, -towerD / 2 - 0.15);
    root.add(riser);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.5, 10), pipeMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(side * (towerW / 2 + 0.22 + 0.25), baseH + towerH + 0.2, -towerD / 2 - 0.15);
    root.add(elbow);
  }

  scene.add(root);

  const spin = num(cfg.fanSpin, 5);
  return {
    root,
    update(dt) {
      fan.rotation.y += dt * spin; // 顶部风机旋转(确定性)
    },
  };
}

// 批量实例化(供 main.js 调用):返回冷却塔实例数组(各含 root/update)
export function createCoolingTowers(scene, defs) {
  return defs.map((d) => createCoolingTower(scene, d));
}
