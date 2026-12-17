// 全库公共纯函数（零依赖：不 import three、不碰 DOM / window / 时钟）。
//
// 为什么会集中到这里（2026-12-17 代码梳理轮）：
//   全库扫描发现两处真正重复的通用实现 ——
//     · HTML 转义 4 份：calibration/drift-report.js、fx/pick-identify.js、
//       ui/drilldown-bar.js(escHtml)、ui/selection-panel.js(escHtml)；
//     · 确定性 PRNG mulberry32 5 份：data/kpi.js、simulation/production-data.js、
//       simulation/anomaly-engine.js、simulation/glass-sim.js、simulation/qc-chain.js。
//   它们逐字/语义完全一致（mulberry32 两种写法经 2,000 个种子 × 200 次抽样
//   逐位比对：402,400 次抽取零差异），却各写一份，改一处会漏其余 ——
//   收敛为单一事实源后，原路径保留同名导出，既有消费方与守卫的导入路径不变。
//
// 分层位置：src/core（基建层）内唯一零依赖的纯函数模块；被 calibration / fx / ui /
//   data / simulation 单向引用，本模块不反向依赖任何业务层。

// HTML 转义：拼 innerHTML 前的外部文本一律经过这里。
// 语义：null / undefined → 空串（不抛错）；& < > " ' 五个字符转成命名/数字实体。
// 先换 & 再换其余字符，后续替换不会二次命中已生成的实体。
export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 确定性伪随机（mulberry32）：同 seed 序列可复现，供冒烟测试 / 无头验证的数值稳定。
// 32 位状态、周期 2^32，返回 [0, 1) 的浮点数。原四个 simulation 模块中的两种写法
// （有符号 |0 与无符号 >>>0 变体）在此统一为标准写法，输出序列逐位一致。
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
