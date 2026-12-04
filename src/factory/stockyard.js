// 原片堆场(T-033 → T-062 层叠升级 → T-082 标签动态化):A 型原片架 + 玻璃堆垛 + 规格标签
// 形态:厂区东北角原片堆场 —— 4 座 A 型架沿 X 排布,每架 ±Z 两侧斜靠大板玻璃垛
//      (白玻/超白/绿玻/灰玻,片间垫纸 + 垛底垫木),顶梁上方挂规格标签牌,
//      南缘立"原片堆场"双面标识牌(面朝北主干道与参观方向)。
// 结构:单架 = 两榀 A 形支架(斜腿 ×4 + 底档 ×2)+ 顶梁;玻璃垛 = 12 片大板 + 11 垫纸
//      (T-062:src/fx/glass-stack.js 的 InstancedMesh 一体堆垛,逐片错层/色调微变
//       → 层叠折射质感;垫纸内缩不遮玻璃边)+ 垛底垫木,整体随 lean 倾角斜靠;
//      全部走 T-021 材质库(支架/顶梁/垫木烤漆金属、垫纸塑料、玻璃高光半透明、
//      标签自发光式)。
// T-082 标签动态化:对照真实浮法原片标签字段(品种+厚度 / 规格 / 批次 / 日期 / 二维码
//      一物一码)—— 批次号按 config RAWYARD.label.updateSec 周期轮换、日期取当前系统
//      日期,CanvasTexture 就地重绘(needsUpdate)零新建;暴露 labels.update/snapshot
//      供 main.js 定时驱动与自动化断言。
// 参数集中 config/factory-layout.js RAWYARD 段;坐标均为相对堆场中心(50,-33)偏移。
// U-19-D 阶段一(2026-11-29,用户点名「原材料仓库仍与实际的偏离较大」):
//   ▲ 作业分区 —— 待检区 / 破损区(地面黄/红封闭涂装 + 立牌 + 区内实物:待检包斜靠检验架 /
//     废料框 + 破损板),依 GB 2894-2025 安全色语义(黄=注意、红=危险),落位在架区南侧空地;
//   ▲ 包级先进先出标识 —— 每包一块「入库序号 N/总」牌,序号来自 `src/sim/raw-yard.js`
//     `packFifoSequence()`(与库存台账 `fifoAllocate()` 同一排序),杜绝牌面顺序与扣减顺序分叉;
//   ▲ snapshot() 增 zones / fifo 两段,供守卫与探针核对(几何与事实源同源,但判据独立复算)。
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
// 本模块定位:**原片堆场**(A 型架 + 原片大板),依据 reality-plan §2 存储批次与 §2.5
//   "原片存储:玻璃 3.66×2.44 大板**斜靠** A 型架、每架一规格";堆场区划与安全间距按
//   GB 50016 厂房内安全疏散距离(3.7.4)预留通道。

import * as THREE from 'three';
import { RAWYARD } from '../config/factory-layout.js';
import { paintedMetal, rubberMaterial } from './materials.js';
import { createGlassStack } from '../fx/glass-stack.js';
import { packFifoSequence, fifoPlateText } from '../sim/raw-yard.js';

// ---------- 标签画布纯绘制(品种厚度行 + 规格行 + 批次/日期行 + 右下角伪二维码) ----------
// 字段对照真实原片标签:品种(白玻/超白/绿玻/灰玻)+ 厚度(5/6/8mm)+ 规格(2440×3660)
// + 批次号(时间+序号)+ 日期 + 二维码(确定性伪随机,批次号一物一码语义)。
function drawSpec(ctx, w, h, spec, size, batch, date, tintHex, qrSeed) {
  // 深色底 + 左侧主题色条(与玻璃品种色调呼应)
  ctx.fillStyle = '#10161d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#' + tintHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 18, h);
  // 品种+厚度行(白字大号)
  ctx.fillStyle = '#eef3f8';
  ctx.font = 'bold 56px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(spec, 44, 76);
  // 规格行(浅灰中号)
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '50px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(size, 44, 142);
  // 批次 + 日期行(暗青小号,动态刷新)
  ctx.fillStyle = '#7d93a8';
  ctx.font = '38px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText((batch || 'B-——————') + '  ' + (date || '——————'), 44, 206);
  // 右下角二维码角标(一物一码;三定位角 + 确定性伪随机数据模块)
  const q = 74, qx = w - q - 14, qy = h - q - 12;
  let s = (qrSeed >>> 0) || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const cell = 3, n = Math.floor(q / cell);
  ctx.fillStyle = '#0a0f14';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (rnd() < 0.46) ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell);
    }
  }
  // 三个定位角(实心方块 + 白框,二维码视觉特征)
  ctx.fillStyle = '#0a0f14';
  for (const [cx, cy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    ctx.fillRect(qx + cx * cell, qy + cy * cell, 7 * cell, 7 * cell);
    ctx.fillStyle = '#eef3f8';
    ctx.fillRect(qx + (cx + 1) * cell, qy + (cy + 1) * cell, 5 * cell, 5 * cell);
    ctx.fillStyle = '#0a0f14';
    ctx.fillRect(qx + (cx + 2) * cell, qy + (cy + 2) * cell, 3 * cell, 3 * cell);
    ctx.fillStyle = '#0a0f14';
  }
  // 细边框
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, w - 4, h - 4);
}

// ---------- 规格标签纹理(CanvasTexture 工厂,初始绘制一版) ----------
function makeSpecTexture(spec, size, batch, date, tintHex, qrSeed) {
  const w = 512, h = 256;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  drawSpec(cv.getContext('2d'), w, h, spec, size, batch, date, tintHex, qrSeed);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 区域标识牌纹理(中英双语,自发光式) ----------
function makeYardSignTexture() {  const w = 1024, h = 320;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  // 深蓝灰底 + 上下主题橙条
  ctx.fillStyle = '#1b2733';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d96c3f';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillRect(0, h - 18, w, 18);
  // 中文主标题
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 128px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('原片堆场', w / 2, 128);
  // 英文副标题
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '62px Arial, sans-serif';
  ctx.fillText('RAW GLASS YARD', w / 2, 252);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 作业分区立牌纹理(中英双语 + 顶部色条,自发光式) ----------
// 牌面配色即区域线色(黄=待检 / 红=破损),与 GB 2894-2025 安全色语义一致;
// 副标题用英文大写,与既有"原片堆场 RAW GLASS YARD"标牌同一视觉族。
function makeZonePlateTexture(title, sub, colorHex) {
  const w = 512, h = 168;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#151d26';
  ctx.fillRect(0, 0, w, h);
  // 顶部色条(与地面区域线同色)
  ctx.fillStyle = '#' + colorHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, w, 16);
  // 中文主文案
  ctx.fillStyle = '#f2f6fa';
  ctx.font = 'bold 74px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, 74);
  // 英文副文案
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '34px Arial, sans-serif';
  ctx.fillText(sub, w / 2, 134);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 地面区名地贴纹理(深色底 + 同色描边,贴地朝上) ----------
function makeZoneFloorTexture(title, colorHex) {
  const w = 512, h = 256;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const c = '#' + colorHex.toString(16).padStart(6, '0');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(18,24,31,0.92)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = c;
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = '#eef3f8';
  ctx.font = 'bold 132px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(title, w / 2, h / 2 + 6);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 包级入库序号牌纹理(深底白字 + 顶部色条;文案由 fifoPlateText 统一) ----------
function makeFifoTexture() {
  const w = 256, h = 112;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}
function drawFifo(tex, text) {
  const cv = tex.image;
  const w = cv.width, h = cv.height;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(12,17,23,0.94)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d0a52a'; // 与待检/警示同族的黄,表示"按序投料"的作业提示
  ctx.fillRect(0, 0, w, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = '#f3f7fb';
  ctx.font = 'bold 46px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h / 2 + 8);
  tex.needsUpdate = true;
}

// ---------- ⑤ 作业分区:待检区 / 破损区(U-19-D 阶段一) ----------
// 每区 = 地面封闭涂装(4 条边,+ 1 个 InstancedMesh)+ 地面区名地贴 + 立牌(柱 + 双面牌)
//        + 区内实物(待检:检验靠架 + 待检包;破损:废料框 + 破损板)。
// 几何全部相对堆场 group(即相对堆场中心),各区中心/尺寸取 config RAWYARD.zone。
function addZone(group, zc, kind) {
  const Z = RAWYARD.zone;
  const g = new THREE.Group();
  g.name = kind === 'det' ? '待检区' : '破损区';
  const W = zc.w, D = zc.d, lw = Z.lineW, ly = Z.lineY;
  g.position.set(zc.x, 0, zc.z);

  // ① 地面封闭涂装:4 条边线(长边沿 X 通长,短边夹在两条长边之间 → 四角严格闭合)
  const lineMat = paintedMetal({ color: zc.wLine, roughness: 0.85 });
  const lineGeo = new THREE.BoxGeometry(1, 0.008, 1);
  const lines = new THREE.InstancedMesh(lineGeo, lineMat, 4);
  lines.name = '区域线';
  const d = new THREE.Object3D();
  const put = (i, x, z, sx, sz) => {
    d.position.set(x, ly, z);
    d.rotation.set(0, 0, 0);
    d.scale.set(sx, 1, sz);
    d.updateMatrix();
    lines.setMatrixAt(i, d.matrix);
  };
  put(0, 0, -D / 2 + lw / 2, W, lw); // 北边
  put(1, 0, D / 2 - lw / 2, W, lw); // 南边
  put(2, -W / 2 + lw / 2, 0, lw, D - 2 * lw); // 西边(夹在南北边之间)
  put(3, W / 2 - lw / 2, 0, lw, D - 2 * lw); // 东边
  lines.instanceMatrix.needsUpdate = true;
  lines.computeBoundingSphere();
  lines.receiveShadow = true;
  g.add(lines);

  // ② 地面区名地贴(仅待检区:破损区进深只放得下废料框,区名由立牌承担,不压实物)
  if (kind === 'det') {
    const fw = Math.min(W - 0.6, 2.0), fh = Math.min(D - 0.8, 0.62);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(fw, fh),
      new THREE.MeshBasicMaterial({
        map: makeZoneFloorTexture(zc.plate, zc.wLine), toneMapped: false, transparent: true,
      })
    );
    floor.name = '区名地贴';
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, ly + 0.002, -D / 2 + lw + fh / 2 + 0.08); // 区北缘
    g.add(floor);
  }

  // ③ 立牌(西北角立柱 + 双面牌;牌面朝南,参观动线自南向北可见)
  const px = -W / 2 + lw + 0.22, pz = -D / 2 + lw + 0.12;
  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, zc.postH, 0.09),
    paintedMetal({ color: 0x2f3a44 })
  );
  post.name = '分区立牌柱';
  post.position.set(px, zc.postH / 2, pz);
  post.castShadow = true;
  g.add(post);
  const tex = makeZonePlateTexture(zc.plate, zc.plateSub, zc.wLine);
  const dark = paintedMetal({ color: 0x151d26, roughness: 0.7 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(zc.plateW, zc.plateH, 0.04),
    [dark, dark, dark, dark,
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), // +Z(朝南)
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })] // -Z(朝北)
  );
  board.name = '分区牌面';
  board.position.set(px + zc.plateW / 2 + 0.02, zc.plateY, pz);
  g.add(board);

  // ④ 区内实物
  if (kind === 'det') {
    // 待检包:斜靠检验架(两立柱 + 顶梁 + 底挡,一轮 InstancedMesh)+ 3 片待检大板
    const rh = zc.rackH, rw = zc.rackW, lean = zc.rackLean;
    const rackMat = paintedMetal({ color: 0x33414f });
    const rack = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rackMat, 4);
    rack.name = '检验靠架';
    const setB = (i, x, y, zz, sx, sy, sz, rx) => {
      d.position.set(x, y, zz);
      d.rotation.set(rx || 0, 0, 0);
      d.scale.set(sx, sy, sz);
      d.updateMatrix();
      rack.setMatrixAt(i, d.matrix);
    };
    const rz = D / 2 - lw - 0.5; // 靠架位于区内南侧,北缘留给地贴与立牌
    const halfW = zc.packW / 2 + 0.06; // 立柱位于板端外侧 60mm
    const beamW = zc.packW + 0.26;
    setB(0, -halfW, rh / 2, rz, rw, rh, rw, -lean); // 西立柱(板顶向北回靠)
    setB(1, halfW, rh / 2, rz, rw, rh, rw, -lean); // 东立柱
    setB(2, 0, rh - 0.12, rz - rh * Math.sin(lean) / 2, beamW, 0.08, 0.10, 0); // 顶梁
    setB(3, 0, 0.05, rz + 0.52, beamW, 0.10, 0.16, 0); // 前挡脚(板底南侧,防板底滑出)
    rack.instanceMatrix.needsUpdate = true;
    rack.computeBoundingSphere();
    rack.castShadow = true;
    g.add(rack);
    const stack = createGlassStack({
      n: zc.packN, w: zc.packW, h: zc.packH, t: RAWYARD.stack.t,
      opacity: RAWYARD.stack.opacity,
      tint: 0xc8dced,
      padT: RAWYARD.stack.padT, padColor: RAWYARD.stack.pad, padInset: RAWYARD.stack.padInset,
      jitter: RAWYARD.stack.jitter,
    });
    stack.group.name = '待检原片组'; // 注意:不以「包」结尾,否则会被堆场探针的包名正则误当作原片包统计
    stack.group.position.set(0, 0, rz + 0.30);
    stack.group.rotation.x = -lean; // 板顶向北回靠检验架(与架体同向倾斜,板面贴靠)
    g.add(stack.group);
  } else {
    // 破损区:废料收集框(底 + 四围板,一轮 InstancedMesh)+ 2 片破损板斜插
    const bw = zc.binW, bd = zc.binD, bh = zc.binH, bt = zc.binT;
    const binMat = paintedMetal({ color: 0x3f4a55 });
    const bin = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), binMat, 5);
    bin.name = '废料收集框';
    const bx = 0, bz = D / 2 - lw - bd / 2 - 0.02;
    const putB = (i, x, y, zz, sx, sy, sz) => {
      d.position.set(x, y, zz);
      d.rotation.set(0, 0, 0);
      d.scale.set(sx, sy, sz);
      d.updateMatrix();
      bin.setMatrixAt(i, d.matrix);
    };
    putB(0, bx, bt / 2, bz, bw, bt, bd); // 底板
    putB(1, bx, bh / 2, bz - bd / 2 + bt / 2, bw, bh, bt); // 北围板
    putB(2, bx, bh / 2, bz + bd / 2 - bt / 2, bw, bh, bt); // 南围板
    putB(3, bx - bw / 2 + bt / 2, bh / 2, bz, bt, bh, bd); // 西围板
    putB(4, bx + bw / 2 - bt / 2, bh / 2, bz, bt, bh, bd); // 东围板
    bin.instanceMatrix.needsUpdate = true;
    bin.computeBoundingSphere();
    bin.castShadow = true;
    bin.receiveShadow = true;
    g.add(bin);
    // 破损板:两片高度不等的碎板斜插在框内(边部崩裂的示意,不放整包)
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xa8c0d2, metalness: 0.1, roughness: 0.25,
      transparent: true, opacity: 0.55, side: THREE.DoubleSide,
    });
    const shards = [
      { w: zc.binW * 0.46, h: 0.78, x: -0.34, tilt: 0.34 },
      { w: zc.binW * 0.34, h: 0.58, x: 0.32, tilt: -0.26 },
    ];
    for (let i = 0; i < Math.min(zc.shardN, shards.length); i += 1) {
      const sdef = shards[i];
      const sh = new THREE.Mesh(new THREE.BoxGeometry(sdef.w, sdef.h, 0.006), shardMat);
      sh.name = `破损板${i + 1}`;
      sh.position.set(bx + sdef.x, bh / 2 + 0.16, bz);
      sh.rotation.set(sdef.tilt, 0.12 * (i ? 1 : -1), 0.06);
      sh.castShadow = true;
      g.add(sh);
    }
  }

  group.add(g);
  return g;
}

// ---------- ① 单座 A 型架 + 双侧玻璃垛 + 顶梁标签 ----------
function addRack(group, rackX, rackIdx, rackLabels, im) {
  const R = RAWYARD.rack;
  const S = RAWYARD.stack;
  const L = RAWYARD.label;
  const FIFO = RAWYARD.fifo;
  const g = new THREE.Group();
  g.name = `A型原片架${rackIdx + 1}`;
  g.position.set(rackX, 0, 0);

  const legMat = paintedMetal({ color: R.legColor });
  const beamMat = paintedMetal({ color: R.beamColor });
  const baseMat = paintedMetal({ color: R.baseColor });

  // 两榀 A 支架(架两端各一榀):每榀 = 斜腿 ×2(底端外张、顶端收拢于顶梁)
  const legLen = Math.sqrt(R.legSpread * R.legSpread + R.h * R.h);
  const legAng = Math.atan2(R.legSpread, R.h); // 腿与竖直方向夹角(≈12.7°)
  for (const sx of [-1, 1]) {
    const fx = sx * (R.len / 2 - R.legW / 2 - 0.02); // A 支架 X 位(略内收,让出端头)
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(R.legW, legLen, R.legW), legMat);
      leg.position.set(fx, R.h / 2, (sz * R.legSpread) / 2); // 中点 = (顶心 + 底端)/2
      leg.rotation.x = -sz * legAng; // +Z 侧腿顶朝 -Z 收拢(顶向架中心)
      leg.castShadow = true;
      g.add(leg);
    }
    // 底档(连接两腿下端,贴地,稳定支架)
    const base = new THREE.Mesh(new THREE.BoxGeometry(R.legW, R.baseW, R.legSpread * 2), baseMat);
    base.position.set(fx, R.baseW / 2, 0);
    g.add(base);
  }

  // 顶梁(贯通两端 A 支架顶点,承托/连接整架)
  const beam = new THREE.Mesh(new THREE.BoxGeometry(R.len, R.beamH, R.beamW), beamMat);
  beam.position.set(0, R.h - R.beamH / 2 + 0.02, 0);
  beam.castShadow = true;
  g.add(beam);

  // 双侧玻璃「包」(±Z 各一组:每侧 packsPerSide 包,每包 n 片 + n-1 张垫纸 + 2 道打包带)
  // 2026-11-27 U-19-A:存储单位由「单片开放垛」改为真实原片的**包** ——
  //   真实原片厂来料每包 10~40 片、以打包带/铁架(或木箱)成包存储与吊运;演示取"开包可视"
  //   形态(玻璃不被箱体遮挡),包间留 packGap 供叉车单独取包。
  //   层叠质感仍由 T-062 的 InstancedMesh 一体堆垛提供(逐片错层/色调微变/垫纸内缩)。
  const pkgN = S.packsPerSide ?? 1;
  const sheetStep = S.t + S.padT;
  const pkgT = (S.n - 1) * sheetStep + S.t; // 一包厚度(片数 × 节距 + 首片厚)
  const bandMat = paintedMetal({ color: S.band?.color ?? 0x2a2f35 });
  for (const sz of [-1, 1]) {
    const st = new THREE.Group();
    st.name = sz > 0 ? '南侧玻璃包组' : '北侧玻璃包组';
    // y 抬升须覆盖「包沿斜靠方向偏移」造成的下沉:倾斜组内 local z=±off 的底边,
    // 旋转后世界 y 会低 |off|·sin(lean)(实测 2 包时第 2 包沉地 29mm)。
    // 抬到垫木顶面(y=0.07)而不是贴地 —— 玻璃底边应坐在垛底垫木上。
    // 取「整包离斜靠轴最远的角」:|off| + 半包厚 —— 只按包心算会让远端角沉进地面(实测 26mm)。
    const offMax = ((pkgN - 1) / 2) * (pkgT + (S.packGap ?? 0.05)) + pkgT / 2;
    const liftY = 0.07 + offMax * Math.sin(S.lean);
    st.position.set(0, liftY, sz * S.zOff);
    st.rotation.x = -sz * S.lean; // +Z 侧包顶朝 -Z 回靠支架
    for (let k = 0; k < pkgN; k++) {
      const off = (k - (pkgN - 1) / 2) * (pkgT + (S.packGap ?? 0.05)); // 包沿垛深排布
      // U-19-D 阶段二:一包 = 片组 + 2 道打包带 + 入库序号牌,**同组包装**成一个「吊运单元」。
      // 改前打包带与序号牌是 st(整侧包组)的直接子节点,行车把片组吊走时带/牌会留在原地。
      const unit = new THREE.Group();
      unit.name = `${g.name}-${st.name}第${k + 1}包-吊运单元`; // 不以「包」结尾,避免被探针当作第 9 个原片包
      // 整棵子树不进静态合批(堆场在 _staticMergeGroups 白名单里):16 条打包带共用 2 个材质,
      // crossParent 合并会把它们烘成挂在堆场根的 2 个静态 mesh —— 吊起整包时**带留在原架位**
      // (2026-11-30 M2 P1:改前只是把"带挂在 st 上"换成"被合批搬到根上",缺陷没真修掉)。
      unit.userData.noMerge = true;
      unit.position.z = off;
      const pile = createGlassStack({
        n: S.n, w: S.w, h: S.h, t: S.t,
        opacity: S.opacity,
        tint: S.tints[rackIdx],
        padT: S.padT, padColor: S.pad, padInset: S.padInset,
        jitter: S.jitter,
      });
      pile.group.name = `${g.name}-${st.name}第${k + 1}包`; // 全局唯一(含架号),供探针逐包核对
      pile.group.position.set(0, 0, 0); // 单元原点 = 堆垛原点 = 包底边中点(行车吊运的主运动量基准)
      unit.add(pile.group);
      // 打包带 ×2(真实原片包纵向两道聚酯带;带宽 35mm、略厚于板面 12mm)
      for (const frac of (S.band?.at ?? [-0.3, 0.3])) {
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(S.band?.w ?? 0.035, S.h + 0.03, pkgT + (S.band?.t ?? 0.012)),
          bandMat
        );
        band.position.set(frac * S.w, S.h / 2, 0);
        band.castShadow = true;
        unit.add(band);
      }
      // 包级先进先出序号牌(U-19-D):挂在包外表面中上部,随该包一同倾斜(真实原片包上
      // 挂牌/喷码的形态);序号不在此处就地编号 —— 全部包建完后由 packFifoSequence()
      // 按入库时刻统一分配,避免把 FIFO 顺序绑死在建模遍历次序上(那样判据会退化成恒等)。
      if (FIFO && FIFO.topLift) {
        const tex = makeFifoTexture();
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(FIFO.plateW, FIFO.plateH),
          new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide, transparent: true })
        );
        plate.name = `${pile.group.name}-入库序号牌`;
        // 挂**包顶面**(法向 +Y):俯视/斜俯视为演示主视角,8 块全可见;挂在侧面时内侧包
        // 的牌会被同组邻包挡住(每侧 2 包仅隔 0.12m,2026-11-29 M2 P2 实测 4/8 被埋)。
        plate.position.set(0, S.h + FIFO.topLift, 0);
        plate.rotation.x = -Math.PI / 2; // 平面法向由 +Z 转到 +Y(贴顶朝上)
        unit.add(plate);
        im.fifoPlates.push({ tex, pack: pile.group.name });
      }
      st.add(unit);
      im.units.push(unit);
    }
    g.add(st);
    // 垛底垫木(贴地垫块,承托整组包底边,防潮防滑)
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(S.w + 0.25, 0.07, 0.5 + (pkgN - 1) * (pkgT + (S.packGap ?? 0.05))),
      paintedMetal({ color: S.base })
    );
    plank.position.set(0, 0.035, sz * (S.zOff + 1.5 * Math.sin(S.lean) - 0.12));
    plank.receiveShadow = true;
    g.add(plank);
  }

  // 顶梁上方规格标签牌(双面可见,自发光式不随光照变暗;T-082 动态标签:
  // 批次/日期字段由 labels.update 周期重绘,纹理就地更新零新建)
  const labelData = {
    spec: L.specs[rackIdx],
    size: L.sizes[rackIdx],
    batch: '',
    date: '',
    tintHex: L.tintHex[rackIdx],
    qrSeed: ((L.qrSeed || 1) ^ ((rackIdx + 1) * 2654435761)) >>> 0, // 每架独立二维码
  };
  const labelTex = makeSpecTexture(labelData.spec, labelData.size, '', '', labelData.tintHex, labelData.qrSeed);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(L.w, L.h),
    new THREE.MeshBasicMaterial({
      map: labelTex,
      toneMapped: false,
      side: THREE.DoubleSide,
      transparent: true,
    })
  );
  plate.name = `规格标签${rackIdx + 1}`;
  plate.position.set(0, L.y, 0);
  g.add(plate);
  rackLabels[rackIdx] = { tex: labelTex, data: labelData };

  // ---------- T-159 真实 A 型架细节(对照真实悬臂存放架:橡胶防护垫/压料杆+绑带/叉车位/脚轮) ----------
  // 全部写入 im 预建 InstancedMesh(矩阵坐标为堆场 group 局部坐标,已含 rackX 偏移)。
  const d = new THREE.Object3D();
  const setM = (target, key, x, y, z, rx, ry, rz, sx, sy, sz) => {
    d.position.set(x, y, z);
    d.rotation.set(rx, ry, rz);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    target.setMatrixAt(im.idx[key]++, d.matrix);
  };
  for (const sx of [-1, 1]) {
    const fx = sx * (R.len / 2 - R.legW / 2 - 0.02);
    for (const sz of [-1, 1]) {
      const lx = rackX + fx;
      const lz = (sz * R.legSpread) / 2;
      // ① 斜腿橡胶防护垫(沿腿局部 Z 外移贴面,防刮划玻璃)
      d.position.set(lx, R.h / 2, lz);
      d.rotation.set(-sz * legAng, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      d.translateZ(R.legW / 2 + R.rubber.t / 2);
      d.updateMatrix();
      im.rubberIM.setMatrixAt(im.idx.rubber++, d.matrix);
      // ② 重型脚轮(四脚:轮 + 连接托)
      d.position.set(lx, R.caster.wheelR, sz * R.legSpread);
      d.rotation.set(Math.PI / 2, 0, 0); // 轮轴沿 Z,可沿 X 滚行
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      im.casterIM.setMatrixAt(im.idx.caster++, d.matrix);
      d.position.set(lx, R.caster.wheelR + 0.09, sz * R.legSpread);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      im.bracketIM.setMatrixAt(im.idx.bracket++, d.matrix);
    }
  }
  // ③ 压料杆 + 张力绑带(±Z 玻璃垛各一套,固定玻璃防滑片)
  const barY = S.h * R.press.barY;
  const yBot = 0.12;
  for (const sz of [-1, 1]) {
    const bz = sz * (S.zOff - 0.12);
    setM(im.barIM, 'bar', rackX, barY, bz, 0, 0, 0, 1, 1, 1);
    for (const sgn of [-1, 1]) {
      const len = barY - yBot;
      setM(im.strapIM, 'strap', rackX + sgn * R.len * R.press.strapX, (barY + yBot) / 2, bz, 0, 0, 0, 1, len, 1);
    }
  }
  // ④ 底档叉车位(两端各一 U 形进叉隧道,双板夹口供叉车进叉)
  const px = R.len / 2 - R.fork.pocketX;
  for (const sgn of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      setM(im.forkIM, 'fork', rackX + sgn * px + s2 * R.fork.slotW / 2, R.fork.slotH / 2, 0, 0, 0, 0, 1, 1, 1);
    }
  }

  group.add(g);
}

// ---------- ④ 区域标识牌(南缘立柱 + 双面牌) ----------
function addSign(group) {
  const S = RAWYARD.sign;
  const g = new THREE.Group();
  g.name = '原片堆场标识牌';
  // 立柱
  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, S.postH, 0.14),
    paintedMetal({ color: 0x2f3a44 })
  );
  post.position.set(0, S.postH / 2, 0);
  post.castShadow = true;
  g.add(post);
  // 双面牌(Box 六面材质:前后两面贴标识纹理,侧面深色)
  const tex = makeYardSignTexture();
  const dark = paintedMetal({ color: 0x1b2733, roughness: 0.6 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(S.w, S.h, 0.05),
    [
      dark, dark, dark, dark,
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), // +Z(面朝南/参观侧)
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), // -Z(面朝北)
    ]
  );
  board.name = '区域标识牌面';
  board.position.set(0, S.y, 0);
  g.add(board);
  g.position.set(S.x, 0, S.z);
  group.add(g);
}

// ---------- 入口:构建原片堆场 ----------
export function createRawYard(scene) {
  const group = new THREE.Group();
  group.name = '原片堆场';
  group.position.set(RAWYARD.pos.x, 0, RAWYARD.pos.z);

  const rackLabels = [];
  const R = RAWYARD.rack;
  const legLen = Math.sqrt(R.legSpread * R.legSpread + R.h * R.h);
  const N = R.xPos.length;

  // T-159 真实 A 型架细节:预建实例化网格(橡胶防护垫/脚轮/压料杆/张力绑带/叉车位),
  // 全部走 InstancedMesh,避免堆场 mesh 数显著增长(对照真实悬臂存放架 1:1 形态)。
  const rubberIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(R.legW * 0.92, legLen * R.rubber.frac, R.rubber.t),
    rubberMaterial({ color: R.rubber.color }), N * 4);
  const casterIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(R.caster.wheelR, R.caster.wheelR, R.caster.wheelT, 14),
    rubberMaterial({ color: R.caster.color }), N * 4);
  const bracketIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.14, 0.06),
    paintedMetal({ color: R.caster.bracket }), N * 4);
  const barIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(R.len * 0.92, R.press.barH, R.press.barW),
    paintedMetal({ color: R.press.barColor }), N * 2);
  const strapIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(R.press.strapW, 1, R.press.strapW),
    paintedMetal({ color: R.press.strapColor }), N * 4);
  const forkIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(R.fork.slotT, R.fork.slotH, R.legSpread * 1.1),
    paintedMetal({ color: R.fork.color }), N * 4);
  for (const m of [rubberIM, casterIM, bracketIM, barIM, strapIM, forkIM]) {
    m.castShadow = true;
    group.add(m);
  }
  const idx = { rubber: 0, caster: 0, bracket: 0, bar: 0, strap: 0, fork: 0 };
  const im = { rubberIM, casterIM, bracketIM, barIM, strapIM, forkIM, idx, fifoPlates: [], units: [] };

  RAWYARD.rack.xPos.forEach((rx, i) => addRack(group, rx, i, rackLabels, im));
  for (const k of ['rubberIM', 'casterIM', 'bracketIM', 'barIM', 'strapIM', 'forkIM']) {
    im[k].instanceMatrix.needsUpdate = true;
    im[k].computeBoundingSphere();
  }
  addSign(group);

  // ---------- 包级先进先出序号(U-19-D 阶段一) ----------
  // 全部包建完后统一分配序号(入库时刻升序):牌面文案与库存台账的扣减顺序同源
  // (src/sim/raw-yard.js),避免"牌子写一套、台账扣一套"。重复包名如实回传给守卫
  // (静默去重会让号码错位,是更坏的失败方式)。
  let fifoShip = { total: 0, seqOf: {}, order: [], inbound: [], duplicateIds: [], tieCount: 0 };
  if (RAWYARD.fifo && im.fifoPlates.length) {
    const F = RAWYARD.fifo;
    const inbound = Array.isArray(F.inbound) ? F.inbound : [];
    const list = im.fifoPlates.map((p, i) => ({
      id: p.pack,
      inboundAt: Number.isFinite(inbound[i]) ? inbound[i] : i * 45, // 未逐个登记时按 45min 顺延
    }));
    const seq = packFifoSequence(list);
    for (const p of im.fifoPlates) drawFifo(p.tex, fifoPlateText(seq.seqOf[p.pack], seq.total));
    fifoShip = {
      total: seq.total, seqOf: seq.seqOf, order: seq.order,
      inbound: list.map((x) => x.inboundAt),
      duplicateIds: seq.duplicateIds, tieCount: seq.tieCount,
    };
  }

  // ---------- 作业分区:待检区 / 破损区(U-19-D 阶段一) ----------
  if (RAWYARD.zone) {
    addZone(group, RAWYARD.zone.det, 'det');
    addZone(group, RAWYARD.zone.dmg, 'dmg');
  }

  // ---------- 包位姿台账(U-19-D 阶段二,行车吊运的事实源) ----------
  // 每个吊运单元的位姿**从真实世界矩阵反读**:原点 = 包底边中点(堆垛原点),倾角取绕 X 欧拉。
  // 不在第二处用三角函数复算(13° 倾角下重心/底边/角点的关系极易写反 —— U-19-C 已踩过)。
  // 同时留存「父组 + 局部矩阵」,供行车落包后**逐位复原**(不靠累加位移回位,避免漂移)。
  group.updateWorldMatrix(true, true);
  const invYard = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const packs = im.units.map((u) => {
    u.updateWorldMatrix(true, false);
    tmpP.setFromMatrixPosition(u.matrixWorld).applyMatrix4(invYard);
    u.getWorldQuaternion(tmpQ);
    tmpE.setFromQuaternion(tmpQ, 'XYZ');
    return {
      name: u.name,
      unit: u,
      parent: u.parent,
      local: u.matrix.clone(),
      pose: { x: tmpP.x, yBottom: tmpP.y, z: tmpP.z, tilt: tmpE.x },
    };
  });
  // 出库包 = 入库最早的包:与牌面序号 `fifoPlateText(seq=1)` 同一排序(`fifoAllocate` 也用它)
  const firstPack = fifoShip.order && fifoShip.order.length ? fifoShip.order[0] : '';
  const target = packs.find((p) => p.name === `${firstPack}-吊运单元`) || packs[0] || null;

  scene.add(group);

  // ---------- 标签动态化(T-082):批次轮换 + 日期刷新 ----------
  // update(now):批次序号递增(模拟新批次到货),日期取当前系统日期,就地重绘画布
  // (needsUpdate 零新建纹理);snapshot():批次快照供自动化断言。
  let batchSeq = 0;
  const L = RAWYARD.label;
  function update(now) {
    const t = now && now.getTime ? now : new Date();
    batchSeq += 1;
    const y = t.getFullYear();
    const m = String(t.getMonth() + 1).padStart(2, '0');
    const d = String(t.getDate()).padStart(2, '0');
    const date = y + '-' + m + '-' + d;
    for (let i = 0; i < rackLabels.length; i += 1) {
      const rl = rackLabels[i];
      rl.data.batch = L.batchPrefix + date + '-' + String(batchSeq * 10 + i + 1).padStart(3, '0');
      rl.data.date = date;
      drawSpec(rl.tex.image.getContext('2d'), 512, 256,
        rl.data.spec, rl.data.size, rl.data.batch, rl.data.date, rl.data.tintHex, rl.data.qrSeed);
      rl.tex.needsUpdate = true;
    }
    return batchSeq;
  }
  function snapshot() {
    return {
      rackCount: rackLabels.length,
      batchSeq,
      labels: rackLabels.map((rl) => ({ spec: rl.data.spec, size: rl.data.size, batch: rl.data.batch, date: rl.data.date })),
      // U-19-D:作业分区(中心/尺寸/线色/文案)与包级先进先出序号(牌面事实源)
      zones: RAWYARD.zone ? {
        det: {
          name: '待检区', x: RAWYARD.zone.det.x, z: RAWYARD.zone.det.z,
          w: RAWYARD.zone.det.w, d: RAWYARD.zone.det.d,
          line: RAWYARD.zone.det.wLine, label: RAWYARD.zone.det.plate,
        },
        dmg: {
          name: '破损区', x: RAWYARD.zone.dmg.x, z: RAWYARD.zone.dmg.z,
          w: RAWYARD.zone.dmg.w, d: RAWYARD.zone.dmg.d,
          line: RAWYARD.zone.dmg.wLine, label: RAWYARD.zone.dmg.plate,
        },
      } : null,
      fifo: fifoShip,
    };
  }

  return { group, labels: { update, snapshot }, packs, craneTarget: target, fifo: fifoShip };
}
