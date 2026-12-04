// I-05 设备故障可视化测试
// 测试设备故障态：红色脉冲 glow 触发/恢复/归零

import { injectRoots, setFault, clearFault, update, reset, snapshot, FAULT_DEVICE_KEYS } from '../src/fx/device-fault.js';

let pass = 0;
let fail = 0;

function assert(cond, msg) {
  if (cond) { pass++; console.log(`  ✓ ${msg}`); }
  else { fail++; console.log(`  ✗ ${msg}`); }
}

// 创建带 material 的 mock root(模拟 THREE.Group.traverse 行为)
function makeMockRoot(hasMat = true) {
  const emissive = { copy: () => {}, setHex: () => {} };
  const mat = hasMat ? { emissive, emissiveIntensity: 0, color: { copy: () => {} } } : null;
  return {
    mat,
    traverse: hasMat ? (cb) => { cb({ isMesh: true, material: mat }); } : () => {},
  };
}

console.log('');
console.log('=== I-05 设备故障可视化测试 ===');
console.log('');

// 测试1: 导出完整性
assert(FAULT_DEVICE_KEYS.length === 7, 'FAULT_DEVICE_KEYS 有 7 个设备键');
assert(typeof injectRoots === 'function', 'injectRoots 存在');
assert(typeof setFault === 'function', 'setFault 存在');
assert(typeof clearFault === 'function', 'clearFault 存在');
assert(typeof update === 'function', 'update 存在');
assert(typeof reset === 'function', 'reset 存在');
assert(typeof snapshot === 'function', 'snapshot 存在');

// 测试2: 注入设备根组(带 material)
const mockRoots = {
  furnace: makeMockRoot(true),
  edging: makeMockRoot(true),
  iglight: makeMockRoot(true),
  autoclave: makeMockRoot(true),
  vacpress: makeMockRoot(true),
  cutting: makeMockRoot(true),
  asrs: makeMockRoot(true),
};
injectRoots(mockRoots);
assert(snapshot().count === 0, '初始故障数为 0');

// 测试3: 触发故障 → 激活脉冲
setFault('furnace', 'test-fault-1');
assert(snapshot().count === 1, '触发故障后 count=1');
const f1 = snapshot().faults[0];
assert(f1.devKey === 'furnace', '故障设备为 furnace');
assert(f1.active === true, '故障处于 active 状态');
assert(f1.intensity > 0, '故障发光强度 > 0');

// 测试4: 同一设备同事件防重复
setFault('furnace', 'test-fault-1');
assert(snapshot().count === 1, '同设备同事件不重复计数');

// 测试5: 不同事件可叠加
setFault('edging', 'test-fault-2');
assert(snapshot().count === 2, '不同事件可同时存在');

// 测试6: update 驱动脉冲
for (let i = 0; i < 10; i++) {
  update(i * 0.1, 0.1);
}
assert(snapshot().faults[0].intensity > 0, '更新后故障强度保持');

// 测试7: 清除故障 → 衰减归零
clearFault('furnace', 'test-fault-1');
assert(snapshot().faults.some(f => f.devKey === 'furnace' && !f.active), '清除后 active=false');

// 同时清除另一个故障以便测试归零
clearFault('edging', 'test-fault-2');

// 持续更新直到归零(衰减系数3.0,约0.2秒即归零)
let cleared = false;
for (let i = 0; i < 20; i++) {
  update(10 + i * 0.02, 0.02);
  const s = snapshot();
  if (s.count === 0) { cleared = true; break; }
}
assert(cleared, '衰减后故障归零');
assert(mockRoots.furnace.mat.emissiveIntensity === 0, '归零后材质 emissiveIntensity 回到 0');
assert(mockRoots.edging.mat.emissiveIntensity === 0, '第二个设备材质同样归零');

// 测试8: reset 清空所有
setFault('furnace', 'test-r1');
setFault('edging', 'test-r2');
reset();
assert(snapshot().count === 0, 'reset 后故障全清');

// 测试9: 无效输入不报错
setFault('', 'test-empty');
setFault('furnace', '');
clearFault('', 'test-empty');
assert(snapshot().count === 0, '空参数不产生故障');

// 测试10: 非注册设备不报错
setFault('nonexistent', 'test-nx');
assert(snapshot().count === 0, '未注册设备不产生故障');

// 测试11: 无 material 的设备不报错
const noMatRoot = makeMockRoot(false);
injectRoots({ testNoMat: noMatRoot });
setFault('testNoMat', 'test-nomat');
assert(snapshot().count === 0, '无 material 的设备不产生故障');

console.log('');
console.log(`=== 结果: ${pass} pass, ${fail} fail ===`);
process.exit(fail > 0 ? 1 : 0);
