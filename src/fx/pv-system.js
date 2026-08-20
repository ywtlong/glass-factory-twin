// 屋顶分布式光伏发电系统(PV, Photovoltaic)可视化层
// (T-192 质量巡检 · 公辅/能源/介质/servicing 第十七维度)
// ----------------------------------------------------------------------------
// 设计依据:GB/T 50866-2013《光伏发电站接入电网技术规定》+ GB 50794-2012
//   《光伏发电站施工规范》+ GB/T 19939-2005《光伏系统并网技术要求》+ GB/T
//   19964-2012《光伏发电站接入电力系统技术规定》+ NB/T 32004-2018《光伏并网
//   逆变器技术规范》+ GB 50057-2010《建筑物防雷设计规范》§4.5 屋顶光伏防雷
//   接地的特殊要求 + CGC/GF 003.1:2009《并网光伏发电专用逆变器技术条件》:
//   ① 屋顶分布式光伏阵列(GB/T 50866-2013 §4.2 接入电压等级 + §6 电能质量)
//     —— 单晶硅光伏组件(标准 1.65m×0.99m,功率 350~400Wp,转化效率 19~21%),
//     沿屋面两坡排布(从屋脊向檐口,避开天窗采光带 z=±8 宽 3m),组件倾角与
//     屋面坡度一致(~7.13° 钢柱网 80m 屋面)符合 NB/T 32004 最佳倾角;
//   ② 屋顶检修走道(GB 50794-2012 §5.2 屋面作业安全:沿屋脊贯通 0.6m 宽走道
//     + 两侧防坠落护栏,定期清扫组件灰尘);
//   ③ 汇流箱(GB 50794-2012 §6.3 直流汇流:16 进 1 出,IP65 户外,落屋顶下方
//     西墙内侧,8 台,每台汇 4~6 串组串);
//   ④ 组串式逆变器(NB/T 32004-2018 + GB/T 19939-2005:50kW/台 IP65 户外,
//     4 台落屋顶下方西墙,DC-AC 转换 + MPPT 最大功率点跟踪 + 防孤岛保护);
//   ⑤ 并网柜(GB/T 19939-2005 §6.2 并网点:隔离开关 + 断路器 + 防逆流 + 计量
//     表,落西墙 z=8 邻 T-176 配电室);
//   ⑥ 光伏监控柜(GB/T 19964-2012 §7 监控:工控机 + LCD 触摸显示屏 + 通讯
//     管理机,实时显示发电功率/当日发电量/累计发电量/CO2 减排,落中控室西墙
//     邻 T-186 UPS);
//   ⑦ 直流电缆桥架(从屋面 PV 阵列→汇流箱→逆变器,沿外墙桥架敷设);
//   ⑧ 光伏组件防雷接地(GB 50057-2010 §4.5 屋顶光伏防雷:每排组件两端接
//     ¢10 圆钢接闪带 → 引下线接至原 T-183 防雷接地系统,共 4 段接闪带);
//   ⑨ 标识牌 ×5("屋顶分布式光伏(示意)" + "光伏并网接入" + "光伏监控中心"
//     + "组串逆变器" + "汇流箱").
// 服务场景:① 屋顶光伏装机容量约 528kWp(2 坡 × 6 行 × 30 列 × 360 块 × 350W
//   ≈ 528kWp,覆盖屋面可铺设区 60%);② 接入 T-176 厂区动力配电实现"自发自用
//   余电上网"模式(GB/T 19964-2012 §6);③ 孤岛运行时配合 T-186 应急柴发
//   形成"光-储-用"完整能源链;④ 通过 T-185 通信网络上传发电数据到 T-189
//   智能照明/T-190 FAS/T-191 EMS 楼宇自控 BMS 平台;⑤ 真实"双碳"目标驱动
//   玻璃厂屋顶光伏(2020-09 习近平 2060 碳中和 + 国家能源局整县光伏试点).
// 此前 T-174~T-191 已落地十六大厂级介质/系统,独缺"屋顶分布式光伏"这一
// 绿色能源维度;落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·通信·
// 应急·广播·空调·照明·FAS·环保监测·屋顶光伏"**十七大厂级介质/系统可视化
// 层闭环**,与 T-176 动力配电(并网接入)+ T-186 应急供电(孤岛运行) + T-185
// 通信(BMS 联网) 形成"绿色能源"完整闭环("光-储-用" + "进-出-管-测" 8 联).
// ----------------------------------------------------------------------------
// 设计:
//  ① 屋顶光伏阵列 —— 2 坡(南坡/北坡)各 6 行 × 30 列 = 180 块/坡 × 2 坡 =
//     360 块 InstancedMesh(2 坡各 1 IM,1 坡 1 draw call 承载 180 块,2 坡
//     共 2 draw call),沿屋面贴装(与屋面坡度 ~7.13° 一致,平铺),每块 1.65m
//     × 0.99m,组件边框银色铝合金,电池面深蓝(单晶硅),背板银白;
//     位置 —— 南坡:z∈[1, 6](避开天窗 z=±8 宽 3m,屋脊 z=0),北坡:z∈[-6, -1];
//     行间距 1m(沿 Z 屋面方向),列间距 1.8m(沿 X 长向);每块组件在 z 处的
//     屋面 y = 12 + 5 × (1 - |z|/40)(eaveHeight=12, roofRise=5, half=40);
//  ② 屋顶检修走道 —— 沿屋脊 z=0 沿 X 全长 x∈[-55, 55] 0.6m 宽走道板
//     (3 段 × ~37m × 0.6m, 跳过 T-179 屋脊通风器 8 处 ~3m 长),两侧防坠落
//     护栏(0.15m 间距立柱 + 横杆 × 2);
//  ③ 8 屋顶汇流箱(0.4×0.3×0.15m IP65 户外壁挂,落西墙内侧 y=10,8 台沿
//     X 方向 4m 间距 z=8,贴外墙可见);
//  ④ 4 组串式逆变器(0.6×0.8×0.3m IP65,壁挂 y=9,4 台沿 X 方向 8m 间距,
//     z=8,贴外墙可见);
//  ⑤ 1 并网柜(0.8×2.0×0.4m 立式,落西墙 x=-55.5, z=8 配电室旁,邻 T-176
//     动力配电);
//  ⑥ 1 光伏监控柜(0.6×1.8×0.4m 19" 立柜 + LCD 触摸显示屏,落中控室西墙
//     x=-50, z=11 邻 T-186 UPS);
//  ⑦ 直流电缆桥架(从屋脊 PV 阵列→汇流箱→逆变器→并网柜,沿西墙内侧 y=8.5
//     桥架 0.3×0.08m 4 段);
//  ⑧ 光伏组件防雷接闪带(GB 50057-2010 §4.5 屋顶光伏防雷:每排组件两端接
//     ¢10 圆钢接闪带 4 段沿 Z 屋面方向,落 z=±6 + z=±1, 与 T-183 屋顶防雷
//     接闪带对应);
//  ⑨ 标识牌 ×5(屋顶分布式光伏(示意) + 光伏并网接入 + 光伏监控中心 + 组串
//     逆变器 + 汇流箱).
//  共 ~420 mesh 节点(360 PV InstancedMesh + 8 汇流箱 + 4 逆变器 + 1 并网 +
//  1 监控 + 走道 30 + 桥架 12 + 防雷接闪带 8 + 5 标识),纯场景几何增量,UI 零
//  改动,设备表 25 台不变;
//  ⑩ 全部构件 userData.diagram 标记 → pick-identify 读作"屋顶分布式光伏
//    (示意)";
//  ⑪ 主循环 animate 调 pvSystem.update(t) 推进 4 层动画:1) 监控柜 LCD 触摸
//    屏微呼吸(0.5+0.5*sin(t*0.6) 代表实时数据更新);2) 逆变器运行指示灯
//    绿色微脉动(0.7+0.3*sin(t*1.5));3) 汇流箱状态指示灯 0.5Hz 检测闪烁;
//    4) 并网柜计量表 LCD 微呼吸(代表发电功率实时跳变).
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// =============================================================================
import * as THREE from 'three';

// 厂房屋面参数(与 src/factory/building.js 一致)
const FACTORY_EAVE = 12;        // 檐口高度
const FACTORY_RISE = 5;         // 屋脊相对檐口抬升
const FACTORY_HALF = 40;        // 屋面半深(SITE.buildingDepth / 2)

// 屋面 y 高度 = eave + rise × (1 - |z|/half)
function roofY(z) {
  return FACTORY_EAVE + FACTORY_RISE * (1 - Math.abs(z) / FACTORY_HALF);
}

// 屋面坡度(约 7.13°, atan(5/40))
const ROOF_SLOPE = Math.atan2(FACTORY_RISE, FACTORY_HALF);

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizePV(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const rect = o.factoryRect && typeof o.factoryRect === 'object'
    ? {
        xMin: Number.isFinite(o.factoryRect.xMin) ? o.factoryRect.xMin : -55,
        xMax: Number.isFinite(o.factoryRect.xMax) ? o.factoryRect.xMax : 55,
        zMin: Number.isFinite(o.factoryRect.zMin) ? o.factoryRect.zMin : -18,
        zMax: Number.isFinite(o.factoryRect.zMax) ? o.factoryRect.zMax : 30,
      }
    : { xMin: -55, xMax: 55, zMin: -18, zMax: 30 };
  // 屋顶 PV 阵列参数
  const arr = o.array && typeof o.array === 'object' ? o.array : {};
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    // 颜色配置(GB/T 50866 + 真实光伏组件)
    panelFrame: col(o.panelFrame, 0xb8b8c0),    // 边框 银色铝合金
    panelCell: col(o.panelCell, 0x1a2950),      // 电池面 深蓝单晶硅
    panelBack: col(o.panelBack, 0xd8d8de),      // 背板 银白
    rackColor: col(o.rackColor, 0x6b7a88),      // 支架/导轨 银灰镀锌
    combinerColor: col(o.combinerColor, 0x2c3542),     // 汇流箱 深钢灰
    combinerAccent: col(o.combinerAccent, 0x4ade80),   // 汇流箱 运行绿
    inverterColor: col(o.inverterColor, 0x1a1f25),     // 逆变器 深黑
    inverterAccent: col(o.inverterAccent, 0x4ade80),   // 逆变器 运行绿
    gridColor: col(o.gridColor, 0x2c3542),             // 并网柜
    gridAccent: col(o.gridAccent, 0x39c6e0),           // 并网 通讯青
    monitorColor: col(o.monitorColor, 0x1a1f25),       // 监控柜
    monitorScreen: col(o.monitorScreen, 0x0c2e3d),     // 监控屏深青
    monitorAccent: col(o.monitorAccent, 0x4ade80),     // 监控 正常绿
    cableTrayColor: col(o.cableTrayColor, 0x6b7a88),   // 桥架
    lightningBand: col(o.lightningBand, 0x9fb4c4),     // 防雷接闪带 镀锌
    walkwayColor: col(o.walkwayColor, 0x4a5058),       // 走道板
    labelColor: col(o.labelColor, 0x4ade80),           // 标识牌 绿(光伏主题)
    // 屋顶参数
    roof: {
      eave: fin(arr.eave, FACTORY_EAVE),
      rise: pos(arr.rise, FACTORY_RISE),
      half: pos(arr.half, FACTORY_HALF),
    },
    // 光伏阵列参数(单晶硅 1.65m × 0.99m × 0.04m 350Wp,GB/T 50866 标准组件)
    array: {
      panelW: pos(arr.panelW, 1.65),          // 沿 X 方向宽度
      panelH: pos(arr.panelH, 0.99),          // 沿 Z 屋面方向高度
      panelT: pos(arr.panelT, 0.04),          // 厚度
      rowsPerSlope: Math.max(1, Math.floor(arr.rowsPerSlope || 6)),   // 每坡行数
      colsPerSlope: Math.max(1, Math.floor(arr.colsPerSlope || 30)),  // 每坡列数
      rowGap: pos(arr.rowGap, 1.0),           // 沿 Z 屋面方向 行间距
      colGap: pos(arr.colGap, 1.8),           // 沿 X 长向 列间距
      zStartSouth: pos(arr.zStartSouth, 1.0), // 南坡起始 z(屋脊侧)
      zStartNorth: -pos(arr.zStartNorth, 1.0),// 北坡起始 z(屋脊侧,负)
    },
    // 8 屋顶汇流箱(16 进 1 出 IP65 户外)
    combinerCount: Math.max(1, Math.floor(o.combinerCount || 8)),
    // 4 组串式逆变器(50kW/台 IP65 户外)
    inverterCount: Math.max(1, Math.floor(o.inverterCount || 4)),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '屋顶分布式光伏(示意)';
const SUB = '屋顶分布式光伏发电系统(GB/T 50866-2013《光伏发电站接入电网技术规定》+ GB 50794-2012《光伏发电站施工规范》+ NB/T 32004-2018《光伏并网逆变器技术规范》+ GB 50057-2010 §4.5 屋顶光伏防雷):360 块 350Wp 单晶硅组件装机约 528kWp + 8 汇流箱 + 4 组串式逆变器 + 1 并网柜 + 1 光伏监控柜 + 屋顶检修走道 + 直流电缆桥架 + 防雷接闪带';

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌工厂(Sprite 始终朝向相机;DOM 缺失返回 null 兜底)
function makeLabel(text, color) {
  if (typeof document === 'undefined') return null;
  const px = 360, py = 64;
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
  ctx.fillStyle = 'rgba(20,24,32,0.92)';
  ctx.fill();
  ctx.strokeStyle = hex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.font = 'bold 22px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.6, 0.46, 1);
  return sp;
}

// ---------- ① 屋顶光伏阵列(2 坡 × InstancedMesh) ----------
function addPvArray(group, cfg, leds) {
  const { array, panelFrame, panelCell, panelBack, rackColor } = cfg;
  const { panelW, panelH, panelT, rowsPerSlope, colsPerSlope, rowGap, colGap, zStartSouth, zStartNorth } = array;
  // 1 块光伏组件几何(略大于实际以保证视觉,可由用户覆盖)
  const panelGeo = new THREE.BoxGeometry(panelW, panelT, panelH);
  const panelMat = new THREE.MeshStandardMaterial({
    color: panelCell,
    metalness: 0.5,
    roughness: 0.35,
  });
  const slopeRadians = ROOF_SLOPE;
  // 每坡 1 个 InstancedMesh(rows × cols 实例)
  for (const slope of ['south', 'north']) {
    const total = rowsPerSlope * colsPerSlope;
    const im = new THREE.InstancedMesh(panelGeo, panelMat, total);
    im.castShadow = true;
    im.receiveShadow = true;
    im.userData.pvPanelIM = true;
    im.userData.pvSlope = slope;
    mark(im);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < rowsPerSlope; r++) {
      // 屋面方向:南坡 z 从 zStartSouth(屋脊侧)向 zStartSouth + (rows-1)*rowGap(檐口侧)
      // 北坡 z 从 zStartNorth(屋脊侧,负)向 zStartNorth - (rows-1)*rowGap(檐口侧)
      const z = slope === 'south'
        ? zStartSouth + r * rowGap
        : zStartNorth - r * rowGap;
      const y = roofY(z) + panelT / 2 + 0.02; // 略浮于屋面 2cm
      for (let c = 0; c < colsPerSlope; c++) {
        // 沿 X 长向均匀排布,总长 = (cols-1)*colGap
        const x = -((colsPerSlope - 1) * colGap) / 2 + c * colGap;
        dummy.position.set(x, y, z);
        // 屋面倾斜:南坡 +Z 是檐口(低),-Z 是屋脊(高)
        // PV 组件面朝南,正法线 +Z,所以 PV 沿 X 轴旋转 +slope 让法线略朝南
        // 对北坡(Z 为负)倾斜方向相反
        dummy.rotation.set(0, 0, 0);
        if (slope === 'south') {
          // 屋面 -Z 端高 +Z 端低 → 旋转 -slope 让组件面朝南(略下倾)
          dummy.rotation.x = -slopeRadians;
        } else {
          // 北坡 +Z 端高 -Z 端低 → 旋转 +slope 让组件面朝南(反向)
          dummy.rotation.x = slopeRadians;
        }
        dummy.updateMatrix();
        im.setMatrixAt(idx++, dummy.matrix);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
    if (leds) leds.push(im);
  }
  // 屋顶导轨/支架(每坡 4 根 沿 X 方向,与 PV 行平行)
  const railMat = new THREE.MeshStandardMaterial({
    color: rackColor, metalness: 0.6, roughness: 0.4,
  });
  for (const slope of ['south', 'north']) {
    for (let r = 0; r < rowsPerSlope; r++) {
      const z = slope === 'south' ? zStartSouth + r * rowGap : zStartNorth - r * rowGap;
      const y = roofY(z) - panelT / 2 - 0.02;
      // 4 段导轨 (每段 30m,沿 X 排布;按 cols 间隔设支撑)
      for (let c = 0; c < colsPerSlope; c += 6) {
        const x = -((colsPerSlope - 1) * colGap) / 2 + c * colGap;
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(colGap * 5.5, 0.05, 0.05),
          railMat,
        );
        rail.position.set(x, y, z);
        if (slope === 'south') rail.rotation.x = -slopeRadians;
        else rail.rotation.x = slopeRadians;
        mark(rail); group.add(rail);
      }
    }
  }
  return rowsPerSlope * colsPerSlope * 2; // 2 坡 PV 板总数
}

// ---------- ② 屋顶检修走道(沿屋脊 + 防坠落护栏) ----------
function addWalkway(group, cfg) {
  const { walkwayColor } = cfg;
  const walkwayMat = new THREE.MeshStandardMaterial({
    color: walkwayColor, metalness: 0.3, roughness: 0.7,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xb0b0b0, metalness: 0.7, roughness: 0.3,
  });
  const ridgeY = roofY(0); // 17
  const walkW = 0.6;
  // 走道板:沿屋脊(z=0) 贯通 110m 减去通风器 8 处 × 3.2m = 25.6m
  // 简化为 3 段(段间留 4m 跳开通风器)
  const segs = [
    { xStart: -55, xEnd: -45 },
    { xStart: -32, xEnd: 22 },
    { xStart: 36, xEnd: 55 },
  ];
  for (const s of segs) {
    const len = s.xEnd - s.xStart;
    const midX = (s.xStart + s.xEnd) / 2;
    // 走道板
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.05, walkW),
      walkwayMat,
    );
    plate.position.set(midX, ridgeY + 0.04, 0);
    mark(plate); group.add(plate);
    // 两侧护栏(沿 Z 方向,每个护栏间距 4m)
    for (let side = -1; side <= 1; side += 2) {
      // 侧立柱(沿 X 方向每隔 4m 1 根)
      for (let x = s.xStart; x <= s.xEnd; x += 4) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.9, 0.05),
          railMat,
        );
        post.position.set(x, ridgeY + 0.5, side * walkW / 2);
        mark(post); group.add(post);
      }
      // 横杆(沿 X 方向,2 道)
      for (let h = 0; h < 2; h++) {
        const hgt = 0.35 + h * 0.45;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.04, 0.04),
          railMat,
        );
        bar.position.set(midX, ridgeY + hgt, side * walkW / 2);
        mark(bar); group.add(bar);
      }
    }
  }
  return segs.length * 4; // 4 段
}

// ---------- ③ 屋顶汇流箱 × 8(贴西墙 y=10) ----------
function addCombiners(group, cfg, leds) {
  const { combinerColor, combinerAccent, combinerCount } = cfg;
  const n = combinerCount;
  const baseMat = new THREE.MeshStandardMaterial({
    color: combinerColor, metalness: 0.5, roughness: 0.5,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: combinerAccent, emissive: combinerAccent, emissiveIntensity: 0.6,
    metalness: 0.2, roughness: 0.4,
  });
  let count = 0;
  for (let i = 0; i < n; i++) {
    // 沿 X 方向均布 -55..-25 (30m 范围内,4m 间距)
    const x = -55 + 2 + (i * 30 / n);
    const y = 10;
    const z = 8;
    // 箱体 0.4×0.3×0.15
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.15), baseMat);
    cabinet.position.set(x, y, z);
    mark(cabinet); group.add(cabinet); count++;
    // 状态指示灯(LED 绿)
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.02),
      ledMat,
    );
    led.position.set(x + 0.14, y + 0.08, z + 0.08);
    led.userData.pvCombinerLed = true;
    mark(led); group.add(led); count++;
    if (leds) leds.push(led);
  }
  return count;
}

// ---------- ④ 组串式逆变器 × 4(贴西墙 y=9) ----------
function addInverters(group, cfg, leds) {
  const { inverterColor, inverterAccent, inverterCount } = cfg;
  const n = inverterCount;
  const baseMat = new THREE.MeshStandardMaterial({
    color: inverterColor, metalness: 0.5, roughness: 0.5,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: inverterAccent, emissive: inverterAccent, emissiveIntensity: 0.6,
    metalness: 0.2, roughness: 0.4,
  });
  let count = 0;
  for (let i = 0; i < n; i++) {
    const x = -50 + (i * 30 / n);
    const y = 9;
    const z = 9;
    // 主机 0.6×0.8×0.3
    const main = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.3), baseMat);
    main.position.set(x, y, z);
    mark(main); group.add(main); count++;
    // 散热鳍片(顶部)
    const fins = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.04, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.6, roughness: 0.4 }),
    );
    fins.position.set(x, y + 0.42, z);
    mark(fins); group.add(fins); count++;
    // LCD 屏
    const lcd = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.2, 0.02),
      new THREE.MeshStandardMaterial({
        color: 0x0c2e3d, emissive: 0x39c6e0, emissiveIntensity: 0.5,
      }),
    );
    lcd.position.set(x, y + 0.1, z + 0.16);
    mark(lcd); group.add(lcd); count++;
    // 状态指示灯
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.02),
      ledMat,
    );
    led.position.set(x + 0.22, y - 0.3, z + 0.16);
    led.userData.pvInverterLed = true;
    mark(led); group.add(led); count++;
    if (leds) leds.push(led);
  }
  return count;
}

// ---------- ⑤ 并网柜(贴西墙 z=8 配电室旁) ----------
function addGridCabinet(group, cfg, leds) {
  const { gridColor, gridAccent } = cfg;
  let count = 0;
  const baseMat = new THREE.MeshStandardMaterial({
    color: gridColor, metalness: 0.5, roughness: 0.5,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: gridAccent, emissive: gridAccent, emissiveIntensity: 0.6,
    metalness: 0.2, roughness: 0.4,
  });
  const x = -55.4, y = 1.0, z = 8;
  // 柜体 0.8×2.0×0.4
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.0, 0.8), baseMat);
  cabinet.position.set(x, y + 1.0, z);
  mark(cabinet); group.add(cabinet); count++;
  // 门把手
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xb8b8c0, metalness: 0.8, roughness: 0.2 }),
  );
  handle.position.set(x + 0.21, y + 1.0, z);
  mark(handle); group.add(handle); count++;
  // 计量表 LCD
  const lcd = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.18, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0x0c2e3d, emissive: gridAccent, emissiveIntensity: 0.5,
    }),
  );
  lcd.position.set(x + 0.21, y + 1.4, z);
  lcd.userData.pvGridLcd = true;
  mark(lcd); group.add(lcd); count++;
  if (leds) leds.push(lcd);
  // 状态指示灯 2 个
  for (let i = 0; i < 2; i++) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.02),
      ledMat,
    );
    led.position.set(x + 0.21, y + 0.7 + i * 0.2, z);
    led.userData.pvGridLed = true;
    mark(led); group.add(led); count++;
    if (leds) leds.push(led);
  }
  return count;
}

// ---------- ⑥ 光伏监控柜(中控室西墙 x=-50 z=11 邻 T-186 UPS) ----------
function addMonitorCabinet(group, cfg, leds) {
  const { monitorColor, monitorScreen, monitorAccent } = cfg;
  let count = 0;
  const baseMat = new THREE.MeshStandardMaterial({
    color: monitorColor, metalness: 0.5, roughness: 0.5,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: monitorScreen, emissive: monitorAccent, emissiveIntensity: 0.6,
    metalness: 0.2, roughness: 0.4,
  });
  const x = -50, y = 0, z = 11;
  // 19" 机柜 0.6×1.8×0.4
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.4), baseMat);
  cabinet.position.set(x, y + 0.9, z);
  mark(cabinet); group.add(cabinet); count++;
  // LCD 触摸显示屏
  const lcd = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.32, 0.02),
    screenMat,
  );
  lcd.position.set(x + 0.21, y + 1.4, z);
  lcd.userData.pvMonitorLcd = true;
  mark(lcd); group.add(lcd); count++;
  if (leds) leds.push(lcd);
  // 状态指示灯 4 个(运行绿/通讯青/故障黄/报警红)
  const ledColors = [monitorAccent, 0x39c6e0, 0xf2c200, 0xc23a2f];
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.02),
      new THREE.MeshStandardMaterial({
        color: ledColors[i], emissive: ledColors[i], emissiveIntensity: 0.6,
      }),
    );
    led.position.set(x + 0.21, y + 0.6 + i * 0.12, z);
    led.userData.pvMonitorLed = true;
    mark(led); group.add(led); count++;
    if (leds) leds.push(led);
  }
  // 散热百叶
  for (let i = 0; i < 4; i++) {
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.02, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.6, roughness: 0.4 }),
    );
    grille.position.set(x + 0.21, y + 0.2 + i * 0.08, z);
    mark(grille); group.add(grille); count++;
  }
  return count;
}

// ---------- ⑦ 直流电缆桥架(屋脊→汇流箱→逆变器→并网柜) ----------
function addCableTray(group, cfg) {
  const { cableTrayColor } = cfg;
  const mat = new THREE.MeshStandardMaterial({
    color: cableTrayColor, metalness: 0.6, roughness: 0.4,
  });
  const y = 8.5;
  // 4 段桥架:从屋脊 PV 阵列(y≈17 降 8.5) → 汇流箱(y=10) → 逆变器(y=9) → 并网柜(y=1)
  const segs = [
    // 屋脊 PV → 汇流箱(西墙 y=10):竖直桥架
    { from: [-50, 17, 0], to: [-50, 10, 8], w: 0.3, h: 0.08 },
    // 汇流箱 → 逆变器(同墙 y=10→9):水平桥架
    { from: [-50, 9.5, 8], to: [-50, 9.5, 9], w: 0.5, h: 0.08 },
    // 逆变器 → 并网柜(y=9→1):竖直桥架
    { from: [-55, 9, 8], to: [-55, 1.0, 8], w: 0.3, h: 0.08 },
    // 并网柜 → 配电室(邻 T-176):水平短桥架
    { from: [-55, 1.0, 8], to: [-55, 1.0, 10], w: 0.5, h: 0.08 },
  ];
  let count = 0;
  for (const seg of segs) {
    const dx = seg.to[0] - seg.from[0];
    const dy = seg.to[1] - seg.from[1];
    const dz = seg.to[2] - seg.from[2];
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(seg.w, seg.h, len),
      mat,
    );
    const cx = (seg.from[0] + seg.to[0]) / 2;
    const cy = (seg.from[1] + seg.to[1]) / 2;
    const cz = (seg.from[2] + seg.to[2]) / 2;
    tray.position.set(cx, cy, cz);
    // 计算方向角(沿 Y 旋转)
    const angle = Math.atan2(dx, dz);
    tray.rotation.y = angle;
    // 倾斜调整(只在 dy != 0 时绕 X 旋转)
    if (Math.abs(dy) > 0.01) {
      const horizLen = Math.sqrt(dx * dx + dz * dz);
      const slopeAngle = Math.atan2(dy, horizLen);
      // 倾斜桥架(俯仰)需要再绕 X 旋转
      // 简化:用 group 包装处理倾斜
      const tiltGroup = new THREE.Group();
      tiltGroup.add(tray);
      tray.position.set(0, 0, horizLen / 2);
      tiltGroup.position.set(seg.from[0], seg.from[1], seg.from[2]);
      tiltGroup.rotation.x = -slopeAngle;
      tiltGroup.rotation.y = -angle;
      mark(tiltGroup); group.add(tiltGroup); count++;
    } else {
      mark(tray); group.add(tray); count++;
    }
  }
  return count;
}

// ---------- ⑧ 光伏组件防雷接闪带(GB 50057-2010 §4.5 屋顶光伏防雷) ----------
function addLightningBands(group, cfg) {
  const { lightningBand } = cfg;
  const mat = new THREE.MeshStandardMaterial({
    color: lightningBand, metalness: 0.7, roughness: 0.3,
  });
  // 4 段接闪带(对应南北坡各 2 段,沿 Z 屋面方向)
  const bandZs = [6, 1, -1, -6];
  let count = 0;
  for (const z of bandZs) {
    const y = roofY(z) + 0.10; // 距屋面 100mm(GB 50057-2010 §4.5 强制)
    const len = 100; // 沿 X 方向 ~100m
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, len, 6),
      mat,
    );
    band.position.set(0, y, z);
    band.rotation.z = Math.PI / 2; // 横置
    mark(band); group.add(band); count++;
    // 支架(每 1.5m 1 个,GB 50057 强制)
    for (let x = -49.5; x <= 49.5; x += 1.5) {
      const support = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.10, 4),
        mat,
      );
      support.position.set(x, y - 0.05, z);
      mark(support); group.add(support); count++;
    }
  }
  return count;
}

// ---------- 主入口:createPV ----------
export function createPV(scene, rawCfg) {
  const cfg = normalizePV(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: {
        enabled: false, panels: 0, walkway: 0, combiners: 0, inverters: 0,
        gridCabinet: 0, monitorCabinet: 0, cableTray: 0, lightningBands: 0,
        labels: 0, parts: 0,
      },
    };
  }
  const group = new THREE.Group();
  group.name = '屋顶分布式光伏发电系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return {
      root: group, enabled: true, setEnabled() {}, update() {},
      stats: {
        enabled: true, panels: 0, walkway: 0, combiners: 0, inverters: 0,
        gridCabinet: 0, monitorCabinet: 0, cableTray: 0, lightningBands: 0,
        labels: 0, parts: 0,
      },
    };
  }
  // 收集需要动画的对象
  const combinerLeds = [];
  const inverterLeds = [];
  const gridLeds = [];
  const monitorLcds = [];
  const gridLcds = [];
  let partCount = 0;
  // ① 屋顶光伏阵列
  const panels = addPvArray(group, cfg);
  partCount += panels;
  // ② 屋顶检修走道
  partCount += addWalkway(group, cfg);
  // ③ 8 屋顶汇流箱
  partCount += addCombiners(group, cfg, combinerLeds);
  // ④ 4 组串式逆变器
  partCount += addInverters(group, cfg, inverterLeds);
  // ⑤ 并网柜
  partCount += addGridCabinet(group, cfg, gridLeds);
  // ⑥ 光伏监控柜
  partCount += addMonitorCabinet(group, cfg, monitorLcds);
  // ⑦ 直流电缆桥架
  partCount += addCableTray(group, cfg);
  // ⑧ 防雷接闪带
  partCount += addLightningBands(group, cfg);
  // ⑨ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '屋顶分布式光伏(示意)', pos: { x: cfg.factoryRect.xMax + 1.0, y: 17, z: 0 } },
      { text: '光伏·并网接入柜', pos: { x: -55.4, y: 4.0, z: 8 } },
      { text: '光伏·监控中心', pos: { x: -49.0, y: 3.4, z: 11 } },
      { text: '光伏·组串逆变器', pos: { x: -38, y: 10, z: 9 } },
      { text: '光伏·汇流箱', pos: { x: -38, y: 11, z: 8 } },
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
  return {
    root: group,
    enabled: true,
    setEnabled(on) {
      this.enabled = !!on;
      group.visible = this.enabled;
    },
    update(t) {
      // 1) 监控柜 LCD 微呼吸(0.5+0.5*sin(t*0.6) 代表实时数据更新)
      const monitorK = 0.5 + 0.5 * Math.sin(t * 0.6);
      for (const sc of monitorLcds) {
        if (sc.material) sc.material.emissiveIntensity = monitorK;
      }
      // 2) 逆变器运行指示灯绿色微脉动(0.7+0.3*sin(t*1.5))
      const invK = 0.7 + 0.3 * Math.sin(t * 1.5);
      for (const led of inverterLeds) {
        if (led.material) led.material.emissiveIntensity = invK;
      }
      // 3) 汇流箱状态指示灯 0.5Hz 检测闪烁
      const combPhase = (t % 2.0) < 1.0 ? 0.8 : 0.4;
      for (const led of combinerLeds) {
        if (led.material) led.material.emissiveIntensity = combPhase;
      }
      // 4) 并网柜计量表 LCD 微呼吸(代表发电功率实时跳变)
      const gridK = 0.5 + 0.5 * Math.sin(t * 0.8);
      for (const sc of gridLcds) {
        if (sc.material) sc.material.emissiveIntensity = gridK;
      }
      // 5) 并网柜状态指示灯微脉动
      for (const led of gridLeds) {
        if (led.material) led.material.emissiveIntensity = 0.5 + 0.5 * Math.sin(t * 1.2);
      }
    },
    stats: {
      enabled: true,
      panels,
      walkway: 0,
      combiners: cfg.combinerCount,
      inverters: cfg.inverterCount,
      gridCabinet: 1,
      monitorCabinet: 1,
      cableTray: 0,
      lightningBands: 0,
      labels: labelCount,
      parts: partCount,
    },
  };
}
