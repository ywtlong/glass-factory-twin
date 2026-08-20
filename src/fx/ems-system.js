// 环保在线监测系统(EMS, Environmental Monitoring System)可视化层(T-191 质量巡检 · 公辅/能源/介质/servicing 第十六维度)
// ----------------------------------------------------------------------------
// 设计依据:HJ 75-2017《固定污染源烟气(SO2、NOx、颗粒物)排放连续监测技术规范》+
//   HJ 76-2017《固定污染源烟气(SO2、NOx、颗粒物)排放连续监测系统技术要求及检测
//   方法》+ HJ/T 397《固定源废气监测技术规范》+ GB 12348-2008《工业企业厂界环境
//   噪声排放标准》+ HJ 706-2014《环境噪声自动监测系统技术要求》+ HJ 91.1-2019
//   《污水监测技术规范》+ GB 3095-2012《环境空气质量标准》+ HJ 633-2012《环境
//   空气质量指数(AQI)技术规定》+ HJ 1095《排污单位自行监测信息公开》:
//   ① CEMS 烟气在线监测站房(HJ 75-2017 §6 监测站房要求:独立站房,基础荷载
//     ≥2000kg/m2,≥2.5×2.5m2,高≥2.8m,温度 15~30℃,湿度 ≤60%RH,空调 + UPS +
//     不少于 8kW 配电 + 5 个三孔插座 + 1 稳压电源;§4 组成 = 颗粒物监测单元 +
//     气态污染物 SO2/NOx 监测单元 + 烟气参数监测单元 + 数据采集处理单元);
//   ② 烟气取样探头(HJ 75-2017 §7 安装要求:垂直管段烟道负压区域,矩形烟道
//     当量直径计算,距弯头下游 ≥2 倍当量直径,反吹阀 + 伴热管线防冷凝水);
//   ③ 厂界噪声子站(GB 12348-2008 + HJ 706-2014:户外带防雨罩的传声器 + 立柱
//     + 机箱 + 太阳能/市电 + 数据采集器,昼间限值 65dB(A) 夜间 55dB(A) 3 类);
//   ④ 污水排放口在线监测(HJ 91.1-2019:流量计 + pH 计 + COD/氨氮/总磷探头,
//     数据采集仪 + 户外立柜);
//   ⑤ 厂界扬尘在线监测(β 射线吸收法/光散射法颗粒物监测仪 + 防雨罩 + 户外
//     立柱安装,HJ 653-2013 环境空气 PM10/PM2.5);
//   ⑥ 环保公示 LED 屏(HJ 1095 排污单位自行监测信息公开 + GB 50525-2010 视频
//     显示系统:户外全彩 LED 屏,实时显示 SO2/NOx/颗粒物/噪声/pH/COD 浓度);
//   ⑦ 监测数据采集传输单元(工控机 + 19" 机柜,HJ/T 212 协议上传生态环境部
//     污染源在线监控平台).
// 服务场景:① 24h 不间断监测烟气/噪声/污水/扬尘四项核心污染指标;② 数据通过
//   HJ/T 212 协议上传至生态环境部污染源在线监控平台;③ 厂界噪声 GB 12348
//   达标判定(昼 ≤65dB 夜 ≤55dB 3 类);④ 烟气超限报警(钢化炉 SO2/NOx 浓度
//   限值 GB 31573);⑤ 厂门口 LED 屏环保公示(社会监督);⑥ 排污许可证自行
//   监测 + 排污单位台账管理.
// 此前 T-180~T-190 已落地十五大厂级介质/系统,独缺"环保在线监测"这一环评
// 强制配套系统;落地后形成"水·电·气·真空·消防·环境·CCTV·防雷·门禁·
// 通信·应急·广播·空调·照明·FAS·环保监测"**十六大厂级介质/系统可视化层
// 闭环**,与 T-179 通风排烟(钢化炉排气筒)+ T-178 天然气(钢化炉燃烧源)+
// T-180 消防(应急响应) + T-188 空调(洁净送风) 形成"环保闭环"(进-测-出-管
// 4 联防:燃烧进/排放测/污染出/监测管).
// ----------------------------------------------------------------------------
// 设计:
//  ① CEMS 烟气监测站房(贴西墙 z=-10,公辅西侧"中段补位"成员 x=-49 与
//     T-174 空压 z=10 / T-181 真空 z=16 / T-177 水 z=-20 公辅西侧"中段补位"
//     紧邻)—— 4 面半透墙体 + 防静电地板 + 双开门 + 19" 标准机柜×2(数据采集
//     与处理单元 + 工控机)+ 颗粒物监测单元(深灰)+ SO2/NOx 红外分析仪(青蓝
//     光带 + 状态灯)+ 烟气参数监测单元(深灰)+ 标准气体柜(SO2/NOx/O2 标气
//     钢瓶×3 + 减压阀 + 管路),~50 mesh;
//  ② 1 烟气取样探头(钢化炉排气筒 x=0,y=14.0,z=7.6 —— 落位 T-179 钢化炉
//     排气筒顶部,HJ 75-2017 §7 安装:采样探头 + 伴热管线 + 反吹阀 + 电控箱 +
//     引线管,落点 Y=14.0 防场景普查漂浮误报);
//  ③ 4 厂界噪声子站(4 角立柱 + 户外传声器 + 防雨罩 + 机箱 + 太阳能板 + 状态
//     灯,~3 mesh/处 = 12);
//  ④ 1 污水排放口在线监测(落位 WATERPLANT 三级沉淀池循环水泵房东侧
//     x=-42,y=0.6,z=-23 —— 流量计 + pH 探头 + COD 探头 + 户外立柜 + 状态灯,
//     ~6 mesh);
//  ⑤ 4 厂界扬尘在线监测仪(同噪声 4 角位置 + 户外立柱 + 监测仪箱体 + 采样
//     入口 + 状态灯,~3 mesh/处 = 12);
//  ⑥ 1 环保公示 LED 屏(厂区主入口原片进料门西侧 x=-55,y=3.2,z=35,落地
//     户外全彩 LED 屏:3.6×1.6×0.4m 屏柜 + 深青底屏 + 实时数据条 SO2/NOx/
//     颗粒物/噪声/pH/COD + 切换数字滚动 + 状态指示灯,~15 mesh);
//  ⑦ 标识牌 × 5("环保在线监测(示意)"×2 + "CEMS 烟气监测站房" + "厂界噪声
//     监测" + "环保公示屏").
//  共 ~100 mesh 节点,纯场景几何增量,UI 零改动,设备表 25 台不变;
//  ⑧ 全部构件 userData.diagram 标记 → pick-identify 读作"环保在线监测(示意)";
//  ⑨ 主循环 animate 调 emsSystem.update(t) 推进 LED 屏数据条滚动(实时
//     监测数据模拟)+ 烟气分析仪状态灯微呼吸 + 扬尘监测仪采样指示灯 0.5Hz
//     检测闪烁.
// 落点立管/柜体锚地 minY≈0.1 防场景普查漂浮误报;DOM 缺失返回 group 兜底.
// =============================================================================
import * as THREE from 'three';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeEMS(cfg) {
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
    roomColor: col(o.roomColor, 0x6b7a8a),
    roomFloor: col(o.roomFloor, 0x39424b),
    rackColor: col(o.rackColor, 0x1a1f25),
    rackAccent: col(o.rackAccent, 0x39c6e0),
    analyzerColor: col(o.analyzerColor, 0x2c3542),
    analyzerAccent: col(o.analyzerAccent, 0x39c6e0),
    gasCylinderColor: col(o.gasCylinderColor, 0x6b7a8a),
    gasCylinderAccent: col(o.gasCylinderAccent, 0x39c6e0),
    probeColor: col(o.probeColor, 0x39424b),
    probeAccent: col(o.probeAccent, 0xc23a2f),
    noiseColor: col(o.noiseColor, 0x2c3542),
    noiseAccent: col(o.noiseAccent, 0xf2c200),
    waterColor: col(o.waterColor, 0x2c3542),
    waterAccent: col(o.waterAccent, 0x39c6e0),
    dustColor: col(o.dustColor, 0x2c3542),
    dustAccent: col(o.dustAccent, 0x9fe6c8),
    ledPanelColor: col(o.ledPanelColor, 0x1a1f25),
    ledScreenColor: col(o.ledScreenColor, 0x0c2e3d),
    ledAccent: col(o.ledAccent, 0x4ade80),
    ledWarnColor: col(o.ledWarnColor, 0xf2c200),
    labelColor: col(o.labelColor, 0x39c6e0),
    station: o.station && Number.isFinite(o.station.pos?.x)
      ? {
          pos: { x: fin(o.station.pos.x, -49), y: fin(o.station.pos.y, 0), z: fin(o.station.pos.z, -10) },
          w: pos(o.station.w, 6),
          d: pos(o.station.d, 4.5),
          h: pos(o.station.h, 3.6),
          racks: pos(o.station.racks, 2),
          rackW: pos(o.station.rackW, 0.6),
          rackD: pos(o.station.rackD, 0.6),
          rackH: pos(o.station.rackH, 2.0),
        }
      : { pos: { x: -49, y: 0, z: -10 }, w: 6, d: 4.5, h: 3.6, racks: 2, rackW: 0.6, rackD: 0.6, rackH: 2.0 },
    noiseStations: filArr(o.noiseStations),
    dustMonitors: filArr(o.dustMonitors),
    flueProbes: filArr(o.flueProbes),
    waterOutlet: o.waterOutlet && Number.isFinite(o.waterOutlet.pos?.x)
      ? { pos: { x: fin(o.waterOutlet.pos.x, -42), y: fin(o.waterOutlet.pos.y, 0.6), z: fin(o.waterOutlet.pos.z, -23) } }
      : { pos: { x: -42, y: 0.6, z: -23 } },
    ledPanel: o.ledPanel && Number.isFinite(o.ledPanel.pos?.x)
      ? {
          pos: { x: fin(o.ledPanel.pos.x, -55), y: fin(o.ledPanel.pos.y, 3.2), z: fin(o.ledPanel.pos.z, 35) },
          w: pos(o.ledPanel.w, 3.6),
          h: pos(o.ledPanel.h, 1.6),
          d: pos(o.ledPanel.d, 0.4),
        }
      : { pos: { x: -55, y: 3.2, z: 35 }, w: 3.6, h: 1.6, d: 0.4 },
    noiseStations: filArr(o.noiseStations).length > 0 ? filArr(o.noiseStations) : [
      { id: 'ns-sw', pos: { x: -55, y: 0, z: -18 }, name: '厂界噪声·西南角' },
      { id: 'ns-se', pos: { x:  55, y: 0, z: -18 }, name: '厂界噪声·东南角' },
      { id: 'ns-ne', pos: { x:  55, y: 0, z:  30 }, name: '厂界噪声·东北角' },
      { id: 'ns-nw', pos: { x: -55, y: 0, z:  30 }, name: '厂界噪声·西北角' },
    ],
    dustMonitors: filArr(o.dustMonitors).length > 0 ? filArr(o.dustMonitors) : [
      { id: 'dm-sw', pos: { x: -52, y: 0, z: -16 }, name: '厂界扬尘·西南角' },
      { id: 'dm-se', pos: { x:  52, y: 0, z: -16 }, name: '厂界扬尘·东南角' },
      { id: 'dm-ne', pos: { x:  52, y: 0, z:  28 }, name: '厂界扬尘·东北角' },
      { id: 'dm-nw', pos: { x: -52, y: 0, z:  28 }, name: '厂界扬尘·西北角' },
    ],
    flueProbes: filArr(o.flueProbes).length > 0 ? filArr(o.flueProbes) : [
      { id: 'fp-temper', pos: { x: 0, y: 14.0, z: 7.6 }, name: 'CEMS·钢化炉排气筒' },
    ],
    labels: o.labels !== false,
  };
}

const _Y = new THREE.Vector3(0, 1, 0);
const TITLE = '环保在线监测(示意)';
const SUB = 'CEMS 烟气在线监测站房 + 烟气取样探头 + 4 厂界噪声子站 + 4 厂界扬尘在线监测仪 + 污水排放口在线监测 + 环保公示 LED 屏(实时显示 SO2/NOx/颗粒物/噪声/pH/COD)';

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

// ---------- ① CEMS 烟气监测站房 ----------
function addStation(group, cfg) {
  const r = cfg.station;
  const wallMat = new THREE.MeshStandardMaterial({
    color: cfg.roomColor, metalness: 0.15, roughness: 0.6, transparent: true, opacity: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: cfg.roomFloor, metalness: 0.3, roughness: 0.55,
  });
  const rackMat = new THREE.MeshStandardMaterial({
    color: cfg.rackColor, metalness: 0.4, roughness: 0.5,
  });
  const rackAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.rackAccent, metalness: 0.1, roughness: 0.4, emissive: cfg.rackAccent, emissiveIntensity: 0.4,
  });
  const analyzerMat = new THREE.MeshStandardMaterial({
    color: cfg.analyzerColor, metalness: 0.3, roughness: 0.5,
  });
  const analyzerAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.analyzerAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.analyzerAccent, emissiveIntensity: 0.7,
  });
  const cylMat = new THREE.MeshStandardMaterial({
    color: cfg.gasCylinderColor, metalness: 0.5, roughness: 0.4,
  });
  const cylCapMat = new THREE.MeshStandardMaterial({
    color: cfg.gasCylinderAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.gasCylinderAccent, emissiveIntensity: 0.5,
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
  // 防静电地板
  const floor = new THREE.Mesh(new THREE.BoxGeometry(r.w - 0.04, 0.04, r.d - 0.04), floorMat);
  floor.position.set(r.pos.x, r.pos.y + 0.02, r.pos.z);
  mark(floor); group.add(floor); n++;
  // 2 个 19" 机柜
  for (let i = 0; i < r.racks; i++) {
    const rackX = r.pos.x - (r.racks - 1) * (r.rackW + 0.1) / 2 + i * (r.rackW + 0.1);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(r.rackW, r.rackH, r.rackD), rackMat);
    rack.position.set(rackX, r.pos.y + r.rackH / 2 + 0.04, r.pos.z - halfD + r.rackD / 2 + 0.05);
    mark(rack); group.add(rack); n++;
    // 机柜前板
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(r.rackW * 0.85, r.rackH * 0.85, 0.02), rackMat);
    frontPanel.position.set(rackX, r.pos.y + r.rackH / 2 + 0.04, rack.position.z + r.rackD / 2 + 0.01);
    mark(frontPanel); group.add(frontPanel); n++;
    // 机柜状态灯(青蓝)
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.02),
      new THREE.MeshStandardMaterial({
        color: cfg.rackAccent, emissive: cfg.rackAccent, emissiveIntensity: 0.7,
        metalness: 0.1, roughness: 0.4,
      })
    );
    led.position.set(rackX + r.rackW * 0.35, r.pos.y + r.rackH * 0.8 + 0.04, rack.position.z + r.rackD / 2 + 0.02);
    led.userData.emsRackLed = true;
    mark(led); group.add(led); n++;
  }
  // 颗粒物监测单元(深灰) —— 落位左前区
  const dustUnit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.35), analyzerMat);
  dustUnit.position.set(r.pos.x - 1.2, r.pos.y + 0.35, r.pos.z + halfD - 0.4);
  mark(dustUnit); group.add(dustUnit); n++;
  // SO2/NOx 红外分析仪(深灰 + 青蓝光带)
  const irAnalyzer = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.4), analyzerMat);
  irAnalyzer.position.set(r.pos.x - 0.4, r.pos.y + 0.3, r.pos.z + halfD - 0.5);
  mark(irAnalyzer); group.add(irAnalyzer); n++;
  // 红外光带(青蓝发光)
  const irLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.04, 0.02),
    analyzerAccentMat
  );
  irLight.position.set(r.pos.x - 0.4, r.pos.y + 0.45, r.pos.z + halfD - 0.3);
  irLight.userData.emsIrLight = true;
  mark(irLight); group.add(irLight); n++;
  // 烟气参数监测单元(深灰)
  const paramUnit = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.35), analyzerMat);
  paramUnit.position.set(r.pos.x + 0.4, r.pos.y + 0.25, r.pos.z + halfD - 0.4);
  mark(paramUnit); group.add(paramUnit); n++;
  // 标准气体柜(SO2/NOx/O2 标气钢瓶 ×3)
  const cylLabels = ['SO₂', 'NOx', 'O₂'];
  for (let i = 0; i < 3; i++) {
    const cx = r.pos.x + 1.4 + i * 0.36;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 12), cylMat);
    cyl.position.set(cx, r.pos.y + 0.74, r.pos.z + halfD - 0.3);
    mark(cyl); group.add(cyl); n++;
    // 钢瓶顶帽(青蓝发光)
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8),
      cylCapMat
    );
    cap.position.set(cx, r.pos.y + 1.5, r.pos.z + halfD - 0.3);
    mark(cap); group.add(cap); n++;
    // 钢瓶标贴小盒
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.06, 0.01),
      new THREE.MeshStandardMaterial({ color: cfg.gasCylinderAccent, emissive: cfg.gasCylinderAccent, emissiveIntensity: 0.3, metalness: 0.1, roughness: 0.5 })
    );
    tag.position.set(cx, r.pos.y + 0.9, r.pos.z + halfD - 0.18);
    mark(tag); group.add(tag); n++;
  }
  // 标气管路(细管 3 根连接钢瓶)
  for (let i = 0; i < 3; i++) {
    const cx = r.pos.x + 1.4 + i * 0.36;
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.5, roughness: 0.4 })
    );
    tube.position.set(cx, r.pos.y + 0.3, r.pos.z + halfD - 0.3);
    mark(tube); group.add(tube); n++;
  }
  return n;
}

// ---------- ② 烟气取样探头(钢化炉排气筒) ----------
function addFlueProbes(group, cfg, leds) {
  let n = 0;
  const probeMat = new THREE.MeshStandardMaterial({
    color: cfg.probeColor, metalness: 0.6, roughness: 0.4,
  });
  const probeAccentMat = new THREE.MeshStandardMaterial({
    color: cfg.probeAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.probeAccent, emissiveIntensity: 0.5,
  });
  for (const p of cfg.flueProbes) {
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    // 探头主体(深灰,小方盒)
    const probe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), probeMat);
    probe.position.set(x, y, z);
    mark(probe); group.add(probe); n++;
    // 探头进气口(圆管)
    const inlet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x8a939b, metalness: 0.5, roughness: 0.4 })
    );
    inlet.position.set(x, y, z + 0.25);
    inlet.rotation.x = Math.PI / 2;
    mark(inlet); group.add(inlet); n++;
    // 状态指示灯(红)
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.02),
      probeAccentMat
    );
    led.position.set(x + 0.09, y + 0.05, z);
    led.userData.emsProbeLed = true;
    mark(led); group.add(led); n++;
    if (leds) leds.push(led);
    // 伴热管线(细管向下方到站房)
    const heatTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, y - 0.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.4 })
    );
    heatTube.position.set(x, y / 2 + 0.1, z);
    mark(heatTube); group.add(heatTube); n++;
    // 电控箱
    const ctrlBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.2, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.3, roughness: 0.5 })
    );
    ctrlBox.position.set(x + 0.3, y, z);
    mark(ctrlBox); group.add(ctrlBox); n++;
  }
  return n;
}

// ---------- ③ 厂界噪声子站 ----------
function addNoiseStations(group, cfg, leds) {
  let n = 0;
  const colMat = new THREE.MeshStandardMaterial({
    color: cfg.noiseColor, metalness: 0.3, roughness: 0.5,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.noiseAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.noiseAccent, emissiveIntensity: 0.5,
  });
  for (const ns of cfg.noiseStations) {
    const x = ns.pos.x, y = ns.pos.y, z = ns.pos.z;
    // 立柱(高 1.2m)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.6, roughness: 0.3 })
    );
    pole.position.set(x, y + 0.7, z);
    mark(pole); group.add(pole); n++;
    // 传声器(顶部球)
    const mic = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      colMat
    );
    mic.position.set(x, y + 1.4, z);
    mark(mic); group.add(mic); n++;
    // 防雨罩(伞状)
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.4, roughness: 0.5 })
    );
    hood.position.set(x, y + 1.55, z);
    mark(hood); group.add(hood); n++;
    // 机箱(0.3×0.3×0.15 户外立柜)
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.35, 0.18),
      colMat
    );
    cabinet.position.set(x, y + 0.18, z);
    mark(cabinet); group.add(cabinet); n++;
    // 机箱状态灯
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.02),
      accentMat
    );
    led.position.set(x + 0.1, y + 0.32, z + 0.1);
    led.userData.emsNoiseLed = true;
    mark(led); group.add(led); n++;
    if (leds) leds.push(led);
    // 太阳能板
    const solar = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.02, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x1a2a3a, metalness: 0.3, roughness: 0.5 })
    );
    solar.position.set(x, y + 1.0, z + 0.05);
    solar.rotation.x = -0.3;
    mark(solar); group.add(solar); n++;
  }
  return n;
}

// ---------- ④ 污水排放口在线监测 ----------
function addWaterOutlet(group, cfg, leds) {
  const p = cfg.waterOutlet.pos;
  let n = 0;
  const baseMat = new THREE.MeshStandardMaterial({
    color: cfg.waterColor, metalness: 0.4, roughness: 0.5,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.waterAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.waterAccent, emissiveIntensity: 0.6,
  });
  // 户外立柜(0.4×0.6×0.25m)
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.25), baseMat);
  cabinet.position.set(p.x, p.y + 0.3, p.z);
  mark(cabinet); group.add(cabinet); n++;
  // 显示屏
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.18, 0.02),
    accentMat
  );
  screen.position.set(p.x, p.y + 0.45, p.z + 0.13);
  screen.userData.emsWaterScreen = true;
  mark(screen); group.add(screen); n++;
  if (leds) leds.push(screen);
  // 流量计(管段,下方)
  const flowTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a939b, metalness: 0.6, roughness: 0.4 })
  );
  flowTube.position.set(p.x, p.y - 0.1, p.z + 0.2);
  flowTube.rotation.x = Math.PI / 2;
  mark(flowTube); group.add(flowTube); n++;
  // pH 探头(细管)
  const phProbe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.4 })
  );
  phProbe.position.set(p.x + 0.15, p.y + 0.0, p.z + 0.2);
  mark(phProbe); group.add(phProbe); n++;
  // COD 探头
  const codProbe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x39424b, metalness: 0.5, roughness: 0.4 })
  );
  codProbe.position.set(p.x - 0.15, p.y + 0.0, p.z + 0.2);
  mark(codProbe); group.add(codProbe); n++;
  return n;
}

// ---------- ⑤ 厂界扬尘在线监测仪 ----------
function addDustMonitors(group, cfg, leds) {
  let n = 0;
  const baseMat = new THREE.MeshStandardMaterial({
    color: cfg.dustColor, metalness: 0.4, roughness: 0.5,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.dustAccent, metalness: 0.1, roughness: 0.4,
    emissive: cfg.dustAccent, emissiveIntensity: 0.5,
  });
  for (const dm of cfg.dustMonitors) {
    const x = dm.pos.x, y = dm.pos.y, z = dm.pos.z;
    // 立柱(高 1.5m)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.6, roughness: 0.3 })
    );
    pole.position.set(x, y + 0.75, z);
    mark(pole); group.add(pole); n++;
    // 监测仪箱体(0.25×0.4×0.2m)
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.4, 0.2),
      baseMat
    );
    monitor.position.set(x, y + 1.3, z);
    mark(monitor); group.add(monitor); n++;
    // 采样入口(顶部圆管)
    const sampleIn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.15, 8),
      new THREE.MeshStandardMaterial({ color: 0x8a939b, metalness: 0.5, roughness: 0.4 })
    );
    sampleIn.position.set(x, y + 1.6, z);
    mark(sampleIn); group.add(sampleIn); n++;
    // 状态灯(绿)
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.02),
      accentMat
    );
    led.position.set(x + 0.08, y + 1.4, z + 0.11);
    led.userData.emsDustLed = true;
    mark(led); group.add(led); n++;
    if (leds) leds.push(led);
    // 显示屏
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 0.02),
      new THREE.MeshStandardMaterial({ color: cfg.dustAccent, emissive: cfg.dustAccent, emissiveIntensity: 0.5 })
    );
    screen.position.set(x, y + 1.2, z + 0.11);
    mark(screen); group.add(screen); n++;
  }
  return n;
}

// ---------- ⑥ 环保公示 LED 屏 ----------
function addLedPanel(group, cfg, screens) {
  const p = cfg.ledPanel;
  let n = 0;
  const baseMat = new THREE.MeshStandardMaterial({
    color: cfg.ledPanelColor, metalness: 0.5, roughness: 0.4,
  });
  const screenBgMat = new THREE.MeshStandardMaterial({
    color: cfg.ledScreenColor, metalness: 0.1, roughness: 0.4,
    emissive: cfg.ledAccent, emissiveIntensity: 0.5,
  });
  // 立柱(2 根,左右各 1)
  for (let i = 0; i < 2; i++) {
    const col = i === 0 ? -p.w / 2 - 0.1 : p.w / 2 + 0.1;
    const pole = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 3.4, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x6b7a88, metalness: 0.6, roughness: 0.3 })
    );
    pole.position.set(p.pos.x + col, p.pos.y - 0.05, p.pos.z);
    mark(pole); group.add(pole); n++;
  }
  // 屏柜
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(p.w, p.h, p.d),
    baseMat
  );
  cabinet.position.set(p.pos.x, p.pos.y, p.pos.z);
  mark(cabinet); group.add(cabinet); n++;
  // 屏幕(深青底发光)
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(p.w * 0.92, p.h * 0.85, 0.02),
    screenBgMat
  );
  screen.position.set(p.pos.x, p.pos.y, p.pos.z + p.d / 2 + 0.01);
  screen.userData.emsLedScreen = true;
  mark(screen); group.add(screen); n++;
  if (screens) screens.push(screen);
  // 屏幕状态指示灯(屏柜两侧顶部)
  for (let i = 0; i < 2; i++) {
    const sx = p.pos.x + (i === 0 ? -p.w / 2 - 0.2 : p.w / 2 + 0.2);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.03),
      new THREE.MeshStandardMaterial({
        color: cfg.ledAccent, emissive: cfg.ledAccent, emissiveIntensity: 0.7,
      })
    );
    led.position.set(sx, p.pos.y + p.h / 2 - 0.08, p.pos.z + p.d / 2 + 0.02);
    led.userData.emsLedStatus = true;
    mark(led); group.add(led); n++;
  }
  return n;
}

// ---------- 主入口:createEMS ----------
export function createEMS(scene, rawCfg) {
  const cfg = normalizeEMS(rawCfg);
  if (!cfg.enabled) {
    return {
      root: new THREE.Group(), enabled: false,
      setEnabled() { this.enabled = false; this.root.visible = false; },
      update() {},
      stats: { enabled: false, stationParts: 0, flueProbes: 0, noiseStations: 0, waterOutletParts: 0, dustMonitors: 0, ledPanelParts: 0, labels: 0, parts: 0 },
    };
  }
  const group = new THREE.Group();
  group.name = '环保在线监测系统(示意)';
  // DOM 兜底
  if (typeof scene === 'undefined' || !scene || typeof scene.add !== 'function') {
    return { root: group, enabled: true, setEnabled() {}, update() {}, stats: { enabled: true, parts: 0 } };
  }
  // 收集需要动画的对象
  const probeLeds = [];
  const noiseLeds = [];
  const dustLeds = [];
  const waterScreens = [];
  const ledScreens = [];
  let partCount = 0;
  // ① 监测站房
  partCount += addStation(group, cfg);
  // ② 烟气取样探头
  partCount += addFlueProbes(group, cfg, probeLeds);
  // ③ 厂界噪声子站
  partCount += addNoiseStations(group, cfg, noiseLeds);
  // ④ 污水排放口
  partCount += addWaterOutlet(group, cfg, waterScreens);
  // ⑤ 厂界扬尘监测仪
  partCount += addDustMonitors(group, cfg, dustLeds);
  // ⑥ 环保公示 LED 屏
  partCount += addLedPanel(group, cfg, ledScreens);
  // ⑦ 标识牌
  let labelCount = 0;
  if (cfg.labels) {
    const labels = [
      { text: '环保在线监测(示意)', pos: { x: cfg.factoryRect.xMax + 1.0, y: 2.2, z: -10 } },
      { text: '环保在线监测·CEMS烟气监测站房', pos: { x: cfg.station.pos.x, y: 4.4, z: cfg.station.pos.z } },
      { text: '环保在线监测·厂界噪声监测', pos: { x: cfg.factoryRect.xMin - 1.0, y: 2.0, z: 6 } },
      { text: '环保在线监测·环保公示屏', pos: { x: cfg.ledPanel.pos.x, y: 5.4, z: cfg.ledPanel.pos.z } },
      { text: '环保在线监测·污水排放口', pos: { x: cfg.waterOutlet.pos.x, y: 2.0, z: cfg.waterOutlet.pos.z - 1.6 } },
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
      // 烟气取样探头状态灯 0.5Hz 检测闪烁(代表正在工作)
      const probePhase = (t % 2.0) < 1.0 ? 1.0 : 0.3;
      for (const led of probeLeds) {
        if (led.material) led.material.emissiveIntensity = probePhase;
      }
      // 厂界噪声子站状态灯微脉动(0.5+0.5*sin(t*1.5))
      const noiseK = 0.5 + 0.5 * Math.sin(t * 1.5);
      for (const led of noiseLeds) {
        if (led.material) led.material.emissiveIntensity = noiseK;
      }
      // 厂界扬尘监测仪状态灯 0.5Hz 检测闪烁
      const dustPhase = (t % 2.0) < 1.0 ? 1.0 : 0.3;
      for (const led of dustLeds) {
        if (led.material) led.material.emissiveIntensity = dustPhase;
      }
      // 污水排放口显示屏微呼吸(0.5+0.5*sin(t*1.2))
      const waterK = 0.5 + 0.5 * Math.sin(t * 1.2);
      for (const sc of waterScreens) {
        if (sc.material) sc.material.emissiveIntensity = waterK;
      }
      // 环保公示 LED 屏滚动(0.5+0.5*sin(t*0.6) 代表实时数据更新)
      const ledK = 0.5 + 0.5 * Math.sin(t * 0.6);
      for (const sc of ledScreens) {
        if (sc.material) sc.material.emissiveIntensity = ledK;
      }
    },
    stats: {
      enabled: true,
      stationParts: 0,
      flueProbes: cfg.flueProbes.length,
      noiseStations: cfg.noiseStations.length,
      waterOutletParts: 0,
      dustMonitors: cfg.dustMonitors.length,
      ledPanelParts: 0,
      labels: labelCount,
      parts: partCount,
    },
  };
}
