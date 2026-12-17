// 风栅急冷段(T-012 + T-024 细节升级):连续式钢化炉(急冷段)
// 组成:① 输送辊道(陶瓷辊,与炉内同高,承接出炉玻璃);
//      ② 下风栅(固定栅箱 + 顶面球头喷嘴阵列,向上吹玻璃下表面);
//      ③ 上风栅(可动栅箱 + 分风栅并联 + 铝制喷咀板 + 密集喷嘴阵列,向下吹玻璃上表面;
//        四角蜗轮丝杆升降机(T-084)支撑于框架顶梁下,丝杆固定顶梁、
//        升降螺母套筒 + 顶置电机随栅箱升降,调节与玻璃面的距离);
//      ④ 可动框架(四角立柱 + 顶部框梁,支撑上风栅升降);
//      ⑤ 变频风机箱 ×2(设备东侧,轴流式:箱体门缝/散热格栅/变频器数显面板/
//        去品牌化铭牌 + 顶部风筒(加强箍 + 顶置电机)+ 叶轮 + 独立变频柜);
//      ⑥ 风管(下路水平接入下栅;上路经顶梁下接入上栅;
//        管端法兰环 + 警示黄标识色环 + 沿程落地支架/顶梁吊架);
//      ⑦ 急冷玻璃(演示工件,沿 Z 连续送进循环)。
// ⑧ 分风栅段间连接(2026-12-17 第 1 轮拟真度审计):段间连接法兰(角钢框,栅间缝隙内)
//       + 贯穿拉紧杆 ×2(两端锁紧螺母)+ 侧封板(上缘导风斜角折边);
//       依据 CN112028464A《一种钢化玻璃加工设备急冷段风栅组件及其安装方法》+
//       钢化炉百科"上下风栅分别由若干分风栅并联而成,风栅之间留有缝隙和滑道";
//       参数见 equipment-config.js QUENCH.plenumJoint。
// MP-05(U-13 溯源 §3.1#5,docs/modeling-provenance.md):进风蝶阀组 ——
//      真实风栅箱分段独立进风,下路/上路进风管各设蝶阀(阀体+红色手轮,
//      GB 2893 工业阀门标准色)分区调节风量(港信/兰迪形态)。
// T-024 升级要点:① 变频风机细节(数显面板/散热格栅/门把手/铭牌/顶置电机/加强箍);
//                ② 风管走向细节(法兰环/色环/支架吊架);
//                ③ 喷嘴阵列可动动画(球头可调风嘴,奇偶行交错密排,
//                  喷口绕球头微摆模拟调向与气流扫吹)。
// T-084 升级要点:④ 上栅四角吊杆 → 蜗轮丝杆升降机(丝杆固定顶梁 + 升降螺母套筒
//                  随上栅升降 + 顶置蜗轮箱电机;依据兰迪「风刀距离精确调节 0.05mm」
//                  与碧海「风刀高低位置可单独调整」真实设备形态)。
// 去品牌化:参考行业主流连续式钢化炉急冷段(风栅对吹)形态,不含品牌标识。
// 关节(供 T-040 出炉急冷动画 / T-035 骨骼封装复用):
//      joints.upperRig 上风栅升降、joints.fans[2] 风机叶轮、
//      joints.rollers 输送辊滚动、joints.glass 玻璃沿 Z 送进、
//      joints.nozzles [] 上下栅喷口为固定密集阵列(InstancedMesh,不再逐枚摆动)、
//      joints.liftScrew {screws[4], nuts[4], motors[4]} 丝杆升降机组(T-084)。
import * as THREE from 'three';
import { QUENCH } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化
import { brushedMetal, paintedMetal, glassMaterial } from '../materials.js'; // T-021 材质库
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质(T-024:接入全厂材质库,替换原平铺 MeshStandardMaterial) ----------
function createMaterials() {
  const q = QUENCH;
  return {
    body: paintedMetal({ color: q.frame.body, roughness: 0.5 }), // 栅体/框架(烤漆金属)
    leg: paintedMetal({ color: q.frame.leg, roughness: 0.55 }), // 立柱(烤漆深钢灰)
    steel: brushedMetal({ color: q.lower.color }), // 栅箱(拉丝不锈钢)
    nozzle: brushedMetal({ color: q.nozzle.color, roughness: 0.28, repeat: 2 }), // 喷嘴(拉丝亮)
    nozzlePlate: brushedMetal({ color: q.nozzle.plate, roughness: 0.35, repeat: 1 }), // 铝制喷咀板(模具成型铝)
    roller: new THREE.MeshStandardMaterial({ color: q.roller.color, roughness: 0.7 }), // 陶瓷辊(米白陶瓷)
    fan: paintedMetal({ color: q.fan.color, roughness: 0.45 }), // 风机箱(工业蓝烤漆)
    housing: brushedMetal({ color: q.fan.housing }), // 风筒(拉丝不锈钢)
    blade: brushedMetal({ color: q.fan.blade, roughness: 0.6, repeat: 1 }), // 叶轮/格栅/把手(深灰)
    cabinet: paintedMetal({ color: q.fan.cabinet, roughness: 0.55 }), // 变频柜(烤漆)
    duct: brushedMetal({ color: q.duct.color }), // 风管(拉丝不锈钢)
    flange: brushedMetal({ color: 0x7c8a96, roughness: 0.35 }), // 法兰环(深钢灰)
    stripe: new THREE.MeshStandardMaterial({ color: q.duct.stripe, metalness: 0.3, roughness: 0.5 }), // 警示黄标识环
    deflector: (() => { const m = brushedMetal({ color: q.deflector.color, roughness: 0.4, repeat: 1 }); m.side = THREE.DoubleSide; return m; })(), // 导流风板(拉丝不锈钢,双面可见)
    glass: glassMaterial({ color: q.glass.color, opacity: 0.5 }), // 急冷玻璃(高光)
  };
}

// ---------- 变频器数显面板纹理(黑底绿字,数码管风格,单例缓存) ----------
let _vfdTex = null;
function makeVfdTexture() {
  if (_vfdTex) return _vfdTex;
  const w = 256, h = 200;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  // 面板底(深灰塑料)
  ctx.fillStyle = '#2b2f33';
  ctx.fillRect(0, 0, w, h);
  // 屏幕区(黑底)
  ctx.fillStyle = '#0a0e12';
  ctx.fillRect(16, 16, w - 32, 96);
  // 小字(去品牌化:仅品类文字)
  ctx.fillStyle = '#8a949c';
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('变频器 VFD', w / 2, 40);
  // 大字频率(数码绿)
  ctx.fillStyle = '#3dff8a';
  ctx.font = 'bold 62px monospace';
  ctx.fillText('50.0', w / 2 - 14, 84);
  ctx.font = 'bold 28px monospace';
  ctx.fillText('Hz', w / 2 + 86, 84);
  // 状态灯(绿)
  ctx.fillStyle = '#3dff8a';
  ctx.beginPath();
  ctx.arc(42, 140, 9, 0, Math.PI * 2);
  ctx.fill();
  // 按钮 ×4
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#4a5056';
    ctx.beginPath();
    ctx.arc(78 + i * 38, 168, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _vfdTex = tex;
  return tex;
}

// ---------- 去品牌化铭牌纹理(深蓝灰底 + 主题橙条 + 白字,单例缓存) ----------
let _npTex = null;
function makeNameplateTexture() {
  if (_npTex) return _npTex;
  const w = 512, h = 96;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2c3a48'; // 深蓝灰底
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e0852f'; // 主题橙条(左)
  ctx.fillRect(0, 0, 10, h);
  ctx.fillStyle = '#ffffff'; // 白字
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(QUENCH.fan.nameplate, 30, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _npTex = tex;
  return tex;
}

// ---------- ① 输送辊道(InstancedMesh:陶瓷辊 ×N 同步滚动) ----------
// 性能:陶瓷辊 r.count 根合 1 InstancedMesh,主循环 rotation.x 单赋值
function addRollers(group, mats) {
  const f = QUENCH.frame;
  const r = QUENCH.roller;
  const g = new THREE.Group();
  g.name = '输送辊道(急冷段 InstancedMesh)';
  const im = createRollerInstanced({
    r: r.r, len: r.len, count: r.count,
    gap: r.gap, start: -(r.count - 1) * r.gap / 2,
    topY: f.topY, axis: 'x', mat: mats.roller, segments: 10,
  });
  g.add(im);
  group.add(g);
  return im;
}

// ---------- 喷嘴阵列(合金喷嘴板,InstancedMesh 密集规则阵列) ----------
// dir: 1 = 喷口朝上(下栅吹上)/ -1 = 喷口朝下(上栅吹下)
// 真实风栅:喷嘴为铝制喷咀板上"梅花形错位密排"的小喷孔(孔径 3~6mm、
// 距玻璃面 45~50mm);此处以细锥体实例阵列等效表达,InstancedMesh 控 mesh。
const _nzDummy = new THREE.Object3D();
function buildNozzleIM(mat, grid, faceY, dir) {
  const geo = new THREE.ConeGeometry(grid.r, grid.len, 8);
  const im = new THREE.InstancedMesh(geo, mat, grid.cols * grid.rows);
  im.name = '喷嘴阵列(合金喷嘴板)';
  im.castShadow = false;
  im.receiveShadow = false;
  im.frustumCulled = false; // 实例散布,避免整体误剔除
  const dx = grid.cols > 1 ? (2 * grid.xHalf) / (grid.cols - 1) : 0;
  const dz = grid.rows > 1 ? (2 * grid.zHalf) / (grid.rows - 1) : 0;
  const yTip = dir > 0 ? faceY + 0.03 + grid.len / 2 : faceY - 0.03 - grid.len / 2;
  let i = 0;
  for (let iz = 0; iz < grid.rows; iz++) {
    const z = -grid.zHalf + iz * dz + (iz % 2 ? dz * 0.5 : 0); // 梅花形错位(奇偶行半距)
    for (let ix = 0; ix < grid.cols; ix++) {
      const x = -grid.xHalf + ix * dx;
      _nzDummy.position.set(x, yTip, z);
      _nzDummy.rotation.set(dir > 0 ? 0 : Math.PI, 0, 0); // 锥尖指向玻璃
      _nzDummy.updateMatrix();
      im.setMatrixAt(i++, _nzDummy.matrix);
    }
  }
  im.instanceMatrix.needsUpdate = true;
  return im;
}

// ---------- 分风栅段间连接位置(纯函数,供建模与守卫复用)----------
// 相邻子栅端面接缝中心的 z 坐标(子栅沿 Z 依次排布,间距 = 子栅长 + 缝隙)
export function plenumJointZs(len, subCount, subGap) {
  const subLen = (len - (subCount - 1) * subGap) / subCount;
  const out = [];
  for (let i = 0; i < subCount - 1; i++) {
    out.push(-len / 2 + i * (subLen + subGap) + subLen + subGap / 2);
  }
  return out;
}

// ---------- 分风栅(若干并联子栅箱 + 段间法兰/拉紧杆 + 侧封板 + 铝制喷咀板 + 喷嘴阵列) ----------
// 依据真实风栅(港信/北玻):上下风栅各由若干"分风栅"并联而成,栅之间留
// 缝隙和滑道(碎玻璃沿滑道缝隙落至地面,便于维护);栅面为模具成型铝制喷咀板。
// 依据 CN112028464A(急冷段风栅组件):相邻风栅组件间以垫块/角钢法兰定位,
// 拉紧杆沿 Z 整体贯穿锁紧防倾斜;两侧侧封板上端设导风斜角。
// dir: 1 = 下栅(面朝上)/ -1 = 上栅(面朝下)
function buildPlenum(group, mats, cfg, dir) {
  const f = QUENCH.frame;
  const pj = QUENCH.plenumJoint;
  const subLen = (cfg.len - (cfg.subCount - 1) * cfg.subGap) / cfg.subCount;
  for (let i = 0; i < cfg.subCount; i++) {
    const z = -cfg.len / 2 + subLen / 2 + i * (subLen + cfg.subGap);
    const box = mesh(new THREE.BoxGeometry(f.wid, cfg.h, subLen), mats.steel);
    box.position.set(0, dir > 0 ? cfg.faceY - cfg.h / 2 : cfg.faceY + cfg.h / 2, z);
    box.name = dir > 0 ? '下分风栅' : '上分风栅';
    group.add(box);
  }
  // —— 分风栅段间连接(第 1 轮拟真度):连接法兰 + 贯穿拉紧杆 + 侧封板(导风斜角)——
  const boxCY = dir > 0 ? cfg.faceY - cfg.h / 2 : cfg.faceY + cfg.h / 2;
  for (const jz of plenumJointZs(cfg.len, cfg.subCount, cfg.subGap)) {
    // 段间连接法兰(角钢框:竖边 ×2 + 横边 ×2,落在栅间缝隙内并略包住端面)
    for (const sx of [-1, 1]) {
      const v = mesh(new THREE.BoxGeometry(pj.flangeOut, cfg.h + pj.flangeW * 2, pj.flangeT), mats.flange);
      v.name = '分风栅段间连接法兰';
      v.position.set(sx * (f.wid / 2 + pj.flangeOut / 2 - 0.008), boxCY, jz);
      group.add(v);
    }
    for (const sy of [-1, 1]) {
      const h = mesh(new THREE.BoxGeometry(f.wid + (pj.flangeOut - 0.008) * 2, pj.flangeW, pj.flangeT), mats.flange);
      h.name = '分风栅段间连接法兰';
      h.position.set(0, boxCY + sy * (cfg.h / 2 + pj.flangeW / 2 - 0.008), jz);
      group.add(h);
    }
  }
  // 贯穿拉紧杆 ×2(沿 Z 贯穿全部分风栅,两端锁紧螺母;CN112028464A 拉紧杆)
  for (const sx of [-1, 1]) {
    const rod = mesh(new THREE.CylinderGeometry(pj.tieRodR, pj.tieRodR, cfg.len + 0.06, 10), mats.steel, { castShadow: false });
    rod.name = '分风栅拉紧杆';
    rod.rotation.x = Math.PI / 2;
    rod.position.set(sx * (f.wid / 2 + pj.tieRodX), boxCY, 0);
    group.add(rod);
    for (const sz of [-1, 1]) {
      const nut = mesh(new THREE.CylinderGeometry(pj.nutR, pj.nutR, pj.nutH, 6), mats.flange, { castShadow: false });
      nut.name = '拉紧杆锁紧螺母';
      nut.rotation.x = Math.PI / 2;
      nut.position.set(sx * (f.wid / 2 + pj.tieRodX), boxCY, sz * (cfg.len / 2 + 0.05));
      group.add(nut);
    }
  }
  // 侧封板(栅箱 X 两侧外端封板)+ 上缘导风斜角折边(CN112028464A 侧封板上端导风斜角)
  const sideTop = boxCY + (cfg.h + pj.sideH) / 2;
  for (const sx of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(pj.sideT, cfg.h + pj.sideH, cfg.len), mats.steel);
    side.name = '分风栅侧封板';
    side.position.set(sx * (f.wid / 2 + pj.sideT / 2), boxCY, 0);
    group.add(side);
    const chamfer = mesh(new THREE.BoxGeometry(pj.chamferW, pj.chamferT, cfg.len), mats.flange);
    chamfer.name = '侧封板导风斜角';
    chamfer.rotation.z = sx * pj.chamferTilt;
    chamfer.position.set(
      sx * (f.wid / 2 + pj.sideT / 2 + (pj.chamferW / 2) * Math.cos(pj.chamferTilt)),
      sideTop + (pj.chamferW / 2) * Math.sin(pj.chamferTilt),
      0
    );
    group.add(chamfer);
  }
  // 铝制喷咀板(薄板,覆盖全幅,模具成型铝)
  const plate = mesh(new THREE.BoxGeometry(f.wid, 0.03, cfg.len), mats.nozzlePlate);
  plate.position.set(0, cfg.faceY + (dir > 0 ? 0.015 : -0.015), 0);
  plate.name = '铝制喷咀板';
  group.add(plate);
  // 密集喷嘴 InstancedMesh(锥尖指向玻璃)
  const im = buildNozzleIM(mats.nozzle, cfg.grid, cfg.faceY, dir);
  group.add(im);
}

// ---------- ② 下风栅(固定:分风栅并联 + 铝制喷咀板 + 密集喷嘴) ----------
function addLowerGrid(group, mats) {
  const f = QUENCH.frame;
  const lw = QUENCH.lower;
  const nz = QUENCH.nozzle;
  const g = new THREE.Group();
  g.name = '下风栅(固定,分风栅并联)';

  buildPlenum(g, mats, {
    h: lw.h, faceY: lw.topY, len: f.len - 0.4,
    subCount: lw.subCount, subGap: lw.subGap,
    grid: { r: nz.r, len: nz.len, cols: nz.cols, rows: nz.rows, xHalf: nz.xHalf, zHalf: nz.zHalf },
  }, 1);

  group.add(g);
  return []; // 喷口为固定密集阵列,不再逐枚摆动
}

// ---------- ③ 上风栅(可动:分风栅并联 + 铝制喷咀板 + 密集喷嘴 + 四角蜗轮丝杆升降机) ----------
// T-084 升级:真实风栅"上下风刀距离精确调节"(兰迪 0.05mm / 碧海高低可单独调整)
// 由四角蜗轮丝杆升降机实现 —— 丝杆固定于顶梁(静态)、升降螺母套筒 + 顶置
// 蜗轮箱电机随上栅升降;丝杆上端露出段 = 调节余量(外露螺纹示意)。
function addUpperGrid(group, mats) {
  const f = QUENCH.frame;
  const up = QUENCH.upper;
  const nz = QUENCH.nozzle;
  const rig = QUENCH.rig;
  const ls = QUENCH.liftScrew;
  const g = new THREE.Group();
  g.name = '上风栅(可动,含升降螺母)';

  const gridLen = f.len - 0.4;
  // 分风栅并联 + 铝制喷咀板 + 密集喷嘴(随上栅整体升降)
  buildPlenum(g, mats, {
    h: up.h, faceY: up.baseY, len: gridLen,
    subCount: up.subCount, subGap: up.subGap,
    grid: { r: nz.r, len: nz.len, cols: nz.cols, rows: nz.rows, xHalf: nz.xHalf, zHalf: nz.zHalf },
  }, -1);
  // 四角蜗轮丝杆升降机:丝杆固定顶梁(静态,入 group)/ 螺母套筒 + 电机随上栅(入 g)
  const gridTop = up.baseY + up.h; // 上栅顶面 y≈1.58
  const beamBot = rig.postH - rig.beamH / 2 - 0.02; // 顶梁下沿 y≈2.17
  const screwBot = gridTop - 0.1; // 丝杆下端伸入栅箱少许(升降余量)
  const screwLen = beamBot - screwBot;
  const screwCY = (beamBot + screwBot) / 2;
  const nutCY = gridTop + ls.nutH / 2; // 螺母套筒中心(骑跨丝杆,随上栅)
  const motorCY = nutCY + ls.nutH / 2 + ls.motorH / 2; // 顶置蜗轮箱电机中心
  const screws = [];
  const nuts = [];
  const motors = [];
  const rx = f.wid / 2 - 0.15;
  const rz = gridLen / 2 - 0.25;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // 丝杆(静态,固定于顶梁下沿;外露段带密排螺纹环 = 调节余量)
      const screw = mesh(new THREE.CylinderGeometry(ls.r, ls.r, screwLen, 10), mats.steel, { castShadow: false });
      screw.name = '丝杆升降机丝杆';
      screw.position.set(sx * rx, screwCY, sz * rz);
      group.add(screw);
      screws.push(screw);
      for (let ty = screwBot + 0.06; ty < beamBot - 0.03; ty += ls.threadGap) {
        const ring = mesh(new THREE.CylinderGeometry(ls.r + 0.008, ls.r + 0.008, ls.threadT, 10), mats.steel, { castShadow: false });
        ring.position.set(sx * rx, ty, sz * rz);
        group.add(ring);
      }
      // 升降螺母套筒(随上栅升降,骑跨丝杆)
      const nut = mesh(new THREE.BoxGeometry(ls.nutW, ls.nutH, ls.nutD), mats.steel, { castShadow: false });
      nut.name = '丝杆升降螺母';
      nut.position.set(sx * rx, nutCY, sz * rz);
      g.add(nut);
      nuts.push(nut);
      // 顶置蜗轮箱电机(驱动丝杆,工业蓝烤漆)
      const motor = mesh(new THREE.CylinderGeometry(ls.motorR, ls.motorR, ls.motorH, 10), mats.fan, { castShadow: false });
      motor.name = '丝杆升降电机';
      motor.position.set(sx * rx, motorCY, sz * rz);
      g.add(motor);
      motors.push(motor);
    }
  }

  group.add(g);
  return { rig: g, liftScrew: { screws, nuts, motors } }; // 可动组(上栅 + 喷嘴 + 升降螺母整体升降)+ 丝杆机组供动画/探针
}

// ---------- ④ 可动框架(四角立柱 + 顶部框梁) ----------
function addRig(group, mats) {
  const rig = QUENCH.rig;
  const g = new THREE.Group();
  g.name = '可动框架(立柱 + 顶梁)';

  // 四角立柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.16, rig.postH, 0.16), mats.leg);
      post.position.set(sx * rig.postX, rig.postH / 2, sz * rig.postZ);
      g.add(post);
    }
  }
  // 顶部框梁(矩形,立柱顶相连):沿 X 两根(南北跨)+ 沿 Z 两根(东西跨)
  const y = rig.postH - rig.beamH / 2;
  const spanX = rig.postX * 2 - 0.16;
  const spanZ = rig.postZ * 2 - 0.16;
  for (const sz of [-1, 1]) {
    const beamX = mesh(new THREE.BoxGeometry(spanX, rig.beamH, 0.1), mats.leg);
    beamX.position.set(0, y, sz * rig.postZ);
    g.add(beamX);
  }
  for (const sx of [-1, 1]) {
    const beamZ = mesh(new THREE.BoxGeometry(0.1, rig.beamH, spanZ), mats.leg);
    beamZ.position.set(sx * rig.postX, y, 0);
    g.add(beamZ);
  }

  group.add(g);
}

// ---------- 通用环(沿 axis 轴放置的薄圆柱环:法兰/色环/抱箍) ----------
function addRing(group, mat, x, y, z, axis, rad, thick) {
  const ring = mesh(new THREE.CylinderGeometry(rad, rad, thick, 14), mat, { castShadow: false });
  if (axis === 'x') ring.rotation.z = Math.PI / 2; // 圆柱轴转至沿 X
  else if (axis === 'z') ring.rotation.x = Math.PI / 2; // 沿 Z
  ring.position.set(x, y, z);
  group.add(ring);
}

// ---------- 管端法兰环 + 警示黄标识色环(法兰在外侧、色环在内侧) ----------
function addPipeEnds(group, mats, axis, x, y, z) {
  const dp = QUENCH.duct;
  addRing(group, mats.flange, x, y, z, axis, dp.r + 0.045, dp.flange.t);
  addRing(group, mats.stripe, x, y, z, axis, dp.r + 0.02, 0.02);
}

// ---------- 风管沿程支架/吊架 ----------
// kind: 'ground' 落地立柱(下路水平管)/ 'beam' 顶梁吊杆(上路水平管)
function addBracket(group, mats, kind, x, y, z) {
  const dp = QUENCH.duct;
  const rig = QUENCH.rig;
  // 抱箍环(套在管外壁)
  addRing(group, mats.leg, x, y, z, 'y', dp.r + 0.025, 0.07);
  if (kind === 'ground') {
    // 落地立柱:管底 → 地面
    const post = mesh(new THREE.BoxGeometry(0.05, y - 0.035, 0.05), mats.leg, { castShadow: false });
    post.position.set(x, (y - 0.035) / 2, z);
    group.add(post);
  } else {
    // 顶梁吊杆:管顶 → 顶梁下沿
    const beamY = rig.postH - rig.beamH / 2 - 0.02;
    const rod = mesh(new THREE.CylinderGeometry(0.02, 0.02, beamY - y, 8), mats.leg, { castShadow: false });
    rod.position.set(x, (beamY + y) / 2, z);
    group.add(rod);
  }
}

// ---------- ⑤ 变频风机箱 ×2(东侧,轴流式:箱体细节 + 顶部风筒 + 叶轮) ----------
// 返回叶轮数组供动画(叶轮绕 Y 高速旋转,模拟风机运转)
function addFans(group, mats) {
  const f = QUENCH.fan;
  const g = new THREE.Group();
  g.name = '变频风机箱 ×2(T-024 细节)';
  const impellers = [];
  const vfdTex = makeVfdTexture(); // 变频器数显面板纹理(共享)
  const npTex = makeNameplateTexture(); // 去品牌化铭牌纹理(共享)

  for (const z of [f.z1, f.z2]) {
    // 风机箱体(工业蓝烤漆,立于东侧地面)
    const box = mesh(new THREE.BoxGeometry(f.w, f.h, f.d), mats.fan);
    box.position.set(f.x, f.h / 2, z);
    g.add(box);
    // 前门分缝线(门板轮廓:顶横线 + 中央竖线,深色凹槽)
    const lineMat = mats.blade;
    const topLine = mesh(new THREE.BoxGeometry(0.6, 0.012, 0.012), lineMat, { castShadow: false });
    topLine.position.set(f.x, f.h - 0.03, z + f.d / 2 + 0.006);
    g.add(topLine);
    const midLine = mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), lineMat, { castShadow: false });
    midLine.position.set(f.x + 0.06, f.h * 0.55, z + f.d / 2 + 0.006);
    g.add(midLine);
    // 散热格栅(前门顶部竖条 ×6,散热片造型)
    const v = f.vent;
    for (let i = 0; i < v.cols; i++) {
      const slat = mesh(new THREE.BoxGeometry(v.w, v.h, 0.014), lineMat, { castShadow: false });
      slat.position.set(f.x - f.w / 2 + 0.1 + v.gap * 0.5 + i * v.gap, v.y, z + f.d / 2 + 0.008);
      g.add(slat);
    }
    // 变频器数显面板(CanvasTexture 屏,贴前门上部偏左,自发光)
    const pn = f.panel;
    const panel = mesh(new THREE.PlaneGeometry(pn.w, pn.h), new THREE.MeshBasicMaterial({ map: vfdTex }));
    panel.position.set(f.x + pn.x, pn.y, z + f.d / 2 + 0.01);
    g.add(panel);
    // 前门把手(下部右侧小横条)
    const hd = f.handle;
    const handle = mesh(new THREE.BoxGeometry(hd.w, 0.022, 0.022), lineMat, { castShadow: false });
    handle.position.set(f.x + 0.2, hd.y, z + f.d / 2 + 0.008);
    g.add(handle);
    // 去品牌化铭牌(箱体东侧面,面朝外 +X)
    const np = mesh(new THREE.PlaneGeometry(0.5, 0.1), new THREE.MeshBasicMaterial({ map: npTex }));
    np.rotation.y = Math.PI / 2; // 默认 +Z 平面转至朝 +X
    np.position.set(f.x + f.w / 2 + 0.006, f.h * 0.52, z);
    g.add(np);
    // 顶部风筒(不锈钢,开口朝上出风)+ 加强箍 ×2(上下沿外凸环)
    const housing = mesh(new THREE.CylinderGeometry(f.housingR, f.housingR, f.housingH, 20), mats.housing, { castShadow: false });
    housing.position.set(f.x, f.h + f.housingH / 2, z);
    g.add(housing);
    addRing(g, mats.housing, f.x, f.h + f.housingH * 0.12, z, 'y', f.housingR + 0.02, f.ring.t);
    addRing(g, mats.housing, f.x, f.h + f.housingH * 0.88, z, 'y', f.housingR + 0.02, f.ring.t);
    // 顶置电机(风筒上方:电机座 + 顶部接线盒,深灰)
    const mt = f.motor;
    const motor = mesh(new THREE.CylinderGeometry(mt.r, mt.r, mt.h, 16), mats.blade, { castShadow: false });
    motor.position.set(f.x, f.h + f.housingH + mt.h / 2, z);
    g.add(motor);
    const jb = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.09), mats.blade, { castShadow: false });
    jb.position.set(f.x, f.h + f.housingH + mt.h + 0.04, z);
    g.add(jb);
    // 叶轮(轴 + 3 片桨叶,绕 Y 旋转;叶片在风筒内)
    const impeller = new THREE.Group();
    impeller.name = '风机叶轮';
    const shaft = mesh(new THREE.CylinderGeometry(0.05, 0.05, f.housingH + 0.06, 10), mats.blade, { castShadow: false });
    impeller.add(shaft);
    // T-195 整改:原叶片长边(impellerR*2 = 0.44)沿 **旋转轴 Y** 展开且无径向偏移,
    //   绕 Y 转不会让它向外张开 —— 3 片板全叠在轴心成"竖立三棱柱",且 0.44 > 风筒高
    //   0.30,上下各戳出 0.07m。改为 cooling-tower/air-station 的标准范式:
    //   叶片长边沿径向 X + 径向偏移 + 绕 Y 均布 + 安装角倾斜。
    const pitch = Number.isFinite(f.bladePitch) ? f.bladePitch : 0.42; // 安装角(≈24°,向下压风)
    for (let i = 0; i < f.bladeCount; i++) {
      const blade = mesh(new THREE.BoxGeometry(f.impellerR * 0.85, 0.02, 0.12), mats.blade, { castShadow: false });
      blade.position.set(f.impellerR * 0.5, 0, 0); // 径向偏移:叶根 ≈ 轮毂 → 叶尖 ≈ 0.2
      blade.rotation.x = pitch; // 绕径向轴倾斜 → 旋转时沿 Y 压风
      const pivot = new THREE.Group(); // 均布臂:只负责绕 Y 转到第 i 个方位
      pivot.rotation.y = (i / f.bladeCount) * Math.PI * 2;
      pivot.add(blade);
      impeller.add(pivot);
    }
    impeller.position.set(f.x, f.h + f.housingH / 2, z);
    g.add(impeller);
    impellers.push(impeller);
  }
  // 变频柜(风机旁,独立落地柜:柜门分缝线 + 顶部绿色运行指示灯)
  const cabX = f.x;
  const cabZ = f.z2 + 1.1;
  const cab = mesh(new THREE.BoxGeometry(0.6, 1.5, 0.5), mats.cabinet);
  cab.position.set(cabX, 0.75, cabZ);
  g.add(cab);
  for (const dx of [-0.09, 0.09]) {
    const line = mesh(new THREE.BoxGeometry(0.008, 1.2, 0.012), mats.blade, { castShadow: false });
    line.position.set(cabX + dx, 0.8, cabZ + 0.26);
    g.add(line);
  }
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x39ff8a, emissiveIntensity: 1.4 });
  const led = mesh(new THREE.SphereGeometry(0.03, 10, 8), ledMat, { castShadow: false });
  led.position.set(cabX + 0.1, 1.36, cabZ + 0.26);
  g.add(led);

  group.add(g);
  return impellers;
}

// ---------- ⑥ 风管(下路水平接入下栅;上路经顶梁下接入上栅;含法兰/色环/支架) ----------
function addDucts(group, mats) {
  const f = QUENCH.frame;
  const fw = QUENCH.fan;
  const dp = QUENCH.duct;
  const up = QUENCH.upper;
  const lw = QUENCH.lower;
  const rig = QUENCH.rig;
  const g = new THREE.Group();
  g.name = '风管(上下两路,T-024 法兰/色环/支架)';

  const r = dp.r;
  const xFanWall = fw.x - fw.w / 2; // 风机箱西壁
  const xGridEdge = f.wid / 2; // 栅体东端
  const ductMat = mats.duct;
  // MP-05 蝶阀建模(阀体 + 手轮:真实风栅分段独立进风,每路蝶阀分区调风)
  const valveCfg = dp.valve;
  function addValve(px, py, pz, axis) {
    const v = new THREE.Group();
    v.name = '进风蝶阀(MP-05)';
    const bodyMat = new THREE.MeshStandardMaterial({ color: valveCfg.color, metalness: 0.6, roughness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: valveCfg.wheel, metalness: 0.3, roughness: 0.5 });
    const body = mesh(new THREE.CylinderGeometry(valveCfg.bodyR, valveCfg.bodyR, valveCfg.bodyW, 14), bodyMat);
    if (axis === 'x') body.rotation.z = Math.PI / 2;
    v.add(body);
    // 手轮(阀体侧面,垂直于管轴伸出轮杆)
    const stem = mesh(new THREE.CylinderGeometry(0.012, 0.012, valveCfg.bodyR + 0.06, 8), bodyMat, { castShadow: false });
    stem.rotation.z = Math.PI / 2;
    stem.position.x = valveCfg.bodyW / 2 + (valveCfg.bodyR + 0.06) / 2;
    v.add(stem);
    const wheel = mesh(new THREE.TorusGeometry(valveCfg.wheelR, 0.014, 8, 18), wheelMat);
    wheel.position.x = valveCfg.bodyW / 2 + valveCfg.bodyR + 0.06;
    wheel.rotation.y = Math.PI / 2;
    v.add(wheel);
    // 整组按管轴定向:x 路阀体沿 X(默认已对),y 路竖管阀体沿 Y
    if (axis === 'y') {
      v.rotation.z = -Math.PI / 2; // 管轴沿 Y:阀体圆柱轴 Y,手轮朝 +X
    }
    v.position.set(px, py, pz);
    return v;
  }

  // —— 下风路:风机 A(z1)西壁 → 水平管(y = 下栅中心高)接入下栅东端
  const lowY = lw.topY - lw.h / 2; // 下栅体中心高 0.64
  const lenLow = xFanWall - xGridEdge + 0.2;
  const ductLow = mesh(new THREE.CylinderGeometry(r, r, lenLow, 12), ductMat, { castShadow: false });
  ductLow.rotation.z = Math.PI / 2; // 圆柱轴转至沿 X
  const lowCX = (xFanWall + xGridEdge) / 2 - 0.1;
  ductLow.position.set(lowCX, lowY, fw.z1);
  g.add(ductLow);
  addPipeEnds(g, mats, 'x', lowCX - lenLow / 2, lowY, fw.z1); // 西端(贴风机壁)
  addPipeEnds(g, mats, 'x', lowCX + lenLow / 2, lowY, fw.z1); // 东端(接下栅)
  addBracket(g, mats, 'ground', lowCX, lowY, fw.z1); // 落地支架(中段)
  g.add(addValve(lowCX, lowY, fw.z1, 'x')); // MP-05 下路蝶阀(管段中段)

  // —— 上风路:风机 B(z2)顶部风筒 → 竖管 → 顶梁下水平管 → 竖管接入上栅顶
  const fanTop = fw.h + fw.housingH; // 风筒顶 y≈1.4
  const elbowY = rig.postH - 0.4; // 顶梁下水平管高度(≈1.85)
  const upTop = up.baseY + up.h; // 上栅顶面 y≈1.58
  // 竖管 1(风机 B 风筒顶 → 水平管)
  const lenV1 = elbowY - fanTop;
  const v1 = mesh(new THREE.CylinderGeometry(r, r, lenV1, 12), ductMat, { castShadow: false });
  v1.position.set(fw.x, (elbowY + fanTop) / 2, fw.z2);
  g.add(v1);
  addPipeEnds(g, mats, 'y', fw.x, fanTop + 0.01, fw.z2); // 下端(风筒口)
  addPipeEnds(g, mats, 'y', fw.x, elbowY - 0.01, fw.z2); // 上端(接弯头)
  g.add(addValve(fw.x, (fanTop + elbowY) / 2, fw.z2, 'y')); // MP-05 上路竖管蝶阀
  // 弯头节点 1(竖管 → 水平管)
  const kn1 = mesh(new THREE.SphereGeometry(r * 1.15, 10, 8), ductMat, { castShadow: false });
  kn1.position.set(fw.x, elbowY, fw.z2);
  g.add(kn1);
  // 水平管(沿 X,顶梁下,风机 → 上栅东端上方)
  const lenH1 = fw.x - xGridEdge + 0.2;
  const h1 = mesh(new THREE.CylinderGeometry(r, r, lenH1, 12), ductMat, { castShadow: false });
  h1.rotation.z = Math.PI / 2; // 圆柱轴转至沿 X
  const hCX = (fw.x + xGridEdge) / 2 - 0.1;
  h1.position.set(hCX, elbowY, fw.z2);
  g.add(h1);
  addPipeEnds(g, mats, 'x', hCX - lenH1 / 2, elbowY, fw.z2); // 西端(贴风机)
  addPipeEnds(g, mats, 'x', hCX + lenH1 / 2, elbowY, fw.z2); // 东端(弯头处)
  addBracket(g, mats, 'beam', hCX - 0.25, elbowY, fw.z2); // 吊架 1
  addBracket(g, mats, 'beam', hCX + 0.25, elbowY, fw.z2); // 吊架 2
  // 弯头节点 2(水平管 → 竖管 2)
  const kn2 = mesh(new THREE.SphereGeometry(r * 1.15, 10, 8), ductMat, { castShadow: false });
  kn2.position.set(xGridEdge - 0.02, elbowY, fw.z2);
  g.add(kn2);
  // 竖管 2(水平管 → 上栅顶面东端,短段仅加色环避免穿栅)
  const lenV2 = elbowY - upTop;
  const v2 = mesh(new THREE.CylinderGeometry(r, r, lenV2, 12), ductMat, { castShadow: false });
  v2.position.set(xGridEdge - 0.02, (elbowY + upTop) / 2, fw.z2);
  g.add(v2);
  addRing(g, mats.stripe, xGridEdge - 0.02, upTop + 0.02, fw.z2, 'y', r + 0.02, 0.02); // 下端色环(贴上栅顶)

  group.add(g);
}

// ---------- ⑦ 急冷玻璃(演示工件,沿 Z 连续送进循环) ----------
function addGlass(group, mats) {
  const f = QUENCH.frame;
  const gl = QUENCH.glass;
  const g = new THREE.Group();
  g.name = '急冷玻璃(送进)';

  const sheet = mesh(new THREE.BoxGeometry(gl.wid, 0.015, gl.len), mats.glass, { castShadow: false });
  sheet.name = '急冷玻璃片';
  sheet.position.set(0, f.topY + 0.008, 0);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- ⑧ 导流风板(T-081 真实性改进:真实风栅标配) ----------
// 依据:北玻专利 CN203668219U「玻璃钢化设备冷却风栅的导流板装置」+
// 兰迪/新意达资料 —— 位于加热炉与风栅段之间、辊道上下侧;弧形导流板
// 阻挡高压急冷气流倒灌炉膛并引导气流方向;上导流板经提升板随上风栅
// 升降(挂 upper.rig 组内,天然随上栅升降动画联动)。
// 几何:上半球壳(SphereGeometry θ=0..π/2)rotateX(π/2) 后凸面朝 +Z
//      (风栅侧,导流)、开口朝 -Z(炉口侧,挡风)。返回 {up, lo} 供探针。
function addDeflectors(group, mats, upper) {
  const f = QUENCH.frame;
  const df = QUENCH.deflector;
  const geo = new THREE.SphereGeometry(df.r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  geo.rotateX(Math.PI / 2); // 凸面朝 +Z(风栅侧)/ 开口朝 -Z(炉口侧)
  // 上导流板:玻璃面上方,挂上风栅组(随上栅升降调节)
  const up = mesh(geo.clone(), mats.deflector, { castShadow: false });
  up.name = '上导流风板(随上栅升降)';
  up.position.set(0, df.upperY, -(f.len / 2 - df.zOff));
  upper.rig.add(up);
  // 下导流板:玻璃面下方(辊道下侧),固定
  const lo = mesh(geo, mats.deflector, { castShadow: false });
  lo.name = '下导流风板(固定)';
  lo.position.set(0, df.lowerY, -(f.len / 2 - df.zOff));
  group.add(lo);
  return { up, lo };
}

// ---------- 入口:构建风栅急冷段 ----------
export function createQuenchSection(scene) {
  const q = QUENCH;
  const root = new THREE.Group();
  root.name = '风栅急冷段';
  const mats = createMaterials();

  const rollers = addRollers(root, mats);
  const lowerNozzles = addLowerGrid(root, mats);
  const upper = addUpperGrid(root, mats);
  addRig(root, mats);
  const fans = addFans(root, mats);
  addDucts(root, mats);
  const glass = addGlass(root, mats);
  const deflectors = addDeflectors(root, mats, upper); // T-081 导流风板(上随上栅)
  // S3 建模真实性:操作侧附件(真实急冷段配就地操作台,操作员在此设定风压/风机频率)
  // 落位栅体西侧(x=-2.8,与钢化炉操作台同侧成列;地面层实测空置)
  if (q.operator && q.operator.enabled !== false) {
    const oc = q.operator;
    const console1 = createOperatorConsole({ label: '急冷段', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '急冷段', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(q.pos.x, 0, q.pos.z);
  if (q.pos.ry) root.rotation.y = q.pos.ry;

  scene.add(root);
  return {
    root,
    joints: {
      upperRig: upper.rig, // 上风栅升降
      fans, // 叶轮旋转
      rollers, // 辊滚动
      glass, // 玻璃送进
      nozzles: [], // 喷口为固定密集阵列(InstancedMesh),不再逐枚摆动
      deflectors, // T-081 导流风板 {up, lo}(上随上栅升降)
      liftScrew: upper.liftScrew, // T-084 蜗轮丝杆升降机 {screws[4], nuts[4], motors[4]}
    },
  };
}
