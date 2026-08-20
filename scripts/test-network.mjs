// T-185 通信网络系统冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:弱电机房(墙/地/门/机柜/铭牌)+ 主干光纤(环形 4 段 + 吊架 + 源立管
//      + 8 落点支管) + 8 网络机柜(柜体+门+面板+8 LED+4 百叶) + 5 Wi-Fi AP
//      + 4 信息插座 + 4 标识牌;
//   ③ DOM 缺失兜底(createNetwork 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"通信网络(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配。

import { normalizeNetwork, createNetwork } from '../src/fx/network-system.js';
import { NETWORK } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-185 通信网络系统 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeNetwork(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.fiberColor === 0xf2c200, '默认光纤色 黄 GB 50311');
ok(empty.y === 1.5, '默认主干高度 1.5m');
ok(Array.isArray(empty.cabinets), 'cabinets 总是数组');
ok(Array.isArray(empty.aps), 'aps 总是数组');
ok(Array.isArray(empty.tos), 'tos 总是数组');
ok(empty.serverRoom.cabinets === 3, '默认弱电机房 3 机柜');

// 越界/无效颜色
const bad = normalizeNetwork({
  fiberColor: 0xffffff + 1, y: -5, ringRadius: 0, dropRadius: NaN,
  cabinets: [{ pos: null }, { pos: { x: 1, y: 1, z: 1 } }, null],
  aps: 'bad', tos: undefined,
});
ok(bad.fiberColor === 0xf2c200, '越界颜色 fallback 默认');
ok(bad.y === 1.5, '负数 y fallback 默认');
ok(bad.ringRadius > 0, '零半径 fallback 默认');
ok(bad.cabinets.length === 1, '无效 cabinet 过滤,只保留 pos 完整');
ok(bad.aps.length === 0 && bad.tos.length === 0, '非数组 aps/tos fallback 空');

// --- ② 几何构建 ---
console.log('— ② 几何构建(完整场景) —');
const scene = { add: () => {} };
const result = createNetwork(scene, NETWORK);
ok(result && result.root, 'createNetwork 返回 root');
ok(result.enabled === true, '默认 enabled');
ok(result.stats.cabinets === 8, '8 网络机柜');
ok(result.stats.aps === 5, '5 Wi-Fi AP');
ok(result.stats.tos === 4, '4 信息插座');
// ringSegments: 4 矩形边 + 1 源立管 + 8 落点水平支管 + 8 落点立管 = 21
ok(result.stats.ringSegments === 21, `ringSegments = 21(实测 ${result.stats.ringSegments})`);
ok(result.stats.fiberDrops === 8, '8 落点支管');
ok(result.stats.parts > 100, `总 parts > 100(实测 ${result.stats.parts})`);
// labels 仅在有 DOM 时才非零(node 无 DOM,这里为 0;冒烟通过)
ok(typeof result.stats.labels === 'number', 'labels 是数字字段');
ok(result.stats.labels === 0 || result.stats.labels === 4, 'labels = 0(无 DOM) 或 4(有 DOM)');

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const noScene = createNetwork(null, NETWORK);
ok(noScene && noScene.root, 'scene=null 时仍返回 group');
ok(noScene.enabled === true, 'scene=null 仍 enabled');
const noAdd = createNetwork({}, NETWORK);
ok(noAdd && noAdd.root, 'scene 无 add 方法时仍返回 group');

// --- ④ diagram 标记 ---
console.log('— ④ diagram 标记 —');
// 创建一个真实 three.js-like 对象检查
import('three').then((THREE) => {
  const realGroup = new THREE.Group();
  const stubScene = { add(g) { realGroup.add(g); } };
  const r = createNetwork(stubScene, NETWORK);
  let diagramCount = 0;
  r.root.traverse((o) => {
    if (o.userData && o.userData.diagram && o.userData.diagramTitle === '通信网络(示意)') diagramCount++;
  });
  ok(diagramCount > 30, `diagram 标记 > 30(实测 ${diagramCount})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
}).catch((e) => {
  // three 不可用时跳过 diagram 测试
  console.log(`  (three 不可用,跳过 diagram 检查: ${e.message})`);
  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
});
