// 三级沉淀池 + 循环水泵房(Water Plant,T-109 · 真实性提升 P3-1)
// 定位:厂房西北角湿法作业旁(x≈-50, z=-20),承接磨边/清洗机废水,经三级串联
//  沉淀(阶梯水位:一级粗沉→二级细沉→三级清水)后由循环泵房回送磨边/清洗机,
//  构成闭式水循环(环评湿法水循环强制要求)。依据 reality-dev-plan.md §P3-1。
// 设计:
//  ① 三级沉淀池:3 个开口混凝土水池沿 x 串联(隔墙 + 溢流堰阶梯水位),
//     各级水体半透明蓝、水面阶梯下降(一级浊→三级清,澄清下降);
//  ② 循环泵房:端部小屋(墙 + 平顶 + 检修门)+ 水泵(泵体圆柱 + 电机盒 + 旋转叶轮);
//  ③ 回水管路:细圆柱沿地指向磨边/清洗线方向(演示级 stub,闭式循环可视化);
//  ④ update(dt):泵叶轮旋转(确定性、无 NaN)。
//  ⑤ 第 10 轮(2026-12-17 拟真度审计)补齐沉淀池运行/检修真实件:
//    - 混凝加药装置(PAC 加药桶 + 搅拌电机 + 计量泵 + 加药管/加药口 → 一级池):
//      玻璃磨边/清洗废水含玻璃粉,三级沉淀前须投加混凝剂(工程通例);
//    - 池顶检修格栅走道 ×2(跨溢流堰,槽钢边框 + 横条 InstancedMesh)+ 走道护栏
//      (立柱 + 双层横杆,检修安全防护);
//    - 三级清水池液位标尺 + 刻度(观察水位/出水水质)。
// 真实性(【真实度 A】):环评湿法水循环强制要求;设备铭牌注明"三级沉淀循环水(示意)"。
import * as THREE from 'three';

// 单座水处理设施:cfg = { id, name, pos:{x,z,ry}, basinW, basinL, basinH, gap,
//                        waterColors, concreteColor, pumpColor, pipeColor, impellerSpin }
export function createWaterPlant(scene, cfg) {
  const root = new THREE.Group();
  root.name = cfg.id || 'water-plant';
  root.position.set(cfg.pos?.x ?? 0, 0, cfg.pos?.z ?? 0);
  root.rotation.y = cfg.pos?.ry ?? 0;

  const basinW = cfg.basinW ?? 4;     // 单池宽(沿 x)
  const basinL = cfg.basinL ?? 3;     // 单池进深(沿 z)
  const basinH = cfg.basinH ?? 1.4;   // 池深
  const gap = cfg.gap ?? 0.5;         // 池间隔墙厚 + 间隙
  const n = 3;                        // 三级(行业通行三级串联)
  const span = n * basinW + (n - 1) * gap; // 串联总宽
  const x0 = -span / 2 + basinW / 2;  // 第一池中心 x
  const t = 0.18;                     // 池壁厚

  const concrete = new THREE.MeshStandardMaterial({ color: cfg.concreteColor ?? 0x8a8f96, metalness: 0.05, roughness: 0.9 });
  const waterColors = cfg.waterColors ?? [0x6b7d5a, 0x4a86a8, 0x2f6f9f]; // 浊→清
  const waterMats = waterColors.map((c) => new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.6, metalness: 0.1, roughness: 0.2 }));
  const pipeMat = new THREE.MeshStandardMaterial({ color: cfg.pipeColor ?? 0x5a6470, metalness: 0.6, roughness: 0.4 });

  const impellers = [];

  // —— 三级沉淀池:开口混凝土箱(底 + 四壁 + 溢流堰隔墙 + 水体)——
  for (let i = 0; i < n; i++) {
    const cx = x0 + i * (basinW + gap);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(basinW, t, basinL), concrete);
    floor.position.set(cx, t / 2, 0);
    root.add(floor);
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(basinW, basinH, t), concrete);
    wallN.position.set(cx, basinH / 2, -basinL / 2);
    root.add(wallN);
    const wallS = wallN.clone(); wallS.position.z = basinL / 2; root.add(wallS);
    const wallW = new THREE.Mesh(new THREE.BoxGeometry(t, basinH, basinL), concrete);
    wallW.position.set(cx - basinW / 2, basinH / 2, 0);
    root.add(wallW);
    const wallE = wallW.clone(); wallE.position.x = cx + basinW / 2; root.add(wallE);
    // 溢流堰隔墙(池间,留顶溢流口):中央小隔墙(高度 0.7H,顶部可溢流)
    if (i < n - 1) {
      const weir = new THREE.Mesh(new THREE.BoxGeometry(gap, basinH * 0.7, basinL * 0.7), concrete);
      weir.position.set(cx + basinW / 2 + gap / 2, basinH * 0.35, 0);
      root.add(weir);
    }
    // 水体:半透明蓝,阶梯水位(一级高→三级低,表现澄清后水位下降)
    const level = basinH * (0.9 - i * 0.16);
    const water = new THREE.Mesh(new THREE.BoxGeometry(basinW - 2 * t, level, basinL - 2 * t), waterMats[i % waterMats.length]);
    water.position.set(cx, t + level / 2, 0);
    root.add(water);
  }

  // —— 循环泵房:端部小屋 + 水泵 + 回水管路 ——
  const houseX = span / 2 + 2.6;
  const houseW = 3.2, houseD = 3.2, houseH = 2.4;
  const houseMat = new THREE.MeshStandardMaterial({ color: cfg.pumpColor ?? 0x9aa0a8, metalness: 0.1, roughness: 0.8 });
  const house = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, houseD), houseMat);
  house.position.set(houseX, houseH / 2, 0);
  root.add(house);
  // 平顶(略大,出檐)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.3, 0.16, houseD + 0.3), concrete);
  roof.position.set(houseX, houseH + 0.08, 0);
  root.add(roof);
  // 检修门(前脸 +z 面,深色)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.06), new THREE.MeshStandardMaterial({ color: 0x40484f, metalness: 0.2, roughness: 0.7 }));
  door.position.set(houseX, 0.85, houseD / 2 + 0.02);
  root.add(door);

  // 水泵:泵体(立式圆柱)+ 电机盒 + 旋转叶轮(顶部),置于泵房外侧泵基
  const pumpX = houseX - houseW / 2 - 1.4;
  const pumpBase = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 1.2), concrete);
  pumpBase.position.set(pumpX, 0.09, 0);
  root.add(pumpBase);
  const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 18), new THREE.MeshStandardMaterial({ color: 0x3f6f8f, metalness: 0.5, roughness: 0.4 }));
  pumpBody.position.set(pumpX, 0.18 + 0.45, 0);
  root.add(pumpBody);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.4, roughness: 0.5 }));
  motor.position.set(pumpX, 0.18 + 0.9 + 0.3, 0);
  root.add(motor);
  // 旋转叶轮(顶部可见的泵轴法兰盘,绕 Y 转)
  const impeller = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xc8a03c, metalness: 0.6, roughness: 0.3 }));
  impeller.position.set(pumpX, 0.18 + 0.9 + 0.64, 0);
  root.add(impeller);
  impellers.push(impeller);

  // —— 回水管路(演示级 stub):三级清水池 → 泵 → 沿地指向磨边/清洗线(+x 方向)——
  const pipeR = 0.12;
  // 吸水短管(三级池东壁 → 泵)
  const suction = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 1.6, 10), pipeMat);
  suction.rotation.z = Math.PI / 2; // 沿 x
  suction.position.set(span / 2 + 0.8, 0.12, 0);
  root.add(suction);
  // 出水主管(泵 → +x 一段 → 转向 +z 一段,指向磨边/清洗线方向)
  const out1 = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 6, 10), pipeMat);
  out1.rotation.z = Math.PI / 2; // 沿 x
  out1.position.set(pumpX + 4.0, 0.12, 0);
  root.add(out1);
  const elbowX = pumpX + 4.0 + 3;
  const out2 = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, 6, 10), pipeMat);
  out2.rotation.x = Math.PI / 2; // 沿 z
  out2.position.set(elbowX, 0.12, 3);
  root.add(out2);

  // —— ⑤ 第 10 轮:混凝加药装置(池组北侧:加药桶 + 搅拌电机 + 计量泵 + 加药管) ——
  const doseX = x0 - 0.7;
  const doseZ = -basinL / 2 - 0.85;
  const peMat = new THREE.MeshStandardMaterial({ color: 0x2f6fb0, metalness: 0.15, roughness: 0.55 }); // PE 药桶(蓝)
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.5, roughness: 0.5 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.95, 16), peMat);
  tank.name = '加药桶';
  tank.position.set(doseX, 0.475, doseZ);
  root.add(tank);
  const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.07, 16), peMat);
  tankLid.name = '加药桶盖';
  tankLid.position.set(doseX, 0.985, doseZ);
  root.add(tankLid);
  const mixer = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 10), darkSteel);
  mixer.name = '搅拌电机';
  mixer.position.set(doseX, 1.14, doseZ);
  root.add(mixer);
  // 计量泵(隔膜计量泵:泵座 + 泵头)放在加药桶东侧
  const pumpX2 = doseX + 0.9;
  const dosingBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.42), concrete);
  dosingBase.position.set(pumpX2, 0.04, doseZ);
  root.add(dosingBase);
  const dosingPump = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.3), new THREE.MeshStandardMaterial({ color: 0x3f6f8f, metalness: 0.45, roughness: 0.45 }));
  dosingPump.name = '计量泵';
  dosingPump.position.set(pumpX2, 0.22, doseZ);
  root.add(dosingPump);
  // 加药管:计量泵出口 → 立管 → 跨池壁横管 → 加药口(伸入一级池)
  const doseR = 0.028;
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(doseR, doseR, 1.2, 8), pipeMat);
  riser.name = '加药管立管';
  riser.position.set(doseX, 0.95, doseZ);
  root.add(riser);
  const wallZ = -basinL / 2; // 一级池北壁中心
  const runZ0 = doseZ;
  const runZ1 = wallZ + t / 2; // 跨过池壁到内沿
  const run = new THREE.Mesh(new THREE.CylinderGeometry(doseR, doseR, runZ1 - runZ0 + 0.22, 8), pipeMat);
  run.name = '加药管横管';
  run.rotation.x = Math.PI / 2;
  run.position.set(doseX, 1.52, (runZ0 + runZ1 + 0.22) / 2);
  root.add(run);
  const doseTip = new THREE.Mesh(new THREE.CylinderGeometry(doseR, doseR, 0.18, 8), pipeMat);
  doseTip.name = '加药口';
  doseTip.position.set(doseX, 1.43, runZ1 + 0.16);
  root.add(doseTip);

  // —— ⑥ 第 10 轮:池顶检修格栅走道 ×2(跨溢流堰)+ 走道护栏 ——
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6b7681, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < n - 1; i++) {
    const leftWallX = x0 + i * (basinW + gap) + basinW / 2;
    const rightWallX = x0 + (i + 1) * (basinW + gap) - basinW / 2;
    const wcx = (leftWallX + rightWallX) / 2;
    const walkW = rightWallX - leftWallX + 0.3;
    const walkL = basinL + 0.2;
    const gWalk = new THREE.Group();
    gWalk.name = '池顶格栅走道';
    for (const sx of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, walkL), steelMat);
      edge.name = '格栅走道边框';
      edge.position.set(wcx + sx * (walkW / 2 - 0.03), basinH + 0.03, 0);
      gWalk.add(edge);
    }
    const barPitch = 0.12;
    const barCount = Math.floor((walkL - 0.12) / barPitch) + 1;
    const barGeo = new THREE.BoxGeometry(walkW - 0.12, 0.03, 0.045);
    const bars = new THREE.InstancedMesh(barGeo, steelMat, barCount);
    bars.name = '格栅横条(InstancedMesh)';
    const bm = new THREE.Matrix4();
    for (let b = 0; b < barCount; b++) {
      const bz = -(walkL - 0.12) / 2 + b * barPitch;
      bm.makeTranslation(wcx, basinH + 0.06, bz);
      bars.setMatrixAt(b, bm);
    }
    bars.instanceMatrix.needsUpdate = true;
    gWalk.add(bars);
    // 走道护栏(两侧:立柱 ×2/侧 + 双层横杆)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, 0.04), steelMat);
        post.name = '走道护栏立柱';
        post.position.set(wcx + sx * (walkW / 2 - 0.03), basinH + 0.06 + 0.475, sz * (walkL / 2 - 0.06));
        gWalk.add(post);
      }
      for (const ry of [0.5, 0.95]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, walkL), steelMat);
        rail.name = '走道护栏横杆';
        rail.position.set(wcx + sx * (walkW / 2 - 0.03), basinH + 0.06 + ry, 0);
        gWalk.add(rail);
      }
    }
    root.add(gWalk);
  }

  // —— ⑦ 第 10 轮:三级清水池液位标尺(南壁外立面:标尺板 + 刻度) ——
  const lastCx = x0 + (n - 1) * (basinW + gap);
  const gaugeX = lastCx + basinW * 0.25;
  const gaugeZ = basinL / 2 + t / 2 + 0.01; // 南壁外立面(壁心 basinL/2 + 半壁厚 + 1cm)
  const gaugeMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.1, roughness: 0.6 });
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.02), gaugeMat);
  gauge.name = '液位标尺';
  gauge.position.set(gaugeX, t + 0.55, gaugeZ);
  root.add(gauge);
  for (let k = 0; k < 5; k++) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 2 === 0 ? 0.14 : 0.08, 0.02, 0.012), darkSteel);
    tick.name = '液位标尺刻度';
    tick.position.set(gaugeX, t + 0.15 + k * 0.2, gaugeZ + 0.016);
    root.add(tick);
  }

  scene.add(root);

  const spin = cfg.impellerSpin ?? 3;
  return {
    root,
    update(dt) {
      for (const im of impellers) im.rotation.y += dt * spin; // 泵叶轮旋转(确定性)
    },
  };
}

// 批量实例化(供 main.js 调用):返回水处理设施实例数组(各含 root/update)
export function createWaterPlants(scene, defs) {
  return defs.map((d) => createWaterPlant(scene, d));
}
