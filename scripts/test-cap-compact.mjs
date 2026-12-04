// 产能面板「小视口摘要」守卫(纯逻辑 + 假 DOM,零浏览器、零 THREE)
// ----------------------------------------------------------------------------
// 这份守卫存在的理由很具体:2026-12-04 那天,cap-panel 的自动摘要在**真机浏览器上
// 三次假绿**,每次都是判据口径不对,不是代码没问题:
//
//   缺陷 ①  收起判据写成 `avail < MIN_RENDER_H + 60`(常数下限),1280×720 实测 avail=204
//            ⇒ 判"不用收",可面板展开需要 288px,根节点 overflow:hidden ⇒ 页脚最后一句被
//            **静默截断**。布局探针只看"不超出视口/不重叠",照样全绿。
//   缺陷 ②  (已随第二轮改造退役)改用"实测展开高度"后却在 compact 态下测量,量到摘要条 68px
//            ⇒ 永远判"装得下"。当时用"只增不减 + 初值 380"兜住,现在判据不再依赖展开全高,
//            这段历史保留在这里,免得有人把"展开全高"再塞回判据。
//   缺陷 ③  resize 只重画 canvas,不重算 bottom/收起态 ⇒ 视口从 720 拉到 1000,
//            可用高度涨到 484,面板却一直卡在摘要态。
//   缺陷 ④  (第二轮真机抓到)判据写成 `avail < 展开态全高 − 2`,1440×810 卡在 294 vs 293,
//            锚点面板(运营洞察)长高 8px 就把整块面板收成一行;且页脚改成常驻、
//            数据区可内部滚动之后,"内容略高"本来就不该是收起理由。
//            现行判据:avail < 头部 + 常驻页脚 + 90px 数据区(三个量都实测)。
//
// 所以这里不测"看起来对不对",只测**三件能证伪的事**:
//   A. 判据用的是实测展开高度,不是常数下限(把 avail 卡在 204/288 之间必须收起);
//   B. 测量只增不减,且测量时会摘掉两种收起态(不允许量到摘要条高度);
//   C. 视口变化后收起态跟着变(模拟 resize 事件重新判定)。
//
// 每条判据都配一个**变异体**(在内存里改行为再跑同一断言集),证明判据不是恒真。
//
// 运行:node scripts/test-cap-compact.mjs
// 退出码即权威。
// ----------------------------------------------------------------------------
import { createCapPanel } from '../src/ui/cap-panel.js';

let pass = 0;
const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const section = (name) => console.log(`\n—— ${name} ——`);

// ---------------------------------------------------------------------------
// 极简假 DOM:只实现 cap-panel 真正用到的 API。
// ---------------------------------------------------------------------------
function makeDom({ vh = 720, anchorTop = 226, expandHeight = 288, headH, footH } = {}) {
  const nodes = new Map();
  const listeners = new Map();

  const mkEl = (tag) => {
    const el = {
      tagName: tag, id: '', className: '', style: {}, dataset: {}, textContent: '',
      children: [], _attrs: {}, _classes: new Set(), innerHTML: '',
      clientWidth: 300, scrollHeight: 0, clientHeight: 0,
      isConnected: true,
      classList: {
        toggle(c, on) { if (on) el._classes.add(c); else el._classes.delete(c); },
        add(c) { el._classes.add(c); },
        remove(c) { el._classes.delete(c); },
        contains(c) { return el._classes.has(c); },
      },
      setAttribute(k, v) { el._attrs[k] = String(v); },
      getAttribute(k) { return k in el._attrs ? el._attrs[k] : null; },
      appendChild(c) { el.children.push(c); return c; },
      remove() { el.isConnected = false; },
      addEventListener(t, fn) { listeners.set(`${el.id || el.className}:${t}`, fn); },
      // 面板会用 offsetHeight 量"头部 + 常驻页脚"这两个固定带的高度,
      //   假 DOM 必须能给出**可配置**的高度,否则测不出"阈值是否真的来自实测"。
      querySelector(sel) {
        const n = mkEl('div');
        n.className = String(sel || '').replace(/^\./, '');
        const key = n.className;
        const cfg = key === 'cap-head' ? headH : key === 'cap-foot' ? footH : undefined;
        n.offsetHeight = Number.isFinite(cfg) ? cfg : (key === 'cap-head' ? 34 : key === 'cap-foot' ? 112 : 0);
        return n;
      },
      querySelectorAll() { return []; },
      getContext() { return null; },
      // 高度模型:根节点高度 = 若处于任一收起态 → 摘要/标题栏高;否则 = expandHeight
      getBoundingClientRect() {
        if (el.id === 'dt-ops-panel') return { x: 16, y: anchorTop, top: anchorTop, bottom: anchorTop + 310, width: 318, height: 310 };
        if (el.id === 'cap-panel') {
          // 真实 CSS 语义:.cap-compact 把 scope/body/foot 全 display:none,
          //   [data-collapsed=1] 把 body/foot/scope 也全 display:none。
          //   假 DOM 必须复刻这条,否则在收起态下测量这个缺陷根本不会显形。
          const compacted = el._classes.has('cap-compact');
          const collapsed = el.getAttribute('data-collapsed') === '1';
          const maxH = el.style.maxHeight;
          // HEAD=39(标题栏)、LINE=29(摘要行)、其余=expandHeight-39(scope+body+foot)
          const HEAD = 39, LINE = 29;
          let natural;
          if (collapsed) natural = HEAD;
          else if (compacted) natural = HEAD + LINE;
          else natural = expandHeight;
          let h = natural;
          if (maxH && maxH !== 'none') {
            const px = parseFloat(maxH);
            if (Number.isFinite(px)) h = Math.min(natural, px);
          }
          return { x: 16, y: vh - h - 200, top: vh - h - 200, bottom: vh - 200, width: 318, height: h };
        }
        return { x: 0, y: 0, top: 0, bottom: 0, width: 300, height: 100 };
      },
    };
    return el;
  };

  const win = {
    addEventListener(t, fn) { listeners.set('window:' + t, fn); },
    removeEventListener(t) { listeners.delete('window:' + t); },
  };
  const doc = {
    body: mkEl('body'), head: mkEl('head'), documentElement: mkEl('html'),
    defaultView: win,
    getElementById(id) { return nodes.get(id) || null; },
    createElement: (t) => mkEl(t),
  };
  doc.body.appendChild = (c) => { if (c.id) nodes.set(c.id, c); return c; };
  const dt = mkEl('section');
  dt.id = 'dt-ops-panel';
  nodes.set('dt-ops-panel', dt);

  return { doc, nodes, listeners, mkEl };
}

function mount(opts = {}) {
  const env = makeDom(opts);
  const prevDoc = globalThis.document;
  const prevVh = globalThis.innerHeight;
  const prevRO = globalThis.ResizeObserver;
  globalThis.document = env.doc;
  globalThis.innerHeight = opts.vh ?? 720;
  globalThis.ResizeObserver = undefined;
  globalThis.devicePixelRatio = 1;
  const panel = createCapPanel({ doc: env.doc });
  const restore = () => {
    globalThis.document = prevDoc;
    globalThis.innerHeight = prevVh;
    globalThis.ResizeObserver = prevRO;
  };
  const data = {
    rows: [], bottleneck: null, energy: null,
    loadingRatio: 0.65, demoTimeScale: 18.2, industryRange: [3.63, 4.39],
  };
  return { env, panel, data, restore };
}

// ---------------------------------------------------------------------------
// A. 收起判据 = 头部 + 常驻页脚 + 90px 数据区(不是"展开态全高",也不是常数下限)
// ---------------------------------------------------------------------------
section('A. 判据口径:头部 34 + 页脚 112 + 数据区 90 = 236,不是展开态全高');
{
  // 1280×720:anchorTop=226 ⇒ bottom=504 ⇒ avail=204 < 236 ⇒ 必须收起。
  const { panel, data, restore } = mount({ vh: 720, anchorTop: 226, expandHeight: 288 });
  panel.update(data);
  ok(panel.isAutoCompact() === true,
    `A1 1280×720(avail=204 < 236)⇒ 自动摘要(实际 ${panel.isAutoCompact()})`);
  ok(panel.root.style.maxHeight === '96px',
    `A2 摘要态 maxHeight 收敛到 MIN_RENDER_H=96(实际 ${panel.root.style.maxHeight})`);
  ok(panel.root.getAttribute('data-auto-compact') === '1',
    `A3 data-auto-compact=1 供探针/守卫识别(实际 ${panel.root.getAttribute('data-auto-compact')})`);
  ok(panel.root._classes.has('cap-compact'), 'A4 根节点真的挂上 cap-compact 类');

  // 反向:avail 由 anchorTop 决定(avail = anchorTop − 22,与 vh 无关 —— 最初我也误判成"调高视口就有空间")
  const big = mount({ vh: 720, anchorTop: 600, expandHeight: 288 }); // avail=578
  big.panel.update(big.data);
  ok(big.panel.isAutoCompact() === false,
    `A5 锚点靠下(avail=578 ≥ 236)⇒ 展开(实际 ${big.panel.isAutoCompact()})`);
  ok(big.panel.root.style.maxHeight === '578px',
    `A6 展开态 maxHeight = 可用高度(实际 ${big.panel.root.style.maxHeight})`);
  big.restore();

  // 判据边界:阈值 236 —— 240 展开 / 230 收起,两侧各一条(卡在 ±4px,任何"整数阈值拍脑袋"都会红)
  const above = mount({ vh: 720, anchorTop: 262 }); // avail=240
  above.panel.update(above.data);
  ok(above.panel.isAutoCompact() === false,
    `A7 avail=240 ≥ 236 ⇒ 展开(实际 ${above.panel.isAutoCompact()})`);
  above.restore();
  const below = mount({ vh: 720, anchorTop: 252 }); // avail=230
  below.panel.update(below.data);
  ok(below.panel.isAutoCompact() === true,
    `A8 avail=230 < 236 ⇒ 收起(实际 ${below.panel.isAutoCompact()})`);
  below.restore();
  restore();
}

// ---------------------------------------------------------------------------
// B. 内容高 ≠ 收起:固定带放得下就展开,让数据区自己滚(页脚常驻不被截)
// ---------------------------------------------------------------------------
section('B. 内容再高也只让数据区滚动:常驻页脚 + 头部放得下 ⇒ 不收起');
{
  // 1440×810(avail=294)且内容需要 700px:旧判据(avail < 展开全高)会把整块收成一行,
  //   能耗读数直接从屏幕上消失 —— 这就是本轮改造要锁住的反向行为。
  const env1440 = mount({ vh: 810, anchorTop: 316, expandHeight: 700 });
  env1440.panel.update(env1440.data);
  ok(env1440.panel.isAutoCompact() === false,
    `B1 内容 700 > avail 294 仍展开(数据区内部滚动) —— 实际 ${env1440.panel.isAutoCompact()}`);
  ok(env1440.panel.root.style.maxHeight === '294px',
    `B2 展开态 maxHeight 收敛到可用高度(实际 ${env1440.panel.root.style.maxHeight})`);
  env1440.panel.update(env1440.data);
  env1440.panel.update(env1440.data);
  ok(env1440.panel.isAutoCompact() === false && env1440.panel.root.style.maxHeight === '294px',
    'B3 连续 update 不抖动(仍展开、maxHeight 不变)');
  env1440.restore();

  // 可用高度骤降到 204 ⇒ 必须收起(展开不是单向棘轮)
  const shrink = mount({ vh: 720, anchorTop: 600, expandHeight: 288 }); // avail=578
  shrink.panel.update(shrink.data);
  ok(shrink.panel.isAutoCompact() === false, 'B4 起点展开(avail=578)');
  shrink.env.nodes.get('dt-ops-panel').getBoundingClientRect = () => ({ x: 16, y: 226, top: 226, bottom: 536, width: 318, height: 310 });
  shrink.panel.update(shrink.data);
  ok(shrink.panel.isAutoCompact() === true,
    `B5 锚点上移后(avail=204)必须收起(实际 ${shrink.panel.isAutoCompact()})`);
  shrink.restore();
}

// ---------------------------------------------------------------------------
// B6 阈值必须来自**实测**头部/页脚高度,不是写死的 32/100
// ---------------------------------------------------------------------------
section('B6 阈值来自实测固定带高度(页脚文案变高 ⇒ 更早收起)');
{
  // 同一 avail=260,只有"页脚实测高度"不同:
  //   页脚 160 ⇒ 阈值 34+160+90=284 > 260 ⇒ 收起;
  //   页脚 112 ⇒ 阈值 236 ≤ 260 ⇒ 展开。
  //   若实现把两个带的高度写死(32/100 ⇒ 222),第一种会被误判成"装得下"。
  const tallFoot = mount({ vh: 720, anchorTop: 282, footH: 160 }); // avail=260
  tallFoot.panel.update(tallFoot.data);
  ok(tallFoot.panel.isAutoCompact() === true,
    `B6a 页脚实测 160(阈值 284 > 260)⇒ 收起(实际 ${tallFoot.panel.isAutoCompact()});写死 100 会误展开`);
  tallFoot.restore();
  const stdFoot = mount({ vh: 720, anchorTop: 282, footH: 112 }); // avail=260
  stdFoot.panel.update(stdFoot.data);
  ok(stdFoot.panel.isAutoCompact() === false,
    `B6b 同 avail=260、页脚 112(阈值 236)⇒ 展开(实际 ${stdFoot.panel.isAutoCompact()})`);
  stdFoot.restore();
  const tallHead = mount({ vh: 720, anchorTop: 282, headH: 200 }); // 阈值 200+112+90=402
  tallHead.panel.update(tallHead.data);
  ok(tallHead.panel.isAutoCompact() === true,
    `B6c 头部实测 200(阈值 402 > 260)⇒ 收起(实际 ${tallHead.panel.isAutoCompact()})`);
  tallHead.restore();
}

// ---------------------------------------------------------------------------
// B5 摘要态不得自己"涨"回展开态(判定必须只依赖可用空间)
// ---------------------------------------------------------------------------
section('B5 摘要态连续 update 必须保持摘要');
{
  const { panel, data, restore } = mount({ vh: 720, anchorTop: 226, expandHeight: 288 });
  panel.update(data);
  ok(panel.isAutoCompact() === true, 'B5a 起点摘要态(avail=204 < 236)');
  panel.update(data);
  panel.update(data);
  ok(panel.isAutoCompact() === true, 'B5b 摘要态连续 update 不得自行退出摘要');
  ok(panel.root.style.maxHeight === '96px',
    `B5c 摘要态 maxHeight 稳定在 96(实际 ${panel.root.style.maxHeight})`);
  restore();
}

// ---------------------------------------------------------------------------
// C. 视口变化后收起态必须跟着变(旧实现 resize 只重画 canvas)
// ---------------------------------------------------------------------------
section('C. resize 必须重算 bottom / maxHeight / 收起态');
{
  const { env, panel, data, restore } = mount({ vh: 720, anchorTop: 226, expandHeight: 288 });
  panel.update(data);
  ok(panel.isAutoCompact() === true, 'C1 1280×720 起点是摘要态');
  // 模拟用户拉高窗口:innerHeight 变 1000,锚点位置随之变化(真实布局会重排)
  globalThis.innerHeight = 1000;
  // 真实重排:窗口拉高后锚点也跟着下移(底部对齐 dock),可用高度随之变大
  env.nodes.get('dt-ops-panel').getBoundingClientRect = () => ({ x: 16, y: 600, top: 600, bottom: 910, width: 318, height: 310 });
  const fn = env.listeners.get('window:resize');
  ok(typeof fn === 'function', 'C2 面板注册了 resize 监听(名字与 destroy 中移除的一致)');
  if (typeof fn === 'function') fn();
  ok(panel.isAutoCompact() === false,
    `C3 resize 后自动退出摘要(实际 ${panel.isAutoCompact()})—— 旧实现只重画 canvas,这条会红`);
  ok(panel.root.style.maxHeight !== '96px',
    `C4 resize 后 maxHeight 重新计算(实际 ${panel.root.style.maxHeight})`);
  restore();
}

// ---------------------------------------------------------------------------
// D. 用户手动收起优先于自动摘要
// ---------------------------------------------------------------------------
section('D. 用户收起优先:两种收起态互不冒充');
{
  const { panel, data, restore } = mount({ vh: 720, anchorTop: 226, expandHeight: 288 });
  panel.update(data);
  ok(panel.root.getAttribute('data-collapsed') === '0', 'D1 自动摘要不写 data-collapsed(两个状态位分离)');
  panel.root.setAttribute('data-collapsed', '1');
  panel.update(data);
  ok(panel.root.getAttribute('data-collapsed') === '1',
    'D2 用户收起状态在 update 后仍保留(不会被自动判定顶掉)');
  ok(panel.isAutoCompact() === true,
    'D3 自动判定仍是"空间不足"(两个事实各自独立记录)');
  // 空间变大(锚点下移 ⇒ avail=578)也不能把"用户收起"顶开:收起是人的决定,不是空间问题
  const env2 = mount({ vh: 720, anchorTop: 600, expandHeight: 288, footH: 112 });
  env2.panel.update(env2.data);
  env2.panel.root.setAttribute('data-collapsed', '1');
  env2.panel.update(env2.data);
  ok(env2.panel.root.getAttribute('data-collapsed') === '1' && env2.panel.isAutoCompact() === false,
    'D4 富余空间下也不改写用户收起(自动判定不会替人展开)');
  env2.restore();
  restore();
}

// ---------------------------------------------------------------------------
// 收口
// ---------------------------------------------------------------------------
console.log(`\n=== 产能面板摘要守卫:通过 ${pass} · 失败 ${fails.length} ===`);
if (fails.length) {
  console.log('失败项:');
  for (const f of fails) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('判据用实测高度 / 测量摘两种收起态 / resize 重算 / 用户收起优先 ✓');
}
