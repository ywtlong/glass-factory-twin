// DT-301 数据可用性台账 M5 守卫(七段)
// ----------------------------------------------------------------------------
// ① 台账与真实钢化线链逐位一致(顺序也算)② 字段/来源审计的 fail-closed
// ③ 覆盖率口径(分母是数据源声明的 covers,不是台账登记条数)
// ④ 判定等级:空集合不得默认通过 + 喂数据必须能变绿(正向自证)
// ⑤ 缺口清单排序可复核 + 未知覆盖符号必须抛错(纪律 A)
// ⑥ 产品侧真实消费(纪律 E):dt-boot 真的调 auditLedger,面板真的渲染三行
// ⑦ 面板 DOM 垫片行为 + 非法输入不得显示"充足"(纪律 D)
// 退出码即权威;断言数由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import fs from 'node:fs';
import * as L from '../src/twin/data-availability-ledger.js';
import { createSteelLineModel } from '../src/factory-twin/steel-line-model.js';

const read = (p) => fs.readFileSync(p, 'utf8');
let pass = 0;
const fails = [];
const TAGS = {};
const ok = (c, m, tag) => { if (c) pass += 1; else { fails.push(m); TAGS[tag || 'OTHER'] = (TAGS[tag || 'OTHER'] || 0) + 1; } };
const eq = (a, b, m, tag) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`, tag);

// 带字符串状态的去注释器(防 '://' 与字符串伪装),返回代码区文本
function stripComments(src) {
  let out = '', i = 0, quote = '', state = 'code';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; state = 'str'; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (state === 'line') { if (c === '\n') { state = 'code'; out += '\n'; } i += 1; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i += 2; } else i += 1; continue; }
    if (state === 'str') {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === quote) state = 'code';
      i += 1; continue;
    }
  }
  return out;
}

// 把台账中某些数据源"伪造成已采集",用于正向自证与变异体
function withCollected(ids, sampleCount = 2400, spanHours = 48) {
  return L.LEDGER.map((s) => (ids.indexOf(s.id) >= 0
    ? Object.freeze({ ...s, state: L.COLLECTION_STATES.COLLECTED, collected: true, reason: null, sampleCount, spanHours })
    : s));
}

// ---------- ① 台账 ↔ 真实链逐位一致 ----------
{
  const model = createSteelLineModel({ durationScale: 0.01 });
  const chainEq = model.chain.map((s) => s.equipmentId);
  eq(chainEq.length, 14, '① 钢化线链应为 14 道工序', 'TAB');
  eq(L.ALL_OPERATION_RESOURCES.length, chainEq.length, '① 台账资源数应与链等长', 'TAB');
  for (let i = 0; i < chainEq.length; i += 1) {
    eq(L.ALL_OPERATION_RESOURCES[i], chainEq[i], `① 第 ${i} 位资源必须与链一致(顺序也重要)`, 'TAB');
  }
  // 反向:故意改序必须能被上面的逐位断言抓到(证明逐位比较本身有分辨力)
  const swapped = [...L.ALL_OPERATION_RESOURCES];
  swapped[7] = L.ALL_OPERATION_RESOURCES[8];
  swapped[8] = L.ALL_OPERATION_RESOURCES[7];
  ok(swapped.some((id, i) => id !== chainEq[i]), '① 换序样本必须被逐位比较识别(判据有分辨力)', 'TAB');
  // 人工计时覆盖集必须是全工序集的子集
  for (const id of L.MANUAL_STATION_RESOURCES) {
    ok(L.ALL_OPERATION_RESOURCES.indexOf(id) >= 0, `① 人工计时工位 ${id} 必须在全工序集内`, 'TAB');
  }
  eq(L.MANUAL_STATION_RESOURCES.length, 8, '① 人工计时覆盖 8 个工位(主线 7 + 入库)', 'TAB');
  // 台账结构:每条都必须有 id 且唯一
  const ids = L.LEDGER.map((s) => s.id);
  eq(new Set(ids).size, ids.length, '① 台账 id 必须唯一', 'TAB');
  ok(L.LEDGER.length >= 5, '① 台账至少 5 条数据源(空台账不得通过)', 'TAB');
  ok(Object.isFrozen(L.LEDGER), '① LEDGER 必须冻结', 'TAB');
  ok(Object.isFrozen(L.ALL_OPERATION_RESOURCES), '① 全工序集必须冻结', 'TAB');
}

// ---------- ② 字段 / 来源审计 fail-closed ----------
{
  // 合法样本
  const good = { id: 'S', fields: ['a', 'b', 'c'], requiredFields: ['a'] };
  const fa = L.auditFields(good);
  eq(fa.ok, true, '② 合法字段声明应通过', 'GATE');
  eq(fa.declared, 3, '② declared 计数', 'GATE');
  eq(fa.missing.length, 0, '② 无缺失必填', 'GATE');

  // 缺字段清单
  const noFields = L.auditFields({ id: 'S', fields: [], requiredFields: ['a'] });
  eq(noFields.ok, false, '② 空字段清单必须判红', 'GATE');
  ok(noFields.gaps.some((g) => g.code === 'FIELDS_NOT_DECLARED'), '② 应报 FIELDS_NOT_DECLARED', 'GATE');
  // 必填字段不在清单内
  const miss = L.auditFields({ id: 'S', fields: ['a'], requiredFields: ['a', 'b'] });
  ok(miss.missing.indexOf('b') >= 0, '② 必填字段 b 应被列出缺失', 'GATE');
  ok(miss.gaps.some((g) => g.code === 'FIELD_MISSING'), '② 应报 FIELD_MISSING', 'GATE');
  // 只写必填 = 调研未到位
  const onlyReq = L.auditFields({ id: 'S', fields: ['a'], requiredFields: ['a'] });
  ok(onlyReq.gaps.some((g) => g.code === 'NO_OPTIONAL_FIELDS'), '② 只有必填字段应报 NO_OPTIONAL_FIELDS', 'GATE');
  // 非法输入
  eq(L.auditFields(null).ok, false, '② null 必须判红', 'GATE');
  eq(L.auditFields(undefined).ok, false, '② undefined 必须判红', 'GATE');

  // 来源:COLLECTED 但样本 0 ⇒ 必须按未采集处理(最易静默放过的缺陷)
  const fake = { id: 'X', name: '假', kind: L.SOURCE_KINDS.MES_EXPORT, state: L.COLLECTION_STATES.COLLECTED, collected: true, reason: null, covers: 'EQ-CUT-01', fields: ['a', 'b'], requiredFields: ['a'], sampleCount: 0, spanHours: 4, supports: ['DT-305'] };
  const ax = L.auditSource(fake);
  eq(ax.usable, false, '② 声称已采集但样本 0 必须 usable=false', 'GATE');
  ok(ax.gaps.some((g) => g.code === 'COLLECTED_BUT_EMPTY'), '② 应报 COLLECTED_BUT_EMPTY', 'GATE');

  // 非已采集状态必须写原因
  const noReason = { id: 'Y', name: '无原因', kind: L.SOURCE_KINDS.PLC_LOG, state: L.COLLECTION_STATES.NEVER, collected: false, reason: '', covers: 'EQ-CUT-01', fields: ['a', 'b'], requiredFields: ['a'], sampleCount: 0, spanHours: 0, supports: ['DT-305'] };
  ok(L.auditSource(noReason).gaps.some((g) => g.code === 'REASON_MISSING'), '② 未采集却不写原因必须判红', 'GATE');

  // 未知状态
  ok(L.auditSource({ ...good, id: 'Z', name: 'z', kind: L.SOURCE_KINDS.MES_EXPORT, state: 'BOGUS', sampleCount: 5, spanHours: 1, supports: ['DT-305'], covers: 'EQ-CUT-01' }).gaps.some((g) => g.code === 'STATE_UNKNOWN'), '② 未知采集状态必须判红', 'GATE');

  // 现场数据 vs 非现场数据
  eq(L.auditSource(L.LEDGER.find((s) => s.id === 'SRC-VENDOR-DATASET')).isFieldData, false, '② 厂商样本不得算现场数据', 'GATE');
  eq(L.auditSource(L.LEDGER.find((s) => s.id === 'SRC-REPO-DEMO-CONFIG')).isFieldData, false, '② 仓库演示数据不得算现场数据', 'GATE');
  eq(L.auditSource(L.LEDGER.find((s) => s.id === 'SRC-MES-STATION-LOG')).isFieldData, true, '② MES 导出应算现场数据', 'GATE');

  // supports 空集合不得默认"什么都能支撑"
  const noSupport = { id: 'W', name: 'w', kind: L.SOURCE_KINDS.MES_EXPORT, state: L.COLLECTION_STATES.COLLECTED, collected: true, reason: null, covers: 'EQ-CUT-01', fields: ['a', 'b'], requiredFields: ['a'], sampleCount: 9, spanHours: 4, supports: [] };
  ok(L.auditSource(noSupport).gaps.some((g) => g.code === 'SUPPORTS_EMPTY'), '② supports 为空必须判红', 'GATE');
}

// ---------- ③ 覆盖率口径 ----------
{
  const cov0 = L.fieldCoverage(L.LEDGER);
  eq(cov0.total, 14, '③ 分母必须是全工序 14 站', 'COV');
  eq(cov0.coveredCount, 0, '③ 当前现场覆盖应为 0', 'COV');
  eq(cov0.coverage, 0, '③ 当前覆盖率应为 0', 'COV');
  eq(cov0.fieldSourceCount, 0, '③ 当前可用现场来源应为 0', 'COV');
  eq(cov0.missingIds.length, 14, '③ 缺口应覆盖全部 14 站', 'COV');

  // 喂一条只覆盖部分工序的现场来源:覆盖率必须按 covers 算,不是按"有没有登记"
  const partial = withCollected(['SRC-PLC-TEMPER-CURVE']);
  const cov1 = L.fieldCoverage(partial);
  eq(cov1.coveredCount, 1, '③ 只覆盖钢化炉 ⇒ 1/14', 'COV');
  // 覆盖率按 4 位小数取整(与 resourceStats 的 utilization 同口径),断言取整后的值
  eq(cov1.coverage, Math.round((1 / 14) * 10000) / 10000, '③ 覆盖率必须精确按 1/14 计算(4 位取整)', 'COV');
  eq(cov1.missingIds.length, 13, '③ 缺口应为 13 站', 'COV');

  // 关键口径:台帐里"登记了 14 站"但一条现场来源都没有 ⇒ 仍然 0,不得按登记数算
  ok(cov0.coveredCount === 0, '③ 登记≠覆盖:无现场来源时覆盖率必须为 0', 'COV');

  // 全工序覆盖
  const cov2 = L.fieldCoverage(withCollected(['SRC-MES-STATION-LOG']));
  eq(cov2.coverage, 1, '③ MES 全工序覆盖 ⇒ 100%', 'COV');
  // 厂商样本不能贡献覆盖率
  ok(L.fieldCoverage(L.LEDGER.map((s) => (s.id === 'SRC-VENDOR-DATASET' ? { ...s, state: L.COLLECTION_STATES.COLLECTED, sampleCount: 999 } : s))).coveredCount === 0, '③ 厂商样本不得贡献现场覆盖率', 'COV');
}

// ---------- ④ 判定等级:空集合不通过 + 正向能变绿 ----------
{
  // 空台账
  const emptyVerdict = L.auditLedger([]);
  eq(emptyVerdict.level, 'NONE', '④ 空台账必须判 NONE', 'VERDICT');
  eq(emptyVerdict.ok, false, '④ 空台账不得 ok', 'VERDICT');
  ok(emptyVerdict.codes.indexOf('LEDGER_EMPTY') >= 0, '④ 应报 LEDGER_EMPTY', 'VERDICT');

  // 当前真实台账:0 条现场数据 ⇒ NONE,且不得因为"没有发现错误"而通过
  const real = L.auditLedger();
  eq(real.level, 'NONE', '④ 当前真实台账必须判 NONE', 'VERDICT');
  eq(real.ok, false, '④ 当前真实台账不得 ok', 'VERDICT');
  ok(real.codes.indexOf('NO_FIELD_SOURCE') >= 0, '④ 应报 NO_FIELD_SOURCE', 'VERDICT');
  ok(real.codes.indexOf('COVERAGE_ZERO') >= 0, '④ 应报 COVERAGE_ZERO', 'VERDICT');
  eq(real.readiness.readyCount, 0, '④ 当前无任务可执行', 'VERDICT');
  ok(typeof real.disclosure === 'string' && real.disclosure.length > 0, '④ 必须给中文披露文案', 'VERDICT');
  ok(real.disclosure.indexOf('0%') >= 0, '④ 披露文案必须写明覆盖率为 0(不得含糊)', 'VERDICT');

  // 正向自证:喂齐**全部**现场数据必须变绿,否则断言恒红。
  // 注意 DT-307(参数发布与版本)的支撑集里**没有**任何现场来源 —— 它按设计只靠
  // 厂商样本 + 演示配置,所以"全部现场数据到位"也到不了 SUFFICIENT。这不是缺陷,
  // 而是 WBS 的真实依赖:DT-307 的验收句是「DEMO/MEASURED/FITTED 分明」,它需要
  // 的正是"分得清的来源标签",而不是现场样本。因此 SUFFICIENT 的正向自证必须用
  // **把 DT-307 也纳入现场支撑**的台账来做,否则测的是"能不能永远达不到 SUFFICIENT"。
  const allField = withCollected(['SRC-MES-STATION-LOG', 'SRC-PLC-TEMPER-CURVE', 'SRC-MANUAL-STATION-TIMING', 'SRC-QC-DEFECT-LOG', 'SRC-ENERGY-METER']);
  const fedNotReady = L.auditLedger(allField);
  eq(fedNotReady.level, 'PARTIAL', '④ 现场数据齐备但 DT-307 无现场支撑 ⇒ 只能是 PARTIAL(真实依赖)', 'VERDICT');
  ok(fedNotReady.readiness.rows.find((r) => r.taskId === 'DT-307').canDo === false, '④ DT-307 不得因现场数据到位而变可执行', 'VERDICT');

  // 真正的 SUFFICIENT 正向自证:额外让质检来源声明它也能支撑 DT-307。
  // 这是**测判据有没有分辨力**用的构造样本,不是产品台账。
  const with307 = allField.map((s) => (s.id === 'SRC-QC-DEFECT-LOG'
    ? Object.freeze({ ...s, supports: Object.freeze([...s.supports, 'DT-307']) })
    : s));
  const fed = L.auditLedger(with307);
  eq(fed.level, 'SUFFICIENT', '④ 喂齐全部依赖后必须判 SUFFICIENT(正向自证)', 'VERDICT');
  eq(fed.ok, true, '④ 齐备时 ok 必须为 true', 'VERDICT');
  eq(fed.codes.length, 0, '④ 齐备时不应有告警码', 'VERDICT');

  // 只喂一部分 ⇒ PARTIAL 而不是 SUFFICIENT
  const part = L.auditLedger(withCollected(['SRC-MANUAL-STATION-TIMING']));
  eq(part.level, 'INSUFFICIENT', '④ 只有人工计时(半覆盖且任务不全)必须判 INSUFFICIENT', 'VERDICT');
  ok(part.ok === false, '④ 部分数据不得 ok', 'VERDICT');

  // 中间态:MES + PLC + 质检 ⇒ 覆盖满但能耗无支撑 ⇒ PARTIAL
  const mid = L.auditLedger(withCollected(['SRC-MES-STATION-LOG', 'SRC-PLC-TEMPER-CURVE', 'SRC-QC-DEFECT-LOG']));
  eq(mid.level, 'PARTIAL', '④ 覆盖满但仍有缺口 ⇒ PARTIAL', 'VERDICT');
  eq(mid.coverage.coverage, 1, '④ 中间态覆盖率应为 1', 'VERDICT');
  ok(mid.gaps.length > 0, '④ 中间态仍应列出未闭合缺口', 'VERDICT');

  // 等级单调性:数据越多等级不得倒退
  const rank = { NONE: 0, INSUFFICIENT: 1, PARTIAL: 2, SUFFICIENT: 3 };
  ok(rank[real.level] <= rank[part.level], '④ NONE ≤ INSUFFICIENT(等级单调)', 'VERDICT');
  ok(rank[part.level] <= rank[mid.level], '④ INSUFFICIENT ≤ PARTIAL(等级单调)', 'VERDICT');
  ok(rank[mid.level] <= rank[fed.level], '④ PARTIAL ≤ SUFFICIENT(等级单调)', 'VERDICT');

  // 逐任务就绪:当前全部 false,且必须带披露
  for (const row of real.readiness.rows) {
    eq(row.canDo, false, `④ ${row.taskId} 当前不应可执行`, 'VERDICT');
    eq(row.mustDisclose, true, `④ ${row.taskId} 缺现场数据必须要求披露`, 'VERDICT');
    ok(row.disclosure.indexOf('实测') >= 0, `④ ${row.taskId} 披露文案必须点明"不得表述为实测"`, 'VERDICT');
  }
  // 喂 MES 后 DT-305/306/308 应变可执行,DT-307 仍否(它只靠厂商样本)
  const fedRows = L.auditTaskReadiness(withCollected(['SRC-MES-STATION-LOG', 'SRC-QC-DEFECT-LOG']));
  eq(fedRows.rows.find((r) => r.taskId === 'DT-305').canDo, true, '④ MES 到位后 DT-305 可执行', 'VERDICT');
  eq(fedRows.rows.find((r) => r.taskId === 'DT-307').canDo, false, '④ DT-307 只靠厂商样本,不得算可执行', 'VERDICT');
  ok(fedRows.rows.find((r) => r.taskId === 'DT-307').weakBackers.length > 0, '④ DT-307 应把厂商样本列为弱支撑', 'VERDICT');
}

// ---------- ⑤ 缺口排序 + 未知覆盖符号抛错 ----------
{
  const gaps = L.gapList(L.LEDGER);
  ok(gaps.length >= 5, '⑤ 当前应至少有 5 条未闭合缺口', 'GAP');
  // 排序:解锁任务数降序
  for (let i = 1; i < gaps.length; i += 1) {
    ok(gaps[i - 1].unlockCount >= gaps[i].unlockCount, `⑤ 缺口第 ${i} 位的解锁数不得高于前一位`, 'GAP');
  }
  // 同解锁数时按 id 升序(稳定可复核)
  for (let i = 1; i < gaps.length; i += 1) {
    if (gaps[i - 1].unlockCount === gaps[i].unlockCount) {
      ok(gaps[i - 1].sourceId <= gaps[i].sourceId, `⑤ 同解锁数的第 ${i} 位应按 id 升序`, 'GAP');
    }
  }
  // MES 必须排第一(它解锁 305/306/308 三项)
  eq(gaps[0].sourceId, 'SRC-MES-STATION-LOG', '⑤ MES 过站流水必须排第一(解锁最多)', 'GAP');
  ok(gaps[0].unlockCount >= 3, '⑤ MES 至少解锁 3 项任务', 'GAP');
  // 每条缺口都要给"先补哪个字段"与样本门槛
  for (const g of gaps) {
    ok(typeof g.firstField === 'string' && g.firstField.length > 0, `⑤ 缺口 ${g.sourceId} 必须指出首个待补字段`, 'GAP');
    ok(g.neededSamples > 0, `⑤ 缺口 ${g.sourceId} 必须给样本门槛(不得为 0)`, 'GAP');
    ok(typeof g.reason === 'string' && g.reason.length > 0, `⑤ 缺口 ${g.sourceId} 必须有原因`, 'GAP');
  }
  // 已可用的来源不得出现在缺口清单里
  const fedGaps = L.gapList(withCollected(['SRC-MES-STATION-LOG']));
  ok(fedGaps.every((g) => g.sourceId !== 'SRC-MES-STATION-LOG'), '⑤ 已采集来源不得出现在缺口清单', 'GAP');

  // 纪律 A:未知覆盖符号必须抛错,不得静默返回空
  let threw = false;
  try { L.expandCoverage('TOTALLY_UNKNOWN_SYMBOL'); } catch { threw = true; }
  eq(threw, true, '⑤ 未知覆盖符号必须抛错(纪律 A)', 'GAP');
  threw = false;
  try { L.expandCoverage('EQ-CUT-01,EQ-NOT-A-STATION'); } catch { threw = true; }
  eq(threw, true, '⑤ 覆盖列表含未知资源必须抛错', 'GAP');
  threw = false;
  try { L.expandCoverage(undefined); } catch { threw = true; }
  eq(threw, true, '⑤ 缺 covers 必须抛错(B:缺参数不得默认)', 'GAP');
  threw = false;
  try { L.expandCoverage([]); } catch { threw = true; }
  eq(threw, true, '⑤ 空覆盖数组必须抛错', 'GAP');
  // 合法简写必须能展开
  eq(L.expandCoverage('EQ-CUT-01').length, 1, '⑤ 单资源 id 可展开', 'GAP');
  eq(L.expandCoverage('STEEL_LINE_ALL_OPERATIONS').length, 14, '⑤ 全工序符号展开 14 站', 'GAP');
}

// ---------- ⑥ 产品侧真实消费(纪律 E) ----------
{
  const boot = stripComments(read('src/dt-boot.js'));
  const panel = stripComments(read('src/ui/dt-ops-panel.js'));
  ok(boot.indexOf('data-availability-ledger.js') >= 0, '⑥ dt-boot 必须 import 台账模块', 'WIRE');
  ok(boot.indexOf('auditDataLedger') >= 0, '⑥ dt-boot 必须真的调用 auditLedger', 'WIRE');
  ok(boot.indexOf('dataBoundaryVerdict()') >= 0, '⑥ dt-boot 必须经 dataBoundaryVerdict 求值', 'WIRE');
  ok(boot.indexOf('window.__DT_OPS__.dataBoundary = dataBoundary') >= 0, '⑥ 钩子必须暴露 dataBoundary', 'WIRE');
  ok(panel.indexOf('updateDataBoundary') >= 0, '⑥ 面板必须提供 updateDataBoundary', 'WIRE');
  ok(boot.indexOf('panel.updateDataBoundary(dataBoundary)') >= 0, '⑥ dt-boot 必须真的调面板方法(否则 0 引用=缺陷)', 'WIRE');
  // 面板三行文案必须真的存在于产品代码里
  ok(panel.indexOf('数据边界') >= 0, '⑥ 面板必须有"数据边界"文案', 'WIRE');
  ok(panel.indexOf('覆盖:') >= 0, '⑥ 面板必须有覆盖行', 'WIRE');
  ok(panel.indexOf('待办就绪:') >= 0, '⑥ 面板必须有待办就绪行', 'WIRE');
  ok(panel.indexOf('下一缺口:') >= 0, '⑥ 面板必须有下一缺口行', 'WIRE');
  // 保守:面板不得出现"实测"字样冒充(数据边界是披露,不是宣称)
  ok(panel.indexOf('现场数据齐备') >= 0, '⑥ SUFFICIENT 文案必须明确说"现场数据"', 'WIRE');
  // 单一事实源:面板不得自己算覆盖率(出现 Math.round(coverage*100) 之类即越权)
  ok(panel.indexOf('auditLedger') < 0, '⑥ 面板不得自己调台账(单一事实源在 dt-boot)', 'WIRE');
}

// ---------- ⑦ 面板垫片行为 ----------
{
  // 最小 DOM 垫片:只复刻本模块用到的语义(createElement / className / textContent /
  // dataset / setAttribute / appendChild / title)。不引第三方依赖。
  function makeDoc() {
    const mk = (tag) => ({
      tagName: tag.toUpperCase(), className: '', textContent: '', dataset: {}, attrs: {}, children: [], style: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      addEventListener() {},
    });
    const body = mk('body');
    const head = mk('head');
    return { body, head, documentElement: mk('html'), createElement: mk, getElementById: () => null };
  }
  const doc = makeDoc();
  const { createDtOpsPanel } = await import('../src/ui/dt-ops-panel.js');
  const panel = createDtOpsPanel({ doc, onAction: () => {} });
  ok(panel !== null, '⑦ 面板应能创建', 'DOM');
  ok(typeof panel.updateDataBoundary === 'function', '⑦ 必须导出 updateDataBoundary', 'DOM');

  // 合法输入:NONE 必须显示"无现场数据",且不得出现"齐备"
  panel.updateDataBoundary({ level: 'NONE', coverageText: '0/14 工序 · 0%', readyText: '0/4 项可执行', nextGapText: 'MES 过站流水(缺 pieceId)', disclosure: '披露' });
  const texts = [];
  (function walk(n) { if (!n) return; if (typeof n.textContent === 'string' && n.textContent) texts.push(n.textContent); (n.children || []).forEach(walk); })(panel.root);
  const joined = texts.join(' | ');
  ok(joined.indexOf('无现场数据') >= 0, '⑦ NONE 应显示"无现场数据"', 'DOM');
  ok(joined.indexOf('齐备') < 0, '⑦ NONE 不得显示"齐备"', 'DOM');
  ok(joined.indexOf('0/14 工序') >= 0, '⑦ 覆盖行应渲染实际数字', 'DOM');
  ok(joined.indexOf('0/4 项可执行') >= 0, '⑦ 就绪行应渲染实际数字', 'DOM');
  ok(joined.indexOf('MES 过站流水') >= 0, '⑦ 下一缺口应渲染实际名称', 'DOM');

  // SUFFICIENT 必须真的显示"现场数据齐备"(证明不是恒显示 NONE)
  const doc2 = makeDoc();
  const panel2 = createDtOpsPanel({ doc: doc2, onAction: () => {} });
  panel2.updateDataBoundary({ level: 'SUFFICIENT', coverageText: '14/14 工序 · 100%', readyText: '4/4 项可执行', nextGapText: '无未闭合缺口', disclosure: '齐备' });
  const texts2 = [];
  (function walk(n) { if (!n) return; if (typeof n.textContent === 'string' && n.textContent) texts2.push(n.textContent); (n.children || []).forEach(walk); })(panel2.root);
  ok(texts2.join(' | ').indexOf('现场数据齐备') >= 0, '⑦ SUFFICIENT 必须显示"现场数据齐备"(判据有正向分辨力)', 'DOM');

  // 非法输入(null / undefined / 无 level)不得显示"齐备"
  for (const bad of [null, undefined, {}, { level: 123 }]) {
    const d = makeDoc();
    const p = createDtOpsPanel({ doc: d, onAction: () => {} });
    p.updateDataBoundary(bad);
    const t = [];
    (function walk(n) { if (!n) return; if (typeof n.textContent === 'string' && n.textContent) t.push(n.textContent); (n.children || []).forEach(walk); })(p.root);
    const s = t.join(' | ');
    ok(s.indexOf('待求值') >= 0, `⑦ 非法输入(${JSON.stringify(bad)})应显示"待求值"`, 'DOM');
    ok(s.indexOf('齐备') < 0, `⑦ 非法输入(${JSON.stringify(bad)})不得显示"齐备"(纪律 D)`, 'DOM');
  }
}

// ---------- 汇总 ----------
const total = pass + fails.length;
console.log(`DT-301 数据可用性台账守卫:${pass}/${total}`);
if (fails.length > 0) {
  console.log('失败明细:');
  for (const f of fails) console.log('  ✗ ' + f);
  console.log('归属标签:', JSON.stringify(TAGS));
  process.exit(1);
}
console.log('全部通过');
