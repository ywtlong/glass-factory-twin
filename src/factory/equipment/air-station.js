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
//  ⑨ 第 11 轮(2026-12-17 拟真度审计):补齐真实空压站运行/安全/计量件并全部命名 ——
//     - 空压机房:混凝土勒脚、两侧进风百叶(InstancedMesh)、检修门把手、空压站铭牌;
//     - 螺杆空压机:控制器面板 + 运行/故障指示灯、散热百叶(InstancedMesh)、
//       进气过滤器(筒体+顶盖)、排气立管 + 排气支管接回机房供气干管;
//     - 储气罐 ×2:安全阀(阀体+阀帽+排放管,替换旧 stub)、压力表(表壳+表盘+接管)、
//       铭牌、排污管 + 排污阀 + 手柄;
//     - 冷干机:电子排水器、面板压力表 ×2、散热百叶(InstancedMesh);
//     - 过滤器组:逐筒排水阀 ×3、中间滤筒压差表(表壳+表盘);
//     - 后处理出气管:截止阀(阀体+阀杆+手轮)。
// 演示级:铭牌注明"压缩空气站(示意)"。
// 真实依据:空压站由空压机/储气罐/干燥机/过滤器四部分组成(螺杆空压机厂商
//   资料与百度文库《压缩空气系统设备组成》;储气罐后须接干燥机与三级过滤器)。
//   储气罐须设安全阀与压力表(TSG 21 固定式压力容器安全技术监察规程通例),
//   罐底设排污阀;空压机须设进气过滤器与排气至储气罐。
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
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.35 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xcdd6df, metalness: 0.25, roughness: 0.55 });
  const gaugeFaceMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.05, roughness: 0.5 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.45, roughness: 0.5 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x35c26a, metalness: 0.2, roughness: 0.4, emissive: 0x0b3a1c });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd0483f, metalness: 0.2, roughness: 0.4, emissive: 0x3a0f0c });

  // —— 空压机房 ——
  const room = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, roomD), roomMat);
  room.name = '空压机房';
  room.position.set(0, roomH / 2, 0);
  root.add(room);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.3, 0.16, roomD + 0.3), concreteMat);
  roof.name = '空压机房屋面';
  roof.position.set(0, roomH + 0.08, 0);
  root.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.06), darkMat);
  door.name = '空压机房检修门';
  door.position.set(0, 0.85, roomD / 2 + 0.02);
  root.add(door);
  // 第 11 轮:混凝土勒脚 + 门把手 + 两侧进风百叶(InstancedMesh)+ 空压站铭牌
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.08, 0.24, roomD + 0.08), concreteMat);
  plinth.name = '空压机房勒脚';
  plinth.position.set(0, 0.12, 0);
  root.add(plinth);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), steelMat);
  doorHandle.name = '检修门把手';
  doorHandle.position.set(0.32, 0.95, roomD / 2 + 0.07);
  root.add(doorHandle);
  {
    const slatGeo = new THREE.BoxGeometry(0.025, 0.045, 1.5);
    const louvers = new THREE.InstancedMesh(slatGeo, pipeMat, 10);
    louvers.name = '机房进风百叶(InstancedMesh)';
    const dummy = new THREE.Object3D();
    let li = 0;
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        dummy.position.set(sx * (roomW / 2 + 0.02), 0.95 + k * 0.09, 0);
        dummy.rotation.set(0, 0, sx * 0.5);
        dummy.updateMatrix();
        louvers.setMatrixAt(li++, dummy.matrix);
      }
    }
    louvers.instanceMatrix.needsUpdate = true;
    root.add(louvers);
  }
  const stationPlate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.02), plateMat);
  stationPlate.name = '空压站铭牌';
  stationPlate.position.set(-1.2, 1.55, roomD / 2 + 0.01);
  root.add(stationPlate);

  // 内置压缩机(机房前脸外置可见的电机箱 + 主机箱)
  const compZ = roomD / 2 + 0.6;
  const compFrontZ = compZ + 0.5;
  const compBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.0), housingMat);
  compBody.name = '螺杆空压机箱体';
  compBody.position.set(0, 0.5, compZ);
  root.add(compBody);
  const compMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 14), tankMat);
  compMotor.name = '空压机电机';
  compMotor.rotation.z = Math.PI / 2;
  compMotor.position.set(0, 0.5, roomD / 2 + 1.2);
  root.add(compMotor);
  // 第 11 轮:空压机控制器(面板 + 运行/故障指示灯)+ 散热百叶(IM)
  const compPanel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), plateMat);
  compPanel.name = '空压机控制器面板';
  compPanel.position.set(0.42, 0.70, compFrontZ + 0.02);
  root.add(compPanel);
  const runLamp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), greenMat);
  runLamp.name = '控制器运行指示灯';
  runLamp.position.set(0.30, 0.61, compFrontZ + 0.045);
  root.add(runLamp);
  const faultLamp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), redMat);
  faultLamp.name = '控制器故障指示灯';
  faultLamp.position.set(0.56, 0.61, compFrontZ + 0.045);
  root.add(faultLamp);
  {
    const slatGeo = new THREE.BoxGeometry(0.5, 0.03, 0.02);
    const cLouver = new THREE.InstancedMesh(slatGeo, darkMat, 6);
    cLouver.name = '空压机散热百叶(InstancedMesh)';
    const cm = new THREE.Matrix4();
    for (let k = 0; k < 6; k++) {
      cm.makeTranslation(-0.42, 0.28 + k * 0.08, compFrontZ + 0.015);
      cLouver.setMatrixAt(k, cm);
    }
    cLouver.instanceMatrix.needsUpdate = true;
    root.add(cLouver);
  }
  // 第 11 轮:进气过滤器(筒体 + 顶盖) + 排气立管/支管(接回机房供气干管)
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.30, 14), housingMat);
  intake.name = '空压机进气过滤器';
  intake.position.set(0.42, 1.15, compZ - 0.15);
  root.add(intake);
  const intakeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 14), steelMat);
  intakeCap.name = '进气过滤器顶盖';
  intakeCap.position.set(0.42, 1.325, compZ - 0.15);
  root.add(intakeCap);
  const exhaustRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10), pipeMat);
  exhaustRiser.name = '空压机排气立管';
  exhaustRiser.position.set(-0.42, 1.17, compZ);
  root.add(exhaustRiser);
  const exhaustBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 10), pipeMat);
  exhaustBranch.name = '空压机排气支管';
  exhaustBranch.rotation.z = Math.PI / 2;
  exhaustBranch.position.set(-0.21, 1.3, compZ);
  root.add(exhaustBranch);

  // —— 2 座立式储气罐(沿 x 并列)——
  const fans = [];
  const tankXs = [-1.6, 1.6];
  const midZ = roomD / 2 + 2.0;
  const tankTopY = 0.2 + tankH;
  const domeTopY = tankTopY + tankR;
  const tankFaceZ = midZ + tankR;
  for (const tx of tankXs) {
    // 支腿基座
    const base = new THREE.Mesh(new THREE.BoxGeometry(tankR * 2.4, 0.2, tankR * 2.4), concreteMat);
    base.name = '储气罐基座';
    base.position.set(tx, 0.1, midZ);
    root.add(base);
    // 罐体(立式圆柱)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankH, 20), tankMat);
    body.name = '储气罐';
    body.position.set(tx, 0.2 + tankH / 2, midZ);
    root.add(body);
    // 上下封头(半球)
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(tankR, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tankMat);
    capTop.name = '储气罐上封头';
    capTop.position.set(tx, tankTopY, midZ);
    root.add(capTop);
    // 立式储气罐下封头:罐体由支腿基座(顶面 y=0.2)承托,底部为平底/下封头贴合基座,
    // 不再额外加半球(原 capBot 半球中心 y=0.2 致下半埋入地面,违反物理落地)。
    // 支腿(4 根斜撑,简化为 4 根细柱)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.08), darkMat);
      leg.name = '储气罐支腿';
      leg.position.set(tx + sx * tankR * 0.6, 0.1, midZ + sz * tankR * 0.6);
      root.add(leg);
    }
    // 第 11 轮:安全阀(阀体 + 阀帽 + 排放管)替换旧 stub
    const svBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 12), pipeMat);
    svBody.name = '安全阀阀体';
    svBody.position.set(tx, domeTopY + 0.04, midZ);
    root.add(svBody);
    const svCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.08, 12), pipeMat);
    svCap.name = '安全阀阀帽';
    svCap.position.set(tx, domeTopY + 0.15, midZ);
    root.add(svCap);
    const svOut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8), pipeMat);
    svOut.name = '安全阀排放管';
    svOut.rotation.z = Math.PI / 2;
    svOut.position.set(tx + 0.16, domeTopY + 0.04, midZ);
    root.add(svOut);
    // 第 11 轮:压力表(接管 + 表壳 + 表盘,朝 +z 南面读数)
    const gy = 0.2 + tankH * 0.7;
    const pgStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), steelMat);
    pgStem.name = '压力表接管';
    pgStem.rotation.x = Math.PI / 2;
    pgStem.position.set(tx, gy, tankFaceZ + 0.03);
    root.add(pgStem);
    const pgCase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.045, 16), housingMat);
    pgCase.name = '储气罐压力表';
    pgCase.rotation.x = Math.PI / 2;
    pgCase.position.set(tx, gy, tankFaceZ + 0.06);
    root.add(pgCase);
    const pgFace = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.012, 16), gaugeFaceMat);
    pgFace.name = '储气罐压力表盘';
    pgFace.rotation.x = Math.PI / 2;
    pgFace.position.set(tx, gy, tankFaceZ + 0.086);
    root.add(pgFace);
    // 第 11 轮:铭牌(封头下方的罐体正面)
    const tankPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.014), plateMat);
    tankPlate.name = '储气罐铭牌';
    tankPlate.position.set(tx, 1.15, tankFaceZ + 0.006);
    root.add(tankPlate);
    // 第 11 轮:排污管 + 排污阀 + 手柄(罐底前侧)
    const drainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), pipeMat);
    drainPipe.name = '储气罐排污管';
    drainPipe.rotation.x = Math.PI / 2;
    drainPipe.position.set(tx, 0.34, tankFaceZ + 0.13);
    root.add(drainPipe);
    const drainValve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), darkMat);
    drainValve.name = '储气罐排污阀';
    drainValve.position.set(tx, 0.32, tankFaceZ + 0.26);
    root.add(drainValve);
    const drainHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), steelMat);
    drainHandle.name = '排污阀手柄';
    drainHandle.position.set(tx, 0.41, tankFaceZ + 0.26);
    root.add(drainHandle);
  }

  // —— 供气管路:储气罐 → 机房 干管(沿 +z 回机房)+ 罐间联通管(沿 x)——
  const pipeR = 0.1;
  // 罐间联通管
  const link = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 3.2, 10), pipeMat);
  link.name = '储气罐联通管';
  link.rotation.z = Math.PI / 2;
  link.position.set(0, 0.2 + tankH * 0.5, midZ);
  root.add(link);
  // 回机房干管(两罐中点到机房前)
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, midZ - roomD / 2 - 0.4, 10), pipeMat);
  feed.name = '回机房供气干管';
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
  dryer.name = '冷干机柜体';
  dryer.position.set(0, dryH / 2, dryZ);
  root.add(dryer);
  // 正面操作面板(浅色,弱化设备黑块感)
  const dryPanel = new THREE.Mesh(
    new THREE.BoxGeometry(dryW * 0.66, dryH * 0.46, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xcdd6df, metalness: 0.2, roughness: 0.6 })
  );
  dryPanel.name = '冷干机操作面板';
  dryPanel.position.set(0, dryH * 0.55, dryZ + dryD / 2 + 0.02);
  root.add(dryPanel);
  // 第 11 轮:冷干机电子排水器(柜底前侧) + 面板压力表 ×2 + 侧面散热百叶(IM)
  const dryDrain = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.14), darkMat);
  dryDrain.name = '冷干机电子排水器';
  dryDrain.position.set(-0.42, 0.22, dryOutZ + 0.07);
  root.add(dryDrain);
  for (const gx of [-0.28, 0.28]) {
    const dCase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 12), housingMat);
    dCase.name = '冷干机压力表';
    dCase.rotation.x = Math.PI / 2;
    dCase.position.set(gx, dryH * 0.66, dryOutZ + 0.04 + 0.015);
    root.add(dCase);
    const dFace = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 12), gaugeFaceMat);
    dFace.name = '冷干机压力表盘';
    dFace.rotation.x = Math.PI / 2;
    dFace.position.set(gx, dryH * 0.66, dryOutZ + 0.04 + 0.032);
    root.add(dFace);
  }
  {
    const slatGeo = new THREE.BoxGeometry(0.02, 0.045, 0.72);
    const dLouver = new THREE.InstancedMesh(slatGeo, pipeMat, 5);
    dLouver.name = '冷干机散热百叶(InstancedMesh)';
    const dm = new THREE.Matrix4();
    for (let k = 0; k < 5; k++) {
      dm.makeTranslation(-(dryW / 2 + 0.02), 0.5 + k * 0.08, dryZ);
      dLouver.setMatrixAt(k, dm);
    }
    dLouver.instanceMatrix.needsUpdate = true;
    root.add(dLouver);
  }
  // 顶部冷凝风机(格栅座 + 旋转风扇,随 update 旋转)
  const dryFanY = dryH + 0.06;
  const dryFanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10), darkMat);
  dryFanHub.name = '冷干机冷凝风机轮毂';
  dryFanHub.position.set(0, dryFanY, dryZ);
  root.add(dryFanHub);
  const dryFan = new THREE.Group();
  dryFan.name = '冷干机冷凝风机';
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
  dryIn.name = '冷干机进气管';
  dryIn.rotation.x = Math.PI / 2;
  dryIn.position.set(0, dryMidY, dryInZ - 0.1);
  root.add(dryIn);
  const dryOut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), pipeMat);
  dryOut.name = '冷干机出气管';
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
    can.name = '精密过滤器滤筒';
    can.position.set(fx, filH / 2, filZ);
    root.add(can);
    const capT = new THREE.Mesh(new THREE.SphereGeometry(filR, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), filMat);
    capT.name = '滤筒上封头';
    capT.position.set(fx, filH, filZ);
    root.add(capT);
    const fbase = new THREE.Mesh(new THREE.BoxGeometry(filR * 2.2, 0.1, filR * 2.2), concreteMat);
    fbase.name = '滤筒底座';
    fbase.position.set(fx, 0.05, filZ);
    root.add(fbase);
    // 第 11 轮:滤筒排水阀(每筒底部前侧)
    const fDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.10, 8), steelMat);
    fDrain.name = '过滤器排水阀';
    fDrain.rotation.x = Math.PI / 2;
    fDrain.position.set(fx, 0.16, filZ + filR + 0.03);
    root.add(fDrain);
  }
  // 第 11 轮:中间滤筒差压表(表壳 + 表盘)
  if (filCount >= 1) {
    const midFx = filXs[Math.floor(filCount / 2)];
    const diffCase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 12), housingMat);
    diffCase.name = '过滤器压差表';
    diffCase.rotation.x = Math.PI / 2;
    diffCase.position.set(midFx, filH * 0.78, filZ + filR + 0.015);
    root.add(diffCase);
    const diffFace = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.01, 12), gaugeFaceMat);
    diffFace.name = '过滤器压差表盘';
    diffFace.rotation.x = Math.PI / 2;
    diffFace.position.set(midFx, filH * 0.78, filZ + filR + 0.033);
    root.add(diffFace);
  }

  // —— ⑦ 后处理供气管路:储气罐 → 冷干机 → 过滤器 → 出厂 ——
  const linkY = 0.2 + tankH * 0.5;  // 罐间联通管中高(既有)
  // 储气罐 → 冷干机进气口(水平 + 南端竖直落管)
  const dInPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, dryInZ - midZ, 10), pipeMat);
  dInPipe.name = '储气罐至冷干机管';
  dInPipe.rotation.x = Math.PI / 2;
  dInPipe.position.set(0, dryMidY, (dryInZ + midZ) / 2);
  root.add(dInPipe);
  const dInDrop = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, linkY - dryMidY, 10), pipeMat);
  dInDrop.name = '干管下垂管';
  dInDrop.position.set(0, (linkY + dryMidY) / 2, midZ);
  root.add(dInDrop);
  // 冷干机出气口 → 过滤器(水平 + 竖直落管)
  const fPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, filZ - dryOutZ, 10), pipeMat);
  fPipe.name = '冷干机至过滤器管';
  fPipe.rotation.x = Math.PI / 2;
  fPipe.position.set(0, dryMidY, (filZ + dryOutZ) / 2);
  root.add(fPipe);
  const fDrop = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, dryMidY - filH * 0.5, 10), pipeMat);
  fDrop.name = '过滤器进气管';
  fDrop.position.set(0, (dryMidY + filH * 0.5) / 2, filZ);
  root.add(fDrop);
  // 滤筒之间串接短管(沿 X)+ 末级出厂管(向北)
  for (let i = 0; i < filCount - 1; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, filPitch, 10), pipeMat);
    seg.name = '滤筒串接管';
    seg.rotation.z = Math.PI / 2;
    seg.position.set((filXs[i] + filXs[i + 1]) / 2, filH * 0.5, filZ);
    root.add(seg);
  }
  const outPipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.7, 10), pipeMat);
  outPipe.name = '后处理出气管';
  outPipe.rotation.x = Math.PI / 2;
  outPipe.position.set(filXs[filCount - 1], filH * 0.5, filZ + 0.55);
  root.add(outPipe);
  // 第 11 轮:出气截止阀(阀体 + 阀杆 + 手轮)
  const valveX = filXs[filCount - 1];
  const valveZ = filZ + 0.72;
  const valveY = filH * 0.5;
  const shutBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 12), steelMat);
  shutBody.name = '供气截止阀阀体';
  shutBody.rotation.x = Math.PI / 2;
  shutBody.position.set(valveX, valveY, valveZ);
  root.add(shutBody);
  const shutStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), steelMat);
  shutStem.name = '供气截止阀阀杆';
  shutStem.position.set(valveX, valveY + 0.14 + 0.08, valveZ);
  root.add(shutStem);
  const shutWheel = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.016, 6, 14), redMat);
  shutWheel.name = '供气截止阀手轮';
  shutWheel.rotation.x = Math.PI / 2;
  shutWheel.position.set(valveX, valveY + 0.14 + 0.16, valveZ);
  root.add(shutWheel);

  // —— 冷却风扇(机房顶部,叶片绕 Y 旋转)——
  const fanY = roomH + 0.18;
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), darkMat);
  fanHub.name = '机房排风扇轮毂';
  fanHub.position.set(0, fanY, 0);
  root.add(fanHub);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xb0b6bd, metalness: 0.3, roughness: 0.6 });
  const fan = new THREE.Group();
  fan.name = '机房排风扇';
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
