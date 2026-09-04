// 窗口自由化测试(V2-01):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:buildWindowCss 规则、normalizeWindowOpts 归一、P0-3 clampToViewport 视口钳制、
// 引擎方法层(attach/float/dock/snapshot 状态标签),DOM 冒烟验证悬浮/停靠类与内联定位。
import { buildWindowCss, normalizeWindowOpts, clampToViewport, createPanelWindowEngine, serializeLayout, parseLayout, WINDOW_LAYOUT_KEY } from '../src/ui/panel-window.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('CSS 规则(buildWindowCss)');
{
  const css = buildWindowCss();
  assert(css.includes('.panel-card.panel-free'), '应含悬浮态类 panel-free');
  assert(css.includes('.panel-card.panel-free.dragging'), '应含拖拽态 dragging');
  assert(css.includes('.panel-rz'), '应含缩放手柄 panel-rz');
  assert(css.includes('.panel-card .panel-float'), '应含悬浮/停靠切换按钮 panel-float');
  assert(css.includes('.snap-left') && css.includes('.snap-right'), '应含左右吸附提示');
  assert(css.includes('.panel-card.panel-free{position:fixed;z-index:10;'), '悬浮态应 fixed + 高 z-index');
}

section('norm(normalizeWindowOpts)');
{
  const d = normalizeWindowOpts();
  assert(d.dragThreshold === 4 && d.snapMargin === 10 && d.alignDist === 6 && d.minW === 180 && d.minH === 72,
    '默认值:4/10/6/180/72');
  const o = normalizeWindowOpts({ dragThreshold: 8, snapMargin: 20, alignDist: 3, minW: 200, minH: 80 });
  assert(o.dragThreshold === 8 && o.snapMargin === 20 && o.alignDist === 3 && o.minW === 200 && o.minH === 80,
    '覆盖值生效');
  const bad = normalizeWindowOpts({ dragThreshold: -1, snapMargin: 'x', minW: 0 });
  assert(bad.dragThreshold === 4 && bad.minW === 180, '非法值回退默认');
}

// ---------- P0-3 视口钳制(纯函数,node 零 DOM) ----------
section('P0-3 clampToViewport 视口钳制');
{
  // 常规:屏内坐标原样保留
  const inA = clampToViewport(100, 80, 300, 200);
  assert(inA.left === 100 && inA.top === 80, '屏内坐标不漂移(100,80)');
  // 左上越界:钳回 ≥0
  const neg = clampToViewport(-500, -400, 300, 200);
  assert(neg.left === 0 && neg.top === 0, '负坐标钳回 (0,0)');
  // 右下越界:面板大部分出屏 → 钳回至少 EDGE_REVEAL=48px 留在屏内
  // 以 1280×720 兜底视口(node 无 innerWidth):maxL = 1280 - min(300, 1280-48) = 980
  const far = clampToViewport(2000, 2000, 300, 200);
  assert(far.left === 980 && far.top === 520, `右侧/底部钳回保留 48px 可见(得 ${far.left},${far.top})`);
  // 巨型面板(比视口宽):左上 10,10 本身在屏内且 ≥0 → 原样保留(不越界就不动);
  // 钳制的语义是"不出屏",不是"强制贴边" —— 出屏的巨型面板才钳到 EDGE_REVEAL 内。
  const big = clampToViewport(10, 10, 5000, 4000);
  assert(big.left === 10 && big.top === 10, '屏内巨型面板坐标原样保留(不出屏即不动)');
  const bigOut = clampToViewport(-100, 2000, 5000, 4000);
  assert(bigOut.left === 0 && bigOut.top === 672, `出屏巨型面板钳回可见区(得 ${bigOut.left},${bigOut.top})`);
  // 舍入:非整数坐标取整
  const frac = clampToViewport(10.6, 9.4, 300, 200);
  assert(frac.left === 11 && frac.top === 9, '坐标四舍五入取整');
}

// ---------- P2-2 位置持久化(纯函数,node 零 DOM) ----------
section('P2-2 serializeLayout / parseLayout');
{
  assert(typeof WINDOW_LAYOUT_KEY === 'string' && WINDOW_LAYOUT_KEY.length > 0, 'WINDOW_LAYOUT_KEY 存在');
  // 只序列化悬浮态,停靠态不入存储
  const layout = {
    kpipanel: { floating: true, x: 120.6, y: 80.4, w: 320, h: 200 },
    orderpanel: { floating: false, x: 0, y: 0, w: 0, h: 0 }, // 停靠态应被丢弃
  };
  const s = serializeLayout(layout);
  const parsed = JSON.parse(s);
  assert(parsed.kpipanel && parsed.kpipanel.x === 121 && parsed.kpipanel.y === 80, '坐标四舍五入(121,80)');
  assert(parsed.kpipanel.w === 320 && parsed.kpipanel.h === 200, '宽高透传');
  assert(!('orderpanel' in parsed), '停靠态不入序列化');
  // 空/非法输入
  assert(serializeLayout(null) === '{}', '空布局序列化为 {}');
  assert(serializeLayout({}) === '{}', '空对象序列化为 {}');
  // parse:合法 JSON 还原
  const p = parseLayout(s);
  assert(p.kpipanel && p.kpipanel.floating === true, 'parse 还原 floating=true');
  assert(p.kpipanel.x === 121 && p.kpipanel.y === 80 && p.kpipanel.w === 320, 'parse 还原位姿');
  // parse:空/非法/残缺防御
  assert(Object.keys(parseLayout('')).length === 0, '空串 → {}');
  assert(Object.keys(parseLayout(null)).length === 0, 'null → {}');
  assert(Object.keys(parseLayout('not-json{{{')).length === 0, '非法 JSON → {}');
  assert(Object.keys(parseLayout('{"a":"str"}')).length === 0, '非对象条目丢弃');
  const bad = parseLayout('{"a":{"x":"xx","y":null,"w":-5,"h":0}}');
  assert(bad.a && bad.a.x === 0 && bad.a.w === 0 && bad.a.h === 0, '非法字段回退 0');
  // 往返:serialize → parse 幂等(悬浮态位姿一致)
  const back = parseLayout(serializeLayout({ kpipanel: { floating: true, x: 300, y: 150, w: 260, h: 180 } }));
  assert(back.kpipanel.x === 300 && back.kpipanel.y === 150 && back.kpipanel.w === 260 && back.kpipanel.h === 180, '往返幂等');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过) ----------
section('引擎方法层(node 可测,Mock document 守卫)');
{
  // createPanelWindowEngine 本身零 DOM(只在 attach/ensureCss 用 document),
  // 方法层在 node 下不含真实元素也能返回结构 —— 用快照空跑验证不抛错。
  const eng = createPanelWindowEngine();
  const s0 = eng.snapshot();
  assert(Array.isArray(s0) && s0.length === 0, '无面板时 snapshot 应空数组');
}

section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const eng = createPanelWindowEngine();
  const rail = document.createElement('div');
  rail.id = 'leftrail';
  document.body.appendChild(rail);
  const root = document.createElement('div');
  root.dataset.panelId = 'kpipanel';
  const head = document.createElement('div');
  head.className = 'panel-head';
  const actions = document.createElement('span');
  actions.className = 'panel-actions';
  head.appendChild(actions);
  root.appendChild(head);
  document.body.appendChild(root);

  eng.attach(root, rail);
  assert(!!root.querySelector('.panel-float'), 'attach 后应有悬浮/停靠切换按钮');
  assert(!!root.querySelector('.panel-rz'), 'attach 后应有缩放手柄');
  assert(root.querySelector('.panel-float').textContent === '⧉', '初始应为悬浮图标 ⧉');

  // 悬浮 → 停靠 往返
  eng.float(root);
  assert(root.classList.contains('panel-free'), 'float 后应有 panel-free 类');
  assert(root.style.position === 'fixed' && root.style.width !== '', 'float 后应内联 fixed + 宽');
  assert(root.querySelector('.panel-float').textContent === '▣', '悬浮后按钮应为停靠图标 ▣');
  let snap = eng.snapshot();
  assert(snap.length === 1 && snap[0].floating === true, 'snapshot 应记录悬浮态');

  eng.dock(root);
  assert(!root.classList.contains('panel-free'), 'dock 后应移除 panel-free');
  assert(root.style.position === '' && root.style.width === '', 'dock 后应清空内联定位');
  snap = eng.snapshot();
  assert(snap[0].floating === false, 'snapshot 应记录停靠态');
  // 停靠回原栏
  assert(rail.contains(root), 'dock 应挂回原边缘栏');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
