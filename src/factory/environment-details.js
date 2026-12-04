// 厂区环境细节(T-031):厂内照明灯架 / 管线桥架 / 除尘管道
// 设计:
//   ① 厂内照明:工矿灯(吊杆 + 上大下小圆台灯罩 + 自发光灯芯)挂于屋架下弦(底面 11.79)下方 ——
//      中轴列(钢化线上方)沿 X 每 8m 一盏、奇偶交替偏移 z=±7;西区列(切割/磨边/中空线上方)
//      挂 x=-36 屋架沿 Z 布置;均避开屋脊中柱(z=0)与天窗采光带(z=±8);
//   ② 管线桥架:槽式桥架(镀锌拉丝槽体:底板 + 两侧翻边 + 槽内彩色动力/控制/信号电缆),
//      南墙内侧沿 X 通长 + 西墙内侧沿 Z 通长,横担支架沿柱列侧装(y≈7,不挡设备与参观视线);
//   ③ 除尘管道:磨边机/切割机/中空除膜机顶部支管 → 西墙内侧主管(沿 Z,y≈4.5,
//      室内段南至 z=30 覆盖中空线)→ 穿北墙 → 室外袋式除尘器(箱体 + 顶部排风管/
//      烟囱帽 + 灰斗 + 支腿 + 中文铭牌);拐角用直角方弯接头;支管水平段设风管清扫孔
//      (GB50435-2016 14.4.11),T-115 完善接入中空线除膜机既有集尘管。
// 材质:桥架/管道/法兰/支架走 T-021 材质库,灯芯自发光式(MeshStandardMaterial emissive,支持脉动动画)。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
// 本轮仅补溯源注释,不改几何。官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置(相邻
//   2 个安全出口最近边缘水平距离≥5m);3.7.2 每个防火分区安全出口不应少于 2 个(强制性
//   条文);3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散门最小净宽≥0.90m、
//   疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 本模块定位:**环境细节层**(井盖/路缘/绿化带/减速带/警示桩等小件),其中减速带、警示桩、
//   路缘警示涂装依 GB 2894-2025 取**黄黑**对比(黄=警告,黑为对比色)。

import * as THREE from 'three';
import { ENVDETAILS } from '../config/factory-layout.js';
import { brushedMetal, paintedMetal, plasticMaterial } from './materials.js';

// ---------- 数值序列生成工具(含端点,闭区间) ----------
function range(from, to, step) {
  const out = [];
  for (let v = from; v <= to + 1e-6; v += step) out.push(v);
  return out;
}

// ---------- ① 厂内照明:工矿灯(挂屋架下弦) ----------
// 返回灯芯材质(供 main.js 做强度脉动动画)
function addWorkLights(group) {
  const L = ENVDETAILS.light;
  const g = new THREE.Group();
  g.name = '厂内照明灯架';
  const rodMat = brushedMetal();
  const hoodMat = plasticMaterial({ color: L.hoodColor });
  // 灯芯:暖白自发光(emissive 强光),共用同一材质实例 → 动画一处控制全厂灯具同步微呼吸
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0x3a2c14,
    emissive: new THREE.Color(L.glowWarm),
    emissiveIntensity: L.glowBase,
    roughness: 0.4,
    envMapIntensity: 0.3,
  });
  // 几何(所有灯共享,降低内存)
  const rodGeo = new THREE.CylinderGeometry(L.rodR, L.rodR, L.rodH, 8);
  const hoodGeo = new THREE.CylinderGeometry(L.hoodR, L.hoodR * 0.78, L.hoodH, 20);
  const bulbGeo = new THREE.CylinderGeometry(L.bulbR, L.bulbR, 0.02, 20);

  const mk = (x, z) => {
    const lamp = new THREE.Group();
    lamp.name = '工矿灯';
    lamp.position.set(x, L.chordY, z); // 组原点 = 下弦挂点
    const rod = new THREE.Mesh(rodGeo, rodMat); // 吊杆(下弦 → 灯罩顶)
    rod.position.y = -L.rodH / 2;
    rod.castShadow = true;
    lamp.add(rod);
    const hood = new THREE.Mesh(hoodGeo, hoodMat); // 灯罩(上大下小,罩口朝下)
    hood.position.y = -L.rodH - L.hoodH / 2;
    hood.castShadow = true;
    lamp.add(hood);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat); // 发光芯(灯罩口内,朝下照)
    bulb.name = '灯芯';
    bulb.position.y = -L.rodH - L.hoodH + 0.012;
    lamp.add(bulb);
    g.add(lamp);
  };
  // 中轴列(钢化线上方,奇偶交替 z=±laneZ)
  const ax = L.axis;
  range(ax.from, ax.to, ax.step).forEach((x, i) => {
    mk(x, i % 2 === 0 ? ax.laneZ : -ax.laneZ);
  });
  // 西区列(切割/磨边/中空线上方,沿 Z,滤掉中柱位置 z=0)
  const wx = L.west;
  range(wx.from, wx.to, wx.step)
    .filter((z) => Math.abs(z) > 0.5)
    .forEach((z) => mk(wx.x, z));
  group.add(g);
  return bulbMat;
}

// ---------- ② 管线桥架(槽式,柱列侧装) ----------
function addCableTrays(group) {
  const T = ENVDETAILS.tray;
  const g = new THREE.Group();
  g.name = '管线桥架';
  const trayMat = brushedMetal({ color: T.color, repeat: 2 }); // 镀锌拉丝槽体
  const cableMats = T.cables.map((c) => plasticMaterial({ color: c.color, roughness: 0.6 }));

  // 槽体节(底板 + 两侧翻边),沿轴延伸
  const mkSection = (axis, len, cx, cz) => {
    const seg = new THREE.Group();
    if (axis === 'x') {
      seg.add(new THREE.Mesh(new THREE.BoxGeometry(len, T.t, T.w), trayMat)); // 底板
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(len, T.h, T.t), trayMat); // 翻边
        rim.position.set(0, T.t / 2 + T.h / 2 - T.t, s * (T.w / 2 - T.t / 2));
        seg.add(rim);
      }
    } else {
      seg.add(new THREE.Mesh(new THREE.BoxGeometry(T.w, T.t, len), trayMat));
      for (const s of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(T.t, T.h, len), trayMat);
        rim.position.set(s * (T.w / 2 - T.t / 2), T.t / 2 + T.h / 2 - T.t, 0);
        seg.add(rim);
      }
    }
    seg.position.set(cx, T.y, cz);
    g.add(seg);
  };
  // 横担支架(固定端在柱面,伸展到槽体底)
  const mkBracket = (brkAxis, brkLen, px, pz) => {
    const br = brkAxis === 'x'
      ? new THREE.Mesh(new THREE.BoxGeometry(brkLen, 0.06, 0.06), trayMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, brkLen), trayMat);
    br.position.set(px, T.y, pz);
    br.castShadow = true;
    g.add(br);
  };

  for (const run of T.runs) {
    const isX = run.axis === 'x';
    const len = run.to - run.from;
    const segs = range(run.from, run.to, run.seg); // 节端点(支架位)
    // 槽体节(每节中心)
    for (let i = 0; i < segs.length - 1; i++) {
      const c = (segs[i] + segs[i + 1]) / 2;
      mkSection(run.axis, run.seg, isX ? c : run.fixed, isX ? run.fixed : c);
    }
    // 横担支架(节端点,托住槽体)
    for (const s of segs) {
      if (isX) mkBracket(run.brkAxis, run.brkLen, s, (run.brkAt + run.fixed) / 2);
      else mkBracket(run.brkAxis, run.brkLen, (run.brkAt + run.fixed) / 2, s);
    }
    // 槽内电缆(整段通长,红/蓝/黄 3 根)
    for (let ci = 0; ci < T.cables.length; ci++) {
      const off = (ci - 1) * 0.09; // 沿槽宽方向并排
      const cable = new THREE.Mesh(
        new THREE.CylinderGeometry(T.cableR, T.cableR, len, 8),
        cableMats[ci]
      );
      if (isX) {
        cable.rotation.z = Math.PI / 2; // 圆柱沿 Y → 绕 Z 转 90° 沿 X
        cable.position.set(0, T.y - 0.02, off);
      } else {
        cable.rotation.x = Math.PI / 2; // 绕 X 转 90° 沿 Z
        cable.position.set(off, T.y - 0.02, 0);
      }
      g.add(cable);
    }
  }
  group.add(g);
}

// ---------- ③ 除尘管道(支管 → 西墙主管 → 北墙外袋式除尘器) ----------
function addDustDucts(group) {
  const D = ENVDETAILS.duct;
  const g = new THREE.Group();
  g.name = '除尘管道';
  const pipeMat = paintedMetal({ color: D.pipeColor });
  const flangeMat = brushedMetal();
  const bandMat = paintedMetal({ color: D.bandColor });
  const V = {
    y: new THREE.Vector3(0, 1, 0),
    z: new THREE.Vector3(0, 0, 1),
  };

  // 管道圆柱(默认沿 Y,经四元数旋转到 dir 方向)
  const mkPipe = (r, len, mat, x, y, z, dir, shadow) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), mat);
    m.position.set(x, y, z);
    if (dir) {
      m.quaternion.setFromUnitVectors(V.y, dir);
    }
    if (shadow) m.castShadow = true;
    g.add(m);
    return m;
  };
  // 法兰/色环(Torus 默认环面法线 Z,旋转到 dir;mat 传法兰或色环材质)
  const mkRing = (r, wTube, x, y, z, dir, mat = flangeMat) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r + wTube, 0.028, 8, 20), mat);
    m.position.set(x, y, z);
    if (dir) m.quaternion.setFromUnitVectors(V.z, dir);
    g.add(m);
  };
  // 分段铺设(带法兰/色环),dir 为走向单位向量
  const lay = (r, pts, dir, opt = {}) => {
    // pts: 端点数组 [p0, p1, ...];每段端点加法兰,色环可选段中心
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = a.distanceTo(b);
      const c = a.clone().add(b).multiplyScalar(0.5);
      mkPipe(r, len, pipeMat, c.x, c.y, c.z, dir, true);
      if (i === 0) mkRing(r, D.flangeW, a.x, a.y, a.z, dir); // 首段起点法兰
      mkRing(r, D.flangeW, b.x, b.y, b.z, dir); // 段终点法兰(与下一段共享端点)
      if (opt.bandAt && opt.bandAt[i]) mkRing(r, D.bandW, c.x, c.y, c.z, dir, bandMat); // 段中心色环(蓝)
    }
  };

  // --- 主管(贴西墙内侧,沿 -Z) ---
  const mz = D.mainZ, wx0 = D.mainX, my = D.mainY;
  const mainPts = [];
  for (let z = mz[0]; z >= mz[1] - 1e-6; z -= 8) mainPts.push(new THREE.Vector3(wx0, my, z));
  // 色环:室内段 3 个(隔两段一处)
  const bandAt = {}; bandAt[1] = true; bandAt[3] = true; bandAt[5] = true;
  lay(D.mainR, mainPts, new THREE.Vector3(0, 0, -1), { bandAt });

  // --- 室外 z 段(出北墙) ---
  const oz0 = D.outZ;
  lay(D.mainR, [
    new THREE.Vector3(wx0, my, oz0[0]),
    new THREE.Vector3(wx0, my, oz0[1]),
  ], new THREE.Vector3(0, 0, -1));
  // 直角方弯接头(盖住 z 段 → x 段拐角)
  const elbow = new THREE.Mesh(new THREE.BoxGeometry(D.mainR * 3.2, D.mainR * 3.2, D.mainR * 3.2), pipeMat);
  elbow.position.set(wx0, my, oz0[1]);
  elbow.castShadow = true;
  g.add(elbow);
  // --- 室外 x 段(接除尘器西壁进风口) ---
  const ox0 = D.outX;
  lay(D.mainR, [
    new THREE.Vector3(ox0[0], my, oz0[1]),
    new THREE.Vector3(ox0[1], my, oz0[1]),
  ], new THREE.Vector3(1, 0, 0));

  // --- 支管(磨边机 / 切割机 / 中空除膜机顶 → 立管 → T 接主管底) ---
  const cleanoutMat = paintedMetal({ color: (D.cleanout && D.cleanout.color) || 0x3a4a5c });
  for (const br of D.branches) {
    // 支管水平段高度(可逐条覆盖:中空除膜机 y=3.0 与其余一致;y0 = 吸口/集尘管高,
    // 小于 y 时先在设备端起端立管(如除膜机集尘管 y0=1.45 → 升至 3.0))
    const bY = br.y ?? D.branchY;
    const y0 = br.y0 ?? bY;
    // 水平段:设备顶 (fromX, bY, z) → 墙边 (mainX, bY, z),向 -X 分 8m 段(末段余量)
    const total = br.fromX - D.mainX; // 总长(正数)
    const xs = [br.fromX];
    let acc = br.fromX;
    while (total - (br.fromX - acc) > 8.01) { acc -= 8; xs.push(acc); }
    xs.push(D.mainX);
    const pts = xs.map((x) => new THREE.Vector3(x, bY, br.z));
    const bBand = {}; bBand[1] = true;
    lay(D.branchR, pts, new THREE.Vector3(1, 0, 0), { bandAt: bBand });
    // 起端立管(吸口 y0 → 水平段 bY;吸口低于水平段时存在,如除膜机集尘管)
    if (y0 < bY - 1e-6) {
      lay(D.branchR, [
        new THREE.Vector3(br.fromX, y0, br.z),
        new THREE.Vector3(br.fromX, bY, br.z),
      ], new THREE.Vector3(0, 1, 0));
    }
    // 风管清扫孔(GB50435-2016 14.4.11:水平管道端部/侧面设清扫孔)——
    // 置于设备端吸口法兰内侧(异形管件附近),小盒坐于管顶
    if (D.cleanout && D.cleanout.enabled) {
      const c = D.cleanout;
      const port = new THREE.Mesh(
        new THREE.BoxGeometry(c.len, c.h, c.wid),
        cleanoutMat
      );
      port.position.set(br.fromX + 0.55, bY + D.branchR + c.h / 2, br.z);
      g.add(port);
    }
    // 立管(墙边 → 顶到主管底 y = mainY - mainR,端面贴合不外穿)
    const topY = D.mainY - D.mainR;
    lay(D.branchR, [
      new THREE.Vector3(D.mainX, bY, br.z),
      new THREE.Vector3(D.mainX, topY, br.z),
    ], new THREE.Vector3(0, 1, 0));
  }

  addDustCollector(g, D);
  group.add(g);
}

// ---------- 袋式除尘器(北墙外) ----------
function addDustCollector(g, D) {
  const C = D.collector;
  const cx = C.x, cz = C.z;
  const bodyMat = paintedMetal({ color: C.color });
  const boxTop = C.legH + C.hopperH; // 箱体底(灰斗顶)
  // 支腿 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, C.legH, 10), bodyMat);
      leg.position.set(cx + sx * (C.w / 2 - 0.35), C.legH / 2, cz + sz * (C.d / 2 - 0.35));
      leg.castShadow = true;
      g.add(leg);
    }
  }
  // 灰斗(上大下小锥,收集滤袋落尘)
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(C.w / 2, 0.3, C.hopperH, 8), bodyMat);
  hopper.position.set(cx, C.legH + C.hopperH / 2, cz);
  hopper.castShadow = true;
  g.add(hopper);
  // 箱体(滤袋室)
  const body = new THREE.Mesh(new THREE.BoxGeometry(C.w, C.h, C.d), bodyMat);
  body.position.set(cx, boxTop + C.h / 2, cz);
  body.castShadow = true;
  g.add(body);
  // 顶部排风管 + 烟囱帽(净气出口,偏东侧避开西侧进风)
  const stackY = boxTop + C.h;
  const sx = cx - C.w * 0.18;
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(C.stackR, C.stackR, C.stackH, 14), bodyMat);
  stack.position.set(sx, stackY + C.stackH / 2, cz);
  g.add(stack);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(C.stackR, C.stackR * 1.9, 0.4, 14), bodyMat);
  cap.position.set(sx, stackY + C.stackH + 0.2, cz);
  g.add(cap);
  // 进风口法兰(箱体西壁,与室外 x 段等高 y=mainY=4.5)
  const inFlg = new THREE.Mesh(
    new THREE.TorusGeometry(D.mainR + D.flangeW, 0.03, 8, 20), brushedMetal());
  inFlg.position.set(cx - C.w / 2, D.mainY, cz);
  inFlg.rotation.y = Math.PI / 2; // 环面法线转 X(垂直西壁)
  g.add(inFlg);
  // 铭牌(箱体南面,面朝厂房)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.72),
    new THREE.MeshBasicMaterial({ map: makeCollectorSignTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  sign.position.set(cx, boxTop + C.h / 2, cz + C.d / 2 + 0.03);
  g.add(sign);
}

// ---------- 除尘器铭牌纹理(去品牌化中文铭牌) ----------
let _signTex = null;
function makeCollectorSignTexture() {
  if (_signTex) return _signTex;
  const w = 512, h = 205;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  // 深蓝灰底 + 主题橙条 + 白字
  ctx.fillStyle = '#2c3542';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d96c3f';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = '#d96c3f';
  ctx.fillRect(0, h - 10, w, 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2f6f9';
  ctx.font = 'bold 62px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('袋式除尘器', w / 2, h / 2 - 34);
  ctx.font = '26px "Arial",sans-serif';
  ctx.fillStyle = '#9fb2c4';
  ctx.fillText('BAG FILTER', w / 2, h / 2 + 52);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  _signTex = tex;
  return tex;
}

// ---------- 入口:构建厂区环境细节层 ----------
export function createEnvironmentDetails(scene) {
  const group = new THREE.Group();
  group.name = '厂区环境细节(T-031)';
  const bulbMat = addWorkLights(group); // 返回灯芯材质(动画脉动)
  addCableTrays(group);
  addDustDucts(group);
  scene.add(group);
  return { group, joints: { bulbMat } };
}
