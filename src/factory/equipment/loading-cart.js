// 原片取片车(Loading Cart,T-113 · 真实性提升 P2-2 / 闭环 P2-1 取片车)
// 定位:原片堆场(RAWYARD,中心 x=50,z=-33)西数第 1 座 A 型原片架(世界 x=45)北侧空地,
//  沿世界 +Z(北向,朝北主干道 z=-25)在"取片位(贴近原片架南向玻璃面)"与"装载位
//  (原片上料台)"之间往返,演示"取片车从原片架取大板 → 送上料台"的原片物流起点连接。
//  弥补 P2-1 缺"取片车"、P2-2"原片架→上片台连接"缺口。
// 设计:
//  ① 取片车:底盘 + 4 轮(绕 X 轴旋转)+ 后立柱 + 前倾 A 架载片机构(载一片大板);
//  ② 载片 A 架随往返在"取片位竖直(已取)"↔"装载位前倾(卸放)"间俯仰;
//  ③ 上料台:短辊道台(topY=0.92 全线等高)+ 台上已卸放玻璃(演示级"已上料");
//  ④ update(dt):往返 ping-pong(确定性余弦缓动,无 NaN)+ 轮子随速旋转 + A 架俯仰。
// 真实性(【真实度 A】):原片仓→切割上片普遍采用"真空吸盘/翻转取片车"自动上片
//  (李赛克/银锐上片机同原理);演示级物理连接(与过桥/汇流台同性质)。
//  注:原片堆场→切割线(约 90m)的"大长途"在真实工厂由桥式起重机/AGV 完成
//  (本厂已含 CRANE T-094 / AGV T-019/T-086);本车聚焦"原片架→上料台"的
//  取放机构这一缺项(取片车本身 + 装卸动作),属存储端取料连接演示。
import * as THREE from 'three';

// 单座取片车 + 上料台:cfg = { id, name, pos:{x,z,ry}, travel, speed,
//   chassisColor, wheelColor, mastColor, carrierColor, glassColor,
//   tableLen, tableWid, tableColor, tableRoller }
export function createLoadingCart(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'loading-cart';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const travel = cfg.travel ?? 3.2;   // 往返行程(m,沿局部 Z)
  const speed = cfg.speed ?? 0.35;    // 往返角速度(rad/s)→ 周期 ≈ 2π/speed
  const topY = 0.92;                  // 与全线辊道等高(T-107 约定)

  const chassisMat = new THREE.MeshStandardMaterial({ color: cfg.chassisColor ?? 0x3a4654, metalness: 0.4, roughness: 0.5 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: cfg.wheelColor ?? 0x1c2128, metalness: 0.3, roughness: 0.7 });
  const mastMat = new THREE.MeshStandardMaterial({ color: cfg.mastColor ?? 0x4a5560, metalness: 0.4, roughness: 0.5 });
  const carrierMat = new THREE.MeshStandardMaterial({ color: cfg.carrierColor ?? 0x5a6675, metalness: 0.4, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: cfg.glassColor ?? 0x9fc4dc, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const tableMat = new THREE.MeshStandardMaterial({ color: cfg.tableColor ?? 0x4a5560, metalness: 0.3, roughness: 0.6 });
  const tableRollerMat = new THREE.MeshStandardMaterial({ color: cfg.tableRoller ?? 0x9aa6b2, metalness: 0.5, roughness: 0.4 });

  // ---------- 取片车本体(局部原点 = 往返中点)----------
  const cart = new THREE.Group();
  cart.name = '取片车';
  root.add(cart);

  // 底盘
  const cartL = 1.7, cartW = 1.2, cartH = 0.22;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(cartW, cartH, cartL), chassisMat);
  chassis.position.y = 0.42;
  chassis.castShadow = true;
  cart.add(chassis);

  // 4 轮(轴线沿 X:geometry.rotateZ(PI/2));随速旋转
  const wheelR = 0.18;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.1, 16);
  wheelGeo.rotateZ(Math.PI / 2); // 轴线由 y → x
  const wheels = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(sx * (cartW / 2), wheelR, sz * (cartL / 2 - 0.25));
      w.castShadow = true;
      cart.add(w);
      wheels.push(w);
    }
  }

  // 后立柱(取片架旋转支点,局部 -Z 端)
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), mastMat);
  mast.position.set(0, 0.42 + 0.95 / 2, -cartL / 2 + 0.15);
  cart.add(mast);

  // 载片 A 架(俯仰关节,位于立柱顶;载一片大板玻璃)
  const carrier = new THREE.Group();
  carrier.name = '载片A架';
  carrier.position.set(0, 0.42 + 0.9, -cartL / 2 + 0.15);
  cart.add(carrier);
  // A 架两斜撑
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), carrierMat);
    bar.position.set(sx * 0.45, 0.45, 0.1);
    bar.rotation.x = -0.18;
    carrier.add(bar);
  }
  // 载片大板(竖直靠 A 架,绕 Z 微倾)
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.02), glassMat);
  sheet.position.set(0, 0.5, 0.15);
  sheet.rotation.x = 0.12;
  carrier.add(sheet);

  // ---------- 上料台(装载位,局部 +Z = travel/2)----------
  const tableZ = travel / 2;
  const tableLen = cfg.tableLen ?? 2.4; // 沿 X
  const tableWid = cfg.tableWid ?? 1.6; // 沿 Z
  const table = new THREE.Group();
  table.name = '原片上料台';
  table.position.set(0, 0, tableZ);
  root.add(table);
  // 台面框架
  const ttop = new THREE.Mesh(new THREE.BoxGeometry(tableLen, 0.1, tableWid), tableMat);
  ttop.position.y = topY - 0.05;
  ttop.receiveShadow = true;
  table.add(ttop);
  // 辊道(沿 X 排布,轴线沿 Z:rotation.x=PI/2)
  const nR = Math.floor(tableLen / 0.24);
  const tRollerGeo = new THREE.CylinderGeometry(0.05, 0.05, tableWid - 0.3, 12);
  for (let i = 0; i <= nR; i++) {
    const r = new THREE.Mesh(tRollerGeo, tableRollerMat);
    r.rotation.x = Math.PI / 2; // 轴线沿 Z
    r.position.set(-tableLen / 2 + i * (tableLen / nR), topY + 0.03, 0);
    table.add(r);
  }
  // 支腿 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, topY - 0.1, 0.1), tableMat);
      leg.position.set(sx * (tableLen / 2 - 0.2), (topY - 0.1) / 2, sz * (tableWid / 2 - 0.2));
      table.add(leg);
    }
  }
  // 台上已卸放玻璃(演示级"已上料")
  const placed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 1.0), glassMat.clone());
  placed.position.set(0, topY + 0.02, 0);
  table.add(placed);

  scene.add(root);

  // 往返相位(确定性,无 NaN)
  let t = 0;
  return {
    root,
    update(dt) {
      t += dt;
      const p = 0.5 - 0.5 * Math.cos(t * speed); // 0(取片位)↔1(装载位),端点缓动
      cart.position.z = (p - 0.5) * travel;       // 局部 Z 往返(中点 = 0)
      // A 架俯仰:取片位竖直(p=0,夹持)→ 装载位前倾卸放(p=1)
      carrier.rotation.x = -p * 0.5;              // 向前(+Z)倾 0.5rad
      // 轮子随速旋转(dp/dt = 0.5*speed*sin(t*speed))
      const v = 0.5 * speed * Math.sin(t * speed) * travel; // 线速度 m/s
      const wspin = v / wheelR;                   // 角速度
      for (const w of wheels) w.rotation.x += wspin * dt;
    },
  };
}

// 批量实例化(供 main.js 调用):返回取片车实例数组(各含 root/update)
export function createLoadingCarts(scene, defs) {
  return defs.map((d) => createLoadingCart(scene, d));
}
