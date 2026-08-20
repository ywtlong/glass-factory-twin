// T-178 天然气(燃气)管道可视化层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizeGasPipe 配置归一化 + createGasPipe 几何构建(与 GASPIPE 配置契约一致)
import { normalizeGasPipe, createGasPipe } from '../src/fx/gas-pipe.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizeGasPipe ——
const cfg = {
  enabled: true, y: 2.2, color: 0xf2c200, valveColor: 0xc23a2f, labelColor: 0xffe27a,
  ringRadius: 0.06, dropRadius: 0.05, hangerEvery: 14,
  source: { x: -49, z: -4 },
  ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 },
  consumers: [ { x: 0, z: 7.6 } ], // 钢化炉
};
const n = normalizeGasPipe(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.y === 2.2 && n.ringRadius === 0.06 && n.dropRadius === 0.05, '数值字段透传');
ok(n.color === 0xf2c200 && n.valveColor === 0xc23a2f, '颜色字段透传(燃气黄/阀红)');
ok(n.ring.xMin === -55 && n.ring.zMax === 30, '环形矩形字段透传');
ok(n.source.x === -49 && n.source.z === -4, '源点(燃气调压计量间)字段透传');
ok(n.consumers.length === 1, `用气点 1 个(钢化炉,实际 ${n.consumers.length})`);

// 防御:空配置
const e = normalizeGasPipe(null);
ok(e.enabled === true && e.consumers.length === 0 && e.ring.xMin === -55, '空配置回退默认(enabled/ring)');
ok(e.y === 2.2 && e.color === 0xf2c200 && e.ringRadius === 0.06, '空配置数值/颜色回退默认');

// 防御:非法 y 与非法颜色回退
const bad = normalizeGasPipe({ y: -1, color: -1, valveColor: 'x', ringRadius: 0 });
ok(bad.y === 2.2 && bad.color === 0xf2c200 && bad.valveColor === 0xc23a2f, '非法 y/颜色回退默认');
ok(bad.ringRadius === 0.06, '非法 ringRadius 回退默认');

// 防御:非法用气点过滤
const badd = normalizeGasPipe({ consumers: [ { x: 1 }, { x: 2, z: 2 }, null ] });
ok(badd.consumers.length === 1, `非法用气点过滤(剩余 ${badd.consumers.length})`);

// —— createGasPipe(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createGasPipe(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createGasPipe 把管道层加入场景(1 次)');
ok(inst.root && inst.root.name === '天然气管道层', '根组名=天然气管道层');
ok(st.ringSegments === 4, `环形主管 4 段(实际 ${st.ringSegments})`);
ok(st.consumers === 1, `用气点落点 1(实际 ${st.consumers})`);
// 每落点:阀体 1 + 手轮 1 + 末端接头 1 = 3 个阀类构件 → valves=3
ok(st.valves === 3, `截止阀相关构件 3(实际 ${st.valves})`);
ok(st.hangers > 10, `吊架若干(实际 ${st.hangers})`);
ok(st.segments >= 8, `管段数 ≥ 8(环形4+源点2+落点2,实际 ${st.segments})`);
ok(st.stationParts >= 8, `燃气调压计量间构件若干(实际 ${st.stationParts})`);
// 所有构件标记 diagram(拾取辨识读作"天然气管道(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '天然气管道(示意)') titleOk++; }
});
ok(diagramCount > 50, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');

console.log(`---`);
console.log(`test-gas-pipe: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
