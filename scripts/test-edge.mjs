// 磨边工艺动画逻辑冒烟测试(T-039,纯逻辑,零 THREE 依赖):node scripts/test-edge.mjs
// 验证:磨削负荷包络(GrindEnvelope 平滑过渡/单调/收敛/惯性方向)+ 输出派生
//       (grindOutput 转速插值/水雾门控线性映射)+ 水雾粒子步进(mistStep
//       寿命重生/emit 门控消散/重力积分/位置积分/无 NaN)
import { GrindEnvelope, grindOutput, mistStep } from '../src/simulation/edge-anim.js';
import { SIM } from '../src/config/simulation-config.js';
import { EDGING } from '../src/config/equipment-config.js';

let pass = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { console.error(`  ✗ ${name}`); process.exitCode = 1; }
};

const es = SIM.edging;
const alive = (s) => { let n = 0; for (let i = 0; i < s.count; i++) if (s.life[i] > 0) n++; return n; };

// ---------- ① 磨削负荷包络 GrindEnvelope ----------
// 1. 初始空转(level=0)
const env = new GrindEnvelope(es.envelope);
let lv = env.update(0.016, false);
ok(lv.active === false && lv.spinLevel === 0 && lv.mistLevel === 0,
  `初始空转 spin=${lv.spinLevel}/mist=${lv.mistLevel}/active=false`);

// 2. 加负荷后单调爬升,3s 内未完全收敛(∈(0.5,1))
const seq = [];
for (let i = 0; i < 60; i++) seq.push(env.update(0.05, true).spinLevel);
let mono = true;
for (let i = 1; i < seq.length; i++) if (seq[i] < seq[i - 1] - 1e-9) mono = false;
ok(mono, '60 帧×0.05s 负荷爬升单调');
ok(seq[seq.length - 1] > 0.5 && seq[seq.length - 1] < 1,
  `3s 后 spinLevel=${seq[seq.length - 1].toFixed(3)} ∈ (0.5,1)(平滑中未跳变)`);

// 3. 长时间满负荷后收敛到 1(钳制)
for (let i = 0; i < 200; i++) env.update(0.05, true);
lv = env.update(0.05, true);
ok(Math.abs(lv.spinLevel - 1) < 1e-4 && Math.abs(lv.mistLevel - 1) < 1e-4,
  '长时间满负荷后包络收敛到 1(钳制)');

// 4. 卸负荷回落比上升慢(disengage > engage,飞轮惯性)
const env2 = new GrindEnvelope(es.envelope);
const rise = [];
for (let i = 0; i < 20; i++) rise.push(env2.update(0.05, true).spinLevel);
const fall = [];
for (let i = 0; i < 20; i++) fall.push(env2.update(0.05, false).spinLevel);
ok(fall[fall.length - 1] > 1 - rise[rise.length - 1],
  `同 20 帧×0.05s:上升 ${rise[19].toFixed(3)} vs 回落剩 ${fall[19].toFixed(3)}(停转更慢=惯性)`);

// 5. 卸负荷后最终归零(长时间空转收敛;disengage 3.5s,约需 30s 才低于钳制阈值)
for (let i = 0; i < 800; i++) env2.update(0.05, false); // 800 帧 × 0.05s = 40s
ok(env2.spin === 0 && env2.mist === 0, '长时间空转后包络归零');

// 6. delta<=0 保持原值(防跳变)
const env3 = new GrindEnvelope(es.envelope);
env3.update(0.05, true);
const keep = env3.spin;
env3.update(0, true);
ok(env3.spin === keep, 'delta=0 时包络保持原值');

// ---------- ② 输出派生 grindOutput ----------
// 7. spinScale = spinLevel(0~1 转速插值系数)
ok(Math.abs(grindOutput({ spinLevel: 0.4, mistLevel: 0.4 }, es).spinScale - 0.4) < 1e-9,
  'spinScale = spinLevel(0.4)');
ok(grindOutput({ spinLevel: 0, mistLevel: 0 }, es).spinScale === 0 &&
  grindOutput({ spinLevel: 1, mistLevel: 1 }, es).spinScale === 1,
  'spinScale 端点 0/1 正确');

// 8. emit 门控线性映射 ∈ [emitIdle, emitGrind]
const o1 = grindOutput({ spinLevel: 0.4, mistLevel: 0.4 }, es);
const expEmit = es.mist.emitIdle + (es.mist.emitGrind - es.mist.emitIdle) * 0.4;
ok(Math.abs(o1.emit - expEmit) < 1e-9, `emit=${o1.emit.toFixed(3)} = 门控线性映射(0.4 负荷)`);
ok(Math.abs(grindOutput({ spinLevel: 0, mistLevel: 0 }, es).emit - es.mist.emitIdle) < 1e-9,
  '空转 emit = emitIdle(残雾)');
ok(Math.abs(grindOutput({ spinLevel: 1, mistLevel: 1 }, es).emit - es.mist.emitGrind) < 1e-9,
  '满负荷 emit = emitGrind(满喷)');

// 9. 配置合理性:磨削转速 >> 怠速、水雾满喷=1、启磨快于停转
ok(es.wheelSpin.grind > es.wheelSpin.idle * 2,
  `磨削转速 ${es.wheelSpin.grind} > 怠速 ${es.wheelSpin.idle}×2(视觉差异明显)`);
ok(es.mist.emitGrind === 1 && es.mist.emitIdle >= 0 && es.mist.emitIdle < 0.15,
  `水雾门控:满喷=1,残雾 emitIdle=${es.mist.emitIdle} ∈ [0,0.15)`);
ok(es.envelope.spin.engage < es.envelope.spin.disengage,
  `转速包络:启磨快(engage ${es.envelope.spin.engage} < disengage ${es.envelope.spin.disengage})`);

// ---------- ③ 水雾粒子步进 mistStep ----------
const cfg = EDGING.spray; // { count, life:[0.5,1], g:3.4 }
const st = {
  count: cfg.count,
  positions: new Float32Array(cfg.count * 3),
  velocities: new Float32Array(cfg.count * 3),
  life: new Float32Array(cfg.count),
  origin: new Float32Array([0, 0.75, 0]), // 磨削接触点(局部坐标)
  dir: 1, // 磨轮旋转甩水方向
};

// 10. emit=0(停喷):首帧不重生;长跑后存活数归零(水雾散去)
const r0 = mistStep(st, 0.016, cfg, 0);
ok(r0 === 0 && alive(st) === 0, `emit=0 首帧不重生(${r0})`);
st.life.fill(0.05);
for (let i = 0; i < 50; i++) mistStep(st, 0.05, cfg, 0);
ok(alive(st) === 0, 'emit=0 长跑后存活粒子 0(水雾自然散去)');

// 11. emit=1(满喷):全重生、寿命在范围内、长跑存活守恒
st.life.fill(0);
const r1 = mistStep(st, 0.016, cfg, 1);
ok(r1 === cfg.count, `emit=1 首帧全重生(${r1})`);
let lifeOk = true;
for (let i = 0; i < cfg.count; i++) {
  if (st.life[i] < cfg.life[0] - 1e-9 || st.life[i] > cfg.life[1] + 1e-9) lifeOk = false;
}
ok(lifeOk, `重生寿命均在 [${cfg.life[0]}, ${cfg.life[1]}] 范围`);
for (let i = 0; i < 300; i++) mistStep(st, 0.016, cfg, 1);
ok(alive(st) === cfg.count, 'emit=1 长跑存活守恒(count)');

// 12. 重力积分:同一存活粒子(寿命充足不重生)连续两帧 vy 递减 delta×g
st.life.fill(10);
mistStep(st, 0.016, cfg, 1);
const g0 = st.velocities[1];
mistStep(st, 0.016, cfg, 1);
const g1 = st.velocities[1];
ok(Math.abs(g1 - (g0 - cfg.g * 0.016)) < 1e-5,
  `重力积分 vy ${g0.toFixed(3)} → ${g1.toFixed(3)}(−Δtg=${(cfg.g * 0.016).toFixed(4)})`);

// 13. 位置积分:存活粒子位置按速度推进
const px0 = st.positions[0];
const vx0 = st.velocities[0];
mistStep(st, 0.016, cfg, 1);
ok(Math.abs(st.positions[0] - (px0 + vx0 * 0.016)) < 1e-5, '位置按速度积分');

// 14. 中值门控 emit=0.5:部分重生(统计区间内,既非全死也非全活)
st.life.fill(0);
let mid = 0;
for (let i = 0; i < 40; i++) mid += mistStep(st, 0.016, cfg, 0.5);
ok(mid > 0 && mid < cfg.count * 40, `emit=0.5 部分重生(40 帧共 ${mid} 次,介于 0 与全量)`);

// 15. 混合门控长跑无 NaN
let noNaN = true;
for (let i = 0; i < 200; i++) {
  mistStep(st, 0.05, cfg, 0.5);
  for (let j = 0; j < cfg.count; j++) {
    if (!Number.isFinite(st.positions[j * 3]) || !Number.isFinite(st.positions[j * 3 + 1]) ||
        !Number.isFinite(st.velocities[j * 3 + 1]) || !Number.isFinite(st.life[j])) { noNaN = false; break; }
  }
}
ok(noNaN, '混合门控长跑无 NaN/Infinity');

console.log(`\n磨边工艺动画逻辑冒烟测试:${pass} 项通过${process.exitCode ? '(有失败)' : ''}`);
