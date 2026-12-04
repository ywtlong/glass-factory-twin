// U-20 产能与能耗核算面板(纯 DOM,零 THREE;由 src/cap-boot.js 旁路挂载)
// ---------------------------------------------------------------------------
// 为什么需要这块面板:src/simulation/capacity.js 与 energy-model.js 的 energyPerM2()
//   此前在产品侧**引用 0 次** —— 模型写好了、单测过了,运行时一行都不走(本项目反复
//   出现的"封闭孤岛"缺陷)。本面板是这两个模块的第一处产品侧消费点。
//
// 口径纪律(面板不得把两类证据混成一句话):
//   · **产能** = 厂商样本口径(VENDOR):厂商公布周期产能 × 装载率 65%,以及装机容量 ÷
//     工序单位电耗(铭牌上限参考)。都不是实测,必须逐行标注来源。
//   · **能耗强度** = 演示压缩口径(DEMO):演示把投料节奏压缩近 20 倍,演示口径与真实
//     折算口径**同时显示**;只有真实折算口径可与行业区间(3.63~4.39 kWh/m²)对标。
//   · 与 src/twin/operations-insight.js 的"运营瓶颈"**不互相覆盖**:那边是运行态等待
//     归因(状态机采样,演示观测),这边是静态设计能力(厂商样本)。两句话都写在面板里,
//     避免观众把"设计上限最紧的一段"误读成"此刻在排队的那一段"。
//
// 布局约束:只用 --scada-* 变量、不使用强制优先级(important)声明、不占用 #bottomdock /
//   #contextbar / #keyhintbar / #keyhelp;canvas 一律 width:100% + DPR + ResizeObserver
//   (本项目踩过"310px 栏 + overflow-x:hidden + 固定像素图元必然溢出"的坑)。

export const CAP_PANEL_ID = 'cap-panel';
export const CAP_STYLE_ID = 'cap-panel-style';

const CSS = `
#${CAP_PANEL_ID}{position:fixed;left:16px;bottom:386px;width:318px;max-width:calc(100vw - 32px);
  max-height:calc(100vh - 432px);z-index:23;display:flex;flex-direction:column;
  background:color-mix(in srgb,var(--scada-panel,#111820) 94%,transparent);
  border:1px solid var(--scada-line,#2a3a48);border-radius:10px;color:var(--scada-text,#dce7f2);
  font:12px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);overflow:hidden}
#${CAP_PANEL_ID} .cap-head{display:flex;align-items:center;gap:8px;padding:9px 12px;
  border-bottom:1px solid var(--scada-line,#2a3a48);background:var(--scada-panel-2,#16212b)}
#${CAP_PANEL_ID} .cap-title{font-size:13px;font-weight:500;flex:1}
#${CAP_PANEL_ID} .cap-basis{font-size:10px;color:var(--scada-amber,#e0a84e);border:1px solid currentColor;
  border-radius:999px;padding:1px 7px;white-space:nowrap}
#${CAP_PANEL_ID} .cap-toggle{border:0;background:transparent;color:var(--scada-muted,#8fa4b8);
  cursor:pointer;font-size:12px;padding:2px 4px}
#${CAP_PANEL_ID} .cap-scope{padding:3px 12px;font-size:10px;color:var(--scada-muted,#8fa4b8);
  border-bottom:1px solid var(--scada-line,#2a3a48);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${CAP_PANEL_ID} .cap-body{padding:4px 12px 3px;display:flex;flex-direction:column;gap:0;
  overflow-y:auto;overflow-x:hidden;line-height:1.26;flex:1 1 auto;min-height:0}
#${CAP_PANEL_ID} .cap-foot{flex:0 0 auto;padding:3px 12px 4px;display:flex;flex-direction:column;gap:1px;
  border-top:1px solid var(--scada-line,#2a3a48);background:var(--scada-panel-2,#16212b)}
#${CAP_PANEL_ID}[data-collapsed="1"] .cap-body,#${CAP_PANEL_ID}[data-collapsed="1"] .cap-foot,
#${CAP_PANEL_ID}[data-collapsed="1"] .cap-scope{display:none}
#${CAP_PANEL_ID} .cap-section{font-size:10px;color:var(--scada-muted,#8fa4b8);letter-spacing:.3px}
#${CAP_PANEL_ID} .cap-row{display:flex;align-items:baseline;gap:6px;min-width:0;flex-wrap:nowrap;white-space:nowrap}
#${CAP_PANEL_ID} .cap-name{flex:0 0 46px;color:var(--scada-text,#dce7f2)}
#${CAP_PANEL_ID} .cap-val{color:var(--scada-cyan,#67ddd8);font-variant-numeric:tabular-nums;white-space:nowrap}
#${CAP_PANEL_ID} .cap-val[data-warn="1"]{color:var(--scada-amber,#e0a84e)}
#${CAP_PANEL_ID} .cap-sub{flex:1;min-width:0;color:var(--scada-muted,#8fa4b8);font-size:11px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${CAP_PANEL_ID} .cap-canvas{display:block;width:100%;height:22px;flex:0 0 auto;margin-top:2px}
#${CAP_PANEL_ID} .cap-bn{font-size:11px;padding:2px 8px;border-left:2px solid var(--scada-cyan,#67ddd8);
  background:var(--scada-panel-2,#16212b);line-height:1.3}
#${CAP_PANEL_ID} .cap-bn[data-empty="1"]{border-left-color:var(--scada-amber,#e0a84e)}
#${CAP_PANEL_ID} .cap-bn-one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${CAP_PANEL_ID} .cap-note{font-size:9.5px;line-height:1.26;color:var(--scada-muted,#8fa4b8)}
#${CAP_PANEL_ID} .cap-note b{color:var(--scada-amber,#e0a84e);font-weight:500}
#${CAP_PANEL_ID} .cap-empty{color:var(--scada-muted,#8fa4b8);font-size:11px}
@media (max-height:760px){#${CAP_PANEL_ID}{max-height:calc(100vh - 430px)}}
@media (max-width:900px){#${CAP_PANEL_ID}{display:none}}

/* 2026-12-04 补:小视口(实测 1280×720)垂直空间放不下四个浮动面板。
   alignAbove() 量到可用高度不足时给根节点加 .cap-compact,面板退化成"摘要条":
   头部(含口径标签)+ 一行结论。**摘要条也把三档口径字样带在标签里**
   (厂商样本 / 演示压缩 / 静态设计能力),所以收起不等于隐藏口径披露。
   .cap-bn / .cap-bn-line 由 update() 写入 actual(见 renderBottleneck 的两界分支)。 */
#${CAP_PANEL_ID}.cap-compact .cap-scope,
#${CAP_PANEL_ID}.cap-compact .cap-body,
#${CAP_PANEL_ID}.cap-compact .cap-foot{display:none}
#${CAP_PANEL_ID} .cap-bn-line{display:none;padding:5px 12px 6px;font-size:11px;line-height:1.4;
  color:var(--scada-muted,#8fa4b8);border-top:1px solid var(--scada-line,#2a3a48);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${CAP_PANEL_ID} .cap-bn-line b{color:var(--scada-cyan,#67ddd8);font-weight:500}
#${CAP_PANEL_ID}.cap-compact .cap-bn-line{display:block}
/* 用户手动收起(data-collapsed=1)优先于自动摘要:此时一行结论也一起收起,
   只留头部 —— "用户按了收起"必须真的只剩标题栏,不能被自动摘要条顶回来。 */
#${CAP_PANEL_ID}[data-collapsed="1"] .cap-bn-line{display:none}
`;

/**
 * 面板骨架(静态文案)。**披露文案写在骨架里**而不是只在动态填充里:
 * 这样"面板有没有标注口径"可以被 node 守卫直接字符串断言(拿到骨架就能查)。
 */
export function capPanelSkeleton() {
  return `
    <div class="cap-head">
      <div class="cap-title">产能与能耗核算</div>
      <span class="cap-basis">厂商样本 · 演示压缩</span>
      <button class="cap-toggle" type="button">收起</button>
    </div>
    <div class="cap-scope">产能（厂商样本口径 VENDOR · 静态设计能力）</div>
    <div class="cap-body">
      <div data-role="capacity"><div class="cap-empty">等待厂商快照…</div></div>
      <div class="cap-bn" data-role="bottleneck">—</div>
      <div data-role="intensity"><div class="cap-empty">等待能耗采样…</div></div>
      <canvas class="cap-canvas" data-role="canvas" aria-label="各工序产能对比"></canvas>
    </div>
    <div class="cap-foot">
      <div class="cap-note" data-role="noteCapacity"></div>
      <div class="cap-note" data-role="noteEnergy"></div>
      <div class="cap-note" data-role="noteCross"></div>
    </div>
    <div class="cap-bn-line" data-role="compactLine"></div>`;
}

/**
 * 三句披露文案(纯函数,node 可测)。
 * @param {object} p
 * @param {number} p.loadingRatio  装载率(厂商给定条件,如 0.65)
 * @param {number} p.demoTimeScale 演示时间压缩比(必填,如 18.2)
 * @param {number[]} p.industryRange 行业参考区间 kWh/㎡
 */
export function disclosureText({ loadingRatio, demoTimeScale, industryRange, energyRanges = [] }) {
  const pct = Math.round(loadingRatio * 100);
  const rangeText = energyRanges.length > 0
    ? `单位电耗区间（节能审查意见）：${energyRanges.map((r) => `${r.label} ${r.min}~${r.max}`).join(' / ')} kWh/㎡。`
    : '';
  return {
    // 三句都控制在 ~2 行内:披露必须**常驻可见**,而不是"要滚动才看得到"
    capacity: `产能口径 <b>厂商样本（VENDOR）</b>：周期产能 × 装载率 ${pct}% 与 装机 ÷ 单位电耗，推算值非实测；`
      + `工序单位电耗区间 ${energyRanges.map((r) => `${r.label} ${r.min}~${r.max}`).join('/')}（节能审查意见）。`,
    energy: `能耗口径 <b>演示压缩（DEMO）</b>：演示 1:${demoTimeScale}（1 s ≈ 真实 ${demoTimeScale} s），`
      + `仅真实折算值可对标行业 ${industryRange[0]}~${industryRange[1]} kWh/㎡。`,
    cross: '口径对照 <b>静态设计能力 vs 运行态等待</b>：左上「运营洞察」按等待归因排瓶颈，与本面板'
      + '（厂商样本推算）不互相覆盖；同一工序两处居首 ⇒ 设计侧与运行侧互证。',
  };
}

function ensureStyle(doc) {
  if (!doc || !doc.getElementById) return;
  if (doc.getElementById(CAP_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = CAP_STYLE_ID;
  style.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(style);
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

function readVar(doc, name, fallback) {
  try {
    const v = doc.documentElement && globalThis.getComputedStyle
      ? globalThis.getComputedStyle(doc.documentElement).getPropertyValue(name).trim()
      : '';
    return v || fallback;
  } catch { return fallback; }
}

const fmt = (v, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits) : '—');

/**
 * 产能柱状图数据归一(纯函数,便于 node 断言:不合格值必须被剔除而不是画成 0 高柱)。
 * 返回 [{ id, label, cycle, power, warn }],cycle/power 为 null 表示该路径不可算。
 */
export function chartBars(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    cycle: Number.isFinite(r.cycleM2H) && r.cycleM2H > 0 ? r.cycleM2H : null,
    power: Number.isFinite(r.powerM2H) && r.powerM2H > 0 ? r.powerM2H : null,
    warn: r.consistent === false,
  }));
}

export function createCapPanel({ doc = globalThis.document } = {}) {
  if (!doc || !doc.body) return null;
  ensureStyle(doc);
  const old = doc.getElementById(CAP_PANEL_ID);
  if (old) old.remove();

  const root = el(doc, 'section');
  root.id = CAP_PANEL_ID;
  root.setAttribute('data-collapsed', '0');
  root.setAttribute('aria-label', '产能与能耗核算');
  root.innerHTML = capPanelSkeleton();
  doc.body.appendChild(root);

  const $ = (role) => root.querySelector(`[data-role="${role}"]`);
  const body = root.querySelector('.cap-body');
  const toggle = root.querySelector('.cap-toggle');
  const canvas = $('canvas');
  const capacityBox = $('capacity');
  const intensityBox = $('intensity');
  const bnBox = $('bottleneck');
  const noteCapacity = $('noteCapacity');
  const noteEnergy = $('noteEnergy');
  const noteCross = $('noteCross');
  const compactLine = $('compactLine');

  toggle.addEventListener('click', () => {
    const collapsed = root.getAttribute('data-collapsed') === '1';
    root.setAttribute('data-collapsed', collapsed ? '0' : '1');
    toggle.textContent = collapsed ? '收起' : '展开';
  });
  let last = { rows: [], bottleneck: null, energy: null, loadingRatio: 0.65, demoTimeScale: 1, industryRange: [3.63, 4.39] };

  function drawChart() {
    if (!canvas || !body) return;
    const cssW = Math.max(80, Math.round(canvas.clientWidth || body.clientWidth || 0));
    // 高度以 CSS 为准(canvas 只占 26px):写死 30 会让背存与显示高度不一致,
    //   标签会被拉出可视区(实测在 296px 面板里被页脚边框切掉半行)。
    const cssH = Math.max(18, Math.round(canvas.clientHeight || 26));
    const dpr = Math.max(1, Math.min(3, Number(globalThis.devicePixelRatio) || 1));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const bars = chartBars(last.rows).filter((b) => b.cycle != null || b.power != null);
    const line = readVar(doc, '--scada-line', '#2a3a48');
    const cyan = readVar(doc, '--scada-cyan', '#67ddd8');
    const amber = readVar(doc, '--scada-amber', '#e0a84e');
    const muted = readVar(doc, '--scada-muted', '#8fa4b8');
    // 单行紧凑布局:**品类标签画在条的上方一行**(y≈8),条从 y=12 画到 baseY。
    //   原来的"标签画在轴线下方"在 26px 高度里会被裁掉,只剩半截字。
    const baseY = cssH - 2;
    const plotTop = 12;
    const plotH = baseY - plotTop;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, baseY + 0.5);
    ctx.lineTo(cssW, baseY + 0.5);
    ctx.stroke();

    ctx.font = '9px "Microsoft YaHei", sans-serif';
    if (bars.length === 0) {
      ctx.fillStyle = muted;
      ctx.textAlign = 'left';
      ctx.fillText('无可比产能数据', 2, Math.round(cssH / 2) + 3);
      return;
    }
    const max = Math.max(...bars.flatMap((b) => [b.cycle || 0, b.power || 0]), 1);
    const slot = cssW / bars.length;
    const barW = Math.min(18, Math.max(5, slot / 5));
    bars.forEach((b, i) => {
      const cx = slot * (i + 0.5);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.fillText(b.label, Math.round(cx), 8);
      const pairs = [[b.cycle, cyan, -barW / 2 - 1], [b.power, amber, 1]];
      for (const [v, color, dx] of pairs) {
        if (v == null) continue;
        const bh = Math.max(1, Math.round((v / max) * plotH));
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(cx + dx), baseY - bh, Math.round(barW), bh);
      }
    });
    ctx.textAlign = 'left';
  }

  let ro = null;
  if (typeof globalThis.ResizeObserver === 'function' && body) {
    ro = new globalThis.ResizeObserver(() => drawChart());
    ro.observe(body);
  }
  // 视口变化必须重算 bottom / maxHeight / 收起态 —— 只重画 canvas 是不够的:
  //   1280×720 → 1280×1000 时可用高度从 204 涨到 484,面板本该退出摘要,
  //   但旧实现 resize 只调 drawChart ⇒ 面板一直停在摘要态(2026-12-04 探针 ⑤ 抓到)。
  const onResize = () => { alignAbove('dt-ops-panel'); drawChart(); };
  doc.defaultView?.addEventListener?.('resize', onResize);

  function renderCapacity(rows) {
    capacityBox.textContent = '';
    const list = Array.isArray(rows) ? rows : [];
    if (list.length === 0) {
      capacityBox.appendChild(el(doc, 'div', 'cap-empty', '无厂商记录'));
      return;
    }
    for (const r of list) {
      const row = el(doc, 'div', 'cap-row');
      row.title = `${r.label}：${r.detail || ''}`; // 单行省略时鼠标可查全文(不牺牲可读性)
      row.appendChild(el(doc, 'span', 'cap-name', r.label));
      const val = el(doc, 'span', 'cap-val', r.headline);
      if (r.warn) val.dataset.warn = '1';
      row.appendChild(val);
      row.appendChild(el(doc, 'span', 'cap-sub', r.detail || ''));
      capacityBox.appendChild(row);
    }
  }

  function renderIntensity(e) {
    intensityBox.textContent = '';
    if (!e) {
      intensityBox.appendChild(el(doc, 'div', 'cap-empty', '无可算能耗样本'));
      return;
    }
    const add = (name, value, detail, warn) => {
      const row = el(doc, 'div', 'cap-row');
      row.title = `${name}：${value}${detail ? `（${detail}）` : ''}`; // 省略号截断后仍可悬停查全文
      row.appendChild(el(doc, 'span', 'cap-name', name));
      const val = el(doc, 'span', 'cap-val', value);
      if (warn) val.dataset.warn = '1';
      row.appendChild(val);
      row.appendChild(el(doc, 'span', 'cap-sub', detail || ''));
      intensityBox.appendChild(row);
    };
    if (!(e.areaM2 > 0)) {
      // 无产出时**不写 0**:0 会被读成"能效极好",事实是"还没有分母"
      add('能耗', '—', `无成品产出（累计 ${fmt(e.kwh, 1)} kWh ÷ 0 ㎡），不做外推`, true);
      return;
    }
    // 一行内同时给出「演示→真实」与「行业对标」判定:面板只有 130px 数据区,
    //   拆成两行会把对标判定挤到页脚下面(实测被页脚边框切一半,像渲染错位)。
    //   偏差数值仍在 __CAPACITY__.energy.industry.deviation 里,面板只给方向+区间。
    const rel = e.industry.relation === 'inside' ? '落在' : (e.industry.relation === 'below' ? '低于' : '高于');
    add('能耗', `${fmt(e.demoBasis, 3)} → ${fmt(e.realBasis, 3)}`,
      `kWh/㎡ ×${e.scale} · ${rel}行业`, !e.industry.inRange);
    // 行内只留方向,区间/偏差放进悬停标题 —— 294px 宽放不下三段数字,硬塞会被省略号吃掉
    const row = intensityBox.lastChild;
    if (row) {
      row.title = `能耗：演示 ${fmt(e.demoBasis, 3)} → 真实折算 ${fmt(e.realBasis, 3)} kWh/㎡`
        + `（× ${e.scale}，仅真实折算值可对标行业）· 行业参考区间 ${e.industry.range[0]}~${e.industry.range[1]}`
        + ` kWh/㎡，${rel}区间，偏差 ${fmt(e.industry.deviation, 3)}`;
    }
  }

  function renderBottleneck(bn) {
    bnBox.textContent = '';
    if (!compactLine) return;
    if (!bn || !bn.category) {
      bnBox.dataset.empty = '1';
      const reason = bn && bn.reason ? bn.reason : '无可用产能数据，不臆造瓶颈';
      bnBox.textContent = reason;
      // 收起态:一行结论 —— 不得因此变成"没有产能信息"(空集合默认通过的反面)
      compactLine.textContent = `瓶颈：不可判定 — ${reason}`;
      return;
    }
    bnBox.dataset.empty = '0';
    const reasonText = bn.reason || '钢化为全线必经工序 ⇒ 其产能即全厂产能上限';
    // 单行瓶颈:数据区只有 ~130px,两行会把能耗读数挤到页脚下面。
    //   归因全文进 title(悬停可查),行内保留"最紧 + 必经工序⇒全厂上限"。
    const line = el(doc, 'div', 'cap-bn-one',
      `${bn.category}：${fmt(bn.m2PerH, 1)} ㎡/h（设计能力最紧·必经工序⇒全厂上限）`);
    line.title = `${bn.category}：${fmt(bn.m2PerH, 1)} ㎡/h（设计能力最紧）— ${reasonText}`;
    bnBox.appendChild(line);
    compactLine.textContent = '';
    compactLine.appendChild(el(doc, 'b', null, `${bn.category} ${fmt(bn.m2PerH, 1)} ㎡/h（设计能力最紧，厂商样本）`));
  }

  // 与「运营洞察」面板(base 高随内容变化,310~340px 不等)垂直对齐:按它的真实高度算自己的
  //   bottom,而不是写死 386px —— 写死必然在某一刻重叠(本项目踩过"固定像素锚定"的坑)。
  //
  // 2026-12-04 补(真机缺陷):上一步只保证"不重叠",没保证"不溢出视口"。
  //   1280×720 实测:dt-ops 底边 176 + 高 310 ⇒ cap 需要 bottom≈496、自身高 380
  //   ⇒ top = 720−496−380 = **−156px**,整个面板飞出屏幕上方。四个面板在 720p 下
  //   **垂直空间根本放不下**,这不是微调能解决的。
  //   正解 = 承认容量约束:空间不足时把面板**收成摘要条**(只留标题+一行结论),
  //   而不是让它外溢。但"空间不足"的判据在 2026-12-04 第二轮被改写过一次:
  //
  //     · 第一版:avail < 展开态实测高度 ⇒ 收起。实测 1440×810 卡在 294 vs 293,
  //       锚点面板(运营洞察)长高 8px 就整块收成一行 —— 真机截图里来回抖,
  //       而且"收回一行"比"数据区多一条滚动条"损失大得多(能耗读数直接看不见)。
  //     · 现行版:.cap-foot 改成 flex:0 0 auto 常驻、只有 .cap-body 内部滚动之后,
  //       内容略高不再是收起理由 —— 只要求"头部 + 常驻页脚 + 一行数据"放得下,
  //       缺的部分由数据区自己滚。
  //   两个固定带的高度用 offsetHeight **实测**(改文案后阈值自动跟着走,不写死常数);
  //   BODY_MIN_H 是"还值得展开"的数据区下限。
  //
  //   实证(2026-12-04 复测,锚点为 dt-ops 顶边,avail = anchorTop − 22):
  //     1280×720  anchorTop≈226 ⇒ avail≈204 < 222 ⇒ 摘要条(小视口兜底)
  //     1440×810  anchorTop≈316 ⇒ avail≈294 ≥ 222 ⇒ 展开(数据区 294−32−106≈156)
  //     1920×1080 anchorTop≈316 ⇒ avail≈584          ⇒ 展开
  const BODY_MIN_H = 90;
  const MIN_RENDER_H = 96;                  // 摘要条(标题栏 + 一行结论)的最低可读高度
  let lastBottom = null;
  let lastMaxH = null;
  let compacted = false;

  function setCompact(on) {
    if (on === compacted) return;
    compacted = on;
    if (root.classList) root.classList.toggle('cap-compact', compacted);
    // 自动摘要与用户手动展开是两回事,分开记:探针要能分辨"系统收的"与"人收的"
    root.setAttribute('data-auto-compact', compacted ? '1' : '0');
  }
  function alignAbove(anchorId) {
    if (!root || !doc.getElementById) return;
    const anchor = doc.getElementById(anchorId);
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    if (!rect || rect.top <= 0) return;
    const vh = Number(globalThis.innerHeight) || 0;
    if (vh <= 0) return;
    const bottom = Math.max(72, Math.round(vh - rect.top + 10));
    const avail = vh - bottom - 12;           // 面板可用的垂直空间
    // 可用高度装不下"头部 + 常驻页脚 + 90px 数据区"时才收成摘要条:
    //   页脚已改成 flex:0 0 auto 常驻、只有 .cap-body 内部滚动,
    //   所以内容略高只表现为数据区一条滚动条,披露与结论都还在(且不会被裁)。
    //   旧写法 avail < 展开态实测高度 在 1440×810 卡在边界(294 vs 293),
    //   锚点面板长高 8px 就整块收成一行 —— 真机截图里来回抖,是我实测抓到的。
    //   两个固定带按真机 offsetHeight 量,不写死常数(改文案后阈值自动跟着走)。
    const headH = Math.round((root.querySelector('.cap-head') || {}).offsetHeight || 32);
    const footH = Math.round((root.querySelector('.cap-foot') || {}).offsetHeight || 100);
    const compactNeed = headH + footH + BODY_MIN_H;
    setCompact(avail < compactNeed);
    // 展开态 maxHeight 取"可用高度",超出部分在 .cap-body 内部滚动(页脚 flex:0 0 auto 常驻);
    //   摘要态 maxHeight 取 MIN_RENDER_H —— 摘要条本身只有一行,不会撑破。
    const maxH = compacted ? MIN_RENDER_H : avail;
    if (bottom === lastBottom && maxH === lastMaxH) return; // 值没变就不写样式,避免每秒触发布局
    lastBottom = bottom;
    lastMaxH = maxH;
    root.style.bottom = `${bottom}px`;
    root.style.maxHeight = `${maxH}px`;
    drawChart();
  }

  function update(data) {
    if (!data) return;
    last = { ...last, ...data };
    // 顺序很重要:先渲染内容 → 再量"展开要多高" → 再决定收不收。
    //   反过来会拿上一次(或骨架)的高度做判断,首帧必然判错。
    const d = disclosureText({
      loadingRatio: last.loadingRatio,
      demoTimeScale: last.demoTimeScale,
      industryRange: last.industryRange,
      energyRanges: last.energyRanges || [],
    });
    noteCapacity.innerHTML = d.capacity;
    noteEnergy.innerHTML = d.energy;
    noteCross.innerHTML = d.cross;
    renderCapacity(last.rows);
    renderIntensity(last.energy);
    renderBottleneck(last.bottleneck);
    alignAbove('dt-ops-panel');
    drawChart();
  }

  return {
    root,
    update,
    drawChart,
    // 供探针读取"当前是不是系统自动收起的"(用户手动收起另有 data-collapsed)
    isAutoCompact: () => compacted,
    destroy: () => {
      if (ro) ro.disconnect();
      doc.defaultView?.removeEventListener?.('resize', onResize);
      root.remove();
    },
  };
}
