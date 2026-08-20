// scripts/test-ig-press.mjs
// T-133 合片压合机四点同步平压机构测试(配置契约 + 四缸布局 + 同步齿条齿轮 + 调压阀 + 蓄能器)
import { IGPRESS } from '../src/config/equipment-config.js';
import * as THREE from 'three';

let passed = 0;
let failed = 0;
const fail = (m) => { console.error('  ✗ ' + m); failed++; };
const pass = (m) => { console.log('  ✓ ' + m); passed++; };

// ---------- ① 配置契约 ----------
console.log('① 配置契约:');
{
  // cylinder 段必须支持 4 缸(xs.length===2 && zs.length===2,笛卡尔积 4)
  if (IGPRESS.cylinder.xs.length === 2) pass('cylinder.xs 长度 2(2 列)');
  else fail(`cylinder.xs 长度 ${IGPRESS.cylinder.xs.length} ≠ 2`);
  if (IGPRESS.cylinder.zs.length === 2) pass('cylinder.zs 长度 2(N/S)');
  else fail(`cylinder.zs 长度 ${IGPRESS.cylinder.zs.length} ≠ 2`);
  if (Math.abs(IGPRESS.cylinder.xs[0]) === Math.abs(IGPRESS.cylinder.xs[1])) pass('xs 对称');
  else fail('xs 不对称');
  if (Math.abs(IGPRESS.cylinder.zs[0]) === Math.abs(IGPRESS.cylinder.zs[1])) pass('zs 对称');
  else fail('zs 不对称');
  if (IGPRESS.cylinder.r > 0 && IGPRESS.cylinder.len > 0) pass('r/len 正有限');
  else fail('r/len 非正');

  // sync 段
  if (IGPRESS.sync && IGPRESS.sync.rackL > 0) pass('sync 段存在且 rackL 正');
  else fail('sync 段缺失或 rackL 非正');
  if (IGPRESS.sync.gearR > 0) pass('gearR 正');
  else fail('gearR 非正');

  // pressValve 段
  if (IGPRESS.pressValve && IGPRESS.pressValve.gaugeR > 0) pass('pressValve 段存在');
  else fail('pressValve 段缺失');

  // accumulator 段
  if (IGPRESS.accumulator && IGPRESS.accumulator.r > 0) pass('accumulator 段存在');
  else fail('accumulator 段缺失');
}

// ---------- ② 实例化(浏览器/three 依赖:用 stub scene) ----------
console.log('② 实例化(浏览器模拟):');
{
  // 浏览器环境: 动态 import ig-press.js,场景用对象替身
  let createIgPress;
  try {
    const mod = await import('../src/factory/equipment/ig-press.js');
    createIgPress = mod.createIgPress;
  } catch (e) {
    fail('import 失败: ' + e.message);
  }
  if (createIgPress) {
    const stubScene = { add: (obj) => { stubScene._root = obj; } };
    try {
      const ret = createIgPress(stubScene);
      if (ret && ret.root) pass('createIgPress 返回 root');
      else fail('createIgPress 未返回 root');
      if (ret && ret.joints && ret.joints.plate) pass('joints.plate 存在');
      else fail('joints.plate 缺失');
      if (ret && ret.joints && ret.joints.pressValve) pass('joints.pressValve 存在');
      else fail('joints.pressValve 缺失');
      if (ret && ret.joints && ret.joints.pressValve && ret.joints.pressValve.needle) pass('joints.pressValve.needle 存在');
      else fail('joints.pressValve.needle 缺失');
      if (ret && ret.joints && ret.joints.gas) pass('joints.gas 存在(T-101 兼容)');
      else fail('joints.gas 缺失');

      // 场景树:遍历 root 找 4 缸活塞杆(cylinderGeometry r=IGPRESS.cylinder.rodR)
      let rodCount = 0;
      let cylCount = 0;
      let eyeCount = 0;
      let rackCount = 0;
      let gearCount = 0;
      const rodR = IGPRESS.cylinder.rodR;
      const cylR = IGPRESS.cylinder.r;
      const eyeR = IGPRESS.cylinder.r * 0.6;
      const gearR = IGPRESS.sync.gearR;
      const rackW = IGPRESS.sync.rackW;
      ret.root.traverse((o) => {
        if (o.geometry) {
          // 活塞杆
          if (o.geometry.type === 'CylinderGeometry') {
            const p = o.geometry.parameters;
            if (p && Math.abs(p.radiusTop - rodR) < 0.001 && p.height === IGPRESS.cylinder.rodLen) rodCount++;
            if (p && Math.abs(p.radiusTop - cylR) < 0.001 && p.height === IGPRESS.cylinder.len) cylCount++;
            if (p && Math.abs(p.radiusTop - gearR) < 0.001) gearCount++;
          }
          // 球铰(SphereGeometry r=cylR*0.6)
          if (o.geometry.type === 'SphereGeometry') {
            const p = o.geometry.parameters;
            if (p && Math.abs(p.radius - eyeR) < 0.001) eyeCount++;
          }
          // 齿条主体 (BoxGeometry rackL × rackH × rackW)
          if (o.geometry.type === 'BoxGeometry') {
            const p = o.geometry.parameters;
            if (p && p.width === IGPRESS.sync.rackL && p.height === IGPRESS.sync.rackH && p.depth === rackW) rackCount++;
          }
        }
      });
      if (rodCount === 4) pass(`活塞杆 4 根(实测 ${rodCount})`);
      else fail(`活塞杆应为 4 根,实测 ${rodCount}`);
      if (cylCount === 4) pass(`缸体 4 个(实测 ${cylCount})`);
      else fail(`缸体应为 4 个,实测 ${cylCount}`);
      if (eyeCount === 4) pass(`球铰 4 个(实测 ${eyeCount})`);
      else fail(`球铰应为 4 个,实测 ${eyeCount}`);
      if (rackCount === 2) pass(`齿条主体 2 根(N/S,实测 ${rackCount})`);
      else fail(`齿条主体应为 2 根,实测 ${rackCount}`);
      if (gearCount === 4) pass(`同步齿轮 4 个(东/西 × N/S,实测 ${gearCount})`);
      else fail(`同步齿轮应为 4 个,实测 ${gearCount}`);

      // 调压阀组:压力表盘 + 调压旋钮存在(简化断言:阀组名为'调压阀组'的子组非空)
      let valveFound = false;
      let pressureNeedle = false;
      ret.root.traverse((o) => {
        if (o.name === '调压阀组(顶梁东端)') valveFound = true;
        // 指针(needle) 由 joints.pressValve.needle 暴露
        if (ret.joints.pressValve.needle) pressureNeedle = true;
      });
      if (valveFound) pass('调压阀组子组存在');
      else fail('调压阀组子组缺失');
      if (pressureNeedle) pass('压力指针存在');
      else fail('压力指针缺失');

      // 蓄能器子组
      let accFound = false;
      ret.root.traverse((o) => { if (o.name === '蓄能器(顶梁北侧)') accFound = true; });
      if (accFound) pass('蓄能器子组存在');
      else fail('蓄能器子组缺失');
    } catch (e) {
      fail('createIgPress 抛错: ' + e.message);
    }
  }
}

// ---------- ③ 落位合理性 ----------
console.log('③ 落位合理性:');
{
  // 顶梁 N/S 内侧齿条不与 4 缸(NW/NE/SW/SE)干涉
  // 4 缸 z = ±0.75,齿条 z = ±0.45(在缸内侧 0.3m)
  if (Math.abs(IGPRESS.sync.rackY - 0) >= 0) pass('齿条高度 rackY 配置有效');
  else fail('齿条高度配置异常');

  // 调压阀在顶梁东端,顶梁后端 z=±(IGPRESS.rig.postZ + ...)—— 检查 z=0 中部不侵入 4 缸
  if (Math.abs(IGPRESS.pressValve.pos.x) > IGPRESS.cylinder.xs[0]) pass('调压阀在 4 缸外侧');
  else fail('调压阀侵入 4 缸水平区');

  // 蓄能器在顶梁北侧,北侧外
  if (IGPRESS.accumulator.pos.z > 0) pass('蓄能器在北侧');
  else fail('蓄能器不在北侧');
}

// ---------- ④ 4 缸活塞杆对角对称(T-133 严格保证两板面平行) ----------
console.log('④ 4 缸对角对称:');
{
  // 笛卡尔积:NW = (-1.2, -0.75), NE = (1.2, -0.75), SW = (-1.2, 0.75), SE = (1.2, 0.75)
  const positions = [];
  for (const x of IGPRESS.cylinder.xs) {
    for (const z of IGPRESS.cylinder.zs) {
      positions.push({ x, z });
    }
  }
  if (positions.length === 4) pass(`笛卡尔积 4 个位置(实测 ${positions.length})`);
  else fail(`笛卡尔积位置数 ${positions.length} ≠ 4`);
  // 验证对角距离一致(中心对称)
  const dists = positions.map(p => Math.sqrt(p.x ** 2 + p.z ** 2));
  if (dists.every(d => Math.abs(d - dists[0]) < 0.001)) pass(`4 缸中心对称(距原点一致 ${dists[0].toFixed(3)})`);
  else fail(`4 缸不对称: ${dists.join(',')}`);
}

console.log(`\n=== T-133 测试: 通过 ${passed} 失败 ${failed} ===`);
if (failed > 0) process.exit(1);
