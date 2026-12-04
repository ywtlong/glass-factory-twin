// MP-22(P3 注释级溯源)冒烟测试:node scripts/test-p3-provenance.mjs
import fs from 'fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const FILES = [
  'building.js', 'factory-doors.js', 'fire-safety.js', 'safety-markings.js',
  'visitor-walkway.js', 'decals.js', 'stockyard.js', 'finished-goods.js',
  'environment.js', 'environment-details.js',
];

console.log('① 10 个 P3 模块均含溯源块与现行标准锚点');
for (const f of FILES) {
  const p = `src/factory/${f}`;
  if (!fs.existsSync(p)) { ok(false, `${f} 存在`); continue; }
  const s = fs.readFileSync(p, 'utf8');
  const hasMark = s.includes('§3.3 P3');
  const hasLedger = s.includes('docs/modeling-provenance.md');
  const hasStd = s.includes('GB 2894-2025') && s.includes('GB 50016-2014');
  if (hasMark && hasLedger && hasStd) { ok(true, `${f}(锚点 + 台账路径 + 现行标准齐备)`); }
  else { ok(false, `${f}(锚点=${hasMark} 台账=${hasLedger} 标准=${hasStd})`); }
}

console.log('② 标准时效性正确(不引用已废止版)');
const all = FILES.map((f) => fs.readFileSync(`src/factory/${f}`, 'utf8')).join('\n');
ok(all.includes('GB 2894-2025'), '引用现行 GB 2894-2025');
ok(all.includes('2026-03-01 实施'), '标注了实施日期(时效性可核)');
ok(all.includes('整合替代') && all.includes('GB 2893-2008'), '说明其整合替代 GB 2893-2008(旧版编号仅作沿革说明)');
// 反向:不得把 GB 2893-2008 当作现行标准独立引用
const badCurrent = /现行为 GB 2893-2008|按现行 GB 2893-2008/.test(all);
ok(!badCurrent, '未把已替代的 GB 2893-2008 当作现行标准');
ok(all.includes('GB 50016-2014(2018 版)'), '引用 GB 50016-2014(2018 版) 防火规范');

console.log('③ 安全色语义与条文要点已写入(抽样)');
ok(all.includes('红=禁止') || all.includes('红色表示'), '含安全色红=禁止/危险语义');
ok(all.includes('黄=注意') || all.includes('黄=警告') || all.includes('黄色表示'), '含安全色黄=注意/警告语义');
ok(all.includes('≥0.90m') || all.includes('0.90m'), '含疏散门最小净宽 0.90m(GB 50016 3.7.5)');
ok(all.includes('≥1.40m') || all.includes('1.40m'), '含疏散走道最小净宽 1.40m');
ok(all.includes('3.7.2'), '含 GB 50016 3.7.2(每个防火分区安全出口≥2 个)');

console.log('④ 结构未动(仅注释级)');
for (const f of FILES) {
  const s = fs.readFileSync(`src/factory/${f}`, 'utf8');
  // 注释块只应出现在 import 之前的一次;文件内不得出现第二个 P3 块
  const n = (s.match(/§3\.3 P3/g) || []).length;
  if (n === 1) ok(true, `${f} 仅一处 P3 块(幂等)`);
  else ok(false, `${f} P3 块出现 ${n} 次(应为 1)`);
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
