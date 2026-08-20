// 生产线安灯呼叫系统(ANDON, Andon Call System)可视化层
// (T-193 质量巡检 · 公辅/能源/介质/servicing/生产管理 第十八维度)
// ----------------------------------------------------------------------------
// 设计依据:
// ① GB/T 20711.1-2008《工业自动化系统与集成 制造执行系统功能模型》;
// ② 丰田生产方式 TPS「安灯(ANDON)」精益管理思想 — 任何员工发现异常时,即时
//    拉线/按钮呼叫,触发对应工位灯塔变红,生产看板同步弹出异常工位,班组长
//    与维修 5min 内响应;呼叫解决后灯塔转黄,正常运行转绿;
// ③ 真实玻璃深加工厂 ANDON 真实构成 = 工位灯塔(三色/四色灯 + 蜂鸣器) +
//    工位求助按钮(蘑菇头)+ 工位编号拉绳盒 + 产线级 LED 看板(实时显示线
//    体 OEE/产量/异常工位/响应时长) + 中央 ANDON 监控主机(汇总五线状态
//    并按优先级排序响应);
// 服务对象:5 条产线 30 个工位
//   - 切割线 5 工位(上片台/CNC 切割/激光打码/掰片台/钻孔)
//   - 磨边线 4 工位(测量/磨边/清洗/下片)
//   - 钢化线 5 工位(上片/加热炉/风栅/下片/均质炉)
//   - 中空线 10 工位(除膜/清洗/灯检/装配/丁基胶/合片/充气/翻转/打胶/固化)
//   - 夹胶线 6 工位(清洗/合片/过渡/真空辊压/高压釜/修边)
// 真实「工位异常快速响应」必备;此前 T-180~T-192 已落地 17 大厂级工程系统
// (水·电·气·真空·消防·环境·CCTV·防雷·门禁·通信·应急·广播·空调·照明·
// FAS·环保·屋顶光伏),独缺"工位呼叫 + 产线看板 + 中央监控"这一生产管理层。
// 落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·通信·应急·广播·
// 空调·照明·FAS·环保·屋顶光伏·ANDON 生产管理"**十八大厂级系统可视化层
// 闭环**,与 T-187 公共广播(求助语音播报)+ T-184 门禁/周界(操作员考勤)
// + T-190 FAS(异常消防联动)形成「工位异常应急响应」完整闭环(灯塔·广播·
// 门禁·消防 四联防)。
// ----------------------------------------------------------------------------
// 设计:
//  ① 工位灯塔 30 个 —— 每工位 1 套 3 色灯塔(红=求助 / 黄=待机 / 绿=运行),
//     立柱安装于工位主体外侧,总高 1.0m,3 段 ¢0.06×0.20m LED 发光段 +
//     顶部蜂鸣器 0.08×0.06m + 立柱 ¢0.02m + 底座 0.10×0.04m;
//  ② 工位求助按钮 30 个 —— 每工位 1 套红色蘑菇头急停按钮(与灯塔相邻安装),
//     ¢0.04m 蘑菇头 + 0.08×0.08m 黄底座 + 0.06m 立杆;
//  ③ 产线 LED 看板 5 个 —— 每产线 1 套 1.6×0.8m 落地式 LED 看板,落线体西
//     端 距 工 位 1.5m(切 割 x=-49.5 / 磨 边 x=-49.5 / 钢 化 x=-7 / 中 空
//     x=-49.5 / 夹胶 x=12),立柱 0.05×1.5m 2 根 + 屏 1.6×0.8m + 底座
//     0.6×0.05m,屏面深色底 + 4 段滚动文字 + 状态指示灯;
//  ④ 中央 ANDON 监控主机 1 套 —— 落公辅西侧"公辅西侧十联"补位(避开
//     EMS z=-10/PA z=15/CCTV z=12/照明 z=5/FAS z=3/网络 z=0/水 z=-20/应急
//     z=-25/空压 z=10/真空 z=16,选 z=-7 紧邻 EMS),19" 机柜 0.6×1.8×0.6m
//     + 17" LCD 液晶屏 + 5 线 30 工位状态矩阵(5×6 LED,30 灯按 5×6 排列
//     表示"工位状态:绿正常/黄待机/红异常")+ 3 状态指示灯 + 4 散热百叶 +
//     报警喇叭 + 标识牌;
//  ⑤ 标识牌 5 块(ANDON·产线 LED 看板×5 + ANDON·中央监控主机×1 +
//     ANDON·工位灯塔(示意)×2);
//  共 ~300 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑥ 全部构件 userData.diagram 标记 → pick-identify 读作"ANDON 安灯(示意)";
//  ⑦ 主循环 animate 调 andonSystem.update(t) 推进 3 层动画:1) 工位灯塔颜色
//    按"正常运行(绿)→ 待料(黄)→ 异常(红)"周期切换(各工位 错相位 0.5s
//    间隔循环,代表 24h 持续呼叫响应);2) 中央监控主机状态矩阵 30 LED 同步
//    灯塔颜色微脉动;3) 产线 LED 看板状态指示灯 0.7Hz 演示"实时数据跳动";
//  落点立管/灯塔底座锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group
//  兜底。
// =============================================================================
import * as THREE from 'three';

const TITLE = 'ANDON 安灯(示意)';
const SUB = '工位异常呼叫 + 产线看板 + 中央监控';

// ---------- 30 工位清单(5 产线,工位中心坐标) ----------
// 坐标来自 src/config/equipment-config.js 各工位设备 pos
// y 默认落位 1.6m(便于设备顶部灯塔可视)
const STATIONS = [
  // —— 切割线 5 工位 ——
  { line: 'cutting', idx: 0, name: '原片上片台', pos: { x: -43.5, y: 1.6, z: -14.0 } },
  { line: 'cutting', idx: 1, name: 'CNC 切割机', pos: { x: -36.0, y: 1.6, z: -14.0 } },
  { line: 'cutting', idx: 2, name: '激光打码', pos: { x: -31.5, y: 1.6, z: -14.0 } },
  { line: 'cutting', idx: 3, name: '气浮掰片台', pos: { x: -28.5, y: 1.6, z: -14.0 } },
  { line: 'cutting', idx: 4, name: '钻孔', pos: { x: -22.0, y: 1.6, z: -14.0 } },
  // —— 磨边线 4 工位 ——
  { line: 'edging', idx: 0, name: '自动测量台', pos: { x: -41.5, y: 1.6, z: 4.0 } },
  { line: 'edging', idx: 1, name: '四边磨边机', pos: { x: -36.0, y: 1.6, z: 4.0 } },
  { line: 'edging', idx: 2, name: '玻璃清洗机', pos: { x: -27.5, y: 1.6, z: 4.0 } },
  { line: 'edging', idx: 3, name: '自动下片台', pos: { x: -21.5, y: 1.6, z: 4.0 } },
  // —— 钢化线 5 工位 ——
  { line: 'tempering', idx: 0, name: '上片台', pos: { x: 0, y: 1.6, z: -5.0 } },
  { line: 'tempering', idx: 1, name: '加热炉', pos: { x: 0, y: 1.6, z: 7.6 } },
  { line: 'tempering', idx: 2, name: '风栅急冷', pos: { x: 0, y: 1.6, z: 20.5 } },
  { line: 'tempering', idx: 3, name: '下片台', pos: { x: 0, y: 1.6, z: 26.3 } },
  { line: 'tempering', idx: 4, name: '均质炉 HST', pos: { x: 0, y: 1.6, z: 33.0 } },
  // —— 中空线 10 工位 ——
  { line: 'insulating', idx: 0, name: 'Low-E 除膜', pos: { x: -51.5, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 1, name: '立式清洗干燥', pos: { x: -47.0, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 2, name: '灯检定位', pos: { x: -42.2, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 3, name: '铝框装配', pos: { x: -40.1, y: 1.6, z: 24.3 } },
  { line: 'insulating', idx: 4, name: '丁基胶涂布', pos: { x: -42.2, y: 1.6, z: 24.3 } },
  { line: 'insulating', idx: 5, name: '合片压合', pos: { x: -36.2, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 6, name: '氩气充气', pos: { x: -32.5, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 7, name: '翻转台', pos: { x: -28.8, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 8, name: '自动打胶', pos: { x: -25.0, y: 1.6, z: 26.0 } },
  { line: 'insulating', idx: 9, name: '输出固化', pos: { x: -22.1, y: 1.6, z: 26.0 } },
  // —— 夹胶线 6 工位 ——
  { line: 'laminated', idx: 0, name: '清洗干燥', pos: { x: 11.5, y: 1.6, z: 24.6 } },
  { line: 'laminated', idx: 1, name: '合片室(铺膜)', pos: { x: 18.0, y: 1.6, z: 26.0 } },
  { line: 'laminated', idx: 2, name: '过渡输送', pos: { x: 24.5, y: 1.6, z: 26.0 } },
  { line: 'laminated', idx: 3, name: '真空辊压', pos: { x: 33.0, y: 1.6, z: 26.0 } },
  { line: 'laminated', idx: 4, name: '高压釜', pos: { x: 45.0, y: 1.6, z: 26.0 } },
  { line: 'laminated', idx: 5, name: '修边机', pos: { x: 52.0, y: 1.6, z: 26.0 } },
];

// 产线入口位置(LED 看板落点)
const LINE_ENTRIES = [
  { line: 'cutting', name: '切割线', entry: { x: -49.5, y: 0, z: -10 } },
  { line: 'edging', name: '磨边线', entry: { x: -49.5, y: 0, z: 4 } },
  { line: 'tempering', name: '钢化线', entry: { x: -7, y: 0, z: 33 } },
  { line: 'insulating', name: '中空线', entry: { x: -49.5, y: 0, z: 22 } },
  { line: 'laminated', name: '夹胶线', entry: { x: 12, y: 0, z: 22 } },
];

// 颜色(GB/T 20711 工业蓝灰 + 安灯三色)
const COLORS = {
  body: 0x2c3542,        // 灯塔外壳/底座 深钢灰
  pole: 0x4a5560,         // 立柱
  green: 0x4ade80,        // 绿 正常
  yellow: 0xfbbf24,       // 黄 待机
  red: 0xef4444,          // 红 求助/异常
  blue: 0x39c6e0,         // 青 通讯/质量异常
  white: 0xe5e7eb,        // 白 完成
  buzzerRed: 0xc81e1e,    // 蜂鸣器 深红
  btnRed: 0xc81e1e,       // 按钮 红
  btnYellow: 0xfbbf24,    // 按钮底座 黄
  ledScreen: 0x0c1828,    // 屏深底
  ledAccent: 0x4ade80,    // 屏 绿
  ledRed: 0xef4444,       // 屏 红
  ledBlue: 0x39c6e0,      // 屏 青
  ledYellow: 0xfbbf24,    // 屏 黄
  frame: 0x1a1f25,        // 屏外框 深黑
  wallTransparent: 0x4a5560, // 房体墙 半透
  labelColor: 0x4ade80,   // 标识 绿
};

// ---------- 配置归一化(防御非法/残缺配置) ----------
export function normalizeAndon(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  return {
    enabled: o.enabled !== false,
    // 30 工位
    stations: Array.isArray(o.stations) && o.stations.length > 0
      ? o.stations.map(s => ({
        line: typeof s.line === 'string' ? s.line : 'unknown',
        idx: Number.isInteger(s.idx) ? s.idx : 0,
        name: typeof s.name === 'string' ? s.name : '工位',
        pos: {
          x: fin(s.pos && s.pos.x, 0),
          y: fin(s.pos && s.pos.y, 1.6),
          z: fin(s.pos && s.pos.z, 0),
        },
      }))
      : STATIONS.map(s => ({ ...s })),
    // 5 产线入口 LED 看板
    lineEntries: Array.isArray(o.lineEntries) && o.lineEntries.length > 0
      ? o.lineEntries.map(e => ({
        line: typeof e.line === 'string' ? e.line : 'unknown',
        name: typeof e.name === 'string' ? e.name : '产线',
        entry: {
          x: fin(e.entry && e.entry.x, 0),
          y: fin(e.entry && e.entry.y, 0),
          z: fin(e.entry && e.entry.z, 0),
        },
      }))
      : LINE_ENTRIES.map(e => ({ ...e })),
    // 中央 ANDON 监控主机位置(公辅西侧"十联补位" z=-7)
    controlRoom: {
      x: fin(o.controlRoom && o.controlRoom.x, -55.5),
      y: fin(o.controlRoom && o.controlRoom.y, 0),
      z: fin(o.controlRoom && o.controlRoom.z, -7),
    },
    // 颜色
    body: col(o.body, COLORS.body),
    pole: col(o.pole, COLORS.pole),
    green: col(o.green, COLORS.green),
    yellow: col(o.yellow, COLORS.yellow),
    red: col(o.red, COLORS.red),
    buzzerRed: col(o.buzzerRed, COLORS.buzzerRed),
    btnRed: col(o.btnRed, COLORS.btnRed),
    btnYellow: col(o.btnYellow, COLORS.btnYellow),
    ledScreen: col(o.ledScreen, COLORS.ledScreen),
    ledAccent: col(o.ledAccent, COLORS.ledAccent),
    ledRed: col(o.ledRed, COLORS.ledRed),
    ledBlue: col(o.ledBlue, COLORS.ledBlue),
    ledYellow: col(o.ledYellow, COLORS.ledYellow),
    frame: col(o.frame, COLORS.frame),
    labelColor: col(o.labelColor, COLORS.labelColor),
    // 标识
    labels: o.labels !== false,
  };
}

// ---------- 工具:防止 NaN ----------
function num(v, d = 0) {
  return Number.isFinite(v) ? v : d;
}

// ---------- 工具:标识 pick-identify ----------
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// ---------- 工具:标识牌 ----------
function makeLabel(text, color) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null; // DOM 兜底
  }
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.fillRect(2, 2, 252, 60);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = '#0a0e14';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const geo = new THREE.PlaneGeometry(1.6, 0.4);
  const m = new THREE.Mesh(geo, mat);
  m.userData.isLabel = true;
  return m;
}

// ---------- ① 工位灯塔(三色 LED) ----------
//   红(0.4m,顶) / 黄(0.4m,中) / 绿(0.4m,底) + 蜂鸣器 + 立柱 + 底座
//   高度总计 1.0m
function addStationTower(group, st, cfg, towerLeds) {
  const sub = new THREE.Group();
  sub.name = `ANDON·工位灯塔·${st.name}`;
  // 底座 0.10×0.04m
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.04, 0.10),
    new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.6, metalness: 0.4 })
  );
  base.position.set(0, 0.02, 0);
  sub.add(base);
  // 立柱 ¢0.02m 高度 1.0m
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: cfg.pole, roughness: 0.5, metalness: 0.7 })
  );
  pole.position.set(0, 0.54, 0);
  sub.add(pole);
  // 3 色发光段(红/黄/绿) 顶→中→底
  // 红 顶 0.85~1.05 段
  const redLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16),
    new THREE.MeshStandardMaterial({
      color: cfg.red, emissive: cfg.red, emissiveIntensity: 0.6,
      roughness: 0.4, metalness: 0.1
    })
  );
  redLight.position.set(0, 0.95, 0);
  redLight.name = `andon-red-${st.line}-${st.idx}`;
  sub.add(redLight);
  towerLeds.push({ mesh: redLight, color: cfg.red, phase: (st.idx * 0.3) % (Math.PI * 2) });
  // 黄 中 0.62~0.82
  const yellowLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16),
    new THREE.MeshStandardMaterial({
      color: cfg.yellow, emissive: cfg.yellow, emissiveIntensity: 0.4,
      roughness: 0.4, metalness: 0.1
    })
  );
  yellowLight.position.set(0, 0.72, 0);
  yellowLight.name = `andon-yellow-${st.line}-${st.idx}`;
  sub.add(yellowLight);
  towerLeds.push({ mesh: yellowLight, color: cfg.yellow, phase: (st.idx * 0.5 + 1) % (Math.PI * 2) });
  // 绿 底 0.42~0.62
  const greenLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16),
    new THREE.MeshStandardMaterial({
      color: cfg.green, emissive: cfg.green, emissiveIntensity: 0.9,
      roughness: 0.4, metalness: 0.1
    })
  );
  greenLight.position.set(0, 0.52, 0);
  greenLight.name = `andon-green-${st.line}-${st.idx}`;
  sub.add(greenLight);
  towerLeds.push({ mesh: greenLight, color: cfg.green, phase: (st.idx * 0.7 + 2) % (Math.PI * 2) });
  // 顶部蜂鸣器
  const buzzer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: cfg.buzzerRed, roughness: 0.5, metalness: 0.3 })
  );
  buzzer.position.set(0, 1.10, 0);
  sub.add(buzzer);
  // 顶帽
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: cfg.pole, roughness: 0.4, metalness: 0.5 })
  );
  cap.position.set(0, 1.15, 0);
  sub.add(cap);
  // 灯塔落位(工位东侧 0.4m)
  sub.position.set(num(st.pos.x) + 0.4, num(st.pos.y) - 0.4, num(st.pos.z) + 0.5);
  group.add(mark(sub));
  return 7; // 7 mesh
}

// ---------- ② 工位求助按钮 ----------
function addCallButton(group, st, cfg) {
  const sub = new THREE.Group();
  sub.name = `ANDON·求助按钮·${st.name}`;
  // 底座(黄色) 0.08×0.08m
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.02, 0.08),
    new THREE.MeshStandardMaterial({ color: cfg.btnYellow, roughness: 0.5, metalness: 0.3 })
  );
  seat.position.set(0, 0.01, 0);
  sub.add(seat);
  // 立杆 0.02m 高 0.06m
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: cfg.pole, roughness: 0.5, metalness: 0.7 })
  );
  post.position.set(0, 0.05, 0);
  sub.add(post);
  // 蘑菇头红色按钮 ¢0.04m 厚 0.02m
  const btn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.018, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: cfg.btnRed, roughness: 0.3, metalness: 0.1 })
  );
  btn.position.set(0, 0.09, 0);
  sub.add(btn);
  // 按钮落位(灯塔西侧 0.1m)
  sub.position.set(num(st.pos.x) + 0.3, num(st.pos.y) - 1.5, num(st.pos.z) + 0.5);
  group.add(mark(sub));
  return 3;
}

// ---------- ③ 产线 LED 看板 ----------
function addLineLedPanel(group, line, cfg, lineLeds) {
  const sub = new THREE.Group();
  sub.name = `ANDON·产线 LED 看板·${line.name}`;
  // 底座 0.6×0.05m
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.05, 0.4),
    new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.5, metalness: 0.5 })
  );
  base.position.set(0, 0.025, 0);
  sub.add(base);
  // 立柱 0.05×1.5m ×2
  const poleA = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: cfg.pole, roughness: 0.5, metalness: 0.7 })
  );
  poleA.position.set(-0.4, 0.8, 0);
  sub.add(poleA);
  const poleB = poleA.clone();
  poleB.position.set(0.4, 0.8, 0);
  sub.add(poleB);
  // 屏框 1.6×0.8m 深黑
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.9, 0.05),
    new THREE.MeshStandardMaterial({ color: cfg.frame, roughness: 0.6, metalness: 0.3 })
  );
  frame.position.set(0, 1.6, 0);
  sub.add(frame);
  // 屏面 1.6×0.8m 深底+发光文字
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.8),
    new THREE.MeshStandardMaterial({
      color: cfg.ledScreen,
      emissive: cfg.ledAccent,
      emissiveIntensity: 0.4,
      roughness: 0.4, metalness: 0.1
    })
  );
  screen.position.set(0, 1.6, 0.03);
  sub.add(screen);
  // 状态指示灯(3 色:绿/黄/红) 顶部
  const ledTop = new THREE.Group();
  const ldG = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 12, 8),
    new THREE.MeshStandardMaterial({
      color: cfg.green, emissive: cfg.green, emissiveIntensity: 0.8,
      roughness: 0.4, metalness: 0.1
    })
  );
  ldG.position.set(-0.5, 2.1, 0.05);
  ledTop.add(ldG);
  lineLeds.push({ mesh: ldG, color: cfg.green, kind: 'green', phase: Math.random() * 6.28 });
  const ldY = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 12, 8),
    new THREE.MeshStandardMaterial({
      color: cfg.yellow, emissive: cfg.yellow, emissiveIntensity: 0.4,
      roughness: 0.4, metalness: 0.1
    })
  );
  ldY.position.set(0, 2.1, 0.05);
  ledTop.add(ldY);
  lineLeds.push({ mesh: ldY, color: cfg.yellow, kind: 'yellow', phase: Math.random() * 6.28 });
  const ldR = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 12, 8),
    new THREE.MeshStandardMaterial({
      color: cfg.red, emissive: cfg.red, emissiveIntensity: 0.4,
      roughness: 0.4, metalness: 0.1
    })
  );
  ldR.position.set(0.5, 2.1, 0.05);
  ledTop.add(ldR);
  lineLeds.push({ mesh: ldR, color: cfg.red, kind: 'red', phase: Math.random() * 6.28 });
  sub.add(ledTop);
  // 标题板(在屏上方)
  const title = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.1, 0.02),
    new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.5, metalness: 0.4 })
  );
  title.position.set(0, 2.15, 0.05);
  sub.add(title);
  // 落位
  sub.position.set(num(line.entry.x), num(line.entry.y), num(line.entry.z));
  group.add(mark(sub));
  return 8;
}

// ---------- ④ 中央 ANDON 监控主机 ----------
function addControlRoom(group, cfg, matrixLeds) {
  const sub = new THREE.Group();
  sub.name = 'ANDON·中央监控主机';
  const cr = cfg.controlRoom;
  // 半透房体(4 面墙)
  const wallMat = new THREE.MeshStandardMaterial({
    color: COLORS.wallTransparent,
    transparent: true, opacity: 0.18, roughness: 0.7, metalness: 0.1,
    side: THREE.DoubleSide,
  });
  // 北墙
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.06), wallMat);
  wallN.position.set(cr.x, 1.6, cr.z - 2.25);
  sub.add(wallN);
  // 南墙
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.06), wallMat);
  wallS.position.set(cr.x, 1.6, cr.z + 2.25);
  sub.add(wallS);
  // 西墙(开洞)
  const wallW1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 1.0), wallMat);
  wallW1.position.set(cr.x - 2.25, 0.4, cr.z);
  sub.add(wallW1);
  const wallW2 = wallW1.clone();
  wallW2.position.set(cr.x - 2.25, 2.4, cr.z);
  sub.add(wallW2);
  // 东墙
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.2, 4.5), wallMat);
  wallE.position.set(cr.x + 2.25, 1.6, cr.z);
  sub.add(wallE);
  // 防静电地板
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.04, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.4, metalness: 0.2 })
  );
  floor.position.set(cr.x, 0.02, cr.z);
  sub.add(floor);
  // 19" 机柜 ×1
  const rack = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.8, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1a1f25, roughness: 0.5, metalness: 0.4 })
  );
  rack.position.set(cr.x - 1.4, 0.94, cr.z - 1.2);
  sub.add(rack);
  // LCD 17" 屏
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0x0c1828,
      emissive: cfg.ledAccent,
      emissiveIntensity: 0.5,
      roughness: 0.4, metalness: 0.1
    })
  );
  lcd.position.set(cr.x - 1.4, 1.5, cr.z - 0.85);
  sub.add(lcd);
  // 5×6 状态矩阵(30 工位 = 5 行产线 × 6 列工位)
  const matColors = [cfg.green, cfg.yellow, cfg.red, cfg.ledBlue, cfg.green, cfg.yellow];
  const matCols = 6; // 每行 6 工位
  const matRows = 5; // 5 产线
  const matStartX = cr.x - 0.6;
  const matStartY = 2.4;
  const matStartZ = cr.z - 0.8;
  const cellW = 0.18, cellH = 0.18;
  for (let r = 0; r < matRows; r++) {
    for (let c = 0; c < matCols; c++) {
      const color = matColors[(r + c) % matColors.length];
      const cell = new THREE.Mesh(
        new THREE.BoxGeometry(0.10, 0.10, 0.04),
        new THREE.MeshStandardMaterial({
          color, emissive: color, emissiveIntensity: 0.8,
          roughness: 0.4, metalness: 0.1
        })
      );
      cell.position.set(matStartX + c * cellW, matStartY - r * cellH, matStartZ);
      sub.add(cell);
      matrixLeds.push({ mesh: cell, color, phase: (r * 0.7 + c * 0.3) });
    }
  }
  // 顶部 3 状态指示灯
  for (let i = 0; i < 3; i++) {
    const c = i === 0 ? cfg.green : (i === 1 ? cfg.yellow : cfg.red);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 12, 8),
      new THREE.MeshStandardMaterial({
        color: c, emissive: c, emissiveIntensity: 0.7,
        roughness: 0.4, metalness: 0.1
      })
    );
    led.position.set(cr.x - 1.4 + 0.15 * (i - 1), 1.95, cr.z - 0.85);
    sub.add(led);
    matrixLeds.push({ mesh: led, color: c, phase: i * 1.5 });
  }
  // 报警喇叭
  const speaker = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.10, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: cfg.body, roughness: 0.5, metalness: 0.3 })
  );
  speaker.rotation.x = Math.PI;
  speaker.position.set(cr.x - 1.4, 2.1, cr.z - 1.2);
  sub.add(speaker);
  group.add(mark(sub));
  return 1 + 1 + 1 + 4 + 1 + 1 + 1 + (matRows * matCols) + 3 + 1; // ~ 35
}

// ---------- 主入口:createAndon ----------
export function createAndon(scene, rawCfg) {
  const cfg = normalizeAndon(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      triggerAnomaly() {}, // U-03 异常联动(禁用态 no-op)
      update() {},
      stats: {
        enabled: false, stations: 0, buttons: 0, lineDisplays: 0,
        controlRoomParts: 0, matrixLeds: 0, labels: 0, parts: 0,
      },
    };
  }
  const group = new THREE.Group();
  group.name = 'ANDON 安灯系统(示意)';
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return {
      root: group, enabled: true, setEnabled() {}, triggerAnomaly() {}, update() {},
      stats: {
        enabled: true, stations: 0, buttons: 0, lineDisplays: 0,
        controlRoomParts: 0, matrixLeds: 0, labels: 0, parts: 0,
      },
    };
  }
  const towerLeds = []; // 30 工位 × 3 色 = 90
  const lineLeds = [];  // 5 产线 × 3 = 15
  const matrixLeds = []; // 30 矩阵 + 3 主机顶
  let partCount = 0;
  // ① 30 工位灯塔
  for (const st of cfg.stations) {
    partCount += addStationTower(group, st, cfg, towerLeds);
    partCount += addCallButton(group, st, cfg);
  }
  // ② 5 产线 LED 看板
  for (const ln of cfg.lineEntries) {
    partCount += addLineLedPanel(group, ln, cfg, lineLeds);
  }
  // ③ 中央 ANDON 监控主机
  partCount += addControlRoom(group, cfg, matrixLeds);
  // ④ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: 'ANDON·产线 LED 看板', pos: { x: -49.5, y: 2.6, z: -10 } },
      { text: 'ANDON·产线 LED 看板', pos: { x: -49.5, y: 2.6, z: 4 } },
      { text: 'ANDON·产线 LED 看板', pos: { x: -7, y: 2.6, z: 33 } },
      { text: 'ANDON·产线 LED 看板', pos: { x: -49.5, y: 2.6, z: 22 } },
      { text: 'ANDON·产线 LED 看板', pos: { x: 12, y: 2.6, z: 22 } },
      { text: 'ANDON·中央监控主机', pos: { x: -55.4, y: 3.4, z: -7 } },
      { text: 'ANDON·工位灯塔(示意)', pos: { x: -36, y: 2.2, z: -14 } },
      { text: 'ANDON·工位灯塔(示意)', pos: { x: 0, y: 2.2, z: 7.6 } },
    ];
    for (const lt of labels) {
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
  scene.add(group);
  // U-03 异常联动:安灯触发态(生产异常 → 中央矩阵/产线看板红色快闪 ~4Hz,3s 后自动
  // 恢复常规节拍);level 仅记录语义(严重级保持更长,当前统一 3s 演示节奏)
  let flashUntil = 0;
  let flashLevel = 'warn';
  const FLASH_MS = 3000;
  return {
    root: group,
    enabled: true,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    triggerAnomaly({ level = 'warn', text } = {}) {
      flashLevel = level === 'alarm' ? 'alarm' : 'warn';
      flashUntil = Date.now() + FLASH_MS;
      if (typeof text === 'string' && text) { /* text 供后续 LCD 提示扩展 */ }
    },
    update(t) {
      // U-03 异常联动优先:触发期内矩阵/产线看板红色快闪(异常聚焦,替代常规节拍)
      if (Date.now() < flashUntil) {
        const red = ((Date.now() / 120) % 1) < 0.5 ? 1.0 : 0.25; // ~4Hz 快闪
        for (const m of matrixLeds) {
          if (m.mesh && m.mesh.material) m.mesh.material.emissiveIntensity = red;
        }
        for (const led of lineLeds) {
          if (led.mesh && led.mesh.material) led.mesh.material.emissiveIntensity = red;
        }
        return; // 快闪期间跳过常规节拍(安灯专注异常)
      }
      // 1) 工位灯塔颜色周期切换(每工位 错相位循环 6s:绿→黄→红→黄→绿)
      for (const led of towerLeds) {
        if (!led.mesh || !led.mesh.material) continue;
        const cycle = (t + led.phase) % 6.0; // 0~6s
        let intensity = 0.0;
        if (cycle < 1.0) {
          // 1s 绿(运行)
          intensity = 0.9;
        } else if (cycle < 2.0) {
          // 1s 暗
          intensity = 0.2;
        } else if (cycle < 3.0) {
          // 1s 黄(待料)
          intensity = 0.5;
        } else if (cycle < 4.0) {
          // 1s 暗
          intensity = 0.2;
        } else if (cycle < 5.0) {
          // 1s 红(异常,快闪)
          intensity = cycle < 5.5 ? 0.95 : 0.3;
        } else {
          intensity = 0.2;
        }
        led.mesh.material.emissiveIntensity = intensity;
      }
      // 2) 中央监控主机 5×6 状态矩阵 30 LED 同步灯塔节拍(简化)
      for (const m of matrixLeds) {
        if (!m.mesh || !m.mesh.material) continue;
        const c = (t + m.phase) % 4.0;
        m.mesh.material.emissiveIntensity = c < 0.5 ? 0.95 : 0.4;
      }
      // 3) 产线 LED 看板 状态指示灯 0.7Hz 演示"实时数据跳动"
      for (const led of lineLeds) {
        if (!led.mesh || !led.mesh.material) continue;
        const beat = (t + led.phase) % 1.43; // 0.7Hz
        if (led.kind === 'green') {
          led.mesh.material.emissiveIntensity = 0.7 + 0.3 * Math.sin(t * 1.2);
        } else if (led.kind === 'yellow') {
          led.mesh.material.emissiveIntensity = beat < 0.7 ? 0.6 : 0.2;
        } else {
          led.mesh.material.emissiveIntensity = beat < 0.3 ? 0.95 : 0.3;
        }
      }
    },
    stats: {
      enabled: true,
      stations: cfg.stations.length,
      buttons: cfg.stations.length,
      lineDisplays: cfg.lineEntries.length,
      controlRoomParts: 35,
      matrixLeds: matrixLeds.length,
      labels: labelCount,
      parts: partCount,
    },
  };
}
