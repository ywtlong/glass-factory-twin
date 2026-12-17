// 钢化前汇流排片滚台(Merge Table,T-112 · 真实性提升 P1-2)
// 定位:钢化上片台正南、磨边→钢化过桥末端前方(x≈0, z=-11.5,中央纵道北段),
//  承接磨边来料,做"卧式理片快速出片 + 汇流"(R3/R4:排片机把分割玻璃倒转排序成
//  整版等待钢化),弥合 P0-3 的"卧式缓存台(BUFFER_EDGE_TEMP)"缺口。依据 §P1-2。
// 设计:
//  ① 卧式多列汇流滚台:沿 x 多列(每列一排卧式滚筒,轴线沿 x),rows 行滚筒沿 z 排列;
//  ② 钢架:两条沿 x 边梁 + 支撑立柱 + 黄色侧护栏;
//  ③ 占位玻璃:若干片卧式玻璃板摆于滚筒上(演示级"已汇流整版"示意);
//  ④ update(dt):滚筒绕轴线旋转(确定性、无 NaN)。
// 真实性(【真实度 A】):银锐/李赛克"磨钢连线卧式理片快速出片+汇流"为行业标配;
//  设备铭牌注明"钢化前汇流排片(示意)"。演示级物理连接(与过桥同性质)。
//  第 12 轮(2026-12-17 拟真度审计)修正三处形态缺陷并补齐真实构件:
//    - 滚筒由「6m 整根通长辊」改为按 `segs` 分段的独立短辊(段间 `segGap` 间隙,
//      每段两端落在边梁轴承位),接近真实 φ120×2m 分段辊;
//    - 占位玻璃原来底高 0.93 浮在辊顶 0.92 上方 1cm → 改为底面恰落辊顶(topY);
//    - 黄色侧护栏原来悬空 0.175m → 补 6 根护栏立柱(每侧 3 根,自边梁顶到护栏底);
//    - 另补:中段支腿(4 角 + 4 中段 = 8 根,6m 跨距不悬空)、辊道减速电机 + 传动链罩(解释辊筒驱动)、
//      对射光电传感器 + 反光板(来料检测)、汇流台铭牌;全部构件命名。
import * as THREE from 'three';

// 单座汇流滚台:cfg = { id, name, pos:{x,z,ry}, width, depth, rows, rollerR,
//                       frameColor, rollerColor, guardColor, glassColor, glassCount, rollerSpin,
//                       segs, segGap }
export function createMergeTable(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'merge-table';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const width = cfg.width ?? 6;     // 沿 x(汇流总宽)
  const depth = cfg.depth ?? 1.6;   // 沿 z(进炉方向纵深)
  const rows = cfg.rows ?? 6;       // 滚筒行数(沿 z)
  const rollerR = cfg.rollerR ?? 0.06;
  const topY = 0.92;                // 与全线辊道等高(T-107 约定)
  const segs = cfg.segs ?? 3;       // 每行分段数(第 12 轮)
  const segGap = cfg.segGap ?? 0.04;
  const segLen = (width - (segs - 1) * segGap) / segs; // 单段辊长
  const beamY = topY - 0.16;        // 边梁中心高
  const beamTop = beamY + 0.06;     // 边梁顶面 = 0.82
  const guardY = topY + 0.1;        // 侧护栏中心高
  const guardHalf = 0.025;

  const frameMat = new THREE.MeshStandardMaterial({ color: cfg.frameColor ?? 0x4a5560, metalness: 0.3, roughness: 0.6 });
  const rollerMat = new THREE.MeshStandardMaterial({ color: cfg.rollerColor ?? 0x9aa6b2, metalness: 0.5, roughness: 0.4 });
  const guardMat = new THREE.MeshStandardMaterial({ color: cfg.guardColor ?? 0xc8a03c, metalness: 0.2, roughness: 0.6 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xcdd6df, metalness: 0.25, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.45, roughness: 0.5 });

  // —— 钢架:两条沿 x 边梁(z=±depth/2)+ 4 角立柱 + 2 中段立柱(第 12 轮) ——
  for (const sz of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.12, 0.12), frameMat);
    beam.name = '汇流台边梁';
    beam.position.set(0, beamY, sz * depth / 2);
    root.add(beam);
  }
  const legXs = [-(width / 2 + 0.05), -width / 4, width / 4, width / 2 + 0.05];
  for (const lx of legXs) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, topY, 0.1), frameMat);
      post.name = '汇流台支腿';
      post.position.set(lx, topY / 2, sz * depth / 2);
      root.add(post);
    }
  }
  // 黄色侧护栏(两条沿 x,贴边梁上方)+ 护栏立柱(自边梁顶到护栏底,消除悬空)
  for (const sz of [-1, 1]) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.05, 0.05), guardMat);
    guard.name = '侧护栏';
    guard.position.set(0, guardY, sz * (depth / 2 - 0.02));
    root.add(guard);
    const postH = (guardY - guardHalf) - beamTop;
    for (const px of [-(width / 2 - 0.15), 0, width / 2 - 0.15]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(0.05, postH, 0.05), guardMat);
      gp.name = '护栏立柱';
      gp.position.set(px, beamTop + postH / 2, sz * (depth / 2 - 0.02));
      root.add(gp);
    }
  }

  // —— 卧式多列滚筒:每行沿 x 分段短辊(段间 segGap),轴线沿 x ——
  const rollers = [];
  const segXs = [];
  for (let i = 0; i < segs; i++) segXs.push(-width / 2 + segLen / 2 + i * (segLen + segGap));
  const rollerGeo = new THREE.CylinderGeometry(rollerR, rollerR, segLen, 12);
  rollerGeo.rotateZ(Math.PI / 2); // 轴线由 y → x
  for (let r = 0; r < rows; r++) {
    const z = -depth / 2 + (r + 0.5) * (depth / rows);
    for (const sx of segXs) {
      const roller = new THREE.Mesh(rollerGeo, rollerMat);
      roller.name = '汇流滚筒';
      roller.position.set(sx, topY - rollerR, z);
      root.add(roller);
      rollers.push(roller);
    }
  }

  // —— 辊道驱动(第 12 轮):西端传动链罩 + 减速电机(解释滚筒旋转) ——
  const chainCover = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, depth), darkMat);
  chainCover.name = '传动链罩';
  chainCover.position.set(-(width / 2 + 0.07), topY - rollerR, 0);
  root.add(chainCover);
  const gearMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 12), darkMat);
  gearMotor.name = '辊道减速电机';
  gearMotor.rotation.z = Math.PI / 2;
  gearMotor.position.set(-(width / 2 + 0.22), topY - rollerR, depth / 2 - 0.12);
  root.add(gearMotor);

  // —— 占位玻璃:几片卧式玻璃板摆于滚筒上(底面恰落辊顶 topY) ——
  const glassMat = new THREE.MeshStandardMaterial({ color: cfg.glassColor ?? 0x9fc4dc, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.6 });
  const gCount = cfg.glassCount ?? 4;
  for (let g = 0; g < gCount; g++) {
    const gw = width * 0.78;
    const gd = depth * 0.16;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.02, gd), glassMat);
    panel.name = '汇流玻璃';
    const gz = -depth / 2 + (g + 0.5) * (depth / gCount);
    panel.position.set(0, topY + 0.01, gz); // 底面 = topY(辊顶)
    root.add(panel);
  }

  // —— 对射光电传感器 + 反光板(第 12 轮:来料检测,装于两侧护栏内侧同高对射) ——
  const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.05), darkMat);
  sensor.name = '光电传感器';
  sensor.position.set(0.9, guardY, depth / 2 - 0.02 - 0.025 - 0.03);
  root.add(sensor);
  const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.012), plateMat);
  reflector.name = '光电反光板';
  reflector.position.set(0.9, guardY, -(depth / 2 - 0.02) + 0.025 + 0.006);
  root.add(reflector);

  // —— 汇流台铭牌(前侧边梁外立面) ——
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.015), plateMat);
  plate.name = '汇流台铭牌';
  plate.position.set(1.8, beamY, depth / 2 + 0.06 + 0.0075);
  root.add(plate);

  scene.add(root);

  const spin = cfg.rollerSpin ?? 6;
  return {
    root,
    update(dt) {
      for (const ro of rollers) ro.rotation.x += dt * spin; // 滚筒绕轴线旋转(确定性)
    },
  };
}

// 批量实例化(供 main.js 调用):返回汇流滚台实例数组(各含 root/update)
export function createMergeTables(scene, defs) {
  return defs.map((d) => createMergeTable(scene, d));
}
