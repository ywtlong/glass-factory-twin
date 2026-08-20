// 工位人员模块(U-01,2026-08-19):1:1 还原真实工厂生产 —— 各工位作业人员。
// 设计:低多边形人形(安全帽/工装/工种配色),待机-作业微动作(update 驱动),
//       动作与工位节拍联动(S-04:按设备在制状态 p∈[0,1] 插值作业姿态)。
//       遵循全厂材质约定(MeshStandardMaterial)。
// 复用模式:与 fx/road-traffic.js 等同构 —— createWorker(scene, cfg) 返回 { group, update, joints },
//       主循环统一调用 update(t)。
import * as THREE from 'three';

// 工种配色(帽色 / 工装色)
const JOB = {
  uptable:    { hat: 0xf2c200, suit: 0x2f6fb0, label: '上片工' },     // 切割线上片
  edging:     { hat: 0xf2c200, suit: 0x2f6fb0, label: '磨边工' },     // 磨边联线
  iglight:    { hat: 0xff7a1a, suit: 0x3a8f6f, label: '灯检质检员' }, // 中空线灯检
  packaging:  { hat: 0xff7a1a, suit: 0x8a5a2b, label: '包装工' },     // 成品包装
  forklift:   { hat: 0xf2c200, suit: 0x4a4a4a, label: '叉车司机' },   // 原片/成品转运
  inspector:  { hat: 0xff3b30, suit: 0x2b5f8a, label: '巡检员' },     // 安全巡检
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

  // 腿(大腿 + 小腿)
  const legMat = 0x2b2f36;
  const thighL = box(0.13, 0.42, 0.16, legMat); thighL.position.set(-0.1, 0.62, 0);
  const thighR = box(0.13, 0.42, 0.16, legMat); thighR.position.set(0.1, 0.62, 0);
  const shinL = box(0.12, 0.42, 0.14, legMat); shinL.position.set(-0.1, 0.21, 0);
  const shinR = box(0.12, 0.42, 0.14, legMat); shinR.position.set(0.1, 0.21, 0);
  // 鞋
  const shoeL = box(0.14, 0.08, 0.22, 0x111316); shoeL.position.set(-0.1, 0.04, 0.04);
  const shoeR = box(0.14, 0.08, 0.22, 0x111316); shoeR.position.set(0.1, 0.04, 0.04);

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
  const hatDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: job.hat, roughness: 0.5 })
  );
  hatDome.position.set(0, 1.78, 0);
  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: job.hat, roughness: 0.5 })
  );
  hatBrim.position.set(0, 1.78, 0);

  g.add(thighL, thighR, shinL, shinR, shoeL, shoeR, torso, armL, armR, head, hatDome, hatBrim);

  const joints = { armL, armR, torso, head };
  if (cfg.x !== undefined) g.position.set(cfg.x, 0, cfg.z ?? 0);
  if (cfg.ry !== undefined) g.rotation.y = cfg.ry;

  // 动作相位(确定性,无随机,便于自动化断言)
  let phase = 0;
  // S-04:作业姿态参数(待机 vs 作业目标),空值则退化到纯待机
  //   uptable(上片工):右臂前伸取片,躯干微前倾
  //   edging(磨边工):躯干前倾俯身观察,双臂下垂
  //   iglight(灯检):头部微点动(幅度已极小),基本静止
  //   packaging(包装工):双臂抬起搬运状
  //   forklift(叉车):转向微摆
  //   inspector(巡检):正常步行摆臂
  const POSE = {
    uptable:   { armR_up: 0.28, armL_side: 0.08, torso_fwd: 0.04, armAmp: 0.12 },
    edging:    { torso_fwd: 0.09, armAmp: 0.05 },
    iglight:   { armAmp: 0.04, head_tilt: 0.02 },
    packaging: { armL_up: 0.22, armR_up: 0.22, armAmp: 0.06 },
    forklift:  { armL_side: 0.10, armR_side: -0.06, armAmp: 0.07 },
    inspector: { armAmp: 0.14 },
  };
  const basePose = POSE[key] || {};
  // S-04 作业活动度:共享引用,update 读 / setLinkedActivity 写
  const act = { uptable: 0, edging: 0, iglight: 0, packaging: 0, forklift: 0, inspector: 0 };

  const update = (t) => {
    phase = t;
    const swing = Math.sin(t * 1.6);
    // S-04:按工种叠加作业姿态(p 已从 act 读取)
    const pU = act.uptable, pE = act.edging, pI = act.iglight, pH = act.packaging, pF = act.forklift, pS = act.inspector;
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
    if (pH > 0) {
      armL.rotation.x += pH * basePose.armL_up;
      armR.rotation.x += pH * basePose.armR_up;
    }
    // 躯干前倾(磨边/上片时明显)
    const lean = pU * (basePose.torso_fwd || 0) + pE * (basePose.torso_fwd || 0);
    torso.rotation.x = -lean; // 负值 = 前倾
    torso.position.y = 1.12 + Math.sin(t * 2.0) * 0.01 - lean * 0.15;
    // 灯检员头部微点动
    if (pI > 0 && basePose.head_tilt) {
      head.rotation.x = pI * basePose.head_tilt * Math.sin(t * 3.2);
    }
  };
  update(0);

  return { group: g, update, joints, job: key, label: job.label, count: 1, act };
}

// S-04 设备活动度类型定义(键名与 glass-sim perState 中文状态名映射)
// perState keys: '待切割','切割','磨边','清洗','钢化','中空','夹胶','成品'(见 simulation-config.states)
const PERSTATE_TO_JOB = {
  '切割':   'uptable',   // 切割上片 → 上片工
  '磨边':   'edging',    // 磨边线
  '清洗':   'edging',    // 磨边线上游清洗 → 磨边工关注
  '钢化':   'uptable',   // 钢化线上片台 → 上片工
  '中空':   'iglight',   // 中空线灯检台 → 灯检员
  '夹胶':   'packaging', // 夹胶后包装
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
export function createWorkers(scene, list = []) {
  const parent = new THREE.Group();
  parent.name = 'workers';
  const workers = [];
  for (const cfg of list) {
    const w = createWorker(cfg);
    parent.add(w.group);
    workers.push(w);
  }
  scene.add(parent);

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
    },
    // U-09 班制人员联动:夜班 workerMul=0.6 → 隐藏 40% 人员(随机选 idx 非 mod 5 的隐藏)
    // 0 = 全隐藏 / 1 = 全显示 / 0.6 = 显示 60%(保留前 floor(0.6*N) 人)
    setShiftVisibility(mul) {
      const n = workers.length;
      const show = n === 0 ? 0 : Math.max(0, Math.round(n * Math.max(0, Math.min(1, mul ?? 1))));
      for (let i = 0; i < n; i++) {
        workers[i].group.visible = i < show;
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
        w.act.edging    = job === 'edging'    ? p : 0;
        w.act.iglight   = job === 'iglight'   ? p : 0;
        w.act.packaging = job === 'packaging' ? p : 0;
        w.act.forklift  = job === 'forklift'  ? p : 0;
        w.act.inspector = job === 'inspector' ? p : 0;
      }
    },
  };
}
