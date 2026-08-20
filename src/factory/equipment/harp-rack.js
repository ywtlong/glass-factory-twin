// 立式理片笼 / 分隔贮存架(Harp Rack,T-108 · 真实性提升 P1-1)
// 定位:切割掰片后、过桥前的"玻璃图书馆"式理片缓存区(依据 R1 恒玻嘉昱"66 原片架如
//      玻璃图书馆"、R9 Glass Harp Rack:钢/铝框架 + PVC 包覆斜杆分隔每片玻璃 + 尼龙滚轮
//      底托 + 脚踏锁定 + 编号槽位用于 IGU 内外片配对)。真实深加工厂切后必有理片笼
//      暂存分拣,再经桥送下道工序——与 T-107 过桥串联成完整物流骨架。
// 设计:
//  ① 钢结构:两侧立柱 + 底/顶横梁,去品牌化工业蓝灰(与过桥同色系);
//  ② PVC 包覆斜杆分隔(每片独立槽):cols+1 根斜杆沿宽度轴均布,整体后倾 tilt°;
//  ③ 尼龙滚轮底托:每槽位底部一小段滚轮(演示级,静态);
//  ④ 脚踏锁定:底前缘一踏板(演示级静态);
//  ⑤ 占位玻璃:glassCount 片竖直玻璃斜置槽中(演示级少量,表现"已理片");
//  ⑥ update(dt):占位玻璃中"活动片"轻微升降(模拟上下片,确定性、无 NaN)。
// 真实性(【真实度 A】):R9 厂商规格 + R1/R4 理片系统。演示级说明见设备铭牌/帮助浮层。
import * as THREE from 'three';
import { glassMaterial } from '../materials.js';

const DEG = Math.PI / 180;

// 单座理片笼:cfg = { id, name, pos:{x,z,ry}, cols, slotPitch, slotH, slotD, tilt,
//                     frameColor, pvcColor, rollerColor, glassColor, glassCount }
export function createHarpRack(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'harp-rack';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const cols = cfg.cols ?? 6;
  const slotPitch = cfg.slotPitch ?? 0.5;     // 槽距(沿宽度轴)
  const W = cols * slotPitch;                 // 架宽
  const H = cfg.slotH ?? 1.9;                 // 架高(玻璃高)
  const D = cfg.slotD ?? 1.0;                 // 架深(后倾进深)
  const tilt = (cfg.tilt ?? 8) * DEG;         // 后倾角(顶向后倾)

  const frameColor = cfg.frameColor ?? 0x4a5560;
  const pvcColor = cfg.pvcColor ?? 0x6fae8f;
  const rollerColor = cfg.rollerColor ?? 0x3a4250;

  const mat = {
    frame: new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.5, roughness: 0.55 }),
    pvc: new THREE.MeshStandardMaterial({ color: pvcColor, metalness: 0.1, roughness: 0.8 }),
    roller: new THREE.MeshStandardMaterial({ color: rollerColor, metalness: 0.4, roughness: 0.6 }),
    glass: glassMaterial({ color: cfg.glassColor ?? 0x9fc4dc, opacity: 0.45 }),
    foot: new THREE.MeshStandardMaterial({ color: 0xc8a03c, metalness: 0.3, roughness: 0.6 }),
  };

  const glassY = H * 0.5 + 0.18;  // 玻璃/分隔中心高(抬升 0.18 使 PVC 斜杆底/占位玻璃底落于底横梁顶 y=0.12 + 滚轮 y=0.16 之上,避免穿地)
  const midZ = D * 0.4 * Math.cos(tilt); // 斜置中面 z(后倾后略后移)

  // 底/顶横梁(沿宽度) + 两侧立柱(沿高)
  const baseBeam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.12, D * 0.9), mat.frame);
  baseBeam.position.set(0, 0.06, 0);
  root.add(baseBeam);

  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.1, 0.12), mat.frame);
  topBeam.position.set(0, H, 0);
  root.add(topBeam);

  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, 0.1), mat.frame);
    post.position.set(sx * (W / 2 + 0.05), H / 2, 0);
    root.add(post);
  }

  // PVC 包覆斜杆分隔:cols+1 根,沿 X 均布,整体绕 X 轴后倾
  const rodCount = cols + 1;
  for (let i = 0; i < rodCount; i++) {
    const x = -W / 2 + i * slotPitch;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.04, H, D * 0.92), mat.pvc);
    rod.position.set(x, glassY, midZ);
    rod.rotation.x = -tilt; // 顶向后倾
    root.add(rod);  // 第 i 根斜杆
  }

  // 尼龙滚轮底托:每槽位底一小段滚轮(圆柱,轴沿 X)
  for (let i = 0; i < cols; i++) {
    const x = -W / 2 + slotPitch * (i + 0.5);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, slotPitch * 0.7, 10), mat.roller);
    roller.rotation.z = Math.PI / 2; // 轴沿 X
    roller.position.set(x, 0.16, midZ);
    root.add(roller);
  }

  // 脚踏锁定:底前缘一踏板
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.28), mat.foot);
  foot.position.set(W / 2 - 0.2, 0.1, D * 0.46 + 0.18);
  root.add(foot);

  // 占位玻璃:glassCount 片竖直玻璃斜置槽中(演示级少量,均匀分布)
  const holders = [];
  const gCount = cfg.glassCount ?? Math.min(cols, 4);
  for (let k = 0; k < gCount; k++) {
    const slot = Math.floor((k + 0.5) * (cols / gCount)) % cols; // 均匀分散占槽
    const x = -W / 2 + slotPitch * (slot + 0.5);
    const g = new THREE.Mesh(new THREE.BoxGeometry(slotPitch * 0.82, H * 0.9, 0.02), mat.glass);
    g.position.set(x, glassY, midZ - 0.06); // 略前于斜杆,落在槽中
    g.rotation.x = -tilt;
    root.add(g);
    if (k === 0) holders.push(g); // 活动片(轻微升降)
  }

  scene.add(root);

  let phase = 0;
  return {
    root,
    update(dt) {
      phase += dt;
      if (holders.length) {
        // 活动片轻微升降(模拟上下片),确定性、无 NaN
        holders[0].position.y = glassY + Math.sin(phase * 0.6) * 0.04;
      }
    },
  };
}

// 批量实例化(供 main.js 调用):返回理片笼实例数组(各含 root/update)
export function createHarpRacks(scene, defs) {
  return defs.map((d) => createHarpRack(scene, d));
}
