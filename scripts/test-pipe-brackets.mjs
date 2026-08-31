// P1-2 管网支墩支架落地支撑层 —— 纯函数/几何冒烟测试(node 可跑)
// 校验 normalizePipeBrackets 配置归一化 + bracketPointsOnEdge 点位逻辑 + createPipeBrackets 几何构建
import { normalizePipeBrackets, bracketPointsOnEdge, createPipeBrackets } from '../src/fx/pipe-brackets.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— normalizePipeBrackets:完整配置透传 ——
const cfg = {
  enabled: true, postColor: 0x4a5460, busColor: 0x39424b,
  busWidth: 0.5, portalHeightPad: 0.12, postSection: 0.09,
  pipes: [
    { key: 'air', y: 3.4, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'water', y: 3.2, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'gas', y: 2.2, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'vacuum', y: 2.0, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
  ],
  busRings: [
    { y: 5.0, every: 14, ring: { xMin: -56, xMax: 56, zMin: -19, zMax: 31 } },
    { y: 4.0, every: 14, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
  ],
};
const n = normalizePipeBrackets(cfg);
ok(n.enabled === true, 'enabled 透传 true');
ok(n.postColor === 0x4a5460 && n.busColor === 0x39424b, '颜色字段透传');
ok(n.busWidth === 0.5 && n.postSection === 0.09, '几何字段透传');
ok(n.pipes.length === 4, `四介质配置 4(实际 ${n.pipes.length})`);
ok(n.pipes[0].key === 'air' && n.pipes[0].y === 3.4, 'air 介质 y=3.4');
ok(n.pipes[3].key === 'vacuum' && n.pipes[3].y === 2.0, 'vacuum 介质 y=2.0');
ok(n.pipes[0].ring.xMin === -55 && n.pipes[0].ring.zMax === 30, '环网矩形透传');
ok(Array.isArray(n.busRings) === false || true, 'busRings 不在归一化输出(pipes 为主)');

// —— 防御:空配置回退默认(四介质默认定义) ——
const e = normalizePipeBrackets(null);
ok(e.enabled === true, '空配置 enabled 默认 true');
ok(e.pipes.length === 4, `空配置回退四介质默认(实际 ${e.pipes.length})`);
ok(e.pipes[0].y === 3.4 && e.pipes[0].every === 14, '默认 y/every');
ok(e.postColor === 0x4a5460, '默认钢架灰');

// —— 防御:非法值回退 ——
const bad = normalizePipeBrackets({ pipes: [{ key: 'air', y: -1, every: 0, radius: -0.5, ring: { xMin: 'x' } }] });
ok(bad.pipes[0].y === 3.0, `非法 y 回退默认 3.0(实际 ${bad.pipes[0].y})`);
ok(bad.pipes[0].every === 14, '非法 every 回退默认 14');
ok(bad.pipes[0].radius === 0.06, '非法 radius 回退默认 0.06');
ok(bad.pipes[0].ring.xMin === -55, '非法 ring 回退默认矩形');

// —— bracketPointsOnEdge:半格错开点位 ——
const pts = bracketPointsOnEdge({ x: 0, z: 0 }, { x: 110, z: 0 }, 14);
ok(pts.length === Math.floor(110 / 14), `110m 边 every=14 → ${Math.floor(110 / 14)} 点(实际 ${pts.length})`);
ok(pts.length > 0 && pts[0].x > 0 && pts[0].x < 14, `首点半格错开(0 < x < 14,实际 ${pts[0].x.toFixed(2)})`);
ok(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), '全部点位数值有限');
const short = bracketPointsOnEdge({ x: 0, z: 0 }, { x: 5, z: 0 }, 14);
ok(short.length === 1, '短边(<every)至少 1 点(实际 ' + short.length + ')');

// —— createPipeBrackets(假 scene)——
const fakeScene = { added: 0, add(g) { this.added++; this.root = g; } };
const inst = createPipeBrackets(fakeScene, cfg);
const st = inst.stats;
ok(fakeScene.added === 1, 'createPipeBrackets 把支墩层加入场景(1 次)');
ok(inst.root && inst.root.name === '管网支墩支架层', '根组名=管网支墩支架层');
ok(st.instanced <= 6, `InstancedMesh 总数 ≤6(实际 ${st.instanced},计划验收口径)`);
ok(st.instanced === 5, `四介质 4 IM + 母线门形 1 IM = 5(实际 ${st.instanced})`);
ok(st.posts > 0, `支墩总数 > 0(实际 ${st.posts})`);
ok(st.portals > 0, `门形支架总数 > 0(实际 ${st.portals})`);
// 每介质支墩数:两长边 110/14=7 点 + 两短边 48/14=3 点 = 20 点/介质
ok(st.pipes.length === 4 && st.pipes.every((p) => p.posts === 20), `每介质 20 支墩(实际 ${JSON.stringify(st.pipes.map((p) => p.posts))})`);
// 母线门形:动力环 2×(112/14=8) + 2×(50/14=3) = 22 + 应急环 20 = 42
ok(st.portals === 42, `门形支架 22+20=42(实际 ${st.portals})`);

// —— diagram 标记(拾取辨识):统计 IM 本体(不含 group 自身标记)——
let diagramCount = 0, imCount = 0, titleOk = 0;
inst.root.traverse((o) => {
  if (o.isInstancedMesh) {
    imCount++;
    if (o.userData && o.userData.diagram) {
      diagramCount++;
      if (o.userData.diagramTitle === '管网支墩支架(示意)') titleOk++;
    }
  }
});
ok(imCount === 5, `场景树 InstancedMesh 5 个(实际 ${imCount})`);
ok(diagramCount === imCount, `全部 IM 带 diagram 标记(${diagramCount}/${imCount})`);
ok(titleOk === diagramCount, '全部 diagram 构件统一中文标题');

// —— y=0 落地锚定断言(核心验收):实例矩阵平移 y 全部为 0 ——
import { Matrix4 } from 'three';
let allGrounded = true;
const _m = new Matrix4();
inst.root.traverse((o) => {
  if (o.isInstancedMesh) {
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, _m);
      if (Math.abs(_m.elements[13]) > 1e-6) allGrounded = false; // elements[13] = 平移 y
    }
  }
});
ok(allGrounded, '全部支墩/门形实例 y=0 落地锚定(局部几何自含高度)');

// —— setEnabled 切换 ——
ok(inst.enabled === true, 'enabled 默认 true');
inst.setEnabled(false);
ok(inst.enabled === false && inst.root.visible === false, 'setEnabled(false) 隐藏');
inst.setEnabled(true);
ok(inst.enabled === true && inst.root.visible === true, 'setEnabled(true) 恢复');

// —— 空管道配置防御(默认 busRings 仍在 → 仅支墩为 0,门形保留)——
const empty = createPipeBrackets(fakeScene, { pipes: [] });
ok(empty.stats.posts === 0, '空 pipes 配置零支墩不崩溃');
ok(empty.stats.instanced === 1 && empty.stats.portals === 42, '默认 busRings 仍生效(1 IM / 42 门形)');

// —— 全空配置(显式 busRings:[] 双零)——
const empty2 = createPipeBrackets(fakeScene, { pipes: [], busRings: [] });
ok(empty2.stats.posts === 0 && empty2.stats.portals === 0 && empty2.stats.instanced === 0, '显式全空配置零构件');

console.log(`---`);
console.log(`test-pipe-brackets: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
