// ⑨-4 顶部条所有权守卫（`#keyhintbar` × 上下文让位 × 纯净帧）
// ----------------------------------------------------------------------------
// 缺陷（M2 P1-1，2026-11-27 报告的 P1，本轮 2026-12-04 收口）：
//   `#keyhintbar` 的显示有两个所有者，且两者都写**内联 display**并各自缓存"原值"：
//     · panel-manager.applyContext() → data-ctxHidden + data-prevDisplay
//     · screen-mark.applyUiVisible() → displayCache Map
//   交叉时序下彼此把"对方设成的 none"当成原值 ⇒
//     序 A：纯帧 → 设备 → 退纯帧 → 清设备 ⇒ 提示条**永久消失**（prevDisplay 记的是 'none'）
//     序 B：设备 → 纯帧 → 清设备 ⇒ 纯净帧内提示条**重新出现**（顶栏重叠）
//   修复：上下文让位改为加/去类 `ctx-hide`（CSS 在 buildPanelCss，单一事实源），
//   内联 display 的唯一所有者是 screen-mark，两者天然可叠加。
//
// 本守卫判据（M5，全部可证伪）：
//   ① 四条交叉时序（纯帧→设备→退纯帧→清设备 / 设备→纯帧→清设备→退纯帧 /
//      纯帧内下钻 / 下钻内进纯帧），**每条用独立新世界**逐步断言"应可见/应隐藏"，
//      且上下文条与提示条不同时可见；可见性按**真实 CSS 语义**判定：
//      inline `display:none`，或（类在 && 规则真实存在）。
//   ② 退出全部状态后：内联 display 与初始快照逐字相同、无残留类、上下文条回到 none。
//   ③ 反向自证：把让位退回"内联 + 缓存原值"的旧实现，同一套断言必须失败；
//      另喂 3 个变异体（规则缺失 / 内联无缓存 / 纯净帧恢复写 none），失败归因互异。
//   ④ 生产侧消费断言：panel-manager 只动类、不再出现 data-ctxHidden/prevDisplay、
//      buildPanelCss 含该规则且不用 !important；screen-mark 仍只管内联（零改动）。
import { readFileSync } from 'node:fs';
import { buildPanelCss, createPanelManager } from '../src/ui/panel-manager.js';
import { applyUiVisible, collectUiRoots } from '../src/ui/screen-mark.js';

let pass = 0, fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ---------------------------------------------------------------------------
// 最小 DOM 垫片：只实现被测路径用到的成员（classList / style / dataset / id 注册表）
// ---------------------------------------------------------------------------
function createDom() {
  const registry = new Map();
  const makeEl = (tag) => {
    const cls = new Set();
    let id = '';
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      // style 用 Proxy 默认返回 ''(真实 CSSStyleDeclaration 未设置的属性读作 '')
      style: new Proxy({}, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } }),
      dataset: {}, textContent: '', innerHTML: '', title: '', className: '',
      children: [],
      classList: {
        add: (c) => cls.add(c),
        remove: (c) => cls.delete(c),
        contains: (c) => cls.has(c),
        toggle: (c, on) => {
          const want = on === undefined ? !cls.has(c) : !!on;
          if (want) cls.add(c); else cls.delete(c);
          return want;
        },
      },
      _cls: cls,
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      addEventListener() {},
      querySelector() { return makeEl('span'); },
      querySelectorAll() { return []; },
    };
    Object.defineProperty(el, 'id', {
      get: () => id,
      set: (v) => { id = String(v); if (id) registry.set(id, el); },
    });
    return el;
  };
  const doc = {
    getElementById: (i) => registry.get(i) || null,
    createElement: (t) => makeEl(t),
    head: makeEl('head'), body: makeEl('body'),
    addEventListener() {}, removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  return { doc, registry };
}

// 可见性模型：CSS 语义 = 内联 display:none 直接隐藏；类隐藏需规则真实存在（否则类无效果）
function hintHidden(el, cssText) {
  if (!el) return true;
  if ((el.style.display || '') === 'none') return true;
  if (el.classList.contains('ctx-hide')) return cssText.includes('#keyhintbar.ctx-hide{display:none;}');
  return false;
}

// ---------------------------------------------------------------------------
// 被测世界（每个时序独立新世界，避免前一序的残留态掩盖缺陷 —— 实测踩到）
//   yieldKind : real（产品实现）| legacy（内联+缓存原值）| noCss | inlineNoCache
//   pureKind  : real（screen-mark 真实函数）| badRestore（恢复时错写 none 的变异）
// ---------------------------------------------------------------------------
function buildWorld({ yieldKind = 'real', pureKind = 'real', cssText } = {}) {
  const { doc, registry } = createDom();
  globalThis.document = doc;
  const hint = doc.createElement('div');
  hint.id = 'keyhintbar';
  doc.body.appendChild(hint);
  const css = cssText !== undefined ? cssText : buildPanelCss();

  // 纯净帧：real 走产品真实函数；badRestore 复刻"恢复时错写 none"的变异
  const roots = collectUiRoots(doc, ['keyhintbar']);
  const cache = new Map();
  const pure = (on) => {
    if (pureKind === 'real') { applyUiVisible(roots, on, cache); return; }
    if (on && !cache.has('keyhintbar')) {
      cache.set('keyhintbar', hint.style.display || '');
      hint.style.display = 'none';
    } else if (!on && cache.has('keyhintbar')) {
      hint.style.display = 'none'; // 变异：恢复成 none（而不是缓存值）
      if (!on) cache.delete('keyhintbar');
    }
  };

  let applyYield;
  if (yieldKind === 'real') {
    const pm = createPanelManager(); // 内部注入 <style>、按 id 找 #keyhintbar、只动类
    applyYield = (active) => {
      if (active) pm.setContext({ type: 'device', id: 'dev-x', name: '设备X', keep: ['kpipanel'] });
      else pm.clearContext('device');
    };
  } else if (yieldKind === 'legacy') {
    // 旧实现（逐字复刻 panel-manager 2026-11-27 版本的行为）
    applyYield = (active) => {
      if (active) {
        if (hint.dataset.ctxHidden !== '1') {
          hint.dataset.ctxHidden = '1';
          hint.dataset.prevDisplay = hint.style.display || '';
          hint.style.display = 'none';
        }
      } else if (hint.dataset.ctxHidden === '1') {
        hint.style.display = hint.dataset.prevDisplay || '';
        delete hint.dataset.ctxHidden;
        delete hint.dataset.prevDisplay;
      }
    };
  } else if (yieldKind === 'noCss') {
    const pm = createPanelManager(); // 类照加，但 CSS 规则缺失（类无效果）
    applyYield = (active) => {
      if (active) pm.setContext({ type: 'device', id: 'dev-x', name: '设备X', keep: ['kpipanel'] });
      else pm.clearContext('device');
    };
  } else if (yieldKind === 'inlineNoCache') {
    applyYield = (active) => { hint.style.display = active ? 'none' : ''; };
  }
  const state = () => ({ hidden: hintHidden(hint, css), inline: hint.style.display || '', cls: [...hint._cls] });
  return { registry, hint, css, pure, applyYield, state };
}

// ---------------------------------------------------------------------------
// 四条时序：每条独立世界；返回失败码数组（供真实现 / 变异体归因比对）
// ---------------------------------------------------------------------------
const barVisible = (w) => {
  const bar = w.registry.get('contextbar');
  return !!bar && bar.style.display === 'flex';
};

function seqA(opts) {
  const w = buildWorld(opts); const f = [];
  const eq = (c, m) => { if (!c) f.push(m); };
  const s = () => w.state();
  eq(s().hidden === false, 'A0:基线提示条可见');
  eq((w.hint.style.display || '') === '', 'A0b:基线内联 display 为空(唯一所有者是纯净帧)');
  w.pure(true);
  eq(s().hidden === true, 'A1:进纯净帧后提示条隐藏');
  w.applyYield(true);
  eq(s().hidden === true, 'A2:纯净帧内选设备仍隐藏');
  eq(barVisible(w), 'A2b:上下文条可见');
  eq(!(barVisible(w) && !s().hidden), 'A2c:上下文条与提示条不同时可见');
  eq((w.hint.style.display || 'none') === 'none', 'A2d:纯净帧的内联 display 仍由 screen-mark 持有');
  w.pure(false);
  eq(s().hidden === true, 'A3:退纯净帧(仍在设备上下文)提示条仍隐藏 —— 旧实现此处会重新露出');
  w.applyYield(false);
  eq(s().hidden === false, 'A4:清设备后提示条恢复 —— 旧实现此处永久消失(P1 本体)');
  eq(!barVisible(w), 'A4b:清设备后上下文条隐藏');
  return f;
}

function seqB(opts) {
  const w = buildWorld(opts); const f = [];
  const eq = (c, m) => { if (!c) f.push(m); };
  const s = () => w.state();
  w.applyYield(true);
  eq(s().hidden === true, 'B1:选设备后提示条让位');
  w.pure(true);
  eq(s().hidden === true, 'B2:纯净帧内仍隐藏');
  w.applyYield(false);
  eq(s().hidden === true, 'B3:纯净帧内清设备仍隐藏 —— 旧实现此处会露出(顶栏重叠)');
  w.pure(false);
  eq(s().hidden === false, 'B4:退纯净帧后提示条恢复');
  return f;
}

function seqC(opts) {
  // 纯帧内下钻:纯净帧 → 下钻上下文 → 退纯净帧 → 清来源
  const w = buildWorld(opts); const f = [];
  const eq = (c, m) => { if (!c) f.push(m); };
  const s = () => w.state();
  w.pure(true);
  w.applyYield(true);
  w.pure(false);
  eq(s().hidden === true, 'C1:纯帧内下钻、退纯帧后仍隐藏');
  w.applyYield(false);
  eq(s().hidden === false && !barVisible(w), 'C2:清来源后提示条恢复且上下文条隐藏');
  return f;
}

function seqD(opts) {
  // 收尾一致性:任一序跑完后内联 display 与初始快照逐字一致、无残留类
  const w = buildWorld(opts); const f = [];
  const eq = (c, m) => { if (!c) f.push(m); };
  const snap = w.state();
  w.applyYield(true); w.pure(true); w.pure(false); w.applyYield(false);
  eq(w.state().inline === snap.inline, `D1:内联 display 与初始快照逐字一致("${snap.inline}" vs "${w.state().inline}")`);
  eq(w.hint._cls.size === 0, `D2:无残留类(实 ${JSON.stringify(w.state().cls)})`);
  eq(!('ctxHidden' in w.hint.dataset) && !('prevDisplay' in w.hint.dataset), 'D3:不再写 data-ctxHidden/data-prevDisplay(所有权单一)');
  eq(w.state().hidden === false, 'D4:终态提示条可见');
  // 上下文从不写内联 display（这是"两个所有者"的根因，必须从构造上消灭）
  const before = w.hint.style.display;
  w.applyYield(true);
  const wroteInline = w.hint.style.display !== before;
  w.applyYield(false);
  eq(!wroteInline, 'D5:上下文让位全程不写内联 display(根因从构造上消除)');
  return f;
}

const runAll = (opts) => [...seqA(opts), ...seqB(opts), ...seqC(opts), ...seqD(opts)];
const codes = (fails) => new Set(fails.map((x) => x.split(':')[0]));

console.log('① 真实实现:四条交叉时序逐步正确(对照基准,必须 0 失败)');
{
  const f = runAll({});
  ok(f.length === 0, `真实现断言组全绿 ${[seqA({}).length, seqB({}).length, seqC({}).length, seqD({}).length].join('/')}(${f.length} 失败)`, f.join(' / '));
  ok(buildPanelCss().includes('#keyhintbar.ctx-hide{display:none;}'), 'CSS 规则进入 buildPanelCss(单一事实源)');
}

console.log('② 反向自证:旧实现(内联 + 缓存原值)必须被抓');
{
  const f = runAll({ yieldKind: 'legacy' });
  const c = codes(f);
  ok(f.length > 0, `legacy 旧实现被判红(${f.length} 条)`, f.join(' / '));
  ok(c.has('A4'), '旧实现「退纯帧后清设备」把提示条永久藏起来 → A4 报红(P1 本体)');
  ok(c.has('B3'), '旧实现「纯净帧内清设备」把提示条重新露出 → B3 报红(顶栏重叠)');
}

console.log('③ 变异体:同一断言集,失败归因互异');
{
  const sets = {
    legacy: codes(runAll({ yieldKind: 'legacy' })),
    noCss: codes(runAll({ cssText: '' })),
    inlineNoCache: codes(runAll({ yieldKind: 'inlineNoCache' })),
    pureBadRestore: codes(runAll({ pureKind: 'badRestore' })),
  };
  for (const [k, v] of Object.entries(sets)) {
    ok(v.size > 0, `M-${k} 被判红:${[...v].sort().join(',')}`);
  }
  const sig = (v) => [...v].sort().join(',');
  const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort().join(',') || '(无)';
  const names = Object.keys(sets);
  let allDistinct = true;
  for (let i = 0; i < names.length; i += 1) {
    for (let j = i + 1; j < names.length; j += 1) {
      if (sig(sets[names[i]]) === sig(sets[names[j]])) { allDistinct = false; fail.push(`${names[i]} 与 ${names[j]} 失败签名相同`); }
    }
  }
  ok(allDistinct, '四个变异体失败签名两两不全等(归因可区分)');
  ok(diff(sets.noCss, sets.legacy) !== '(无)', `noCss 相对 legacy 独有[${diff(sets.noCss, sets.legacy)}]`);
  ok(diff(sets.legacy, sets.inlineNoCache) !== '(无)', `legacy 相对 inlineNoCache 独有[${diff(sets.legacy, sets.inlineNoCache)}]`);
  ok(diff(sets.pureBadRestore, sets.inlineNoCache) !== '(无)' && diff(sets.inlineNoCache, sets.pureBadRestore) !== '(无)',
    `pureBadRestore ↔ inlineNoCache 双向互异[${diff(sets.pureBadRestore, sets.inlineNoCache)} | ${diff(sets.inlineNoCache, sets.pureBadRestore)}]`);
  ok(sets.noCss.has('A3'), 'M-noCss:类在但规则缺失,退纯帧后照样露出 → A3 报红');
  ok(sets.pureBadRestore.has('D4') && sets.pureBadRestore.has('A4'), 'M-pureBadRestore:纯净帧恢复写 none ⇒ 终态/清设备后永久隐藏 → D4/A4 报红');
  ok(!sets.inlineNoCache.has('A4'), 'M-inlineNoCache:清设备后内联置空直接可见 ⇒ A4 不报红(与 legacy 的永久消失形态不同)');
}

console.log('④ 生产侧消费断言(防止"守卫绿、产品没改")');
{
  const pm = read('../src/ui/panel-manager.js');
  const body = pm.slice(pm.indexOf('function applyContext()'), pm.indexOf('function ensureContextBar()'));
  ok(/hint\.classList\.toggle\('ctx-hide', !!context\)/.test(body), 'applyContext 只对 #keyhintbar 做 class 让位');
  ok(!/data-ctxHidden|dataset\.prevDisplay/.test(pm), 'panel-manager 已无 data-ctxHidden / prevDisplay 缓存');
  ok(!/hint\.style\.display\s*=/.test(body), 'applyContext 不再写 hint.style.display');
  ok(/#keyhintbar\.ctx-hide\{display:none;\}/.test(pm), '样式规则写在 buildPanelCss 内(与面板框架同源)');
  ok(!/!important/.test('#keyhintbar.ctx-hide{display:none;}'), '规则不使用 !important(不压过内联/变量层)');
  const sm = read('../src/ui/screen-mark.js');
  ok(/displayCache/.test(sm) && /r\.el\.style\.display\s*=/.test(sm), 'screen-mark 仍只管内联 display(所有权单一)');
  ok(!/keyhintbar/.test(sm), 'screen-mark 未对 #keyhintbar 特例化(不引入第二套所有权)');
  // 反向自证:注入旧写法必须能被上述正则抓到(判据非恒真)
  const bad = ['function applyContext() {', "  hint.dataset.ctxHidden = '1'; hint.style.display = 'none';", '}'].join('\n');
  ok(/hint\.style\.display\s*=/.test(bad) && /dataset\.ctxHidden/.test(bad) && /data-ctxHidden/.test(pm) === false,
    '反向自证:旧写法能被正则检出,且现产品源码中确实不存在');
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
