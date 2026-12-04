// 面板交互空间溢出守卫（2026-11-25 用户点名 · 举一反三）
//
// 背景：用户截图暴露 `#temppanel` 的 canvas 固定 420px 塞进 310px 边缘栏（内容区 258px），
//   横向溢出 162px；同批体检又查出 `#energypanel` 576px 溢出 318px、
//   `#simpanel` content-box 下 280+24+2=306px 溢出 16px、能耗卡单位行 3px 越界。
//   根因不是单点样式，而是**固定像素尺寸 与 容器约束不匹配**，且没有任何自动判据能发现。
//
// 本守卫覆盖：
//   ① 纯函数 `fitCanvasMetrics()` 参数对照（正常 / 收缩 / 极窄 / 不可测 / DPR 上限）；
//   ② 两个面板的 canvas 声明不得再出现固定像素宽度，必须 width:100% + 由适配器接管；
//   ③ 适配器被真实消费（import + attachCanvasFit 调用 + resize 后重绘缓存帧）；
//   ④ 盒模型：.panel-card 与栏内子项必须 border-box（防 padding/border 撑破容器）；
//   ⑤ 反向自证：注入「固定 420px 宽」与「缺 border-box」的等价伪实现，上述判据必须失败。
// node scripts/test-panel-overflow.mjs（退出码即权威）
import fs from 'node:fs';
import { fitCanvasMetrics, CANVAS_FIT_SPEC, contentWidthOf } from '../src/ui/canvas-fit.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), `${name}（实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)}）`);

const read = (p) => fs.readFileSync(p, 'utf8');
const TEMP = read('src/ui/temp-panel.js');
const ENERGY = read('src/ui/energy-panel.js');
const FIT = read('src/ui/canvas-fit.js');
const PANEL = read('src/ui/panel-manager.js');
const SHELL = read('src/ui/layout-shell.js');
const MAIN = read('src/main.js');

console.log('§1 纯函数参数对照：宽度 = min(设计宽, 容器可用宽)，高度固定设计值');
{
  const designW = 420;
  const designH = 164;

  const full = fitCanvasMetrics(600, designW, designH, 2);
  eq([full.cssWidth, full.cssHeight], [420, 164], '① 容器比设计宽 → 不放大（保持原设计密度）');
  eq([full.pixelWidth, full.pixelHeight], [840, 328], '① 背衬 = CSS × DPR（420×2 / 164×2）');
  ok(full.shrunk === false, '① 未收缩时 shrunk=false');

  const shrunk = fitCanvasMetrics(258, designW, designH, 2);
  eq([shrunk.cssWidth, shrunk.cssHeight], [258, 164], '① 容器 258px → 画布收窄到 258（原溢出 162px 的根因被消除）');
  ok(shrunk.shrunk === true, '① 收缩时 shrunk=true');
  eq(shrunk.pixelWidth, 516, '① 背衬随 CSS 宽重算（258×2）');
  ok(shrunk.cssWidth <= 258, '① 画布宽 ≤ 容器可用宽（不溢出）');

  // 能耗面板同口径（原 576px）
  const en = fitCanvasMetrics(258, 576, 88, 2);
  eq([en.cssWidth, en.pixelWidth, en.cssHeight], [258, 516, 88], '① 能耗画布 576 → 258、背衬 516×176');
  ok(en.cssWidth <= 258, '① 能耗画布宽 ≤ 容器可用宽');

  // 不可测（display:none / 未挂载）→ 回落设计宽，等可见后再由适配器重算
  eq(fitCanvasMetrics(0, designW, designH, 2).cssWidth, 420, '① 不可测宽（0）→ 回落设计宽');
  eq(fitCanvasMetrics(-5, designW, designH, 2).cssWidth, 420, '① 负宽 → 回落设计宽（不产出负尺寸）');
  eq(fitCanvasMetrics(NaN, designW, designH, 2).cssWidth, 420, '① NaN → 回落设计宽');

  // 极窄容器：不放大、不隐藏，标记 tooNarrow 交由探针告警
  const tiny = fitCanvasMetrics(90, designW, designH, 2);
  eq(tiny.cssWidth, 90, '① 极窄容器（90px）→ 按实测宽渲染，不放大');
  ok(tiny.tooNarrow === true, '① 极窄容器标记 tooNarrow（告警而非静默溢出）');
  ok(fitCanvasMetrics(200, designW, designH, 2).tooNarrow === false, '① 200px（≥ minCssWidth 140）不告警');

  // DPR 上限：3x 屏不无限分配
  eq(fitCanvasMetrics(258, designW, designH, 4).dpr, CANVAS_FIT_SPEC.dprMax, `① DPR 上限 = ${CANVAS_FIT_SPEC.dprMax}（4 被钳到 3）`);
  eq(fitCanvasMetrics(258, designW, designH, 0).dpr, 1, '① DPR 非法（0）→ 回落到 1');
  eq(fitCanvasMetrics(258, designW, designH, 2).pixelHeight, 328, '① 高度不随宽度缩放（刻度与时间轴说明不被压掉）');
}

console.log('§2 面板声明：canvas 不得再有固定像素宽度，宽度由容器决定');
{
  for (const [name, src, id] of [['温度曲线', TEMP, 'tpcanvas'], ['能耗分析', ENERGY, 'encanvas']]) {
    const m = src.match(new RegExp(`<canvas id="${id}"[^>]*style="([^"]+)"`));
    ok(!!m, `② ${name}：canvas 声明存在`);
    const style = m ? m[1] : '';
    ok(/width:100%/.test(style), `② ${name}：canvas 宽度 = 100%（不再固定像素）`);
    ok(/max-width:100%/.test(style), `② ${name}：canvas 有 max-width:100% 兜底`);
    ok(!/width:\s*\d+px/.test(style), `② ${name}：canvas 无固定 px 宽（实际 "${style.slice(0, 60)}…"）`);
    // 高度在源码里是拼接常量（'height:' + H + 'px'），判据按拼接形态核对
    ok(src.includes("height:' + H + 'px"), `② ${name}：高度仍为固定设计值（曲线区不被压扁）`);
  }
  // 常量注释必须如实说明「设计宽 / 上限」，避免下一个人再当固定宽用
  ok(/设计宽/.test(TEMP) && /设计宽/.test(ENERGY), '② 两个面板的 W 常量已注明「设计宽（上限）」');
}

console.log('§3 适配器被产品侧真实消费（不是悬空模块）');
{
  for (const [name, src] of [['温度曲线', TEMP], ['能耗分析', ENERGY]]) {
    ok(/import \{ attachCanvasFit \} from '\.\/canvas-fit\.js';/.test(src), `③ ${name}：已 import 适配器`);
    ok(/attachCanvasFit\(canvas, \{/.test(src), `③ ${name}：已调用 attachCanvasFit`);
    ok(/designWidth: W, designHeight: H, dpr: DPR/.test(src), `③ ${name}：按设计宽/高/DPR 接入`);
    ok(/onResize: \(m\) => \{\s*cssRef\.w = m\.cssWidth;/.test(src), `③ ${name}：resize 回调同步绘制基准宽`);
    ok(/(tp|en)-narrow', m\.cssWidth < 380/.test(src), `③ ${name}：窄容器切换 narrow 类（隐藏装饰副标题、保住数据项）`);
    ok(/if \(lastSnap\) draw\(lastSnap\)/.test(src), `③ ${name}：resize 后用缓存帧重绘（不留空白图）`);
    ok(/let lastSnap = null;/.test(src) && /lastSnap = snap;/.test(src), `③ ${name}：缓存最后一帧`);
    ok(/const CW = cssRef\.w;/.test(src), `③ ${name}：draw 用实际宽 CW 而非固定设计宽`);
    ok(/const pw = CW - padL - padR;/.test(src), `③ ${name}：绘图区宽度按实际宽计算`);
    ok(/ctx\.clearRect\(0, 0, CW, H\);/.test(src), `③ ${name}：清屏按实际宽（否则右侧残留旧曲线）`);
    ok(!/ctx\.lineTo\(W - padR/.test(src) && !/ctx\.clearRect\(0, 0, W, H\)/.test(src),
      `③ ${name}：绘制路径不再引用固定 W（全部改为 CW）`);
  }
  ok(/ResizeObserver/.test(FIT), '③ 适配器用 ResizeObserver 跟随容器变化');
  ok(/ro\.observe\(canvas\.parentElement\)/.test(FIT), '③ 观察父容器（宽度变化的真正来源）');
  ok(/export function contentWidthOf/.test(FIT), '③ 容器内容宽测量抽为可测函数');
}

// 补充:窄容器降级规则必须真的挂着(否则「隐藏副标题」声明存在但永远不生效)
ok(/#temppanel\.tp-narrow \.tp-sub\{display:none;\}/.test(TEMP), '③ 温度面板:窄容器隐藏副标题规则存在');
ok(/#energypanel\.en-narrow \.en-sub\{display:none;\}/.test(ENERGY), '③ 能耗面板:窄容器隐藏副标题规则存在');
ok(/padding:6px 12px 8px/.test(TEMP) && /padding:6px 12px 8px/.test(ENERGY), '③ 两个面板右侧内边距 12px(数据项不贴边框)');

console.log('§4 盒模型：面板卡与栏内子项一律 border-box（防 padding/border 撑破）');
{
  ok(/\.panel-card\{[^}]*box-sizing:border-box/.test(PANEL), '④ .panel-card 为 border-box');
  ok(/\.panel-card\{[^}]*max-width:100%/.test(PANEL), '④ .panel-card 有 max-width:100% 兜底');
  ok(/\.panel-body\{[^}]*box-sizing:border-box/.test(PANEL) && /\.panel-body\{[^}]*min-width:0/.test(PANEL),
    '④ .panel-body 为 border-box 且 min-width:0（flex 子项可收缩）');
  ok(/#leftrail>\*,#rightrail>\*\{[^}]*box-sizing:border-box/.test(SHELL), '④ 栏内子项一律 border-box');
  ok(/\.rail-handle\{box-sizing:border-box;\}/.test(SHELL), '④ 栏把手 border-box（30px + 2px border 不再撑宽）');
}

console.log('§5 反向自证：等价伪实现必须被判据抓住（否则判据是恒真）');
{
  // ⑤-1 把 canvas 宽度改回固定 px → §2 的「无固定 px 宽」必然失败
  const fakeFixed = TEMP.replace('width:100%;max-width:100%;height:', 'width:420px;height:');
  const fakeStyle = (fakeFixed.match(/<canvas id="tpcanvas"[^>]*style="([^"]+)"/) || ['', ''])[1];
  ok(/width:\s*\d+px/.test(fakeStyle), '⑤ 伪实现：canvas 固定 420px → 被判据识别为固定宽');

  // ⑤-2 去掉 panel-card 的 border-box → §4 必然失败
  const fakePanel = PANEL.replace('.panel-card{display:flex;flex-direction:column;box-sizing:border-box;max-width:100%;}',
    '.panel-card{display:flex;flex-direction:column;}');
  ok(!/\.panel-card\{[^}]*box-sizing:border-box/.test(fakePanel), '⑤ 伪实现：panel-card 缺 border-box → 被判据识别');

  // ⑤-3 适配器退化为「不做宽度钳制」→ §1 的溢出断言必然失败
  const fakeFit = (avail, dw, dh) => ({ cssWidth: dw, cssHeight: dh, shrunk: false, tooNarrow: false });
  const fake = fakeFit(258, 420, 164, 2);
  ok(!(fake.cssWidth <= 258), '⑤ 伪实现：不钳制宽度（恒返回设计宽）→ 被「画布宽 ≤ 容器」判据拒绝');

  // ⑤-4 去掉 resize 后重绘 → §3 必然失败
  const fakeNoRedraw = TEMP.replace('if (lastSnap) draw(lastSnap);', '');
  ok(!/if \(lastSnap\) draw\(lastSnap\)/.test(fakeNoRedraw), '⑤ 伪实现：resize 不重绘 → 被判据识别');
}

console.log('§6 零回归边界：本治理不改动其它面板与主循环')
{
  // 只允许两个 canvas 面板 + 面板卡盒模型 + 栏内盒模型 四处语义增量
  ok(!/attachCanvasFit/.test(MAIN), '⑥ main.js 未引入适配器（面板自持，主循环零改动）');
  const others = ['src/ui/kpi-panel.js', 'src/ui/line-panel.js', 'src/ui/order-panel.js', 'src/ui/trace-panel.js', 'src/ui/alarm-panel.js'];
  for (const f of others) {
    ok(!/canvas-fit/.test(read(f)), `⑥ ${f} 未被本轮改动（无 canvas-fit 依赖）`);
  }
  ok(/export const CANVAS_FIT_SPEC = Object\.freeze/.test(FIT), '⑥ 适配规格冻结（不可运行时篡改）');
  ok(/widthPolicy: 'min-design-and-avail'/.test(FIT), '⑥ 宽度策略显式声明为 min(设计宽, 可用宽)');
  ok(/heightPolicy: 'fixed-design'/.test(FIT), '⑥ 高度策略显式声明为固定设计高');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
