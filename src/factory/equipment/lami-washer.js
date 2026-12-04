// 夹胶线清洗干燥机(T-100 巡检第 15 项):夹胶线首站 —— 卧式玻璃清洗(毛刷+喷淋+风刀)
// 组成:① 机身框架(两侧长侧板 + 端板 + 支腿,输送辊居中);
//      ② 输送辊道(橡胶辊 ×11,玻璃承载输送,顶面 = topY 与合片台等高);
//      ③ 毛刷辊段(上/下刷辊 ×3 对,刷毛擦玻璃两面,上刷驱动电机固定机架);
//      ④ 喷淋段(上/下喷淋管 + 喷嘴 + 供水回路:水箱/水泵);
//      ⑤ 风刀干燥段(上/下风刀条 ×4 + 半透明干燥罩 + 顶部风机);
//      ⑤b 挤水辊段(MP-10:上/下白色海绵辊对滚脱水 + 上辊两端压紧调节机构 ——
//         轴承座 + 压缩弹簧 + 螺纹丝杠 + 锁紧螺母 + 手轮,溯源 §3.2#10);
//      ⑥ 上罩维护铰链(罩壳 = 顶板 + 北侧板 + 西端封板,南侧敞开便于参观观察
//         刷辊;罩含上刷辊/上喷淋总成,经机身东段上部横轴(沿 Z)铰链掀落,
//         西端维护抬升 ≈ 0.45m 量级 —— 复刻华耀"上半部可以举起 450 毫米");
//      ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯);
//      ⑧ 机内清洗玻璃(演示工件,沿 X 往复穿过毛刷/喷淋/风刀三段)。
// 去品牌化:参考行业主流夹胶线卧式清洗机(中玻网"玻璃清洗干燥机"首站 +
//       CHAOYANG"3 对毛刷辊和 2 对风刀" + 华耀"5-6 米/分清洗干燥"),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):joints.brushes[6] 刷辊自转(相邻反向,
//      上 3 根随上罩掀落)、joints.rollers[11] 输送辊滚动、joints.glass 玻璃沿 X
//      往复(清洗动线)、joints.hood 上罩(绕铰链维护掀落)。
import * as THREE from 'three';
import { LAMWASH } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const w = LAMWASH;
  return {
    body: new THREE.MeshStandardMaterial({ color: w.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: w.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: w.conveyor.roller, roughness: 0.85 }),
    shaft: new THREE.MeshStandardMaterial({ color: w.brush.core, metalness: 0.75, roughness: 0.3 }),
    bristle: new THREE.MeshStandardMaterial({ color: w.brush.bristle, roughness: 0.9 }),
    motor: new THREE.MeshStandardMaterial({ color: w.brush.motor, metalness: 0.4, roughness: 0.5 }),
    pipe: new THREE.MeshStandardMaterial({ color: w.rinse.pipe, metalness: 0.5, roughness: 0.45 }),
    nozzle: new THREE.MeshStandardMaterial({ color: w.rinse.nozzle, metalness: 0.75, roughness: 0.3 }),
    air: new THREE.MeshStandardMaterial({ color: w.air.color, metalness: 0.7, roughness: 0.35 }),
    hood: new THREE.MeshStandardMaterial({ color: w.air.hood, transparent: true, opacity: 0.4, metalness: 0.4, roughness: 0.5 }),
    fan: new THREE.MeshStandardMaterial({ color: w.air.fan, metalness: 0.55, roughness: 0.5 }),
    tank: new THREE.MeshStandardMaterial({ color: w.tank.color, metalness: 0.35, roughness: 0.5 }),
    squeeze: new THREE.MeshStandardMaterial({ color: w.squeeze.color, roughness: 0.95 }),
    heater: new THREE.MeshStandardMaterial({ color: w.air.heater, emissive: w.air.heater, emissiveIntensity: 0.35, roughness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: w.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: w.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: w.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    cover: new THREE.MeshStandardMaterial({ color: w.hood.color, metalness: 0.5, roughness: 0.45 }),
    coverFrame: new THREE.MeshStandardMaterial({ color: w.hood.frame, metalness: 0.6, roughness: 0.45 }),
    // MP-10:挤水辊压紧调节机构(不锈钢丝杠/弹簧 + 深钢灰手轮)
    adj: new THREE.MeshStandardMaterial({ color: w.squeeze.adj.color, metalness: 0.75, roughness: 0.35 }),
    adjWheel: new THREE.MeshStandardMaterial({ color: w.squeeze.adj.wheel, metalness: 0.6, roughness: 0.45 }),
  };
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿 + 横撑,与磨边线清洗机同构) ----------
function addFrame(group, mats) {
  const f = LAMWASH.frame;
  const g = new THREE.Group();
  g.name = '清洗机机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, sideH, f.wid), mats.body);
    end.position.set(s * (f.len / 2 - 0.04), sideTop, 0);
    g.add(end);
  }

  const legH = f.topY - sideH - 0.05;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, legH, 0.16), mats.leg);
    leg.position.set(sx * (f.len / 2 - 0.35), sideTop - sideH / 2 - legH / 2, sz * (f.wid / 2 - 0.3));
    g.add(leg);
  }
  for (const s of [-1, 1]) {
    const cross = mesh(new THREE.BoxGeometry(f.len - 0.6, 0.08, 0.08), mats.leg);
    cross.position.set(0, 0.14, s * (f.wid / 2 - 0.45));
    g.add(cross);
  }

  group.add(g);
}

// ---------- ② 输送辊道(InstancedMesh:N 根橡胶辊合 1 mesh,同步滚动) ----------
// 物理:玻璃沿 X 移动,圆柱轴沿 Z(滚动方向 = X);轮顶 = 玻璃承载面
// 性能:count 根合 1 InstancedMesh,主循环 im.rotation.y = t * speed
function addConveyor(group, mats) {
  const f = LAMWASH.frame;
  const c = LAMWASH.conveyor;
  const g = new THREE.Group();
  g.name = '输送辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: -f.len / 2 + c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 12,
  });
  g.add(im);
  group.add(g);
  return im;
}

// ---------- ③ 毛刷辊段(上/下刷辊 ×3 对) ----------
// 与磨边线清洗机同构:刷体圆柱轴沿 Z,自转绕圆柱轴(组内 Y);
// 下 3 根直接挂机身,上 3 根挂"上罩维护铰链"组(掀开时随罩抬起,
// 复刻华耀"上半部举起 450mm"维护语义)。返回 { top, bottom } 供 joints 收集。
function addBrushes(group, hoodGroup, mats) {
  const f = LAMWASH.frame;
  const b = LAMWASH.brush;
  const h = LAMWASH.hood;
  const g = new THREE.Group();
  g.name = '毛刷辊段';
  const tops = [];
  const bots = [];

  for (const x of b.xs) {
    for (const [s, yOff] of [[1, b.gapYTop], [-1, b.gapYBot]]) {
      const axis = new THREE.Group(); // 定位 + 轴方向(刷体圆柱轴沿 Z)
      axis.rotation.x = Math.PI / 2;
      const spin = new THREE.Group(); // 自转组:绕刷体轴(组内 Y)旋转
      const shaft = mesh(new THREE.CylinderGeometry(0.02, 0.02, b.len, 8), mats.shaft);
      const core = mesh(new THREE.CylinderGeometry(b.r * 0.42, b.r * 0.42, b.len, 10), mats.shaft);
      const bristle = mesh(new THREE.CylinderGeometry(b.r, b.r, b.len, 16), mats.bristle);
      spin.add(shaft, core, bristle);
      axis.add(spin);
      // 上刷:坐标相对上罩铰链原点(hingeX, hingeY, 0);下刷:相对机身
      if (s === 1) {
        axis.position.set(x - h.hingeX, f.topY + yOff - h.hingeY, 0);
        hoodGroup.add(axis);
        tops.push(spin);
      } else {
        axis.position.set(x, f.topY + yOff, 0);
        g.add(axis);
        bots.push(spin);
      }
    }
    // 上刷驱动电机(固定机身北侧外壁,刷轴高度,安全橙运动部件 ——
    // 真实结构电机在机架,刷辊总成随罩抬起)
    const motor = mesh(new THREE.BoxGeometry(0.16, 0.16, 0.26), mats.motor);
    motor.position.set(x, f.topY + b.gapYTop, -(f.wid / 2 + 0.15));
    g.add(motor);
  }

  group.add(g);
  return { tops, bots };
}

// ---------- ④ 喷淋段(上/下喷淋管 + 喷嘴 + 供水回路) ----------
function addRinse(group, mats) {
  const f = LAMWASH.frame;
  const r = LAMWASH.rinse;
  const t = LAMWASH.tank;
  const g = new THREE.Group();
  g.name = '喷淋段与供水回路';

  const yUp = f.topY + 0.38; // 上喷淋管高度(玻璃上方)
  const yDn = f.topY - 0.38; // 下喷淋管高度(玻璃下方)
  const span = 1.4; // 喷淋管长度(沿 X,居中于 x=0.15,避开毛刷/风刀段)

  for (const [s, y] of [[1, yUp], [-1, yDn]]) {
    const pipe = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, span, 8), mats.pipe);
    pipe.rotation.z = Math.PI / 2; // 轴沿 X
    pipe.position.set(0.15, y, 0);
    g.add(pipe);
    for (const nx of [-0.45, 0.15, 0.75]) {
      const noz = mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.09, 6), mats.nozzle);
      noz.position.set(nx, y + s * 0.06, 0); // 上管朝下喷 / 下管朝上喷
      g.add(noz);
    }
  }

  // 清洗水箱(机身南侧地面)+ 水泵
  const tank = mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats.tank);
  tank.position.set(t.x, t.h / 2, t.z);
  g.add(tank);
  const pump = mesh(new THREE.BoxGeometry(0.25, 0.2, 0.25), mats.fan);
  pump.position.set(t.x, t.h + 0.1, t.z);
  g.add(pump);

  // 上回路:立管(水箱侧 → 上喷淋管高)+ 横管(南侧 → 机内,接入上喷淋管东端)
  const riserA = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, yUp - t.h - 0.1, 8), mats.pipe);
  riserA.position.set(0.15, (t.h + 0.1 + yUp) / 2, t.z - t.d / 2 - 0.05);
  g.add(riserA);
  const crossA = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, t.z - t.d / 2 - 0.05, 8), mats.pipe);
  crossA.rotation.x = Math.PI / 2;
  crossA.position.set(0.15, yUp, (t.z - t.d / 2 - 0.05) / 2);
  g.add(crossA);

  // 下回路:地坪管(水箱底部沿地面 → 机内)+ 立管(地面 → 下喷淋管)
  const feedB = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, t.z - 0.1, 8), mats.pipe);
  feedB.rotation.x = Math.PI / 2;
  feedB.position.set(0.15, 0.07, (t.z - 0.1) / 2);
  g.add(feedB);
  const riserB = mesh(new THREE.CylinderGeometry(r.pipeR, r.pipeR, yDn - 0.07, 8), mats.pipe);
  riserB.position.set(0.15, (0.07 + yDn) / 2, 0);
  g.add(riserB);

  group.add(g);
}

// ---------- 楔形风刀几何(斜口铝合金风刀:背面厚、刀口窄缝) ----------
// 截面为三角形(背面竖直边 + 朝玻璃一侧的尖缝),沿 Z 拉伸成棱柱;
// 旋转使尖缝朝玻璃(上刀尖朝下 / 下刀尖朝上),贴近真实"小斜口铝合金风刀"。
// 与磨边线卧式清洗机(T-009/T-165)同构,保持三台清洗机形态统一。
function wedgeBarGeometry(len, h, d) {
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, -hh); // 背面底
  shape.lineTo(0, hh); // 背面顶(竖直边)
  shape.lineTo(d, 0); // 朝玻璃一侧尖缝
  shape.lineTo(0, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2); // 沿 Z 居中
  return geo;
}

// ---------- 挤水辊段(上/下白色海绵辊对滚,卧式清洗机脱水标准工序) ----------
// 玻璃经毛刷/喷淋后表面带大量水,上/下白色海绵辊对滚挤压脱去大部分水,
// 再进风刀吹干。与 WASHING(T-009/T-165)一致;夹胶线卧式清洗机此前缺失,
// 本轮补齐,使三台清洗机脱水工序形态统一。
function addSqueeze(group, mats) {
  const f = LAMWASH.frame;
  const s = LAMWASH.squeeze;
  const g = new THREE.Group();
  g.name = '挤水辊段';
  const rollers = [];

  // 接水盘(挤水段下方,承接挤落的废水,不锈钢浅盘)
  const tray = mesh(new THREE.BoxGeometry(s.xs[s.xs.length - 1] - s.xs[0] + 0.8, 0.04, f.wid - 0.3), mats.tank);
  tray.position.set((s.xs[0] + s.xs[s.xs.length - 1]) / 2, f.topY - 0.34, 0);
  g.add(tray);

  for (const x of s.xs) {
    for (const [yOff, dir] of [[s.gapYTop, 1], [s.gapYBot, -1]]) {
      const axis = new THREE.Group(); // 定位 + 轴方向(海绵辊圆柱轴沿 Z)
      axis.rotation.x = Math.PI / 2;
      const roller = mesh(new THREE.CylinderGeometry(s.r, s.r, s.len, 14), mats.squeeze);
      axis.add(roller);
      axis.position.set(x, f.topY + yOff, 0);
      g.add(axis);
      rollers.push({ roller, dir }); // 对滚:上/下反向,挤压脱水
      // MP-10:仅上辊两端设压紧调节机构(下辊为固定辊)
      if (dir > 0) {
        addSqueezeAdjust(g, mats, f, s, x);
      }
    }
  }

  group.add(g);
  return rollers;
}

// ---------- 挤水辊压紧调节机构(MP-10,U-13 溯源 §3.2#10,台账 docs/modeling-provenance.md) ----------
// 官方依据:日照大汉王操作说明"根据玻璃厚度调节铜螺丝对弹簧的压力";格拉斯诺
//   "可调节弹簧系统:不锈钢弹簧可实现 3~20mm 厚度调节";专利 202521575665
//   "上清洗辊组…两端均通过间距调节机构与固定支撑架连接";华阳"导轴采用螺纹
//   设计以满足定位需求"。
// 形态:上辊两端各一套 —— 辊端轴承座 → 压缩弹簧(圆环堆叠近似螺旋) → 螺纹调节
//   丝杠(穿过机架固定支板) → 锁紧螺母 → 顶部手轮。旋动手轮改变弹簧预紧力,
//   即设定海绵辊对玻璃的压紧力/辊间距,适配不同厚度玻璃。
function addSqueezeAdjust(group, mats, f, s, x) {
  const a = s.adj;
  const zEnd = s.len / 2 + a.zPad;
  const blockY = f.topY + s.gapYTop - a.blockH / 2 - 0.005; // 轴承座顶贴辊端下沿
  for (const sz of [-1, 1]) {
    const z = sz * zEnd;
    const g = new THREE.Group();
    g.name = '挤水辊压紧调节机构';
    // ① 辊端轴承座
    const block = mesh(new THREE.BoxGeometry(a.blockW, a.blockH, a.blockD), mats.adj);
    block.position.set(x, blockY, z);
    g.add(block);
    // ② 压缩弹簧(圆环堆叠近似螺旋)
    for (let i = 0; i < a.springRings; i++) {
      const ring = mesh(new THREE.TorusGeometry(a.springR, a.springTube, 6, 12), mats.adj);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, blockY + a.blockH / 2 + a.springTube + i * a.springGap, z);
      g.add(ring);
    }
    // ③ 螺纹调节丝杠(自弹簧顶向上)
    const rod = mesh(new THREE.CylinderGeometry(a.rodR, a.rodR, a.rodH, 8), mats.adj);
    rod.position.set(x, blockY + a.blockH / 2 + a.springTube * 2 + (a.springRings - 1) * a.springGap + a.rodH / 2, z);
    g.add(rod);
    // ④ 机架固定支板(丝杠穿板,板托住弹簧预紧力)
    const plate = mesh(new THREE.BoxGeometry(a.plateW, a.plateT, a.plateW), mats.adj);
    plate.position.set(x, rod.position.y + a.rodH / 2 - a.plateT * 2, z);
    g.add(plate);
    // ⑤ 锁紧螺母(六角,压在支板上方)
    const nut = mesh(new THREE.CylinderGeometry(a.nutR, a.nutR, a.nutH, 6), mats.adj);
    nut.position.set(x, plate.position.y + a.plateT / 2 + a.nutH / 2, z);
    g.add(nut);
    // ⑥ 手轮(轮毂 + 轮缘 + 轮辐)
    const wheelY = nut.position.y + a.nutH / 2 + a.hubH / 2;
    const hub = mesh(new THREE.CylinderGeometry(a.hubR, a.hubR, a.hubH, 10), mats.adjWheel);
    hub.position.set(x, wheelY, z);
    g.add(hub);
    const rim = mesh(new THREE.TorusGeometry(a.wheelR, a.wheelTube, 6, 16), mats.adjWheel);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, wheelY, z);
    g.add(rim);
    for (let i = 0; i < a.spokes; i++) {
      const ang = (i / a.spokes) * Math.PI * 2;
      const spoke = mesh(new THREE.CylinderGeometry(0.005, 0.005, a.wheelR, 6), mats.adjWheel);
      spoke.rotation.z = Math.PI / 2; // 轴沿 X → 径向
      spoke.rotation.y = ang;
      spoke.position.set(x, wheelY, z);
      g.add(spoke);
    }
    group.add(g);
  }
}

// ---------- ⑤ 风刀干燥段(上/下斜口楔形风刀 + 加热电热管 + 干燥罩 + 风机) ----------
// 出料端干燥:玻璃经挤水段脱去大量水后,由上/下斜口风刀吹干;
// 风刀为斜口铝合金楔形(刀口窄缝朝玻璃);风刀腔内置加热电热管(高温烘干 30-50℃);
// 干燥罩(半透明,罩住整个清洗段,经上罩铰链可掀落)顶置风机供风。
// 与磨边线卧式清洗机(T-009/T-165)形态统一。
function addAirKnives(group, mats) {
  const f = LAMWASH.frame;
  const a = LAMWASH.air;
  const b = a.bar;
  const g = new THREE.Group();
  g.name = '风刀干燥段(斜口楔形风刀+加热)';

  const yTop = f.topY + 0.24; // 上风刀中心(玻璃上方)
  const yBot = f.topY - 0.14; // 下风刀中心(辊下朝上吹)
  const hoodCx = (a.xs[0] + a.xs[a.xs.length - 1]) / 2; // 干燥段中心 X
  const hoodLen = a.xs[a.xs.length - 1] - a.xs[0] + 1.0; // 干燥罩长(沿 X)

  // 上/下斜口楔形风刀条 ×4(刀口窄缝朝玻璃,真实"小斜口铝合金风刀")
  for (const x of a.xs) {
    for (const [y, rotZ] of [[yTop, -Math.PI / 2], [yBot, Math.PI / 2]]) {
      const bar = mesh(wedgeBarGeometry(b.len, b.h, a.wedgeD), mats.air);
      bar.position.set(x, y, 0);
      bar.rotation.z = rotZ; // 上刀尖朝下 / 下刀尖朝上
      g.add(bar);
    }
  }

  // 加热风刀电热管(干燥段内,沿 Z 横跨两风刀之间,暖橙自发光示意高温烘干)
  const heater = mesh(new THREE.CylinderGeometry(0.025, 0.025, b.len + 0.3, 10), mats.heater);
  heater.rotation.x = Math.PI / 2; // 轴沿 Z
  heater.position.set(hoodCx, f.topY + 0.34, 0);
  g.add(heater);

  // 上风刀供风立管(罩顶 → 上风刀)
  for (const x of a.xs) {
    const feed = mesh(new THREE.CylinderGeometry(0.018, 0.018, f.topY + 0.38 - (yTop + b.h / 2), 8), mats.pipe);
    feed.position.set(x, (f.topY + 0.38 + yTop + b.h / 2) / 2, 0);
    g.add(feed);
  }

  // 干燥罩(半透明,罩住出料干燥段,与上罩铰链一体)
  const hood = mesh(new THREE.BoxGeometry(hoodLen, 0.42, f.wid - 0.2), mats.hood);
  hood.position.set(hoodCx, f.topY + 0.44, 0);
  g.add(hood);

  // 顶部风机(干燥罩顶,风刀供风)
  const fan = mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), mats.fan);
  fan.position.set(hoodCx, f.topY + 0.44 + 0.21 + 0.09, 0);
  g.add(fan);

  group.add(g);
}

// ---------- ⑥ 上罩维护铰链(罩壳 + 铰链轴 + 耳座,西端掀落) ----------
// 铰链轴沿 Z(机身上部出料端,复刻"上半部举起 450mm"维护):
// 罩壳 = 顶板 + 北侧板 + 西端封板(南侧敞开便于观察刷辊),西端维护抬升
// ≈ sin(liftRad)×罩长。joints.hood = 罩壳组(绕铰链 rotation.z 掀落)。
function addHood(group, mats) {
  const f = LAMWASH.frame;
  const h = LAMWASH.hood;
  const g = new THREE.Group();
  g.name = '上罩维护铰链';

  // 铰链轴(不锈钢细轴,沿 Z 横跨机身上部)+ 两端耳座(固定在机身上缘)
  const shaft = mesh(new THREE.CylinderGeometry(0.02, 0.02, f.wid, 8), mats.shaft);
  shaft.rotation.x = Math.PI / 2; // 轴沿 Z
  shaft.position.set(h.hingeX, h.hingeY, 0);
  g.add(shaft);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), mats.coverFrame);
    ear.position.set(h.hingeX, h.hingeY - 0.06, s * (f.wid / 2 - 0.04));
    g.add(ear);
  }

  // 罩壳组(原点 = 铰链轴,绕 Z 旋转掀落)
  const hood = new THREE.Group();
  hood.name = '上罩(铰链掀落)';

  // 顶板(自铰链向西覆盖毛刷+喷淋段,罩顶 = hingeY + topH)
  const top = mesh(new THREE.BoxGeometry(h.len, 0.05, h.wid - 0.08), mats.cover, { receiveShadow: true });
  top.position.set(-h.len / 2, h.topH, 0);
  hood.add(top);
  // 北侧板(罩北缘,垂至机身上缘)
  const north = mesh(new THREE.BoxGeometry(h.len, h.topH, 0.04), mats.cover);
  north.position.set(-h.len / 2, h.topH / 2, -(h.wid / 2 - 0.04));
  hood.add(north);
  // 西端封板(罩西端,垂至机身上缘)
  const west = mesh(new THREE.BoxGeometry(0.04, h.topH, h.wid - 0.08), mats.cover);
  west.position.set(-h.len, h.topH / 2, 0);
  hood.add(west);
  // 罩口前缘加强条(顶板西端下沿,防变形)
  const lip = mesh(new THREE.BoxGeometry(0.03, 0.06, h.wid - 0.08), mats.coverFrame);
  lip.position.set(-h.len, -0.03, 0);
  hood.add(lip);

  g.add(hood);
  group.add(g);
  return hood; // joints.hood(旋转掀落)
}

// ---------- ⑦ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = LAMWASH.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜(清洗机)';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  // 触控屏(柜面上部,自发光模拟点亮)
  const screen = mesh(new THREE.BoxGeometry(c.w - 0.18, 0.28, 0.02), mats.screen);
  screen.position.set(c.x, c.h - 0.42, c.z + (c.z > 0 ? 1 : -1) * (c.d / 2 + 0.01));
  g.add(screen);

  // 三色信号灯(柜顶,运行绿)
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 10), mats.motor);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(c.x + (i - 1) * 0.11, c.h + 0.04, c.z);
    g.add(lamp);
  }

  group.add(g);
}

// ---------- ⑧ 机内清洗玻璃(演示工件,沿 X 往复穿过毛刷/喷淋/风刀三段) ----------
function addGlass(group, mats) {
  const f = LAMWASH.frame;
  const gl = LAMWASH.glass;
  const g = new THREE.Group();
  g.name = '机内清洗玻璃';

  const sheet = mesh(new THREE.BoxGeometry(gl.len, 0.015, gl.wid), mats.glass);
  sheet.position.set(0, f.topY + 0.012, 0); // 搁在辊面上(略高于辊顶)
  g.add(sheet);

  group.add(g);
  return sheet; // joints.glass(沿 X 往复)
}

// ---------- 组装(返回 { group, joints } 供 wrapEq 包装) ----------
export function createLamiWasher(scene) {
  const group = new THREE.Group();
  group.name = '夹胶线清洗干燥机';
  group.position.set(LAMWASH.pos.x, 0, LAMWASH.pos.z);
  group.rotation.y = LAMWASH.pos.ry || 0;

  const mats = createMaterials();
  addFrame(group, mats);
  const rollers = addConveyor(group, mats);

  // 上罩组先建(铰链原点在机身组内),上刷辊挂入罩组
  const hoodGroup = new THREE.Group();
  hoodGroup.name = '上罩铰链原点(东段上部)';
  hoodGroup.position.set(LAMWASH.hood.hingeX, LAMWASH.hood.hingeY, 0);
  group.add(hoodGroup);
  const { tops, bots } = addBrushes(group, hoodGroup, mats);
  addRinse(group, mats);
  const squeezes = addSqueeze(group, mats); // 挤水辊段(喷淋 → 风刀 之间脱水)
  addAirKnives(group, mats);
  const hood = addHood(group, mats); // 罩壳组(相对铰链原点,绕 Z 掀落)
  hoodGroup.add(hood);
  addCabinet(group, mats);
  const glass = addGlass(group, mats);

  // 关节暴露(顺序与磨边线清洗机一致:上1,下1,上2,下2,上3,下3)
  const brushes = [];
  for (let i = 0; i < tops.length; i++) { brushes.push(tops[i], bots[i]); }

  scene.add(group);
  // 返回键统一为 root(与全厂设备模块一致,hst-furnace/edge-down/ig-light 等均
  // 用 root 键)—— T-100 中断轮曾误用 group 键,导致 wrapEq 取不到 devRoot
  // (监控环挂载/设备落位探针全部失效);wrapEq 只认 dev.root。
  return { root: group, joints: { brushes, rollers, squeezes, glass, hood } };
}
