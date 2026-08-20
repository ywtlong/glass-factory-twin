// 压缩空气站(Air Station,T-111 · 真实性提升 P3-2)
// 定位:设备密集区西侧墙旁(x≈-49, z=10),为切割/磨边/中空/夹胶等气动设备与
//  风栅急冷提供集中压缩空气(真实玻璃深加工厂必备公辅,权威度【真实度 B】)。
//  依据 reality-dev-plan.md §P3-2。
// 设计:
//  ① 空压机房:小屋(墙+平顶+检修门),内置螺杆压缩机(箱体+电机);
//  ② 储气罐:2 座立式圆柱储罐(承压罐体+封头+支腿+安全阀 stub),沿 x 并列;
//  ③ 供气管路:储气罐 → 机房 的干管(细圆柱)+ 罐间联通管;
//  ④ 冷却风扇:机房顶部散热风扇(叶片绕轴旋转,update 驱动);
//  ⑤ 冷冻式干燥机(冷干机,T-174 补齐):储气罐之后标准后处理设备,去除压缩
//     空气中的气态水分(真实空压站四大组成"空压机+储气罐+干燥机+过滤器"之
//     一);立式柜体 + 正面操作面板 + 顶部冷凝风机(随 update 旋转)+ 进/出气口;
//  ⑥ 过滤器组(T-174 补齐):三级过滤(初级 + 精密),沿 x 排列的立式滤筒 ×
//     3(承压罐体+封头+支脚),与冷干机构成完整后处理链;
//  ⑦ 后处理供气管路(T-174 补齐):储气罐 → 冷干机 → 过滤器 → 出厂 的连接管,
//     显式呈现"罐→干燥→过滤→用气"的真实气路流向。
//  ⑧ update(dt):机房冷却风扇 + 冷干机冷凝风机 旋转(确定性、无 NaN)。
// 演示级:铭牌注明"压缩空气站(示意)"。
// 真实依据:空压站由空压机/储气罐/干燥机/过滤器四部分组成(螺杆空压机厂商
//   资料与百度文库《压缩空气系统设备组成》;储气罐后须接干燥机与三级过滤器)。
import * as THREE from 'three';

// 单座空压站:cfg = { id, name, pos:{x,z,ry}, roomW, roomD, roomH,
//                     tankH, tankR, tankColor, roomColor, pipeColor, fanSpin }
export function createAirStation(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'air-station';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const roomW = cfg.roomW ?? 4.0;
  const roomD = cfg.roomD ?? 3.0;
  const roomH = cfg.roomH ?? 2.6;
  const tankH = cfg.tankH ?? 2.2;
  const tankR = cfg.tankR ?? 0.5;
  const roomColor = cfg.roomColor ?? 0x9aa0a8;
  const tankColor = cfg.tankColor ?? 0x3f6f8f;
  const pipeColor = cfg.pipeColor ?? 0x5a6470;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.05, roughness: 0.9 });
  const roomMat = new THREE.MeshStandardMaterial({ color: roomColor, metalness: 0.1, roughness: 0.8 });
  const tankMat = new THREE.MeshStandardMaterial({ color: tankColor, metalness: 0.55, roughness: 0.35 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: pipeColor, metalness: 0.6, roughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x40484f, metalness: 0.2, roughness: 0.7 });

  // —— 空压机房 ——
  const room = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, roomD), roomMat);
  room.position.set(0, roomH / 2, 0);
  root.add(room);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, 0.16, roomD + 0.3), concreteMat);
  roof.position.set(0, roomH + 0.08, 0);
  root.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.06), darkMat);
  door.position.set(0, 0.85, roomD / 2 + 0.02);
  root.add(door);

  // 内置压缩机(机房前脸外置可见的电机箱 + 主机箱)
  const compBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.0), new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.4, roughness: 0.5 }));
  compBody.position.set(0, 0.5, roomD / 2 + 0.6);
  root.add(compBody);
  const compMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 14), tankMat);
  compMotor.rotation.z = Math.PI / 2;
  compMotor.position.set(0, 0.5, roomD / 2 + 1.2);
  root.add(compMotor);

  // —— 2 座立式储气罐(沿 x 并列)——
  const fans = [];
  const tankXs = [-1.6, 1.6];
  for (const tx of tankXs) {
    // 支腿基座
    const base = new THREE.Mesh(new THREE.BoxGeometry(tankR * 2.4, 0.2, tankR * 2.4), concreteMat);
    base.position.set(tx, 0.1, roomD / 2 + 2.0);
    root.add(base);
    // 罐体(立式圆柱)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankH, 20), tankMat);
    body.position.set(tx, 0.2 + tankH / 2, roomD / 2 + 2.0);
    root.add(body);
    // 上下封头(半球)
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(tankR, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tankMat);
    capTop.position.set(tx, 0.2 + tankH, roomD / 2 + 2.0);
    root.add(capTop);
    // 立式储气罐下封头:罐体由支腿基座(顶面 y=0.2)承托,底部为平底/下封头贴合基座,
    // 不再额外加半球(原 capBot 半球中心 y=0.2 致下半埋入地面,违反物理落地)。
    // 支腿(4 根斜撑,简化为 4 根细柱)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), darkMat);
      leg.position.set(tx + sx * tankR * 0.6, 0.1, roomD / 2 + 2.0 + sz * tankR * 0.6);
      root.add(leg);
    }
    // 安全阀 stub(罐顶小立管)
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), pipeMat);
    valve.position.set(tx, 0.2 + tankH + tankR * 0.5 + 0.15, roomD / 2 + 2.0);
    root.add(valve);
  }

  // —— 供气管路:储气罐 → 机房 干管(沿 +z 回机房)+ 罐间联通管(沿 x)——
  const pipeR = 0.1;
  const midZ = roomD / 2 + 2.0;
  // 罐间联通管
  const link = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 3.2, 10), pipeMat);
  link.rotation.z = Math.PI / 2;
  link.position.set(0, 0.2 + tankH * 0.5, midZ);
  root.add(link);
  // 回机房干管(两罐中点到机房前)
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, midZ - roomD / 2 - 0.4, 10), pipeMat);
  feed.rotation.x = Math.PI / 2;
  feed.position.set(0, 0.2 + tankH * 0.5, (midZ + roomD / 2) / 2);
  root.add(feed);

  // —— ⑤ 冷冻式干燥机(冷干机):储气罐之后标准后处理,去除压缩空气中的水分 ——
  const dryerCfg = cfg.dryer || {};
  const dryW = dryerCfg.w ?? 1.4;   // 柜宽(沿 X)
  const dryD = dryerCfg.d ?? 1.0;   // 柜深(沿 Z)
  const dryH = dryerCfg.h ?? 1.6;   // 柜高(沿 Y)
  const dryColor = dryerCfg.color ?? 0x4a6b86; // 冷干机常见浅蓝灰外壳
  const dryZ = midZ + 1.0;          // 储气罐(局部 z=midZ)之北
  const dryInZ = dryZ - dryD / 2;   // 进气口(南面,来自储气罐)
  const dryOutZ = dryZ + dryD / 2;  // 出气口(北面,去过滤器)
  const dryMidY = dryH * 0.5;       // 进/出气口中高
  const dryMat = new THREE.MeshStandardMaterial({ color: dryColor, metalness: 0.35, roughness: 0.5 });
  const dryer = new THREE.Mesh(new THREE.BoxGeometry(dryW, dryH, dryD), dryMat);
  dryer.position.set(0, dryH / 2, dryZ);
  root.add(dryer);
  // 正面操作面板(浅色,弱化设备黑块感)
  const dryPanel = new THREE.Mesh(
    new THREE.BoxGeometry(dryW * 0.66, dryH * 0.46, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xcdd6df, metalness: 0.2, roughness: 0.6 })
  );
  dryPanel.position.set(0, dryH * 0.55, dryZ + dryD / 2 + 0.02);
  root.add(dryPanel);
  // 顶部冷凝风机(格栅座 + 旋转风扇,随 update 旋转)
  const dryFanY = dryH + 0.06;
  const dryFanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10), darkMat);
  dryFanHub.position.set(0, dryFanY, dryZ);
  root.add(dryFanHub);
  const dryFan = new THREE.Group();
  const dryBladeMat = new THREE.MeshStandardMaterial({ color: 0xb0b6bd, metalness: 0.3, roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.1), dryBladeMat);
    b.position.set(0.17, 0, 0);
    const p = new THREE.Group();
    p.rotation.y = (i * Math.PI) / 2;
    p.add(b);
    dryFan.add(p);
  }
  dryFan.position.set(0, dryFanY, dryZ);
  root.add(dryFan);
  fans.push(dryFan);
  // 进/出气口短管(沿 ±Z 凸出)
  const dryIn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), pipeMat);
  dryIn.rotation.x = Math.PI / 2;
  dryIn.position.set(0, dryMidY, dryInZ - 0.1);
  root.add(dryIn);
  const dryOut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), pipeMat);
  dryOut.rotation.x = Math.PI / 2;
  dryOut.position.set(0, dryMidY, dryOutZ + 0.1);
  root.add(dryOut);

  // —— ⑥ 过滤器组(三级过滤,沿 X 排列的立式滤筒 ×3)——
  const filCfg = cfg.filters || {};
  const filCount = filCfg.count ?? 3;
  const filR = filCfg.r ?? 0.16;
  const filH = filCfg.h ?? 0.8;
  const filPitch = filCfg.spacing ?? 0.5;
  const filZ = dryOutZ + 0.9;       // 冷干机之北
  const filColor = filCfg.color ?? 0x6b7682; // 滤筒外壳钢灰
  const filMat = new THREE.MeshStandardMaterial({ color: filColor, metalness: 0.5, roughness: 0.4 });
  const filStartX = -((filCount - 1) * filPitch) / 2;
  const filXs = [];
  for (let i = 0; i < filCount; i++) {
    const fx = filStartX + i * filPitch;
    filXs.push(fx);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(filR, filR, filH, 16), filMat);
    can.position.set(fx, filH / 2, filZ);
    root.add(can);
    const capT = new THREE.Mesh(new THREE.SphereGeometry(filR, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), filMat);
    capT.position.set(fx, filH, filZ);
    root.add(capT);
    const fbase = new THREE.Mesh(new THREE.BoxGeometry(filR * 2.2, 0.1, filR * 2.2), concreteMat);
    fbase.position.set(fx, 0.05, filZ);
    root.add(fbase);
  }

  // —— ⑦ 后处理供气管路:储气罐 → 冷干机 → 过滤器 → 出厂 ——
  const linkY = 0.2 + tankH * 0.5;  // 罐间联通管中高(既有)
  // 储气罐 → 冷干机进气口(水平 + 南端竖直落管)
  const dInPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, dryInZ - midZ, 10), pipeMat);
  dInPipe.rotation.x = Math.PI / 2;
  dInPipe.position.set(0, dryMidY, (dryInZ + midZ) / 2);
  root.add(dInPipe);
  const dInDrop = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, linkY - dryMidY, 10), pipeMat);
  dInDrop.position.set(0, (linkY + dryMidY) / 2, midZ);
  root.add(dInDrop);
  // 冷干机出气口 → 过滤器(水平 + 竖直落管)
  const fPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, filZ - dryOutZ, 10), pipeMat);
  fPipe.rotation.x = Math.PI / 2;
  fPipe.position.set(0, dryMidY, (filZ + dryOutZ) / 2);
  root.add(fPipe);
  const fDrop = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, dryMidY - filH * 0.5, 10), pipeMat);
  fDrop.position.set(0, (dryMidY + filH * 0.5) / 2, filZ);
  root.add(fDrop);
  // 滤筒之间串接短管(沿 X)+ 末级出厂管(向北)
  for (let i = 0; i < filCount - 1; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, filPitch, 10), pipeMat);
    seg.rotation.z = Math.PI / 2;
    seg.position.set((filXs[i] + filXs[i + 1]) / 2, filH * 0.5, filZ);
    root.add(seg);
  }
  const outPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.7, 10), pipeMat);
  outPipe.rotation.x = Math.PI / 2;
  outPipe.position.set(filXs[filCount - 1], filH * 0.5, filZ + 0.55);
  root.add(outPipe);

  // —— 冷却风扇(机房顶部,叶片绕 Y 旋转)——
  const fanY = roomH + 0.18;
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), darkMat);
  fanHub.position.set(0, fanY, 0);
  root.add(fanHub);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xb0b6bd, metalness: 0.3, roughness: 0.6 });
  const fan = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.18), bladeMat);
    blade.position.set(0.35, 0, 0);
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * Math.PI) / 2;
    pivot.add(blade);
    fan.add(pivot);
  }
  fan.position.set(0, fanY, 0);
  root.add(fan);
  fans.push(fan);

  scene.add(root);

  const spin = cfg.fanSpin ?? 4;
  return {
    root,
    update(dt) {
      for (const f of fans) f.rotation.y += dt * spin; // 冷却风扇旋转(确定性)
    },
  };
}

// 批量实例化(供 main.js 调用):返回空压站实例数组(各含 root/update)
export function createAirStations(scene, defs) {
  return defs.map((d) => createAirStation(scene, d));
}
