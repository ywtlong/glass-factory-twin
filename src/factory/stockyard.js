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
import * as THREE from 'three';
import { RAWYARD } from '../config/factory-layout.js';
import { paintedMetal, rubberMaterial } from './materials.js';
import { createGlassStack } from '../fx/glass-stack.js';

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
function makeYardSignTexture() {
  const w = 1024, h = 320;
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

// ---------- ① 单座 A 型架 + 双侧玻璃垛 + 顶梁标签 ----------
function addRack(group, rackX, rackIdx, rackLabels, im) {
  const R = RAWYARD.rack;
  const S = RAWYARD.stack;
  const L = RAWYARD.label;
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

  // 双侧玻璃垛(±Z 各一堆:12 片 + 11 垫纸,T-062 层叠升级:InstancedMesh 一体堆垛,
  // 逐片错层/微转/色调微变 → 层叠折射质感;整体按 lean 倾角斜靠)
  for (const sz of [-1, 1]) {
    const st = new THREE.Group();
    st.name = sz > 0 ? '南侧玻璃垛' : '北侧玻璃垛';
    st.position.set(0, 0.03, sz * S.zOff); // +0.03 抵消斜靠端片穿地
    st.rotation.x = -sz * S.lean; // +Z 侧垛顶朝 -Z 回靠支架
    const pile = createGlassStack({
      n: S.n, w: S.w, h: S.h, t: S.t,
      opacity: S.opacity,
      tint: S.tints[rackIdx],
      padT: S.padT, padColor: S.pad, padInset: S.padInset,
      jitter: S.jitter,
    });
    st.add(pile.group);
    g.add(st);
    // 垛底垫木(贴地垫块,承托玻璃垛底边,防潮防滑)
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(S.w + 0.25, 0.07, 0.5),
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
  const im = { rubberIM, casterIM, bracketIM, barIM, strapIM, forkIM, idx };

  RAWYARD.rack.xPos.forEach((rx, i) => addRack(group, rx, i, rackLabels, im));
  for (const k of ['rubberIM', 'casterIM', 'bracketIM', 'barIM', 'strapIM', 'forkIM']) {
    im[k].instanceMatrix.needsUpdate = true;
    im[k].computeBoundingSphere();
  }
  addSign(group);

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
    };
  }

  return { group, labels: { update, snapshot } };
}
