// P1 ⑤c 后续子项(2026-11-12):订单·追踪面板状态灯五态「单一事实源」守卫
// 溯源 BACKLOG.md 09:56 完成记录 ⑨「下一轮唯一任务」(按标题检索;行号会漂移) /
//       docs/2026-11-12-0914-M2-独立证伪复核.md 4.5 节(M5 判据与 ≤10 文件边界建议) /
//       docs/cockpit-interaction-redesign.md §3.3·§5 /
//       docs/authenticity-params.md §16.5(语义层边界)·§20(本轮参数对照表)
//
// M5 可证伪判据(先定判据后落地,非存在性断言):
//   ① 词表:订单交期状态灯仅 done/over/tight/prod/plan 五态,冻结;
//      非法/空一律回退 plan(与改造前色值表缺省分支逐位一致);
//   ② 映射唯一:五态 → 主题令牌键 / CSS 变量名 / hex / 中文标签 / 渲染色值
//      与独立字面量期望逐位相等(不 import 业务常量求期望);事实源源码零
//      6 位 hex 字面量、零完整 var(--scada-*) 字面量,varOf 与 theme.js 同式;
//   ③ 分档规则:orderLampOf() 与改造前 _row 的 if/else 链逐位一致(含 <= 边界);
//      真实 OrderBoard.snapshot() 五态行为级复算;
//   ④ 消费点:三文件(派生层 / 渲染层 / main.js 遥测层)零硬编码五态字面量,
//      全部调用事实源;硬编码检查抽成可复用过滤器 hardcodeFindings(seg),旧写法
//      注入消费段切片的内存字符串副本重跑同一过滤器须精确检出且归因排他,
//      恒空过滤器注入同一主体断言集须失败;渲染分支由零 DOM 纯函数
//      orderLampRowAttrs() 真实消费(结构化调用断言)。P2-3 清理:正常态不再
//      重复 18 条 !findings.includes(label) 同义反复,label 级归因改在注入态做。
//   ④b 遥测值等价(2026-11-12 14:24 轮):isUrgentOrderLamp() 与改造前
//      `r.lamp === 'tight' || r.lamp === 'over'` 在五态 + 非法态逐位一致,
//      真实 OrderBoard 混合快照的新旧口径紧急计数相等;main.js 遥测段切片
//      零五态字面量,旧双条件注入同一过滤器须精确检出 1 项。
//   ⑤ 证伪对照:读取生产源码文本 → 内存构造变异字符串副本(不写盘、不篡改真源码)
//      → data: URL 动态加载 → 注入同一可复用判据 orderLampVerdict(mod) 重跑;
//      原始 0 违规,三类预设变异(词表扩写 / 令牌键错配 / 标签篡改)各返回
//      精确违规项;归因排他用独立字面量集合逐位相等;section5(fn) 主体断言集
//      恒空判据注入须产 ≥4 条失败(取代恒真摆设式反向自证)。
//   ⑥ 文档-代码一致性:params §20 / BACKLOG 完成记录 / 设计文档 §5 回填前须失败;
//      §20 表行「模型取值」列结构化解析 + 十行逐行异源锚点(独立字面量 ↔ 代码
//      行为输出 ↔ 表内登记值),抹掉任一行登记值须被精确检出(防登记值自证)。
//   ⑦ 零视觉变化:五个主题令牌数值 + 五态渲染色值 + CSS 规则 + 初始 DOM 逐位未改;
//      跨语义层边界:产线灯三态 / 告警等级色 / 设备四态色 / 安灯塔六色 /
//      追踪面板工序状态色未被迁移或硬对照。
//   ⑧ 行为级:零 DOM 纯函数真实执行 + 真实 OrderBoard 五态快照与汇总计数,
//      非仅静态存在性。
//
// 注意:期望值一律独立写死,避免「登记值自证」(M2 红队历史缺陷范式);
//       自指断言的正则一律分段拼接构造,避免断言文本自身命中造成假阳性。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ORDER_LAMP_KEYS, ORDER_LAMP_LABELS, ORDER_LAMP_TOKENS, ORDER_LAMP_VAR_STATES,
  ORDER_LAMP_IN_PROD, ORDER_LAMP_FALLBACK, ORDER_LAMP_OVERDUE_STATE,
  ORDER_LAMP_URGENT, ORDER_LAMP_ETA_TINT, isUrgentOrderLamp,
  normalizeOrderLamp, orderLampToken, orderLampVar, orderLampHex, orderLampLabel,
  orderLampColor, orderLampAnimation, orderLampEtaColor, orderLampRowAttrs,
  orderLampOf, orderLampSignature,
} from '../src/config/order-lamp-palette.js';
import { UI_THEME } from '../src/config/ui-theme.js';
import { OrderBoard } from '../src/data/order-board.js';
import { SIM } from '../src/config/simulation-config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}
const eq = (got, want, msg) => assert(got === want, `${msg}(实得 ${String(got)},期望 ${String(want)})`);

// ---------------- 独立字面量期望(唯一权威来源,不取自业务模块) ----------------
const KEYS = Object.freeze(['done', 'over', 'tight', 'prod', 'plan']);
const LABEL = Object.freeze({
  done: '已完工', over: '超期', tight: '紧张', prod: '生产中', plan: '计划',
});
const TOKEN = Object.freeze({
  done: 'greenBright', over: 'red', tight: 'yellow', prod: 'cyan', plan: 'textFaint',
});
const VAR = Object.freeze({
  done: 'var(--scada-green-bright)', over: 'var(--scada-red)',
  tight: 'var(--scada-yellow)', prod: 'var(--scada-cyan)',
  plan: 'var(--scada-text-faint)',
});
const HEX = Object.freeze({
  done: '#5ad06a', over: '#ff5a5a', tight: '#ffb03c',
  prod: '#8fd0ff', plan: '#5f7085',
});
// 改造前 order-panel.js LAMP_COLOR 五值(plan 为 CSS 变量形式,可读性覆盖层口径)
const COLOR = Object.freeze({
  done: '#5ad06a', over: '#ff5a5a', tight: '#ffb03c',
  prod: '#8fd0ff', plan: 'var(--scada-text-faint)',
});
const BLINK = 'obBlink .8s steps(2,start) infinite';
const NO_BLINK = 'none';
const ETA_DEFAULT = 'var(--scada-text)';
const IN_PROD = Object.freeze(['prod', 'tight', 'over']);
const ETA_TINT = Object.freeze(['over', 'tight']);
// 遥测 order.urgentCount 的紧急态(独立字面量,不取自业务模块)
const URGENT = Object.freeze(['tight', 'over']);
// 改造前 refresh 两条三元式逐位推导的超期态渲染属性
const ROW_OVER = Object.freeze({
  color: '#ff5a5a', animation: BLINK, label: '超期', etaColor: '#ff5a5a',
});
const SIG = Object.freeze([
  VAR.done, VAR.over, VAR.tight, VAR.prod, VAR.plan,
].sort());
// 令牌名 → CSS 变量名的独立复算(与 src/ui/theme.js 的 toVarName 同式)
const varOf = (key) => `var(--scada-${key.replace(/([A-Z])/g, '-$1').toLowerCase()})`;

// ---------------- 消费点切片与硬编码过滤器(④ 静态守卫 / ⑥ 逐行锚点共用) ----------------
const op = read('src/ui/order-panel.js');
const ob = read('src/data/order-board.js');
const mj = read('src/main.js');
const opInit = op.slice(op.indexOf('export function createOrderPanel()'), op.indexOf('function refresh(snap)'));
const opRefresh = op.slice(op.indexOf('function refresh(snap)'), op.indexOf('return { root, refresh }'));
// P2-1:第三消费点 = main.js 的遥测演示源段(按定义锚点切片,不用全文避免误命中)
const mjTelemetry = mj.slice(
  mj.indexOf('const telemetryDemoSource = new DemoTelemetrySource({'),
  mj.indexOf('const telemetryManager = new TelemetryManager({'),
);
const HARDCODE_RULES = Object.freeze([
  ['const LAMP_COLOR = {', '硬编码五态色值表'],
  ["done: '#5ad06a'", '硬编码 done 色值'],
  // M2 复算后恢复宽式 needle:收紧为 `r.lamp === 'over' ?` 会漏检历史倒计时
  // 着色与顺序反转写法(见 14:24 M2 报告 2.2),故保留宽式 + 下面两条遥测规则
  ["r.lamp === 'over'", '硬编码超期闪烁判定'],
  ["lamp = 'done'", '硬编码分档 done'],
  ["lampText = '已完工'", '硬编码中文标签'],
  ["'obBlink .8s steps(2,start) infinite'", '硬编码闪烁动画'],
  // P2-1 新增:main.js 遥测层的旧双条件,正序与顺序反转两种历史写法均须检出。
  // 宽式 needle 使这两条会与「硬编码超期闪烁判定」同时命中,归因改按标签集合判定。
  ["r.lamp === 'tight' || r.lamp === 'over'", '硬编码遥测紧急态双条件'],
  ["r.lamp === 'over' || r.lamp === 'tight'", '硬编码遥测紧急态双条件'],
]);
function hardcodeFindings(seg) {
  return HARDCODE_RULES.filter(([needle]) => seg.includes(needle)).map(([, label]) => label);
}
// 旧写法注入靶标(独立字面量;仅用于内存字符串副本,不写盘、不篡改真源码)
const OLD_LAMP_SNIPPET = 'const LAMP_COLOR = {};';
const OLD_TERNARY_SNIPPET = "const blink = r.lamp === 'over' ? 'none' : 'none';";
const OLD_URGENT_SNIPPET = "(r) => r.lamp === 'tight' || r.lamp === 'over'";
// 历史顺序反转写法(M2 2.2):旧守卫漏检,新规则须检出
const OLD_URGENT_REVERSED = "(r) => r.lamp === 'over' || r.lamp === 'tight'";
// 历史倒计时着色写法(1114 备份 order-panel.js:99,收紧 needle 曾漏检)
const OLD_ETA_TINT_SNIPPET = "const eta = r.lamp === 'over' || r.lamp === 'tight' ? c : t;";

// ---------------- ① 词表与归一 ----------------
section('① 订单灯五态词表与归一');
{
  eq(JSON.stringify(ORDER_LAMP_KEYS), JSON.stringify(KEYS), '五态词表恰为 done/over/tight/prod/plan');
  eq(Object.isFrozen(ORDER_LAMP_KEYS), true, '词表冻结(防运行时篡改)');
  eq(Object.isFrozen(ORDER_LAMP_LABELS), true, '中文标签表冻结');
  eq(Object.isFrozen(ORDER_LAMP_TOKENS), true, '令牌映射表冻结');
  eq(Object.isFrozen(ORDER_LAMP_VAR_STATES), true, 'var 态集合冻结');
  eq(Object.keys(ORDER_LAMP_LABELS).sort().join(','), [...KEYS].sort().join(','), '标签表恰好覆盖五态');
  eq(Object.keys(ORDER_LAMP_TOKENS).sort().join(','), [...KEYS].sort().join(','), '令牌表恰好覆盖五态');
  eq(ORDER_LAMP_FALLBACK, 'plan', '非法态回退 = plan');
  eq(JSON.stringify(ORDER_LAMP_VAR_STATES), JSON.stringify(['plan']), '仅 plan 走 CSS 变量(可读性覆盖层口径)');
  eq(JSON.stringify(ORDER_LAMP_IN_PROD), JSON.stringify(IN_PROD), '生产中汇总集合与改造前三条件一致');
  eq(ORDER_LAMP_OVERDUE_STATE, 'over', '超期态常量 = over');
  eq(JSON.stringify(ORDER_LAMP_URGENT), JSON.stringify(URGENT), '遥测紧急态集合与独立字面量逐位相等');
  eq(Object.isFrozen(ORDER_LAMP_URGENT), true, '遥测紧急态集合冻结(防运行时篡改)');
  // 同值不同语义:引用比较是恒真摆设(14:24 M2 1a / 变异 F 实证:值拷贝重排别名
  // 仍 316/0),改查事实源文本的独立声明形式,并在 ⑤ 段用「ETA_TINT 被篡改后
  // URGENT 不变」的内存变异做行为级验证。
  const paletteForDecl = read('src/config/order-lamp-palette.js');
  const URGENT_DECL = new RegExp([
    'export const ORDER_LAMP_URGENT', '\\s*=\\s*Object\\.freeze\\(\\[',
    "'tight'", ',\\s*', "'over'", '\\]\\)',
  ].join(''));
  assert(URGENT_DECL.test(paletteForDecl), '紧急态集合以独立 Object.freeze 字面量声明');
  assert(!paletteForDecl.includes('[...ORDER_LAMP_ETA_TINT]'),
    '紧急态集合未以值拷贝方式别名到 ETA_TINT(防变异 F)');
  const ALIAS_DECL = new RegExp(['ORDER_LAMP_URGENT', '\\s*=\\s*ORDER_LAMP_ETA_TINT'].join(''));
  assert(!ALIAS_DECL.test(paletteForDecl), '紧急态集合未直接别名到 ETA_TINT(文本级)');
  for (const k of KEYS) eq(normalizeOrderLamp(k), k, `归一:${k} 保持`);
  eq(normalizeOrderLamp('unknown'), 'plan', '归一:非法态回退 plan');
  eq(normalizeOrderLamp(undefined), 'plan', '归一:空值回退 plan');
  eq(normalizeOrderLamp(null), 'plan', '归一:null 回退 plan');
  eq(normalizeOrderLamp('done '), 'plan', '归一:带空格的伪合法态回退 plan');
}

// ---------------- ② 映射唯一 + var/hex/标签/色值 独立对照 ----------------
section('② 五态映射唯一且与独立字面量逐位相等');
{
  for (const k of KEYS) {
    eq(orderLampToken(k), TOKEN[k], `${k} 令牌键`);
    eq(orderLampVar(k), VAR[k], `${k} 的 CSS 变量名`);
    eq(orderLampHex(k), HEX[k], `${k} 的真实 hex`);
    eq(orderLampColor(k), COLOR[k], `${k} 的渲染色值(与改造前逐位一致)`);
    eq(orderLampLabel(k), LABEL[k], `${k} 的中文标签`);
    eq(varOf(TOKEN[k]), VAR[k], `${k} 令牌键按 toVarName 独立复算一致`);
  }
  eq(varOf('greenBright'), 'var(--scada-green-bright)', 'camelCase → kebab 规则:greenBright');
  eq(varOf('textFaint'), 'var(--scada-text-faint)', 'camelCase → kebab 规则:textFaint');
  const themeJs = read('src/ui/theme.js');
  assert(themeJs.includes("key.replace(/([A-Z])/g, '-$1').toLowerCase()"),
    '主题注入层 toVarName 与本文件 varOf 同式(可复算)');
  // 色值不在事实源里写死:全文零 6 位 hex 字面量(注释里亦不允许)
  const src = read('src/config/order-lamp-palette.js');
  assert(!/#[0-9a-fA-F]{6}\b/.test(src), '事实源零 6 位 hex 色值字面量(数值源仍是 ui-theme.js)');
  // 零完整 var(--scada-xxx) 字面量:只允许模板串 var(--scada-${name}) 这一形式
  const HARD_VAR = new RegExp(['var\\(', '--scada-', '[a-z-]+\\)'].join(''));
  assert(!HARD_VAR.test(src), '事实源零完整 var(--scada-*) 字面量(由 varOf 生成)');
  assert(src.includes("from './ui-theme.js'"), '事实源从 ui-theme.js 取色值');
  eq(JSON.stringify(orderLampSignature()), JSON.stringify(SIG), '映射指纹五态变量名集合与独立字面量逐位相等');
  eq(orderLampSignature().length, 5, '映射指纹基数为 5(去重后)');
}

// ---------------- ③ 分档规则(与改造前 if/else 链逐位一致) ----------------
section('③ 分档规则与真实 OrderBoard 行为级复算');
{
  // 独立复算改造前表达式(不 import 业务模块求期望)
  const legacy = ({ done, count, eta, now, status, inWip, takt }) => {
    const remain = Math.max(0, eta - now);
    if (done >= count) return 'done';
    else if (eta < now) return 'over';
    else if (remain <= (count - done) * takt) return 'tight';
    else if (status === '生产中' || inWip > 0 || done > 0) return 'prod';
    else return 'plan';
  };
  const cases = [
    { done: 0, count: 6, eta: 320, now: 0, status: '计划', inWip: 0, takt: 14 },
    { done: 6, count: 6, eta: 10, now: 20, status: '生产中', inWip: 0, takt: 14 }, // 完工优先于超期
    { done: 2, count: 6, eta: 10, now: 20, status: '生产中', inWip: 0, takt: 14 },
    { done: 0, count: 6, eta: 84, now: 0, status: '生产中', inWip: 0, takt: 14 },  // <= 边界
    { done: 0, count: 6, eta: 84.1, now: 0, status: '生产中', inWip: 0, takt: 14 },
    { done: 1, count: 6, eta: 320, now: 120, status: '生产中', inWip: 1, takt: 14 },
    { done: 0, count: 6, eta: 320, now: 0, status: '生产中', inWip: 0, takt: 14 },  // status 触发 prod
    { done: 0, count: 6, eta: 320, now: 0, status: '计划', inWip: 1, takt: 14 },    // inWip 触发 prod
    { done: 0, count: 6, eta: 320, now: 0, status: '计划', inWip: 0, takt: 0 },     // takt=0 → plan
    { done: 0, count: 0, eta: 320, now: 0, status: '计划', inWip: 0, takt: 14 },    // 空订单 → done
    { done: 0, count: 6, eta: 0, now: 0, status: '计划', inWip: 0, takt: 14 },      // eta=now → tight
  ];
  for (const c of cases) {
    eq(orderLampOf(c), legacy(c), `分档(${JSON.stringify(c)}) 与改造前逐位一致`);
  }
  eq(orderLampOf(cases[1]), 'done', '完工优先于超期(done>=count 判定在前)');
  eq(orderLampOf(cases[3]), 'tight', '剩余恰等于剩余产能 → 紧张(<= 边界)');
  eq(orderLampOf(cases[8]), 'plan', 'takt=0 且无在制 → 计划');

  // 真实 OrderBoard 五态行为级复算
  const board = new OrderBoard(SIM);
  const mkOrder = (over) => Object.assign(
    { id: 'PO-001', customer: '测试客户', type: '中空', count: 6, done: 0, status: '计划', eta: 320 }, over,
  );
  const fakeFlow = (pieces = {}, time = 0) => {
    const map = new Map();
    for (const [id, p] of Object.entries(pieces)) map.set(id, { orderId: p.orderId, state: p.state });
    return { pieces: map, order: Object.keys(pieces), time };
  };
  const scenarios = [
    ['plan', mkOrder(), fakeFlow(), 0],
    ['prod', mkOrder({ status: '生产中', done: 1 }), fakeFlow({ g1: { orderId: 'PO-001', state: 'TEMPERING' } }), 120],
    ['tight', mkOrder({ eta: 50, status: '生产中' }), fakeFlow(), 0],
    ['over', mkOrder({ eta: 10, status: '生产中', done: 2 }), fakeFlow(), 20],
    ['done', mkOrder({ status: '完工', done: 6 }), fakeFlow(), 999],
  ];
  for (const [want, order, flow, now] of scenarios) {
    const row = board.snapshot({ orders: [order], flow, now, takt: 14 }).rows[0];
    eq(row.lamp, want, `真实 OrderBoard:${want} 分档`);
    eq(row.lampText, LABEL[want], `真实 OrderBoard:${want} 中文标签由事实源派生`);
    eq(row.overdue, want === 'over', `真实 OrderBoard:${want} overdue 派生`);
  }
  // 汇总计数由事实源常量派生
  const mixed = board.snapshot({
    orders: [mkOrder(), mkOrder({ id: 'PO-002', status: '生产中', done: 1 }),
      mkOrder({ id: 'PO-003', eta: 50 }), mkOrder({ id: 'PO-004', eta: 10, done: 2 }),
      mkOrder({ id: 'PO-005', done: 6 })],
    flow: fakeFlow(), now: 20, takt: 14,
  });
  eq(mixed.total, 5, '混合快照 5 行');
  eq(mixed.planned, 1, 'planned 由 ORDER_LAMP_PLANNED 派生');
  eq(mixed.doneOrders, 1, 'doneOrders 由 ORDER_LAMP_DONE 派生');
  eq(mixed.inProd, 3, 'inProd 由 ORDER_LAMP_IN_PROD 派生(prod/tight/over)');
}

// ---------------- ④ 三消费点静态守卫 + 旧写法注入过滤器重跑(P2-1 / P2-3) ----------------
section('④ 三消费点零硬编码 / 旧写法注入重跑 / 遥测值等价');
{
  assert(opInit.length > 500 && opRefresh.length > 300 && ob.length > 1000,
    '三处原有切片有效(防切片失效致假通过)');
  // M2 1b:end 锚点缺失时 slice(begin,-1) 会膨胀到 16 万字节仍过 >500,须加上下界双检
  const MJ_BEGIN = 'const telemetryDemoSource = new DemoTelemetrySource({';
  const MJ_END = 'const telemetryManager = new TelemetryManager({';
  assert(mj.indexOf(MJ_BEGIN) > 0 && mj.indexOf(MJ_END) > mj.indexOf(MJ_BEGIN),
    '遥测切片上下界锚点均存在且顺序正确(防上界失效致切片膨胀假通过)');
  assert(mjTelemetry.length > 500 && mjTelemetry.length < 5000,
    `遥测切片长度落在 [500,5000) 区间(实得 ${mjTelemetry.length})`);
  assert(op.includes("from '../config/order-lamp-palette.js'"), 'order-panel import 事实源');
  assert(ob.includes("from '../config/order-lamp-palette.js'"), 'order-board import 事实源');
  assert(mj.includes("from './config/order-lamp-palette.js'"), 'main.js import 事实源(第三消费点)');
  assert(opRefresh.includes('orderLampRowAttrs(r.lamp)'), 'refresh 消费零 DOM 纯函数 orderLampRowAttrs()');
  assert(opRefresh.includes('lampAttrs.color') && opRefresh.includes('lampAttrs.animation')
    && opRefresh.includes('lampAttrs.label') && opRefresh.includes('lampAttrs.etaColor'),
  'refresh 把纯函数四个属性全部写入 DOM');
  assert(ob.includes('orderLampOf({') && ob.includes('orderLampLabel(lamp)'), 'order-board 分档与标签由事实源派生');
  assert(ob.includes('ORDER_LAMP_IN_PROD.includes(r.lamp)'), '汇总 inProd 由事实源集合派生');
  assert(ob.includes('ORDER_LAMP_OVERDUE_STATE'), 'overdue 派生由事实源超期态常量');
  // P2-1 第三消费点:遥测段必须调用事实源纯函数且不含五态字面量
  assert(mjTelemetry.includes("'order.urgentCount'"), '遥测段切片确含 order.urgentCount 标签');
  assert(mjTelemetry.includes('isUrgentOrderLamp(r.lamp)'), '遥测 urgentCount 消费事实源纯函数');
  eq(mjTelemetry.split('isUrgentOrderLamp(r.lamp)').length - 1, 1,
    '遥测段恰一处事实源消费点(注入靶标唯一)');
  // M2 1c / 变异 D:`&& false` 保留靶标串却令 urgentCount 恒 0,子串计数检不出;
  // 改把整行回调与独立字面量逐字符比较,任何逻辑破坏都命中。
  const URGENT_CALLBACK = '(r) => isUrgentOrderLamp(r.lamp)';
  const urgentLine = mjTelemetry.split('\n').find((l) => l.includes('isUrgentOrderLamp(r.lamp)')) || '';
  eq(urgentLine.trim(), URGENT_CALLBACK,
    '遥测回调行与独立字面量逐字符相等(防 && false / || true 等逻辑破坏)');
  assert(!mjTelemetry.includes("'tight'") && !mjTelemetry.includes("'over'"),
    '第三消费点零硬编码:遥测段无五态单引号字面量');
  assert(!mj.includes("'tight'") && !mj.includes("'over'"),
    'main.js 全文零五态单引号字面量(第四消费点守卫闭环,M2 4.2)');
  // P2-3 清理:正常态只保留「过滤器零违规」强断言,18 条 !includes(label) 同义反复删除;
  // label 级归因改到注入态执行(此时 findings 非空,断言才具备区分能力)。
  for (const [seg, name] of [
    [opInit, 'order-panel 初始/CSS 段'], [opRefresh, 'order-panel refresh 段'],
    [ob, 'order-board 全文'], [mjTelemetry, 'main.js 遥测段'],
  ]) {
    const findings = hardcodeFindings(seg);
    eq(findings.length, 0, `${name} 过滤器零违规(实得 ${findings.length} 项)`);
  }
  assert(!opRefresh.includes('LAMP_COLOR'), 'refresh 不再引用旧色值表');
  assert(!ob.includes("lamp = 'done'"), 'order-board 不再各自写五态判定链');
  // 旧写法注入消费段切片的内存字符串副本,重跑同一过滤器须精确检出(排他)
  const injectedInit = opInit + '\n' + OLD_LAMP_SNIPPET;
  const injectedRefresh = opRefresh + '\n' + OLD_TERNARY_SNIPPET;
  const injectedMain = mjTelemetry.replace(URGENT_CALLBACK, OLD_URGENT_SNIPPET);
  const injectedMainRev = mjTelemetry.replace(URGENT_CALLBACK, OLD_URGENT_REVERSED);
  const injectedEta = opRefresh + '\n' + OLD_ETA_TINT_SNIPPET;
  assert(injectedMain !== mjTelemetry && injectedMainRev !== mjTelemetry,
    '遥测段两种旧写法注入前提成立(靶标确实被替换)');
  // M2 2.2:宽式 needle 恢复后遥测旧写法会同时命中旧规则,故归因改按**标签集合**判定;
  // 正序 / 顺序反转 / 历史倒计时着色三种历史写法均须检出(消除收紧 needle 的漏检)。
  const sortedLabels = (arr) => [...arr].sort().join('|');
  const URGENT_LABELS = Object.freeze(['硬编码超期闪烁判定', '硬编码遥测紧急态双条件']);
  const INJECTED = Object.freeze([
    [injectedInit, ['硬编码五态色值表'], '初始段'],
    [injectedRefresh, ['硬编码超期闪烁判定'], 'refresh 段'],
    [injectedMain, URGENT_LABELS, '遥测段(正序)'],
    [injectedMainRev, URGENT_LABELS, '遥测段(顺序反转)'],
    [injectedEta, URGENT_LABELS, '历史倒计时着色'],
  ]);
  for (const [seg, expect, name] of INJECTED) {
    const found = hardcodeFindings(seg);
    eq(found.length, expect.length, `${name} 注入态违规项数(实得 ${found.length})`);
    eq(sortedLabels(found), sortedLabels(expect), `${name} 注入态归因标签集合精确(排他)`);
  }
  eq(new Set(INJECTED.map(([, l]) => sortedLabels(l))).size, 3,
    '注入归因标签集合恰 3 类(色值表 / 闪烁 / 遥测双规则,排他基准)');
  // 过滤器反向自证:恒空过滤器注入同一主体断言集须产 ≥5 条失败(含两种历史变体)
  function section4(find) {
    const bad = [];
    const E = (cond, label) => { if (!cond) bad.push(label); };
    E(find(injectedInit).join(',') === '硬编码五态色值表', '注入初始段可检出');
    E(find(injectedRefresh).join(',') === '硬编码超期闪烁判定', '注入 refresh 段可检出');
    const wantU = sortedLabels(URGENT_LABELS);
    E(sortedLabels(find(injectedMain)) === wantU, '注入遥测段可检出');
    E(sortedLabels(find(injectedMainRev)) === wantU, '注入遥测段(顺序反转)可检出');
    E(sortedLabels(find(injectedEta)) === wantU, '历史倒计时着色可检出');
    E(find(opInit).length === 0, '真实初始段零违规');
    E(find(opRefresh).length === 0, '真实 refresh 段零违规');
    E(find(ob).length === 0, '真实 order-board 零违规');
    E(find(mjTelemetry).length === 0, '真实 main.js 遥测段零违规');
    return bad;
  }
  eq(section4(hardcodeFindings).length, 0, '④ 段主体断言集(过滤器可注入)全通过');
  const emptyBad4 = section4(() => []);
  assert(emptyBad4.length >= 5,
    `过滤器反向自证:恒空过滤器注入同一主体须产 ≥5 失败(实得 ${emptyBad4.length})`);
  assert(emptyBad4.includes('注入初始段可检出'), '恒空过滤器下旧写法检出断言同步失效');
  assert(emptyBad4.includes('注入遥测段可检出'), '恒空过滤器下遥测段检出断言同步失效');
  assert(emptyBad4.includes('历史倒计时着色可检出'), '恒空过滤器下历史写法检出断言同步失效');
  // ④b 遥测值等价:新事实源口径与改造前硬编码在五态 + 非法态逐位一致
  const LEGACY_URGENT = (lamp) => lamp === 'tight' || lamp === 'over';
  for (const k of [...KEYS, 'bogus', undefined, null, 'done ']) {
    eq(isUrgentOrderLamp(k), LEGACY_URGENT(k), `遥测紧急态新旧口径等价:${String(k)}`);
  }
  const boardU = new OrderBoard(SIM);
  const mkU = (over) => Object.assign(
    { id: 'PO-001', customer: '测试客户', type: '中空', count: 6, done: 0, status: '计划', eta: 320 }, over,
  );
  const snapU = boardU.snapshot({
    orders: [mkU(), mkU({ id: 'PO-002', status: '生产中', done: 1 }),
      mkU({ id: 'PO-003', eta: 50 }), mkU({ id: 'PO-004', eta: 10, done: 2 }),
      mkU({ id: 'PO-005', done: 6 })],
    flow: null, now: 20, takt: 14,
  });
  eq(snapU.rows.length, 5, '遥测等价复算:混合快照 5 行');
  eq(snapU.rows.filter((r) => isUrgentOrderLamp(r.lamp)).length,
    snapU.rows.filter((r) => LEGACY_URGENT(r.lamp)).length,
    '真实 OrderBoard 混合快照:紧急计数新旧口径逐位相等');
  eq(snapU.rows.filter((r) => isUrgentOrderLamp(r.lamp)).length, 2,
    '混合快照紧急订单恰 2 单(紧张 + 超期,独立字面量期望)');
  assert(snapU.inProd >= snapU.rows.filter((r) => isUrgentOrderLamp(r.lamp)).length,
    '紧急订单数不超过生产中订单数(遥测计数自洽)');
}

// ---------------- ⑤ 读取生产源码 → 内存变异副本 → 注入同一判据重跑 ----------------
section('⑤ 证伪对照:内存变异副本动态加载 + 可复用判据重跑');
{
  // 可复用判据函数:期望值全部为独立字面量;原始模块与变异模块送入同一函数
  function orderLampVerdict(mod) {
    const bad = [];
    const E = (got, want, label) => { if (got !== want) bad.push(`${label}:${String(got)}≠${want}`); };
    try {
      E(JSON.stringify(mod.ORDER_LAMP_KEYS), JSON.stringify(KEYS), '五态词表');
      for (const k of KEYS) {
        E(mod.orderLampVar(k), VAR[k], `${k} 变量名`);
        E(mod.orderLampHex(k), HEX[k], `${k} hex`);
        E(mod.orderLampColor(k), COLOR[k], `${k} 色值`);
        E(mod.orderLampLabel(k), LABEL[k], `${k} 标签`);
      }
      E(JSON.stringify(mod.orderLampRowAttrs('over')), JSON.stringify(ROW_OVER), '超期渲染属性');
      E(JSON.stringify(mod.orderLampSignature()), JSON.stringify(SIG), '映射指纹');
      E(mod.orderLampOf({ done: 6, count: 6, eta: 10, now: 20, status: '生产中', inWip: 0, takt: 14 }),
        'done', '分档:完工优先');
      E(mod.orderLampOf({ done: 0, count: 6, eta: 84, now: 0, status: '生产中', inWip: 0, takt: 14 }),
        'tight', '分档:紧张边界');
      E(mod.orderLampAnimation('over'), BLINK, '闪烁动画');
      E(mod.orderLampEtaColor('over', COLOR.over), COLOR.over, '倒计时着色');
      E(mod.normalizeOrderLamp('bogus'), 'plan', '非法态归一');
      E(JSON.stringify(mod.ORDER_LAMP_VAR_STATES), JSON.stringify(['plan']), 'var 态集合');
      // P2-1:变异模块同样要过「遥测紧急态」判据(三类变异均不应串扰此组)
      E(mod.isUrgentOrderLamp('tight'), true, '紧急态:tight');
      E(mod.isUrgentOrderLamp('over'), true, '紧急态:over');
      E(mod.isUrgentOrderLamp('plan'), false, '紧急态:plan');
      E(JSON.stringify(mod.ORDER_LAMP_URGENT), JSON.stringify(URGENT), '紧急态集合');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }

  // 把 import 行替换为独立字面量环境,使模块可由 data: URL 单独动态加载
  const STANDALONE_THEME = Object.freeze({
    greenBright: '#5ad06a', red: '#ff5a5a', yellow: '#ffb03c',
    cyan: '#8fd0ff', textFaint: '#5f7085',
  });
  const paletteSrc = read('src/config/order-lamp-palette.js');
  const standalone = (text) => text.replace(
    /^import\s*\{[^}]*\}\s*from\s*'[^']*';\s*$/m,
    `const UI_THEME = ${JSON.stringify(STANDALONE_THEME)};`,
  );
  const loadVariant = async (text) => {
    const code = standalone(text);
    assert(!code.includes("from './ui-theme.js'"), '变异模块已去除相对 import(可由 data: URL 加载)');
    const url = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
    return import(url);
  };

  // 三类变异全部在**内存字符串副本**上构造,不写盘、不篡改真源码
  const mutA = paletteSrc.replace(
    "Object.freeze(['done', 'over', 'tight', 'prod', 'plan'])",
    "Object.freeze(['done', 'over', 'tight', 'prod', 'plan', 'fault'])",
  );
  const mutB = paletteSrc.replace("done: 'greenBright'", "done: 'red'");
  const mutC = paletteSrc.replace("done: '已完工'", "done: '完工'");
  assert(mutA !== paletteSrc, '变异 A 注入前提:词表确实被扩写');
  assert(mutB !== paletteSrc, '变异 B 注入前提:done 令牌确实被错配');
  assert(mutC !== paletteSrc, '变异 C 注入前提:done 标签确实被篡改');
  // M2 1a 行为级补强:篡改 ETA_TINT 后 URGENT 必须不变(取代恒真的引用比较判据)
  const mutD = paletteSrc.replace(
    "Object.freeze(['over', 'tight'])",
    "Object.freeze(['over'])",
  );
  assert(mutD !== paletteSrc, '变异 D 注入前提:倒计时着色集合确实被缩窄');
  const self = read('scripts/test-order-lamp-palette.mjs');
  assert(/内存变异副本|内存字符串副本/.test(self) && self.includes('不写盘、不篡改真源码'),
    '⑤ 段措辞边界已文档化(内存字符串副本,非篡改生产源码)');
  const WRITE_RE = new RegExp(['fs', '\\.(write|rename|unlink|mkdir)'].join(''));
  assert(!WRITE_RE.test(self), '⑤ 段零写盘调用(实证「内存变异副本」措辞边界)');
  const [original, modA, modB, modC, modD] = await Promise.all([
    loadVariant(paletteSrc), loadVariant(mutA), loadVariant(mutB), loadVariant(mutC),
    loadVariant(mutD),
  ]);
  // 独立声明的行为级证据:展示规则被改,统计口径纹丝不动(变异 F 式别名会在此失败)
  eq(JSON.stringify(modD.ORDER_LAMP_URGENT), JSON.stringify(URGENT),
    '变异 D(ETA_TINT 被缩窄)后紧急态集合未被带偏(独立声明行为级验证)');
  eq(modD.isUrgentOrderLamp('tight'), true, '变异 D 后 tight 仍判紧急');
  eq(modD.isUrgentOrderLamp('over'), true, '变异 D 后 over 仍判紧急');
  eq(orderLampVerdict(modD).length, 0,
    '变异 D 不串扰 ⑤ 段主判据(词表 / 映射 / 紧急态归因排他)');

  // 归因排他:三类变异的违规标签集合由独立字面量按变异语义推理给出,不从实跑反推。
  const EXPECTED_A = Object.freeze(['五态词表', '映射指纹']);
  const EXPECTED_B = Object.freeze(['done 变量名', 'done hex', 'done 色值', '映射指纹']);
  const EXPECTED_C = Object.freeze(['done 标签']);
  const labelsOf = (bad) => bad.map((x) => x.startsWith('异常:') ? '异常' : x.split(':')[0]);
  const sameSet = (got, want) =>
    got.length === want.length && [...got].sort().join('|') === [...want].sort().join('|');

  function section5(verdict) {
    const bad = [];
    const E = (cond, label) => { if (!cond) bad.push(label); };
    try {
      E(verdict(original).length === 0, '原始生产源码 0 违规');
      const a = verdict(modA), b = verdict(modB), c = verdict(modC);
      E(sameSet(labelsOf(a), EXPECTED_A), `变异 A 归因排他:恰 2 项(实得 ${labelsOf(a).join('/')})`);
      E(sameSet(labelsOf(b), EXPECTED_B), `变异 B 归因排他:恰 4 项(实得 ${labelsOf(b).join('/')})`);
      E(sameSet(labelsOf(c), EXPECTED_C), `变异 C 归因排他:恰 1 项(实得 ${labelsOf(c).join('/')})`);
      E(!a.some((x) => x.startsWith('done 标签')), '变异 A 不串扰 done 标签');
      E(!b.some((x) => x.startsWith('五态词表')), '变异 B 不串扰五态词表');
      E(!c.some((x) => x.startsWith('超期渲染属性')), '变异 C 不影响超期渲染属性(归因精确)');
      E(a.some((x) => x.startsWith('五态词表')), '变异 A 精确命中五态词表');
      E(b.some((x) => x.startsWith('done 变量名')), '变异 B 精确命中 done 变量名');
      E(b.some((x) => x.startsWith('done 色值')), '变异 B 同步命中 done 色值');
      E(c.some((x) => x.startsWith('done 标签')), '变异 C 精确命中 done 标签');
    } catch (e) { bad.push(`异常:${e.message}`); }
    return bad;
  }
  eq(section5(orderLampVerdict).length, 0, '原始判据函数下 ⑤ 段 11 条主体断言全通过');
  const emptyBad = section5(() => []);
  assert(emptyBad.length >= 4,
    `反向自证守卫:恒空判据注入同一 ⑤ 段主体须产生 ≥4 条失败(实得 ${emptyBad.length})`);
  assert(emptyBad.includes('变异 C 精确命中 done 标签'), '恒空判据下变异 C 检出断言同步失效');
}

// ---------------- ⑥ 文档-代码一致性(§20 逐行异源锚点,回填前须失败) ----------------
section('⑥ 文档-代码一致性(§20 逐行锚点 / 完成记录 / 设计文档)');
{
  const params = read('docs/authenticity-params.md');
  const s20 = params.indexOf('### 20.');
  assert(s20 > 0, 'params §20 已登记本轮参数对照表(回填前须失败)');
  assert(params.includes('order-lamp-palette.js') && params.includes('订单灯五态词表单一事实源落地'),
    'params §20 已回填事实源与落地结论(回填前须失败)');
  const tableLines = [];
  if (s20 > 0) {
    for (const l of params.slice(s20).split('\n')) {
      if (/^\|/.test(l)) tableLines.push(l);
      else if (tableLines.length) break;
    }
  }
  const rows = tableLines.filter((l) => !/^\|\s*---/.test(l) && !/^\|\s*参数\s*\|/.test(l));
  eq(rows.length, 10, '§20 参数对照表恰 10 行(结构化解析,非 includes 存在性)');
  const varsInTable = new Set();
  if (rows.length === 10) {
    for (const r of rows) {
      const cells = r.split('|').slice(1, -1).map((s) => s.trim());
      eq(cells.length, 5, `§20 表行五列:${cells[0].slice(0, 12)}`);
      assert(/符合|偏离|待补/.test(cells[4]), `§20 判定列三态之一:${cells[0].slice(0, 12)}`);
      assert(!cells[3].includes('待补'), `§20 偏差列无待补:${cells[0].slice(0, 12)}`);
      for (const m of cells[2].matchAll(/var\(--scada-[a-z-]+\)/g)) varsInTable.add(m[0]);
    }
    eq(rows.filter((r) => /\|\s*\*\*符合/.test(r)).length, 10, '§20 十行判定全「符合」');
  }
  eq(varsInTable.size, 5, '§20「模型取值」列登记 5 个订单灯 CSS 变量(令牌列不遗漏)');
  eq([...varsInTable].sort().join(','), [...SIG].sort().join(','),
    '§20 登记变量名集合与独立字面量期望逐位相等');
  const codeVars = new Set(Object.values(VAR));
  eq(codeVars.size, 5, '独立字面量基准恰 5 个 CSS 变量(不以被测函数为基准)');
  for (const v of varsInTable) assert(codeVars.has(v), `§20 登记的 ${v} 可由独立字面量基准复算得出`);

  // 十行逐行异源锚点(独立字面量 ↔ 代码行为输出 ↔ 表内登记值)
  const ROW_ANCHORS = Object.freeze([
    { param: '五态词表', expect: JSON.stringify(KEYS), actual: () => JSON.stringify(ORDER_LAMP_KEYS),
      probe: "['done','over','tight','prod','plan']" },
    { param: '五态中文标签', expect: JSON.stringify(LABEL),
      actual: () => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, orderLampLabel(k)]))),
      probe: 'orderLampLabel()' },
    { param: 'done 令牌', expect: VAR.done, actual: () => orderLampVar('done'), probe: 'var(--scada-green-bright)' },
    { param: 'over 令牌', expect: VAR.over, actual: () => orderLampVar('over'), probe: 'var(--scada-red)' },
    { param: 'tight 令牌', expect: VAR.tight, actual: () => orderLampVar('tight'), probe: 'var(--scada-yellow)' },
    { param: 'prod 令牌', expect: VAR.prod, actual: () => orderLampVar('prod'), probe: 'var(--scada-cyan)' },
    { param: 'plan 令牌(可读性口径)', expect: COLOR.plan, actual: () => orderLampColor('plan'),
      probe: 'orderLampColor(' },
    { param: '五态分档规则', expect: 'done,over,tight,prod,plan',
      actual: () => [
        { done: 6, count: 6, eta: 10, now: 20, status: '生产中', inWip: 0, takt: 14 },
        { done: 2, count: 6, eta: 10, now: 20, status: '生产中', inWip: 0, takt: 14 },
        { done: 0, count: 6, eta: 84, now: 0, status: '生产中', inWip: 0, takt: 14 },
        { done: 1, count: 6, eta: 320, now: 0, status: '计划', inWip: 0, takt: 14 },
        { done: 0, count: 6, eta: 320, now: 0, status: '计划', inWip: 0, takt: 14 },
      ].map(orderLampOf).join(','), probe: 'orderLampOf(' },
    { param: '渲染属性同源', expect: '0',
      // M2 4.2:第三消费点纳入十行逐行锚点(表体十行不变,只扩 actual 的切片覆盖)
      actual: () => String(hardcodeFindings(opInit).length + hardcodeFindings(opRefresh).length
        + hardcodeFindings(ob).length + hardcodeFindings(mjTelemetry).length),
      probe: 'orderLampRowAttrs()' },
    { param: '色值数值来源', expect: JSON.stringify(HEX),
      actual: () => JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, orderLampHex(k)]))),
      probe: 'orderLampHex()' },
  ]);
  eq(ROW_ANCHORS.length, 10, '逐行锚点表恰 10 项(与 §20 十行一一对应)');
  function rowAnchorVerdict(rowsArr) {
    const bad = [];
    if (rowsArr.length !== ROW_ANCHORS.length) { bad.push('行数'); return bad; }
    for (let i = 0; i < ROW_ANCHORS.length; i++) {
      const cells = rowsArr[i].split('|').slice(1, -1).map((s) => s.trim());
      const a = ROW_ANCHORS[i];
      if (cells.length !== 5) bad.push(`第${i + 1}行:五列`);
      if (cells[0] !== a.param) bad.push(`第${i + 1}行:参数名`);
      if (!cells[2].includes(a.probe)) bad.push(`第${i + 1}行:登记值锚点`);
      if (a.actual() !== a.expect) bad.push(`第${i + 1}行:代码行为锚点`);
      if (!/符合|偏离|待补/.test(cells[4])) bad.push(`第${i + 1}行:判定列`);
    }
    return bad;
  }
  eq(rowAnchorVerdict(rows).length, 0, '§20 十行逐行异源锚点全通过(0 违规)');
  if (rows.length === 10) {
    for (let i = 0; i < ROW_ANCHORS.length; i++) {
      const cells = rows[i].split('|').slice(1, -1).map((s) => s.trim());
      const a = ROW_ANCHORS[i];
      eq(cells[0], a.param, `§20 第 ${i + 1} 行参数名与独立字面量一致(防行错位)`);
      eq(a.actual(), a.expect, `§20 第 ${i + 1} 行异源锚点:代码行为输出 ↔ 独立字面量`);
      assert(cells[2].includes(a.probe), `§20 第 ${i + 1} 行「模型取值」列登记值与该行锚点同源`);
      eq(cells.length, 5, `§20 第 ${i + 1} 行五列(逐行锚点段复核)`);
    }
    // 反向自证:抹掉单行 / 全部行的登记值,逐行锚点须精确检出
    const tampered = rows.map((r, i) => {
      if (i !== 2) return r;
      const c = r.split('|');
      c[3] = c[3].replace('var(--scada-green-bright)', '___');
      return c.join('|');
    });
    eq(rowAnchorVerdict(tampered).join(','), '第3行:登记值锚点',
      '反向自证:抹掉单行登记值 → 逐行锚点精确检出该行(排他)');
    const allBlank = rows.map((r) => {
      const c = r.split('|');
      c[3] = ' ___ ';
      return c.join('|');
    });
    assert(rowAnchorVerdict(allBlank).length >= 10,
      '反向自证:逐行抹掉登记值 → ≥10 项违规(逐行锚点非摆设)');
  }

  const backlog = read('BACKLOG.md');
  const blDone = backlog.slice(backlog.indexOf('## 完成记录'));
  assert(blDone.length > 1000, 'BACKLOG 完成记录段切片有效');
  const doneLine = blDone.split('\n').find((l) => /^- \*\*2026-11-12 11:14/.test(l)) || '';
  assert(doneLine.includes('订单·追踪面板状态灯五态词表单一事实源落地'),
    'BACKLOG 已回填本轮完成记录(按标题检索,回填前须失败)');
  assert(/✅/.test(doneLine) && !/未执行|待执行|⬜/.test(doneLine),
    'BACKLOG 完成记录标为已落地(非待办态)');
  const design = read('docs/cockpit-interaction-redesign.md');
  assert(design.includes('5m') && design.includes('order-lamp-palette.js'),
    '设计文档 §5 已回填 5m 交付物行(回填前须失败)');
  // 活跃文档锚点按标题检索,不得写死行号
  const activeDocs = [params, backlog, design].join('\n');
  const LINE_ANCHOR = new RegExp(['BACKLOG\\.md', '[^\\n]{0,24}:\\d{2,4}', '⑤c'].join(''));
  assert(!LINE_ANCHOR.test(activeDocs), '活跃文档 ⑤c 锚点已去行号化');
  const sec165 = params.slice(params.indexOf('### 16.5'), params.indexOf('### 17.'));
  assert(sec165.includes('订单灯五态已落地') || sec165.includes('订单/追踪面板状态灯已落地'),
    '§16.5 口径边界已补记订单灯五态落地(回填前须失败)');
  // P2-1 本轮文档防漂移(M2 1d / 变异 G 升级:不再是纯 includes 存在性,
  // 改「按标题切片 + 内容锚点集合 + 长度下界 + 交付物落盘」的结构化判据)。
  const blLines = blDone.split('\n');
  const p21Idx = blLines.findIndex((l) =>
    /^- \*\*2026-11-12 14:\d{2}.*P2-1 单一事实源完备性收口/.test(l));
  const nextDoneIdx = blLines.findIndex((l, i) => i > p21Idx && /^- \*\*2026-11-12 12:07/.test(l));
  assert(p21Idx >= 0 && nextDoneIdx > p21Idx,
    'BACKLOG 本轮完成记录段可按标题切片(回填前须失败)');
  const p21Seg = p21Idx >= 0
    ? blLines.slice(p21Idx, nextDoneIdx > p21Idx ? nextDoneIdx : p21Idx + 1).join('\n') : '';
  const P21_ANCHORS = Object.freeze([
    '✅', 'isUrgentOrderLamp', 'ORDER_LAMP_URGENT', 'mjTelemetry', 'P2-3', '18 条',
    '闸门实测补记', '③ 实现', '⑤ P2-3 随附项',
  ]);
  assert(p21Seg.length > 2000,
    `BACKLOG 完成记录段内容完整(实得 ${p21Seg.length} 字符,防变异 G 式占位清空)`);
  for (const a of P21_ANCHORS) assert(p21Seg.includes(a), `BACKLOG 完成记录内容锚点:${a}`);
  // 闸门补记段须实体落盘(引用行 + 实体段各一处)且含稳定闸门数字
  assert(blDone.indexOf('闸门实测补记') > 0
    && blDone.indexOf('闸门实测补记', blDone.indexOf('闸门实测补记') + 1) > 0,
  'BACKLOG「闸门实测补记」段实体已落盘(非悬空引用)');
  const gateSeg = p21Seg.slice(Math.max(0, p21Seg.lastIndexOf('闸门实测补记')));
  for (const a of ['217', '210/210', 'test:live']) {
    assert(gateSeg.includes(a), `闸门实测补记段含闸门数字锚点:${a}`);
  }
  // params §20 补记段:内容锚点 + 长度下界(红队 6.2 漏登记 ⑥/① 段变更)
  const supIdx = params.indexOf('P2-1 单一事实源完备性收口补记');
  assert(supIdx > 0, 'params §20 已追加本轮补记(回填前须失败)');
  const supSeg = supIdx > 0 ? params.slice(supIdx) : '';
  assert(supSeg.length > 800, `params §20 补记段内容完整(实得 ${supSeg.length} 字符)`);
  for (const a of ['ORDER_LAMP_URGENT', 'isUrgentOrderLamp', 'mjTelemetry', '18 条', '⑥ 段', '① 段']) {
    assert(supSeg.includes(a), `params §20 补记段内容锚点:${a}`);
  }
  // 设计文档 5n 行:内容锚点 + 长度下界
  const d5n = design.split('\n').find((l) => /^\| 5n \|/.test(l)) || '';
  assert(d5n.length > 300, `设计文档 5n 行内容完整(实得 ${d5n.length} 字符)`);
  for (const a of ['ORDER_LAMP_URGENT', 'isUrgentOrderLamp', 'mjTelemetry', 'P2-3']) {
    assert(d5n.includes(a), `设计文档 5n 行内容锚点:${a}`);
  }
  // 交付物落盘(红队 6.2「简报文件不存在」)
  const BRIEF = 'docs/2026-11-12-1424-PDCA-P2-1单一事实源完备性收口简报.md';
  assert(fs.existsSync(path.join(ROOT, BRIEF)), '本轮简报已落盘(回填前须失败)');
  eq(hardcodeFindings(mjTelemetry).length, 0,
    '⑥ 段复核:第三消费点切片零硬编码(与 ④ 段同一过滤器)');
}

// ---------------- ⑦ 零视觉变化 + 跨语义层边界 ----------------
section('⑦ 零视觉变化:令牌数值、渲染色值、CSS 规则、初始 DOM 逐位未改');
{
  eq(UI_THEME.greenBright, HEX.done, 'greenBright 令牌数值未改');
  eq(UI_THEME.red, HEX.over, 'red 令牌数值未改');
  eq(UI_THEME.yellow, HEX.tight, 'yellow 令牌数值未改');
  eq(UI_THEME.cyan, HEX.prod, 'cyan 令牌数值未改');
  eq(UI_THEME.textFaint, HEX.plan, 'textFaint 令牌数值未改');
  for (const k of KEYS) {
    eq(orderLampColor(k), COLOR[k], `${k} 渲染色值与改造前 LAMP_COLOR 逐位相等`);
    eq(orderLampAnimation(k), k === 'over' ? BLINK : NO_BLINK, `${k} 闪烁动画与改造前一致`);
    eq(orderLampEtaColor(k, COLOR[k]), ETA_TINT.includes(k) ? COLOR[k] : ETA_DEFAULT,
      `${k} 倒计时着色与改造前一致`);
  }
  eq(JSON.stringify(orderLampRowAttrs('over')), JSON.stringify(ROW_OVER), '超期态渲染属性与改造前逐位相等');
  // CSS 规则 / 初始 DOM:与改前备份同段切片逐字符比较(本轮未触碰样式骨架)
  const before = read('scripts/_attic/_bak-pdca-20261112-1114/order-panel.js');
  assert(before.length > 3000, '改前备份存在且有效');
  const cssSeg = (t) => t.slice(t.indexOf('const cs = document.createElement'), t.indexOf('document.head.appendChild(cs);'));
  const domSeg = (t) => t.slice(t.indexOf('root.innerHTML ='), t.indexOf('document.body.appendChild(root);'));
  eq(cssSeg(op), cssSeg(before), 'order-panel CSS 规则与改前逐字符一致(零视觉变化)');
  eq(domSeg(op), domSeg(before), 'order-panel 初始 DOM 与改前逐字符一致(零视觉变化)');
  // 不同语义层不得硬对照 / 迁移
  const paletteSrc = read('src/config/order-lamp-palette.js');
  for (const sym of ['LINE_LAMP_', 'lp-lamp', '0x4ade80', 'alarmLevel', 'STATE_COLOR', 'statusCls']) {
    assert(!paletteSrc.includes(sym), `订单灯事实源不含跨层符号 ${sym}`);
  }
  assert(paletteSrc.includes('不同语义层'), '事实源显式声明语义层边界');
  const lineSrc = read('src/config/line-lamp-palette.js');
  assert(!lineSrc.includes('ORDER_LAMP_') && !lineSrc.includes('orderLamp'),
    '产线灯事实源不含订单灯符号(双向边界隔离)');
  const alarmSrc = read('src/config/alarm-palette.js');
  assert(!alarmSrc.includes('ORDER_LAMP_'), '告警等级色事实源不含订单灯符号');
  const statusSrc = read('src/config/status-palette.js');
  assert(!statusSrc.includes('ORDER_LAMP_'), '设备四态色事实源不含订单灯符号');
  // 2026-11-13 换据不削弱:安灯塔色板已收敛为**独立事实源**
  // src/config/andon-palette.js,原「六色仍在原文件」断言改为「独立事实源承载
  // + fx 层硬编码清零 + 双向符号隔离」,仍属不同语义层、未被硬对照。
  const andon = read('src/fx/andon-system.js');
  const andonPalette = read('src/config/andon-palette.js');
  assert(andon.includes('andon-palette.js') && !andon.includes('green: 0x4ade80')
    && !andon.includes('yellow: 0xfbbf24') && !andon.includes('red: 0xef4444'),
    '安灯塔色板由独立事实源承载且 fx 层三色硬编码已清零(不同语义层,未被并入订单灯)');
  assert(andonPalette.includes('green: 0x4ade80') && andonPalette.includes('yellow: 0xfbbf24')
    && andonPalette.includes('red: 0xef4444') && !andonPalette.includes('ORDER_LAMP_')
    && !andonPalette.includes('LINE_LAMP_') && !andonPalette.includes('alarmLevel'),
    '安灯塔事实源保留三色原值且与订单灯/产线灯/告警等级双向符号隔离');
  const trace = read('src/ui/trace-panel.js');
  assert(trace.includes('STATE_COLOR') && !trace.includes('order-lamp-palette.js'),
    '追踪面板工序状态色属另一语义层,本轮未迁移(验收面如实登记)');
}

// ---------------- ⑧ 行为级:零 DOM 纯函数真实执行 ----------------
section('⑧ 零 DOM 纯函数行为级复算(非仅静态存在性)');
{
  for (const k of KEYS) {
    const a = orderLampRowAttrs(k);
    eq(Object.keys(a).sort().join(','), 'animation,color,etaColor,label', `${k} 渲染属性键集合排他`);
    eq(a.color, COLOR[k], `${k} 属性色值`);
    eq(a.label, LABEL[k], `${k} 属性中文标签`);
    eq(a.animation, k === 'over' ? BLINK : NO_BLINK, `${k} 属性闪烁`);
    eq(a.etaColor, ETA_TINT.includes(k) ? COLOR[k] : ETA_DEFAULT, `${k} 属性倒计时着色`);
    assert(!JSON.stringify(a).includes('undefined'), `${k} 属性无 undefined(非法态归一生效)`);
  }
  eq(JSON.stringify(orderLampRowAttrs('bogus')), JSON.stringify(orderLampRowAttrs('plan')),
    '非法态归一到 plan,渲染属性与 plan 逐位一致');
  eq(orderLampToken('bogus'), 'textFaint', '非法态令牌归一到 textFaint');
  const board2 = new OrderBoard(SIM);
  const row = board2.snapshot({
    orders: [{ id: 'PO-001', customer: '测试客户', type: '中空', count: 6, done: 0, status: '计划', eta: 320 }],
    flow: null, now: 0, takt: 14,
  }).rows[0];
  eq(JSON.stringify(orderLampRowAttrs(row.lamp)),
    JSON.stringify({ color: COLOR.plan, animation: NO_BLINK, label: LABEL.plan, etaColor: ETA_DEFAULT }),
    '真实快照 plan 行 → 渲染属性行为级一致');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
console.log('OK');
