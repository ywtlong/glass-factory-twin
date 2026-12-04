// 影子对照运行器(DT-110):在同一仿真时刻采样"新 DES 投影"与"旧视图",累计差异。
// 设计依据:02 文档 11.1(Shadow 比较)、11.2(差异分类)、11.3(切换条件)。
//
// 硬约束:
//   · 只读 legacy —— 影子运行绝不调用旧侧的写方法(rework / advanceTo / update),
//     也不修改 legacyProvider 返回的任何对象;
//   · 同刻采样 —— 采样前先把 DES 推到目标时刻,旧侧必须给出**同一时刻**的视图,
//     时钟不同步会作为 EXPECTED 差异记下来,而不是被静默忽略;
//   · 差异按码聚合 —— 一次运行可能采样上千帧,报告只保留"每码出现次数 + 少量样本",
//     避免内存随帧数线性增长。
//
// 纯逻辑:零 THREE、零 DOM、零 IO、零随机。

import { compareLegacy, readDesSnapshot, DIFF_CODES, classOfCode, BLOCKING_CLASSES } from './legacy-adapter.js';

// 采样记录上限:超出后只累计计数(不保留明细),保证内存有界
export const DEFAULT_MAX_SAMPLES = 600;

// createShadowRunner({ des, legacyProvider, maxSamples, sampleIntervalUs })
//   des            —— createDesRunner 的产物(必需)
//   legacyProvider —— (atUs:number) => LegacyFlowView|any(旧侧同一时刻的只读视图,必需)
// 返回:sample / report / reset / samples / lastReport
export function createShadowRunner(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const des = opts.des;
  if (!des || typeof des.advanceTo !== 'function' || typeof des.snapshot !== 'function') {
    throw new Error('createShadowRunner 需要可用的 des(createDesRunner 产物)');
  }
  if (typeof opts.legacyProvider !== 'function') {
    throw new Error('createShadowRunner 需要 legacyProvider(atUs) 函数');
  }
  const legacyProvider = opts.legacyProvider;
  const maxSamples =
    typeof opts.maxSamples === 'number' && Number.isInteger(opts.maxSamples) && opts.maxSamples > 0
      ? opts.maxSamples
      : DEFAULT_MAX_SAMPLES;

  let samples = 0;
  let lastReport = null;
  const sampleLog = [];
  const byCode = new Map(); // code -> { code, class, count, firstAtUs, samples[] }
  let blockingEverSeen = false;

  function reset() {
    samples = 0;
    lastReport = null;
    sampleLog.length = 0;
    byCode.clear();
    blockingEverSeen = false;
    return Object.freeze({ ok: true, samples: 0 });
  }

  // 差异累积:按码聚合并限制样本数
  function accumulate(report, atUs) {
    for (let i = 0; i < report.diffs.length; i += 1) {
      const diff = report.diffs[i];
      const entry = byCode.get(diff.code) || {
        code: diff.code,
        class: diff.class,
        message: diff.message,
        count: 0,
        firstAtUs: atUs,
        lastAtUs: atUs,
        samples: [],
      };
      entry.count += diff.count;
      entry.lastAtUs = atUs;
      for (let k = 0; k < diff.samples.length && entry.samples.length < 5; k += 1) entry.samples.push(diff.samples[k]);
      byCode.set(diff.code, entry);
      if (BLOCKING_CLASSES.indexOf(diff.class) >= 0) blockingEverSeen = true;
    }
  }

  // sample(atUs) -> 单次采样报告
  // atUs 省略时按 DES 当前时刻采样;不允许回退(会破坏"同刻"语义)。
  function sample(atUs) {
    const target = atUs === undefined ? des.nowUs() : atUs;
    if (typeof target !== 'number' || !Number.isFinite(target) || !Number.isInteger(target) || target < 0) {
      throw new Error(`sample 的 atUs 必须是非负整数微秒,收到 ${String(atUs)}`);
    }
    if (target < des.nowUs()) {
      throw new Error(`sample 不允许回退:DES 已在 ${des.nowUs()},请求 ${target}`);
    }
    if (target > des.nowUs()) des.advanceTo(target);
    const snapshot = readDesSnapshot(des);
    const atNow = snapshot.atUs;

    let legacyView = null;
    let providerError = null;
    try {
      legacyView = legacyProvider(atNow);
    } catch (err) {
      providerError = err && err.message ? err.message : String(err);
    }

    let report;
    if (!legacyView) {
      // 旧侧没给视图:这是"数据丢失",必须阻断,而不是"没有差异"
      report = Object.freeze({
        ok: false,
        desAtUs: atNow,
        legacyTime: null,
        diffs: Object.freeze([
          Object.freeze({
            code: DIFF_CODES.LEGACY_PROVIDER_EMPTY,
            class: classOfCode(DIFF_CODES.LEGACY_PROVIDER_EMPTY),
            message: providerError === null ? '旧侧 provider 返回空视图' : `旧侧 provider 抛错:${providerError}`,
            count: 1,
            samples: Object.freeze([]),
          }),
        ]),
        byClass: Object.freeze({ EXPECTED: 0, ADAPTER: 0, DATA_LOSS: 1, INVARIANT: 0 }),
        blocking: Object.freeze([DIFF_CODES.LEGACY_PROVIDER_EMPTY]),
        allowExpectedOnly: false,
      });
    } else {
      report = compareLegacy(snapshot, legacyView);
    }

    samples += 1;
    accumulate(report, atNow);
    lastReport = report;
    if (sampleLog.length < maxSamples) {
      sampleLog.push(
        Object.freeze({
          atUs: atNow,
          diffCount: report.diffs.length,
          blocking: report.blocking.length,
          expected: report.byClass.EXPECTED,
        }),
      );
    }
    return report;
  }

  // report() -> 累计报告(按码聚合,可直接进证据包)
  function report() {
    const rows = [...byCode.keys()]
      .sort()
      .map((code) => {
        const entry = byCode.get(code);
        return Object.freeze({
          code: entry.code,
          class: entry.class,
          message: entry.message,
          count: entry.count,
          firstAtUs: entry.firstAtUs,
          lastAtUs: entry.lastAtUs,
          samples: Object.freeze(entry.samples.slice()),
        });
      });
    const byClass = { EXPECTED: 0, ADAPTER: 0, DATA_LOSS: 0, INVARIANT: 0 };
    for (let i = 0; i < rows.length; i += 1) byClass[rows[i].class] += rows[i].count;
    const blocking = rows.filter((row) => BLOCKING_CLASSES.indexOf(row.class) >= 0).map((row) => row.code);
    return Object.freeze({
      ok: !blockingEverSeen,
      samples,
      desAtUs: des.nowUs(),
      totalDiffs: rows.reduce((sum, row) => sum + row.count, 0),
      byClass: Object.freeze(byClass),
      diffs: Object.freeze(rows),
      blocking: Object.freeze(blocking),
      truncated: sampleLog.length >= maxSamples,
    });
  }

  return Object.freeze({
    sample,
    report,
    reset,
    lastReport: () => lastReport,
    samples: () => Object.freeze(sampleLog.slice()),
    des,
  });
}

export default createShadowRunner;
