// 废料/碎玻璃收集箱(Scrap Bin,T-111 · 真实性提升 P3-4)
// 定位:切割/磨边/中空等产边切边工位西侧废料边(x≈-41, z=-14/+4/+26),收集切边、
//  磨边、钻孔产生的碎玻璃与边角料(真实工厂每机台旁必配 cullet 料箱,权威度【真实度 A】)。
//  依据 reality-dev-plan.md §P3-4。
// 设计:
//  ① 料箱:绿色箱体(碎玻璃回收色)+ 顶部开口外翻边 + 黄色危险警示条;
//  ② 滚轮:4 只万向轮(小圆柱),体现可移动转运;
//  ③ 碎玻璃标识:箱体外侧一块黄色警示牌 stub(演示级示意);
//  ④ update(dt):静态设施,无动画(确定性、无 NaN)。
// 演示级:铭牌注明"碎玻璃收集箱(示意)"。
import * as THREE from 'three';

// 单个废料箱:cfg = { id, name, pos:{x,z,ry}, size, bodyColor, warnColor, wheelColor }
export function createScrapBin(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'scrap-bin';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const s = cfg.size ?? 1.1;          // 箱体边长(沿 x/z)
  const h = (cfg.size ?? 1.1) * 0.9;  // 箱高
  const bodyColor = cfg.bodyColor ?? 0x2f8f5a;  // 回收绿
  const warnColor = cfg.warnColor ?? 0xc8a03c;  // 警示黄
  const wheelColor = cfg.wheelColor ?? 0x2a2f35;

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.15, roughness: 0.7 });
  const warnMat = new THREE.MeshStandardMaterial({ color: warnColor, metalness: 0.2, roughness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: wheelColor, metalness: 0.3, roughness: 0.5 });

  // 箱体(略梯形,顶略收)
  const body = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), bodyMat);
  body.position.set(0, 0.18 + h / 2, 0);
  root.add(body);
  // 顶部外翻边
  const lip = new THREE.Mesh(new THREE.BoxGeometry(s + 0.12, 0.08, s + 0.12), bodyMat);
  lip.position.set(0, 0.18 + h, 0);
  root.add(lip);
  // 黄色危险警示条(箱体中部一圈)
  const band = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, 0.16, s + 0.02), warnMat);
  band.position.set(0, 0.18 + h * 0.45, 0);
  root.add(band);
  // 警示牌 stub(箱体外侧 +z 面,小黄牌)
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.04), warnMat);
  sign.position.set(0, 0.18 + h * 0.75, s / 2 + 0.02);
  root.add(sign);

  // 4 只滚轮(小圆柱,沿竖向)
  for (const [wx, wz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx * (s / 2 - 0.05), 0.09, wz * (s / 2 - 0.05));
    root.add(wheel);
  }

  scene.add(root);

  return {
    root,
    update() { /* 静态设施:无动画 */ },
  };
}

// 批量实例化(供 main.js 调用):返回废料箱实例数组(各含 root/update)
export function createScrapBins(scene, defs) {
  return defs.map((d) => createScrapBin(scene, d));
}
