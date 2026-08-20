// 成品区(T-034 → T-134 重建模):立式玻璃成品库
// 形态:厂区南侧成品区(夹胶线南、南主干道北)——
//   完成生产的中空/夹胶/钢化玻璃经 AGV 转运至此,按真实建筑玻璃成品库形态
//   立式分层存放待发货。依据(Web 搜索 2026-08-14):
//     · 红升货架"重型横梁货架定制,适用于玻璃厂,可选防滑垫,层高按 50mm 倍数
//       可调,单层承重 1-5 吨"—— 牛腿横梁立体货架;
//     · 钢化玻璃专用货架"支撑框架方管/槽钢焊接 + 防震橡胶垫 + 调节装置,玻璃
//       垂直放置且受力均匀,避免晃动倾倒"—— 玻璃斜立存放;
//     · 玻璃厂 L/A 字架"玻璃斜立存放,既可用地牛/叉车移位,也可行车装卸"——
//       叉车搬运;
//     · 堆垛机线边立库/WMS"批次、效期追溯,库存准确率达 99.99%,无缝对接产线"——
//       数字看板(呼应每片玻璃独立 ID 溯源)。
//   组成:
//   ① 立式玻璃货架 ×N(牛腿横梁式:四立柱 + 每层前后牛腿横梁;玻璃斜立分层存放);
//   ② 每库位 1 垛成品(木托盘 + 玻璃×n + 垫纸 + 缠绕膜 + 四角护角 + 打包带 + 标签);
//   ③ 叉车(平衡重式,成品区搬运/上架,去品牌化工业橙);
//   ④ WMS 数字看板(库存/批次/效期追溯,每片玻璃独立 ID 扫码溯源);
//   ⑤ 区域西缘"成品区"双面标识牌。
// 全部走 T-021 材质库;坐标均为相对成品区中心(34,36)偏移。
import * as THREE from 'three';
import { FINISHEDGOODS } from '../config/factory-layout.js';
import { paintedMetal, glassMaterial, plasticMaterial, brushedMetal, rubberMaterial } from './materials.js';

// ---------- 成品标签纹理(白底蓝条:产品名 + 规格 + 订单号/日期) ----------
function makeLabelTexture(product, spec, orderNo) {
  const w = 512, h = 384;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#' + product.tint.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, w, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(FINISHEDGOODS.label.title, w / 2, 42);
  ctx.fillStyle = '#1c2733';
  ctx.font = 'bold 78px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(product.name, w / 2, 168);
  ctx.fillStyle = '#4a5a68';
  ctx.font = '64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(spec, w / 2, 258);
  ctx.fillStyle = '#7a8a99';
  ctx.font = '42px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(orderNo + ' · ' + FINISHEDGOODS.label.date, w / 2, 342);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 区域标识牌纹理(中英双语,自发光式) ----------
function makeZoneSignTexture() {
  const w = 1024, h = 320;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1b2733';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7a8b5f';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 128px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('成品区', w / 2, 128);
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '62px Arial, sans-serif';
  ctx.fillText('FINISHED GOODS', w / 2, 252);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- WMS 数字看板纹理(库存/批次/效期/ID 追溯) ----------
function makeWmsTexture() {
  const w = 1024, h = 600;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0b1622';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#11324d';
  ctx.fillRect(0, 0, w, 72);
  ctx.fillStyle = '#37e0c8';
  ctx.font = 'bold 46px "Microsoft YaHei",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('WMS 成品仓储管理系统', 26, 38);
  ctx.fillStyle = '#7fd1ff';
  ctx.font = '30px "Microsoft YaHei",sans-serif';
  ctx.fillText('在库 1,280 片 · 库位 36 · 周转 98.6% · 实时同步产线', 26, 112);
  // 表头
  ctx.fillStyle = '#1c3a52';
  ctx.fillRect(24, 148, w - 48, 46);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 28px "Microsoft YaHei",sans-serif';
  ctx.fillText('批次/订单', 40, 172);
  ctx.fillText('品种', 366, 172);
  ctx.fillText('片数', 566, 172);
  ctx.fillText('效期', 690, 172);
  ctx.fillText('玻璃 ID 追溯', 852, 172);
  const rows = [
    ['SO-20260804-001', '钢化 6mm', '320', '2026-12', 'GL-0042…'],
    ['SO-20260804-007', '中空 5+12A+5', '210', '2026-12', 'GL-0118…'],
    ['SO-20260804-013', '夹胶 6+1.52PVB', '180', '2027-01', 'GL-0190…'],
    ['SO-20260804-021', '钢化 8mm', '240', '2027-01', 'GL-0263…'],
    ['SO-20260804-028', '中空 6+9A+6', '330', '2027-02', 'GL-0331…'],
  ];
  ctx.font = '26px "Microsoft YaHei",sans-serif';
  rows.forEach((r, i) => {
    const y = 222 + i * 64;
    if (i % 2 === 0) { ctx.fillStyle = '#0e2233'; ctx.fillRect(24, y - 28, w - 48, 54); }
    ctx.fillStyle = '#dff0ff'; ctx.fillText(r[0], 40, y);
    ctx.fillStyle = '#9fe6c8'; ctx.fillText(r[1], 366, y);
    ctx.fillStyle = '#ffd98a'; ctx.fillText(r[2], 566, y);
    ctx.fillStyle = '#bfcad6'; ctx.fillText(r[3], 690, y);
    ctx.fillStyle = '#7fd1ff'; ctx.fillText(r[4], 852, y);
  });
  ctx.fillStyle = '#5f7d93';
  ctx.font = '22px "Microsoft YaHei",sans-serif';
  ctx.fillText('每片玻璃独立 ID · 扫码溯源 · 批次/效期全程可追溯', 26, h - 30);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- ② 单垛包装成品(木托盘 + 玻璃垛 + 缠绕膜 + 护角 + 打包带 + 标签) ----------
function addOnePack(parent, lx, ly, lz, pi, packIdx) {
  const P = FINISHEDGOODS.pack;
  const L = FINISHEDGOODS.label;
  const woodMat = paintedMetal({ color: P.pallet.color, roughness: 0.65 });
  const palletTop = ly + P.pallet.block + P.pallet.h;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(P.pallet.w, P.pallet.h, P.pallet.d), woodMat);
  panel.position.set(lx, ly + P.pallet.h / 2, lz);
  panel.receiveShadow = true;
  parent.add(panel);
  for (const sz of [-1, 1]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.08, P.pallet.block, P.pallet.block), woodMat);
    block.position.set(lx, ly + P.pallet.block / 2, lz + sz * (P.pallet.d / 2 - 0.08));
    parent.add(block);
  }
  // 玻璃垛组(玻璃/垫纸/膜/护角/带/标签,整体按 backTilt 倾角斜立)
  const pile = new THREE.Group();
  pile.name = `成品玻璃垛${packIdx + 1}`;
  const gh = P.gh[pi];
  pile.position.set(lx, palletTop + gh / 2, lz);
  pile.rotation.x = -FINISHEDGOODS.rack.backTilt;
  const glassMat = glassMaterial({ color: P.tints[pi], opacity: 0.6 });
  const padMat = plasticMaterial({ color: 0xcfd6dc, roughness: 0.7 });
  const stepZ = P.t + P.gap;
  const halfN = (P.n - 1) / 2;
  // 玻璃片:同几何同材质,合并为单 InstancedMesh(视觉/位置/材质完全不变,消除 P.n 次 draw call)
  const sheetIM = new THREE.InstancedMesh(new THREE.BoxGeometry(P.w, gh, P.t), glassMat, P.n);
  sheetIM.name = `成品玻璃片阵${packIdx + 1}`;
  sheetIM.castShadow = true;
  const _d = new THREE.Object3D();
  for (let i = 0; i < P.n; i++) {
    _d.position.set(0, 0, (i - halfN) * stepZ);
    _d.rotation.set(0, 0, 0);
    _d.scale.set(1, 1, 1);
    _d.updateMatrix();
    sheetIM.setMatrixAt(i, _d.matrix);
  }
  sheetIM.instanceMatrix.needsUpdate = true;
  pile.add(sheetIM);
  // 垫纸:同几何同材质,合并为单 InstancedMesh(P.n-1 片)
  if (P.n > 1) {
    const padIM = new THREE.InstancedMesh(new THREE.BoxGeometry(P.w, gh, P.padT), padMat, P.n - 1);
    padIM.name = `成品垫纸阵${packIdx + 1}`;
    for (let i = 0; i < P.n - 1; i++) {
      _d.position.set(0, 0, (i - halfN) * stepZ + P.t / 2 + P.padT / 2);
      _d.rotation.set(0, 0, 0);
      _d.scale.set(1, 1, 1);
      _d.updateMatrix();
      padIM.setMatrixAt(i, _d.matrix);
    }
    padIM.instanceMatrix.needsUpdate = true;
    pile.add(padIM);
  }
  const filmW = P.w + 0.06;
  const filmD = P.n * stepZ + 0.05;
  const film = new THREE.Mesh(
    new THREE.BoxGeometry(filmW, gh, filmD),
    glassMaterial({ color: P.film.color, opacity: P.film.opacity, metalness: 0, roughness: P.film.roughness, transmission: 0 })
  );
  pile.add(film);
  const cw = P.corner.w;
  const cx = filmW / 2 - cw / 2, cz = filmD / 2 - cw / 2;
  for (const sx2 of [-1, 1]) {
    for (const sz2 of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(cw, gh, cw), paintedMetal({ color: P.corner.color, roughness: 0.8 }));
      corner.position.set(sx2 * cx, 0, sz2 * cz);
      pile.add(corner);
    }
  }
  const strapMat = plasticMaterial({ color: P.strap.color, roughness: 0.6 });
  for (const f of [0.33, 0.67]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(P.strap.w, P.strap.h, P.strap.d), strapMat);
    strap.position.set(0, -gh / 2 + gh * f, filmD / 2 + P.strap.d / 2 + 0.002);
    pile.add(strap);
  }
  const product = FINISHEDGOODS.product[pi];
  const orderNo = L.orderPre + String(packIdx + 1).padStart(3, '0');
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(L.w, L.h),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(product, product.spec, orderNo), toneMapped: false, side: THREE.DoubleSide, transparent: true })
  );
  label.name = `成品标签${packIdx + 1}`;
  label.position.set(0, gh / 2 - L.topGap, filmD / 2 + 0.005);
  pile.add(label);
  parent.add(pile);
}

// ---------- ① 单座立式玻璃货架(牛腿横梁式) + 各层成品垛 ----------
function addVerticalRack(group, x, z, idx) {
  const R = FINISHEDGOODS.rack;
  const P = FINISHEDGOODS.pack;
  const g = new THREE.Group();
  g.name = `立式玻璃货架${idx + 1}`;
  g.position.set(x, 0, z);
  const postMat = paintedMetal({ color: R.postColor });
  const beamMat = paintedMetal({ color: R.beamColor });
  const totalH = R.baseY + R.tiers * R.tierH;
  const halfW = R.bayW / 2;
  // 四立柱(前/后各二)→ 合并为单 InstancedMesh(几何/材质/坐标/投影不变,消除 4 次 draw call)
  const postIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, totalH, 0.12), postMat, 4);
  postIM.name = `货架立柱阵${idx + 1}`;
  postIM.castShadow = true;
  const _pd = new THREE.Object3D();
  let _pi = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      _pd.position.set(sx * halfW, totalH / 2, sz * 0.18);
      _pd.rotation.set(0, 0, 0);
      _pd.scale.set(1, 1, 1);
      _pd.updateMatrix();
      postIM.setMatrixAt(_pi++, _pd.matrix);
    }
  }
  postIM.instanceMatrix.needsUpdate = true;
  g.add(postIM);
  // 顶部连接梁(前/后,沿 X)→ 合并为单 InstancedMesh
  const topIM = new THREE.InstancedMesh(new THREE.BoxGeometry(R.bayW + 0.24, 0.1, 0.1), beamMat, 2);
  topIM.name = `货架顶梁阵${idx + 1}`;
  let _ti = 0;
  for (const sz of [-1, 1]) {
    _pd.position.set(0, totalH - 0.05, sz * 0.18);
    _pd.rotation.set(0, 0, 0);
    _pd.scale.set(1, 1, 1);
    _pd.updateMatrix();
    topIM.setMatrixAt(_ti++, _pd.matrix);
  }
  topIM.instanceMatrix.needsUpdate = true;
  g.add(topIM);
  // 每层牛腿横梁(前/后)→ 合并为单 InstancedMesh(depth 0.12,与改造前一致)
  const tierIM = new THREE.InstancedMesh(new THREE.BoxGeometry(R.bayW + 0.24, 0.1, 0.12), beamMat, R.tiers * 2);
  tierIM.name = `货架层梁阵${idx + 1}`;
  tierIM.castShadow = true;
  let _bi = 0;
  for (let t = 0; t < R.tiers; t++) {
    const y = R.baseY + (t + 1) * R.tierH;
    for (const sz of [-1, 1]) {
      _pd.position.set(0, y, sz * 0.18);
      _pd.rotation.set(0, 0, 0);
      _pd.scale.set(1, 1, 1);
      _pd.updateMatrix();
      tierIM.setMatrixAt(_bi++, _pd.matrix);
    }
  }
  tierIM.instanceMatrix.needsUpdate = true;
  g.add(tierIM);
  // 各层放成品包装垛(玻璃斜立),品种按列轮换
  const pi = idx % FINISHEDGOODS.product.length;
  for (let t = 0; t < R.tiers; t++) {
    const ly = R.baseY + (t + 1) * R.tierH + 0.06; // 托盘底坐落层板顶面
    addOnePack(g, 0, ly, R.leanZ, pi, idx * R.tiers + t);
  }
  group.add(g);
}

// ---------- ③ 叉车(平衡重式,成品区搬运/上架) ----------
function addForklift(group, c) {
  const g = new THREE.Group();
  g.name = '叉车';
  g.position.set(c.x, 0, c.z);
  g.rotation.y = c.ry;
  const bodyMat = paintedMetal({ color: c.body, roughness: 0.5 });
  const darkMat = paintedMetal({ color: 0x2c3542 });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.9), bodyMat);
  chassis.position.set(-0.1, 0.45, 0);
  chassis.castShadow = true;
  g.add(chassis);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.85), bodyMat);
  counter.position.set(-0.75, 0.55, 0);
  g.add(counter);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.8), darkMat);
  cab.position.set(-0.1, 1.05, 0);
  g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.9), darkMat);
  roof.position.set(-0.1, 1.45, 0);
  g.add(roof);
  const mastMat = paintedMetal({ color: c.mast });
  for (const sz of [-1, 1]) {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), mastMat);
    mast.position.set(0.6, 1.0, sz * 0.28);
    g.add(mast);
  }
  const forkMat = brushedMetal({ color: c.fork });
  for (const sz of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.12), forkMat);
    fork.position.set(1.05, 0.18, sz * 0.22);
    g.add(fork);
  }
  const wheelMat = rubberMaterial({ color: c.wheel });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * 0.5, 0.28, sz * 0.42);
      g.add(wheel);
    }
  }
  group.add(g);
}

// ---------- ④ WMS 数字看板(库存/批次/效期/ID 追溯) ----------
function addWmsBoard(group, c) {
  const g = new THREE.Group();
  g.name = 'WMS 库存看板';
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, c.postH, 0.12), paintedMetal({ color: 0x2f3a44 }));
  post.position.set(0, c.postH / 2, 0);
  post.castShadow = true;
  g.add(post);
  const tex = makeWmsTexture();
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, c.h, c.w),
    [
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      paintedMetal({ color: 0x0b1622 }), paintedMetal({ color: 0x0b1622 }),
      paintedMetal({ color: 0x0b1622 }), paintedMetal({ color: 0x0b1622 }),
    ]
  );
  screen.name = 'WMS 屏幕';
  screen.position.set(0, c.y, 0);
  g.add(screen);
  g.position.set(c.x, 0, c.z);
  group.add(g);
}

// ---------- ⑤ 区域标识牌(西缘立柱 + 双面牌,面朝西/东) ----------
function addSign(group) {
  const S = FINISHEDGOODS.sign;
  const g = new THREE.Group();
  g.name = '成品区标识牌';
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, S.postH, 0.14), paintedMetal({ color: 0x2f3a44 }));
  post.position.set(0, S.postH / 2, 0);
  post.castShadow = true;
  g.add(post);
  const tex = makeZoneSignTexture();
  const dark = paintedMetal({ color: 0x1b2733, roughness: 0.6 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, S.h, S.w),
    [
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      dark, dark, dark, dark,
    ]
  );
  board.name = '成品区标识牌面';
  board.position.set(0, S.y, 0);
  g.add(board);
  g.position.set(S.x, 0, S.z);
  group.add(g);
}

// ---------- ⑧ 黄黑警示围挡线 + 四角警告牌(成品库强制安全告知) ----------
// 黄黑斜纹危险警示纹理(贴地面围挡线顶面)
function makeHazardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#1b1b1b';
  // 45° 斜条纹
  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(Math.PI / 4);
  for (let i = -80; i < 80; i += 22) {
    ctx.fillRect(i, -80, 11, 160);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// 警告牌纹理(黄底黑框 + 黑色三角感叹号 + 中文标题/副标)
function makeWarnTexture(title, sub) {
  const w = 512, h = 400;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1b1b1b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  // 黑色三角感叹号
  ctx.fillStyle = '#1b1b1b';
  ctx.beginPath();
  ctx.moveTo(w / 2, 60);
  ctx.lineTo(w / 2 - 78, 215);
  ctx.lineTo(w / 2 + 78, 215);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(w / 2 - 13, 120, 26, 56);
  ctx.beginPath();
  ctx.arc(w / 2, 196, 14, 0, Math.PI * 2);
  ctx.fill();
  // 中文标题 + 副标
  ctx.fillStyle = '#1b1b1b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(title, w / 2, 290);
  ctx.font = '40px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(sub, w / 2, 352);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// 地面黄黑警示围挡线(4 段,勾勒储区矩形边界)
function addWarnLine(group, line, rect) {
  const dark = paintedMetal({ color: 0x20262d, roughness: 0.8 });
  const haz = makeHazardTexture();
  const Lx = rect.xMax - rect.xMin;
  const Lz = rect.zMax - rect.zMin;
  const edges = [
    { x: (rect.xMin + rect.xMax) / 2, z: rect.zMin, len: Lx, axis: 'x' },
    { x: (rect.xMin + rect.xMax) / 2, z: rect.zMax, len: Lx, axis: 'x' },
    { x: rect.xMin, z: (rect.zMin + rect.zMax) / 2, len: Lz, axis: 'z' },
    { x: rect.xMax, z: (rect.zMin + rect.zMax) / 2, len: Lz, axis: 'z' },
  ];
  for (const e of edges) {
    const geo = e.axis === 'x'
      ? new THREE.BoxGeometry(e.len, line.h, line.w)
      : new THREE.BoxGeometry(line.w, line.h, e.len);
    const t = haz.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (e.axis === 'x') t.repeat.set(Math.max(1, Math.round(e.len / 0.3)), 1);
    else t.repeat.set(1, Math.max(1, Math.round(e.len / 0.3)));
    const mats = [
      dark, dark,
      new THREE.MeshBasicMaterial({ map: t, toneMapped: false }),
      dark, dark, dark,
    ];
    const bar = new THREE.Mesh(geo, mats);
    bar.name = '成品区警示围挡线';
    bar.position.set(e.x, line.h / 2, e.z);
    bar.receiveShadow = true;
    group.add(bar);
  }
}

// 四角黄底黑字三角形警告牌(立柱 + 双面牌)
function addWarnSigns(group, warn) {
  for (let i = 0; i < warn.signs.length; i++) {
    const s = warn.signs[i];
    const g = new THREE.Group();
    g.name = `成品区警示牌${i + 1}`;
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, warn.postH, 0.08),
      paintedMetal({ color: warn.postColor, roughness: 0.7 })
    );
    post.position.set(0, warn.postH / 2, 0);
    post.castShadow = true;
    g.add(post);
    const tex = makeWarnTexture(s.title, s.sub);
    const dark = paintedMetal({ color: 0x20262d });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, warn.boardH, warn.boardW),
      [
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
        dark, dark, dark, dark,
      ]
    );
    board.name = `警示牌面·${s.title}`;
    board.position.set(0, warn.boardY, 0);
    g.add(board);
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.ry;
    group.add(g);
  }
}

// ---------- 入口:构建成品区(立式玻璃成品库) ----------
export function createFinishedGoods(scene) {
  const group = new THREE.Group();
  group.name = '成品区';
  group.position.set(FINISHEDGOODS.pos.x, 0, FINISHEDGOODS.pos.z);
  const R = FINISHEDGOODS.rack;
  let idx = 0;
  for (const rz of R.rows) {
    for (const rx of R.xPos) {
      addVerticalRack(group, rx, rz, idx);
      idx++;
    }
  }
  addForklift(group, FINISHEDGOODS.forklift);
  addWmsBoard(group, FINISHEDGOODS.wms);
  addSign(group);
  addWarnLine(group, FINISHEDGOODS.warn.line, FINISHEDGOODS.warn.line.rect);
  addWarnSigns(group, FINISHEDGOODS.warn);
  scene.add(group);
  return group;
}
