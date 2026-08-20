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
import * as THREE from 'three';

// 单座汇流滚台:cfg = { id, name, pos:{x,z,ry}, width, depth, rows, rollerR,
//                       frameColor, rollerColor, guardColor, glassColor, glassCount, rollerSpin }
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

  const frameMat = new THREE.MeshStandardMaterial({ color: cfg.frameColor ?? 0x4a5560, metalness: 0.3, roughness: 0.6 });
  const rollerMat = new THREE.MeshStandardMaterial({ color: cfg.rollerColor ?? 0x9aa6b2, metalness: 0.5, roughness: 0.4 });
  const guardMat = new THREE.MeshStandardMaterial({ color: cfg.guardColor ?? 0xc8a03c, metalness: 0.2, roughness: 0.6 });

  // —— 钢架:两条沿 x 边梁(z=±depth/2)+ 4 根立柱 ——
  for (const sz of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.12, 0.12), frameMat);
    beam.position.set(0, topY - 0.16, sz * depth / 2);
    root.add(beam);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, topY, 0.1), frameMat);
      post.position.set(sx * (width / 2 + 0.05), topY / 2, sz * depth / 2);
      root.add(post);
    }
  }
  // 黄色侧护栏(两条沿 x,贴边梁上方)
  for (const sz of [-1, 1]) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.05, 0.05), guardMat);
    guard.position.set(0, topY + 0.1, sz * (depth / 2 - 0.02));
    root.add(guard);
  }

  // —— 卧式多列滚筒:每行沿 x 一排,轴线沿 x(geometry.rotateZ 使轴沿 x)——
  const rollers = [];
  const rollerGeo = new THREE.CylinderGeometry(rollerR, rollerR, width, 12);
  rollerGeo.rotateZ(Math.PI / 2); // 轴线由 y → x
  for (let r = 0; r < rows; r++) {
    const z = -depth / 2 + (r + 0.5) * (depth / rows);
    const roller = new THREE.Mesh(rollerGeo, rollerMat);
    roller.position.set(0, topY - 0.06, z);
    root.add(roller);
    rollers.push(roller);
  }

  // —— 占位玻璃:几片卧式玻璃板摆于滚筒上(演示级"已汇流整版")——
  const glassMat = new THREE.MeshStandardMaterial({ color: cfg.glassColor ?? 0x9fc4dc, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.6 });
  const gCount = cfg.glassCount ?? 4;
  for (let g = 0; g < gCount; g++) {
    const gw = width * 0.78;
    const gd = depth * 0.16;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.02, gd), glassMat);
    const gz = -depth / 2 + (g + 0.5) * (depth / gCount);
    panel.position.set(0, topY + 0.02, gz);
    root.add(panel);
  }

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
