// 后处理兼容矩阵:3DGS 静态壳与现有后处理链的互斥/共存规则(DT-210)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 12 章
// 背景:当前链路是 Render/TAA -> GTAO -> Bloom -> FX -> Output,玻璃走 MeshPhysicalMaterial
//   transmission,地面走 Reflector。3DGS(高斯泼溅)静态壳引入后:
//   · TAA 的 jitter 与历史缓冲对 splat 排序不成立(第一阶段关闭);
//   · GTAO 依赖深度写入,splat 无稳定深度 → 改静态 AO 烘焙;
//   · Reflector 是镜像相机再渲一次,与 splat 排序冲突(第一阶段互斥);
//   · 玻璃 transmission 的 RT 必须把静态壳一起渲进去,否则透过玻璃看不到壳。
// 本模块只产出**策略矩阵与理由**,不碰 renderer/WebGL,node 可直接测。

export const SHELL_MODES = Object.freeze(['off', 'points', 'splats']);

// 每项能力的判决
export const POSTFX_VERDICT = Object.freeze({
  ALLOW: 'allow', // 按原样保留
  DISABLE: 'disable', // 必须关闭
  VERIFY: 'verify', // 可保留但需要真机验证
  MUTEX: 'mutex', // 与静态壳互斥(同一帧只能启用一个)
  SHARED_RT: 'shared-rt', // 需要把静态壳同步渲进 RT
  SHADOW_PROXY: 'shadow-proxy', // 静态壳不投影,改用 shadow proxy
  OFF: 'off', // 调用方未请求该能力
});

// 渲染/后处理顺序(03 文档 11.5 深度顺序)
export const DEPTH_ORDER = Object.freeze([
  'opaque-semantic', // 不透明语义 Mesh / glTF / 动态设备
  'static-shell', // 3DGS 静态壳
  'dynamic-transparent', // 动态透明玻璃、粒子、标签
  'postfx',
]);

// 后处理链路顺序(与现有 renderer 一致)
export const POSTFX_CHAIN_ORDER = Object.freeze(['render', 'taa', 'gtao', 'bloom', 'fx', 'output']);

const REASONS = Object.freeze({
  taa: {
    allow: 'TAA 与语义网格/点云兼容,保留 jitter 与历史缓冲',
    disable: 'splat 无稳定深度与历史缓冲,jitter 会拖影,第一阶段关闭 TAA',
    verify: 'TAA 与 splat 排序可能互相干扰,需真机验证后决定',
  },
  gtao: {
    allow: 'GTAO 依赖深度写入,语义网格可提供稳定深度',
    disable: 'splat 不写稳定深度,GTAO 会出现黑边/漏光,改用静态 AO 烘焙',
    verify: 'GTAO 在点云上依赖近似深度,需真机验证',
  },
  bloom: {
    allow: 'Bloom 只读颜色缓冲,与几何来源无关',
    verify: 'Bloom 阈值对 splat 高亮区域敏感,需真机验证后再固化参数',
  },
  reflector: {
    allow: 'Reflector 用镜像相机再渲一次,语义网格可重复渲染',
    mutex: 'Reflector 镜像相机再渲一次与 splat 排序互斥,第一阶段只能二选一',
    verify: 'Reflector 与点云的深度排序需验证',
  },
  transmission: {
    allow: '玻璃 transmission RT 直接渲染语义网格即可',
    'shared-rt': '玻璃 transmission 的 RT 必须同步渲染静态壳,否则透过玻璃看不到壳',
    verify: 'transmission RT 与点云需验证',
  },
  shadow: {
    allow: '静态壳不参与阴影,由语义网格正常投影',
    'shadow-proxy': 'splat 不投影,阴影由 shadow proxy 低模承接',
  },
});

function _makeVerdict(feature, verdict, reasonKey) {
  return {
    feature,
    verdict,
    enabled: verdict === POSTFX_VERDICT.ALLOW
      || verdict === POSTFX_VERDICT.VERIFY
      || verdict === POSTFX_VERDICT.SHARED_RT,
    reason: REASONS[feature][reasonKey],
  };
}

function _requested(value) {
  // 显式 false 视为"未请求";undefined 视为默认启用(与现有链路一致)
  return value !== false;
}

/**
 * 解析后处理兼容策略。
 * @param {object} [input]
 * @param {'off'|'points'|'splats'} [input.shellMode] 静态壳模式,默认 off
 * @param {boolean} [input.taa] 是否要求 TAA,默认 true
 * @param {boolean} [input.gtao] 是否要求 GTAO,默认 true
 * @param {boolean} [input.reflector] 是否要求地面 Reflector,默认 true
 * @param {boolean} [input.transmission] 是否要求玻璃物理透射,默认 true
 * @returns {{shellMode:string, taa:object, gtao:object, bloom:object, reflector:object,
 *            transmission:object, shadow:object, labels:object, blocked:string[],
 *            degradeApplied:string[], depthOrder:string[], chain:string[],
 *            passes:string[], ok:boolean}}
 */
export function resolvePostFxPolicy(input = {}) {
  if (input === null || typeof input !== 'object') {
    throw new TypeError('resolvePostFxPolicy: 入参必须是对象');
  }
  const shellMode = input.shellMode === undefined ? 'off' : input.shellMode;
  if (!SHELL_MODES.includes(shellMode)) {
    const err = new TypeError(`resolvePostFxPolicy: 未知 shellMode ${shellMode}`);
    err.code = 'POSTFX_SHELL_INVALID';
    throw err;
  }
  const want = {
    taa: _requested(input.taa),
    gtao: _requested(input.gtao),
    bloom: _requested(input.bloom),
    reflector: _requested(input.reflector),
    transmission: _requested(input.transmission),
  };
  const splats = shellMode === 'splats';
  const points = shellMode === 'points';

  const policy = { shellMode };
  const blocked = [];
  const degradeApplied = [];

  // TAA
  if (!want.taa) {
    policy.taa = _makeVerdict('taa', POSTFX_VERDICT.OFF, 'allow');
    policy.taa.reason = '调用方未请求 TAA';
  } else if (splats) {
    policy.taa = _makeVerdict('taa', POSTFX_VERDICT.DISABLE, 'disable');
    blocked.push('taa');
    degradeApplied.push('taa');
  } else if (points) {
    policy.taa = _makeVerdict('taa', POSTFX_VERDICT.VERIFY, 'verify');
  } else {
    policy.taa = _makeVerdict('taa', POSTFX_VERDICT.ALLOW, 'allow');
  }

  // GTAO
  if (!want.gtao) {
    policy.gtao = _makeVerdict('gtao', POSTFX_VERDICT.OFF, 'allow');
    policy.gtao.reason = '调用方未请求 GTAO';
  } else if (splats) {
    policy.gtao = _makeVerdict('gtao', POSTFX_VERDICT.DISABLE, 'disable');
    blocked.push('gtao');
    degradeApplied.push('gtao');
  } else if (points) {
    policy.gtao = _makeVerdict('gtao', POSTFX_VERDICT.VERIFY, 'verify');
  } else {
    policy.gtao = _makeVerdict('gtao', POSTFX_VERDICT.ALLOW, 'allow');
  }

  // Bloom:可保留,但 splat 需验证
  if (!want.bloom) {
    policy.bloom = _makeVerdict('bloom', POSTFX_VERDICT.OFF, 'allow');
    policy.bloom.reason = '调用方未请求 Bloom';
  } else if (splats) {
    policy.bloom = _makeVerdict('bloom', POSTFX_VERDICT.VERIFY, 'verify');
  } else {
    policy.bloom = _makeVerdict('bloom', POSTFX_VERDICT.ALLOW, 'allow');
  }

  // Reflector
  if (!want.reflector) {
    policy.reflector = _makeVerdict('reflector', POSTFX_VERDICT.OFF, 'allow');
    policy.reflector.reason = '调用方未请求 Reflector';
  } else if (splats) {
    policy.reflector = _makeVerdict('reflector', POSTFX_VERDICT.MUTEX, 'mutex');
    blocked.push('reflector');
    degradeApplied.push('reflector');
  } else if (points) {
    policy.reflector = _makeVerdict('reflector', POSTFX_VERDICT.VERIFY, 'verify');
  } else {
    policy.reflector = _makeVerdict('reflector', POSTFX_VERDICT.ALLOW, 'allow');
  }

  // 玻璃物理透射
  if (!want.transmission) {
    policy.transmission = _makeVerdict('transmission', POSTFX_VERDICT.OFF, 'allow');
    policy.transmission.reason = '调用方未请求物理透射';
  } else if (splats) {
    policy.transmission = _makeVerdict('transmission', POSTFX_VERDICT.SHARED_RT, 'shared-rt');
    policy.transmission.requiresShellInRt = true;
  } else if (points) {
    policy.transmission = _makeVerdict('transmission', POSTFX_VERDICT.VERIFY, 'verify');
  } else {
    policy.transmission = _makeVerdict('transmission', POSTFX_VERDICT.ALLOW, 'allow');
  }

  // 阴影:静态壳永不投影
  policy.shadow = splats
    ? _makeVerdict('shadow', POSTFX_VERDICT.SHADOW_PROXY, 'shadow-proxy')
    : _makeVerdict('shadow', POSTFX_VERDICT.ALLOW, 'allow');
  policy.shadow.castFromShell = false;

  // 标签/粒子:任何模式下都必须 depthTest,否则会穿透厂房
  policy.labels = {
    depthTest: true,
    depthWrite: false,
    reason: '标签与粒子必须参与深度测试,否则会穿透静态壳与设备',
  };

  const result = {
    shellMode,
    taa: policy.taa,
    gtao: policy.gtao,
    bloom: policy.bloom,
    reflector: policy.reflector,
    transmission: policy.transmission,
    shadow: policy.shadow,
    labels: policy.labels,
    blocked,
    degradeApplied,
    depthOrder: [...DEPTH_ORDER],
    chain: [...POSTFX_CHAIN_ORDER],
    passes: [],
    // ok = 没有必须关闭/互斥的能力与静态壳硬冲突(verify 不算失败)
    ok: blocked.length === 0,
  };
  result.passes = resolvePostFxPasses(result);
  return result;
}

/**
 * 从策略取实际渲染通道顺序(便于 renderer 直接遍历)。
 * @param {object} policy resolvePostFxPolicy 的返回值
 * @returns {string[]}
 */
export function resolvePostFxPasses(policy) {
  if (policy === null || typeof policy !== 'object') {
    throw new TypeError('resolvePostFxPasses: 入参必须是策略对象');
  }
  const out = [];
  for (const name of POSTFX_CHAIN_ORDER) {
    if (name === 'render' || name === 'fx' || name === 'output') {
      out.push(name);
      continue;
    }
    const item = policy[name];
    if (item && item.enabled === true) out.push(name);
  }
  return out;
}

/**
 * 静态壳模式下需要额外注意的深度设置(03 文档 11.5)。
 * @param {'off'|'points'|'splats'} shellMode
 * @returns {{depthTest:boolean, depthWriteHighOpacity:boolean, depthWriteLowAlpha:boolean, writeFragDepth:boolean, sortedBackToFront:boolean}}
 */
export function resolveShellDepthPolicy(shellMode = 'off') {
  if (!SHELL_MODES.includes(shellMode)) {
    const err = new TypeError(`resolveShellDepthPolicy: 未知 shellMode ${shellMode}`);
    err.code = 'POSTFX_SHELL_INVALID';
    throw err;
  }
  const active = shellMode !== 'off';
  return {
    depthTest: true,
    depthWriteHighOpacity: active,
    depthWriteLowAlpha: false,
    writeFragDepth: shellMode === 'splats',
    sortedBackToFront: active,
  };
}
