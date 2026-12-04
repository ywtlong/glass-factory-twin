// 选型对比旁路入口（U-20 链路末端贯通 · 第 2 批）
// ---------------------------------------------------------------------------
// 为什么需要这个文件（一句话）：
//   `src/twin/selection.js` 与 `src/ui/selection-panel.js` 此前在产品里**引用 0 次**
//   （连同 `src/twin/envelope.js` 一起构成一个封闭孤岛）：逻辑与面板都写完了、测试也过了，
//   但产品运行时一行都不走。这与上一轮 `tempo.js` 那条链是同一类缺陷。
//
// 设计：
//   · 独立 module script，`main.js` **不动**（它被 13 个守卫按"剥离后与备份逐字节一致"锁死）；
//   · 本文件与 `dt-boot.js` 是两个互不干扰的旁路入口，不共享文件、不共享全局；
//   · 入口 = 一个常驻工具条（品类选择 + 展开/收起按钮），面板默认收起、可开可关；
//   · 口径诚实：面板顶部固定披露"厂商样本（VENDOR 口径）· 非现场实测"，机型/参数全部来自
//     `vendor-params.generated.js` 真实记录，本文件不写任何机型数字；
//   · 所有异常吞掉并写入 `window.__SELECTION__.lastError`，不阻断主场景；
//   · 顶层零 DOM：node `import()` 本文件不抛错（守卫按此判"可静态审计"）。
//
// 真机钩子：`window.__SELECTION__`（ready/category/model/snapshot/open/close/toggle/setCategory）。
import {
  SELECTION_SCHEMA_VERSION,
  categorySummary,
  compareEquipment,
  knownCategories,
} from './twin/selection.js';
import { VENDOR_PARAMS } from './config/vendor-params.generated.js';
import { createSelectionPanel, panelHtml } from './ui/selection-panel.js';
import { resolveBasis } from './config/param-basis.js';

export const SEL_BAR_ID = 'sel-bar';
export const SEL_STYLE_ID = 'sel-bar-css';
export const SEL_DEFAULT_CATEGORY = '钢化炉';

// 供守卫做"身份断言"：证明本文件 import 的确实是产品模块本身，
// 而不是自己复制了一份实现（"加载了但没用"的常见伪装）。
export const selectionApi = Object.freeze({ compareEquipment, knownCategories, categorySummary });
export const selectionPanelApi = Object.freeze({ createSelectionPanel, panelHtml });

// ---------- 数据集事实（全部现算，不写死数字） ----------

export function datasetStats() {
  const equipment = VENDOR_PARAMS.equipment || [];
  const vendors = new Set(equipment.map((e) => e.vendorId).filter(Boolean));
  return {
    records: equipment.length,
    vendors: vendors.size,
    categories: categorySummary().length,
  };
}

// 来源披露：口径文案取自 param-basis.js（唯一事实源），条数取自数据集本身。
// 这里的每一句都必须能在面板上看到；不允许"只在代码注释里披露"。
export function buildSourceDisclosure() {
  const basis = resolveBasis('VENDOR');
  const stats = datasetStats();
  return {
    basis: basis.basis, // 'VENDOR'
    badge: basis.badge, // '厂商样本'
    label: '数据来源：厂商样本（VENDOR 口径）· 非现场实测',
    detail:
      `${basis.label}：机型参数取自厂商公开样本快照（vendor-params.generated.js，共 `
      + `${stats.records} 条机型记录 / ${stats.vendors} 家厂商 / ${stats.categories} 个品类）；`
      + '现场实测数据集尚未采集，表中数字不得当作现场实测值，也不得作为对外实测结论。',
  };
}

// 面板 model = compareEquipment 的真实结果 + 披露块（不覆盖任何原有字段）。
export function buildSelectionModel(category = SEL_DEFAULT_CATEGORY) {
  const model = compareEquipment({ category });
  return Object.assign({}, model, { sourceDisclosure: buildSourceDisclosure() });
}

// ---------- 只在浏览器里跑的装配部分 ----------

export function launcherCss() {
  const id = '#' + SEL_BAR_ID;
  return (
    id + '{position:fixed;top:64px;right:calc(var(--rail-w,310px) + 24px);z-index:7;' +
    'display:flex;align-items:center;gap:8px;box-sizing:border-box;padding:5px 8px;' +
    'max-width:calc(100vw - var(--rail-w,310px) - 48px);' +
    'background:var(--scada-bg,rgba(10,14,20,.72));border:1px solid var(--scada-line,rgba(120,160,220,.25));' +
    'border-radius:var(--scada-radius,6px);color:var(--scada-text,#cfd8e3);' +
    'font-family:var(--scada-font,"Microsoft YaHei",sans-serif);font-size:12px;user-select:none;}\n' +
    id + ' .sel-title{color:var(--scada-text-bright,#e8eef5);white-space:nowrap;}\n' +
    id + ' .sel-cat{font:inherit;max-width:150px;min-width:0;padding:1px 2px;color:var(--scada-text,#cfd8e3);' +
    'background:var(--scada-bg-strong,rgba(10,14,20,.82));border:1px solid var(--scada-line,rgba(120,160,220,.25));' +
    'border-radius:var(--scada-radius-sm,4px);}\n' +
    id + ' .sel-open{font:inherit;cursor:pointer;padding:2px 8px;color:var(--scada-cyan,#8fd0ff);' +
    'background:var(--scada-btn-bg,rgba(120,160,220,.12));border:1px solid var(--scada-btn-border,rgba(120,160,220,.35));' +
    'border-radius:var(--scada-radius-sm,4px);white-space:nowrap;}\n' +
    id + ' .sel-open:hover{background:var(--scada-btn-hover,rgba(120,160,220,.28));}\n'
  );
}

function ensureStyle(doc) {
  if (doc.getElementById(SEL_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = SEL_STYLE_ID;
  style.textContent = launcherCss();
  (doc.head || doc.documentElement).appendChild(style);
}

function boot() {
  const doc = document;
  const win = window;
  // 先挂一个可被探针读到的壳：即使后面装配失败，探针也能读到 lastError 而不是 undefined。
  win.__SELECTION__ = {
    ready: false,
    schemaVersion: SELECTION_SCHEMA_VERSION,
    lastError: null,
  };
  try {
    ensureStyle(doc);

    const categories = knownCategories();
    let current = categories.includes(SEL_DEFAULT_CATEGORY) ? SEL_DEFAULT_CATEGORY : (categories[0] || null);
    let opened = false;
    let model = buildSelectionModel(current);

    // ① 工具条：这是"明确入口"。面板默认隐藏，点按钮才出现（可开、可关）。
    const bar = doc.createElement('div');
    bar.id = SEL_BAR_ID;
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '设备选型对比入口');

    const title = doc.createElement('span');
    title.className = 'sel-title';
    title.textContent = '设备选型对比';

    const select = doc.createElement('select');
    select.className = 'sel-cat';
    select.setAttribute('aria-label', '选择设备品类');
    const allOption = doc.createElement('option');
    allOption.value = '';
    allOption.textContent = '全品类';
    select.appendChild(allOption);
    for (const name of categories) {
      const option = doc.createElement('option');
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    }
    select.value = current === null ? '' : current;

    const openBtn = doc.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'sel-open';
    openBtn.textContent = '展开选型对比';
    openBtn.setAttribute('aria-expanded', 'false');

    bar.appendChild(title);
    bar.appendChild(select);
    bar.appendChild(openBtn);

    // ② 面板本体：DOM 由 selection-panel.js 建，本入口只负责喂 model 与摆位置。
    const panel = createSelectionPanel({ model, collapsed: false });
    if (!panel) throw new Error('selection-panel 未能挂载（缺 document.body）');
    // 不覆盖 panelCss（那是面板自己的作用域样式）：位置用内联样式挪到右栏左侧，
    // 避免压在 310px 的 #rightrail 上（本项目踩过栏宽与浮层打架的坑）。
    panel.el.style.right = 'calc(var(--rail-w,310px) + 24px)';
    panel.el.style.top = '104px';
    panel.el.style.maxWidth = 'calc(100vw - var(--rail-w,310px) - 48px)';
    panel.el.style.display = 'none';

    const root = doc.body || doc.documentElement;
    root.appendChild(bar);

    const snapshot = () => ({
      ready: true,
      schemaVersion: SELECTION_SCHEMA_VERSION,
      open: opened,
      category: current,
      summary: model ? model.summary : null,
      rankedCount: model && Array.isArray(model.ranked) ? model.ranked.length : 0,
      top: model && Array.isArray(model.ranked)
        ? model.ranked.slice(0, 5).map((e) => ({
            equipmentId: e.equipmentId,
            model: e.model,
            vendorName: e.vendorName,
            groupKey: e.groupKey,
            score100: e.score100,
          }))
        : [],
      disclosure: model ? model.sourceDisclosure : null,
      dataset: datasetStats(),
      lastError: null,
    });

    const setOpen = (value) => {
      opened = value === true;
      panel.el.style.display = opened ? '' : 'none';
      if (opened) panel.setCollapsed(false);
      openBtn.textContent = opened ? '收起选型对比' : '展开选型对比';
      openBtn.setAttribute('aria-expanded', opened ? 'true' : 'false');
      if (win.__SELECTION__) win.__SELECTION__.open = opened;
    };

    const setCategory = (name) => {
      const next = name === undefined || name === null || name === '' ? null : String(name);
      model = buildSelectionModel(next);
      panel.render(model);
      current = next;
      select.value = next === null ? '' : next;
      if (win.__SELECTION__) {
        win.__SELECTION__.category = next;
        win.__SELECTION__.model = model;
        win.__SELECTION__.snapshot = snapshot;
      }
      return model;
    };

    openBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation(); // 不穿透到 3D 场景拾取
      setOpen(!opened);
    });
    select.addEventListener('change', () => {
      try {
        setCategory(select.value);
      } catch (e) {
        win.__SELECTION__.lastError = String(e && e.message ? e.message : e);
      }
    });

    win.__SELECTION__ = {
      ready: true,
      schemaVersion: SELECTION_SCHEMA_VERSION,
      bar,
      panel: panel.el,
      model,
      category: current,
      open: opened,
      disclosure: model.sourceDisclosure,
      dataset: datasetStats(),
      snapshot,
      lastError: null,
      openPanel: () => setOpen(true),
      closePanel: () => setOpen(false),
      toggle: () => setOpen(!opened),
      isOpen: () => opened,
      setCategory,
      listCategories: () => knownCategories(),
      // 纯字符串渲染（探针可对照 DOM）：无 DOM 也能跑，便于异源取证。
      html: () => panelHtml(model),
    };
  } catch (e) {
    win.__SELECTION__ = Object.assign({}, win.__SELECTION__, {
      ready: false,
      lastError: String(e && e.message ? e.message : e),
    });
  }
}

// 顶层零 DOM：node 里 import 本文件不得抛错（守卫与静态审计按此判）。
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  boot();
}
