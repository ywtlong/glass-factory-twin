// T-180 消防系统可视化层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizeFirePipe 配置归一化 + createFirePipe 几何构建(与 FIREPIPE 配置契约一致)
import { normalizeFirePipe, createFirePipe } from '../src/fx/fire-pipe.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizeFirePipe ——
const cfg = {
  enabled: true, mainY: 2.5, sprinklerY: 15.0, sprinklerBranchY: 14.6,
  mainColor: 0xc0392b, sprinklerColor: 0xb83227, valveColor: 0xd98a1f, labelColor: 0xff8a80,
  ringRadius: 0.06, dropRadius: 0.05, hangerEvery: 14,
  source: { x: -64, z: -40 },
  ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 },
  outdoor: [ { x: -64, z: -30 }, { x: 64, z: -30 }, { x: -64, z: 35 }, { x: 64, z: 35 }, { x: 0, z: -46 }, { x: 0, z: 46 } ],
  sprinkler: { xMin: -52, xMax: 52, xStep: 6, zBranches: [-12, -4, 4, 12, 20], headDrop: 0.45 },
  labels: true,
};
const n = normalizeFirePipe(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.mainY === 2.5 && n.sprinklerY === 15.0 && n.sprinklerBranchY === 14.6, '高度字段透传');
ok(n.mainColor === 0xc0392b && n.sprinklerColor === 0xb83227, '颜色字段透传(消防红/喷淋深红)');
ok(n.ring.xMin === -55 && n.ring.zMax === 30, '环形矩形字段透传');
ok(n.source.x === -64 && n.source.z === -40, '源点(消防水池·泵房)字段透传');
ok(n.outdoor.length === 6, `室外消火栓 6 个(实际 ${n.outdoor.length})`);
ok(n.sprinkler.zBranches.length === 5 && n.sprinkler.xStep === 6, '喷淋支管/喷头间距字段透传');

// 防御:空配置
const e = normalizeFirePipe(null);
ok(e.enabled === true && e.outdoor.length === 0 && e.ring.xMin === -55, '空配置回退默认(enabled/ring)');
ok(e.mainY === 2.5 && e.sprinklerY === 15.0 && e.mainColor === 0xc0392b, '空配置数值/颜色回退默认');

// 防御:非法 mainY 与非法颜色回退
const bad = normalizeFirePipe({ mainY: -1, mainColor: -1, sprinklerColor: 'x', ringRadius: 0 });
ok(bad.mainY === 2.5 && bad.mainColor === 0xc0392b, '非法 mainY(<2.0)/颜色回退默认');
ok(bad.ringRadius === 0.06, '非法 ringRadius 回退默认');

// 防御:非法室外栓过滤
const badd = normalizeFirePipe({ outdoor: [ { x: 1 }, { x: 2, z: 2 }, null ] });
ok(badd.outdoor.length === 1, `非法室外栓过滤(剩余 ${badd.outdoor.length})`);

// —— createFirePipe(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createFirePipe(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createFirePipe 把消防系统层加入场景(1 次)');
ok(inst.root && inst.root.name === '消防系统层', '根组名=消防系统层');
// mainSegments = 环形主管 4 + 源点立管/水平 2 + 室内消火栓接入口 10×2(水平+下行) = 26
ok(st.mainSegments === 26, `消防给水红管段 26(4 环+源点 2+室内栓 10×2,实际 ${st.mainSegments})`);
// 室内消火栓接入口:FIREFIGHT.points 中 hasHydrant 的点(应 = 10,T-122 配置)
ok(st.hydrantDrops === 10, `室内消火栓接入口 10(实际 ${st.hydrantDrops})`);
ok(st.sprinklerMains === 4, `喷淋干管 4 段(实际 ${st.sprinklerMains})`);
// 支管:5 条贯通 + 5 条与干管连接立管 = 10
ok(st.sprinklerBranches === 10, `喷淋支管 10(实际 ${st.sprinklerBranches})`);
// 喷头:(52-(-52))/6 ≈ 18 列 × 5 支管 = 90
ok(st.sprinklerHeads === 90, `闭式喷头 90(实际 ${st.sprinklerHeads})`);
ok(st.outdoorHydrants === 6, `室外消火栓 6(实际 ${st.outdoorHydrants})`);
ok(st.stationParts >= 7, `消防水池·泵房构件若干(实际 ${st.stationParts})`);
ok(st.valves >= 11, `阀门若干(源点1+室内栓10,实际 ${st.valves})`);
ok(st.hangers > 10, `吊架若干(实际 ${st.hangers})`);
// 标识牌依赖 DOM(CanvasTexture),node 环境 document 未定义 → labelCount=0;浏览器探针验证
if (typeof document !== 'undefined') ok(st.labels === 15, `标识牌 15(4 角×2+源点 1+室外 6,实际 ${st.labels})`);
else console.log(`  · 标识牌(node 无 DOM 跳过计数,实际 ${st.labels},浏览器探针验证)`);

// 所有构件标记 diagram(拾取辨识读作"消防系统(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0, imCount = 0;
inst.root.traverse((o) => {
  if (o.isInstancedMesh) imCount++;
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '消防系统(示意)') titleOk++; }
});
ok(diagramCount > 50, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');
ok(imCount === 2, `喷淋喷头 InstancedMesh 2 个(本体+溅水盘,实际 ${imCount})`);

console.log(`---`);
console.log(`test-fire-pipe: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
