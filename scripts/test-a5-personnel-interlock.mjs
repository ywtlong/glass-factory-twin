// A5 人员安全联锁断言(node scripts/test-a5-personnel-interlock.mjs)
// 目标(A5):**AGV × 人员**的动作一致性 —— 真实 AGV 对"人"与对"物"是两套独立安全机制:
//   对物 = 导航避障雷达(线性减速),对人 = 安全激光扫描仪 **三区模型**(警示区减速 →
//   防护区停车)。此前本系统只有前者,人员完全不参与 → "AGV 贴着工位工人全速通过"失真。
// 依据:ISO 3691-4《工业车辆 第 4 部分:无人驾驶工业车辆及其系统》应用层实践 ——
//   外层 warning field(典型 4~8 m)减速+报警不停车;内层 protective field(典型 1~3 m,
//   按停车距离整定)必须"在接触前停车";0.5 m/s 为示例慢速区速度。
// 覆盖:① 参数对照(M1) ② 纯函数分段 ③ 类级端到端 ④ 方向性(证伪)
//      ⑤ 零回归 ⑥ 班制联动 ⑦ 全场景扫描(无死锁) ⑧ 接线与面板
import * as THREE from 'three';
import { AgvNav, agvPose, personnelBrakeMul, forwardObstacleDist } from '../src/simulation/agv-nav.js';
import { SIM } from '../src/config/simulation-config.js';
import { createWorkers, PERSON_RADIUS } from '../src/factory/worker.js';
import { WORKERS } from '../src/config/factory-layout.js';
import { DEVICE_DEFS } from '../src/data/device-monitor.js';
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

console.log('① 参数对照(ISO 3691-4 三区 · 停车距离独立派生,非抄区间)');
{
  const p1 = SIM.agv.personnel;
  const p2 = SIM.agv2.personnel;
  ok(!!p1 && !!p2, 'AGV-01/02 均已配置 personnel 段');
  ok(p1.range >= 4 && p1.range <= 8, `警示区 range=4.0 落行业典型 4~8m(实际 ${p1.range})`);
  ok(p1.slowSpeed === 0.5 && p2.slowSpeed === 0.5, '慢速带 0.5 m/s(ISO 3691-4 示例慢速区取值)');
  ok(near(p1.coneHalf, Math.PI / 3) && near(p2.coneHalf, Math.PI / 3), '前向 ±60° 锥(与 lidar 同口径)');
  // 防护区 = 反应距离 + 制动距离 + 安全余量,按本车速度独立派生(与标准示例同式)
  const derive = (v) => v * 0.25 + 0.65 * (v / 1.5) ** 2 + 0.25;
  const d1 = derive(SIM.agv.speed); // 1.5 m/s → 1.275
  const d2 = derive(SIM.agv2.speed); // 1.3 m/s → 1.063
  ok(p1.hardStop >= d1 && p1.hardStop < d1 + 0.1, `AGV-01 防护区 1.3 ≥ 派生值 ${d1.toFixed(3)}(向上整定,不外推)`);
  ok(p2.hardStop >= d2 && p2.hardStop < d2 + 0.1, `AGV-02 防护区 1.1 ≥ 派生值 ${d2.toFixed(3)}(按本车 1.3 m/s 派生)`);
  ok(p1.hardStop > p2.hardStop, '速度更快 → 防护区更长(速度相关整定,非一刀切)');
  ok(p1.hardStop < p1.range, '防护区 ⊂ 警示区(两段语义正确,不倒置)');
}

console.log('② 纯函数 personnelBrakeMul 分段行为');
{
  const opts = { range: 4, hardStop: 1.3, slowSpeed: 0.5, cruise: 1.5 };
  const floor = 0.5 / 1.5;
  ok(personnelBrakeMul(Infinity, opts) === 1, '警示区外(无人/Infinity)→ 1.0 全速');
  ok(personnelBrakeMul(4.0, opts) === 1, '净距 = 警示区边界 → 1.0(边界属区外)');
  ok(personnelBrakeMul(1.3, opts) === 0, '净距 = 防护区边界 → 0(完全停车)');
  ok(personnelBrakeMul(0.8, opts) === 0, '净距 < 防护区 → 0(接触前必停,ISO 3691-4)');
  ok(personnelBrakeMul(NaN, opts) === 1, '非法距离 → 1.0(防御,零崩溃)');
  const mid = personnelBrakeMul(2.65, opts); // 警示区中点
  ok(near(mid, floor + (1 - floor) * 0.5, 1e-9), `警示区中点线性插值(实际 ${mid.toFixed(4)})`);
  const m2 = personnelBrakeMul(2.0, opts);
  const m3 = personnelBrakeMul(3.0, opts);
  ok(m2 < m3 && m3 < 1, '越近越慢(mul 随净距单调递增)');
  ok(near(m2 * 1.5, 0.5 + (1 - floor) * ((2.0 - 1.3) / 2.7) * 1.5), '慢速带折算基于本车巡航速度');
  ok(personnelBrakeMul(1.31, opts) * 1.5 >= 0.5 - 1e-9, '警示区内速度不低于慢速带 0.5 m/s(允许低速通过)');
  const bad = { ...opts, cruise: 0 };
  ok(personnelBrakeMul(2.0, bad) < personnelBrakeMul(2.0, opts), 'cruise 非法 → 慢速带下限失效、更保守(安全侧,不反向加速)');
  ok(near(personnelBrakeMul(1.3001, bad), 0, 1e-3), 'cruise 非法时仍保留"防护区边界必停"语义');
}

console.log('③ 类级端到端(注入人员源 → 减速/停车/恢复)');
{
  const mk = () => new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  // 起点 (14,33) 车头 +X;人员依次置于正前方
  const nav = mk();
  nav.setPersonnel(() => [{ x: 16, z: 33, r: 0 }]); // 净距 2.0 → 警示区
  nav.update(0.1);
  ok(nav.speed < SIM.agv.speed && nav.speed > 0.5 - 1e-9, `正前方 2m → 减速至 ${nav.speed.toFixed(3)} m/s(不停车)`);
  ok(nav.personnelBrake < 1 && !nav.personnelStop, 'personnelBrake<1 且未判停车(减速通过语义)');
  const nav2 = mk();
  nav2.setPersonnel(() => [{ x: 15, z: 33, r: 0 }]); // 净距 1.0 < 1.3 → 防护区
  nav2.update(0.1);
  ok(nav2.speed === 0 && nav2.personnelStop === true, '正前方 1m(防护区内)→ 完全停车 + personnelStop=true');
  ok(nav2.personnelDist !== null && nav2.personnelDist <= 1.3, `快照输出人员净距 ${nav2.personnelDist}`);
  const nav3 = mk();
  nav3.setPersonnel(() => []); // 现场无人
  nav3.update(0.1);
  ok(near(nav3.speed, SIM.agv.speed, 1e-9), '无人员 → 全速巡航(零回归)');
  ok(nav3.personnelDist === null && nav3.personnelBrake === 1, '无人时快照 personnelDist=null / brake=1');
  // 人体半径扣减:距中心 1.5m 的人(净距 1.5-0.25=1.25<1.3)应判停车
  const nav4 = mk();
  nav4.setPersonnel(() => [{ x: 15.5, z: 33, r: PERSON_RADIUS }]);
  nav4.update(0.1);
  ok(nav4.personnelStop === true, `人体半径 ${PERSON_RADIUS} 参与净距扣减(中心距 1.5 → 净距 1.25 判停)`);
  ok(PERSON_RADIUS === 0.25, 'PERSON_RADIUS=0.25(ISO 3691-4 测试件 φ200mm + 人体肩宽外缘)');
}

console.log('④ 方向性证伪(A5 第 4 轮 dual 化:侧后盲区已由前后双扫描仪消除;旧"仅前向"行为由 dual:false 复刻)');
{
  const nav = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav.setPersonnel(() => [{ x: 14, z: 31, r: 0 }]); // 正侧方 2m(90°,双扇区孔径内)
  nav.update(0.1);
  ok(nav.personnelBrake < 1 && !nav.personnelStop, `正侧方 2m → 减速不停车(brake=${nav.personnelBrake.toFixed(3)},净距 1.75>防护区 1.3)`);
  ok(nav.personnelSide === 'front', '侧向 90° 归前扇区(半角 135° 覆盖)');
  const nav2 = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav2.setPersonnel(() => [{ x: 12, z: 33, r: 0 }]); // 正后方 2m
  nav2.update(0.1);
  ok(nav2.personnelBrake < 1 && nav2.personnelSide === 'rear', '正后方 2m → 后扇区检出(side=rear,消除倒车盲区)');
  // 零回归:dual 关闭 → 旧"仅前向单锥"行为逐位复现(侧后不触发)
  const noDual = JSON.parse(JSON.stringify(SIM.agv)); delete noDual.personnel.dual;
  const nav3 = new AgvNav(noDual);
  nav3.setPersonnel(() => [{ x: 12, z: 33, r: 0 }]); // 正后方 2m
  nav3.update(0.1);
  ok(nav3.personnelBrake === 1 && nav3.personnelSide === null, 'dual 关闭 → 正后方不触发(旧版行为保留,零回归)');
  ok(forwardObstacleDist({ x: 14, z: 33, ry: 0 }, [{ x: 16, z: 33 }], { range: 4, hardStop: 1.3, coneHalf: Math.PI / 3 }) === 2, '净距计算与前向锥判定一致');
}

console.log('⑤ 零回归(未配置 personnel / 未注入 getter → 行为同旧版)');
{
  const base = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  const noCfg = JSON.parse(JSON.stringify(SIM.agv)); delete noCfg.personnel;
  const navNoCfg = new AgvNav(noCfg);
  const navNoGetter = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  for (let i = 0; i < 300; i++) {
    base.update(0.1);
    navNoCfg.update(0.1);
    navNoGetter.update(0.1);
  }
  ok(near(base.dist, navNoCfg.dist, 1e-9), `无 personnel 配置 → 里程一致(${base.dist.toFixed(3)})`);
  ok(near(base.dist, navNoGetter.dist, 1e-9), '有配置但无人员源 → 里程一致(零回归)');
  const navBad = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  navBad.setPersonnel(() => { throw new Error('getter 异常'); });
  navBad.update(0.1);
  ok(near(navBad.speed, SIM.agv.speed, 1e-9), 'getter 抛异常 → 当帧按"无人"处理(不误锁死)');
}

console.log('⑥ 班制联动(隐藏人员 = 人不在场,不参与联锁)');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, [{ job: 'packaging', x: 16, z: 33, ry: 0 }]);
  const nav = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav.setPersonnel(() => sys.positions());
  nav.update(0.1);
  ok(nav.personnelBrake < 1, `白班人员在场 → 触发减速(brake=${nav.personnelBrake.toFixed(3)})`);
  sys.setShiftVisibility(0); // 夜班减员 → 该员被隐藏
  const nav2 = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav2.setPersonnel(() => sys.positions());
  nav2.update(0.1);
  ok(nav2.personnelBrake === 1, '人员被班制隐藏 → 不触发(杜绝"没人却停车")');
  ok(sys.positions().length === 0, 'positions() 仅返回可见人员(与 setShiftVisibility 同源)');
  const p0 = sys.positions();
  sys.setShiftVisibility(1);
  const p1 = sys.positions();
  ok(p1.length === 1 && p1[0].r === PERSON_RADIUS, '恢复显示后重新入列(带人体半径)');
  ok(p0 === p1, '复用同一数组对象(每帧零分配)');
}

console.log('⑦ 全场景扫描(真实工位 × 两车路线:会减速,但不得被工位人员锁死)');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  const people = () => sys.positions();
  for (const [name, cfg] of [['AGV-01', SIM.agv], ['AGV-02', SIM.agv2]]) {
    const nav = new AgvNav(JSON.parse(JSON.stringify(cfg)));
    nav.setPersonnel(people);
    let slowFrames = 0; let stopFrames = 0; let maxStopRun = 0; let run = 0; let minBrake = 1;
    for (let i = 0; i < 4000; i++) { // 400 s @10Hz(覆盖单程折返全程)
      nav.update(0.1);
      if (nav.personnelBrake < 1) slowFrames += 1;
      if (nav.personnelStop && !nav.action && !nav.waiting) { stopFrames += 1; run += 1; maxStopRun = Math.max(maxStopRun, run); } else { run = 0; }
      minBrake = Math.min(minBrake, nav.personnelBrake);
    }
    ok(slowFrames > 0, `${name} 全程出现人员减速帧 ${slowFrames} 帧(联锁真实生效,min brake=${minBrake.toFixed(3)})`);
    ok(stopFrames === 0, `${name} 未被工位常驻人员锁死(防护区停车 ${stopFrames} 帧 —— 工位不在线体上)`);
    ok(nav.dist > 0, `${name} 仍在正常推进(里程 ${nav.dist.toFixed(1)} m)`);
  }
  // 人工把一名人员放到 AGV-01 线体上 → 必须停车(证伪:不是"永不触发")
  const onPath = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  const pose0 = agvPose(0, SIM.agv.route);
  onPath.setPersonnel(() => [{ x: pose0.x + 1.0, z: pose0.z, r: 0 }]);
  onPath.update(0.1);
  ok(onPath.personnelStop === true && onPath.speed === 0, '人员走到线体上(净距 1m)→ AGV 停车(联锁不是摆设)');
}

console.log('⑧ 接线与面板(main.js × device-monitor)');
{
  ok((mainSrc.match(/setPersonnel\(/g) || []).length >= 2, 'main.js 为两台 AGV 均注入人员源');
  ok(/agvNav\.setPersonnel\(\(\) => workerSystem\.positions\(\)\)/.test(mainSrc), 'AGV-01 人员源 = workerSystem.positions()(单一事实源)');
  ok(/guardText: agvNav\.personnelStop/.test(mainSrc) && /guardText: agvNav2\.personnelStop/.test(mainSrc), '两车面板按 personnelStop/personnelBrake 派生防护状态');
  const agvDef = DEVICE_DEFS.agv;
  const agv2Def = DEVICE_DEFS.agv2;
  const row1 = agvDef.params.find((p) => p.name === '人员防护');
  const row2 = agv2Def.params.find((p) => p.name === '人员防护');
  ok(!!row1 && row1.key === 'guardText' && !!row2 && row2.key === 'guardText', '两台 AGV 监控面板均含「人员防护」文本行');
  ok(agvDef.rules.length >= 2 && agv2Def.rules.length >= 2, '面板含人员防护警示规则(非仅让行)');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
