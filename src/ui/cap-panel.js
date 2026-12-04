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
#${CAP_PANEL_ID} .cap-body{padding:7px 12px 9px;display:flex;flex-direction:column;gap:2px;
  overflow-y:auto;overflow-x:hidden;line-height:1.4}
#${CAP_PANEL_ID}[data-collapsed="1"] .cap-body{display:none}
#${CAP_PANEL_ID} .cap-section{font-size:10.5px;color:var(--scada-muted,#8fa4b8);letter-spacing:.3px;margin-top:1px}
#${CAP_PANEL_ID} .cap-row{display:flex;align-items:baseline;gap:6px;min-width:0}
#${CAP_PANEL_ID} .cap-name{flex:0 0 52px;color:var(--scada-text,#dce7f2)}
#${CAP_PANEL_ID} .cap-val{color:var(--scada-cyan,#67ddd8);font-variant-numeric:tabular-nums}
#${CAP_PANEL_ID} .cap-val[data-warn="1"]{color:var(--scada-amber,#e0a84e)}
#${CAP_PANEL_ID} .cap-sub{flex:1;min-width:0;color:var(--scada-muted,#8fa4b8);font-size:11px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${CAP_PANEL_ID} .cap-canvas{display:block;width:100%;height:38px}
#${CAP_PANEL_ID} .cap-bn{font-size:11px;padding:4px 8px;border-left:2px solid var(--scada-cyan,#67ddd8);
  background:var(--scada-panel-2,#16212b)}
#${CAP_PANEL_ID} .cap-bn[data-empty="1"]{border-left-color:var(--scada-amber,#e0a84e)}
#${CAP_PANEL_ID} .cap-note{font-size:9.5px;line-height:1.4;color:var(--scada-muted,#8fa4b8)}
#${CAP_PANEL_ID} .cap-note b{color:var(--scada-amber,#e0a84e);font-weight:500}
#${CAP_PANEL_ID} .cap-empty{color:var(--scada-muted,#8fa4b8);font-size:11px}
@media (max-height:760px){#${CAP_PANEL_ID}{max-height:calc(100vh - 430px)}}
@media (max-width:900px){#${CAP_PANEL_ID}{display:none}}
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
    <div class="cap-body">
      <div class="cap-section">产能（厂商样本口径 VENDOR · 静态设计能力）</div>
      <div data-role="capacity"><div class="cap-empty">等待厂商快照…</div></div>
      <canvas class="cap-canvas" data-role="canvas" aria-label="各工序产能对比"></canvas>
      <div class="cap-bn" data-role="bottleneck">—</div>
      <div data-role="intensity"><div class="cap-empty">等待能耗采样…</div></div>
      <div class="cap-note" data-role="noteCapacity"></div>
      <div class="cap-note" data-role="noteEnergy"></div>
      <div class="cap-note" data-role="noteCross"></div>
    </div>`;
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
    capacity: `产能口径 <b>厂商样本（VENDOR）</b>：周期产能 × 装载率 ${pct}% 与 装机 ÷ 单位电耗，均为推算值、非实测。${rangeText}`,
    energy: `能耗口径 <b>演示压缩（DEMO）</b>：演示 1:${demoTimeScale}（1 s ≈ 真实 ${demoTimeScale} s），演示与真实折算同时给出；仅真实值可与行业 ${industryRange[0]}~${industryRange[1]} kWh/㎡ 对标。`,
    cross: '口径对照：本面板瓶颈 = <b>静态设计能力</b>（厂商样本，哪一段设计能力最紧；钢化为全线必经 ⇒ 全厂上限）；'
      + '左上「运营洞察」瓶颈 = <b>运行态等待归因</b>（演示观测，此刻谁在等）。两者不互相覆盖、不互相否证；'
      + '同一工序两处同时居首 ⇒ 设计侧与运行侧互证。',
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

  toggle.addEventListener('click', () => {
    const collapsed = root.getAttribute('data-collapsed') === '1';
    root.setAttribute('data-collapsed', collapsed ? '0' : '1');
    toggle.textContent = collapsed ? '收起' : '展开';
  });

  let last = { rows: [], bottleneck: null, energy: null, loadingRatio: 0.65, demoTimeScale: 1, industryRange: [3.63, 4.39] };

  function drawChart() {
    if (!canvas || !body) return;
    const cssW = Math.max(80, Math.round(canvas.clientWidth || body.clientWidth || 0));
    const cssH = 38;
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
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cssH - 12.5);
    ctx.lineTo(cssW, cssH - 12.5);
    ctx.stroke();

    if (bars.length === 0) {
      ctx.fillStyle = muted;
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.fillText('无可比产能数据', 4, 26);
      return;
    }
    const max = Math.max(...bars.flatMap((b) => [b.cycle || 0, b.power || 0]), 1);
    const slot = cssW / bars.length;
    const barW = Math.min(18, Math.max(6, slot / 4));
    const baseY = cssH - 13;
    const plotH = cssH - 20;
    bars.forEach((b, i) => {
      const cx = slot * (i + 0.5);
      const pairs = [[b.cycle, cyan, -barW / 2 - 1], [b.power, amber, 1]];
      for (const [v, color, dx] of pairs) {
        if (v == null) continue;
        const bh = Math.max(1, Math.round((v / max) * plotH));
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(cx + dx), baseY - bh, Math.round(barW), bh);
      }
      ctx.fillStyle = muted;
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, cx, cssH - 2);
      ctx.textAlign = 'start';
    });
  }

  let ro = null;
  if (typeof globalThis.ResizeObserver === 'function' && body) {
    ro = new globalThis.ResizeObserver(() => drawChart());
    ro.observe(body);
  }
  doc.defaultView?.addEventListener?.('resize', drawChart);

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
      add('演示口径', '—', `无成品产出（累计 ${fmt(e.kwh, 1)} kWh ÷ 0 ㎡）`, true);
      add('真实折算', '—', '不做无意义外推', true);
      return;
    }
    add('演示口径', `${fmt(e.demoBasis, 3)} kWh/㎡`, `${fmt(e.kwh, 1)} kWh ÷ ${fmt(e.areaM2, 1)} ㎡（不可对标行业）`);
    add('真实折算', `${fmt(e.realBasis, 3)} kWh/㎡`, `= 演示 × ${e.scale}`);
    const rel = e.industry.relation === 'inside' ? '落在' : (e.industry.relation === 'below' ? '低于' : '高于');
    add('行业对标', e.industry.inRange ? '区间内' : `偏差 ${fmt(e.industry.deviation, 3)}`,
      `${rel}行业区间 ${e.industry.range[0]}~${e.industry.range[1]} kWh/㎡`, !e.industry.inRange);
  }

  function renderBottleneck(bn) {
    bnBox.textContent = '';
    if (!bn || !bn.category) {
      bnBox.dataset.empty = '1';
      bnBox.textContent = bn && bn.reason ? bn.reason : '无可用产能数据，不臆造瓶颈';
      return;
    }
    bnBox.dataset.empty = '0';
    bnBox.appendChild(el(doc, 'div', null, `${bn.category}：${fmt(bn.m2PerH, 1)} ㎡/h（设计能力最紧）`));
    bnBox.appendChild(el(doc, 'div', 'cap-sub', bn.reason || '钢化为全线必经工序 ⇒ 其产能即全厂产能上限'));
  }

  // 与「运营洞察」面板(base 高随内容变化,310~340px 不等)垂直对齐:按它的真实高度算自己的
  //   bottom,而不是写死 386px —— 写死必然在某一刻重叠(本项目踩过"固定像素锚定"的坑)。
  let lastBottom = null;
  function alignAbove(anchorId) {
    if (!root || !doc.getElementById) return;
    const anchor = doc.getElementById(anchorId);
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    if (!rect || rect.top <= 0) return;
    const vh = Number(globalThis.innerHeight) || 0;
    if (vh <= 0) return;
    const bottom = Math.max(72, Math.round(vh - rect.top + 10));
    const maxH = Math.max(200, vh - bottom - 12);
    if (bottom === lastBottom) return; // 值没变就不写样式,避免每秒触发一轮布局
    lastBottom = bottom;
    root.style.bottom = `${bottom}px`;
    root.style.maxHeight = `${maxH}px`;
    drawChart();
  }

  function update(data) {
    if (!data) return;
    last = { ...last, ...data };
    alignAbove('dt-ops-panel');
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
    drawChart();
  }

  return {
    root,
    update,
    drawChart,
    destroy: () => {
      if (ro) ro.disconnect();
      doc.defaultView?.removeEventListener?.('resize', drawChart);
      root.remove();
    },
  };
}
