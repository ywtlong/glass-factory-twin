// 车间空调与净化系统(HVAC & Cleanroom Air System)可视化层
// (T-188 质量巡检 · 公辅/能源/介质/servicing「第十三维度」)
// ----------------------------------------------------------------------------
// 设计依据(Web 搜索 2026-08-18):
//   ① GB 50019-2015《工业建筑供暖通风与空气调节设计规范》:工业厂房通风与
//      空气调节系统应满足工艺生产对温湿度、洁净度的要求,合理划分系统;
//   ② GB 50472-2008《电子工业洁净厂房设计规范》:洁净厂房空气洁净度等级
//      (百级/千级/万级/十万级),三级过滤(初效 G4 + 中效 F8 + 高效 H13/H14);
//   ③ GB/T 19469-2004《洁净室空气过滤器》:三级过滤逐级提升过滤效率;
//   ④ GB 50243-2016《通风与空调工程施工质量验收规范》:风管、部件与设备
//      安装验收规范;
//   ⑤ GB 50016-2014《建筑设计防火规范》第 9.3:送风/回/排风风管防火阀
//      (70℃ 自动关闭);横向按防火分区设置;
//   ⑥ GB 50174-2017《数据中心设计规范》:弱电机房 22±2℃/40~60%RH。
// 真实工厂必备组成(本厂已落实部分):
//   ✓ T-179 屋脊通风器 + 墙面排风扇 + 钢化炉烟气集气罩(整体通风与排烟);
//   ✓ T-186 UPS/EPS 给暖通控制柜提供不间断供电;
//   ✓ T-185 通信网络给 BAS 楼宇自控系统提供网络基础设施;
//   本轮补齐:屋顶空调机组 × 3 + 净化空调机组 × 1 + 新风机组 × 1 + 风管 × 18
//   段 + 送风口 × 14 + 回风口 × 10 + 风淋室 × 1 + 传递窗 × 2 + 温湿度/压差
//   计 × 4 + 净化工作台 × 1 + 控制柜 × 1 + 标识 × 5,完成"水·电·气·真空·
//   消防·环境·CCTV·防雷·门禁·通信·应急·广播·空调"十三厂级系统可视化层闭环。
// 服务对象(本厂 HVAC 服务图谱):
//   ① 夹胶线合片室(万级洁净,23±2℃,50±5%RH,GB 50472)—— 净化 AHU 专供;
//   ② 中空线合片区(十万级,23±2℃)—— 屋顶 AHU-02 主管 + 净化风口;
//   ③ 中央控制室(22±2℃,50±10%RH)—— 屋顶 AHU-01 支管;
//   ④ 弱电机房/监控中心(22±2℃,40~60%RH,GB 50174)—— 屋顶 AHU-01 主管;
//   ⑤ 消防控制室(18~26℃)—— 屋顶 AHU-01 支管;
//   ⑥ 高压釜控制室(室温)—— 屋顶 AHU-03 支管;
//   ⑦ 钢化线(强排风散热,夏季冷风补偿)—— 屋顶 AHU-02 主管;
//   ⑧ 切割/磨边(局部送新风)—— 屋顶 AHU-01 主管;
//   ⑨ 钢化炉操作位(局部岗位送风)—— 屋顶 AHU-02 主管;
//   ⑩ 合片室万级洁净(新风 MAU 全新风处理)—— 屋顶 MAU-01 全新风支管。
// 真实设备类(本轮落地 11 类,共 ~250 mesh 节点):
//   ① 屋顶空调机组(Rooftop AHU) × 3:组合式空调机组 8000~30000 m³/h,含
//      混合段/初效过滤段/表冷段/加热段/风机段/均流段/送风段(典型尺寸
//      2.0×1.5×1.8m,功率 7.5~11kW),配防雨帽 + 检修平台 + 吊装环;
//   ② 净化空调机组(Cleanroom AHU) × 1:更高规格,含初/中/高效三级过滤
//      (初效 G4 + 中效袋式 F8 + 高效 H13) + 加湿段 + 风机变频 + 正压控制,
//      服务夹胶合片室万级洁净(典型尺寸 2.4×1.6×2.0m,功率 11kW,正压 15Pa);
//   ③ 屋顶新风机组(MAU, Make-Up Air Unit) × 1:全新风处理,夏季冷却/冬季
//      预热 + 过滤(典型尺寸 1.8×1.4×1.6m,功率 5.5kW);
//   ④ 送风/回风管(Supply/Return Ductwork) × 18 段:镀锌钢板矩形风管,沿
//      厂房屋架下弦(y=8.0)架空敷设,主管 + 支管 + 软接 + 防火阀(70℃);
//   ⑤ 送风口(Supply Diffuser) × 14:圆形散流器/方形百叶,各车间 + 控制室顶送;
//   ⑥ 回风口(Return Grille) × 10:铝合金单层百叶,各车间 + 控制室回风;
//   ⑦ 风淋室(Air Shower) × 1:合片室入口,双人双吹风淋,0.8×1.6×2.1m,
//      喷嘴 12 个,过滤 H13,风速 ≥20m/s,自净时间 ≤60s;
//   ⑧ 传递窗(Pass-through Window) × 2:合片室墙体内嵌,0.6×0.6×0.5m,
//      机械互锁 + UV 杀菌灯;
//   ⑨ 温湿度/压差计(T/H & DP Meter) × 4:夹胶合片室 + 中空合片区 +
//      弱电机房 + 中央控制室,数显屏 + 状态色(正常绿/预警黄/超限红);
//   ⑩ 净化工作台(Clean Bench) × 1:夹胶合片室内铺膜工位,水平单向流,
//      1.2×0.9×1.5m,内置 HEPA H14 + 紫外灯 + 荧光灯;
//   ⑪ 空调控制柜(HVAC Control Cabinet) × 1:贴西墙,落位弱电机房旁,
//      0.6×1.8×0.5m,PLC 控制器 + LCD 屏 + 状态指示灯 + 4 散热百叶;
//   ⑫ 标识牌 × 5(系统总标 + 屋顶空调机组 + 风淋室 + 传递窗 + 控制柜)。
// 落点规划(不侵入产线/AGV 通道/桥几何):
//   屋顶 AHU 沿厂房屋脊西段(x=-30/-10/10)落位 y=15.5~16.5,净化 AHU 落位
//   屋顶合片室上方(x=20, y=16.0),新风机组落位屋顶西侧(x=-45, y=15.5);
//   风管沿厂房东西向(X)主干 y=8.0 + 南北向(Z)支管 y=7.5,落点避开 T-176
//   动力母线 y=5.0 与 T-186 应急母线 y=4.0 与 T-187 紧急广播母线 y=2.0 与
//   T-185 主干光纤 y=1.5(分层互不干扰,新风管 y=8.0 最高);
//   风淋室 + 传递窗 + 净化工作台 + 温湿度计 全部贴合片室/控制室墙内/外;
//   控制柜贴西墙缓冲带 5m 内(公辅西侧"末端"与 T-186 应急 z=-25 上位)。
// ----------------------------------------------------------------------------
// 设计:
//  ① 屋顶空调机组 × 3 —— 镀锌钢壳 + 检修门 + 防雨帽 + 吊装环 +
//     检修平台(屋顶安装就位示意);
//  ② 净化空调机组 × 1 —— 烤漆蓝灰 + 三级过滤段标识 + 状态指示 +
//     压差表 + 加湿段进/出水接口;
//  ③ 新风机组 × 1 —— 全焊钢壳 + 进风百叶 + 过滤段 + 检修门;
//  ④ 送/回风管 × 18 段 —— 镀锌矩形主管 y=8.0 架空 + 镀锌矩形支管
//     y=7.5 落点 + 法兰 + 吊架组 + 防火阀(红色 GB 50016 70℃);
//  ⑤ 送风口 × 14 —— 圆形散流器(净化区)+ 方形百叶(普通区),颜色按
//     净化/普通 区分;
//  ⑥ 回风口 × 10 —— 铝合金单层百叶 + 滤网 + 安装框;
//  ⑦ 风淋室 × 1 —— 不锈钢外壳 + 双门 + 喷嘴 × 12 + 进出指示灯 +
//     检修面板;
//  ⑧ 传递窗 × 2 —— 不锈钢 + 玻璃视窗 + 互锁指示 + UV 灯;
//  ⑨ 温湿度/压差计 × 4 —— 数显屏 + 状态指示(正常绿/预警黄)+ 安装支架;
//  ⑩ 净化工作台 × 1 —— 不锈钢台面 + 视窗 + HEPA 出风格栅 + UV 灯 +
//     荧光灯 + 脚架;
//  ⑪ 空调控制柜 × 1 —— 19" 机柜 + LCD 屏 + 4 状态指示灯 + 散热百叶 +
//     PLC 控制器面板;
//  ⑫ 标识牌 × 5 —— CanvasTexture → Sprite(青蓝 GB 50019 工业色)。
// 全部构件 userData.diagram 标记 → pick-identify 读作"车间空调与净化(示意)";
// 主循环 animate 调 hvacSystem.update(t) 推进温湿度计状态指示灯微呼吸
// (0.7+0.3*sin(t*1.2))代表 HVAC 系统 24h 恒温恒湿运行;防火阀为静态。
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeHVAC(cfg) {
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
  const filObj = (arr) => Array.isArray(arr)
    ? arr.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  const filStr = (s, d) => (typeof s === 'string' && s.length > 0 ? s : d);
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    ahuColor: col(o.ahuColor, 0x9fb2c4),
    ahuAccent: col(o.ahuAccent, 0x6b7a8a),
    ahuRoofColor: col(o.ahuRoofColor, 0xb8860b),
    cleanAhuColor: col(o.cleanAhuColor, 0x5a7d9e),
    cleanAhuAccent: col(o.cleanAhuAccent, 0x39c6e0),
    mauColor: col(o.mauColor, 0x6b7a88),
    ductColor: col(o.ductColor, 0xb8c4d0),
    ductAccent: col(o.ductAccent, 0x6b7a8a),
    ductInsulColor: col(o.ductInsulColor, 0xc0a878),
    fireDamperColor: col(o.fireDamperColor, 0xc23a2f),
    diffSupplyColor: col(o.diffSupplyColor, 0xe8eef3),
    diffReturnColor: col(o.diffReturnColor, 0x6b7a88),
    airShowerColor: col(o.airShowerColor, 0xb8c4d0),
    airShowerAccent: col(o.airShowerAccent, 0x39c6e0),
    passWindowColor: col(o.passWindowColor, 0xb8c4d0),
    passWindowAccent: col(o.passWindowAccent, 0x4ade80),
    meterColor: col(o.meterColor, 0x1a1f25),
    meterAccent: col(o.meterAccent, 0x4ade80),
    meterWarn: col(o.meterWarn, 0xf2c200),
    benchColor: col(o.benchColor, 0xe8eef3),
    benchAccent: col(o.benchAccent, 0x39c6e0),
    cabinetColor: col(o.cabinetColor, 0x2c3542),
    cabinetAccent: col(o.cabinetAccent, 0x39c6e0),
    labelColor: col(o.labelColor, 0x39c6e0),
    roofAHUs: Array.isArray(o.roofAHUs) ? o.roofAHUs.filter((d) => d && Number.isFinite(d.pos?.x)) : [],
    cleanAHU: o.cleanAHU && Number.isFinite(o.cleanAHU.pos?.x)
      ? {
          id: filStr(o.cleanAHU.id, 'clahu-01'),
          name: filStr(o.cleanAHU.name, '净化空调机组'),
          pos: { x: fin(o.cleanAHU.pos.x, 20), y: fin(o.cleanAHU.pos.y, 16), z: fin(o.cleanAHU.pos.z, 26) },
          size: o.cleanAHU.size && Number.isFinite(o.cleanAHU.size.w)
            ? { w: pos(o.cleanAHU.size.w, 2.4), d: pos(o.cleanAHU.size.d, 1.6), h: pos(o.cleanAHU.size.h, 2.0) }
            : { w: 2.4, d: 1.6, h: 2.0 },
          power: pos(o.cleanAHU.power, 11),
          airflow: pos(o.cleanAHU.airflow, 14000),
          class: filStr(o.cleanAHU.class, '万级'),
          posPa: pos(o.cleanAHU.posPa, 15),
        }
      : { id: 'clahu-01', name: '净化空调机组', pos: { x: 20, y: 16, z: 26 }, size: { w: 2.4, d: 1.6, h: 2.0 }, power: 11, airflow: 14000, class: '万级', posPa: 15 },
    mau: o.mau && Number.isFinite(o.mau.pos?.x)
      ? {
          id: filStr(o.mau.id, 'mau-01'),
          name: filStr(o.mau.name, '新风机组'),
          pos: { x: fin(o.mau.pos.x, -45), y: fin(o.mau.pos.y, 15.5), z: fin(o.mau.pos.z, 0) },
          size: o.mau.size && Number.isFinite(o.mau.size.w)
            ? { w: pos(o.mau.size.w, 1.8), d: pos(o.mau.size.d, 1.4), h: pos(o.mau.size.h, 1.6) }
            : { w: 1.8, d: 1.4, h: 1.6 },
          power: pos(o.mau.power, 5.5),
          airflow: pos(o.mau.airflow, 8000),
        }
      : { id: 'mau-01', name: '新风机组', pos: { x: -45, y: 15.5, z: 0 }, size: { w: 1.8, d: 1.4, h: 1.6 }, power: 5.5, airflow: 8000 },
    duct: o.duct && typeof o.duct === 'object'
      ? {
          mainY: pos(o.duct.mainY, 8.0),
          branchY: pos(o.duct.branchY, 7.5),
          mainW: pos(o.duct.mainW, 0.5),
          mainH: pos(o.duct.mainH, 0.3),
          branchW: pos(o.duct.branchW, 0.3),
          branchH: pos(o.duct.branchH, 0.2),
          thickness: pos(o.duct.thickness, 0.005),
          hangerEvery: pos(o.duct.hangerEvery, 6),
          insulationThick: pos(o.duct.insulationThick, 0.02),
          mains: Array.isArray(o.duct.mains) ? o.duct.mains.filter((m) => m && Number.isFinite(m.from?.x) && Number.isFinite(m.to?.x)) : [],
          branches: Array.isArray(o.duct.branches) ? o.duct.branches.filter((b) => b && Number.isFinite(b.drop?.x)) : [],
        }
      : {
          mainY: 8.0, branchY: 7.5, mainW: 0.5, mainH: 0.3, branchW: 0.3, branchH: 0.2,
          thickness: 0.005, hangerEvery: 6, insulationThick: 0.02, mains: [], branches: [],
        },
    supplyDiffs: filObj(o.supplyDiffs),
    returnGrilles: filObj(o.returnGrilles),
    airShower: o.airShower && Number.isFinite(o.airShower.pos?.x)
      ? {
          id: filStr(o.airShower.id, 'as-01'),
          name: filStr(o.airShower.name, '风淋室'),
          pos: { x: fin(o.airShower.pos.x, 11), y: fin(o.airShower.pos.y, 0), z: fin(o.airShower.pos.z, 30) },
          w: pos(o.airShower.w, 1.6), d: pos(o.airShower.d, 0.8), h: pos(o.airShower.h, 2.1),
        }
      : { id: 'as-01', name: '风淋室', pos: { x: 11, y: 0, z: 30 }, w: 1.6, d: 0.8, h: 2.1 },
    passWindows: filObj(o.passWindows),
    meters: filObj(o.meters),
    cleanBench: o.cleanBench && Number.isFinite(o.cleanBench.pos?.x)
      ? {
          id: filStr(o.cleanBench.id, 'cb-01'),
          name: filStr(o.cleanBench.name, '净化工作台'),
          pos: { x: fin(o.cleanBench.pos.x, 17), y: fin(o.cleanBench.pos.y, 0), z: fin(o.cleanBench.pos.z, 25) },
          w: pos(o.cleanBench.w, 1.2), d: pos(o.cleanBench.d, 0.9), h: pos(o.cleanBench.h, 1.5),
        }
      : { id: 'cb-01', name: '净化工作台', pos: { x: 17, y: 0, z: 25 }, w: 1.2, d: 0.9, h: 1.5 },
    controlCabinet: o.controlCabinet && Number.isFinite(o.controlCabinet.pos?.x)
      ? {
          id: filStr(o.controlCabinet.id, 'hvac-cc-01'),
          name: filStr(o.controlCabinet.name, '空调控制柜'),
          pos: { x: fin(o.controlCabinet.pos.x, -56.5), y: fin(o.controlCabinet.pos.y, 0), z: fin(o.controlCabinet.pos.z, -3) },
          w: pos(o.controlCabinet.w, 0.6), d: pos(o.controlCabinet.d, 0.5), h: pos(o.controlCabinet.h, 1.8),
        }
      : { id: 'hvac-cc-01', name: '空调控制柜', pos: { x: -56.5, y: 0, z: -3 }, w: 0.6, d: 0.5, h: 1.8 },
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '车间空调与净化(示意)';
const SUB = '屋顶空调机组 + 净化空调机组 + 新风机组 + 风管 + 送/回风口 + 风淋室 + 传递窗 + 温湿度计 + 净化工作台 + 控制柜';

// 通用构件标记
function mark(obj) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = TITLE;
  obj.userData.diagramSub = SUB;
  return obj;
}

// 标识牌(CanvasTexture → Sprite,始终朝向相机;DOM 缺失返回 null 兜底)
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
  ctx.font = 'bold 24px "Microsoft YaHei","PingFang SC",sans-serif';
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

// 单段矩形风管(参数:group, a, b, 宽 w, 高 h, 厚 t, 材质,可选项:保温外护)
// 返回:主管身 mesh + (可选)保温外护 mesh
function addDuctSegment(group, a, b, w, h, t, mat, insulMat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return [];
  // 主管身(沿 dir 方向)
  const geo = new THREE.BoxGeometry(len, h, w);
  const mesh = new THREE.Mesh(geo, mat);
  // 位置 = 中点
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  // 朝向:对齐到 dir(默认沿 X 轴,旋转使 X 与 dir 一致)
  const dirN = dir.clone().normalize();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const q = new THREE.Quaternion();
  q.setFromUnitVectors(xAxis, dirN);
  mesh.quaternion.copy(q);
  mark(mesh);
  group.add(mesh);
  const out = [mesh];
  // 保温外护(可选)
  if (insulMat) {
    const insGeo = new THREE.BoxGeometry(len, h + t * 2 + 0.04, w + t * 2 + 0.04);
    const insMesh = new THREE.Mesh(insGeo, insulMat);
    insMesh.position.copy(mesh.position);
    insMesh.quaternion.copy(q);
    mark(insMesh);
    group.add(insMesh);
    out.push(insMesh);
  }
  return out;
}

// 区分普通 AHU 与净化 AHU(净化 AHU 通过 id 含 'cl' 标识)
function ahuBodyColor(ahu) {
  return (ahu.id && ahu.id.indexOf('cl') === 0) ? 0x5a7d9e : 0x9fb2c4;
}

// ---------- ① 屋顶空调机组 Rooftop AHU ----------
function addRoofAHU(group, ahu) {
  if (!ahu || !Number.isFinite(ahu.pos?.x)) return 0;
  const w = ahu.size.w, d = ahu.size.d, h = ahu.size.h;
  const x = ahu.pos.x, y = ahu.pos.y, z = ahu.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: ahuBodyColor(ahu), metalness: 0.5, roughness: 0.55 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b7a8a, metalness: 0.4, roughness: 0.6 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: 0.5, roughness: 0.6 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.8 });
  let n = 0;
  // 主体外壳
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y, z);
  mark(body); group.add(body); n++;
  // 检修门(4 面,前后面各 1,左右各 1)
  for (const side of [
    { w: w * 0.8, h: h * 0.7, dx: 0, dy: 0, dz: d / 2 + 0.001 },
    { w: w * 0.8, h: h * 0.7, dx: 0, dy: 0, dz: -d / 2 - 0.001 },
    { w: d * 0.8, h: h * 0.7, dx: w / 2 + 0.001, dy: 0, dz: 0 },
    { w: d * 0.8, h: h * 0.7, dx: -w / 2 - 0.001, dy: 0, dz: 0 },
  ]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(side.w, side.h, 0.012), doorMat);
    door.position.set(x + side.dx, y + side.dy, z + side.dz);
    if (Math.abs(side.dz) > 0) door.rotation.y = 0;
    else door.rotation.y = Math.PI / 2;
    mark(door); group.add(door); n++;
  }
  // 防雨帽(顶部 4 边斜面)
  const capW = w + 0.3, capD = d + 0.3, capH = 0.18;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, capH, capD), capMat);
  cap.position.set(x, y + h / 2 + capH / 2, z);
  mark(cap); group.add(cap); n++;
  // 吊装环(4 角,顶部 capH 上方)
  for (const [dx, dz] of [[-w/2, -d/2], [w/2, -d/2], [-w/2, d/2], [w/2, d/2]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 12), doorMat);
    ring.position.set(x + dx, y + h / 2 + capH + 0.04, z + dz);
    ring.rotation.x = Math.PI / 2;
    mark(ring); group.add(ring); n++;
  }
  // 出风格栅(底面 4×4 网格)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const gx = x - w / 2 + (i + 0.5) * (w / 4);
      const gz = z - d / 2 + (j + 0.5) * (d / 4);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(w / 4.5, 0.01, d / 4.5), doorMat);
      slot.position.set(gx, y - h / 2 - 0.001, gz);
      mark(slot); group.add(slot); n++;
    }
  }
  // 状态指示灯(前 1 颗,运行绿)
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), ledMat);
  led.position.set(x + w * 0.4, y + h * 0.3, z + d / 2 + 0.02);
  mark(led); group.add(led); n++;
  return n;
}

// ---------- ② 净化空调机组 Cleanroom AHU ----------
function addCleanAHU(group, cfg) {
  const a = cfg.cleanAHU;
  const w = a.size.w, d = a.size.d, h = a.size.h;
  const x = a.pos.x, y = a.pos.y, z = a.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.cleanAhuColor, metalness: 0.5, roughness: 0.55 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a6b88, metalness: 0.4, roughness: 0.6 });
  const ledMat = new THREE.MeshStandardMaterial({ color: cfg.cleanAhuAccent, emissive: cfg.cleanAhuAccent, emissiveIntensity: 0.9 });
  const filterMat = new THREE.MeshStandardMaterial({ color: 0xfff2df, metalness: 0.1, roughness: 0.85 });
  let n = 0;
  // 主体
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y, z);
  mark(body); group.add(body); n++;
  // 三级过滤段标识(沿 X 4 段:初效 + 中效 + 高效 + 风机)
  for (let i = 0; i < 4; i++) {
    const segW = w / 4;
    const segX = x - w / 2 + segW * (i + 0.5);
    const segDoor = new THREE.Mesh(new THREE.BoxGeometry(segW * 0.95, h * 0.85, 0.012), doorMat);
    segDoor.position.set(segX, y, z + d / 2 + 0.001);
    mark(segDoor); group.add(segDoor); n++;
    // 段标识(小色条)
    const segColors = [0xc8a03c, 0x4a7ec2, 0x4ade80, 0x6b7a88];
    const segBar = new THREE.Mesh(
      new THREE.BoxGeometry(segW * 0.85, 0.03, 0.005),
      new THREE.MeshStandardMaterial({ color: segColors[i], metalness: 0.5, roughness: 0.5 }),
    );
    segBar.position.set(segX, y + h * 0.35, z + d / 2 + 0.012);
    mark(segBar); group.add(segBar); n++;
  }
  // 防雨帽
  const capW = w + 0.3, capD = d + 0.3, capH = 0.18;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, capH, capD), new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: 0.5, roughness: 0.6 }));
  cap.position.set(x, y + h / 2 + capH / 2, z);
  mark(cap); group.add(cap); n++;
  // 压差表(高效过滤段,前壁)
  const dpGauge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: 0xe8eef3, metalness: 0.5, roughness: 0.4 }),
  );
  dpGauge.position.set(x + w / 4, y + h * 0.3, z + d / 2 + 0.02);
  dpGauge.rotation.x = Math.PI / 2;
  mark(dpGauge); group.add(dpGauge); n++;
  // 加湿段进出水接口(后壁下方 2 个)
  for (const [dx, color] of [[-0.2, 0x39c6e0], [0.2, 0xc23a2f]]) {
    const port = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8),
      new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4 }),
    );
    port.position.set(x + dx, y - h * 0.2, z - d / 2 - 0.02);
    port.rotation.x = Math.PI / 2;
    mark(port); group.add(port); n++;
  }
  // 状态指示灯(前 1 颗,洁净标志青蓝)
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), ledMat);
  led.position.set(x - w * 0.4, y + h * 0.3, z + d / 2 + 0.02);
  led.userData.cleanLED = true;
  mark(led); group.add(led); n++;
  return n;
}

// ---------- ③ 屋顶新风机组 MAU ----------
function addMAU(group, cfg) {
  const a = cfg.mau;
  const w = a.size.w, d = a.size.d, h = a.size.h;
  const x = a.pos.x, y = a.pos.y, z = a.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.mauColor, metalness: 0.5, roughness: 0.55 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a5360, metalness: 0.4, roughness: 0.6 });
  let n = 0;
  // 主体
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y, z);
  mark(body); group.add(body); n++;
  // 进风百叶(前壁,8 条斜片)
  for (let i = 0; i < 8; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.02, 0.06), doorMat);
    slat.position.set(x, y - h * 0.3 + i * (h * 0.6 / 7), z + d / 2 + 0.04);
    slat.rotation.x = -0.35;
    mark(slat); group.add(slat); n++;
  }
  // 检修门(后壁 + 侧壁各 1)
  const backDoor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.7, 0.012), doorMat);
  backDoor.position.set(x, y, z - d / 2 - 0.001);
  mark(backDoor); group.add(backDoor); n++;
  // 防雨帽
  const capW = w + 0.25, capD = d + 0.25, capH = 0.15;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, capH, capD), new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: 0.5, roughness: 0.6 }));
  cap.position.set(x, y + h / 2 + capH / 2, z);
  mark(cap); group.add(cap); n++;
  return n;
}

// ---------- ④ 送/回风管 Ductwork ----------
function addDuctwork(group, cfg) {
  const duct = cfg.duct;
  const mat = new THREE.MeshStandardMaterial({ color: cfg.ductColor, metalness: 0.55, roughness: 0.5 });
  const insulMat = new THREE.MeshStandardMaterial({ color: cfg.ductInsulColor, metalness: 0.2, roughness: 0.7 });
  const hangerMat = new THREE.MeshStandardMaterial({ color: cfg.ductAccent, metalness: 0.55, roughness: 0.5 });
  const damperMat = new THREE.MeshStandardMaterial({ color: cfg.fireDamperColor, metalness: 0.5, roughness: 0.5 });
  let n = 0;
  // 主管(沿 X 主干)
  for (const m of duct.mains) {
    const a = new THREE.Vector3(m.from.x, duct.mainY, m.from.z);
    const b = new THREE.Vector3(m.to.x, duct.mainY, m.to.z);
    const segs = addDuctSegment(group, a, b, duct.mainW, duct.mainH, duct.thickness, mat, insulMat);
    n += segs.length;
    // 防火阀(70℃,GB 50016)每隔 18m 1 个
    const len = Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z);
    if (len > 18) {
      const dpX = (m.from.x + m.to.x) / 2;
      const dpZ = (m.from.z + m.to.z) / 2;
      const dp = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, duct.mainH + 0.04, duct.mainW + 0.04),
        damperMat,
      );
      dp.position.set(dpX, duct.mainY, dpZ);
      mark(dp); group.add(dp); n++;
    }
    // 吊架组(每 hangerEvery m 1 个)
    for (let x = m.from.x; x <= m.to.x; x += duct.hangerEvery) {
      // 吊杆(沿 Y,从 y=12 到 y=duct.mainY)
      const hanger = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 12 - duct.mainY, 6),
        hangerMat,
      );
      hanger.position.set(x, (12 + duct.mainY) / 2, m.from.z);
      mark(hanger); group.add(hanger); n++;
      // 横担(L 形)
      const crossBar = new THREE.Mesh(
        new THREE.BoxGeometry(duct.mainW + 0.3, 0.012, 0.02),
        hangerMat,
      );
      crossBar.position.set(x, duct.mainY - duct.mainH / 2 - 0.01, m.from.z);
      mark(crossBar); group.add(crossBar); n++;
    }
  }
  // 支管(主干→各风口落点)
  for (const b of duct.branches) {
    const m = duct.mains[b.main];
    if (!m) continue;
    // 起点(主干对应点,Z 坐标为落点 Z,X 为主干对应 X 范围的对应点)
    const aX = Math.max(m.from.x, Math.min(m.to.x, b.drop.x));
    const aZ = m.from.z;
    const a = new THREE.Vector3(aX, duct.mainY, aZ);
    // 第一段(沿 Z 下降到落点 X 位置)
    const b1 = new THREE.Vector3(aX, duct.mainY, b.drop.z);
    addDuctSegment(group, a, b1, duct.branchW, duct.branchH, duct.thickness, mat, insulMat);
    n += 2;
    // 第二段(沿 X 转向落点)
    const b2 = new THREE.Vector3(b.drop.x, duct.mainY, b.drop.z);
    addDuctSegment(group, b1, b2, duct.branchW, duct.branchH, duct.thickness, mat, insulMat);
    n += 2;
    // 第三段(沿 Y 下落到顶板 4.5m)
    const b3 = new THREE.Vector3(b.drop.x, 4.5, b.drop.z);
    addDuctSegment(group, b2, b3, duct.branchW, duct.branchH, duct.thickness, mat, insulMat);
    n += 2;
    // 防火阀(支管末端,1 个)
    const dp = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, duct.branchH + 0.03, duct.branchW + 0.03),
      damperMat,
    );
    dp.position.set(b.drop.x, 4.5, b.drop.z);
    mark(dp); group.add(dp); n++;
  }
  return n;
}

// ---------- ⑤ 送风口 Supply Diffuser ----------
function addSupplyDiffusers(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.diffSupplyColor, metalness: 0.5, roughness: 0.5 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.4, roughness: 0.5 });
  let n = 0;
  for (const d of cfg.supplyDiffs) {
    const r = (d.size || 0.3) / 2;
    // 圆形散流器外壳(扁平圆柱)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 16), mat);
    body.position.set(d.pos.x, d.pos.y, d.pos.z);
    mark(body); group.add(body); n++;
    // 中心圆盘(扩散层)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 0.7, 16), grilleMat);
    disc.position.set(d.pos.x, d.pos.y - 0.022, d.pos.z);
    disc.rotation.x = Math.PI / 2;
    mark(disc); group.add(disc); n++;
    // 叶片(4 圈)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.3 + i * (r * 0.13), r * 0.4 + i * (r * 0.13), 16),
        grilleMat,
      );
      ring.position.set(d.pos.x, d.pos.y - 0.025 - i * 0.001, d.pos.z);
      ring.rotation.x = Math.PI / 2;
      mark(ring); group.add(ring); n++;
    }
  }
  return n;
}

// ---------- ⑥ 回风口 Return Grille ----------
function addReturnGrilles(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.diffReturnColor, metalness: 0.5, roughness: 0.5 });
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.5, roughness: 0.5 });
  let n = 0;
  for (const g of cfg.returnGrilles) {
    // 外框(0.4×0.3 长方体)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.025), mat);
    frame.position.set(g.pos.x, g.pos.y, g.pos.z);
    mark(frame); group.add(frame); n++;
    // 百叶片(8 条横向)
    for (let i = 0; i < 8; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.018), slatMat);
      slat.position.set(g.pos.x, g.pos.y - 0.12 + i * 0.035, g.pos.z + 0.012);
      slat.rotation.x = 0.35;  // 倾斜 20° 便于回风
      mark(slat); group.add(slat); n++;
    }
  }
  return n;
}

// ---------- ⑦ 风淋室 Air Shower ----------
function addAirShower(group, cfg) {
  const a = cfg.airShower;
  const w = a.w, d = a.d, h = a.h;
  const x = a.pos.x, y = a.pos.y, z = a.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.airShowerColor, metalness: 0.55, roughness: 0.45 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.55, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x87a7bd, metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.4 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.6, roughness: 0.4 });
  const ledMat = new THREE.MeshStandardMaterial({ color: cfg.airShowerAccent, emissive: cfg.airShowerAccent, emissiveIntensity: 0.9 });
  let n = 0;
  // 主体(不锈钢外壳)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y + h / 2, z);
  mark(body); group.add(body); n++;
  // 前后门(双门,2 扇 0.7w×2.0h)
  for (const dz of [d / 2 + 0.001, -d / 2 - 0.001]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.9, 0.015), doorMat);
    door.position.set(x, y + h / 2, z + dz);
    mark(door); group.add(door); n++;
    // 玻璃视窗
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, h * 0.35, 0.02), glassMat);
    win.position.set(x, y + h * 0.6, z + dz);
    mark(win); group.add(win); n++;
  }
  // 喷嘴(12 个:左右壁各 3+前后壁各 3)
  // 左壁 3
  for (let i = 0; i < 3; i++) {
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), nozzleMat);
    nz.position.set(x - w / 2 - 0.01, y + 0.6 + i * 0.4, z);
    nz.rotation.z = Math.PI / 2;
    mark(nz); group.add(nz); n++;
  }
  // 右壁 3
  for (let i = 0; i < 3; i++) {
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), nozzleMat);
    nz.position.set(x + w / 2 + 0.01, y + 0.6 + i * 0.4, z);
    nz.rotation.z = Math.PI / 2;
    mark(nz); group.add(nz); n++;
  }
  // 顶板 6(2 排 3 列)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), nozzleMat);
      const nx = x - w * 0.3 + i * w * 0.3;
      const nzPos = z - d * 0.25 + j * d * 0.5;
      nz.position.set(nx, y + h - 0.01, nzPos);
      mark(nz); group.add(nz); n++;
    }
  }
  // 进出指示灯(前门外侧)
  const ledIn = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), ledMat);
  ledIn.position.set(x - w * 0.3, y + h * 0.9, z + d / 2 + 0.05);
  mark(ledIn); group.add(ledIn); n++;
  const ledOut = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.9 }));
  ledOut.position.set(x + w * 0.3, y + h * 0.9, z + d / 2 + 0.05);
  mark(ledOut); group.add(ledOut); n++;
  return n;
}

// ---------- ⑧ 传递窗 Pass-through Window ----------
function addPassWindows(group, cfg) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.passWindowColor, metalness: 0.55, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x87a7bd, metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({ color: cfg.passWindowAccent, emissive: cfg.passWindowAccent, emissiveIntensity: 0.9 });
  let n = 0;
  for (const p of cfg.passWindows) {
    const w = p.w || 0.6, h = p.h || 0.6, d = p.d || 0.5;
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    // 外壳
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    body.position.set(x, y, z);
    mark(body); group.add(body); n++;
    // 玻璃视窗(双面)
    for (const dx of [w / 2 + 0.001, -w / 2 - 0.001]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.005, h * 0.7, d * 0.6), glassMat);
      win.position.set(x + dx, y, z);
      mark(win); group.add(win); n++;
    }
    // 互锁指示灯(顶)
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), ledMat);
    led.position.set(x, y + h / 2 + 0.02, z);
    led.userData.passLED = true;
    mark(led); group.add(led); n++;
  }
  return n;
}

// ---------- ⑨ 温湿度/压差计 Meter ----------
function addMeters(group, cfg) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.meterColor, metalness: 0.4, roughness: 0.5 });
  const screenMat = new THREE.MeshStandardMaterial({ color: cfg.meterAccent, emissive: cfg.meterAccent, emissiveIntensity: 0.7 });
  const ledMat = new THREE.MeshStandardMaterial({ color: cfg.meterAccent, emissive: cfg.meterAccent, emissiveIntensity: 0.8 });
  let n = 0;
  for (const m of cfg.meters) {
    const x = m.pos.x, y = m.pos.y, z = m.pos.z;
    // 主体外壳(0.2×0.14×0.05)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.05), bodyMat);
    body.position.set(x, y, z);
    mark(body); group.add(body); n++;
    // 显示屏(0.16×0.08)
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.001), screenMat);
    screen.position.set(x, y + 0.01, z + 0.026);
    mark(screen); group.add(screen); n++;
    // 状态指示灯(3 颗:正常绿/预警黄/超限红)
    const colors = [cfg.meterAccent, cfg.meterWarn, 0xc23a2f];
    for (let i = 0; i < 3; i++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.008, 6, 4),
        new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: i === 0 ? 0.9 : 0.3 }),
      );
      led.position.set(x - 0.07 + i * 0.07, y - 0.04, z + 0.026);
      if (i === 0) led.userData.meterLED = true;
      mark(led); group.add(led); n++;
    }
  }
  return n;
}

// ---------- ⑩ 净化工作台 Clean Bench ----------
function addCleanBench(group, cfg) {
  const a = cfg.cleanBench;
  const w = a.w, d = a.d, h = a.h;
  const x = a.pos.x, y = a.pos.y, z = a.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.benchColor, metalness: 0.5, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x87a7bd, metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.45 });
  const filterMat = new THREE.MeshStandardMaterial({ color: 0xe8eef3, metalness: 0.1, roughness: 0.85 });
  const ledMat = new THREE.MeshStandardMaterial({ color: cfg.benchAccent, emissive: cfg.benchAccent, emissiveIntensity: 0.8 });
  const uvMat = new THREE.MeshStandardMaterial({ color: 0x9c5fc0, emissive: 0x6b3a8e, emissiveIntensity: 0.5 });
  let n = 0;
  // 主体外壳
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y + h / 2, z);
  mark(body); group.add(body); n++;
  // 工作台面(y = h - 0.05)
  const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.05, d * 0.9), bodyMat);
  top.position.set(x, y + 0.7, z);
  mark(top); group.add(top); n++;
  // 视窗玻璃(前 0.85w×0.55h)
  const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h * 0.55, 0.01), glassMat);
  win.position.set(x, y + h * 0.65, z + d / 2 + 0.001);
  mark(win); group.add(win); n++;
  // HEPA 出风格栅(顶板内侧,等距 5 段)
  for (let i = 0; i < 5; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(w / 5 * 0.9, 0.005, d * 0.85), filterMat);
    slot.position.set(x - w / 2 + (i + 0.5) * w / 5, y + h - 0.005, z);
    mark(slot); group.add(slot); n++;
  }
  // 紫外灯(顶板下方,2 根)
  for (let i = 0; i < 2; i++) {
    const uv = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, w * 0.85, 8),
      uvMat,
    );
    uv.position.set(x, y + h - 0.05, z - d * 0.2 + i * d * 0.4);
    uv.rotation.z = Math.PI / 2;
    mark(uv); group.add(uv); n++;
  }
  // 荧光灯(顶板下方,1 根)
  const fluo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, w * 0.85, 8),
    ledMat,
  );
  fluo.position.set(x, y + h - 0.08, z);
  fluo.rotation.z = Math.PI / 2;
  mark(fluo); group.add(fluo); n++;
  // 脚架(4)
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.05, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.5, roughness: 0.5 }),
    );
    leg.position.set(x + dx * w * 0.45, y + 0.025, z + dz * d * 0.4);
    mark(leg); group.add(leg); n++;
  }
  return n;
}

// ---------- ⑪ 空调控制柜 HVAC Control Cabinet ----------
function addControlCabinet(group, cfg) {
  const a = cfg.controlCabinet;
  const w = a.w, d = a.d, h = a.h;
  const x = a.pos.x, y = a.pos.y, z = a.pos.z;
  const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.cabinetColor, metalness: 0.55, roughness: 0.5 });
  const screenMat = new THREE.MeshStandardMaterial({ color: cfg.cabinetAccent, emissive: cfg.cabinetAccent, emissiveIntensity: 0.7 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.8 });
  let n = 0;
  // 主体
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.set(x, y + h / 2, z);
  mark(body); group.add(body); n++;
  // 门
  const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.95, 0.012), bodyMat);
  door.position.set(x, y + h / 2, z + d / 2 + 0.001);
  mark(door); group.add(door); n++;
  // LCD 屏(17")
  const lcd = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.18, 0.005), screenMat);
  lcd.position.set(x, y + h * 0.7, z + d / 2 + 0.012);
  mark(lcd); group.add(lcd); n++;
  // 4 状态指示灯(运行绿/通讯青/故障黄/报警红)
  const ledColors = [0x4ade80, 0x39c6e0, 0xf2c200, 0xc23a2f];
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 6, 4),
      new THREE.MeshStandardMaterial({ color: ledColors[i], emissive: ledColors[i], emissiveIntensity: i === 0 ? 0.9 : 0.3 }),
    );
    led.position.set(x - w * 0.3 + i * w * 0.2, y + h * 0.5, z + d / 2 + 0.012);
    if (i === 0) led.userData.cabinetLED = true;
    mark(led); group.add(led); n++;
  }
  // 散热百叶(底部 4 排)
  for (let i = 0; i < 4; i++) {
    const lou = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.008, 0.005), new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.5, roughness: 0.5 }));
    lou.position.set(x, y + 0.05 + i * 0.025, z + d / 2 + 0.012);
    mark(lou); group.add(lou); n++;
  }
  // PLC 控制器面板(中部,小矩形)
  const plc = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, h * 0.18, 0.005), new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.5 }));
  plc.position.set(x, y + h * 0.3, z + d / 2 + 0.012);
  mark(plc); group.add(plc); n++;
  return n;
}

// ---------- 主入口:createHVAC ----------
export function createHVAC(scene, rawCfg) {
  const cfg = normalizeHVAC(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: { enabled: false, roofAHUs: 0, cleanAHU: 0, mau: 0, ductSegments: 0, supplyDiffs: 0, returnGrilles: 0, airShower: 0, passWindows: 0, meters: 0, cleanBench: 0, controlCabinet: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '车间空调与净化系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, update() {}, stats: { enabled: true, parts: 0 } };
  }
  // 收集需要动画的指示灯
  const animMeterLeds = [];
  const animCabinetLeds = [];
  let partCount = 0;
  // ① 屋顶空调机组
  for (const ahu of cfg.roofAHUs) {
    partCount += addRoofAHU(group, ahu);
  }
  // ② 净化空调机组
  partCount += addCleanAHU(group, cfg);
  // ③ 新风机组
  partCount += addMAU(group, cfg);
  // ④ 送/回风管
  partCount += addDuctwork(group, cfg);
  // ⑤ 送风口
  partCount += addSupplyDiffusers(group, cfg);
  // ⑥ 回风口
  partCount += addReturnGrilles(group, cfg);
  // ⑦ 风淋室
  partCount += addAirShower(group, cfg);
  // ⑧ 传递窗
  partCount += addPassWindows(group, cfg);
  // ⑨ 温湿度/压差计
  partCount += addMeters(group, cfg);
  // 收集温湿度计 LED
  group.traverse((o) => {
    if (o.userData && o.userData.meterLED) animMeterLeds.push(o);
    if (o.userData && o.userData.cabinetLED) animCabinetLeds.push(o);
  });
  // ⑩ 净化工作台
  partCount += addCleanBench(group, cfg);
  // ⑪ 空调控制柜
  partCount += addControlCabinet(group, cfg);
  // ⑫ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '车间空调与净化(示意)', pos: { x: cfg.factoryRect.xMax + 1.5, y: 2.2, z: -3 } },
      { text: 'HVAC·净化空调机组(合片室万级洁净)', pos: { x: 20, y: 18.5, z: 26 } },
      { text: 'HVAC·风淋室(合片室入口)', pos: { x: 11, y: 2.4, z: 31.5 } },
      { text: 'HVAC·空调控制柜', pos: { x: -55, y: 2.0, z: -3 } },
      { text: 'HVAC·风管主管 y=8.0m', pos: { x: 0, y: 8.6, z: 26 } },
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
      // 温湿度计状态指示灯微呼吸(0.7+0.3*sin(t*1.2))代表 HVAC 24h 恒温恒湿运行
      const k = 0.7 + 0.3 * Math.sin(t * 1.2);
      for (const led of animMeterLeds) {
        if (led.material) led.material.emissiveIntensity = k;
      }
      // 空调控制柜运行指示灯(同节奏)
      for (const led of animCabinetLeds) {
        if (led.material) led.material.emissiveIntensity = k;
      }
    },
    stats: {
      enabled: true,
      roofAHUs: cfg.roofAHUs.length,
      cleanAHU: 1,
      mau: 1,
      ductSegments: cfg.duct.mains.length + cfg.duct.branches.length * 3,
      supplyDiffs: cfg.supplyDiffs.length,
      returnGrilles: cfg.returnGrilles.length,
      airShower: 1,
      passWindows: cfg.passWindows.length,
      meters: cfg.meters.length,
      cleanBench: 1,
      controlCabinet: 1,
      labels: labelCount,
      parts: partCount,
    },
  };
}
