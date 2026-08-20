// T-111 废料/碎玻璃收集箱(Scrap Bin,P3-4 安监强制)冒烟测试(node 直跑):配置契约校验
// 用法:node scripts/test-scrap-bin.mjs(纯配置契约,无需构建/零 THREE)
import { SCRAP_BINS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① SCRAP_BINS 配置契约(阵列/坐标/箱体形态/回收配色齐备)');
ok(Array.isArray(SCRAP_BINS) && SCRAP_BINS.length >= 1, `SCRAP_BINS 为数组且 ≥1 箱(实际 ${SCRAP_BINS ? SCRAP_BINS.length : '缺失'})`);
let idx = 0;
for (const s of SCRAP_BINS) {
  idx++;
  ok(s.id && s.name, `第 ${idx} 箱 id/name 齐备(${s.id})`);
  ok(s.pos && Number.isFinite(s.pos.x) && Number.isFinite(s.pos.z), `第 ${idx} 箱落位 finite(x=${s.pos?.x},z=${s.pos?.z})`);
  ok(s.size > 0, `第 ${idx} 箱箱体尺寸 size=${s.size}`);
  ok(s.bodyColor && s.warnColor && s.wheelColor, `第 ${idx} 箱配色齐备(回收绿/警示黄/滚轮)`);
}

console.log('② 落位在各产线西侧废料边(切边工位旁,x<=-38,与各线 z 对齐)');
const lineZ = new Set([-14, 4, 26]); // 切割/磨边/中空线 z
let edge = true;
for (const s of SCRAP_BINS) {
  if (!(s.pos.x <= -38)) edge = false;
  if (!lineZ.has(s.pos.z)) edge = false;
}
ok(edge, `所有废料箱落位产线西侧废料边(x≤-38 且 z∈{-14,4,26})`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
