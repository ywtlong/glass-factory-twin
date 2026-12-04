// AGV 路径规划冒烟测试(T-042):纯逻辑模块 agv-nav.js 的单元验证
// 用法:node scripts/test-agv-nav.mjs(node 直接跑,零 THREE 依赖)
// 覆盖:① 路径几何(总长/位姿插值/朝向/折返取模)
//      ② 巡航推进(里程/位置/速度)
//      ③ 装卸事件(load/unload 交替触发、动作期间停车、货叉节拍、负载显隐)
//      ④ 交叉口避让(占用期停车等待、非占用通过、恢复巡航)
//      ⑤ 数值稳健(无 NaN、货叉/速度范围)
import { AgvNav, agvPose, routeLength } from '../src/simulation/agv-nav.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const cfg = SIM.agv;
const route = cfg.route;

console.log('① 路径几何(route = [(14,33)→(56,33)→(-45,33)],total = 42+101 = 143m)');
{
  ok(near(routeLength(route), 143, 1e-9), `routeLength = 143(实际 ${routeLength(route)})`);
  const p0 = agvPose(0, route);
  ok(near(p0.x, 14) && near(p0.z, 33) && near(p0.ry, 0), `dist=0 → (14,33) ry=0(实际 ${JSON.stringify({ x: +p0.x.toFixed(2), ry: +p0.ry.toFixed(3) })})`);
  const pMid = agvPose(21, route);
  ok(near(pMid.x, 35) && near(pMid.z, 33), `dist=21 → (35,33) 段1中点(实际 ${JSON.stringify({ x: +pMid.x.toFixed(2), z: +pMid.z.toFixed(2) })})`);
  const p1 = agvPose(42, route);
  ok(near(p1.x, 56) && near(p1.ry, 0), `dist=42 → 东端 (56,33) ry=0(实际 ${JSON.stringify({ x: +p1.x.toFixed(2), ry: +p1.ry.toFixed(3) })})`);
  const pTurn = agvPose(42.5, route);
  ok(near(pTurn.x, 55.5) && near(pTurn.ry, Math.PI, 1e-9), `dist=42.5 → 折返反向 (55.5,33) ry=π(实际 ${JSON.stringify({ x: +pTurn.x.toFixed(2), ry: +pTurn.ry.toFixed(3) })})`);
  const pEnd = agvPose(143, route);
  ok(near(pEnd.x, -45) && near(pEnd.ry, Math.PI, 1e-9), `dist=143 → 西端 (-45,33) ry=π(实际 ${JSON.stringify({ x: +pEnd.x.toFixed(2), ry: +pEnd.ry.toFixed(3) })})`);
  const pBack = agvPose(143.5, route);
  ok(near(pBack.x, -44.5) && near(pBack.dir, -1) && near(pBack.ry % (Math.PI * 2), 0, 1e-6), `dist=143.5 → 掉头回正向 (-44.5,33)(实际 ${JSON.stringify({ x: +pBack.x.toFixed(2), dir: pBack.dir, ry: +(pBack.ry % (Math.PI * 2)).toFixed(3) })})`);
  const pLoop = agvPose(286, route);
  ok(near(pLoop.x, 14) && near(pLoop.dir, 1), `dist=286(2×total) → 回到起点 (14,33) dir=1(实际 ${JSON.stringify({ x: +pLoop.x.toFixed(2), dir: pLoop.dir })})`);
}

console.log('② 巡航推进(初始高位载货、speed=1.5 物理合规后)');
{
  const nav = new AgvNav(cfg);
  const s0 = nav.update(0);
  ok(near(s0.pose.x, 14) && near(s0.speed, cfg.speed), `初始位姿 (14,33)、巡航速度(实际 ${JSON.stringify({ x: +s0.pose.x.toFixed(2), speed: +s0.speed.toFixed(2) })})`);
  ok(near(s0.forkH, cfg.fork.high, 1e-9) && s0.loadVisible === true, `初始货叉高位(0.85)、载货(实际 forkH=${s0.forkH}, load=${s0.loadVisible})`);
  const s1 = nav.update(1);
  ok(near(s1.dist, 1.5, 1e-9) && near(s1.pose.x, 15.5, 1e-9), `update(1) → dist=1.5、x=15.5(实际 dist=${+s1.dist.toFixed(3)}, x=${+s1.pose.x.toFixed(3)})`);
}

console.log('③ 装卸事件(load/unload 交替触发、停车动作、货叉节拍、负载显隐)');
{
  const nav = new AgvNav(cfg);
  // 正向巡航:先经过 x=34(unload,与 lastType=unload 相同 → 跳过),再 x=44(load → 触发)
  nav.dist = 29.5;
  let s = nav.update(0.3); // dist=30.16 → x=44.16,触发 load
  ok(s.action === 'load', `正向到 x=44 → 触发 load(实际 action=${s.action}, x=${+s.pose.x.toFixed(2)})`);
  ok(near(s.speed, 0), '动作期间停车(speed=0)');
  ok(near(s.forkH, cfg.fork.high, 1e-9), `动作完成 → 货叉回高位(实际 ${+s.forkH.toFixed(3)})`);
  ok(s.loadVisible === true, 'load 完成 → 负载可见(载货)');
  // 动作完成后继续巡航,东端掉头反向,反向到 x=34(unload,lastType=load → 触发)
  s = nav.update(3);
  ok(nav.action === null && nav.lastType === 'load', 'load 动作完成 → lastType=load(实际 lastType=' + nav.lastType + ')');
  nav.dist = 221.5; // 反向段 x=34(见测试头注释:dist=222 ↔ s=64 ↔ x=34)
  s = nav.update(0.3);
  ok(s.action === 'unload', `反向到 x=34 → 触发 unload(实际 action=${s.action}, x=${+s.pose.x.toFixed(2)})`);
  s = nav.update(3);
  ok(s.loadVisible === false, 'unload 完成 → 负载隐藏(空载)');
  ok(nav.lastType === 'unload', 'unload 完成 → lastType=unload(实际 ' + nav.lastType + ')');
  // 同点不连发:unload 完成后仍在 x=34 附近,再推进不应重复触发 unload
  nav.dist = 222.0;
  s = nav.update(0.5);
  ok(s.action !== 'unload', '同点不连发(交替规则)(实际 action=' + s.action + ')');
}

console.log('④ 交叉口避让(占用期停车等待 / 非占用通过 / 恢复巡航)');
{
  const nav = new AgvNav(cfg);
  // 避让点 (0,33) 在反向段:dist=187 ↔ s=99 ↔ x=-1(距避让点 1m)
  nav.dist = 186;
  nav.t = 1; // 占用期(0-6s 内)
  let s = nav.update(1); // dist=188.2 → x≈-0.2
  ok(s.waiting === true && near(s.speed, 0), `占用期接近 → 停车等待(实际 waiting=${s.waiting}, speed=${+s.speed.toFixed(2)}, x=${+s.pose.x.toFixed(2)})`);
  const distBefore = nav.dist;
  s = nav.update(2); // t=4 仍占用 → 继续等待,不推进
  ok(near(nav.dist, distBefore, 1e-9), '等待期间里程不推进(实际 dist 增量 ' + (nav.dist - distBefore).toFixed(3) + ')');
  s = nav.update(5); // t=9 > 6 → 占用结束,恢复巡航
  ok(s.waiting === false && near(s.speed, cfg.speed), `占用结束 → 恢复巡航(实际 waiting=${s.waiting}, speed=${+s.speed.toFixed(2)})`);
  ok(nav.dist > distBefore + 5, '恢复后里程继续推进(实际 dist=' + nav.dist.toFixed(2) + ')');
  // 非占用期经过:直接通过不停
  const nav2 = new AgvNav(cfg);
  nav2.dist = 186;
  nav2.t = 10; // 非占用期(6-16s)
  const s2 = nav2.update(1);
  ok(s2.waiting === false && s2.speed > 0, '非占用期经过 → 直接通过(实际 waiting=' + s2.waiting + ')');
}

console.log('⑤ 数值稳健(随机推进 500 帧:无 NaN、货叉/速度范围)');
{
  const nav = new AgvNav(cfg);
  let nan = false;
  let minFork = Infinity;
  let maxFork = -Infinity;
  let speeds = new Set();
  for (let i = 0; i < 500; i++) {
    const s = nav.update(0.05 + Math.random() * 0.15);
    if ([s.dist, s.forkH, s.speed, s.pose.x, s.pose.z, s.pose.ry].some(Number.isNaN)) { nan = true; break; }
    minFork = Math.min(minFork, s.forkH);
    maxFork = Math.max(maxFork, s.forkH);
    speeds.add(Math.round(s.speed * 100) / 100);
  }
  ok(!nan, '500 帧无 NaN');
  ok(minFork >= cfg.fork.low - 1e-6 && maxFork <= cfg.fork.high + 1e-6, `货叉高在 [low, high] 内(min=${minFork.toFixed(3)}, max=${maxFork.toFixed(3)})`);
  ok([...speeds].every((v) => near(v, 0) || near(v, cfg.speed, 1e-6)), `速度仅取 {0, 巡航}(实际 ${[...speeds].join(',')})`);
}

console.log('⑥ T-089/T-118/T-136 中央纵道动线 + 废料转运支线 + 原料区西迁(AGV-02:2D 事件 / 独立布防 / 单向 oneWay / 停靠点标签 / 任务类型)');
{
  const cfg2 = SIM.agv2;
  // T-136 路由更新:原料区西迁至 -49 后,折线总长 4+5+3+11+11+41+17=92m(原 247m)
  ok(routeLength(cfg2.route) === 92, `AGV-02 折线总长 92m(T-136 原料区西迁后 4+5+3+11+11+41+17,实际 ${routeLength(cfg2.route)})`);
  const last = cfg2.route[cfg2.route.length - 1];
  ok(near(last.x, 0) && near(last.z, -8), `路由终点 = 钢化线上片台南端 (0,-8)(实际 ${JSON.stringify(last)})`);
  ok(cfg2.route.length === 8, `路由含中央纵道段 + 废料转运支线(8 顶点:切割线→堆场→切割线→废料支线→纵道口→上片台,实际 ${cfg2.route.length})`);
  ok(cfg2.events.length === 5 && cfg2.events.every((e) => e.alt === false && e.oneWay === true), '事件 5 个,全为独立布防 + 单向');
  ok(cfg2.events.every((e) => typeof e.task === 'string' && e.task.length > 0), '事件均带任务类型(task 字段)');
  const labels = cfg2.events.map((e) => e.label);
  ok(labels.includes('原片堆场取料') && labels.includes('切割线上料') && labels.includes('上片台空架回收') && labels.includes('空架回库') && labels.includes('切割废料箱收集'), `停靠点标签齐备(实际 ${labels.join('/')})`);
  // T-136:堆场事件锚点 (x=-49) 西迁;其余锚点不变
  ok(cfg2.events[0].x === -49 && cfg2.events[1].x === -49 && cfg2.events[2].x === -44, `T-136 锚点:堆场事件 x=-49 / 切割线 x=-44(实际 ${cfg2.events[0].x}/${cfg2.events[1].x}/${cfg2.events[2].x})`);
  ok(cfg2.events[3].x === -41 && cfg2.events[3].z === -14, `废料箱事件锚定切割废料箱位 (-41,-14)`);
  ok(cfg2.events[3].task === '废料箱转运' && cfg2.events[4].task === '空架回库', `废料箱事件任务类型=废料箱转运 / 上片台=空架回库`);

  // 2D 事件防护(关键回归):车在中央纵道口 (0,-25) 时,上片台事件 (0,-8)
  // 不得触发(旧 1D 沿 x 匹配会误触发 —— x=0 相同但 z 差 17m)
  const navJ = new AgvNav(cfg2);
  // T-136 纵道口 (0,-25) = 路由顶点 6(废料支线返回后进入中央纵道处:4+5+3+11+11=34,34+41=75)
  // dist 75 起步 + 极小步长 0.05s(0.095m),位置近 (0,-25) 触发断言(z 漂移 < 0.1m)
  navJ.dist = 75.0;
  navJ.t = 15; // 非避让占用期
  const sJ = navJ.update(0.05);
  ok(sJ.action === null, `纵道口 (0,-25) 不误触发上片台事件(2D 匹配,实际 action=${sJ.action})`);
  ok(near(sJ.pose.x, 0, 0.8) && near(sJ.pose.z, -25, 0.8), `车在纵道口附近 (x≈0, z≈-25)(实际 ${sJ.pose.x.toFixed(2)},${sJ.pose.z.toFixed(2)})`);

  // 完整正向循环:独立布防逐停靠点作业(同点连续"空架回库→取料",交替规则做不到)
  // T-136 期望序列:空架回库(堆场)→原片堆场取料→切割线上料→切割废料箱收集→上片台空架回收→空架回库
  const navFull = new AgvNav(cfg2);
  navFull.dist = 0; // 显式置起点(T-136 起点:北道切割上料端,避开 initialDist=0)
  navFull.t = 15; // 避开交叉口避让占用期(占位期 t%20<5),保证推进确定
  let acts = [];
  let actsTasks = [];
  let lastLabel = null;
  for (let i = 0; i < 1600; i++) {
    const s = navFull.update(0.25); // 小步长:动作完成后仍停在同点事件半径内(模拟真实帧率)
    if (s.action && s.actionLabel !== lastLabel) {
      acts.push(s.actionLabel);
      actsTasks.push(s.actionTask || null);
      lastLabel = s.actionLabel;
      if (acts.length >= 6) break; // 一轮完整循环 + 次轮开头
    }
  }
  const expectSeq = ['空架回库', '原片堆场取料', '切割线上料', '切割废料箱收集', '上片台空架回收', '空架回库'];
  ok(JSON.stringify(acts) === JSON.stringify(expectSeq), `正向逐停靠点作业序列正确(实际 ${acts.join(' → ')})`);
  const expectTasks = ['空架回库', '原片上料', '原片上料', '废料箱转运', '空架回库', '空架回库'];
  ok(JSON.stringify(actsTasks) === JSON.stringify(expectTasks), `任务类型序列正确(实际 ${actsTasks.join(' → ')})`);
  for (let i = 0; i < 14; i++) navFull.update(0.25); // 完成最后一个动作(actDur=3s),再断言终态
  ok(navFull.lastType === 'unload' && navFull.loadVisible === false, '末动作(空架回库)后状态一致(lastType=unload,空载)');

  // 反向回程(oneWay):上片台事件触发后折返,回程不重复触发任何事件
  // T-136:总里程 92m 末段(0,-25)→(0,-8) 17m,距 (0,-8) 事件点 0.5m < actRadius 1.0
  // 上片台停靠点位置 = 75+17=92,事件在 92 处;距 91.5 时 0.5m 内
  const navBack = new AgvNav(cfg2);
  navBack.dist = 91.5; // 总里程 92m 末段距 (0,-8) 事件点 0.5m < actRadius 1.0
  let lab = null;
  for (let i = 0; i < 12; i++) {
    const s = navBack.update(0.2);
    if (s.action) { lab = s.actionLabel; break; }
  }
  ok(lab === '上片台空架回收', `上片台停靠动作标签精确(实际 ${lab})`);
  const sStop = navBack.update(0.1);
  ok(Math.abs(sStop.pose.z + 8) < 1.0, `上片台停靠位 z≈-8(触发半径 1m 内,实际 ${sStop.pose.z.toFixed(3)})`);
  for (let i = 0; i < 10; i++) navBack.update(0.5); // 先完成上片台动作(3s),再数回程事件
  let backActs = 0;
  for (let i = 0; i < 40; i++) {
    const s = navBack.update(0.5);
    if (s.action) backActs += 1;
    if (navBack.dist > 130) break; // 已折返回程 >35m
  }
  ok(backActs === 0, `折返回程零事件(oneWay 单向,实际 ${backActs} 次)`);

  // 独立布防生命周期:触发撤防 → 远离重新布防 → reset 全量布防 + 错峰里程复原
  const navLife = new AgvNav(cfg2);
  navLife.dist = 91.2; // 上片台事件半径内(总里程 92m 末段,距 (0,-8) 0.8m)
  navLife.update(0.2); // 触发上片台事件(撤防)
  ok(navLife.armed[4] === false, '触发后撤防(armed[4]=false)');
  navLife.update(3.2); // 完成动作(actDur=3s)
  navLife.t = 15; // 避开交叉口避让占用期,保证巡航分支可达(重新布防在巡航内)
  navLife.dist = 50; // 离开 >2m → 重新布防
  navLife.update(0.01);
  ok(navLife.armed[4] === true, '远离触发点后重新布防(armed[4]=true)');
  navLife.reset();
  // T-136:initialDist=0(原料区紧邻切割线,初始即上线)
  ok(navLife.dist === 0 && navLife.armed.every(Boolean), `reset 复原错峰里程 0 + 全量布防(T-136 原料区西迁后,实际 dist=${navLife.dist})`);
  ok(navLife.actionLabel === null && navLife.action === null, 'reset 清动作与标签');
}

console.log('⑦ S-06 需求驱动装卸(§2.6 D-7:有需求才装卸 / 无需求只巡航 / 缺省零回归)');
{
  // 缺省 ctx(不传第二参)→ 原交替逻辑不变(load 触发),快照 demandDriven=false
  const nav0 = new AgvNav(cfg);
  nav0.dist = 29.5;
  const s0 = nav0.update(0.3);
  ok(s0.action === 'load', `缺省 ctx → 原交替逻辑不变(load 触发,实际 action=${s0.action})`);
  ok(s0.demandDriven === false && s0.demand === null, '缺省 ctx → 非需求驱动(demandDriven=false, demand=null)');

  // 无需求 {load:false, unload:false} → x=44(load)不触发,继续巡航(不装作装卸)
  const navNone = new AgvNav(cfg);
  navNone.dist = 29.5;
  const sNone = navNone.update(0.3, { demand: { load: false, unload: false } });
  ok(sNone.action === null, `无需求 → x=44 load 被门控跳过(实际 action=${sNone.action})`);
  ok(sNone.speed > 0 && near(sNone.pose.x, 44, 1.0), `无需求 → 继续巡航不停车(实际 speed=${+sNone.speed.toFixed(2)}, x=${+sNone.pose.x.toFixed(2)})`);
  ok(sNone.demandDriven === true && sNone.demand.load === false && sNone.demand.unload === false, '快照暴露需求状态(demandDriven=true, demand={load:false,unload:false})');

  // 有需求 {load:true, unload:false} → x=44 load 触发;反向 x=34 unload 无需求被跳过
  const navLoad = new AgvNav(cfg);
  navLoad.dist = 29.5;
  let sL = navLoad.update(0.3, { demand: { load: true, unload: false } });
  ok(sL.action === 'load', `有 load 需求 → x=44 触发 load(实际 action=${sL.action})`);
  navLoad.update(3); // 完成动作 → lastType='load'
  navLoad.dist = 221.5; // 反向段 x≈34(unload 事件点)
  sL = navLoad.update(0.3, { demand: { load: true, unload: false } });
  ok(sL.action === null, `unload 无需求 → 反向 x=34 不触发 unload(实际 action=${sL.action}, x=${+sL.pose.x.toFixed(2)})`);

  // 等价接口形式:字符串数组 / Set 与布尔对象同语义
  const navArr = new AgvNav(cfg);
  navArr.dist = 29.5;
  ok(navArr.update(0.3, { demand: ['load'] }).action === 'load', "字符串数组形式 ['load'] → 触发 load(等价接口)");
  const navSet = new AgvNav(cfg);
  navSet.dist = 29.5;
  ok(navSet.update(0.3, { demand: new Set(['unload']) }).action === null, 'Set 形式 {unload} → load 无需求被门控跳过');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
