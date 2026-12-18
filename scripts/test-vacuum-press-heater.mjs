// scripts/test-vacuum-press-heater.mjs
// T-150 真空辊压机压辊加热/温度控制测试(配置契约 + 加热状态机纯函数 + 实例化)
import { VACPRESS } from '../src/config/equipment-config.js';

let passed = 0;
let failed = 0;
const fail = (m) => { console.error('  ✗ ' + m); failed++; };
const pass = (m) => { console.log('  ✓ ' + m); passed++; };

// ---------- ① 配置契约 ----------
console.log('① 配置契约:');
{
  const h = VACPRESS.heater;
  if (h && typeof h === 'object') pass('heater 段存在');
  else { fail('heater 段缺失'); }
  if (h && typeof h.enabled === 'boolean') pass('enabled 为布尔');
  else fail('enabled 非布尔');
  if (h && Number.isFinite(h.setpoint) && h.setpoint > 0) pass(`setpoint 正有限(${h.setpoint}℃)`);
  else fail('setpoint 非正或 NaN');
  if (h && Number.isInteger(h.zones) && h.zones >= 1) pass(`zones 整数 ≥1(${h.zones})`);
  else fail('zones 非整数或 <1');
  if (h && Number.isFinite(h.tubeR) && h.tubeR > 0) pass('tubeR 正有限');
  else fail('tubeR 非正');
  if (h && Number.isFinite(h.tubeLen) && h.tubeLen > 0) pass('tubeLen 正有限');
  else fail('tubeLen 非正');
  if (h && Number.isFinite(h.tubeGap) && h.tubeGap > 0) pass('tubeGap 正有限');
  else fail('tubeGap 非正');
  if (h && Number.isInteger(h.glowColor) && h.glowColor >= 0 && h.glowColor <= 0xffffff) pass('glowColor 合法 0x 范围');
  else fail('glowColor 超范围');
  if (h && Number.isFinite(h.glowIntensity) && h.glowIntensity > 0) pass('glowIntensity 正有限');
  else fail('glowIntensity 非正');
  if (h && Number.isFinite(h.offIntensity) && h.offIntensity >= 0) pass('offIntensity ≥0');
  else fail('offIntensity 异常');
  if (h && Number.isFinite(h.tempSpan) && h.tempSpan > 0) pass(`tempSpan 正有限(${h.tempSpan}℃)`);
  else fail('tempSpan 非正');
  // 加热管布局覆盖压辊往复工作区(±travelAmp)
  if (h && Number.isFinite(VACPRESS.idle.travelAmp) && VACPRESS.idle.travelAmp > 0) pass('travelAmp 正有限(覆盖压辊工作区)');
  else fail('travelAmp 异常');

  // S3-④ 压辊端加热环配置契约
  const rh = VACPRESS.rollerHeat;
  if (rh && typeof rh === 'object') pass('rollerHeat 段存在');
  else { fail('rollerHeat 段缺失'); }
  if (rh && rh.enabled === true) pass('rollerHeat.enabled=true(默认启用)');
  else fail('rollerHeat.enabled 非 true');
  if (rh && Number.isFinite(rh.setTemp) && rh.setTemp >= 70 && rh.setTemp <= 90) pass(`setTemp 预热区间 70~90℃(${rh.setTemp})`);
  else fail(`setTemp 不在预热区间 ${rh && rh.setTemp}`);
  if (rh && Number.isInteger(rh.glowColor) && rh.glowColor >= 0 && rh.glowColor <= 0xffffff) pass('glowColor 合法 0x 范围');
  else fail('glowColor 超范围');
  if (rh && Number.isFinite(rh.glowIntensity) && rh.glowIntensity > 0 && rh.glowIntensity <= 1) pass(`glowIntensity 0~1(${rh.glowIntensity})`);
  else fail('glowIntensity 异常');
  if (rh && Number.isFinite(rh.ringR) && rh.ringR > 0) pass(`ringR 正有限(${rh.ringR})`);
  else fail('ringR 异常');
  if (rh && rh.tempIndicator === true) pass('tempIndicator=true(辊侧温度牌)');
  else fail('tempIndicator 非 true');
}

// ---------- ② 加热状态机纯函数(零 THREE 依赖,node 可测) ----------
console.log('② 加热状态机纯函数:');
{
  // 动态 import(间接校验 pure function 不依赖 three 的导入失败)
  const mod = await import('../src/factory/equipment/vacuum-press.js');
  const fn = mod.vacpressHeaterState;
  if (typeof fn !== 'function') { fail('vacpressHeaterState 未导出'); }
  else {
    const s = fn(0, VACPRESS.heater);
    if (s.on === true) pass('enabled → on=true'); else fail('on 应为 true');
    if (s.glow > VACPRESS.heater.offIntensity - 1e-9 && s.glow <= VACPRESS.heater.glowIntensity + 1e-9) pass(`glow 在 [off, glowI] 区间(${s.glow.toFixed(3)})`);
    else fail(`glow 越界 ${s.glow}`);
    if (Math.abs(s.temp - VACPRESS.heater.setpoint) <= 2.5) pass(`temp ≈ setpoint±2(${s.temp.toFixed(2)})`);
    else fail(`temp 偏离设定 ${s.temp}`);
    if (s.level >= 0 && s.level <= 1) pass(`level 占量程比 0..1(${s.level.toFixed(3)})`);
    else fail(`level 越界 ${s.level}`);

    // 时间漂移后仍稳态(±2℃ 呼吸)
    const s2 = fn(123.4, VACPRESS.heater);
    if (Math.abs(s2.temp - VACPRESS.heater.setpoint) <= 2.5) pass('长时 t 仍稳态±2℃');
    else fail('长时 t 漂移过大');

    // 关闭态防御
    const off = fn(10, { ...VACPRESS.heater, enabled: false });
    if (off.on === false && off.glow === 0 && off.temp === 0) pass('enabled=false → on=false/glow=0/temp=0');
    else fail('关闭态未回退');

    // 缺失配置防御(零 NaN)
    const nil = fn(10, null);
    if (nil.on === false && Number.isFinite(nil.glow) && Number.isFinite(nil.temp) && nil.temp === 0) pass('null cfg → 关闭态零 NaN');
    else fail('null cfg 未安全回退');

    // NaN t 防御
    const nt = fn(NaN, VACPRESS.heater);
    if (Number.isFinite(nt.glow) && Number.isFinite(nt.temp)) pass('NaN t → 零 NaN');
    else fail('NaN t 产生 NaN');

    // setpoint=0 边界(level=0)
    const z = fn(0, { ...VACPRESS.heater, setpoint: 0 });
    if (z.level >= 0 && z.level <= 1) pass('setpoint=0 → level 仍约束 0..1');
    else fail('setpoint=0 level 越界');
  }
}

// ---------- ③ 实例化(浏览器/three 依赖:用 stub scene) ----------
console.log('③ 实例化(浏览器模拟):');
{
  let createVacuumPress;
  try {
    const mod = await import('../src/factory/equipment/vacuum-press.js');
    createVacuumPress = mod.createVacuumPress;
  } catch (e) {
    fail('import 失败: ' + e.message);
  }
  if (createVacuumPress) {
    const stubScene = { add: (obj) => { stubScene._root = obj; } };
    try {
      const ret = createVacuumPress(stubScene);
      const j = ret.joints;
      const expectTubes = VACPRESS.heater.zones * 2; // 上/下各 zones 根
      if (j.heaterTubes && j.heaterTubes.length === expectTubes) pass(`heaterTubes 数量 = zones×2 = ${expectTubes}`);
      else fail(`heaterTubes 数量 ${j.heaterTubes ? j.heaterTubes.length : '缺失'} ≠ ${expectTubes}`);
      if (j.heaterNeedle) pass('heaterNeedle 指针存在');
      else fail('heaterNeedle 缺失');
      if (j.heaterDial) pass('heaterDial 表盘存在');
      else fail('heaterDial 缺失');
      if (j.heaterGlowMat) pass('heaterGlowMat 共享炽热材质存在');
      else fail('heaterGlowMat 缺失');
      if (j.heaterGroup && j.heaterGroup.name === '压辊加热段(红外石英管)') pass('heaterGroup 命名节点正确');
      else fail('heaterGroup 命名缺失');
      // S3-④ 压辊端加热环实例化
      if (j.rollerHeatMat) pass('rollerHeatMat 共享炽热材质存在');
      else fail('rollerHeatMat 缺失');
      if (j.rollerHeatRings && j.rollerHeatRings.length === 2) pass('rollerHeatRings 数量 = 2(辊两端)');
      else fail(`rollerHeatRings 数量 ${j.rollerHeatRings ? j.rollerHeatRings.length : '缺失'} ≠ 2`);
      if (j.rollerHeatRings && j.rollerHeatRings.every((m) => m.name === '压辊端加热环')) pass('加热环命名正确');
      else fail('加热环命名缺失');
      // 加热环坐标有限 + 位于辊端外侧(z 接近 ±(len/2))
      const ringsFinite = j.rollerHeatRings.every((m) => Number.isFinite(m.position.x) && Number.isFinite(m.position.y) && Number.isFinite(m.position.z));
      if (ringsFinite) pass('加热环坐标全部有限(无 NaN)');
      else fail('加热环坐标含 NaN');
      const zAbs = j.rollerHeatRings.map((m) => Math.abs(m.position.z));
      if (zAbs.every((z) => Math.abs(z - (VACPRESS.roller.len / 2 - 0.06)) < 1e-6)) pass('加热环位于辊端外侧(±(len/2-0.06))');
      else fail(`加热环 z 偏离辊端(${zAbs.map((z) => z.toFixed(3)).join(',')})`);
      // 加热管坐标有限(无 NaN)
      const allFinite = j.heaterTubes.every((m) => Number.isFinite(m.position.x) && Number.isFinite(m.position.y) && Number.isFinite(m.position.z));
      if (allFinite) pass('加热管坐标全部有限(无 NaN)');
      else fail('加热管坐标含 NaN');
      // 上管在压辊抬升顶面之上,下管在台面之下(不碰撞)
      const topTubes = j.heaterTubes.filter((m) => m.name === '上红外加热管');
      const botTubes = j.heaterTubes.filter((m) => m.name === '下红外加热管');
      if (topTubes.length === VACPRESS.heater.zones && botTubes.length === VACPRESS.heater.zones) pass('上/下加热管各 zones 根');
      else fail(`上下管数量不均(上${topTubes.length}/下${botTubes.length})`);
      if (topTubes.every((m) => m.position.y > VACPRESS.roller.baseY) ) pass('上加热管高于压辊抬升位(不碰撞)');
      else fail('上加热管与压辊碰撞风险');
      // 复核修正(2026-12-18): 比管心抓不到 2mm 穿模, 改比包围盒上缘 < 台面底(topY - t)
      const platenBottom = VACPRESS.platen.topY - VACPRESS.platen.t;
      if (botTubes.every((m) => { m.updateMatrixWorld(true); m.geometry.computeBoundingBox(); return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).max.y < platenBottom; })) pass('下加热管低于台面(不碰撞)');
      else fail('下加热管与台面碰撞风险');
    } catch (e) {
      fail('实例化抛错: ' + e.message);
    }
  }
}

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
process.exit(failed === 0 ? 0 : 1);
