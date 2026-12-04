// 激光导航 AGV(T-019 + T-028):全厂物流搬运车(去品牌化)
// 组成:① 焊接车体(工业蓝灰烤漆 + 顶盖 + 前后端安全黄警示条 +
//         前端黑色橡胶安全触边 + 两侧车号铭牌);
//      ② 旋转激光雷达(T-028 升级:车头顶部立式雷达筒 + 筒身竖向透光窗×3 +
//         顶部旋转扫描头 + 绿色激光扫描束,持续旋转扫射,激光导航定位);
//      ③ 前部门架 + 升降货叉(两叉沿 X 前伸,叉架沿门架导轨升降;
//         MP-17:货叉根部横置**间距调节丝杠**(丝杠 + 双导杆 + 驱动电机 + 螺母滑块,
//         按托盘开档微调双叉跨距);
//         负载 = 川字木托盘(T-028)+ 玻璃片垛(纸垫分隔 + L 形端部护角 +
//         垛顶护板)+ 前缘立式玻璃挡架(T-028,防玻璃前滑));
//      ④ 后部三色指示灯柱(绿/黄/红)+ 前端蓝色运行灯(自发光);
//      ⑤ 驱动轮×2(T-028 升级:中置驱动单元外壳包轮,外沿凸出车体侧壁)
//         + 万向支撑轮×4(T-028 升级:转向支架 + 轮,巡线时转向微调)。
// 工艺:AGV 沿厂区主干道(南主干道 z=33)巡线行驶,把成品玻璃托盘
//      从各线下线位转运至成品区;雷达持续旋转扫描定位,安全触边防碰撞。
// 去品牌化:参考行业主流激光叉车式 AGV(紧凑车身 + 门架货叉 +
//      旋转激光雷达)形态,不含品牌标识,便于按客户实际车型替换。
// 关节(T-035 骨骼封装登记):joints.radar 雷达扫描头(绕 Y 旋转)、
//      joints.beam 激光束材质(脉动)、joints.fork 货叉架(沿导轨升降)、
//      joints.drives[2] 驱动轮(滚动)、joints.casters[4] 万向轮组(转向)、
//      joints.lampG 绿色指示灯(脉动)、joints.frontLights[2] 蓝色运行灯材质(闪烁);
//      MP-17:joints.forkSpacing 货叉间距调节丝杠组{root,screw,nuts,tines}、
//      joints.beacon 车载警示灯条{root,lenses,rearLamp}。
// 官方依据(MP-17,U-13 溯源 docs/modeling-provenance.md §3.2#17):
//   货叉间距调节丝杠 —— 专利 CN201820887432"货叉装置包括安装座…各货叉沿左右方向导向
//   移动装配在安装座上…**丝杠驱动机构**包括转动装配在安装座上的**丝杠**,各货叉上设与
//   相应丝杠螺旋转动装配的**螺纹孔**;还包括与丝杠一端连接的**驱动电机**;还包括引导
//   货叉导向移动的**导向装置**";专利 CN112723252A"第一/第二货叉可滑动地支撑在一对
//   **导杆**上(滑套卡接配合)";Global AGV L12"free forks that can be **adjusted
//   according to pallet size**(Fork outside distance 570/680mm)"。
//   车载警示灯条 —— Global AGV L12 标配"**Red spot**(倒车警示)/ **Blue spot**(前进
//   警示)/ Warning signals (light and sound) — located on both sides and **top** of
//   the AGV";Skybridge R5-B2"**Light warning** ● 灯光警示 + Voice broadcast ● 语音播报"。
//      巡线/雷达/货叉/灯效待机动画已内嵌设备自管(T-035),供 T-042 路径规划按名取关节。
import * as THREE from 'three';
import { AGV } from '../../config/equipment-config.js';
// T-021 材质体系样板接入:车体烤漆 / 不锈钢件拉丝 / 轮胎橡胶 / 玻璃垛高光
import { brushedMetal, paintedMetal, rubberMaterial, glassMaterial } from '../materials.js';
import { Equipment } from './equipment-base.js'; // T-035 统一设备基类(骨骼封装样板)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 车号铭牌纹理(白底 + 车号,复用布局层方案) ----------
// id = 车号(如 'AGV-01' / 'AGV-02',T-086 车队多车复用本函数);
// flip=true 时水平镜像(用于 -Z 侧,使车外视角文字正向可读)
function makePlateTexture(id, flip) {
  const w = 256;
  const h = 96;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  if (flip) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillStyle = '#e8eef2';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#2f3a44';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#2f3a44';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 52px "Consolas", "Microsoft YaHei", monospace';
  ctx.fillText(id, w / 2, h / 2);
  return new THREE.CanvasTexture(cv);
}

// ---------- 材质(T-021 接入材质库:烤漆/拉丝不锈钢/橡胶/玻璃高光) ----------
// livery = { id 车号 / body 车体色 / top 顶盖色 / stripe 警示条色 }(T-086 车队涂装可配)
function createMaterials(livery) {
  const d = AGV;
  return {
    // 车体/顶盖:工业烤漆金属(清漆高光)
    body: paintedMetal({ color: livery.body, roughness: 0.4 }),
    top: paintedMetal({ color: livery.top, roughness: 0.5 }),
    stripe: new THREE.MeshStandardMaterial({
      color: livery.stripe,
      emissive: livery.stripe,
      emissiveIntensity: 0.18,
      roughness: 0.6,
    }),
    // 安全触边:黑色橡胶(哑光)
    bumper: rubberMaterial({ color: d.body.bumper }),
    plate: new THREE.MeshBasicMaterial({ map: makePlateTexture(livery.id, false) }),
    plateFlip: new THREE.MeshBasicMaterial({ map: makePlateTexture(livery.id, true) }),
    // 轮胎:橡胶;轮毂:拉丝不锈钢
    tire: rubberMaterial({ color: d.wheels.tire }),
    hub: brushedMetal({ color: d.wheels.hub }),
    radar: new THREE.MeshStandardMaterial({ color: d.lidar.color, metalness: 0.1, roughness: 0.7 }),
    scan: new THREE.MeshStandardMaterial({
      color: d.lidar.scan,
      emissive: d.lidar.scan,
      emissiveIntensity: 1.1,
      roughness: 0.4,
    }),
    // T-028:雷达筒透光窗(深绿半透明,激光出射窗)+ 激光扫描束(绿色自发光薄片)
    radarWin: new THREE.MeshStandardMaterial({
      color: d.lidar.window.color,
      transparent: true,
      opacity: 0.55,
      emissive: d.lidar.scan,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    }),
    beam: new THREE.MeshStandardMaterial({
      color: d.lidar.beam.color,
      emissive: d.lidar.beam.color,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    }),
    mast: paintedMetal({ color: d.lidar.mast, roughness: 0.55 }),
    // 门架导轨/提升杆:拉丝不锈钢;货叉/叉架:深灰烤漆
    rail: brushedMetal({ color: d.fork.rail }),
    tine: paintedMetal({ color: d.fork.tine, roughness: 0.55 }),
    carriage: paintedMetal({ color: d.fork.carriage, roughness: 0.5 }),
    stem: brushedMetal({ color: d.fork.stem }),
    // MP-17:货叉间距调节丝杠(不锈钢丝杠/导杆 + 深钢灰螺母 + 电机壳)与警示灯条灯壳
    spacingSteel: brushedMetal({ color: d.spacing.color }),
    spacingNut: paintedMetal({ color: d.spacing.nut, roughness: 0.5 }),
    spacingMotor: paintedMetal({ color: d.spacing.motor, roughness: 0.45 }),
    beaconHousing: paintedMetal({ color: d.beacon.housing, roughness: 0.45 }),
    pallet: new THREE.MeshStandardMaterial({ color: d.load.pallet.color, roughness: 0.85 }),
    // 玻璃垛:高光玻璃(半透明,展示成品玻璃质感)
    glass: glassMaterial({ color: d.load.glass.color, opacity: 0.55 }),
    pad: new THREE.MeshStandardMaterial({ color: d.load.pad, roughness: 0.7 }),
    edge: new THREE.MeshStandardMaterial({ color: d.load.edge, metalness: 0.4, roughness: 0.6 }),
    // T-028:玻璃挡架(安全橙烤漆)+ 垛顶护板(纸胶合板浅棕)
    rack: paintedMetal({ color: d.load.rack.color, roughness: 0.5 }),
    cover: new THREE.MeshStandardMaterial({ color: d.load.cover.color, roughness: 0.85 }),
    lampGreen: new THREE.MeshStandardMaterial({
      color: d.lamps.colors[0],
      emissive: d.lamps.colors[0],
      emissiveIntensity: 1.0,
      roughness: 0.3,
    }),
    lampYellow: new THREE.MeshStandardMaterial({
      color: d.lamps.colors[1],
      emissive: d.lamps.colors[1],
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
    lampRed: new THREE.MeshStandardMaterial({
      color: d.lamps.colors[2],
      emissive: d.lamps.colors[2],
      emissiveIntensity: 0.8,
      roughness: 0.3,
    }),
    frontBlue: new THREE.MeshStandardMaterial({
      color: d.lamps.front.color,
      emissive: d.lamps.front.color,
      emissiveIntensity: 1.2,
      roughness: 0.3,
    }),
  };
}

// ---------- ① 车体(底盘 + 顶盖 + 前后警示条 + 安全触边 + 车号铭牌) ----------
function addChassis(group, mats) {
  const b = AGV.body;
  const g = new THREE.Group();
  g.name = '车体';

  // 底盘(焊接车体,工业蓝灰烤漆;底缘高于驱动轮顶)
  const base = mesh(new THREE.BoxGeometry(b.len, b.h, b.wid), mats.body, { receiveShadow: true });
  base.position.set(0, b.ground + b.h / 2, 0);
  g.add(base);

  // 顶盖(动力舱盖板,深钢灰,比底盘略小一圈)
  const top = mesh(new THREE.BoxGeometry(b.len - 0.08, 0.05, b.wid - 0.08), mats.top, {
    receiveShadow: true,
  });
  top.position.set(0, b.ground + b.h - 0.025, 0);
  g.add(top);

  // 前端安全黄警示条(高于安全触边,贯穿前脸)
  const frontStripe = mesh(new THREE.BoxGeometry(0.02, 0.09, b.wid), mats.stripe, {
    castShadow: false,
  });
  frontStripe.position.set(b.len / 2 - 0.012, b.ground + 0.36, 0);
  g.add(frontStripe);

  // 后端安全黄警示条(对称)
  const rearStripe = mesh(new THREE.BoxGeometry(0.02, 0.09, b.wid), mats.stripe, {
    castShadow: false,
  });
  rearStripe.position.set(-b.len / 2 + 0.012, b.ground + 0.36, 0);
  g.add(rearStripe);

  // 前端黑色橡胶安全触边(环绕前缘下沿,碰撞缓冲;宽度避开两侧门架导轨)
  const bumper = mesh(new THREE.BoxGeometry(0.06, 0.15, 0.78), mats.bumper, {
    castShadow: false,
  });
  bumper.position.set(b.len / 2 + 0.04, b.ground + 0.075, 0);
  g.add(bumper);

  // 两侧车号铭牌("AGV-01",白底,文字面朝外)
  for (const sz of [-1, 1]) {
    const plate = mesh(
      new THREE.PlaneGeometry(0.42, 0.16),
      sz > 0 ? mats.plate : mats.plateFlip,
      { castShadow: false },
    );
    plate.position.set(0, b.ground + 0.5, sz * (b.wid / 2 + 0.002));
    if (sz < 0) plate.rotation.y = Math.PI; // -Z 侧翻转,文字面朝外
    g.add(plate);
  }

  group.add(g);
}

// ---------- ② 驱动轮 ×2(中置驱动单元,轴沿 Z;T-028 加外壳外凸可见)+ 万向支撑轮 ×4(T-028 可转向) ----------
// 轮轴沿 Z(车体沿 X 行驶):轴组 rotation.x=PI/2 把圆柱轴(本地 Y)转到世界 Z,
// 轮子 mesh.rotation.y 即绕轴滚动(与 T-008/T-009 输送辊同构)。
// 返回:{ drives 驱动轮(滚动), casters 万向轮组 ×4(转向关节,绕 Y 旋转) }
function addWheels(group, mats) {
  const w = AGV.wheels;
  const drives = [];

  // 驱动轮 ×2:轮轴组 + 驱动单元外壳(烤漆,包轮上半,自车体侧壁外凸)+ 前端加强筋
  for (const sz of [-1, 1]) {
    const axis = new THREE.Group();
    axis.rotation.x = Math.PI / 2; // 轴转至沿 Z
    axis.position.set(w.driveX, w.driveR, sz * w.driveZ);
    const wheel = mesh(new THREE.CylinderGeometry(w.driveR, w.driveR, w.driveW, 20), mats.tire);
    axis.add(wheel);
    // 轮毂盖(不锈钢小圆片,中心)
    const hub = mesh(new THREE.CylinderGeometry(w.driveR * 0.4, w.driveR * 0.4, w.driveW + 0.01, 12), mats.hub, {
      castShadow: false,
    });
    axis.add(hub);
    group.add(axis);
    drives.push(wheel);

    // 驱动单元外壳(与车体同色烤漆,自车体侧壁外凸包住轮上半,轮底露出滚动)
    const u = w.unit;
    const unit = mesh(new THREE.BoxGeometry(u.len, u.h, u.wid), mats.body, {
      castShadow: false,
      receiveShadow: true,
    });
    unit.name = '驱动单元外壳';
    unit.position.set(w.driveX, w.driveR + u.h / 2 - 0.02, sz * w.driveZ);
    group.add(unit);
    // 外壳前端加强筋(拉丝不锈钢竖条,模拟驱动单元结构件)
    const rib = mesh(new THREE.BoxGeometry(0.03, u.h - 0.08, u.wid + 0.01), mats.hub, {
      castShadow: false,
    });
    rib.position.set(w.driveX + u.len / 2 - 0.03, w.driveR + u.h / 2 - 0.02, sz * w.driveZ);
    group.add(rib);
  }

  // 万向支撑轮 ×4(四角,可转向):安装座(车底圆盘)+ 竖直转向轴 + 轮(轴沿 Z)
  const casters = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cg = new THREE.Group();
      cg.name = '万向支撑轮(转向)';
      cg.position.set(sx * w.cornerX, 0, sz * w.cornerZ);
      // 安装座(车底圆盘,连接车体与转向轴;拉丝不锈钢)
      const mount = mesh(new THREE.CylinderGeometry(w.casterMountR, w.casterMountR, 0.03, 12), mats.hub, {
        castShadow: false,
      });
      mount.position.y = w.casterStemH - 0.015;
      cg.add(mount);
      // 竖直转向轴(自车底至轮轴位,上细下粗)
      const stem = mesh(
        new THREE.CylinderGeometry(w.casterStemR, w.casterStemR * 1.3, w.casterStemH, 10),
        mats.hub,
        { castShadow: false },
      );
      stem.position.y = w.casterStemH / 2;
      cg.add(stem);
      // 轮(轴沿 Z,贴地滚动)
      const caster = mesh(new THREE.CylinderGeometry(w.casterR, w.casterR, w.casterW, 14), mats.tire, {
        castShadow: false,
      });
      caster.rotation.x = Math.PI / 2;
      caster.position.y = w.casterR;
      cg.add(caster);
      group.add(cg);
      casters.push(cg);
    }
  }

  return { drives, casters };
}

// ---------- ③ 旋转激光雷达(T-028 升级:筒身透光窗 + 扫描头旋转 + 激光扫描束) ----------
// 返回:{ head 扫描头组(绕 Y 持续旋转,激光导航定位), beam 激光束 mesh(随头旋转,材质脉动) }
function addLidar(group, mats) {
  const l = AGV.lidar;
  const g = new THREE.Group();
  g.name = '旋转激光雷达';

  // 安装柱(自车体顶面至雷达筒底)
  const mast = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.26, 10), mats.mast, { castShadow: false });
  mast.position.set(l.x, l.y - 0.19, 0);
  g.add(mast);

  // 雷达筒(立式,深色防反光)
  const body = mesh(new THREE.CylinderGeometry(l.r, l.r * 0.85, l.h, 18), mats.radar, {
    castShadow: false,
  });
  body.position.set(l.x, l.y, 0);
  g.add(body);

  // T-028:筒身竖向透光窗 ×n(深绿半透明,激光出射窗,贴筒壁均匀分布)
  const win = l.window;
  for (let i = 0; i < win.n; i++) {
    const angle = (i / win.n) * Math.PI * 2;
    const wnd = mesh(new THREE.BoxGeometry(win.w, win.h, 0.008), mats.radarWin, { castShadow: false });
    wnd.name = '雷达透光窗';
    wnd.position.set(l.x + Math.sin(angle) * (l.r + 0.002), l.y - 0.02, Math.cos(angle) * (l.r + 0.002));
    wnd.rotation.y = -angle; // 贴筒壁法线朝向
    g.add(wnd);
  }

  // 顶部旋转扫描头(绿色自发光圆盘,激光扫描工作示意;绕 Y 旋转)
  const head = new THREE.Group();
  head.name = '雷达扫描头(旋转)';
  head.position.set(l.x, l.y + l.h / 2 + l.headH / 2 + 0.005, 0);
  const disc = mesh(new THREE.CylinderGeometry(l.headR, l.headR, l.headH, 18), mats.scan, {
    castShadow: false,
  });
  head.add(disc);
  // 扫描头边缘透光缝(深色细环,增强"旋转扫描"观感)
  // 2026-11-10 减面:8×24(384)→ 6×14(168);细环直径仅 ~0.2m,分段差不可辨
  const slit = mesh(new THREE.TorusGeometry(l.headR + 0.005, 0.006, 6, 14), mats.radar, {
    castShadow: false,
  });
  head.add(slit);

  // T-028:激光扫描束(绿色自发光薄片,自扫描头边缘水平伸出,随头旋转扫射环境)
  const bm = l.beam;
  const beam = mesh(new THREE.BoxGeometry(bm.len, bm.h, bm.w), mats.beam, { castShadow: false });
  beam.name = '激光扫描束';
  beam.position.set(l.headR + bm.len / 2 + 0.005, 0, 0);
  head.add(beam);

  g.add(head);
  group.add(g);
  return { head, beam };
}

// ---------- 货叉间距调节丝杠(MP-17,U-13 溯源 §3.2#17,台账 docs/modeling-provenance.md) ----------
// 官方依据:专利 CN201820887432"货叉装置包括安装座…各货叉沿左右方向导向移动装配在
//   安装座上…**丝杠驱动机构**包括转动装配在安装座上的**丝杠**,各货叉上设置有与相应
//   丝杠螺旋转动装配的**螺纹孔**";"还包括与丝杠一端连接以驱动丝杠转动的**驱动电机**";
//   "还包括…用于**引导货叉进行导向移动的导向装置**";专利 CN112723252A"第一/第二货叉
//   可滑动地支撑在一对**导杆**上,上下端分别有**滑套**";Global AGV L12"free forks
//   that can be **adjusted according to pallet size**(Fork opening 570/680mm)"。
// 形态:货叉根部横置丝杠(沿 Z)+ 双导杆(导向)+ 驱动电机/联轴器 + 两侧螺母滑块
//   (随跨距调节沿 Z 平移,带动货叉开档变化)。
function addForkSpacing(carriage, mats, f, tines) {
  const sp = AGV.spacing;
  const g = new THREE.Group();
  g.name = '货叉间距调节丝杠';
  const y = sp.y;
  const zHalf = sp.span / 2;

  // ① 丝杠(轴沿 Z,横置于叉架板前侧根部)
  const screw = mesh(new THREE.CylinderGeometry(sp.screwR, sp.screwR, sp.span, 10), mats.spacingSteel, { castShadow: false });
  screw.rotation.x = Math.PI / 2; // 轴沿 Z
  screw.position.set(0.06, y, 0);
  g.add(screw);

  // ② 双导杆(上下各一,引导货叉导向移动)
  for (const dy of [1, -1]) {
    const guide = mesh(new THREE.CylinderGeometry(sp.guideR, sp.guideR, sp.span, 8), mats.spacingSteel, { castShadow: false });
    guide.rotation.x = Math.PI / 2;
    guide.position.set(0.06, y + dy * 0.055, 0);
    g.add(guide);
  }

  // ③ 驱动电机 + 联轴器(丝杠一端)
  const motor = mesh(new THREE.BoxGeometry(sp.motorW, sp.motorH, sp.motorD), mats.spacingMotor, { castShadow: false });
  motor.position.set(0.06, y, zHalf + 0.07);
  g.add(motor);
  const coupling = mesh(new THREE.CylinderGeometry(sp.screwR * 0.55, sp.screwR * 0.55, 0.05, 10), mats.spacingSteel, { castShadow: false });
  coupling.rotation.x = Math.PI / 2;
  coupling.position.set(0.06, y, zHalf + 0.03);
  g.add(coupling);

  // ④ 螺母滑块 ×2(货叉根部,随跨距沿 Z 平移)
  const nuts = [];
  for (const sz of [-1, 1]) {
    const nut = mesh(new THREE.BoxGeometry(sp.nutW, sp.nutH, sp.nutD), mats.spacingNut, { castShadow: false });
    nut.position.set(0.06, y, sz * f.tineZ);
    g.add(nut);
    nuts.push(nut);
  }

  carriage.add(g);
  return { root: g, screw, nuts, tines };
}

// ---------- 车载警示灯条(MP-17:顶部灯条 + 车尾倒车灯) ----------
// 官方依据:Global AGV L12 标配"Red spot(倒车警示)/ Blue spot(前进警示)/
//   Warning signals (light and sound) — located on both sides and **top** of the AGV";
//   Skybridge R5-B2"Light warning ● 灯光警示 + Voice broadcast ● 语音播报"。
// 形态:顶置灯条(灯壳 + 琥珀/蓝交替灯段 ×4 + 端盖 ×2)+ 车尾红色倒车灯。
function addBeacon(group, mats) {
  const b = AGV.beacon;
  const g = new THREE.Group();
  g.name = '车载警示灯条';
  const topY = AGV.body.ground + AGV.body.frontH; // 前段顶盖高

  // 灯壳(沿 Z 横置)
  const housing = mesh(new THREE.BoxGeometry(b.barD, b.barH, b.barLen), mats.beaconHousing, { castShadow: false });
  housing.position.set(b.x, topY + b.barH / 2 + 0.02, b.z);
  g.add(housing);
  // 端盖 ×2
  for (const sz of [-1, 1]) {
    const cap = mesh(new THREE.BoxGeometry(b.barD * 1.05, b.barH * 1.1, 0.012), mats.beaconHousing, { castShadow: false });
    cap.position.set(b.x, topY + b.barH / 2 + 0.02, b.z + sz * (b.barLen / 2 + 0.006));
    g.add(cap);
  }

  // 灯段 ×4(琥珀/蓝交替,自发光;主循环交错脉动)
  const lenses = [];
  for (let i = 0; i < b.lensN; i++) {
    const isAmber = i % 2 === 0;
    const mat = new THREE.MeshStandardMaterial({
      color: isAmber ? b.amber : b.blue,
      emissive: isAmber ? b.amber : b.blue,
      emissiveIntensity: 0.8,
      roughness: 0.4,
    });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(b.lensR, b.lensR, b.barD * 1.02, 10), mat);
    lens.rotation.z = Math.PI / 2; // 轴沿 X(灯面向侧方可见)
    lens.position.set(b.x, topY + b.barH / 2 + 0.02, b.z - b.barLen / 2 + (i + 0.5) * (b.barLen / b.lensN));
    g.add(lens);
    lenses.push(lens);
  }

  // 车尾红色倒车灯
  const rearMat = new THREE.MeshStandardMaterial({ color: b.rear, emissive: b.rear, emissiveIntensity: 0.5, roughness: 0.45 });
  const rearLamp = new THREE.Mesh(new THREE.SphereGeometry(b.rearR, 12, 10), rearMat);
  rearLamp.position.set(b.rearX, b.rearY, 0);
  g.add(rearLamp);

  group.add(g);
  return { root: g, lenses, rearLamp };
}

// ---------- ④ 前部门架 + 升降货叉(叉架沿导轨升降,负载随动) ----------
// 门架:两根导轨立于车头前沿;叉架(含货叉 + 木托盘 + 玻璃片垛)沿导轨升降。
// T-042 升级:负载(托盘 + 玻璃垛)单独成组 loadGroup(供"取货/放货"显隐控制);
// 返回 { carriage 叉架组(动画控制 position.y), loadGroup 负载组(取放显隐) }
function addFork(group, mats) {
  const f = AGV.fork;
  const g = new THREE.Group();
  g.name = '门架货叉';

  // 门架导轨 ×2(车头前沿外侧,垂直立柱)
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(f.railW, f.mastH, f.railW), mats.rail, {
      castShadow: false,
    });
    rail.position.set(f.mastX, f.baseY - 0.08 + f.mastH / 2, sz * f.railZ);
    g.add(rail);
  }

  // 门架顶部连梁(连接两轨,增强整体刚度)
  const tie = mesh(new THREE.BoxGeometry(f.railW + 0.02, 0.06, f.railZ * 2 + 0.02), mats.carriage, {
    castShadow: false,
  });
  tie.position.set(f.mastX, f.baseY - 0.08 + f.mastH - 0.03, 0);
  g.add(tie);

  // 叉架(可动关节):叉架板 + 提升杆 + 货叉×2 + 负载(托盘 + 玻璃垛)
  const carriage = new THREE.Group();
  carriage.name = '货叉架(升降)';
  carriage.position.set(f.mastX, f.baseY, 0);

  // 叉架板(连接两轨,承载货叉)
  const plate = mesh(new THREE.BoxGeometry(0.08, 0.42, f.railZ * 2 + 0.1), mats.carriage, {
    castShadow: false,
  });
  carriage.add(plate);

  // 提升杆(叉架顶部 → 门架顶,随动;示意举升机构)
  const stem = mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), mats.stem, { castShadow: false });
  stem.position.set(0, 0.46, 0);
  carriage.add(stem);

  // 货叉 ×2(沿 +X 前伸,承载托盘)
  const tines = [];
  for (const sz of [-1, 1]) {
    const tine = mesh(new THREE.BoxGeometry(f.tineLen, f.tineT, f.tineW), mats.tine, {
      receiveShadow: true,
    });
    tine.position.set(f.tineLen / 2 + 0.1, -f.tineT / 2, sz * f.tineZ);
    carriage.add(tine);
    tines.push(tine);
    // 叉尖微翘(薄片,增强真实感)
    const tip = mesh(new THREE.BoxGeometry(0.06, 0.02, f.tineW), mats.tine, { castShadow: false });
    tip.position.set(f.tineLen + 0.11, -f.tineT / 2 + 0.01, sz * f.tineZ);
    carriage.add(tip);
  }

  // MP-17:货叉间距调节丝杠(货叉根部,挂叉架 → 随升降;主循环微调双叉跨距)
  const spacing = addForkSpacing(carriage, mats, f, tines);

  // 负载组(T-042:托盘 + 玻璃垛 + 护板 + 挡架,整体显隐随"取货/放货"动作)
  const loadGroup = new THREE.Group();
  loadGroup.name = 'AGV 负载组(取放)';
  carriage.add(loadGroup);

  // 负载(T-028 升级):川字木托盘(上面板 + 纵向垫块×3 + 下部横撑×2)+
  // 玻璃片垛(纸垫分隔,底/顶片 L 形端部护角,中间片前缘整条)+ 垛顶护板 + 前缘立式玻璃挡架
  const ld = AGV.load;
  const tineTop = -f.tineT / 2 + f.tineT; // 叉面高(相对叉架原点)
  const p = ld.pallet;
  const loadX = f.tineLen / 2 + 0.1; // 负载中心 x(与叉面同基准)

  // 川字托盘:上面板 + 纵向垫块×3 + 下部横撑×2(总高 = deck+block+cross = 0.13)
  const deckY = tineTop + p.deck / 2;
  const deck = mesh(new THREE.BoxGeometry(p.len, p.deck, p.wid), mats.pallet, { receiveShadow: true });
  deck.name = '川字托盘';
  deck.position.set(loadX, deckY, 0);
  loadGroup.add(deck);
  for (const bx of [-0.32, 0, 0.32]) {
    const block = mesh(new THREE.BoxGeometry(p.blockW, p.block, p.wid), mats.pallet, { castShadow: false });
    block.position.set(loadX + bx, deckY - p.deck / 2 - p.block / 2, 0);
    loadGroup.add(block);
  }
  for (const cz of [-0.3, 0.3]) {
    const cross = mesh(new THREE.BoxGeometry(p.len, p.cross, 0.1), mats.pallet, { castShadow: false });
    cross.position.set(loadX, tineTop + p.cross / 2, cz);
    loadGroup.add(cross);
  }

  // 玻璃片垛(片 + 纸垫交替;底片与顶片 L 形端部护角,中间片前缘整条护角)
  const palletTop = tineTop + p.deck; // 托盘承载面(玻璃垛底面)
  let gy = palletTop + 0.008;
  for (let i = 0; i < ld.glassN; i++) {
    const sheet = mesh(new THREE.BoxGeometry(ld.glass.len, ld.glass.t, ld.glass.wid), mats.glass);
    sheet.position.set(loadX, gy + ld.glass.t / 2, 0);
    loadGroup.add(sheet);
    // 端部护角:底/顶片做 L 形(前缘两角,沿 +X 缘 + 沿 ±Z 缘 各一薄条),中间片前缘整条
    if (i === 0 || i === ld.glassN - 1) {
      for (const cz of [-1, 1]) {
        const g1 = mesh(new THREE.BoxGeometry(0.05, ld.glass.t + 0.01, 0.06), mats.edge, {
          castShadow: false,
        });
        g1.position.set(loadX + ld.glass.len / 2 - 0.025, gy + ld.glass.t / 2, cz * (ld.glass.wid / 2 - 0.03));
        loadGroup.add(g1);
        const g2 = mesh(new THREE.BoxGeometry(0.06, ld.glass.t + 0.01, 0.05), mats.edge, {
          castShadow: false,
        });
        g2.position.set(loadX + ld.glass.len / 2 - 0.03, gy + ld.glass.t / 2, cz * (ld.glass.wid / 2 - 0.025));
        loadGroup.add(g2);
      }
    } else {
      const guard = mesh(new THREE.BoxGeometry(0.03, ld.glass.t + 0.01, ld.glass.wid), mats.edge, {
        castShadow: false,
      });
      guard.position.set(loadX + ld.glass.len / 2 - 0.02, gy + ld.glass.t / 2, 0);
      loadGroup.add(guard);
    }
    gy += ld.glass.t;
    if (i < ld.glassN - 1) {
      const pad = mesh(new THREE.BoxGeometry(ld.glass.len, 0.02, ld.glass.wid), mats.pad, {
        castShadow: false,
      });
      pad.position.set(loadX, gy + 0.01, 0);
      loadGroup.add(pad);
      gy += 0.02;
    }
  }

  // 垛顶护板(纸胶合板,浅棕,盖住玻璃垛顶,防尘/防划)
  const cvr = ld.cover;
  const cover = mesh(new THREE.BoxGeometry(ld.glass.len, cvr.t, ld.glass.wid), mats.cover, {
    castShadow: false,
  });
  cover.name = '垛顶护板';
  cover.position.set(loadX, gy + cvr.t / 2, 0);
  loadGroup.add(cover);

  // 前缘立式玻璃挡架(T-028:挡板 + 两侧立柱,立于托盘面上,防玻璃前滑;安全橙烤漆)
  const rk = ld.rack;
  const rackX = loadX + ld.glass.len / 2 + 0.03; // 玻璃前缘外 0.03
  const rackY = palletTop + rk.h / 2;
  const rackPlate = mesh(new THREE.BoxGeometry(rk.t, rk.h, rk.w), mats.rack, { receiveShadow: true });
  rackPlate.name = '玻璃挡架';
  rackPlate.position.set(rackX, rackY, 0);
  loadGroup.add(rackPlate);
  for (const cz of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(rk.t, rk.h, 0.03), mats.rack, { castShadow: false });
    post.position.set(rackX, rackY, cz * (rk.w / 2 + 0.015));
    loadGroup.add(post);
  }

  g.add(carriage);
  group.add(g);
  return { carriage, loadGroup, spacing }; // MP-17:spacing = 货叉间距调节丝杠组
}

// ---------- ⑤ 指示灯(后部三色灯柱 + 前端蓝色运行灯) ----------
// 返回:{ lampG 绿色灯(脉动), frontLights 蓝色运行灯材质(闪烁) }
function addLamps(group, mats) {
  const lp = AGV.lamps;
  const g = new THREE.Group();
  g.name = '指示灯';

  // 灯柱底座(车尾后舱顶)
  const pole = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.12, 10), mats.stem, { castShadow: false });
  pole.position.set(lp.towerX, 0.68, 0);
  g.add(pole);

  // 三色灯(绿/黄/红 自下而上;绿色为运行灯,动画脉动)
  const lampMats = [mats.lampGreen, mats.lampYellow, mats.lampRed];
  const lampYs = [0.74, 0.83, 0.92];
  let lampG = null;
  lampMats.forEach((m, i) => {
    const lamp = mesh(new THREE.CylinderGeometry(lp.lampR, lp.lampR * 0.85, lp.lampH, 14), m, {
      castShadow: false,
    });
    lamp.position.set(lp.towerX, lampYs[i], 0);
    g.add(lamp);
    if (i === 0) lampG = lamp; // 绿色运行灯
  });

  // 前端蓝色运行灯 ×2(前脸警示条上方两侧,自发光;行驶中闪烁)
  const frontLights = [];
  for (const sz of [-1, 1]) {
    const fl = mesh(new THREE.BoxGeometry(0.02, 0.05, 0.05), mats.frontBlue, { castShadow: false });
    fl.position.set(AGV.body.len / 2 - 0.012, 0.5, sz * 0.4);
    g.add(fl);
    frontLights.push(fl.material);
  }

  group.add(g);
  return { lampG, frontLights };
}

// ---------- 入口:构建 AGV(T-035 骨骼封装:返回 Equipment 实例,动画设备自管) ----------
// T-086 车队参数化:opts = { id 车号(铭牌,默认 AGV-01) / name 车型名(默认 激光导航搬运车)
//   / body 车体色 / top 顶盖色 / stripe 警示条色 / pos 落位(默认 AGV.pos) };
// 多车调度(main.js 创建 AGV-02 仓储上料车)时传不同 id/涂装/落位,结构完全复用。
export function createAgv(scene, opts = {}) {
  const d = AGV;
  const livery = {
    id: opts.id || 'AGV-01',
    name: opts.name || '激光导航搬运车',
    body: opts.body ?? d.body.color,
    top: opts.top ?? d.body.top,
    stripe: opts.stripe ?? d.body.stripe,
  };
  const pos = opts.pos || d.pos;
  const eq = new Equipment(`${livery.id} ${livery.name}`); // 基类自带 root 根组(后续 root.* 用法不变)
  const root = eq.root;
  root.name = `${livery.id} ${livery.name}`;
  const mats = createMaterials(livery);

  addChassis(root, mats);
  const { drives, casters } = addWheels(root, mats);
  const { head: radar, beam } = addLidar(root, mats);
  const { carriage: fork, loadGroup, spacing } = addFork(root, mats);
  const { lampG, frontLights } = addLamps(root, mats);
  const beacon = addBeacon(root, mats); // MP-17:车载警示灯条(顶部)

  // T-035 骨骼封装:登记关节(供 M4 仿真按名取关节做工艺动画)
  eq.reg('radar', radar); // 雷达扫描头(绕 Y 旋转)
  eq.reg('beam', beam); // 激光扫描束(随头旋转,材质强度脉动)
  eq.reg('fork', fork); // 货叉架(沿导轨升降)
  eq.reg('loadGroup', loadGroup); // T-042 负载组(取货/放货显隐)
  eq.reg('drives', drives); // 驱动轮 ×2(滚动)
  eq.reg('casters', casters); // 万向支撑轮组 ×4(绕 Y 转向)
  eq.reg('lampG', lampG); // 绿色运行灯(脉动)
  eq.reg('frontLights', frontLights); // 蓝色运行灯材质 ×2(闪烁)
  // MP-17:货叉间距调节丝杠 + 车载警示灯条
  eq.reg('forkSpacing', spacing); // 丝杠组 {root, screw, nuts, tines}(螺母随跨距平移)
  eq.reg('beacon', beacon); // 车载警示灯条 {root, lenses, rearLamp}(灯段交错脉动)

  eq.at(pos.x, 0, pos.z, pos.ry || 0);

  // 待机动画(设备自管,T-035 从 main.js 主循环迁入,行为不变):
  // 沿主干道巡线往复 + 雷达扫描头旋转 + 激光束脉动扫射(激光导航定位)+
  // 货叉小幅升降取放 + 驱动轮滚动 + 万向轮巡线转向微调 + 绿色运行灯脉动 + 蓝色灯闪烁;
  // 参数见 config/AGV.idle(真正的激光导航路径规划在 T-042)
  eq.setIdle((t) => {
    const av = AGV.idle;
    root.position.x = pos.x + Math.sin(t * av.patrolSpeed) * av.patrolAmp; // 沿车道巡线
    radar.rotation.y = t * av.radarSpin; // 雷达扫描头旋转
    beam.material.emissiveIntensity = 1.2 + 0.4 * Math.sin(t * av.beamPulse); // 激光束强度脉动
    fork.position.y = AGV.fork.baseY + Math.sin(t * av.liftSpeed) * av.liftAmp; // 货叉升降
    drives.forEach((wd) => {
      wd.rotation.y = t * av.wheelSpin; // 驱动轮在轴组内(轴已转至 Z),绕轴滚动
    });
    // 万向轮转向(巡线微调:车头 +X 两轮与车尾两轮转向相反,模拟蛇形巡线)
    casters.forEach((cg, i) => {
      const dir = i >= 2 ? 1 : -1;
      cg.rotation.y = dir * av.casterTurn * Math.sin(t * av.patrolSpeed);
    });
    lampG.scale.y = 0.7 + 0.3 * Math.sin(t * av.blink); // 绿色运行灯脉动
    frontLights.forEach((m) => {
      m.emissiveIntensity = 1.2 + 0.8 * Math.sin(t * av.blink); // 蓝色运行灯闪烁
    });
    // MP-17:货叉间距丝杠微调(按托盘开档调整双叉跨距;演示为慢速微调)
    if (spacing) {
      const sid = AGV.spacingIdle;
      const tri = ((t % sid.adjustDur) + sid.adjustDur) % sid.adjustDur / sid.adjustDur;
      const triW = tri < 0.5 ? tri * 2 : (1 - tri) * 2; // 0..1..0 三角波
      const dz = triW * sid.adjustAmp;
      spacing.screw.rotation.y = t * 1.6; // 丝杠自转(轴沿 Z → 绕局部 Y)
      spacing.nuts.forEach((nut, i) => {
        const s = i === 0 ? -1 : 1;
        nut.position.z = s * (AGV.fork.tineZ - sid.adjustAmp / 2 + dz);
      });
      spacing.tines.forEach((tine, i) => {
        const s = i === 0 ? -1 : 1; // tines[0] 位于 -Z
        tine.position.z = s * (AGV.fork.tineZ - sid.adjustAmp / 2 + dz);
      });
    }
    // MP-17:车载警示灯条(琥珀/蓝灯段交错脉动)+ 车尾倒车灯呼吸
    if (beacon) {
      for (let i = 0; i < beacon.lenses.length; i++) {
        beacon.lenses[i].material.emissiveIntensity = 0.5 + 0.9 * (0.5 + 0.5 * Math.sin(t * av.blink + i * Math.PI / 2));
      }
      beacon.rearLamp.material.emissiveIntensity = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * av.blink * 0.5));
    }
  });

  eq.addTo(scene);
  return eq; // Equipment 实例(含 root/joints/update,兼容原接口)
}
