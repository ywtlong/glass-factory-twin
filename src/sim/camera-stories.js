// 镜头叙事预设(U-11-08):5 个叙事机位 = 一条「玻璃的一生」镜头线,
// 解决 O-14(无镜头叙事 / 预设视角 —— 演示缺"讲故事"的运镜序列)。
//
// 设计(不重复造轮子):
//  ① 机位数据并入 VIEWPRESETS.presets(factory-layout.js),复用 T-068 运镜引擎
//     (poseAt/easeInOutCubic 缓动、与导览/聚焦互斥、当前机位高亮)—— 本模块不
//     重新实现相机数学,只做「叙事目录 + 键位映射 + 校验」纯数据层;
//  ② 数字键 1~5 切换:1-4 已由 KEYHINTS 映射(overview/line/detail/cockpit),
//     本模块补齐第 5 键(5 → story-final 成品收官机位),键位表集中可查;
//  ③ 零 THREE 零 DOM,node 可测(叙事完整性:恰 5 机位、键位唯一、id 唯一、
//     键位 ↔ 既有 VIEWPRESETS id 对齐校验由 main.js/测试断言)。
export const CAMERA_STORIES = [
  { key: '1', id: 'overview',    name: '鸟瞰',     desc: '开场:全厂一览(初始机位)' },
  { key: '2', id: 'line',        name: '产线跟随', desc: '原片→切割→磨边→钢化→成品 一镜看完' },
  { key: '3', id: 'detail',      name: '设备特写', desc: '钢化炉炉口:热浪 + 出炉行进' },
  { key: '4', id: 'cockpit',     name: '驾驶舱',   desc: '数据看板:KPI/订单/能耗同框' },
  { key: '5', id: 'story-final', name: '成品收官', desc: '成品区 + 出库:订单闭环收官' },
];

// 键位 → 叙事机位(未定义返回 null,调用方兜底)
export function storyByKey(key) {
  const k = String(key);
  return CAMERA_STORIES.find((s) => s.key === k) || null;
}

// 全部键位(供测试断言恰 5 键且唯一)
export function storyKeys() {
  return CAMERA_STORIES.map((s) => s.key);
}

// 全部机位 id(供测试断言与 VIEWPRESETS.presets 对齐)
export function storyIds() {
  return CAMERA_STORIES.map((s) => s.id);
}
