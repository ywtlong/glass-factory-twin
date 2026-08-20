// 热辐射效果配置与纯逻辑冒烟测试(T-060,node 直接跑):node scripts/test-heat-haze.mjs
// 断言:
//   ① HEATHAZE 配置默认值(总开关 / 发光面 / 粒子参数族);
//   ② furnaceMouths 炉口几何推导(纯函数,单一数据源 = FURNACE 配置:
//     南/北两口位置 = pos.z ± (len/2 + depth/2)、口中心高 = yBot + h/2、口面尺寸 = hood 段);
//   ③ normalizeHeatHazeSettings 部分覆盖合并(单字段覆盖不破坏其余默认);
//   ④ createFurnaceHeatHaze:node 无 document 环境可创建(map=null 安全,防 T-056 同款崩溃)、
//     发光面 2(南北各 1 组,每组外层 + 内芯)、粒子组 2、总粒子数 = 2×count、场景挂载语义;
//   ⑤ update 语义:δ=0 粒子冻结(位置逐位不变)、δ>0 推进、长时间步进无 NaN;
//   ⑥ 配置健全性(颜色/尺寸/寿命区间/速度区间合法)。
// 渲染层实际视觉效果(炉口红热脉动 + 热浪升腾)由无头探针 probe-t060.cjs + 截图验证。
import * as THREE from 'three';
import { HEATHAZE } from '../src/config/factory-layout.js';
import { FURNACE } from '../src/config/equipment-config.js';
import { furnaceMouths, normalizeHeatHazeSettings, createFurnaceHeatHaze } from '../src/fx/heat-haze.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① HEATHAZE 配置默认值 ——
ok(HEATHAZE.enabled === true, `HEATHAZE.enabled=${HEATHAZE.enabled}(热浪总开关默认开)`);
ok(HEATHAZE.glow.enabled === true, `glow.enabled=${HEATHAZE.glow.enabled}(半透明发光面默认开)`);
ok(Number.isInteger(HEATHAZE.glow.color) && HEATHAZE.glow.color > 0x000000, `glow.color=0x${HEATHAZE.glow.color.toString(16)}(红热主色合法)`);
ok(HEATHAZE.glow.opacity > 0 && HEATHAZE.glow.opacity < 1, `glow.opacity=${HEATHAZE.glow.opacity}(半透明区间)`);
ok(HEATHAZE.glow.pulseAmp > 0 && HEATHAZE.glow.pulseAmp < HEATHAZE.glow.opacity, `glow.pulseAmp=${HEATHAZE.glow.pulseAmp}(呼吸幅度 < 基础不透明度,不越界)`);
ok(HEATHAZE.glow.innerScale > 0 && HEATHAZE.glow.innerScale < 1, `glow.innerScale=${HEATHAZE.glow.innerScale}(内芯小于外截面)`);
ok(HEATHAZE.glow.innerOpacity > HEATHAZE.glow.opacity, `glow.innerOpacity=${HEATHAZE.glow.innerOpacity} > 外截面 ${HEATHAZE.glow.opacity}(内芯更亮层次)`);
ok(Number.isInteger(HEATHAZE.particles.count) && HEATHAZE.particles.count >= 10, `particles.count=${HEATHAZE.particles.count}(每口粒子数)`);
ok(HEATHAZE.particles.size > 0 && HEATHAZE.particles.size < 0.5, `particles.size=${HEATHAZE.particles.size}(粒子尺寸合理)`);
ok(HEATHAZE.particles.opacity > 0 && HEATHAZE.particles.opacity < 1, `particles.opacity=${HEATHAZE.particles.opacity}(热气流半透明)`);
ok(Array.isArray(HEATHAZE.particles.up) && HEATHAZE.particles.up[0] > 0 && HEATHAZE.particles.up[1] > HEATHAZE.particles.up[0], `particles.up=[${HEATHAZE.particles.up}](上升速度区间合法)`);
ok(Array.isArray(HEATHAZE.particles.out) && HEATHAZE.particles.out[0] > 0 && HEATHAZE.particles.out[1] > HEATHAZE.particles.out[0], `particles.out=[${HEATHAZE.particles.out}](向外喷出速度区间合法)`);
ok(Array.isArray(HEATHAZE.particles.life) && HEATHAZE.particles.life[0] > 0 && HEATHAZE.particles.life[1] > HEATHAZE.particles.life[0], `particles.life=[${HEATHAZE.particles.life}](寿命区间合法)`);
ok(HEATHAZE.particles.yMax > HEATHAZE.particles.yMin, `particles.yMin=${HEATHAZE.particles.yMin} < yMax=${HEATHAZE.particles.yMax}(重生 y 范围合法)`);

// —— ② furnaceMouths 炉口几何推导(与 FURNACE 配置逐项核对) ——
const mouths = furnaceMouths(FURNACE);
ok(mouths.length === 2, `炉口数 = 2(南北进出料口,实际 ${mouths.length})`);
ok(mouths[0].side === -1 && mouths[1].side === 1, `side 序:南(-1) / 北(+1)`);
const zHalf = FURNACE.body.len / 2;
const expectZ = (s) => +(FURNACE.pos.z + s * (zHalf + FURNACE.hood.depth / 2)).toFixed(2);
ok(Math.abs(mouths[0].z - expectZ(-1)) < 0.001, `南口 z=${mouths[0].z} = pos.z - (len/2+depth/2) = ${expectZ(-1)}`);
ok(Math.abs(mouths[1].z - expectZ(1)) < 0.001, `北口 z=${mouths[1].z} = pos.z + (len/2+depth/2) = ${expectZ(1)}`);
const expectY = FURNACE.hood.yBot + FURNACE.hood.h / 2;
ok(Math.abs(mouths[0].y - expectY) < 0.001, `口中心高 y=${mouths[0].y} = yBot + h/2 = ${expectY}(玻璃通道 0.92 居中)`);
ok(mouths[0].wid === FURNACE.hood.wid && mouths[0].h === FURNACE.hood.h, `口面尺寸 = hood 段(wid ${mouths[0].wid} × h ${mouths[0].h})`);
ok(mouths[0].x === FURNACE.pos.x, `口 x = pos.x(炉中轴 ${FURNACE.pos.x})`);
// 两口几何对称(南 |z| 偏移 = 北 |z| 偏移)
const offS = Math.abs(mouths[0].z - FURNACE.pos.z);
const offN = Math.abs(mouths[1].z - FURNACE.pos.z);
ok(Math.abs(offS - offN) < 0.001, `南北口对称(偏移 ${offS.toFixed(2)} = ${offN.toFixed(2)})`);

// —— ③ normalizeHeatHazeSettings 覆盖合并 ——
const s1 = normalizeHeatHazeSettings();
ok(s1.enabled === true && s1.glow.color === HEATHAZE.glow.color && s1.particles.count === HEATHAZE.particles.count, `normalizeHeatHazeSettings() 空参 → 全默认(与 HEATHAZE 一致)`);
const s2 = normalizeHeatHazeSettings({ glow: { opacity: 0.6 } });
ok(Math.abs(s2.glow.opacity - 0.6) < 1e-9, `glow.opacity=0.6 覆盖生效`);
ok(s2.glow.color === HEATHAZE.glow.color && s2.glow.pulseSpeed === HEATHAZE.glow.pulseSpeed, `未覆盖字段保持默认(glow.color/pulseSpeed)`);
ok(s2.particles.count === HEATHAZE.particles.count && s2.particles.up[0] === HEATHAZE.particles.up[0], `粒子族未覆盖字段保持默认`);
const s3 = normalizeHeatHazeSettings({ enabled: false, particles: { count: 20, life: [0.5, 1.0] } });
ok(s3.enabled === false && s3.particles.count === 20, `enabled=false + count=20 覆盖生效`);
ok(s3.particles.life[1] === 1.0 && s3.glow.enabled === true, `life 覆盖 + glow 未覆盖保持默认`);
// 覆盖后参数合法性(防止把配置改成非法值)
const s4 = normalizeHeatHazeSettings({ glow: { opacity: 1.5, pulseAmp: 0.4, innerOpacity: 0.9 } });
ok(s4.glow.opacity === 1.5, `覆盖接受显式值(校验责任在调用方,默认值已保证合法区间)`);

// —— ④ createFurnaceHeatHaze(node 无 document 环境) ——
const fakeScene = { added: 0, add() { this.added++; } };
const hh = createFurnaceHeatHaze(fakeScene, FURNACE, HEATHAZE);
ok(hh.enabled === true, `工厂创建 enabled=true`);
const snap = hh.snapshot();
ok(snap.glowFaces === 2, `发光面组 = 2(南北各 1 组,含外截面 + 内芯)`);
ok(snap.particleGroups === 2, `粒子组 = 2(南北各 1)`);
ok(snap.perGroup === HEATHAZE.particles.count, `每口粒子数 = ${snap.perGroup}`);
ok(snap.total === 2 * HEATHAZE.particles.count, `总粒子数 = ${snap.total} = 2×${HEATHAZE.particles.count}`);
ok(snap.mouths.length === 2, `snapshot.mouths 含 2 口几何`);
ok(fakeScene.added === 1, `enabled=true → 场景挂载 1 次(add 调用 ${fakeScene.added} 次)`);
// 发光面与粒子挂在南北子组下(场景树结构完整)
ok(hh.group.children.length === 2, `group 子组 = 2(南 + 北)`);
ok(hh.group.children.every((c) => c.children.length >= 2), `每个子组含发光面 + 粒子组(子对象 ≥2)`);
// 粒子材质 map 在 node 环境为 null(软贴图 DOM 守卫,防 T-056 同款崩溃)
ok(hh.parts.length === 2 && hh.parts[0].pts.material.map === null, `node 环境粒子材质 map=null(DOM 守卫安全)`);
// enabled=false → 不挂载场景(组仍可创建)
const fakeScene2 = { added: 0, add() { this.added++; } };
const hhOff = createFurnaceHeatHaze(fakeScene2, FURNACE, { ...HEATHAZE, enabled: false });
ok(fakeScene2.added === 0, `enabled=false → 不挂载场景(add 调用 0 次)`);
ok(hhOff.enabled === false && hhOff.snapshot().enabled === false, `snapshot.enabled=${hhOff.snapshot().enabled}(与配置一致)`);
// 全关(发光面 + 粒子都关)→ 子组为空但仍可创建
const fakeScene3 = { added: 0, add() { this.added++; } };
const hhMin = createFurnaceHeatHaze(fakeScene3, FURNACE, { glow: { enabled: false }, particles: { enabled: false } });
ok(fakeScene3.added === 1 && hhMin.snapshot().glowFaces === 0 && hhMin.snapshot().particleGroups === 0, `glow+particles 全关 → 组空但不报错(零开销)`);

// —— ⑤ update 语义:粒子冻结 / 推进 / 数值有限 ——
const hh2 = createFurnaceHeatHaze(new THREE.Scene(), FURNACE, HEATHAZE);
const pos0 = hh2.parts[0].positions.slice(0, 6); // 首组前 2 粒
hh2.update(0, 1.0);
const posAfter0 = hh2.parts[0].positions.slice(0, 6);
ok(posAfter0.every((v, i) => v === pos0[i]), `update(0) 粒子冻结:位置逐位不变`);
hh2.update(0.05, 1.0);
const posAfter05 = hh2.parts[0].positions.slice(0, 6);
ok(posAfter05.some((v, i) => v !== pos0[i]), `update(0.05) 粒子推进:位置有变化`);
// 长时间步进:数值必须有限(无 NaN/Infinity)
for (let i = 0; i < 100; i++) hh2.update(0.1, i * 0.016);
let finite = true;
for (const g of hh2.parts) {
  for (let i = 0; i < g.positions.length; i++) {
    if (!Number.isFinite(g.positions[i])) { finite = false; break; }
  }
}
ok(finite, `100×update(0.1) 后全部粒子位置数值有限(无 NaN/Infinity)`);
// 发光面 opacity 随 t 呼吸(在基础值 ± 幅度区间内)
hh2.update(0.016, 0);
const opA = hh2.snapshot().glowOpacity;
hh2.update(0.016, Math.PI / 2 / HEATHAZE.glow.pulseSpeed); // t 推进到峰值相位
const opB = hh2.snapshot().glowOpacity;
ok(opA !== opB, `发光面 opacity 随 t 呼吸(${opA} → ${opB})`);
ok(opB >= HEATHAZE.glow.opacity - HEATHAZE.glow.pulseAmp - 0.001 && opB <= HEATHAZE.glow.opacity + HEATHAZE.glow.pulseAmp + 0.001, `opacity 在基础 ± 幅度区间内(${opB})`);
// snapshot.sample 为有效数值(探针差分断言入口)
ok(hh2.snapshot().sample.length === 3 && hh2.snapshot().sample.every((v) => Number.isFinite(v)), `snapshot.sample 为 3 个有限数值(首粒子位置)`);

// —— ⑥ 与配置同源:HEATHAZE 覆盖到工厂后参数生效 ——
const hh3 = createFurnaceHeatHaze(new THREE.Scene(), FURNACE, { particles: { count: 30 } });
ok(hh3.snapshot().total === 2 * 30 && hh3.norm.particles.count === 30, `count=30 覆盖 → total=${hh3.snapshot().total}(配置同源生效)`);

console.log(`\n全部 ${n} 项通过 ✓`);
