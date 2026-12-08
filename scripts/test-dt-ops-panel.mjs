// DT-402/403/405 运营面板 DOM 组件守卫（最小 DOM 垫片，零浏览器）
import { DT_OPS_PANEL_ID, createDtOpsPanel } from '../src/ui/dt-ops-panel.js';

let pass = 0;
let fail = 0;
const ok = (c, name, detail = '') => {
  if (c) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
};

function makeDoc() {
  const registry = new Map();
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: '', className: '', textContent: '', type: '', children: [],
      style: {},
      dataset: {},
      _attrs: {},
      _listeners: {},
      appendChild(c) { this.children.push(c); if (c.id) registry.set(c.id, c); return c; },
      remove() { if (this.id) registry.delete(this.id); },
      setAttribute(k, v) { this._attrs[k] = String(v); },
      getAttribute(k) { return this._attrs[k] ?? null; },
      addEventListener(k, fn) { (this._listeners[k] ||= []).push(fn); },
      click() { for (const fn of (this._listeners.click || [])) fn(); },
    };
    return el;
  };
  const doc = {
    body: makeEl('body'),
    head: makeEl('head'),
    documentElement: makeEl('html'),
    createElement: makeEl,
    getElementById(id) { return registry.get(id) || null; },
  };
  return doc;
}

function walk(node, out = []) {
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}

const doc = makeDoc();
const actions = [];
const panel = createDtOpsPanel({ doc, onAction: (id) => actions.push(id) });
ok(!!panel && !!panel.root, '面板创建成功');
ok(doc.getElementById(DT_OPS_PANEL_ID) === panel.root, '面板挂载到 body');
ok(doc.getElementById('dt-ops-panel-style') !== null, '样式只注入一次');
let all = walk(panel.root);
const textOf = () => walk(panel.root).map((x) => x.textContent || '').join(' ');

panel.update({
  source: { level: 'DEMO', mode: 'demo', label: '演示观测' },
  bottleneckTop: [
    { resourceId: 'furnace', label: '钢化炉', utilization: 0.92, waitSec: 720 },
    { resourceId: 'cutting', label: '切割机', utilization: 0.81, waitSec: 300 },
  ],
  reasonTop: [
    { reasonCode: 'CAPACITY', label: '下游满', count: 12 },
    { reasonCode: 'SETUP', label: '换型', count: 4 },
  ],
  suggestions: ['钢化炉利用率 92%，建议增加批次或缩短换型。'],
});
all = walk(panel.root);
const text = textOf();
ok(text.includes('钢化炉'), '渲染瓶颈名称');
ok(text.includes('92%'), '渲染利用率');
ok(text.includes('下游满'), '渲染等待原因');
ok(text.includes('建议增加批次'), '渲染建议');

const src = all.find((x) => x.className === 'dtops-src');
// DT-405 换据：来源徽章的判据从"文案字面 == 演示观测"改为"等级 + 色档 + 文案取自 label 结果"。
// 原判据锁死了一个写死文案，恰好让"4 档被压成 demo/measured 二值"这个缺陷藏在字面量后面。
ok(src && src.dataset.level === 'DEMO' && src.dataset.mode === 'demo', '演示来源等级 DEMO / mode=demo', `${src.dataset.level}/${src.dataset.mode}`);
ok(src && src.dataset.unknown === '0', '演示来源不是回退态');

panel.update({ source: { level: 'MEASURED', mode: 'measured', label: '实测数据 / DES 影子' }, bottleneckTop: [], reasonTop: [], suggestions: [] });
ok(src.textContent === '实测数据 / DES 影子' && src.dataset.mode === 'measured', '实测来源标签切换');
ok(src.dataset.level === 'MEASURED', '实测来源等级为 MEASURED（不落回 demo）', src.dataset.level);
// DT-405 核心判据：拟合档必须与演示档可辨认 —— 改前 FITTED 被压成 demo，客户分不出"拟合"和"编的"。
panel.update({ source: { level: 'FITTED', mode: 'fitted', label: '拟合数据' }, bottleneckTop: [], reasonTop: [], suggestions: [] });
ok(src.dataset.level === 'FITTED' && src.dataset.mode === 'demo', '拟合来源保留 FITTED 等级（不再被压成 demo）', src.dataset.level);
panel.update({ source: { level: 'LIVE', mode: 'live', label: '实时数据' }, bottleneckTop: [], reasonTop: [], suggestions: [] });
ok(src.dataset.level === 'LIVE' && src.dataset.mode === 'measured', '实时来源等级 LIVE / mode=measured');
// 纪律 D：缺来源不得默认成演示，否则"没数据"看起来"有来源"。
panel.update({ bottleneckTop: [], reasonTop: [], suggestions: [] });
ok(src.dataset.level === 'UNKNOWN' && src.dataset.unknown === '1' && src.textContent === '来源待求值', '缺来源标 UNKNOWN 而非默认演示');
// 未知等级字符串也不许猜成 demo。
panel.update({ source: { level: 'SOMETHING', mode: 'x', label: '来源不可识别' }, bottleneckTop: [], reasonTop: [], suggestions: [] });
ok(src.dataset.level === 'UNKNOWN' && src.dataset.unknown === '1', '未知等级不猜测、标 UNKNOWN');
all = walk(panel.root);
const empty = textOf();
ok(empty.includes('暂无瓶颈数据') || empty.includes('当前窗口无等待事件'), '空数据有占位文案');

const toggle = all.find((x) => x.className === 'dtops-toggle');
ok(!!toggle, '存在收起按钮');
toggle.click();
ok(panel.root.getAttribute('data-collapsed') === '1', '收起后 data-collapsed=1');
toggle.click();
ok(panel.root.getAttribute('data-collapsed') === '0', '再点展开');

const actionBtns = all.filter((x) => x.className === 'dtops-action');
ok(actionBtns.length === 4, '四个快速情景按钮');
actionBtns[0].click();
actionBtns[1].click();
ok(actions.join(',') === 'add-furnace,changeover-fast', '按钮回调 id 正确');

panel.showActionResult('估算：吞吐 +18%');
// DT-405：折叠标记会追加到 className 上，精确等值匹配会失效 ⇒ 改按类名集合判。
const hasCls = (x, cls) => String(x.className || '').split(/\s+/).includes(cls);
const result = walk(panel.root).find((x) => hasCls(x, 'dtops-result') && hasCls(x, 'dtops-action-result'));
ok(result && result.textContent.includes('+18%') && result.dataset.show === '1', '情景结果可见');

panel.destroy();
ok(doc.getElementById(DT_OPS_PANEL_ID) === null, 'destroy 移除面板');

console.log(`\n[test-dt-ops-panel] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
