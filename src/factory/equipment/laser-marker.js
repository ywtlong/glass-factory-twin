// 激光打码台(T-096,P0-5 前移至切割联线):切割机之后、气浮掰片之前的切割后即时追溯打码工位
// 第 24 轮(拟真度审计 2026-12-18)重构:laserLayout 纯函数派生全部坐标 + mk() 强制命名 +
//   下列旧缺陷逐条修正(旧数值留证于本注释;守卫 scripts/test-laser-marker-detail.mjs ③ 复核)。
// 组成:① 机架(台面板 + 下横梁 ×2 + 方管支腿 ×4(含地脚)+ 设备铭牌;台面 = 其他产线等高 topY);
//      ② 短输送辊道(6 根辊 InstancedMesh,轴沿 Z,**辊顶 = topY** 承载玻璃;辊端轴承座 ×12 坐于纵梁);
//      ③ 龙门打标架(两侧立柱落在台面板顶 + 柱脚板 + 顶梁 + 梁端警示条);
//      ④ 激光打标头(吊架 + 打标头壳 + 镜头 + 光束锥:锥尖在镜头下、锥底落在玻璃面上方 beamGap);
//      ⑤ 激光发生器柜(台面北侧:踢脚 + 柜体 + 柜门 + 触控屏 + 运行指示灯底座/灯体);
//      ⑥ 台上待打码玻璃(落于辊顶;带深色 2D 点阵刻码区 4×4 + 四角星,居中于扫描 Z=0)。
//
// 第 24 轮旧缺陷留证(改前激光打码台实测,均已修正):
//   D01 支腿顶 0.82 距台面板底 0.87 悬空 0.05(legH = topY − 0.05 − 0.05);腿无地脚、机架无下横梁/铭牌。
//   D02 辊道 6 根心 0.89(r0.045 顶 0.935)悬在台面板上无轴承座;首辊伸出西端 0.25、
//       末辊伸出东端 0.15;辊顶 0.935 高于台面 0.92 0.015(不等高)。
//   D03 玻璃底 0.94 高于辊顶 0.933 / 台面 0.92 悬空 0.007;点阵底 0.957 距玻璃顶 0.955 悬空 0.002。
//   D04 龙门立柱底 0.87 低于台面板顶 0.92 互穿 0.05;警示条高出顶梁 0.01。
//   D05 打标头壳底 2.12 与顶梁底 2.22 互穿 0.10;镜头 2.105 与壳底 2.12 互穿 0.015。
//   D06 光束锥 rotateX(π) 后顶 2.64 跑出顶梁 2.34 之上,离玻璃 0.955 悬空 1.135(锥向/位置错)。
//   D07 发生器柜运行指示灯底 1.185 距柜顶 1.15 悬空 0.035;触控屏贴柜面留 0.001 缝。
//   D08 22 个 Mesh 未命名(机身 5 + 辊道 6 + 龙门 5 + 打标头 2 + 柜体 3 + 玻璃 1)。
//   D09 旧点阵 18 块(6×3)在 x −1.043~−0.742 与打码区 x 0 无交集(刻码区不落扫描线)。
//   D10 addFrame 死变量 sideTop(f.legH 未定义)。
// 依据(真实工厂 R1/R4 + 李赛克/兰迪):恒玻嘉昱/海南华玻"原片入库→打码→切割→磨边"、
//      李赛克 TPA"激光打标机位于切割之后,钢化订单玻璃由此刻标,半秒完成"——
//      打码台是切割后标准追溯标识工位(钢化订单刻标),P0-5 前移至切割机与掰片台之间。
// 去品牌化:参考行业主流激光打标机通用形态,不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.head 打标头组(沿 Z 往复扫描 + 光束脉动)、joints.sheet 台上玻璃(微动)、
//      joints.rollers 辊道 InstancedMesh(逐根自转,roller-helper.spinRollers 驱动)。
import * as THREE from 'three';
import { LASERMARK } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)
import { createRollerInstanced } from './roller-helper.js'; // 性能优化:同型辊合 1 InstancedMesh

const num = (v, d) => (Number.isFinite(v) ? v : d);

// ---------- 布局纯函数(node 可测零 THREE;一份配置派生全部坐标) ----------
// 派生链(全部零间隙):
//   台面板顶 topY → 台面板底 topBottom = topY − topT → 腿顶 legTop = topBottom;腿底 legBottom;
//   辊心 rollerCy = topY − rollerR(辊顶 = topY)→ 轴承座心 = rollerCy、梁顶 railTop = rollerCy − bearingH/2
//   → 梁底 railBottom = railTop − railH;
//   立柱底 colBottom = topY → 柱顶 colTop = topY + colH → 梁底 beamBottom = colTop → 梁顶 beamTop;
//   打标头组原点 headRootY = beamBottom → 吊架底 hangerBottom → 壳顶 → 壳底 → 镜头底 lensBottom
//   → 光束锥尖 = lensBottom、锥底 = glassTop + beamGap(玻璃顶 = topY + t);
//   柜:踢脚顶 → 柜底 → 柜顶 cbTop → 灯底座底 = cbTop → 灯底/顶;柜门/屏贴柜东面。
export function laserLayout(cfg = LASERMARK) {
  if (!cfg || !cfg.frame || !cfg.conveyor || !cfg.gantry || !cfg.head || !cfg.cabinet || !cfg.sheet) cfg = LASERMARK;
  const f = cfg.frame, c = cfg.conveyor, g = cfg.gantry, h = cfg.head, cb = cfg.cabinet, s = cfg.sheet;
  const halfLen = f.len / 2, halfWid = f.wid / 2;
  const topT = num(f.topT, 0.05);
  const topBottom = f.topY - topT;
  const legTop = topBottom;
  const legBottom = num(f.legBottom, 0.06);
  const legH = legTop - legBottom;
  const legW = num(f.legW, 0.14);
  const legX = halfLen - 0.3, legZ = halfWid - 0.3;
  // 辊道:辊顶 = topY(与台面等高);轴承座坐于纵梁顶
  const rollerCy = f.topY - c.rollerR;
  const bearingCy = rollerCy;
  const bearingH = num(c.bearingH, 0.08);
  const bearingW = num(c.bearingW, 0.05);
  const bearingD = num(c.bearingD, 0.04);
  const railTop = bearingCy - bearingH / 2;
  const railH = num(c.railH, 0.10);
  const railBottom = railTop - railH;
  // 6 辊:步距 rollerGap 不变,整列**居中于台身**(x = ±span/2),
  //   首/末辊心到台身端面的距离 = (len − span)/2 = inset(配置 inset 即此值);
  //   当 span 超过台身可用宽(len − 2·inset)时才退化为贴边内缩(保首/末辊不越界)。
  //   ⚠ 当轮踩坑:旧写法 xs = -offX + i*gap 把「内缩量」当成首辊心,6 辊 0.42 步距跨度 2.10
  //   实际只落在 −0.23~1.87,末辊心 1.87 超出半长 1.40 → 辊面伸出台身东端 0.515。
  const n = c.rollerCount;
  const span0 = (n - 1) * c.rollerGap;
  const maxHalf = halfLen - c.rollerR - 0.02; // 辊面(含 r 余量)可达的最大 |x|
  const halfSpan = Math.min(span0 / 2, maxHalf);
  const rollerXs = [];
  for (let i = 0; i < n; i++) rollerXs.push(n > 1 ? -halfSpan + i * c.rollerGap : 0);
  const bearingZ = c.rollerLen / 2 + bearingD / 2;
  // 辊道纵梁(沿 X,顶 = railTop,坐于台面板上)
  const railLenSelf = f.len - 0.2;
  const railSelfZ = c.rollerLen / 2 + bearingD / 2;
  // 龙门:立柱底 = 台面板顶;柱顶 = +colH;顶梁坐在柱顶;警示条贴梁端同高
  const colBottom = f.topY;
  const colTop = colBottom + g.colH;
  const beamBottom = colTop;
  const beamCy = colTop + g.beamH / 2;
  const beamTop = beamCy + g.beamH / 2;
  const colZ = halfWid - g.colD / 2;
  const baseH = num(g.baseH, 0.03);
  // 打标头组原点 = 顶梁底;吊架 → 壳 → 镜头 → 光束
  const headRootY = beamBottom;
  const hangerH = num(h.hangerH, 0.08);
  const hangerBottom = -hangerH;
  const shellTop = hangerBottom;
  const shellBottom = shellTop - h.h;
  const lensH = num(h.lensH, 0.03);
  const lensR = num(h.lensR, 0.05);
  const lensTop = shellBottom;
  const lensBottom = lensTop - lensH;
  const glassTop = f.topY + s.t; // 玻璃底 = 辊顶(0.92)
  const gap = num(h.beamGap, 0.03);
  const beamBottomY = glassTop + gap;
  // 锥长:受 beam.len 与 镜头底→玻璃上方 的几何净高双重约束(保证锥底不穿玻璃)。
  // 注意 lensBottom 是打标头组局部 y(-0.31),beamBottomY 是世界 y(≈0.965),
  // 相减前必须先换算到世界:headRootY + lensBottom(当轮踩坑:漏 headRootY → 净高为负 → 钳到 0.01)。
  const lensBottomW = headRootY + lensBottom;
  const netH = lensBottomW - beamBottomY;
  const beamLen = Math.max(Math.min(h.beam.len, netH), 0.01);
  // 发生器柜(台面北侧独立落地):踢脚 → 柜体 → 柜门(东面) → 屏(贴门外面) → 指示灯(底座落柜顶)
  const cbPlinthTop = cb.plinthH;
  const cbBottom = cbPlinthTop;
  const cbTop = cbBottom + cb.h;
  const doorX = cb.x + cb.w / 2;
  const doorCy = cb.doorY0 + cb.doorH / 2;
  const scrX = doorX + cb.doorT + cb.scrT / 2;
  const scrY = cb.scrY;
  const lightBaseY = cbTop + cb.lightBaseH / 2;
  const lightY = cbTop + cb.lightBaseH + cb.lightH / 2;
  // 刻码点阵
  const codeN = s.codeCols * s.codeRows;
  const codeX = s.baseX + s.codeCx, codeZ = s.codeCz;
  return {
    halfLen, halfWid, topT, topBottom, legTop, legBottom, legH, legW, legX, legZ,
    footStemR: f.footStemR, footStemH: f.footStemH, footPadR: f.footPadR, footPadH: f.footPadH,
    railH: f.railH, railT: f.railT, railY: f.railY, railX: legX, railLen: legZ * 2 - legW,
    rollerCy, rollerXs, rollerCount: n, rollerTop: rollerCy + c.rollerR,
    bearingCy, bearingH, bearingW, bearingD, bearingZ,
    railTop, railBottom, railCy: (railTop + railBottom) / 2, railLenSelf, railSelfZ,
    colBottom, colTop, colZ, beamCy, beamTop, beamBottom, beamLen: g.beamLen, baseH,
    headRootY, hangerTop: 0, hangerBottom, shellTop, shellBottom, lensTop, lensBottom, lensR, lensH,
    glassTop, beamBottomY, beamLen, beamR: h.beam.r * 6,
    cbPlinthTop, cbBottom, cbTop, doorX, doorCy, scrX, scrY, lightBaseY, lightY,
    codeN, codeX, codeZ,
  };
}

// ---------- 便捷:标准网格工厂(强制命名:全 Mesh 必须带名,禁止匿名 Mesh) ----------
function mk(geo, mat, name, x, y, z, parent, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  if (x !== undefined) m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

// ---------- 材质 ----------
function createMaterials(cfg) {
  const u = cfg;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: u.conveyor.roller, roughness: 0.85 }),
    col: new THREE.MeshStandardMaterial({ color: u.gantry.col, metalness: 0.6, roughness: 0.45 }),
    beam: new THREE.MeshStandardMaterial({ color: u.gantry.beam, metalness: 0.55, roughness: 0.5 }),
    stripe: new THREE.MeshStandardMaterial({ color: u.gantry.beamStripe, roughness: 0.4 }),
    head: new THREE.MeshStandardMaterial({ color: u.head.color, metalness: 0.75, roughness: 0.3 }),
    lens: new THREE.MeshStandardMaterial({ color: u.head.lens, roughness: 0.4 }),
    beamMat: new THREE.MeshStandardMaterial({
      color: u.head.beam.color,
      emissive: u.head.beam.color,
      emissiveIntensity: u.head.beam.intensity,
      transparent: true,
      opacity: 0.85,
    }),
    cabinet: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x123f2e, emissiveIntensity: 0.4, roughness: 0.4 }),
    light: new THREE.MeshStandardMaterial({ color: u.cabinet.light, emissive: u.cabinet.light, emissiveIntensity: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.sheet.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    code: new THREE.MeshStandardMaterial({ color: u.sheet.code, roughness: 0.6 }),
  };
}

// ---------- ① 机架(台面板 + 下横梁 ×2 + 方管支腿 ×4 + 地脚 + 设备铭牌) ----------
function addFrame(group, mats, cfg, L) {
  const f = cfg.frame;
  const g = new THREE.Group();
  g.name = '打码台机身';
  // 台面板(顶 = topY,厚 topT)
  mk(new THREE.BoxGeometry(f.len, L.topT, f.wid), mats.body, '台面板', 0, f.topY - L.topT / 2, 0, g, { receiveShadow: true });
  // 下横梁(沿 Z 两根,连西/东两侧腿,夹于腿间)
  for (const s of [-1, 1]) {
    mk(new THREE.BoxGeometry(f.railT + 0.02, f.railH, L.railLen), mats.leg, `下横梁-${s < 0 ? '西' : '东'}`,
      s * L.railX, f.railY, 0, g);
  }
  // 方管支腿 ×4(腿顶 = 台面板底,腿底 = legBottom)+ 地脚螺杆 + 地脚垫
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const nm = `${sx < 0 ? '西' : '东'}${sz < 0 ? '北' : '南'}`;
    mk(new THREE.BoxGeometry(L.legW, L.legH, L.legW), mats.leg, `支腿-${nm}`,
      sx * L.legX, L.legBottom + L.legH / 2, sz * L.legZ, g);
    mk(new THREE.CylinderGeometry(f.footStemR, f.footStemR, f.footStemH, 12), mats.leg, `地脚螺杆-${nm}`,
      sx * L.legX, f.footPadH + f.footStemH / 2, sz * L.legZ, g);
    mk(new THREE.CylinderGeometry(f.footPadR, f.footPadR, f.footPadH, 14), mats.leg, `地脚垫-${nm}`,
      sx * L.legX, f.footPadH / 2, sz * L.legZ, g);
  }
  // 设备铭牌(台身西端板外贴,朝 −X)
  const pl = f.plate;
  mk(new THREE.BoxGeometry(pl.t, pl.h, pl.w), mats.beam, '设备铭牌', -L.halfLen - pl.t / 2, pl.y, 0, g);
  group.add(g);
}

// ---------- ② 短输送辊道(辊顶 = topY;辊端轴承座坐于纵梁) ----------
function addConveyor(group, mats, cfg, L) {
  const f = cfg.frame, c = cfg.conveyor;
  const g = new THREE.Group();
  g.name = '输送辊道';
  // 辊道纵梁 ×2(沿 X,梁顶 = railTop;坐于台面板上方)
  const railH = L.railTop - L.railBottom;
  for (const s of [-1, 1]) {
    mk(new THREE.BoxGeometry(L.railLenSelf, railH, c.railT), mats.beam, `辊道纵梁-${s < 0 ? '北' : '南'}`,
      0, L.railCy, s * L.railSelfZ, g);
  }
  // 辊筒 InstancedMesh(轴沿 Z,排布沿 X;gap=0/start=0 后按 layout 逐根写矩阵,
  // 必须同步改 userData.roller.pos,否则 spinRollers 自转会把辊心拉回 0 → 整排叠成一摞)
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount, gap: 0,
    start: 0, topY: f.topY, axis: 'z', along: 'x', mat: mats.roller, segments: 10,
    name: `激光打码辊筒(InstancedMesh×${c.rollerCount})`, rib: false,
  });
  const mM = new THREE.Matrix4();
  const u = im.userData.roller;
  for (let i = 0; i < c.rollerCount; i++) {
    const x = L.rollerXs[i], y = L.rollerCy;
    u.pos[i * 3] = x; u.pos[i * 3 + 1] = y; u.pos[i * 3 + 2] = 0;
    mM.makeTranslation(x, y, 0);
    im.setMatrixAt(i, mM);
  }
  im.instanceMatrix.needsUpdate = true;
  // 拷成独立 Float32Array:createRollerInstanced 里 u.pos 与 instanceMatrix 共享缓冲,
  // 逐根 setMatrixAt 会同时改写 u.pos(当轮发现:pos 被写乱 → spinRollers 后辊心漂移)
  im.userData.roller.pos = new Float32Array(u.pos);
  // Box3.setFromObject 对 rib=false 的合并几何返回过期包围盒 → 显式重算
  im.computeBoundingBox();
  im.computeBoundingSphere();
  g.add(im);
  // 辊端轴承座 ×(2×n):坐于纵梁顶(梁顶 = railTop),托辊端(辊心 = bearingCy)
  for (let i = 0; i < c.rollerCount; i++) {
    for (const sz of [-1, 1]) {
      mk(new THREE.BoxGeometry(L.bearingW, L.bearingH, L.bearingD), mats.leg, `轴承座-${i + 1}-${sz < 0 ? '北' : '南'}`,
        L.rollerXs[i], L.railTop + L.bearingH / 2, sz * L.bearingZ, g);
    }
  }
  group.add(g);
  return im;
}

// ---------- ③ 龙门打标架(立柱 ×2 + 柱脚板 + 顶梁 + 梁端警示条) ----------
function addGantry(group, mats, cfg, L) {
  const g = cfg.gantry;
  const gg = new THREE.Group();
  gg.name = '龙门打标架';
  // 两侧立柱(底 = 台面板顶 colBottom,顶 = colTop;z 贴台身南北边)+ 柱脚板
  for (const s of [-1, 1]) {
    mk(new THREE.BoxGeometry(g.colW, g.colH, g.colD), mats.col, `龙门立柱-${s < 0 ? '北' : '南'}`,
      0, L.colBottom + g.colH / 2, s * L.colZ, gg);
    mk(new THREE.BoxGeometry(g.baseW, L.baseH, g.baseD), mats.col, `柱脚板-${s < 0 ? '北' : '南'}`,
      0, L.colBottom + L.baseH / 2, s * L.colZ, gg);
  }
  // 顶梁(横跨台面沿 Z,坐于柱顶)
  mk(new THREE.BoxGeometry(g.beamW, g.beamH, g.beamLen), mats.beam, '顶梁',
    0, L.beamCy, 0, gg, { receiveShadow: true });
  // 梁端警示条(安全橙,贴梁端同高不越界)
  for (const s of [-1, 1]) {
    mk(new THREE.BoxGeometry(g.beamW, g.beamH, g.stripeL), mats.stripe, `警示条-${s < 0 ? '北' : '南'}`,
      0, L.beamCy, s * (g.beamLen / 2 - g.stripeL / 2), gg);
  }
  group.add(gg);
  return gg;
}

// ---------- ④ 激光打标头(吊架 + 头壳 + 镜头 + 光束锥,沿顶梁 Z 往复扫描) ----------
function addHead(group, mats, cfg, L) {
  const h = cfg.head;
  const g = new THREE.Group();
  g.name = '激光打标头';
  // 吊架(挂顶梁底:顶 = 0,底 = hangerBottom)
  mk(new THREE.BoxGeometry(h.hangerW, h.hangerH, h.hangerD), mats.head, '打标头吊架',
    0, L.hangerBottom + h.hangerH / 2, 0, g);
  // 打标头壳(壳顶 = 吊架底,壳底 = 壳顶 − h.h)
  mk(new THREE.BoxGeometry(h.w, h.h, h.d), mats.head, '打标头壳',
    0, L.shellBottom + h.h / 2, 0, g);
  // 镜头(壳底外露:顶 = shellBottom,底 = lensBottom)
  mk(new THREE.CylinderGeometry(L.lensR, L.lensR, L.lensH, 10), mats.lens, '镜头',
    0, L.lensBottom + L.lensH / 2, 0, g);
  // 光束锥:默认 ConeGeometry 顶点 +len/2 → translate(0, −len/2) 后顶点在 0、锥底在 −len
  // (锥尖朝上处 = 几何原点),放在 y = lensBottom → 顶点 lensBottom、锥底 = lensBottom − len = beamBottomY
  // (落在玻璃顶面上方 beamGap;旧实现 rotateX(π) 把锥倒挂了,跑到顶梁上方 2.64)。
  const beamGeo = new THREE.ConeGeometry(L.beamR, L.beamLen, 8, 1, true);
  beamGeo.translate(0, -L.beamLen / 2, 0);
  const beam = mk(beamGeo, mats.beamMat.clone(), '打标光束', 0, L.lensBottom, 0, g);
  beam.castShadow = false;
  g.position.y = L.headRootY;
  g.userData.beam = beam; // main.js 光束脉动用
  group.add(g);
  return g; // joints.head
}

// ---------- ⑤ 激光发生器柜(台面北侧:踢脚 + 柜体 + 柜门 + 触控屏 + 指示灯) ----------
function addCabinet(group, mats, cfg, L) {
  const c = cfg.cabinet;
  const g = new THREE.Group();
  g.name = '激光发生器柜';
  // 踢脚(柜底垫高:0~plinthH,内缩)
  mk(new THREE.BoxGeometry(c.w - c.plinthInset * 2, c.plinthH, c.d - c.plinthInset * 2), mats.leg, '柜踢脚',
    c.x, c.plinthH / 2, c.z, g);
  // 柜体(底 = cbBottom,顶 = cbTop)
  mk(new THREE.BoxGeometry(c.w, c.h, c.d), mats.cabinet, '柜体', c.x, L.cbBottom + c.h / 2, c.z, g);
  // 柜门(柜体东面:y doorY0 ~ +doorH,厚 doorT;内面贴柜面零缝)
  mk(new THREE.BoxGeometry(c.doorT, c.doorH, c.doorW), mats.cabinet, '柜门',
    L.doorX + c.doorT / 2, L.doorCy, c.z, g);
  // 触控屏(贴柜门外面零缝)
  mk(new THREE.BoxGeometry(c.scrT, c.scrH, c.scrW), mats.screen, '触控屏',
    L.scrX, L.scrY, c.z, g);
  // 运行指示灯:底座(落于柜顶 0~baseH)+ 灯体(叠在底座上)
  mk(new THREE.CylinderGeometry(c.lightBaseR, c.lightBaseR, c.lightBaseH, 12), mats.leg, '指示灯底座',
    c.x, L.lightBaseY, c.z, g);
  mk(new THREE.CylinderGeometry(c.lightR, c.lightR, c.lightH, 10), mats.light, '运行指示灯',
    c.x, L.lightY, c.z, g);
  group.add(g);
}

// ---------- ⑥ 台上待打码玻璃(落于辊顶 0.92;带 4×4 点阵 + 四角星刻码示意) ----------
function addSheet(group, mats, cfg, L) {
  const f = cfg.frame, s = cfg.sheet;
  const g = new THREE.Group();
  g.name = '待打码玻璃';
  // 玻璃(底 = 辊顶 topY;基准 X = baseX)
  mk(new THREE.BoxGeometry(s.len, s.t, s.wid), mats.glass.clone(), '待打码玻璃板',
    s.baseX, f.topY + s.t / 2, 0, g, { receiveShadow: true });
  // 2D 点阵刻码区(居中于 codeX/codeZ = 扫描 Z=0 处;顶面 = 玻璃顶 + codeT)
  const yTop = f.topY + s.t + s.codeT / 2;
  const cols = s.codeCols, rows = s.codeRows, pitch = s.codePitch;
  for (let ix = 0; ix < cols; ix++) {
    for (let iz = 0; iz < rows; iz++) {
      const dx = (ix - (cols - 1) / 2) * pitch;
      const dz = (iz - (rows - 1) / 2) * pitch;
      mk(new THREE.BoxGeometry(s.codeSize, s.codeT, s.codeSize), mats.code, `刻码点阵-${ix + 1}-${iz + 1}`,
        L.codeX + dx, yTop, L.codeZ + dz, g);
    }
  }
  // 四角定位星(点阵外框 4 角,口径同点阵)
  const span = ((cols - 1) / 2) * pitch + pitch * 0.7;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    mk(new THREE.CylinderGeometry(s.codeStarR, s.codeStarR, s.codeStarH, 8), mats.code,
      `刻码定位星-${sx < 0 ? '西' : '东'}${sz < 0 ? '北' : '南'}`,
      L.codeX + sx * span, yTop, L.codeZ + sz * span, g);
  }
  group.add(g);
  return g; // joints.sheet
}

// ---------- 打码节拍纯函数(T-096,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与节拍配置,输出:
//   scan  打标头扫描位置 0..1(沿顶梁 Z,0=北 1=南):扫描段(scanF)内 0.5−0.5·cos 平滑往返,
//         段外(ph > scanF)停在中位 0.5 —— 不越界、无跳变;
//   beam  光束点亮 0/1:扫描段点亮(刻码中),间隙熄灭;
//   phase 循环相位 0..1。
// 非法/退化节拍配置防御:cycleDur 非有限或 ≤0 回退默认周期;scanF/beamF 非有限
// 或 ≤0 回退默认值(残缺自定义 idle 仅 {cycleDur:0} 时解构 undefined → NaN,
// 必须逐字段防御);t 非有限 → 0(相位起点)零 NaN。
export function markCycle(t, idle = LASERMARK.idle) {
  const def = LASERMARK.idle;
  const cd = Number.isFinite(idle.cycleDur) && idle.cycleDur > 0 ? idle.cycleDur : def.cycleDur;
  const scanF = Number.isFinite(idle.scanF) && idle.scanF > 0 ? idle.scanF : def.scanF;
  const beamF = Number.isFinite(idle.beamF) && idle.beamF > 0 ? idle.beamF : def.beamF;
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (tt / cd) % 1; // 循环相位 0..1
  const sF = Math.max(scanF, 1e-6);
  // 扫描段内往返(0.5 为中位);段外停在中位 0.5 —— 扫描仅在扫描段发生
  const scan = ph <= sF ? 0.5 - 0.5 * Math.cos((ph / sF) * Math.PI * 2) : 0.5;
  // 光束点亮:扫描段即刻码,间隙(ph > beamF)暗
  const beam = ph <= beamF ? 1 : 0;
  return { scan: Math.min(Math.max(scan, 0), 1), beam, phase: ph };
}

// ---------- 入口:构建激光打码台 ----------
export function createLaserMarker(scene, cfg = LASERMARK) {
  if (!cfg || !cfg.frame) cfg = LASERMARK;
  const d = cfg;
  const L = laserLayout(cfg);
  const root = new THREE.Group();
  root.name = '激光打码台';
  const mats = createMaterials(cfg);

  addFrame(root, mats, cfg, L);
  const rollers = addConveyor(root, mats, cfg, L);
  addGantry(root, mats, cfg, L);
  const head = addHead(root, mats, cfg, L);
  addCabinet(root, mats, cfg, L);
  const sheet = addSheet(root, mats, cfg, L);

  // S3 建模真实性:操作侧附件(真实激光打标机 100% 配备,缺了像"设备自己在跑没人管")
  // 落位台身南侧(相对坐标,见 LASERMARK.operator)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '激光打标机', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '激光打标机', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(d.pos.x, 0, d.pos.z);
  if (d.pos.ry) root.rotation.y = d.pos.ry;

  scene.add(root);
  return { root, joints: { head, sheet, rollers }, scene };
}
