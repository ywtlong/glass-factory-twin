// T-098 磨边联线自动下片台冒烟测试(node 直跑):配置契约 + downCycle 节拍纯函数
// 用法:node scripts/test-edge-down.mjs(纯逻辑零 THREE,无需构建)
import { EDGEDOWN } from '../src/config/equipment-config.js';
import { downCycle } from '../src/factory/equipment/edge-down.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① EDGEDOWN 配置契约(落位/尺寸/关节语义)');
{
  ok(Number.isFinite(EDGEDOWN.pos.x) && Number.isFinite(EDGEDOWN.pos.z), `落位有限(${EDGEDOWN.pos.x},${EDGEDOWN.pos.z})`);
  // 落位:清洗机东端 -24 → 本台西端 -24.35 直接贴接(玻璃沿 X 直接进入)
  ok(EDGEDOWN.pos.x - EDGEDOWN.frame.len / 2 <= -24, `西端 ${EDGEDOWN.pos.x - EDGEDOWN.frame.len / 2} ≤ 清洗机东端 -24 贴接无空档`);
  ok(Math.abs(EDGEDOWN.pos.z - 4) < 0.01, `与磨边线同 Z(4)`);
  ok(EDGEDOWN.frame.topY === 0.92, `台面高 0.92 与其他产线等高流转`);
  ok(EDGEDOWN.conveyor.rollerCount === 9, `9 辊道(承接清洗机出料)`);
  ok(EDGEDOWN.manipulator.rows * EDGEDOWN.manipulator.cols === 6, `真空吸盘 2×3 阵列`);
  ok(EDGEDOWN.manipulator.armMax > 0 && EDGEDOWN.manipulator.armMax < Math.PI / 2, `悬臂摆角 armMax 界内(${EDGEDOWN.manipulator.armMax})`);
  ok(EDGEDOWN.rack.count >= 1, `A 架竖立玻璃暂存 ≥1`);
  ok(Array.isArray(EDGEDOWN.cabinet.tower) && EDGEDOWN.cabinet.tower.length === 3, `三色信号灯齐备`);
}

console.log('② downCycle 节拍纯函数(相位/驱动量单调边界)');
{
  // 关键相位采样:feedF 0.28 / riseF 0.5 / swingF 0.72 / dropF 0.88
  const c0 = downCycle(0);
  ok(c0.feed === 0 && c0.rise === 0 && c0.swing === 0 && c0.drop === 1, `t=0:送片起点(feed 0/rise 0/swing 0/drop 1 低位待命)`);
  const cMid = downCycle(EDGEDOWN.idle.cycleDur * 0.14); // 送片中段
  ok(cMid.feed > 0 && cMid.feed < 1, `送片中段 feed ∈ (0,1)(${cMid.feed})`);
  const cRise = downCycle(EDGEDOWN.idle.cycleDur * 0.39); // 抬升翻转中段
  ok(cRise.rise > 0 && cRise.rise < 1 && cRise.feed === 1, `抬升翻转中段 rise ∈ (0,1) 且送片完成(${cRise.rise})`);
  const cSwing = downCycle(EDGEDOWN.idle.cycleDur * 0.61); // 摆架中段
  ok(cSwing.swing > 0 && cSwing.swing < 1 && cSwing.rise === 1, `摆架中段 swing ∈ (0,1) 且抬升完成(${cSwing.swing})`);
  const cDrop = downCycle(EDGEDOWN.idle.cycleDur * 0.8); // 放片中段
  ok(cDrop.drop > 0 && cDrop.drop < 1 && cDrop.swing === 1, `放片中段 drop ∈ (0,1) 且摆架完成(${cDrop.drop})`);
  const cEnd = downCycle(EDGEDOWN.idle.cycleDur); // 整周期回位
  ok(Math.abs(cEnd.feed - 0) < 1e-6 && Math.abs(cEnd.phase - 0) < 1e-6, `整周期回位到起点(phase 0,feed 0)`);
  // 全周期单调性:驱动量均在 [0,1]
  for (let i = 0; i <= 40; i++) {
    const c = downCycle(EDGEDOWN.idle.cycleDur * i / 40);
    ok(c.feed >= 0 && c.feed <= 1 && c.rise >= 0 && c.rise <= 1 && c.swing >= 0 && c.swing <= 1 && c.drop >= 0 && c.drop <= 1, `采样 ${i}/40 全部驱动量界内`);
    if (c.feed < 0 || c.feed > 1 || c.rise < 0 || c.rise > 1 || c.swing < 0 || c.swing > 1 || c.drop < 0 || c.drop > 1) break;
  }
}

console.log('③ downCycle 非法配置防御(零 NaN)');
{
  const r1 = downCycle(NaN);
  ok(Number.isFinite(r1.feed) && Number.isFinite(r1.rise) && Number.isFinite(r1.phase), `t=NaN 零 NaN(全部有限)`);
  const r2 = downCycle(3, { cycleDur: 0 });
  ok(Number.isFinite(r2.phase) && r2.phase >= 0 && r2.phase < 1, `cycleDur=0 回退默认周期`);
  const r3 = downCycle(3, { cycleDur: -5 });
  ok(Number.isFinite(r3.phase) && r3.phase >= 0 && r3.phase < 1, `cycleDur=-5 回退默认周期`);
  const r4 = downCycle(3, { cycleDur: 6, feedF: 0, riseF: 0, swingF: 0, dropF: 0 });
  ok(Number.isFinite(r4.feed) && Number.isFinite(r4.rise) && Number.isFinite(r4.swing) && Number.isFinite(r4.drop), `段比例全 0 回退默认(逐字段防御)`);
  const r5 = downCycle(Infinity);
  ok(Number.isFinite(r5.phase) && r5.phase >= 0, `t=Infinity 零 NaN`);
  const r6 = downCycle(3, { cycleDur: undefined });
  ok(Number.isFinite(r6.phase), `cycleDur=undefined 回退默认(残缺 idle 防御)`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
