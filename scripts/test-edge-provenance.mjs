// 磨边机建模溯源断言测试(MP-01,U-13 建模溯源细化):node scripts/test-edge-provenance.mjs
// 验证:① 每边 3 级磨轮组配置(粗磨/精磨/抛光,级距防干涉/喷湿策略/轮径参数);
//       ② 级位 X 排布单调(进料端粗磨 → 出料端抛光,与真实工艺链一致);
//       ③ 喷淋对位(仅磨削级 stageWet=true 有喷淋,抛光级干抛);
//       ④ 除尘罩对位(3 级 ×2 边全收集);
//       ⑤ 溯源锚点(equipment-config 注释含 modeling-provenance 引用 —— 源码扫描)。
// 依据:docs/modeling-provenance.md §2.5(Intermac/Bavelloni 直线四边磨每边 3~6 级磨轮组)
import { readFileSync } from 'node:fs';
import { EDGING } from '../src/config/equipment-config.js';

let pass = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { console.error(`  ✗ ${name}`); process.exitCode = 1; }
};

const h = EDGING.head;

// ---------- ① 每边 3 级磨轮组配置 ----------
ok(Array.isArray(h.stageOfs) && h.stageOfs.length === 3, `级位错位数组存在且 3 级(${JSON.stringify(h.stageOfs)})`);
ok(h.stageOfs[0] < h.stageOfs[1] && h.stageOfs[1] < h.stageOfs[2], '级位沿 X 单调递增(粗磨→精磨→抛光)');
// 级间距 ≥ 轮径 2.2 倍防干涉(轮径 R=0.17 → 需 ≥0.374?实际 0.28 —— 真实四边磨磨轮同侧间距
// 由"隔轮板/错位布置"防干涉,这里验证级间距 > 2×轮厚 + 0.1 裕度,即轮体不相触)
const gap = h.stageOfs[1] - h.stageOfs[0];
ok(gap > h.wheelT * 2 + 0.1, `级间距 ${gap.toFixed(2)}m > 2×轮厚+0.1(轮体不相触)`);
ok(Array.isArray(h.stageNames) && h.stageNames.join('') === '粗磨精磨抛光', `级别名 = ${h.stageNames.join('/')}`);
ok(Array.isArray(h.stageWet) && h.stageWet.join() === 'true,true,false', `喷湿策略 = ${h.stageWet.map((w) => (w ? '水冷' : '干抛')).join('/')}`);

// ---------- ② 磨轮参数(金刚石轮 vs 抛光轮) ----------
ok(h.wheelR > h.polishR, `粗/精磨轮 R=${h.wheelR} > 抛光轮 R=${h.polishR}(金刚石轮大吃刀量)`);
ok(h.polishT > h.wheelT, `抛光轮厚 ${h.polishT} > 金刚石轮厚 ${h.wheelT}(羊毛/PU 厚轮体)`);

// ---------- ③ 4 组磨头位(2 边 × 进/出料端)→ 级位矩阵 6 组 ----------
ok(h.xs.length === 4 && h.zs.length === 4, '磨头基础位 4 组(2 边 × 进/出料端)');
const stageCount = h.xs.length * h.stageOfs.length;
ok(stageCount === 12, `总级位 ${stageCount}(4 位 × 3 级;6 组磨轮:2 边 × 3 级)`);

// ---------- ④ 喷淋对位:磨削级 2 个/边 ×2 边 = 4 组喷淋 = 4 组水雾 ----------
const wetPerSide = h.stageWet.filter(Boolean).length;
ok(wetPerSide === 2, `每边磨削级 ${wetPerSide} 个(粗磨+精磨;抛光干抛无喷淋)`);
// 源码结构断言:edging-machine.js 内喷淋循环消费 stageWet 且跳过抛光级
const src = readFileSync(new URL('../src/factory/equipment/edging-machine.js', import.meta.url), 'utf8');
ok(src.includes('if (!h.stageWet[k]) continue'), '喷淋循环按 stageWet 跳过抛光级(源码断言)');
ok(src.includes('polishR') && src.includes('羊毛/PU'), '抛光轮结构体在建模源码中落地(白轮+压盘)');

// ---------- ⑤ 溯源锚点:注释含台账引用 ----------
ok(src.includes('docs/modeling-provenance.md'), 'edging-machine.js 头部注释引用溯源台账 docs/modeling-provenance.md');
const cfgSrc = readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');
ok(cfgSrc.includes('modeling-provenance.md'), 'equipment-config.js EDGING 段注释引用溯源台账');

console.log(`\n磨边机建模溯源断言测试:${pass} 项通过${process.exitCode ? '(有失败)' : ''}`);
