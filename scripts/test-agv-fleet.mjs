// AGV 车队调度冒烟测试(T-086/P4-3):纯逻辑模块 agv-fleet.js 的单元验证
// 用法:node scripts/test-agv-fleet.mjs(node 直接跑,零 THREE 依赖)
// 覆盖:① deriveTask 任务语义派生(取料/卸料/载料转运/空载巡航 四态)
//      ② AgvFleet 双车快照(AGV-01 南道 z=33 / AGV-02 北道 z=-25,任务/位姿齐全)
//      ③ 错峰起步(initialDist 生效:AGV-02 初始里程 = 配置偏移,两车不同步)
//      ④ AGV-02 多任务混跑(切割线上料 → 切割废料箱收集 → 上片台空架回收)
//      ⑤ 编队复位(错峰里程复原、状态回到初始)
//      ⑥ classifyTaskType 任务类型派生(P4-3:actionTask 优先/动作回退/巡航回退)
import { AgvNav } from '../src/simulation/agv-nav.js';
import { AgvFleet, deriveTask, classifyTaskType } from '../src/simulation/agv-fleet.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const task = {
  loadDesc: '原片堆场取料', unloadDesc: '切割线上料',
  carryDesc: '载料转运(堆场→切割线)', emptyDesc: '空载巡航(返回堆场)',
};

console.log('① deriveTask 任务语义派生(纯函数四态 + T-089 停靠点标签优先)');
{
  ok(deriveTask(task, { action: 'load', loadVisible: true }) === '原片堆场取料', 'action=load → 取料文案');
  ok(deriveTask(task, { action: 'unload', loadVisible: false }) === '切割线上料', 'action=unload → 卸料文案');
  ok(deriveTask(task, { action: null, loadVisible: true }) === '载料转运(堆场→切割线)', '空动作+载货 → 载料转运文案');
  ok(deriveTask(task, { action: null, loadVisible: false }) === '空载巡航(返回堆场)', '空动作+空载 → 空载巡航文案');
  ok(deriveTask(task, { action: 'load', actionLabel: '上片台空架回收', loadVisible: true }) === '上片台空架回收', 'actionLabel 优先 → 精确到停靠点');
  ok(deriveTask(task, { action: 'unload', actionLabel: '切割线上料', loadVisible: false }) === '切割线上料', 'actionLabel 与动作一致(不重复拼接)');
}

console.log('② AgvFleet 双车快照(AGV-01 南道 / AGV-02 北道,任务与位姿齐全)');
{
  const nav1 = new AgvNav(SIM.agv);
  const nav2 = new AgvNav(SIM.agv2);
  const fleet = new AgvFleet([
    { id: 'AGV-01', name: '产线转运车', task: { loadDesc: '产线成品取料', unloadDesc: '成品区入库', carryDesc: '载料转运(产线→成品区)', emptyDesc: '空载巡航(返回产线)' }, nav: nav1 },
    { id: 'AGV-02', name: '仓储上料车', task, nav: nav2 },
  ]);
  const snap = fleet.snapshot();
  ok(Array.isArray(snap) && snap.length === 2, `车队快照含 2 台车(实际 ${snap.length})`);
  ok(snap[0].id === 'AGV-01' && snap[1].id === 'AGV-02', '快照顺序 AGV-01 → AGV-02');
  ok(near(snap[0].pose.z, 33, 1e-9), `AGV-01 在南主干道 z=33(实际 ${snap[0].pose.z})`);
  ok(near(snap[1].pose.z, -25, 1e-9), `AGV-02 在北主干道 z=-25(实际 ${snap[1].pose.z})`);
  ok(typeof snap[0].task === 'string' && snap[0].task.length > 0, `AGV-01 任务语义(实际 ${snap[0].task})`);
  ok(typeof snap[1].task === 'string' && snap[1].task.length > 0, `AGV-02 任务语义(实际 ${snap[1].task})`);
  ok([snap[0].pose.x, snap[0].pose.z, snap[1].pose.x, snap[1].pose.z].every(Number.isFinite), '双车位姿均有限数');
}

console.log('③ 错峰起步(initialDist=160 生效,两车不同步)');
{
  const nav1 = new AgvNav(SIM.agv);
  const nav2 = new AgvNav(SIM.agv2);
  ok(near(nav1.dist, 0, 1e-9), `AGV-01 初始里程 0(实际 ${nav1.dist})`);
  ok(near(nav2.dist, SIM.agv2.initialDist, 1e-9), `AGV-02 初始里程 = ${SIM.agv2.initialDist}m 错峰(实际 ${nav2.dist})`);
  const s1 = nav1.update(1);
  const s2 = nav2.update(1);
  ok(s1.dist !== s2.dist, `推进 1s 后两车里程不同步(AGV-01 ${s1.dist.toFixed(2)} / AGV-02 ${s2.dist.toFixed(2)})`);
}

console.log('④ AGV-02 多任务混跑(空架回库 → 原片堆场取料 → 切割线上料 → 切割废料箱收集 → 上片台空架回收,动作期间停车)');
{
  const nav2 = new AgvNav(SIM.agv2);
  // T-136 路由更新:原料区西迁至 -49 后,首事件 = 空架回库(AGV-02 起点 -44 驶向 -49 卸空架)
  let s = nav2.update(1);
  while (s.action !== 'unload' && nav2.dist < 200) s = nav2.update(1);
  ok(s.action === 'unload' && s.actionLabel === '空架回库', `AGV-02 到原片堆场新址卸空架(实际 action=${s.action}, label=${s.actionLabel})`);
  ok(near(s.speed, 0), '卸料动作期间停车');
  const sDone = nav2.update(4);
  ok(sDone.loadVisible === false, '卸料完成 → 空载');
  // 继续正向:原片堆场取料(load)→ 切割线上料(unload)→ 切割废料箱位(load)→ 上片台空架回收(load)
  // 1) 原片堆场取料(等待 actDur=3s 卸料完成 + 短距巡航 + 触发)
  // T-136:总里程 92m,各事件里程:空架回库 3.3 / 原片取料 3.8 / 切割线 8.1 / 废料 23.0 / 上片台 92.0
  // 卸料动作 3s 内 + 0.5m 短距巡航到位 + 触发 load → 大约 0.5s 即可,留 2s 余裕
  let sLoad = nav2.update(0.5);
  while (nav2.dist < 50 && !(sLoad.action === 'load' && sLoad.actionLabel === '原片堆场取料')) sLoad = nav2.update(0.5);
  ok(sLoad.action === 'load' && sLoad.actionLabel === '原片堆场取料', `AGV-02 到原片堆场取料(实际 action=${sLoad.action}, label=${sLoad.actionLabel})`);
  // 2) 切割线上料卸料(T-136:5m 短距)同样需要 actDur 内 + 巡航到位
  let sCut = nav2.update(0.5);
  while (nav2.dist < 50 && !(sCut.action === 'unload' && sCut.actionLabel === '切割线上料')) sCut = nav2.update(0.5);
  ok(sCut.action === 'unload' && sCut.actionLabel === '切割线上料', `AGV-02 到切割线上料端卸料(实际 action=${sCut.action}, label=${sCut.actionLabel})`);
  // 继续正向:先经废料转运支线到切割废料箱位(x=-41,z=-14)收废料箱
  let sScrap = nav2.update(0.5);
  while (nav2.dist < 80 && !(sScrap.action === 'load' && sScrap.actionLabel === '切割废料箱收集')) sScrap = nav2.update(0.5);
  ok(sScrap.action === 'load' && sScrap.actionLabel === '切割废料箱收集', `AGV-02 到切割废料箱位收集(实际 action=${sScrap.action}, label=${sScrap.actionLabel})`);
  ok(sScrap.actionTask === '废料箱转运', `废料箱任务类型=废料箱转运(实际 ${sScrap.actionTask})`);
  ok(Math.abs(sScrap.pose.x + 41) < 1.5 && Math.abs(sScrap.pose.z + 14) < 1.5, `停靠位在切割废料箱位 (x≈-41, z≈-14)(实际 ${sScrap.pose.x.toFixed(2)},${sScrap.pose.z.toFixed(2)})`);
  const sScrapDone = nav2.update(4);
  ok(sScrapDone.loadVisible === true, '废料箱收集完成 → 载货(废料箱)');
  // 再经中央纵道(x=0)下到钢化线上片台(z=-8),触发空架回收(load)
  // (小步长 0.2s:上片台停靠点处于路由终点附近,1m 触发带,
  //  大步长会跨带翻入反向回程(oneWay 屏蔽)→ 采样网格相位问题,须细步推进)
  let s2 = nav2.update(0.2);
  let loop2 = 0;
  while (nav2.dist < 100 && !(s2.action === 'load' && s2.actionLabel === '上片台空架回收') && loop2++ < 900) s2 = nav2.update(0.2);
  ok(s2.action === 'load' && s2.actionLabel === '上片台空架回收', `AGV-02 到上片台空架回收(实际 action=${s2.action}, label=${s2.actionLabel})`);
  ok(s2.actionTask === '空架回库', `空架回收任务类型=空架回库(实际 ${s2.actionTask})`);
  ok(Math.abs(s2.pose.z + 8) < 1.5, `停靠位在中央纵道终点 (z≈-8, 实际 ${s2.pose.z.toFixed(2)})`);
  ok(Math.abs(s2.pose.x) < 1.5, `停靠位在中央纵道 (x≈0, 实际 ${s2.pose.x.toFixed(2)})`);
  const s3 = nav2.update(4);
  ok(s3.loadVisible === true, '空架回收完成 → 载货(空玻璃架)');
}

console.log('⑤ 编队复位(错峰里程复原、状态回到初始)');
{
  const nav1 = new AgvNav(SIM.agv);
  const nav2 = new AgvNav(SIM.agv2);
  const fleet = new AgvFleet([
    { id: 'AGV-01', name: '产线转运车', task, nav: nav1 },
    { id: 'AGV-02', name: '仓储上料车', task, nav: nav2 },
  ]);
  nav1.update(20); // 推进一段
  nav2.update(20);
  fleet.reset();
  ok(near(nav1.dist, 0, 1e-9), `复位后 AGV-01 里程归零(实际 ${nav1.dist})`);
  ok(near(nav2.dist, SIM.agv2.initialDist, 1e-9), `复位后 AGV-02 回到错峰里程 ${SIM.agv2.initialDist}(实际 ${nav2.dist})`);
  ok(nav1.action === null && nav2.action === null && nav1.speed === SIM.agv.speed, '复位后无动作、恢复巡航速度');
}

console.log('⑥ classifyTaskType 任务类型派生(P4-3:actionTask 优先 / 动作回退 / 巡航回退)');
{
  const t1 = {
    loadType: '成品转运', unloadType: '成品转运',
    carryType: '成品转运', emptyType: '产线转运',
  };
  ok(classifyTaskType(t1, { actionTask: '成品转运', action: 'load' }) === '成品转运', 'actionTask 优先(成品转运)');
  ok(classifyTaskType(t1, { actionTask: null, action: 'load' }) === '成品转运', 'load 动作 → loadType 回退');
  ok(classifyTaskType(t1, { actionTask: null, action: 'unload' }) === '成品转运', 'unload 动作 → unloadType 回退');
  ok(classifyTaskType(t1, { actionTask: null, action: null, loadVisible: true }) === '成品转运', '载货巡航 → carryType');
  ok(classifyTaskType(t1, { actionTask: null, action: null, loadVisible: false }) === '产线转运', '空载巡航 → emptyType');
  // 无配置回退时给语义化兜底
  ok(classifyTaskType({}, { action: 'load' }) === '取料', '无配置 → 取料兜底');
  ok(classifyTaskType({}, { action: null, loadVisible: false }) === '待命巡航', '无配置 → 待命巡航兜底');
  // 快照携带 taskType(双车:AGV-01 成品转运 / AGV-02 按动作)
  const nav1 = new AgvNav(SIM.agv);
  const nav2 = new AgvNav(SIM.agv2);
  const fleet = new AgvFleet([
    { id: 'AGV-01', name: '产线转运车', task: t1, nav: nav1 },
    { id: 'AGV-02', name: '仓储上料车', task: { loadType: '原片上料', unloadType: '原片上料', carryType: '原片上料', emptyType: '待命巡航' }, nav: nav2 },
  ]);
  let snap = fleet.snapshot();
  ok(typeof snap[0].taskType === 'string' && snap[0].taskType.length > 0, `AGV-01 快照含任务类型(${snap[0].taskType})`);
  ok(typeof snap[1].taskType === 'string' && snap[1].taskType.length > 0, `AGV-02 快照含任务类型(${snap[1].taskType})`);
  ok(['成品转运', '产线转运', '取料', '卸料', '载料转运', '待命巡航'].includes(snap[0].taskType), `AGV-01 任务类型在合法集合内(${snap[0].taskType})`);
  // AGV-01 手动推进触发成品转运动作(南道 x=44 取货 → actionTask=成品转运)
  nav1.dist = 29.5;
  let s1 = nav1.update(0.3);
  ok(s1.action === 'load' && s1.actionTask === '成品转运' && s1.actionLabel === '高压釜成品取料', `AGV-01 动作带任务类型(${s1.action}/${s1.actionTask}/${s1.actionLabel})`);
  snap = fleet.snapshot();
  ok(snap[0].taskType === '成品转运', `快照 AGV-01 任务类型=成品转运(实际 ${snap[0].taskType})`);
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
