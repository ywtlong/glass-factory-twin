// 下钻焦点 → 相机通道 解析器(⑨-2,2026-11-26;纯函数,零 THREE 零 DOM)
// ----------------------------------------------------------------------------
// 背景:下钻树里每个节点带 `focus` 字符串,但**两套机位系统共用同一个字段** ——
//   · `overview / line / detail / cockpit / story-final …` 是 **多视角预设** 的 id
//     (src/fx/view-presets.js,消费 VIEWPRESETS.presets);
//   · `cutting / edging / furnace / hstfurnace / igpress / autoclave …` 是 **设备聚焦**
//     的键(src/fx/device-focus.js,消费 DEVICEFOCUS.devices)。
// ⑨ 首子项只做了面包屑,`drilldownApply()` 里算出 focus 后**没有任何消费者** —— 用户点
//   面包屑,层级条变了、相机不动。原因就是"这个字符串到底该交给哪套系统"没有定义。
//
// 本模块只做一件事:给定 focus 字符串 + 两套系统的真实 id 集合,判定该走哪条通道。
//   判定规则(可证伪,由 scripts/test-focus-route.mjs 逐条断言):
//     ① 只在预设集合里 → preset;
//     ② 只在设备集合里 → device;
//     ③ 两边都在(集合重叠)→ **device(更具体)** 并置 `collision:true`,让守卫能报红
//        —— 今天的树里重叠数必须为 0,一旦有人新增同名 id,守卫立刻失败;
//     ④ 空值 / 非字符串 / 两边都没有 → none + 明确 reason(不静默吞掉)。
// 不在这里做"默认机位兜底":兜底属调用方的产品决策(见 main.js 注释),解析器只报事实。
//
// 事实源不复制:预设 id 与设备键都由调用方从 VIEWPRESETS / DEVICEFOCUS 传入,
//   本文件不含任何机位/设备名中文字面量,也不维护第二份清单。

export const FOCUS_CHANNELS = Object.freeze({ PRESET: 'preset', DEVICE: 'device', NONE: 'none' });

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const asSet = (v) => (v instanceof Set ? v : new Set(Array.isArray(v) ? v.filter(isNonEmptyString) : []));

/**
 * 单个 focus 字符串 → 通道判定
 * @param {string} focusId 下钻树节点的 focus 字段
 * @param {{presetIds?: string[]|Set<string>, deviceKeys?: string[]|Set<string>}} sets
 * @returns {{channel:'preset'|'device'|'none', id:string, collision:boolean, reason:string}}
 */
export function resolveFocusTarget(focusId, sets = {}) {
  const presets = asSet(sets.presetIds);
  const devices = asSet(sets.deviceKeys);
  if (!isNonEmptyString(focusId)) {
    return { channel: FOCUS_CHANNELS.NONE, id: '', collision: false, reason: 'empty-focus' };
  }
  const id = focusId.trim();
  const inPreset = presets.has(id);
  const inDevice = devices.has(id);
  if (inPreset && inDevice) {
    // 集合重叠:设备键更具体(带坐标/距离参数),优先设备;collision 供守卫报红
    return { channel: FOCUS_CHANNELS.DEVICE, id, collision: true, reason: 'collision-device-preferred' };
  }
  if (inDevice) return { channel: FOCUS_CHANNELS.DEVICE, id, collision: false, reason: 'device-key' };
  if (inPreset) return { channel: FOCUS_CHANNELS.PRESET, id, collision: false, reason: 'view-preset' };
  return { channel: FOCUS_CHANNELS.NONE, id, collision: false, reason: 'unknown-focus' };
}

/** 深度优先遍历下钻树,产出每个节点的行(供守卫做"全树可解析"断言) */
export function focusRouteRows(tree, sets = {}) {
  const rows = [];
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return;
    const ids = [...path, node.id];
    const r = resolveFocusTarget(node.focus, sets);
    // 注意顺序:解析结果的 `id` 是**焦点 id**,与节点 id 不同名(节点 id 如 cap/dev-cutting,
    //   焦点 id 如 cockpit/cutting)—— 故先展开解析结果,再用节点字段覆盖,避免互相污染。
    rows.push({ ...r, target: r.id, id: node.id, label: node.label || node.id, level: node.level, focus: node.focus ?? null, path: ids });
    for (const c of Array.isArray(node.children) ? node.children : []) walk(c, ids);
  };
  walk(tree, []);
  return rows;
}

/** 全树统计:未解析节点 / 集合重叠节点(守卫的两条硬判据) */
export function focusRouteSummary(tree, sets = {}) {
  const rows = focusRouteRows(tree, sets);
  const unresolved = rows.filter((r) => r.channel === FOCUS_CHANNELS.NONE);
  const collisions = rows.filter((r) => r.collision);
  const byChannel = rows.reduce((acc, r) => { acc[r.channel] = (acc[r.channel] || 0) + 1; return acc; }, {});
  return { total: rows.length, unresolved, collisions, byChannel, rows };
}
