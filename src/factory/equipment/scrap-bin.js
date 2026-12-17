// 废料/碎玻璃收集箱(Scrap Bin,T-111 · 真实性提升 P3-4)
// 定位:切割/磨边/中空等产边切工位西侧废料边(x≈-41, z=-14/+4/+26),收集切边、
//  磨边、钻孔产生的碎玻璃与边角料(真实工厂每机台旁必配 cullet 料箱,权威度【真实度 A】)。
//  依据 reality-dev-plan.md §P3-4。
// 设计:
//  ① 料箱:绿色箱体(碎玻璃回收色:四面侧板 + 底板,顶部**真开口** + 四边口沿外翻边)
//    + 黄色危险警示带/警示牌;
//  ② 第 8 轮(2026-12-17 拟真度审计):旧实现「lip = BoxGeometry(s+0.12,0.08,s+0.12)」
//    是盖在箱口正中的**实心顶板**,把箱口完全封死、箱内空无一物 —— 与「顶部开口外翻边」
//    的注释相悖。改为:四面侧板围出开口 + 四边外翻边条(中间留 s×s 开口)+ 箱内可见
//    碎玻璃堆(InstancedMesh 碎片,确定性种子)+ 侧面压筋 ×8 + 手推横杆(推手)+ 脚轮
//    支架/转向盘。碎玻璃为青绿玻璃色(半透明)。
//  ③ 滚轮:4 只滚轮(前 2 固定 + 后 2 带转向盘万向),体现可移动转运;
//  ④ 碎玻璃标识:箱体外侧一块黄色警示牌 stub(演示级示意);
//  ⑤ update(dt):静态设施,无动画(确定性、无 NaN)。
// 演示级:铭牌注明"碎玻璃收集箱(示意)"。
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';

// 碎玻璃堆块体布局纯函数(第 8 轮,node 可测零 THREE):
//   输入箱体边长 s / 箱高 h / 随机种子 seed / 碎片数 n;
//   输出 n 块碎片的 { x,y,z, sx,sy,sz(尺寸), rx,ry,rz(姿态) } —— 全部落在箱口内侧
//   (|x|,|z| ≤ s/2 - 0.09 再扣半片长),高度在箱口下 2cm ~ 箱口上 6.5cm(堆尖露出箱口)。
//   同 seed 同结果(确定性),换 seed 变体(防退化常量)。
export function scrapHeapPieces(s, h, seed = 20261217, n = 26) {
  const rnd = mulberry32(seed);
  const mouthY = 0.18 + h; // 箱口高(与 createScrapBin 同口径:离地 0.18 + 箱高)
  const inner = s / 2 - 0.09; // 内壁再留 9cm(含碎片姿态外扩余量)
  const out = [];
  for (let i = 0; i < n; i++) {
    const sx = 0.09 + rnd() * 0.13; // 碎片长 9~22cm
    const sz = 0.07 + rnd() * 0.11; // 碎片宽 7~18cm
    const sy = 0.025 + rnd() * 0.03; // 片厚 2.5~5.5cm
    const lim = Math.max(inner - Math.max(sx, sz) / 2, 0.02);
    const x = (rnd() * 2 - 1) * lim;
    const z = (rnd() * 2 - 1) * lim;
    const y = mouthY - 0.02 + rnd() * 0.085; // 箱口 -2cm ~ +6.5cm(堆尖略露)
    out.push({
      x, y, z, sx, sy, sz,
      rx: (rnd() - 0.5) * 0.9, ry: rnd() * Math.PI, rz: (rnd() - 0.5) * 0.9,
    });
  }
  return out;
}

// 单个废料箱:cfg = { id, name, pos:{x,z,ry}, size, bodyColor, warnColor, wheelColor }
export function createScrapBin(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'scrap-bin';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const s = cfg.size ?? 1.1;          // 箱体边长(沿 x/z)
  const h = (cfg.size ?? 1.1) * 0.9;  // 箱高
  const baseY = 0.18;                 // 箱底离地(轮高)
  const mouthY = baseY + h;           // 箱口高
  const wall = 0.04;                  // 侧板厚
  const bodyColor = cfg.bodyColor ?? 0x2f8f5a;  // 回收绿
  const warnColor = cfg.warnColor ?? 0xc8a03c;  // 警示黄
  const wheelColor = cfg.wheelColor ?? 0x2a2f35;

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.15, roughness: 0.7 });
  const warnMat = new THREE.MeshStandardMaterial({ color: warnColor, metalness: 0.2, roughness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: wheelColor, metalness: 0.3, roughness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8fb8b0, transparent: true, opacity: 0.85, metalness: 0.05, roughness: 0.15,
  });

  // —— ① 箱体:四面侧板 + 底板(顶部真开口) ——
  for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(s, h, wall), bodyMat);
    w.name = '箱体侧板';
    w.position.set(0, baseY + h / 2, sz * (s / 2 - wall / 2));
    root.add(w);
  }
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(wall, h, s - wall * 2 + 0.002), bodyMat);
    w.name = '箱体侧板';
    w.position.set(sx * (s / 2 - wall / 2), baseY + h / 2, 0);
    root.add(w);
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(s - wall * 2, 0.04, s - wall * 2), bodyMat);
  floor.name = '箱底板';
  floor.position.set(0, baseY + 0.02, 0);
  root.add(floor);

  // —— ② 口沿外翻边(四条,围出 s×s 开口;中间不封板) ——
  const rimH = 0.08;
  const rimT = 0.07;
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(s + 0.12, rimH, rimT), bodyMat);
    bar.name = '口沿外翻边';
    bar.position.set(0, mouthY + rimH / 2 - 0.01, sz * (s / 2 + 0.025));
    root.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, s + 0.12), bodyMat);
    bar.name = '口沿外翻边';
    bar.position.set(sx * (s / 2 + 0.025), mouthY + rimH / 2 - 0.01, 0);
    root.add(bar);
  }

  // —— ③ 黄色危险警示带(箱体中部一圈)+ 警示牌(箱体外侧 +z 面) ——
  const band = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, 0.16, s + 0.02), warnMat);
  band.name = '危险警示带';
  band.position.set(0, baseY + h * 0.45, 0);
  root.add(band);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.04), warnMat);
  sign.name = '碎玻璃警示牌';
  sign.position.set(0, baseY + h * 0.78, s / 2 + 0.04);
  root.add(sign);

  // —— ④ 侧面压筋(加强筋 ×8:四面对称,防侧板鼓胀) ——
  const ribH = h * 0.72;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, ribH, 0.022), bodyMat);
      rib.name = '侧面压筋';
      rib.position.set(sx * s * 0.26, baseY + h * 0.48, sz * (s / 2 + 0.011));
      root.add(rib);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, ribH, 0.035), bodyMat);
      rib.name = '侧面压筋';
      rib.position.set(sx * (s / 2 + 0.011), baseY + h * 0.48, sz * s * 0.26);
      root.add(rib);
    }
  }

  // —— ⑤ 推手(箱体 -z 侧:两根立柱 + 横杆,箱口上方可推行) ——
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), steelMat);
    post.name = '推手立柱';
    post.position.set(sx * (s / 2 - 0.12), mouthY + 0.07, -(s / 2 + 0.05));
    root.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, s - 0.16, 10), steelMat);
  bar.name = '推手横杆';
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, mouthY + 0.17, -(s / 2 + 0.05));
  root.add(bar);

  // —— ⑥ 箱内碎玻璃堆(InstancedMesh:确定性块体布局,堆尖略露箱口) ——
  const pieces = scrapHeapPieces(s, h);
  const heapGeo = new THREE.BoxGeometry(1, 1, 1);
  const heap = new THREE.InstancedMesh(heapGeo, glassMat, pieces.length);
  heap.name = '碎玻璃堆(InstancedMesh)';
  heap.castShadow = false;
  heap.receiveShadow = false;
  const hm = new THREE.Matrix4();
  const hp = new THREE.Vector3();
  const hq = new THREE.Quaternion();
  const hs = new THREE.Vector3();
  const he = new THREE.Euler();
  for (let i = 0; i < pieces.length; i++) {
    const q = pieces[i];
    hp.set(q.x, q.y, q.z);
    he.set(q.rx, q.ry, q.rz);
    hq.setFromEuler(he);
    hs.set(q.sx, q.sy, q.sz);
    hm.compose(hp, hq, hs);
    heap.setMatrixAt(i, hm);
  }
  heap.instanceMatrix.needsUpdate = true;
  root.add(heap);

  // —— ⑦ 4 只滚轮 + 轮叉支架(后 2 只带转向盘,万向转向) ——
  for (const [wx, wz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = wx * (s / 2 - 0.05);
    const cz = wz * (s / 2 - 0.05);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), wheelMat);
    wheel.name = '滚轮';
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(cx, 0.09, cz);
    root.add(wheel);
    for (const fx of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.09), steelMat);
      fork.name = '脚轮支架';
      fork.position.set(cx + fx * 0.05, 0.125, cz);
      root.add(fork);
    }
    if (wz < 0) {
      // 后轮(转向轮):轮顶转向盘(贴箱底)
      const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), steelMat);
      swivel.name = '转向盘';
      swivel.position.set(cx, baseY - 0.012, cz);
      root.add(swivel);
    }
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
