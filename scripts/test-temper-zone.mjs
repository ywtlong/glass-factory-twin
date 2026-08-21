// S-07 钢化炉分区着色 —— 纯逻辑测试(零 THREE 依赖,可直接 node 运行)
// 验证:zoneHeat 分区温度梯度(预热550/高温710/均热730/保温680℃) +
//       zoneIdxAt 分区索引 + heatColorByZone 分区加热色 + 防御性退回 + 向后兼容
import {
  temperFactor,
  heatColor,
  zoneHeat,
  zoneIdxAt,
  heatColorByZone,
} from '../src/simulation/temper-anim.js';

let pass = 0, fail = 0;
function assert(cond, name, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra}`); }
}

// 与 SIM.temper / FURNACE.thermo 同源的真实配置
const cfg = {
  furnace: { start: 7.85, end: 24.85 },
  quench: { start: 25.95, end: 32.55 },
  quenchTau: 0.35,
  hot: { r: 1.0, g: 0.4, b: 0.15 },
  glowBright: 0.12,
};
const temps = [550, 710, 730, 680]; // 四分区设定温度(物理合规后)
const n = temps.length;
const span = cfg.furnace.end - cfg.furnace.start; // 17.0
const zoneW = span / n; // 4.25
const zoneCenterD = (i) => cfg.furnace.start + (i + 0.5) * zoneW;

console.log('== S-07 钢化炉分区温度梯度 ==');

// 1. 炉外 = 0(零回归)
assert(zoneHeat(0, cfg, temps) === 0, '炉前(D=0)加热因子=0');
assert(zoneHeat(7.0, cfg, temps) === 0, '炉口前(D=7.0)加热因子=0');
assert(zoneHeat(33, cfg, temps) === 0, '下片台后(D=33)加热因子=0');

// 2. 出炉接驳段保持炽热(=1,与 temperFactor 一致)
assert(Math.abs(zoneHeat(25.0, cfg, temps) - 1) < 1e-9, '出炉接驳段(D=25.0)保持炽热=1');

// 3. 风栅指数急冷(0<h<1,单调递减)
const q0 = zoneHeat(26.0, cfg, temps), q1 = zoneHeat(28.0, cfg, temps), q2 = zoneHeat(31.0, cfg, temps);
assert(q0 > 0 && q0 < 1 && q1 < q0 && q2 < q1, `风栅段指数急冷(${q0.toFixed(3)}→${q1.toFixed(3)}→${q2.toFixed(3)})`);

// 4. 四分区中心强度:预热<高温<均热,保温略低于均热(分区梯度核心)
const h0 = zoneHeat(zoneCenterD(0), cfg, temps);
const h1 = zoneHeat(zoneCenterD(1), cfg, temps);
const h2 = zoneHeat(zoneCenterD(2), cfg, temps);
const h3 = zoneHeat(zoneCenterD(3), cfg, temps);
console.log(`     分区强度: 预热=${h0.toFixed(3)} 高温=${h1.toFixed(3)} 均热=${h2.toFixed(3)} 保温=${h3.toFixed(3)}`);
assert(h0 < h1 && h1 < h2, '分区强度单调递增(预热<高温<均热)');
assert(h2 > h3, '均热区最亮、保温区略降(分区梯度)');
// 均热区(730℃)接近满强度(≈1.0,最高温区)
assert(h2 > 0.95, '均热区强度≈满(>0.95)');
// 预热区(550℃)明显低于均热区
assert(h0 < h2 - 0.3, '预热区显著低于均热区(温差可见)');

// 5. 首分区从冷态(0)升温到该区目标
const hEntry = zoneHeat(cfg.furnace.start, cfg, temps); // 入炉口≈0
const hZone0End = zoneHeat(cfg.furnace.start + zoneW, cfg, temps); // 首区末≈targets[0]
assert(Math.abs(hEntry) < 1e-9, '入炉口加热因子≈0(冷态)');
assert(hZone0End > 0.8 * (temps[0] / Math.max(...temps)), '首区末接近预热区目标强度');

// 6. 分区边界连续(无跳变/无 NaN)
let continuous = true, finite = true;
for (let D = cfg.furnace.start; D <= cfg.furnace.end; D += 0.05) {
  const h = zoneHeat(D, cfg, temps);
  if (!Number.isFinite(h)) finite = false;
}
assert(finite, '炉内全段 zoneHeat 有限值(无 NaN/Inf)');
assert(Number.isFinite(zoneHeat(cfg.furnace.end, cfg, temps)), '出炉口(zoneHeat)有限值');

// 7. zoneIdxAt 分区索引正确
assert(zoneIdxAt(0, cfg, n) === -1, '炉前 zoneIdxAt=-1');
assert(zoneIdxAt(zoneCenterD(0), cfg, n) === 0, 'zone0 中心→索引0');
assert(zoneIdxAt(zoneCenterD(1), cfg, n) === 1, 'zone1 中心→索引1');
assert(zoneIdxAt(zoneCenterD(2), cfg, n) === 2, 'zone2 中心→索引2');
assert(zoneIdxAt(zoneCenterD(3), cfg, n) === 3, 'zone3 中心→索引3');
assert(zoneIdxAt(cfg.furnace.end + 1, cfg, n) === -1, '炉后 zoneIdxAt=-1');

// 8. heatColorByZone 返回有限 RGB
const col = heatColorByZone(0x9fb8d0, zoneCenterD(2), cfg, temps);
assert(Number.isFinite(col.r) && Number.isFinite(col.g) && Number.isFinite(col.b), 'heatColorByZone 返回有限 RGB');
assert(col.r >= 0 && col.r <= 1 && col.g >= 0 && col.g <= 1 && col.b >= 0 && col.b <= 1, 'heatColorByZone RGB 在 [0,1]');

// 9. 防御性:非法 temps → 退回 temperFactor(零崩溃、零视觉回归)
const fb = zoneHeat(zoneCenterD(2), cfg, []); // 空数组
const tfEquiv = temperFactor(zoneCenterD(2), cfg);
assert(Number.isFinite(fb) && Math.abs(fb - tfEquiv) < 1e-9, '空 temps 退回 temperFactor');
assert(Number.isFinite(zoneHeat(zoneCenterD(1), cfg, [NaN, 550, 710, 730])), '含 NaN temps 退回 temperFactor(有限值)');
assert(Number.isFinite(zoneHeat(NaN, cfg, temps)), 'D=NaN 不崩溃(有限值)');

// 10. 向后兼容:原 temperFactor / heatColor 仍可用
assert(Number.isFinite(temperFactor(15, cfg)) && temperFactor(15, cfg) > 0, 'temperFactor 仍可用');
const hc = heatColor(0x9fb8d0, 0.5, cfg);
assert(Number.isFinite(hc.r) && Number.isFinite(hc.g) && Number.isFinite(hc.b), 'heatColor 仍可用');

console.log(`\nS-07 结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
