// 剪式行走吸盘吊架冒烟测试(T-105,纯配置契约 + 节拍纯函数,零 THREE):
// node scripts/test-scissor-hoist.mjs
// 验证:① hoist 配置契约(桁架轨道/行走框架/剪式升降臂/吸盘架/真空泵箱/待机节拍)
//      ② 与合片台几何关系:轨道跨台两侧(z>台宽半)、轨道标高 2.4(乐威"轨道下平面
//         标高 2460mm")、吸盘架低位贴玻璃(>台面+玻璃厚)、高位 ≤ maxLift(专利
//         "提升高度 300 毫米")、剪式臂长覆盖上端挂点→吸盘架顶
//      ③ hoistCycle 节拍纯函数:行走三角波往复(端点可达 ±travel)、两端低位吸片/
//         放片(lift≈0)、中段抬起行走(lift→maxLift)、非法配置防御零 NaN
//      ④ 夹胶线标准组成第 3 项:合片室内吊架 = 中玻网 PVB 夹层线组成"3 剪式行走
//         吸盘吊架"(与第 4 项铺膜机配套构成合片核心工位)
//      ⑤ 布局互不重叠:吊架与铺膜机分列台两侧(x=0.4 vs -2.6)不碰撞
import { CLEANROOM } from '../src/config/equipment-config.js';
import { hoistCycle } from '../src/factory/equipment/lamination-room.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① hoist 配置契约(剪式行走吸盘吊架)');
const { hoist, table, spreader } = CLEANROOM;
ok(hoist && typeof hoist === 'object', 'CLEANROOM.hoist 段存在');
ok(typeof hoist.x === 'number' && typeof hoist.z === 'number', `落位偏移数值(x=${hoist.x}, z=${hoist.z})`);
ok(hoist.x === 0.4 && hoist.z === 0, `吊架落于合片台正上方略偏东 x=0.4(与铺膜机 -2.6 分列,不重叠)`);
ok(Math.abs(hoist.x - spreader.x) > 2, `吊架(${hoist.x})与铺膜机(${spreader.x}) X 向间距 ${Math.abs(hoist.x - spreader.x)}m(互不碰撞)`);
ok(hoist.railLen > table.len && hoist.railLen < CLEANROOM.room.len, `轨道长 ${hoist.railLen}m 覆盖台长 ${table.len}m 且不越室长 ${CLEANROOM.room.len}m`);
ok(hoist.railY === 2.4, `轨道下平面标高 ${hoist.railY}m(乐威"轨道下平面标高 2460mm")`);
ok(hoist.railGap > table.wid / 2, `轨道跨合片台两侧(z=±${hoist.railGap}m > 台半宽 ${table.wid / 2}m)`);
ok(hoist.travel > 0 && hoist.travel <= table.len / 2 + 0.1, `行走行程 ${hoist.travel}m ≤ 台半长+余量(沿 X 覆盖台面主要区段)`);
ok(hoist.maxLift === 0.3, `吸盘架提升高度 ${hoist.maxLift}m(专利"提升高度达到 300 毫米")`);
ok(hoist.scissorL > 0 && hoist.scissorW > 0 && hoist.scissorHalfW > 0, `剪式交叉臂长 ${hoist.scissorL}m/截面 ${hoist.scissorW}m/半宽 ${hoist.scissorHalfW}m 配置正`);
ok(hoist.suckerLowY > table.topY + 0.01 && hoist.suckerLowY < hoist.railY, `吸盘架低位 ${hoist.suckerLowY}m 贴玻璃(>台面 ${table.topY}m,<轨道 ${hoist.railY}m)`);
ok(hoist.sucker.nX === 5 && hoist.sucker.nZ === 2, `吸盘 ${hoist.sucker.nX}×${hoist.sucker.nZ}=10 只(华彩"吸盘数量:10 只")`);
ok(hoist.sucker.w < table.wid && hoist.sucker.d < table.len, `吸盘架 ${hoist.sucker.w}×${hoist.sucker.d}m 小于台面(不越界)`);
ok(hoist.pump.w > 0 && hoist.pump.h > 0 && hoist.pump.lamp > 0, `真空泵箱 ${hoist.pump.w}×${hoist.pump.h}m + 运行指示灯`);
ok(hoist.idle.cycleDur > 0 && hoist.idle.lowBand > hoist.idle.midBand && hoist.idle.midBand > 0, `待机节拍 ${hoist.idle.cycleDur}s 周期 + 低位带 ${hoist.idle.lowBand}/中位带 ${hoist.idle.midBand}`);
ok(hoist.colors.frame > 0 && hoist.colors.rail > 0 && hoist.colors.arm > 0 && hoist.colors.sucker > 0, `配色段齐备(架/轨/臂/吸盘)`);

console.log('② 剪式臂几何自洽(上端挂点 → 吸盘架顶,臂长覆盖)');
// 剪式臂:上端铰接 (∓halfW, scissorBaseY),下端铰接 (±halfW, 吸盘架顶中部高度);
// 臂长 = sqrt((2*halfW)^2 + (baseY - suckerTopMid)^2),不得超出 scissorL 配置
{
  const topY = hoist.scissorBaseY;
  const botY = hoist.suckerLowY + hoist.maxLift / 2 + 0.05;
  const dx = 2 * hoist.scissorHalfW;
  const dy = topY - botY;
  const need = Math.sqrt(dx * dx + dy * dy);
  ok(need <= hoist.scissorL * 1.02, `所需臂长 ${need.toFixed(3)}m ≤ 配置 ${hoist.scissorL}m(±2% 余量)`);
  ok(dy > 0, `上端 ${topY}m 高于吸盘架顶中部 ${botY}m(剪式垂直跨距 ${dy.toFixed(2)}m)`);
}

console.log('③ hoistCycle 节拍纯函数(行走往复 + 两端低位/中段高位)');
{
  const cfg = { travel: hoist.travel, maxLift: hoist.maxLift, lowBand: hoist.idle.lowBand, midBand: hoist.idle.midBand };
  let minX = Infinity, maxX = -Infinity, minL = Infinity, maxL = -Infinity;
  let nan = 0;
  const samples = [];
  for (let i = 0; i <= 200; i++) {
    const ph = i / 200;
    const r = hoistCycle(ph, cfg);
    samples.push(r);
    if (!Number.isFinite(r.x) || !Number.isFinite(r.lift)) nan += 1;
    minX = Math.min(minX, r.x); maxX = Math.max(maxX, r.x);
    minL = Math.min(minL, r.lift); maxL = Math.max(maxL, r.lift);
  }
  ok(nan === 0, `201 样本无 NaN/Infinity`);
  ok(Math.abs(minX + hoist.travel) < 1e-9 && Math.abs(maxX - hoist.travel) < 1e-9, `行走达两端 ±${hoist.travel}m(min=${minX.toFixed(3)}, max=${maxX.toFixed(3)})`);
  ok(minL < 1e-9, `两端低位 lift≈0(吸片/放片贴玻璃,min=${minL.toFixed(4)})`);
  ok(Math.abs(maxL - hoist.maxLift) < 1e-9, `中段抬起至 maxLift(${maxL.toFixed(3)}=${hoist.maxLift},行走态)`);
  // 端点相位低位、中段相位高位(低带 0.85/中带 0.55)
  ok(hoistCycle(0, cfg).lift < 1e-9 && hoistCycle(0.5, cfg).lift < 1e-9, `相位 0/0.5(两端)低位`);
  ok(hoistCycle(0.25, cfg).lift > hoist.maxLift * 0.9, `相位 0.25(中段)高位行走`);
  ok(hoistCycle(0.75, cfg).lift > hoist.maxLift * 0.9, `相位 0.75(中段)高位行走`);
  // 非法配置防御(退化 travel/maxLift 不抛错零 NaN)
  let safe = true;
  try { hoistCycle(0.3, { travel: 0, maxLift: 0, lowBand: 0.85, midBand: 0.55 }); } catch { safe = false; }
  ok(safe, '退化配置(travel=0)不抛错');
  const d = hoistCycle(0.3, { travel: 0, maxLift: 0, lowBand: 0.85, midBand: 0.55 });
  ok(Number.isFinite(d.x) && Number.isFinite(d.lift), '退化配置输出有限值零 NaN');
}

console.log('④ 夹胶线标准组成第 3 项(与铺膜机配套)');
// 中玻网 PVB 夹层线标准组成:1 清洗干燥机 2 合片定位输送机 3 剪式行走吸盘吊架
// 4 PVB 胶膜铺摊机 5 过渡输送机 6 预压机 7 高压釜 —— 吊架与铺膜机同处合片室
ok(CLEANROOM.pos.x === 18 && CLEANROOM.pos.z === 26, `合片室落位 x=18,z=26(夹胶线西段)`);
ok(hoist.railY + hoist.railW / 2 < CLEANROOM.room.wallH, `轨道顶 ${hoist.railY + hoist.railW / 2}m < 室高 ${CLEANROOM.room.wallH}m(桁架在室内不穿顶)`);
ok(hoist.railLen < CLEANROOM.room.len - 0.6, `轨道长 ${hoist.railLen}m 在室内留边距(不贴墙)`);
ok(spreader.rollY > table.topY && hoist.suckerLowY > table.topY, `铺膜机卷轴与吊架吸盘架均在台面上方(工位共存)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
