// A5 人因与安全联锁断言(node scripts/test-a5-interlock.mjs)
// 目标(A5):**班制 × 人员 × 安全装置的动作一致性** —— 急停时"玻璃冻结 + 人员停手 +
//   操作站按钮按下"三者协同,不再出现"报警说停机、工人还在干活、按钮没按下"的矛盾。
// 覆盖:急停→人员停手 / 急停→按钮按下态 / main.js 联锁接线 / 班次联动链
import { createPushButtonStation } from '../src/factory/equipment/operator-console.js';
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

console.log('① 急停 → 人员停止作业(A5-1)');
{
  ok(
    /setLinkedActivity\(_lineHeld \? \{\} : st\.perState\)/.test(mainSrc),
    '停机期传**空活动度**(人员回待机姿态,不再作业)'
  );
  ok(/estopDown \|\| s\.jamHold/.test(mainSrc), '停机判据含**急停 + 堵片**两类');
  ok(/glassFlow\.update\(_lineHeld \? 0 : delta\)/.test(mainSrc), '停机期玻璃流转冻结(既有 A2-1,与人员停手一致)');
}

console.log('② 急停 → 操作站按钮"按下态"(A5-2)');
{
  const g = createPushButtonStation({
    stationH: 1.2,
    estopColor: 0xd93a2f,
    btnRunColor: 0x2ecc71,
    btnStopColor: 0xd93a2f,
    label: 'T',
  });
  ok(typeof g.setEstopPressed === 'function', '按钮站暴露 setEstopPressed(以 Group 方法挂载,不改返回类型)');
  const cyl = [];
  g.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry') cyl.push(o);
  });
  const z0 = cyl.map((o) => o.position.z);
  g.setEstopPressed(true);
  const moved = cyl.map((o, i) => o.position.z - z0[i]).filter((d) => Math.abs(d) > 1e-6);
  ok(moved.length === 1 && moved[0] < 0, `按下时**唯一**构件下沉(${moved[0]?.toFixed(3)} m)`);
  g.setEstopPressed(false);
  ok(cyl.every((o, i) => Math.abs(o.position.z - z0[i]) < 1e-9), '复位后**弹回原位**(对应 ISO 13850 手动复位语义)');
}

console.log('③ main.js 联锁接线');
{
  ok(/function syncEstopButtons/.test(mainSrc), 'syncEstopButtons 已定义');
  ok(/syncEstopButtons\(_lineHeld\)/.test(mainSrc), '主循环按 `_lineHeld` 同步按钮态(与冻结/停手同源)');
  ok(/_estopBtnState === pressed/.test(mainSrc), '状态未变提前返回(**每帧零开销**)');
  ok(/typeof o\.setEstopPressed === 'function'/.test(mainSrc), '按 Group 方法特征收集操作站(**不侵入 23+ 设备模块**)');
}

console.log('④ 班次联动链完整(既有能力,纳入 A5 一致性检查)');
{
  const chain = [
    ['人员可见性', /workerSystem\.setShiftVisibility\(shiftSnap\.workerMul\)/],
    ['AGV 速度', /agvNav\d?\.setSpeedMul\(shiftSnap\.agvMul\)/],
    ['照明', /applyShiftLightMul\(shiftSnap\.lightMul\)/],
    ['能耗基准', /setEnergyBaseMul\(shiftSnap\.energyBaseMul\)/],
    ['交班报警', /班次交接/],
  ];
  chain.forEach(([name, re]) => ok(re.test(mainSrc), `班次 → ${name} 已联动`));
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
