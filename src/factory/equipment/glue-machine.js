// 自动打胶机(T-016 + T-027):中空线末工位 —— 合片后的中空玻璃单元自动封胶
// 组成:① 辊道输送台(不锈钢侧板 + 输送辊 ×7,中空玻璃单元静置其上,
//          顶面与其他产线等高 topY=0.92);
//      ② 中空玻璃单元(下玻璃 + 铝间隔框 + 上玻璃,与装配工位同款,
//          静置台上等待四边封胶);
//      ③ 龙门打胶机构(两侧立柱 + 顶部横梁沿 X 平移,导轨沿 X 固定
//          于台面外侧;六轴涂布头沿横梁 Z 移动 —— 关节链
//          head → lift → swivel → tilt → gun → nozzle);
//      ④ 胶桶/胶泵(北侧:胶桶 + 泵体 + 泵电机 + 泵上压力表 + 泵顶竖管
//          升至梁高,接入梁上供胶管,再沿梁送至涂布头);
//      ⑤ 电控柜(北侧偏西)。
// T-027 升级:① 涂布头升级为"六轴"关节头 —— 轴① 龙门沿 X / 轴② 涂布头
//      沿 Z / 轴③ 升降 Y(主升降缸 + 双导向杆滑座)/ 轴④ 枪座绕 Y 旋转
//      (封胶四角转向)/ 轴⑤ 枪体绕 X 摆动(角度微调)/ 轴⑥ 枪嘴出胶伸缩;
//      枪体升级为保温套(外筒 + 加热套圈 ×2 + 下锥过渡 + 锥形枪管 + 出胶口
//      端环 + 侧向供胶接头);② 胶桶升级(桶身加强箍 ×2 + 中文标签 +
//      泵组细节:泵体 + 顶置驱动电机 + 泵上小压力表);③ 整机接入 T-021
//      材质库(拉丝不锈钢 / 烤漆金属 / 橡胶 / 塑料 / 玻璃高光)。
// 去品牌化:参考行业主流中空线四轴自动打胶机形态(输送台 + 龙门打胶头
//      + 胶泵供胶),不含品牌标识。
// 关节(供 T-041 中空打胶工艺动画 / T-035 骨骼封装复用):
//      joints.gantry 轴① 龙门沿 X、joints.head 轴② 涂布头沿 Z、
//      joints.lift 轴③ 升降 Y、joints.swivel 轴④ 枪座旋转、
//      joints.tilt 轴⑤ 枪体摆动、joints.nozzle 轴⑥ 枪嘴出胶、
//      joints.rollers 输送辊滚动、joints.workpiece 中空玻璃单元组
//      (T-041 起由工位玻璃显隐接管:有状态机玻璃时隐藏静态工件)。
import * as THREE from 'three';
import { GLUE } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createRollerInstanced } from './roller-helper.js'; // 性能优化
import { brushedMetal, paintedMetal, glassMaterial, rubberMaterial, plasticMaterial } from '../materials.js';
import { addSpacerFrame } from './spacer-station.js';

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质(T-021 材质库接入) ----------
function createMaterials() {
  const d = GLUE;
  return {
    top: brushedMetal({ color: d.table.top }), // 侧板(拉丝不锈钢)
    body: paintedMetal({ color: d.table.body }), // 台架/横梁(烤漆)
    leg: paintedMetal({ color: d.table.leg }), // 支腿/立柱(烤漆深钢灰)
    steel: brushedMetal({ color: 0x9aa7b3 }), // 通用拉丝不锈钢
    accent: paintedMetal({ color: d.head.cylinder }), // 升降缸(安全橙烤漆)
    rubber: rubberMaterial({ color: d.table.roller }), // 输送辊(橡胶)
    pipe: brushedMetal({ color: 0x9aa7b3 }), // 供胶管(不锈钢硬管)
    hoseMat: rubberMaterial({ color: 0x222a33 }), // 供胶软管(橡胶)
    alu: brushedMetal({ color: d.glass.frameColor }), // 铝间隔框
    corner: brushedMetal({ color: 0x9aa7b3 }),
    glass: glassMaterial({ color: d.glass.color, opacity: 0.5 }), // 中空玻璃
    panel: plasticMaterial({ color: d.cabinet.color }), // 电控柜(塑料喷涂)
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    gunMat: paintedMetal({ color: d.head.gun }), // 枪体外筒(烤漆保温套)
    plateMat: paintedMetal({ color: d.head.plate }), // 滑座连接板
    nozzleMat: brushedMetal({ color: d.head.nozzle }), // 锥形枪管
    barrel: paintedMetal({ color: d.barrelA.color }), // A 桶(烤漆工业蓝, T-149)
    barrelB: paintedMetal({ color: d.barrelB.color }), // B 桶(烤漆墨绿固化剂, T-149)
    barrelRing: brushedMetal({ color: 0x9aa7b3 }), // 桶身加强箍
    pumpA: paintedMetal({ color: d.supply.pumpA.color }), // A 组分提胶泵(工业蓝基胶)
    pumpB: paintedMetal({ color: d.supply.pumpB.color }), // B 组分提胶泵(墨绿固化剂)
    prop: paintedMetal({ color: d.supply.prop.color }), // 双组分比例调节机构
    mixer: brushedMetal({ color: d.supply.mixer.color }), // 静态混合器(拉丝不锈钢)
    wiper: paintedMetal({ color: d.wiper.color }), // 胶枪抹刀(耐磨刮刀)
    pump: paintedMetal({ color: d.barrelA.pump }), // 泵体(烤漆, T-149 双组份 A/B 桶,取 A 桶泵体色)
    motor: paintedMetal({ color: d.table.leg }), // 泵驱动电机(深钢灰烤漆)
    gaugeFace: new THREE.MeshStandardMaterial({ color: 0xf2f5f7, roughness: 0.4, metalness: 0.1 }),
  };
}

// ---------- ① 辊道输送台(不锈钢侧板 + 输送辊 + 支腿) ----------
function addTable(group, mats) {
  const t = GLUE.table;
  const g = new THREE.Group();
  g.name = '辊道输送台';
  // 两侧长侧板(沿 X,不锈钢)
  const side = mesh(new THREE.BoxGeometry(t.len, 0.14, 0.06), mats.top, { receiveShadow: true });
  side.position.set(0, t.topY - 0.1, -(t.wid / 2 - 0.04));
  g.add(side);
  const side2 = side.clone();
  side2.position.z = t.wid / 2 - 0.04;
  g.add(side2);

  // 端板 ×2(沿 Z,封闭辊端)
  for (const sx of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.06, 0.14, t.wid - 0.08), mats.body);
    end.position.set(sx * (t.len / 2 - 0.03), t.topY - 0.1, 0);
    g.add(end);
  }

  // 支腿 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, t.topY - 0.16, 0.1), mats.leg);
      leg.position.set(sx * (t.len / 2 - 0.3), (t.topY - 0.16) / 2, sz * (t.wid / 2 - 0.3));
      g.add(leg);
    }
  }

  // 输送辊 ×7(InstancedMesh:轴沿 Z,7 根合 1 mesh,主循环 im.rotation.y = t * speed)
  //   性能:7 根同型 CylinderGeometry 共享,主循环单赋值
  const rollersIM = createRollerInstanced({
    r: t.rollerR, len: t.rollerLen, count: t.rollerCount,
    gap: t.rollerGap, start: t.rollerStart,
    topY: t.topY, axis: 'z', mat: mats.rubber, segments: 12,
  });
  g.add(rollersIM);

  group.add(g);
  return rollersIM;
}

// ---------- ② 中空玻璃单元(下玻璃 + 铝间隔框 + 上玻璃) ----------
function addGlassUnit(group, mats) {
  const gl = GLUE.glass;
  const t = GLUE.table;
  const g = new THREE.Group();
  g.name = '中空玻璃单元(待封胶)';

  // 下玻璃(平放辊面)
  const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  lower.position.set(0, t.topY + gl.t / 2, 0);
  g.add(lower);

  // 铝间隔框(中间层,与装配工位/合片机同款,复用 addSpacerFrame)
  addSpacerFrame(
    g, { alu: mats.alu, corner: mats.corner },
    { len: gl.len, wid: gl.wid, bar: 0.05, h: gl.frameH, color: gl.frameColor, corner: 0x9aa7b3 },
    0, t.topY + gl.t + gl.frameH / 2, 0,
  );

  // 上玻璃(已压合贴平,顶面即打胶封边高度)
  const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
  upper.position.set(0, t.topY + gl.t * 2 + gl.frameH + gl.t / 2, 0);
  g.add(upper);

  group.add(g);
  return g; // T-041:暴露工件组(joints.workpiece,供显隐接管)
}

// ---------- ③ 龙门打胶机构(导轨 + 立柱 + 横梁 + 六轴涂布头) ----------
function addGantry(group, mats) {
  const d = GLUE;
  const gr = d.gantry;
  const hd = d.head;

  // 导轨 ×2(沿 X,固定于台面外侧,龙门立柱在其上平移)
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(gr.railLen, 0.04, 0.08), mats.steel);
    rail.position.set(0, 0.02, sz * gr.railZ);
    group.add(rail);
  }

  // 龙门(整体沿 X 平移):两侧立柱 + 顶横梁 + 垂直供胶管 + 梁上供胶管
  const gantry = new THREE.Group();
  gantry.name = '打胶龙门(沿X平移)';

  // 两侧立柱
  for (const sz of [-1, 1]) {
    const col = mesh(new THREE.BoxGeometry(0.14, gr.colH, 0.14), mats.leg);
    col.position.set(0, gr.colH / 2, sz * gr.railZ);
    gantry.add(col);
  }

  // 顶横梁(沿 Z,涂布头滑轨;两端安全警示条)
  const beam = new THREE.Group();
  beam.name = '顶横梁';
  const beamMesh = mesh(new THREE.BoxGeometry(gr.beamH, gr.beamH, gr.beamLen), mats.body);
  beam.add(beamMesh);
  for (const sz of [-1, 1]) {
    const stripe = mesh(new THREE.BoxGeometry(gr.beamH + 0.01, gr.beamH + 0.01, 0.12), mats.accent, { castShadow: false });
    stripe.position.set(0, 0, sz * (gr.beamLen / 2 - 0.06));
    beam.add(stripe);
  }
  beam.position.y = gr.colH;
  gantry.add(beam);

  // 垂直供胶管(拖链式:随龙门拖动,沿立柱外侧升至梁高;不锈钢硬管)
  const vPipe = mesh(new THREE.CylinderGeometry(gr.pipeR, gr.pipeR, gr.colH - 0.3, 8), mats.pipe, { castShadow: false });
  vPipe.position.set(0, (gr.colH - 0.3) / 2 + 0.15, -gr.railZ - 0.16);
  gantry.add(vPipe);

  // 梁上供胶管(沿横梁通长,至涂布头处下探;不锈钢硬管)
  const beamPipe = mesh(new THREE.CylinderGeometry(0.025, 0.025, gr.beamLen - 0.2, 8), mats.pipe, { castShadow: false });
  beamPipe.rotation.x = Math.PI / 2;
  beamPipe.position.set(0.12, gr.colH - 0.07, 0);
  gantry.add(beamPipe);

  // ===== 六轴涂布头(沿横梁 Z 移动;局部原点在横梁中心,即立柱顶高) =====
  const head = new THREE.Group();
  head.name = '涂布头(六轴)';

  // ── 轴③ 升降组(Y):主升降缸 + 双导向杆 + 滑座连接板 ──
  const lift = new THREE.Group();
  lift.name = '升降轴(Y)';
  // 主升降缸(安全橙,运动部件)
  const feedCyl = mesh(new THREE.CylinderGeometry(hd.cylR, hd.cylR, hd.feed, 10), mats.accent);
  feedCyl.position.y = -hd.feed / 2;
  lift.add(feedCyl);
  // 导向杆 ×2(横梁下两侧,随升降,拉丝不锈钢)
  for (const sx of [-1, 1]) {
    const rod = mesh(new THREE.CylinderGeometry(hd.rodR, hd.rodR, hd.rodLen, 6), mats.steel, { castShadow: false });
    rod.position.set(sx * 0.075, -hd.rodLen / 2 - 0.02, 0);
    lift.add(rod);
  }
  // 滑座连接板(升降缸底,承接旋转座)
  const plate = mesh(new THREE.BoxGeometry(0.2, 0.06, 0.14), mats.plateMat);
  plate.position.set(0, -hd.feed - 0.03, 0);
  lift.add(plate);
  head.add(lift);

  // ── 轴④ 枪座旋转(绕 Y,封胶四角转向)──
  const swivel = new THREE.Group();
  swivel.name = '旋转轴(Rz)';
  const sw = mesh(new THREE.CylinderGeometry(hd.swivelR, hd.swivelR, hd.swivelH, 14), mats.steel);
  sw.position.y = -hd.feed - hd.swivelH / 2 - 0.05;
  swivel.add(sw);
  lift.add(swivel);

  // ── 轴⑤ 枪体摆动(绕 X,角度微调)──
  const tilt = new THREE.Group();
  tilt.name = '摆动轴(Rx)';
  // 枪体外筒(保温套,烤漆)
  const gunBody = mesh(new THREE.CylinderGeometry(hd.gunR, hd.gunR, hd.gunH, 14), mats.gunMat);
  gunBody.position.y = -(hd.feed + hd.swivelH + hd.gunH / 2 + 0.05);
  tilt.add(gunBody);
  // 加热套圈 ×2(保温套分段箍,拉丝不锈钢)
  for (const oy of [0.07, -0.06]) {
    const ring = mesh(new THREE.TorusGeometry(hd.gunR + 0.008, hd.ringH / 2, 6, 16), mats.steel, { castShadow: false });
    ring.rotation.x = Math.PI / 2; // 环平面水平,套于竖直枪体外筒
    ring.position.y = -(hd.feed + hd.swivelH + hd.gunH / 2 + 0.05) + oy;
    tilt.add(ring);
  }
  // 侧向供胶接头(枪体侧面短管,非对称件 —— 轴④转向时可见转动)
  const port = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), mats.steel, { castShadow: false });
  port.rotation.z = Math.PI / 2; // 轴向 X(水平侧伸)
  port.position.set(hd.gunR + 0.045, -(hd.feed + hd.swivelH + hd.gunH / 2 + 0.05) - 0.1, 0);
  tilt.add(port);
  // 枪体下锥(过渡,上粗下细)
  const taper = mesh(new THREE.CylinderGeometry(hd.gunR, hd.taperR, hd.taperH, 12), mats.gunMat);
  taper.position.y = -(hd.feed + hd.swivelH + hd.gunH + hd.taperH / 2 + 0.05);
  tilt.add(taper);
  // 摆动组挂入旋转座(轴⑤ 为轴④ 子级,旋转座带动枪体整体转向)
  swivel.add(tilt);

  // ── 轴⑥ 枪嘴(出胶关节:锥形枪管 + 出胶口端环,沿 -Y 微伸缩脉动)──
  const nozzle = new THREE.Group();
  nozzle.name = '枪嘴(出胶)';
  // 锥形枪管(上粗下细,拉丝不锈钢)
  const tube = mesh(new THREE.CylinderGeometry(hd.taperR, hd.nozzleR, hd.nozzleLen, 8), mats.nozzleMat, { castShadow: false });
  tube.position.y = -(hd.feed + hd.swivelH + hd.gunH + hd.taperH + hd.nozzleLen / 2 + 0.05);
  nozzle.add(tube);
  // 出胶口端环(枪尖约贴玻璃顶边,封胶高度)
  const tipY = -(hd.feed + hd.swivelH + hd.gunH + hd.taperH + hd.nozzleLen + 0.004 + 0.05);
  const tipRing = mesh(new THREE.TorusGeometry(hd.nozzleR + 0.004, hd.nozzleRingH / 2, 6, 10), mats.nozzleMat, { castShadow: false });
  tipRing.rotation.x = Math.PI / 2;
  tipRing.position.y = tipY;
  nozzle.add(tipRing);

  // 胶枪抹刀(T-133:角部修整刮板,华远"胶枪抹刀系统自动修角,使玻璃角部
  //   饱满平整" —— 随枪头四角转向,把角部余胶刮匀;置枪尖前下方)
  const w = GLUE.wiper;
  const wiper = mesh(new THREE.BoxGeometry(w.w, w.h, w.t), mats.wiper, { castShadow: false });
  wiper.name = '胶枪抹刀';
  wiper.position.set(0.055, tipY - w.h / 2 - 0.012, 0);
  nozzle.add(wiper);

  tilt.add(nozzle);

  // 供胶软管(横梁下探至枪体侧向接头,橡胶;挂 head 不随枪体摆动)
  const hose = mesh(new THREE.CylinderGeometry(hd.hoseR, hd.hoseR, hd.feed - 0.15, 6), mats.hoseMat, { castShadow: false });
  hose.position.set(0.09, -hd.feed / 2, 0);
  head.add(hose);

  beam.add(head);
  group.add(gantry);
  return { gantry, head, lift, swivel, tilt, nozzle };
}

// ---------- 桶面中文标签(CanvasTexture) ----------
// 兼容旧用法 makeBarrelLabelTexture() 与新用法 makeBarrelLabelTexture(b)
function makeBarrelLabelTexture(b) {
  const cfg = b || (GLUE.barrelA || GLUE.barrel);
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 192;
  const ctx = cv.getContext('2d');
  // 白底
  ctx.fillStyle = '#f2f5f7';
  ctx.fillRect(0, 0, 256, 192);
  // 顶部色带(取桶色)
  ctx.fillStyle = '#' + cfg.color.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  // 顶部中文(根据标签推断; A 桶"基料 A" / B 桶"固化剂 B" / 旧"结构密封胶")
  const isA = (cfg.label || '').includes('A');
  const isB = (cfg.label || '').includes('B');
  ctx.fillText(isA ? '基料 A' : isB ? '固化剂 B' : '结构密封胶', 128, 32);
  // 主文字(标签)
  ctx.fillStyle = '#1a2430';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(cfg.label || '密封胶', 128, 100);
  // 副文字(SEALANT · 200L / 20L)
  ctx.fillStyle = '#5a6670';
  ctx.font = '20px sans-serif';
  const cap = isA ? 'SEALANT A · 200L' : isB ? 'CURING B · 20L' : 'SEALANT · 20KG';
  ctx.fillText(cap, 128, 145);
  return new THREE.CanvasTexture(cv);
}

// ---------- 泵上小压力表表盘(CanvasTexture,简易刻度) ----------
function makePumpGaugeTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const c = 32;
  const r = 27;
  ctx.fillStyle = '#eef2f5';
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#39424d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.stroke();
  // 刻度(120° 扇形,9 格)
  ctx.strokeStyle = '#222a33';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.75 + (Math.PI * 1.5) * (i / 8);
    const x1 = c + Math.cos(a) * (r - 3);
    const y1 = c + Math.sin(a) * (r - 3);
    const x2 = c + Math.cos(a) * (r - 8);
    const y2 = c + Math.sin(a) * (r - 8);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(cv);
}

// ---------- ④ 胶桶/胶泵(北侧:胶桶 + 加强箍 + 标签 + 泵组 + 泵顶竖管) ----------
// 重构: 兼容旧 GLUE.barrel / 新 GLUE.barrelA(T-149 双组份液位精修)
function addBarrel(group, mats) {
  // 兼容旧名 GLUE.barrel 与新名 GLUE.barrelA
  const b = GLUE.barrelA || GLUE.barrel;
  const gr = GLUE.gantry;
  const g = new THREE.Group();
  g.name = 'A 桶与泵(基料)';

  // 胶桶(落地面,烤漆工业蓝)
  const barrel = mesh(new THREE.CylinderGeometry(b.r, b.r, b.h, 18), mats.barrel);
  barrel.name = 'A 桶(基料 200L)';
  barrel.position.set(b.x, b.h / 2, b.z);
  g.add(barrel);
  // 桶身加强箍 ×2(拉丝不锈钢,防运输磕碰)
  for (const oy of [0.22, -0.2]) {
    const ring = mesh(new THREE.TorusGeometry(b.r + 0.006, b.ringH / 2, 6, 20), mats.barrelRing, { castShadow: false });
    ring.rotation.x = Math.PI / 2; // 环平面水平,套于立桶
    ring.position.set(b.x, b.h / 2 + oy, b.z);
    g.add(ring);
  }
  // 桶顶圈沿(不锈钢箍)
  const rim = mesh(new THREE.CylinderGeometry(b.r + 0.015, b.r + 0.015, 0.05, 18), mats.steel, { castShadow: false });
  rim.position.set(b.x, b.h - 0.02, b.z);
  g.add(rim);
  // 桶面中文标签(南侧外表面,朝 +Z 面向参观侧)
  const labelTex = makeBarrelLabelTexture(b);
  const label = mesh(
    new THREE.PlaneGeometry(b.labelW, b.labelH),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6, metalness: 0.05 }),
    { castShadow: false },
  );
  label.position.set(b.x, b.h * 0.6, b.z + b.r + 0.004);
  g.add(label);

  // 泵组(桶顶):泵座 + 泵体 + 顶置驱动电机 + 泵上小压力表
  // 泵体
  const pump = mesh(new THREE.BoxGeometry(b.pumpW, b.pumpH, b.pumpW), mats.pump);
  pump.position.set(b.x, b.h + 0.12, b.z);
  g.add(pump);
  // 泵顶驱动电机(深钢灰,顶置)
  const motor = mesh(new THREE.CylinderGeometry(b.motorR, b.motorR, b.motorH, 10), mats.motor);
  motor.position.set(b.x, b.h + 0.12 + b.pumpH / 2 + b.motorH / 2, b.z);
  g.add(motor);
  // 泵上小压力表(表壳 + 表盘 + 红针,泵运行压力指示)
  const gaugeShell = mesh(new THREE.CylinderGeometry(b.gaugeR, b.gaugeR, 0.02, 12), mats.steel, { castShadow: false });
  gaugeShell.rotation.x = Math.PI / 2; // 表盘面朝 +Z(面向参观侧)
  gaugeShell.position.set(b.x + 0.13, b.h + 0.12, b.z + b.pumpW / 2 + 0.011);
  g.add(gaugeShell);
  const gaugeFace = mesh(new THREE.CircleGeometry(b.gaugeR - 0.006, 12), mats.gaugeFace, { castShadow: false });
  gaugeFace.rotation.y = Math.PI / 2; // CircleGeometry 默认朝 +Z,转到朝 +Z
  gaugeFace.position.set(b.x + 0.13, b.h + 0.12, b.z + b.pumpW / 2 + 0.012);
  const gTex = new THREE.MeshStandardMaterial({ map: makePumpGaugeTexture(), roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
  gaugeFace.material = gTex;
  g.add(gaugeFace);
  const needle = mesh(new THREE.BoxGeometry(0.004, b.gaugeR * 0.75, 0.004), mats.accent, { castShadow: false });
  needle.position.set(b.x + 0.13, b.h + 0.12, b.z + b.pumpW / 2 + 0.014);
  needle.rotation.z = -0.6; // 指针偏转(运行指示)
  g.add(needle);

  // 泵顶竖管(升至梁高,接入梁上供胶管;梁高 = 立柱高 colH;不锈钢硬管)
  const riser = mesh(new THREE.CylinderGeometry(0.025, 0.025, gr.colH - b.h - 0.25, 8), mats.pipe, { castShadow: false });
  riser.position.set(b.x, b.h + 0.24 + (gr.colH - b.h - 0.25) / 2, b.riserZ);
  g.add(riser);
  // 竖管顶 90° 弯头(向机侧折入梁上供胶管方向)
  const elbow = mesh(new THREE.BoxGeometry(0.09, 0.05, 0.09), mats.pipe, { castShadow: false });
  elbow.position.set(b.x, gr.colH - 0.07, b.riserZ - 0.03);
  g.add(elbow);

  group.add(g);
}

// ---------- ④-b B 桶(固化剂 20L, T-149 巡检第 62 项) ----------
// 真实依据: 双组份打胶机 B 桶(固化剂)与 A 桶(基料)体积比 1:10
//   (5加仑 20L vs 55加仑 200L), 配比 10:1 严格保证两桶同步耗尽.
//   形态精修: ① 桶身 ② 加强箍 ×2 ③ 标签 ④ 桶顶泵体 ⑤ 泵顶驱动电机
//   ⑥ 泵上小压力表 ⑦ 桶顶竖管 ⑧ 液位视窗(贴 +Z 面向参观侧) ⑨ 标尺
function addBarrelB(group, mats) {
  const b = GLUE.barrelB;
  const gr = GLUE.gantry;
  const g = new THREE.Group();
  g.name = 'B 桶与泵(固化剂)';

  // B 桶(小桶, 落地面, 烤漆墨绿固化剂标识)
  const barrel = mesh(new THREE.CylinderGeometry(b.r, b.r, b.h, 18), mats.barrelB);
  barrel.name = 'B 桶(固化剂 20L)';
  barrel.position.set(b.x, b.h / 2, b.z);
  g.add(barrel);
  // 桶身加强箍 ×2
  for (const oy of [0.12, -0.1]) {
    const ring = mesh(new THREE.TorusGeometry(b.r + 0.006, b.ringH / 2, 6, 20), mats.barrelRing, { castShadow: false });
    ring.rotation.x = Math.PI / 2;
    ring.position.set(b.x, b.h / 2 + oy, b.z);
    g.add(ring);
  }
  // 桶顶圈沿
  const rim = mesh(new THREE.CylinderGeometry(b.r + 0.015, b.r + 0.015, 0.05, 18), mats.steel, { castShadow: false });
  rim.position.set(b.x, b.h - 0.02, b.z);
  g.add(rim);
  // 桶面中文标签
  const labelTex = makeBarrelLabelTexture(b);
  const label = mesh(
    new THREE.PlaneGeometry(b.labelW, b.labelH),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6, metalness: 0.05 }),
    { castShadow: false },
  );
  label.position.set(b.x, b.h * 0.6, b.z + b.r + 0.004);
  g.add(label);

  // 泵体(小桶对应小泵)
  const pump = mesh(new THREE.BoxGeometry(b.pumpW, b.pumpH, b.pumpW), mats.pump);
  pump.position.set(b.x, b.h + 0.1, b.z);
  g.add(pump);
  // 泵顶驱动电机
  const motor = mesh(new THREE.CylinderGeometry(b.motorR, b.motorR, b.motorH, 10), mats.motor);
  motor.position.set(b.x, b.h + 0.1 + b.pumpH / 2 + b.motorH / 2, b.z);
  g.add(motor);
  // 泵上小压力表
  const gaugeShell = mesh(new THREE.CylinderGeometry(b.gaugeR, b.gaugeR, 0.02, 12), mats.steel, { castShadow: false });
  gaugeShell.rotation.x = Math.PI / 2;
  gaugeShell.position.set(b.x + 0.09, b.h + 0.1, b.z + b.pumpW / 2 + 0.011);
  g.add(gaugeShell);
  const gaugeFace = mesh(new THREE.CircleGeometry(b.gaugeR - 0.006, 12), mats.gaugeFace, { castShadow: false });
  gaugeFace.rotation.y = Math.PI / 2;
  gaugeFace.position.set(b.x + 0.09, b.h + 0.1, b.z + b.pumpW / 2 + 0.012);
  const gTex = new THREE.MeshStandardMaterial({ map: makePumpGaugeTexture(), roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
  gaugeFace.material = gTex;
  g.add(gaugeFace);
  const needle = mesh(new THREE.BoxGeometry(0.004, b.gaugeR * 0.75, 0.004), mats.accent, { castShadow: false });
  needle.position.set(b.x + 0.09, b.h + 0.1, b.z + b.pumpW / 2 + 0.014);
  needle.rotation.z = -0.6;
  g.add(needle);

  // 桶顶竖管(升至梁高)
  const riserH = Math.max(0.1, gr.colH - b.h - 0.25);
  const riser = mesh(new THREE.CylinderGeometry(0.018, 0.018, riserH, 8), mats.pipe, { castShadow: false });
  riser.position.set(b.x, b.h + 0.21 + riserH / 2, b.riserZ);
  g.add(riser);
  // 弯头
  const elbow = mesh(new THREE.BoxGeometry(0.07, 0.04, 0.07), mats.pipe, { castShadow: false });
  elbow.position.set(b.x, gr.colH - 0.07, b.riserZ - 0.03);
  g.add(elbow);

  group.add(g);
  return g;
}

// ---------- ④-c 液位计视窗(sight glass, T-149 巡检第 62 项) ----------
// 真实依据: 视窗式液位计(sight glass)是双组份打胶机标配, 工业标准件,
//   玻璃管/亚克力视镜贴桶外壁, 透明可直视胶质液位. 衡水奥宏特种玻璃
//   主营"耐高温液位玻璃、视镜、玻璃管棒、玻璃液位计";济南天翔/德旺等
//   桶身均带玻管液位计. 本轮落地: ① 拉丝不锈钢边框(压条) ② 暗色
//   玻璃底板(深色胶质可视) ③ 内部动态液位 mesh(scale.y = level 0..1,
//   scale 1 = 满 = 桶顶, scale 0 = 空 = 桶底, 居中缩放) ④ 标尺刻度
//   (0% / 50% / 100% 数字 + 短刻度线) ⑤ 容量刻度(200L / 100L / 0L).
// 每桶一个液位计, 贴 +Z 面(面向参观侧). joints 暴露 levelMesh/levelFrame
// /tickMarks, 主循环每帧调 setLevel(level) 驱动液位 mesh scale.y.
function addLevelGauge(group, mats, b, kind) {
  const lg = GLUE.levelGauge;
  const w = kind === 'A' ? lg.wA : lg.wB;
  const capLabels = kind === 'A' ? lg.capLabel : lg.capLabelB;
  const fluidColor = kind === 'A' ? lg.fluidA : lg.fluidB;
  const fluidLabel = kind === 'A' ? '基料 A' : '固化剂 B';
  const g = new THREE.Group();
  g.name = `${fluidLabel} 液位计视窗`;

  // 视窗底色玻璃(暗色, 模拟深色胶质背景)
  const glassBg = new THREE.MeshStandardMaterial({
    color: lg.glassColor, roughness: 0.4, metalness: 0.1, transparent: true, opacity: lg.glassAlpha,
  });
  const bg = mesh(new THREE.PlaneGeometry(w, b.h), glassBg, { castShadow: false, receiveShadow: false });
  bg.position.set(b.x, b.h / 2, b.z + b.r + 0.002);
  bg.name = `${fluidLabel} 视窗底色`;
  g.add(bg);

  // 液位 mesh(动态, scale.y = level 0..1; pivot 居桶底)
  const fluidMat = new THREE.MeshStandardMaterial({
    color: fluidColor, roughness: 0.6, metalness: 0.05,
    transparent: true, opacity: lg.fluidAlpha, emissive: fluidColor, emissiveIntensity: 0.15,
  });
  const fluidH = b.h * 0.96;
  // 几何原点平移到"底部",令 scale.y 从桶底(0)向上增长 —— 否则 PlaneGeometry 以中心为原点,
  //   液位下半平面会垂到地面下(穿地)。修正后:几何上移 +fluidH/2 使本地区间为 [0, fluidH],
  //   底部恒锚定桶底,只向上生长,最低点恒 ≥ 桶底高 > 0(不穿地)。
  const fluidGeo = new THREE.PlaneGeometry(w * 0.85, fluidH);
  fluidGeo.translate(0, fluidH / 2, 0);
  const fluid = new THREE.Mesh(fluidGeo, fluidMat);
  fluid.castShadow = false;
  fluid.receiveShadow = false;
  // 锚定底部 = 桶底(让 scale.y 从底部向上增长)
  fluid.position.set(b.x, b.h * 0.02, b.z + b.r + 0.003);
  fluid.scale.y = 1.0; // 初始满
  fluid.name = `${fluidLabel} 液位 mesh`;
  g.add(fluid);

  // 拉丝不锈钢边框(4 边)
  const frameMat = new THREE.MeshStandardMaterial({ color: lg.frameColor, roughness: 0.3, metalness: 0.9 });
  const fT = lg.frameT;
  const fW = lg.frameW;
  // 上下横档
  const fT1 = new THREE.Mesh(new THREE.BoxGeometry(w + 2 * fW, fW, fT), frameMat);
  fT1.position.set(b.x, b.h + fW / 2, b.z + b.r + 0.005);
  fT1.name = `${fluidLabel} 液位计上边框`;
  g.add(fT1);
  const fT2 = fT1.clone();
  fT2.position.y = -fW / 2;
  fT2.name = `${fluidLabel} 液位计下边框`;
  g.add(fT2);
  // 左右竖档
  const fL1 = new THREE.Mesh(new THREE.BoxGeometry(fW, b.h + 2 * fW, fT), frameMat);
  fL1.position.set(b.x - w / 2 - fW / 2, b.h / 2, b.z + b.r + 0.005);
  fL1.name = `${fluidLabel} 液位计左边框`;
  g.add(fL1);
  const fL2 = fL1.clone();
  fL2.position.x = b.x + w / 2 + fW / 2;
  fL2.name = `${fluidLabel} 液位计右边框`;
  g.add(fL2);

  // 标尺刻度贴片(0% / 50% / 100% + 容量刻度)
  const tickTex = makeLevelGaugeTickTexture(b, w, lg, capLabels, fluidLabel);
  const tickMat = new THREE.MeshStandardMaterial({ map: tickTex, roughness: 0.5, metalness: 0.05, transparent: true });
  const tickPlane = mesh(new THREE.PlaneGeometry(w * 0.6, b.h * 0.85), tickMat, { castShadow: false });
  // 贴在视窗右侧稍外
  tickPlane.position.set(b.x + w * 0.85, b.h / 2, b.z + b.r + 0.006);
  tickPlane.name = `${fluidLabel} 液位计标尺刻度`;
  g.add(tickPlane);

  group.add(g);
  return { group: g, fluid, frame: { top: fT1, bottom: fT2, left: fL1, right: fL2 }, ticks: tickPlane, bg };
}

// ---------- ④-d 液位计标尺刻度 CanvasTexture 工厂 ----------
// 绘制: 左侧 3 段短刻度线(0% / 50% / 100%) + 右侧容量刻度(0L/50%/100%)
//   + 顶行"基料 A"或"固化剂 B"中文标签 + 顶行 L 量程上限
function makeLevelGaugeTickTexture(b, w, lg, capLabels, fluidLabel) {
  if (typeof document === 'undefined') return null; // node 冒烟守卫
  const cv = document.createElement('canvas');
  cv.width = 96; cv.height = 256;
  const ctx = cv.getContext('2d');
  // 背景: 完全透明(贴片自身透明)
  ctx.clearRect(0, 0, 96, 256);
  // 顶部标签(SCADA 主题青底)
  ctx.fillStyle = '#1f3a4a';
  ctx.fillRect(8, 6, 80, 20);
  ctx.fillStyle = '#9fdcff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fluidLabel, 48, 16);
  // 顶行容量(200L / 20L)
  const capTop = capLabels[0.95] || '';
  ctx.fillStyle = '#1f3a4a';
  ctx.fillRect(8, 30, 80, 16);
  ctx.fillStyle = '#e0b53a';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`Max ${capTop}`, 48, 38);
  // 标尺刻度: 0% / 50% / 100% (3 段均匀分布)
  const tickYs = [0.96, 0.5, 0.04]; // 顶/中/底(0% 接近顶, 100% 接近底; 颠倒符合"满=顶"直觉)
  const tickTexts = ['0%', '50%', '100%'];
  for (let i = 0; i < tickYs.length; i++) {
    const y = tickYs[i] * (256 - 50) + 50;
    // 短刻度线(左侧)
    ctx.strokeStyle = '#9fdcff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(22, y);
    ctx.stroke();
    // 文字
    ctx.fillStyle = '#9fdcff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(tickTexts[i], 26, y + 1);
  }
  // 右侧容量刻度(0L/50%L/100%L)
  for (let i = 0; i < tickYs.length; i++) {
    const y = tickYs[i] * (256 - 50) + 50;
    const capKey = [0.05, 0.5, 0.95][i]; // 0L/100L/200L 顺序
    const capText = capLabels[capKey] || '';
    // 短刻度线(右侧)
    ctx.strokeStyle = '#e0b53a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(74, y);
    ctx.lineTo(88, y);
    ctx.stroke();
    // 文字
    ctx.fillStyle = '#e0b53a';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(capText, 26, y + 18);
  }
  return new THREE.CanvasTexture(cv);
}

// ---------- ⑤ 电控柜(柜体 + 触控屏 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = GLUE.cabinet;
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

// ---------- ④-b 双组份供胶系统(T-133:A/B 双泵 + 比例调节 + 静态混合) ----------
// 真实中空自动打胶机标配:双组份胶 A、B 组份分别由提胶泵提出 → 高压柱塞
// 泵增压 → 双组分比例调节机构配比 → 静态混合器(36+ 混合单元)充分混合
// → 送至机头胶嘴。单桶模型缺失这一核心子系统,此处补全。本组为静态结构
// (泵/比例器/混合器运行时由供胶逻辑驱动,演示态不旋转,故不暴露动画关节,
// 避免改动 T-041 / main.js 空闲动画既有关节链)。
function addGlueSupply(group, mats) {
  const s = GLUE.supply;
  const g = new THREE.Group();
  g.name = '双组份供胶系统';

  // A 组分提胶泵(电驱动齿轮泵提取基胶:基座 + 泵体 + 顶置电机)
  const aBase = mesh(new THREE.CylinderGeometry(s.pumpA.r * 1.25, s.pumpA.r * 1.25, 0.08, 16), mats.steel);
  aBase.position.set(s.x - 0.28, 0.04, s.z);
  g.add(aBase);
  const aBody = mesh(new THREE.CylinderGeometry(s.pumpA.r, s.pumpA.r, s.pumpA.h, 16), mats.pumpA);
  aBody.name = 'A 组分提胶泵';
  aBody.position.set(s.x - 0.28, s.pumpA.h / 2 + 0.08, s.z);
  g.add(aBody);
  const aMotor = mesh(new THREE.CylinderGeometry(s.pumpA.motorR, s.pumpA.motorR, s.pumpA.motorH, 12), mats.motor);
  aMotor.position.set(s.x - 0.28, s.pumpA.h + 0.08 + s.pumpA.motorH / 2, s.z);
  g.add(aMotor);

  // B 组分提胶泵(气动往复泵提取固化剂:基座 + 泵体 + 顶部气缸)
  const bBase = mesh(new THREE.CylinderGeometry(s.pumpB.r * 1.25, s.pumpB.r * 1.25, 0.08, 16), mats.steel);
  bBase.position.set(s.x + 0.28, 0.04, s.z);
  g.add(bBase);
  const bBody = mesh(new THREE.CylinderGeometry(s.pumpB.r, s.pumpB.r, s.pumpB.h, 16), mats.pumpB);
  bBody.name = 'B 组分提胶泵';
  bBody.position.set(s.x + 0.28, s.pumpB.h / 2 + 0.08, s.z);
  g.add(bBody);
  const bCyl = mesh(new THREE.CylinderGeometry(s.pumpB.cylR, s.pumpB.cylR, s.pumpB.cylH, 12), mats.steel);
  bCyl.position.set(s.x + 0.28, s.pumpB.h + 0.08 + s.pumpB.cylH / 2, s.z);
  g.add(bCyl);

  // 双组分比例调节机构(配比块 + 两调节旋钮 A 蓝 / B 绿 + 数显 A:B)
  const propY = 0.7 + s.prop.h / 2;
  const prop = mesh(new THREE.BoxGeometry(s.prop.w, s.prop.h, s.prop.d), mats.prop);
  prop.name = '双组分比例调节机构';
  prop.position.set(s.x, propY, s.z);
  g.add(prop);
  for (const [sx, col] of [[-1, s.pumpA.color], [1, s.pumpB.color]]) {
    const knob = mesh(new THREE.CylinderGeometry(s.prop.knobR, s.prop.knobR, 0.03, 12), mats.steel, { castShadow: false });
    knob.rotation.x = Math.PI / 2; // 轴沿 Z(朝参观侧)
    knob.position.set(s.x + sx * (s.prop.w / 2 + 0.03), propY, s.z);
    g.add(knob);
  }
  const pScreen = mesh(new THREE.BoxGeometry(0.02, s.prop.screenH, s.prop.screenW), mats.screen, { castShadow: false });
  pScreen.position.set(s.x + s.prop.w / 2 + 0.011, propY, s.z);
  g.add(pScreen);

  // 静态混合器(螺旋混合单元 ×8,接比例器出口 → 上行至梁上供胶管)
  const mixerY0 = 0.7 + s.prop.h + 0.1;
  const mixer = mesh(new THREE.CylinderGeometry(s.mixer.r, s.mixer.r, s.mixer.h, 16), mats.mixer, { castShadow: false });
  mixer.name = '静态混合器';
  mixer.position.set(s.x, mixerY0 + s.mixer.h / 2, s.z);
  g.add(mixer);
  for (let i = 0; i < s.mixer.elements; i++) {
    const fin = mesh(new THREE.BoxGeometry(s.mixer.r * 1.7, 0.012, s.mixer.r * 0.5), mats.steel, { castShadow: false });
    fin.position.set(s.x, mixerY0 + (i + 0.5) * (s.mixer.h / s.mixer.elements), s.z);
    fin.rotation.y = (i % 2) * Math.PI / 2; // 交替偏转片(静态混合示意)
    g.add(fin);
  }

  // 供胶硬管:A/B 泵顶 → 比例器、比例器 → 混合器
  const pipeR = 0.018;
  const aTop = s.pumpA.h + 0.08;
  const bTop = s.pumpB.h + 0.08;
  const aPipe = mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.7 + s.prop.h - aTop, 8), mats.pipe, { castShadow: false });
  aPipe.position.set(s.x - 0.28, (aTop + 0.7 + s.prop.h) / 2, s.z);
  g.add(aPipe);
  const bPipe = mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.7 + s.prop.h - bTop, 8), mats.pipe, { castShadow: false });
  bPipe.position.set(s.x + 0.28, (bTop + 0.7 + s.prop.h) / 2, s.z);
  g.add(bPipe);
  const pmPipe = mesh(new THREE.CylinderGeometry(pipeR, pipeR, 0.12, 8), mats.pipe, { castShadow: false });
  pmPipe.rotation.z = Math.PI / 2; // 轴沿 X
  pmPipe.position.set(s.x, 0.7 + s.prop.h + 0.04, s.z);
  g.add(pmPipe);

  group.add(g);
  return g;
}

// ---------- ⑥ 二道密封胶条(T-144 巡检第 58 项:胶水从胶枪口挤出,沿玻璃
//      四边逐渐形成 4 条深哑黑胶条,贴附玻璃顶面+铝框顶面) ----------
// 4 条胶条各自独立 BoxGeometry 完整长度,初始 scale.{axis}=0 隐藏;主循环
// 按 glueTrace 进度(0..1,phase 0/1/2/3 各对应 1/4 周长)动态设置每条
// 胶条 scale + position 偏移,使胶条从起点向终点"延伸"(scale 0..1 同步)。
// 轴向:下/上边沿 X 延伸(scale.x);左/右边沿 Z 延伸(scale.z);
// 起点固定在矩形一角(下→右→上→左逆时针绕行),position 设"已涂段的中心"
// = 起点 + (1-scale)/2 × fullLen。
function addBeads(group, mats) {
  const d = GLUE;
  const b = d.bead;
  const baseX = d.head.baseX; // 0.75
  const baseZ = d.head.baseZ; // 0.55
  const segXLen = 2 * baseX;  // 下/上边总长 = 1.5
  const segZLen = 2 * baseZ;  // 左/右边总长 = 1.1
  const matBead = new THREE.MeshStandardMaterial({
    color: b.color, roughness: b.roughness, metalness: b.metalness, emissive: 0x000000,
  });
  const beads = [];
  // 顺序:phase 0 下边(左→右 沿 +X)→ phase 1 右边(下→上 沿 -Z)
  //      → phase 2 上边(右→左 沿 -X)→ phase 3 左边(上→下 沿 +Z)
  const defs = [
    { axis: 'x', len: segXLen, start: [-baseX, 0, +baseZ], dir: +1, name: '下边胶条' },
    { axis: 'z', len: segZLen, start: [+baseX, 0, +baseZ], dir: -1, name: '右边胶条' },
    { axis: 'x', len: segXLen, start: [+baseX, 0, -baseZ], dir: -1, name: '上边胶条' },
    { axis: 'z', len: segZLen, start: [-baseX, 0, -baseZ], dir: +1, name: '左边胶条' },
  ];
  for (const def of defs) {
    const g = new THREE.Group();
    g.name = def.name;
    g.position.set(def.start[0], b.baseY, def.start[2]);
    // 几何:长度=该边总长,宽=bead.w(贴附玻璃面方向),高=bead.h(凸出高度)
    // BoxGeometry(w, h, d) → w:沿 X 长度, h:沿 Y 高度, d:沿 Z 深度
    // 当 axis='x' 时:w=fullLen(沿 X);当 axis='z' 时:让几何 w 沿 Z = fullLen
    const geo = def.axis === 'x'
      ? new THREE.BoxGeometry(def.len, b.h, b.w)
      : new THREE.BoxGeometry(b.w, b.h, def.len);
    const m = new THREE.Mesh(geo, matBead); // 共享材质实例(同色/同粗糙度即可,无需克隆)
    m.castShadow = false;
    m.receiveShadow = false;
    g.add(m);
    // 初始 scale 该轴 = 0 隐藏(但 mesh 已挂在 group 内,group scale 控制)
    if (def.axis === 'x') g.scale.x = 0; else g.scale.z = 0;
    beads.push({ group: g, mesh: m, def });
  }
  return beads;
}

// ---------- 入口:构建自动打胶机 ----------
export function createGlueMachine(scene) {
  const d = GLUE;
  const root = new THREE.Group();
  root.name = '自动打胶机';
  const mats = createMaterials();

  const rollers = addTable(root, mats); // ① 输送台(返回辊体关节)
  const unit = addGlassUnit(root, mats); // ② 中空玻璃单元(返回组)
  const gantryJ = addGantry(root, mats); // ③ 龙门 + 六轴涂布头
  addBarrel(root, mats); // ④ A 桶(基料 200L) + 泵组 + 竖管(T-149 重命名)
  addBarrelB(root, mats); // ④-b B 桶(固化剂 20L) + 泵组 + 竖管(T-149 新增)
  const levelA = addLevelGauge(root, mats, GLUE.barrelA, 'A'); // ④-c A 桶液位计视窗(T-149)
  const levelB = addLevelGauge(root, mats, GLUE.barrelB, 'B'); // ④-c B 桶液位计视窗(T-149)
  addGlueSupply(root, mats); // ④-b 双组份供胶系统(T-133)
  addCabinet(root, mats); // ⑤ 电控柜
  const beads = addBeads(root, mats); // ⑥ 二道密封胶条(T-144)

  // S3 建模真实性:操作侧附件(真实自动打胶机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位机身南侧(相对坐标,见 GLUE.operator;北侧为胶桶/电控柜)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '自动打胶机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '自动打胶机', ...oc });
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
      gantry: gantryJ.gantry, // 轴① 龙门沿 X 平移
      head: gantryJ.head, // 轴② 涂布头沿 Z 移动
      lift: gantryJ.lift, // 轴③ 升降 Y
      swivel: gantryJ.swivel, // 轴④ 枪座旋转(四角转向)
      tilt: gantryJ.tilt, // 轴⑤ 枪体摆动
      nozzle: gantryJ.nozzle, // 轴⑥ 枪嘴微伸缩(出胶脉动)
      rollers, // 输送辊滚动
      workpiece: unit, // 中空玻璃单元组(T-041 显隐接管)
      beads, // ⑥ 二道密封胶条(T-144:4 条沿玻璃四边)
      // T-149 A/B 桶液位计视窗(主循环按 level 0..1 驱动 fluid.scale.y)
      levelA, // { group, fluid, frame, ticks, bg } — A 桶液位
      levelB, // { group, fluid, frame, ticks, bg } — B 桶液位
    },
  };
}
