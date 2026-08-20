// T-14x 智能连线(物流流向)可视化层 —— 纯函数冒烟测试(node 可跑,零 THREE/DOM)
// 校验 normalizeSmartLine 配置归一化 + 段数推导(与 SMARTLINE 配置契约一致)
import { normalizeSmartLine } from '../src/fx/smart-line.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

const cfg = {
  enabled: true, y: 0.06, color: 0x36c5f0, arrowColor: 0xffb347, nodeColor: 0x123a4a,
  lineRadius: 0.07, nodeRadius: 0.55, labelY: 1.3, labelColor: 0x9fdcff, arrowSize: 0.5,
  legs: [
    [ { x: -30, z: -33 }, { x: -30, z: -25 }, { x: -43.5, z: -25 }, { x: -43.5, z: -14 } ],
    [ { x: -26.8, z: -12 }, { x: -26.8, z: 2.2 }, { x: -39.3, z: 2.2 }, { x: -39.3, z: 4 } ],
    [ { x: -18.9, z: 4 }, { x: -18.9, z: -8.75 }, { x: 0, z: -8.75 } ],
    [ { x: 0, z: 29.3 }, { x: -14, z: 29.3 }, { x: -14, z: 26 } ],
    [ { x: 0, z: 29.3 }, { x: 36, z: 29.3 }, { x: 36, z: 26 } ],
    [ { x: -14, z: 26 }, { x: -14, z: 33 }, { x: 34, z: 33 }, { x: 34, z: 36 } ],
    [ { x: 36, z: 26 }, { x: 36, z: 33 }, { x: 34, z: 33 }, { x: 34, z: 36 } ],
  ],
  nodes: [
    { x: -30, z: -33, name: '原片仓储' }, { x: -43.5, z: -14, name: '切割线' },
    { x: -39.3, z: 4, name: '磨边线' }, { x: 0, z: 7.6, name: '钢化线' },
    { x: -14, z: 26, name: '中空线' }, { x: 36, z: 26, name: '夹胶线' },
    { x: 34, z: 36, name: '成品仓储' },
  ],
};

const n = normalizeSmartLine(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.y === 0.06 && n.lineRadius === 0.07 && n.nodeRadius === 0.55, '数值字段透传');
ok(n.color === 0x36c5f0 && n.arrowColor === 0xffb347, '颜色字段透传');
ok(n.legs.length === 7, `连线腿 7 条(实际 ${n.legs.length})`);
ok(n.nodes.length === 7, `站节点 7 个(实际 ${n.nodes.length})`);

// 段数 = Σ(len-1):3+3+2+2+2+3+3 = 18
const segs = n.legs.reduce((s, l) => s + (l.length - 1), 0);
ok(segs === 18, `连线段 18(实际 ${segs})`);

// 防御:空配置
const e = normalizeSmartLine(null);
ok(e.enabled === true && e.legs.length === 0 && e.nodes.length === 0, '空配置回退默认(enabled/legs/nodes 零)');
ok(e.color === 0x36c5f0 && e.lineRadius === 0.07, '空配置颜色/半径回退默认');

// 防御:非法腿(<2 点)与非法节点过滤
const bad = normalizeSmartLine({ legs: [ [ { x: 1, z: 1 } ], [ { x: 2, z: 2 }, { x: 3, z: 3 } ] ], nodes: [ { x: 1 }, { x: 2, z: 2, name: 'A' }, null ] });
ok(bad.legs.length === 1, `非法腿(<2 点)过滤(剩余 ${bad.legs.length})`);
ok(bad.nodes.length === 1, `非法节点过滤(剩余 ${bad.nodes.length})`);

// 防御:非法颜色回退
const badc = normalizeSmartLine({ color: -1, arrowColor: 'x', lineRadius: 0, labelY: -5 });
ok(badc.color === 0x36c5f0 && badc.arrowColor === 0xffb347, '非法颜色回退默认');
ok(badc.lineRadius === 0.07 && badc.labelY === 1.3, '非法半径/标签高度回退默认');

console.log(`---`);
console.log(`test-smart-line: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
