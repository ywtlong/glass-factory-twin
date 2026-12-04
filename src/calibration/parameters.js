// 校准参数集(DT-305 交付物):创建 / 校验 / 发布。
// 依据 04-离线校准与效果验证详细设计 第 3.3 节(CalibratedParameterSet)、第 6.4~6.5 节(验收与外推保护)
// 与 05-接口契约与数据Schema 第 5 章(数据集溯源)、第 9 章(错误码)。
//
// 关键约束:
//   1. 来源必须显式:DEMO(演示压缩参数)/ MEASURED(现场实测)/ FITTED(拟合参数),
//      演示参数不得发布为 PUBLISHED,避免"演示值伪装成实测值"(04 §15 风险表);
//   2. 每个参数必须带适用范围与证据(sampleCount、拟合版本),否则视为不可追溯;
//   3. 创建与发布都返回新对象,不修改入参:已发布版本必须靠升版本迭代,不能原地改;
//   4. 版本号可自动生成,格式 params-YYYY-MM-DD-vN,与 05 文档示例一致。
//
// 纯逻辑:零 THREE / 零 DOM / 零 IO。

import { DURATION_MODEL_TYPES, FIT_VERSION, checkApplicability, predictDuration } from './fit.js';

// 参数集 schema 版本(结构变更时升版)
export const PARAMETER_SET_VERSION = '1.0';

// 生命周期状态(04 §3.3)
export const PARAMETER_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  VALIDATED: 'VALIDATED',
  PUBLISHED: 'PUBLISHED',
  RETIRED: 'RETIRED',
});
export const PARAMETER_STATUS_VALUES = Object.freeze([
  PARAMETER_STATUS.DRAFT,
  PARAMETER_STATUS.VALIDATED,
  PARAMETER_STATUS.PUBLISHED,
  PARAMETER_STATUS.RETIRED,
]);

// 参数来源等级:决定该参数能不能作为"实测证据"使用
export const PARAMETER_SOURCES = Object.freeze({
  DEMO: 'DEMO', // 演示压缩参数,只能用于 demo,不能发布
  MEASURED: 'MEASURED', // 现场实测或厂家给值,须有来源系统与样本量
  FITTED: 'FITTED', // 由清洗后观测拟合,须有拟合版本与样本量
});
export const PARAMETER_SOURCE_VALUES = Object.freeze([
  PARAMETER_SOURCES.DEMO,
  PARAMETER_SOURCES.MEASURED,
  PARAMETER_SOURCES.FITTED,
]);

// 参数种类(与 04 §3.3 parameters 字段对应,此处用扁平数组 + kind 表达)
export const PARAMETER_KINDS = Object.freeze([
  'operationDuration',
  'transportDuration',
  'failure',
  'quality',
  'bufferCapacity',
]);

export const PARAMETER_ERROR_CODES = Object.freeze({
  TYPE_INVALID: 'PARAM_TYPE_INVALID',
  REQUIRED_MISSING: 'PARAM_REQUIRED_MISSING',
  VERSION_INVALID: 'PARAM_VERSION_INVALID',
  TIME_INVALID: 'PARAM_TIME_INVALID',
  STATUS_INVALID: 'PARAM_STATUS_INVALID',
  SOURCE_INVALID: 'PARAM_SOURCE_INVALID',
  KIND_INVALID: 'PARAM_KIND_INVALID',
  KEY_DUPLICATE: 'PARAM_KEY_DUPLICATE',
  EVIDENCE_MISSING: 'PARAM_EVIDENCE_MISSING',
  APPLICABILITY_MISSING: 'PARAM_APPLICABILITY_MISSING',
  VALUES_MISSING: 'PARAM_VALUES_MISSING',
  DEMO_NOT_PUBLISHABLE: 'PARAM_DEMO_NOT_PUBLISHABLE',
  VALIDATION_REQUIRED: 'PARAM_VALIDATION_REQUIRED',
  INVALID_TRANSITION: 'PARAM_INVALID_TRANSITION',
  PUBLISH_TIME_INVALID: 'PARAM_PUBLISH_TIME_INVALID',
});

const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/;
const VERSION_PATTERN = /^[A-Za-z0-9._-]+$/;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function push(errors, code, field, message) {
  errors.push({ code, field, message });
}

function isoOk(value) {
  if (typeof value !== 'string' || !ISO_WITH_TZ.test(value)) return false;
  if (!Number.isFinite(Date.parse(value))) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const probe = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    probe.getUTCFullYear() === Number(m[1]) &&
    probe.getUTCMonth() === Number(m[2]) - 1 &&
    probe.getUTCDate() === Number(m[3])
  );
}

// 由时间戳推导默认版本号:params-2026-12-04-v1
export function deriveParameterVersion(createdAtIso, revision = 1) {
  const iso = isoOk(createdAtIso) ? createdAtIso : new Date().toISOString();
  const day = iso.slice(0, 10);
  return `params-${day}-v${revision}`;
}

// 从拟合结果导出工序时长参数条目
function parametersFromFit(fit, options) {
  const groups = Array.isArray(fit && fit.groups) ? fit.groups : [];
  const modelType = DURATION_MODEL_TYPES.includes(options.modelType) ? options.modelType : 'mean';
  const out = [];
  for (const group of groups) {
    if (!isPlainObject(group)) continue;
    if (group.status !== 'FITTED') continue; // 样本不足的分组不进入参数集,避免冒充已校准
    const model = group.models ? group.models[modelType] : null;
    if (!isPlainObject(model)) continue;
    // 点预测统一走 predictDuration,避免这里和评估侧各算一套(对数正态/经验用中位数)
    const prediction = predictDuration(model);
    if (!prediction) continue;
    out.push({
      parameterId: `OD:${group.groupKey}`,
      kind: 'operationDuration',
      source: PARAMETER_SOURCES.FITTED,
      modelType,
      values: {
        seconds: prediction.point,
        interval: prediction.interval,
        std: isNum(model.sd) ? model.sd : isNum(model.sigma) ? model.sigma : null,
      },
      applicability: group.applicability,
      evidence: {
        fitVersion: (fit && fit.fitVersion) || FIT_VERSION,
        groupKey: group.groupKey,
        sampleCount: group.sampleCount,
        minSamples: group.minSamples !== undefined ? group.minSamples : (fit && fit.minSamples) || null,
        confidenceInterval: group.meanConfidenceInterval || null,
      },
    });
  }
  return out;
}

/**
 * 创建参数集(DRAFT)。不修改入参;缺参数版本时按 createdAt 生成。
 *
 * @param {object} input
 * @param {object} [input.fit] fitDurationModel 的返回值,可自动导出 operationDuration 参数
 * @param {object[]} [input.parameters] 直接给定的参数条目
 * @returns {{ok:boolean, parameterSet:object|null, errors:object[]}}
 */
export function createParameterSet(input = {}) {
  const errors = [];
  if (!isPlainObject(input)) {
    push(errors, PARAMETER_ERROR_CODES.TYPE_INVALID, 'root', '参数集输入必须是对象');
    return { ok: false, parameterSet: null, errors };
  }

  const createdAt = input.createdAt === undefined ? new Date().toISOString() : input.createdAt;
  if (!isoOk(createdAt)) {
    push(
      errors,
      PARAMETER_ERROR_CODES.TIME_INVALID,
      'createdAt',
      'createdAt 必须是带时区的 ISO 8601(如 2026-12-04T09:00:00+08:00)',
    );
  }

  let parameters = [];
  if (Array.isArray(input.parameters)) {
    parameters = input.parameters.map((p) => (isPlainObject(p) ? { ...p } : p));
  } else if (input.fit !== undefined) {
    parameters = parametersFromFit(input.fit, { modelType: input.modelType });
    if (parameters.length === 0) {
      push(
        errors,
        PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
        'fit',
        '拟合结果没有任何已校准分组(样本不足?),无法生成参数集',
      );
    }
  } else {
    push(
      errors,
      PARAMETER_ERROR_CODES.REQUIRED_MISSING,
      'parameters',
      '必须提供 parameters 或 fit,空参数集不可发布',
    );
  }

  if (errors.length > 0) return { ok: false, parameterSet: null, errors };

  const parameterSet = {
    schemaVersion: PARAMETER_SET_VERSION,
    parameterVersion: isNonEmptyString(input.parameterVersion)
      ? input.parameterVersion
      : deriveParameterVersion(createdAt, isNum(input.revision) ? input.revision : 1),
    modelVersion: input.modelVersion,
    datasetId: input.datasetId,
    createdAt,
    status: input.status === undefined ? PARAMETER_STATUS.DRAFT : input.status,
    parameters,
    applicability: isPlainObject(input.applicability)
      ? { ...input.applicability }
      : {
          // 未显式给出时由参数条目聚合,便于整集做粗粒度范围检查
          groupBy: ['equipmentId', 'operationId'],
          equipmentId: null,
          operationId: null,
          thicknessMm: null,
          shiftIds: [],
          orderTypes: [],
          sampleCount: parameters.reduce(
            (a, p) => a + (p && p.evidence && isNum(p.evidence.sampleCount) ? p.evidence.sampleCount : 0),
            0,
          ),
          modelSource: parameters.some((p) => p && p.source === PARAMETER_SOURCES.FITTED)
            ? PARAMETER_SOURCES.FITTED
            : PARAMETER_SOURCES.DEMO,
        },
    validation: isPlainObject(input.validation) ? { ...input.validation } : { ok: false, checkedAt: null, checks: [] },
    provenance: isPlainObject(input.provenance)
      ? { ...input.provenance }
      : {
          source: 'calibration-fit',
          datasetId: input.datasetId || null,
          cleaningRulesVersion: null,
          fitVersion: input.fit && input.fit.fitVersion ? input.fit.fitVersion : null,
          notes: [],
        },
  };

  const check = validateParameterSet(parameterSet);
  if (!check.ok) return { ok: false, parameterSet, errors: check.errors };
  return { ok: true, parameterSet, errors: [] };
}

/**
 * 校验参数集结构、来源等级与证据完整性。
 * @returns {{ok:boolean, errors:object[]}}
 */
export function validateParameterSet(parameterSet) {
  const errors = [];
  if (!isPlainObject(parameterSet)) {
    push(errors, PARAMETER_ERROR_CODES.TYPE_INVALID, 'root', '参数集必须是对象');
    return { ok: false, errors };
  }

  // 版本与溯源
  if (!has(parameterSet, 'parameterVersion')) {
    push(errors, PARAMETER_ERROR_CODES.REQUIRED_MISSING, 'parameterVersion', '缺少参数版本号');
  } else if (!isNonEmptyString(parameterSet.parameterVersion) || !VERSION_PATTERN.test(parameterSet.parameterVersion)) {
    push(
      errors,
      PARAMETER_ERROR_CODES.VERSION_INVALID,
      'parameterVersion',
      `参数版本号非法:"${String(parameterSet.parameterVersion)}"(只允许字母数字与 . _ -)`,
    );
  }
  if (!isNonEmptyString(parameterSet.modelVersion)) {
    push(errors, PARAMETER_ERROR_CODES.REQUIRED_MISSING, 'modelVersion', '缺少模型版本,参数无法与仿真模型对应');
  }
  if (!isNonEmptyString(parameterSet.datasetId)) {
    push(errors, PARAMETER_ERROR_CODES.REQUIRED_MISSING, 'datasetId', '缺少数据集 ID,参数来源不可追溯');
  }
  if (!isoOk(parameterSet.createdAt)) {
    push(errors, PARAMETER_ERROR_CODES.TIME_INVALID, 'createdAt', 'createdAt 必须是带时区的 ISO 8601');
  }
  if (!PARAMETER_STATUS_VALUES.includes(parameterSet.status)) {
    push(
      errors,
      PARAMETER_ERROR_CODES.STATUS_INVALID,
      'status',
      `状态 "${String(parameterSet.status)}" 不在 [${PARAMETER_STATUS_VALUES.join(', ')}] 内`,
    );
  }

  // 参数条目
  const parameters = parameterSet.parameters;
  if (!Array.isArray(parameters) || parameters.length === 0) {
    push(errors, PARAMETER_ERROR_CODES.REQUIRED_MISSING, 'parameters', '参数集至少需要一个参数条目');
  } else {
    const seen = new Set();
    for (let i = 0; i < parameters.length; i++) {
      const p = parameters[i];
      const path = `parameters[${i}]`;
      if (!isPlainObject(p)) {
        push(errors, PARAMETER_ERROR_CODES.TYPE_INVALID, path, '参数条目必须是对象');
        continue;
      }
      const key = isNonEmptyString(p.parameterId) ? p.parameterId : null;
      if (key === null) {
        push(errors, PARAMETER_ERROR_CODES.REQUIRED_MISSING, `${path}.parameterId`, '缺少参数 ID');
      } else if (seen.has(key)) {
        push(errors, PARAMETER_ERROR_CODES.KEY_DUPLICATE, `${path}.parameterId`, `参数 ID 重复:"${key}"`);
      } else {
        seen.add(key);
      }
      if (!PARAMETER_KINDS.includes(p.kind)) {
        push(
          errors,
          PARAMETER_ERROR_CODES.KIND_INVALID,
          `${path}.kind`,
          `参数种类 "${String(p.kind)}" 不在 [${PARAMETER_KINDS.join(', ')}] 内`,
        );
      }
      if (!PARAMETER_SOURCE_VALUES.includes(p.source)) {
        push(
          errors,
          PARAMETER_ERROR_CODES.SOURCE_INVALID,
          `${path}.source`,
          `参数来源 "${String(p.source)}" 不在 [${PARAMETER_SOURCE_VALUES.join(', ')}] 内`,
        );
        continue;
      }
      if (!isPlainObject(p.values) || Object.keys(p.values).length === 0) {
        push(errors, PARAMETER_ERROR_CODES.VALUES_MISSING, `${path}.values`, '参数缺少取值');
      }
      if (!isPlainObject(p.applicability)) {
        push(
          errors,
          PARAMETER_ERROR_CODES.APPLICABILITY_MISSING,
          `${path}.applicability`,
          '参数缺少适用范围,无法做外推保护',
        );
      }

      const evidence = isPlainObject(p.evidence) ? p.evidence : null;
      if (p.source === PARAMETER_SOURCES.FITTED) {
        if (!evidence || !isNum(evidence.sampleCount) || evidence.sampleCount < 1) {
          push(
            errors,
            PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
            `${path}.evidence.sampleCount`,
            'FITTED 参数必须记录拟合样本量',
          );
        }
        if (!evidence || !isNonEmptyString(evidence.fitVersion)) {
          push(
            errors,
            PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
            `${path}.evidence.fitVersion`,
            'FITTED 参数必须记录拟合版本',
          );
        }
        if (p.modelType !== undefined && !DURATION_MODEL_TYPES.includes(p.modelType)) {
          push(
            errors,
            PARAMETER_ERROR_CODES.VALUES_MISSING,
            `${path}.modelType`,
            `未知模型类型 "${String(p.modelType)}"`,
          );
        }
      } else if (p.source === PARAMETER_SOURCES.MEASURED) {
        if (!evidence || !isNum(evidence.sampleCount) || evidence.sampleCount < 1) {
          push(
            errors,
            PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
            `${path}.evidence.sampleCount`,
            'MEASURED 参数必须记录实测样本量',
          );
        }
        if (!evidence || !isNonEmptyString(evidence.sourceSystem)) {
          push(
            errors,
            PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
            `${path}.evidence.sourceSystem`,
            'MEASURED 参数必须记录来源系统(MES/PLC/STOPWATCH 等)',
          );
        }
      } else if (p.source === PARAMETER_SOURCES.DEMO) {
        // 演示参数必须自证:显式 demo 标记,且不能进入 PUBLISHED
        if (!evidence || evidence.demo !== true) {
          push(
            errors,
            PARAMETER_ERROR_CODES.EVIDENCE_MISSING,
            `${path}.evidence.demo`,
            'DEMO 参数必须显式标记 evidence.demo=true',
          );
        }
        if (parameterSet.status === PARAMETER_STATUS.PUBLISHED) {
          push(
            errors,
            PARAMETER_ERROR_CODES.DEMO_NOT_PUBLISHABLE,
            `${path}.source`,
            'DEMO 参数不得发布(PUBLISHED),否则构成演示值冒充实测值',
          );
        }
      }
    }
  }

  // 已发布版本必须有发布记录与通过的校验结论
  if (parameterSet.status === PARAMETER_STATUS.PUBLISHED) {
    if (!isoOk(parameterSet.publishedAt)) {
      push(errors, PARAMETER_ERROR_CODES.TIME_INVALID, 'publishedAt', 'PUBLISHED 状态必须带合法的 publishedAt');
    }
    if (!isPlainObject(parameterSet.validation) || parameterSet.validation.ok !== true) {
      push(
        errors,
        PARAMETER_ERROR_CODES.VALIDATION_REQUIRED,
        'validation.ok',
        'PUBLISHED 状态必须有 validation.ok=true 的校验结论',
      );
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * 发布参数集:DRAFT / VALIDATED -> PUBLISHED。
 * 返回新对象,原对象保持不变(已发布版本只能靠升版迭代)。
 */
export function publishParameterSet(parameterSet, options = {}) {
  const errors = [];
  if (!isPlainObject(parameterSet)) {
    push(errors, PARAMETER_ERROR_CODES.TYPE_INVALID, 'root', '参数集必须是对象');
    return { ok: false, parameterSet: null, errors };
  }

  const status = parameterSet.status;
  if (status === PARAMETER_STATUS.PUBLISHED) {
    push(
      errors,
      PARAMETER_ERROR_CODES.INVALID_TRANSITION,
      'status',
      `版本 ${String(parameterSet.parameterVersion)} 已发布,不可原地重发,请先升版`,
    );
    return { ok: false, parameterSet: null, errors };
  }
  if (status === PARAMETER_STATUS.RETIRED) {
    push(errors, PARAMETER_ERROR_CODES.INVALID_TRANSITION, 'status', '已退役版本不可重新发布,请升版');
    return { ok: false, parameterSet: null, errors };
  }
  if (status !== PARAMETER_STATUS.DRAFT && status !== PARAMETER_STATUS.VALIDATED) {
    push(
      errors,
      PARAMETER_ERROR_CODES.INVALID_TRANSITION,
      'status',
      `状态 ${String(status)} 不能发布,只允许 DRAFT / VALIDATED`,
    );
    return { ok: false, parameterSet: null, errors };
  }

  const publishedAt = options.now === undefined ? new Date().toISOString() : options.now;
  if (!isoOk(publishedAt)) {
    push(errors, PARAMETER_ERROR_CODES.PUBLISH_TIME_INVALID, 'publishedAt', '发布时间必须是带时区的 ISO 8601');
    return { ok: false, parameterSet: null, errors };
  }

  // 候选对象:先构造再整体校验,避免"半个已发布对象"流出
  const candidate = {
    ...parameterSet,
    status: PARAMETER_STATUS.PUBLISHED,
    publishedAt,
    publishedBy: isNonEmptyString(options.publishedBy) ? options.publishedBy : 'calibration',
    parameters: parameterSet.parameters,
    validation: {
      ...(isPlainObject(parameterSet.validation) ? parameterSet.validation : {}),
      ok: true,
      validatedAt: isPlainObject(parameterSet.validation) && isoOk(parameterSet.validation.validatedAt)
        ? parameterSet.validation.validatedAt
        : publishedAt,
    },
  };

  const check = validateParameterSet(candidate);
  if (!check.ok) {
    return { ok: false, parameterSet: null, errors: check.errors };
  }

  return { ok: true, parameterSet: candidate, errors: [] };
}

/**
 * 仿真侧取参数:按设备+工序(可带厚度)命中参数并做外推判定。
 * 返回 { ok, parameter, reason };越界或不命中都返回 ok:false,由调用方显式回退或拒绝运行。
 */
export function resolveParameter(parameterSet, query = {}, options = {}) {
  if (!isPlainObject(parameterSet) || !Array.isArray(parameterSet.parameters)) {
    return { ok: false, parameter: null, code: 'PARAM_TYPE_INVALID', reason: '参数集无效' };
  }
  if (parameterSet.status !== PARAMETER_STATUS.PUBLISHED && options.allowUnpublished !== true) {
    return {
      ok: false,
      parameter: null,
      code: 'PARAM_NOT_PUBLISHED',
      reason: `参数集状态为 ${String(parameterSet.status)},仿真只加载 PUBLISHED 版本`,
    };
  }
  const kind = options.kind || 'operationDuration';
  const candidates = parameterSet.parameters.filter((p) => isPlainObject(p) && p.kind === kind);
  const matched = candidates.filter((p) => {
    const app = p.applicability || {};
    if (isNonEmptyString(query.equipmentId) && isNonEmptyString(app.equipmentId)) {
      if (query.equipmentId !== app.equipmentId) return false;
    }
    if (isNonEmptyString(query.operationId) && isNonEmptyString(app.operationId)) {
      if (query.operationId !== app.operationId) return false;
    }
    return true;
  });
  if (matched.length === 0) {
    return { ok: false, parameter: null, code: 'PARAM_NOT_FOUND', reason: '没有匹配的参数条目' };
  }
  // 命中最具体的条目:厚度范围最窄的优先(分组越细越贴近现场)
  matched.sort((a, b) => {
    const wa = a.applicability && a.applicability.thicknessMm ? 1 : 0;
    const wb = b.applicability && b.applicability.thicknessMm ? 1 : 0;
    return wb - wa;
  });
  const parameter = matched[0];
  const scope = checkApplicability(parameter.applicability, query);
  if (!scope.ok) {
    return { ok: false, parameter, code: scope.code, reason: scope.message };
  }
  return { ok: true, parameter, code: null, reason: null };
}
