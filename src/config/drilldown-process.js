// L2→L3 下钻「工艺变量层」单一事实源
// (U-14 / 驾驶舱交互范式重构 P2 ⑨ 首子项,2026-11-16 02:52 轮)
//
// 定位:把 ISA-101 四层架构里 L3「单元层 = 工艺变量 / 控制回路」的**展示清单**
//       只在本文件定义一次。改造前 src/sim/drilldown.js 已有 V2-06 四层路径引擎
//       (KPI 产能 → 产线 → 设备 → 工艺),但 8 个 process 叶子节点只有 label /
//       focus / panels,是**空壳**:focusOf() 返回的 context 里没有任何工艺变量,
//       §3.1「L3 单元:点击设备 → 3D 锚定详情面板(参数 + 处置建议)」的「参数」一层
//       没有事实源,链路虽可达却没有 L3 内容。src/main.js:285 亦明写「完整交互
//       (点 KPI 卡片 → 切镜头 + 面板过滤 + 面包屑)在 __DRILLDOWN__ 钩子暴露,
//       后续面板绑定消费」。本轮只补**变量层事实源 + 路径引擎真实消费**,
//       UI 绑定(面包屑 / 点击 / 面板过滤)牵动 main.js / panel-manager / CSS,
//       按「跨模块口径变更不硬推 → 拆轮」登记为 ⑨ 后续子项,不冒充完成。
//
// 出处(权威依据,摘句):
//   · docs/cockpit-interaction-redesign.md §1 C2「四层架构:L1 总览 / L2 区域 /
//     L3 单元(工艺变量/控制回路)/ L4 细节」、§3.1「L3 单元 = 点击设备 → 3D 锚定
//     详情面板(参数 + 处置建议),按需(上下文触发)」、§4 P2 ⑨「L2→L3 下钻路径
//     (产线 → 设备 → 工艺变量)」判据「探针:下钻链路可达」。
//   · 变量键 / 中文名 / 单位**全部镜像** src/data/device-monitor.js 的
//     DEVICE_DEFS[deviceId].params —— 该表是设备监控面板的既有唯一数据源,
//     本层不新增任何厂商未公开数值、不复制运行值、不定义工艺设定值,
//     只登记「下钻到该工艺节点时 L3 应呈现哪几行变量」。
//   · 数量上下限取项目内既有量级:minVariables=2 为 DEVICE_DEFS 中参数行最少的
//     设备(cutting / quench 各 2 行),maxVariables=6 为最多的炉体(furnace 6 行)。
//     不引入外部标准数值。
//
// 口径边界(防止「不同语义层硬对照」,本项目已多次踩坑):
//   · 本层是「下钻信息架构」语义层,与 alarm-palette.js / status-palette.js /
//     label-governance.js / alarm-advice.js 等语义层互不 import、不别名化;
//     层级表 DRILLDOWN_PROCESS_SPEC.levels 与 src/sim/drilldown.js 的 LEVELS
//     同形但**独立声明**(守卫 ⑤ 段以「改一方而另一方不变」的变异验证)。
//   · 零 import / 零 THREE / 零 DOM / 零副作用,node 可直接 import 断言。
//   · **不改 DRILLDOWN_TREE / LEVELS / 既有下钻纯函数 / src/main.js 逐字节**;
//     focusOf() 仅在 process 层且变量非空时附加 variables / variableCount 两字段,
//     关闭态返回对象与改前逐位一致(换据不削弱,守卫 ⑥ 段 oracle 比对)。
//   · ⑨ UI 绑定、⑩ 角色视图、ISA-101 四层重排、P2-2 fx 纹理层归一、
//     两项观察候选、KPI 偏差 ellipsis 仍属后续子项;
//     「自定义折叠阈值 title 口径」已于 2026-11-16 06:12 轮销账,不再列为待办
//     (2026-11-16 09:50 轮遗留复核回填:只订正描述,不夹带任何行为变更)。
//
// 设计:M5 可证伪判据见 scripts/test-drilldown-process.mjs 与
//       docs/authenticity-params.md §30。

// ---------- 信息架构规格(唯一定义处,冻结) ----------
// levels        = 四层级次序(与 LEVELS 同形,独立声明不别名化);
// l3Level       = L3 单元层对应的层级 id;
// minVariables  = 每个工艺节点最少变量行数(DEVICE_DEFS 最少 2 行);
// maxVariables  = 每个工艺节点最多变量行数(DEVICE_DEFS 最多 6 行);
// enabled       = 关闭态换据开关(保 V2-06 历史结论,见守卫 ⑥ 段);
// summaryPrefix = L3 摘要中文前缀(供后续 UI 绑定消费)。
export const DRILLDOWN_PROCESS_SPEC = Object.freeze({
  levels: Object.freeze(['root', 'line', 'device', 'process']),
  l3Level: 'process',
  minVariables: 2,
  maxVariables: 6,
  enabled: true,
  summaryPrefix: '工艺变量',
});

// ---------- 工艺变量台账(纯数据,三层冻结) ----------
// 键 = DRILLDOWN_TREE 的 process 叶子 id;deviceId = DEVICE_DEFS 的设备键;
// variables[].key/name/unit 与 DEVICE_DEFS[deviceId].params 逐位一致(守卫 ② 段)。
export const PROCESS_VARIABLES = Object.freeze({
  'proc-cutting': Object.freeze({
    deviceId: 'cutting', label: '切割工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'cutSpeed', name: '刀头速度', unit: 'm/min' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-lasermark': Object.freeze({
    deviceId: 'lasermark', label: '打码工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'markRate', name: '打标节拍', unit: '片/min' }),
      Object.freeze({ key: 'beamOn', name: '激光工况', unit: '' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-edging': Object.freeze({
    deviceId: 'edging', label: '磨边工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'wheelRpm', name: '磨轮转速', unit: 'rpm' }),
      Object.freeze({ key: 'mistPct', name: '冷却水雾', unit: '%' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-tempering': Object.freeze({
    deviceId: 'furnace', label: '钢化工艺',
    variables: Object.freeze([
      Object.freeze({ key: 't1', name: '预热区温度', unit: '℃' }),
      Object.freeze({ key: 't2', name: '高温区温度', unit: '℃' }),
      Object.freeze({ key: 't3', name: '均热区温度', unit: '℃' }),
      Object.freeze({ key: 't4', name: '保温区温度', unit: '℃' }),
      Object.freeze({ key: 'loadPct', name: '炉内负荷', unit: '%' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-quench': Object.freeze({
    deviceId: 'quench', label: '急冷工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'fanRpm', name: '风机转速', unit: 'rpm' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-hst': Object.freeze({
    deviceId: 'hstfurnace', label: '热浸工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'hstTemp', name: '均质温度', unit: '℃' }),
      Object.freeze({ key: 'heatPct', name: '热浸进度', unit: '%' }),
      Object.freeze({ key: 'doorOpen', name: '炉门开度', unit: '%' }),
    ]),
  }),
  'proc-ig': Object.freeze({
    deviceId: 'igpress', label: '中空合成工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'pressMpa', name: '压板压力', unit: 'MPa' }),
      Object.freeze({ key: 'gasState', name: '氩气充气', unit: '' }),
      Object.freeze({ key: 'argonPct', name: '充氩浓度', unit: '%' }),
      Object.freeze({ key: 'workCount', name: '在制玻璃', unit: '片' }),
    ]),
  }),
  'proc-lam': Object.freeze({
    deviceId: 'autoclave', label: '夹胶工艺',
    variables: Object.freeze([
      Object.freeze({ key: 'pressure', name: '釜内压力', unit: 'MPa' }),
      Object.freeze({ key: 'temp', name: '釜内温度', unit: '℃' }),
      Object.freeze({ key: 'doorOpen', name: '快开门开度', unit: '%' }),
      Object.freeze({ key: 'autoclaveStage', name: '工艺阶段', unit: '' }),
    ]),
  }),
});

// ---------- 纯函数 ----------

// 1) 规格快照(非法 override 一律回退冻结规格,零 NaN / 零 undefined 泄漏)。
export function drilldownProcessSpec(override) {
  const s = DRILLDOWN_PROCESS_SPEC;
  if (!override || typeof override !== 'object') return s;
  const enabled = typeof override.enabled === 'boolean' ? override.enabled : s.enabled;
  return Object.freeze({ ...s, enabled });
}

// 2) 工艺节点 id 归一:仅台账内 8 键合法,其余一律 null(防御伪造键污染台账)。
export function normalizeProcessKey(processId) {
  const id = typeof processId === 'string' ? processId : '';
  return Object.prototype.hasOwnProperty.call(PROCESS_VARIABLES, id) ? id : null;
}

// 3) 该工艺节点的变量行(返回新数组 + 新对象,不泄漏冻结台账引用)。
export function processVariablesOf(processId) {
  const id = normalizeProcessKey(processId);
  if (!id) return [];
  return PROCESS_VARIABLES[id].variables.map((v) => ({ key: v.key, name: v.name, unit: v.unit }));
}

// 4) 该工艺节点的变量键列表(供链路可达性与覆盖率判据)。
export function processVariableKeysOf(processId) {
  return processVariablesOf(processId).map((v) => v.key);
}

// 5) 单行展示属性(零 DOM 纯函数,供后续 UI 绑定真实消费):
//    data-key / data-unit / 中文 title 三元组,单位为空时写「无量纲」。
export function processVariableRowAttrs(v) {
  if (!v || typeof v.key !== 'string' || v.key.length === 0) return null;
  const name = typeof v.name === 'string' ? v.name : '';
  const unit = typeof v.unit === 'string' ? v.unit : '';
  return Object.freeze({
    key: v.key,
    name,
    unit,
    'data-key': v.key,
    'data-unit': unit,
    title: `${name}（${unit || '无量纲'}）· 出处:设备监控参数行`,
  });
}

// 6) L3 变量门:仅 process 层、规格启用、台账命中时返回变量行;
//    其余(root / line / device / 关闭态 / 未知 id)一律返回空数组。
//    focusOf() 以「返回空则不附加字段」保证关闭态与改前逐位一致。
export function l3VariablesFor(level, processId) {
  const spec = DRILLDOWN_PROCESS_SPEC;
  if (!spec.enabled || level !== spec.l3Level) return [];
  return processVariablesOf(processId);
}

// 7) 台账统计(产品侧真实消费点,防悬空登记值):节点数 / 变量总数 / 每节点数 /
//    最小最大行数 / 设备键集合 / 规格派生校验。
export function drilldownProcessStats() {
  const ids = Object.keys(PROCESS_VARIABLES);
  const counts = {};
  let total = 0;
  for (const id of ids) {
    const n = PROCESS_VARIABLES[id].variables.length;
    counts[id] = n;
    total += n;
  }
  const nums = ids.map((id) => counts[id]);
  return Object.freeze({
    nodeCount: ids.length,
    variableTotal: total,
    counts: Object.freeze(counts),
    minRows: Math.min(...nums),
    maxRows: Math.max(...nums),
    deviceIds: Object.freeze(ids.map((id) => PROCESS_VARIABLES[id].deviceId)),
    specConsistent: DRILLDOWN_PROCESS_SPEC.minVariables === Math.min(...nums) &&
      DRILLDOWN_PROCESS_SPEC.maxVariables === Math.max(...nums),
  });
}

// 8) 链路覆盖率:给定一组 process 节点 id,返回命中数 / 总数 / 比率(两位小数);
//    未知 id 不计入命中,空集合返回比率 0 而非 NaN。
export function processVariableCoverage(ids) {
  const list = Array.isArray(ids) ? ids : [];
  const covered = list.filter((id) => processVariablesOf(id).length > 0).length;
  return Object.freeze({
    covered,
    total: list.length,
    ratio: list.length === 0 ? 0 : +(covered / list.length).toFixed(2),
  });
}
