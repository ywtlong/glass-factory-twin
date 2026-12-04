// A5 第 3 轮 · 班制减员的岗位保留(夜班巡检员不得消失)
//   node scripts/test-a5-shift-keep.mjs
// 根因(遗留复核确认,见 docs/authenticity-params.md §14.5):
//   `worker.setShiftVisibility(mul)` 按 `i < round(N*mul)` 取**前 N 人**显示;
//   `WORKERS` 共 8 人、**巡检员 inspector 排第 8(idx 7)**,夜班 workerMul=0.6
//   → show = round(8×0.6) = 5 → **巡检员夜班必被隐藏**。
//   与 A5 第 2 轮建成的"巡检员固定动线"及"每班不间断巡检"直接矛盾:
//   ① 夜间 12 h 全场唯一会动的人消失(演示可见缺陷);
//   ② AGV 人员防护层在夜班丢掉唯一的**动态**人员输入。
// 依据:现场巡检间隔 ≤ 2 h 且"有条件应采用**不间断巡检**"(《危险化学品企业安全风险
//   隐患排查治理导则》3.2.1(1))—— 未区分班次,即**每班**;夜班减员针对生产操作岗,
//   安全巡检属法定班组配置,不随产量折减。
// 覆盖:① 参数对照(M1) ② 行为判据(M5) ③ 证伪(M2) ④ AGV 夜班联锁联动
//      ⑤ 零回归(不传参 = 旧版逐位一致) ⑥ main.js 接线
import * as THREE from 'three'; // eslint-disable-line no-unused-vars
import { AgvNav } from '../src/simulation/agv-nav.js';
import { createPatrol } from '../src/simulation/patrol-route.js';
import { SIM } from '../src/config/simulation-config.js';
import { createWorkers, PERSON_RADIUS } from '../src/factory/worker.js';
import { WORKERS } from '../src/config/factory-layout.js';
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const P = SIM.patrol || {};
const KEEP = SIM.keepOnDutyJobs || [];
const NIGHT_MUL = (SIM.shifts || []).find((s) => s.id === 'night')?.workerMul;

const visibleIdx = (sys) => {
  const out = [];
  sys.workers.forEach((w, i) => { if (w.group.visible) out.push(i); });
  return out;
};
const inspIdx = WORKERS.findIndex((w) => w.job === 'inspector');

console.log('① 参数对照(M1:真实值含出处 / 模型取值 / 偏差 / 判定)');
{
  ok(Array.isArray(SIM.keepOnDutyJobs), 'SIM.keepOnDutyJobs 已配置(单一事实源,非模块内硬编码)');
  ok(KEEP.includes('inspector'), `保留名单含巡检岗 inspector([${KEEP.join(',')}])`);
  ok(KEEP.every((j) => WORKERS.some((w) => w.job === j)),
    `保留名单岗位全部存在于 WORKERS([${KEEP.join(',')}])`);
  ok(NIGHT_MUL === 0.6,
    `夜班人员系数仍为 ${NIGHT_MUL} —— 减员语义**保留**(本次只修"减谁",不取消夜班减员)`);
  ok((SIM.shifts || []).some((s) => s.id === 'day' && s.workerMul === 1.0), '白班系数 1.0(满员)');
  ok(inspIdx === WORKERS.length - 1,
    `巡检员 idx=${inspIdx} 为末位(旧"取前 N 人"规则下**必被隐藏** —— 缺陷可复现的前提)`);
  const cyc = createPatrol(P).cycle;
  ok(cyc > 0 && cyc <= 7200,
    `巡检周期 ${cyc.toFixed(1)} s ≤ 7200 s(导则"巡检间隔 ≤2 h",且为不间断巡检)→ 须**每班**都有人`);
}

console.log('② 行为判据(M5):夜班巡检员在场,且当班总数不变');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS, { keepOnDutyJobs: KEEP });
  const n = WORKERS.length;
  sys.setShiftVisibility(1.0);
  ok(visibleIdx(sys).length === n, `白班(1.0)全部 ${n} 人在场`);
  sys.setShiftVisibility(NIGHT_MUL);
  const vis = visibleIdx(sys);
  ok(vis.length === Math.round(n * NIGHT_MUL),
    `夜班(0.6)在场 ${vis.length} 人 = round(${n}×0.6) = ${Math.round(n * NIGHT_MUL)} —— 当班总数未因保留岗而增员`);
  ok(sys.workers[inspIdx].group.visible, '**夜班巡检员在场**(修复点:旧版必被隐藏)');
  ok(vis.includes(inspIdx), `巡检员 idx=${inspIdx} 入选当班名单([${vis.join(',')}])`);
  const pos = sys.positions();
  const hasInsp = pos.some((p, i) => visibleIdx(sys)[i] === inspIdx);
  ok(pos.length === vis.length, `positions() 返回 ${pos.length} 人 = 可见人数(口径同源)`);
  ok(hasInsp && pos.every((p) => p.r === PERSON_RADIUS),
    '巡检员进入 AGV 人员防护层输入(带人体半径 0.25 m)');
  sys.setShiftVisibility(0);
  ok(visibleIdx(sys).length === 0 && sys.positions().length === 0,
    '无人当班(mul=0,停产/演练)→ 全部隐藏且**含**保留岗(人不在场即不参与联锁)');
  sys.setShiftVisibility(NIGHT_MUL);
  const a = visibleIdx(sys).join(',');
  sys.setShiftVisibility(NIGHT_MUL);
  ok(a === visibleIdx(sys).join(',') && a.split(',').includes(String(inspIdx)),
    '重复调用幂等(每帧调用结果稳定,不闪烁)');
  ok(sys.stats.keepJobs.join(',') === KEEP.join(','),
    `stats.keepJobs 暴露保留名单([${sys.stats.keepJobs.join(',')}])供探针核对`);
}

console.log('③ 证伪(M2):保留名单为空 = 旧缺陷复现(证明修复非摆设)');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS); // 不传 opts = 旧版默认
  sys.setShiftVisibility(NIGHT_MUL);
  ok(!sys.workers[inspIdx].group.visible,
    '不传保留名单 → 夜班巡检员**被隐藏**(旧缺陷复现,证明本轮改动真实生效)');
  ok(visibleIdx(sys).join(',') === '0,1,2,3,4',
    `旧版可见集合 = 前 5 人(逐位一致,零回归基线 [${visibleIdx(sys).join(',')}])`);
  // 边界:保留岗多于当班总数时不得超员
  const s2 = new THREE.Scene();
  const sys2 = createWorkers(s2, [
    { job: 'inspector', x: 0, z: 0 }, { job: 'inspector', x: 1, z: 0 },
    { job: 'packaging', x: 2, z: 0 }, { job: 'packaging', x: 3, z: 0 },
  ], { keepOnDutyJobs: KEEP });
  sys2.setShiftVisibility(0.25); // round(4×0.25)=1 → 保留岗优先,总数仍为 1
  ok(visibleIdx(sys2).length === 1, '保留岗数 > 当班总数时按序截断,总数不超限');
  ok(sys2.workers[0].group.visible, '截断时保留岗优先入场(idx 0)');
  sys2.setShiftVisibility(0);
  ok(visibleIdx(sys2).length === 0, 'mul=0 时保留岗同样离场(无"幽灵人")');
}

console.log('④ AGV × 夜班巡检员联锁(真实链路 positions(),会减速但不锁死)');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS, { keepOnDutyJobs: KEEP });
  const insp = sys.workers[inspIdx];
  const pt = createPatrol(P);
  const nav = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav.setSpeedMul(SIM.shifts.find((s) => s.id === 'night').agvMul); // 夜班 AGV 0.7×
  nav.setPersonnel(() => sys.positions());
  const dt = 0.1;
  const run = (hidden) => {
    sys.setShiftVisibility(hidden ? 0 : NIGHT_MUL);
    const n2 = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
    n2.setSpeedMul(SIM.shifts.find((s) => s.id === 'night').agvMul);
    n2.setPersonnel(() => sys.positions());
    let simT = 0, last = 0, slow = 0, stop = 0, minNet = Infinity;
    const frames = Math.ceil((pt.cycle * 2) / dt);
    for (let i = 0; i < frames; i++) {
      const s = pt.sample(simT);
      simT += dt;
      if (s) {
        const dd = s.dist - last; last = s.dist;
        insp.group.position.set(s.x, 0, s.z);
        insp.stepGait(dd, s.phase === 'walk');
      }
      n2.update(dt, {});
      if (n2.personnelBrake < 1 - 1e-9) slow += 1;
      if (n2.personnelStop) stop += 1;
      if (Number.isFinite(n2.personnelDist) && n2.personnelDist < minNet) minNet = n2.personnelDist;
    }
    return { slow, stop, minNet, frames };
  };
  const night = run(false);
  ok(night.slow > 0,
    `夜班:AGV-01 因巡检员减速 ${night.slow} 帧(/${night.frames})—— 保留岗修复后联锁重新生效`);
  ok(night.stop === 0,
    `夜班防护区停车 ${night.stop} 帧 = 0 —— 修复未把 AGV 锁死(可用性不牺牲)`);
  ok(!Number.isFinite(night.minNet) || night.minNet > SIM.agv.personnel.hardStop,
    `夜班最小净距 ${Number.isFinite(night.minNet) ? night.minNet.toFixed(2) : '∞'} m > 防护区 ${SIM.agv.personnel.hardStop} m`);
  const hidden = run(true);
  ok(hidden.slow === 0 && hidden.stop === 0,
    `证伪:巡检员被隐藏(无人当班)→ 减速 ${hidden.slow} 帧 / 停车 ${hidden.stop} 帧 = 0(杜绝"没人却停车")`);
  ok(night.slow > hidden.slow,
    `对比:有人 ${night.slow} 帧 > 无人 ${hidden.slow} 帧 —— 减速由巡检员真实驱动,非静态工位人员`);
  void nav;
}

console.log('⑤ 零回归:不传参 / 边界值 / 与旧版逐位一致');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS); // 旧版路径
  const n = WORKERS.length;
  for (const m of [0, 0.3, 0.6, 0.75, 1]) {
    sys.setShiftVisibility(m);
    const expect = [];
    for (let i = 0; i < Math.round(n * m); i++) expect.push(i);
    ok(visibleIdx(sys).join(',') === expect.join(','),
      `不传保留名单 mul=${m} → 可见 [${visibleIdx(sys).join(',')}] 与旧版 i<show 逐位一致`);
  }
  sys.setShiftVisibility(undefined);
  ok(visibleIdx(sys).length === n, 'mul 缺省 → 视为 1(全显示,向后兼容)');
  sys.setShiftVisibility(1.4);
  ok(visibleIdx(sys).length === n, 'mul 越界(>1)钳制为 1');
  sys.setShiftVisibility(-1);
  ok(visibleIdx(sys).length === 0, 'mul 越界(<0)钳制为 0');
  const s3 = new THREE.Scene();
  const sys3 = createWorkers(s3, [], { keepOnDutyJobs: KEEP });
  sys3.setShiftVisibility(0.6);
  ok(visibleIdx(sys3).length === 0, '空人员表不报错(零崩溃)');
  const s4 = new THREE.Scene();
  const sys4 = createWorkers(s4, WORKERS, { keepOnDutyJobs: ['不存在的岗'] });
  sys4.setShiftVisibility(0.6);
  ok(visibleIdx(sys4).length === Math.round(n * 0.6),
    '保留名单含未知岗位 → 静默忽略,总数不变(零回归)');
}

console.log('⑥ 接线(main.js)');
{
  ok(mainSrc.includes('createWorkers(scene, WORKERS, { keepOnDutyJobs: SIM.keepOnDutyJobs })'),
    'main.js 以 SIM.keepOnDutyJobs 为单一事实源传入(非模块内硬编码)');
  ok(mainSrc.includes('workerSystem.setShiftVisibility(shiftSnap.workerMul)'),
    '主循环每帧按班次系数驱动人员可见性(与班制同源)');
  ok(mainSrc.includes('workerSystem.setShiftVisibility(1)'), '重置时恢复满员');
}

console.log(`\n班制岗位保留断言:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
