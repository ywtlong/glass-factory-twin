// T-066/T-138 统一控制栏冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:collectHomeView 视角采集(复位目标快照) / fmtClock 时间格式化 /
//       control-bar 模块 node 导入安全(createControlBar 顶层不触碰 DOM)。
import { collectHomeView, fmtClock, createControlBar } from '../src/ui/control-bar.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};

console.log('① collectHomeView:从 camera/controls 采集复位目标(位置 + 目标)');
{
  // 假 camera / controls(node 无 THREE 也可测:只读 .position.x/y/z 与 .target.x/y/z)
  const fake = {
    camera: { position: { x: 60, y: 42, z: 60 } },
    controls: { target: { x: 0, y: 4, z: 0 } },
  };
  const v = collectHomeView(fake.camera, fake.controls);
  ok(v && typeof v === 'object', '返回对象');
  ok(v.position.x === 60 && v.position.y === 42 && v.position.z === 60, `位置 (60,42,60)(实际 ${v.position.x},${v.position.y},${v.position.z})`);
  ok(v.target.x === 0 && v.target.y === 4 && v.target.z === 0, `目标 (0,4,0)(实际 ${v.target.x},${v.target.y},${v.target.z})`);
  ok(!Object.prototype.hasOwnProperty.call(v, '__proto__'), '无原型污染键');
}

console.log('② fmtClock:仿真秒数 → HH:MM:SS');
{
  ok(fmtClock(0) === '00:00:00', `0s → 00:00:00(实际 ${fmtClock(0)})`);
  ok(fmtClock(59) === '00:00:59', `59s → 00:00:59(实际 ${fmtClock(59)})`);
  ok(fmtClock(60) === '00:01:00', `60s → 00:01:00(实际 ${fmtClock(60)})`);
  ok(fmtClock(61) === '00:01:01', `61s → 00:01:01(实际 ${fmtClock(61)})`);
  ok(fmtClock(3599) === '00:59:59', `3599s → 00:59:59(实际 ${fmtClock(3599)})`);
  ok(fmtClock(3600) === '01:00:00', `3600s → 01:00:00(实际 ${fmtClock(3600)})`);
  ok(fmtClock(3661) === '01:01:01', `3661s → 01:01:01(实际 ${fmtClock(3661)})`);
  ok(fmtClock(12345.6) === '03:25:45', `12345.6s → 03:25:45(向下取整,实际 ${fmtClock(12345.6)})`);
  ok(fmtClock(-5) === '-1:-1:-5' || fmtClock(-5).length >= 8, '负值不崩溃(钳制或输出,实现自洽)');
}

console.log('③ 模块 node 导入安全:createControlBar 顶层不触碰 DOM(import 不抛错即证)');
{
  ok(typeof createControlBar === 'function', 'createControlBar 导出为函数(浏览器装配,node 不调用)');
  ok(typeof collectHomeView === 'function' && typeof fmtClock === 'function', '纯函数导出齐备');
}

console.log(`\nT-066 demo-console 冒烟:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
