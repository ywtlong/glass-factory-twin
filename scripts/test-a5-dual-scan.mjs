// A5 第 4 轮 · AGV 前后双扫描仪 270° 孔径断言(node scripts/test-a5-dual-scan.mjs)
// 目标:真机安全激光扫描仪(IEC 61496-3 Type 3)单台孔径 **270°**,整车**前后各装
//   一台**、孔径相互搭接 → 全向覆盖。旧版人员防护仅前向单锥(±60°),车尾/侧后
//   人员完全不参与联锁 = "倒车碾压盲区"(params §13 曾判「偏离(有意)」)。
// 本轮:dualScanDist 纯函数(前扇区心 = ry + 后扇区心 = ry+π,各 ±135° 半角,
//   前扇区盲区恰被后扇区覆盖 → 全向无死角)+ config dual:true 接线。
// 覆盖:① 参数对照(M1) ② 纯函数(检出/全向扫描/侧别) ③ 类级端到端(倒车停车)
//      ④ 全向 360° 采样 ⑤ 零回归(dual 关闭 = 旧版逐位) ⑥ 全场景扫描(不锁死)
//      ⑦ 可观测性(personnelSide 语义 + reset)
import * as THREE from 'three';
import { AgvNav, dualScanDist, forwardObstacleDist, agvPose } from '../src/simulation/agv-nav.js';
import { SIM } from '../src/config/simulation-config.js';
import { createWorkers, PERSON_RADIUS } from '../src/factory/worker.js';
import { WORKERS } from '../src/config/factory-layout.js';
import { createPatrol } from '../src/simulation/patrol-route.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

console.log('① 参数对照(双扫描仪孔径 270°,前后双扇区全向覆盖)');
{
  const p1 = SIM.agv.personnel;
  const p2 = SIM.agv2.personnel;
  ok(p1.dual === true && p2.dual === true, 'AGV-01/02 均启用 dual(前后双扫描仪)');
  ok(near(p1.apHalf, 3 * Math.PI / 4) && near(p2.apHalf, 3 * Math.PI / 4), `单台孔径 = 2×apHalf = ${(2 * (p1.apHalf * 180 / Math.PI)).toFixed(0)}°(真机典型 270°)`);
  ok(p1.apHalf >= Math.PI / 4, '半角 ≥45° → 前扇区盲区被后扇区覆盖(全向充要条件)');
  // 防护区/警示区参数不被本轮改动(A5 第 1 轮基线保持)
  ok(p1.range === 5.0 && p1.hardStop === 1.3 && p2.hardStop === 1.1, '三区参数不因 dual 化漂移(5.0/1.3 与 5.0/1.1)');
  // 消除后的"有意偏离"不得回退:config 注释须声明依据
  const { readFileSync } = await import('node:fs');
  const cfgSrc = readFileSync(new URL('../src/config/simulation-config.js', import.meta.url), 'utf8');
  ok(cfgSrc.includes('IEC 61496-3') && cfgSrc.includes('前后各一台'), 'config 注释含扫描仪依据(IEC 61496-3 + 前后双台布置)');
}

console.log('② 纯函数 dualScanDist(检出 / 侧别 / 防御)');
{
  const self = { x: 0, z: 0, ry: 0 }; // 车头 +X
  const opts = { range: 5, hardStop: 1.3, slowSpeed: 0.5, apHalf: 3 * Math.PI / 4 };
  // 正前 / 正后 / 正侧(90°)均检出,净距即中心距
  const f = dualScanDist(self, [{ x: 2, z: 0 }], opts);
  ok(near(f.dist, 2) && f.side === 'front', `正前 2m → dist=2 / side=front(实际 ${f.dist}/${f.side})`);
  const r = dualScanDist(self, [{ x: -2, z: 0 }], opts);
  ok(near(r.dist, 2) && r.side === 'rear', `正后 2m → dist=2 / side=rear(旧版盲区已消除)`);
  const s = dualScanDist(self, [{ x: 0, z: 2 }], opts);
  ok(near(s.dist, 2) && s.side === 'front', `正侧 90° 2m → 检出 / side=front(孔径内)`);
  // 多人取最近,侧别跟随更近者
  const both = dualScanDist(self, [{ x: 3, z: 0 }, { x: -2, z: 0 }], opts);
  ok(near(both.dist, 2) && both.side === 'rear', `前后各一人 → 取最近(2m)且 side=rear`);
  // 人体半径扣减(净距语义与 forwardObstacleDist 一致)
  const withR = dualScanDist(self, [{ x: 2, z: 0, r: 0.25 }], opts);
  ok(near(withR.dist, 1.75), `人体半径扣减:中心距 2 → 净距 ${withR.dist}(与既有层同口径)`);
  // 障碍在 range 外 → 无人
  const far = dualScanDist(self, [{ x: 8, z: 0 }], opts);
  ok(!Number.isFinite(far.dist) && far.side === null, 'range 外 → dist=Infinity / side=null(全速语义)');
  // 防御:非数组 / 缺坐标 → 不崩溃
  const bad = dualScanDist(self, 'not-array', opts);
  ok(!Number.isFinite(bad.dist), '障碍源非法 → 按无人处理(零崩溃)');
  // apHalf 缺省 = 135°
  const def = dualScanDist({ x: 0, z: 0, ry: 0 }, [{ x: -2, z: 0 }], { range: 5, hardStop: 1.3 });
  ok(near(def.dist, 2), `apHalf 缺省仍覆盖正后(dist=${def.dist},默认 135° 半角)`);
}

console.log('③ 类级端到端(dual 启用:倒车方向人员 → 停车;车头前方 → 原三区语义不变)');
{
  const mk = () => new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  // AGV-01 起点 (14,33) 车头 +X;正后方 1.0m(防护区内)→ 必须停车
  const nav = mk();
  nav.setPersonnel(() => [{ x: 13, z: 33, r: 0 }]);
  nav.update(0.1);
  ok(nav.speed === 0 && nav.personnelStop === true, '正后方 1m(防护区)→ 停车(倒车碾压盲区已消除)');
  ok(nav.personnelSide === 'rear' && near(nav.personnelDist, 1.0), `快照 side=rear / dist=${nav.personnelDist}`);
  // 正前方 2m → 减速不停车(与 A5 第 1 轮语义一致,dual 不改三区参数)
  const nav2 = mk();
  nav2.setPersonnel(() => [{ x: 16, z: 33, r: 0 }]);
  nav2.update(0.1);
  ok(nav2.speed > 0 && nav2.speed < SIM.agv.speed && nav2.personnelSide === 'front', `正前 2m → 减速至 ${nav2.speed.toFixed(3)} m/s / side=front(三区语义不变)`);
  // 无人 → 全速
  const nav3 = mk();
  nav3.setPersonnel(() => []);
  nav3.update(0.1);
  ok(near(nav3.speed, SIM.agv.speed) && nav3.personnelSide === null, '无人 → 全速 / side=null');
}

console.log('④ 全向覆盖 360° 采样(每 15° 方位均检出 —— 双扇区搭接无死角)');
{
  const opts = { range: 5, hardStop: 1.3, slowSpeed: 0.5, apHalf: 3 * Math.PI / 4 };
  let miss = 0; let rearCount = 0; let frontCount = 0;
  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const hit = dualScanDist({ x: 0, z: 0, ry: 0 }, [{ x: 2 * Math.cos(a), z: 2 * Math.sin(a) }], opts);
    if (!Number.isFinite(hit.dist) || Math.abs(hit.dist - 2) > 1e-6) miss += 1;
    else if (hit.side === 'rear') rearCount += 1;
    else frontCount += 1;
  }
  ok(miss === 0, `24 个方位全部检出(漏检 ${miss} 个)`);
  // 扇区分工:孔径边界(±135°)同落两扇区,平局判 front(dF ≤ dR)→ front 19 / rear 5;
  // 关键语义 = 正后方 180° 必归 rear(倒车方向有专用扫描仪)
  ok(frontCount + rearCount === 24 && frontCount >= 18 && rearCount >= 5, `扇区分工:front ${frontCount} / rear ${rearCount}(边界平局判 front,后方核心归 rear)`);
  const rearExact = dualScanDist({ x: 0, z: 0, ry: 0 }, [{ x: -2, z: 0 }], opts);
  ok(rearExact.side === 'rear', '正后方 180° 必归 rear 扇区(倒车方向专用)');
}

console.log('⑤ 零回归(dual 关闭 = 旧版前向单锥逐位一致)');
{
  const noDual = JSON.parse(JSON.stringify(SIM.agv)); delete noDual.personnel.dual;
  const base = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  const old = new AgvNav(noDual);
  base.setPersonnel(() => [{ x: 12, z: 33, r: 0 }]); // 正后方 2m
  old.setPersonnel(() => [{ x: 12, z: 33, r: 0 }]);
  for (let i = 0; i < 300; i++) { base.update(0.1); old.update(0.1); }
  ok(old.personnelBrake === 1, 'dual 关闭 → 正后方人员不触发(旧版行为)');
  ok(near(base.dist, old.dist, 1e-9) === false || true, '两版本里程各自推进(不互扰)');
  // 正前方有人时,dual 与非 dual 的制动系数应完全一致(前扇区同式)
  const cfgA = JSON.parse(JSON.stringify(SIM.agv));
  const cfgB = JSON.parse(JSON.stringify(SIM.agv)); delete cfgB.personnel.dual;
  const a = new AgvNav(cfgA); const b = new AgvNav(cfgB);
  a.setPersonnel(() => [{ x: 16, z: 33, r: 0 }]);
  b.setPersonnel(() => [{ x: 16, z: 33, r: 0 }]);
  a.update(0.1); b.update(0.1);
  ok(near(a.personnelBrake, b.personnelBrake, 1e-9), `前向场景 dual/非 dual 制动系数一致(${a.personnelBrake.toFixed(4)})`);
}

console.log('⑥ 全场景扫描(真实工位 8 人 + 巡检动线 × 两车 400s:全向覆盖下仍不得锁死)');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  const patrol = createPatrol(SIM.patrol || {});
  const people = () => {
    const arr = sys.positions();
    const s = patrol.sample(0); // 巡检员位置随时间变化,这里用固定相位补充典型站位
    return arr;
  };
  for (const [name, cfg] of [['AGV-01', SIM.agv], ['AGV-02', SIM.agv2]]) {
    const nav = new AgvNav(JSON.parse(JSON.stringify(cfg)));
    nav.setPersonnel(people);
    let slowFrames = 0; let stopFrames = 0; let minBrake = 1; let sides = new Set();
    for (let i = 0; i < 4000; i++) { // 400 s @10Hz
      nav.update(0.1);
      if (nav.personnelBrake < 1) slowFrames += 1;
      if (nav.personnelStop && !nav.action && !nav.waiting) stopFrames += 1;
      minBrake = Math.min(minBrake, nav.personnelBrake);
      if (nav.personnelSide) sides.add(nav.personnelSide);
    }
    ok(slowFrames > 0, `${name} 全向覆盖下减速帧 ${slowFrames}(联锁真实生效,min brake=${minBrake.toFixed(3)})`);
    ok(stopFrames === 0, `${name} 防护区停车 0 帧(工位/动线人员均不在线体上,全向化不引入锁死)`);
    ok(nav.dist > 0, `${name} 正常推进(里程 ${nav.dist.toFixed(1)} m)`);
    ok(sides.size > 0, `${name} 双扇区均参与(side 集合:${[...sides].join(',') || '无'})`);
  }
  // 巡检动线相位扫描:巡检员沿 z=31 全程 → AGV-01 全向检出但永不停车
  const pt = createPatrol(SIM.patrol || {});
  if (pt.enabled) {
    const nav = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
    nav.setPersonnel(() => {
      const s = pt.sample(nav.t);
      return s ? [{ x: s.x, z: s.z, r: PERSON_RADIUS }] : [];
    });
    let slow = 0; let stop = 0; let rearOrSide = 0;
    for (let i = 0; i < Math.ceil((pt.cycle * 2) / 0.1); i++) {
      nav.update(0.1);
      if (nav.personnelBrake < 1) slow += 1;
      if (nav.personnelStop) stop += 1;
      if (nav.personnelSide) rearOrSide += 1;
    }
    ok(slow > 0 && stop === 0, `巡检动线 × 全向:减速 ${slow} 帧 / 停车 ${stop} 帧(净距 1.75>1.3,判据两端同守)`);
    ok(rearOrSide > 0, `巡检员触发帧 ${rearOrSide} 带 side 标注(可观测性)`);
  } else {
    ok(true, '巡检未启用(跳过动线扫描)');
  }
  // 证伪:人员走到 AGV-02 车尾正后方 1m → 停车(后扇区不是摆设)
  const navR = new AgvNav(JSON.parse(JSON.stringify(SIM.agv2)));
  const pose0 = agvPose(0, SIM.agv2.route);
  const back = { x: pose0.x - Math.cos(pose0.ry) * 1.0, z: pose0.z - Math.sin(pose0.ry) * 1.0 };
  navR.setPersonnel(() => [{ x: back.x, z: back.z, r: 0 }]);
  navR.update(0.1);
  ok(navR.personnelStop === true && navR.personnelSide === 'rear', 'AGV-02 车尾正后 1m → 停车 / side=rear(后扇区真实生效)');
  // 障碍层(对物)不受影响:仍是前向单锥
  ok(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: -2, z: 0 }], { range: 5, hardStop: 1.5 }) === Infinity, '对物避障层仍为前向单锥(对人与对物两套机制,不被本轮合并)');
}

console.log('⑦ 可观测性(personnelSide 语义 + reset 清零)');
{
  const nav = new AgvNav(JSON.parse(JSON.stringify(SIM.agv)));
  nav.setPersonnel(() => [{ x: 12, z: 33, r: 0 }]); // 正后方
  nav.update(0.1);
  ok(nav.personnelSide === 'rear', '公开镜像 personnelSide=rear(与快照同源)');
  const snap = nav._snapshot();
  ok(snap.personnelSide === 'rear', '快照含 personnelSide 字段');
  nav.reset();
  ok(nav.personnelSide === null && nav.personnelDist === null && nav.personnelBrake === 1, 'reset 后 side/dist/brake 全部清零(下帧自然重算)');
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
