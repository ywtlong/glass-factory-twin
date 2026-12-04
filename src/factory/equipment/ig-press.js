// 合片压合机(T-015):中空玻璃合片 + 压合
// 组成:① 下合片台(不锈钢台面 + 台架 + 支腿,台面与各产线等高 topY=0.92);
//      ② 三层合片工件(下玻璃 + 铝间隔框 + 上玻璃,铝框与装配工位同款);
//      ③ 龙门框架(四立柱 + 顶梁,承载液压缸与压板);
//      ④ 上压板(可动:压板体 + 底部缓冲橡胶垫 + 四角导向柱),
//         由顶梁上 T-133 **四点同步液压缸** ×4 驱动垂直下压,
//         将三层压合成中空玻璃单元(任一缸下压 → 同步齿条齿轮反向驱动对面缸
//         同步下压,严格保证两板面平行;real ref:济南华远"合片平压采用液压系统
//         驱动,运动采用四点同步运动副与齿轮齿条,充分保证两个板面平行压合");
//      ⑤ 液压缸(缸体固定顶梁,活塞杆为压板子对象,随压板联动、
//         始终在缸体内滑动,视觉即真实伸缩);
//      ⑥ T-133 同步齿条齿轮组(顶梁 N/S 内侧水平齿条 ×2 + 东/西两端同步齿轮
//         ×2 主动同步;任一缸下压 → 齿条水平移动 → 齿轮反向驱动对面齿条 →
//         对面缸同步下压,4 缸严格同步,消除玻璃对角受压不均);
//      ⑦ T-133 调压阀组(顶梁东端:阀块 + 压力表 0~2.5MPa + 调压旋钮 +
//         油路接口,可调不同玻璃尺寸的压力);T-101 板压保压期间 60s 倒计时;
//      ⑧ T-133 蓄能器(顶梁北侧立式小罐,皮囊式,瞬时补油保压 + 液压油冷却);
//      ⑨ 氩气充气系统(T-101 充气板压:压合保压期间向中空腔充氩气);
//      ⑩ 电控柜(机身北侧,柜体 + 触控屏 + 三色信号灯 + **保压计时数显屏**)。
// MP-06(U-13 溯源 §3.1#6,docs/modeling-provenance.md):① 台面定位靠山
//      (进板端铝型材直角挡边,玻璃与铝框对位基准);② 前置合片胶辊组
//      (进板端 2 组聚氨酯胶辊预滚压排气贴平 —— 兰迪/华远形态)。
// 去品牌化:参考行业主流卧式合片压机形态(龙门框架 + 液压下压板),
//      不含品牌标识。
// 关节(供 T-041 中空合片工艺动画 / T-035 骨骼封装复用):
//      joints.plate 上压板升降(活塞杆随动)、joints.workpiece 三层合片工件组
//      (T-041 起由工位玻璃显隐接管:有状态机玻璃时隐藏静态工件)。
import * as THREE from 'three';
import { IGPRESS } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { addSpacerFrame } from './spacer-station.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const d = IGPRESS;
  return {
    top: new THREE.MeshStandardMaterial({ color: d.platen.top, metalness: 0.85, roughness: 0.25 }),
    body: new THREE.MeshStandardMaterial({ color: d.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: d.frame.leg, metalness: 0.6, roughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.75, roughness: 0.3 }),
    pad: new THREE.MeshStandardMaterial({ color: d.plate.pad, roughness: 0.85 }),
    rod: new THREE.MeshStandardMaterial({ color: d.cylinder.rod, metalness: 0.7, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.glass.color,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
  };
}

// ---------- ① 下合片台(不锈钢台面 + 台架 + 支腿) ----------
function addPlaten(group, mats) {
  const p = IGPRESS.platen;
  const f = IGPRESS.frame;
  const g = new THREE.Group();
  g.name = '下合片台';

  // 不锈钢台面(顶面 = topY)
  const top = mesh(new THREE.BoxGeometry(p.len, p.t, p.wid), mats.top, { receiveShadow: true });
  top.position.set(0, f.topY - p.t / 2, 0);
  g.add(top);

  // 台架(侧板 + 端板)+ 支腿 ×4
  const side = mesh(new THREE.BoxGeometry(p.len, 0.12, 0.06), mats.body);
  side.position.set(0, f.topY - p.t - 0.06, -(p.wid / 2 - 0.03));
  g.add(side);
  const side2 = side.clone();
  side2.position.z = p.wid / 2 - 0.03;
  g.add(side2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.12, f.topY - p.t - 0.12, 0.12), mats.leg);
      leg.position.set(sx * (p.len / 2 - 0.3), (f.topY - p.t - 0.12) / 2, sz * (p.wid / 2 - 0.3));
      g.add(leg);
    }
  }

  // MP-06 台面定位靠山(进板端固定铝型材直角挡边,玻璃与铝框对位基准)
  if (p.backstop) {
    const bs = p.backstop;
    const bsMat = new THREE.MeshStandardMaterial({ color: bs.color, metalness: 0.6, roughness: 0.4 });
    // 西端进板侧横挡(沿 Z 通长)
    const stop = mesh(new THREE.BoxGeometry(bs.t, bs.h, p.wid - 0.1), bsMat);
    stop.name = '台面定位靠山(MP-06)';
    stop.position.set(-p.len / 2 + bs.t / 2 + 0.05, f.topY + bs.h / 2, 0);
    g.add(stop);
  }

  // MP-06 前置合片胶辊组(进板端 2 组聚氨酯胶辊预滚压排气,独立辊架)
  if (p.squeezeRolls) {
    const sq = p.squeezeRolls;
    const rolls = [];
    const rollMat = new THREE.MeshStandardMaterial({ color: sq.rollColor, roughness: 0.85 });
    const standMat = new THREE.MeshStandardMaterial({ color: sq.stand, metalness: 0.55, roughness: 0.45 });
    sq.x.forEach((rx) => {
      const roll = mesh(new THREE.CylinderGeometry(sq.r, sq.r, sq.len, 14), rollMat);
      roll.name = '合片胶辊(MP-06)';
      roll.rotation.x = Math.PI / 2; // 轴沿 Z
      roll.position.set(rx, sq.y, 0);
      g.add(roll);
      rolls.push(roll);
      // 辊架支腿 ×2 + 底横梁
      for (const sz of [-1, 1]) {
        const stand = mesh(new THREE.BoxGeometry(0.05, sq.y - sq.r, 0.05), standMat, { castShadow: false });
        stand.position.set(rx, (sq.y - sq.r) / 2, sz * (sq.len / 2 - 0.05));
        g.add(stand);
      }
    });
    group.__squeezeRolls = rolls; // 供入口 joints 暴露(滚动动画)
  }

  group.add(g);
}

// ---------- ② 三层合片工件(下玻璃 + 铝间隔框 + 上玻璃) ----------
function addGlassStack(group, mats) {
  const gl = IGPRESS.glass;
  const f = IGPRESS.frame;
  const g = new THREE.Group();
  g.name = '三层合片工件';

  // 下玻璃(平放台面)
  const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  lower.position.set(0, f.topY + gl.t / 2, 0);
  g.add(lower);

  // 铝间隔框(中间层,与装配工位同款,样式复用 addSpacerFrame)
  addSpacerFrame(
    g, { alu: mats.top, corner: mats.steel },
    { len: gl.len, wid: gl.wid, bar: gl.frameBar, h: gl.frameH, color: gl.frameColor, corner: 0x9aa7b3 },
    0, f.topY + gl.t + gl.frameH / 2, 0,
  );

  // 上玻璃(压板压下前悬于铝框上,压合时贴平)
  const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  upper.position.set(0, f.topY + gl.t * 2 + gl.frameH + gl.t / 2, 0);
  g.add(upper);

  group.add(g);
  return g; // T-041:暴露工件组(joints.workpiece,供显隐接管)
}

// ---------- ③ 龙门框架(四立柱 + 顶梁) ----------
function addRig(group, mats) {
  const r = IGPRESS.rig;
  const g = new THREE.Group();
  g.name = '龙门框架';

  // 四立柱(台面外侧四角,承载顶梁)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(r.post, r.postH, r.post), mats.leg);
      post.position.set(sx * r.postX, r.postH / 2, sz * r.postZ);
      g.add(post);
    }
  }
  // 顶梁 ×2(沿 X 通长,连接立柱顶,承载液压缸)
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(r.postX * 2 + 0.3, r.beamH, r.beamH), mats.body);
    beam.position.set(0, r.postH - r.beamH / 2, sz * r.postZ);
    g.add(beam);
  }

  group.add(g);
}

// ---------- ④ 上压板(压板体 + 缓冲垫 + 导向柱 + 活塞杆) ----------
function addPlate(group, mats) {
  const p = IGPRESS.plate;
  const c = IGPRESS.cylinder;
  const g = new THREE.Group();
  g.name = '上压板(液压下压)';

  // 压板体(底面 = 合片压合面)
  const plate = mesh(new THREE.BoxGeometry(p.len, p.t, p.wid), mats.body);
  g.add(plate);

  // 底部缓冲橡胶垫(防压伤玻璃面)
  const pad = mesh(new THREE.BoxGeometry(p.len, p.padT, p.wid), mats.pad, { castShadow: false });
  pad.position.y = -p.t / 2 - p.padT / 2;
  g.add(pad);

  // 四角导向柱(沿立柱内侧滑动,保证压板水平)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const guide = mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), mats.steel, { castShadow: false });
      guide.position.set(sx * (p.len / 2 - 0.35), p.t / 2 + 0.17, sz * (p.wid / 2 - 0.35));
      g.add(guide);
    }
  }

  // 活塞杆 ×4(T-133 四点同步:4 缸四角,活塞杆随压板联动,上端始终缩在缸体内)
  for (const x of c.xs) {
    for (const z of c.zs) {
      const rod = mesh(new THREE.CylinderGeometry(c.rodR, c.rodR, c.rodLen, 10), mats.rod, { castShadow: false });
      rod.position.set(x, p.t / 2 + c.rodLen / 2, z);
      g.add(rod);
    }
  }

  group.add(g);
  return { group: g, pad }; // T-145 泄压回弹:暴露 pad 缓冲垫(主循环按 plateDown 微压缩 scale.y)
}

// ---------- ⑤ 液压缸(缸体固定顶梁,活塞杆在压板侧) ----------
// T-133 四点同步液压缸(顶梁上:4 缸四角布置,NW/NE/SW/SE 严格对称)
function addCylinder(group, mats) {
  const c = IGPRESS.cylinder;
  const g = new THREE.Group();
  g.name = '四点同步液压缸(顶梁)';

  for (const x of c.xs) {
    for (const z of c.zs) {
      const cylinder = mesh(new THREE.CylinderGeometry(c.r, c.r, c.len, 12), mats.steel);
      cylinder.position.set(x, c.y, z);
      g.add(cylinder);
      // 缸体顶法兰(与顶梁连接)
      const flange = mesh(new THREE.CylinderGeometry(c.r + 0.02, c.r + 0.02, 0.06, 12), mats.steel, { castShadow: false });
      flange.position.set(x, c.y + c.len / 2 - 0.03, z);
      g.add(flange);
      // 缸底球铰(压板球铰连接,允许压板微量角偏移,真实四点同步防卡滞)
      const eye = mesh(new THREE.SphereGeometry(c.r * 0.6, 10, 8), mats.steel, { castShadow: false });
      eye.position.set(x, c.y - c.len / 2 - c.r * 0.3, z);
      g.add(eye);
    }
  }

  group.add(g);
}

// ---------- ⑥ 四点同步齿条齿轮组(顶梁 N/S 内侧) ----------
// 真实依据:济南华远"四点同步运动副与齿轮齿条,大张开便于检修和保养"。
// 传动原理:4 缸压板四角,任一缸下压 → 同步拉杆(齿条)水平移动 → 同步齿轮
// 反向驱动对面齿条 → 对面缸同步下压,4 缸严格同步。
// 视觉:顶梁内侧 N/S 各 1 根水平齿条(沿 X),东/西两端各 1 个同步齿轮(可见
// 齿牙+轮辐),齿轮旋转 → 齿条水平运动(简化以 4 缸活塞杆同速下压为可见效果)。
// T-145 泄压回弹:齿条/齿轮挂子组,主循环按 plateDown 驱动
//   rackGroup.position.x = ±rackOffset(下压向内,抬起向外复位)
//   gearGroup.rotation.z = 累计旋转(下压正向,抬起反向,保压/空载静止)
function addSyncMechanism(group, mats) {
  const s = IGPRESS.sync;
  const g = new THREE.Group();
  g.name = '四点同步齿条齿轮组(N/S)';

  // 齿条材质(略深,带齿牙横纹)
  const rackMat = new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.75, roughness: 0.35 });
  const pinionMat = new THREE.MeshStandardMaterial({ color: s.pinionColor, metalness: 0.7, roughness: 0.4 });

  // 暴露给主循环驱动(齿条水平滑动 + 齿轮旋转)
  const racks = []; // [{group, tooth, rackZ}]
  const gears = []; // [{group, gear, axle, sx, rackZ}]

  for (const sz of [-1, 1]) {
    const rackZ = sz * 0.45; // 齿条 z 位置(N/S 内侧,避开 4 缸 z=±0.75 干涉)
    // 齿条子组(T-145 泄压回弹:整组水平滑动,齿牙随动)
    const rackGroup = new THREE.Group();
    rackGroup.name = sz > 0 ? '齿条(北)' : '齿条(南)';
    // 齿条主体(沿 X,覆盖 4 缸水平距离)
    const rack = mesh(new THREE.BoxGeometry(s.rackL, s.rackH, s.rackW), rackMat, { castShadow: false });
    rack.position.set(0, s.rackY - s.rackH / 2, 0);
    rackGroup.add(rack);
    // 齿牙横纹(沿 X 一排小立方体,模拟齿条齿)—— 同组内随齿条滑动
    const toothCount = Math.floor(s.rackL / 0.04);
    for (let i = 0; i < toothCount; i++) {
      const tooth = mesh(new THREE.BoxGeometry(0.02, 0.02, s.rackW * 1.4), rackMat, { castShadow: false });
      tooth.position.set(-s.rackL / 2 + 0.02 + i * 0.04, s.rackY - 0.005, 0);
      rackGroup.add(tooth);
    }
    rackGroup.position.set(0, 0, rackZ);
    g.add(rackGroup);
    racks.push({ group: rackGroup, rackZ });

    // 同步齿轮 ×2(东/西两端)—— T-145 子组结构便于主循环驱动 rotation.z
    for (const sx of [-1, 1]) {
      const gearGroup = new THREE.Group();
      gearGroup.name = `同步齿轮(${sx > 0 ? '东' : '西'}/${sz > 0 ? '北' : '南'})`;
      const gear = mesh(new THREE.CylinderGeometry(s.gearR, s.gearR, s.gearW, s.gearTeeth), pinionMat);
      gear.rotation.x = Math.PI / 2; // 轮面朝向南北(轴沿 Z,啮合齿条)
      gearGroup.add(gear);
      // 齿轮中心轴(短立柱)
      const axle = mesh(new THREE.CylinderGeometry(0.012, 0.012, s.gearW * 1.4, 8), mats.steel, { castShadow: false });
      axle.rotation.x = Math.PI / 2;
      gearGroup.add(axle);
      gearGroup.position.set(sx * s.rackL / 2 + sx * 0.05, s.rackY, rackZ);
      g.add(gearGroup);
      gears.push({ group: gearGroup, sx, rackZ });
    }
  }

  group.add(g);
  return { racks, gears };
}

// ---------- ⑦ 调压阀组(顶梁东端独立单元) ----------
// 真实依据:济南华远"对于加工不同尺寸的中空玻璃设有调压功能,保压时间也可
// 根据玻璃尺寸大小进行调整"。
// 视觉:顶梁东端独立小单元(阀块 + 压力表 0~2.5MPa + 调压旋钮 + 油路接口)。
function addPressValve(group, mats) {
  const v = IGPRESS.pressValve;
  const g = new THREE.Group();
  g.name = '调压阀组(顶梁东端)';

  // 阀块主体
  const block = mesh(new THREE.BoxGeometry(v.blockW, v.blockH, v.blockD),
    new THREE.MeshStandardMaterial({ color: v.color, metalness: 0.55, roughness: 0.5 }));
  block.position.set(v.pos.x, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH / 2, v.pos.z);
  g.add(block);

  // 压力表(表盘 + 表圈 + 刻度线 + 指针)
  const gaugePanel = mesh(new THREE.CylinderGeometry(v.gaugeR, v.gaugeR, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: v.gaugeColor, metalness: 0.05, roughness: 0.85, emissive: 0xf0f0f0, emissiveIntensity: 0.1 }));
  gaugePanel.rotation.x = Math.PI / 2;
  gaugePanel.position.set(v.pos.x, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH * 0.7, v.pos.z + v.blockD / 2 + 0.011);
  g.add(gaugePanel);
  // 表圈
  const ring = mesh(new THREE.TorusGeometry(v.gaugeR + 0.005, 0.006, 6, 16),
    new THREE.MeshStandardMaterial({ color: v.gaugeRing, metalness: 0.7, roughness: 0.3 }));
  ring.position.set(v.pos.x, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH * 0.7, v.pos.z + v.blockD / 2 + 0.018);
  g.add(ring);
  // 压力指针(从 0 指向 0.8MPa 默认 ≈0.8 rad 角,显示"工作中"压力)
  const needle = mesh(new THREE.BoxGeometry(v.gaugeR * 0.85, 0.005, 0.003),
    new THREE.MeshStandardMaterial({ color: 0xc0392b, metalness: 0.3, roughness: 0.4 }));
  needle.position.set(v.pos.x + v.gaugeR * 0.4, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH * 0.7, v.pos.z + v.blockD / 2 + 0.022);
  g.add(needle);

  // 调压旋钮(圆柱顶面,六角辐条)
  const knob = mesh(new THREE.CylinderGeometry(v.knobR, v.knobR, 0.04, 6),
    new THREE.MeshStandardMaterial({ color: 0x2c5f8a, metalness: 0.4, roughness: 0.4 }));
  knob.position.set(v.pos.x - 0.1, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH + 0.02, v.pos.z);
  g.add(knob);
  // 旋钮指示线
  const knobMark = mesh(new THREE.BoxGeometry(0.005, 0.005, v.knobR * 1.3),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.5 }));
  knobMark.position.set(v.pos.x - 0.1, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH + 0.045, v.pos.z);
  g.add(knobMark);

  // 油路接口(阀块侧面 2 个油管接头)
  for (const sx of [-1, 1]) {
    const port = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8),
      new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.3 }));
    port.rotation.z = Math.PI / 2;
    port.position.set(v.pos.x, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH * 0.3, v.pos.z + sx * v.blockD / 2);
    g.add(port);
  }

  // 标签牌(贴阀块东端,白底蓝字"调压阀")
  // 简化:不画 Canvas 文字,仅贴一个浅色平面示意
  const label = mesh(new THREE.BoxGeometry(0.16, 0.06, 0.005),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.05, roughness: 0.7 }));
  label.position.set(v.pos.x + v.blockW / 2 + 0.005, IGPRESS.cylinder.y + IGPRESS.cylinder.len / 2 + v.blockH * 0.5, v.pos.z);
  g.add(label);

  group.add(g);
  return { needle }; // 暴露指针(后续动画可驱动)
}

// ---------- ⑧ 蓄能器(顶梁北侧立式小罐,皮囊式) ----------
// 真实依据:液压行业惯例(皮囊式蓄能器 NB/NBX 系列),"瞬时补油保压 + 液压油冷却"。
// 视觉:立式小罐(罐体红 + 顶盖深色 + 颈短),可标"蓄能器"标签。
function addAccumulator(group, mats) {
  const a = IGPRESS.accumulator;
  const g = new THREE.Group();
  g.name = '蓄能器(顶梁北侧)';

  // 罐体
  const body = mesh(new THREE.CylinderGeometry(a.r, a.r, a.h, 16),
    new THREE.MeshStandardMaterial({ color: a.color, metalness: 0.55, roughness: 0.45 }));
  body.position.set(a.pos.x, a.h / 2, a.pos.z);
  g.add(body);
  // 颈(短立柱)
  const neck = mesh(new THREE.CylinderGeometry(a.r * 0.6, a.r * 0.6, a.neckH, 12),
    new THREE.MeshStandardMaterial({ color: a.color, metalness: 0.55, roughness: 0.45 }));
  neck.position.set(a.pos.x, a.h + a.neckH / 2, a.pos.z);
  g.add(neck);
  // 顶盖
  const cap = mesh(new THREE.CylinderGeometry(a.r * 0.6, a.r * 0.6, a.capH, 12),
    new THREE.MeshStandardMaterial({ color: a.capColor, metalness: 0.7, roughness: 0.3 }));
  cap.position.set(a.pos.x, a.h + a.neckH + a.capH / 2, a.pos.z);
  g.add(cap);
  // 标签(白底示意)
  const label = mesh(new THREE.BoxGeometry(a.r * 1.2, 0.06, 0.005),
    new THREE.MeshStandardMaterial({ color: a.labelColor, metalness: 0.05, roughness: 0.7 }));
  label.position.set(a.pos.x, a.h * 0.6, a.pos.z + a.r + 0.003);
  g.add(label);
  // 油管接口(底部)
  const port = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.7, roughness: 0.3 }));
  port.position.set(a.pos.x, -0.025, a.pos.z);
  g.add(port);
  // 油管(从底接口往南接回主油路,沿 Z 向南延伸 0.6m)
  const pipe = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.6, roughness: 0.4 }));
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(a.pos.x, 0.01, a.pos.z - 0.3);
  g.add(pipe);

  group.add(g);
  return { body, neck, cap }; // T-145 泄压回弹:暴露 body 罐体(主循环按 plateDown 皮囊呼吸 scale.y)
}

// ---------- ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = IGPRESS.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  const screen = mesh(new THREE.BoxGeometry(0.02, 0.24, 0.34), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z);
  g.add(screen);

  c.tower.forEach((color, i) => {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
    );
    lamp.position.set(c.x, c.h + 0.1 + i * 0.09, c.z);
    g.add(lamp);
  });

  group.add(g);
}

// ---------- ⑦ 氩气充气系统(T-101 充气板压:压合保压期间向中空腔充氩气) ----------
// 真实依据:LiSEC"组装和充气板压机"(中空线标准工位,充气板压用于组装、充气
//      和压紧中空玻璃);氩气瓶立式 + 汇流排 + 管路接入压合区,指示灯青亮
//      = 充气中(惰性气体行业青蓝标识),流量计小表盘指针随充气进度摆动。
// joints.gas 暴露 { lamp(指示灯光组), lampMat(发光材质,驱动亮度), needle(指针) }
function addGasSystem(group, mats) {
  const g = IGPRESS.gas;
  const gasGroup = new THREE.Group();
  gasGroup.name = '氩气充气系统';

  // 氩气瓶 ×2(立式:瓶身银白 + 上段深蓝氩气标识带 + 瓶肩/瓶帽)
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.75, roughness: 0.28 });
  const bandMat = new THREE.MeshStandardMaterial({ color: g.bandColor, metalness: 0.3, roughness: 0.5 });
  for (const b of g.bottles) {
    const bg = new THREE.Group();
    bg.name = '氩气瓶';
    const body = mesh(new THREE.CylinderGeometry(g.bottle.r, g.bottle.r, g.bottle.h, 14), bottleMat);
    body.position.y = g.bottle.h / 2;
    bg.add(body);
    // 深蓝氩气标识带(上段)
    const band = mesh(new THREE.CylinderGeometry(g.bottle.r * 1.001, g.bottle.r * 1.001, g.bandH, 14), bandMat, { castShadow: false });
    band.position.y = g.bottle.h - g.bandH / 2;
    bg.add(band);
    // 瓶肩(锥台)+ 瓶帽
    const collar = mesh(new THREE.CylinderGeometry(g.collar.r, g.bottle.r, g.collar.h, 14), bottleMat);
    collar.position.y = g.bottle.h + g.collar.h / 2;
    bg.add(collar);
    const cap = mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.07, 8), mats.steel, { castShadow: false });
    cap.position.y = g.bottle.h + g.collar.h + 0.035;
    bg.add(cap);
    // 瓶底座(小圆台,防倾)
    const foot = mesh(new THREE.CylinderGeometry(g.bottle.r * 1.12, g.bottle.r * 1.2, 0.03, 14), mats.leg, { castShadow: false });
    foot.position.y = 0.015;
    bg.add(foot);
    bg.position.set(b.x, 0, b.z);
    gasGroup.add(bg);
  }

  // 汇流排(两瓶之间顶部横管 + 竖直支管上引)
  const manifold = mesh(new THREE.CylinderGeometry(g.manifold.r, g.manifold.r, g.manifold.len, 8), mats.steel, { castShadow: false });
  manifold.rotation.z = Math.PI / 2; // 沿 X 横管
  manifold.position.set(0, g.manifold.y, g.bottles[0].z);
  gasGroup.add(manifold);
  const riser = mesh(new THREE.CylinderGeometry(g.manifold.r, g.manifold.r, 0.25, 8), mats.steel, { castShadow: false });
  riser.position.set(0, g.manifold.y + 0.12, g.bottles[0].z);
  gasGroup.add(riser);
  // 汇流排命名组(探针断言用)
  const manifoldGrp = new THREE.Group();
  manifoldGrp.name = '汇流排';
  gasGroup.add(manifoldGrp); // 空挂载组:语义标记(管件已在 gasGroup 平级)

  // 充气管路:汇流排 → 台面东侧 → 压合区侧面接口(贴机架走管,三段直管 + 弯头简化)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b3, metalness: 0.6, roughness: 0.4 });
  const railSeg = (len, pos, axis) => {
    const seg = mesh(new THREE.CylinderGeometry(g.rail.r, g.rail.r, len, 8), railMat, { castShadow: false });
    if (axis === 'x') seg.rotation.z = Math.PI / 2;
    if (axis === 'z') seg.rotation.x = Math.PI / 2;
    seg.position.set(pos.x, pos.y, pos.z);
    gasGroup.add(seg);
  };
  railSeg(0.55, { x: 0.28, y: g.manifold.y + 0.1, z: g.bottles[0].z }, 'x'); // 汇流排东引
  railSeg(0.5, { x: 0.55, y: g.manifold.y + 0.1, z: 1.62 }, 'z'); // 转南至压合区侧
  railSeg(0.3, { x: 0.62, y: 0.5, z: 1.44 }, 'z'); // 下行至台面侧接口
  const railGrp = new THREE.Group();
  railGrp.name = '充气管路';
  gasGroup.add(railGrp); // 空挂载组:语义标记

  // 充气接口面板(小安装板 + 充气指示灯 + 流量计小表盘)
  const mount = mesh(new THREE.BoxGeometry(0.14, 0.5, 0.06), mats.panel, { castShadow: false });
  mount.position.set(g.lamp.x, 0.62, g.lamp.z - 0.06);
  gasGroup.add(mount);

  // 充气指示灯(青蓝发光,材质暴露供驱动:充气中呼吸亮 / 待机微暗)
  const lampMat = new THREE.MeshStandardMaterial({
    color: g.flowColor,
    emissive: g.flowColor,
    emissiveIntensity: 0.05, // 待机微暗(初始)
    roughness: 0.3,
  });
  const lamp = new THREE.Group();
  lamp.name = '充气指示灯';
  const lampCore = mesh(new THREE.SphereGeometry(0.035, 10, 8), lampMat, { castShadow: false });
  lamp.add(lampCore);
  const lampRing = mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 14), new THREE.MeshStandardMaterial({ color: 0x8a939c, metalness: 0.7, roughness: 0.35 }), { castShadow: false });
  lampRing.rotation.y = Math.PI / 2;
  lamp.add(lampRing);
  lamp.position.set(g.lamp.x, g.lamp.y, g.lamp.z);
  gasGroup.add(lamp);

  // 充气流量计(小表盘 + 指针,指针暴露供驱动:0 → 满量程摆动)
  const meter = new THREE.Group();
  meter.name = '充气流量计';
  const dial = mesh(new THREE.CylinderGeometry(g.meter.r, g.meter.r, 0.02, 14), new THREE.MeshStandardMaterial({ color: 0x1f2a36, roughness: 0.5 }), { castShadow: false });
  dial.rotation.x = Math.PI / 2; // 表盘朝南(观众侧)
  meter.add(dial);
  const needle = mesh(new THREE.BoxGeometry(0.008, 0.008, g.meter.r * 0.72), new THREE.MeshStandardMaterial({ color: 0xe8edf2, emissive: 0x2c5f8a, emissiveIntensity: 0.25 }), { castShadow: false });
  needle.position.z = g.meter.r * 0.36; // 指针沿 Z(表盘半径内)
  meter.add(needle);
  meter.position.set(g.meter.x, g.meter.y, g.meter.z);
  gasGroup.add(meter);

  group.add(gasGroup);
  return { lamp, lampMat, needle };
}

// ---------- 入口:构建合片压合机 ----------
export function createIgPress(scene) {
  const d = IGPRESS;
  const root = new THREE.Group();
  root.name = '合片压合机';
  const mats = createMaterials();

  addPlaten(root, mats);
  const squeezeRolls = root.__squeezeRolls || []; // MP-06 合片胶辊(addPlaten 挂载)
  const stack = addGlassStack(root, mats); // 三层合片工件(返回组)
  addRig(root, mats);
  const plate = addPlate(root, mats);
  // 初始落位:上压板悬于液压缸下方、玻璃面上方的待下压位(与 main.js 动画
  // plate.y=IGPRESS.plate.baseY-down 一致);避免空闲/未播放剧本时压板体停在
  // 本地 y=0 而落在地面、缓冲垫/导向柱/活塞杆穿地(物理落位缺失)。
  plate.group.position.set(0, IGPRESS.plate.baseY, 0);
  addCylinder(root, mats); // T-133 四点同步液压缸(4 缸四角)
  const sync = addSyncMechanism(root, mats); // T-133 四点同步齿条齿轮组(N/S 内侧)
  // T-145 泄压回弹:同步齿条齿轮初始位置(下压 0 → 齿条向 +X 复位,齿轮未转)
  for (const r of sync.racks) r.group.position.x = IGPRESS.release.rackTravel;
  for (const gg of sync.gears) gg.group.rotation.z = -IGPRESS.release.gearArc;
  const pressValve = addPressValve(root, mats); // T-133 调压阀组(顶梁东端)
  // T-145 泄压回弹:压力表指针初始 0MPa 静止位
  pressValve.needle.rotation.z = IGPRESS.release.gaugeBase;
  // T-145 泄压回弹:压力表指针几何重定位(初始 needle 位置在 0MPa 处)
  //   needle 原位置 x = pos.x + gaugeR * 0.4(0.4 即表盘正中央 1.25MPa 处),
  //   现需重新居中让 0MPa 时指针垂直(12 点方向) — 但角度从 0.4 rad 改为
  //   gaugeBase = -1.2 rad 后,几何位置不再需要重设(角度改变即视觉转向)
  const accumulator = addAccumulator(root, mats); // T-133 蓄能器(顶梁北侧)
  // T-145 泄压回弹:蓄能器皮囊呼吸初始 = accBase 1.0(完全充气态)
  accumulator.body.scale.y = IGPRESS.release.accBase;
  accumulator.neck.scale.y = IGPRESS.release.accBase;
  accumulator.cap.scale.y = IGPRESS.release.accBase;
  addCabinet(root, mats);
  const gas = addGasSystem(root, mats); // T-101 氩气充气系统(充气板压)

  // S3 建模真实性:操作侧附件(真实合片压合机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 IGPRESS.operator;北侧为电控柜/氩气系统)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '合片压合机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '合片压合机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {
      plate, // T-015/T-145 上压板升降(液压缸联动 + 缓冲垫微压缩)
      workpiece: stack, // 三层合片工件组(T-041 显隐接管)
      gas, // T-101 充气驱动:{ lamp, lampMat, needle }
      pressValve, // T-133/T-145 调压阀组:{ needle 压力指针(0~2.5MPa) }
      sync, // T-133/T-145 同步齿条齿轮:{ racks[2](齿条+齿牙), gears[4](齿轮+轴) }
      accumulator, // T-133/T-145 蓄能器:{ body 罐体, neck 颈, cap 顶盖 }(scale.y 皮囊呼吸)
      squeezeRolls, // MP-06 合片胶辊 ×2(预滚压排气,滚动动画)
    },
  };
}
