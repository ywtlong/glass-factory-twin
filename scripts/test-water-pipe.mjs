// T-177 给排水管网(车间集中供排水)可视化层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizeWaterPipe 配置归一化 + createWaterPipe 几何构建(与 WATERPIPE 配置契约一致)
import { normalizeWaterPipe, createWaterPipe } from '../src/fx/water-pipe.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizeWaterPipe ——
const cfg = {
  enabled: true, supplyY: 3.2, drainY: 2.8, supplyColor: 0x2f9f6f, drainColor: 0x5a6470,
  valveColor: 0xc23a2f, labelColor: 0x9fe6c8, ringRadius: 0.06, dropRadius: 0.05, hangerEvery: 14,
  source: { x: -50, z: -20 },
  ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 },
  consumers: [
    { x: -27.5, z: 4 }, { x: 11.5, z: 24.6 }, { x: -47, z: 26 },
    { x: -36, z: 4 }, { x: -22, z: -14 }, { x: 64, z: 10 },
  ],
};
const n = normalizeWaterPipe(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.supplyY === 3.2 && n.drainY === 2.8, '给水/回水高度透传');
ok(n.ringRadius === 0.06 && n.dropRadius === 0.05, '管径字段透传');
ok(n.supplyColor === 0x2f9f6f && n.drainColor === 0x5a6470, '颜色字段透传');
ok(n.ring.xMin === -55 && n.ring.zMax === 30, '环形矩形字段透传');
ok(n.source.x === -50 && n.source.z === -20, '源点字段透传');
ok(n.consumers.length === 6, `用水设备 6 个(实际 ${n.consumers.length})`);

// 防御:空配置
const e = normalizeWaterPipe(null);
ok(e.enabled === true && e.consumers.length === 0 && e.ring.xMin === -55, '空配置回退默认(enabled/ring)');
ok(e.supplyY === 3.2 && e.drainY === 2.8 && e.supplyColor === 0x2f9f6f, '空配置数值/颜色回退默认');

// 防御:非法高度与非法颜色回退
const bad = normalizeWaterPipe({ supplyY: 1.0, drainY: 1.0, supplyColor: -1, drainColor: 'x' });
ok(bad.supplyY === 3.2 && bad.drainY === 2.8, '非法高度回退默认');
ok(bad.supplyColor === 0x2f9f6f && bad.drainColor === 0x5a6470, '非法颜色回退默认');

// 防御:非法用水点过滤
const badd = normalizeWaterPipe({ consumers: [ { x: 1 }, { x: 2, z: 2 }, null ] });
ok(badd.consumers.length === 1, `非法用水点过滤(剩余 ${badd.consumers.length})`);

// —— createWaterPipe(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createWaterPipe(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createWaterPipe 把管网层加入场景(1 次)');
ok(inst.root && inst.root.name === '给排水管网层', '根组名=给排水管网层');
ok(st.supplySegments === 18, `给水管段 18(4环+1源立管+1源接+6设备×2,实际 ${st.supplySegments})`);
ok(st.drainSegments === 17, `回水管段 17(4环+1源接+6设备×2,实际 ${st.drainSegments})`);
ok(st.consumers === 6, `用水设备落点 6(实际 ${st.consumers})`);
// 每设备:给水水平+下行 2 + 回水上行+水平 2 = 4 管段 → 共 6*4=24;阀门 每设备 2(给水+回水)+源 1 = 13
ok(st.valves === 6 * 2 + 1, `阀门构件 13(实际 ${st.valves})`);
ok(st.hangers > 10, `吊架若干(实际 ${st.hangers})`);
ok(st.supplySegments + st.drainSegments >= 4 + 4 + 2 + 6 * 4, `管段总数 ≥ 32(实际 ${st.supplySegments + st.drainSegments})`);
// 所有构件标记 diagram(拾取辨识读作"给排水管网(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '给排水管网(示意)') titleOk++; }
});
ok(diagramCount > 50, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');

console.log(`---`);
console.log(`test-water-pipe: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
