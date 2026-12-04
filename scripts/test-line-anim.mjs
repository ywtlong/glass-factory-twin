// 中空/夹胶工艺动画冒烟测试(T-041):纯逻辑模块 line-anim.js 的单元验证
// 用法:node scripts/test-line-anim.mjs(node 直接跑,零 THREE 依赖)
// 覆盖:① lineSlot 工位分配边界 ② pressStroke 压板节拍 ③ glueTrace 打胶轨迹
//      ④ rollPath 压辊往复 ⑤ gasPhase 充气板压节拍 ⑥ 配置一致性
import { lineSlot, pressStroke, glueTrace, rollPath, gasPhase, linePose } from '../src/simulation/line-anim.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① lineSlot 工位分配(A2 第 5 轮:中空全线 8 站 24s;两大工艺站节拍保真)');
{
  const L = (t) => lineSlot('INSULATING', t, SIM);
  const sts = SIM.lines.insul.stations; // 8 站 [defilm..glue]
  const starts = []; // 各站起始时刻
  let acc = 0;
  for (const st of sts) { starts.push(acc); acc += st.dur; }
  // ①a 西半段通过式 6 站(0 ~ 6.2s):除膜→立洗→灯检→铝框装配→丁基胶
  const west = sts.slice(0, 5); // 前 5 站(defilm..butylcoat)
  west.forEach((st, i) => {
    const t = starts[i] + st.dur / 2;
    const s = L(t);
    ok(s && s.station === st.key, `t=${t} → ${st.key}(实际 ${s && s.station})`);
  });
  // ①b 两大工艺站保真:igpress(6.2~11.0s)、glue 7.2s(12.0~19.2s)
  const sG = L(6.2);
  ok(sG && sG.station === 'igpress' && near(sG.progress, 0), `t=6.2 → igpress/0(实际 ${JSON.stringify(sG)})`);
  const s1 = L(2.4 + 6.2); // igpress 中段
  ok(s1 && s1.station === 'igpress' && near(s1.progress, 0.5), `t=8.6 → igpress/0.5(实际 ${JSON.stringify(s1)})`);
  const s3 = L(12.0);
  ok(s3 && s3.station === 'glue' && near(s3.progress, 0), `t=12.0 → 切到 glue/0(实际 ${JSON.stringify(s3)})`);
  const s4 = L(12.0 + 4.8);
  ok(s4 && s4.station === 'glue' && near(s4.progress, 2 / 3, 1e-6), `t=16.8 → glue/0.667(实际 ${JSON.stringify(s4)})`);
  const s5 = L(19.199);
  ok(s5 && s5.station === 'glue' && s5.progress > 0.99, `t=19.199 → glue 末段(progress ${s5.progress})`);
  const s6 = L(24);
  ok(s6 && s6.station === 'glue' && near(s6.progress, 1), `t=24 → 兜底 glue/1(实际 ${JSON.stringify(s6)})`);
  // ①c 全程站序不回跳(因果链:8 站按工艺序出现,不跳站不乱序)
  let seqOK = true;
  let idx = -1;
  for (let i = 0; i <= 240; i++) {
    const s = L(i / 10);
    const ni = sts.findIndex((st) => st.key === s.station);
    if (ni < idx) seqOK = false;
    idx = Math.max(idx, ni);
  }
  ok(seqOK, '0~24s 全程扫描站序单调不回跳(工序因果序)');
  // 负值/越界钳制
  const s7 = L(-1);
  ok(s7 && s7.station === 'defilm' && near(s7.progress, 0), `t=-1 → 钳制 defilm/0(实际 ${JSON.stringify(s7)})`);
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

console.log('⑥ 配置一致性(工位时长 = 阶段时长 / 节拍比例和 = 1 / A2 第 5 轮位姿全程闭合)');
{
  const ins = SIM.lines.insul.stations.reduce((a, s) => a + s.dur, 0);
  const lam = SIM.lines.lamin.stations.reduce((a, s) => a + s.dur, 0);
  ok(ins === 19.2, `中空工位时长和 ${ins}(8 站,Σdwell)`);
  // A2 第 5 轮可证伪判据:位姿全程闭合 —— Σdwell + slide×站数 = stageDuration.INSULATING
  const poseTotal = ins + SIM.lines.insul.stations.length * (SIM.lines.slide || 0.6);
  ok(poseTotal === SIM.stageDuration.INSULATING, `位姿全程闭合:Σdwell ${ins} + 滑移 ${SIM.lines.insul.stations.length * 0.6} = ${poseTotal} = 阶段时长 ${SIM.stageDuration.INSULATING}(线尾打胶不被迁走截断)`);
  ok(lam === 14, `夹胶工位时长和 ${lam}(2 加工站,Σdwell = LAMINATING)`);
  // 夹胶线 linePose 全程:arrive 0.6 + lamroom 5.6 + slide + vacpress 8.4 + slide(釜 0s mark)= 15.6s 后 hold 于高压釜
  const holdPose = linePose('LAMINATING', 15.9, SIM);
  ok(holdPose && holdPose.phase === 'hold' && holdPose.station === 'autoclave', `夹胶末站后 hold 于高压釜(t=15.9,实际 ${holdPose && holdPose.phase}@${holdPose && holdPose.station})`);
  ok(SIM.lines.insul.stations.length === SIM.lines.insulPath.length, `时序站数 ${SIM.lines.insul.stations.length} = 空间站数 insulPath ${SIM.lines.insulPath.length}(全线贯通不缺站)`);
  const pr = SIM.lines.press;
  ok(near(pr.down + pr.hold + pr.up, 1), `压板节拍比例和 ${pr.down + pr.hold + pr.up} = 1`);
  ok(SIM.lines.roll.baseY === 1.5 && SIM.lines.roll.liftAmp === 0.22, '压辊参数与 VACPRESS.roller 一致(baseY 1.5 / liftAmp 0.22)');
  // 两大工艺站节拍保真(T-041/T-101/T-145 既有断言依赖)
  const byKey = Object.fromEntries(SIM.lines.insul.stations.map((s) => [s.key, s.dur]));
  ok(byKey.igpress === 4.8 && byKey.glue === 7.2, `工艺站节拍保真:igpress ${byKey.igpress}s / glue ${byKey.glue}s(不变)`);
}

console.log('⑦ linePose 航向 ang:线体路径沿产线轴(东行 ang≈0),停留段回正');
{
  // S4 ③:中空线体路径自线首(除膜机 -51.5,26)沿 X 东行到 igpress,S 形/L 形上料弯
  // 已归物理过桥(不在 linePose 线体路径内)→ arrive 段为产线轴对齐的东行滑移(ang≈0)。
  const a0 = linePose('INSULATING', 0.0, SIM);
  ok(a0 && a0.phase === 'arrive' && Number.isFinite(a0.ang), `arrive t=0 暴露 ang(${a0 && a0.ang && a0.ang.toFixed(3)})`);
  ok(a0 && Math.abs(a0.ang) < 1e-6, `arrive 沿产线轴东行 ang ≈ 0(自线首除膜机东行),实际 ${a0 && a0.ang}`);
  // arrive 全程沿 X 东行(首末段同向,线体路径无弯;过弯转向由物理过桥承担)
  const a1 = linePose('INSULATING', 0.59, SIM);
  ok(a1 && a1.phase === 'arrive' && Math.abs(a1.ang) < 1e-6, `arrive 末段仍沿 X 东行 ang ≈ 0(线体路径无弯)`);
  // dwell 段(0.6~1.8s):首站除膜停留,ang=0 产线轴对齐(工艺动画基准)
  const d0 = linePose('INSULATING', 0.7, SIM);
  ok(d0 && d0.phase === 'dwell' && d0.ang === 0, `dwell ang = 0(产线轴对齐,工艺动画基准不破坏)`);
  ok(d0 && d0.station === 'defilm', `首站 = 除膜机(线首,实际 ${d0 && d0.station})`);
  // 站间滑移段:igpress→igflip 沿 X 东行(Δx>0)→ ang = 0
  // (linePose 时间轴:每站前各有一个 slide 窗口;igpress 9.8~14.6s,滑移至 igflip 在 14.6~15.2s)
  const tv = linePose('INSULATING', 14.9, SIM); // igpress 4.8s 完成后处于滑移窗口中段
  ok(tv && tv.phase === 'travel' && Math.abs(tv.ang) < 1e-6, `travel 站间东行 ang ≈ 0,实际 ${tv && tv.ang}`);
  // hold 段:ang = 0
  const hold = linePose('INSULATING', 999, SIM);
  ok(hold && hold.phase === 'hold' && hold.ang === 0, `hold ang = 0(回正)`);
  // 夹胶线 arrive 同样有航向(西行 → 南拐进入 lamwash)
  const lam0 = linePose('LAMINATING', 0.0, SIM);
  ok(lam0 && lam0.phase === 'arrive' && Number.isFinite(lam0.ang), `LAM arrive 暴露 ang(${lam0 && lam0.ang && lam0.ang.toFixed(3)})`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
