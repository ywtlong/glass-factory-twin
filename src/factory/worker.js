// 工位人员模块(U-01,2026-08-19):1:1 还原真实工厂生产 —— 各工位作业人员。
// 设计:低多边形人形(安全帽/工装/工种配色),待机-作业微动作(update 驱动),
//       动作与工位节拍联动(S-04:按设备在制状态 p∈[0,1] 插值作业姿态)。
//       遵循全厂材质约定(MeshStandardMaterial)。
// 复用模式:与 fx/road-traffic.js 等同构 —— createWorker(scene, cfg) 返回 { group, update, joints },
//       主循环统一调用 update(t)。
import * as THREE from 'three';

// A5 人员安全联锁(2026-10-19):人员等效占位半径(m)—— AGV 净距换算时扣除。
//   依据:ISO 3691-4 人员检测以 **φ200mm × 600mm 圆柱**为测试件(半径 0.1 m);
//   真人肩宽约 0.5 m,故按"人体外缘"取 **0.25 m**,与安全扫描仪"检测到人即按
//   人体外缘计净距"语义一致(不低估,安全侧)。
export const PERSON_RADIUS = 0.25;

// A5 第 2 轮(2026-10-20):步行**单步长**(m)—— 成人常速单步 0.7~0.8 m,取 0.75。
//   步态按**行走里程**推进(而非按时间):步频 = 步行速度 ÷ 步长
//   = 1.3 ÷ 0.75 ≈ 1.73 步/s ≈ 104 步/min,落成人常速步频 100~120 步/min 区间 ——
//   速度变了腿摆频率自然跟着变,不会出现"人走得快腿却慢慢摆"的失真。
//   与 SIM.patrol.stepLen 同值(单一事实源由 test-a5-patrol 断言守护)。
export const STEP_LEN = 0.75;

// 工种配色(帽色 / 工装色) + PPE 标记
// L2 形态补齐(2026-09-29,依联网检索规范):
//   · **安全帽颜色按岗区分**(行业惯例):**黄 = 一线操作工**(切割/磨边/合片/包装/叉车)、
//     **蓝 = 技术 / 质检岗**(灯检质检员)、**红 = 安全 / 管理岗**(巡检员)。
//     原实现把质检/合片/包装统一用橙色(0xff7a1a),不符惯例 —— 已按岗修正。
//   · **防割手套** `glove`:玻璃边缘锋利,切割 / 搬运 / 包装岗须佩 5 级防割手套;
//   · **护臂** `armGuard`:磨边 / 掰片岗防玻璃碎屑划伤(护臂约 35cm);
//   · **反光背心** `vest`:叉车 / AGV 通行区作业岗(厂内交通安全要求)。
const JOB = {
  uptable:    { hat: 0xf2c200, suit: 0x2f6fb0, glove: true, label: '上片工' },     // 切割线上片
  breaker:    { hat: 0xf2c200, suit: 0x50646e, glove: true, armGuard: true, label: '掰片分拣工' }, // 气浮掰片台
  edging:     { hat: 0xf2c200, suit: 0x2f6fb0, glove: true, armGuard: true, label: '磨边工' },     // 磨边联线
  iglight:    { hat: 0x2b6cb0, suit: 0x3a8f6f, label: '灯检质检员' }, // 中空线灯检(**蓝帽:技术/质检**)
  laminator:  { hat: 0xf2c200, suit: 0x6f4a8f, glove: true, label: '夹胶合片工' }, // 夹胶线合片室
  packaging:  { hat: 0xf2c200, suit: 0x8a5a2b, glove: true, label: '包装工' },     // 成品包装
  forklift:   { hat: 0xf2c200, suit: 0x4a4a4a, vest: true, label: '叉车司机' },   // 原片/成品转运(**反光背心**)
  inspector:  { hat: 0xff3b30, suit: 0x2b5f8a, label: '巡检员' },   // 安全巡检(**红帽:安全/管理**)
};

function box(w, h, d, color, rough = 0.7) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 })
  );
  m.castShadow = true;
  return m;
}

// 创建单个工位人员。cfg: { job, x, z, ry }
export function createWorker(cfg = {}) {
  const key = cfg.job && JOB[cfg.job] ? cfg.job : 'inspector'; // 非法/缺省 job 回退巡检员
  const job = JOB[key];
  const g = new THREE.Group();
  g.name = `worker-${key}`;

  // 腿(A5 第 2 轮改为**髋/膝两级铰接**:巡检步态需要腿部自由度)
  //   髋关节 y=0.83(大腿顶端)/ 膝关节 y=0.42(小腿顶端);子件坐标均相对父组关节原点。
  const legMat = 0x2b2f36;
  const hipL = new THREE.Group(); hipL.position.set(-0.1, 0.83, 0);
  const hipR = new THREE.Group(); hipR.position.set(0.1, 0.83, 0);
  const thighL = box(0.13, 0.42, 0.16, legMat); thighL.position.set(0, -0.21, 0);
  const thighR = box(0.13, 0.42, 0.16, legMat); thighR.position.set(0, -0.21, 0);
  const kneeL = new THREE.Group(); kneeL.position.set(0, -0.41, 0);
  const kneeR = new THREE.Group(); kneeR.position.set(0, -0.41, 0);
  const shinL = box(0.12, 0.42, 0.14, legMat); shinL.position.set(0, -0.21, 0);
  const shinR = box(0.12, 0.42, 0.14, legMat); shinR.position.set(0, -0.21, 0);
  // 鞋
  const shoeL = box(0.14, 0.08, 0.22, 0x111316); shoeL.position.set(0, -0.38, 0.04);
  const shoeR = box(0.14, 0.08, 0.22, 0x111316); shoeR.position.set(0, -0.38, 0.04);
  hipL.add(thighL, kneeL); hipR.add(thighR, kneeR);
  kneeL.add(shinL, shoeL); kneeR.add(shinR, shoeR);

  // 躯干(工装)
  const torso = box(0.42, 0.62, 0.24, job.suit); torso.position.set(0, 1.12, 0);

  // 手臂(上臂 + 前臂),肩部铰接点便于摆动
  const armL = new THREE.Group(); armL.position.set(-0.26, 1.4, 0);
  const upperL = box(0.12, 0.34, 0.14, job.suit); upperL.position.set(0, -0.17, 0);
  const foreL = box(0.11, 0.34, 0.12, 0xd8b48a); foreL.position.set(0, -0.51, 0);
  armL.add(upperL, foreL);
  const armR = new THREE.Group(); armR.position.set(0.26, 1.4, 0);
  const upperR = box(0.12, 0.34, 0.14, job.suit); upperR.position.set(0, -0.17, 0);
  const foreR = box(0.11, 0.34, 0.12, 0xd8b48a); foreR.position.set(0, -0.51, 0);
  armR.add(upperR, foreR);

  // 头 + 安全帽
  const head = box(0.22, 0.24, 0.22, 0xd8b48a); head.position.set(0, 1.66, 0);
  // 2026-11-10 减面:安全帽半球 16×12(368 三角)→ 10×6(120 三角)。半球迷你件在
  //   厂级视距下无法分辨 12 段与 6 段的差别,8 名工人合计省 ~2.0k 三角(纯无效面)。
  const hatDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: job.hat, roughness: 0.5 })
  );
  hatDome.position.set(0, 1.78, 0);
  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: job.hat, roughness: 0.5 })
  );
  hatBrim.position.set(0, 1.78, 0);

  // ---------- L2 形态补齐:PPE 细节(依联网检索规范,2026-09-29) ----------
  // ① 反光条(GB 20653-2020:反光材料带宽 ≥25mm;厂内 AGV/叉车通行区作业须高可视)——
  //    躯干**前胸 + 后背**各一条横带,取 50mm 宽(满足 1 级要求,企业实例常用 5cm)。
  const reflMat = new THREE.MeshStandardMaterial({ color: 0x9ef01a, roughness: 0.35, metalness: 0.1 });
  const reflFw = 0.42 + 0.006; // 略宽于躯干,贴于表面
  const reflH = 0.05; // 50mm ≥ 标准 25mm
  const reflD = 0.006;
  const reflFront = new THREE.Mesh(new THREE.BoxGeometry(reflFw, reflH, reflD), reflMat);
  reflFront.position.set(0, 1.28, job.vest ? 0.146 : 0.12 + reflD / 2); // 前胸(穿背心时外扩)
  const reflBack = reflFront.clone();
  reflBack.position.set(0, 1.28, -(job.vest ? 0.146 : 0.12 + reflD / 2)); // 后背
  g.add(reflFront, reflBack);

  // ② 反光背心(叉车 / 通行区岗):前后两片薄壳(不遮工装色)+ 背部竖向反光带
  if (job.vest) {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x1a7f37, roughness: 0.7 });
    for (const sz of [1, -1]) {
      const vp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.02), vestMat);
      vp.position.set(0, 1.12, sz * 0.14);
      vp.castShadow = true;
      g.add(vp);
    }
  }

  // ③ 防割手套(切割 / 搬运 / 包装岗):前臂末端(手部)深灰护手套(5 级防割手套)
  if (job.glove) {
    const gloveMat = 0x3f4650;
    const gloveL = box(0.125, 0.13, 0.14, gloveMat);
    gloveL.position.set(0, -0.62, 0);
    const gloveR = box(0.125, 0.13, 0.14, gloveMat);
    gloveR.position.set(0, -0.62, 0);
    armL.add(gloveL);
    armR.add(gloveR);
  }

  // ④ 护臂(磨边 / 掰片岗):前臂外侧护套(约 35cm 量级,防玻璃碎屑划伤)
  if (job.armGuard) {
    const guardMat = 0x2f3a44;
    const guardL = box(0.135, 0.30, 0.15, guardMat);
    guardL.position.set(0, -0.42, 0);
    const guardR = box(0.135, 0.30, 0.15, guardMat);
    guardR.position.set(0, -0.42, 0);
    armL.add(guardL);
    armR.add(guardR);
  }

  g.add(hipL, hipR, torso, armL, armR, head, hatDome, hatBrim);

  const joints = { armL, armR, torso, head, hipL, hipR, kneeL, kneeR };
  if (cfg.x !== undefined) g.position.set(cfg.x, 0, cfg.z ?? 0);
  if (cfg.ry !== undefined) g.rotation.y = cfg.ry;

  // 动作相位(确定性,无随机,便于自动化断言)
  let phase = 0;
  // A5 第 2 轮:步态状态(巡检动线驱动)
  //   walkDist = 累计行走里程(m);walkEase = 行走权重 0~1(起步/驻留平滑过渡)
  let walkDist = 0;
  let walkEase = 0;
  // S-04:作业姿态参数(待机 vs 作业目标),空值则退化到纯待机
  //   uptable(上片工):右臂前伸取片,躯干微前倾
  //   breaker(掰片分拣工):双臂抬起分拣状(跟随掰片顶杆节拍)
  //   edging(磨边工):躯干前倾俯身观察,双臂下垂
  //   iglight(灯检):头部微点动(幅度已极小),基本静止
  //   laminator(夹胶合片工):右臂前伸铺膜,左臂辅助(跟随合片节拍)
  //   packaging(包装工):双臂抬起搬运状
  //   forklift(叉车):转向微摆
  //   inspector(巡检):正常步行摆臂
  const POSE = {
    uptable:    { armR_up: 0.28, armL_side: 0.08, torso_fwd: 0.04, armAmp: 0.12 },
    breaker:    { armL_up: 0.16, armR_up: 0.16, torso_fwd: 0.06, armAmp: 0.10 },
    edging:     { torso_fwd: 0.09, armAmp: 0.05 },
    iglight:    { armAmp: 0.04, head_tilt: 0.02 },
    laminator:  { armR_up: 0.30, armL_side: 0.10, torso_fwd: 0.05, armAmp: 0.09 },
    packaging:  { armL_up: 0.22, armR_up: 0.22, armAmp: 0.06 },
    forklift:   { armL_side: 0.10, armR_side: -0.06, armAmp: 0.07 },
    inspector:  { armAmp: 0.14 },
  };
  const basePose = POSE[key] || {};
  // S-04 作业活动度:共享引用,update 读 / setLinkedActivity 写
  const act = {
    uptable: 0, breaker: 0, edging: 0, iglight: 0,
    laminator: 0, packaging: 0, forklift: 0, inspector: 0,
  };

  const update = (t) => {
    phase = t;
    const swing = Math.sin(t * 1.6);
    // S-04:按工种叠加作业姿态(p 已从 act 读取)
    const pU = act.uptable, pB = act.breaker, pE = act.edging, pI = act.iglight,
          pL = act.laminator, pH = act.packaging, pF = act.forklift, pS = act.inspector;
    // 基础臂摆(待机时持续微动)
    const baseAmp = key === 'iglight' ? 0.06 : 0.16;
    const swingAmp = baseAmp * (1 - 0.3 * pE); // 磨边时双臂下垂,摆动减弱
    armL.rotation.x = swing * swingAmp + pF * (basePose.armL_side || 0);
    armR.rotation.x = -swing * swingAmp;
    // 作业姿态叠加
    if (pU > 0) {
      armR.rotation.x += pU * basePose.armR_up;   // 右臂前伸取片
      armL.rotation.x += pU * basePose.armL_side; // 左臂辅助支撑
    }
    if (pB > 0) {
      armL.rotation.x += pB * basePose.armL_up;   // 双臂抬起分拣
      armR.rotation.x += pB * basePose.armR_up;
    }
    if (pL > 0) {
      armR.rotation.x += pL * basePose.armR_up;   // 右臂前伸铺膜
      armL.rotation.x += pL * basePose.armL_side; // 左臂辅助抚平
    }
    if (pH > 0) {
      armL.rotation.x += pH * basePose.armL_up;
      armR.rotation.x += pH * basePose.armR_up;
    }
    // 躯干前倾(磨边/上片/掰片/合片时明显)
    const lean = (pU + pB + pE + pL) * (basePose.torso_fwd || 0);
    torso.rotation.x = -lean; // 负值 = 前倾
    torso.position.y = 1.12 + Math.sin(t * 2.0) * 0.01 - lean * 0.15;
    // 灯检员头部微点动
    if (pI > 0 && basePose.head_tilt) {
      head.rotation.x = pI * basePose.head_tilt * Math.sin(t * 3.2);
    }

    // ---------- A5 第 2 轮:巡检步态(由**行走里程**驱动) ----------
    //   整步态周期 = 2 × STEP_LEN;sin 半周期 = 单步(左右腿交替)。
    //   行走时:髋部前后摆 + 膝部后屈(仅向后,不允许反关节)+ 双臂反相 + 重心起伏 2cm。
    //   walkEase=0(驻留/未接线)→ 全部归零,与旧版静止行为**完全一致**(零回归)。
    const gE = walkEase;
    if (gE > 0.001) {
      const gait = (walkDist / STEP_LEN) * Math.PI;
      const sw = Math.sin(gait) * gE;
      hipL.rotation.x = sw * 0.55;
      hipR.rotation.x = -sw * 0.55;
      // 膝只向后屈(Math.max(0,…)取正半周),相位滞后髋 1.0 rad
      kneeL.rotation.x = -Math.max(0, Math.sin(gait - 1.0)) * 0.8 * gE;
      kneeR.rotation.x = -Math.max(0, Math.sin(gait - 1.0 + Math.PI)) * 0.8 * gE;
      armL.rotation.x += -sw * 0.45; // 双臂与同侧腿反相(正常步态)
      armR.rotation.x += sw * 0.45;
      torso.position.y += Math.abs(Math.cos(gait)) * 0.02 * gE; // 重心随步起伏
    } else {
      hipL.rotation.x = 0; hipR.rotation.x = 0;
      kneeL.rotation.x = 0; kneeR.rotation.x = 0;
    }
  };
  update(0);

  const api = {
    group: g, update, joints, job: key, label: job.label, count: 1, act,
    // A5 第 2 轮:步态推进(巡检动线每帧调用)
    //   dd      = 本帧行走里程(m,由 sample.dist 差分得来)
    //   walking = 是否处于行走段(驻留检查时传 false)
    //   ease    = 起步/驻留平滑系数(0~1,默认 0.15;传 1 = 瞬时切换,便于断言)
    stepGait(dd, walking, ease = 0.15) {
      walkDist += Number.isFinite(dd) && dd > 0 ? dd : 0;
      const target = walking ? 1 : 0;
      const k = Number.isFinite(ease) ? Math.max(0, Math.min(1, ease)) : 0.15;
      walkEase += (target - walkEase) * k;
      return { walkDist, walkEase };
    },
    // 步态只读快照(无头探针/断言用)
    gaitState() {
      return {
        dist: walkDist,
        ease: walkEase,
        stepLen: STEP_LEN,
        cadence: (STEP_LEN > 0 ? 60 : 0), // 步频由调用方按 v/stepLen 计算,见 patrol-route
      };
    },
  };
  return api;
}

// S-04 设备活动度类型定义(键名与 glass-sim perState 中文状态名映射)
// perState keys: '待切割','切割','磨边','清洗','钢化','中空','夹胶','成品'(见 simulation-config.states)
const PERSTATE_TO_JOB = {
  '切割':   'uptable',   // 切割上片 → 上片工
  '磨边':   'edging',    // 磨边线
  '清洗':   'edging',    // 磨边线上游清洗 → 磨边工关注
  '钢化':   'uptable',   // 钢化线上片台 → 上片工
  '中空':   'iglight',   // 中空线灯检台 → 灯检员
  '夹胶':   'laminator', // 夹胶线合片室 → 夹胶合片工(U-01 二批)
  '成品':   'packaging', // 成品区包装
  '待切割': 'forklift',  // 原片堆场取料 → 叉车司机
};
// 反向:job → [perState键列表](多对一映射,如 packaging←'夹胶'+'成品')
const JOB_TO_PSTATES = {};
for (const [k, v] of Object.entries(PERSTATE_TO_JOB)) {
  if (!JOB_TO_PSTATES[v]) JOB_TO_PSTATES[v] = [];
  JOB_TO_PSTATES[v].push(k);
}

// 批量创建(配置数组)。返回 { group(父组), workers[], update, stats }
// 第三参 opts.keepOnDutyJobs(可选,默认空 = 与旧版逐位一致):**班制减员的岗位保留名单**,
//   见 `SIM.keepOnDutyJobs`(单一事实源)。
export function createWorkers(scene, list = [], opts = {}) {
  const parent = new THREE.Group();
  parent.name = 'workers';
  const workers = [];
  for (const cfg of list) {
    const w = createWorker(cfg);
    parent.add(w.group);
    workers.push(w);
  }
  scene.add(parent);
  // A5 第 3 轮:保留岗位标记(构造期一次性判定,运行期零分配)
  const keepJobs = Array.isArray(opts.keepOnDutyJobs) ? opts.keepOnDutyJobs : [];
  const isKeep = new Uint8Array(workers.length);
  for (let i = 0; i < workers.length; i++) {
    if (keepJobs.indexOf(workers[i].job) >= 0) isKeep[i] = 1;
  }
  const showFlags = new Uint8Array(workers.length); // setShiftVisibility 复用(每帧零分配)
  // A5:在场人员位姿池(与 workers 一一对应,复用以避免每帧分配)
  const posPool = workers.map(() => ({ x: 0, z: 0, r: PERSON_RADIUS }));
  const posOut = [];

  const update = (t) => { for (const w of workers) w.update(t); };
  update(0);
  return {
    group: parent,
    workers,
    update,
    stats: {
      enabled: true,
      count: workers.length,
      jobs: workers.map((w) => w.job),
      labels: workers.map((w) => w.label),
      // A5 第 3 轮:班制减员的岗位保留名单(便于探针/断言核对单一事实源)
      keepJobs: keepJobs.slice(),
    },
    // A5 人员安全联锁:供 AGV 人员防护层(ISO 3691-4 三区)取"**在场人员**"位姿。
    //   仅返回**可见**人员 —— 班制隐藏(夜班减员)= 人不在场,不参与联锁,
    //   与"班制 × 人因 × 安全联锁"动作一致性同源(避免"没人却停车"的矛盾)。
    //   复用同一组对象(posPool/posOut),**每帧零分配**,避免 GC 抖动。
    positions() {
      posOut.length = 0;
      for (let i = 0; i < workers.length; i++) {
        const w = workers[i];
        if (!w.group.visible) continue;
        const p = posPool[i];
        p.x = w.group.position.x;
        p.z = w.group.position.z;
        posOut.push(p);
      }
      return posOut;
    },
    // U-09 班制人员联动:夜班 workerMul=0.6 → 隐藏 40% 人员
    // 0 = 全隐藏 / 1 = 全显示 / 0.6 = 显示 60%(round(0.6*N) 人)
    //
    // A5 第 3 轮(2026-10-20):**保留岗不参与减员,且计入当班总数**。
    //   原实现按 `i < show` 取前 show 人 → 巡检员(idx 7 / 共 8)夜班**必被隐藏**,
    //   与"每班不间断巡检"矛盾(夜间全场唯一会动的人消失、AGV 人员层丢失动态输入)。
    //   现改为"两轮入选":① 保留岗优先入场 → ② 其余岗位按原顺序补足至当班总数。
    //   语义:当班总数仍 = round(N×mul)(不额外增员);mul=0(无人当班/停产)→ 全隐藏,
    //   含保留岗(人不在场即不参与联锁,与 positions() 同源)。
    setShiftVisibility(mul) {
      const n = workers.length;
      const show = n === 0 ? 0 : Math.max(0, Math.round(n * Math.max(0, Math.min(1, mul ?? 1))));
      showFlags.fill(0);
      let filled = 0;
      // ① 保留岗优先(数量超过当班总数时按序截断)
      for (let i = 0; i < n && filled < show; i++) {
        if (isKeep[i]) { showFlags[i] = 1; filled += 1; }
      }
      // ② 其余岗位按原顺序补足
      for (let i = 0; i < n && filled < show; i++) {
        if (!isKeep[i]) { showFlags[i] = 1; filled += 1; }
      }
      for (let i = 0; i < n; i++) {
        workers[i].group.visible = showFlags[i] === 1;
      }
    },
    // S-04 设备节拍绑定:传入 perState{状态名:片数},按工种更新作业姿态
    //   actX ∈ [0,1]:0 = 待机/0 片,>0 = 有在制玻璃(p=1 即满负荷作业)
    //   传入空对象 → 全部归零(待机)
    setLinkedActivity(perState) {
      const ps = perState || {};
      for (const w of workers) {
        const job = w.job;
        const targets = JOB_TO_PSTATES[job] || [];
        let p = 0;
        for (const ts of targets) {
          if (ps[ts] > 0) { p = 1; break; }
        }
        w.act.uptable   = job === 'uptable'   ? p : 0;
        w.act.breaker   = job === 'breaker'   ? p : 0;
        w.act.edging    = job === 'edging'    ? p : 0;
        w.act.iglight   = job === 'iglight'   ? p : 0;
        w.act.laminator = job === 'laminator' ? p : 0;
        w.act.packaging = job === 'packaging' ? p : 0;
        w.act.forklift  = job === 'forklift'  ? p : 0;
        w.act.inspector = job === 'inspector' ? p : 0;
      }
    },
  };
}
