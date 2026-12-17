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
// ⑧ 2026-11-10 性能专项(#9):138 个发光灯段/指示灯不再逐个建 mesh(旧实现
//    每灯 1 mesh + 1 独立发光材质 = 138 drawCalls,为 ANDON 组 drawCalls 主体),
//    改「共享 InstancedMesh + 逐实例 instanceColor」—— 灯段 Cylinder×90 / 看板
//    灯 Sphere×15 / 矩阵 Box×30 / 主机顶 Sphere×3 四桶 4 个实例网格,动画只写
//    instanceColor(亮度系数 × 基色);材质改 MeshBasicMaterial(不受光照,
//    与旧 emissive 发光观感等价)。138 drawCalls → 4。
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
// 2026-11-10 第四轮性能(#9):三色灯段不再逐个建 mesh(90 个发光 mesh = 90
//   drawCalls,是 ANDON 组 drawCalls 主体),改为「共享 InstancedMesh + 逐实例
//   instanceColor」—— 30 座灯塔 × 3 色段共用 1 个 CylinderGeometry 实例网格,
//   每帧只写 instanceColor(number 数组,无逐实例材质对象),90 drawCalls → 1。
//   注意:instanceColor 乘的是 diffuse,而旧实现用 emissive 表达亮度 —— 为保持
//   「发光」观感改用 MeshBasicMaterial(不受光照,颜色即所见,与发光段视觉等价)
//   + 逐实例色 = 基色 × 亮度系数(暗态=0.2 倍基色,视觉为「灯灭」而非「变黑」,
//   与旧 emissiveIntensity=0.2 的观感一致)。
function addStationTower(group, st, cfg, ledRegistry) {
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
  // 3 色灯段:不再建 mesh,登记实例锚点(局部位置 + 基色)→ 由主入口统一生成
  //   InstancedMesh。红顶 0.95 / 黄中 0.72 / 绿底 0.52(与旧版完全一致)。
  // 红 顶 0.85~1.05 段
  ledRegistry.tower.push({
    local: sub, name: `andon-red-${st.line}-${st.idx}`,
    x: 0, y: 0.95, z: 0, color: cfg.red,
    phase: (st.idx * 0.3) % (Math.PI * 2),
  });
  // 黄 中 0.62~0.82
  ledRegistry.tower.push({
    local: sub, name: `andon-yellow-${st.line}-${st.idx}`,
    x: 0, y: 0.72, z: 0, color: cfg.yellow,
    phase: (st.idx * 0.5 + 1) % (Math.PI * 2),
  });
  // 绿 底 0.42~0.62
  ledRegistry.tower.push({
    local: sub, name: `andon-green-${st.line}-${st.idx}`,
    x: 0, y: 0.52, z: 0, color: cfg.green,
    phase: (st.idx * 0.7 + 2) % (Math.PI * 2),
  });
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
  return 4; // 底座+立柱+蜂鸣器+顶帽(3 灯段已并入实例网格,不再计)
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
// 2026-11-10(#9):3 状态指示灯同样改实例网格登记制(15 灯 → 1 drawCall)。
function addLineLedPanel(group, line, cfg, ledRegistry) {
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
  // 状态指示灯(3 色:绿/黄/红) 顶部 —— 实例网格登记制
  ledRegistry.line.push({ local: sub, x: -0.5, y: 2.1, z: 0.05, color: cfg.green, kind: 'green', phase: Math.random() * 6.28 });
  ledRegistry.line.push({ local: sub, x: 0, y: 2.1, z: 0.05, color: cfg.yellow, kind: 'yellow', phase: Math.random() * 6.28 });
  ledRegistry.line.push({ local: sub, x: 0.5, y: 2.1, z: 0.05, color: cfg.red, kind: 'red', phase: Math.random() * 6.28 });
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
  return 6; // 底座+2 立柱+屏框+屏面+标题板(3 指示灯已并入实例网格)
}

// ---------- ④ 中央 ANDON 监控主机 ----------
// 2026-11-10(#9):5×6 状态矩阵 30 LED 与顶部 3 指示灯同样改实例网格登记制
//   (33 个发光 mesh → 并入 2 个 InstancedMesh)。
function addControlRoom(group, cfg, ledRegistry) {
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
  // 5×6 状态矩阵(30 工位 = 5 行产线 × 6 列工位)—— 实例网格登记制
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
      ledRegistry.matrix.push({
        local: sub,
        x: matStartX + c * cellW, y: matStartY - r * cellH, z: matStartZ,
        color, phase: (r * 0.7 + c * 0.3),
      });
    }
  }
  // 顶部 3 状态指示灯 —— 实例网格登记制(Sphere 0.05,与看板灯 0.04 几何不同,
  //   单独归入 hostLeds 桶)
  for (let i = 0; i < 3; i++) {
    const c = i === 0 ? cfg.green : (i === 1 ? cfg.yellow : cfg.red);
    ledRegistry.host.push({
      local: sub,
      x: cr.x - 1.4 + 0.15 * (i - 1), y: 1.95, z: cr.z - 0.85,
      color: c, phase: i * 1.5,
    });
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
  return 11; // 4 墙+地板+机柜+LCD+喇叭(矩阵 30 与顶灯 3 已并入实例网格)
}

// ---------- ⑤ 发光灯段实例网格(2026-11-10 #9 性能专项) ----------
// 把登记制的灯锚点(local 父组 + 局部落点 + 基色 + 动画相位)物化为 1 个
// InstancedMesh/桶:同几何同类灯共用 1 实例网格,逐实例颜色用 instanceColor 表达。
// 为什么用 MeshBasicMaterial:旧实现以 emissiveIntensity 表达「亮/暗」,而
//   instanceColor 只乘 diffuse 不影响 emissive —— 改 basic(不受光照)后,
//   「亮度系数 × 基色」的逐实例色与旧观感一致(暗态=基色×0.2,灯灭但可辨)。
// matrixWorld 语义:锚点登记的是「相对灯塔/看板子组」的局部位置,而实例网格挂
//   在 ANDON 总组根部 —— 故烘焙时取 anchor.local.matrixWorld × anchorLocalPos
//   再换回总组局部空间(装配期一次性,与 mergeStatic crossParent 同一手法)。
function buildLedInstancer(group, anchors, geo, opts = {}) {
  const n = anchors.length;
  if (n === 0) return null;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.name = opts.name || 'ANDON·发光灯实例组';
  im.userData.diagram = true;
  im.userData.diagramTitle = TITLE;
  im.userData.diagramSub = SUB;
  im.userData.andonLeds = true; // 探针/守卫识别标记(灯段实例网格)
  // 防二次摘除:auto-instance / mergeStatic 的桶收集会遍历到本实例网格 ——
  //   isInstancedMesh 已被前者排除,但后者(mergeStaticByMaterial)只排
  //   InstancedMesh,这里再显式标豁免,语义自文档化。
  im.userData.noInstance = true;
  im.userData.noMerge = true;
  if (typeof group.updateWorldMatrix === 'function') group.updateWorldMatrix(true, true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const anchorM = new THREE.Matrix4();
  const localM = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = anchors[i];
    // 总组局部坐标 = invRoot × anchorWorld × anchorLocalPos
    anchorM.copy(a.local.matrixWorld);
    pos.set(a.x, a.y, a.z).applyMatrix4(anchorM).applyMatrix4(invRoot);
    localM.identity().setPosition(pos);
    im.setMatrixAt(i, localM);
    im.setColorAt(i, col.setHex(a.color));
  }
  im.instanceMatrix.needsUpdate = true;
  im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  group.add(im);
  return im;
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
  const ledRegistry = { tower: [], line: [], matrix: [], host: [] }; // 发光灯锚点(#9 实例网格制)
  let partCount = 0;
  // ① 30 工位灯塔
  for (const st of cfg.stations) {
    partCount += addStationTower(group, st, cfg, ledRegistry);
    partCount += addCallButton(group, st, cfg);
  }
  // ② 5 产线 LED 看板
  for (const ln of cfg.lineEntries) {
    partCount += addLineLedPanel(group, ln, cfg, ledRegistry);
  }
  // ③ 中央 ANDON 监控主机
  partCount += addControlRoom(group, cfg, ledRegistry);
  // ⑤ 发光灯实例网格物化(4 桶:灯段 Cylinder / 看板灯 Sphere0.04 / 矩阵 Box / 主机顶 Sphere0.05)
  //   138 个发光 mesh → 4 个 InstancedMesh,138 drawCalls → 4。
  const towerIM = buildLedInstancer(group, ledRegistry.tower, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 16), { name: 'ANDON·灯塔灯段实例组' });
  const lineIM = buildLedInstancer(group, ledRegistry.line, new THREE.SphereGeometry(0.04, 12, 8), { name: 'ANDON·看板指示灯实例组' });
  const matrixIM = buildLedInstancer(group, ledRegistry.matrix, new THREE.BoxGeometry(0.10, 0.10, 0.04), { name: 'ANDON·监控矩阵实例组' });
  const hostIM = buildLedInstancer(group, ledRegistry.host, new THREE.SphereGeometry(0.05, 12, 8), { name: 'ANDON·主机指示灯实例组' });
  // 每实例动画状态(亮度系数,update 时写 instanceColor)
  const ledStates = [
    { im: towerIM, list: ledRegistry.tower },
    { im: lineIM, list: ledRegistry.line },
    { im: matrixIM, list: ledRegistry.matrix },
    { im: hostIM, list: ledRegistry.host },
  ].filter((s) => s.im);
  const _col = new THREE.Color();
  function writeLedState(state, i, intensity) {
    const a = state.list[i];
    // 亮度系数 × 基色 → instanceColor(basic 材质不受光照,该色即所见)
    _col.setHex(a.color).multiplyScalar(intensity);
    state.im.setColorAt(i, _col);
  }
  function flushLeds() {
    for (const s of ledStates) s.im.instanceColor.needsUpdate = true;
  }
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
        for (const s of ledStates) {
          for (let i = 0; i < s.list.length; i++) writeLedState(s, i, red);
        }
        flushLeds();
        return; // 快闪期间跳过常规节拍(安灯专注异常)
      }
      // 1) 工位灯塔颜色周期切换(每工位 错相位循环 6s:绿→黄→红→黄→绿)
      {
        const s = ledStates.find((x) => x.im === towerIM);
        for (let i = 0; i < s.list.length; i++) {
          const led = s.list[i];
          const cycle = (t + led.phase) % 6.0; // 0~6s
          let intensity = 0.2;
          if (cycle < 1.0) {
            intensity = 0.9; // 1s 绿(运行)
          } else if (cycle < 2.0) {
            intensity = 0.2; // 1s 暗
          } else if (cycle < 3.0) {
            intensity = 0.5; // 1s 黄(待料)
          } else if (cycle < 4.0) {
            intensity = 0.2; // 1s 暗
          } else if (cycle < 5.0) {
            intensity = 0.95; // 1s 红(异常)
          } else {
            intensity = 0.2;
          }
          writeLedState(s, i, intensity);
        }
      }
      // 2) 中央监控主机 5×6 状态矩阵 30 LED 同步灯塔节拍(简化)+ 主机顶 3 灯
      {
        const m = ledStates.find((x) => x.im === matrixIM);
        for (let i = 0; i < m.list.length; i++) {
          const c = (t + m.list[i].phase) % 4.0;
          writeLedState(m, i, c < 0.5 ? 0.95 : 0.4);
        }
        const h = ledStates.find((x) => x.im === hostIM);
        for (let i = 0; i < h.list.length; i++) {
          const c = (t + h.list[i].phase) % 4.0;
          writeLedState(h, i, c < 0.5 ? 0.95 : 0.4);
        }
      }
      // 3) 产线 LED 看板 状态指示灯 0.7Hz 演示"实时数据跳动"
      {
        const s = ledStates.find((x) => x.im === lineIM);
        for (let i = 0; i < s.list.length; i++) {
          const led = s.list[i];
          const beat = (t + led.phase) % 1.43; // 0.7Hz
          if (led.kind === 'green') {
            writeLedState(s, i, 0.7 + 0.3 * Math.sin(t * 1.2));
          } else if (led.kind === 'yellow') {
            writeLedState(s, i, beat < 0.7 ? 0.6 : 0.2);
          } else {
            writeLedState(s, i, beat < 0.3 ? 0.95 : 0.3);
          }
        }
      }
      flushLeds();
    },
    stats: {
      enabled: true,
      stations: cfg.stations.length,
      buttons: cfg.stations.length,
      lineDisplays: cfg.lineEntries.length,
      controlRoomParts: 35,
      matrixLeds: ledRegistry.matrix.length + ledRegistry.host.length,
      labels: labelCount,
      parts: partCount,
      // #9 实例化统计(守卫/探针用):4 桶实例网格 + 被并入的发光件总数
      ledInstancers: ledStates.length,
      ledInstancedCount: ledRegistry.tower.length + ledRegistry.line.length +
        ledRegistry.matrix.length + ledRegistry.host.length,
    },
  };
}
