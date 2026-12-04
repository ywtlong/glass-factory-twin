// LOD 控制器:多设备选级 + 滞回 + 驻留 + LOD0 并发预算 + 质量档(DT-207)
// 设计依据:docs/digital-twin-leapfrog/03-实景资产与混合渲染详细设计.md 第 8/13/14 章
// 关键设计:
//   · 单设备选级规则复用 asset-manifest.selectLodByScreen(15% 滞回 / 300ms 驻留 / 1.5 倍预取),
//     本模块只加**跨设备**的部分:每设备状态、LOD0 并发上限、质量档降级、释放。
//   · 纯逻辑,不 import three,不碰 DOM;时间可由调用方注入(now),便于 node 直测。
//   · 切档只产出"档位决定",真正切 visible 由渲染层执行(03 文档 8.3)。
//   · LOD0 名额是**全局稀缺资源**(性能预算:高 ≤2 / 中 ≤1 / 低 0),
//     未拿到名额的设备降到 LOD1 并标记 pending,下次 update 自动重试。
import { selectLodByScreen, DEFAULT_LOD_THRESHOLDS } from './asset-manifest.js';

// 质量档 -> 预算(03 文档 13 章性能预算表)
//   maxLod0:LOD0 同时台数上限;maxLevel:允许的最粗/最细档位上限(LOD0 是否可用)
export const QUALITY_TIERS = Object.freeze({
  high: Object.freeze({ maxLod0: 2, maxLevel: 2 }),
  medium: Object.freeze({ maxLod0: 1, maxLevel: 2 }),
  low: Object.freeze({ maxLod0: 0, maxLevel: 1 }),
});

export const DEFAULT_QUALITY_TIER = 'high';

// 控制器默认参数:与 03 文档 8.2 一致(驻留 250~500ms,此处取 300ms)
export const DEFAULT_LOD_CONTROLLER_OPTIONS = Object.freeze({
  thresholds: DEFAULT_LOD_THRESHOLDS,
  maxLod0: QUALITY_TIERS[DEFAULT_QUALITY_TIER].maxLod0,
  maxLevel: QUALITY_TIERS[DEFAULT_QUALITY_TIER].maxLevel,
  dwellMs: 300,
});

// 决定原因码(测试与面板按码断言,不依赖文案)
export const LOD_REASON = Object.freeze({
  INITIAL: 'initial', // 首次选级,无历史
  STABLE: 'stable', // 档位未变
  SWITCH: 'switch', // 正常切档
  DWELL: 'dwell', // 驻留未满,拒绝切档
  HYSTERESIS: 'hysteresis', // 未越过滞回边界,拒绝切档
  BUDGET: 'budget', // LOD0 名额已满,降级到 LOD1
  TIER: 'tier', // 质量档限制(低档禁 LOD0 / 限制最细档)
  RELEASED: 'released', // 已释放设备
});

const MIN_LEVEL = 0;

function _isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function _assertOptions({ maxLod0, maxLevel, dwellMs, thresholds }) {
  if (!Number.isInteger(maxLod0) || maxLod0 < 0 || maxLod0 > 8) {
    throw new TypeError('createLodController: maxLod0 必须是 0~8 的整数');
  }
  if (!Number.isInteger(maxLevel) || maxLevel < 1 || maxLevel > 2) {
    throw new TypeError('createLodController: maxLevel 必须是 1 或 2');
  }
  if (!_isFiniteNumber(dwellMs) || dwellMs < 0) {
    throw new TypeError('createLodController: dwellMs 必须是 >=0 的有限数');
  }
  if (thresholds !== undefined && thresholds !== null && typeof thresholds !== 'object') {
    throw new TypeError('createLodController: thresholds 必须是对象');
  }
}

/**
 * 创建 LOD 控制器。
 * @param {object} [options]
 * @param {object} [options.thresholds] 选级阈值覆盖(见 DEFAULT_LOD_THRESHOLDS)
 * @param {number} [options.maxLod0] 同时处于 LOD0 的设备数上限
 * @param {number} [options.maxLevel] 允许的最细档位上限(低于 0 的档位一律不允许)
 * @param {number} [options.dwellMs] 最少驻留毫秒
 * @param {string} [options.tier] 初始质量档(high/medium/low),会覆盖 maxLod0/maxLevel
 * @param {() => number} [options.now] 时钟注入(默认 Date.now)
 */
export function createLodController(options = {}) {
  if (options !== null && typeof options !== 'object') {
    throw new TypeError('createLodController: options 必须是对象');
  }
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const tierName = options.tier === undefined ? DEFAULT_QUALITY_TIER : options.tier;
  if (!Object.prototype.hasOwnProperty.call(QUALITY_TIERS, tierName)) {
    throw new TypeError(`createLodController: 未知质量档 ${tierName}`);
  }
  const tier = QUALITY_TIERS[tierName];

  // 显式传入的 maxLod0/maxLevel 优先于质量档(便于测试单点行为)
  const maxLod0 = options.maxLod0 === undefined ? tier.maxLod0 : options.maxLod0;
  const maxLevel = options.maxLevel === undefined ? tier.maxLevel : options.maxLevel;
  const dwellMs = options.dwellMs === undefined ? DEFAULT_LOD_CONTROLLER_OPTIONS.dwellMs : options.dwellMs;
  const baseThresholds = { ...DEFAULT_LOD_THRESHOLDS, ...(options.thresholds || {}) };
  if (!_isFiniteNumber(baseThresholds.minDwellMs) || baseThresholds.minDwellMs < 0) {
    throw new TypeError('createLodController: thresholds.minDwellMs 必须是 >=0 的有限数');
  }
  _assertOptions({ maxLod0, maxLevel, dwellMs, thresholds: options.thresholds });

  let limits = { tier: tierName, maxLod0, maxLevel };
  // states: key -> { level, sinceMs, screenHeight, distanceM, pending, lastReason }
  const states = new Map();
  // LOD0 名额持有者:Set 保证不重复计数
  const lod0Holders = new Set();
  const counters = { updates: 0, switches: 0, budgetDenied: 0, tierDemotions: 0 };

  // 阈值与驻留合并:驻留时间以控制器参数为准(controller.dwellMs 覆盖 thresholds.minDwellMs)
  function effectiveThresholds() {
    return { ...baseThresholds, minDwellMs: dwellMs };
  }

  function releaseSlot(key) {
    lod0Holders.delete(key);
  }

  // 名额不足时按"屏幕占比最小者先让位"降级,保证最显眼的设备优先拿到 LOD0
  function demoteWeakest(excess) {
    const demoted = [];
    for (let i = 0; i < excess; i++) {
      let weakestKey = null;
      let weakestScore = Infinity;
      for (const key of lod0Holders) {
        const st = states.get(key);
        const score = st ? st.screenHeight : Infinity;
        if (score < weakestScore) {
          weakestScore = score;
          weakestKey = key;
        }
      }
      if (weakestKey === null) break;
      lod0Holders.delete(weakestKey);
      const st = states.get(weakestKey);
      if (st) {
        st.level = Math.min(1, limits.maxLevel);
        st.sinceMs = now();
        st.lastReason = LOD_REASON.TIER;
        st.pending = true;
      }
      counters.tierDemotions++;
      demoted.push(weakestKey);
    }
    return demoted;
  }

  /**
   * 更新单台设备的 LOD 决定。
   * @param {{key:string, screenHeight:number, distanceM?:number, now?:number}} input
   * @returns {{key:string, level:number, previousLevel:(number|null), changed:boolean,
   *            initial:boolean, reason:string, prefetchLevels:number[], granted:boolean,
   *            pending:boolean, dwellMs:number, budget:{used:number,max:number}}}
   */
  function update(input = {}) {
    if (input === null || typeof input !== 'object') {
      throw new TypeError('lodController.update: 入参必须是对象');
    }
    const key = input.key;
    if (!_isNonEmptyString(key)) {
      throw new TypeError('lodController.update: key 必须是非空字符串');
    }
    if (!_isFiniteNumber(input.screenHeight) || input.screenHeight < 0) {
      throw new TypeError('lodController.update: screenHeight 必须是 >=0 的有限数');
    }
    const at = _isFiniteNumber(input.now) ? input.now : now();
    const screenHeight = input.screenHeight;
    const distanceM = _isFiniteNumber(input.distanceM) ? Math.max(0, input.distanceM) : Infinity;

    counters.updates++;
    let st = states.get(key);
    const previousLevel = st ? st.level : null;
    const dwell = st ? Math.max(0, at - st.sinceMs) : 0;

    const decision = selectLodByScreen({
      screenHeight,
      distanceM,
      currentLevel: previousLevel,
      dwellMs: dwell,
      thresholds: effectiveThresholds(),
    });

    let level = decision.level;
    let reason = decision.reason;
    let pending = false;

    // ① 质量档:超过 maxLevel 的档位一律不允许(低档只剩 LOD1/LOD2)
    if (level < MIN_LEVEL || level > limits.maxLevel) {
      level = Math.min(limits.maxLevel, Math.max(MIN_LEVEL, level));
      reason = LOD_REASON.TIER;
    }

    // ② LOD0 名额:LOD0 是全局稀缺资源,超预算就降到 LOD1 并挂起请求
    if (level === 0) {
      if (lod0Holders.has(key)) {
        // 已持有名额,保持
      } else if (limits.maxLod0 <= 0) {
        // 质量档本身禁用 LOD0(低档),不算"名额竞争",也不挂起重试
        level = Math.min(1, limits.maxLevel);
        reason = LOD_REASON.TIER;
      } else if (lod0Holders.size < limits.maxLod0) {
        lod0Holders.add(key);
      } else {
        level = Math.min(1, limits.maxLevel);
        reason = LOD_REASON.BUDGET;
        pending = true;
        counters.budgetDenied++;
      }
    } else {
      releaseSlot(key);
    }

    // changed 口径与 selectLodByScreen 一致:首次选级不算"切档",用 initial 标记
    const changed = previousLevel !== null && level !== previousLevel;
    if (changed) counters.switches++;

    if (!st) {
      st = { level, sinceMs: at, screenHeight, distanceM, pending, lastReason: reason };
      states.set(key, st);
    } else {
      st.level = level;
      st.screenHeight = screenHeight;
      st.distanceM = distanceM;
      st.pending = pending;
      st.lastReason = reason;
      // 只有真正切档才重置驻留计时,避免"每帧刷新"导致永远切不动
      if (changed) st.sinceMs = at;
    }

    // 预取提示:超出当前质量档的档位不预取;LOD0 被禁时不预取 LOD0
    const prefetchLevels = decision.prefetchLevels.filter(
      (lv) => lv <= limits.maxLevel && !(lv === 0 && limits.maxLod0 <= 0),
    );

    return {
      key,
      level,
      previousLevel,
      changed,
      initial: previousLevel === null,
      reason,
      prefetchLevels,
      granted: level === 0,
      pending,
      dwellMs: Math.max(0, at - st.sinceMs),
      budget: { used: lod0Holders.size, max: limits.maxLod0 },
    };
  }

  /**
   * 批量更新:按输入顺序返回决定数组(不排序,调用方自行按需处理)。
   * @param {Array} list 每项同 update 入参
   * @returns {Array} 决定数组
   */
  function updateMany(list, at) {
    if (!Array.isArray(list)) throw new TypeError('lodController.updateMany: 入参必须是数组');
    return list.map((item) => update(at === undefined ? item : { ...item, now: at }));
  }

  function getLevel(key) {
    const st = states.get(key);
    return st ? st.level : null;
  }

  function getState(key) {
    const st = states.get(key);
    if (!st) return null;
    return { key, level: st.level, sinceMs: st.sinceMs, screenHeight: st.screenHeight, distanceM: st.distanceM, pending: st.pending, reason: st.lastReason };
  }

  function getStates() {
    return [...states.keys()].map((k) => getState(k));
  }

  /**
   * 释放设备(移除/隐藏/资产卸载)。会立刻归还 LOD0 名额。
   * @returns {boolean} 该 key 之前是否存在
   */
  function release(key) {
    const existed = states.delete(key);
    releaseSlot(key);
    return existed;
  }

  /**
   * 切换质量档。降档会立刻把超出新预算的 LOD0 持有者降级(最弱者先降)。
   * @param {'high'|'medium'|'low'} name
   * @returns {{tier:string, maxLod0:number, maxLevel:number, demoted:string[]}}
   */
  function setQualityTier(name) {
    if (!Object.prototype.hasOwnProperty.call(QUALITY_TIERS, name)) {
      throw new TypeError(`lodController.setQualityTier: 未知质量档 ${name}`);
    }
    limits = { tier: name, ...QUALITY_TIERS[name] };
    const excess = Math.max(0, lod0Holders.size - limits.maxLod0);
    const demoted = excess > 0 ? demoteWeakest(excess) : [];
    return { tier: limits.tier, maxLod0: limits.maxLod0, maxLevel: limits.maxLevel, demoted };
  }

  function getLimits() {
    return { ...limits };
  }

  function getLod0Keys() {
    return [...lod0Holders];
  }

  function stats() {
    const byLevel = { 0: 0, 1: 0, 2: 0 };
    for (const st of states.values()) {
      if (byLevel[st.level] !== undefined) byLevel[st.level] += 1;
    }
    return {
      tracked: states.size,
      lod0: lod0Holders.size,
      byLevel,
      limits: { ...limits },
      updates: counters.updates,
      switches: counters.switches,
      budgetDenied: counters.budgetDenied,
      tierDemotions: counters.tierDemotions,
    };
  }

  function reset() {
    states.clear();
    lod0Holders.clear();
    counters.updates = 0;
    counters.switches = 0;
    counters.budgetDenied = 0;
    counters.tierDemotions = 0;
  }

  return {
    update,
    updateMany,
    getLevel,
    getState,
    getStates,
    release,
    setQualityTier,
    getLimits,
    getLod0Keys,
    stats,
    reset,
  };
}
