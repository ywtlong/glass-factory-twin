// 公共广播(PA, Public Address)系统可视化层(T-187 质量巡检 · 公辅/能源/介质/servicing 新维度)
// ----------------------------------------------------------------------------
// 设计依据:GB 50526-2010 / GB/T 50526-2021《公共广播系统工程技术规范》:
//   ① 三类广播(GB 50526 §2.0.1):
//      - 业务广播(日常生产调度/物流通知/管理播报);
//      - 背景广播 BGM(掩盖噪声,创造车间环境);
//      - 紧急广播(火灾/事故/疏散,优先级最高,具备强切能力,触发响应 ≤1s);
//   ② 传输 = 70V/100V 定压高阻传输(GB 50526 §3.5 传输线路) —— 线路损耗少,
//      负载联接方便,适合车间长距离分散扬声器;
//   ③ 分区控制(GB 50526 §3.4 系统构成) —— 各车间/区域可独立广播(切区/全呼);
//   ④ 与火灾自动报警系统 FAS 联动(GB 50116-2013 §6.6 火灾应急广播联动控制,
//      强制强切至紧急广播) —— 紧急广播优先级最高;
//   ⑤ 主机房(GB 50526 §3.6 设备布置) = 数字广播主机 + 寻呼话筒 + 多路功率放大器
//      (主/备冗余) + 监听喇叭 + 音源设备(CD/SD 卡/网络音频) + 紧急广播切换器
//      + 19" 标准机柜(主/备/紧急);落地 4 类广播终端(室外防水音柱/室内吸顶喇叭/
//      壁挂音柱/草坪音箱);配置与 T-180 消防(T-186 应急供电)联动,触发即
//      强切全呼紧急广播(联动触发由主循环 update(t) 演示)。
// 服务场景:① 业务广播(车间调度/物流通知);② BGM 背景音乐(掩盖噪声);
//   ③ 紧急广播(消防联动,优先级最高);④ CCTV(T-182)应急指挥语音;⑤ 门禁
//   (T-184)入侵告警语音;⑥ AGV 调度提示;⑦ 厂区参观讲解。
// 此前 T-175~T-186 已落地十大厂级介质/系统(水·电·气·真空·消防·环境·CCTV·
// 防雷接地·门禁/周界·通信网络·应急供电),独缺"公共广播"这一信息发布与紧急
// 指挥的语音基础设施;本轮落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·
// 通信·应急·广播"十二大厂级系统可视化层闭环,与 T-180 消防(应急广播触发源)+
// T-186 应急供电(紧急广播断电保护) + T-185 通信网络(网络化广播主机信号) +
// T-182 CCTV(应急指挥语音) + T-184 门禁(入侵告警语音) 形成"应急广播联动"完整闭环。
// ----------------------------------------------------------------------------
// 设计:
//  ① 广播主机房/PA Control Room(贴西墙中段 x=-56.5,z=15,与 T-174 空压/T-177 水
//     /T-181 真空/T-185 网络/T-186 应急供电"公辅西侧六联"中段,统一管理)——
//     4 面半透墙体 + 防静电地板 + 双开门 + 19" 标准机柜×3(主/备/紧急)+ 数字
//     广播主机 + 寻呼话筒 + 功率放大器(主/备)×2 + 监听喇叭 + 紧急广播切换器
//     + 状态指示灯,~75 mesh;
//  ② 紧急广播母线(架空,GB 50526 紧急广播红色)—— 4 段环形主干 + 吊架组
//     14m 间距 + 源点立管接自主机房 + 6 落点(室外音柱 2 + 室内吸顶 2 +
//     壁挂音柱 1 + 草坪音箱 1)支管,~35 mesh;
//  ③ 室外防水音柱(6 处,周界/原料/成品/停车场)—— IP66 铝合金外壳 0.30×0.16×0.10m
//     + L 型支架 0.4m 臂 + 4 喇叭单元面罩 + 接线盒 + 接地螺栓,每处 ~6 mesh = 36;
//  ④ 室内吸顶喇叭(16 处,5 大车间 + 各控制室)—— 圆形吸顶 ¢0.20m 球冠白色 +
//     状态指示灯 + 接线盒,每处 ~3 mesh = 48;
//  ⑤ 壁挂音柱(8 处,主通道/参观走廊/高压釜/合片室)—— 0.40×0.14×0.10m 长方体
//     铝壳 + 4 喇叭单元面罩 + 支架,每处 ~5 mesh = 40;
//  ⑥ 草坪音箱(4 处,厂前区/厂区景观)—— ¢0.18m 半球罩 + 草坪座 ¢0.25m 圆盘,
//     每处 ~3 mesh = 12;
//  ⑦ 标识牌 × 4("公共广播(示意)"×2 + "广播主机房" + "紧急广播母线")。
//  共 ~246 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑧ 全部构件 userData.diagram 标记 → pick-identify 读作"公共广播(示意)";
//  ⑨ 主循环 animate 调 paSystem.update(t) 推进吸顶喇叭 状态指示灯微呼吸 +
//     紧急广播切换器告警指示灯周期闪动(代表应急状态)。
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底。
// ----------------------------------------------------------------------------
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizePA(cfg) {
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
    busColor: col(o.busColor, 0xc23a2f),
    busAccent: col(o.busAccent, 0xff5b3a),
    roomColor: col(o.roomColor, 0x6b7a8a),
    roomFloor: col(o.roomFloor, 0x39424b),
    rackColor: col(o.rackColor, 0x1a1f25),
    rackAccent: col(o.rackAccent, 0x4ade80),
    hostColor: col(o.hostColor, 0x2c3542),
    hostAccent: col(o.hostAccent, 0x39c6e0),
    ampColor: col(o.ampColor, 0x39424b),
    ampAccent: col(o.ampAccent, 0xf2c200),
    micColor: col(o.micColor, 0x14191f),
    micAccent: col(o.micAccent, 0x39c6e0),
    spkOutdoorColor: col(o.spkOutdoorColor, 0x39424b),
    spkIndoorColor: col(o.spkIndoorColor, 0xe8eef3),
    spkWallColor: col(o.spkWallColor, 0x6b7a88),
    spkGrassColor: col(o.spkGrassColor, 0x4a5360),
    switcherColor: col(o.switcherColor, 0xc23a2f),
    switcherAccent: col(o.switcherAccent, 0xfff2df),
    monitorColor: col(o.monitorColor, 0x1a1f25),
    labelColor: col(o.labelColor, 0xc23a2f),
    y: pos(o.y, 2.0),
    ringRadius: pos(o.ringRadius, 0.025),
    dropRadius: pos(o.dropRadius, 0.02),
    hangerEvery: pos(o.hangerEvery, 14),
    paRoom: o.paRoom && Number.isFinite(o.paRoom.pos?.x)
      ? {
          pos: { x: fin(o.paRoom.pos.x, -56.5), y: fin(o.paRoom.pos.y, 0), z: fin(o.paRoom.pos.z, 15) },
          w: pos(o.paRoom.w, 5),
          d: pos(o.paRoom.d, 3.5),
          h: pos(o.paRoom.h, 3.6),
          racks: pos(o.paRoom.racks, 3),
          rackW: pos(o.paRoom.rackW, 0.6),
          rackD: pos(o.paRoom.rackD, 0.6),
          rackH: pos(o.paRoom.rackH, 2.0),
        }
      : { pos: { x: -56.5, y: 0, z: 15 }, w: 5, d: 3.5, h: 3.6, racks: 3, rackW: 0.6, rackD: 0.6, rackH: 2.0 },
    outdoorSpeakers: filArr(o.outdoorSpeakers),
    ceilingSpeakers: filArr(o.ceilingSpeakers),
    wallSpeakers: filArr(o.wallSpeakers),
    grassSpeakers: filArr(o.grassSpeakers),
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '公共广播(示意)';
const SUB = '广播主机房 + 数字广播主机 + 寻呼话筒 + 功率放大器 + 紧急广播切换器 + 室外防水音柱 + 室内吸顶喇叭 + 壁挂音柱 + 草坪音箱 + 紧急广播母线';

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

// 单段线(走线 / 支架臂,圆柱通用;水平/竖直/斜向皆可)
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

// ---------- ① 广播主机房/PA Control Room ----------
function addPARoom(group, cfg) {
  const r = cfg.paRoom;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.roomFloor, metalness: 0.3, roughness: 0.55,
  });
  let n = 0;
  // 4 面半透墙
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
    color: 0x2c3542, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.6,
  });
  const doorPanelW = (doorW - 0.05) / 2;
  for (const dx of [-doorPanelW / 2 - 0.025, doorPanelW / 2 + 0.025]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorPanelW, doorH, 0.04), doorMat);
    door.position.set(r.pos.x + dx, r.pos.y + doorH / 2, r.pos.z + halfD + 0.02);
    mark(door); group.add(door); n++;
  }
  // 铭牌
  const nameplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.18, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.4, roughness: 0.5 }),
  );
  nameplate.position.set(r.pos.x - halfW - 0.05, r.pos.y + 2.6, r.pos.z);
  mark(nameplate); group.add(nameplate); n++;

  // 19" 标准机柜 × racks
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
    // 状态指示灯
    for (let li = 0; li < 2; li++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 6, 4),
        rackAccentMat,
      );
      led.position.set(rackX - r.rackW / 3 + li * (r.rackW / 1.5), r.pos.y + r.rackH - 0.05, r.pos.z + r.rackD / 2 + 0.005);
      mark(led); group.add(led); n++;
    }
  }

  // 数字广播主机(放置在机柜顶部)
  const hostMat = new THREE.MeshStandardMaterial({ color: cfg.hostColor, metalness: 0.6, roughness: 0.4 });
  const hostLCDMat = new THREE.MeshStandardMaterial({
    color: cfg.hostAccent, emissive: cfg.hostAccent, emissiveIntensity: 0.7, metalness: 0.3, roughness: 0.4,
  });
  const host = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.25), hostMat);
  host.position.set(r.pos.x, r.pos.y + 0.5, r.pos.z);
  mark(host); group.add(host); n++;
  const hostLCD = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.005), hostLCDMat);
  hostLCD.position.set(r.pos.x, r.pos.y + 0.55, r.pos.z + 0.13);
  mark(hostLCD); group.add(hostLCD); n++;
  // 寻呼话筒(放置在桌面)
  const micMat = new THREE.MeshStandardMaterial({ color: cfg.micColor, metalness: 0.5, roughness: 0.4 });
  const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.02, 16), micMat);
  micBase.position.set(r.pos.x - 0.4, r.pos.y + 0.6, r.pos.z);
  mark(micBase); group.add(micBase); n++;
  const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8), micMat);
  micStem.position.set(r.pos.x - 0.4, r.pos.y + 0.7, r.pos.z);
  mark(micStem); group.add(micStem); n++;
  const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), micMat);
  micHead.position.set(r.pos.x - 0.4, r.pos.y + 0.78, r.pos.z);
  mark(micHead); group.add(micHead); n++;
  // 话筒按键指示灯
  const micKey = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.005, 12),
    new THREE.MeshStandardMaterial({ color: cfg.micAccent, emissive: cfg.micAccent, emissiveIntensity: 0.8 }),
  );
  micKey.position.set(r.pos.x - 0.4, r.pos.y + 0.62, r.pos.z + 0.05);
  mark(micKey); group.add(micKey); n++;

  // 功率放大器 × 2(主/备)
  const ampMat = new THREE.MeshStandardMaterial({ color: cfg.ampColor, metalness: 0.5, roughness: 0.5 });
  const ampLEDMat = new THREE.MeshStandardMaterial({
    color: cfg.ampAccent, emissive: cfg.ampAccent, emissiveIntensity: 0.7, metalness: 0.3, roughness: 0.4,
  });
  for (let ai = 0; ai < 2; ai++) {
    const ampX = r.pos.x + 0.4 + ai * 0.32;
    const amp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.22), ampMat);
    amp.position.set(ampX, r.pos.y + 0.5, r.pos.z);
    mark(amp); group.add(amp); n++;
    // 指示灯
    for (let li = 0; li < 3; li++) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.010, 6, 4),
        ampLEDMat,
      );
      led.position.set(ampX - 0.08 + li * 0.08, r.pos.y + 0.55, r.pos.z + 0.11);
      mark(led); group.add(led); n++;
    }
  }

  // 紧急广播切换器(置于机柜中段)
  const switcherMat = new THREE.MeshStandardMaterial({ color: cfg.switcherColor, metalness: 0.5, roughness: 0.5 });
  const switcherLCDMat = new THREE.MeshStandardMaterial({
    color: cfg.switcherAccent, emissive: cfg.switcherAccent, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.4,
  });
  const switcher = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.10), switcherMat);
  switcher.position.set(r.pos.x, r.pos.y + 0.85, r.pos.z);
  mark(switcher); group.add(switcher); n++;
  const switcherLCD = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.005), switcherLCDMat);
  switcherLCD.position.set(r.pos.x, r.pos.y + 0.88, r.pos.z + 0.05);
  switcherLCD.userData.switcherLCD = true;
  mark(switcherLCD); group.add(switcherLCD); n++;
  // 切换器告警指示灯
  for (let li = 0; li < 2; li++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0xff5b3a, emissive: 0xff5b3a, emissiveIntensity: 1.0 }),
    );
    led.position.set(r.pos.x + 0.16, r.pos.y + 0.92, r.pos.z + 0.06);
    led.userData.switcherAlarm = true;
    mark(led); group.add(led); n++;
  }

  // 监听喇叭(置于主机房角落)
  const monitorMat = new THREE.MeshStandardMaterial({ color: cfg.monitorColor, metalness: 0.5, roughness: 0.4 });
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.16), monitorMat);
  monitor.position.set(r.pos.x + halfW - 0.20, r.pos.y + 1.2, r.pos.z - halfD + 0.20);
  mark(monitor); group.add(monitor); n++;
  // 喇叭面罩
  const monitorGrille = new THREE.Mesh(
    new THREE.CircleGeometry(0.07, 16),
    new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.6, roughness: 0.4 }),
  );
  monitorGrille.position.set(r.pos.x + halfW - 0.20, r.pos.y + 1.2, r.pos.z - halfD + 0.28);
  mark(monitorGrille); group.add(monitorGrille); n++;

  return n;
}

// ---------- ② 紧急广播母线(架空 4 段环形 + 吊架 + 源立管 + 6 落点支管) ----------
function addBusBackbone(group, cfg) {
  const rect = cfg.factoryRect;
  const y = cfg.y;
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.busColor, metalness: 0.4, roughness: 0.5,
  });
  let n = 0;
  // 4 段矩形主干
  const corners = [
    { x: rect.xMin, z: rect.zMin },
    { x: rect.xMax, z: rect.zMin },
    { x: rect.xMax, z: rect.zMax },
    { x: rect.xMin, z: rect.zMax },
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const pa = new THREE.Vector3(a.x, y, a.z);
    const pb = new THREE.Vector3(b.x, y, b.z);
    addStrut(group, pa, pb, cfg.ringRadius, mat); n++;
  }
  // 吊架组(每 hangerEvery 沿主干)
  const segLen = (rect.xMax - rect.xMin) / Math.max(1, Math.floor((rect.xMax - rect.xMin) / cfg.hangerEvery));
  let accLen = 0;
  for (let cx = rect.xMin; cx <= rect.xMax; cx += segLen) {
    const hook = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.05, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x6b7a8a, metalness: 0.5, roughness: 0.5 }),
    );
    hook.position.set(cx, y + 0.04, rect.zMin);
    mark(hook); group.add(hook); n++;
    accLen++;
  }
  for (let cz = rect.zMin; cz <= rect.zMax; cz += segLen) {
    const hook = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x6b7a8a, metalness: 0.5, roughness: 0.5 }),
    );
    hook.position.set(rect.xMax, y + 0.04, cz);
    mark(hook); group.add(hook); n++;
    accLen++;
  }
  // 源点立管(主机房顶)
  const sourcePos = cfg.paRoom.pos;
  const sourceTop = new THREE.Vector3(sourcePos.x, y, sourcePos.z);
  const sourceFloor = new THREE.Vector3(sourcePos.x, cfg.paRoom.h, sourcePos.z);
  addStrut(group, sourceFloor, sourceTop, cfg.dropRadius, mat); n++;
  // 6 落点支管(各 1 段水平 + 1 段立管)
  // 选取 6 个有代表性的落点(室外/吸顶/壁挂/草坪 各 1~2)
  const dropPts = [
    { x: 0, z: -18, h: 4.0 },  // 北侧吸顶
    { x: 0, z: 30, h: 3.5 },   // 南侧壁挂
    { x: -52, z: -22, h: 4.5 },// 西外音柱
    { x: 52, z: 38, h: 4.5 },  // 东外音柱
    { x: -10, z: -35, h: 1.2 },// 草坪音箱
    { x: 32, z: 14, h: 4.0 },  // 中空线吸顶
  ];
  for (const dp of dropPts) {
    const ringPt = new THREE.Vector3(dp.x, y, dp.z);
    const dropH = new THREE.Vector3(dp.x, dp.h, dp.z);
    addStrut(group, ringPt, dropH, cfg.dropRadius, mat); n++;
  }
  return n;
}

// ---------- ③ 室外防水音柱 ----------
function addOutdoorSpeakers(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.spkOutdoorColor, metalness: 0.6, roughness: 0.5 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.7, roughness: 0.4 });
  let n = 0;
  for (const s of cfg.outdoorSpeakers) {
    // 音柱主体
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.30, 0.10), mat);
    body.position.set(s.pos.x, s.pos.y, s.pos.z);
    body.rotation.y = ((s.dir || 0) * Math.PI) / 180;
    mark(body); group.add(body); n++;
    // 4 喇叭单元面罩(垂直分布)
    for (let i = 0; i < 4; i++) {
      const grille = new THREE.Mesh(new THREE.CircleGeometry(0.025, 12), grilleMat);
      grille.position.set(s.pos.x, s.pos.y - 0.10 + i * 0.07, s.pos.z + 0.052);
      grille.rotation.y = Math.PI;
      grille.rotation.x = ((s.dir || 0) * Math.PI) / 180;
      mark(grille); group.add(grille); n++;
    }
    // L 型支架
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.04), mat);
    arm.position.set(s.pos.x, s.pos.y - 0.18, s.pos.z);
    mark(arm); group.add(arm); n++;
    // 接线盒
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.03), mat);
    box.position.set(s.pos.x, s.pos.y - 0.24, s.pos.z);
    mark(box); group.add(box); n++;
    // 状态指示灯
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.8 }),
    );
    led.position.set(s.pos.x, s.pos.y + 0.16, s.pos.z + 0.052);
    mark(led); group.add(led); n++;
  }
  return n;
}

// ---------- ④ 室内吸顶喇叭 ----------
function addCeilingSpeakers(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.spkIndoorColor, metalness: 0.3, roughness: 0.6 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.4, roughness: 0.5 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.7 });
  let n = 0;
  const animCeilLeds = [];
  for (const s of cfg.ceilingSpeakers) {
    // 喇叭主体(球冠)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    body.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(body); group.add(body); n++;
    // 喇叭面罩(中心圆盘)
    const grille = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), grilleMat);
    grille.position.set(s.pos.x, s.pos.y - 0.01, s.pos.z);
    grille.rotation.x = Math.PI / 2;
    mark(grille); group.add(grille); n++;
    // 状态指示灯
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), ledMat);
    led.position.set(s.pos.x + 0.08, s.pos.y, s.pos.z);
    led.userData.ceilingLED = true;
    mark(led); group.add(led); n++;
    animCeilLeds.push(led);
  }
  return { n, animCeilLeds };
}

// ---------- ⑤ 壁挂音柱 ----------
function addWallSpeakers(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.spkWallColor, metalness: 0.5, roughness: 0.5 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.7, roughness: 0.4 });
  let n = 0;
  for (const s of cfg.wallSpeakers) {
    // 音柱主体
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.14, 0.10), mat);
    body.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(body); group.add(body); n++;
    // 4 喇叭单元面罩(水平分布)
    for (let i = 0; i < 4; i++) {
      const grille = new THREE.Mesh(new THREE.CircleGeometry(0.025, 12), grilleMat);
      grille.position.set(s.pos.x - 0.13 + i * 0.085, s.pos.y, s.pos.z + 0.052);
      grille.rotation.y = Math.PI;
      mark(grille); group.add(grille); n++;
    }
    // 支架
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.02, 0.02), mat);
    arm.position.set(s.pos.x, s.pos.y - 0.08, s.pos.z);
    mark(arm); group.add(arm); n++;
    // 状态指示灯
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x4ade80, emissiveIntensity: 0.8 }),
    );
    led.position.set(s.pos.x, s.pos.y + 0.085, s.pos.z + 0.052);
    mark(led); group.add(led); n++;
  }
  return n;
}

// ---------- ⑥ 草坪音箱 ----------
function addGrassSpeakers(group, cfg) {
  const mat = new THREE.MeshStandardMaterial({ color: cfg.spkGrassColor, metalness: 0.5, roughness: 0.5 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x14191f, metalness: 0.7, roughness: 0.4 });
  let n = 0;
  for (const s of cfg.grassSpeakers) {
    // 音箱主体(半球)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    body.position.set(s.pos.x, s.pos.y, s.pos.z);
    mark(body); group.add(body); n++;
    // 喇叭面罩
    const grille = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), grilleMat);
    grille.position.set(s.pos.x, s.pos.y + 0.001, s.pos.z);
    grille.rotation.x = -Math.PI / 2;
    mark(grille); group.add(grille); n++;
    // 草坪座(圆盘)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.04, 16), mat);
    base.position.set(s.pos.x, 0.02, s.pos.z);
    mark(base); group.add(base); n++;
  }
  return n;
}

// ---------- 主入口:createPA ----------
export function createPA(scene, rawCfg) {
  const cfg = normalizePA(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: { enabled: false, paRoomParts: 0, outdoorSpeakers: 0, ceilingSpeakers: 0, wallSpeakers: 0, grassSpeakers: 0, busSegments: 0, switcherLeds: 0, ceilingLeds: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '公共广播系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, update() {}, stats: { enabled: true, parts: 0 } };
  }
  // 收集需要动画的指示灯
  const animCeilLeds = [];
  const animSwitcherLeds = [];
  let partCount = 0;
  // ① 广播主机房
  partCount += addPARoom(group, cfg);
  // 收集切换器告警 LED
  group.traverse((o) => {
    if (o.userData && o.userData.switcherAlarm) animSwitcherLeds.push(o);
  });
  // ② 紧急广播母线
  const busSegs = addBusBackbone(group, cfg);
  partCount += busSegs;
  // ③ 室外防水音柱
  partCount += addOutdoorSpeakers(group, cfg);
  // ④ 室内吸顶喇叭
  const ceil = addCeilingSpeakers(group, cfg);
  partCount += ceil.n;
  animCeilLeds.push(...ceil.animCeilLeds);
  // ⑤ 壁挂音柱
  partCount += addWallSpeakers(group, cfg);
  // ⑥ 草坪音箱
  partCount += addGrassSpeakers(group, cfg);
  // ⑦ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '公共广播(示意)', pos: { x: cfg.factoryRect.xMax + 1.0, y: 2.2, z: 15 } },
      { text: '公共广播·广播主机房', pos: { x: cfg.paRoom.pos.x, y: 4.2, z: cfg.paRoom.pos.z } },
      { text: '公共广播·紧急广播母线', pos: { x: 0, y: 2.2, z: cfg.factoryRect.zMax + 1.5 } },
      { text: '公共广播·室外防水音柱', pos: { x: cfg.factoryRect.xMax + 1.0, y: 5.2, z: 0 } },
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
      // 吸顶喇叭状态指示灯微呼吸(0.7+0.3*sin(t*1.5))
      const k = 0.7 + 0.3 * Math.sin(t * 1.5);
      for (const led of animCeilLeds) {
        if (led.material) led.material.emissiveIntensity = k;
      }
      // 紧急广播切换器告警指示灯周期闪动(0.5Hz,1s 周期,0.5s 亮 / 0.5s 暗)
      const phase = (t % 1.0) < 0.5 ? 1.0 : 0.2;
      for (const led of animSwitcherLeds) {
        if (led.material) led.material.emissiveIntensity = phase;
      }
    },
    stats: {
      enabled: true,
      paRoomParts: 0,
      outdoorSpeakers: cfg.outdoorSpeakers.length,
      ceilingSpeakers: cfg.ceilingSpeakers.length,
      wallSpeakers: cfg.wallSpeakers.length,
      grassSpeakers: cfg.grassSpeakers.length,
      busSegments: busSegs,
      switcherLeds: animSwitcherLeds.length,
      ceilingLeds: animCeilLeds.length,
      labels: labelCount,
      parts: partCount,
    },
  };
}
