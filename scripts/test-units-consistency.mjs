// A2 「件·片双口径」一致性守卫(U-14 A2 第 2~4 轮) —— 纯逻辑 + 源码核对,node 可跑
// 背景:真实中空单元 = 2 片玻璃 + 1 根铝框(合片而成),而早期模型"一片玻璃走完即计一件"。
//   A2 分轮落地:① 成组投料(lead+mate)+ 齐套门 + 件数 stats;② 排程/切割计划**片数口径**;
//   ③ 在制上限按**投料单位**;④ 看板/WMS **件·片双口径**。本脚本守卫各轮口径不被回退。
import fs from 'node:fs';
import { SIM } from '../src/config/simulation-config.js';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { Scheduler } from '../src/simulation/scheduler.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

console.log('— ① 调度器:切割计划按「片」,下发队列按「件」(A2 第 2 轮)—');
const sch = new Scheduler();
const o = sch.placeOrder({ id: 'POUT', customer: 'T', type: '中空', items: [{ w: 1.2, h: 0.9, count: 6, tint: '白玻' }] }, { at: 0 });
ok(o.count === 6, `中空订单 count = 件数 6(实际 ${o.count})`);
ok(o.panes === 12, `中空订单 panes = 片数 12(件×2;实际 ${o.panes})`);
ok(o.cut.length === 1 && o.cut[0].panes === 12, `切割计划按片:行 panes = 12(实际 ${o.cut[0] && o.cut[0].panes})`);
ok(o.cut[0].sheets >= 1, `切割计划 sheets 由片数推导(>0,实际 ${o.cut[0] && o.cut[0].sheets})`);
ok(sch._queue.length === 6, `下发队列按件:6 条(非 12,避免与状态机成组投料重复×2;实际 ${sch._queue.length})`);
const o2 = sch.placeOrder({ type: '夹胶', items: [{ w: 1.2, h: 0.9, count: 6, tint: '白玻' }] }, { at: 0 });
ok(o2.count === 6 && o2.panes === 6, `夹胶 6 件 → panes 6(1 片/件;实际 ${o2.panes})`);
// 每件片数取自 SIM.kitting(单一事实源)
const ppuInsul = SIM.kitting && SIM.kitting.INSULATING ? SIM.kitting.INSULATING.panes : null;
ok(ppuInsul === 2, `中空每件片数取自 SIM.kitting.INSULATING.panes = 2(实际 ${ppuInsul})`);

console.log('— ② 状态机:成组投料 + 件/片双 stats + 投料单位在制(A2 第 1/3 轮)—');
const flow = new GlassFlow();
const lead = flow.createPiece({ orderType: '中空', width: 1.2, height: 0.9 });
ok(flow.order.length === 2, `中空成组投料:lead + mate = 2 片(实际 ${flow.order.length})`);
const mate = flow.mateOf(lead);
ok(!!mate && lead.kitRole === 'lead' && mate.kitRole === 'mate', 'kitRole 成对:lead(计件)/ mate(不计件)');
let st = flow.stats();
ok(st.wip === 2, `在制片数 wip = 2(实际 ${st.wip})`);
ok(st.wipUnits === 1, `在制投料单位 wipUnits = 1(mate 不计;实际 ${st.wipUnits})`);
flow.createPiece({ orderType: '夹胶', width: 1.2, height: 0.9 });
st = flow.stats();
ok(st.wip === 3 && st.wipUnits === 2, `夹胶 1 片 = 1 单位(wip 3 / wipUnits 2;实际 ${st.wip}/${st.wipUnits})`);
// 件数口径字段存在(consumers 依赖)
ok(Number.isFinite(st.unitsFinished) && Number.isFinite(st.finished), 'stats 同时暴露 finished(片)/ unitsFinished(件)双字段');

console.log('— ③ WMS 看板:件/片双口径 + 库容派生(A2 第 4 轮 / A4 第 1 批)—');
const fg = fs.readFileSync('src/factory/finished-goods.js', 'utf8');
ok(/WMS_SHEETS_PER_BAY = Math\.floor\(WMS_PACK_THICK_MM \/ WMS_PANE_THICK_MM\)/.test(fg),
  '每库位容量由 垛存厚÷单片厚 派生(消除裸常数)');
ok(/WMS_CAPACITY_SHEETS = WMS_BAYS \* WMS_SHEETS_PER_BAY/.test(fg), '库容上限 = 库位数 × 每库位容量');
ok(/sheetsPerUnitOf/.test(fg) && /SIM\.kitting/.test(fg), 'WMS 件/片折算与状态机齐套规则**同源**(SIM.kitting,不另立规则)');
ok(/WMS_BASE_COUNT = WMS_ROWS\.reduce/.test(fg), '表体为唯一数据源:在库片数 = 表体合计(与明细自洽)');
ok(/WMS_BASE_UNITS = WMS_ROWS\.reduce/.test(fg), '折合件数同样由表体派生');
// 量级自洽:在库(表体合计)须 ≤ 库容上限,且落行业 70~85% 满库率区间(A4 第 5 轮)
ok(/sheets: (\d+)/.test(fg), 'WMS 表体行值可解析');
{
  const rows = [...fg.matchAll(/\{ batch: '[^']+', spec: '([^']+)', sheets: (\d+)/g)];
  const sheets = rows.reduce((s, m) => s + Number(m[2]), 0);
  const cap = 36 * 36;
  ok(sheets <= cap, `在库量级 ${sheets} 片 ≤ 库容上限 ${cap} 片(量级自洽)`);
  ok(sheets / cap >= 0.70 && sheets / cap <= 0.85, `满库率 ${(sheets / cap * 100).toFixed(1)}% ∈ [70%,85%](留 15~30% 空位供发货周转)`);
}

console.log('---');
console.log(`test-units-consistency: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
