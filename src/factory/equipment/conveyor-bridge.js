// 过桥输送辊道(T-107 · 真实性提升 P0 物流骨架):连接两条产线的物理辊道桥
// 定位:消除"设备展览式孤岛"——真实切磨/磨钢/钢化后连线工厂,产线之间必有
//      低架辊道过桥(钢平台 + 转动辊 + 安全护栏 + 支撑立柱 + 转角平台)把玻璃
//      从上一线末端物理输送至下一线首端,玻璃沿桥可见流动,不复瞬移占位。
// 设计:
//  ① 每座桥 = 折线 points[{x,z}...] 折点序列;沿折线逐段布置低架桥架/辊子/护栏;
//  ② 几何:两侧槽钢侧栏 + 底部横梁 + 支撑立柱(桥面→地面) + 转角连接平台 +
//      沿段均匀排列的转动辊(轴垂直段方向、水平) + 两侧安全黄护栏;
//  ③ 演示玻璃片:沿 path 折线匀速流动(纯视觉,不侵入状态机,演示级示意),
//      表现"在制品经桥转运",与产线 conveyor 视觉玻璃接力形成连贯物流;
//  ④ update(dt):所有辊子绕自身轴旋转(演示滚动) + 演示玻璃沿 path 前进循环。
// 真实性(【真实度 A】):R1 恒玻嘉昱"切割→磨边→清洗→钢化"连线、R3 赋腾"切割完
//      直接传送磨边"、R10 银锐磨钢连线汇流输送 —— 过桥是连线工厂必备物理形态。
import * as THREE from 'three';
import { glassMaterial } from '../materials.js';

const Y_AXIS = new THREE.Vector3(0, 1, 0); // 圆柱默认轴(局部 Y),setFromUnitVectors 对齐辊轴

// 单座过桥:cfg = { id, name, points:[{x,z}...], topY, width, rollerR,
//                  frameColor, rollerColor, guardColor, glassColor, glassCount, glassSpeed, rollerSpin }
export function createConveyorBridge(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'conveyor-bridge';

  const topY = cfg.topY ?? 0.92;       // 桥面承载高(与产线台面等高)
  const width = cfg.width ?? 1.6;      // 桥宽(沿垂直行进方向)
  const rollerR = cfg.rollerR ?? 0.06; // 辊半径
  const sideOff = width / 2 + 0.08;    // 侧栏/护栏外侧偏移

  const mat = {
    frame: new THREE.MeshStandardMaterial({ color: cfg.frameColor ?? 0x4a5560, metalness: 0.55, roughness: 0.5 }),
    roller: new THREE.MeshStandardMaterial({ color: cfg.rollerColor ?? 0x9aa6b2, metalness: 0.7, roughness: 0.4 }),
    guard: new THREE.MeshStandardMaterial({ color: cfg.guardColor ?? 0xc8a03c, metalness: 0.3, roughness: 0.6 }),
  };

  // 折线分段(累计弧长)
  const pts = cfg.points.map((p) => new THREE.Vector2(p.x, p.z));
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize(); // 段单位方向(dir.x=Δx, dir.y=Δz)
    segs.push({ a, b, len, dir, start: total, end: total + len });
    total += len;
  }

  // 弧长 s → 世界坐标 + 玻璃朝向角(长边沿行进方向)
  const pointAt = (s) => {
    s = Math.max(0, Math.min(total, s));
    for (const seg of segs) {
      if (s <= seg.end) {
        const t = (s - seg.start) / seg.len;
        return {
          x: seg.a.x + (seg.b.x - seg.a.x) * t,
          z: seg.a.y + (seg.b.y - seg.a.y) * t,
          ang: Math.atan2(-seg.dir.y, seg.dir.x), // 局部 +X → 行进方向(dir.x,dir.y=Δz)
        };
      }
    }
    const last = segs[segs.length - 1];
    return { x: last.b.x, z: last.b.y, ang: Math.atan2(-last.dir.y, last.dir.x) };
  };

  const rollers = []; // 收集辊子,update 旋转

  for (const seg of segs) {
    const len = seg.len;
    const dx = seg.dir.x, dz = seg.dir.y;
    const ry = Math.atan2(-dz, dx); // 让 box 长边(X)对齐段方向
    const midX = (seg.a.x + seg.b.x) / 2;
    const midZ = (seg.a.y + seg.b.y) / 2;

    // 两侧槽钢侧栏
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.12), mat.frame);
      rail.position.set(midX + (-dz) * sideOff * s, topY - 0.08, midZ + dx * sideOff * s);
      rail.rotation.y = ry;
      rail.castShadow = true;
      root.add(rail);
    }

    // 底部横梁 + 支撑立柱(每隔约 2m)
    const beams = Math.max(1, Math.round(len / 2));
    for (let bi = 0; bi <= beams; bi++) {
      const t = bi / beams;
      const cx = seg.a.x + (seg.b.x - seg.a.x) * t;
      const cz = seg.a.y + (seg.b.y - seg.a.y) * t;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.1, 0.14), mat.frame);
      beam.position.set(cx, topY - 0.34, cz);
      beam.rotation.y = ry;
      root.add(beam);
      // 支撑立柱(桥面→地面)
      const colH = topY - 0.34;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, colH, 0.12), mat.frame);
      col.position.set(cx, colH / 2, cz);
      col.castShadow = true;
      root.add(col);
    }

    // 转动辊(沿段均匀,轴垂直段方向、水平)
    const rollerCnt = Math.max(2, Math.round(len / 0.35));
    const step = len / rollerCnt;
    const axisVec = new THREE.Vector3(-dz, 0, dx).normalize(); // 垂直段方向(水平)
    for (let ri = 0; ri <= rollerCnt; ri++) {
      const t = ri / rollerCnt;
      const cx = seg.a.x + (seg.b.x - seg.a.x) * t;
      const cz = seg.a.y + (seg.b.y - seg.a.y) * t;
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(rollerR, rollerR, width, 10), mat.roller);
      roller.quaternion.setFromUnitVectors(Y_AXIS, axisVec); // 圆柱轴 Y → 水平垂直方向
      roller.position.set(cx, topY, cz);
      roller.castShadow = true;
      // T-195: 标记禁止自动合批。本桥约 85 根辊同几何/同材质/同父节点,会被
      //   autoInstanceGroup 合并成 1 个 InstancedMesh 并把原 Mesh 移出场景,
      //   导致 update() 里的 rotateOnAxis 作用在被摘除的对象上 —— 视觉上辊子
      //   完全静止(玻璃仍在滑行)。逐根自转优先于省 draw call。
      roller.userData.noInstance = true;
      root.add(roller);
      rollers.push(roller);
    }

    // 两侧安全黄护栏(略高于桥面)
    for (const s of [-1, 1]) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), mat.guard);
      guard.position.set(midX + (-dz) * (sideOff + 0.05) * s, topY + 0.28, midZ + dx * (sideOff + 0.05) * s);
      guard.rotation.y = ry;
      root.add(guard);
    }
  }

  // 转角连接平台(中间折点)
  for (let i = 1; i < pts.length - 1; i++) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.1, width + 0.4), mat.frame);
    plat.position.set(pts[i].x, topY - 0.36, pts[i].y);
    plat.rotation.y = Math.PI / 4;
    root.add(plat);
  }

  // 演示玻璃片(沿 path 流动,纯视觉示意,表现在制品经桥转运)
  const glasses = [];
  const gCount = cfg.glassCount ?? 1;
  for (let i = 0; i < gCount; i++) {
    const g = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.02, 1.1),
      glassMaterial({ color: cfg.glassColor ?? 0x9fc4dc, opacity: 0.5 })
    );
    g.position.y = topY + 0.02;
    root.add(g);
    glasses.push({ mesh: g, s: (total / Math.max(1, gCount)) * i, speed: cfg.glassSpeed ?? 0.35 });
  }

  scene.add(root);

  return {
    root,
    total,
    update(dt) {
      const spin = dt * (cfg.rollerSpin ?? 6); // 辊子角速度
      for (const r of rollers) r.rotateOnAxis(Y_AXIS, spin); // 绕自身轴(已对齐辊轴)滚动
      for (const gm of glasses) {
        gm.s += gm.speed * dt;
        if (gm.s > total) gm.s -= total; // 循环回起点
        const p = pointAt(gm.s);
        gm.mesh.position.x = p.x;
        gm.mesh.position.z = p.z;
        gm.mesh.rotation.y = p.ang;
      }
    },
  };
}

// 批量实例化(供 main.js 调用):返回桥实例数组(各含 root/update/total)
export function createBridges(scene, defs) {
  return defs.map((d) => createConveyorBridge(scene, d));
}
