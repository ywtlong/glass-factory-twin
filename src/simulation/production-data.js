// 拟真生产数据中枢(U-02~U-09 共享数据底座)
// 用户 2026-08-19 指示"全面使用接近真实的模拟数据":本模块以确定性(种子化)方式生成
// 贴近真实玻璃深加工厂的订单 / 排版套料 / 刀路 / 工艺参数 / 班制 / 异常 / 质检数据,
// 作为数字孪生"1:1 还原真实工厂生产"的统一事实源。暂不依赖聚玻 ERP 实时接口,
// 由本模块产出"接近真实的模拟数据"驱动全厂画面(U-10 真实 ERP 接入可在此层替换)。
//
// 设计:
//  ① 零 THREE 依赖 —— 全部为纯逻辑 + 种子化 RNG,node 冒烟可测,自动化可断言;
//  ② 确定性 —— 同一 seed 产出完全一致的数据集,便于回归与演示复现;
//  ③ 可替换 —— 各生成器均为纯函数,未来接真实 ERP 导出样本时只需替换 generateOrders。
import { SIM } from '../config/simulation-config.js';

// ============================================================
// ① 种子化确定性 RNG(mulberry32)—— 同一 seed 序列完全可复现
// ============================================================
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rndInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
function rndPick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
function rndRange(rng, lo, hi) { return lo + rng() * (hi - lo); }
// 截到 2 位小数(米/毫米级精度足够,且利于断言稳定)
function m2(v) { return Math.round(v * 100) / 100; }

// ============================================================
// ② 拟真数据词典(贴近真实玻璃深加工厂)
// ============================================================
// 玻璃品种 → 主题色(与 M3 原片堆场 / SIM.glassTypes 呼应,并扩展真实常用品种)
export const TINTS = {
  白玻: 0xbfd8ea,
  超白: 0xd8ecf7,
  绿玻: 0xa8c8a0,
  灰玻: 0x8a95a3,
  双银LowE: 0x9fc6e0,
  磨砂: 0xd6dde2,
  茶玻: 0xb9a07c,
};

// 原片大板规格(米;长边沿 X,匹配切割台 6.5×3.4 可容纳)
export const SHEET_CATALOG = [
  { x: 3.66, z: 2.44 }, // 2440×3660(主流大板,实验室/幕墙常用)
  { x: 3.30, z: 2.14 }, // 3300×2140
  { x: 2.134, z: 3.30 }, // 2134×3300
];
export const DEFAULT_SHEET = SHEET_CATALOG[0];

// 厚度档(毫米):常见工程/建筑玻璃厚度
export const THICKNESS = [4, 5, 6, 8, 10, 12, 15, 19];

// 客户池(贴近真实工程项目 / 房企 / 幕墙公司命名)
export const CUSTOMERS = [
  '华东幕墙工程', '南湖商业中心', '江畔住宅项目', '城投大厦', '万达广场',
  '滨江壹号院', '中建三局装饰', '龙湖地产', '万科云城', '绿地中心',
  '保利天悦', '华润万象城', '金茂府项目', '招商局大厦', '融创臻园',
  '世茂广场', '中海寰宇', '旭辉公馆',
];

// 订单类型 → 厚度偏好(中空偏薄、夹胶偏中厚,贴近真实)
const TYPE_THICKNESS = {
  中空: [5, 6, 8],
  夹胶: [6, 8, 10, 12],
};

// ============================================================
// ③ 拟真订单生成(纯函数,种子化)
// ============================================================
// 单笔订单:{ id, customer, type('中空'|'夹胶'), createdAt, items:[{w,h,count,tint,thickness}] }
// 规格尺寸取自 SIM.sizeRange(米),与现有调度器套料分母一致;数量取 4~12 片。
export function generateOrders(rng, n = 8) {
  const orders = [];
  const types = ['中空', '夹胶'];
  const sr = SIM.sizeRange;
  for (let i = 0; i < n; i++) {
    const type = types[i % 2];
    const customer = rndPick(rng, CUSTOMERS);
    const tintName = rndPick(rng, Object.keys(TINTS));
    const thick = rndPick(rng, TYPE_THICKNESS[type]);
    const itemCount = rndInt(rng, 1, 3); // 每单 1~3 种规格
    const items = [];
    for (let j = 0; j < itemCount; j++) {
      const w = m2(rndRange(rng, sr.wMin, sr.wMax));
      const h = m2(rndRange(rng, sr.hMin, sr.hMax));
      const count = rndInt(rng, 4, 12);
      items.push({ w, h, count, tint: tintName, thickness: thick });
    }
    orders.push({
      id: `PO-${String(i + 1).padStart(3, '0')}`,
      customer,
      type,
      createdAt: i * 60,
      items,
    });
  }
  return orders;
}

// ============================================================
// ④ 排版套料(Shelf First-Fit 矩形排样,确定性)
// ============================================================
// 输入:sheet={x,z}(米),pieces=[{w,h,...}](成片规格)
// 输出:sheets=[{ x, z, rects:[{x,z,w,h,spec}], usedArea, utilization, remnant }]
//   rects 坐标为"板材中心对齐到 (0,0)"的台面局部坐标(便于切割台直接渲染与刀路生成);
//   长边沿 X、短边沿 Z;排样保证不重叠、不越界。
export function nestPieces(sheet, pieces) {
  const W = sheet.x;
  const H = sheet.z;
  const GAP = 0.02; // 片间距(米)
  // 按"较长边降序"排序:大件先排,提升利用率
  const ps = pieces.slice().sort((a, b) => {
    const ma = Math.max(a.w, a.h);
    const mb = Math.max(b.w, b.h);
    return mb - ma || b.w * b.h - a.w * a.h;
  });
  const sheets = [];
  let cur = null;
  let shelfZ = 0;
  let shelfH = 0;
  let cursorX = 0;
  const startSheet = () => {
    cur = { x: W, z: H, rects: [], usedArea: 0 };
    sheets.push(cur);
    shelfZ = 0;
    shelfH = 0;
    cursorX = 0;
  };
  startSheet();
  for (const p of ps) {
    // 朝向:优先选高度更小者,便于塞进现有货架
    let o = { w: p.w, h: p.h };
    if (p.w !== p.h && p.h > p.w) o = { w: p.h, h: p.w };
    o.w = Math.min(o.w, W);
    o.h = Math.min(o.h, H);
    const fitsCur = o.h <= shelfH + 1e-6 && cursorX + o.w <= W + 1e-6;
    if (!fitsCur) {
      const needTaller = o.h > shelfH + 1e-6;
      // 换行:高度不足则新行从 0 起(可容纳更高片),否则同高换行
      shelfZ += shelfH > 0 ? shelfH + GAP : 0;
      if (needTaller) shelfH = 0;
      cursorX = 0;
      if (shelfZ + o.h > H + 1e-6) startSheet(); // 行超高 → 新板
    }
    const x0 = cursorX;
    const z0 = shelfZ;
    // 转为板材中心对齐到 (0,0) 的台面局部坐标
    const cx = x0 + o.w / 2 - W / 2;
    const cz = z0 + o.h / 2 - H / 2;
    cur.rects.push({ x: cx, z: cz, w: o.w, h: o.h, spec: p });
    cur.usedArea += o.w * o.h;
    cursorX += o.w + GAP;
    shelfH = Math.max(shelfH, o.h);
  }
  for (const s of sheets) {
    s.utilization = +(s.usedArea / (W * H)).toFixed(4);
    s.remnant = +(W * H - s.usedArea).toFixed(4);
  }
  return sheets;
}

// ============================================================
// ⑤ 刀路生成(矩形轮廓逐片切割 + 快速空程连接)
// ============================================================
// 输入:rects(台面局部坐标,中心对齐),sheet 尺寸
// 输出:path=[{x,z,cut}] 折线顶点序列;相邻两点构成一段,cut=true 表示"切割段"
//   (刀轮实际划切,喷火花),cut=false 表示"空程快速移动"(Rapid,不喷火花)。
export function rectsToPath(rects) {
  const path = [];
  for (const r of rects) {
    const x0 = r.x - r.w / 2;
    const x1 = r.x + r.w / 2;
    const z0 = r.z - r.h / 2;
    const z1 = r.z + r.h / 2;
    const corners = [
      [x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0],
    ];
    // 空程移动到该片起点(首片也是空程入场)
    path.push({ x: corners[0][0], z: corners[0][1], cut: false });
    for (let i = 1; i < corners.length; i++) {
      path.push({ x: corners[i][0], z: corners[i][1], cut: true });
    }
  }
  if (path.length) path[0].cut = false;
  return path;
}

// 刀路行走器(纯函数):沿 path 以恒定线速度 speed(m/s)行进,返回当前位姿
//   { x, z, cut, seg } —— cut=本段是否切割(供火花门控),seg=段索引。
// 用于切割台待机动画替代固定矩形轨迹(evalCutTrace),实现"真实刀路"。
export function walkPath(t, path, speed = 0.18) {
  if (!path || path.length < 2) return { x: 0, z: 0, cut: false, seg: 0 };
  // 预算各段长 + 总长
  let total = 0;
  const segLen = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    segLen.push(l);
    total += l;
  }
  if (total <= 0) return { x: path[0].x, z: path[0].z, cut: path[0].cut, seg: 0 };
  let d = (t * speed) % total;
  for (let i = 0; i < segLen.length; i++) {
    if (d <= segLen[i] || i === segLen.length - 1) {
      const f = segLen[i] > 0 ? d / segLen[i] : 0;
      const a = path[i];
      const b = path[i + 1];
      return {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        cut: a.cut,
        seg: i,
      };
    }
    d -= segLen[i];
  }
  const last = path[path.length - 1];
  return { x: last.x, z: last.z, cut: last.cut, seg: segLen.length - 1 };
}

// ============================================================
// ⑥ 切割计划装配(供切割台渲染 + 看板利用率)
// ============================================================
// 返回:{ order, sheet:{x,z,rects,utilization,remnant}, path, tint, stats }
//   stats:{ pieces, sheetsUsed, utilization(全单综合), remnant(平方米), totalPieceArea }
export function buildCuttingPlan(order, sheet = DEFAULT_SHEET) {
  const pieces = [];
  for (const it of order.items) {
    for (let k = 0; k < it.count; k++) {
      pieces.push({ w: it.w, h: it.h, tint: it.tint, thickness: it.thickness });
    }
  }
  const sheets = nestPieces(sheet, pieces);
  const s0 = sheets[0];
  const path = rectsToPath(s0.rects);
  // 利用率以"实际排料面积"为准(超板钳制时仍 ≤1,真实反映材料利用)
  const totalPlacedArea = sheets.reduce((s, sf) => s + sf.usedArea, 0);
  const totalSheetArea = sheets.length * sheet.x * sheet.z;
  const util = totalSheetArea > 0 ? totalPlacedArea / totalSheetArea : 0;
  const tint = TINTS[order.items[0] ? order.items[0].tint : '白玻'] || TINTS['白玻'];
  return {
    order: { id: order.id, customer: order.customer, type: order.type },
    sheet: {
      x: sheet.x,
      z: sheet.z,
      rects: s0.rects,
      utilization: s0.utilization,
      remnant: s0.remnant,
    },
    path,
    tint,
    stats: {
      pieces: pieces.length,
      sheetsUsed: sheets.length,
      utilization: +util.toFixed(4),
      remnant: +m2(totalSheetArea - totalPlacedArea),
      totalPieceArea: +m2(totalPlacedArea),
    },
  };
}

// ============================================================
// ⑦ 工艺参数表(钢化 / 高压釜,供 U-05)
// ============================================================
// 钢化工艺随厚度变化:加热保温时间 ≈ 20 + 厚度×9(s),炉温 ~ 680~720℃,风压 ~0.4~0.6MPa
export function temperParams(thickness = 5) {
  const th = THICKNESS.includes(thickness) ? thickness : 5;
  return {
    thickness: th,
    soakTemp: 690, // ℃ 炉温
    soakTime: +(20 + th * 9).toFixed(1), // s 加热保温
    quenchPressure: +(0.4 + th * 0.015).toFixed(3), // MPa 风栅急冷风压
  };
}

// 高压釜三段曲线(升压 → 保压升温保温 → 泄压),供夹胶线面板化
export function autoclaveCurve() {
  return {
    stages: [
      { name: '升压', from: 0, to: 1.2, unit: 'MPa', dur: 15, temp: 25 },
      { name: '保压保温', from: 1.2, to: 1.2, unit: 'MPa', dur: 40, temp: 135 },
      { name: '泄压', from: 1.2, to: 0, unit: 'MPa', dur: 12, temp: 60 },
    ],
  };
}

// ============================================================
// ⑧ 班制与昼夜生产(供 U-09)
// ============================================================
export function shifts() {
  return [
    { name: '早班', start: '08:00', end: '20:00', leader: '张建国', crews: 14 },
    { name: '晚班', start: '20:00', end: '08:00', leader: '李卫东', crews: 11 },
  ];
}

// ============================================================
// ⑨ 生产异常工况模板(供 U-03 事件引擎)
// ============================================================
export function anomalyTemplates() {
  return [
    { id: 'edge_chipping', name: '磨边崩边', severity: '中', line: '磨边线', action: '剔次品入离线料箱', kpi: '良率' },
    { id: 'roller_jam', name: '辊道堵片', severity: '高', line: '钢化线', action: '线体待料 + 操作员处置', kpi: '在制' },
    { id: 'estop', name: '急停按钮', severity: '严重', line: '全线', action: '全线停机复位', kpi: 'OEE' },
    { id: 'rework', name: '返工回流', severity: '低', line: '中空线', action: '返工件回流重磨', kpi: '一次合格率' },
  ];
}

// ============================================================
// ⑩ 质检结果(供 U-07 质检链)
// ============================================================
// 每片质检:依概率判定合格 / 缺陷(崩边 / 露点 / 气泡 / 划伤)
export function qcResult(rng, piece) {
  const defects = ['崩边', '露点不合格', '夹胶气泡', '表面划伤'];
  const passRate = 0.94; // 一次合格率基线
  const ok = rng() < passRate;
  return {
    pieceId: piece ? piece.id : null,
    pass: ok,
    defect: ok ? null : rndPick(rng, defects),
    note: ok ? '合格' : '不合格 · 离线料箱',
  };
}

// ============================================================
// ⑪ 数据中枢装配(供 main.js 一键接线 + 调试钩子)
// ============================================================
export function createProductionData(seed = 20260819) {
  const rng = mulberry32(seed);
  const orders = generateOrders(rng, 8);
  // 取首单作为"当前切割作业"
  const currentOrder = orders[0];
  const plan = buildCuttingPlan(currentOrder, DEFAULT_SHEET);
  return {
    seed,
    rng,
    orders,
    currentOrder,
    plan,
    // 派生数据(供 U-03~U-09 后续接线)
    anomalies: anomalyTemplates(),
    shiftTable: shifts(),
    autoclave: autoclaveCurve(),
    temper: (th) => temperParams(th),
    // 重新计算任意订单的切割计划(演示换单用)
    planFor(order) {
      return buildCuttingPlan(order, DEFAULT_SHEET);
    },
    // 换当前作业(返回新 plan)
    setCurrent(orderId) {
      const o = orders.find((x) => x.id === orderId) || orders[0];
      this.currentOrder = o;
      this.plan = buildCuttingPlan(o, DEFAULT_SHEET);
      return this.plan;
    },
  };
}
