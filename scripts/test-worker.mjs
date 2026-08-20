// U-01 生产人员冒烟测试(逻辑 + 轻量 THREE 几何,零 WebGL 渲染)
// 覆盖:createWorkers 统计字段、update 确定性、场景树命名、mesh 预算、
//       防御空配置、工位坐标/朝向落位、S-04 设备节拍绑定(setLinkedActivity)。
import * as THREE from 'three';
import { createWorker, createWorkers } from '../src/factory/worker.js';
import { WORKERS } from '../src/config/factory-layout.js';

let ok = 0, fail = 0;
const asserts = [];
function assert(cond, msg) {
  if (cond) { ok++; asserts.push('  ✓ ' + msg); }
  else      { fail++; asserts.push('  ✗ ' + msg); }
}
function section(t) { asserts.push('\n## ' + t); }

function countMeshes(obj) {
  let n = 0;
  obj.traverse((c) => { if (c.isMesh) n++; });
  return n;
}

// —— 1. createWorkers 统计字段(与 WORKERS 既定落位同源) ——
section('1. createWorkers 统计字段');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  assert(sys !== null, 'createWorkers 返回非 null');
  assert(typeof sys.update === 'function', '暴露 update');
  assert(typeof sys.stats === 'object', '暴露 stats');
  assert(sys.stats.enabled === true, 'enabled 默认 true');
  assert(sys.stats.count === WORKERS.length, `count === WORKERS.length(${WORKERS.length})`);
  assert(sys.stats.jobs.length === WORKERS.length, 'jobs 数组长度匹配');
  assert(sys.stats.labels.length === WORKERS.length, 'labels 数组长度匹配');
  assert(sys.stats.jobs[0] === 'uptable', '首工位 uptable(切割上片)');
  assert(sys.stats.jobs.includes('iglight'), '含灯检质检员 iglight');
  assert(sys.stats.jobs.includes('packaging'), '含包装工 packaging');
  assert(sys.stats.jobs.includes('inspector'), '含巡检员 inspector');
  assert(sys.stats.labels[0] === '上片工', 'labels 中文工种名(上片工)');
}

// —— 2. 场景树命名(便于调试钩子 __WORKERS__ 与定位) ——
section('2. 场景树命名');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  assert(sys.group.name === 'workers', "父组名 === 'workers'");
  assert(scene.children.includes(sys.group), '父组已 add 到 scene');
  let allNamed = true;
  sys.workers.forEach((w, i) => {
    const exp = `worker-${WORKERS[i].job}`;
    if (w.group.name !== exp) allNamed = false;
  });
  assert(allNamed, '每个工人 group 命名 worker-<job>');
}

// —— 3. update 确定性(同 t 结果一致,不同 t 手臂摆动变化) ——
section('3. update 确定性');
{
  const w = createWorker({ job: 'uptable', x: 0, z: 0, ry: 0 });
  const arm = w.joints.armL;
  // 同参数两次调用 => 完全一致
  w.update(2.5); const a1 = arm.rotation.x;
  w.update(2.5); const a2 = arm.rotation.x;
  assert(a1 === a2, '同 t 两次 update 手臂角度一致(确定性)');
  // 不同 t => 摆动相位变化(uptable 振幅 0.16)
  w.update(0); const b0 = arm.rotation.x;
  w.update(1.0); const b1 = arm.rotation.x;
  assert(b0 === 0, 't=0 手臂归零');
  assert(Math.abs(b1) > 0.1, `t=1.0 手臂摆出(|${b1.toFixed(4)}| > 0.1)`);
  // 灯检员更静态(振幅 0.06)
  const ig = createWorker({ job: 'iglight', x: 0, z: 0, ry: 0 });
  ig.update(1.0);
  assert(Math.abs(ig.joints.armL.rotation.x) <= 0.061, 'iglight 振幅受限(≤0.06,更静态)');
}

// —— 4. 工位坐标 / 朝向落位 ——
section('4. 工位坐标与朝向落位');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  sys.workers.forEach((w, i) => {
    const c = WORKERS[i];
    const g = w.group;
    assert(Math.abs(g.position.x - c.x) < 1e-6, `${c.job} x 落位 ${c.x}`);
    assert(Math.abs(g.position.z - (c.z ?? 0)) < 1e-6, `${c.job} z 落位 ${c.z}`);
    if (c.ry !== undefined) assert(Math.abs(g.rotation.y - c.ry) < 1e-6, `${c.job} ry 朝向 ${c.ry}`);
  });
}

// —— 5. mesh 预算(U 区单项净增量 ≤300) ——
section('5. mesh 预算');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  let total = 0;
  sys.workers.forEach((w) => { total += countMeshes(w.group); });
  assert(total > 0, `总 mesh > 0(实测 ${total})`);
  assert(total <= 300, `总 mesh ${total} ≤ 300(USER 区单项预算)`);
}

// —— 6. 防御空 / 非法配置 ——
section('6. 防御空配置');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, []);
  assert(sys.stats.count === 0, '空列表 → count 0');
  assert(sys.stats.enabled === true, '空列表 → enabled true');
  assert(sys.group.children.length === 0, '空列表 → 无子节点');
  sys.update(0); sys.update(1.0); // 不应 throw
  assert(true, '空列表 update 不崩');

  const w2 = createWorker({}); // 无 job => 回退 inspector
  assert(w2.job === 'inspector', '无 job 配置回退 inspector');
  assert(w2.label === '巡检员', '回退标签 巡检员');
}

// —— 7. S-04 setLinkedActivity 接口 + 姿态响应 ——
section('7. S-04 setLinkedActivity');
{
  const scene = new THREE.Scene();
  const sys = createWorkers(scene, WORKERS);
  assert(typeof sys.setLinkedActivity === 'function', '暴露 setLinkedActivity');

  // 7a. 空 perState → 全部待机(无偏移)
  sys.setLinkedActivity({});
  sys.update(0); // t=0 sin 项恒为 0,只保留静态偏移
  const allStandby = sys.workers.every((w) => {
    const ax = w.joints.armL.rotation.x;
    const rx = w.joints.armR.rotation.x;
    // 待机时(无 swing + 无作业姿态),armL/armR 应为 0
    return Math.abs(ax) < 1e-9 && Math.abs(rx) < 1e-9;
  });
  assert(allStandby, '空 perState → 所有工人 armL/armR=0(待机)');

  // 7b. 有'切割' → uptable 右臂前伸(armR > 0)
  sys.setLinkedActivity({ '切割': 3 });
  sys.update(0);
  const uptable = sys.workers.find((w) => w.job === 'uptable');
  assert(uptable.act.uptable === 1, 'uptable act.uptable=1(有切割在制)');
  assert(uptable.joints.armR.rotation.x > 0.1, 'uptable armR 前伸(>0.1)');
  assert(uptable.joints.torso.rotation.x < -0.001, 'uptable 躯干前倾(torso.rx < 0)');

  // 7c. 有'磨边' → edging 躯干前倾明显(lean>0.05)
  sys.setLinkedActivity({ '磨边': 2 });
  sys.update(0);
  const edging = sys.workers.find((w) => w.job === 'edging');
  assert(edging.act.edging === 1, 'edging act.edging=1(有磨边在制)');
  assert(edging.joints.torso.rotation.x < -0.05, 'edging 躯干前倾明显(< -0.05)');

  // 7d. 有'中空' → iglight 头部微点动
  sys.setLinkedActivity({ '中空': 1 });
  sys.update(0.5); // t≠0 使 head_tilt 的 sin 项生效
  const ig = sys.workers.find((w) => w.job === 'iglight');
  assert(Math.abs(ig.joints.head.rotation.x) > 0.001, 'iglight 头部微动(head.rx ≠ 0)');

  // 7e. 有'成品' → packaging 双臂抬起
  sys.setLinkedActivity({ '成品': 4 });
  sys.update(0);
  const pack = sys.workers.find((w) => w.job === 'packaging');
  assert(pack.act.packaging === 1, 'packaging act.packaging=1(有成品在制)');
  assert(pack.joints.armL.rotation.x > 0.1, 'packaging armL 抬起(>0.1)');
  assert(pack.joints.armR.rotation.x > 0.1, 'packaging armR 抬起(>0.1)');

  // 7f. 未映射状态 → inspector 保持待机(不产生意外偏移)
  sys.setLinkedActivity({ '未知状态': 5 });
  sys.update(0);
  const insp = sys.workers.find((w) => w.job === 'inspector');
  assert(insp.act.inspector === 0, 'inspector 无映射状态 act=0');
  assert(Math.abs(insp.joints.armL.rotation.x) < 1e-9, 'inspector 无映射状态保持待机');
}

console.log(asserts.join('\n'));
console.log(`\n=== U-01 worker: ${ok} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);
