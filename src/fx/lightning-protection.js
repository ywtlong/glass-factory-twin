// 防雷接地系统可视化层(T-183 质量巡检 · 建筑环境控制/防雷安全 系统普查新维度)
// 说明:对照 GB 50057-2010《建筑物防雷设计规范》+ GB 50065-2011《交流电气装置的
//   接地设计规范》+ GB 50343-2012《建筑物电子信息系统防雷技术规范》,真实玻璃深加工
//   厂为钢结构厂房(高度 17m 屋脊/12m 檐口),属 GB 50057-2010 第二/三类防雷建筑物,
//   强制配套防雷接地系统,与主体工程同时设计/施工/投入使用。Web 搜索印证:
//   ① 接闪带(沿屋脊/屋面,明敷 ¢8/¢10 镀锌圆钢,支架 1.5m 间距,顶部距屋面 100mm);
//   ② 接闪杆(屋脊上方 1.5~2m 圆钢/钢管,落位厂房四角 + 屋脊突出部位);
//   ③ 引下线(沿外墙柱筋,¢10 或 40×4mm 扁钢,从接闪带/接闪杆接至接地体);
//   ④ 接地体(基础接地:水平 40×4mm 镀锌扁钢 + 垂直接地极 50×50×5mm 角钢/¢50
//      镀锌钢管,埋深 ≥0.5m,接地电阻 ≤10Ω,二类 ≤4Ω);
//   ⑤ 接地电阻检测箱(可测接地电阻,户外贴外墙);
//   ⑥ 浪涌保护器 SPD(电源/弱电末端防雷,配电室/弱电柜/控制室/CCTV 监控中心各 1);
//   ⑦ 等电位连接带(机房/卫生间局部等电位联结);
//   ⑧ 标识牌(防雷接地/接地电阻检测点/SPD)。
//   此前 T-175~T-182 已完成"水·电·气·真空·消防·环境·CCTV"七大厂级系统可视化层,
//   独缺"防雷接地"这一建筑安全/电磁兼容(EMC)维度;落地防雷接地与 T-180 消防设施
//   (应急响应)/T-182 CCTV 视频监控(运行监控)/T-176 动力配电 SPD(末端防雷)形成
//   "建筑安全·电气安全·防雷安全" 完整闭环,使"车间设备连接与布局连线"合理性
//   (防雷接地维度) 一眼可读。
// 设计:
//  ① 纯几何增量(配置 LIGHTNING + 本模块),UI 零改动,设备表 25 台零漂移;
//  ② 厂房矩形(从既有 ENV/FACTORY 读 eaveHeight=12/roofRise=5 → 屋脊 y=17)确定
//     落点;4 角屋脊上方 1.5m 装 4 支接闪杆(挑高 2m),接闪带沿屋脊 4 边明敷;
//  ③ 引下线沿厂房 4 角立柱(从屋脊 17m 降至接地 0.5m,共 16.5m 长,沿外墙可见);
//  ④ 接地体(基础接地)用埋地扁钢网格示意(沿厂房四周外墙基础,埋深 0.5m);
//  ⑤ 4 角各 1 接地电阻检测箱(贴厂房外墙角,标识牌含"接地电阻检测点 ≤10Ω");
//  ⑥ 4 个 SPD(电源 SPD×2 + 信号 SPD×2) — 浪涌保护器是防雷接地"末端防护"关键;
//  ⑦ DOM 缺失返回 group 兜底(node 冒烟安全),标识用 CanvasTexture;
//  ⑧ 所有构件 userData.diagram 标记 → pick-identify 读作"防雷接地(示意)"而非漂浮。
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeLightning(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const finMin = (v, min, d) => (Number.isFinite(v) && v >= min ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const rect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: Number.isFinite(o.factoryRect.xMin) ? o.factoryRect.xMin : -55,
        xMax: Number.isFinite(o.factoryRect.xMax) ? o.factoryRect.xMax : 55,
        zMin: Number.isFinite(o.factoryRect.zMin) ? o.factoryRect.zMin : -18,
        zMax: Number.isFinite(o.factoryRect.zMax) ? o.factoryRect.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  const rods = Array.isArray(o.rods)
    ? o.rods.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const testBoxes = Array.isArray(o.testBoxes)
    ? o.testBoxes.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const spds = Array.isArray(o.spds)
    ? o.spds.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    ridgeY: finMin(o.ridgeY, 5, 17),
    eaveY: finMin(o.eaveY, 3, 12),
    strutH: pos(o.strutH, 0.10),
    bandRadius: pos(o.bandRadius, 0.012),
    bandColor: col(o.bandColor, 0xb8860b),
    rodColor: col(o.rodColor, 0x8a6a3a),
    rodH: pos(o.rodH, 2.0),
    rodR: pos(o.rodR, 0.04),
    downLeadRadius: pos(o.downLeadRadius, 0.015),
    downLeadColor: col(o.downLeadColor, 0xa07a3a),
    groundColor: col(o.groundColor, 0x705030),
    groundDepth: fin(o.groundDepth, -0.5),
    testBoxColor: col(o.testBoxColor, 0x4a5360),
    testBoxW: pos(o.testBoxW, 0.25),
    testBoxH: pos(o.testBoxH, 0.35),
    testBoxD: pos(o.testBoxD, 0.15),
    spdColor: col(o.spdColor, 0x2c3542),
    spdAccent: col(o.spdAccent, 0x39c6e0),
    labelColor: col(o.labelColor, 0xc4a060),
    rods, testBoxes, spds,
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '防雷接地(示意)';
const SUB = '接闪带(屋脊) + 接闪杆(4 角) + 引下线(4 角立柱) + 接地体(基础) + 检测箱(4 角) + SPD(电源/弱电末端)';

// 单段管/杆(圆柱,沿 a→b 定向;水平/竖直通用)
function addStrut(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mesh.userData.diagram = true;
  mesh.userData.diagramTitle = TITLE;
  mesh.userData.diagramSub = SUB;
  group.add(mesh);
}

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 256, py = 64;
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = py;
  const ctx = cv.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  const r = 10, x = 3, y = 3, w = px - 6, h = py - 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(14,23,34,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2 + 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(2.0, 0.5, 1);
  return sp;
}

// 支架小件(接闪带沿屋脊 1.5m 间距,落位屋脊 4 边,数量约 2×(L/1.5 + W/1.5))
function addBandSupport(group, pos, mat) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat);
  g.position.copy(pos);
  g.userData.diagram = true;
  g.userData.diagramTitle = TITLE;
  g.userData.diagramSub = SUB;
  group.add(g);
}

// —— ① 接闪带(沿屋脊 4 边,明敷;从屋脊 4 角交接,与接闪杆顶部相连) ——
function addBands(group, cfg) {
  const r = cfg.factoryRect;
  const ridgeY = cfg.ridgeY + cfg.strutH; // 接闪带中心高度 = 屋脊 + 支架顶 100mm
  const bandMat = new THREE.MeshStandardMaterial({ color: cfg.bandColor, metalness: 0.55, roughness: 0.45 });
  const supportMat = new THREE.MeshStandardMaterial({ color: 0x6a5028, metalness: 0.3, roughness: 0.6 });
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  let segCount = 0, supportCount = 0;

  // 沿屋脊 X 长边 ×2(北 z=zMin,南 z=zMax)
  // 沿屋脊 Z 短边 ×2(西 x=xMin,东 x=xMax)
  const corners = [
    v(r.xMin, ridgeY, r.zMin), // NW
    v(r.xMax, ridgeY, r.zMin), // NE
    v(r.xMax, ridgeY, r.zMax), // SE
    v(r.xMin, ridgeY, r.zMax), // SW
  ];
  // 4 边(西北→东北,东北→东南,东南→西南,西南→西北)
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    addStrut(group, a, b, cfg.bandRadius, bandMat);
    segCount++;
    // 沿边每 1.5m 一个支架小件
    const len = a.distanceTo(b);
    const step = 1.5;
    const n = Math.max(1, Math.floor(len / step));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      addBandSupport(group, a.clone().lerp(b, t), supportMat);
      supportCount++;
    }
  }
  return { segCount, supportCount };
}

// —— ② 接闪杆(4 角,屋脊上方 2m,圆钢) ——
function addRods(group, rods, cfg, onPart) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.rodColor, metalness: 0.6, roughness: 0.4 });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x6c4a1a, metalness: 0.7, roughness: 0.3,
  });
  for (const r of rods) {
    const base = new THREE.Vector3(r.pos.x, cfg.ridgeY, r.pos.z);
    const top = new THREE.Vector3(r.pos.x, cfg.ridgeY + cfg.rodH, r.pos.z);
    // 杆体(下端插入屋脊 0.2m,上端 0.1m 镀金尖头)
    const a = new THREE.Vector3(r.pos.x, cfg.ridgeY - 0.2, r.pos.z);
    const b = new THREE.Vector3(r.pos.x, cfg.ridgeY + cfg.rodH - 0.1, r.pos.z);
    addStrut(group, a, b, cfg.rodR, mat);
    // 尖头(短圆锥)
    const tip = mark(new THREE.Mesh(new THREE.ConeGeometry(cfg.rodR * 1.2, 0.1, 8), tipMat));
    tip.position.copy(top);
    group.add(tip); onPart();
    // 底座小件(法兰盘 ¢80 圆盘,接闪杆与屋脊连接)
    const baseDisc = mark(new THREE.Mesh(new THREE.CylinderGeometry(cfg.rodR * 1.6, cfg.rodR * 1.6, 0.04, 12), tipMat));
    baseDisc.position.set(r.pos.x, cfg.ridgeY - 0.18, r.pos.z);
    group.add(baseDisc); onPart();
  }
}

// —— ③ 引下线(沿厂房 4 角立柱,从屋脊 17m 降至接地 0.5m,共 16.5m 长) ——
function addDownLeads(group, rods, cfg, onPart) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.downLeadColor, metalness: 0.55, roughness: 0.5 });
  const clipMat = new THREE.MeshStandardMaterial({ color: 0x4a5360, metalness: 0.3, roughness: 0.6 });
  for (const r of rods) {
    // 4 角立柱略向外偏 0.05m(贴柱筋,真实引下线沿柱筋)
    const ox = Math.sign(r.pos.x) * 0.15;
    const oz = Math.sign(r.pos.z) * 0.15;
    const top = new THREE.Vector3(r.pos.x + ox, cfg.ridgeY, r.pos.z + oz);
    const bot = new THREE.Vector3(r.pos.x + ox, 0.5, r.pos.z + oz); // 接地体顶
    addStrut(group, top, bot, cfg.downLeadRadius, mat);
    // 引下线卡(沿立柱每 2m 一个小夹具,提示"沿柱敷设")
    const len = top.distanceTo(bot);
    const step = 2.0;
    const n = Math.max(1, Math.floor(len / step));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const p = top.clone().lerp(bot, t);
      const clip = mark(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.06), clipMat));
      clip.position.copy(p);
      group.add(clip); onPart();
    }
  }
}

// —— ④ 接地体(基础接地,埋地扁钢网格沿厂房四周外墙基础,埋深 0.5m) ——
function addGroundGrid(group, cfg, onPart) {
  const r = cfg.factoryRect;
  const y = cfg.groundDepth; // 负值表示贴地 0.1 显示,实际接地体在 -0.5m 下(本段示意)
  const displayY = 0.1; // 浮在地表外侧贴地,半透示意
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.groundColor, metalness: 0.4, roughness: 0.6,
    transparent: true, opacity: 0.7,
  });
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  let segCount = 0;
  // 沿外墙四周一圈扁钢(40×4mm 镀锌扁钢,本段放大 0.03×0.02 截面试意图)
  const corners = [
    v(r.xMin, displayY, r.zMin),
    v(r.xMax, displayY, r.zMin),
    v(r.xMax, displayY, r.zMax),
    v(r.xMin, displayY, r.zMax),
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    addStrut(group, a, b, 0.03, mat);
    segCount++;
  }
  // 垂直接地极(4 角各 1,长 2.5m,角钢 50×50×5mm,本段圆柱 r=0.04)
  for (const corner of corners) {
    const top = corner.clone();
    const bot = corner.clone();
    bot.y = displayY - 0.6; // 略向下(贴地示意)
    addStrut(group, top, bot, 0.05, mat);
    segCount++;
    onPart();
  }
  return segCount;
}

// —— ⑤ 接地电阻检测箱(4 角贴墙,标识含"接地电阻检测点 ≤10Ω") ——
function addTestBoxes(group, boxes, cfg, onPart) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.testBoxColor, metalness: 0.4, roughness: 0.5 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.3, roughness: 0.6 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.4, toneMapped: false,
  });
  for (const b of boxes) {
    const g = new THREE.Group();
    g.position.set(b.pos.x, b.pos.y, b.pos.z);
    group.add(g); onPart();
    // 箱体
    const box = mark(new THREE.Mesh(new THREE.BoxGeometry(cfg.testBoxW, cfg.testBoxH, cfg.testBoxD), mat));
    box.position.y = cfg.testBoxH / 2;
    g.add(box); onPart();
    // 门(略浅色,前面板)
    const door = mark(new THREE.Mesh(new THREE.BoxGeometry(cfg.testBoxW * 0.85, cfg.testBoxH * 0.85, 0.01), doorMat));
    door.position.set(0, cfg.testBoxH / 2, cfg.testBoxD / 2 + 0.001);
    g.add(door); onPart();
    // 接地电阻测试端子(红绿黄 3 接线柱,小圆柱)
    const terminalColors = [0xc23a2f, 0x4ade80, 0xf2c200];
    for (let i = 0; i < 3; i++) {
      const t = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6),
        new THREE.MeshStandardMaterial({ color: terminalColors[i], metalness: 0.5, roughness: 0.4 })));
      t.position.set((i - 1) * 0.05, cfg.testBoxH * 0.7, cfg.testBoxD / 2 + 0.02);
      g.add(t); onPart();
    }
    // 运行指示灯(绿)
    const led = mark(new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 5), ledMat));
    led.position.set(cfg.testBoxW * 0.35, cfg.testBoxH * 0.85, cfg.testBoxD / 2 + 0.015);
    g.add(led); onPart();
    // 铭牌小条(白底)
    if (cfg.labels) {
      const labelBar = mark(new THREE.Mesh(new THREE.PlaneGeometry(cfg.testBoxW * 0.8, cfg.testBoxH * 0.12),
        new THREE.MeshStandardMaterial({ color: 0xeaeaea, metalness: 0.1, roughness: 0.7 })));
      labelBar.position.set(0, cfg.testBoxH * 0.35, cfg.testBoxD / 2 + 0.012);
      g.add(labelBar); onPart();
    }
  }
}

// —— ⑥ 浪涌保护器 SPD(电源/弱电末端防雷;模块化深色 + 状态指示灯) ——
function addSpds(group, spds, cfg, onPart) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.spdColor, metalness: 0.4, roughness: 0.5 });
  const spdLedMat = new THREE.MeshStandardMaterial({
    color: cfg.spdAccent, emissive: cfg.spdAccent, emissiveIntensity: 0.5, toneMapped: false,
  });
  for (const s of spds) {
    const g = new THREE.Group();
    g.position.set(s.pos.x, s.pos.y, s.pos.z);
    group.add(g); onPart();
    // SPD 模块化本体(DIN 导轨模块:宽 0.18,高 0.10,深 0.06,真实 35mm 导轨)
    const body = mark(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.06), mat));
    g.add(body); onPart();
    // 状态指示窗(发光,通电态)
    const led = mark(new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.03), spdLedMat));
    led.position.set(0.06, 0.025, 0.0305);
    g.add(led); onPart();
    // 接线端子(左右 2 个 L 形夹具,标识电源进/出)
    const termMat = new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: 0.6, roughness: 0.4 });
    for (const dx of [-0.08, 0.08]) {
      const t = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.025, 6), termMat));
      t.position.set(dx, -0.04, 0.025);
      g.add(t); onPart();
    }
  }
}

// 创建防雷接地系统可视化层(返回 { root, enabled, setEnabled, stats })
export function createLightning(scene, rawCfg) {
  const cfg = normalizeLightning(rawCfg);
  const group = new THREE.Group();
  group.name = '防雷接地层';

  const bandMat = new THREE.MeshStandardMaterial({ color: cfg.bandColor, metalness: 0.55, roughness: 0.45 });
  const supportMat = new THREE.MeshStandardMaterial({ color: 0x6a5028, metalness: 0.3, roughness: 0.6 });
  const rodMat = new THREE.MeshStandardMaterial({ color: cfg.rodColor, metalness: 0.6, roughness: 0.4 });
  const downLeadMat = new THREE.MeshStandardMaterial({ color: cfg.downLeadColor, metalness: 0.55, roughness: 0.5 });
  const clipMat = new THREE.MeshStandardMaterial({ color: 0x4a5360, metalness: 0.3, roughness: 0.6 });
  const groundMat = new THREE.MeshStandardMaterial({
    color: cfg.groundColor, metalness: 0.4, roughness: 0.6, transparent: true, opacity: 0.7,
  });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x6c4a1a, metalness: 0.7, roughness: 0.3 });

  let partCount = 0;
  const onPart = () => { partCount++; };

  // ① 接闪带
  const bands = addBands(group, cfg);
  partCount += bands.segCount + bands.supportCount;

  // ② 接闪杆
  addRods(group, cfg.rods, cfg, onPart);

  // ③ 引下线
  addDownLeads(group, cfg.rods, cfg, onPart);

  // ④ 接地体
  const groundSegs = addGroundGrid(group, cfg, onPart);

  // ⑤ 接地电阻检测箱
  addTestBoxes(group, cfg.testBoxes, cfg, onPart);

  // ⑥ SPD
  addSpds(group, cfg.spds, cfg, onPart);

  // ⑦ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    // 屋脊四角"接闪带·示意"标识
    const labelTexts = [
      { text: '防雷接地·屋脊接闪带', pos: { x: 0, y: cfg.ridgeY + 0.4, z: cfg.factoryRect.zMin - 0.5 } },
      { text: '防雷接地·接闪杆(4 角)', pos: { x: cfg.factoryRect.xMin - 1.5, y: cfg.ridgeY + 0.8, z: 0 } },
      { text: '防雷接地·接地电阻检测点 ≤10Ω', pos: { x: 0, y: 1.5, z: cfg.factoryRect.zMin - 1.5 } },
      { text: '防雷接地·SPD 浪涌保护器', pos: { x: cfg.factoryRect.xMax + 1.0, y: 1.0, z: 0 } },
    ];
    for (const lt of labelTexts) {
      const lab = makeLabel(lt.text, cfg.labelColor);
      if (lab) {
        lab.position.set(lt.pos.x, lt.pos.y, lt.pos.z);
        lab.userData.diagram = true;
        lab.userData.diagramTitle = TITLE;
        lab.userData.diagramSub = SUB;
        group.add(lab);
        partCount++;
        labelCount++;
      }
    }
  }

  // 暴露到场景
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  return {
    root: group,
    enabled: cfg.enabled,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    stats: {
      enabled: cfg.enabled,
      bandSegments: bands.segCount,
      bandSupports: bands.supportCount,
      rods: cfg.rods.length,
      downLeads: cfg.rods.length,
      groundSegments: groundSegs,
      testBoxes: cfg.testBoxes.length,
      spds: cfg.spds.length,
      labels: labelCount,
      parts: partCount,
    },
  };
}
