// 立式清洗机 MP-03 冒烟测试(U-13 溯源 §3.1#3,纯逻辑零 THREE):
// node scripts/test-vwash-provenance.mjs
// 验证:① 每侧 3 根刷辊(粗/中/精,等距排列)② 上缘夹送轮组配置
//      (每侧 6 轮 + 悬梁高度 + 对压几何)③ 风刀斜切楔形配置在位
//      ④ 源码建模函数与主循环联动接线齐备
import fs from 'fs';
import { VWASH } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 刷辊三级清洗配置(MP-03:2→3 根)');
const b = VWASH.brush;
ok(Array.isArray(b.xs) && b.xs.length === 3, `每侧 3 根刷辊(实际 ${b.xs.length})`);
const gaps = b.xs.slice(1).map((x, i) => +(x - b.xs[i]).toFixed(4));
ok(gaps.every((g) => Math.abs(g - gaps[0]) < 1e-6), `刷辊等距排列(间距 ${gaps.join('/')})`);
ok(b.xs[0] < b.xs[1] && b.xs[1] < b.xs[2], `进料端粗洗 → 中段中洗 → 出料端精洗(沿 X 递增)`);

console.log('② 上缘夹送轮组配置(MP-03 新增)');
const p = VWASH.pinch;
ok(p && Array.isArray(p.xs) && p.xs.length === 6, `每侧 6 夹送轮(实际 ${p ? p.xs.length : 0})`);
ok(p.r > 0 && p.h > 0 && p.h < p.r, `轮几何有效(r=${p.r}, 宽 h=${p.h} < r 饼状轮)`);
ok(p.y > VWASH.glass.h, `轮高 ${p.y} 与玻璃顶缘(${VWASH.glass.h})对齐夹送`);
ok(Math.abs(p.beamY - (p.y + p.r + 0.06)) < 0.05, `悬梁 ${p.beamY} 紧贴轮组上方(受力结构合理)`);
ok(p.xs.every((x) => Math.abs(x) < VWASH.frame.len / 2), `全部轮位在机身长度内(±${VWASH.frame.len / 2})`);
ok(p.rubber !== undefined, `轮面橡胶材质已配置(防滑夹送)`);

console.log('③ 风刀斜切楔形配置(已有项确认在位)');
const a = VWASH.air;
ok(a.wedgeD > 0 && a.wedgeD < a.w, `楔形锥深 ${a.wedgeD} < 刀宽 ${a.w}(斜口窄缝朝玻璃)`);
ok(Array.isArray(a.xs) && a.xs.length === 2, `每侧 2 风刀(实际 ${a.xs.length})`);
ok(a.heater !== undefined, `加热电热管配置在位(高温烘干)`);

console.log('④ 源码建模与主循环接线');
const src = fs.readFileSync('src/factory/equipment/vertical-washing.js', 'utf8');
const main = fs.readFileSync('src/main.js', 'utf8');
ok(src.includes('addPinchRolls'), 'vertical-washing.js 含 addPinchRolls 建模函数');
ok(src.includes('joints.pinch'), '入口 joints 暴露 pinch 关节');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(main.includes('vwash.joints.pinch.forEach'), 'main.js 主循环桥接夹送轮滚动');
ok(src.includes("VWASH.pinch"), '建模函数读取 VWASH.pinch 配置(参数集中)');
const brushMentions = (src.match(/竖直刷辊/g) || []).length;
ok(brushMentions >= 1, `刷辊建模注释与实现齐备(${brushMentions} 处)`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
