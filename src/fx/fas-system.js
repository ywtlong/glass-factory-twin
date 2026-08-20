// 火灾自动报警系统(FAS, Fire Alarm System)可视化层(T-190 质量巡检 · 公辅/能源/介质/servicing 新维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 50116-2013《火灾自动报警系统设计规范》+ GB 16806-2006《消防联动
//   控制系统》+ GB 4717-2005《火灾报警控制器》+ GB 17429-2011《火灾显示盘》:
//     ① 火灾报警控制器(集中报警系统/控制中心报警系统,GB 50116 §3.2.1)—— 落地
//        消防控制室(GB 50116 §3.4.1 单独设置,GB 50016 §8.1.7 耐火极限 2h)与
//        联动控制器(GB 16806),强制设置独立供电(主电+蓄电池备用 ≥3h);
//     ② 火灾探测器:光电感烟 + 感温(差定温) + 火焰 + 气体(GB 50116 §5 探测器
//        选型);真实玻璃厂按"高度≤8m 产线区/高度 6~20m 钢化炉区/电缆夹层/原料
//        仓"分布;联动 24h 不间断监测;
//     ③ 手动火灾报警按钮(GB 50116 §6.3,带电话插孔,贴墙 1.5m)—— 各防火分区
//        至少 1 个,出入口/通道显著位置,触发信号直送火灾报警控制器;
//     ④ 火灾声光警报器(GB 50116 §6.5,贴墙/壁挂 2.0m)—— 接受控制器联动强启,
//        警报声压级 ≥60dB(主通道)/ ≥85dB(噪杂设备区);闪光频率 1~2Hz;
//     ⑤ 消火栓按钮(GB 16806 §5.4 + GB 50016 §8.2 联动控制)—— 贴消火栓箱
//        1.1m,触发后直接启动消防泵(T-180 消防泵房)并向控制器反馈;
//     ⑥ 火灾显示盘(GB 17429-2011,GB 50116 §6.4 重复显示)—— 贴墙 1.5m 各
//        防火分区主要出入口,显示报警部位/时间;
//     ⑦ 消防电话(GB 50116 §6.6,总线制 + 多线制)—— 主机落地消防控制室,分机
//        布于各控制室/水泵房/风机房,火警优先通话;
//     ⑧ 消防总线(GB 50116 §3.1.4 总线制报警)—— 二总线环形架构,4 段环形主干
//        + 源点立管 + 30+ 落点支管,信号总线 y=3.0 严格分层(动力 5.0 > 应急 4.0
//        > 消防总线 3.0 > 紧急广播 2.0 > KNX 1.8 > 光纤 1.5),GB 50116 §11 布线
//        防火要求(穿金属管/防火桥架);
//     ⑨ 联动控制(GB 16806 §5 联动对象)—— 火灾报警触发:强切紧急广播
//        (T-187 公共广播强切全呼)+ 联动消火栓泵/喷淋泵(T-180 消防泵房)+ 联动
//        切断非消防电源(T-176 动力配电)+ 联动应急照明强制点亮(T-186 应急
//        供电)+ 联动门禁释放(T-184 门禁 失电常开释放)+ 联动 CCTV 切换至报警
//        区域(T-182 视频监控) + 联动防雷/应急/智能照明等 9 大子系统 7 联防
//        闭环;"应急广播联动" GB 50116-2013 §6.6 强制要求.
// 服务场景:① 24h 不间断监测车间火情;② 火灾报警联动 9 大子系统(FAS→PA/CCTV/
//   门禁/消防泵/应急照明/智能照明/防雷/空调);③ 消防演练与紧急疏散;④ 消防控制
//   室 集中监控/记录/打印;⑤ GB 50016 强制设置.
// 此前 T-180~T-189 已落地十四大厂级介质/系统,独缺"火灾自动报警系统"这一
// 安全/消防/智能化联动核心;本轮落地后形成"水·电·气·真空·消防·环境·CCTV·
// 防雷·门禁·通信·应急·广播·空调·照明·FAS"**十五大厂级介质/系统可视化层闭环**,
// 与 T-180 消防(消防泵强启)+ T-187 公共广播(强切紧急广播)+ T-182 CCTV(应急
// 指挥)+ T-184 门禁(失电常开)+ T-186 应急照明(EPS 强制点亮) + T-176 动力
// 配电(非消防电源切断)+ T-188 空调(防排烟联动)+ T-189 智能照明(应急强切)
// 形成"火灾应急联动"完整闭环(消防·FAS·PA·CCTV·门禁·应急·照明·动力·空调
// 九联防).
// ----------------------------------------------------------------------------
// 落位方案(公辅西侧"末端前"成员,贴西墙,与 T-174~T-189 各大公辅系统相邻统一管理):
//   公辅西侧由北向南:真空 16 → PA 15 → CCTV 12 → 空压 10 → 照明 5 → FAS 3 → 网络 0 → 水 -20 → 应急 -25
//   消防控制室落位 x=-56.5,z=3(夹在照明 z=5 与网络 z=0 之间,公辅西侧"末端前"成员);
//   消防总线 y=3.0 架空,严格分层:新风管 8.0 > 动力母线 5.0 > 应急母线 4.0 >
//   消防总线 3.0 > 紧急广播 2.0 > KNX 照明 1.8 > 主干光纤 1.5(自上而下,分层互不干扰).
// ----------------------------------------------------------------------------
// 设计:
//  ① 消防控制室(贴西墙 z=3,公辅西侧"末端前"成员)—— 4 面半透墙体 + 防静电
//     地板 + 双开门 + 19" 标准机柜×2(主/备火灾报警控制器)+ 联动控制器 +
//     消防电话主机 + LCD 触摸显示屏 + 状态指示灯,~50 mesh;
//  ② 消防总线母线(架空 GB 50116 红色)—— 4 段环形主干 + 吊架组(14m 间距)
//     + 源点立管接自消防控制室 + 12 落点支管(各防火分区 + 跨 5 大车间 + 控制
//     室 + 仓储 + 公辅),~50 mesh;
//  ③ 30 感烟探测器(光电式)—— 吸顶 ¢0.10m 球冠 + 状态指示灯(正常绿/报警红),
//     5 大车间均匀分布(切割/磨边/钢化/中空/夹胶 + 仓储/控制室),每点 ~3 mesh = 90;
//  ④ 6 感温探测器(定温式 + 差温式)—— 钢化炉区(高温区)/中空合片区(高温区)
//     /原料区(冷热交替)/成品区(常温)/电缆夹层,每点 ~3 mesh = 18;
//  ⑤ 10 手动火灾报警按钮(带电话插孔)—— 贴墙 1.5m 红色压克力 86×86mm +
//     触发按钮 + 状态指示灯 + 紧急电话插孔(GB 50116 §6.3 强制),每点 ~5 mesh = 50;
//  ⑥ 10 火灾声光警报器 —— 贴墙 2.0m 红色外壳 + 喇叭 + 红色频闪灯(1Hz),
//     每点 ~5 mesh = 50;
//  ⑦ 10 消火栓按钮(贴消火栓箱 1.1m)—— 联动 T-180 消防泵房,每点 ~3 mesh = 30;
//  ⑧ 4 火灾显示盘 —— 贴墙 1.5m LCD 屏 + 状态指示灯,每点 ~5 mesh = 20;
//  ⑨ 4 消防电话分机(各控制室)—— 贴墙 1.3m 红色电话 + 听筒 + 状态指示灯,
//     每点 ~3 mesh = 12;
//  ⑩ 标识牌 × 5("火灾自动报警(示意)"×2 + "消防控制室" + "消防总线" +
//     "应急广播联动").
//  共 ~370 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑪ 全部构件 userData.diagram 标记 → pick-identify 读作"火灾自动报警(示意)";
//  ⑫ 主循环 animate 调 fasSystem.update(t) 推进声光警报器红色频闪(0.7Hz
//      演示火警)+ 感烟探测器 正常绿 LED 微呼吸 + 联动控制器告警指示灯 1Hz 频闪
//      (代表联动激活).
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// =============================================================================
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeFAS(cfg) {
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
  const filArr = (arr) => Array.isArray(arr)
    ? arr.filter((d) => d && Number.isFinite(d.pos?.x) && Number.isFinite(d.pos?.y) && Number.isFinite(d.pos?.z))
    : [];
  return {
    enabled: o.enabled !== false,
    factoryRect: rect,
    busColor: col(o.busColor, 0xc23a2f),        // GB 50116 消防总线红色
    busAccent: col(o.busAccent, 0xff5b3a),
    roomColor: col(o.roomColor, 0x6b7a8a),      // 半透墙体深钢灰
    roomFloor: col(o.roomFloor, 0x39424b),      // 防静电地板
    rackColor: col(o.rackColor, 0x1a1f25),      // 19" 机柜深黑
    rackAccent: col(o.rackAccent, 0xc23a2f),    // 机柜状态红
    hostColor: col(o.hostColor, 0x2c3542),      // 火灾报警控制器深钢灰
    hostAccent: col(o.hostAccent, 0xc23a2f),    // 报警 LCD 红
    smokeColor: col(o.smokeColor, 0xe8eef3),    // 感烟探测器外壳浅白
    smokeAccent: col(o.smokeAccent, 0x4ade80),  // 正常绿
    heatColor: col(o.heatColor, 0xe8eef3),
    heatAccent: col(o.heatAccent, 0xf2c200),    // 感温黄
    manualColor: col(o.manualColor, 0xc23a2f),  // 手动按钮红
    manualAccent: col(o.manualAccent, 0xfff2df),
    sirenColor: col(o.sirenColor, 0xc23a2f),    // 声光警报器红
    sirenAccent: col(o.sirenAccent, 0xff5b3a),
    hydrantColor: col(o.hydrantColor, 0xc23a2f),
    hydrantAccent: col(o.hydrantAccent, 0xfff2df),
    displayColor: col(o.displayColor, 0x1a1f25), // 火灾显示盘深黑
    displayAccent: col(o.displayAccent, 0xc23a2f),
    phoneColor: col(o.phoneColor, 0xc23a2f),    // 消防电话红
    phoneAccent: col(o.phoneAccent, 0xfff2df),
    labelColor: col(o.labelColor, 0xc23a2f),
    controlRoom: o.controlRoom && Number.isFinite(o.controlRoom.pos?.x)
      ? {
          pos: { x: fin(o.controlRoom.pos.x, -56.5), y: fin(o.controlRoom.pos.y, 0), z: fin(o.controlRoom.pos.z, 3) },
          w: pos(o.controlRoom.w, 6),
          d: pos(o.controlRoom.d, 4),
          h: pos(o.controlRoom.h, 3.6),
          racks: pos(o.controlRoom.racks, 2),
          rackW: pos(o.controlRoom.rackW, 0.6),
          rackD: pos(o.controlRoom.rackD, 0.6),
          rackH: pos(o.controlRoom.rackH, 2.0),
        }
      : { pos: { x: -56.5, y: 0, z: 3 }, w: 6, d: 4, h: 3.6, racks: 2, rackW: 0.6, rackD: 0.6, rackH: 2.0 },
    bus: o.bus && typeof o.bus === 'object'
      ? {
          mainY: pos(o.bus.mainY, 3.0),
          branchY: pos(o.bus.branchY, 2.9),
          mainRadius: pos(o.bus.mainRadius, 0.025),
          dropRadius: pos(o.bus.dropRadius, 0.02),
          hangerEvery: pos(o.bus.hangerEvery, 14),
        }
      : { mainY: 3.0, branchY: 2.9, mainRadius: 0.025, dropRadius: 0.02, hangerEvery: 14 },
    smokeDetectors: filArr(o.smokeDetectors),
    heatDetectors: filArr(o.heatDetectors),
    manualCalls: filArr(o.manualCalls),
    soundLights: filArr(o.soundLights),
    hydrantButtons: filArr(o.hydrantButtons),
    displays: filArr(o.displays),
    phoneExtensions: filArr(o.phoneExtensions),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '火灾自动报警(示意)';
const SUB = '消防控制室 + 火灾报警控制器 + 联动控制器 + 消防电话主机 + 30 感烟探测器 + 6 感温探测器 + 10 手动报警 + 10 声光警报 + 10 消火栓按钮 + 4 火灾显示盘 + 4 消防电话分机 + 消防总线';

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
  const px = 320, py = 64;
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
  ctx.font = 'bold 26px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px / 2, py / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.48, 1);
  return sp;
}

// 单段线(走线 / 支架臂,圆柱通用)
function addStrut(group, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return null;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_Y, dir.clone().normalize());
  mark(mesh);
  group.add(mesh);
  return mesh;
}

// ---------- ① 消防控制室(贴西墙 z=3,公辅西侧"末端前"成员) ----------
function addControlRoom(group, cfg) {
  const r = cfg.controlRoom;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.roomFloor, metalness: 0.3, roughness: 0.55,
  });
  let n = 0;
  const wallT = 0.08;
  const halfW = r.w / 2, halfD = r.d / 2;
  // 后墙
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, wallT), wallMat);
  wallBack.position.set(r.pos.x, r.pos.y + r.h / 2, r.pos.z - halfD);
  mark(wallBack); group.add(wallBack); n++;
  // 前墙 —— 留出双开门洞
  const doorW = 1.4, doorH = 2.2;
  const frontSegW = (r.w - doorW) / 2;
  const wallFrontL = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontL.position.set(r.pos.x - (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontL); group.add(wallFrontL); n++;
  const wallFrontR = new THREE.Mesh(new THREE.BoxGeometry(frontSegW, r.h, wallT), wallMat);
  wallFrontR.position.set(r.pos.x + (doorW / 2 + frontSegW / 2), r.pos.y + r.h / 2, r.pos.z + halfD);
  mark(wallFrontR); group.add(wallFrontR); n++;
  // 门楣
  const lintelH = r.h - doorH;
  if (lintelH > 0.05) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, wallT), wallMat);
    lintel.position.set(r.pos.x, r.pos.y + doorH + lintelH / 2, r.pos.z + halfD);
    mark(lintel); group.add(lintel); n++;
  }
  // 左墙
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallLeft.position.set(r.pos.x - halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallLeft); group.add(wallLeft); n++;
  // 右墙
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, r.h, r.d), wallMat);
  wallRight.position.set(r.pos.x + halfW, r.pos.y + r.h / 2, r.pos.z);
  mark(wallRight); group.add(wallRight); n++;
  // 屋顶
  const roof = new THREE.Mesh(new THREE.BoxGeometry(r.w, wallT, r.d), wallMat);
  roof.position.set(r.pos.x, r.pos.y + r.h, r.pos.z);
  mark(roof); group.add(roof); n++;
  // 防静电地板
  const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.02, 0.05, r.d - 0.02), floorMat);
  floor.position.set(r.pos.x, r.pos.y + 0.025, r.pos.z);
  mark(floor); group.add(floor); n++;
  // 双开门
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xc23a2f, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.6,
  });
  const doorPanelW = (doorW - 0.05) / 2;
  for (const dx of [-doorPanelW / 2 - 0.025, doorPanelW / 2 + 0.025]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, doorH, 0.04), doorMat);
    door.position.set(r.pos.x + dx, r.pos.y + doorH / 2, r.pos.z + halfD + 0.02);
    mark(door); group.add(door); n++;
  }
  // 铭牌
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 }),
  );
  nameplate.position.set(r.pos.x - halfW - 0.05, r.pos.y + 2.6, r.pos.z);
  mark(nameplate); group.add(nameplate); n++;

  // 19" 标准机柜 × racks(主/备火灾报警控制器)
  const rackMat = new THREE.MeshStandardMaterial({ color: cfg.rackColor, metalness: 0.5, roughness: 0.5 });
  const rackAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.rackAccent, emissive: cfg.rackAccent, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.4,
  });
  const rackStartX = r.pos.x - ((r.racks - 1) * (r.rackW + 0.1)) / 2;
  for (let i = 0; i < r.racks; i++) {
    const rackX = rackStartX + i * (r.rackW + 0.1);
    const body = new THREE.Mesh(new THREE.BoxGeometry(r.rackW, r.rackH, r.rackD), rackMat);
    body.position.set(rackX, r.pos.y + r.rackH / 2 + 0.1, r.pos.z);
    mark(body); group.add(body); n++;
    // 状态指示灯(前面板顶部)
    for (let li = 0; li < 2; li++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 6, 4),
        rackAccentMat,
      );
      led.position.set(rackX - r.rackW / 3 + li * (r.rackW / 1.5), r.pos.y + r.rackH - 0.05, r.pos.z + r.rackD / 2 + 0.005);
      mark(led); group.add(led); n++;
    }
  }

  // 火灾报警控制器(挂壁)
  const host = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.4, 0.2),
    new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.4, roughness: 0.5 }),
  );
  host.position.set(r.pos.x, r.pos.y + 1.8, r.pos.z - halfD + 0.15);
  mark(host); group.add(host); n++;
  // LCD 屏(报警红自发光,常态暗,告警时点亮)
  const lcdMat = new THREE.MeshStandardMaterial({
    color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.2, metalness: 0.0, roughness: 0.4,
  });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), lcdMat);
  lcd.position.set(r.pos.x, r.pos.y + 1.8, r.pos.z - halfD + 0.26);
  lcd.userData.fasAlarmLcd = true; // 告警指示标记
  mark(lcd); group.add(lcd); n++;

  // 联动控制器(挂壁,主机右侧)
  const link = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.32, 0.18),
    new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.4, roughness: 0.5 }),
  );
  link.position.set(r.pos.x + 0.7, r.pos.y + 1.8, r.pos.z - halfD + 0.14);
  mark(link); group.add(link); n++;
  const linkLcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.2),
    new THREE.MeshStandardMaterial({
      color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.2, metalness: 0.0, roughness: 0.4,
    }),
  );
  linkLcd.position.set(r.pos.x + 0.7, r.pos.y + 1.8, r.pos.z - halfD + 0.24);
  linkLcd.userData.fasLinkLcd = true;
  mark(linkLcd); group.add(linkLcd); n++;

  // 消防电话主机(挂壁,主机左侧)
  const phoneHost = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.45, 0.15),
    new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.4, roughness: 0.5 }),
  );
  phoneHost.position.set(r.pos.x - 0.7, r.pos.y + 1.8, r.pos.z - halfD + 0.12);
  mark(phoneHost); group.add(phoneHost); n++;
  // 显示屏
  const phoneLcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.12),
    new THREE.MeshStandardMaterial({
      color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.3, metalness: 0.0, roughness: 0.4,
    }),
  );
  phoneLcd.position.set(r.pos.x - 0.7, r.pos.y + 1.95, r.pos.z - halfD + 0.20);
  mark(phoneLcd); group.add(phoneLcd); n++;
  // 听筒
  const handset = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.05, 0.04),
    new THREE.MeshStandardMaterial({ color: cfg.phoneColor, metalness: 0.4, roughness: 0.5 }),
  );
  handset.position.set(r.pos.x - 0.7, r.pos.y + 1.7, r.pos.z - halfD + 0.18);
  handset.rotation.x = -Math.PI / 6;
  mark(handset); group.add(handset); n++;
  return n;
}

// ---------- ② 消防总线母线(架空 GB 50116 红色 + 12 落点支管) ----------
function addFasBus(group, cfg) {
  const rect = cfg.factoryRect;
  const y = cfg.bus.mainY;
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.busColor, metalness: 0.05, roughness: 0.45,
  });
  const hangerMat = new THREE.MeshStandardMaterial({
    color: 0x6b7a88, metalness: 0.5, roughness: 0.5,
  });
  const corners = [
    { x: rect.xMin, z: rect.zMin },
    { x: rect.xMax, z: rect.zMin },
    { x: rect.xMax, z: rect.zMax },
    { x: rect.xMin, z: rect.zMax },
  ];
  let segCount = 0;
  // 4 段矩形环形主干
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const va = new THREE.Vector3(a.x, y, a.z);
    const vb = new THREE.Vector3(b.x, y, b.z);
    addStrut(group, va, vb, cfg.bus.mainRadius, mat);
    segCount++;
  }
  // 吊架组(每 hangerEvery 米一组,沿 X 边和 Z 边)
  const segLen = Math.max(1, cfg.bus.hangerEvery);
  for (let cx = rect.xMin; cx <= rect.xMax; cx += segLen) {
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.04), hangerMat);
    hook.position.set(cx, y + 0.04, rect.zMin);
    mark(hook); group.add(hook);
    const hook2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.04), hangerMat);
    hook2.position.set(cx, y + 0.04, rect.zMax);
    mark(hook2); group.add(hook2);
  }
  for (let cz = rect.zMin; cz <= rect.zMax; cz += segLen) {
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.05), hangerMat);
    hook.position.set(rect.xMin, y + 0.04, cz);
    mark(hook); group.add(hook);
    const hook2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.05), hangerMat);
    hook2.position.set(rect.xMax, y + 0.04, cz);
    mark(hook2); group.add(hook2);
  }
  // 源点立管(消防控制室顶)
  const sourcePos = cfg.controlRoom.pos;
  const sourceTop = new THREE.Vector3(sourcePos.x, y, sourcePos.z);
  const sourceFloor = new THREE.Vector3(sourcePos.x, cfg.controlRoom.h, sourcePos.z);
  addStrut(group, sourceFloor, sourceTop, cfg.bus.dropRadius, mat);
  segCount++;
  // 12 落点支管(各防火分区 + 控制室 + 公辅区)
  const dropPts = [
    { x: -28, z: -14, h: 6.0 },  // 切割区
    { x: -16, z:   4, h: 6.0 },  // 磨边区
    { x:  -4, z:  14, h: 6.0 },  // 钢化区
    { x:  20, z:  18, h: 6.0 },  // 中空区
    { x:  20, z:  26, h: 6.0 },  // 夹胶合片室
    { x: -45, z:  10, h: 1.4 },  // 中控室
    { x: -38, z:  10, h: 1.4 },  // 消防控制室近
    { x:  30, z:  33, h: 1.4 },  // 高压釜控制室
    { x: -10, z: -32, h: 6.0 },  // 立体仓库
    { x:  50, z:  35, h: 6.0 },  // 成品区
    { x:  50, z: -25, h: 6.0 },  // 原料区
    { x:   0, z:  10, h: 1.4 },  // 中央通道
  ];
  for (const dp of dropPts) {
    const ringPt = new THREE.Vector3(dp.x, y, dp.z);
    const dropH = new THREE.Vector3(dp.x, dp.h, dp.z);
    addStrut(group, ringPt, dropH, cfg.bus.dropRadius, mat);
    segCount++;
  }
  return segCount;
}

// ---------- ③ 30 感烟探测器(光电式,吸顶) ----------
function addSmokeDetectors(group, cfg, smokeLeds) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.smokeColor, metalness: 0.3, roughness: 0.45 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.smokeAccent, emissive: cfg.smokeAccent, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.smokeDetectors) {
    // 球冠壳(吸顶)
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.10, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      shellMat,
    );
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell); count++;
    // 底环
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.10, 0.012, 16),
      shellMat,
    );
    ring.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(ring); group.add(ring); count++;
    // 状态指示灯(中心)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      ledMat,
    );
    led.position.set(s.pos.x, s.pos.y - 0.10, s.pos.z);
    led.userData.fasSmokeLed = true; // 标记供 update 使用
    mark(led); group.add(led); count++;
    smokeLeds.push(led);
  }
  return count;
}

// ---------- ④ 6 感温探测器(定温式 + 差温式,吸顶) ----------
function addHeatDetectors(group, cfg) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.heatColor, metalness: 0.3, roughness: 0.45 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.heatAccent, emissive: cfg.heatAccent, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.heatDetectors) {
    // 圆盘壳
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.10, 0.025, 16),
      shellMat,
    );
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell); count++;
    // 顶部金属网
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.005, 12),
      new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.7, roughness: 0.3 }),
    );
    cap.position.set(s.pos.x, s.pos.y + 0.015, s.pos.z);
    mark(cap); group.add(cap); count++;
    // 状态指示灯(黄,高温告警)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      ledMat,
    );
    led.position.set(s.pos.x, s.pos.y - 0.018, s.pos.z);
    mark(led); group.add(led); count++;
  }
  return count;
}

// ---------- ⑤ 10 手动火灾报警按钮(贴墙 1.5m 红色压克力) ----------
function addManualCalls(group, cfg) {
  const plateMat = new THREE.MeshStandardMaterial({ color: cfg.manualColor, metalness: 0.2, roughness: 0.5 });
  const btnMat = new THREE.MeshStandardMaterial({ color: 0xfff2df, metalness: 0.2, roughness: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.manualAccent, emissive: cfg.manualAccent, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.manualCalls) {
    // 红色面板(86×86mm)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.012), plateMat);
    plate.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(plate); group.add(plate); count++;
    // 触发按钮(中央,直径 35mm)
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 16), btnMat);
    btn.position.set(s.pos.x, s.pos.y + 0.01, s.pos.z + 0.01);
    btn.rotation.x = Math.PI / 2;
    mark(btn); group.add(btn); count++;
    // 状态指示灯(右上角,常亮红)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 4),
      ledMat,
    );
    led.position.set(s.pos.x + 0.032, s.pos.y + 0.032, s.pos.z + 0.008);
    mark(led); group.add(led); count++;
    // 紧急电话插孔(下方,标识"TEL")
    const telJack = new THREE.Mesh(
      new THREE.CircleGeometry(0.008, 12),
      new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.6, roughness: 0.3 }),
    );
    telJack.position.set(s.pos.x, s.pos.y - 0.025, s.pos.z + 0.008);
    mark(telJack); group.add(telJack); count++;
    // "火警电话 119" 标识
    const ident = new THREE.Mesh(
      new THREE.PlaneGeometry(0.10, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xfff2df, metalness: 0.2, roughness: 0.5 }),
    );
    ident.position.set(s.pos.x, s.pos.y - 0.05, s.pos.z + 0.008);
    mark(ident); group.add(ident); count++;
  }
  return count;
}

// ---------- ⑥ 10 火灾声光警报器(贴墙 2.0m 红色外壳 + 喇叭 + 红色频闪灯) ----------
function addSoundLights(group, cfg, sirenLeds) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.sirenColor, metalness: 0.3, roughness: 0.45 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: cfg.sirenAccent, emissive: cfg.sirenAccent, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.3,
    transparent: true, opacity: 0.85,
  });
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.6, roughness: 0.4 });
  let count = 0;
  for (const s of cfg.soundLights) {
    // 外壳(方形)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), shellMat);
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell); count++;
    // 喇叭面罩(下部)
    const speaker = new THREE.Mesh(
      new THREE.CircleGeometry(0.04, 16),
      speakerMat,
    );
    speaker.position.set(s.pos.x, s.pos.y - 0.025, s.pos.z + 0.031);
    mark(speaker); group.add(speaker); count++;
    // 红色频闪灯(上部,半透红球)
    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 8),
      lensMat,
    );
    lens.position.set(s.pos.x, s.pos.y + 0.030, s.pos.z + 0.031);
    lens.userData.fasSirenLed = true; // 标记供 update 频闪
    mark(lens); group.add(lens); count++;
    sirenLeds.push(lens);
  }
  return count;
}

// ---------- ⑦ 10 消火栓按钮(贴消火栓箱 1.1m) ----------
function addHydrantButtons(group, cfg, hydrantLeds) {
  const plateMat = new THREE.MeshStandardMaterial({ color: cfg.hydrantColor, metalness: 0.2, roughness: 0.5 });
  const btnMat = new THREE.MeshStandardMaterial({ color: 0xfff2df, metalness: 0.2, roughness: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.hydrantAccent, emissive: cfg.hydrantAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.hydrantButtons) {
    // 红色面板(小,86×70mm)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.010), plateMat);
    plate.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(plate); group.add(plate); count++;
    // 触发按钮
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 16), btnMat);
    btn.position.set(s.pos.x, s.pos.y, s.pos.z + 0.008);
    btn.rotation.x = Math.PI / 2;
    mark(btn); group.add(btn); count++;
    // 状态指示灯
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 4),
      ledMat,
    );
    led.position.set(s.pos.x + 0.030, s.pos.y + 0.018, s.pos.z + 0.007);
    led.userData.fasHydrantLed = true; // 联动状态指示
    mark(led); group.add(led); count++;
    hydrantLeds.push(led);
  }
  return count;
}

// ---------- ⑧ 4 火灾显示盘(贴墙 1.5m LCD 屏) ----------
function addDisplays(group, cfg) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.displayColor, metalness: 0.4, roughness: 0.5 });
  const lcdMat = new THREE.MeshStandardMaterial({
    color: cfg.displayAccent, emissive: cfg.displayAccent, emissiveIntensity: 0.5, metalness: 0.0, roughness: 0.4,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.displayAccent, emissive: cfg.displayAccent, emissiveIntensity: 0.8, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.displays) {
    // 外壳
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.04), shellMat);
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell); count++;
    // LCD 屏
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.10), lcdMat);
    lcd.position.set(s.pos.x, s.pos.y, s.pos.z + 0.022);
    mark(lcd); group.add(lcd); count++;
    // 状态指示灯(右上角)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.005, 6, 4),
      ledMat,
    );
    led.position.set(s.pos.x + 0.12, s.pos.y + 0.07, s.pos.z + 0.022);
    mark(led); group.add(led); count++;
  }
  return count;
}

// ---------- ⑨ 4 消防电话分机(各控制室) ----------
function addPhoneExtensions(group, cfg) {
  const shellMat = new THREE.MeshStandardMaterial({ color: cfg.phoneColor, metalness: 0.3, roughness: 0.5 });
  const handsetMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: cfg.phoneAccent, emissive: cfg.phoneAccent, emissiveIntensity: 0.7, metalness: 0.0, roughness: 0.4,
  });
  let count = 0;
  for (const s of cfg.phoneExtensions) {
    // 主机壳
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), shellMat);
    shell.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(shell); group.add(shell); count++;
    // 听筒(挂壁,微微倾斜)
    const handset = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.035, 0.025),
      handsetMat,
    );
    handset.position.set(s.pos.x, s.pos.y + 0.05, s.pos.z + 0.04);
    handset.rotation.x = -Math.PI / 8;
    mark(handset); group.add(handset); count++;
    // 状态指示灯(顶部)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.005, 6, 4),
      ledMat,
    );
    led.position.set(s.pos.x, s.pos.y + 0.10, s.pos.z + 0.026);
    mark(led); group.add(led); count++;
  }
  return count;
}

// ---------- 主入口:createFAS ----------
export function createFAS(scene, rawCfg) {
  const cfg = normalizeFAS(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: { enabled: false, controlRoomParts: 0, busSegments: 0, smokeDetectors: 0, heatDetectors: 0, manualCalls: 0, soundLights: 0, hydrantButtons: 0, displays: 0, phoneExtensions: 0, alarmLeds: 0, sirenLeds: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '火灾自动报警系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, update() {}, stats: { enabled: true, parts: 0 } };
  }
  // 收集需要动画的指示灯
  const smokeLeds = [];
  const sirenLeds = [];
  const hydrantLeds = [];
  const alarmLcds = [];
  let partCount = 0;
  // ① 消防控制室
  partCount += addControlRoom(group, cfg);
  // 收集联动激活的 LCD
  group.traverse((o) => {
    if (o.userData && (o.userData.fasAlarmLcd || o.userData.fasLinkLcd)) alarmLcds.push(o);
  });
  // ② 消防总线
  const busSegs = addFasBus(group, cfg);
  partCount += busSegs;
  // ③ 感烟探测器
  partCount += addSmokeDetectors(group, cfg, smokeLeds);
  // ④ 感温探测器
  partCount += addHeatDetectors(group, cfg);
  // ⑤ 手动报警按钮
  partCount += addManualCalls(group, cfg);
  // ⑥ 声光警报器
  partCount += addSoundLights(group, cfg, sirenLeds);
  // ⑦ 消火栓按钮
  partCount += addHydrantButtons(group, cfg, hydrantLeds);
  // ⑧ 火灾显示盘
  partCount += addDisplays(group, cfg);
  // ⑨ 消防电话分机
  partCount += addPhoneExtensions(group, cfg);
  // ⑩ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '火灾自动报警(示意)', pos: { x: cfg.factoryRect.xMax + 1.0, y: 2.2, z: 3 } },
      { text: '火灾自动报警·消防控制室', pos: { x: cfg.controlRoom.pos.x, y: 4.2, z: cfg.controlRoom.pos.z } },
      { text: '火灾自动报警·消防总线', pos: { x: 0, y: 3.2, z: cfg.factoryRect.zMax + 1.5 } },
      { text: '火灾自动报警·感烟探测器', pos: { x: cfg.factoryRect.xMin - 1.0, y: 5.2, z: 0 } },
      { text: '火灾自动报警·应急广播联动', pos: { x: cfg.factoryRect.xMax + 1.0, y: 5.2, z: -3 } },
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
      // 感烟探测器 LED 微呼吸(0.6+0.4*sin(t*1.2) 正常绿)
      const k = 0.6 + 0.4 * Math.sin(t * 1.2);
      for (const led of smokeLeds) {
        if (led.material) led.material.emissiveIntensity = k * 0.6;
      }
      // 声光警报器红色频闪(0.7Hz,1.43s 周期,代表火警告警状态)
      const sirenPhase = (t % 1.43) < 0.7 ? 1.0 : 0.2;
      for (const led of sirenLeds) {
        if (led.material) led.material.emissiveIntensity = sirenPhase;
      }
      // 消火栓按钮 LED 联动状态微脉动
      const hk = 0.4 + 0.4 * Math.sin(t * 0.8);
      for (const led of hydrantLeds) {
        if (led.material) led.material.emissiveIntensity = hk;
      }
      // 联动控制器 LCD 告警指示灯 1Hz 频闪(代表联动激活)
      const lcdPhase = (t % 1.0) < 0.5 ? 0.8 : 0.2;
      for (const lcd of alarmLcds) {
        if (lcd.material) lcd.material.emissiveIntensity = lcdPhase;
      }
    },
    stats: {
      enabled: true,
      controlRoomParts: 0,
      busSegments: busSegs,
      smokeDetectors: cfg.smokeDetectors.length,
      heatDetectors: cfg.heatDetectors.length,
      manualCalls: cfg.manualCalls.length,
      soundLights: cfg.soundLights.length,
      hydrantButtons: cfg.hydrantButtons.length,
      displays: cfg.displays.length,
      phoneExtensions: cfg.phoneExtensions.length,
      alarmLeds: alarmLcds.length,
      sirenLeds: sirenLeds.length,
      hydrantLeds: hydrantLeds.length,
      labels: labelCount,
      parts: partCount,
    },
  };
}
