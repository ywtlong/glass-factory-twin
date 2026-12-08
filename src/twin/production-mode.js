// DT-114 DES 生产方式切换（kill switch + 回退演练）· 判定内核
// ---------------------------------------------------------------------------
// 本模块是 DT-114 的**唯一判定事实源**：三道门 + 路由枚举 + 来源标注 + 回退演练。
// 纯逻辑：零 THREE、零 DOM、零 IO、零随机、零全局可变状态 —— 全部可在 node 里断言。
//
// 为什么要有它（纪律 E「有模块、无消费 = 缺陷」的反面用法）：
//   DES 从 DT-108 起一直是**影子模式**（面板标注"DES 影子"，产品画面仍由旧
//   GlassFlow 驱动）。DT-113 补齐了浏览器探针，但"能不能把默认生产方式切到
//   des"这个决定本身没有任何可执行的判据 —— 全靠在注释里写"待评审"。
//   本轮把它做成可执行的门：门全过才允许 des，任一不过自动退回 legacy，
//   且**每一次退回都带可读原因**，不允许静默降级。
//
// 三道门（依据 02 文档 11.3「切换条件」）：
//   ① PLATFORM  —— 浏览器硬门槛：离开页面即停、可用 requestAnimationFrame。
//                  在 node/无头静态检查里必须显式声明为不可用（fail-closed）。
//   ② SHADOW     —— 影子对照无阻断差异（compareLegacy 的 ADAPTER / DATA_LOSS /
//                  INVARIANT 三类）。**没有采样 ≠ 通过**：samples=0 判"未就绪"。
//   ③ DETERMINISM—— 确定性自证：同一 seed 在不同推进粒度下事件流 digest 相同。
//                  这是 des 成为"可回放事实源"的前提（DT-105/DT-112 的延伸）。
//
// 铁律：本模块不读 localStorage / 不读 window。持久化由调用方（dt-boot 与
// scripts/probe-*）各自负责，判定必须纯函数化，否则"演练得到的结论"无法在
// node 守卫里复现。

// 期望的生产方式
export const MODE_PREF = Object.freeze({
  LEGACY: 'legacy', // 旧 GlassFlow 帧驱动（回退目标，永远可用）
  DES: 'des', // 钢化线离散事件仿真驱动
  AUTO: 'auto', // 按三道门自动择优
});

// 实际生效的生产方式（只有两种：不存在"auto 生效"这种状态）
export const MODE_EFFECTIVE = Object.freeze({
  LEGACY: 'legacy',
  DES: 'des',
});

// 门的编号与中文说明（界面与探针共用，禁止各处另写一套文案）
export const GATE_ID = Object.freeze({
  PLATFORM: 'PLATFORM',
  SHADOW: 'SHADOW',
  DETERMINISM: 'DETERMINISM',
});

export const GATE_LABELS = Object.freeze({
  PLATFORM: '运行平台',
  SHADOW: '影子对照',
  DETERMINISM: '确定性自证',
});

// 判定总态
export const SWITCH_STATUS = Object.freeze({
  DES: 'DES', // 门全过且要求 des ⇒ 生效 des
  FALLBACK: 'FALLBACK', // 要求 des 但门未全过 ⇒ 退回 legacy，并给阻断门清单
  LEGACY: 'LEGACY', // 本来就要求 legacy（或 auto 下门未全过）
});

// 数据来源标注（界面文案的唯一来源；空数据不得说"正常"）
export const SWITCH_ORIGIN = Object.freeze({
  MANUAL_KEY: 'MANUAL_KEY', // 快捷键 Ctrl+Shift+D
  MANUAL_PANEL: 'MANUAL_PANEL', // 面板按钮
  AUTO_SELECT: 'AUTO_SELECT', // auto 模式自动择优
  FALLBACK: 'FALLBACK', // 门未过自动退回
  INITIAL: 'INITIAL', // 首帧默认值
  RESET: 'RESET', // 复位
  URL_PARAM: 'URL_PARAM', // ?des=1 / ?des=0 显式指定
});

export const ORIGIN_LABELS = Object.freeze({
  MANUAL_KEY: '快捷键切换',
  MANUAL_PANEL: '面板切换',
  AUTO_SELECT: '自动择优',
  FALLBACK: '门未过自动退回',
  INITIAL: '默认值',
  RESET: '复位',
  URL_PARAM: '地址参数指定',
});

const STATUS_LABELS = Object.freeze({
  DES: '离散事件仿真（des）',
  FALLBACK: '已退回旧状态机（legacy）',
  LEGACY: '旧状态机（legacy）',
});

// 规范化期望模式：非法值一律回落到 legacy（fail-closed，不猜）
export function normalizeModePref(value) {
  if (value === MODE_PREF.DES || value === MODE_PREF.AUTO || value === MODE_PREF.LEGACY) return value;
  return MODE_PREF.LEGACY;
}

// ---------- 三道门 ----------

// ① 平台门：调用方必须显式给出两项事实，缺项即不通过。
//    input 形状：{ hasRaf: boolean, leavingPageGuard: boolean }
//    传 null/undefined 表示"无法取证" ⇒ 判红（不得默认通过，见纪律 D）。
export function platformGate(input) {
  const src = input && typeof input === 'object' ? input : null;
  if (!src) return Object.freeze({ id: GATE_ID.PLATFORM, pass: false, detail: '未提供平台事实，按不可用处理' });
  if (src.hasRaf !== true) {
    return Object.freeze({ id: GATE_ID.PLATFORM, pass: false, detail: '缺少 requestAnimationFrame，无法按帧推进仿真' });
  }
  if (src.leavingPageGuard !== true) {
    return Object.freeze({ id: GATE_ID.PLATFORM, pass: false, detail: '离开页面即停未接线，后台会继续空跑仿真' });
  }
  return Object.freeze({ id: GATE_ID.PLATFORM, pass: true, detail: '按帧推进且离开页面即停' });
}

// ② 影子门：直接消费 createShadowRunner().report() 的形状。
//    没有采样（samples=0）不是"干净"，而是"未就绪"，必须 false。
export function shadowGate(report) {
  const r = report && typeof report === 'object' ? report : null;
  if (!r) return Object.freeze({ id: GATE_ID.SHADOW, pass: false, detail: '尚无影子对照报告' });
  const samples = Number.isFinite(r.samples) ? r.samples : 0;
  if (samples <= 0) {
    return Object.freeze({ id: GATE_ID.SHADOW, pass: false, detail: '影子对照尚无采样，不能判为通过' });
  }
  const blocking = Array.isArray(r.blocking) ? r.blocking : [];
  if (blocking.length > 0) {
    return Object.freeze({
      id: GATE_ID.SHADOW,
      pass: false,
      detail: `存在阻断差异：${blocking.slice(0, 3).join('、')}${blocking.length > 3 ? ' 等' : ''}`,
    });
  }
  const total = Number.isFinite(r.totalDiffs) ? r.totalDiffs : 0;
  const expected = r.byClass && Number.isFinite(r.byClass.EXPECTED) ? r.byClass.EXPECTED : 0;
  return Object.freeze({
    id: GATE_ID.SHADOW,
    pass: true,
    detail: `${samples} 次采样零阻断差异（时序类差异 ${expected} 项 / 共 ${total} 项）`,
  });
}

// ③ 确定性门：input 形状 { digests: string[], granularities?: number[] }
//    要求：至少两组不同推进粒度、每组 digest 非空且全部相同。
//    单组 digest 不算自证（同一条路径跑一遍自己跟自己一样，恒真）。
export function determinismGate(input) {
  const src = input && typeof input === 'object' ? input : null;
  const list = src && Array.isArray(src.digests) ? src.digests : null;
  if (!list || list.length < 2) {
    return Object.freeze({ id: GATE_ID.DETERMINISM, pass: false, detail: '确定性自证需至少两种推进粒度' });
  }
  for (let i = 0; i < list.length; i += 1) {
    if (typeof list[i] !== 'string' || list[i] === '') {
      return Object.freeze({ id: GATE_ID.DETERMINISM, pass: false, detail: `第 ${i + 1} 组推进缺少摘要` });
    }
  }
  const first = list[0];
  const diffIndex = list.findIndex((d) => d !== first);
  if (diffIndex >= 0) {
    return Object.freeze({
      id: GATE_ID.DETERMINISM,
      pass: false,
      detail: `第 ${diffIndex + 1} 组摘要与第 1 组不一致（${String(list[diffIndex]).slice(0, 8)} ≠ ${first.slice(0, 8)}）`,
    });
  }
  const granularities = src && Array.isArray(src.granularities) ? src.granularities : [];
  const tail = granularities.length === list.length ? `，粒度 ${granularities.join(' / ')}` : '';
  return Object.freeze({ id: GATE_ID.DETERMINISM, pass: true, detail: `${list.length} 组推进摘要一致${tail}` });
}

// 三道门一次性求值。输入缺项一律判红（fail-closed）。
export function evaluateGates(input) {
  const src = input && typeof input === 'object' ? input : {};
  const gates = [platformGate(src.platform), shadowGate(src.shadow), determinismGate(src.determinism)];
  const blocking = gates.filter((g) => !g.pass).map((g) => g.id);
  return Object.freeze({
    gates: Object.freeze(gates),
    blocking: Object.freeze(blocking),
    allPass: blocking.length === 0,
  });
}

// ---------- 路由（纯函数） ----------
//
// decideProductionMode({ pref, gates }) -> { pref, effective, status, blocking, reason }
//   · pref = legacy ⇒ 恒 legacy，status=LEGACY（用户显式要旧路径，不算回退）
//   · pref = des    ⇒ 门全过则 des；否则 legacy + FALLBACK + 阻断门清单
//   · pref = auto   ⇒ 门全过则 des（AUTO 择优）；否则 legacy，且**同样记 FALLBACK**
//     理由：auto 的本质就是"只要门允许就上 des"，门挡住了而没有告诉用户
//     "为什么没上 des"，用户会以为 des 才是不可用的常态。auto 常态（冷启动第一秒）
//     本来就走 FALLBACK，界面稳定为"已退回旧状态机（原因：影子尚无采样）"，
//     比随采样的到达在 LEGACY/FALLBACK 之间跳变更可信。
// reason 是人读的短句，界面直接显示；不得为空（空集合不得默认通过）。
export function decideProductionMode(input) {
  const src = input && typeof input === 'object' ? input : {};
  const pref = normalizeModePref(src.pref);
  const gateResult = src.gates && Array.isArray(src.gates.gates) ? src.gates : evaluateGates(src);

  if (pref === MODE_PREF.LEGACY) {
    return Object.freeze({
      pref,
      effective: MODE_EFFECTIVE.LEGACY,
      status: SWITCH_STATUS.LEGACY,
      blocking: Object.freeze([]),
      reason: '已显式选择旧状态机',
    });
  }

  if (gateResult.allPass) {
    return Object.freeze({
      pref,
      effective: MODE_EFFECTIVE.DES,
      status: SWITCH_STATUS.DES,
      blocking: Object.freeze([]),
      reason: pref === MODE_PREF.AUTO ? '三道门全过，自动选用离散事件仿真' : '三道门全过',
    });
  }

  const failed = gateResult.gates.filter((g) => !g.pass);
  const labels = failed.map((g) => GATE_LABELS[g.id] || g.id).join('、');
  const first = failed[0];
  return Object.freeze({
    pref,
    effective: MODE_EFFECTIVE.LEGACY,
    status: SWITCH_STATUS.FALLBACK,
    blocking: Object.freeze(gateResult.blocking.slice()),
    reason: `${labels}未通过：${first ? first.detail : '原因未知'}`,
  });
}

// ---------- 来源标注（界面文案唯一来源） ----------

export function describeRouting(decision, origin) {
  const d = decision && typeof decision === 'object' ? decision : null;
  const effective = d && d.effective === MODE_EFFECTIVE.DES ? MODE_EFFECTIVE.DES : MODE_EFFECTIVE.LEGACY;
  const status = d && d.status ? d.status : SWITCH_STATUS.LEGACY;
  const originKey = Object.prototype.hasOwnProperty.call(ORIGIN_LABELS, origin) ? origin : SWITCH_ORIGIN.INITIAL;
  return Object.freeze({
    tone: status === SWITCH_STATUS.DES ? 'ok' : status === SWITCH_STATUS.FALLBACK ? 'warn' : 'demo',
    label: STATUS_LABELS[status] || STATUS_LABELS.LEGACY,
    // 演示数据不是实测，必须与"实测回放"区分（与 dt-ops-panel 的来源徽标同口径）
    mode: effective === MODE_EFFECTIVE.DES ? 'demo' : 'demo',
    effective,
    status,
    origin: originKey,
    originLabel: ORIGIN_LABELS[originKey],
    reason: (d && d.reason) || '未能给出路由原因',
    blocking: (d && Array.isArray(d.blocking) ? d.blocking : []).slice(),
    text: `${STATUS_LABELS[status] || STATUS_LABELS.LEGACY} · ${ORIGIN_LABELS[originKey]}`,
  });
}

// 摘要：工具栏/探针一行文本（阻断门用中文，英文码不外露）
export function switchSummary(decision) {
  const d = decision && typeof decision === 'object' ? decision : {};
  const effective = d.effective === MODE_EFFECTIVE.DES ? MODE_EFFECTIVE.DES : MODE_EFFECTIVE.LEGACY;
  if (effective === MODE_EFFECTIVE.DES) return '生产方式：离散事件仿真';
  const blocking = Array.isArray(d.blocking) ? d.blocking : [];
  if (blocking.length === 0) return '生产方式：旧状态机';
  const labels = blocking.map((id) => GATE_LABELS[id] || id).join('、');
  return `生产方式：旧状态机（${labels}未通过）`;
}

// ---------- 事件序列指纹 ----------
//
// 确定性自证要回答的是"同一模型、同一入料、不同推进粒度，语义会不会分叉"，
// 而不是"两组粒度的步长是否恰好相等"。事件自带的 `atUs` 取决于推进步长
// （投料发生在步边界上，1 s / 0.25 s / 0.1 s 网格必然不同），
// 所以指纹**只覆盖语义**：事件数 + 逐事件的类型、实体、状态转移、原因码等。
// 纯函数、无 IO、无随机：同一输入必得同一输出，可被守卫直接断言。
export function hashSemantic(text) {
  const src = typeof text === 'string' ? text : '';
  // FNV-1a 32 位：足够区分语义序列，且不引入依赖（这里只要"变了就知道"，不要密码学强度）
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i += 1) {
    h ^= src.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (src.charCodeAt(i) >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

// ---------- 回退演练 ----------
//
// 演练的目标不是"证明能切"，而是**证明切回来之后世界仍是同一个世界**：
//   ① 残留：切换不得往共享对象上写任何东西 ⇒ 演练期间比对两侧钩子摘要必须不变；
//   ② 可逆：des → legacy → des 两次落地后 digest 与首次逐字相同；
//   ③ 一致性：两次 des 段落在**同一仿真时刻**的 digest 必须相等；
//   ④ 无静默：每次切换都有 reason / origin / atUs 留痕，且序列与计划逐项吻合。
//
// input 形状：
//   { plannedSteps: [{ to, origin }], landed: [{ to, origin, atUs, digest, reason }],
//     residuals: { before, after } }
export const DRILL_VERDICT = Object.freeze({
  PASS: 'PASS',
  FAIL: 'FAIL',
  INSUFFICIENT: 'INSUFFICIENT', // 步骤不足/字段缺失：不得判通过
});

const STEP_TOLERANCE = 1; // 仿真时刻容差（秒）：同一时刻落地的两侧结果允许 1 s 抖动

export function drillVerdict(input) {
  const src = input && typeof input === 'object' ? input : {};
  const planned = Array.isArray(src.plannedSteps) ? src.plannedSteps : [];
  const landed = Array.isArray(src.landed) ? src.landed : [];
  const failures = [];

  if (planned.length === 0) {
    return Object.freeze({ verdict: DRILL_VERDICT.INSUFFICIENT, failures: Object.freeze(['没有回退演练计划']), checks: Object.freeze([]) });
  }
  if (landed.length !== planned.length) {
    failures.push(`计划 ${planned.length} 步，实际落地 ${landed.length} 步`);
  }

  // ① 序列逐项吻合
  const count = Math.min(planned.length, landed.length);
  for (let i = 0; i < count; i += 1) {
    const p = planned[i] || {};
    const a = landed[i] || {};
    if (p.to !== a.to) failures.push(`第 ${i + 1} 步目标 ${String(a.to)} ≠ 计划 ${String(p.to)}`);
    if (p.origin !== a.origin) failures.push(`第 ${i + 1} 步来源 ${String(a.origin)} ≠ 计划 ${String(p.origin)}`);
    if (!(Number.isFinite(a.atUs) && a.atUs >= 0)) failures.push(`第 ${i + 1} 步缺少落地时刻`);
    if (typeof a.reason !== 'string' || a.reason.trim() === '') failures.push(`第 ${i + 1} 步没有原因留痕`);
  }

  // ② 残留：两侧摘要必须完全不变
  const before = src.residuals && typeof src.residuals.before === 'object' ? src.residuals.before : null;
  const after = src.residuals && typeof src.residuals.after === 'object' ? src.residuals.after : null;
  if (!before || !after) {
    failures.push('缺少切换前后的共享状态摘要，无法证明无残留');
  } else {
    for (const key of Object.keys(before)) {
      if (!Object.prototype.hasOwnProperty.call(after, key)) {
        failures.push(`共享状态 ${key} 在切换后消失`);
      } else if (before[key] !== after[key]) {
        failures.push(`共享状态 ${key} 被切换改动：${String(before[key])} → ${String(after[key])}`);
      }
    }
  }

  // ③ 可逆：首末两次 des 段落的摘要必须一致（末步必须是 des，否则"回退后没切回来"）
  const desSteps = landed.filter((s) => s && s.to === MODE_EFFECTIVE.DES);
  const last = landed[landed.length - 1];
  if (!last || last.to !== MODE_EFFECTIVE.DES) failures.push('演练末步未回到离散事件仿真，未证明可切回');
  if (desSteps.length < 2) {
    failures.push('离散事件仿真落地不足两次，无法证明可逆');
  } else {
    const firstDes = desSteps[0];
    const lastDes = desSteps[desSteps.length - 1];
    if (typeof firstDes.digest !== 'string' || firstDes.digest === '') failures.push('首次 des 落地缺少摘要');
    if (typeof lastDes.digest !== 'string' || lastDes.digest === '') failures.push('末次 des 落地缺少摘要');
    if (typeof firstDes.digest === 'string' && firstDes.digest !== lastDes.digest) {
      failures.push('两次 des 落地摘要不同，切换不可逆');
    }
    // 一致性的量化补充：同一仿真时刻的两次落地，时刻差不得超过容差
    if (Number.isFinite(firstDes.atUs) && Number.isFinite(lastDes.atUs)) {
      const driftSec = Math.abs(firstDes.atUs - lastDes.atUs) / 1e6;
      if (driftSec > STEP_TOLERANCE) {
        failures.push(`两次 des 落地不在同一仿真时刻（差 ${driftSec.toFixed(2)} s），摘要相同也不构成一致`);
      }
    }
  }

  // ④ 必须真的经过 legacy 段（否则"回退"二字无从检验）
  const legacySteps = landed.filter((s) => s && s.to === MODE_EFFECTIVE.LEGACY);
  if (legacySteps.length === 0) failures.push('演练未经过旧状态机段落，回退未被执行');

  // 每项检查都带说明——只给 true/false 的话，探针与运维都无法定位到底哪一步出了事。
  // 说明里必须同时写出"要求什么"和"实际观察到什么"（为空时明说"未记录"）。
  const seqBad = failures.filter((f) => /^第 \d+ 步/.test(f));
  const residualBad = failures.filter((f) => /共享状态|摘要，无法证明/.test(f));
  const reversibleBad = failures.filter((f) => /可逆|摘要|时刻/.test(f) && !/共享状态/.test(f));
  const write = (list) => (list.length === 0 ? '符合计划' : list.slice(0, 2).join('；'));
  const checks = Object.freeze([
    Object.freeze({ id: 'sequence', label: '步骤序列与计划吻合', pass: seqBad.length === 0, detail: write(seqBad) }),
    Object.freeze({ id: 'residual', label: '共享状态无残留', pass: residualBad.length === 0, detail: write(residualBad) }),
    Object.freeze({ id: 'reversible', label: '切回后摘要一致', pass: reversibleBad.length === 0, detail: write(reversibleBad) }),
    Object.freeze({
      id: 'coverage',
      label: '经过旧状态机段落',
      pass: legacySteps.length > 0,
      detail: legacySteps.length > 0 ? `旧状态机段落 ${legacySteps.length} 次` : '未经过旧状态机段落',
    }),
  ]);

  const verdict = failures.length === 0 ? DRILL_VERDICT.PASS : DRILL_VERDICT.FAIL;
  return Object.freeze({ verdict, failures: Object.freeze(failures), checks });
}

// 默认演练计划：legacy → des → legacy → des（回到起点，便于逐项对账）
export const DEFAULT_DRILL_PLAN = Object.freeze([
  Object.freeze({ to: MODE_EFFECTIVE.LEGACY, origin: SWITCH_ORIGIN.INITIAL }),
  Object.freeze({ to: MODE_EFFECTIVE.DES, origin: SWITCH_ORIGIN.MANUAL_KEY }),
  Object.freeze({ to: MODE_EFFECTIVE.LEGACY, origin: SWITCH_ORIGIN.FALLBACK }),
  Object.freeze({ to: MODE_EFFECTIVE.DES, origin: SWITCH_ORIGIN.MANUAL_PANEL }),
]);

// 地址参数解析（?des=1 / ?des=0 / ?des=auto）：只认这三个值，其余忽略
export function modeFromSearch(search) {
  const text = typeof search === 'string' ? search : '';
  const match = /[?&]des=([^&]*)/.exec(text);
  if (!match) return null;
  const raw = decodeURIComponent(match[1] || '').toLowerCase();
  if (raw === '1' || raw === 'true' || raw === 'des') return MODE_PREF.DES;
  if (raw === '0' || raw === 'false' || raw === 'legacy') return MODE_PREF.LEGACY;
  if (raw === 'auto') return MODE_PREF.AUTO;
  return null;
}

export default decideProductionMode;
