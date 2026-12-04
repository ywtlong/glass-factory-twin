// 第二轮性能优化验收闸门(2026-11-09,probe- 前缀不进 test glob)
// 用法: node scripts/probe-perf-gate-r2.mjs
// 输入: docs/screenshots/perf-anatomy-before2b.json(优化前,同一版探针)
//       docs/screenshots/perf-anatomy-after6.json(优化后)
//       docs/screenshots/ux-perf-after-local.json(可读性,确认未被本轮改动带偏)
// 判据阈值留余量,不因 headless swiftshader 抖动误判。
import { readFileSync, existsSync } from 'node:fs';

const P = 'docs/screenshots/';
const need = ['perf-anatomy-before2b.json', 'perf-anatomy-after6.json'];
for (const f of need) if (!existsSync(P + f)) { console.error('缺少证据:' + P + f); process.exit(1); }
const before = JSON.parse(readFileSync(P + need[0], 'utf8'));
const after = JSON.parse(readFileSync(P + need[1], 'utf8'));

let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) { pass++; console.log(`  ✓ ${n}${d ? ' · ' + d : ''}`); } else { fail++; console.error(`  ✗ ${n}${d ? ' · ' + d : ''}`); } };

const db = before.render?.drawCalls, da = after.render?.drawCalls;
const mb = before.scene?.meshes, ma = after.scene?.meshes;
const gb = before.scene?.uniqueGeo, ga = after.scene?.uniqueGeo;

console.log('① 绘制调用与场景规模');
ok(db > 8000 && da < db, 'drawCalls 下降', `${db} → ${da}(−${((1 - da / db) * 100).toFixed(1)}%)`);
ok(da <= db * 0.9, 'drawCalls 降幅 ≥10%', `−${((1 - da / db) * 100).toFixed(1)}%`);
ok(ma < mb, 'mesh 数只减不增(符合改动纪律)', `${mb} → ${ma}(−${mb - ma})`);
ok(ga <= gb, '唯一几何数不增', `${gb} → ${ga}`);
ok((after.scene?.lights ?? 0) === (before.scene?.lights ?? 0), '灯光数未变(不靠删灯换性能)',
  `${before.scene?.lights} → ${after.scene?.lights}`);

console.log('② 未以牺牲画质换性能');
ok(after.render?.canvas === before.render?.canvas, '画布分辨率未降(不是靠降分辨率作弊)',
  `${before.render?.canvas} → ${after.render?.canvas}`);
ok((after.quality?.current ?? '') === (before.quality?.current ?? ''), '质量档位未变',
  `${before.quality?.current} → ${after.quality?.current}`);
ok(after.refraction?.desired === before.refraction?.desired, '玻璃折射开关状态未变',
  `${before.refraction?.desired} → ${after.refraction?.desired}`);

console.log('③ 实例化/合并两条路径都在工作');
const inst2 = after.autoInst?.pass2 || {};
const eq2 = after.autoInst?.pass2eq || {};
ok((inst2.instanced ?? 0) + (eq2.instanced ?? 0) > 0, '几何相同的件仍走实例化',
  `厂级 ${inst2.instanced}/${inst2.removed} · 设备 ${eq2.instanced}/${eq2.removed}`);
ok((after.matShare?.reduced ?? 0) > 0, '材质共享仍生效', `reduced=${after.matShare?.reduced}`);

console.log('④ 无回归');
ok(after.frameErrors === 0, '0 帧异常', `frameErrors=${after.frameErrors}`);
ok((after.pageErrors || []).length === 0, '0 PAGEERROR');
const ltm = after.longTaskMaxMs, ltmb = before.longTaskMaxMs;
ok(ltm <= ltmb * 1.15, '最长长任务未恶化(≤+15% 抖动容差)', `${ltmb} → ${ltm} ms`);
// 堆占用只记录不判定:实测同一产物连续两次采样相差 ±7MB(79.7 / 85.1 / 91.9 / 93.1),
// 属 V8 GC 时机差异,单次采样没有判别力。合并会额外持有合并后的顶点缓冲(原几何按
// 引用计数安全释放),净占用以「唯一几何数」这一确定性指标衡量(见 ①)。
console.log(`  · [记录] 堆占用 ${before.heapMB} → ${after.heapMB} MB(GC 时序噪声 ±7MB,不作判据)`);
ok(ga <= gb, '唯一几何数不增 = 净几何占用未增加(替代堆占用判据)',
  `${gb} → ${ga}(−${gb - ga})`);

console.log('⑤ 组级热点:目标组确实被收敛');
const g = (d, name) => (d.groups || []).find((x) => x.name.includes(name));
for (const name of ['通风与排烟', '厂房消防设施']) {
  const b0 = g(before, name), a0 = g(after, name);
  ok(!a0 || (b0 && a0.meshes < b0.meshes), `${name} mesh 数下降或被完全收敛`,
    b0 ? `${b0.meshes} → ${a0 ? a0.meshes : 0}(已移出热点榜)` : '未在榜内');
}
// 有刚体动画的系统必须仍然留在榜内(证明我们没有把它们合掉)
for (const name of ['CCTV']) {
  const a0 = g(after, name);
  ok(!!a0, `${name} 仍在场景中保持独立 mesh(有云台动画,未被合并)`,
    a0 ? `${a0.meshes} mesh` : '缺失');
}

console.log(`\n验收结果: ${pass} 通过 / ${fail} 失败`);
console.log('注:headless swiftshader 的绝对耗时为同环境相对值;硬指标为 drawCalls / mesh 数 / 画布尺寸 / 档位 / 帧异常。');
if (fail > 0) process.exit(1);
