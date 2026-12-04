// V2-06 智能下钻路径引擎(纯函数,零 THREE 零 DOM,node 可测)。
//
// 设计(不重复造轮子):
//  · 下钻层级 = KPI(产能) → 产线 → 设备 → 工艺 四层,数据为 DRILLDOWN_TREE(纯树);
//  · 引擎只做「给定面包屑 id 链 → 解析出路径 / 相机焦点 / 面板组合 / 面包屑渲染数组」
//    的纯推算,不含任何 THREE 相机数学、不含 DOM 装配 —— 相机飞行与面板过滤交由
//    main.js 用 __CAMERA_STORIES__ + panelManager.setContext() + #breadcrumb 消费;
//  · 相机焦点:优先复用 camera-stories 的机位 id(overview/line/detail/cockpit/story-final),
//    不足时用 focus(id) 形式表示「聚焦某 3D 锚点」(DEVICEFOCUS 消费,由 main 映射成坐标);
//  · 全部函数对非法 id / 越界路径防御:非法返回 null,越界返回「尽力而为」的合法前缀,
//    绝不抛错。
//
// 面板 id 约定(与 panel-manager 已注册面板一致):
//    kpipanel / linepanel / temppanel / orderpanel / energypanel / tracepanel / alarmpanel / simpanel

// ⑨ 首子项(2026-11-16 02:52 轮):L3 工艺变量层由独立事实源提供,
// 本模块只在 focusOf() 的 process 层真实消费,树结构与既有纯函数不变。
import { l3VariablesFor } from '../config/drilldown-process.js';

// ---------- 层级定义 ----------
// 层级:root(产能) 无父;line(产线) 父=root;device(设备) 父=line;process(工艺) 父=device。
export const LEVELS = [
  { id: 'root', name: '产能', panels: ['kpipanel'] },
  { id: 'line', name: '产线', panels: ['linepanel'] },
  { id: 'device', name: '设备', panels: ['devicepanel'] },
  { id: 'process', name: '工艺', panels: ['temppanel', 'devicepanel'] },
];

// ---------- 下钻树(纯数据) ----------
// 树节点通用字段:
//   id / label(面包屑显示名)/ level(LEVELS.id)/ focus(3D 焦点,string)/ panels(需展示面板 id 数组,hook 补全)
//   children(子树数组)
// 产线 id 与 config/factory-layout.js 的 LINES 一致;设备 id 与 DEVICEFOCUS.devices 键一致。
export const DRILLDOWN_TREE = {
  id: 'cap',
  label: '全厂产能',
  level: 'root',
  focus: 'cockpit', // 顶层俯瞰数据驾驶舱
  panels: ['kpipanel', 'linepanel', 'energypanel', 'orderpanel'],
  children: [
    {
      id: 'line-cutting',
      label: '切割线',
      level: 'line',
      focus: 'line',
      panels: ['linepanel', 'kpipanel'],
      children: [
        {
          id: 'dev-cutting',
          label: 'CNC 切割机',
          level: 'device',
          focus: 'cutting', // 复用 DEVICEFOCUS.devices.cutting
          panels: ['devicepanel'],
          children: [
            { id: 'proc-cutting', label: '切割工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
        {
          id: 'dev-lasermark',
          label: '激光打码',
          level: 'device',
          focus: 'lasermark',
          panels: ['devicepanel'],
          children: [
            { id: 'proc-lasermark', label: '打码工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
      ],
    },
    {
      id: 'line-edging',
      label: '磨边线',
      level: 'line',
      focus: 'line',
      panels: ['linepanel', 'kpipanel'],
      children: [
        {
          id: 'dev-edging',
          label: '四边磨边机',
          level: 'device',
          focus: 'edging',
          panels: ['devicepanel'],
          children: [
            { id: 'proc-edging', label: '磨边工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
      ],
    },
    {
      id: 'line-tempering',
      label: '钢化线',
      level: 'line',
      focus: 'detail', // 主角产线:叙事机位 detail(钢化炉特写)
      panels: ['linepanel', 'kpipanel', 'temppanel'],
      children: [
        {
          id: 'dev-furnace',
          label: '钢化加热炉',
          level: 'device',
          focus: 'furnace',
          panels: ['devicepanel', 'temppanel'],
          children: [
            { id: 'proc-tempering', label: '钢化工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
        {
          id: 'dev-quench',
          label: '风栅急冷',
          level: 'device',
          focus: 'quench',
          panels: ['devicepanel'],
          children: [
            { id: 'proc-quench', label: '急冷工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
        {
          id: 'dev-hstfurnace',
          label: '均质炉 HST',
          level: 'device',
          focus: 'hstfurnace',
          panels: ['devicepanel', 'temppanel'],
          children: [
            { id: 'proc-hst', label: '热浸工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
      ],
    },
    {
      id: 'line-insulating',
      label: '中空线',
      level: 'line',
      focus: 'line',
      panels: ['linepanel', 'kpipanel', 'orderpanel'],
      children: [
        {
          id: 'dev-igpress',
          label: '合片压合机',
          level: 'device',
          focus: 'igpress',
          panels: ['devicepanel'],
          children: [
            { id: 'proc-ig', label: '中空合成工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
      ],
    },
    {
      id: 'line-laminated',
      label: '夹胶线',
      level: 'line',
      focus: 'line',
      panels: ['linepanel', 'kpipanel'],
      children: [
        {
          id: 'dev-autoclave',
          label: '高压釜',
          level: 'device',
          focus: 'autoclave',
          panels: ['devicepanel', 'temppanel'],
          children: [
            { id: 'proc-lam', label: '夹胶工艺', level: 'process', focus: 'detail', panels: ['temppanel', 'devicepanel'], children: [] },
          ],
        },
      ],
    },
  ],
};

// ---------- 工具(纯数据遍历) ----------
// 按 id 深度优先查找子树;仅匹配 tree 或 children 的 id。
export function findByNode(root, id, visited) {
  if (!root || !id) return null;
  const seen = visited || new Set();
  if (id === root.id) return root;
  if (!Array.isArray(root.children) || seen.has(root.id)) return null;
  seen.add(root.id);
  for (const child of root.children) {
    const hit = findByNode(child, id, seen);
    if (hit) return hit;
  }
  return null;
}

// 从根到目标节点(node)的路径数组(含根,不含目标外部节点)。目标不存在返回 null。
export function nodePath(root, node, visited) {
  if (!root || !node) return null;
  const seen = visited || new Set();
  if (node.id === root.id) return [root];
  if (!Array.isArray(root.children) || seen.has(root.id)) return null;
  seen.add(root.id);
  for (const child of root.children) {
    const sub = nodePath(child, node, seen);
    if (sub) return [root, ...sub];
  }
  return null;
}

// 归一化 breadcrumbIds:仅保留存在于树中的根到叶合法链前缀。
// 规则:从根开始逐层向下,遇到第一个「非当前节点的直接子节点」即截断(尽力而为,不抛错)。
export function normalizePath(breadcrumbIds) {
  if (!Array.isArray(breadcrumbIds) || breadcrumbIds.length === 0) return [];
  // 去掉根 id 自身(根即起点);若首元素非根也不强制,从树根重新挂载
  let cur = DRILLDOWN_TREE;
  const out = [];
  let active = cur;
  for (const rawId of breadcrumbIds) {
    const id = String(rawId);
    if (id === active.id) continue; // 跳过重复的当前节点(含根)
    const child = (active.children || []).find((c) => c.id === id);
    if (child) {
      out.push(child);
      active = child;
    } else {
      break; // 非法/断链 → 尽力截断
    }
  }
  return out;
}

// ---------- 对外纯函数 ----------

// 1) 从根到当前层(由 breadcrumbIds 描述)的路径数组。
//    返回 [根节点, ...各级子节点];完全非法(空/根未占位)返回 [根节点]。
export function drilldownPath(breadcrumbIds) {
  const chain = normalizePath(breadcrumbIds);
  return [DRILLDOWN_TREE, ...chain];
}

// 2) 当前层级的 3D 相机焦点 + 需要展示的面板 + 上下文过滤。
//    返回 { cameraId|focus, panels:[...], context:{type,id,keep} } | null(非法路径)。
//    context.keep = 本次要展示的面板 id 子集(panelManager.setContext 的 keep 字段)。
//    严格校验路径:任一级存在非法 id / 断链 → null(用户要求"非法 id 返回 null")。
export function focusOf(breadcrumbIds) {
  if (!Array.isArray(breadcrumbIds)) return null;
  const chain = normalizePath(breadcrumbIds);
  // 输入中"非根"节点数(根 id 应被跳过);归一化后合法子节点数必须等于它,否则断链非法
  const inputNodes = breadcrumbIds.filter((id) => String(id) !== DRILLDOWN_TREE.id);
  if (chain.length !== inputNodes.length) return null;
  const leaf = chain.length > 0 ? chain[chain.length - 1] : DRILLDOWN_TREE;
  const panels = (leaf.panels && leaf.panels.slice()) || [];
  // context:type 取层级,id 取当前节点 id;keep = 当前层要展示面板
  const context = {
    type: leaf.level,
    id: leaf.id,
    keep: panels.slice(),
  };
  const focus = leaf.focus || 'overview';
  const base = { cameraId: focus, focus, panels, context };
  // L3 单元层:下钻到工艺节点时附加该节点应呈现的工艺变量行(独立事实源派生)。
  // 关闭态 / 非 process 层返回空数组 → 不附加任何字段,与改造前逐位一致
  // (换据不削弱,见 scripts/test-drilldown-process.mjs ⑥ 段 oracle 比对)。
  const variables = l3VariablesFor(leaf.level, leaf.id);
  return variables.length > 0 ? { ...base, variables, variableCount: variables.length } : base;
}

// 3) 推向深层:在 breadcrumbIds 当前层下追加 nextId。非法 nextId 原样返回(不抛错)。
//    返回新的 breadcrumbIds 数组(不可变)。
export function drillDown(breadcrumbIds, nextId) {
  const cur = normalizePath(breadcrumbIds);
  const last = cur.length > 0 ? cur[cur.length - 1] : DRILLDOWN_TREE;
  const target = (last.children || []).find((c) => c.id === String(nextId));
  if (!target) return cur.map((n) => n.id); // 非法 → 返回当前链(尽力而为)
  return [...cur, target].map((n) => n.id);
}

// 4) 回退上一层:移除最后一个节点。已在根层(只剩 1 个)返回 [](等效根)。
//    空输入返回 []。越界不抛错。
export function drillUp(breadcrumbIds) {
  const cur = normalizePath(breadcrumbIds);
  if (cur.length <= 1) return []; // 回退到根(空链代表根层)
  return cur.slice(0, -1).map((n) => n.id);
}

// 5) 供 #breadcrumb 渲染的数组 {label, id, level}[]。非法 → 只含根节点。
export function breadcrumbOf(breadcrumbIds) {
  const path = drilldownPath(breadcrumbIds);
  return path.map((n) => ({
    id: n.id,
    label: n.label,
    level: n.level || n.id,
  }));
}

// 6) 当前叶子节点的全部子节点(供下一层可下钻候选渲染)。无 children 返回 []。
export function childrenOf(breadcrumbIds) {
  const cur = drilldownPath(breadcrumbIds);
  const leaf = cur[cur.length - 1];
  if (!leaf || !Array.isArray(leaf.children)) return [];
  return leaf.children.map((c) => ({ id: c.id, label: c.label, level: c.level, focus: c.focus || null }));
}

// 7) 是否可继续下钻(叶子还有子节点)。
export function canDrillDown(breadcrumbIds) {
  const cur = drilldownPath(breadcrumbIds);
  const leaf = cur[cur.length - 1];
  return !!(leaf && Array.isArray(leaf.children) && leaf.children.length > 0);
}
