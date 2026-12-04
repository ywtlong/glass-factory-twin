// 原片取片车(Loading Cart,T-113 · 真实性提升 P2-2 / 闭环 P2-1 取片车)
// 定位:原片堆场(RAWYARD,中心 x=50,z=-33)西数第 1 座 A 型原片架(世界 x=45)北侧空地,
//  沿世界 +Z(北向,朝北主干道 z=-25)在"取片位(贴近原片架南向玻璃面)"与"装载位
//  (原片上料台)"之间往返,演示"取片车从原片架取大板 → 送上料台"的原片物流起点连接。
//  弥补 P2-1 缺"取片车"、P2-2"原片架→上片台连接"缺口。
// 设计:
//  ① 取片车:底盘 + 4 轮(绕 X 轴旋转)+ 后立柱 + 前倾 A 架载片机构(载一片大板);
//  ①b **穿梭取片机构(MP-20)**:底盘顶面横移导轨 ×2 + 齿条 + 导轨滑块驱动的**吸盘梁**
//     (2×3 真空吸盘组)+ 侧端**伺服驱动罩**(伺服罩 + 小齿轮 + 散热格栅 + 电缆护套);
//     吸盘梁沿 X 横移对位、小齿轮随动滚动。官方依据:LiSEC 官网 SHL 穿梭车"高性能
//     **滚轮导轨系统 + 斜齿齿轮齿条**驱动(加速度 3m/s²、速度 5m/s),**后靠背大角度倾斜**
//     实现无接触传递";耀华《LiSEC TPA》"**32 个原片工位 + 取片车按指令自动取片**";
//     百度爱采购"核心部件 = **真空吸盘组 + 伺服驱动系统 + 精密导轨 + PLC**";专利
//     CN109894968A"取片小车 + **取片导轨滑块组件** + 抓取吸盘组件"。溯源
//     docs/modeling-provenance.md §3.2#20。
//  ② 载片 A 架随往返在"取片位竖直(已取)"↔"装载位前倾(卸放)"间俯仰;
//  ③ 上料台:短辊道台(topY=0.92 全线等高)+ 台上已卸放玻璃(演示级"已上料");
//  ④ update(dt):往返 ping-pong(确定性余弦缓动,无 NaN)+ 轮子随速旋转 + A 架俯仰
//     + MP-20 吸盘梁沿 X 横移对位 + 小齿轮随动滚动。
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

  // MP-20:穿梭取片机构(横移轨道 + 齿轮齿条 + 吸盘梁 + 伺服驱动罩)
  const shuttle = addShuttlePickup(cart, {
    cartL, cartW, chassisY: 0.42, chassisH: cartH,
    // U-19-F:吸盘前伸量与吸盘排高走配置(factory-layout.LOADING_CARTS),不在此另立常量
    cupReach: cfg.cupReach, cupYs: cfg.cupYs,
  }, {
    mastMat, carrierMat, glassMat,
  });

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

  // ---------- 上料台(装载位外侧,局部 Z 由配置给定)----------
  // U-19-F(2026-11-30):改前 `tableZ = travel/2` 与"装载位"是同一个 z ⇒ 车到北端时
  //   车体(z 跨 2.05m)与台体(1.6m)重叠 1.65 m,等于把台子架在车的行程里。
  //   现由配置 `tableZ` 显式给出(与 travel 解耦),台体落在装载位**外侧**。
  const tableZ = cfg.tableZ ?? travel / 2;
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
      // MP-20:吸盘梁沿 X 横移对位(与往返异步的慢速横移,取片/对位感)
      const travelX = (shuttle.railLen - 0.6) / 2;
      const px = Math.sin(t * speed * 0.7) * travelX;
      shuttle.carriage.position.x = px;
      shuttle.pinion.rotation.y += (px - (shuttle._px ?? 0)) / 0.045; // 齿轮随横移滚动(节圆半径 0.045)
      shuttle._px = px;
    },
  };
}

// ---------- 穿梭取片机构(MP-20,U-13 溯源 §3.2#20,台账 docs/modeling-provenance.md) ----------
// 官方依据:
//   · LiSEC 官网 Stationary sorting / SHL 穿梭车:"The SHL transport shuttle is used to feed
//     insulating glass lines and processing lines…The high performance **roller guide
//     system** and the **rack and pinion system with angled toothing** guarantee low drive
//     resistances and high stability, which facilitates acceleration of up to 3m/s² and
//     transport speeds of up to 5m/s";"the **transport rear wall is heavily tilted**,
//     whereby contactless transfer of the sheets is possible inside the shuttle";SHL-VH 翻转
//     穿梭车"covers standard tilts of 2 to 6 degrees, and the full range up to 90 degrees"。
//   · 耀华玻璃《LiSEC TPA 中空玻璃智能化连线生产系统》:"**32 个原片工位**,储量可保障 24
//     小时不间断生产";"**取片车根据指令自动取片分配给切割机**,可实现翻转、穿越等多种功能"。
//   · 百度爱采购《全自动玻璃上片机》:"核心部件包括**真空吸盘组、伺服驱动系统、精密导轨和
//     PLC 控制系统**";定位精度可达 ±0.5mm。
//   · 专利 CN109894968A(穿梭式全自动玻璃取片上机):取片装置 = 取片机架 + **取片小车** +
//     动力组件 + 翻臂组件 + **抓取吸盘组件** + 连杆升降平台;"**取片小车设有取片导轨滑块
//     组件**,取片导轨安装在取片机架上表面"。
// 形态:底盘顶面**横移导轨 ×2 + 齿条**(精密导轨 + 斜齿齿条)+ **导轨滑块**驱动的**吸盘梁**
//   (梁上 2×3 真空吸盘组,朝玻璃面)+ 侧端**伺服驱动罩**(伺服电机 + 减速箱罩 + 散热格栅
//   + 电缆护套);吸盘梁随往返周期沿 X 横移对位,小齿轮随动旋转。
function addShuttlePickup(cart, geo, mats) {
  const g = new THREE.Group();
  g.name = '穿梭取片机构';
  const railY = geo.chassisY + geo.chassisH / 2; // 底盘顶面
  const railLen = geo.cartW + 0.5; // 横移导轨长(沿 X,略宽于底盘)
  const railR = 0.022;
  const zRail = geo.cartL / 2 - 0.25; // 导轨 Z(U-19-F:靠**取片侧**;改前靠后立柱 = 背对原片架)

  // ① 横移导轨 ×2(沿 X)+ 齿条(斜齿,细条示意)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.8, roughness: 0.25 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.7, roughness: 0.45 });
  for (const dz of [0, 0.16]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(railR, railR, railLen, 10), railMat);
    rail.rotation.z = Math.PI / 2; // 轴沿 X
    rail.position.set(0, railY + 0.04, zRail + dz);
    g.add(rail);
  }
  const rack = new THREE.Mesh(new THREE.BoxGeometry(railLen - 0.1, 0.03, 0.05), rackMat);
  rack.position.set(0, railY + 0.04, zRail + 0.08);
  g.add(rack);

  // ② 导轨滑块(沿 X 横移的滑座)
  const carriage = new THREE.Group();
  carriage.name = '取片滑座(沿 X 横移)';
  carriage.position.set(0, railY + 0.04, zRail + 0.08);
  g.add(carriage);
  for (const sx of [-1, 1]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), mats.carrierMat);
    block.position.set(sx * 0.1, 0, 0);
    carriage.add(block);
  }

  // ③ 吸盘臂 + 吸盘框架(2×3 真空吸盘组,**吸盘面朝 +Z 取片侧**)
  //   U-19-F(2026-11-30,遗留复核):改前吸盘梁在滑座**后方**(-Z)、吸盘面朝 -Z,
  //   而原片架在 +Z ⇒ 吸盘面距包垛面 2.3 m 以上,结构上根本取不到片(方向是反的)。
  //   现改为**前伸吸盘臂**:滑座沿 +Z 伸出 `cupReach`(配置),吸盘框架落在车体前立面之外,
  //   吸盘面 = 车体前立面 + cupReach;吸盘组三排高度均高过垛底垫木(y≤0.07),前伸不压垫木。
  const reach = geo.cupReach ?? 0.38;
  const cupYs = geo.cupYs ?? [0.60, 1.05, 1.50];
  const frontZ = geo.cartL / 2 + reach;      // 吸盘面(车体前立面 + 前伸)
  const plateZ = frontZ - 0.06;              // 框架板厚 0.06,吸盘自板面凸到吸盘面
  const carriageY = railY + 0.04;
  const relZ = plateZ - (zRail + 0.08);      // 相对滑座
  const beam = new THREE.Group();
  beam.name = '吸盘梁';
  carriage.add(beam);
  // 悬臂 ×2(滑座 → 吸盘框架,沿 +Z;上沿水平)
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, relZ), mats.mastMat);
    arm.position.set(sx * 0.30, cupYs[1] - carriageY, relZ / 2);
    beam.add(arm);
  }
  // 吸盘框架(竖板,沿 X 宽 0.90 / 沿 Y 高 1.05)
  const framePlate = new THREE.Mesh(new THREE.BoxGeometry(0.90, 1.05, 0.06), mats.mastMat);
  framePlate.position.set(0, cupYs[1] - carriageY, relZ);
  framePlate.castShadow = true;
  beam.add(framePlate);
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.7 });
  const cupLipMat = new THREE.MeshStandardMaterial({ color: 0x4a5560, roughness: 0.6 });
  // 2 列 × 3 排 = 6 只(InstancedMesh:同一几何,不增 drawCall 预算)
  const cupGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12);
  cupGeo.rotateX(Math.PI / 2); // 轴由 y → z(盘面朝 +Z)
  const lipGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.02, 12);
  lipGeo.rotateX(Math.PI / 2);
  const cups = new THREE.InstancedMesh(cupGeo, cupMat, cupYs.length * 2);
  cups.name = '真空吸盘组';
  const lips = new THREE.InstancedMesh(lipGeo, cupLipMat, cupYs.length * 2);
  lips.name = '吸盘唇口组';
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (const cy of cupYs) {
    for (const cx of [-0.22, 0.22]) {
      m4.makeTranslation(cx, cy - carriageY, relZ + 0.03);
      cups.setMatrixAt(k, m4);
      m4.makeTranslation(cx, cy - carriageY, relZ + 0.06); // 唇口面 = 吸盘面
      lips.setMatrixAt(k, m4);
      k += 1;
    }
  }
  cups.instanceMatrix.needsUpdate = true;
  lips.instanceMatrix.needsUpdate = true;
  beam.add(cups);
  beam.add(lips);
  // 真空软管(框架 → 伺服侧,回到 PLC 真空回路)
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x222a33, metalness: 0.5, roughness: 0.5 }));
  hose.rotation.x = Math.PI / 2 - 0.4;
  hose.position.set(0.30, 0.16, relZ * 0.55);
  beam.add(hose);

  // ④ 伺服驱动罩(侧端:罩体 + 小齿轮 + 散热格栅 + 电缆护套)
  const drive = new THREE.Group();
  drive.name = '伺服驱动罩';
  drive.position.set(railLen / 2 - 0.02, railY + 0.06, zRail + 0.08);
  g.add(drive);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.3), mats.carrierMat);
  cover.castShadow = true;
  drive.add(cover);
  for (let i = 0; i < 3; i++) {
    const grill = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.012), rackMat);
    grill.position.set(0.13, -0.06 + i * 0.05, 0);
    drive.add(grill);
  }
  const pinion = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), railMat);
  pinion.rotation.x = Math.PI / 2; // 齿轮轴沿 Z,与齿条啮合
  pinion.position.set(-0.13, -0.04, 0);
  drive.add(pinion);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), rackMat);
  cable.rotation.z = Math.PI / 2 - 0.6;
  cable.position.set(0.1, -0.14, 0.12);
  drive.add(cable);

  cart.add(g);
  return { root: g, carriage, beam, cups, pinion, railLen };
}

// 批量实例化(供 main.js 调用):返回取片车实例数组(各含 root/update)
export function createLoadingCarts(scene, defs) {
  return defs.map((d) => createLoadingCart(scene, d));
}
