// 参观通道(T-032):架空参观走廊 + 玻璃幕墙隔断
// 设计:
//   ① 架空参观走廊:沿西墙内侧 x=-53 架空 3.9m(高于切割/磨边除尘支管 3.0 与西区设备顶),
//      自切割线北端(z=-20)通至南端楼梯(z≈40),参观者可俯瞰西区切割/磨边/中空三线生产;
//   ② 玻璃幕墙隔断:走廊东侧(生产侧)自平台面起 2.4m 高铝合金玻璃幕墙,半透明可透视,
//      铝合金立柱每 1.6m 一榀、自地面通至幕墙顶(兼作走廊东侧支撑),南北两端各留安全门;
//   ③ 西侧玻璃栏杆:参观侧不锈钢立柱 + 玻璃栏板 + 顶部扶手,防坠落且不遮挡视线;
//   ④ 南端单跑楼梯:自平台 z≈34 下至地面 z≈39.9(南墙内),配双侧扶手;
//   ⑤ 参观标识:幕墙东侧"参观通道"铭牌(面朝生产区)+ 楼梯口"参观须知"牌(面朝参观侧)。
// 材质:钢结构/平台/楼梯走 T-021 材质库(烤漆金属),立柱/扶手/幕墙立柱拉丝不锈钢,
//      幕墙/栏板玻璃高光半透明,标识牌自发光式(toneMapped:false,不随光照变暗)。
// 防碰撞:平台立柱(z=-16..32)与幕墙立柱(相位 0.95,首柱 z=-18.15)的 Z 相位
//      已避开 T-031 两条除尘支管(z=-14 / z=4, y=3.0, r=0.18);走廊架空 3.9m,
//      支管(顶 3.18)自平台下方穿过;改动 config/VISITOR 坐标时请复核。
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
// 本模块定位:**参观通道/人行通道**,依据 GB 50016 3.7.5(疏散走道最小净宽≥1.40m、通道
//   不得堵塞占用)与 reality-plan §1.2(物流主干道贯通);通道界线用**黄色**(安全色"注意/
//   警告")、禁入区用红色警示。

import * as THREE from 'three';
import { VISITOR } from '../config/factory-layout.js';
import { brushedMetal, paintedMetal, glassMaterial } from './materials.js';

// ---------- 数值序列工具(含端点,闭区间) ----------
function range(from, to, step) {
  const out = [];
  for (let v = from; v <= to + 1e-6; v += step) out.push(v);
  return out;
}

// ---------- 实例化助手(T-065 性能优化) ----------
// 同几何同材质同姿态(无旋转/缩放)的一组重复小网格 → 1 个 InstancedMesh,
// 大幅降低 draw calls(参观通道 8 组重复 Box 约 180 个独立 mesh → 8 个实例网格)。
// entries 为世界位置数组 {x,y,z};castShadow 默认开启(与原独立网格语义一致)。
function instanced(geometry, material, entries, name) {
  const m = new THREE.InstancedMesh(geometry, material, entries.length);
  m.name = name;
  m.castShadow = true;
  const mat = new THREE.Matrix4();
  for (let i = 0; i < entries.length; i++) {
    const p = entries[i];
    mat.makeTranslation(p.x, p.y, p.z);
    m.setMatrixAt(i, mat);
  }
  m.instanceMatrix.needsUpdate = true;
  m.userData.instanceKind = name; // 供自动化普查(实例种类/计数可查)
  return m;
}

// ---------- 钢格栅板纹理(平台板,单例缓存) ----------
let _grateTex = null;
function makeGratingTexture() {
  if (_grateTex) return _grateTex;
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#232b34'; // 格栅深钢灰底
  ctx.fillRect(0, 0, s, s);
  // 斜向交叉格栅条(主格栅)
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 5;
  const step = 21;
  for (let i = -s; i < s * 2; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + s, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, s); ctx.lineTo(i + s, 0); ctx.stroke();
  }
  // 正交细格(次格栅)
  ctx.strokeStyle = '#3c4954';
  ctx.lineWidth = 2;
  for (let i = 0; i < s; i += step / 3) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  _grateTex = tex;
  return tex;
}

// ---------- ① 架空参观走廊(平台结构) ----------
function addWalkway(group) {
  const W = VISITOR.walkway;
  const g = new THREE.Group();
  g.name = '参观走廊平台';
  const x0 = W.x - W.w / 2; // 西边缘(立柱侧)
  const x1 = W.x + W.w / 2; // 东边缘(幕墙侧)
  const zLen = W.zTo - W.zFrom;
  const zMid = (W.zFrom + W.zTo) / 2;
  const steelMat = paintedMetal({ color: W.steelColor });
  // 主梁 ×2(沿 Z,承托平台板两侧)
  for (const sx of [x0 + W.girder.w / 2, x1 - W.girder.w / 2]) {
    const gir = new THREE.Mesh(new THREE.BoxGeometry(W.girder.w, W.girder.h, zLen), steelMat);
    gir.position.set(sx, W.deckY - W.deckT / 2 - W.girder.h / 2, zMid);
    gir.castShadow = true;
    g.add(gir);
  }
  // 横梁(沿 X,每 crossEvery 一榀,连接两侧主梁;T-065 实例化)
  {
    const beams = range(W.zFrom + 0.5, W.zTo - 0.5, W.crossEvery)
      .map((z) => ({ x: W.x, y: W.deckY - W.deckT / 2 - W.cross.h / 2, z }));
    g.add(instanced(new THREE.BoxGeometry(W.w, W.cross.h, W.cross.w), steelMat, beams, '走廊横梁(实例)'));
  }
  // 平台板(钢格栅:Box 顶面贴格栅纹理,纹理按世界尺寸 0.5m/格重复)
  const grateMat = new THREE.MeshStandardMaterial({
    map: makeGratingTexture(),
    color: 0x8a98a6,
    roughness: 0.78,
    metalness: 0.35,
    envMapIntensity: 0.6,
  });
  grateMat.map.repeat.set(Math.round(W.w / 0.5), Math.round(zLen / 0.5));
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W.w, W.deckT, zLen), grateMat);
  deck.name = '平台板';
  deck.position.set(W.x, W.deckY - W.deckT / 2, zMid);
  deck.receiveShadow = true;
  g.add(deck);
  // 西侧钢立柱(自地面至主梁底,避开 T-031 支管 z=4,南端留楼梯位;T-065 实例化)
  const postH = W.deckY - W.deckT / 2 - W.girder.h;
  {
    const posts = range(W.postFrom, W.postTo, W.postBay)
      .map((z) => ({ x: x0 + W.post.w / 2, y: postH / 2, z }));
    g.add(instanced(new THREE.BoxGeometry(W.post.w, postH, W.post.d), steelMat, posts, '支撑立柱(实例)'));
  }
  group.add(g);
}

// ---------- ② 西侧玻璃栏杆(参观侧:立柱 + 玻璃栏板 + 顶部扶手) ----------
function addRailing(group) {
  const W = VISITOR.walkway;
  const R = W.railing;
  const g = new THREE.Group();
  g.name = '参观侧玻璃栏杆';
  const x = W.x - W.w / 2; // 栏杆位于西边缘(立柱与平台立柱同列,自平台面起)
  const zLen = W.zTo - W.zFrom;
  const postMat = brushedMetal(); // 不锈钢立柱
  const barMat = brushedMetal({ roughness: 0.3 }); // 扶手
  const glassMat = glassMaterial({ opacity: 0.22, color: 0xa8c8dc }); // 栏板玻璃
  const posts = range(W.zFrom, W.zTo, R.every);
  // 立柱(每 4m 一榀,自平台面起;T-065 实例化)
  {
    const entries = posts.map((z) => ({ x, y: W.deckY + R.h / 2, z }));
    g.add(instanced(new THREE.BoxGeometry(0.05, R.h, 0.05), postMat, entries, '栏杆立柱(实例)'));
  }
  // 玻璃栏板(立柱之间通长段;T-065 实例化)
  {
    const entries = [];
    for (let i = 0; i < posts.length - 1; i++) {
      const c = (posts[i] + posts[i + 1]) / 2;
      entries.push({ x, y: W.deckY + R.glassY, z: c });
    }
    g.add(instanced(new THREE.BoxGeometry(R.glassT, R.glassH, R.every - 0.06), glassMat, entries, '栏杆栏板(实例)'));
  }
  // 顶部不锈钢扶手(通长)
  const bar = new THREE.Mesh(new THREE.BoxGeometry(R.barR * 2, R.barR * 2, zLen), barMat);
  bar.position.set(x, W.deckY + R.barY, (W.zFrom + W.zTo) / 2);
  g.add(bar);
  group.add(g);
}

// ---------- ③ 玻璃幕墙隔断(生产侧,东侧) ----------
// 铝合金立柱每 panelW 一榀,自地面通至幕墙顶(兼作走廊东侧支撑);
// 立柱间半透明玻璃幕板 + 底部实体踢脚板;南北两端留安全门洞(门框 + 半开玻璃门扇)。
function addCurtain(group) {
  const C = VISITOR.curtain;
  const W = VISITOR.walkway;
  const g = new THREE.Group();
  g.name = '玻璃幕墙隔断';
  const x = W.x + W.w / 2; // 幕墙位于东边缘
  const topY = W.deckY + C.h; // 幕墙顶
  const mullionMat = brushedMetal({ color: C.mullion.color }); // 铝合金立柱
  const railMat = brushedMetal({ color: C.mullion.color, roughness: 0.4 }); // 横档
  const glassMat = glassMaterial({ opacity: C.glassOpacity, color: C.glassColor }); // 幕墙玻璃
  const kickMat = paintedMetal({ color: 0x39454f }); // 踢脚板
  // 安全门洞(Z 区间):幕墙分格跳过门洞
  const doorZones = C.doors.map((d) => ({ from: d.z, to: d.z + d.w }));
  const inDoor = (z) => doorZones.some((dz) => z > dz.from && z < dz.to);
  // 立柱位置:自北端门洞内侧起,相位错开 0.95m 避开 T-031 除尘支管(z=-14 / z=4)
  const zStart = W.zFrom + C.doors[0].w + C.phase;
  const zEnd = W.zTo - C.doors[1].w;
  const mullions = [];
  for (let z = zStart; z <= zEnd + 1e-6; z += C.panelW) mullions.push(z);
  // 立柱(自地面至幕墙顶;T-065 实例化:同几何同材质同姿态 → 1 个 InstancedMesh)
  {
    const entries = mullions.filter((z) => !inDoor(z)).map((z) => ({ x, y: topY / 2, z }));
    g.add(instanced(new THREE.BoxGeometry(C.mullion.d, topY, C.mullion.w), mullionMat, entries, '幕墙立柱(实例)'));
  }
  // 玻璃幕板 + 踢脚板(相邻立柱之间;T-065 实例化:幕板净宽 pz 恒定 = panelW - 立柱宽)
  const pz = C.panelW - C.mullion.w; // 幕板净宽(扣除立柱占位)
  const paneEntries = [];
  const kickEntries = [];
  for (let i = 0; i < mullions.length - 1; i++) {
    const z1 = mullions[i];
    const z2 = mullions[i + 1];
    if (inDoor(z1) || inDoor(z2)) continue;
    const c = (z1 + z2) / 2;
    paneEntries.push({ x, y: W.deckY + C.kick + (C.h - C.kick) / 2, z: c });
    kickEntries.push({ x, y: W.deckY + C.kick / 2, z: c });
  }
  g.add(instanced(new THREE.BoxGeometry(0.03, C.h - C.kick, pz), glassMat, paneEntries, '幕墙幕板(实例)'));
  g.add(instanced(new THREE.BoxGeometry(0.025, C.kick, pz), kickMat, kickEntries, '幕墙踢脚板(实例)'));
  // 顶部/底部通长横档(幕墙范围内)
  for (const yTop of [topY - 0.04, W.deckY + 0.04]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(C.mullion.d, 0.08, zEnd - zStart + 0.2), railMat
    );
    rail.position.set(x, yTop, (zStart + zEnd) / 2);
    g.add(rail);
  }
  // 门洞:门框(两侧立柱 + 顶部过梁)+ 半开玻璃门扇(绕门轴旋转 30°)
  for (const dz of doorZones) {
    for (const pz of [dz.from, dz.to]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(C.mullion.d, topY, C.mullion.w), mullionMat);
      jamb.name = '幕墙门框';
      jamb.position.set(x, topY / 2, pz);
      g.add(jamb);
    }
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(C.mullion.d, 0.08, dz.to - dz.from), railMat
    );
    header.position.set(x, W.deckY + C.doors[0].h, (dz.from + dz.to) / 2);
    g.add(header);
    // 门扇(半开示意)
    const door = new THREE.Group();
    door.name = '安全门';
    door.position.set(x, W.deckY + C.kick, dz.from);
    door.rotation.y = Math.PI / 6;
    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, C.doors[0].h - C.kick, dz.to - dz.from - 0.06),
      glassMaterial({ opacity: 0.3 })
    );
    doorPanel.position.set(0, (C.doors[0].h - C.kick) / 2, (dz.to - dz.from) / 2 - 0.03);
    door.add(doorPanel);
    g.add(door);
  }
  group.add(g);
}

// ---------- ④ 南端楼梯(单跑直梯,自平台下至地面) ----------
function addStair(group) {
  const S = VISITOR.stair;
  const W = VISITOR.walkway;
  const g = new THREE.Group();
  g.name = '参观楼梯';
  const n = Math.ceil(W.deckY / S.rise); // 踏步数
  const riseAct = W.deckY / n; // 实际每级升高
  const runTotal = n * S.run; // 梯段水平投影长(南端落于南墙内 z≈39.9)
  const z0 = S.zStart; // 楼梯顶部(接平台)
  const slope = Math.atan2(W.deckY, runTotal); // 梯段倾角
  const strLen = runTotal / Math.cos(slope); // 梯梁/扶手长度(贴合斜面)
  const steelMat = paintedMetal({ color: W.steelColor });
  const barMat = brushedMetal({ roughness: 0.35 });
  // 踏步(自下而上,工业楼梯开放式无踢板;T-065 实例化)
  {
    const entries = [];
    for (let i = 0; i < n; i++) {
      const z = z0 + S.run * (i + 0.5);
      const y = riseAct * (i + 1) - 0.015; // 踏面厚 0.03,中心略低于顶面
      entries.push({ x: W.x, y, z });
    }
    g.add(instanced(new THREE.BoxGeometry(S.w, 0.03, S.run), steelMat, entries, '踏步(实例)'));
  }
  // 梯梁(两侧斜板,自平台面贴至地面)
  for (const sx of [-1, 1]) {
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, strLen), steelMat);
    str.name = '梯梁';
    str.position.set(W.x + sx * (S.w / 2 + 0.025), W.deckY / 2 + 0.12, z0 + runTotal / 2); // +0.12 抵消斜置半厚(0.2/cos)下沉,使梯梁底面离地
    str.rotation.x = slope; // +Z 端向下(楼梯向南下行)
    str.castShadow = true;
    g.add(str);
  }
  // 双侧扶手(沿斜面) + 顶/底端柱
  for (const sx of [-1, 1]) {
    const hx = W.x + sx * (S.w / 2 + 0.08);
    const hrail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, strLen), barMat);
    hrail.name = '楼梯扶手';
    hrail.position.set(hx, W.deckY / 2 + S.railingH, z0 + runTotal / 2);
    hrail.rotation.x = slope;
    g.add(hrail);
    for (const zz of [z0, z0 + runTotal]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, S.railingH, 0.04), barMat);
      post.position.set(hx, (zz === z0 ? W.deckY : 0) + S.railingH / 2, zz);
      g.add(post);
    }
  }
  group.add(g);
}

// ---------- ⑤ 参观标识(铭牌 + 须知牌) ----------
function makeWalkwaySignTexture() {
  // "参观通道"铭牌:深蓝灰底 + 主题橙边条 + 白字(去品牌化,风格同 T-023 铭牌)
  const w = 512;
  const h = 180;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#232f3b';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d96c3f';
  ctx.fillRect(0, 0, 14, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('参观通道', w / 2, 66);
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '26px "Arial",sans-serif';
  ctx.fillText('VISITOR WALKWAY', w / 2, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function makeNoticeTexture() {
  // "参观须知"牌:白底 + 标题 + 条款(挂幕墙西侧,参观者上行可见)
  const w = 256;
  const h = 360;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#b9c2cc';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#23303c';
  ctx.font = 'bold 40px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText('参观须知', w / 2, 56);
  ctx.strokeStyle = '#d96c3f';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(40, 84); ctx.lineTo(w - 40, 84); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '26px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillStyle = '#3a4652';
  const lines = ['1. 请在通道内行走', '2. 请勿触碰设备', '3. 请勿倚靠栏杆', '4. 请佩戴安全帽', '5. 请勿向下抛掷'];
  lines.forEach((ln, i) => ctx.fillText(ln, 26, 126 + i * 48));
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

function addSigns(group) {
  const S = VISITOR.sign;
  const W = VISITOR.walkway;
  const g = new THREE.Group();
  g.name = '参观标识';
  const xEast = W.x + W.w / 2 + 0.02; // 幕墙东侧(生产侧)
  const xWest = W.x + W.w / 2 - 0.02; // 幕墙西侧(参观侧)
  // ① "参观通道"铭牌(面朝生产区 +X)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(S.w, S.h),
    new THREE.MeshBasicMaterial({ map: makeWalkwaySignTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  sign.name = '参观通道铭牌';
  sign.position.set(xEast, S.y, S.z);
  sign.rotation.y = Math.PI / 2; // 默认 +Z 平面转至 +X
  g.add(sign);
  // ② "参观须知"牌(面朝参观侧 -X,楼梯口)
  const notice = new THREE.Mesh(
    new THREE.PlaneGeometry(S.noticeW, S.noticeH),
    new THREE.MeshBasicMaterial({ map: makeNoticeTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  notice.name = '参观须知牌';
  notice.position.set(xWest, S.noticeY, S.noticeZ);
  notice.rotation.y = -Math.PI / 2; // 默认 +Z 平面转至 -X
  g.add(notice);
  group.add(g);
}

// ---------- 入口:构建厂区参观通道层 ----------
export function createVisitorWalkway(scene) {
  const group = new THREE.Group();
  group.name = '厂区参观通道(T-032)';
  addWalkway(group);
  addRailing(group);
  addCurtain(group);
  addStair(group);
  addSigns(group);
  scene.add(group);
  return group;
}
