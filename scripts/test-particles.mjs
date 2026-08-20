// 粒子特效层配置与纯逻辑冒烟测试(T-059,node 直接跑):node scripts/test-particles.mjs
// 断言:
//   ① PARTICLES 配置默认值(soft 开 / 尺寸补偿系数 / dustflow 参数族);
//   ② normalizeParticleSettings 部分覆盖合并(单字段覆盖不破坏其余默认);
//   ③ makeParticleTexture DOM 守卫(node 无 document → null,防 T-056 同款崩溃);
//   ④ createDustFlow:吸口组数 = 支管数(ENVDETAILS.duct.branches 单一数据源派生)、
//     排风组 1、总粒子数 = Σcount;enabled=false 时不挂载场景;
//   ⑤ update 语义:δ=0 冻结(位置逐位不变)、δ>0 推进(位置变化)、长时间步进无 NaN;
//   ⑥ createParticleFx 组合工厂(node 下 soft=null,applySoft 安全返回 false)。
// 渲染层实际视觉效果(柔点火花/雾珠/吸口尘旋/排风微尘)由无头探针 probe-t059.cjs + 截图验证。
import * as THREE from 'three';
import { PARTICLES, ENVDETAILS } from '../src/config/factory-layout.js';
import { normalizeParticleSettings, makeParticleTexture, createDustFlow, createParticleFx } from '../src/fx/particles.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① PARTICLES 配置默认值 ——
ok(PARTICLES.soft === true, `PARTICLES.soft=${PARTICLES.soft}(软粒子贴图默认开)`);
ok(PARTICLES.sparkSizeScale > 1 && PARTICLES.sparkSizeScale < 3, `sparkSizeScale=${PARTICLES.sparkSizeScale}(软边补偿 1~3 合理区间)`);
ok(PARTICLES.mistSizeScale === PARTICLES.sparkSizeScale, `mistSizeScale=${PARTICLES.mistSizeScale}(与火花一致)`);
ok(PARTICLES.dustflow.enabled === true, `dustflow.enabled=${PARTICLES.dustflow.enabled}(除尘气流默认开)`);
ok(PARTICLES.dustflow.size > 0 && PARTICLES.dustflow.size < 0.2, `dustflow.size=${PARTICLES.dustflow.size}(尘埃粒子尺寸合理)`);
ok(Number.isInteger(PARTICLES.dustflow.sucker.count) && PARTICLES.dustflow.sucker.count >= 10, `sucker.count=${PARTICLES.dustflow.sucker.count}(每吸口粒子数)`);
ok(Number.isInteger(PARTICLES.dustflow.stack.count) && PARTICLES.dustflow.stack.count >= 5, `stack.count=${PARTICLES.dustflow.stack.count}(排风粒子数)`);
ok(Array.isArray(PARTICLES.dustflow.sucker.life) && PARTICLES.dustflow.sucker.life[0] > 0 && PARTICLES.dustflow.sucker.life[1] > PARTICLES.dustflow.sucker.life[0], `sucker.life=[${PARTICLES.dustflow.sucker.life}](寿命区间合法)`);
ok(ENVDETAILS.duct.branches.length >= 2, `ENVDETAILS.duct.branches=${ENVDETAILS.duct.branches.length} 条支管(吸口位置派生源)`);
ok(ENVDETAILS.duct.collector && ENVDETAILS.duct.collector.stackH > 0, `ENVDETAILS.duct.collector 存在(排风口位置派生源)`);

// —— ② normalizeParticleSettings 覆盖合并 ——
const s1 = normalizeParticleSettings();
ok(s1.soft === true && s1.dustflow.enabled === true && s1.dustflow.sucker.count === PARTICLES.dustflow.sucker.count, `normalizeParticleSettings() 空参 → 全默认(与 PARTICLES 一致)`);
const s2 = normalizeParticleSettings({ soft: false, dustflow: { sucker: { count: 20 } } });
ok(s2.soft === false, `soft=false 覆盖生效`);
ok(s2.dustflow.sucker.count === 20 && s2.dustflow.sucker.speed === PARTICLES.dustflow.sucker.speed, `sucker.count=20 覆盖,其余默认保持`);
ok(s2.dustflow.enabled === true && s2.dustflow.stack.count === PARTICLES.dustflow.stack.count, `未覆盖字段保持默认(stack.count)`);
const s3 = normalizeParticleSettings({ dustflow: { enabled: false, stack: { count: 3 } } });
ok(s3.dustflow.enabled === false && s3.dustflow.stack.count === 3 && s3.dustflow.sucker.count === PARTICLES.dustflow.sucker.count, `dustflow.enabled=false + stack.count=3 覆盖生效`);

// —— ③ makeParticleTexture DOM 守卫 ——
ok(makeParticleTexture() === null, `makeParticleTexture() node 环境返回 null(DOM 守卫,防 T-056 同款崩溃)`);
ok(makeParticleTexture() === null, `重复调用仍 null(守卫幂等)`);

// —— ④ createDustFlow 组结构与挂载语义 ——
const fakeScene = { added: 0, add() { this.added++; } };
const duct = {
  branches: ENVDETAILS.duct.branches,
  branchY: ENVDETAILS.duct.branchY,
  collector: ENVDETAILS.duct.collector,
};
const flow = createDustFlow(fakeScene, duct, PARTICLES.dustflow);
ok(flow.suckers.length === ENVDETAILS.duct.branches.length, `吸口组数 = 支管数 ${flow.suckers.length} = ${ENVDETAILS.duct.branches.length}(位置从 duct.branches 派生)`);
ok(flow.stack.count === PARTICLES.dustflow.stack.count, `排风组 count=${flow.stack.count}`);
const expectTotal = ENVDETAILS.duct.branches.length * PARTICLES.dustflow.sucker.count + PARTICLES.dustflow.stack.count;
ok(flow.snapshot().total === expectTotal, `snapshot.total=${flow.snapshot().total} = 吸口 ${ENVDETAILS.duct.branches.length}×${PARTICLES.dustflow.sucker.count} + 排风 ${PARTICLES.dustflow.stack.count}`);
ok(fakeScene.added === 1, `enabled=true → 场景挂载 1 次(add 调用 ${fakeScene.added} 次)`);
ok(flow.snapshot().suckers.every((s) => s.visible && s.count === PARTICLES.dustflow.sucker.count), `吸口组全 visible + count 正确`);
ok(flow.snapshot().stack.visible === true, `排风组 visible`);

// enabled=false → 不挂载场景(组仍可创建,方便探针按开关测)
const fakeScene2 = { added: 0, add() { this.added++; } };
const flowOff = createDustFlow(fakeScene2, duct, { ...PARTICLES.dustflow, enabled: false });
ok(fakeScene2.added === 0, `enabled=false → 不挂载场景(add 调用 0 次)`);
ok(flowOff.enabled === false && flowOff.snapshot().enabled === false, `snapshot.enabled=${flowOff.snapshot().enabled}(与配置一致)`);

// —— ⑤ update 语义:冻结 / 推进 / 数值有限 ——
const flow2 = createDustFlow(new THREE.Scene(), duct, PARTICLES.dustflow);
const pos0 = flow2.suckers[0].positions.slice(0, 6); // 快照前 2 粒
flow2.update(0);
const posAfter0 = flow2.suckers[0].positions.slice(0, 6);
ok(posAfter0.every((v, i) => v === pos0[i]), `update(0) 冻结:位置逐位不变`);
flow2.update(0.05);
const posAfter05 = flow2.suckers[0].positions.slice(0, 6);
ok(posAfter05.some((v, i) => v !== pos0[i]), `update(0.05) 推进:吸口粒子位置有变化`);
// 长时间步进:数值必须有限(无 NaN/Infinity)
for (let i = 0; i < 100; i++) flow2.update(0.1);
let finite = true;
for (const g of [flow2.suckers[0], flow2.suckers[1], flow2.stack]) {
  for (let i = 0; i < g.positions.length; i++) {
    if (!Number.isFinite(g.positions[i])) { finite = false; break; }
  }
}
ok(finite, `100×update(0.1) 后全部粒子位置数值有限(无 NaN/Infinity)`);
ok(flow2.stack.positions.length === PARTICLES.dustflow.stack.count * 3, `排风组 positions 缓冲尺寸正确`);

// —— ⑥ createParticleFx 组合工厂(node 环境) ——
const fx = createParticleFx({ scene: new THREE.Scene(), duct, settings: PARTICLES });
ok(fx.soft === null, `createParticleFx node 环境 soft=null(DOM 守卫)`);
ok(typeof fx.applySoft === 'function', `applySoft 方法存在`);
ok(fx.applySoft(null, 1.7) === false, `applySoft(null) 安全返回 false`);
ok(typeof fx.update === 'function' && typeof fx.dustFlow.snapshot === 'function', `update/snapshot 方法齐备`);
ok(fx.cfg.sparkSizeScale === PARTICLES.sparkSizeScale, `cfg 归一化与配置一致`);

console.log(`\n全部 ${n} 项通过 ✓`);
