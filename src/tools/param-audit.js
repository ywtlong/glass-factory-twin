// 参数跨层一致性校验器(交底书02 的通用实现)
//
// 与 scripts/test-a1-params.mjs 的区别:那份脚本把 61 项判定按设备逐条硬编码,
// 只能证明"这些数对了";本模块把三类判定抽成通用算子,由规则表驱动 —— 证明
// "方法本身可被实现为可复用工具",这是专利说明书里"具体实施方式"最需要的形态。
//
// 三类判定(对应独立权利要求 1 的第 3~5 款):
//   ① 区间包含:单位归一后,单一工作取值是否落入官方区间
//   ② 覆盖判定:由若干几何分量推导模型可达区间,是否覆盖官方全部档位
//   ③ 接线校验:以参数标识为键,在 配置模块 / 采集器 / 监控面板 三处校验链路
//
// 纯函数设计:不读文件、不碰 DOM。源码文本由调用方传入,便于在 node 与浏览器两处复用。

// ---------- 单位换算 ----------
// 换算因子:目标 = 源 × factor
const UNIT_FACTORS = {
  'rad>deg': 180 / Math.PI,
  'deg>rad': Math.PI / 180,
  'm>mm': 1000,
  'mm>m': 1 / 1000,
  'mpa>kpa': 1000,
  'kpa>mpa': 1 / 1000,
};

export function convertUnit(value, from, to) {
  if (from === to) return value;
  const k = UNIT_FACTORS[`${from}>${to}`];
  if (k === undefined) throw new Error(`无换算关系: ${from} → ${to}`);
  return value * k;
}

// ---------- ① 区间包含 ----------
// 返回 { ok, kind:'range', value, min, max }
export function checkRange(value, min, max) {
  const ok = Number.isFinite(value) && value >= min && value <= max;
  return { ok, kind: 'range', value, min, max };
}

// ---------- ② 覆盖判定 ----------
// range:模型可达区间 [lo, hi];slots:官方档位数组
// 判定条件:lo ≤ min(slots) 且 hi ≥ max(slots)
export function checkCoverage(range, slots) {
  if (!Array.isArray(slots) || !slots.length) throw new Error('档位为空');
  const lo = Math.min(...range);
  const hi = Math.max(...range);
  const need = [Math.min(...slots), Math.max(...slots)];
  const ok = lo <= need[0] + 1e-9 && hi >= need[1] - 1e-9;
  return { ok, kind: 'coverage', range: [lo, hi], slots: [...slots], missing: ok ? [] : [
    ...(lo > need[0] ? [`下界 ${lo} > 最小档 ${need[0]}`] : []),
    ...(hi < need[1] ? [`上界 ${hi} < 最大档 ${need[1]}`] : []),
  ] };
}

// ---------- ③ 跨层接线校验 ----------
// 三处:
//   config   —— 配置模块中存在该标识的取值定义
//   collector—— 采集器以"引用配置路径"的形式赋值(而非硬编码字面量)
//   panel    —— 监控面板的显示行声明中存在该标识(多设备族需逐台声明)
//
// 关键:三层键名**可以不同**。实际工程中配置侧用语义名(如 workKpa),展示侧用
// 界面名(如 vacKpa);这类映射正是接线断链的高发处,故 key 支持两种形态:
//   字符串        —— 三层同名
//   {config, collector, panel} —— 分别指定
//
// 入参为源码文本,不读盘。
export function checkWiring(key, sources) {
  const keys = (typeof key === 'string')
    ? { config: key, collector: key, panel: key }
    : { config: key.config || key.panel, collector: key.collector || key.panel, panel: key.panel };
  const { configSrc = '', collectorSrc = '', panelSrc = '', devices = [] } = sources || {};
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const kc = esc(keys.config), kl = esc(keys.collector), kp = esc(keys.panel);

  // 配置模块:存在 kc 的取值定义(对象属性或赋值)
  const inConfig = new RegExp(`(^|[\\s{,])${kc}\\s*:`, 'm').test(configSrc)
    || new RegExp(`(^|[\\s;])${kc}\\s*=`, 'm').test(configSrc);

  // 采集器:出现展示侧标识,且在同一处出现配置模块的引用形态(形如 X.spec.Y)
  const collectorRe = new RegExp(`${kl}\\s*:\\s*[A-Za-z_$][\\w$]*\\.[\\w$.]+`, 'm');
  const inCollector = collectorRe.test(collectorSrc);

  // 面板:key: 'xxx' 形态的显示行声明;设备族须逐台命中
  const panelHits = (panelSrc.match(new RegExp(`key:\\s*['"\`]${kp}['"\`]`, 'g')) || []).length;
  const inPanel = panelHits > 0;
  const devicesCovered = devices.length
    ? devices.every((d) => new RegExp(`${esc(d)}\\s*:\\s*\\{[\\s\\S]{0,4000}?key:\\s*['"\`]${kp}['"\`]`).test(panelSrc))
    : true;

  const ok = inConfig && inCollector && inPanel && devicesCovered;
  return {
    ok, kind: 'wiring', key: keys,
    mapped: keys.config !== keys.panel,
    inConfig, inCollector, inPanel, panelHits, devicesCovered,
    missing: [
      ...(inConfig ? [] : [`配置模块无 ${keys.config} 取值定义`]),
      ...(inCollector ? [] : [`采集器未以引用配置路径的形式赋值 ${keys.collector}`]),
      ...(inPanel ? [] : [`面板无 ${keys.panel} 显示行声明`]),
      ...(devicesCovered ? [] : ['设备族中存在未声明的设备']),
    ],
  };
}

// ---------- 单条规则裁决 ----------
// rule 形态:
// {
//   id, label, official:{ min,max,unit,source }  // 区间型
//             或 { slots:[...], unit, source }    // 档位型
//   model: { kind:'single', value, unit }          // 单一工作取值
//        或 { kind:'derived', compute:()=>[lo,hi], unit }
//   wire?: { key, devices }                        // 跨层标识(可选)
// }
export function auditOne(rule, sources) {
  const out = { id: rule.id, label: rule.label, checks: [], ok: true };
  const off = rule.official || {};
  const mdl = rule.model || {};

  // ①/② 数值判定
  if (Array.isArray(off.slots)) {
    if (mdl.kind !== 'derived') throw new Error(`${rule.id}: 档位型参数须用 derived 模型`);
    const raw = mdl.compute();
    const range = raw.map((v) => convertUnit(v, mdl.unit, off.unit));
    const r = checkCoverage(range, off.slots);
    out.checks.push(r);
  } else if (Number.isFinite(off.min) && Number.isFinite(off.max)) {
    if (mdl.kind !== 'single') throw new Error(`${rule.id}: 区间型参数须用 single 模型`);
    const v = convertUnit(mdl.value, mdl.unit, off.unit);
    out.checks.push(checkRange(v, off.min, off.max));
  } else {
    // 无官方数值(接线专用规则):跳过数值判定
    out.checks.push({ ok: true, kind: 'skipped' });
  }

  // ③ 接线判定
  if (rule.wire) {
    out.checks.push(checkWiring(rule.wire.key, {
      configSrc: sources.configSrc,
      collectorSrc: sources.collectorSrc,
      panelSrc: sources.panelSrc,
      devices: rule.wire.devices,
    }));
  }

  out.ok = out.checks.every((c) => c.ok);
  out.violations = out.checks.filter((c) => !c.ok);
  out.source = off.source || '';
  return out;
}

// ---------- 全量裁决 ----------
export function auditAll(rules, sources) {
  const results = rules.map((r) => auditOne(r, sources));
  const bad = results.filter((r) => !r.ok);
  return {
    total: results.length,
    passed: results.length - bad.length,
    failed: bad.length,
    results,
    violations: bad,
    // 供门禁消费:任一不通过即非零
    exitCode: bad.length ? 1 : 0,
  };
}
