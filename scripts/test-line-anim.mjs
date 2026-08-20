// 中空/夹胶工艺动画冒烟测试(T-041):纯逻辑模块 line-anim.js 的单元验证
// 用法:node scripts/test-line-anim.mjs(node 直接跑,零 THREE 依赖)
// 覆盖:① lineSlot 工位分配边界 ② pressStroke 压板节拍 ③ glueTrace 打胶轨迹
//      ④ rollPath 压辊往复 ⑤ gasPhase 充气板压节拍 ⑥ 配置一致性
import { lineSlot, pressStroke, glueTrace, rollPath, gasPhase } from '../src/simulation/line-anim.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① lineSlot 工位分配(INSULATING 中空 12s:igpress 4.8 → glue 7.2)');
{
  const L = (t) => lineSlot('INSULATING', t, SIM);
  const s0 = L(0);
  ok(s0 && s0.station === 'igpress' && near(s0.progress, 0), `t=0 → igpress/0(实际 ${JSON.stringify(s0)})`);
  const s1 = L(2.4);
  ok(s1 && s1.station === 'igpress' && near(s1.progress, 0.5), `t=2.4 → igpress/0.5(实际 ${JSON.stringify(s1)})`);
  const s2 = L(4.799);
  ok(s2 && s2.station === 'igpress' && s2.progress > 0.99, `t=4.799 → igpress 末段(progress ${s2.progress})`);
  const s3 = L(4.8);
  ok(s3 && s3.station === 'glue' && near(s3.progress, 0), `t=4.8 → 切到 glue/0(实际 ${JSON.stringify(s3)})`);
  const s4 = L(9.6);
  ok(s4 && s4.station === 'glue' && near(s4.progress, 2 / 3, 1e-6), `t=9.6 → glue/0.667(实际 ${JSON.stringify(s4)})`);
  const s5 = L(11.999);
  ok(s5 && s5.station === 'glue' && s5.progress > 0.99, `t=11.999 → glue 末段(progress ${s5.progress})`);
  const s6 = L(12);
  ok(s6 && s6.station === 'glue' && near(s6.progress, 1), `t=12 → 兜底 glue/1(实际 ${JSON.stringify(s6)})`);
  // 负值/越界钳制
  const s7 = L(-1);
  ok(s7 && s7.station === 'igpress' && near(s7.progress, 0), `t=-1 → 钳制 igpress/0(实际 ${JSON.stringify(s7)})`);
}

console.log('① lineSlot 工位分配(LAMINATING 夹胶 14s:lamroom 5.6 → vacpress 8.4)');
{
  const L = (t) => lineSlot('LAMINATING', t, SIM);
  const s0 = L(0);
  ok(s0 && s0.station === 'lamroom' && near(s0.progress, 0), `t=0 → lamroom/0(实际 ${JSON.stringify(s0)})`);
  const s1 = L(5.6);
  ok(s1 && s1.station === 'vacpress' && near(s1.progress, 0), `t=5.6 → 切到 vacpress/0(实际 ${JSON.stringify(s1)})`);
  const s2 = L(14);
  ok(s2 && s2.station === 'vacpress' && near(s2.progress, 1), `t=14 → 兜底 vacpress/1(实际 ${JSON.stringify(s2)})`);
}

console.log('① lineSlot 其他状态 → null');
{
  ok(lineSlot('CUTTING', 3, SIM) === null, 'CUTTING → null');
  ok(lineSlot('FINISHED', 3, SIM) === null, 'FINISHED → null');
  ok(lineSlot('XXX', 3, SIM) === null, '未知状态 → null');
}

console.log('② pressStroke 压板节拍(下压 0.3 / 保压 0.4 / 抬起 0.3)');
{
  const P = (p) => pressStroke(p, SIM);
  ok(near(P(0), 0), 'p=0 → 0(抬起位)');
  ok(near(P(0.15), 0.5, 1e-9), 'p=0.15 → 0.5(下压中)');
  ok(near(P(0.3), 1), 'p=0.3 → 1(全压)');
  ok(near(P(0.5), 1), 'p=0.5 → 1(保压中)');
  ok(near(P(0.7), 1), 'p=0.7 → 1(保压末)');
  ok(near(P(0.85), 0.5, 1e-9), 'p=0.85 → 0.5(抬起中)');
  ok(near(P(1), 0), 'p=1 → 0(回到抬起位)');
  // 分段单调性:下压段单调增、保压恒 1、抬起段单调减
  let mono = true;
  let prev = -1;
  for (let i = 0; i <= 30; i++) {
    const v = pressStroke(i / 100, SIM);
    if (i <= 30 && i >= 1) { if (v < prev - 1e-9) mono = false; }
    prev = v;
  }
  ok(mono, '下压段(0~0.3)单调不减');
  mono = true;
  prev = 2;
  for (let i = 70; i <= 100; i++) {
    const v = pressStroke(i / 100, SIM);
    if (i > 70 && v > prev + 1e-9) mono = false;
    prev = v;
  }
  ok(mono, '抬起段(0.7~1)单调不增');
}

console.log('③ glueTrace 打胶矩形轨迹(下→右→上→左,半程 0.75×0.55)');
{
  const T = (p) => glueTrace(p, SIM);
  const b = SIM.lines.trace;
  const t0 = T(0);
  ok(near(t0.gx, -b.baseX) && near(t0.hz, b.baseZ), `p=0 → 左下角 ${JSON.stringify(t0)}`);
  const t1 = T(0.25);
  ok(near(t1.gx, b.baseX) && near(t1.hz, b.baseZ), `p=0.25 → 右下角(下边→右边切换) ${JSON.stringify(t1)}`);
  const t2 = T(0.5);
  ok(near(t2.gx, b.baseX) && near(t2.hz, -b.baseZ), `p=0.5 → 右上角(右边→上边切换) ${JSON.stringify(t2)}`);
  const t3 = T(0.625);
  ok(near(t3.gx, 0) && near(t3.hz, -b.baseZ), `p=0.625 → 上边中点 ${JSON.stringify(t3)}`);
  const t4 = T(1);
  ok(near(t4.gx, -b.baseX) && near(t4.hz, b.baseZ), `p=1 → 闭环回到左下角 ${JSON.stringify(t4)}`);
  // 全程范围不超矩形
  let inRange = true;
  for (let i = 0; i <= 100; i++) {
    const { gx, hz } = glueTrace(i / 100, SIM);
    if (gx < -b.baseX - 1e-9 || gx > b.baseX + 1e-9 || hz < -b.baseZ - 1e-9 || hz > b.baseZ + 1e-9) inRange = false;
  }
  ok(inRange, '全程 gx/hz 不超矩形范围');
}

console.log('④ rollPath 压辊往复(行程 1.7 / 抬升 0.22 / 基准 1.5 / 2 个来回)');
{
  const R = (p) => rollPath(p, SIM);
  const r = SIM.lines.roll;
  const r0 = R(0);
  ok(near(r0.x, 0) && near(r0.y, r.baseY - r.liftAmp), `p=0 → 中部下压 ${JSON.stringify(r0)}`);
  const r1 = R(0.125);
  ok(near(r1.x, r.travelAmp, 1e-6) && near(r1.y, r.baseY, 1e-6), `p=0.125 → 端点抬升 ${JSON.stringify(r1)}`);
  const r2 = R(0.375);
  ok(near(r2.x, -r.travelAmp, 1e-6) && near(r2.y, r.baseY, 1e-6), `p=0.375 → 反向端点抬升 ${JSON.stringify(r2)}`);
  const r3 = R(0.5);
  ok(near(r3.x, 0, 1e-6), `p=0.5 → 回到中部(1 个来回) ${JSON.stringify(r3)}`);
  const r4 = R(1);
  ok(near(r4.x, 0, 1e-6) && near(r4.y, r.baseY - r.liftAmp, 1e-6), `p=1 → 完成 2 个来回回原位 ${JSON.stringify(r4)}`);
  // 范围不超行程、端点高于中部(抬升语义)
  let inRange = true;
  let liftSem = true;
  for (let i = 0; i <= 200; i++) {
    const { x, y } = rollPath(i / 200, SIM);
    if (x < -r.travelAmp - 1e-9 || x > r.travelAmp + 1e-9) inRange = false;
    if (y < r.baseY - r.liftAmp - 1e-9 || y > r.baseY + 1e-9) liftSem = false;
  }
  ok(inRange, 'x 全程不超行程');
  ok(liftSem, 'y 全程在 [基准-抬升, 基准] 内(抬升语义)');
}

console.log('⑤ gasPhase 充气板压节拍(保压段中后部充氩气,压合到位才充)');
{
  const G = (p) => gasPhase(p, SIM);
  const pr = SIM.lines.press;
  const start = pr.down + pr.hold * 0.2; // 0.38
  const end = pr.down + pr.hold * 0.95; // 0.68
  ok(near(G(0), 0), 'p=0 → 0(未充)');
  ok(near(G(pr.down), 0), 'p=down(下压完成点) → 0(压合到位前不充)');
  ok(near(G(start), 0), `p=start(${start.toFixed(2)}) → 0(起充点)`);
  const mid = (start + end) / 2;
  const gMid = G(mid);
  ok(gMid > 0.4 && gMid < 0.6, `p=mid(${mid.toFixed(2)}) → 0.5 附近(实际 ${gMid.toFixed(3)})`);
  ok(near(G(end), 1), `p=end(${end.toFixed(2)}) → 1(充满)`);
  ok(near(G(0.9), 1), 'p=0.9(抬起段) → 1(已充满)');
  ok(near(G(1), 1), 'p=1 → 1');
  ok(near(G(-1), 0), 'p=-1(非法) → 0 不抛错');
  // 窗口内单调不减(慢启动 → 快速 → 渐稳,全程无回落)
  let mono = true;
  let prev = -1;
  for (let i = 0; i <= 200; i++) {
    const v = gasPhase(i / 200, SIM);
    if (v < prev - 1e-9) mono = false;
    prev = v;
  }
  ok(mono, '全程单调不减(充气无回退)');
  // 与 pressStroke 联动语义:充气"进行中"仅在保压段(全压)内发生
  // (已充满后进入抬起段 = 充气完成的正常收尾,不在此列)
  const P = (p) => pressStroke(p, SIM);
  let gasInPress = true;
  for (let i = 0; i <= 200; i++) {
    const p = i / 200;
    const g = gasPhase(p, SIM);
    if (g > 0.02 && g < 0.999 && P(p) < 0.999) gasInPress = false; // 充气进行中压板必在全压位
  }
  ok(gasInPress, '充气进行中仅在压板全压(保压)位发生(充气 = 压合到位后)');
}

console.log('⑥ 配置一致性(工位时长 = 阶段时长 / 节拍比例和 = 1)');
{
  const ins = SIM.lines.insul.stations.reduce((a, s) => a + s.dur, 0);
  const lam = SIM.lines.lamin.stations.reduce((a, s) => a + s.dur, 0);
  ok(ins === SIM.stageDuration.INSULATING, `中空工位时长和 ${ins} = INSULATING ${SIM.stageDuration.INSULATING}`);
  ok(lam === SIM.stageDuration.LAMINATING, `夹胶工位时长和 ${lam} = LAMINATING ${SIM.stageDuration.LAMINATING}`);
  const pr = SIM.lines.press;
  ok(near(pr.down + pr.hold + pr.up, 1), `压板节拍比例和 ${pr.down + pr.hold + pr.up} = 1`);
  ok(SIM.lines.roll.baseY === 1.5 && SIM.lines.roll.liftAmp === 0.22, '压辊参数与 VACPRESS.roller 一致(baseY 1.5 / liftAmp 0.22)');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
