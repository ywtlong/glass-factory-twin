// 可读性与性能改进验收闸门(2026-11-09,probe- 前缀不进 test glob)
// 用法: node scripts/probe-ux-perf-gate.mjs
// 输入: docs/screenshots/ux-perf-before-local.json / ux-perf-after-local.json
//       docs/screenshots/refraction-audit.json / perf-diag.json
// 判据全部基于「同一台机器 / 同一无头环境 / 同一版探针」的改前改后实测,
// 任一不满足即退出码 1;阈值留有余量,不因 headless swiftshader 抖动误判。
import { readFileSync, existsSync } from 'node:fs';

const P = 'docs/screenshots/';
const need = ['ux-perf-before-local.json', 'ux-perf-after-local.json', 'refraction-audit.json'];
for (const f of need) {
  if (!existsSync(P + f)) { console.error(`缺少证据文件:${P + f}`); process.exit(1); }
}
const before = JSON.parse(readFileSync(P + need[0], 'utf8'));
const after = JSON.parse(readFileSync(P + need[1], 'utf8'));
const audit = JSON.parse(readFileSync(P + need[2], 'utf8'));

let pass = 0, fail = 0;
function ok(cond, name, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail++; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}
const sum = (d, k) => (d.left?.[k] ?? 0) + (d.right?.[k] ?? 0);
const clipped = (d) => ['left', 'right'].flatMap((s) => (d[s].panels || [])
  .filter((p) => p.scrollH - p.clientH > 20).map((p) => `${p.id}:${p.scrollH - p.clientH}`));
const minFont = (d) => Math.min(...['left', 'right'].flatMap((s) => Object.keys(d[s].fontHist || {}).map(Number)));

console.log('① 可读性:小字 / 低对比度 / 最小字号');
ok(sum(before, 'tinyCount') >= 100, '改前确有大量 <12px 文本', `${sum(before, 'tinyCount')} 个`);
ok(sum(after, 'tinyCount') === 0, '改后 <12px 文本归零', `${sum(after, 'tinyCount')} 个`);
ok(sum(before, 'lowContrastCount') >= 30, '改前确有低对比度文本', `${sum(before, 'lowContrastCount')} 个`);
ok(sum(after, 'lowContrastCount') === 0, '改后 <4.5:1 文本归零', `${sum(after, 'lowContrastCount')} 个`);
ok(minFont(after) >= 13, '改后最小字号 ≥13px', `${minFont(after)}px(改前 ${minFont(before)}px)`);

console.log('② 数据完整性:面板不再被压缩裁切');
ok(clipped(before).length >= 1, '改前确有面板裁切', clipped(before).join(', '));
ok(clipped(after).length === 0, '改后所有面板内容完整(scrollH≈clientH)', clipped(after).join(', ') || '无裁切');

console.log('③ 性能:drawCalls / 三角形 / 加载 / 长任务 / 帧间隔');
const db = before.perf?.renderer?.drawCalls ?? 0;
const da = after.perf?.renderer?.drawCalls ?? 0;
ok(db > 15000 && da <= db * 0.6, 'drawCalls 降幅 ≥40%', `${db} → ${da} (−${((1 - da / db) * 100).toFixed(1)}%)`);
const tb = before.perf?.renderer?.triangles ?? 0;
const ta = after.perf?.renderer?.triangles ?? 0;
ok(ta <= tb * 0.6, '三角形数降幅 ≥40%', `${tb} → ${ta}`);
ok(after.timing.load <= before.timing.load * 0.9, 'load 事件缩短 ≥10%',
  `${before.timing.load} → ${after.timing.load} ms (−${((1 - after.timing.load / before.timing.load) * 100).toFixed(1)}%)`);
ok(after.longTaskMaxMs < before.longTaskMaxMs, '最长长任务缩短',
  `${before.longTaskMaxMs} → ${after.longTaskMaxMs} ms`);
ok(after.raf.avgGapMs < before.raf.avgGapMs * 0.8, 'rAF 平均帧间隔缩短 ≥20%(同环境相对值)',
  `${before.raf.avgGapMs} → ${after.raf.avgGapMs} ms`);

console.log('④ 根因闭环:透射材质零残留 / 档位旋钮真实生效');
ok(audit.transmissiveMaterials === 0, '运行时残余 transmission>0 材质为 0', `${audit.transmissiveMaterials} 个`);
ok(audit.toggle?.desired === false && audit.toggle?.active === 0, '折射开关目标态与实际态一致(关)',
  JSON.stringify(audit.toggle));
ok(audit.quality?.glassRefraction === false, '质量档位快照含玻璃折射关(非自描述漂移)');
ok(after.glassRefraction?.desired === false && after.glassRefraction?.active === 0,
  '改后真机探针回读折射关闭', JSON.stringify(after.glassRefraction));
ok((audit.drawCalls ?? 0) <= db * 0.6, '独立审计脚本测得的 drawCalls 同向下降', `${audit.drawCalls}`);

console.log('⑤ 无回归:帧异常 / 控制台 / 场景规模 / 截图');
ok(after.frameErrors === 0 && (after.pageErrors || []).length === 0 && (after.consoleErrors || []).length === 0,
  '改后 0 帧异常 / 0 PAGEERROR / 0 console error');
ok(Math.abs((after.sceneStats?.meshes ?? 0) - (before.sceneStats?.meshes ?? 0)) <= 10,
  '场景网格数无未解释变化(M3 基线)', `${before.sceneStats?.meshes} → ${after.sceneStats?.meshes}`);
ok(Object.values(after.shots || {}).every((v) => String(v).startsWith('ok')),
  '改后整页 + 左右栏 3 张截图全部成功', JSON.stringify(after.shots));

console.log(`\n验收结果: ${pass} 通过 / ${fail} 失败`);
console.log('注:headless swiftshader 的 FPS/耗时为同环境相对值,不代表真机绝对帧率;');
console.log('    硬指标为 drawCalls / 三角形数 / 字号 / 对比度 / 裁切 / 帧异常。');
if (fail > 0) process.exit(1);
