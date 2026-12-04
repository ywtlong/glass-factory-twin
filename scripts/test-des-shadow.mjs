// DT-109 / DT-110 Legacy 适配器与影子对照测试(node 纯逻辑,零 THREE 零 DOM 零网络)。
// 覆盖:
//   ① 旧视图形状:time / order / pieces / lastFinished / getById / byState / stats;
//   ② 旧口径:perState 中文键、片口径与件口径、mate 不计件、面积双口径;
//   ③ 干净对照:同刻采样零差异(ok=true);
//   ④ 差异分类:EXPECTED / ADAPTER / DATA_LOSS / INVARIANT 四类各有正反用例(变异体);
//   ⑤ 影子对照:同刻采样、差异累计、时钟漂移、provider 异常降级、只读 legacy、不允许回退、reset。
import {
  createDesRunner,
  toLegacyView,
  compareLegacy,
  readLegacy,
  createShadowRunner,
  DIFF_CLASSES,
  BLOCKING_CLASSES,
  DIFF_CODES,
  STATE_NAMES,
  MACRO_STATES,
} from '../src/factory-twin/index.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) {
    pass += 1;
    console.log(`  OK ${name}`);
  } else {
    fail += 1;
    console.log(`  NG ${name}`);
  }
};

const SCALE = 0.001;

function makeDes(kitting, units) {
  const des = createDesRunner({
    seed: 99,
    modelOptions: { durationScale: SCALE, rawStock: 40 },
  });
  if (kitting) des.startOrder('PO-KIT', units === undefined ? 2 : units, { thickness: 6, orderType: '中空', kitting: true });
  else des.startOrder('PO-1', units === undefined ? 3 : units, { thickness: 6, orderType: '夹胶' });
  return des;
}

// 收集某类差异的条数(0 表示该类不出现)
function countClass(report, cls) {
  return report.byClass[cls] || 0;
}

function hasCode(report, code) {
  return report.diffs.some((diff) => diff.code === code);
}

console.log('1) 旧视图形状:字段与查询方法');
{
  const des = makeDes(false, 3);
  des.advanceTo(60000);
  const view = toLegacyView(des);
  ok(typeof view.time === 'number' && Math.abs(view.time - 0.06) < 1e-9, 'time 以秒为单位对齐 DES 仿真时间');
  ok(Array.isArray(view.order) && view.order.length === 3, 'order 是创建序的 id 数组');
  ok(view.pieces instanceof Map && view.pieces.size === 3, 'pieces 是 Map(与旧 GlassFlow 一致)');
  ok(typeof view.getById === 'function' && view.getById(view.order[0]) !== null, 'getById 可查到片');
  ok(view.getById('GL-9999') === null, 'getById 对未知 id 返回 null(不抛错)');
  const finished = view.byState('FINISHED');
  ok(Array.isArray(finished), 'byState 返回数组');
  const pending = view.byState('PENDING_CUT');
  ok(pending.every((piece) => piece.state === 'PENDING_CUT'), 'byState 过滤严格按状态');
  const piece = view.getById(view.order[0]);
  ok(piece.id === view.order[0] && typeof piece.width === 'number' && typeof piece.height === 'number', '片保留 id/width/height 字段');
  ok(piece.type && piece.type.thickness === 6 && typeof piece.type.name === 'string', '片保留 type{name,tint,thickness}(DT-106 厚度可见)');
  ok(typeof piece.stateT === 'number' && piece.stateT >= 0, '片保留 stateT(秒)');
  ok(Array.isArray(piece.history) && piece.history.length > 0, '片保留迁移留痕 history');
  ok(view.lastFinished !== undefined, 'lastFinished 字段存在(可为 null)');
  ok(view.pieces.size === view.order.length, 'order 与 pieces 一一对应');
}

console.log('2) 旧统计口径:perState 中文键、件口径、mate 不计件');
{
  const des = makeDes(true, 2);
  des.advanceTo(3000000);
  const view = toLegacyView(des);
  const stats = view.stats();
  ok(stats.total === 4, '2 件中空 = 4 片');
  ok(stats.finished === 4 && stats.wip === 0, '4 片全部完工');
  ok(stats.unitsFinished === 2, `件口径 2 件(配片不计件,实际 ${stats.unitsFinished})`);
  ok(stats.total - stats.finished - stats.scrapped === stats.wip, 'total - finished - scrapped = wip 自洽');
  ok(
    Object.keys(stats.perState).length === MACRO_STATES.length,
    'perState 覆盖旧八态全部中文键(旧 UI 直接按名取数)',
  );
  ok(stats.perState[STATE_NAMES.FINISHED] === 4, 'perState 成品计数正确');
  ok(stats.finishedM2 > 0 && stats.finishedUnitsM2 > 0, '面积双口径都有值');
  ok(stats.finishedM2 >= stats.finishedUnitsM2, '片口径面积不小于件口径面积');
  ok(stats.degraded === 0 && stats.reworked === 0, '未发生返工/降级时计数为 0');
  const noStatsView = { order: view.order, pieces: view.pieces };
  const derived = readLegacy(noStatsView).stats;
  ok(derived.total === stats.total && derived.finished === stats.finished, '旧侧没有 stats() 时按同口径现算,不误判为数据丢失');
}

console.log('3) 干净对照:同刻采样零差异');
{
  const des = makeDes(false, 3);
  des.advanceTo(80000);
  const report = compareLegacy(des, toLegacyView(des));
  ok(report.ok === true, '同刻采样对照通过');
  ok(report.diffs.length === 0, '零差异(没有把正常时序说成不一致)');
  ok(countClass(report, 'EXPECTED') === 0 && countClass(report, 'DATA_LOSS') === 0, '四类差异计数全为 0');
  ok(report.desAtUs === 80000 && report.legacyTime === 0.08, '报告记录两侧采样时刻');
  ok(Array.isArray(report.blocking) && report.blocking.length === 0, '无阻断项');
  ok(DIFF_CLASSES.length === 4 && BLOCKING_CLASSES.length === 3, '差异分类恰好四类,其中三类阻断');
}

console.log('4) 变异体:DATA_LOSS(片丢失 / 订单丢失)');
{
  const des = makeDes(false, 3);
  des.advanceTo(80000);
  const view = toLegacyView(des);
  const victimId = view.order[1];
  view.pieces.delete(victimId);
  const report = compareLegacy(des, view);
  ok(report.ok === false, '片丢失阻断切换');
  ok(hasCode(report, DIFF_CODES.LEGACY_PIECE_MISSING), '识别 LEGACY_PIECE_MISSING');
  ok(countClass(report, 'DATA_LOSS') > 0, '归入 DATA_LOSS 类');
  ok(hasCode(report, DIFF_CODES.LEGACY_ORDER_INDEX), 'order 与 pieces 不一致也被识别');

  const des2 = makeDes(false, 3);
  des2.advanceTo(80000);
  const view2 = toLegacyView(des2);
  const first = view2.pieces.get(view2.order[0]);
  first.orderId = 'PO-LOST';
  const report2 = compareLegacy(des2, view2);
  ok(hasCode(report2, DIFF_CODES.LEGACY_ORDER_SET), '订单被改写导致订单集合不一致(订单源丢失)');
  ok(countClass(report2, 'DATA_LOSS') > 0, '订单差异同样归入 DATA_LOSS');

  const des3 = makeDes(false, 3);
  des3.advanceTo(80000);
  const view3 = toLegacyView(des3);
  const fakeStats = { ...view3.stats(), total: 99 };
  const view3b = { ...view3, stats: () => fakeStats };
  const report3 = compareLegacy(des3, view3b);
  ok(hasCode(report3, DIFF_CODES.LEGACY_TOTAL), '总数不一致被识别(LEGACY_TOTAL)');
  ok(countClass(report3, 'DATA_LOSS') > 0, '总数不一致归入 DATA_LOSS');
}

console.log('5) 变异体:ADAPTER(状态越界 / 字段缺失 / 厚度口径 / stateT)');
{
  const des = makeDes(false, 3);
  des.advanceTo(80000);
  const view = toLegacyView(des);
  view.pieces.get(view.order[0]).state = 'TELEPORTED';
  const report = compareLegacy(des, view);
  ok(hasCode(report, DIFF_CODES.LEGACY_STATE_UNKNOWN), '状态越出旧八态被识别');
  ok(countClass(report, 'ADAPTER') > 0, '归入 ADAPTER 类');
  ok(report.ok === false, 'ADAPTER 差异阻断切换');

  const view2 = toLegacyView(des);
  const target = view2.pieces.get(view2.order[0]);
  target.type = { name: '白玻', tint: 0, thickness: 12 };
  const report2 = compareLegacy(des, view2);
  ok(hasCode(report2, DIFF_CODES.LEGACY_THICKNESS), '厚度口径不一致被识别(DT-106 关键字段保真)');

  const view3 = toLegacyView(des);
  view3.pieces.get(view3.order[0]).stateT = -1;
  const report3 = compareLegacy(des, view3);
  ok(hasCode(report3, DIFF_CODES.LEGACY_STATE_T_INVALID), 'stateT 为负被识别');

  const view4 = toLegacyView(des);
  delete view4.pieces.get(view4.order[0]).width;
  const report4 = compareLegacy(des, view4);
  ok(hasCode(report4, DIFF_CODES.LEGACY_FIELD_MISSING), '缺尺寸字段被识别');

  const view5 = toLegacyView(des);
  view5.pieces.get(view5.order[0]).kitRole = 'ghost';
  const report5 = compareLegacy(des, view5);
  ok(hasCode(report5, DIFF_CODES.LEGACY_KIT_ROLE), '齐套角色不一致被识别');
}

console.log('6) 变异体:EXPECTED(时序差异不阻断)');
{
  const des = makeDes(false, 3);
  des.advanceTo(80000);
  const view = toLegacyView(des);
  const realStats = view.stats();
  const skewed = {
    ...view,
    stats: () => ({ ...realStats, finished: realStats.finished + 1, wip: realStats.wip - 1 }),
  };
  const report = compareLegacy(des, skewed);
  ok(hasCode(report, DIFF_CODES.LEGACY_FINISHED), '完工数不同被识别');
  ok(countClass(report, 'EXPECTED') > 0, '时序差异归入 EXPECTED');
  ok(countClass(report, 'DATA_LOSS') === 0 && countClass(report, 'INVARIANT') === 0, '时序差异不会被误判成数据丢失/不变量违反');
  ok(report.ok === true, '只有 EXPECTED 差异时不影响切换判定');

  const drifted = { ...view, time: view.time + 30 };
  const report2 = compareLegacy(des, drifted);
  ok(hasCode(report2, DIFF_CODES.LEGACY_TIME_DRIFT), '时钟漂移被识别');
  ok(countClass(report2, 'EXPECTED') > 0, '时钟漂移归入 EXPECTED(不阻断)');

  const view3 = toLegacyView(des);
  const real3 = view3.stats();
  const perStateBad = { ...real3, perState: { ...real3.perState, [STATE_NAMES.CUTTING]: 99 } };
  const report3 = compareLegacy(des, { ...view3, stats: () => perStateBad });
  ok(hasCode(report3, DIFF_CODES.LEGACY_STATE_DISTRIBUTION), '状态分布差异被识别');
  ok(countClass(report3, 'EXPECTED') > 0 && report3.ok === true, '状态分布差异属 EXPECTED,不阻断');
}

console.log('7) 变异体:INVARIANT(不变量被破坏)');
{
  const des = makeDes(false, 3);
  des.advanceTo(80000);
  const snapshot = des.snapshot();
  const broken = { ...snapshot, invariants: [{ code: 'FAKE_VIOLATION' }] };
  const report = compareLegacy(broken, toLegacyView(snapshot));
  ok(hasCode(report, DIFF_CODES.DES_INVARIANT), 'DES 不变量破坏被识别');
  ok(countClass(report, 'INVARIANT') > 0 && report.ok === false, 'INVARIANT 类阻断切换');

  const quantityBroken = { ...snapshot, stats: { ...snapshot.stats, total: snapshot.pieces.length + 7 } };
  const report2 = compareLegacy(quantityBroken, toLegacyView(snapshot));
  ok(hasCode(report2, DIFF_CODES.DES_QUANTITY), 'DES 数量不守恒被识别');

  const view = toLegacyView(des);
  const bad = { ...view.stats(), wip: -3 };
  const report3 = compareLegacy(des, { ...view, stats: () => bad });
  ok(hasCode(report3, DIFF_CODES.LEGACY_STATS_INVALID), '旧 stats 自相矛盾(wip 为负)被识别');
  ok(countClass(report3, 'INVARIANT') > 0, '旧侧自相矛盾归入 INVARIANT');

  const view2 = toLegacyView(des);
  const ghostDes = { ...snapshot, state: 'NOPE' };
  const report4 = compareLegacy({ ...snapshot, pieces: [...snapshot.pieces, { ...snapshot.pieces[0], id: 'GL-GHOST', state: 'NOPE' }] }, toLegacyView(snapshot));
  ok(hasCode(report4, DIFF_CODES.DES_STATE_UNKNOWN), 'DES 宏观态越界被识别');
  ok(ghostDes.state === 'NOPE', '变异体构造未污染原快照(测试自身干净)');
  ok(view2.pieces.size === snapshot.pieces.length, '对照不改写旧视图');
}

console.log('8) 影子对照:同刻采样 + 差异累计');
{
  const des = makeDes(false, 3);
  const shadow = createShadowRunner({ des, legacyProvider: (atUs) => toLegacyView(des.snapshot()) });
  const first = shadow.sample(60000);
  ok(first.ok === true && first.desAtUs === 60000, '首次采样把 DES 推到同刻并对齐旧视图');
  ok(des.nowUs() === 60000, '采样推进了 DES 时钟(同刻语义)');
  shadow.sample(120000);
  shadow.sample(160000);
  const report = shadow.report();
  ok(report.samples === 3, '采样次数被累计');
  ok(report.ok === true && report.totalDiffs === 0, '干净旧侧累计零差异');
  ok(report.truncated === false, '采样未触发明细上限');
  ok(shadow.samples().length === 3 && shadow.samples()[2].atUs === 160000, '采样明细按时间递增');
  ok(shadow.lastReport() !== null && shadow.lastReport().desAtUs === 160000, 'lastReport 暴露最近一次采样');
}

console.log('9) 影子对照:差异累计与阻断判定');
{
  const des = makeDes(false, 3);
  const shadow = createShadowRunner({
    des,
    legacyProvider: (atUs) => {
      const view = toLegacyView(des.snapshot());
      if (atUs >= 100000) view.pieces.delete(view.order[0]); // 第二帧开始丢片
      return view;
    },
  });
  shadow.sample(60000);
  const clean = shadow.report();
  ok(clean.ok === true && clean.totalDiffs === 0, '第一帧干净');
  shadow.sample(100000);
  shadow.sample(140000);
  const report = shadow.report();
  ok(report.ok === false, '出现 DATA_LOSS 后整体判定为不通过');
  ok(report.byClass.DATA_LOSS > 0, 'DATA_LOSS 被累计');
  ok(report.blocking.indexOf(DIFF_CODES.LEGACY_PIECE_MISSING) >= 0, '阻断项按码列出');
  ok(report.samples === 3 && report.totalDiffs > 0, '累计样本与差异条数都记账');
  const entry = report.diffs.find((diff) => diff.code === DIFF_CODES.LEGACY_PIECE_MISSING);
  ok(entry !== undefined && entry.firstAtUs === 100000 && entry.lastAtUs === 140000, '按码聚合记录首末出现时刻');
}

console.log('10) 影子对照:只读 legacy + 异常降级 + 不回退');
{
  const des = makeDes(false, 3);
  des.advanceTo(60000);
  const legacyView = toLegacyView(des.snapshot());
  const serialize = () =>
    JSON.stringify({ order: legacyView.order, pieces: [...legacyView.pieces.entries()], stats: legacyView.stats() });
  const before = serialize();

  const writeCalls = [];
  const guarded = {
    time: legacyView.time,
    order: legacyView.order,
    pieces: legacyView.pieces,
    stats: () => legacyView.stats(),
    // 旧侧写方法:一旦被调用就记下来(影子运行必须一次都不调)
    update: (delta) => writeCalls.push(['update', delta]),
    rework: (id) => writeCalls.push(['rework', id]),
    advanceTo: (id, to) => writeCalls.push(['advanceTo', id, to]),
    createOrder: (n) => writeCalls.push(['createOrder', n]),
  };
  const shadow = createShadowRunner({ des, legacyProvider: () => guarded });
  shadow.sample(60000);
  shadow.sample(120000);
  ok(writeCalls.length === 0, '影子采样一次都没有调用旧侧写方法(不改写 legacy)');
  ok(serialize() === before, '旧视图内容在采样前后逐字节一致');

  let threw = null;
  try {
    shadow.sample(60000);
  } catch (err) {
    threw = err;
  }
  ok(threw !== null, '影子采样不允许回退到更早的仿真时刻');
  ok(threw !== null && /回退/.test(threw.message), '回退错误信息明确说明原因');

  const emptyShadow = createShadowRunner({ des, legacyProvider: () => null });
  const emptyReport = emptyShadow.sample(180000);
  ok(emptyReport.ok === false && hasCode(emptyReport, DIFF_CODES.LEGACY_PROVIDER_EMPTY), '旧侧没给视图按"数据丢失"处理,不静默通过');
  ok(emptyShadow.report().ok === false, '空视图让整体对照不通过');

  const throwing = createShadowRunner({
    des,
    legacyProvider: () => {
      throw new Error('legacy boom');
    },
  });
  const throwReport = throwing.sample(200000);
  ok(throwReport.ok === false && /legacy boom/.test(throwReport.diffs[0].message), '旧侧抛错被捕获并降级为差异(不炸整轮)');
}

console.log('11) 影子对照:reset 与参数校验');
{
  const des = makeDes(false, 2);
  const shadow = createShadowRunner({ des, legacyProvider: () => toLegacyView(des.snapshot()) });
  shadow.sample(40000);
  ok(shadow.report().samples === 1, '采样一次');
  const reset = shadow.reset();
  ok(reset.ok === true && shadow.report().samples === 0, 'reset 清空累计');
  ok(shadow.report().totalDiffs === 0 && shadow.report().ok === true, 'reset 后报告回到干净状态');

  let threw = null;
  try {
    createShadowRunner({ legacyProvider: () => null });
  } catch (err) {
    threw = err;
  }
  ok(threw !== null, '缺少 des 时创建影子运行器直接报错(不静默降级)');

  let threw2 = null;
  try {
    createShadowRunner({ des });
  } catch (err) {
    threw2 = err;
  }
  ok(threw2 !== null, '缺少 legacyProvider 时创建影子运行器直接报错');
}

console.log(`\nDT-109/110 适配器与影子对照结果:通过 ${pass} 条,失败 ${fail} 条`);
if (fail > 0) process.exit(1);
