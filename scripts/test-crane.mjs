// 桥式起重机冒烟测试(T-094,纯逻辑零 THREE):node scripts/test-crane.mjs
// 验证:① CRANE 配置契约(轨道 z=±20 覆盖主产区 / 标高在桥架与屋架下弦之间 /
//        行程覆盖切割线上料端与钢化线东 / 绳长与低位窗口比例合法 / 几何参数齐全)
//      ② craneCycle 行车节拍纯函数(往返相位单调 / 端点 x0·x1 可达 /
//        绳长范围 minLen..maxLen / 端点低位抓放·中段高位走行 / 小车微动范围 /
//        非法配置防御不产生 NaN)
import { CRANE } from '../src/config/factory-layout.js';
import { craneCycle } from '../src/factory/equipment/overhead-crane.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① CRANE 配置契约');
const { track, travel, hoist, trolley, geom, move } = CRANE;
ok(typeof track.z === 'number' && track.z > 0 && track.z * 2 < 80, `轨道 z=±${track.z}(40m 跨度,覆盖切割 z=-14 / 磨边 z=4 / 钢化 z=7.6~20.5 主产区)`);
ok(track.y > 7 && track.y < 11.79 - track.h, `轨道标高 y=${track.y} 位于桥架(y≈7)上方、屋架下弦(11.79)下方,净空充足`);
ok(track.len > Math.abs(travel.x1 - travel.x0) + 20, `承轨梁长 ${track.len} > 大车行程 ${Math.abs(travel.x1 - travel.x0)} + 端部余量`);
ok(travel.x0 <= -43 && travel.x1 >= 26, `行程 [${travel.x0}, ${travel.x1}] 覆盖切割线上料端(-43.5)与钢化线东检修区(26+)`);
ok(move.speed > 0 && move.speed < 8, `大车速度 ${move.speed} m/s(演示快进观感,不过分夸张)`);
ok(hoist.maxLen > hoist.minLen && hoist.minLen > 0, `绳长范围 min=${hoist.minLen} < max=${hoist.maxLen}(高位走行 ⇄ 低位抓放)`);
ok(hoist.waitF > 0 && hoist.waitF <= 0.5, `端点低位窗口比例 waitF=${hoist.waitF} 合法(0..0.5)`);
ok(trolley.amp > 0 && trolley.period > 0, `小车微动幅度/周期为正(amp=${trolley.amp} period=${trolley.period})`);
ok(geom.hoistBase < geom.ropeTop && geom.ropeTop < geom.hoistTop, `几何链:葫芦底 ${geom.hoistBase} < 绳顶 ${geom.ropeTop} < 吊具顶 ${geom.hoistTop}(绳长 = 顶-底 恒正)`);
ok(geom.suctionN >= 4, `吸盘阵列数 ${geom.suctionN} ≥ 4(多点吊运稳定)`);
ok(CRANE.colors && CRANE.colors.girder && CRANE.colors.rope, `配色齐备(主梁橙黄安全色 + 钢丝绳/吸盘等)`);

console.log('② craneCycle 行车节拍纯函数');
// 1. 起始相位:大车在 x0 端、吊具低位(抓片)
let s = craneCycle(0, CRANE);
ok(s.x === travel.x0 && s.phase === 0, `t=0 大车在 x0=${travel.x0} 端 phase=0(实际 ${s.x}/${s.phase})`);
ok(s.ropeLen === hoist.maxLen && s.low === true, `t=0 绳长 max=${hoist.maxLen} 低位抓片(实际 ${s.ropeLen}/low=${s.low})`);
// 2. 往返相位单调推进(0→0.5 去程,0.5→1 回程)
const cyc = 2 * (Math.abs(travel.x1 - travel.x0) / move.speed);
const half = cyc / 2;
const ph = [];
for (let i = 0; i <= 8; i++) ph.push(craneCycle((i / 8) * cyc, CRANE));
ok(Math.abs(ph[2].x - (travel.x0 + travel.x1) / 2) < 1e-6, `四分之一相位 t=${(cyc / 4).toFixed(1)} 大车至行程中点(${((travel.x0 + travel.x1) / 2).toFixed(1)})(实际 ${ph[2].x.toFixed(2)})`);
ok(Math.abs(ph[4].x - travel.x1) < 1e-6, `半相位 t=${half.toFixed(1)} 去程到达 x1=${travel.x1}(实际 ${ph[4].x.toFixed(2)})`);
ok(Math.abs(ph[8].x - travel.x0) < 1e-6, `满周期 t=cyc 大车回到 x0(往返闭环,实际 ${ph[8].x.toFixed(2)})`);
// 3. 中段高位走行(ropeLen=minLen,low=false)
const mid = craneCycle(half / 2, CRANE);
ok(mid.ropeLen === hoist.minLen && mid.low === false, `中段高位走行 绳长 min=${hoist.minLen} low=false(实际 ${mid.ropeLen}/${mid.low})`);
// 4. 绳长范围全域合法
let rMin = Infinity;
let rMax = -Infinity;
let allFinite = true;
for (let i = 0; i < 400; i++) {
  const c = craneCycle((i / 400) * cyc, CRANE);
  if (!Number.isFinite(c.ropeLen) || !Number.isFinite(c.x) || !Number.isFinite(c.trolleyZ)) allFinite = false;
  rMin = Math.min(rMin, c.ropeLen);
  rMax = Math.max(rMax, c.ropeLen);
}
ok(allFinite, `全域 400 采样无 NaN(x/ropeLen/trolleyZ 全有限)`);
ok(Math.abs(rMin - hoist.minLen) < 1e-9 && Math.abs(rMax - hoist.maxLen) < 1e-9,
  `绳长全域界内 [min=${rMin.toFixed(3)}, max=${rMax.toFixed(3)}] 与配置 [${hoist.minLen}, ${hoist.maxLen}] 一致`);
// 5. 小车微动范围(±amp)
let zMax = 0;
for (let i = 0; i < 200; i++) zMax = Math.max(zMax, Math.abs(craneCycle((i / 200) * trolley.period, CRANE).trolleyZ));
ok(Math.abs(zMax - trolley.amp) < 1e-6, `小车微动最大偏移 ${zMax.toFixed(3)} ≈ 配置幅度 ${trolley.amp}`);
// 6. 端点低位窗口内 low=true(去程起点与回程终点)
const nearEnd = craneCycle(cyc * 0.02, CRANE);
const nearEnd2 = craneCycle(cyc * 0.98, CRANE);
ok(nearEnd.low === true && nearEnd2.low === true, `两端点附近 low=true(抓/放片窗口,实测 ${nearEnd.low}/${nearEnd2.low})`);
// 7. 非法配置防御:0 速度 / 0 周期 → 不产生 NaN,回退默认
const bad = craneCycle(5, { ...CRANE, move: { speed: 0 }, trolley: { amp: 1, period: 0 } });
ok(Number.isFinite(bad.x) && Number.isFinite(bad.ropeLen) && Number.isFinite(bad.trolleyZ), `非法配置(速度 0 / 周期 0)防御:输出全有限(实际 ${bad.x.toFixed(2)}/${bad.ropeLen.toFixed(2)}/${bad.trolleyZ.toFixed(2)})`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
