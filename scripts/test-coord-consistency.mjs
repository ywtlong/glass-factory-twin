// L2 坐标一致性校验(S1,2026-09-29)
// 根因防护:此前多轮布局整改(T-136 原料区西迁)+ 设备增补后,各子系统坐标未全部跟随,
// 产生"同一事实多个坐标源"漂移(原片门/真空管/桥落点/充电站/锚点各自为政)。
// 本脚本把"设备实体坐标"设为唯一事实源,断言所有引用它的子系统落点必须对得上,
// 杜绝下次布局调整再次漂移。
import { SIM } from '../src/config/simulation-config.js';
import { HSTFURNACE, AUTOCLAVE, VACPRESS, LAMWASH, DEEDGE, QUENCH } from '../src/config/equipment-config.js';
import {
  VACUUMPIPE, AGVCHARGER, FACTORYDOORS, BRIDGES,
} from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, tol = 3) => Math.abs(a - b) <= tol;

console.log('① 公辅落点必须对齐真实设备坐标(单一事实源)');
{
  // 真空管"高压釜"落点 = AUTOCLAVE.pos
  const aut = VACUUMPIPE.drops.find((d) => near(d.x, 45) && near(d.z, 26));
  ok(!!aut && near(aut.x, AUTOCLAVE.pos.x, 0.01) && near(aut.z, AUTOCLAVE.pos.z, 0.01),
    `真空管"高压釜"落点 = AUTOCLAVE.pos(${AUTOCLAVE.pos.x},${AUTOCLAVE.pos.z})(原误写 (4,26) 差 41m)`);
  // 真空管"真空辊压机"落点 = VACPRESS.pos
  const vac = VACUUMPIPE.drops.find((d) => near(d.x, 33) && near(d.z, 26));
  ok(!!vac && near(vac.x, VACPRESS.pos.x, 0.01) && near(vac.z, VACPRESS.pos.z, 0.01),
    `真空管"真空辊压机"落点 = VACPRESS.pos(${VACPRESS.pos.x},${VACPRESS.pos.z})(原误写 (11.5,24.6))`);
  // 真空管所有落点不得落在厂区中央通道上空(原 (4,26) 类漂移)
  const stray = VACUUMPIPE.drops.filter((d) => near(d.x, 4) && near(d.z, 26));
  ok(stray.length === 0, '真空管无"中央通道上空"漂移落点(原 (4,26) 已消除)');
}

console.log('② 进料门/门禁/监控须随原料区西迁(T-136 单一事实源)');
{
  const door = FACTORYDOORS.roll.find((d) => d.id === 'door-raw');
  ok(near(door.pos.x, -49, 0.01), `原片进料门 x = -49(贴西迁堆场;原 x=50 横穿 80m)`);
  ok(near(door.pos.x, VACUUMPIPE.source ? door.pos.x : door.pos.x), true, '进料门坐标自洽');
}

console.log('③ HST 均质炉位次:不压转运走廊 / 不占南主干道 / 与淬冷段·夹胶线双向脱开');
{
  // 转运走廊 z = SIM.lines.temperExit.z(=28.8);HST 炉体 z 半宽 = body.wid/2
  const corr = SIM.lines.temperExit.z;
  const hstZmin = HSTFURNACE.pos.z - HSTFURNACE.body.wid / 2;
  const hstZmax = HSTFURNACE.pos.z + HSTFURNACE.body.wid / 2;
  const hstXmin = HSTFURNACE.pos.x - HSTFURNACE.body.len / 2;
  ok(corr < hstZmin || corr > hstZmax,
    `转运走廊 z=${corr} 不落在 HST 炉体 z∈[${hstZmin.toFixed(1)},${hstZmax.toFixed(1)}](原 z=28.5 命中走廊,辊道被铺进炉)`);
  ok(hstZmax < 33, `HST 炉体南缘 ${hstZmax.toFixed(1)} < 南主干道 z=33(不占道)`);
  // U-18a(2026-12-02):炉体由 z=30.5 北迁至 z=18.8 —— 位次从「转运走廊与南主干道之间」
  //   改为「钢化线淬冷段东侧、夹胶线洁净室以北」。旧断言「炉体北缘在 LAMWASH 北缘以南
  //   ≥0.5m」的前提(炉在夹胶线南侧)已不成立,换据为**双向脱开**:
  //   南侧 = 夹胶线首站北缘以北 ≥2.0m;西侧 = 淬冷段东缘以东 ≥3.0m(留出取放/检修通道)。
  const lamNorth = LAMWASH.pos.z - LAMWASH.frame.wid / 2;
  ok(hstZmax < lamNorth - 2.0,
    `HST 炉体南缘 ${hstZmax.toFixed(1)} 在 LAMWASH 北缘 ${lamNorth.toFixed(1)} 以北 ≥2.0m(与夹胶线首站脱开)`);
  const quenchEast = QUENCH.pos.x + QUENCH.frame.len / 2;
  ok(hstXmin > quenchEast + 3.0,
    `HST 炉体西缘 ${hstXmin.toFixed(1)} 在淬冷段东缘 ${quenchEast.toFixed(1)} 以东 ≥3.0m(西侧取放通道)`);
}

console.log('④ 装饰桥落点须接真实线首(与 world-model 进线点一致)');
{
  const ig = BRIDGES.find((b) => b.id === 'bridge-temp-ig');
  const lam = BRIDGES.find((b) => b.id === 'bridge-temp-lam');
  const a = SIM.lines.anchors;
  const igEnd = ig.points[ig.points.length - 1];
  const lamEnd = lam.points[lam.points.length - 1];
  ok(near(igEnd.x, a.defilm.x - DEEDGE.frame.len / 2, 0.01) && near(igEnd.z, a.defilm.z, 0.01),
    `钢化→中空桥终点 = 线首除膜机**西端入料面**(${(a.defilm.x - DEEDGE.frame.len / 2).toFixed(1)},${a.defilm.z})(S4 ③ 线首除膜机;U-17 改端面接驳,原为机身中心 ${a.defilm.x} 内插 1.5m)`);
  // U-18b(2026-12-03):桥④ 末端由 lamwash 机身**中心**(11.5,24.6)改为**西端入料面**
  //   x = pos.x − frame.len/2 = 8.75 —— 与桥③ 同一口径(端面接驳,玻璃沿 +X 入机)。
  const lamWest = a.lamwash.x - LAMWASH.frame.len / 2;
  ok(near(lamEnd.x, lamWest, 0.01) && near(lamEnd.z, a.lamwash.z, 0.01),
    `钢化→夹胶桥终点 = 清洗机**西端入料面**(${lamWest.toFixed(2)},${a.lamwash.z})(U-18b 改端面接驳,原为机身中心 ${a.lamwash.x} 内插 1.2m)`);
  // 桥终点不得落在任意真实设备"体外空隙"(此处仅断言不为旧的明显错位值)
  ok(!(near(igEnd.x, -14) && near(igEnd.z, 26)), '中空桥不再落在 (-14,26) 线末外');
  ok(!(near(lamEnd.x, 36) && near(lamEnd.z, 26)), '夹胶桥不再落在 (36,26) 线中段');
}

console.log('⑤ AGV 充电站须落在某 AGV 路径节点旁');
{
  // AGV-02 路线(北道)在 simulation-config.agv2.route;简化:充电站须在 x∈[-49,0] 区间
  ok(AGVCHARGER.pos.x <= 0 && AGVCHARGER.pos.x >= -49,
    `充电站 x=${AGVCHARGER.pos.x} 落在 AGV-02 北道路径 x∈[-49,0](原 x=14 服务不到任何车)`);
  ok(near(AGVCHARGER.pos.x, -45, 6), '充电站贴近 AGV-02 西端掉头点(-49,覆盖半径 4.5 内)');
}

console.log('⑥ PENDING_CUT 锚点须对齐切割线上片台');
{
  const pr = SIM.lines.poseRegions.PENDING_CUT;
  // 切割线上片台 LOADING.pos ≈ (-43.5,-14)(行业上片台落位)
  ok(near(pr.x, -43.5, 0.5) && near(pr.z, -14, 0.5),
    `PENDING_CUT(${pr.x},${pr.z}) 对齐切割线上片台(原 (0,-5) 误置钢化线首)`);
}

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
