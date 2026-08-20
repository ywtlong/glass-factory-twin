// T-175 压缩空气管网(车间集中供气)可视化层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizeAirPipe 配置归一化 + createAirPipe 几何构建(与 AIRPIPE 配置契约一致)
import { normalizeAirPipe, createAirPipe } from '../src/fx/air-pipe.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizeAirPipe ——
const cfg = {
  enabled: true, y: 3.4, color: 0x2f8fd0, valveColor: 0xc23a2f, labelColor: 0x9fd8ff,
  ringRadius: 0.06, dropRadius: 0.05, hangerEvery: 14,
  source: { x: -49, z: 10 },
  ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 },
  drops: [
    { x: -43.5, z: -14 }, { x: -36, z: -14 }, { x: -28.5, z: -14 }, { x: -22, z: -14 },
    { x: -36, z: 4 }, { x: -27.5, z: 4 }, { x: 0, z: 7.6 }, { x: 0, z: 20.5 },
    { x: -47, z: 26 }, { x: -42.2, z: 26 }, { x: -32.5, z: 26 }, { x: -28.8, z: 26 },
    { x: -22.1, z: 26 }, { x: 11.5, z: 24.6 }, { x: 18, z: 26 }, { x: 52, z: 26 },
  ],
};
const n = normalizeAirPipe(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.y === 3.4 && n.ringRadius === 0.06 && n.dropRadius === 0.05, '数值字段透传');
ok(n.color === 0x2f8fd0 && n.valveColor === 0xc23a2f, '颜色字段透传');
ok(n.ring.xMin === -55 && n.ring.zMax === 30, '环形矩形字段透传');
ok(n.source.x === -49 && n.source.z === 10, '源点字段透传');
ok(n.drops.length === 16, `用气点 16 个(实际 ${n.drops.length})`);

// 防御:空配置
const e = normalizeAirPipe(null);
ok(e.enabled === true && e.drops.length === 0 && e.ring.xMin === -55, '空配置回退默认(enabled/ring)');
ok(e.y === 3.4 && e.color === 0x2f8fd0 && e.ringRadius === 0.06, '空配置数值/颜色回退默认');

// 防御:非法 y(<2.5)与非法颜色回退
const bad = normalizeAirPipe({ y: 1.0, color: -1, valveColor: 'x', ringRadius: 0 });
ok(bad.y === 3.4 && bad.color === 0x2f8fd0 && bad.valveColor === 0xc23a2f, '非法 y/颜色回退默认');
ok(bad.ringRadius === 0.06, '非法 ringRadius 回退默认');

// 防御:非法用气点过滤
const badd = normalizeAirPipe({ drops: [ { x: 1 }, { x: 2, z: 2 }, null ] });
ok(badd.drops.length === 1, `非法用气点过滤(剩余 ${badd.drops.length})`);

// —— createAirPipe(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createAirPipe(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createAirPipe 把管网层加入场景(1 次)');
ok(inst.root && inst.root.name === '压缩空气管网层', '根组名=压缩空气管网层');
ok(st.ringSegments === 4, `环形主管 4 段(实际 ${st.ringSegments})`);
ok(st.drops === 16, `用气点落点 16(实际 ${st.drops})`);
// 每落点:阀体 1 + 手轮 1 + 末端接头 1 = 3 个阀类构件 → valves=48
ok(st.valves === 16 * 3, `截止阀相关构件 48(实际 ${st.valves})`);
ok(st.hangers > 10, `吊架若干(实际 ${st.hangers})`);
ok(st.segments >= 4 + 2 + 16 * 2 + 1, `管段数 ≥ 55(实际 ${st.segments})`);
// 所有构件标记 diagram(拾取辨识读作"压缩空气管网(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '压缩空气管网(示意)') titleOk++; }
});
ok(diagramCount > 50, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');

console.log(`---`);
console.log(`test-air-pipe: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
