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
