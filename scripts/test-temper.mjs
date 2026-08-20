// 钢化工艺动画逻辑冒烟测试(T-040,纯逻辑,零 THREE 依赖):node scripts/test-temper.mjs
// 验证:加热因子 temperFactor(常温/炉内 smoothstep 升温/出炉炽热保持/风栅指数急冷/
//       下片台回常温/端点与单调性)+ 加热色 heatColor(品种色原值/炽热橙红端点/
//       渐变单调/范围钳制/配置合理性)
import { temperFactor, heatColor } from '../src/simulation/temper-anim.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { console.error(`  ✗ ${name}`); process.exitCode = 1; }
};

const tf = SIM.temper;
const { furnace: fu, quench: qn } = tf;

// ---------- ① 加热因子 temperFactor ----------
// 1. 上片台/炉前常温
ok(temperFactor(0, tf) === 0 && temperFactor(5, tf) === 0 && temperFactor(fu.start, tf) === 0,
  `炉前常温:D=0/5/炉段起点 ${fu.start} → h=0`);
// 2. 炉内 smoothstep 升温:中点=0.5、3/4 处 > 中点、炉尾=1
const mid = (fu.start + fu.end) / 2;
const q3 = fu.start + (fu.end - fu.start) * 0.75;
ok(Math.abs(temperFactor(mid, tf) - 0.5) < 1e-9, `炉内中点 h=0.5(smoothstep 对称性,D=${mid.toFixed(2)})`);
ok(temperFactor(q3, tf) > 0.5, `炉内 3/4 处 h=${temperFactor(q3, tf).toFixed(3)} > 0.5(高温段饱和前)`);
ok(temperFactor(fu.end, tf) === 1, `炉尾 h=1(炽热)`);
// 3. 出炉口接驳段保持炽热
ok(temperFactor(fu.end + 0.3, tf) === 1, `炉尾→风栅口接驳仍 h=1(出炉即急冷)`);
// 4. 风栅急冷:起点=1、中段 ∈ (0,1) 且明显下降、段尾已冷却
ok(temperFactor(qn.start, tf) === 1, `风栅起点 h=1(刚出炉仍炽热)`);
const qMid = (qn.start + qn.end) / 2;
const qTail = qn.end - 0.01;
const hMid = temperFactor(qMid, tf);
const hTail = temperFactor(qTail, tf);
ok(hMid > 0 && hMid < 1, `风栅中段 h=${hMid.toFixed(3)} ∈ (0,1)(急冷中)`);
ok(hMid < 0.6, `风栅中段 h=${hMid.toFixed(3)} < 0.6(前半程明显降温)`);
ok(hTail < 0.15, `风栅尾 h=${hTail.toFixed(3)} < 0.15(已冷却)`);
ok(temperFactor(qn.end, tf) === 0, `下片台起点 h=0(冷却完成)`);
ok(temperFactor(qn.end + 3, tf) === 0, `下片台深处 h=0(常温)`);
// 5. 单调性:炉内单调不减、风栅单调递减
let monoUp = true;
for (let i = 0; i <= 20; i++) {
  const a = temperFactor(fu.start + (fu.end - fu.start) * (i / 20), tf);
  const b = temperFactor(fu.start + (fu.end - fu.start) * ((i + 1) / 20), tf);
  if (b < a - 1e-9) monoUp = false;
}
ok(monoUp, '炉段内 h 单调不减(升温)');
let monoDown = true;
for (let i = 0; i <= 20; i++) {
  const a = temperFactor(qn.start + (qn.end - qn.start) * (i / 20), tf);
  const b = temperFactor(qn.start + (qn.end - qn.start) * ((i + 1) / 20), tf);
  if (b > a + 1e-9) monoDown = false;
}
ok(monoDown, '风栅段内 h 单调递减(急冷)');
// 6. h 恒在 [0,1]
let inRange = true;
for (let D = 0; D <= 40; D += 0.37) {
  const h = temperFactor(D, tf);
  if (h < -1e-9 || h > 1 + 1e-9) inRange = false;
}
ok(inRange, '全链域 h ∈ [0,1](0~40m 逐点采样)');

// ---------- ② 加热色 heatColor ----------
// 7. h=0 返回品种色原值
const tint = 0xbfd8ea; // 白玻
const c0 = heatColor(tint, 0, tf);
ok(
  Math.abs(c0.r - ((tint >> 16) & 255) / 255) < 1e-9 &&
  Math.abs(c0.g - ((tint >> 8) & 255) / 255) < 1e-9 &&
  Math.abs(c0.b - (tint & 255) / 255) < 1e-9,
  `h=0 返回品种色原值(${c0.r.toFixed(3)},${c0.g.toFixed(3)},${c0.b.toFixed(3)})`,
);
// 8. h=1 炽热橙红:r≥0.95 且 r > g > b
const c1 = heatColor(tint, 1, tf);
ok(c1.r >= 0.95 && c1.r > c1.g && c1.g > c1.b,
  `h=1 炽热橙红 r=${c1.r.toFixed(3)} > g=${c1.g.toFixed(3)} > b=${c1.b.toFixed(3)}`);
// 9. 渐变单调:0.5 介于 0 与 1 之间(逐通道;r 升、g/b 降,须按 min/max 判区间)
const c05 = heatColor(tint, 0.5, tf);
const between = (a, m, b) => Math.min(a, b) < m && m < Math.max(a, b);
ok(between(c0.r, c05.r, c1.r) && between(c0.g, c05.g, c1.g) && between(c0.b, c05.b, c1.b),
  `h=0.5 逐通道介于常温↔炽热之间(r ${c0.r.toFixed(2)}→${c05.r.toFixed(2)}→${c1.r.toFixed(2)})`);
// 10. 输出范围 [0,1](多种品种色 × 多 h 采样)
let colRange = true;
for (const t of [0xbfd8ea, 0xd8ecf7, 0xa8c8a0, 0x8a95a3]) {
  for (let h = 0; h <= 1.0001; h += 0.13) {
    const c = heatColor(t, h, tf);
    if (c.r < -1e-9 || c.r > 1 + 1e-9 || c.g < -1e-9 || c.g > 1 + 1e-9 || c.b < -1e-9 || c.b > 1 + 1e-9) colRange = false;
  }
}
ok(colRange, '4 品种 × 多 h 采样输出均在 [0,1]');

// ---------- ③ 配置合理性 ----------
// 11. 位置域严格有序(与钢化线链段边界一致)
ok(fu.start < fu.end && fu.end <= qn.start && qn.start < qn.end,
  `位置域有序:炉 ${fu.start}..${fu.end} → 风栅 ${qn.start}..${qn.end}`);
// 12. 炽热色偏红热、急冷参数有效
ok(tf.hot.r > tf.hot.g && tf.hot.g > tf.hot.b, `炽热色 r${tf.hot.r} > g${tf.hot.g} > b${tf.hot.b}(红热)`);
ok(tf.quenchTau > 0 && tf.glowMax > 0 && tf.glowBright > 0, '急冷/发光参数有效(quenchTau/glowMax/glowBright > 0)');

console.log(`\n钢化工艺动画逻辑冒烟测试:${pass} 项通过${process.exitCode ? '(有失败)' : ''}`);
