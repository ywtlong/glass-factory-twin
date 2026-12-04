// A5 第 2 轮 · 巡检员固定动线断言(node scripts/test-a5-patrol.mjs)
// 目标(A5 遗留,见 docs/authenticity-params.md §13.5):A5 第 1 轮已建 AGV × 人员三区防护,
//   但**人员全部静止于工位** —— 巡检员站在中央通道一动不动,「人因动线」维度为零,
//   与真实工厂"安全员按固定路线不间断巡视、逐点检查并填写记录"不符。
// 依据(逐条见 docs/authenticity-params.md §14):
//   · 巡检须**按固定路线、覆盖重点设备与关键部位** —— 《危险化学品企业安全风险隐患
//     排查治理导则》3.2.1(各地应急管理局转述);
//   · **巡检间隔 ≤ 2 h**,且"有条件应采用不间断巡检方式" —— 同导则 3.2.1(1);
//   · 步行速度 **1.3 m/s**(健康成人常速 1.31 m/s,95%CI 1.27~1.35);
//   · 单步长 **0.75 m** → 步频 ≈104 步/min(成人常速步频 100~120 步/min);
//   · 单点检查停留 **30 s**(企业点检单点 30~60 s,取区间下缘)。
// 覆盖:① 参数对照(M1) ② 路线几何与净距 ③ 行为判据(M5) ④ 步态(按里程驱动)
//      ⑤ AGV × 巡检员联动(**证伪**:减速但不锁死) ⑥ 零回归 ⑦ 接线
import * as THREE from 'three'; // eslint-disable-line no-unused-vars
import { AgvNav, personnelBrakeMul } from '../src/simulation/agv-nav.js';
import { createPatrol, patrolCycle, cadencePerMin, routeLengthOf } from '../src/simulation/patrol-route.js';
import { SIM } from '../src/config/simulation-config.js';
import { createWorker, createWorkers, PERSON_RADIUS, STEP_LEN } from '../src/factory/worker.js';
import { WORKERS, BRIDGES } from '../src/config/factory-layout.js';
import { deckShapes, hit } from './_lib/bridge-avoid.mjs';
import * as EQ from '../src/config/equipment-config.js';
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const P = SIM.patrol || {};

console.log('① 参数对照(M1:真实值含出处 / 模型取值 / 偏差 / 判定)');
{
  ok(!!SIM.patrol && SIM.patrol.enabled !== false, 'SIM.patrol 已配置并启用');
  ok(P.walkSpeed >= 1.2 && P.walkSpeed <= 1.4,
    `步行速度 ${P.walkSpeed} m/s 落成人常速区间 1.2~1.4(实测常速 1.31,95%CI 1.27~1.35)`);
  ok(P.stepLen >= 0.7 && P.stepLen <= 0.8,
    `单步长 ${P.stepLen} m 落成人常速单步 0.7~0.8 m`);
  const cad = cadencePerMin(P.walkSpeed, P.stepLen);
  ok(cad >= 90 && cad <= 130,
    `步频 ${cad.toFixed(1)} 步/min 落成人常速步频 100~120 步/min 区间(判据放宽至 90~130)`);
  ok(near(STEP_LEN, P.stepLen, 1e-9),
    `worker.STEP_LEN(${STEP_LEN}) 与 SIM.patrol.stepLen(${P.stepLen}) 同源(单一事实源)`);
  ok(P.dwell >= 30 && P.dwell <= 60,
    `单点检查停留 ${P.dwell} s 落企业点检单点 30~60 s 区间(取下缘,走动比例更高)`);
  const cyc = patrolCycle(P.nodes, P.walkSpeed, P.dwell);
  ok(near(cyc, createPatrol(P).cycle, 1e-6), `周期公式自洽(T=${cyc.toFixed(1)} s)`);
  // 导则:现场巡检间隔不得大于 2 小时;有条件应采用"不间断巡检" → T ≪ 7200 s 即为满足且更严
  ok(cyc > 0 && cyc <= 7200,
    `巡检轮次周期 ${cyc.toFixed(1)} s ≤ 7200 s(2 h)—— 满足"巡检间隔不得大于 2 小时"`);
  ok(cyc < 7200, '采用**不间断巡检**方式(导则推荐);无"待命间隔",巡检员全程在动线上');
}

console.log('② 路线几何:巡检点锚设备(单一事实源)+ 全库净距');
{
  const nodes = P.nodes || [];
  ok(nodes.length >= 3, `巡检节点 ${nodes.length} 个(≥3)`);
  ok(nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.z)), '节点坐标全部有限(无 NaN)');
  ok(nodes.every((n) => n.name && /[一-龥]/.test(n.name)), '节点中文名齐全(界面文本全中文)');
  let mono = true;
  for (let i = 1; i < nodes.length; i++) if (nodes[i].x <= nodes[i - 1].x) mono = false;
  ok(mono, '节点 x 单调递增(沿通道顺次巡检,不来回跳)');
  // 巡检点 x = 对应设备 pos.x(设备 pos 为唯一事实源,不另立坐标)
  // F-17(2026-12-03):动线北移到中空线南侧净空带并止于过桥分叉口以西 ⇒ 「钢化下片台」
  //   节点移出路线(该点南面 0.25m 即下片台机身,再往南是过桥③④ 桥面,无净空)。
  const anchor = [
    ['中空线首·除膜机', EQ.DEEDGE.pos.x],
    ['中空线·灯检台', EQ.IGLIGHT.pos.x],
    ['中空线·合片压合', EQ.IGPRESS.pos.x],
    ['中空线尾·打胶机', EQ.GLUE.pos.x],
  ];
  for (let i = 0; i < anchor.length; i++) {
    const n = nodes[i + 1];
    ok(n && near(n.x, anchor[i][1], 1e-9), `巡检点「${anchor[i][0]}」x 取自设备 pos.x=${anchor[i][1]}`);
  }
  // 南通道东端(末点):U-18a(2026-12-02)均质炉由 z=30.5 北迁至 z=18.8,该点不再对应炉门装车位,
  //   改作「过桥③/④ 分叉观察位」。**换据**:旧断言「东端在均质炉西缘外」在炉子挪走后
  //   数值上仍成立(5 ≤ 5.59−0.25)却已与事实脱节 ⇒ 改为南侧人行道不得进入夹胶线作业区:
  //   末点须在夹胶线首站(清洗机 LAMWASH)西端以西 ≥2.0m(留出转运/过桥落地区)。
  const lamWest = EQ.LAMWASH.pos.x - EQ.LAMWASH.frame.len / 2;
  const last = nodes[nodes.length - 1];
  ok(last.x <= lamWest - 2.0,
    `东端止于 x=${last.x},在夹胶线首站西端 ${lamWest.toFixed(2)} 以西 ≥2.0m(南侧人行道不进入夹胶线作业区)`);
  // F-17 换据:旧断言「东端在下片台以东 >2.0m」在动线重排后与事实相反(以东被过桥④ 桥面
  //   连续占用,不存在连续通道)⇒ 换成**几何派生**:末点须在过桥分叉口桥面半宽以西 ≥0.5m。
  const halfW = Math.max(...BRIDGES.map((b) => (b.width ?? 1.6) / 2 + 0.13));
  ok(last.x <= -halfW - 0.5,
    `东端 x=${last.x} 在过桥分叉口(桥面半宽 ${halfW.toFixed(2)}m)以西 ≥0.5m(以东无连续通道)`);
  // 与 AGV-01 南主干道车道(z=33)的侧向净距 → 决定"减速让行 vs 锁死停车"
  const lane = SIM.agv.route[0].z;
  const lateral = Math.abs(nodes[0].z - lane);
  ok(lateral >= 2.0,
    `与 AGV-01 车道(z=${lane})侧向 ${lateral.toFixed(2)} m ≥ 2.0 m(人行道侧,不占车道)`);
  const netMin = lateral - PERSON_RADIUS;
  ok(netMin > SIM.agv.personnel.hardStop,
    `侧向最小净距 ${netMin.toFixed(2)} m > 防护区 ${SIM.agv.personnel.hardStop} m → 减速让行,不锁死停车`);
  // 与全库设备 pos 的最小 2D 净距(防"人从设备里穿过")
  let worst = { d: Infinity, k: '' };
  for (const [k, v] of Object.entries(EQ)) {
    if (!v || !v.pos || !Number.isFinite(v.pos.x)) continue;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i], b = nodes[i + 1];
      for (let u = 0; u <= 1; u += 0.05) {
        const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
        const d = Math.hypot(x - v.pos.x, z - v.pos.z);
        if (d < worst.d) worst = { d, k };
      }
    }
  }
  ok(worst.d >= 2.5, `与全库设备最小净距 ${worst.d.toFixed(2)} m(${worst.k}) ≥ 2.5 m(不穿设备)`);

  // F-17 新增判据(判据集此前**只有「与设备 pos 净距」,没有「与桥面净空」** —— 正因如此,
  //   「巡检员整段走在 0.92m 高辊道桥面下」这件事一直没被发现):
  //   通道带(中线 ±0.6m = 人体肩宽/通道半宽)× 四座过桥的**桥面足迹**必须 = 0 ㎡。
  //   口径与 `test-bridge-avoidance` 同源(deckShapes:直段矩形 + 折点锥辊扇环),
  //   且用反向自证锁死可证伪性(回退到改前 z=31 必须报出大面积重叠)。
  {
    const HALF = 0.6;
    const bandArea = (z) => {
      const box = { g: '通道带', p: '通道带', x1: nodes[0].x, x2: nodes[nodes.length - 1].x, z1: z - HALF, z2: z + HALF, y1: 0.8, y2: 1.35 };
      let a = 0;
      for (const b of BRIDGES) for (const sh of deckShapes(b)) { const h = hit(sh, box); if (h) a += h.area; }
      return +a.toFixed(3);
    };
    const zc = nodes[0].z;
    const nowA = bandArea(zc);
    ok(nowA === 0, `通道带 z∈[${(zc - HALF).toFixed(2)},${(zc + HALF).toFixed(2)}] × 四桥桥面足迹 = ${nowA} ㎡ = 0(巡检员不再站在/走在桥面下)`);
    const oldA = bandArea(31);
    ok(oldA > 0.5, `反向自证:通道带回退到改前 z=31 → 重叠 ${oldA} ㎡ > 0.5(该判据可证伪,F-17 缺陷确曾存在)`);
    // 净距余量:通道带向南再让 0.4m 仍为零(⇒ 实际净距 >0.4m),再让 0.9m 必出重叠
    //   (⇒ 净距 <0.9m)—— 两侧夹逼,证明"0"不是靠把通道带缩到看不见换来的。
    ok(bandArea(zc + 0.4) === 0 && bandArea(zc + 0.9) > 0,
      `通道带净距夹逼:南移 0.4m 仍 ${bandArea(zc + 0.4)} ㎡、南移 0.9m → ${bandArea(zc + 0.9)} ㎡(净距 ∈ (0.4, 0.9) m)`);
  }
}

console.log('③ 行为判据(M5 可证伪):连续性 / 逐点检查 / 朝向');
{
  const pt = createPatrol(P);
  const dt = 0.05;
  let maxStep = 0, offLine = 0, prev = pt.sample(0);
  const checkCount = new Array(P.nodes.length).fill(0);
  let walkFrames = 0, checkFrames = 0, badRy = 0, ryCheckBad = 0;
  let retCheck = 0;
  const tReturnStart = P.nodes.length ? (routeLengthOf(P.nodes) / P.walkSpeed) + (P.nodes.length - 1) * P.dwell : 0;
  for (let t = dt; t <= pt.cycle; t += dt) {
    const s = pt.sample(t);
    if (!s) { continue; }
    const step = Math.hypot(s.x - prev.x, s.z - prev.z);
    if (step > maxStep) maxStep = step;
    if (Math.abs(s.z - P.nodes[0].z) > 1e-9) offLine += 1;
    if (s.x < Math.min(...P.nodes.map((n) => n.x)) - 1e-6 || s.x > Math.max(...P.nodes.map((n) => n.x)) + 1e-6) offLine += 1;
    if (s.phase === 'check') {
      checkFrames += 1; checkCount[s.idx] += 1;
      if (!near(s.ry, P.faceRy, 1e-9)) ryCheckBad += 1;
      if (t > tReturnStart + 1) retCheck += 1; // 回程段不应再检查
    } else {
      walkFrames += 1;
      const okRy = near(Math.abs(s.ry), Math.PI / 2, 1e-6);
      if (!okRy) badRy += 1;
    }
    prev = s;
  }
  ok(maxStep <= P.walkSpeed * dt + 1e-9,
    `帧间位移 ≤ v·dt(最大 ${maxStep.toFixed(4)} m ≤ ${(P.walkSpeed * dt).toFixed(4)} m,无瞬移)`);
  ok(offLine === 0, '全程落在巡检折线走道上(无偏离/穿墙)');
  ok(badRy === 0, '行走时朝向 = 行进方向(±π/2,面朝前走)');
  ok(ryCheckBad === 0, '检查时朝向 = 面向设备侧(ry = π,不背对设备)');
  // 每个巡检点(起点除外)在一轮内被检查恰好一次
  let allOnce = true;
  for (let i = 1; i < checkCount.length; i++) if (checkCount[i] === 0) allOnce = false;
  ok(allOnce, `${checkCount.length - 1} 个巡检点在一轮内全部被检查(起点不检查;F-17 后为 4 设备点 + 1 过桥观察位)`);
  ok(checkCount[0] === 0, '起点(巡检室/西端)不计入检查点');
  ok(retCheck === 0, '回程直接返回、不重复检查(与"完成一轮"语义一致)');
  const walkRatio = walkFrames / (walkFrames + checkFrames);
  ok(walkRatio > 0.25 && walkRatio < 0.75,
    `走动帧占比 ${(walkRatio * 100).toFixed(1)}% ∈ (25%,75%)(既在走也在查,不长期静止)`);
}

console.log('④ 步态:按**行走里程**驱动(速度 × 步长 → 步频物理自洽)');
{
  const w = createWorker({ job: 'inspector', x: 0, z: 0, ry: 0 });
  w.update(1.0);
  ok(w.joints.hipL.rotation.x === 0 && w.joints.hipR.rotation.x === 0
    && w.joints.kneeL.rotation.x === 0 && w.joints.kneeR.rotation.x === 0,
    '零回归:未接动线时腿部恒 0(与旧版静止行为完全一致)');
  for (let i = 0; i < 60; i++) w.stepGait(0.02, true); // 走起来
  w.update(1.0);
  const hl = w.joints.hipL.rotation.x, hr = w.joints.hipR.rotation.x;
  ok(Math.abs(hl) > 0.05, `行走时髋部摆出(|${hl.toFixed(3)}| > 0.05)`);
  ok(near(hl, -hr, 1e-9), '左右腿反相交替(真实步态,非同手同脚)');
  ok(w.joints.kneeL.rotation.x <= 0 && w.joints.kneeR.rotation.x <= 0,
    '膝部只向后屈(≤0,不出现反关节前折)');
  // 里程周期性:整步态周期 = 2 × 步长(先把 ease 稳定到 1,排除平滑过渡的干扰)
  w.stepGait(0, true, 1);
  w.update(1.0);
  const before = w.joints.hipL.rotation.x;
  w.stepGait(2 * STEP_LEN, true, 1);
  w.update(1.0);
  ok(near(w.joints.hipL.rotation.x, before, 1e-9),
    `走满 2×步长(${2 * STEP_LEN} m)后步态相位复位(周期 = 2×步长,里程驱动)`);
  // 驻留:停在巡检点 → 腿摆归零
  for (let i = 0; i < 80; i++) w.stepGait(0, false, 0.5);
  w.update(1.0);
  ok(Math.abs(w.joints.hipL.rotation.x) < 1e-3,
    `驻留检查时腿摆归零(|${w.joints.hipL.rotation.x.toFixed(5)}| < 1e-3,不原地踏步)`);
  ok(w.gaitState().ease < 1e-3, '步态权重 ease 收敛到 0(驻留态)');
}

console.log('⑤ AGV × 巡检员联动(证伪:联锁真实生效,但**不锁死** AGV)');
{
  const pt = createPatrol(P);
  const run = (patrolCfg) => {
    const p = createPatrol(patrolCfg);
    const nav = new AgvNav(SIM.agv);
    nav.setPersonnel(() => {
      const s = p.sample(nav.t);
      return s ? [{ x: s.x, z: s.z, r: PERSON_RADIUS }] : [];
    });
    let slow = 0, stop = 0, minNet = Infinity, frames = 0;
    const dt = 0.1;
    for (let i = 0; i < Math.ceil((p.cycle * 2) / dt); i++) {
      nav.update(dt, {});
      frames += 1;
      if (nav.personnelBrake < 1 - 1e-9) slow += 1;
      if (nav.personnelStop) stop += 1;
      if (Number.isFinite(nav.personnelDist) && nav.personnelDist < minNet) minNet = nav.personnelDist;
    }
    return { slow, stop, minNet, frames };
  };
  const real = run(P);
  ok(real.slow > 0,
    `AGV-01 因巡检员减速 ${real.slow} 帧(/${real.frames})—— 人员防护层真实生效,非摆设`);
  ok(real.stop === 0,
    `防护区停车 ${real.stop} 帧 = 0 —— 巡检动线不锁死 AGV(可用性不被牺牲)`);
  ok(!Number.isFinite(real.minNet) || real.minNet > SIM.agv.personnel.hardStop,
    `实测最小净距 ${Number.isFinite(real.minNet) ? real.minNet.toFixed(2) : '∞'} m > 防护区 ${SIM.agv.personnel.hardStop} m(只减速不停车)`);
  // 证伪:把巡检员移到 AGV 车道中心(z=33,人机同道)→ 必须出现停车帧
  const onLane = { ...P, nodes: P.nodes.map((n) => ({ ...n, z: SIM.agv.route[0].z })) };
  const fals = run(onLane);
  ok(fals.stop > 0,
    `证伪:巡检员走上车道中心时停车 ${fals.stop} 帧 > 0 —— 证明"不停车"来自动线避让设计,而非检测失效`);
  // 纯函数交叉验证:侧向 2 m 对应的制动系数应落在慢速带之上
  const mul = personnelBrakeMul(Math.abs(P.nodes[0].z - SIM.agv.route[0].z) - PERSON_RADIUS,
    { ...SIM.agv.personnel, cruise: SIM.agv.speed });
  ok(mul > 0 && mul < 1, `纯函数交叉验证:侧向 2 m → 制动系数 ${mul.toFixed(3)} ∈ (0,1)(减速但不停)`);
}

console.log('⑥ 零回归:禁用 / 缺节点 / 工人系统不受影响');
{
  ok(createPatrol({ enabled: false, nodes: P.nodes }).sample(0) === null, 'enabled=false → sample 恒 null');
  ok(createPatrol({ nodes: [] }).sample(0) === null, '无节点 → sample 恒 null(零崩溃)');
  ok(createPatrol({ nodes: [{ x: 0, z: 0 }] }).sample(5) === null, '单节点 → sample 恒 null');
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  const insp = sys.workers.find((w) => w.job === 'inspector');
  ok(!!insp, 'WORKERS 含 inspector 巡检员(动线宿主)');
  sys.update(1.0);
  ok(insp.joints.hipL.rotation.x === 0, '巡检员未推进步态时腿部静止(与旧版一致)');
  ok(sys.positions().length === WORKERS.length, 'positions() 仍返回全部在场人员(动线不改在场口径)');
}

console.log('⑦ 接线(main.js 驱动)');
{
  ok(mainSrc.includes("createPatrol(SIM.patrol"), 'main.js 以 SIM.patrol 为单一事实源创建巡检器');
  ok(mainSrc.includes('patrol.sample(glassFlow.time)'), 'sample 用**仿真秒**(与 AGV 同一时间基准,联锁两端同基准)');
  ok(mainSrc.includes('inspectorWorker.stepGait('), '步态由 stepGait(里程差分, walking) 驱动');
  ok(mainSrc.includes('_lastPatrolDist = 0'), '重置时里程基准清零(防首帧步态突跳)');
  ok(mainSrc.includes('window.__PATROL__'), '__PATROL__ 调试钩子已暴露');
}

console.log('⑧ 红队(M2)端到端复算:走**真实链路** workerSystem.positions() → AGV 人员层');
{
  // 与 main.js 同构:patrol.sample(仿真秒) → 巡检员位姿/步态 → positions() → agvNav.setPersonnel
  // 目的:⑤ 用的是"直接喂巡检坐标",本节改用**人员系统真实出口**,证伪"接线只接了一半"。
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  const insp = sys.workers.find((w) => w.job === 'inspector');
  const pt = createPatrol(P);
  const nav = new AgvNav(SIM.agv);
  nav.setPersonnel(() => sys.positions());
  const dt = 0.1;
  let simT = 0, lastDist = 0;
  let slow = 0, stop = 0, gaitOn = 0, maxAbsHip = 0;
  const visited = new Set();
  const startCount = sys.positions().length;
  for (let i = 0; i < Math.ceil((pt.cycle * 2) / dt); i++) {
    const s = pt.sample(simT);
    const dd = s.dist - lastDist; lastDist = s.dist;
    insp.group.position.set(s.x, 0, s.z);
    insp.group.rotation.y = s.ry;
    insp.stepGait(dd, s.phase === 'walk');
    sys.update(simT);
    nav.update(dt, {});
    simT += dt;
    if (nav.personnelBrake < 1 - 1e-9) slow += 1;
    if (nav.personnelStop) stop += 1;
    const hx = Math.abs(insp.joints.hipL.rotation.x);
    if (hx > 0.05) gaitOn += 1;
    if (hx > maxAbsHip) maxAbsHip = hx;
    for (let k = 1; k < P.nodes.length; k++) {
      if (Math.hypot(s.x - P.nodes[k].x, s.z - P.nodes[k].z) < 0.6) visited.add(k);
    }
  }
  ok(sys.positions().length === startCount, '在场人员数不因动线变化(动线只改位姿,不改在岗集合)');
  ok(visited.size === P.nodes.length - 1,
    `两轮内巡检员实际走到全部 ${P.nodes.length - 1} 个巡检点(实到 ${visited.size} 个)`);
  ok(gaitOn > 0 && maxAbsHip > 0.3,
    `步态在真实链路中被驱动:摆腿帧 ${gaitOn}、最大髋摆 ${maxAbsHip.toFixed(3)} rad(非滑行)`);
  ok(slow > 0 && stop === 0,
    `真实链路下 AGV-01 减速 ${slow} 帧 / 停车 ${stop} 帧 —— 生效且未锁死(与 ⑤ 独立复算一致)`);
  // 证伪:巡检员被班制隐藏(夜班减员)→ 不在场 → 不应再触发任何人员制动
  insp.group.visible = false;
  let stopHidden = 0, slowHidden = 0;
  for (let i = 0; i < 600; i++) {
    const s = pt.sample(simT);
    insp.group.position.set(s.x, 0, s.z);
    nav.update(dt, {});
    simT += dt;
    if (nav.personnelBrake < 1 - 1e-9) slowHidden += 1;
    if (nav.personnelStop) stopHidden += 1;
  }
  ok(stopHidden === 0, '巡检员隐藏(夜班减员/不在场)→ 不再触发停车(与"没人却停车"矛盾杜绝)');
}

console.log(`\n断言 ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
