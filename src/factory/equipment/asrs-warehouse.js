// 智能立体仓库(T-020 基础 + T-029 堆垛机细节升级):AS/RS 自动化立体仓库
// (双排货架 + 巷道堆垛机 + 出入库输送线)
// 组成:① 双排立体货架(巷道南北两侧,沿 X 12 列 × 5 层,层梁承载;部分货位
//         存放玻璃货箱(木托盘 + 玻璃片垛),约 7 成货位有货、钢架如林,体现真实高密度库存);
//      ② 巷道堆垛机(单立柱悬臂式,T-029 细节升级):
//         底轨沿 X 行走(底轮×2 + 底部行走驱动电机外挂),顶部导向轮沿顶轨
//         (巷道上方,两端门架立柱支撑)导向 + 顶部行走小车(驱动箱 + 驱动电机);
//         立柱为箱型柱 + 两侧升降导轨条(拉丝不锈钢,载货台滑套沿其导向);
//         载货台沿立柱升降(滑套包柱 + 台底加强筋 + 两侧护栏带安全黄警示条);
//         货叉升级为三级伸缩叉(外叉固定滑轨 → 中叉半行程 → 上叉全行程,
//         上叉承载面带防滑垫 + 叉尖微翘),向两侧(±Z)伸缩取放货位货箱;
//      ③ 出入库输送线(巷道西端外侧):辊道沿 Z 从库门口(近北主干道)延伸至
//         巷道端,入库玻璃托盘在线沿 Z 往复送料;AGV 在北主干道库门口卸货
//         上输送线 → 辊道送入库 → 堆垛机转运上架(出库反向)。
//      ④ 南排货架南立面中文铭牌"智能立体仓库 · AS/RS"(面朝北主干道)。
// 工艺:原片/成品经 AGV(北主干道)→ 库门口 → 出入库输送线 → 堆垛机存取 →
//      货架货位;全厂物流闭环的仓储枢纽(与 T-019 AGV / T-043 堆垛机仿真衔接)。
// 去品牌化:参考行业主流巷道式 AS/RS(双排货架 + 单立柱堆垛机)形态,不含品牌标识。
// 关节(供 T-043 堆垛机动作仿真 / T-035 骨骼封装复用):
//      joints.stacker 堆垛机整机(沿 X 行走)、joints.lift 载货台(升降)、
//      joints.fork 叉座+外叉(固定于载货台)、joints.forkMid 中叉(半行程伸缩)、
//      joints.forkTop 上叉(全行程伸缩,承载面)、joints.rollers 输送辊×10(滚动)、
//      joints.pallet 输送线上托盘(沿 Z 送进)。
import * as THREE from 'three';
import { ASRS } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化
import { brushedMetal, paintedMetal, glassMaterial, rubberMaterial } from '../materials.js'; // T-021 材质库
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 铭牌纹理(深蓝底 + 白字 + 描边,中文,复用布局层方案) ----------
function makeSignTexture() {
  const w = 1024;
  const h = 208;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#bfd4e6';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.fillStyle = '#e8f0fa';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('智能立体仓库 · AS/RS', w / 2, h / 2);
  return new THREE.CanvasTexture(cv);
}

// ---------- 材质(T-029:整机接入 T-021 材质库;货架/堆垛机/输送线/货箱分层) ----------
function createMaterials() {
  const d = ASRS;
  return {
    // 货架钢结构(烤漆金属:立柱/层梁/端架,深钢灰系)
    post: paintedMetal({ color: d.rack.postColor, roughness: 0.55 }),
    beam: paintedMetal({ color: d.rack.beam, roughness: 0.55 }),
    top: paintedMetal({ color: d.rack.top, roughness: 0.55 }),
    // 货位玻璃货箱(木托盘哑光 / 玻璃高光 / 纸垫浅灰)
    pallet: new THREE.MeshStandardMaterial({ color: d.rack.bin.pallet, roughness: 0.85 }),
    binGlass: glassMaterial({ color: d.rack.bin.glass, opacity: 0.55 }),
    pad: new THREE.MeshStandardMaterial({ color: d.rack.bin.pad, roughness: 0.7 }),
    // 堆垛机(单立柱悬臂式)
    rail: brushedMetal({ color: 0x9aa7b3 }), // 底轨/顶轨(拉丝不锈钢)
    col: paintedMetal({ color: d.stacker.col, roughness: 0.5 }), // 立柱/门架(深钢灰烤漆)
    tie: paintedMetal({ color: d.stacker.tie, roughness: 0.5 }), // 行走梁/顶部小车/台底加强筋
    motor: paintedMetal({ color: 0x3a4652, roughness: 0.45 }), // 行走驱动电机(铸铝烤漆)
    wheel: rubberMaterial({ color: d.stacker.wheel }), // 行走轮(橡胶)
    table: paintedMetal({ color: d.stacker.tableColor, roughness: 0.5 }), // 载货台
    guide: brushedMetal({ color: d.stacker.guide }), // 滑套/立柱导轨条/护栏横杆(拉丝不锈钢)
    fork: brushedMetal({ color: 0x8d99a6 }), // 三级伸缩叉(拉丝不锈钢)
    padRubber: rubberMaterial({ color: 0x23282d }), // 上叉承载面防滑垫(深色橡胶)
    yellow: new THREE.MeshStandardMaterial({
      color: 0xffc107,
      emissive: 0xffc107,
      emissiveIntensity: 0.55,
    }), // 护栏顶部安全黄警示条(自发光)
    // 出入库输送线
    conveyor: paintedMetal({ color: d.conveyor.frame, roughness: 0.5 }),
    leg: paintedMetal({ color: d.conveyor.leg, roughness: 0.5 }),
    roller: rubberMaterial({ color: d.conveyor.roller }),
    palletM: new THREE.MeshStandardMaterial({ color: d.conveyor.pallet.pallet, roughness: 0.85 }),
    sign: new THREE.MeshBasicMaterial({ map: makeSignTexture() }),
  };
}

// ---------- 确定性伪随机(固定种子):货位有货分布稳定,不随帧闪烁 ----------
function binFilled(col, level) {
  const v = Math.sin((col * 7.31 + level * 13.17) * 12.9898) * 43758.5453;
  return v - Math.floor(v) < ASRS.rack.fillRatio;
}

// ---------- ① 立体货架(双排,沿 X 分列分层,部分货位有货) ----------
function addRack(group, mats) {
  const r = ASRS.rack;
  // 北排 sz=-1(中心 z=-2.65)/ 南排 sz=+1(中心 z=+2.65)
  for (const sz of [-1, 1]) {
    const rack = new THREE.Group();
    rack.name = sz < 0 ? '北排立体货架' : '南排立体货架';
    const zc = sz * Math.abs(r.zNorth); // 货架中心 Z(相对巷道中心)

    // 前后立柱(沿 X 每 5m 一根,共 cols+1 根;前后两列)
    for (let i = 0; i <= r.cols; i++) {
      for (const zSide of [-1, 1]) {
        const post = mesh(new THREE.BoxGeometry(r.post, r.h, r.post), mats.post, {
          receiveShadow: true,
        });
        post.position.set(-r.len / 2 + i * r.colW, r.h / 2, zc + zSide * (r.depth / 2 - r.post / 2));
        rack.add(post);
      }
    }

    // 层梁(每层前后通长纵梁,沿 X,承载货箱;第 1 层底 0.3)
    for (let level = 0; level < r.levels; level++) {
      const y = 0.3 + level * r.levelH;
      for (const zSide of [-1, 1]) {
        const beam = mesh(new THREE.BoxGeometry(r.len, 0.06, 0.08), mats.beam, {
          receiveShadow: true,
        });
        beam.position.set(0, y, zc + zSide * (r.depth / 2 - 0.05));
        rack.add(beam);
      }
    }

    // 货位货箱(收集有货货位 → InstancedMesh 实例化,高密度存放更真实 + 性能更优)
    const cells = [];
    for (let col = 0; col < r.cols; col++) {
      for (let level = 0; level < r.levels; level++) {
        if (!binFilled(col, level)) continue;
        const y = 0.3 + level * r.levelH + 0.06; // 货箱底(略高于层梁)
        cells.push({ x: -r.len / 2 + col * r.colW + r.colW / 2, y });
      }
    }
    addBinsInstanced(rack, mats, zc, cells);

    group.add(rack);
  }
}

// ---------- 玻璃货箱(木托盘 + 玻璃片垛,InstancedMesh 实例化) ----------
// 引入"复合货箱 → 单 InstancedMesh 按部件实例化"范式:每个有货货位的托盘/玻璃/
// 纸垫各为一个 InstancedMesh(全厂货箱共享同一几何,仅位姿不同);高密度存放
// (fillRatio 0.7、玻璃垛增高至 glassN=6)下仍仅 3 个 draw call,远优于逐件网格。
function addBinsInstanced(rack, mats, zc, cells) {
  const b = ASRS.rack.bin;
  const N = cells.length;
  if (N === 0) return;
  const dummy = new THREE.Object3D();
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);

  // ① 木托盘(每货位 1 个)
  const palletIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(b.len, b.palletT, b.wid),
    mats.pallet,
    N
  );
  palletIM.name = '货位木托盘(实例化)';
  palletIM.castShadow = true;
  palletIM.receiveShadow = true;

  // ② 玻璃片垛(每货位 glassN 片,半透明不投影)
  const glassIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(b.glassLen, b.glassT, b.glassWid),
    mats.binGlass,
    N * b.glassN
  );
  glassIM.name = '货位玻璃垛(实例化)';
  glassIM.castShadow = false;
  glassIM.receiveShadow = false;

  // ③ 片间纸垫(每货位 glassN-1 片)
  const padIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(b.glassLen, 0.015, b.glassWid),
    mats.pad,
    N * (b.glassN - 1)
  );
  padIM.name = '货位纸垫(实例化)';
  padIM.castShadow = false;
  padIM.receiveShadow = false;

  let gi = 0;
  let pi = 0;
  for (let ci = 0; ci < N; ci++) {
    const { x, y } = cells[ci];
    // 木托盘
    dummy.position.set(x, y + b.palletT / 2, zc);
    dummy.updateMatrix();
    palletIM.setMatrixAt(ci, dummy.matrix);
    // 玻璃片 + 片间纸垫(片 + 垫纸交替)
    let gy = y + b.palletT;
    for (let i = 0; i < b.glassN; i++) {
      dummy.position.set(x, gy + b.glassT / 2, zc);
      dummy.updateMatrix();
      glassIM.setMatrixAt(gi++, dummy.matrix);
      gy += b.glassT;
      if (i < b.glassN - 1) {
        dummy.position.set(x, gy + 0.0075, zc);
        dummy.updateMatrix();
        padIM.setMatrixAt(pi++, dummy.matrix);
        gy += 0.015;
      }
    }
  }
  palletIM.instanceMatrix.needsUpdate = true;
  glassIM.instanceMatrix.needsUpdate = true;
  padIM.instanceMatrix.needsUpdate = true;
  rack.add(palletIM, glassIM, padIM);
}

// ---------- ② 巷道堆垛机(底轨 + 顶轨 + 单立柱 + 载货台 + 三级伸缩叉) ----------
// T-029 细节升级:立柱升降导轨条 ×2 + 底部行走驱动电机 + 顶部行走小车(驱动箱+电机)
//   + 载货台护栏/台底加强筋 + 货叉三级伸缩(外叉固定/中叉半行程/上叉全行程)。
// 返回:{ stacker 整机(行走沿 X)、lift 载货台(升降)、fork 叉座(固定)、
//        forkMid 中叉(半行程)、forkTop 上叉(全行程,承载面) }
function addStacker(group, mats) {
  const s = ASRS.stacker;
  const g = new THREE.Group();
  g.name = '巷道堆垛机';

  // 底轨 ×2(沿 X,固定于地面,z=±railZ)
  for (const sz of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(s.railLen, 0.05, 0.06), mats.rail, {
      castShadow: false,
      receiveShadow: true,
    });
    rail.position.set(0, s.railY, sz * s.railZ);
    g.add(rail);
  }

  // 顶轨(沿 X,巷道上方;两端门架立柱支撑,堆垛机顶轮沿其导向)
  const topRail = mesh(new THREE.BoxGeometry(s.railLen, 0.06, 0.06), mats.rail, {
    castShadow: false,
  });
  topRail.position.set(0, s.topRailY, 0);
  g.add(topRail);
  for (const sx of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(0.14, s.gateH, 0.14), mats.col, {
      castShadow: false,
    });
    post.position.set(sx * s.gateX, s.gateH / 2, 0);
    g.add(post);
  }

  // 堆垛机可动部分(沿 X 行走;行走范围 ±travel,列中心 -27.5..27.5 均可及)
  const stacker = new THREE.Group();
  stacker.name = '堆垛机(行走)';

  // 底部行走梁(连接两底轮)+ 底轮 ×2(轴沿 X,绕 X 滚动)
  const baseBeam = mesh(new THREE.BoxGeometry(0.4, 0.12, s.railZ * 2 + 0.1), mats.tie, {
    receiveShadow: true,
  });
  baseBeam.position.set(0, s.railY + 0.1, 0);
  stacker.add(baseBeam);
  for (const sz of [-1, 1]) {
    const wheel = mesh(new THREE.CylinderGeometry(s.wheelR, s.wheelR, 0.08, 14), mats.wheel, {
      castShadow: false,
    });
    wheel.rotation.z = Math.PI / 2; // 轴沿 X(行走方向),轮绕 X 滚
    wheel.position.set(0, s.wheelR, sz * s.railZ);
    stacker.add(wheel);
  }
  // T-029 底部行走驱动电机(行走梁 +X 侧外挂,轴沿 X 直连底轮,体现"下部驱动")
  const baseMotor = mesh(
    new THREE.CylinderGeometry(s.baseMotor.r, s.baseMotor.r, s.baseMotor.len, 14),
    mats.motor,
    { castShadow: false }
  );
  baseMotor.rotation.z = Math.PI / 2;
  baseMotor.position.set(0.2 + s.baseMotor.len / 2, s.railY + 0.1, 0);
  baseMotor.name = '底部驱动电机';
  stacker.add(baseMotor);

  // 单立柱(箱型,悬臂式,巷道中心 z=0,高于货架 6.5)
  const col = mesh(new THREE.BoxGeometry(s.colW, s.h, s.colW), mats.col, { receiveShadow: true });
  col.position.set(0, s.h / 2, 0);
  stacker.add(col);
  // T-029 立柱升降导轨条 ×2(贴立柱 ±X 面,沿 Y 全长,凸出柱面;载货台滑套沿其导向)
  for (const sx of [-1, 1]) {
    const guideRail = mesh(
      new THREE.BoxGeometry(s.colGuide.t, s.h, s.colGuide.w),
      mats.guide,
      { castShadow: false }
    );
    guideRail.position.set(sx * (s.colW / 2 + s.colGuide.protr), s.h / 2, 0);
    guideRail.name = '立柱升降导轨';
    stacker.add(guideRail);
  }

  // T-029 顶部行走小车(驱动箱 + 驱动电机,贴立柱顶端;与顶部导向轮构成"上部导向驱动")
  const topCar = mesh(new THREE.BoxGeometry(s.topCar.len, s.topCar.h, s.topCar.wid), mats.tie, {
    castShadow: false,
  });
  topCar.position.set(0, s.h - s.topCar.h / 2 - 0.02, 0);
  topCar.name = '顶部行走小车';
  stacker.add(topCar);
  const topMotor = mesh(
    new THREE.CylinderGeometry(s.topMotor.r, s.topMotor.r, s.topMotor.len, 14),
    mats.motor,
    { castShadow: false }
  );
  topMotor.rotation.z = Math.PI / 2;
  topMotor.position.set(s.topCar.len / 2 + s.topMotor.len / 2, s.h - s.topCar.h / 2 - 0.02, 0);
  topMotor.name = '顶部驱动电机';
  stacker.add(topMotor);

  // 顶部导向轮(贴顶轨下缘,轴沿 X)
  const topWheel = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), mats.wheel, {
    castShadow: false,
  });
  topWheel.rotation.z = Math.PI / 2;
  topWheel.position.set(0, s.topRailY + 0.06, 0);
  stacker.add(topWheel);

  // 载货台(可动):平台 + 台底加强筋 + 立柱滑套 ×2 + 两侧护栏 + 三级伸缩叉
  const lift = new THREE.Group();
  lift.name = '载货台(升降)';
  lift.position.set(0, s.baseY, 0);

  const table = mesh(new THREE.BoxGeometry(s.table.len, s.table.t, s.table.wid), mats.table, {
    receiveShadow: true,
  });
  lift.add(table);
  // T-029 台底加强筋 ×2(沿 Z,台底焊接筋)
  for (const sx of [-1, 1]) {
    const rib = mesh(new THREE.BoxGeometry(s.rib.w, s.rib.h, s.table.wid - 0.1), mats.tie, {
      castShadow: false,
    });
    rib.position.set(sx * (s.table.len / 2 - 0.18), -s.table.t / 2 - s.rib.h / 2, 0);
    rib.name = '台底加强筋';
    lift.add(rib);
  }
  // 滑套(包立柱的导向块,前后各一,随台升降)
  for (const sz of [-1, 1]) {
    const guide = mesh(new THREE.BoxGeometry(s.colW + 0.04, 0.32, 0.28), mats.guide, {
      castShadow: false,
    });
    guide.position.set(0, 0.16, sz * 0.3);
    lift.add(guide);
  }
  // T-029 载货台两侧护栏(沿 X 两端各 1 组:立柱×2 + 上横杆 + 顶部安全黄警示条;
  //   货叉沿 Z 伸缩不受挡,防货箱沿 X 滑落)
  for (const sx of [-1, 1]) {
    const gx = sx * (s.table.len / 2 - 0.02);
    for (const sz of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(s.guard.post, s.guard.h, s.guard.post), mats.col, {
        castShadow: false,
      });
      post.position.set(gx, s.table.t / 2 + s.guard.h / 2, sz * (s.table.wid / 2 - s.guard.post / 2));
      lift.add(post);
    }
    const railBar = mesh(
      new THREE.CylinderGeometry(s.guard.railR, s.guard.railR, s.table.wid - s.guard.post * 2, 12),
      mats.guide,
      { castShadow: false }
    );
    railBar.rotation.x = Math.PI / 2; // 轴沿 Z(护栏横杆)
    railBar.position.set(gx, s.table.t / 2 + s.guard.h - s.guard.railR * 2, 0);
    lift.add(railBar);
    // 顶部安全黄警示条(自发光,呼应全厂警示色)
    const warn = mesh(
      new THREE.BoxGeometry(0.04, s.guard.warn, s.table.wid - s.guard.post * 2),
      mats.yellow,
      { castShadow: false }
    );
    warn.position.set(gx, s.table.t / 2 + s.guard.h + s.guard.warn / 2, 0);
    warn.name = '载货台护栏';
    lift.add(warn);
  }

  // 三级伸缩叉(T-029):叉座横梁 + 外叉 ×2(固定滑轨)+ 中叉组(半行程)+ 上叉组(全行程)
  // 层级抬升 stageLift:外叉 y=0 → 中叉 y=1× → 上叉 y=2×,侧面可见三层叉结构
  const fork = new THREE.Group();
  fork.name = '货叉(伸缩)';
  fork.position.set(0, s.table.t / 2 + 0.02, 0);
  const forkBeam = mesh(new THREE.BoxGeometry(0.5, 0.06, 0.3), mats.table, { castShadow: false });
  forkBeam.position.set(0, 0.03, 0);
  fork.add(forkBeam);
  // 外叉 ×2(固定于叉座,起滑轨与限位作用;叉体内藏叉座,仅两端露出)
  for (const sz of [-1, 1]) {
    const tine = mesh(new THREE.BoxGeometry(s.fork.w, s.fork.t, s.fork.extL), mats.fork, {
      castShadow: false,
    });
    tine.position.set(sz * s.fork.z, 0, 0);
    fork.add(tine);
  }
  // 中叉 ×2(半行程滑出,层级高于外叉)
  const forkMid = new THREE.Group();
  forkMid.name = '中叉(半行程)';
  forkMid.position.set(0, s.fork.stageLift, 0);
  for (const sz of [-1, 1]) {
    const tine = mesh(new THREE.BoxGeometry(s.fork.w, s.fork.t, s.fork.midL), mats.fork, {
      castShadow: false,
    });
    tine.position.set(sz * s.fork.z, 0, 0);
    forkMid.add(tine);
  }
  fork.add(forkMid);
  // 上叉 ×2(全行程滑出,承载面:防滑垫 + 叉尖微翘)
  const forkTop = new THREE.Group();
  forkTop.name = '上叉(全行程)';
  forkTop.position.set(0, s.fork.stageLift * 2, 0);
  for (const sz of [-1, 1]) {
    const tine = mesh(new THREE.BoxGeometry(s.fork.w, s.fork.t, s.fork.topL), mats.fork, {
      castShadow: false,
    });
    tine.position.set(sz * s.fork.z, 0, 0);
    forkTop.add(tine);
    // 叉尖微翘(增强真实感)
    const tip = mesh(new THREE.BoxGeometry(s.fork.w, 0.02, 0.08), mats.fork, { castShadow: false });
    tip.position.set(sz * s.fork.z, s.fork.t / 2 + 0.015, s.fork.topL / 2 + 0.04);
    forkTop.add(tip);
    // 承载面防滑垫(深色橡胶条,贴叉体上表面,防货箱滑动)
    const pad = mesh(new THREE.BoxGeometry(s.fork.w, s.fork.padT, s.fork.topL * 0.8), mats.padRubber, {
      castShadow: false,
    });
    pad.position.set(sz * s.fork.z, s.fork.t / 2 + s.fork.padT / 2, 0);
    forkTop.add(pad);
  }
  fork.add(forkTop);

  // T-043 搬运货箱(存取货动作的"在途货箱"):挂在货叉(上叉)下,随叉伸缩移动、
  //   随载货台升降;取货托起后显示(carry=true)、放货放下后隐藏(carry=false);
  //   样式与货位货箱/AGV 负载同款(木托盘 + 玻璃片垛),底缘贴叉面。
  const carry = new THREE.Group();
  carry.name = '搬运货箱';
  {
    const b = ASRS.rack.bin;
    const binH = b.palletT + b.glassN * b.glassT + (b.glassN - 1) * 0.015; // 货箱总高(托盘+玻璃垛+垫纸)
    const forkRel = s.table.t / 2 + 0.02 + s.fork.stageLift * 2; // 上叉组相对载货台组原点高
    carry.position.set(0, s.fork.faceH - forkRel + binH / 2, 0); // 底面贴叉面(faceH 含间隙)
    // 木托盘
    const cPallet = mesh(new THREE.BoxGeometry(b.len, b.palletT, b.wid), mats.pallet, {
      castShadow: false,
    });
    cPallet.position.set(0, -binH / 2 + b.palletT / 2, 0);
    carry.add(cPallet);
    // 玻璃片垛(片 + 垫纸交替,半透明)
    let gy = -binH / 2 + b.palletT;
    for (let i = 0; i < b.glassN; i++) {
      const sheet = mesh(new THREE.BoxGeometry(b.glassLen, b.glassT, b.glassWid), mats.binGlass, {
        castShadow: false,
      });
      sheet.position.set(0, gy + b.glassT / 2, 0);
      carry.add(sheet);
      gy += b.glassT;
      if (i < b.glassN - 1) {
        const pad = mesh(new THREE.BoxGeometry(b.glassLen, 0.015, b.glassWid), mats.pad, {
          castShadow: false,
        });
        pad.position.set(0, gy + 0.0075, 0);
        carry.add(pad);
        gy += 0.015;
      }
    }
  }
  carry.visible = false; // 初始空叉(不载货)
  forkTop.add(carry);

  lift.add(fork);
  stacker.add(lift);
  g.add(stacker);
  group.add(g);

  return { stacker, lift, fork, forkMid, forkTop, carry };
}

// ---------- ③ 出入库输送线(辊道沿 Z,托盘沿 Z 往复送料) ----------
// 返回:{ rollers 输送辊×N(滚动)、pallet 托盘(沿 Z 送进) }
function addConveyor(group, mats) {
  const c = ASRS.conveyor;
  const g = new THREE.Group();
  g.name = '出入库输送线';
  g.position.set(c.x, 0, 0); // 巷道西端外侧;线体沿 Z 由内部件布置(zFrom/zTo 相对巷道中心)

  // 侧板 ×2(沿 Z,线体两侧)
  for (const sx of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(0.06, 0.18, c.len), mats.conveyor, {
      receiveShadow: true,
    });
    side.position.set(sx * (c.wid / 2 - 0.03), c.topY - 0.09, (c.zFrom + c.zTo) / 2);
    g.add(side);
  }
  // 端板 ×2
  for (const sz of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(c.wid, 0.18, 0.06), mats.conveyor, {
      castShadow: false,
    });
    end.position.set(0, c.topY - 0.09, sz > 0 ? c.zFrom : c.zTo);
    g.add(end);
  }
  // 支腿 ×4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.08, c.topY - 0.09, 0.08), mats.leg, {
        castShadow: false,
      });
      leg.position.set(sx * (c.wid / 2 - 0.12), (c.topY - 0.09) / 2, sz > 0 ? c.zFrom : c.zTo);
      g.add(leg);
    }
  }
  // 输送辊 ×N(InstancedMesh):轴沿 X,沿 Z 排布;主循环 im.rotation.y = t * speed
  //   性能:N 根同型 CylinderGeometry 共享,主循环单赋值
  const rollersIM = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.zTo + 0.3,
    topY: c.topY, axis: 'x', mat: mats.roller, segments: 14,
  });
  g.add(rollersIM);
  // 线上入库玻璃托盘(可动,沿 Z 往复送料;样式与 AGV 负载同款)
  const pallet = new THREE.Group();
  pallet.name = '入库玻璃托盘';
  const p = c.pallet;
  const tray = mesh(new THREE.BoxGeometry(p.len, p.t, p.wid), mats.palletM, { receiveShadow: true });
  tray.position.set(0, c.topY + p.t / 2, 0);
  pallet.add(tray);
  let gy = c.topY + p.t;
  for (let i = 0; i < p.glassN; i++) {
    const sheet = mesh(new THREE.BoxGeometry(p.len - 0.15, p.glassT, p.wid - 0.15), mats.binGlass);
    sheet.position.set(0, gy + p.glassT / 2, 0);
    pallet.add(sheet);
    gy += p.glassT;
  }
  g.add(pallet);

  group.add(g);
  return { rollers: rollersIM, pallet };
}

// ---------- ④ 中文铭牌(南排货架南立面,面朝北主干道) ----------
function addSign(group, mats) {
  const s = ASRS.sign;
  const sign = mesh(new THREE.PlaneGeometry(s.w, s.h), mats.sign, { castShadow: false });
  sign.position.set(0, s.y, s.z);
  group.add(sign);
}

// ---------- 入口:构建智能立体仓库 ----------
export function createAsrsWarehouse(scene) {
  const d = ASRS;
  const root = new THREE.Group();
  root.name = '智能立体仓库(AS/RS)';
  const mats = createMaterials();

  addRack(root, mats);
  const { stacker, lift, fork, forkMid, forkTop, carry } = addStacker(root, mats);
  const { rollers, pallet } = addConveyor(root, mats);
  addSign(root, mats);

  // S3 建模真实性:操作侧附件(真实立体库 100% 配备,缺了像"设备自己在跑没人管")
  // 落位货架西端南侧(相对坐标,见 ASRS.operator;不占巷道与出入库输送线)
  if (d.operator && d.operator.enabled !== false) {
    const oc = d.operator;
    const console1 = createOperatorConsole({ label: '智能仓储', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '智能仓储', ...oc });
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
      stacker, // 堆垛机整机(沿 X 行走)
      lift, // 载货台(沿立柱升降)
      fork, // 叉座 + 外叉(固定于载货台)
      forkMid, // 中叉(半行程伸缩)
      forkTop, // 上叉(全行程伸缩,承载面)
      carry, // 搬运货箱(T-043:挂上叉随动,取货托起显示/放货放下隐藏)
      rollers, // 出入库输送辊 ×10(滚动)
      pallet, // 线上入库玻璃托盘(沿 Z 送进)
    },
  };
}
