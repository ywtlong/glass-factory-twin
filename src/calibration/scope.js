// 外推保护(DT-309)。
// 依据 04-离线校准与效果验证详细设计 第 6.5 节:
//   超出设备 / 厚度 / 产品 / 班次适用范围时,要么显式回退默认参数,要么拒绝运行;
//   禁止静默外推。
// 依据 06-验收矩阵 DT-309 验收口径:"超范围回退或拒绝"。
//
// 本模块刻意不重算适用性匹配规则:判定逻辑复用 fit.js 的 checkApplicability(单一真源),
// 这里只补三件事:
//   1. 把参数条目(而不是裸 applicability)当作输入,避免调用方各写一遍取值路径;
//   2. 把判定结果收敛成显式决策 ALLOW / FALLBACK / REJECT,不允许"没报错就继续";
//   3. 提供 assertNoSilentExtrapolation:调用方想拿参数去跑仿真时,必须经过它,
//      REJECT 直接抛错,从而把"静默外推"变成不可发生的代码路径。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO。

import { checkApplicability } from './fit.js';

export const SCOPE_DECISION = Object.freeze({
  ALLOW: 'ALLOW', // 在适用范围内,直接用本条参数
  FALLBACK: 'FALLBACK', // 越界但有显式回退参数,用回退参数并留痕
  REJECT: 'REJECT', // 越界且无回退,拒绝运行
});

export const SCOPE_CODES = Object.freeze({
  OUT_OF_SCOPE: 'CALIBRATION_OUT_OF_SCOPE',
  APPLICABILITY_MISSING: 'CALIBRATION_APPLICABILITY_MISSING',
  SILENT_EXTRAPOLATION: 'CALIBRATION_SILENT_EXTRAPOLATION',
  NO_FALLBACK: 'CALIBRATION_NO_FALLBACK',
  PARAMETER_INVALID: 'CALIBRATION_PARAMETER_INVALID',
});

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

// 允许两种入参:完整参数条目 { applicability, ... } 或裸 applicability
export function extractApplicability(parameter) {
  if (!isPlainObject(parameter)) return null;
  if (isPlainObject(parameter.applicability)) return parameter.applicability;
  if (
    isNonEmptyString(parameter.equipmentId) ||
    isNonEmptyString(parameter.operationId) ||
    isPlainObject(parameter.thicknessMm) ||
    Array.isArray(parameter.shiftIds) ||
    Array.isArray(parameter.orderTypes)
  ) {
    return parameter;
  }
  return null;
}

function parameterIdOf(parameter) {
  return isPlainObject(parameter) && isNonEmptyString(parameter.parameterId) ? parameter.parameterId : null;
}

/**
 * 校验一次取参数是否落在适用范围内。
 *
 * @param {object} parameter 参数条目(须含 applicability)或裸 applicability
 * @param {object} [query] 查询条件 { equipmentId, operationId, thicknessMm, shiftId, orderType }
 * @param {object} [options]
 * @param {'reject'|'fallback'} [options.onOutOfScope] 越界处置,默认 reject
 * @param {object} [options.fallbackParameter] 回退参数条目(fallback 模式下必填)
 * @returns {object} { ok, decision, code, field, message, parameterId, fallbackParameter }
 */
export function checkScope(parameter, query = {}, options = {}) {
  const parameterId = parameterIdOf(parameter);
  const applicability = extractApplicability(parameter);
  const onOutOfScope = options.onOutOfScope === 'fallback' ? 'fallback' : 'reject';

  if (applicability === null) {
    // 没有适用范围就无法判断是否外推,按拒绝处理(宁可不跑,也不静默外推)
    return {
      ok: false,
      decision: SCOPE_DECISION.REJECT,
      code: SCOPE_CODES.APPLICABILITY_MISSING,
      field: 'applicability',
      message: `参数 ${String(parameterId)} 缺少适用范围,无法判断是否外推,按拒绝处理`,
      parameterId,
      parameter: null,
      fallbackParameter: null,
    };
  }

  const scope = checkApplicability(applicability, isPlainObject(query) ? query : {});
  if (scope.ok) {
    return {
      ok: true,
      decision: SCOPE_DECISION.ALLOW,
      code: null,
      field: null,
      message: null,
      parameterId,
      parameter,
      fallbackParameter: null,
    };
  }

  if (onOutOfScope === 'fallback' && isPlainObject(options.fallbackParameter)) {
    // 回退参数本身也必须自证适用(否则就是"回退到另一个越界值",等于换一种外推)
    const fallbackScope = checkApplicability(extractApplicability(options.fallbackParameter), (isPlainObject(query) ? query : {}));
    if (fallbackScope.ok) {
      return {
        ok: true,
        decision: SCOPE_DECISION.FALLBACK,
        code: SCOPE_CODES.OUT_OF_SCOPE,
        field: scope.field,
        message: `${scope.message};已显式回退到默认参数 ${String(parameterIdOf(options.fallbackParameter))}`,
        parameterId,
        parameter: null,
        fallbackParameter: options.fallbackParameter,
        outOfScope: scope,
      };
    }
    return {
      ok: false,
      decision: SCOPE_DECISION.REJECT,
      code: SCOPE_CODES.NO_FALLBACK,
      field: scope.field,
      message: `${scope.message};回退参数同样不适用(${String(fallbackScope.message)}),拒绝运行`,
      parameterId,
      parameter: null,
      fallbackParameter: null,
      outOfScope: scope,
    };
  }

  return {
    ok: false,
    decision: SCOPE_DECISION.REJECT,
    code: scope.code || SCOPE_CODES.OUT_OF_SCOPE,
    field: scope.field,
    message: scope.message,
    parameterId,
    parameter: null,
    fallbackParameter: null,
    outOfScope: scope,
  };
}

// 显式外推错误:带 code / field / outOfScope 便于上层报告直接落盘
export class CalibrationScopeError extends Error {
  constructor(message, code, details) {
    super(message);
    this.name = 'CalibrationScopeError';
    this.code = code;
    this.details = details || {};
  }
}

/**
 * 断言"这次取参数不是静默外推"。
 * ALLOW 返回原参数;FALLBACK 返回回退参数并标记 usedFallback;REJECT 直接抛错。
 * 调用方只要用返回值去跑仿真,就不可能绕过外推保护。
 *
 * @param {object} scopeResult checkScope 的返回值
 * @param {object} [options]
 * @param {boolean} [options.requireExplicitFallback=true] 回退必须是显式给出的参数对象
 * @returns {object} { ok, decision, parameter, usedFallback }
 */
export function assertNoSilentExtrapolation(scopeResult, options = {}) {
  const requireExplicitFallback = options.requireExplicitFallback !== false;
  if (!isPlainObject(scopeResult) || !isNonEmptyString(scopeResult.decision)) {
    throw new CalibrationScopeError(
      '缺少 checkScope 结论,无法证明不是外推',
      SCOPE_CODES.SILENT_EXTRAPOLATION,
      { scopeResult },
    );
  }

  if (scopeResult.decision === SCOPE_DECISION.ALLOW) {
    if (!isPlainObject(scopeResult.parameter)) {
      throw new CalibrationScopeError(
        `参数 ${String(scopeResult.parameterId)} 判定为适用但未带参数对象`,
        SCOPE_CODES.PARAMETER_INVALID,
        { scopeResult },
      );
    }
    return { ok: true, decision: SCOPE_DECISION.ALLOW, parameter: scopeResult.parameter, usedFallback: false };
  }

  if (scopeResult.decision === SCOPE_DECISION.FALLBACK) {
    if (requireExplicitFallback && !isPlainObject(scopeResult.fallbackParameter)) {
      throw new CalibrationScopeError(
        `参数 ${String(scopeResult.parameterId)} 声明回退但未给出回退参数,视为静默外推`,
        SCOPE_CODES.SILENT_EXTRAPOLATION,
        { scopeResult },
      );
    }
    return {
      ok: true,
      decision: SCOPE_DECISION.FALLBACK,
      parameter: scopeResult.fallbackParameter,
      usedFallback: true,
    };
  }

  // REJECT:调用方仍要取参数就是外推
  throw new CalibrationScopeError(
    `${String(scopeResult.message || '超出适用范围')},禁止静默外推`,
    SCOPE_CODES.SILENT_EXTRAPOLATION,
    { scopeResult },
  );
}

/**
 * 便捷组合:对一组候选参数按顺序找第一个落在范围内的,全越界时按策略拒绝或回退。
 * 便于仿真侧"按设备+工序+厚度"取参数时统一走外推保护。
 *
 * @param {object[]} candidates 候选参数条目(越具体越靠前)
 * @param {object} query 查询条件
 * @param {object} [options] 同 checkScope
 * @returns {object} 与 checkScope 同构
 */
export function checkScopeFirstMatch(candidates, query = {}, options = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  let last = null;
  for (const candidate of list) {
    const result = checkScope(candidate, query, { onOutOfScope: 'reject' });
    if (result.decision === SCOPE_DECISION.ALLOW) return result;
    last = result;
  }
  // 一条都没命中:按调用方策略处置(默认 reject)
  if (options.onOutOfScope === 'fallback' && isPlainObject(options.fallbackParameter)) {
    const q = isPlainObject(query) ? query : {};
    const fallbackScope = checkApplicability(extractApplicability(options.fallbackParameter), q);
    if (fallbackScope.ok) {
      return {
        ok: true,
        decision: SCOPE_DECISION.FALLBACK,
        code: SCOPE_CODES.OUT_OF_SCOPE,
        field: last ? last.field : null,
        message: `没有候选参数落在适用范围内(最后一条:${String(last ? last.message : '无候选')});已显式回退到默认参数 ${String(parameterIdOf(options.fallbackParameter))}`,
        parameterId: last ? last.parameterId : null,
        parameter: null,
        fallbackParameter: options.fallbackParameter,
        outOfScope: last,
      };
    }
    return {
      ok: false,
      decision: SCOPE_DECISION.REJECT,
      code: SCOPE_CODES.NO_FALLBACK,
      field: last ? last.field : null,
      message: '没有候选参数落在适用范围内,且回退参数同样不适用,拒绝运行',
      parameterId: last ? last.parameterId : null,
      parameter: null,
      fallbackParameter: null,
      outOfScope: last,
    };
  }
  return (
    last || {
      ok: false,
      decision: SCOPE_DECISION.REJECT,
      code: SCOPE_CODES.PARAMETER_INVALID,
      field: 'candidates',
      message: '没有任何候选参数,无法取参数',
      parameterId: null,
      parameter: null,
      fallbackParameter: null,
    }
  );
}
