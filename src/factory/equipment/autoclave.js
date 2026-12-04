// 高压釜(T-018 初建 / T-026 细节升级):夹胶玻璃最终压合(高温高压)
// 组成:① 罐体(水平圆柱 + 东端封头 + 西端门框法兰 + 鞍式支座×2 + 保温环箍,
//         内衬暗色内壁,开门可见罐内纵深)+ 设备基础(地坪板四周黄黑警示线,T-026);
//      ② 液压快开门(西端:大圆门盘 + 顶部吊轨 + 吊架滑车,门盘沿 Z 侧移开闭;
//         液压缸缸体固定于罐顶、活塞杆端接滑车随门伸缩;T-026:缸体两端缸头法兰 +
//         黑色高压油管×2 沿罐壁下行引至北侧液压站(油箱/电机泵组/小压力表));
//      ③ 轨道小车(轨道自罐内延伸至门外 + 平板小车 + 车轮×4,台面高 0.92
//         与其他线等高,装载夹胶玻璃单元×2;T-026:车轮轮缘环 + 轨道下轨枕×8 +
//         玻璃单元四角护架(立柱+顶部横杆)防滑移);
//      ④ 压力/温度表(罐顶近门端,CanvasTexture 表盘数字刻度 + 红色指针 +
//         T-026:表盘玻璃罩 + 针毂);
//      ⑤ 警示标识(罐壁中文警示牌 + 顶部红色旋转警示灯 + T-026:蜂鸣器 +
//         罐体东端"当心烫伤"警示牌)。
// MP-07(U-13 溯源 §3.1#7,docs/modeling-provenance.md):釜尾双安全阀 +
//      泄压消音管(GB/T 150 压力容器强制配置,超压自动泄放)+ 圆盘温度
//      记录仪(机械记录纸走纸,工艺温度曲线存档,质检追溯)。
// 工艺:真空预压后的夹层单元装入轨道小车 → 小车推入罐内 → 快开门关闭 →
//      高温(≈135℃)高压(≈1.3MPa)保压数小时,PVB 与玻璃最终熔合 →
//      泄压开门 → 小车拉出,夹胶玻璃成品下线。
// 去品牌化:参考行业主流玻璃夹胶高压釜(水平圆柱 + 快开门 + 轨道小车)形态,不含品牌标识。
// 关节(供 T-041 夹胶工艺动画 / T-035 骨骼封装复用):
//      joints.door 快开门(Z 侧移)、joints.rod 活塞杆(随门伸缩)、
//      joints.cart 轨道小车(X 出入罐)、joints.needleP/needleT 表针微摆、
//      joints.beacon 红色警示灯旋转。
import * as THREE from 'three';
import { AUTOCLAVE } from '../../config/equipment-config.js';
import { brushedMetal, paintedMetal, glassMaterial, rubberMaterial } from '../materials.js'; // T-021 材质库
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- Canvas 纹理(表盘 / 警示牌,中文,复用布局层方案) ----------
// 表盘(T-026 升级):白底 + 外圈 + 主/次刻度 + 数字标签(0~max)+ 当前值红色弧 + 标题/单位
function makeGaugeTexture(title, unit, max, val01) {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f5f7f9';
  ctx.fillRect(0, 0, s, s);
  // 外圈
  ctx.strokeStyle = '#2f3a44';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 8, 0, Math.PI * 2);
  ctx.stroke();
  // 刻度(0.75π ~ 2.25π):20 等分,主刻度(每 5 格)带数字标签
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  for (let i = 0; i <= 20; i++) {
    const a = a0 + (a1 - a0) * (i / 20);
    const major = i % 5 === 0;
    ctx.beginPath();
    ctx.moveTo(s / 2 + Math.cos(a) * (s / 2 - 30), s / 2 + Math.sin(a) * (s / 2 - 30));
    ctx.lineTo(s / 2 + Math.cos(a) * (s / 2 - 14), s / 2 + Math.sin(a) * (s / 2 - 14));
    ctx.strokeStyle = '#222a33';
    ctx.lineWidth = major ? 6 : 3;
    ctx.stroke();
    if (major) {
      const v = max * (i / 20);
      const txt = max < 10 ? v.toFixed(1) : String(Math.round(v));
      ctx.font = 'bold 30px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#222a33';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, s / 2 + Math.cos(a) * (s / 2 - 58), s / 2 + Math.sin(a) * (s / 2 - 58));
    }
  }
  // 当前值红色弧
  const va = a0 + (a1 - a0) * val01;
  ctx.strokeStyle = '#d54b3a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 8, a0, va);
  ctx.stroke();
  // 标题/单位
  ctx.fillStyle = '#222a33';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(title, s / 2, s / 2 + 70);
  ctx.font = '26px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(unit, s / 2, s / 2 + 104);
  return new THREE.CanvasTexture(cv);
}

// 警示牌(主牌):红底白边 + 三角感叹号 + 中文警示语
function makeSignTexture() {
  const w = 512;
  const h = 360;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c62f2f';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f5f7f9';
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  // 三角警示
  ctx.fillStyle = '#f5f7f9';
  ctx.beginPath();
  ctx.moveTo(w / 2, 36);
  ctx.lineTo(w / 2 - 54, 118);
  ctx.lineTo(w / 2 + 54, 118);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#222a33';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#222a33';
  ctx.font = 'bold 72px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', w / 2, 112);
  // 警示语
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 62px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('高压危险', w / 2, 208);
  ctx.font = '38px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('运行中 · 请勿靠近', w / 2, 278);
  return new THREE.CanvasTexture(cv);
}

// 警示牌(T-026 副牌):黄底黑三角 + "当心烫伤"(罐体东端高温表面)
function makeHotSignTexture() {
  const w = 384;
  const h = 280;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2c419'; // 黄底
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#222a33';
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  // 黑三角
  ctx.fillStyle = '#222a33';
  ctx.beginPath();
  ctx.moveTo(w / 2, 34);
  ctx.lineTo(w / 2 - 50, 116);
  ctx.lineTo(w / 2 + 50, 116);
  ctx.closePath();
  ctx.fill();
  // 感叹号(黄)
  ctx.strokeStyle = '#f2c419';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(w / 2, 54);
  ctx.lineTo(w / 2, 90);
  ctx.stroke();
  ctx.fillStyle = '#f2c419';
  ctx.beginPath();
  ctx.arc(w / 2, 103, 7, 0, Math.PI * 2);
  ctx.fill();
  // 文字
  ctx.fillStyle = '#222a33';
  ctx.font = 'bold 54px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('当心烫伤', w / 2, 182);
  ctx.font = '30px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('高温表面', w / 2, 236);
  return new THREE.CanvasTexture(cv);
}

// 设备基础黄黑斜纹(安全警示边框,呼应 T-030 厂房细节)
function makeHazardTexture() {
  const w = 512;
  const h = 64;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#e8b31a'; // 黄底
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#222a33'; // 黑斜条(45°)
  const n = 12;
  const step = w / n;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, h);
    ctx.lineTo(i * step + step * 0.55, h);
    ctx.lineTo(i * step + step * 0.55, 0);
    ctx.lineTo(i * step, 0);
    ctx.closePath();
    ctx.fill();
  }
  return new THREE.CanvasTexture(cv);
}

// ---------- 材质(T-026:整体接入 T-021 全厂材质库,替换原平铺 MeshStandardMaterial) ----------
// 说明:主体件(罐壁/门盘/小车/鞍座)走烤漆金属与拉丝不锈钢工厂;
//      警示环/警示条需自发光,保留手动 emissive(材质库工厂不含 emissive 参数);
//      内壁暗色需 DoubleSide,材质库工厂不含 side 参数,保留手动。
function createMaterials() {
  const d = AUTOCLAVE;
  return {
    shell: paintedMetal({ color: d.vessel.color }), // 罐体外壁/封头(白色烤漆)
    inner: new THREE.MeshStandardMaterial({ color: d.vessel.inner, roughness: 0.9, side: THREE.DoubleSide }),
    ring: brushedMetal({ color: d.vessel.ring }), // 保温环箍/门框法兰(拉丝不锈钢)
    saddle: paintedMetal({ color: d.saddle.color }), // 鞍式支座(烤漆深钢灰)
    door: paintedMetal({ color: d.door.color }), // 门盘(白色烤漆)
    frame: brushedMetal({ color: d.door.frame }), // 吊轨/滑车/缸体/缸头法兰(拉丝不锈钢)
    stripe: new THREE.MeshStandardMaterial({
      color: d.door.stripe,
      emissive: d.door.stripe,
      emissiveIntensity: 0.25,
      roughness: 0.6,
    }), // 警示环/警示条(安全黄,自发光)
    handle: brushedMetal({ color: d.door.handle }), // 门把手/活塞杆(深钢灰拉丝)
    cart: paintedMetal({ color: d.cart.frame }), // 小车台面/车架(烤漆工业蓝灰)
    steel: brushedMetal({ color: d.cart.steel }), // 轨道/车轮/轮缘/护架(拉丝不锈钢)
    sleeper: paintedMetal({ color: d.saddle.color }), // 轨枕(烤漆深钢灰)
    glass: glassMaterial({ color: d.glass.color }), // 玻璃高光(淡蓝透明)
    pvb: glassMaterial({ color: d.glass.pvbColor, opacity: d.glass.pvbOpacity, roughness: 0.6, transmission: 0 }), // PVB 胶片(浅蓝半透明,非玻璃不折射)
    slat: rubberMaterial({ color: d.glass.slat, roughness: 0.85 }), // 木垫条(哑光棕)
    bezel: brushedMetal({ color: d.gauge.bezel }), // 表壳(拉丝不锈钢)
    needle: new THREE.MeshStandardMaterial({
      color: d.gauge.needle,
      emissive: d.gauge.needle,
      emissiveIntensity: 0.4,
    }), // 表针(红,自发光)
    needleHub: brushedMetal({ color: d.door.handle }), // 针毂(深钢灰)
    glassCover: new THREE.MeshStandardMaterial({
      color: 0xcfd8de,
      transparent: true,
      opacity: d.gauge.glassOp,
      metalness: 0.1,
      roughness: 0.05,
    }), // 表盘玻璃罩(透明反光)
    red: new THREE.MeshStandardMaterial({ color: 0xd54b3a, emissive: 0xd54b3a, emissiveIntensity: 0.8, roughness: 0.4 }), // 警示灯/蜂鸣器(红,自发光)
    hose: rubberMaterial({ color: d.hydraulic.pipe }), // 液压油管(黑色高压软管)
    tank: paintedMetal({ color: d.hydraulic.tank.color }), // 液压站油箱(烤漆工业蓝灰)
    motor: paintedMetal({ color: d.hydraulic.motor.color }), // 液压站电机(烤漆深钢灰)
    pad: paintedMetal({ color: d.warning.pad.face }), // 设备基础灰面
    lockRing: brushedMetal({ color: AUTOCLAVE.door.lockRing.color }), // 齿啮锁环(不锈钢)
    interlock: new THREE.MeshStandardMaterial({ color: AUTOCLAVE.interlock.color, metalness: 0.3, roughness: 0.6 }), // 安全联锁臂(安全红)
  };
}

// ---------- 设备基础(T-026:地坪板 + 四周黄黑警示边框,罐体下方) ----------
function addPad(group, mats) {
  const p = AUTOCLAVE.warning.pad;
  const g = new THREE.Group();
  g.name = '设备基础(黄黑警示线)';
  // 灰面底板(接收阴影,罐体/鞍座/轨道落于其上)
  const face = mesh(new THREE.BoxGeometry(p.w, 0.02, p.d), mats.pad, { castShadow: false, receiveShadow: true });
  face.position.y = p.y - 0.01;
  g.add(face);
  // 四周黄黑斜纹边框(4 条,安全警示)
  const haz = new THREE.MeshBasicMaterial({ map: makeHazardTexture() });
  const b = p.border;
  for (const s of [-1, 1]) {
    const ns = mesh(new THREE.BoxGeometry(p.w, 0.008, b), haz, { castShadow: false });
    ns.position.set(0, p.y + 0.002, s * (p.d / 2 - b / 2));
    g.add(ns);
    const ew = mesh(new THREE.BoxGeometry(b, 0.008, p.d), haz, { castShadow: false });
    ew.position.set(s * (p.w / 2 - b / 2), p.y + 0.002, 0);
    g.add(ew);
  }
  group.add(g);
}

// ---------- ① 罐体(圆柱段 + 东端封头 + 内衬暗壁 + 保温环箍 + 门框法兰) ----------
function addVessel(group, mats) {
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '罐体';
  const R = v.r;

  // 外壁圆柱段(轴沿 X,开口两端;单面白漆,外看白、内看内衬)
  const shell = mesh(new THREE.CylinderGeometry(R, R, v.len, 40, 1, true), mats.shell);
  shell.rotation.z = Math.PI / 2;
  shell.position.set(0, v.y, 0);
  g.add(shell);

  // 东端封头(半球,鼓向 +X)
  const dome = mesh(new THREE.SphereGeometry(R, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.shell);
  dome.rotation.z = -Math.PI / 2;
  dome.position.set(v.len / 2, v.y, 0);
  g.add(dome);

  // 内衬暗壁(略小于外壁,开门可见罐内纵深,双面渲染)
  const inner = mesh(new THREE.CylinderGeometry(R - v.wall, R - v.wall, v.len - 0.3, 32, 1, true), mats.inner, {
    castShadow: false,
  });
  inner.rotation.z = Math.PI / 2;
  inner.position.set(0, v.y, 0);
  g.add(inner);
  const innerDome = mesh(
    new THREE.SphereGeometry(R - v.wall, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.inner,
    { castShadow: false },
  );
  innerDome.rotation.z = -Math.PI / 2;
  innerDome.position.set(v.len / 2 - 0.1, v.y, 0);
  g.add(innerDome);

  // 保温分段环箍 ×2(不锈钢窄环,暗示保温外套分段)
  for (const rx of v.ringXs) {
    const ring = mesh(new THREE.CylinderGeometry(R + 0.04, R + 0.04, 0.12, 32, 1, true), mats.ring, {
      castShadow: false,
    });
    ring.rotation.z = Math.PI / 2;
    ring.position.set(rx, v.y, 0);
    g.add(ring);
  }

  // 西端门框法兰(罐口加强圈 + 密封面环 + 外缘警示环)
  const collar = mesh(new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.16, 36, 1, true), mats.ring, {
    castShadow: false,
  });
  collar.rotation.z = Math.PI / 2;
  collar.position.set(-v.len / 2 - 0.08, v.y, 0);
  g.add(collar);
  const seal = mesh(new THREE.TorusGeometry(R - 0.04, 0.05, 10, 40), mats.ring, { castShadow: false });
  seal.rotation.y = Math.PI / 2;
  seal.position.set(-v.len / 2, v.y, 0);
  g.add(seal);
  const warnRing = mesh(new THREE.TorusGeometry(R + 0.02, 0.035, 8, 40), mats.stripe, { castShadow: false });
  warnRing.rotation.y = Math.PI / 2;
  warnRing.position.set(-v.len / 2 - 0.02, v.y, 0);
  g.add(warnRing);

  // 鞍式支座 ×2(落地,支撑罐体)
  for (const sx of AUTOCLAVE.saddle.x) {
    const s = AUTOCLAVE.saddle;
    const saddle = mesh(new THREE.BoxGeometry(s.w, s.h, s.z), mats.saddle, { receiveShadow: true });
    saddle.position.set(sx, s.h / 2, 0);
    g.add(saddle);
  }

  group.add(g);
}

// ---------- ② 液压快开门(门盘 + 吊轨 + 吊架滑车;门盘沿 Z 侧移) ----------
// 返回 { door: 门组(整体平移 Z), rod: 活塞杆(随门伸缩) }
function addDoor(group, mats) {
  const d = AUTOCLAVE.door;
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '液压快开门(侧移)';
  const doorX = -v.len / 2 - 0.05; // 门盘中心 X(贴门框密封面)

  // 门盘(圆柱,轴沿 X,白色烤漆)
  const disc = mesh(new THREE.CylinderGeometry(d.r, d.r, d.t, 40), mats.door);
  disc.rotation.z = Math.PI / 2;
  disc.position.set(doorX, v.y, 0);
  g.add(disc);

  // 门面边缘警示环(安全黄)
  const ring = mesh(new THREE.TorusGeometry(d.r - 0.14, 0.045, 10, 36), mats.stripe, { castShadow: false });
  ring.rotation.y = Math.PI / 2;
  ring.position.set(doorX - d.t / 2 - 0.01, v.y, 0);
  g.add(ring);

  // 门把手(竖直短杆,门面偏上)
  const handle = mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), mats.handle, { castShadow: false });
  handle.position.set(doorX - d.t / 2 - 0.05, v.y + 0.5, -0.5);
  g.add(handle);

  // 顶部吊架(门顶 → 吊轨,连接门盘与滑车,随门移动)
  const hanger = mesh(new THREE.BoxGeometry(0.3, 0.34, 0.12), mats.frame, { castShadow: false });
  hanger.position.set((doorX + d.track.x) / 2, d.track.y - 0.17, 0);
  g.add(hanger);

  // 滑车(骑在吊轨上,液压杆端接点)
  const trolley = mesh(new THREE.BoxGeometry(0.2, 0.12, 0.4), mats.frame, { castShadow: false });
  trolley.position.set(d.track.x, d.track.y, 0);
  g.add(trolley);

  // 活塞杆(随门移动:长度 = 缸体固定端 → 门,动画中按门位伸缩)
  const rod = mesh(new THREE.CylinderGeometry(d.cylinder.rodR, d.cylinder.rodR, 1, 10), mats.handle, {
    castShadow: false,
  });
  rod.rotation.x = Math.PI / 2; // 轴沿 Z
  rod.position.y = v.y; // 与门盘/罐体同高(原漏设 y → 落在 y=0 穿地且脱离门体)
  g.add(rod);

  group.add(g);

  // 液压缸缸体(固定于罐顶,不随门移动)+ 吊轨(固定)
  const cyc = mesh(new THREE.CylinderGeometry(d.cylinder.r, d.cylinder.r, d.cylinder.len, 14), mats.frame, {
    castShadow: false,
  });
  cyc.rotation.x = Math.PI / 2; // 轴沿 Z
  cyc.position.set(d.cylinder.x, d.cylinder.y, d.cylinder.zFixed + d.cylinder.len / 2);
  group.add(cyc);

  // T-026:缸头密封法兰 ×2(缸体两端,固定)
  for (const zHead of [d.cylinder.zFixed, d.cylinder.zFixed + d.cylinder.len]) {
    const head = mesh(
      new THREE.CylinderGeometry(d.cylinder.head.r, d.cylinder.head.r, d.cylinder.head.t, 16),
      mats.frame,
      { castShadow: false },
    );
    head.rotation.x = Math.PI / 2;
    head.position.set(d.cylinder.x, d.cylinder.y, zHead);
    group.add(head);
  }

  // T-026:黑色高压油管 ×2(自缸体两端接出 → 沿 Y 下至罐底 → 沿 Z 引至北侧液压站)
  const hy = AUTOCLAVE.hydraulic;
  const hoseY = 0.72; // 油管水平段高度(贴近地面)
  for (const zEnd of [d.cylinder.zFixed, d.cylinder.zFixed + d.cylinder.len]) {
    // 竖段(缸体 → 罐底,轴沿 Y)
    const vert = mesh(new THREE.CylinderGeometry(d.cylinder.hoseR, d.cylinder.hoseR, d.cylinder.y - hoseY, 8), mats.hose, {
      castShadow: false,
    });
    vert.position.set(d.cylinder.x, (d.cylinder.y + hoseY) / 2, zEnd);
    group.add(vert);
    // 水平段(罐底 → 液压站,轴沿 Z)
    const horiz = mesh(
      new THREE.CylinderGeometry(d.cylinder.hoseR, d.cylinder.hoseR, Math.abs(hy.pos.z - zEnd), 8),
      mats.hose,
      { castShadow: false },
    );
    horiz.rotation.x = Math.PI / 2; // 轴沿 Z
    horiz.position.set(d.cylinder.x, hoseY, (zEnd + hy.pos.z) / 2);
    group.add(horiz);
  }

  // T-026:液压站(罐体北侧地面:底座 + 油箱 + 电机泵组 + 小压力表)
  const hg = new THREE.Group();
  hg.name = '液压站';
  hg.position.set(hy.pos.x, 0, hy.pos.z);
  // 底座(落地钢板)
  const base = mesh(new THREE.BoxGeometry(hy.base.w, hy.base.h, hy.base.d), mats.saddle, { receiveShadow: true });
  base.position.y = hy.base.h / 2;
  hg.add(base);
  // 油箱(工业蓝灰,顶面承电机泵组)
  const tank = mesh(new THREE.BoxGeometry(hy.tank.w, hy.tank.h, hy.tank.d), mats.tank, { castShadow: true });
  tank.position.set(0, hy.base.h + hy.tank.h / 2, 0);
  hg.add(tank);
  // 泵体(油箱顶,电机下方)
  const pump = mesh(new THREE.CylinderGeometry(hy.pump.r, hy.pump.r, hy.pump.h, 12), mats.frame, { castShadow: false });
  pump.position.set(hy.motor.x, hy.base.h + hy.tank.h + hy.pump.h / 2, 0);
  hg.add(pump);
  // 顶置电机
  const motor = mesh(new THREE.CylinderGeometry(hy.motor.r, hy.motor.r, hy.motor.h, 14), mats.motor, { castShadow: false });
  motor.position.set(hy.motor.x, hy.base.h + hy.tank.h + hy.pump.h + hy.motor.h / 2, 0);
  hg.add(motor);
  // 站上小压力表(表壳 + 表盘,面朝 +Z 北侧)
  const gR = hy.gauge.r;
  const gY = hy.gauge.y;
  const gShell = mesh(new THREE.CylinderGeometry(gR, gR * 0.8, 0.18, 12), mats.bezel, { castShadow: false });
  gShell.position.set(hy.motor.x, gY + 0.09, -hy.base.d / 2 + 0.08);
  hg.add(gShell);
  const gFace = mesh(
    new THREE.CircleGeometry(gR * 0.85, 20),
    new THREE.MeshBasicMaterial({ map: makeGaugeTexture('压力', 'MPa', 10, 0.6) }),
    { castShadow: false },
  );
  gFace.position.set(hy.motor.x, gY + 0.17, -hy.base.d / 2 + 0.08);
  hg.add(gFace);
  group.add(hg);

  return { door: g, rod };
}

// ---------- ③ 轨道小车(轨道 + 平板小车 + 车轮 + 夹胶玻璃单元) ----------
// 返回:小车组(沿 X 出入罐)
function addCart(group, mats) {
  const c = AUTOCLAVE.cart;
  const g = new THREE.Group();
  g.name = '轨道小车(出入罐)';

  // 轨道 ×2(沿 X,罐内 → 门外,内外同高;罐内段落于罐底,门外段支脚支撑)
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(c.railLen, 0.04, 0.07), mats.steel, { receiveShadow: true });
    rail.position.set(c.railX, c.railY, sz * c.railZ);
    g.add(rail);
  }
  // 门外轨道支脚(罐体以西 x<-4.0 段,每 1.1m 一根,自地面撑至轨道)
  for (let x = -4.5; x >= c.railX - c.railLen / 2 + 0.2; x -= 1.1) {
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.08, c.railY, 0.08), mats.saddle, { castShadow: false });
      post.position.set(x, c.railY / 2, sz * c.railZ);
      g.add(post);
    }
  }
  // T-026:轨枕 ×8(轨道下横档,托双轨固定轨距;与门外支脚错位布置)
  const st = c.sleeper;
  for (let i = 0; i < st.n; i++) {
    const x = c.railX - c.railLen / 2 + (c.railLen * (i + 0.5)) / st.n;
    const sleeper = mesh(new THREE.BoxGeometry(st.t, 0.12, st.w), mats.sleeper, { castShadow: false });
    sleeper.position.set(x, c.railY - 0.06, 0);
    g.add(sleeper);
  }

  // 小车(可动关节)
  const cart = new THREE.Group();
  cart.name = '小车(沿 X 出入罐)';

  // 台面(顶面 = topY,与其他产线等高)
  const plat = mesh(new THREE.BoxGeometry(c.plat.len, c.plat.t, c.plat.wid), mats.cart, { receiveShadow: true });
  plat.position.set(0, c.plat.topY - c.plat.t / 2, 0);
  cart.add(plat);

  // 车架纵梁 ×2(台面下两侧)
  for (const sz of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(c.plat.len - 0.4, 0.1, 0.1), mats.cart, { castShadow: false });
    beam.position.set(0, c.plat.topY - c.plat.t / 2 - 0.05, sz * (c.plat.wid / 2 - 0.35));
    cart.add(beam);
  }

  // 车轮 ×4(轴沿 X,坐于轨道上;T-026:轮体两侧轮缘环凸缘防脱轨)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(c.wheelR, c.wheelR, c.wheelW, 14), mats.steel, {
        castShadow: false,
      });
      wheel.rotation.z = Math.PI / 2; // 轴沿 X
      wheel.position.set(sx * (c.plat.len / 2 - 0.5), c.railY + c.wheelR, sz * c.railZ);
      cart.add(wheel);
      // 轮缘环 ×2(轮体两侧,外径凸出)
      for (const fz of [-1, 1]) {
        const flange = mesh(new THREE.TorusGeometry(c.flangeR, c.flangeT, 8, 16), mats.steel, { castShadow: false });
        flange.rotation.y = Math.PI / 2; // 环面转至 YZ(轴沿 X)
        flange.position.set(
          sx * (c.plat.len / 2 - 0.5),
          c.railY + c.wheelR,
          sz * c.railZ + fz * (c.wheelW / 2 + c.flangeT / 2 - 0.008),
        );
        cart.add(flange);
      }
    }
  }

  // 车上夹胶玻璃单元 ×2(样式与合片室同款,木垫条分隔;T-026:四角护架防滑移)
  const gl = AUTOCLAVE.glass.unit;
  const gd = c.guard; // T-026 玻璃护架参数
  let y = c.plat.topY;
  for (let i = 0; i < gl.n; i++) {
    const lower = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
    lower.position.set(0, y + gl.t / 2, 0);
    cart.add(lower);
    const pvb = mesh(new THREE.BoxGeometry(gl.len, gl.pvbT, gl.wid), mats.pvb);
    pvb.position.set(0, y + gl.t + gl.pvbT / 2, 0);
    cart.add(pvb);
    const upper = mesh(new THREE.BoxGeometry(gl.len, gl.t, gl.wid), mats.glass);
    upper.position.set(0, y + gl.t * 1.5 + gl.pvbT, 0);
    cart.add(upper);
    // 护架立柱 ×4(玻璃单元四角)
    for (const [px, pz] of [
      [gl.len / 2 - 0.08, gl.wid / 2 - 0.06],
      [-gl.len / 2 + 0.08, gl.wid / 2 - 0.06],
      [gl.len / 2 - 0.08, -gl.wid / 2 + 0.06],
      [-gl.len / 2 + 0.08, -gl.wid / 2 + 0.06],
    ]) {
      const post = mesh(new THREE.BoxGeometry(gd.post, gd.h, gd.post), mats.steel, { castShadow: false });
      post.position.set(px, y + gl.t * 2 + gl.pvbT + gd.h / 2, pz);
      cart.add(post);
    }
    // 护架顶部横杆 ×2(沿 X,连接同侧两柱)
    for (const pz of [gl.wid / 2 - 0.06, -gl.wid / 2 + 0.06]) {
      const bar = mesh(new THREE.BoxGeometry(gl.len - 0.16, gd.bar, gd.bar), mats.steel, { castShadow: false });
      bar.position.set(0, y + gl.t * 2 + gl.pvbT + gd.h, pz);
      cart.add(bar);
    }
    y += gl.t * 2 + gl.pvbT;
    // 木垫条(两单元之间的分隔支撑)
    if (i < gl.n - 1) {
      for (const sz of [-1, 1]) {
        const slat = mesh(new THREE.BoxGeometry(0.12, 0.03, gl.wid - 0.1), mats.slat, { castShadow: false });
        slat.position.set(sz * (gl.len / 2 - 0.2), y + 0.015, 0);
        cart.add(slat);
      }
      y += 0.03;
    }
  }

  g.add(cart);
  group.add(g);
  return cart;
}

// ---------- ④ 压力/温度表(表壳 + 表盘 + 玻璃罩 + 指针;返回指针轴组,动画微摆) ----------
function addGauge(group, mats, x, z, texture) {
  const gp = AUTOCLAVE.gauge;
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '压力/温度表';

  // 表壳(竖直圆柱,自罐顶伸出)
  const body = mesh(new THREE.CylinderGeometry(gp.r, gp.r * 0.8, gp.bodyH, 16), mats.bezel, { castShadow: false });
  body.position.set(x, v.y + v.r + gp.bodyH / 2 - 0.02, z);
  g.add(body);

  // 表盘(水平圆面,CanvasTexture 数字刻度)
  const face = mesh(
    new THREE.CircleGeometry(gp.faceR, 32),
    new THREE.MeshBasicMaterial({ map: texture }),
    { castShadow: false },
  );
  face.rotation.x = -Math.PI / 2;
  face.position.set(x, v.y + v.r + gp.bodyH - 0.04, z);
  g.add(face);

  // T-026:表盘玻璃罩(透明圆盖,微反光)
  const cover = mesh(new THREE.CircleGeometry(gp.glass, 24), mats.glassCover, { castShadow: false });
  cover.rotation.x = -Math.PI / 2;
  cover.position.set(x, v.y + v.r + gp.bodyH - 0.035, z);
  g.add(cover);

  // 指针(平躺于表盘面,绕 Y 微摆)+ 针毂(T-026)
  const pivot = new THREE.Group();
  pivot.position.set(x, v.y + v.r + gp.bodyH - 0.03, z);
  const needle = mesh(new THREE.BoxGeometry(0.055, 0.003, 0.009), mats.needle, { castShadow: false });
  needle.rotation.x = -Math.PI / 2; // 平躺于 XZ 表盘面
  needle.position.x = 0.02; // 针尖偏置
  pivot.add(needle);
  const hub = mesh(new THREE.CylinderGeometry(gp.hub, gp.hub, 0.008, 10), mats.needleHub, { castShadow: false });
  hub.position.y = 0.004;
  pivot.add(hub);
  g.add(pivot);

  group.add(g);
  return pivot;
}

// ---------- ⑤ 警示标识(中文警示牌×2 + 蜂鸣器 + 红色旋转警示灯;返回灯组,动画旋转) ----------
function addWarning(group, mats, signTex, hotTex) {
  const w = AUTOCLAVE.warning;
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '警示标识';

  // 中文警示牌(罐壁西端南侧,面朝南 → 厂区南主干道方向可见)
  const sign = mesh(
    new THREE.BoxGeometry(w.sign.w, w.sign.h, w.sign.t),
    new THREE.MeshBasicMaterial({ map: signTex }),
    { castShadow: false },
  );
  sign.position.set(w.sign.x, w.sign.y, -(v.r + 0.06));
  sign.rotation.y = Math.PI; // 文字面朝 -Z(南)
  g.add(sign);

  // T-026:第二块警示牌"当心烫伤"(罐体东端封头南侧,高温表面)
  const sign2 = mesh(
    new THREE.BoxGeometry(w.sign2.w, w.sign2.h, w.sign2.t),
    new THREE.MeshBasicMaterial({ map: hotTex }),
    { castShadow: false },
  );
  sign2.position.set(w.sign2.x, w.sign2.y, w.sign2.z);
  sign2.rotation.y = Math.PI; // 文字面朝 -Z(南)
  g.add(sign2);

  // 顶部红色旋转警示灯(运行中)
  const beacon = new THREE.Group();
  beacon.name = '红色警示灯(旋转)';
  beacon.position.set(w.beacon.x, w.beacon.y, 0);
  const stem = mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 10), mats.bezel, { castShadow: false });
  stem.position.y = 0.08;
  beacon.add(stem);
  const lens = mesh(new THREE.CylinderGeometry(w.beacon.r, w.beacon.r, w.beacon.h, 18), mats.red, {
    castShadow: false,
  });
  lens.position.y = 0.16 + w.beacon.h / 2;
  beacon.add(lens);
  const cap = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10), mats.bezel, { castShadow: false });
  cap.position.y = 0.16 + w.beacon.h + 0.04;
  beacon.add(cap);
  g.add(beacon);

  // T-026:蜂鸣器(警示灯旁,红色发声器:筒身 + 顶盖)
  const siren = new THREE.Group();
  siren.name = '蜂鸣器';
  siren.position.set(w.siren.x, w.siren.y, w.siren.z);
  const sBody = mesh(new THREE.CylinderGeometry(w.siren.r, w.siren.r * 0.9, w.siren.h, 14), mats.red, {
    castShadow: false,
  });
  sBody.position.y = 0.07;
  siren.add(sBody);
  const sTop = mesh(new THREE.CylinderGeometry(w.siren.r * 0.55, w.siren.r, 0.05, 12), mats.bezel, { castShadow: false });
  sTop.position.y = 0.07 + w.siren.h / 2;
  siren.add(sTop);
  g.add(siren);

  group.add(g);
  return beacon;
}

// ---------- T-128 釜内热风循环结构(电热管阵列 + 高温循环风机 + 环形导风板) ----------
// 真实依据:百度百科《玻璃釜》"加热系统由不锈钢电热管、高温风机、风道板组成;
//          温度循环系统由循环风机、导风板、导流罩组成,形成均匀温度场"。
// 开门可见釜内结构(不再是暗色空腔):电热管沿罐顶内壁通长布置(保温期炽热微红)、
//   东端高温循环风机(叶轮绕 X 轴旋转,热风沿轴向循环)+ 环形导风板(东端内壁导流)。
// 返回 { fan(叶轮组,动画旋转), heatMat(电热管发光材质,驱动炽热呼吸) }
function addInterior(group, mats) {
  const it = AUTOCLAVE.interior;
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '釜内热风循环系统';
  const steelMat = brushedMetal({ color: it.heat.color });

  // ① 电热管阵列(沿罐顶内壁通长,平行于 X;保温期炽热发光)
  const heatMat = new THREE.MeshStandardMaterial({
    color: it.heat.hotColor,
    emissive: it.heat.hotColor,
    emissiveIntensity: it.heat.hotIntensity, // 初始炽热(保温期)
    roughness: 0.45,
    metalness: 0.5,
  });
  for (let i = 0; i < it.heat.n; i++) {
    // 管体(不锈钢,长度贯穿加热区)
    const tube = mesh(new THREE.CylinderGeometry(it.heat.r, it.heat.r, it.heat.len, 10), steelMat, {
      castShadow: false,
    });
    tube.rotation.z = Math.PI / 2; // 轴沿 X
    tube.position.set(it.heat.cx, it.heat.y[i], it.heat.z[i]);
    g.add(tube);
    // 炽热段(中部,保温期发热微红;两端常温不锈钢)
    const hot = mesh(
      new THREE.CylinderGeometry(it.heat.r * 1.12, it.heat.r * 1.12, it.heat.len * 0.82, 10),
      heatMat,
      { castShadow: false },
    );
    hot.rotation.z = Math.PI / 2;
    hot.position.set(it.heat.cx, it.heat.y[i], it.heat.z[i]);
    g.add(hot);
    // 管端固定支架(连接罐顶内壁)
    for (const sx of [-1, 1]) {
      const hang = mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), mats.handle, { castShadow: false });
      hang.position.set(it.heat.cx + sx * (it.heat.len / 2 - 0.1), (it.heat.y[i] + 2.6) / 2, it.heat.z[i]);
      g.add(hang);
    }
  }

  // ② 高温循环风机(东端:顶部吊装支架 + 轮毂 + 叶轮 ×6 + 环形风罩)
  const fan = new THREE.Group();
  fan.name = '高温循环风机(叶轮)';
  fan.position.set(it.fan.x, it.fan.y, it.fan.z);
  // 吊装支架(自罐顶内壁垂下,承载风机)—— T-195 全面整改:**不挂在 fan 组里**!
  //   原 mount(0.14×0.5×0.5,偏 +Y 0.59)是支架(静止),却被塞进旋转组,
  //   主循环 fan.rotation.x = ... 会让 0.5m 长的支架绕轮心甩动 360°。
  //   改为挂到父组 `g`(绝对坐标静止,只承担"承载")。
  const mount = mesh(new THREE.BoxGeometry(it.fan.mount.w, it.fan.mount.h, it.fan.mount.d), mats.motor, {
    castShadow: false,
  });
  mount.position.set(0, 2.56 - it.fan.y - it.fan.mount.h / 2, 0);
  g.add(mount);
  // 轮毂(轴沿 X)
  const hub = mesh(new THREE.CylinderGeometry(it.fan.hubR, it.fan.hubR, it.fan.hubL, 12), mats.motor, {
    castShadow: false,
  });
  hub.rotation.z = Math.PI / 2;
  fan.add(hub);
  // 叶轮 ×6(薄板,绕 X 均布,旋转扫掠)
  const bladeMat = brushedMetal({ color: it.fan.blade });
  for (let i = 0; i < it.fan.bladeN; i++) {
    const bl = mesh(new THREE.BoxGeometry(it.fan.bladeW, it.fan.bladeL, it.fan.bladeT), bladeMat, {
      castShadow: false,
    });
    bl.position.y = it.fan.hubR + it.fan.bladeL / 2; // 叶片沿 Y 伸出
    const holder = new THREE.Group();
    holder.rotation.x = (i / it.fan.bladeN) * Math.PI * 2; // 绕 X 均布
    holder.add(bl);
    fan.add(holder);
  }
  // 环形风罩(导流环,包围叶轮)
  const shroud = mesh(new THREE.TorusGeometry(it.fan.shroudR, it.fan.shroudT, 8, 28), bladeMat, {
    castShadow: false,
  });
  shroud.rotation.y = Math.PI / 2; // 环面在 YZ(轴沿 X)
  shroud.position.x = it.fan.hubL / 2 + 0.02;
  fan.add(shroud);
  g.add(fan);

  // ③ 环形导风板(东端内壁,导流罩语义:引导气流沿罐壁循环)
  const baffle = mesh(new THREE.TorusGeometry(it.baffle.r, it.baffle.tube, 10, 36), steelMat, {
    castShadow: false,
  });
  baffle.rotation.y = Math.PI / 2;
  baffle.position.set(it.baffle.x, v.y, 0);
  g.add(baffle);

  group.add(g);
  return { fan, heatMat };
}

// ---------- T-128 釜外压力系统(空气压缩机 + 立式储气罐 + 供气管路接罐体) ----------
// 真实依据:百度百科《玻璃釜》"压力系统由压缩机、储气罐、压力控制阀、管路、
//          压力变送器和压力表等组成"—— 液压站(T-026)旁补压力系统,釜内加压
//          由压缩空气驱动;储气罐顶带压力表(压力容器监管特征)。
function addPressSystem(group, mats) {
  const p = AUTOCLAVE.press;
  const g = new THREE.Group();
  g.name = '釜外压力系统(压缩机+储气罐)';
  g.position.set(p.pos.x, 0, p.pos.z);

  // 底座(落地钢板)
  const base = mesh(new THREE.BoxGeometry(p.base.w, p.base.h, p.base.d), mats.saddle, { receiveShadow: true });
  base.position.y = p.base.h / 2;
  g.add(base);

  // 空气压缩机(底座西段:箱体 + 顶置电机)
  const compX = -p.base.w / 2 + p.compressor.w / 2 + 0.08;
  const comp = mesh(new THREE.BoxGeometry(p.compressor.w, p.compressor.h, p.compressor.d), mats.motor, {
    castShadow: true,
  });
  comp.position.set(compX, p.base.h + p.compressor.h / 2, 0);
  g.add(comp);
  const motor = mesh(new THREE.CylinderGeometry(p.motor.r, p.motor.r, p.motor.h, 14), mats.motor, {
    castShadow: false,
  });
  motor.position.set(compX + 0.12, p.base.h + p.compressor.h + p.motor.h / 2, 0);
  g.add(motor);
  // 散热栅条(箱体顶部,压缩机散热特征)
  for (let i = -2; i <= 2; i++) {
    const fin = mesh(new THREE.BoxGeometry(0.02, 0.05, p.compressor.d - 0.1), mats.frame, { castShadow: false });
    fin.position.set(compX - 0.16, p.base.h + p.compressor.h + 0.045, i * 0.07);
    g.add(fin);
  }

  // 立式储气罐(底座东段:白漆压力容器 + 支座 + 顶部压力表/安全阀)
  const tankX = p.base.w / 2 - p.tank.r - 0.1;
  const tank = mesh(new THREE.CylinderGeometry(p.tank.r, p.tank.r, p.tank.h, 18), mats.door, { castShadow: true });
  tank.position.set(tankX, p.base.h + p.tank.h / 2, 0);
  g.add(tank);
  // 封头(压力容器特征):顶为半球顶,底为平底法兰(坐于底座,不垂到地面下)。
  // 真实立式储气罐底部由裙座/鞍座承托于底座上,并非悬浮的半球底(会穿地)——
  //   用平底封板代替向下半球,最低点恒 ≥ 0(底座顶面),杜绝穿地。
  {
    const cap = mesh(new THREE.SphereGeometry(p.tank.r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.door, {
      castShadow: false,
    });
    cap.rotation.x = 0; // 顶封头(朝上)
    cap.position.set(tankX, p.base.h + p.tank.h, 0);
    g.add(cap);
    const basePlate = mesh(new THREE.CylinderGeometry(p.tank.r * 0.96, p.tank.r * 0.96, 0.04, 18), mats.door, {
      castShadow: false,
    });
    basePlate.name = '储气罐平底座';
    basePlate.position.set(tankX, p.base.h + 0.02, 0); // 坐于底座顶面,不穿地
    g.add(basePlate);
  }
  // 顶部压力表(表盘朝南,压力容器压力监测)
  const gShell = mesh(new THREE.CylinderGeometry(p.gauge.r, p.gauge.r * 0.8, 0.14, 12), mats.bezel, { castShadow: false });
  gShell.position.set(tankX, p.gauge.y, -p.tank.r - 0.01);
  g.add(gShell);
  const gFace = mesh(
    new THREE.CircleGeometry(p.gauge.r * 0.85, 18),
    new THREE.MeshBasicMaterial({ map: makeGaugeTexture('压力', 'MPa', 1.6, 0.55) }),
    { castShadow: false },
  );
  gFace.rotation.y = Math.PI; // 面朝 -Z(南,观众侧)
  gFace.position.set(tankX, p.gauge.y, -p.tank.r - 0.02);
  g.add(gFace);
  // 顶部安全阀(立式小管,泄压保护)
  const valve = mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.1, 8), mats.frame, { castShadow: false });
  valve.position.set(tankX, p.gauge.y + 0.07, 0.06);
  g.add(valve);

  // 供气管路:储气罐底部 → 沿底座南缘 → 至罐体北侧法兰接口
  const pipeMat = rubberMaterial({ color: p.pipe.color });
  // 竖段(储气罐底部下引,轴沿 Y)
  const vert = mesh(new THREE.CylinderGeometry(p.pipe.r, p.pipe.r, p.base.h, 8), pipeMat, { castShadow: false });
  vert.position.set(tankX, p.base.h / 2, 0);
  g.add(vert);
  // 水平段(沿 Z 向南引至罐体北侧,轴沿 Z)
  const zTo = p.tank.r + 1.35; // 至罐体北壁外(罐 r=1.2 + 环箍 0.04 + 0.11 净空)
  const horiz = mesh(new THREE.CylinderGeometry(p.pipe.r, p.pipe.r, zTo - p.tank.r, 8), pipeMat, { castShadow: false });
  horiz.rotation.x = Math.PI / 2;
  horiz.position.set(tankX, p.base.h + 0.05, (p.tank.r + zTo) / 2);
  g.add(horiz);
  // 罐体北侧法兰接口(接管 + 法兰盘,接气点)
  const flange = mesh(new THREE.CylinderGeometry(p.pipe.r, p.pipe.r, 0.12, 8), pipeMat, { castShadow: false });
  flange.rotation.x = Math.PI / 2; // 轴沿 Z(自罐壁接出)
  flange.position.set(tankX, p.flange.y, zTo + 0.06);
  g.add(flange);
  const flangeDisc = mesh(new THREE.CylinderGeometry(p.flange.r, p.flange.r, 0.02, 12), mats.frame, { castShadow: false });
  flangeDisc.rotation.x = Math.PI / 2;
  flangeDisc.position.set(tankX, p.flange.y, zTo + 0.12);
  g.add(flangeDisc);

  group.add(g);
}

// ---------- MP-07 釜尾安全阀组(双安全阀 + 泄压消音管,罐尾封头顶部) ----------
// 真实高压釜(GB/T 150 压力容器强制配置):罐尾顶部双安全阀超压自动泄放,
// 泄压气经消音管侧向排出(降噪);阀体法兰座于罐顶,消音管沿 X 外伸。
function addSafetyValves(group, mats) {
  const sv = AUTOCLAVE.safetyValve;
  const v = AUTOCLAVE.vessel;
  const g = new THREE.Group();
  g.name = '釜尾安全阀组(MP-07)';
  const bodyMat = new THREE.MeshStandardMaterial({ color: sv.color, metalness: 0.7, roughness: 0.3 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: sv.hood, metalness: 0.6, roughness: 0.4 });
  for (const z of sv.zs) {
    // 法兰座(罐顶贴合短圆柱)
    const flange = mesh(new THREE.CylinderGeometry(sv.bodyR * 1.5, sv.bodyR * 1.5, 0.03, 14), bodyMat, { castShadow: false });
    const topY = v.y + Math.sqrt(Math.max(v.r * v.r - sv.x * sv.x, 0)) ; // 封头根部罐顶近似(圆柱段顶端)
    flange.position.set(sv.x, topY + 0.015, z);
    g.add(flange);
    // 阀体(竖直短圆柱,顶部微扩弹簧腔)
    const body = mesh(new THREE.CylinderGeometry(sv.bodyR, sv.bodyR, sv.bodyH, 12), bodyMat);
    body.position.set(sv.x, topY + 0.03 + sv.bodyH / 2, z);
    g.add(body);
    const dome = mesh(new THREE.SphereGeometry(sv.bodyR * 0.75, 10, 8), bodyMat, { castShadow: false });
    dome.position.set(sv.x, topY + 0.03 + sv.bodyH, z);
    g.add(dome);
    // 泄压消音管(阀顶横向沿 X 外伸)
    const hood = mesh(new THREE.CylinderGeometry(sv.hoodR, sv.hoodR, sv.hoodLen, 10), hoodMat, { castShadow: false });
    hood.rotation.z = Math.PI / 2; // 轴沿 X
    hood.position.set(sv.x + sv.hoodLen / 2, topY + 0.03 + sv.bodyH + sv.hoodR * 0.4, z);
    g.add(hood);
  }
  group.add(g);
}

// ---------- MP-07 圆盘温度记录仪(罐尾东南立柱:圆盘记录纸 + 笔臂 + 透明罩) ----------
// 真实高压釜标配机械圆盘温度记录仪:记录纸随工艺周期走纸,笔臂划出
// 温度曲线存档,质检追溯;仪表箱立柱安装于罐尾侧。
function addChartRecorder(group, mats) {
  const cr = AUTOCLAVE.chartRecorder;
  const g = new THREE.Group();
  g.name = '圆盘温度记录仪(MP-07)';
  // 立柱
  const post = mesh(new THREE.CylinderGeometry(0.025, 0.025, cr.postH, 8), mats.bezel);
  post.position.set(cr.x, cr.postH / 2, cr.z);
  g.add(post);
  // 仪表箱体(白色,与罐体同族)
  const box = mesh(new THREE.BoxGeometry(cr.boxW, cr.boxH, cr.boxD), new THREE.MeshStandardMaterial({ color: cr.color, metalness: 0.25, roughness: 0.45 }));
  box.position.set(cr.x, cr.postH + cr.boxH / 2, cr.z);
  g.add(box);
  // 圆盘记录纸(箱面朝南,微倾)
  const disk = mesh(new THREE.CircleGeometry(cr.diskR, 32), new THREE.MeshStandardMaterial({ color: cr.disk, roughness: 0.9 }));
  disk.position.set(cr.x, cr.postH + cr.boxH / 2, cr.z + cr.boxD / 2 + 0.006);
  disk.rotation.x = -0.12;
  g.add(disk);
  // 记录笔臂(自盘心向外,红色,微倾随盘面)
  const pen = new THREE.Group();
  pen.name = '记录笔臂(绕盘心微摆)';
  pen.position.set(cr.x, cr.postH + cr.boxH / 2, cr.z + cr.boxD / 2 + 0.012);
  pen.rotation.x = -0.12;
  const arm = mesh(new THREE.BoxGeometry(cr.diskR * 0.85, 0.004, 0.006), new THREE.MeshStandardMaterial({ color: cr.pen, roughness: 0.5 }), { castShadow: false });
  arm.position.x = cr.diskR * 0.425;
  pen.add(arm);
  g.add(pen);
  // 透明罩(扁圆盖)
  const cover = mesh(new THREE.CircleGeometry(cr.diskR + 0.02, 24), mats.glassCover, { castShadow: false });
  cover.position.set(cr.x, cr.postH + cr.boxH / 2, cr.z + cr.boxD / 2 + 0.02);
  cover.rotation.x = -0.12;
  g.add(cover);

  group.add(g);
  return pen;
}

// ---------- S3-① 齿啮式快开门锁环(绕门轴旋转啮入罐口齿槽) ----------
function addLockRing(group, mats) {
  const ring = AUTOCLAVE.door.lockRing;
  const v = AUTOCLAVE.vessel;
  if (!ring || ring.enabled === false) return null;
  const g = new THREE.Group();
  g.name = '齿啮式快开门锁环';
  const z = -v.len / 2 - 0.16; // 锁环位于门框法兰外缘(门西端)
  g.position.set(0, v.y, z); // 环心 = 门轴(绕 X 旋转)
  // 环体(绕 X 轴,圆面在 YZ 平面)
  const torus = mesh(new THREE.TorusGeometry(ring.r, ring.tube, 12, 48), mats.lockRing, { castShadow: false });
  torus.rotation.y = Math.PI / 2;
  g.add(torus);
  // 锁齿(小方块绕环均布,随环旋转啮入罐口齿槽)
  const toothGeo = new THREE.BoxGeometry(ring.toothT, ring.toothH, ring.toothW);
  for (let i = 0; i < ring.toothN; i++) {
    const a = (i / ring.toothN) * Math.PI * 2;
    const tooth = mesh(toothGeo, mats.lockRing, { castShadow: false });
    tooth.position.set(0, ring.r * Math.cos(a), ring.r * Math.sin(a));
    tooth.lookAt(0, 0, 0); // 指向环心
    g.add(tooth);
  }
  group.add(g);
  return g;
}

// ---------- S3-① 安全联锁臂(压力未卸禁止开门:臂伸出锁门 / 收回允开) ----------
function addInterlockArm(group, mats) {
  const cfg = AUTOCLAVE.interlock;
  const v = AUTOCLAVE.vessel;
  if (!cfg || cfg.enabled === false) return null;
  const g = new THREE.Group();
  g.name = '安全联锁臂';
  const z = -v.len / 2 - 0.05; // 铰接于门框西端上方
  g.position.set(0, v.y, z); // 铰接点
  // 铰接支座
  const pivot = mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), mats.lockRing, { castShadow: false });
  g.add(pivot);
  // 横臂(自铰接沿 +Z 伸出,锁住门侧移路径;安全红示意强制联锁件)
  const arm = mesh(new THREE.BoxGeometry(0.1, cfg.h, cfg.len), mats.interlock, { castShadow: false });
  arm.position.set(0, 0, cfg.len / 2);
  g.add(arm);
  // 臂端挡块(示意锁住门体)
  const block = mesh(new THREE.BoxGeometry(0.14, cfg.h * 0.8, 0.1), mats.interlock, { castShadow: false });
  block.position.set(0, 0, cfg.len);
  g.add(block);
  g.userData.baseZ = z; // 铰接 Z(供控制器计算 blockZ/clearZ 偏移)
  group.add(g);
  return g;
}

// ---------- 入口:构建高压釜 ----------
export function createAutoclave(scene) {
  const d = AUTOCLAVE;
  const root = new THREE.Group();
  root.name = '高压釜';
  const mats = createMaterials();

  addPad(root, mats); // T-026:设备基础(罐体下方黄黑警示线)
  addVessel(root, mats);
  const interior = addInterior(root, mats); // T-128:釜内热风循环结构(开门可见)
  addPressSystem(root, mats); // T-128:釜外压力系统(压缩机+储气罐+供气管路)
  const { door, rod } = addDoor(root, mats);
  const lockRing = addLockRing(root, mats); // S3-① 齿啮锁环
  const interlockArm = addInterlockArm(root, mats); // S3-① 安全联锁臂
  const cart = addCart(root, mats);
  const needleP = addGauge(
    root,
    mats,
    d.gauge.x,
    d.gauge.zs[0],
    makeGaugeTexture(d.gauge.dial.pTitle, d.gauge.dial.pUnit, d.gauge.dial.pMax, d.gauge.dial.pVal),
  );
  const needleT = addGauge(
    root,
    mats,
    d.gauge.x,
    d.gauge.zs[1],
    makeGaugeTexture(d.gauge.dial.tTitle, d.gauge.dial.tUnit, d.gauge.dial.tMax, d.gauge.dial.tVal),
  );
  const beacon = addWarning(root, mats, makeSignTexture(), makeHotSignTexture());
  addSafetyValves(root, mats); // MP-07 釜尾双安全阀+消音管
  const chartPen = addChartRecorder(root, mats); // MP-07 圆盘温度记录仪(笔臂)

  // 初始位:门关闭、车在罐内
  door.position.set(0, 0, 0);
  cart.position.set(0, 0, 0);

  // S3 建模真实性:操作侧附件(真实高压釜 100% 配备,缺了像"设备自己在跑没人管")
  // 落位罐体南侧(相对坐标,见 AUTOCLAVE.operator;液压站在北西、压力系统在正北)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '高压釜', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '高压釜', ...oc });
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
      door, // 快开门(沿 Z 侧移开闭)
      rod, // 活塞杆(随门伸缩)
      lockRing, // S3-① 齿啮式快开门锁环(绕 X 旋转解锁/锁定)
      interlockArm, // S3-① 安全联锁臂(伸出锁门 / 收回允开)
      cart, // 轨道小车(沿 X 出入罐)
      needleP, // 压力表针
      needleT, // 温度表针
      beacon, // 红色警示灯(旋转)
      fan: interior.fan, // T-128 高温循环风机叶轮(绕 X 旋转,热风循环)
      heatMat: interior.heatMat, // T-128 电热管炽热发光材质(驱动呼吸)
      chartPen, // MP-07 记录仪笔臂(绕盘心微摆)
    },
  };
}
