// T-186 应急供电系统冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:柴油发电机房(墙/地/门/基座/柴油机/发电机/消音器/烟道/油箱/控制柜)
//      + UPS(立柜+电池柜+LCD+指示灯)+ EPS(集中电源箱+LCD+指示灯)
//      + 9 ATSE(箱+面板+LCD+三色灯) + 8 应急配电箱(箱+面板+LCD+指示灯)
//      + 15 应急照明 + 5 疏散指示 + 应急母线(环形 4 段 + 吊架 + 源立管 + 8 落点支管)
//      + 4 标识牌;
//   ③ DOM 缺失兜底(createEmergencyPower 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"应急供电(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配。

import { normalizeEmergencyPower, createEmergencyPower } from '../src/fx/emergency-power.js';
import { EMERGENCYPOWER } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-186 应急供电系统 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeEmergencyPower(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.busColor === 0x1f4d8c, '默认应急母线 蓝色 GB 7947');
ok(empty.y === 4.0, '默认应急母线高度 4.0m');
ok(Array.isArray(empty.atseList), 'atseList 总是数组');
ok(Array.isArray(empty.distList), 'distList 总是数组');
ok(Array.isArray(empty.emergencyLights), 'emergencyLights 总是数组');
ok(empty.genRoom.genCount === 1, '默认柴油发电机房 1 套机组');
ok(empty.ups.w === 0.6 && empty.ups.h === 1.5, '默认 UPS 0.6×1.5×0.8m');
ok(empty.eps.w === 0.5 && empty.eps.h === 0.8, '默认 EPS 0.5×0.8×0.2m');

// 越界/无效颜色
const bad = normalizeEmergencyPower({
  busColor: 0xffffff + 1, y: -5, ringRadius: 0, dropRadius: NaN,
  atseList: [{ pos: null }, { pos: { x: 1, y: 0, z: 1 } }, null],
  distList: 'bad', emergencyLights: undefined,
  genRoom: { pos: null },
});
ok(bad.busColor === 0x1f4d8c, '越界颜色 fallback 默认');
ok(bad.y === 4.0, '负数 y fallback 默认');
ok(bad.ringRadius > 0, '零半径 fallback 默认');
ok(bad.atseList.length === 1, '无效 ATSE 过滤,只保留 pos 完整');
ok(bad.distList.length === 0 && bad.emergencyLights.length === 0, '非数组 distList/emergencyLights fallback 空');
ok(bad.genRoom.pos.x === -56.5, 'genRoom.pos 缺失 fallback 默认');

// --- ② 几何构建 ---
console.log('— ② 几何构建(完整场景) —');
const scene = { add: () => {} };
const result = createEmergencyPower(scene, EMERGENCYPOWER);
ok(result && result.root, 'createEmergencyPower 返回 root');
ok(result.enabled === true, '默认 enabled');
ok(result.stats.atseCount === 9, '9 ATSE 双电源切换');
ok(result.stats.distCount === 8, '8 应急配电箱');
ok(result.stats.lights === 15, '15 应急照明灯');
ok(result.stats.exits === 5, '5 疏散指示灯');
// busSegments: 4 矩形边 + 1 源立管 + 8 落点水平支管 + 8 落点立管 = 21
ok(result.stats.busSegments === 21, `busSegments = 21(实测 ${result.stats.busSegments})`);
ok(result.stats.parts > 100, `总 parts > 100(实测 ${result.stats.parts})`);
// labels 仅在有 DOM 时才非零(node 无 DOM,这里为 0;冒烟通过)
ok(typeof result.stats.labels === 'number', 'labels 是数字字段');
ok(result.stats.labels === 0 || result.stats.labels === 4, 'labels = 0(无 DOM) 或 4(有 DOM)');

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const noScene = createEmergencyPower(null, EMERGENCYPOWER);
ok(noScene && noScene.root, 'scene=null 时仍返回 group');
ok(noScene.enabled === true, 'scene=null 仍 enabled');
const noAdd = createEmergencyPower({}, EMERGENCYPOWER);
ok(noAdd && noAdd.root, 'scene 无 add 方法时仍返回 group');

// --- ④ update 不抛错 ---
console.log('— ④ update() 不抛错 —');
let updateOk = true;
try { result.update(0.5); } catch (e) { updateOk = false; console.log('  ✗ update 错误:', e.message); }
ok(updateOk, 'update(0.5) 不抛错');
try { result.update(1.5); } catch (e) { updateOk = false; console.log('  ✗ update 错误:', e.message); }
ok(updateOk, 'update(1.5) 不抛错');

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
  const r = createEmergencyPower(stubScene, EMERGENCYPOWER);
  let diagramCount = 0;
  r.root.traverse((o) => {
    if (o.userData && o.userData.diagram && o.userData.diagramTitle === '应急供电(示意)') diagramCount++;
  });
  ok(diagramCount > 50, `diagram 标记 > 50(实测 ${diagramCount})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
}).catch((e) => {
  // three 不可用时跳过 diagram 测试
  console.log(`  (three 不可用,跳过 diagram 检查: ${e.message})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
});
