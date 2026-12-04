// 切割动画逻辑冒烟测试(T-038,纯逻辑,零 THREE 依赖):node scripts/test-cutting.mjs
// 验证:刀头矩形切割轨迹(四段连续/范围正确/闭环/角点减速)+ 火花粒子步进
//       (粒子守恒/重力积分/寿命重生/方向感知/无 NaN)
import { evalCutTrace } from '../src/simulation/cut-trace.js'; // MP-23:sparkStep 已随切割火花移除
import { CUTTING, LOADING } from '../src/config/equipment-config.js';

let pass = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { console.error(`  ✗ ${name}`); process.exitCode = 1; }
};

const tr = CUTTING.trace; // {cx, cz, x, z, speed}

// ---------- ① 矩形切割轨迹 ----------
// 1. 相位 0 起点 = 底边左端
let p = evalCutTrace(0, tr);
ok(Math.abs(p.x - (tr.cx - tr.x)) < 1e-9 && Math.abs(p.z - (tr.cz + tr.z)) < 1e-9,
  `t=0 位于底边左端 (${p.x.toFixed(2)},${p.z.toFixed(2)})`);

// 2. 段端点连续:段0 末 = 段1 起(t = 1/speed 时走完底边)
p = evalCutTrace(1 / tr.speed, tr);
ok(Math.abs(p.x - (tr.cx + tr.x)) < 1e-9 && Math.abs(p.z - (tr.cz + tr.z)) < 1e-9,
  `t=1/speed 到达底边右端 = 右边起点 (${p.x.toFixed(2)},${p.z.toFixed(2)})`);

// 3. 四个角点依次可达(闭环):2/speed → 顶边右端、3/speed → 顶边左端、4/speed → 起点
const corners = [
  [1 / tr.speed, tr.cx + tr.x, tr.cz + tr.z],
  [2 / tr.speed, tr.cx + tr.x, tr.cz - tr.z],
  [3 / tr.speed, tr.cx - tr.x, tr.cz - tr.z],
  [4 / tr.speed, tr.cx - tr.x, tr.cz + tr.z],
];
for (const [t, ex, ez] of corners) {
  p = evalCutTrace(t, tr);
  ok(Math.abs(p.x - ex) < 1e-9 && Math.abs(p.z - ez) < 1e-9,
    `t=${t} 到达角点 (${p.x.toFixed(2)},${p.z.toFixed(2)})`);
}

// 4. 任意采样:轨迹始终在矩形范围内(不越界)
let inBounds = true;
for (let i = 0; i < 2000; i++) {
  p = evalCutTrace(i * 0.013, tr);
  if (p.x < tr.cx - tr.x - 1e-9 || p.x > tr.cx + tr.x + 1e-9 ||
      p.z < tr.cz - tr.z - 1e-9 || p.z > tr.cz + tr.z + 1e-9) { inBounds = false; break; }
}
ok(inBounds, '2000 次采样轨迹均在矩形范围内');

// 5. 相位循环:4/speed 后 phase 回到 0(一圈完成)
p = evalCutTrace(4 / tr.speed, tr);
ok(Math.abs(p.phase) < 1e-9, `一圈后 phase=${p.phase.toFixed(3)} 回到 0(闭环)`);

// 6. 角点减速:smoothstep 使段内位移在端点处变化率为 0(相邻采样位移趋近 0)
const d0 = evalCutTrace(0, tr);
const d1 = evalCutTrace(1 / 120 / tr.speed, tr); // 极小步长
const ds0 = Math.hypot(d1.x - d0.x, d1.z - d0.z);
const dm = evalCutTrace(0.5 / tr.speed, tr); // 段中点
const dm1 = evalCutTrace(0.5 / tr.speed + 1 / 120 / tr.speed, tr);
const dsMid = Math.hypot(dm1.x - dm.x, dm1.z - dm.z);
ok(ds0 < dsMid, `角点步进位移 ${ds0.toFixed(5)} < 段中点 ${dsMid.toFixed(5)}(角点减速)`);

// 7. 配置合理性:轨迹中心与台面玻璃位置(0.8,0)一致、范围不超台面(长 6.5/宽 3.4)
ok(Math.abs(tr.cx - 0.8) < 1e-6 && Math.abs(tr.cz) < 1e-6,
  `轨迹中心 (${tr.cx},${tr.cz}) 与台面玻璃位置(0.8,0)一致`);
ok(tr.x + 1e-9 < CUTTING.table.length / 2 && tr.z + 1e-9 < CUTTING.table.width / 2,
  `矩形半范围 x=${tr.x}/z=${tr.z} 不超台面(6.5×3.4)`);

// ---------- ② 切割火花粒子 —— 已于 MP-23(2026-09-29)移除 ----------
// 玻璃冷加工(刀轮划切)不产生火花,故切割机火花粒子系统、CUTTING.spark 配置与 sparkStep
// 纯函数一并移除(见 modeling-authenticity-analysis.md §2.5);原此处 8~12 号断言
// (粒子守恒/重力积分/方向感知/寿命范围)随之删除。

// ---------- ③ 吸盘分片节拍参数 ----------
const cy = LOADING.idle.cycle;
ok(cy.armMax === LOADING.idle.swingAmp, `cycle.armMax ${cy.armMax} 与原 swingAmp 一致(够到架上玻璃)`);
ok(cy.flipDown === LOADING.idle.flipBase, `cycle.flipDown ${cy.flipDown} 与原 flipBase 一致(平放位)`);
ok(cy.flipUp > 0.3 && cy.speed > 0, `cycle 节拍参数合理(flipUp ${cy.flipUp} 立起/速度 ${cy.speed})`);

console.log(`\n切割动画逻辑冒烟测试:${pass} 项通过${process.exitCode ? '(有失败)' : ''}`);
