// IMP-12 漂移监测面板（DOM 薄壳）
// ---------------------------------------------------------------------------
// 分工（这一点决定本文件为什么这么薄）：
//   · 判定与文案全部在 src/calibration/drift-report.js（纯逻辑，node 可断言）；
//   · 本文件只做三件事：注入样式、把报告 HTML 塞进面板、收起/展开 + 样本格式提示。
//   所以"面板显示什么"这件事在 node 守卫里能被逐字断言，不必起浏览器。
//
// 约束（与既有面板一致）：
//   · 只用 --scada-* 主题变量，不写 !important；
//   · 不占用 #bottomdock / #contextbar / #keyhintbar / #keyhelp 等既有固定区域
//     （本面板贴左下，位于 dt-ops 面板右侧的空位上）；
//   · 文案全中文；空数据时必须说"不可用"，不得说"正常"。
import { renderDriftPanelHtml, DRIFT_DATA_STATE } from '../calibration/drift-report.js';

export const DRIFT_PANEL_ID = 'drift-panel';
const STYLE_ID = 'drift-panel-style';

// 定位（重要，别再写死像素）：贴左下、位于 dt-ops 面板右侧（left:350px，二者不叠）。
// 底边不能写死：底部 dock 的高度由布局壳按内容实测写入 :root 的 --dock-h
// （src/ui/layout-shell.js 第 148 行），dock 自身 bottom:8px。写死 72px 时面板底边实测 738，
// 压在 #bottomdock 顶边 634 之下，重叠 104px，把 dock 按钮盖住。
// 所以这里与 rails 用同一套算法：bottom = dock 实测高度 + 16px 间隙。
const CSS = `
#${DRIFT_PANEL_ID}{position:fixed;left:350px;bottom:calc(var(--dock-h,160px) + 16px);
  width:326px;max-width:calc(100vw - 366px);z-index:23;
  background:color-mix(in srgb,var(--scada-panel,#111820) 94%,transparent);
  border:1px solid var(--scada-line,#2a3a48);border-radius:10px;color:var(--scada-text,#dce7f2);
  font:12px/1.55 "Microsoft YaHei","PingFang SC",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);overflow:hidden}
#${DRIFT_PANEL_ID} .drift-head{display:flex;align-items:center;gap:8px;padding:9px 12px;
  border-bottom:1px solid var(--scada-line,#2a3a48);background:var(--scada-panel-2,#16212b)}
#${DRIFT_PANEL_ID} .drift-title{font-size:13px;font-weight:500;flex:1}
#${DRIFT_PANEL_ID} .drift-toggle{border:0;background:transparent;color:var(--scada-muted,#8fa4b8);
  cursor:pointer;font-size:12px;padding:2px 4px}
#${DRIFT_PANEL_ID} .drift-body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:7px}
#${DRIFT_PANEL_ID}[data-collapsed="1"] .drift-body{display:none}
#${DRIFT_PANEL_ID} .drift-badge{align-self:flex-start;font-size:11px;border:1px solid currentColor;
  border-radius:999px;padding:0 7px;color:var(--scada-muted,#8fa4b8)}
#${DRIFT_PANEL_ID} .drift-badge[data-tone="ok"]{color:var(--scada-cyan,#67ddd8)}
#${DRIFT_PANEL_ID} .drift-badge[data-tone="warn"]{color:var(--scada-amber,#e0a84e)}
#${DRIFT_PANEL_ID} .drift-badge[data-tone="risk"]{color:var(--scada-red,#e06a6a)}
#${DRIFT_PANEL_ID} .drift-headline{color:var(--scada-text-bright,#f2f7fc);font-size:12px;line-height:1.6}
#${DRIFT_PANEL_ID} .drift-kv{display:flex;flex-direction:column;gap:2px}
#${DRIFT_PANEL_ID} .drift-row{display:flex;gap:8px;align-items:baseline}
#${DRIFT_PANEL_ID} .drift-k{flex:1;min-width:0;color:var(--scada-muted,#8fa4b8);font-size:11px}
#${DRIFT_PANEL_ID} .drift-v{color:var(--scada-cyan,#67ddd8);font-variant-numeric:tabular-nums;font-weight:500}
#${DRIFT_PANEL_ID} .drift-note{font-size:11px;line-height:1.6;padding:5px 8px;border-left:2px solid var(--scada-line,#2a3a48);
  background:var(--scada-panel-2,#16212b);border-radius:0 4px 4px 0}
#${DRIFT_PANEL_ID} .drift-note[data-tone="warn"]{border-left-color:var(--scada-amber,#e0a84e)}
#${DRIFT_PANEL_ID} .drift-note[data-tone="risk"]{border-left-color:var(--scada-red,#e06a6a)}
#${DRIFT_PANEL_ID} .drift-note[data-tone="ok"]{border-left-color:var(--scada-cyan,#67ddd8)}
#${DRIFT_PANEL_ID} .drift-verdict{font-size:11px;color:var(--scada-text,#dce7f2);line-height:1.6}
#${DRIFT_PANEL_ID} .drift-verdict[data-status="pass"]{color:var(--scada-cyan,#67ddd8)}
#${DRIFT_PANEL_ID} .drift-verdict[data-status="fail"]{color:var(--scada-red,#e06a6a)}
#${DRIFT_PANEL_ID} .drift-verdict[data-status="insufficient"]{color:var(--scada-amber,#e0a84e)}
#${DRIFT_PANEL_ID} .drift-basis{font-size:11px;color:var(--scada-muted,#8fa4b8);line-height:1.6}
#${DRIFT_PANEL_ID} .drift-basis[data-tone="warn"]{color:var(--scada-amber,#e0a84e)}
#${DRIFT_PANEL_ID} .drift-warn{margin:0;padding-left:15px;color:var(--scada-amber,#e0a84e);font-size:11px;line-height:1.6}
#${DRIFT_PANEL_ID} .drift-list{margin:0;padding-left:15px;font-size:11px;line-height:1.6;color:var(--scada-text,#dce7f2)}
#${DRIFT_PANEL_ID} .drift-list li[data-severity="critical"]{color:var(--scada-red,#e06a6a)}
#${DRIFT_PANEL_ID} .drift-list li[data-severity="warn"]{color:var(--scada-amber,#e0a84e)}
#${DRIFT_PANEL_ID} .drift-foot{display:flex;gap:6px;flex-wrap:wrap}
#${DRIFT_PANEL_ID} .drift-btn{border:1px solid var(--scada-line,#2a3a48);background:transparent;
  color:var(--scada-text,#dce7f2);border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer}
#${DRIFT_PANEL_ID} .drift-btn:hover{border-color:var(--scada-cyan,#67ddd8);color:var(--scada-cyan,#67ddd8)}
#${DRIFT_PANEL_ID} .drift-hint{font-size:11px;color:var(--scada-muted,#8fa4b8);white-space:pre-wrap;
  background:var(--scada-bg-input,#0e141e);border:1px solid var(--scada-line-soft,#2a3a4855);
  border-radius:4px;padding:6px 8px;display:none;max-height:120px;overflow:auto}
#${DRIFT_PANEL_ID} .drift-hint[data-show="1"]{display:block}
@media (max-width:1180px){#${DRIFT_PANEL_ID}{display:none}}
`;

function ensureStyle(doc) {
  if (!doc || !doc.getElementById) return;
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(style);
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

export function createDriftPanel({ doc = globalThis.document, onShowTemplate = () => '' } = {}) {
  if (!doc || !doc.body) return null;
  ensureStyle(doc);
  const old = doc.getElementById(DRIFT_PANEL_ID);
  if (old) old.remove();

  const root = el(doc, 'section');
  root.id = DRIFT_PANEL_ID;
  root.setAttribute('data-collapsed', '0');
  root.setAttribute('data-state', DRIFT_DATA_STATE.NO_MEASURED);
  root.setAttribute('aria-label', '厂商参数漂移监测');

  const head = el(doc, 'div', 'drift-head');
  const title = el(doc, 'div', 'drift-title', '厂商参数漂移监测');
  const toggle = el(doc, 'button', 'drift-toggle', '收起');
  toggle.type = 'button';
  toggle.addEventListener('click', () => {
    const collapsed = root.getAttribute('data-collapsed') === '1';
    root.setAttribute('data-collapsed', collapsed ? '0' : '1');
    toggle.textContent = collapsed ? '收起' : '展开';
  });
  head.appendChild(title);
  head.appendChild(toggle);

  const body = el(doc, 'div', 'drift-body');
  // 面板主体：由纯逻辑模块产出的 HTML 字符串（守卫可直接断言这段内容）。
  const content = el(doc, 'div', 'drift-content');
  const hint = el(doc, 'pre', 'drift-hint');
  hint.dataset.show = '0';
  const foot = el(doc, 'div', 'drift-foot');
  const templateBtn = el(doc, 'button', 'drift-btn', '样本格式');
  templateBtn.type = 'button';
  templateBtn.addEventListener('click', () => {
    const showing = hint.dataset.show === '1';
    if (showing) {
      hint.dataset.show = '0';
      return;
    }
    hint.textContent = String(onShowTemplate() || '');
    hint.dataset.show = '1';
  });
  foot.appendChild(templateBtn);

  body.appendChild(content);
  body.appendChild(foot);
  body.appendChild(hint);
  root.appendChild(head);
  root.appendChild(body);
  doc.body.appendChild(root);

  function update(report) {
    if (!report) return;
    root.setAttribute('data-state', report.dataState || '');
    content.innerHTML = renderDriftPanelHtml(report);
  }

  return { root, content, update, hint, destroy: () => root.remove() };
}
