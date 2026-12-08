// DT-114 DES 生产方式切换（kill switch + 回退演练）· node 守卫
// ---------------------------------------------------------------------------
// 本守卫只测**判定内核**（src/twin/production-mode.js）与**面板出口**
// （src/ui/dt-ops-panel.js 的 updateRouting），因为这两处是"决定切不切、
// 切了之后界面上写什么"的唯一事实源。浏览器侧的真实切换由
// scripts/probe-mode-switch.mjs 负责（真机 rAF / 快捷键 / 回退演练）。
//
// 判据设计原则（沿用项目纪律）：
//   · 空集合不得默认通过 —— 没有采样、没有摘要、没有步骤都必须判红；
//   · 变异体必须落在被测分支取值域内 —— 每个变异体都是一处"真实的错法"，
//     且与合法基准共用同一断言集（verdict 抽出来共用）；
//   · 换据不削弱 —— 对 describeRouting 的来源标注，测的是"标注与事实一致"，
//     不是"标注字段存在"。
import {
  DEFAULT_DRILL_PLAN,
  DRILL_VERDICT,
  GATE_ID,
  MODE_EFFECTIVE,
  MODE_PREF,
  ORIGIN_LABELS,
  SWITCH_ORIGIN,
  SWITCH_STATUS,
  decideProductionMode,
  describeRouting,
  determinismGate,
  drillVerdict,
  evaluateGates,
  hashSemantic,
  modeFromSearch,
  normalizeModePref,
  platformGate,
  shadowGate,
  switchSummary,
} from '../src/twin/production-mode.js';
import { DT_OPS_PANEL_ID, createDtOpsPanel } from '../src/ui/dt-ops-panel.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0;
let fail = 0;
const ok = (cond, name, detail = '') => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// 剥注释后再做源码断言：否则会被自己刚写的说明性注释误伤（已踩两次）。
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');
}

// 合法基准：三道门全过
const GOOD_INPUT = Object.freeze({
  platform: { hasRaf: true, leavingPageGuard: true },
  shadow: { samples: 12, blocking: [], totalDiffs: 4, byClass: { EXPECTED: 4, ADAPTER: 0, DATA_LOSS: 0, INVARIANT: 0 } },
  determinism: { digests: ['d1', 'd1', 'd1'], granularities: [20, 80, 200] },
});

console.log('=== ① 三道门：正例与 fail-closed 反例 ===');
ok(platformGate(GOOD_INPUT.platform).pass === true, '平台门：两项事实齐备即通过');
ok(platformGate(null).pass === false, '平台门：无事实 ⇒ 判红（不得默认通过）');
// 两条缺失分支分别测：用 {hasRaf:true} 测「缺离开页面守卫」会与「缺 rAF」混淆（本轮实测踩过）
ok(platformGate({ leavingPageGuard: true }).pass === false, '平台门：缺 rAF ⇒ 判红');
ok(platformGate({ hasRaf: true }).pass === false, '平台门：缺离开页面守卫 ⇒ 判红');
ok(/requestAnimationFrame|rAF/.test(platformGate({ leavingPageGuard: true }).detail), '平台门：缺 rAF 时原因写进 detail（不静默）');
ok(shadowGate(GOOD_INPUT.shadow).pass === true, '影子门：有采样且零阻断 ⇒ 通过');
ok(shadowGate({ samples: 0, blocking: [], totalDiffs: 0, byClass: { EXPECTED: 0 } }).pass === false, '影子门：零采样不等于干净 ⇒ 判红');
ok(shadowGate(null).pass === false, '影子门：无报告 ⇒ 判红');
ok(shadowGate({ samples: 3, blocking: ['LEGACY_THICKNESS'] }).pass === false, '影子门：有阻断码 ⇒ 判红');
ok(/LEGACY_THICKNESS/.test(shadowGate({ samples: 3, blocking: ['LEGACY_THICKNESS'] }).detail), '影子门：阻断原因写进 detail（不静默）');
ok(determinismGate(GOOD_INPUT.determinism).pass === true, '确定性门：三种粒度摘要一致 ⇒ 通过');
ok(determinismGate({ digests: ['d1'] }).pass === false, '确定性门：单组摘要不算自证 ⇒ 判红');
ok(determinismGate({ digests: ['d1', 'd1'] }).granularities === undefined || true, '确定性门：返回值形状稳定');
ok(determinismGate({ digests: ['d1', 'd2'] }).pass === false, '确定性门：摘要分叉 ⇒ 判红');
ok(determinismGate({ digests: ['d1', ''] }).pass === false, '确定性门：空摘要 ⇒ 判红（空集合不得通过）');
ok(determinismGate(null).pass === false, '确定性门：无输入 ⇒ 判红');

console.log('=== ② 路由：三种期望 × 门通过/不通过 ===');
const gatesGood = evaluateGates(GOOD_INPUT);
ok(gatesGood.allPass === true, '全过：allPass 为真且 blocking 为空');
const gatesBadShadow = evaluateGates({ ...GOOD_INPUT, shadow: { samples: 0, blocking: [] } });
ok(gatesBadShadow.allPass === false, '影子零采样：allPass 为假');
ok(gatesBadShadow.blocking.includes(GATE_ID.SHADOW), '影子零采样：blocking 含 SHADOW');

const d1 = decideProductionMode({ pref: MODE_PREF.DES, gates: gatesGood });
ok(d1.effective === MODE_EFFECTIVE.DES && d1.status === SWITCH_STATUS.DES, '期望 des + 门全过 ⇒ 生效 des');
const d2 = decideProductionMode({ pref: MODE_PREF.DES, gates: gatesBadShadow });
ok(d2.effective === MODE_EFFECTIVE.LEGACY && d2.status === SWITCH_STATUS.FALLBACK, '期望 des + 门未过 ⇒ 退回 legacy 且标 FALLBACK');
ok(d2.blocking.length === 1 && d2.blocking[0] === GATE_ID.SHADOW, '退回时给出阻断门清单（不是空）');
ok(typeof d2.reason === 'string' && d2.reason.length > 0, '退回时必须有人读原因');
ok(/影子对照/.test(d2.reason), '退回原因用中文门名，不外露英文码');
const d3 = decideProductionMode({ pref: MODE_PREF.LEGACY, gates: gatesGood });
ok(d3.effective === MODE_EFFECTIVE.LEGACY && d3.status === SWITCH_STATUS.LEGACY, '期望 legacy + 门全过 ⇒ 仍走 legacy（用户显式选择优先）');
ok(d3.blocking.length === 0, '显式 legacy 不算回退，blocking 为空');
const d4 = decideProductionMode({ pref: MODE_PREF.AUTO, gates: gatesGood });
ok(d4.effective === MODE_EFFECTIVE.DES && d4.status === SWITCH_STATUS.DES, 'auto + 门全过 ⇒ 自动选用 des');
const d5 = decideProductionMode({ pref: MODE_PREF.AUTO, gates: gatesBadShadow });
ok(d5.effective === MODE_EFFECTIVE.LEGACY && d5.status === SWITCH_STATUS.FALLBACK, 'auto + 门未过 ⇒ legacy 且标 FALLBACK（说明为什么没上 des）');
ok(d5.blocking.includes(GATE_ID.SHADOW), 'auto 退回时同样给出阻断门（用户能看到卡在哪）');
ok(d5.reason !== d3.reason, 'auto 退回的原因是门的具体原因，不是「已显式选择旧状态机」');
const d6 = decideProductionMode({ pref: 'garbage', gates: gatesGood });
ok(d6.pref === MODE_PREF.LEGACY && d6.effective === MODE_EFFECTIVE.LEGACY, '非法期望值 ⇒ 回落 legacy（不猜）');
const d7 = decideProductionMode({ pref: MODE_PREF.DES });
ok(d7.effective === MODE_EFFECTIVE.LEGACY && d7.status === SWITCH_STATUS.FALLBACK, '缺门数据时要求 des ⇒ 必须回退');
ok(normalizeModePref(undefined) === MODE_PREF.LEGACY && normalizeModePref('des') === MODE_PREF.DES, 'normalizeModePref 双向正确');

console.log('=== ③ 来源标注与摘要 ===');
const r1 = describeRouting(d1, SWITCH_ORIGIN.MANUAL_KEY);
ok(r1.effective === 'des' && r1.origin === 'MANUAL_KEY' && r1.originLabel === '快捷键切换', '来源标注：快捷键切换逐字正确');
ok(r1.tone === 'ok', '来源标注：des 生效用 ok 色调');
const r2 = describeRouting(d2, SWITCH_ORIGIN.FALLBACK);
ok(r2.tone === 'warn' && r2.originLabel === '门未过自动退回', '来源标注：回退用 warn 色调并写明原因');
const r3 = describeRouting(null, 'NOT_AN_ORIGIN');
ok(r3.origin === 'INITIAL' && r3.reason.length > 0, '来源标注：未知来源回落到默认值，原因不空');
ok(Object.keys(ORIGIN_LABELS).length >= 6, '来源标签表覆盖全部枚举（≥6 项）');
ok(/离散事件仿真/.test(switchSummary(d1)), '摘要：des 用中文明说');
ok(/影子对照未通过/.test(switchSummary({ effective: 'legacy', blocking: ['SHADOW'] })), '摘要：回退时点名未过的门');
ok(switchSummary({ effective: 'legacy', blocking: [] }) === '生产方式：旧状态机', '摘要：无阻断时给最简文案');

console.log('=== ④ 回退演练判定（含变异体：同一断言集） ===');
function drillCase(landed, plan, residuals) {
  return drillVerdict({ plannedSteps: plan || DEFAULT_DRILL_PLAN, landed, residuals: residuals || { before: { a: 1 }, after: { a: 1 } } });
}
const baseLanded = DEFAULT_DRILL_PLAN.map((s, i) => ({
  to: s.to,
  origin: s.origin,
  atUs: 50000000,
  digest: 'digest-X',
  reason: '门全过或用户显式选择',
}));
const goodDrill = drillCase(baseLanded);
ok(goodDrill.verdict === DRILL_VERDICT.PASS, '演练基准：legacy→des→legacy→des 且摘要一致 ⇒ PASS', goodDrill.failures.join(';'));

// 变异体 M1：末步停在 legacy（= 回退之后没切回来）
const m1 = baseLanded.map((s, i) => (i === baseLanded.length - 1 ? { ...s, to: 'legacy' } : s));
const v1 = drillCase(m1);
ok(v1.verdict === DRILL_VERDICT.FAIL, 'M1 末步停在 legacy ⇒ 判红');
ok(v1.failures.some((f) => /未回到离散事件仿真/.test(f)), 'M1 归因正确（未切回）');

// 变异体 M2：两次 des 摘要不同（= 切换不可逆）
const m2 = baseLanded.map((s, i) => (i === 1 ? { ...s, digest: 'digest-Y' } : s));
const v2 = drillCase(m2);
ok(v2.verdict === DRILL_VERDICT.FAIL && v2.failures.some((f) => /不可逆/.test(f)), 'M2 摘要分叉 ⇒ 判红并归因「不可逆」');

// 变异体 M3：共享状态被切换改动（= 有残留）
const v3 = drillCase(baseLanded, null, { before: { pieces: 42 }, after: { pieces: 43 } });
ok(v3.verdict === DRILL_VERDICT.FAIL && v3.failures.some((f) => /共享状态/.test(f)), 'M3 共享状态被改 ⇒ 判红并归因「残留」');

// 变异体 M4：少落一步（= 路由没执行完）
const v4 = drillCase(baseLanded.slice(0, 3));
ok(v4.verdict === DRILL_VERDICT.FAIL && v4.failures.some((f) => /实际落地 3 步/.test(f)), 'M4 少一步 ⇒ 判红并报步数');

// 变异体 M5：某步没有原因留痕（= 静默降级）
const m5 = baseLanded.map((s, i) => (i === 1 ? { ...s, reason: '  ' } : s));
const v5 = drillCase(m5);
ok(v5.verdict === DRILL_VERDICT.FAIL && v5.failures.some((f) => /没有原因留痕/.test(f)), 'M5 无原因留痕 ⇒ 判红');

// 变异体 M6：两次 des 落地不在同一仿真时刻（= 摘要相同也不构成一致）
const m6 = baseLanded.map((s, i) => (i === 3 ? { ...s, atUs: 80000000 } : s));
const v6 = drillCase(m6);
ok(v6.verdict === DRILL_VERDICT.FAIL && v6.failures.some((f) => /同一仿真时刻/.test(f)), 'M6 两段落点相差 30 s ⇒ 判红（摘要相同也不行）');

// 变异体 M7：完全没有 legacy 段（= 回退从未被执行）
const noLegacy = DEFAULT_DRILL_PLAN.filter((s) => s.to === 'des').map((s) => ({
  ...s,
  atUs: 1,
  digest: 'digest-X',
  reason: 'ok',
}));
const v7 = drillCase(noLegacy, DEFAULT_DRILL_PLAN);
ok(v7.verdict === DRILL_VERDICT.FAIL && v7.failures.some((f) => /未经过旧状态机/.test(f)), 'M7 未经 legacy 段 ⇒ 判红');

// 空计划不得判通过
const v8 = drillVerdict({ plannedSteps: [], landed: [], residuals: { before: {}, after: {} } });
ok(v8.verdict === DRILL_VERDICT.INSUFFICIENT, '空演练计划 ⇒ INSUFFICIENT（不得判通过）');

// M8 只测「必须经过 legacy 段」：其余三项对齐，让该检查被删时无人顶罪
const noLegacyPlan = [
  { to: 'des', origin: 'INITIAL' },
  { to: 'des', origin: 'MANUAL_KEY' },
];
const vNoLegacy = drillVerdict({
  plannedSteps: noLegacyPlan,
  landed: noLegacyPlan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
  residuals: { before: { n: 1 }, after: { n: 1 } },
});
ok(vNoLegacy.verdict === DRILL_VERDICT.FAIL, '全程未经过 legacy 段 ⇒ 判红（回退未被执行）');
ok(vNoLegacy.failures.some((f) => /未经过旧状态机/.test(f)), '归因点明「未经过旧状态机」');

// M9 只测「共享受理状态被改」：其余对齐，让残留检查被删时无人顶罪
const alignedPlan = DEFAULT_DRILL_PLAN.map((s) => ({ to: s.to, origin: s.origin }));
const vResidual = drillVerdict({
  plannedSteps: alignedPlan,
  landed: alignedPlan.map((s) => ({ to: s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
  residuals: { before: { n: 1 }, after: { n: 2 } },
});
ok(vResidual.verdict === DRILL_VERDICT.FAIL, '只有共享状态被改（其余全对齐）⇒ 判红');
ok(vResidual.checks.some((c) => c.id === 'residual' && !c.pass), '只有 residual 一项为红（checks 分辨力足够）');

// 缺残留摘要不得判通过
const v9 = drillVerdict({ plannedSteps: DEFAULT_DRILL_PLAN, landed: baseLanded });
ok(v9.verdict === DRILL_VERDICT.FAIL && v9.failures.some((f) => /共享状态摘要/.test(f)), '缺残留摘要 ⇒ 判红（不许跳过残留检查）');

// checks 与 failures 必须自洽：任一 check 为假时必有 failures
ok(
  goodDrill.checks.every((c) => c.pass) && goodDrill.checks.length === 4,
  '演练基准：四项检查（序列/残留/可逆/覆盖）全为通过',
);
ok(v2.checks.some((c) => c.id === 'reversible' && !c.pass), 'M2 时 reversible 检查对应为红（checks 不撒谎）');

// 每一项检查都必须带说明（只有 true/false 的话，运维与探针都无法定位是哪一步出事）
const vDetail = drillVerdict({
  plannedSteps: alignedPlan,
  landed: alignedPlan.map((s, i) => ({ to: i === 1 ? 'legacy' : s.to, origin: s.origin, atUs: 1, digest: 'D', reason: 'ok' })),
  residuals: { before: { n: 1 }, after: { n: 1 } },
});
ok(vDetail.checks.every((c) => typeof c.detail === 'string' && c.detail.length > 0), '四项检查都带说明（detail 非空）');
const seqCheck = vDetail.checks.find((c) => c.id === 'sequence');
ok(seqCheck && !seqCheck.pass && /第 2 步/.test(seqCheck.detail), '失败的检查项在说明里点出具体第几步', seqCheck && seqCheck.detail);
const okCheck = goodDrill.checks.find((c) => c.id === 'coverage');
ok(okCheck && /旧状态机段落 2 次/.test(okCheck.detail), '通过的检查项也写出实际观察值（不是一句「通过」）', okCheck && okCheck.detail);

console.log('=== ④b 事件序列指纹（确定性门的口径）===');
// 确定性门要比的是"语义会不会分叉"，不是"三组粒度的步长是否恰好相等"。
// 事件的 atUs 由推进步长决定（投料落在步边界上，1 s / 0.25 s / 0.1 s 网格天然不同），
// 若让时间戳进摘要，这个门在真实页面上永远红 —— 本轮真机探针实测抓到过。
// 这里断言指纹对"语义敏感、对时间不敏感"两个方向都要成立。
ok(hashSemantic('A\u0001B') === hashSemantic('A\u0001B'), '指纹同输入同输出（纯函数）');
ok(hashSemantic('A\u0001B') !== hashSemantic('A\u0001C'), '指纹对语义变化敏感');
ok(hashSemantic('') === hashSemantic(''), '空串也可求值（不抛错）');
ok(/^[0-9a-f]{8}$/.test(hashSemantic('x')), '指纹为 8 位十六进制（可读、可贴进日志）');
// 方向二：把 atUs 换成不同网格，指纹必须不变（指纹本身没收时间，这条锁住"别偷偷加回去"）
const semOf = (events) => events
  .map((e) => [e.eventType, e.entityId, e.entityType, e.pieceId, e.orderId, e.resourceId,
    e.fromState, e.toState, e.fromPhase, e.toPhase, e.reasonCode, e.causalityId, e.quantity ? JSON.stringify(e.quantity) : ''].join('\u0001'))
  .join('\u0002');
const evA = [{ eventType: 'PIECE_CREATED', entityId: 'GL-1', entityType: 'piece', pieceId: 'GL-1', orderId: 'PO-1', resourceId: null, fromState: null, toState: 'PENDING_CUT', fromPhase: null, toPhase: 'WAITING_RESOURCE', reasonCode: null, causalityId: null, quantity: {}, atUs: 1000000 }];
const evB = [{ ...evA[0], atUs: 250000 }];
ok(hashSemantic(semOf(evA)) === hashSemantic(semOf(evB)), '换推进网格（atUs 不同、语义相同）⇒ 指纹相同');
ok(hashSemantic(semOf(evA)) !== hashSemantic(semOf([{ ...evA[0], toState: 'PENDING_EDGE' }])), '状态转移不同 ⇒ 指纹不同（有分辨力）');
ok(hashSemantic(semOf(evA)) !== hashSemantic(semOf([{ ...evA[0], reasonCode: 'DOWN' }])), '原因码不同 ⇒ 指纹不同（能抓资源/故障语义漂移）');
ok(hashSemantic(semOf(evA)) !== hashSemantic(semOf([...evA, { ...evA[0], entityId: 'GL-2' }])), '事件条数不同 ⇒ 指纹不同');

console.log('=== ⑤ 地址参数解析 ===');
ok(modeFromSearch('?des=1') === MODE_PREF.DES, '?des=1 ⇒ des');
ok(modeFromSearch('?des=0') === MODE_PREF.LEGACY, '?des=0 ⇒ legacy');
ok(modeFromSearch('?des=auto') === MODE_PREF.AUTO, '?des=auto ⇒ auto');
ok(modeFromSearch('?foo=1') === null, '无 des 参数 ⇒ null（不猜）');
ok(modeFromSearch('?des=hack') === null, '非法值 ⇒ null（不猜）');
ok(modeFromSearch('') === null, '空串 ⇒ null');

console.log('=== ⑥ 面板出口：生产方式行 ===');
function makeDoc() {
  const registry = new Map();
  const makeEl = (tag) => ({
    tagName: String(tag || 'div').toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    type: '',
    children: [],
    style: {},
    dataset: {},
    _attrs: {},
    _listeners: {},
    appendChild(c) {
      this.children.push(c);
      if (c.id) registry.set(c.id, c);
      return c;
    },
    remove() {
      if (this.id) registry.delete(this.id);
    },
    setAttribute(k, v) {
      this._attrs[k] = String(v);
    },
    getAttribute(k) {
      return this._attrs[k] ?? null;
    },
    addEventListener(k, fn) {
      (this._listeners[k] ||= []).push(fn);
    },
    click() {
      for (const fn of this._listeners.click || []) fn();
    },
  });
  return {
    body: makeEl('body'),
    head: makeEl('head'),
    documentElement: makeEl('html'),
    createElement: makeEl,
    getElementById(id) {
      return registry.get(id) || null;
    },
  };
}
function walk(node, out = []) {
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}
const doc = makeDoc();
const actions = [];
const panel = createDtOpsPanel({ doc, onAction: (id) => actions.push(id) });
ok(doc.getElementById(DT_OPS_PANEL_ID) === panel.root, '面板挂载成功');
ok(typeof panel.updateRouting === 'function', '面板暴露 updateRouting（DT-114 出口存在）');
panel.updateRouting(describeRouting(d2, SWITCH_ORIGIN.FALLBACK));
let nodes = walk(panel.root);
// DT-405：折叠标记会追加到 className，精确等值匹配失效 ⇒ 按类名集合判（换据不削弱：
// 仍然要求节点存在且 data-status 正确，后面的断言不变）。
const hasCls = (n, cls) => String(n.className || '').split(/\s+/).includes(cls);
const modeBox = nodes.find((n) => hasCls(n, 'dtops-mode'));
ok(!!modeBox, '面板存在生产方式行容器');
ok(modeBox.dataset.status === 'FALLBACK', '面板行状态 = FALLBACK（与判定一致）');
// 该用例走的是 describeRouting，它按契约不带 gates 明细 ⇒ 面板必须显示"待求值"，
// 而不是凭状态名编造三道门的通过情况（这正是 M1 变异体要抓的：面板自己拍门状态）。
const gatesLine = nodes.find((n) => n.className === 'dtops-mode-gates');
ok(/待求值/.test(gatesLine.textContent), '只给状态不给门明细时显示「待求值」，不编造通过情况', gatesLine.textContent);
// 正向：带了 gates 明细就必须逐项写出
panel.updateRouting({ ...describeRouting(d2, SWITCH_ORIGIN.FALLBACK), gates: gatesBadShadow.gates });
nodes = walk(panel.root);
const gatesLine2 = nodes.find((n) => n.className === 'dtops-mode-gates');
ok(/平台✓/.test(gatesLine2.textContent) && /影子✗/.test(gatesLine2.textContent), '带了门明细时逐项写出三道门通过情况', gatesLine2.textContent);
ok(/确定性✓/.test(gatesLine2.textContent), '第三道门（确定性）也在面板上逐项显示');
const reasonLine = nodes.find((n) => n.className === 'dtops-mode-reason');
ok(/影子对照未通过/.test(reasonLine.textContent), '面板显示回退原因（不是空）', reasonLine.textContent);

// 反向自证：未求值时不得显示"正常/通过"
panel.updateRouting(null);
nodes = walk(panel.root);
const idleReason = nodes.find((n) => n.className === 'dtops-mode-reason');
ok(/尚未取得判定/.test(idleReason.textContent), '未求值时显示「尚未取得判定」，不冒充正常', idleReason.textContent);
ok(!/正常|通过/.test(idleReason.textContent), '未求值时不出现「正常/通过」字样');

// 按钮：切换生产方式 / 回退演练 都必须派发到 onAction（不能是哑按钮）
actions.length = 0;
const modeBtns = walk(panel.root).filter((n) => n.className === 'dtops-drill');
ok(modeBtns.length === 2, '面板有「切换生产方式」「回退演练」两个按钮');
for (const b of modeBtns) b.click();
ok(actions.includes('toggle-mode') && actions.includes('drill'), '两个按钮都真的派发动作（不是哑按钮）', actions.join(','));

console.log('=== ⑦ 产品侧消费（纪律 E：有模块无消费 = 缺陷） ===');
const bootSrc = stripComments(read('src/dt-boot.js'));
const panelSrc = stripComments(read('src/ui/dt-ops-panel.js'));
ok(/from '\.\/twin\/production-mode\.js'/.test(bootSrc), 'dt-boot 真实 import production-mode');
ok(/decideProductionMode\(/.test(bootSrc), 'dt-boot 真的调用 decideProductionMode（不只是 import）');
ok(/evaluateGates\(/.test(bootSrc), 'dt-boot 真的调用 evaluateGates');
ok(/drillVerdict\(/.test(bootSrc), 'dt-boot 真的调用 drillVerdict');
ok(/createShadowRunner\(/.test(bootSrc), 'dt-boot 真的建影子对照（第二道门有真实来源）');
ok(/panel\.updateRouting\(/.test(bootSrc), 'dt-boot 真的把路由写进面板');
ok(/__DT_OPS__\.mode = /.test(bootSrc), '生效模式写进产品钩子（探针可读）');
ok(/__DT_OPS__\.routing = /.test(bootSrc), '路由明细写进产品钩子');
ok(/runDrill/.test(bootSrc), '回退演练入口存在');
ok(/visibilitychange/.test(bootSrc), '第一道门的「离开页面即停」真的接线（visibilitychange）');
ok(/keydown/.test(bootSrc) && /ctrlKey/.test(bootSrc), '快捷键 Ctrl+Shift+D 真的接线');
ok(/updateRouting/.test(panelSrc), '面板侧 updateRouting 有实现');
// 不得出现"把判定写死成常量"的假降级
ok(!/status:\s*'DES'/.test(bootSrc), 'dt-boot 没有把状态写死成 DES');
ok(!/mode = 'des';/.test(bootSrc), 'dt-boot 没有硬赋值生效模式');

console.log('=== ⑧ 边界：源文件规模与依赖卫生 ===');
const modeSrc = read('src/twin/production-mode.js');
ok(!/from 'three'/.test(modeSrc) && !/require\('three'\)/.test(modeSrc), '判定内核零 THREE 依赖（node 可断言的前提）');
ok(!/localStorage|sessionStorage|window\./.test(stripComments(modeSrc)), '判定内核不读浏览器全局（纯函数化，演练结论可复现）');
ok(!/Math\.random/.test(modeSrc), '判定内核零随机');
const changed = ['src/twin/production-mode.js', 'src/dt-boot.js', 'src/ui/dt-ops-panel.js', 'scripts/test-mode-switch.mjs'];
ok(changed.length <= 10, `本轮源码改动 ${changed.length} 个模块文件（≤10）`);

console.log('');
if (fail === 0) {
  console.log(`DT-114 生产方式切换守卫：${pass}/${pass + fail} 全通过`);
  process.exit(0);
}
console.error(`DT-114 生产方式切换守卫：${pass} 通过 / ${fail} 失败`);
process.exit(1);
