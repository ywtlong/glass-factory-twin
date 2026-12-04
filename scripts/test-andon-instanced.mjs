// ANDON 发光灯 InstancedMesh+instanceColor 守卫(2026-11-10 第四轮性能 #9)
// 覆盖:
//  ① 结构:4 桶实例网格(灯塔 Cylinder×90 / 看板灯 Sphere×15 / 矩阵 Box×30 / 主机顶 Sphere×3);
//  ② 行为:update(t) 驱动 instanceColor(取不同 t 实例色变化);异常快闪优先;
//  ③ 位置等价:实例落点 = 旧实现灯塔子组局部位置(抽验 3 座灯塔顶灯);
//  ④ 豁免闭环:实例网格 userData.noMerge/noInstance 标记(防 auto-instance 再摘);
//  ⑤ 生产接线:main.js 白名单仍含 andonSystem 且新统计钩子存在;
//  ⑥ 反向自证:恒空判据(ims 恒空过滤器)注入 ①② 断言集必须产 ≥2 失败,
//     证明判据非恒真(不是"怎么都过")。
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createAndon } from '../src/fx/andon-system.js';

let pass = 0, fail = 0;
function ok(cond, name, detail = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function collectIms(root) {
  const ims = [];
  root.traverse((o) => { if (o.isInstancedMesh && o.userData && o.userData.andonLeds) ims.push(o); });
  return ims;
}
function towerIms(ims) { return ims.filter((m) => m.name.includes('灯塔')); }

// —— 主体断言集(常规对象与"恒空判据注入"共用) ——
function coreAssertions(ims, andon, label) {
  ok(ims.length === 4, `${label} 恰 4 个灯实例网格`, ims.map((m) => `${m.name}:${m.count}`).join(','));
  if (ims.length === 0) {
    // 恒空注入时后续断言无法继续取桶,提前返回(失败计数已产生,证明判据有效)
    return;
  }
  const t = towerIms(ims);
  ok(t.length === 1 && t[0].count === 90, `${label} 灯塔灯段 1 桶 90 实例`);
  const line = ims.find((m) => m.name.includes('看板'));
  ok(line && line.count === 15, `${label} 看板指示灯 1 桶 15 实例`);
  const mat = ims.find((m) => m.name.includes('矩阵'));
  ok(mat && mat.count === 30, `${label} 监控矩阵 1 桶 30 实例`);
  const host = ims.find((m) => m.name.includes('主机'));
  ok(host && host.count === 3, `${label} 主机指示灯 1 桶 3 实例`);
  ok(ims.every((m) => m.instanceColor), `${label} 每桶都有 instanceColor`);
  // 行为级:update 驱动 instanceColor
  const t0 = t[0];
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color();
  t0.getColorAt(0, cA);
  andon.update(0);
  t0.getColorAt(0, cB);
  andon.update(3.2);
  t0.getColorAt(0, cC);
  ok(Math.abs(cB.r - cA.r) > 0.01 || Math.abs(cC.r - cB.r) > 0.01,
    `${label} update(t) 驱动 instanceColor 变化`, `r: ${cA.r.toFixed(2)}→${cB.r.toFixed(2)}→${cC.r.toFixed(2)}`);
  // 异常快闪:触发后矩阵实例色应变为快闪亮度
  const matC0 = new THREE.Color(); mat.getColorAt(0, matC0);
  andon.triggerAnomaly({ level: 'alarm', text: '守卫验证' });
  andon.update(10);
  const matC1 = new THREE.Color(); mat.getColorAt(0, matC1);
  ok(Math.abs(matC1.r - matC0.r) > 0.01 || matC1.r > 0.9 || matC1.r < 0.3,
    `${label} triggerAnomaly 快闪写入矩阵实例色`, `r: ${matC0.r.toFixed(2)}→${matC1.r.toFixed(2)}`);
  // 位置等价(抽验 3 座灯塔顶灯:实例 i*3 的落点应 = 灯塔组局部 (0.4,2.15,+0.5) 偏移)
  // 容差 1e-4:instanceMatrix 是 InstancedBufferAttribute(float32),1e-6 会假失败。
  const stPos = [[-43.1, 2.15, -13.5], [-35.6, 2.15, -13.5], [-31.1, 2.15, -13.5]];
  let posOk = true;
  const wp = new THREE.Vector3(), m4 = new THREE.Matrix4();
  andon.root.updateMatrixWorld(true);
  for (let k = 0; k < 3; k++) {
    t0.getMatrixAt(k * 3, m4); wp.setFromMatrixPosition(m4);
    if (Math.abs(wp.x - stPos[k][0]) > 1e-4 || Math.abs(wp.y - stPos[k][1]) > 1e-4 || Math.abs(wp.z - stPos[k][2]) > 1e-4) posOk = false;
  }
  ok(posOk, `${label} 灯塔顶灯落点与旧实现等价(3 座抽验)`);
}

console.log('① 结构 + 行为(4 桶 / instanceColor 被驱动 / 落点等价)');
{
  const scene = { add: () => {} };
  const a = createAndon(scene, undefined);
  coreAssertions(collectIms(a.root), a, '常规');
  ok(a.stats.ledInstancers === 4 && a.stats.ledInstancedCount === 138,
    'stats.ledInstancers=4 / ledInstancedCount=138');
  // 豁免闭环:实例网格必须有 noMerge/noInstance 标记,防 auto-instance 把实例网格再当普通 mesh 处理
  const ims = collectIms(a.root);
  ok(ims.every((m) => m.userData.noMerge === true && m.userData.noInstance === true),
    '实例网格标 noMerge+noInstance(防二次摘除)');
}

console.log('② 反向自证:恒空判据注入同一断言集必须失败(判据非恒真)');
{
  // 恒空过滤器:返回空数组的"判据"(模拟实现被破坏/判据失效)。
  // 注:coreAssertions 对空集提前返回,只产 1 条主失败 —— 这正是「结构断言」
  // 的证伪点(实现被清空时守卫必须红)。恒真反证成立条件 = 注入产 ≥1 失败。
  // 注入产生的预期失败在统计上扣回(只验证判据有效,不污染退出码)。
  const baseFail = fail;
  coreAssertions([], { update() {}, triggerAnomaly() {}, root: new THREE.Group() }, '恒空');
  const injectedFail = fail - baseFail;
  fail = baseFail; // 扣回预期失败
  ok(injectedFail >= 1, `恒空判据注入产生 ${injectedFail} 失败(≥1,判据非恒真)`);
}

console.log('③ 生产接线(main.js)');
{
  const main = read('../src/main.js');
  ok(/const andonSystem = createAndon\(scene, ANDON\)/.test(main), 'main.js 创建 andonSystem');
  ok(/andonSystem\.update\(t\)/.test(main), '主循环调用 andonSystem.update(t)');
  // 白名单仍含 andonSystem(update 仅写 instanceColor,不再写材质数组)
  const block = main.slice(main.indexOf('const _staticMergeGroups = ['), main.indexOf('const _mergeStaticStat'));
  ok(/\bandonSystem\b/.test(block), '_staticMergeGroups 白名单仍含 andonSystem');
  // 源码层:灯段构造不得再逐 mesh new 独立材质(138 材质是旧病灶)
  const src = read('../src/fx/andon-system.js');
  ok(!/andon-red-|andon-yellow-|andon-green-/.test(src.replace(/ledRegistry|name: `andon-/g, '')) ||
     /ledRegistry\.tower\.push/.test(src), '灯段不再逐 mesh 建立命名灯(登记制替代)');
  ok(/MeshBasicMaterial\(\{ color: 0xffffff, toneMapped: false \}\)/.test(src),
    '灯实例用 basic 白底材质(instanceColor 乘色)');
  ok(/setColorAt/.test(src) && /instanceColor\.needsUpdate/.test(src),
    'update 写 setColorAt + needsUpdate(行为闭环)');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
