// IMP-10 装载包络与包含判定（纯逻辑）
//
// 口径（三条硬约束，改代码不得违反）：
//  ① 装载尺寸 ≠ 设备外形。maxLengthMm / maxWidthMm 是"能加工的最大玻璃尺寸"，
//     不是机器占地；机器外形只有厂商明确给出时才填，否则恒为 null（不是 0）。
//  ② 单片厚度 ≠ 中空/夹胶总厚度。本模块只处理装载平面长宽，厚度不参与包络换算。
//  ③ 缺失 ≠ 0。任何缺失字段一律返回 null + 中文说明，绝不回落为 0 参与比较；
//     0 或负值同样视为"未采集"（真实设备不存在 0 米台面）。
//
// 包含判定必须给上界（不许只判布尔）：
//  · `excess` 逐轴给出"超出多少毫米"的有符号量（正数 = 内件超出外件），
//    并派生出 totalMm 与逐边 perEdge（居中放置假设下每侧超出 = 轴超出量 / 2）；
//  · fits 三值：true（全部轴 ≤ 外件）/ false（至少一轴 > 外件）/ 'unknown'（缺字段无法判定）。
//  · 空集合一律判红：`checkAgainstSceneSet([])` 直接抛错，杜绝"没有样本所以全部通过"。
//
// 边界：本模块只回答"玻璃能不能进"，**不用于设备几何建模**；也不得把"组并集包围盒"
//   当成单一构件尺寸（会造成假干涉），调用方必须逐构件传入各自的台面/炉膛尺寸。
// 约束：零 THREE、零 DOM、零文件 IO、零 IO、零 Date.now()，node 可直接 import。

export const ENVELOPE_SCHEMA_VERSION = '1.0.0';

// 判定容差（毫米）：1e-6 只用于抵消浮点误差，不构成任何"宽容度"。
const EPS_MM = 1e-6;

export class EnvelopeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'EnvelopeError';
    this.code = code;
  }
}

// 数值归一：null / undefined / NaN / 非正数 一律视为"未采集"，返回 null（不是 0）。
function positiveOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function mmToM(mm) {
  return mm === null ? null : mm / 1000;
}

// 场景构件尺寸归一（米）。支持三种常见写法的键名，覆盖 equipment-config.js 的两套字段：
//   · table.length / table.width（CUTTING 等）
//   · table.len / table.wid、body.len / body.wid（FURNACE / LOADING / SPACER 等）
// 直接传构件对象（含 table / body 子对象）或已归一的 {lengthM,widthM} 都可以。
export function sceneItemGeometry(sceneItem) {
  if (!sceneItem || typeof sceneItem !== 'object') {
    throw new EnvelopeError('SCENE_ITEM_INVALID', '场景构件必须是对象');
  }
  const nested = sceneItem.table && typeof sceneItem.table === 'object'
    ? sceneItem.table
    : sceneItem.body && typeof sceneItem.body === 'object'
      ? sceneItem.body
      : sceneItem;
  const pick = (...keys) => {
    for (const key of keys) {
      const v = nested[key];
      if (v !== undefined) return v;
    }
    return null;
  };
  const lengthM = positiveOrNull(pick('lengthM', 'length', 'len'));
  const widthM = positiveOrNull(pick('widthM', 'width', 'wid'));
  const label = typeof sceneItem.label === 'string' && sceneItem.label
    ? sceneItem.label
    : typeof sceneItem.name === 'string'
      ? sceneItem.name
      : '场景构件';
  return {
    label,
    lengthM,
    widthM,
    lengthMm: mmOrNull(lengthM === null ? null : lengthM * 1000),
    widthMm: mmOrNull(widthM === null ? null : widthM * 1000),
    // 0 / 缺键都会落到 null，调用方据此判 unknown 而不是判 0 拟合。
    known: { length: lengthM !== null, width: widthM !== null },
  };
}

function mmOrNull(mm) {
  const n = positiveOrNull(mm);
  return n === null ? null : Math.round(n * 1000) / 1000;
}

// 装载包络：厂商公布的"能加工的最大玻璃尺寸"。同时给毫米与米两套量纲：
// 毫米用于与数据集/需求比对，米用于孪生场景里玻璃的最大可视尺寸。
export function loadingEnvelopeOf(profile) {
  if (!profile || typeof profile !== 'object') {
    throw new EnvelopeError('PROFILE_INVALID', '机型记录必须是对象');
  }
  const lengthMm = positiveOrNull(profile.maxLengthMm);
  const widthMm = positiveOrNull(profile.maxWidthMm);
  const notes = [];
  if (lengthMm === null) {
    notes.push('装载长度未公布（缺失 ≠ 0），不可参与长度方向的包含判定');
  }
  if (widthMm === null) {
    notes.push('装载宽度未公布（缺失 ≠ 0），不可参与宽度方向的包含判定');
  }
  if (lengthMm !== null && widthMm !== null && lengthMm < widthMm) {
    notes.push('装载长边小于短边（长宽口径存疑），已按原值保留，请回查原始样本');
  }
  return {
    equipmentId: profile.equipmentId === undefined ? null : profile.equipmentId,
    model: profile.model === undefined ? null : profile.model,
    lengthMm,
    widthMm,
    lengthM: mmToM(lengthMm),
    widthM: mmToM(widthMm),
    // 面积只在长宽都有值时才给：半边缺失的面积不是"半个面积"，是未知。
    areaM2: lengthMm !== null && widthMm !== null
      ? Math.round((lengthMm / 1000) * (widthMm / 1000) * 1000) / 1000
      : null,
    known: { length: lengthMm !== null, width: widthMm !== null },
    complete: lengthMm !== null && widthMm !== null,
    source: {
      length: lengthMm !== null ? 'vendor.maxLengthMm' : null,
      width: widthMm !== null ? 'vendor.maxWidthMm' : null,
    },
    notes,
  };
}

// 机器占地：厂商明确给出整机外形才填。当前数据集 schema 无该字段（装载尺寸 ≠ 设备外形），
// 因此恒为 null；**不是 0**，也不拿装载尺寸冒充外形。
export function machineFootprintOf(profile) {
  if (!profile || typeof profile !== 'object') return null;
  const lengthMm = positiveOrNull(profile.machineLengthMm);
  const widthMm = positiveOrNull(profile.machineWidthMm);
  if (lengthMm === null || widthMm === null) return null;
  return {
    equipmentId: profile.equipmentId === undefined ? null : profile.equipmentId,
    lengthMm,
    widthMm,
    lengthM: mmToM(lengthMm),
    widthM: mmToM(widthMm),
    source: 'vendor.machineLengthMm/machineWidthMm',
  };
}

// 机器占地为何是 null 的中文说明（供面板/报告直出，避免出现"0 米占地"的假数据）。
export function footprintReasonOf(profile) {
  const fp = machineFootprintOf(profile);
  if (fp) return null;
  return '厂商未给整机外形尺寸：装载尺寸（能加工的最大玻璃）不等于机器占地，故机器占地记为未知（null），不以装载尺寸替代';
}

// 包含判定核心：内件（待放进去的玻璃/包络）逐轴 ≤ 外件（台面/炉膛/包络）。
// 返回 fits 三值 + 逐轴上界 + 逐边上界。allowRotation 默认 false：
// 不擅自做长宽互换（换向是现场人工决策，代码假设换向会把"装不下"错判成"装得下"）。
export function checkContainment(inner, outer, options = {}) {
  const allowRotation = options.rotation === true;
  const innerLen = positiveOrNull(inner && inner.lengthMm);
  const innerWid = positiveOrNull(inner && inner.widthMm);
  const outerLen = positiveOrNull(outer && outer.lengthMm);
  const outerWid = positiveOrNull(outer && outer.widthMm);
  const unknown = [];
  if (innerLen === null) unknown.push(inner.lengthLabel || '内件长边');
  if (innerWid === null) unknown.push(inner.widthLabel || '内件短边');
  if (outerLen === null) unknown.push(outer.lengthLabel || '外件长边');
  if (outerWid === null) unknown.push(outer.widthLabel || '外件短边');

  if (unknown.length > 0) {
    return {
      fits: 'unknown',
      pass: false,
      excess: { lengthMm: null, widthMm: null, totalMm: null },
      perEdge: { lengthSideAMm: null, lengthSideBMm: null, widthSideAMm: null, widthSideBMm: null },
      maxExcessMm: null,
      unknown,
      rotation: false,
      reason: `字段缺失（${unknown.join('、')}），无法判定包含关系；缺失不得当作 0 拟合`,
    };
  }

  const straight = excessOf(innerLen, innerWid, outerLen, outerWid);
  if (straight.fits || !allowRotation) {
    return Object.assign(straight, { unknown: [], rotation: false });
  }
  // 显式允许换向时才试旋转 90°，并如实标注 rotation=true（判定依据可审计）。
  const rotated = excessOf(innerWid, innerLen, outerLen, outerWid);
  return Object.assign(rotated, { unknown: [], rotation: true, rotationTried: true });
}

function excessOf(innerLen, innerWid, outerLen, outerWid) {
  const lengthMm = round3(innerLen - outerLen);
  const widthMm = round3(innerWid - outerWid);
  const overLength = Math.max(0, lengthMm);
  const overWidth = Math.max(0, widthMm);
  const fits = lengthMm <= EPS_MM && widthMm <= EPS_MM;
  return {
    fits,
    pass: fits,
    excess: {
      lengthMm,
      widthMm,
      totalMm: round3(overLength + overWidth),
    },
    // 居中放置假设：超出的部分两侧均分，每侧 = 轴超出量 / 2。逐边给值便于人工复核。
    perEdge: {
      lengthSideAMm: round3(overLength / 2),
      lengthSideBMm: round3(overLength / 2),
      widthSideAMm: round3(overWidth / 2),
      widthSideBMm: round3(overWidth / 2),
    },
    maxExcessMm: round3(Math.max(overLength, overWidth)),
    reason: fits
      ? '内件在长宽两向上均不大于外件，包含关系成立'
      : `内件超出外件：长边 ${formatSigned(lengthMm)} mm、短边 ${formatSigned(widthMm)} mm（正数 = 超出）`,
  };
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function formatSigned(n) {
  const v = round3(n);
  return v > 0 ? `+${v}` : String(v);
}

// 厂商机型装载包络 vs 场景构件几何（台面/炉膛）。
// 语义：包络必须被构件"容下"，否则孪生里摆出来的玻璃会穿过设备外壳。
// 注意：炉膛的长度方向是过炉行程方向，17 m 炉长不代表能放 17 m 长的玻璃成品，
//   本函数只回答"几何上是否越界"，工艺可达性由 tempo/capacity 模块负责。
export function checkAgainstScene(profile, sceneItem) {
  const envelope = loadingEnvelopeOf(profile);
  const scene = sceneItemGeometry(sceneItem);
  const inner = {
    lengthMm: envelope.lengthMm,
    widthMm: envelope.widthMm,
    lengthLabel: '装载长度',
    widthLabel: '装载宽度',
  };
  const outer = {
    lengthMm: scene.lengthMm,
    widthMm: scene.widthMm,
    lengthLabel: `${scene.label}长边`,
    widthLabel: `${scene.label}短边`,
  };
  const verdict = checkContainment(inner, outer, { rotation: false });
  return Object.assign(verdict, {
    equipmentId: envelope.equipmentId,
    model: envelope.model,
    sceneLabel: scene.label,
    envelope,
    scene,
  });
}

// 订单玻璃 vs 厂商装载包络（IMP-10 验收：1.8×2.4 m 对兰迪 A2436 通过、对 LD-A A1830 长边超出）。
// 默认不换向：1.8（长）× 2.4（宽）对 3.0×1.8 会因宽向 2.4 > 1.8 判超；显式 rotation 才按换向再判一次。
export function checkGlassAgainstEnvelope(profile, glass, options = {}) {
  const envelope = loadingEnvelopeOf(profile);
  const lengthMm = positiveOrNull(glass && (glass.lengthMm !== undefined ? glass.lengthMm : (glass.lengthM !== undefined ? glass.lengthM * 1000 : null)));
  const widthMm = positiveOrNull(glass && (glass.widthMm !== undefined ? glass.widthMm : (glass.widthM !== undefined ? glass.widthM * 1000 : null)));
  const inner = {
    lengthMm,
    widthMm,
    lengthLabel: '订单玻璃长边',
    widthLabel: '订单玻璃短边',
  };
  const outer = {
    lengthMm: envelope.lengthMm,
    widthMm: envelope.widthMm,
    lengthLabel: '装载长度',
    widthLabel: '装载宽度',
  };
  const verdict = checkContainment(inner, outer, { rotation: options.rotation === true });
  return Object.assign(verdict, {
    equipmentId: envelope.equipmentId,
    model: envelope.model,
    glass: { lengthMm, widthMm },
    envelope,
  });
}

// 批量判定：空集合必须判红（先断言非空再判），否则"没有样本"会被当成"全部通过"。
export function checkAgainstSceneSet(profiles, sceneItem) {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    throw new EnvelopeError(
      'ENVELOPE_EMPTY_SET',
      '装载判定集合为空：空集合不得判为通过（先断言非空再判）'
    );
  }
  const results = profiles.map((profile) => checkAgainstScene(profile, sceneItem));
  const summary = { total: results.length, fit: 0, misfit: 0, unknown: 0 };
  for (const r of results) {
    if (r.fits === true) summary.fit += 1;
    else if (r.fits === false) summary.misfit += 1;
    else summary.unknown += 1;
  }
  // ok 只认"全部 true"；任何 unknown 都不得被当成通过（未知 ≠ 安全）。
  const ok = results.length > 0 && summary.unknown === 0 && summary.misfit === 0;
  return {
    ok,
    code: ok ? null : summary.unknown > 0 ? 'ENVELOPE_UNKNOWN' : 'ENVELOPE_OVERFLOW',
    sceneLabel: sceneItemGeometry(sceneItem).label,
    summary,
    results,
  };
}

// 供孪生场景使用的"玻璃最大可视尺寸（米）"，与 machineFootprintOf 严格分开：
// 前者决定玻璃摆多大，后者决定机器占多大，两者混用会让玻璃穿透设备或凭空缩小。
export function visualEnvelopeOf(profile) {
  const envelope = loadingEnvelopeOf(profile);
  return {
    equipmentId: envelope.equipmentId,
    model: envelope.model,
    maxGlassLengthM: envelope.lengthM,
    maxGlassWidthM: envelope.widthM,
    known: { length: envelope.known.length, width: envelope.known.width },
    note: '仅用于"玻璃能不能进"的可视上界，不用于设备几何建模（装载尺寸 ≠ 设备外形）',
  };
}
