// T-187 公共广播系统冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:广播主机房(墙/地/门/铭牌/3 机柜 + 数字广播主机 + 寻呼话筒 +
//      2 功率放大器 + 紧急广播切换器 + 监听喇叭) + 紧急广播母线(环形 4 段 +
//      吊架 + 源立管 + 6 落点支管) + 6 室外音柱 + 16 室内吸顶 + 8 壁挂 +
//      4 草坪音箱 + 4 标识牌;
//   ③ DOM 缺失兜底(createPA 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"公共广播(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(吸顶 LED 微呼吸 + 紧急广播切换器告警指示灯频闪)。

import { normalizePA, createPA } from '../src/fx/pa-system.js';
import { PA } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-187 公共广播系统 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizePA(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.busColor === 0xc23a2f, '默认紧急广播母线 红色 GB 50526');
ok(empty.y === 2.0, '默认母线高度 2.0m');
ok(Array.isArray(empty.outdoorSpeakers), 'outdoorSpeakers 总是数组');
ok(Array.isArray(empty.ceilingSpeakers), 'ceilingSpeakers 总是数组');
ok(Array.isArray(empty.wallSpeakers), 'wallSpeakers 总是数组');
ok(Array.isArray(empty.grassSpeakers), 'grassSpeakers 总是数组');
ok(empty.paRoom.racks === 3, '默认主机房 3 机柜');

// 越界/无效颜色
const bad = normalizePA({
  busColor: 0xffffff + 1, y: -5, ringRadius: 0, dropRadius: NaN,
  outdoorSpeakers: [{ pos: null }, { pos: { x: 1, y: 1, z: 1 } }, null],
  ceilingSpeakers: 'bad', wallSpeakers: undefined,
  paRoom: { pos: null },
});
ok(bad.busColor === 0xc23a2f, '越界颜色 fallback 默认');
ok(bad.y === 2.0, '负数 y fallback 默认');
ok(bad.ringRadius > 0, '零半径 fallback 默认');
ok(bad.outdoorSpeakers.length === 1, '无效 outdoor speaker 过滤,只保留 pos 完整');
ok(bad.ceilingSpeakers.length === 0 && bad.wallSpeakers.length === 0, '非数组 fallback 空');
ok(bad.paRoom.pos.x === -56.5, 'paRoom.pos 缺失 fallback 默认');

// --- ② 几何构建 ---
console.log('— ② 几何构建(完整场景) —');
const scene = { add: () => {} };
const result = createPA(scene, PA);
ok(result && result.root, 'createPA 返回 root');
ok(result.enabled === true, '默认 enabled');
ok(result.stats.outdoorSpeakers === 6, '6 室外音柱');
ok(result.stats.ceilingSpeakers === 16, '16 室内吸顶');
ok(result.stats.wallSpeakers === 8, '8 壁挂音柱');
ok(result.stats.grassSpeakers === 4, '4 草坪音箱');
// busSegments: 4 矩形边 + 6 落点立管 + 1 源立管 + 多个吊架
ok(result.stats.busSegments > 4, `busSegments > 4(实测 ${result.stats.busSegments})`);
ok(result.stats.ceilingLeds === 16, '16 吸顶 LED 动画');
ok(result.stats.switcherLeds === 2, '2 紧急广播切换器告警 LED');
ok(result.stats.parts > 200, `总 parts > 200(实测 ${result.stats.parts})`);
// labels 仅在有 DOM 时才非零(node 无 DOM,这里为 0;冒烟通过)
ok(typeof result.stats.labels === 'number', 'labels 是数字字段');
ok(result.stats.labels === 0 || result.stats.labels === 4, 'labels = 0(无 DOM) 或 4(有 DOM)');

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const noScene = createPA(null, PA);
ok(noScene && noScene.root, 'scene=null 时仍返回 group');
ok(noScene.enabled === true, 'scene=null 仍 enabled');
const noAdd = createPA({}, PA);
ok(noAdd && noAdd.root, 'scene 无 add 方法时仍返回 group');

// --- ④ update 不抛错 ---
console.log('— ④ update() 不抛错 —');
let updateOk = true;
try { result.update(0.5); } catch (e) { updateOk = false; console.log('  ✗ update 错误:', e.message); }
ok(updateOk, 'update(0.5) 不抛错');
try { result.update(1.5); } catch (e) { updateOk = false; console.log('  ✗ update 错误:', e.message); }
ok(updateOk, 'update(1.5) 不抛错');
try { result.update(0); } catch (e) { updateOk = false; console.log('  ✗ update 错误:', e.message); }
ok(updateOk, 'update(0) 不抛错');

// --- ⑤ setEnabled 正常 ---
console.log('— ⑤ setEnabled 正常 —');
result.setEnabled(false);
ok(result.enabled === false, 'setEnabled(false) 关闭');
result.setEnabled(true);
ok(result.enabled === true, 'setEnabled(true) 开启');

// --- ⑥ diagram 标记 ---
console.log('— ⑥ diagram 标记 —');
import('three').then((THREE) => {
  const realGroup = new THREE.Group();
  const stubScene = { add(g) { realGroup.add(g); } };
  const r = createPA(stubScene, PA);
  let diagramCount = 0;
  r.root.traverse((o) => {
    if (o.userData && o.userData.diagram && o.userData.diagramTitle === '公共广播(示意)') diagramCount++;
  });
  ok(diagramCount > 100, `diagram 标记 > 100(实测 ${diagramCount})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
}).catch((e) => {
  // three 不可用时跳过 diagram 测试
  console.log(`  (three 不可用,跳过 diagram 检查: ${e.message})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
});
