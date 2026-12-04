// 钢化玻璃均质炉(T-099):钢化玻璃 HST 热浸处理设备(消除自爆隐患)
// 组成:① 炉体(集装箱式箱体:基座 + 外壳 + 加强筋 + 顶部热风循环风机×4
//        + 端头炉门洞,内胆不锈钢口沿代表内壁内胆 + 硅酸铝保温层);
//      ② 电动平移炉门(端头,向 +X 滑开;门板带观察窗×2(耐热玻璃视孔,
//        暖光自发光窥见炉内),上方门导轨 + 门架);
//      ③ 玻璃装载车(沿地面轨道进出炉:轨道自炉门向西延伸出装车位,
//        车架 + 5° A 形支架 + 竖立钢化玻璃×3(片间石棉盘根间隔),
//        车轮×4 随车行走);
//      ④ 电控柜(炉体南侧:10.4" 彩屏 + 温控数显 + 三色信号灯);
//      ⑤ 去品牌化铭牌"钢化玻璃均质炉 · HST";
//      ⑥ 顶部维修平台(屋顶走道环 + 周边防护栏,中心留空给顶部风机风道);
//      ⑦ 检修爬梯(固定,南侧外接走道,便于风机/加热系统维护)。
// 去品牌化:参考行业主流钢化玻璃均质炉(新意高/凯来等"集装箱式整体
//      结构 + 玻璃装载车 5° A 形支架 + 炉门观察窗"形态),不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):joints.door 门板(向 +X 平移)、
//      joints.cart 装载车(沿 X 进出炉)、joints.fans 顶部风机叶轮×4(旋转)、
//      joints.glass 车上竖立玻璃、joints.glow 炉内辉光(热浸相位点亮)。
//      顶部维修平台/爬梯为固定附属结构(真实均质炉标配安全维护设施),无活动关节。
import * as THREE from 'three';
import { HSTFURNACE } from '../../config/equipment-config.js';
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const d = HSTFURNACE;
  return {
    body: new THREE.MeshStandardMaterial({ color: d.body.color, metalness: 0.55, roughness: 0.5 }),
    inner: new THREE.MeshStandardMaterial({ color: d.body.inner, metalness: 0.8, roughness: 0.28 }),
    trim: new THREE.MeshStandardMaterial({ color: d.body.trim, metalness: 0.6, roughness: 0.45 }),
    door: new THREE.MeshStandardMaterial({ color: d.door.color, metalness: 0.55, roughness: 0.5 }),
    rail: new THREE.MeshStandardMaterial({ color: d.door.rail, metalness: 0.75, roughness: 0.3 }),
    cartFrame: new THREE.MeshStandardMaterial({ color: d.cart.frame, metalness: 0.6, roughness: 0.45 }),
    wheel: new THREE.MeshStandardMaterial({ color: d.cart.wheel, roughness: 0.9 }),
    pad: new THREE.MeshStandardMaterial({ color: d.cart.pad, roughness: 0.85 }),
    spacer: new THREE.MeshStandardMaterial({ color: d.cart.spacer, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: d.cart.glass,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    panel: new THREE.MeshStandardMaterial({ color: d.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: d.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    fanBox: new THREE.MeshStandardMaterial({ color: d.fan.color, metalness: 0.6, roughness: 0.45 }),
    blade: new THREE.MeshStandardMaterial({ color: d.fan.blade, metalness: 0.75, roughness: 0.3 }),
    // 观察窗耐热玻璃(自发光:热浸时暖光窥见炉内;灯色由 glow 材质驱动)
    viewGlass: new THREE.MeshStandardMaterial({
      color: 0x33251c,
      emissive: d.glow.color,
      emissiveIntensity: 0.15,
      transparent: true,
      opacity: 0.75,
      roughness: 0.2,
      metalness: 0.1,
    }),
  };
}

// ---------- ① 炉体(集装箱式箱体 + 基座 + 加强筋 + 顶部风机凸台) ----------
// 返回 { fans: 风机叶轮组 } 供动画驱动(热浸段高速旋转)
function addBody(group, mats) {
  const b = HSTFURNACE.body;
  const f = HSTFURNACE.fan;
  const g = new THREE.Group();
  g.name = '均质炉炉体(集装箱式)';

  const topY = b.bottomY + b.h; // 炉顶高
  const cy = b.bottomY + b.h / 2;

  // 基座(底部钢架,垫起炉体)
  const base = mesh(new THREE.BoxGeometry(b.len + 0.3, b.bottomY, b.wid + 0.3), mats.trim, { receiveShadow: true });
  base.position.set(0, b.bottomY / 2, 0);
  g.add(base);
  // 炉体四角角件(集装箱角块,去品牌化深灰)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const corner = mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mats.trim);
    corner.position.set(sx * (b.len / 2 - 0.08), topY - 0.08, sz * (b.wid / 2 - 0.08));
    g.add(corner);
  }
  // 外壳(四壁 + 顶板;西端留炉门洞,由②炉门覆盖)
  const north = mesh(new THREE.BoxGeometry(b.len, b.h, b.wall), mats.body, { receiveShadow: true });
  north.position.set(0, cy, b.wid / 2 - b.wall / 2);
  g.add(north);
  const south = north.clone();
  south.position.z = -(b.wid / 2 - b.wall / 2);
  g.add(south);
  const east = mesh(new THREE.BoxGeometry(b.wall, b.h, b.wid - b.wall * 2), mats.body, { receiveShadow: true });
  east.position.set(b.len / 2 - b.wall / 2, cy, 0);
  g.add(east);
  const westTop = mesh(new THREE.BoxGeometry(b.wall, b.h - HSTFURNACE.door.h, b.wid - b.wall * 2), mats.body);
  westTop.position.set(-(b.len / 2 - b.wall / 2), cy + HSTFURNACE.door.h / 2 - (b.h - HSTFURNACE.door.h) / 2 + HSTFURNACE.door.h, 0);
  westTop.position.y = b.bottomY + HSTFURNACE.door.h + (b.h - HSTFURNACE.door.h) / 2;
  g.add(westTop);
  const top = mesh(new THREE.BoxGeometry(b.len - b.wall * 2, b.wall, b.wid - b.wall * 2), mats.body, { receiveShadow: true });
  top.position.set(0, topY + b.wall / 2, 0);
  g.add(top);
  // 外壳横向加强筋(集装箱瓦楞/加强,沿高均匀排布,两侧面)
  for (const [sx, sz] of [[-1, 0.5], [1, 0.5], [-1, -0.5], [1, -0.5]]) {
    for (let i = 1; i <= 3; i++) {
      const rib = mesh(new THREE.BoxGeometry(b.len - b.wall, 0.05, 0.05), mats.trim);
      rib.position.set(0, b.bottomY + (b.h * i) / 4, sz * b.wid);
      g.add(rib);
    }
  }
  // 内胆口沿(炉门洞一圈不锈钢亮圈,代表不锈钢内胆 + 保温层剖面)
  const jamb = mesh(new THREE.BoxGeometry(0.1, HSTFURNACE.door.h, 0.12), mats.inner);
  jamb.position.set(-(b.len / 2) + 0.06, b.bottomY + HSTFURNACE.door.h / 2, -(HSTFURNACE.door.w / 2 - 0.06));
  g.add(jamb);
  const jamb2 = jamb.clone();
  jamb2.position.z = HSTFURNACE.door.w / 2 - 0.06;
  g.add(jamb2);
  const lintel = mesh(new THREE.BoxGeometry(0.1, 0.12, HSTFURNACE.door.w), mats.inner);
  lintel.position.set(-(b.len / 2) + 0.06, b.bottomY + HSTFURNACE.door.h + 0.06, 0);
  g.add(lintel);
  // 门洞内壁(保温层深色剖面,热浸时辉光点亮)
  const innerWall = mesh(new THREE.BoxGeometry(0.06, HSTFURNACE.door.h, HSTFURNACE.door.w), mats.screen);
  innerWall.name = '炉内保温壁(观察窗可见)';
  innerWall.position.set(-(b.len / 2) + 0.2, b.bottomY + HSTFURNACE.door.h / 2, 0);
  g.add(innerWall);

  // 顶部热风循环风机(4 区凸台,叶轮在箱内;顶部电机随叶轮旋转示意运行)
  const fans = [];
  for (let i = 0; i < f.cols; i++) {
    const fx = f.startX + i * f.gap;
    const box = mesh(new THREE.BoxGeometry(f.boxW, f.boxH, f.boxW), mats.fanBox, { receiveShadow: true });
    box.position.set(fx, topY + f.boxH / 2, 0);
    g.add(box);
    // 顶部电机外壳(静止,仅造型;轴流风机本体在箱内,箱外只见电机罩)
    const drum = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 10), mats.blade);
    drum.name = '热风循环风机(顶部)';
    drum.position.set(fx, topY + f.boxH + 0.06, 0);
    g.add(drum);
    // 叶轮(3 桨叶,绕 Y 旋转)——
    //   T-195 整改:原桨叶用 rotation.z 均布 + translateY,盘面落在 **XY 平面**
    //   (真轴 Z = 沿炉长方向横吹),而主循环按 rotation.y 驱动 ⇒ 轴/驱动不匹配,
    //   视觉上叶轮会侧翻。顶部热风循环风机的正确形态是"盘面水平(XZ)、
    //   沿 Y 轴向下送风",故改为:臂绕 Y 均布 + 叶片沿局部 Z(径向)外移 + 绕
    //   局部 X 的安装角倾斜(压风向下)。
    const impeller = new THREE.Group();
    impeller.name = '风机叶轮';
    impeller.position.set(fx, topY + f.boxH / 2, 0);
    // 轮毂(叶片根部汇集的短圆柱,轴沿 Y)
    const hub = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10), mats.blade, { castShadow: false });
    impeller.add(hub);
    const pitch = Number.isFinite(f.pitch) ? f.pitch : 0.42; // 叶片安装角(约 24°)
    for (let k = 0; k < 3; k++) {
      const arm = new THREE.Group(); // 均布臂:只负责绕 Y 转到第 k 个方位
      arm.rotation.y = (k * Math.PI * 2) / 3;
      // 叶片:局部 Z = 径向(长 f.r),X = 弦向(切向宽),Y = 板厚(最薄)
      const blade = mesh(new THREE.BoxGeometry(f.boxW * 0.42, 0.05, f.r), mats.blade, { castShadow: false });
      blade.rotation.x = pitch; // 绕径向轴倾斜 → 旋转时向下压风
      blade.position.set(0, 0, f.r / 2); // 沿臂径向(Z)外移,叶根 0 → 叶尖 f.r
      arm.add(blade);
      impeller.add(arm);
    }
    g.add(impeller);
    fans.push(impeller);
  }

  group.add(g);
  return fans;
}

// ---------- ② 电动平移炉门(端头,向 +X 滑开;观察窗×2 监测自爆) ----------
// 返回 { door: 门板组(position.x 平移), glow: 观察窗发光材质引用 }
function addDoor(group, mats) {
  const b = HSTFURNACE.body;
  const d = HSTFURNACE.door;
  const g = new THREE.Group();
  g.name = '电动平移炉门(端头)';

  // 门导轨(炉门洞上方,不锈钢)
  const rail = mesh(new THREE.BoxGeometry(0.8, 0.12, 0.3), mats.rail);
  rail.position.set(d.x + 0.35, b.bottomY + d.h + 0.22, 0);
  g.add(rail);
  // 门架端柱(导轨两端支托)
  for (const sx of [d.x - 0.2, d.x + 0.9]) {
    const post = mesh(new THREE.BoxGeometry(0.1, b.bottomY + d.h + 0.34, 0.14), mats.trim);
    post.position.set(sx, (b.bottomY + d.h + 0.34) / 2, 0);
    g.add(post);
  }
  // 门板组(向 +X 平移开/关)
  // ⚠ 2026-12-02 U-18a 修位移双计:门板及其附件的局部坐标一律以**门组原点**为基准(0),
  //   门组本身由 main.js 写 `position.x = d.x + doorOpen·travel`。改前各附件局部坐标又写
  //   了一次 `d.x`(=−3.6)⇒ 门板相对炉门口再西移 3.6m(实机实测门板 x[2.2,4.4] 悬在
  //   炉体西侧 3.6m 外,既挡住取放通道又不盖炉门口),基线也因此登记成一条 5.05m 宽的
  //   "炉门行程包络"。
  const door = new THREE.Group();
  door.name = '炉门(平移开闭)';
  door.position.x = d.x; // 初始(关门)位:门组原点落在炉门口
  const plate = mesh(new THREE.BoxGeometry(d.w, d.h, 0.09), mats.door, { receiveShadow: true });
  plate.position.set(0, b.bottomY + d.h / 2, 0);
  door.add(plate);
  // 门板保温层剖面(门缘,硅酸铝保温示意)
  const edge = mesh(new THREE.BoxGeometry(0.1, d.h, 0.03), mats.spacer);
  edge.position.set(-d.w / 2 + 0.05, b.bottomY + d.h / 2, 0.055);
  door.add(edge);
  // 观察窗×2(耐热玻璃视孔,暖光自发光窥见炉内;均质时点亮)
  // 水平排列于门板中上部(监测玻璃自爆的真实均质炉标配)
  for (const side of [-1, 1]) {
    const frame = mesh(new THREE.BoxGeometry(0.06, d.glassH + 0.08, d.glassW + 0.08), mats.rail);
    frame.position.set(side * 0.45, b.bottomY + d.h * 0.62, side * (d.w / 4));
    door.add(frame);
    const glass = mesh(new THREE.BoxGeometry(0.05, d.glassH, d.glassW), mats.viewGlass, { castShadow: false });
    glass.name = '观察窗(耐热玻璃)';
    glass.position.set(side * 0.45 + 0.001, b.bottomY + d.h * 0.62, side * (d.w / 4));
    door.add(glass);
  }
  // 门把手(拉手示意)
  const handle = mesh(new THREE.BoxGeometry(0.04, 0.4, 0.05), mats.rail);
  handle.position.set(-d.w / 2 + 0.12, b.bottomY + d.h * 0.5, 0.1);
  door.add(handle);

  g.add(door);
  group.add(g);
  return { door, glow: mats.viewGlass };
}

// ---------- ③ 玻璃装载车(轨道 + 车架 + 5° A 形支架 + 竖立玻璃) ----------
// 返回 { cart: 车组(position.x 进出炉), glass: 车上玻璃组 }
function addCart(group, mats) {
  const b = HSTFURNACE.body;
  const c = HSTFURNACE.cart;
  const g = new THREE.Group();
  g.name = '玻璃装载车(轨道进出)';

  // 地面轨道(自炉门向西延伸出装车位,支脚支撑)
  const railLen = b.len / 2 + 2.4;
  for (const sz of [-0.9, 0.9]) {
    const rail = mesh(new THREE.BoxGeometry(railLen, 0.06, 0.07), mats.rail, { receiveShadow: true });
    rail.position.set(-(railLen / 2 - 1.2), 0.05, sz);
    g.add(rail);
    for (let i = 0; i < 4; i++) {
      const tie = mesh(new THREE.BoxGeometry(0.06, 0.03, 1.9), mats.trim);
      tie.position.set(-1.2 + i * 2.4, 0.02, 0);
      g.add(tie);
    }
  }

  // 车组(沿 X 平移:装车位 xLoad ↔ 炉内位 xIn)
  const cart = new THREE.Group();
  cart.name = '装载车(沿 X 进出炉)';
  // 车架(平板 + 侧框)
  const deck = mesh(new THREE.BoxGeometry(1.5, 0.08, c.w), mats.cartFrame, { receiveShadow: true });
  deck.position.set(0, c.h, 0);
  cart.add(deck);
  for (const sx of [-0.7, 0.7]) {
    const rim = mesh(new THREE.BoxGeometry(0.06, 0.1, c.w), mats.cartFrame);
    rim.position.set(sx, c.h + 0.09, 0);
    cart.add(rim);
  }
  // 车轮×4(随车行走)
  for (const [sx, sz] of [[-0.6, -0.75], [0.6, -0.75], [-0.6, 0.75], [0.6, 0.75]]) {
    const wheel = mesh(new THREE.CylinderGeometry(c.wheelR, c.wheelR, 0.06, 12), mats.wheel, { castShadow: false });
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(sx, c.wheelR, sz);
    cart.add(wheel);
  }
  // 5° A 形支架(两斜腿托架,玻璃竖立靠放)
  const aTop = c.h + 0.2;
  for (const sz of [-0.55, 0.55]) {
    const legLen = Math.hypot(c.glassH * 0.55, 0.2);
    const leg = mesh(new THREE.BoxGeometry(0.06, legLen, 0.06), mats.cartFrame);
    leg.position.set(0, aTop + c.glassH * 0.28, sz + 0.05);
    leg.rotation.x = Math.atan2(0.2, c.glassH * 0.55) * 0; // 竖直微倾(简化竖直托架)
    leg.rotation.z = c.lean; // A 形斜角(5°,两斜腿收拢)
    leg.position.z = sz + (c.lean * 0.6);
    cart.add(leg);
  }
  // 托垫(玻璃底部支撑)
  const pad = mesh(new THREE.BoxGeometry(0.9, 0.05, 0.16), mats.pad);
  pad.position.set(0, aTop - 0.02, 0);
  cart.add(pad);
  // 顶部横梁(两斜腿顶端相连)
  const tie = mesh(new THREE.BoxGeometry(0.06, 0.06, 1.1), mats.cartFrame);
  tie.position.set(0, aTop + c.glassH * 0.62, 0);
  cart.add(tie);

  // 车上竖立钢化玻璃(片间石棉盘根间隔,靠 A 支架)
  const glass = new THREE.Group();
  glass.name = '车上竖立钢化玻璃(待均质)';
  for (let i = 0; i < c.glassCount; i++) {
    const sheet = mesh(new THREE.BoxGeometry(c.glassT, c.glassH, 0.9), mats.glass, { castShadow: false });
    const gz = (i - (c.glassCount - 1) / 2) * 0.34;
    sheet.position.set(0, aTop + c.glassH / 2, gz);
    sheet.rotation.x = c.lean; // 顶部向支架靠拢(5°)
    glass.add(sheet);
    if (i < c.glassCount - 1) {
      const spacer = mesh(new THREE.BoxGeometry(0.03, c.glassH * 0.7, 0.02), mats.spacer, { castShadow: false });
      spacer.position.set(0, aTop + c.glassH * 0.55, gz + 0.17);
      glass.add(spacer);
    }
  }
  cart.add(glass);

  g.add(cart);
  group.add(g);
  return { cart, glass };
}

// ---------- ④ 电控柜(柜体 + 10.4" 彩屏 + 温控数显 + 三色信号灯) ----------
function addCabinet(group, mats) {
  const c = HSTFURNACE.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜(彩屏温控)';

  const box = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel);
  box.position.set(c.x, c.h / 2, c.z);
  g.add(box);

  // 10.4" 彩屏(温度曲线画面,自发光模拟点亮)
  const screen = mesh(new THREE.BoxGeometry(0.02, 0.3, 0.42), mats.screen);
  screen.position.set(c.x + c.w / 2 + 0.011, c.h * 0.72, c.z);
  g.add(screen);
  // 温控数显(黑底绿字,温度随热浸相位变化)
  const disp = mesh(new THREE.BoxGeometry(0.02, 0.16, 0.24), new THREE.MeshStandardMaterial({
    color: 0x0c1a12,
    emissive: 0x2fae5e,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  }));
  disp.position.set(c.x + c.w / 2 + 0.011, c.h * 0.42, c.z);
  g.add(disp);

  c.tower.forEach((color, i) => {
    const lamp = mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 }),
    );
    lamp.position.set(c.x, c.h + 0.1 + i * 0.09, c.z);
    g.add(lamp);
  });

  group.add(g);
}

// ---------- ⑤ 去品牌化铭牌(炉体南壁,面朝南参观方向) ----------
function addSign(group, mats) {
  const b = HSTFURNACE.body;
  const g = new THREE.Group();
  g.name = '铭牌(去品牌化)';

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b2530';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ff9a3c'; // 主题橙条(顶部)
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillStyle = '#e8eef4';
  ctx.font = 'bold 44px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('钢化玻璃均质炉 · HST', 256, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  const sign = mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  sign.position.set(0, b.bottomY + 2.2, -(b.wid / 2) - 0.02);
  sign.rotation.y = Math.PI; // 面朝 +Z(南,参观方向)
  g.add(sign);

  group.add(g);
}

// ---------- ⑥ 顶部维修平台(走道环 + 周边防护栏) ----------
// 真实均质炉标配:顶部检修平台 + 防护栏(便于风机/加热系统维护),
// 中心留空给顶部热风循环风机/风道,走道仅沿屋顶边环布,不遮挡风机。
function addRoof(group, mats) {
  const b = HSTFURNACE.body;
  const r = HSTFURNACE.roof;
  const topY = b.bottomY + b.h;       // 炉顶板上沿
  const deckY = topY + r.deckRise;    // 走道板面高
  const g = new THREE.Group();
  g.name = '顶部维修平台(走道+防护栏)';
  const steel = mats.rail;            // 不锈钢栏杆
  const deckMat = mats.trim;          // 走道钢灰

  const halfL = b.len / 2 - 0.1;
  const halfW = b.wid / 2 - 0.1;
  const stripW = r.walkGap;
  // 走道环(4 条边,中心留空给风机风道)
  const strip = (w, d, x, z) => {
    const s = mesh(new THREE.BoxGeometry(w, r.deckH, d), deckMat, { receiveShadow: true });
    s.position.set(x, deckY - r.deckH / 2, z);
    g.add(s);
  };
  strip(b.len - 0.2, stripW, 0, halfW - stripW / 2);
  strip(b.len - 0.2, stripW, 0, -(halfW - stripW / 2));
  strip(stripW, b.wid - 2 * stripW, halfL - stripW / 2, 0);
  strip(stripW, b.wid - 2 * stripW, -(halfL - stripW / 2), 0);

  // 防护栏:走道外缘立柱 + 顶/中横杆(四边)
  const railTop = deckY + r.railH;
  const railMid = deckY + r.railH * 0.5;
  const posts = [];
  for (let x = -halfL; x <= halfL + 1e-3; x += r.postGap) posts.push(x);
  if (posts.length === 0 || Math.abs(posts[posts.length - 1] - halfL) > 1e-2) posts.push(halfL);
  const postZs = [];
  for (let z = -halfW; z <= halfW + 1e-3; z += r.postGap) postZs.push(z);
  if (postZs.length === 0 || Math.abs(postZs[postZs.length - 1] - halfW) > 1e-2) postZs.push(halfW);
  const addPost = (x, z) => {
    const p = mesh(new THREE.CylinderGeometry(r.postR, r.postR, r.railH, 8), steel);
    p.position.set(x, deckY + r.railH / 2, z);
    g.add(p);
  };
  posts.forEach((x) => { addPost(x, halfW); addPost(x, -halfW); });
  postZs.forEach((z) => { addPost(halfL, z); addPost(-halfL, z); });
  // 横杆(顶杆 + 中杆,四边)
  const bar = (w, d, x, z) => {
    const m = mesh(new THREE.BoxGeometry(w, r.postR * 1.5, d), steel);
    m.position.set(x, railTop, z); g.add(m);
    const m2 = m.clone(); m2.position.y = railMid; g.add(m2);
  };
  bar(b.len - 0.2, r.postR, 0, halfW);
  bar(b.len - 0.2, r.postR, 0, -halfW);
  bar(r.postR, b.wid - 0.2, halfL, 0);
  bar(r.postR, b.wid - 0.2, -halfL, 0);

  group.add(g);
  return { deckY };
}

// ---------- ⑦ 检修爬梯(固定,南侧外接走道) ----------
// 固定直爬梯:两侧边梁 + 踏棍,自地面直达屋顶走道;落点位于走道南缘,
// 避开南侧铭牌与西侧炉门,便于维护人员上下风机/加热系统。
function addLadder(group, mats, deckY) {
  const b = HSTFURNACE.body;
  const r = HSTFURNACE.roof.ladder;
  const g = new THREE.Group();
  g.name = '检修爬梯(固定)';
  const steel = mats.rail;
  const lx = -2.4;                     // 南侧偏西(避开铭牌 x∈[-1.6,1.6] 与炉门)
  const lz = -(b.wid / 2) - r.zOff;    // 炉体南侧外缘
  const topYf = deckY + 0.05;
  const h = topYf;                     // 自地面到走道面
  // 两侧边梁
  for (const dz of [-r.railGap / 2, r.railGap / 2]) {
    const railM = mesh(new THREE.BoxGeometry(0.05, h, 0.05), steel);
    railM.position.set(lx, h / 2, lz + dz);
    g.add(railM);
  }
  // 踏棍
  for (let y = r.rungGap; y < h - 0.05; y += r.rungGap) {
    const rung = mesh(new THREE.CylinderGeometry(r.rungR, r.rungR, r.railGap, 8), steel);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(lx, y, lz);
    g.add(rung);
  }
  // 顶部落脚平台(接走道南缘)
  const land = mesh(new THREE.BoxGeometry(0.45, 0.05, r.railGap + 0.3), mats.trim);
  land.position.set(lx, deckY - 0.02, lz + r.railGap / 2 + 0.05);
  g.add(land);

  group.add(g);
}

// ---------- 均质节拍纯函数(T-099,node 可测零 THREE) ----------
// 输入仿真时间 t(秒)与节拍配置,输出均质作业循环的驱动量:
//   doorOpen 炉门开度 0..1(0 关闭 / 1 全开,向 +X 平移)
//   cartX 装载车位置(装车位 → 炉内位,随门开合进出)
//   heat 热浸相位 0..1(0 冷态 / 1 满热,炉内辉光 + 温度爬升)
//   fanSpeed 风机转速倍率(热浸段高速,其余低速待机)
// 节拍语义(真实均质作业):开门+拉车(openF:门开、车从炉内拉出到
//   装车位)→ 装车位静置(loadF:装载示意,门开车停)→ 推车入炉
//   (inF:车推入炉内)→ 关门(closeF:门关)→ 热浸保温(heatF:炉内
//   辉光峰值 + 风机高速 + 温度爬升 280→300℃)→ 下一循环。
// 非法/退化节拍配置防御:cycleDur 非有限或 ≤0 回退默认周期;各段
//   比例非有限或 ≤0 回退默认值;t 非有限 → 0(相位起点)零 NaN。
export function hstCycle(t, idle = HSTFURNACE.idle) {
  const def = HSTFURNACE.idle;
  const num = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const cd = num(idle.cycleDur, def.cycleDur);
  const openF = num(idle.openF, def.openF);
  const loadF = num(idle.loadF, def.loadF);
  const inF = num(idle.inF, def.inF);
  const closeF = num(idle.closeF, def.closeF);
  const heatF = num(idle.heatF, def.heatF);
  const tt = Number.isFinite(t) ? t : 0;
  const ph = (tt / cd) % 1; // 循环相位 0..1
  // 各段内线性相位(smoothstep 缓动,无跳变)
  const seg = (p0, p1) => {
    const x = Math.min(Math.max((ph - p0) / Math.max(p1 - p0, 1e-6), 0), 1);
    return x * x * (3 - 2 * x); // smoothstep
  };
  // 炉门开度:开门段 0→1(0..openF),保持开(openF..inF 装车/推入),
  //   关门段 1→0(inF..closeF),关闭保持(closeF..1 热浸保温)
  const doorOpen =
    ph <= openF ? seg(0, openF) :
    ph < inF ? 1 :
    ph < closeF ? 1 - seg(inF, closeF) : 0;
  // 装载车:开门段随门拉出(0 炉内 → 1 装车位),装车段保持装车位
  //   (openF..loadF),推入段推回炉内(1 → 0,loadF..inF),后保持炉内
  const cartPos =
    ph <= openF ? seg(0, openF) :
    ph < loadF ? 1 :
    ph < inF ? 1 - seg(loadF, inF) : 0;
  // 热浸相位:关门后开始升温,heatF 达峰值保持
  const heat = ph >= closeF ? seg(closeF, heatF) : 0;
  // 风机转速倍率:热浸段随 heat 提升,其余低速待机
  const fanSpeed = ph >= closeF ? 0.35 + 0.65 * heat : 0.35;
  return { doorOpen, cartPos, heat, fanSpeed, phase: ph };
}

// ---------- 入口:构建钢化玻璃均质炉 ----------
export function createHstFurnace(scene) {
  const d = HSTFURNACE;
  const root = new THREE.Group();
  root.name = '钢化玻璃均质炉';
  const mats = createMaterials();

  const fans = addBody(root, mats);
  const { door, glow } = addDoor(root, mats);
  const { cart, glass } = addCart(root, mats);
  addCabinet(root, mats);
  addSign(root, mats);
  const { deckY } = addRoof(root, mats);
  addLadder(root, mats, deckY);

  // S3 建模真实性:操作侧附件(真实均质炉 100% 配备,缺了像"设备自己在跑没人管")
  // 落位炉体南侧(相对坐标,见 HSTFURNACE.operator;北侧为南主干道)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '均质炉', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '均质炉', ...oc });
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
      door, // 门板(向 +X 平移开/关)
      cart, // 装载车(沿 X 进出炉)
      fans, // 顶部风机叶轮×4(热浸段高速旋转)
      glass, // 车上竖立玻璃
      glow, // 观察窗发光材质(热浸辉光)
    },
  };
}
