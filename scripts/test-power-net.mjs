// T-176 车间动力配电系统(能源介质可视化层) —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizePowerNet 配置归一化 + createPowerNet 几何构建(与 POWERNET 配置契约一致)
import { normalizePowerNet, createPowerNet } from '../src/fx/power-net.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizePowerNet ——
const cfg = {
  enabled: true, y: 5.0,
  busColor: 0x3f5a4a, cabinetColor: 0xb9c2cb, baseColor: 0x39424b,
  roomColor: 0x8fa6b8, indicatorColor: 0x39c6e0, labelColor: 0x9fe6c8,
  busW: 0.5, busH: 0.28, hangerEvery: 14,
  room: { x: -56.5, z: -15, w: 7, d: 6, h: 4.2 },
  ring: { xMin: -56, xMax: 56, zMin: -19, zMax: 31 },
  drops: [
    { x: -44, z: -12 }, { x: -33, z: 6 }, { x: 2, z: 9.5 }, { x: 2, z: 22.5 },
    { x: -30, z: 24 }, { x: 16, z: 24 }, { x: -51, z: 8 }, { x: 52, z: 28 }, { x: 40, z: 28 },
  ],
};
const n = normalizePowerNet(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.y === 5.0 && n.busW === 0.5 && n.busH === 0.28, '数值字段透传');
ok(n.busColor === 0x3f5a4a && n.cabinetColor === 0xb9c2cb, '颜色字段透传');
ok(n.ring.xMin === -56 && n.ring.zMax === 31, '母线槽矩形字段透传');
ok(n.room.x === -56.5 && n.room.w === 7 && n.room.h === 4.2, '配电室字段透传');
ok(n.drops.length === 9, `设备动力配电柜落点 9 个(实际 ${n.drops.length})`);

// 防御:空配置
const e = normalizePowerNet(null);
ok(e.enabled === true && e.drops.length === 0 && e.ring.xMin === -56, '空配置回退默认(enabled/ring)');
ok(e.y === 5.0 && e.busColor === 0x3f5a4a && e.busW === 0.5, '空配置数值/颜色回退默认');

// 防御:非法 y(<4)与非法颜色回退
const bad = normalizePowerNet({ y: 1.0, busColor: -1, cabinetColor: 'x', busW: 0 });
ok(bad.y === 5.0 && bad.busColor === 0x3f5a4a && bad.cabinetColor === 0xb9c2cb, '非法 y/颜色回退默认');
ok(bad.busW === 0.5, '非法 busW 回退默认');

// 防御:非法落点过滤
const badd = normalizePowerNet({ drops: [ { x: 1 }, { x: 2, z: 2 }, null ] });
ok(badd.drops.length === 1, `非法落点过滤(剩余 ${badd.drops.length})`);

// —— createPowerNet(假 scene,不触 DOM)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createPowerNet(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createPowerNet 把系统层加入场景(1 次)');
ok(inst.root && inst.root.name === '动力配电系统层', '根组名=动力配电系统层');
ok(st.ringSegments === 4, `母线槽主干 4 段(实际 ${st.ringSegments})`);
ok(st.branchSegments === 11, `支母线(配电室接入×2 + 落点×9)11(实际 ${st.branchSegments})`);
ok(st.cabinets > 40, `动力配电柜构件若干(实际 ${st.cabinets})`);
ok(st.feeders === 9, `落点立管 9(实际 ${st.feeders})`);
ok(st.roomMeshes > 10, `配电室构件若干(实际 ${st.roomMeshes})`);
ok(st.labels === 9, `动力配电标识牌 9(实际 ${st.labels})`);
// 所有构件标记 diagram(拾取辨识读作"动力配电系统(示意)"而非漂浮)
let diagramCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.userData && o.userData.diagram) { diagramCount++; if (o.userData.diagramTitle === '动力配电系统(示意)') titleOk++; }
});
ok(diagramCount > 50, `diagram 标记构件 (实际 ${diagramCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件带统一中文标题(拾取辨识一致)');

console.log(`---`);
console.log(`test-power-net: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
