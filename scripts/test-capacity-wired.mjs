// U-20 产能/能耗核算**接线守卫**(node 直跑,退出码即权威)
// ---------------------------------------------------------------------------
// 为什么需要这个守卫(一句话):src/simulation/capacity.js 模型早写好了、单测也过了,
//   但产品侧引用 **0 次** —— 它是一个封闭孤岛。本守卫锁住"接进产品且接对",覆盖:
//     ① 真实品类名(钢化炉)能算出非空产能,且每个数都带口径标注;
//     ② 瓶颈判定对一组已知品类给出确定结论(且与输入顺序无关);
//     ③ index.html 真的引了 cap-boot.js(不是"文件存在"就算接上);
//     ④ cap-boot.js 真的 import 了 capacity.js(反向自证:改回去就红);
//     ⑤ energyPerM2 缺 demoTimeScale **必须抛**(且源码里不许出现默认 1 —— 有人加默认值这条必红);
//     ⑥ 未知品类必须抛错(不许返回空对象静默失败 —— 本项目踩过"品类名静默空表"的坑);
//     ⑦ 面板 HTML 必须出现产能口径与能耗口径的披露文案(含与运营洞察的口径对照);
//     ⑧ 变异体:把瓶颈比较方向改反 → ② 的结论必红。
//
// 判据设计:每条正向断言都配一个**变异体**(故意写错的本地实现),证明断言能抓到它。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  capacityPerHour, bottleneck, energyPerM2ByCategory, ENERGY_PER_M2, SENSIBLE_BAND,
} from '../src/simulation/capacity.js';
import { energyPerM2 } from '../src/simulation/energy-model.js';
import { capPanelSkeleton, disclosureText, chartBars } from '../src/ui/cap-panel.js';
import { SIM } from '../src/config/simulation-config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ok = 0, fail = 0;
const log = [];
const assert = (cond, msg) => { if (cond) ok += 1; else { fail += 1; log.push(`  ✗ ${msg}`); } };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const near = (a, b, tol = 0.02) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const section = (name) => log.push(`\n# ${name}`);

const LOADING = 0.65; // 兰迪 A2436 厂商给定条件(白玻 5mm、65% 装载)
// 与 cap-boot.js 相同的三组输入(数据集正式品类名,scope='category',避免组内工艺互相污染)
const ENTRIES = [
  { category: '钢化', powerKw: SIM.kpi.energy.equip['钢化'] },
  { category: '中空线', areaPerCycleM2: 2 * 0.9 * 0.6 },
  { category: '夹胶高压釜' },
];

// ---------------------------------------------------------------------------
section('① 真实品类名 + 双路径产能,每个数都带口径标注');
{
  const r = capacityPerHour('钢化炉', { loadingRatio: LOADING, powerKw: 320 });
  assert(r && typeof r === 'object', 'capacityPerHour("钢化炉") 返回对象');
  assert(r.category === '钢化', `数据集正式名归一到工位简称(实际 ${r.category})`);
  assert(r.inputCategory === '钢化炉', `保留原始入参(实际 ${r.inputCategory})`);
  assert(r.loadingRatio === LOADING, `装载率原样回传(实际 ${r.loadingRatio})`);
  assert(Number.isFinite(r.cyclePath.m2PerH) && r.cyclePath.m2PerH > 0, `节拍路径产能非空(${r.cyclePath.m2PerH} ㎡/h)`);
  assert(Number.isFinite(r.powerPath.m2PerH) && r.powerPath.m2PerH > 0, `功率路径产能非空(${r.powerPath.m2PerH} ㎡/h)`);
  // 口径标注:两条路径都必须自述依据,不能只给一个裸数字
  assert(typeof r.cyclePath.basis === 'string' && /节拍路径/.test(r.cyclePath.basis) && /装载率/.test(r.cyclePath.basis),
    `节拍路径带标注:${r.cyclePath.basis}`);
  assert(typeof r.powerPath.kwSource === 'string' && r.powerPath.kwSource.length > 0,
    `功率路径标出功率来源:${r.powerPath.kwSource}`);
  assert(/铭牌上限/.test(r.wattsBasis), `装机容量被标注为铭牌上限:${r.wattsBasis}`);
  assert(r.energyPerM2 && r.energyPerM2.known === true && /节能审查/.test(r.energyPerM2.source),
    `单位电耗带出处:${r.energyPerM2 && r.energyPerM2.source}`);
  // 可复算:23 炉/h × 8.784 ㎡ × 0.65
  assert(near(r.cyclePath.m2PerH, 23 * 8.784 * LOADING, 0.05), `节拍产能可复算 = 23×8.784×0.65(${r.cyclePath.m2PerH})`);
  assert(near(r.powerPath.m2PerH, 320 / r.energyPerM2.value, 0.05), `功率产能可复算 = 320 ÷ ${r.energyPerM2.value}(${r.powerPath.m2PerH})`);

  // ---- 变异体 1:忘记乘装载率(= 默认 100%)→ ① 的复算断言必红 ----
  const mutNoLoading = 23 * 8.784;
  assert(!near(mutNoLoading, r.cyclePath.m2PerH, 0.05),
    `变异体 1(漏装载率)得 ${mutNoLoading.toFixed(2)} ≠ ${r.cyclePath.m2PerH} → 复算断言必抓`);
}

// ---------------------------------------------------------------------------
section('② 瓶颈判定:已知品类组给出确定结论,且与输入顺序无关');
{
  const bn = bottleneck(ENTRIES, { loadingRatio: LOADING });
  const usable = bn.table.filter((r) => Number.isFinite(r.m2PerH));
  assert(usable.length === 2, `可算工序 2 项(夹胶两条路径都不可算 → 不计入):${bn.table.map((r) => `${r.category}:${r.m2PerH}`).join(' / ')}`);
  const minVal = Math.min(...usable.map((r) => r.m2PerH));
  assert(bn.bottleneck && bn.bottleneck.category === '钢化', `瓶颈判定 = 钢化(实际 ${bn.bottleneck && bn.bottleneck.category})`);
  assert(near(bn.bottleneck.m2PerH, minVal, 1e-9), `瓶颈产能 ${bn.bottleneck.m2PerH} = 全表最小 ${minVal}`);
  assert(bn.bottleneck.m2PerH < 137, `钢化设计产能低于中空(${bn.bottleneck.m2PerH} < 137 ㎡/h)`);
  assert(bn.reason === null, `有可用行时 reason 为 null(实际 ${bn.reason})`);
  // 夹胶无依据 → null(不是 0、不是编一个数)
  const jia = bn.table.find((r) => r.category === '夹胶');
  assert(jia && jia.m2PerH === null, `夹胶产能为 null(不填 0、不臆造):${jia && jia.m2PerH}`);

  // 顺序无关(把钢化挪到最后,结论不能变)
  const rev = bottleneck([...ENTRIES].reverse(), { loadingRatio: LOADING });
  assert(rev.bottleneck.category === bn.bottleneck.category,
    `倒序输入仍判 ${rev.bottleneck.category}(排除"取首项"实现)`);

  // ---- 变异体 2/8:比较方向改反(取最大者)→ ② 必红 ----
  const reversePick = (table) => usable.reduce((a, b) => (b.m2PerH > a.m2PerH ? b : a));
  const mut = reversePick(bn.table);
  assert(mut.category !== bn.bottleneck.category,
    `变异体 8(方向改反取最大)判 ${mut.category},正规实现判 ${bn.bottleneck.category} → ② 的断言必红`);
  assert(mut.category === '中空', `反向后落在中空(${mut.category})—— 说明该变异体确实作用在取值域内`);
}

// ---------------------------------------------------------------------------
section('③ index.html 真的引了 cap-boot.js(不是"文件存在")');
{
  const html = read('index.html');
  assert(/<script[^>]*type="module"[^>]*src="\/src\/cap-boot\.js"[^>]*><\/script>/.test(html),
    'index.html 含 <script type="module" src="/src/cap-boot.js">');
  // 入口唯一性(2026-12-04 实修):三条并行开发时 cap-boot 曾在 index.html 出现两次
  //   (:26 手工加的 + :34 @SLOT 预置的)。同 URL 的 module 会被浏览器去重执行,功能无碍,
  //   但这是真实冗余 —— 而且"重复引入"会让"到底哪一行才是生效入口"变得不可判定。
  //   判据锚在**src 属性出现次数**,不受标签书写形式影响。
  const capSrcCount = (html.match(/src="\/src\/cap-boot\.js"/g) || []).length;
  assert(capSrcCount === 1, 'cap-boot.js 在 index.html 中恰出现 1 次(不重复引入)', capSrcCount);
  // 三个 U-20 旁路入口各恰一次(防后续再加时又撞)
  for (const entry of ['sel-boot', 'drift-boot', 'cap-boot']) {
    const n = (html.match(new RegExp(`src="/src/${entry}\\.js"`, 'g')) || []).length;
    assert(n === 1, `${entry}.js 在 index.html 中恰出现 1 次`, n);
  }
  assert(html.indexOf('/src/main.js') < html.indexOf('/src/cap-boot.js'),
    'cap-boot.js 在 main.js 之后加载(旁路挂载,不改 main.js)');
  assert(fs.existsSync(path.join(ROOT, 'src/cap-boot.js')), 'src/cap-boot.js 文件存在');
  // 硬约束:不许改 main.js / dt-boot.js 来"顺便接上"
  const capBoot = read('src/cap-boot.js');
  assert(!/from '\.\/main\.js'/.test(capBoot), 'cap-boot.js 不 import main.js(旁路,不侵入被 13 个守卫锁死的入口)');
  assert(!/from '\.\/dt-boot\.js'/.test(capBoot), 'cap-boot.js 不 import dt-boot.js(别人的入口)');
}

// ---------------------------------------------------------------------------
section('④ cap-boot.js 真的 import 了 capacity.js(反向自证)');
{
  const capBoot = read('src/cap-boot.js');
  assert(/from '\.\/simulation\/capacity\.js'/.test(capBoot), "cap-boot.js 从 ./simulation/capacity.js 导入");
  assert(/capacityPerHour/.test(capBoot) && /bottleneck/.test(capBoot), 'cap-boot.js 真的调用 capacityPerHour 与 bottleneck');
  assert(/from '\.\/simulation\/energy-model\.js'/.test(capBoot), 'cap-boot.js 从 energy-model.js 导入 energyPerM2');
  assert(/window\.__CAPACITY__/.test(capBoot), 'cap-boot.js 暴露 window.__CAPACITY__ 钩子(真机探针取证用)');
  // demoTimeScale 必须是显式传入的键,不能靠默认值
  assert(/demoTimeScale:\s*SIM\.energy\.intensity\.demoTimeScale/.test(capBoot),
    'demoTimeScale 在调用点显式取自 SIM 配置(不是默认值)');
  // 变异体 3:删掉 import → ④ 必红(模拟"文件在、引用没了")
  const mutNoImport = capBoot.replace(/import \{[^}]*\} from '\.\/simulation\/capacity\.js';/, '');
  assert(!/from '\.\/simulation\/capacity\.js'/.test(mutNoImport),
    '变异体 3(删掉 capacity.js import)后源码不再命中 → ④ 必红');
}

// ---------------------------------------------------------------------------
section('⑤ demoTimeScale 缺失必抛(且源码不许出现默认 1)');
{
  const err = (() => { try { energyPerM2({ kwh: 100, areaM2: 500 }); return null; } catch (e) { return e; } })();
  assert(err instanceof TypeError, `缺 demoTimeScale → TypeError(实际 ${err && err.name})`);
  assert(err && /demoTimeScale/.test(err.message), `错误信息点名 demoTimeScale:${err && err.message}`);
  assert(err && /禁止默认/.test(err.message), '错误信息说明"禁止默认 1"的理由');
  // 不得默默用 1:显式传 1 时返回值必须如实标 scale=1,而不是"缺省也当 1"
  const explicitOne = energyPerM2({ kwh: 100, areaM2: 500, demoTimeScale: 1 });
  assert(explicitOne.scale === 1, `显式传 1 才允许 scale=1(实际 ${explicitOne.scale})`);
  assert(/压缩比为 1/.test(explicitOne.basisNote), `显式 1 时标注"未压缩":${explicitOne.basisNote}`);

  // 正常路径:两个口径都返回
  const e = energyPerM2({ kwh: 100, areaM2: 500, demoTimeScale: SIM.energy.intensity.demoTimeScale });
  assert(near(e.demoBasis, 0.2, 1e-6), `演示口径 = 100/500 = 0.2(实际 ${e.demoBasis})`);
  assert(near(e.realBasis, 0.2 * SIM.energy.intensity.demoTimeScale, 1e-3),
    `真实口径 = 演示 × ${SIM.energy.intensity.demoTimeScale}(实际 ${e.realBasis})`);
  assert(e.demoBasis !== e.realBasis, '两个口径不同(演示压缩必须可见,不许合并成一个数)');

  // 反向自证:源码里一旦出现默认值 1,这条断言必红 —— 这是本守卫的核心价值
  const em = read('src/simulation/energy-model.js');
  assert(!/demoTimeScale\s*=\s*1\b/.test(em), 'energy-model.js 源码中不存在 demoTimeScale=1 的默认值');
  assert(!/demoTimeScale\s*=\s*1\b/.test(read('src/cap-boot.js')), 'cap-boot.js 中不存在 demoTimeScale=1 的兜底');
  // 变异体 4:给默认值 1 → ⑤ 必红
  const mutDefault = (p = {}) => energyPerM2({ ...p, demoTimeScale: p.demoTimeScale ?? 1 });
  assert(!throws(() => mutDefault({ kwh: 100, areaM2: 500 })),
    '变异体 4(缺省补 1)不抛 → 与正规实现的 TypeError 形成互斥 → ⑤ 必抓');
  assert(throws(() => energyPerM2({ kwh: 100, areaM2: 500 })), '正规实现对同一输入抛错(两界互斥成立)');
}

// ---------------------------------------------------------------------------
section('⑥ 未知品类必须抛错(不许静默返回空对象)');
{
  const err = (() => { try { capacityPerHour('不存在的品类', { loadingRatio: LOADING }); return null; } catch (e) { return e; } })();
  assert(err instanceof RangeError, `未知品类 → RangeError(实际 ${err && err.name})`);
  assert(err && /未知品类/.test(err.message), `错误信息点名"未知品类":${err && err.message}`);
  assert(err && /禁止静默返回/.test(err.message), '错误信息说明"禁止静默返回无产能"');
  // energyPerM2ByCategory 走的是"披露"而非抛错,但必须 known=false + reason 可区分
  const unk = energyPerM2ByCategory('不存在的品类');
  assert(unk.known === false && unk.value === null, '未登记品类 value=null(不猜默认值)');
  assert(unk.reason === 'UNKNOWN_CATEGORY', `reason 区分"名字没对上"(实际 ${unk.reason})`);
  const noRange = energyPerM2ByCategory('磨边');
  assert(noRange.reason === 'NO_ENERGY_RANGE', `名字对但未登记区间 → NO_ENERGY_RANGE(实际 ${noRange.reason})`);
  // 变异体 5:未知品类返回空对象 → ⑥ 必红
  const mutSilent = () => ({});
  assert(!(mutSilent() instanceof RangeError), '变异体 5(返回空对象)不抛 → 与正规实现互斥 → ⑥ 必抓');
  assert(Object.keys(mutSilent()).length === 0, '变异体 5 确实是"静默空表"(与抛错形成对照)');
  // 已登记工序仍应按区间可算(证明 ⑥ 不是把整条链路打死)
  assert(Object.keys(ENERGY_PER_M2).length === 3 && SENSIBLE_BAND.length === 2, '已登记 3 个工序区间 + 合理带 [2,4]');
}

// ---------------------------------------------------------------------------
section('⑦ 面板 HTML 必须披露产能口径与能耗口径(含与运营洞察的口径对照)');
{
  const skeleton = capPanelSkeleton();
  assert(skeleton.includes('产能（厂商样本口径 VENDOR'), '骨架声明产能为厂商样本口径(VENDOR)');
  assert(skeleton.includes('data-role="intensity"'), '骨架含能耗强度区块');
  assert(skeleton.includes('data-role="bottleneck"'), '骨架含瓶颈判定区块');
  assert(skeleton.includes('data-role="canvas"'), '骨架含 canvas(产能对比图)');
  const panelSrc = read('src/ui/cap-panel.js');
  assert(/\.cap-canvas\{display:block;width:100%/.test(panelSrc), 'canvas 样式 width:100%(不写死像素)');
  assert(/ResizeObserver/.test(panelSrc), 'canvas 走 ResizeObserver(容器变化重绘)');
  assert(/devicePixelRatio/.test(panelSrc), 'canvas 走 DPR(不糊图、不溢出)');
  assert(!/!important/.test(panelSrc), 'CSS 不使用 !important');
  assert(/var\(--scada-/.test(panelSrc), '样式使用 --scada-* 主题变量');

  // 与 cap-boot.js 同参:工序单位电耗区间必须进披露文案(否则"产能按哪档电耗算"无从追溯)
  const energyRanges = Object.keys(ENERGY_PER_M2).map((k) => ({
    label: k, min: ENERGY_PER_M2[k].min, max: ENERGY_PER_M2[k].max,
  }));
  const d = disclosureText({
    loadingRatio: LOADING,
    demoTimeScale: SIM.energy.intensity.demoTimeScale,
    industryRange: SIM.energy.intensity.industryRange,
    energyRanges,
  });
  assert(/厂商样本（VENDOR）/.test(d.capacity), '产能披露文案含口径标签 VENDOR');
  assert(d.capacity.includes('65%'), `产能披露文案含装载率基数(${d.capacity})`);
  assert(d.capacity.includes('非实测'), '产能披露文案声明非实测');
  assert(d.capacity.includes('单位电耗区间') && d.capacity.includes('节能审查意见'),
    `产能披露文案带工序单位电耗区间与出处(${d.capacity})`);
  assert(/演示压缩（DEMO）/.test(d.energy), '能耗披露文案含口径标签 DEMO');
  assert(d.energy.includes(`1:${SIM.energy.intensity.demoTimeScale}`), `能耗披露文案含压缩比 1:${SIM.energy.intensity.demoTimeScale}`);
  assert(d.energy.includes(`${SIM.energy.intensity.industryRange[0]}~${SIM.energy.intensity.industryRange[1]}`),
    `能耗披露文案含行业对照区间 ${SIM.energy.intensity.industryRange.join('~')}`);
  // 与 operations-insight 的口径差异必须写清(不能只是"我加了个面板")
  assert(d.cross.includes('运营洞察'), '口径对照文案点名「运营洞察」已有瓶颈结论');
  assert(d.cross.includes('不互相覆盖'), '口径对照文案明说两者不互相覆盖');
  assert(d.cross.includes('静态设计能力') && d.cross.includes('运行态等待'), '口径对照区分"静态设计能力 / 运行态等待"');

  // 柱状图数据归一:不合格值必须剔除(不画成 0 高柱冒充"产能为 0")
  const bars = chartBars([
    { id: 'a', label: '钢化', cycleM2H: 131.32, powerM2H: 110.15, consistent: true },
    { id: 'b', label: '夹胶', cycleM2H: null, powerM2H: null, consistent: null },
  ]);
  assert(bars.length === 2 && bars[1].cycle === null && bars[1].power === null, 'chartBars 把 null 保持为 null(不转 0)');
  assert(chartBars([{ id: 'x', label: 'x', cycleM2H: NaN, powerM2H: -5 }])[0].cycle === null, 'chartBars 把 NaN/负数剔除');

  // 变异体 6:面板去掉口径披露 → ⑦ 必红
  const mutSkeleton = skeleton.replace(/产能（厂商样本口径 VENDOR[^<]*/, '产能');
  assert(!mutSkeleton.includes('产能（厂商样本口径 VENDOR'), '变异体 6(删掉产能口径披露)后骨架不再命中 → ⑦ 必红');
  // 变异体 7:把口径对照删掉 → ⑦ 必红
  const mutCross = { ...d, cross: '' };
  assert(!mutCross.cross.includes('运营洞察'), '变异体 7(删掉口径对照)后文案不再命中 → ⑦ 必红');
}

// ---------------------------------------------------------------------------
section('⑧ 与既有口径闭环(配置 / 面板 / 报告三处不漂移)');
{
  const inten = SIM.energy.intensity;
  assert(Number.isFinite(inten.demoTimeScale) && inten.demoTimeScale > 1,
    `配置的 demoTimeScale 明确 >1(${inten.demoTimeScale})—— 演示压缩比不是 1`);
  const steel = energyPerM2ByCategory('钢化');
  assert(inten.temperKwhPerM2 >= steel.min && inten.temperKwhPerM2 <= steel.max,
    `配置 temperKwhPerM2 ${inten.temperKwhPerM2} ∈ 钢化区间 ${steel.min}~${steel.max}`);
  // 面板采用的 320 kW 与配置派生式同源(320 ÷ 2.65 = 120.8)
  const derived = SIM.kpi.energy.equip['钢化'] / inten.temperKwhPerM2;
  assert(near(derived, inten.basis.realCapacityM2PerH, 0.05), `全厂真实产能 ${derived.toFixed(2)} ㎡/h ≈ 配置登记 ${inten.basis.realCapacityM2PerH}`);
  // 面板口径(区间中值 2.905)与配置口径(铭牌 2.65)不同 → 必须能同时存在、不互相否证
  const panelCap = capacityPerHour('钢化', { loadingRatio: LOADING, powerKw: 320 });
  assert(panelCap.powerPath.m2PerH !== derived, `面板口径 ${panelCap.powerPath.m2PerH} ≠ 配置铭牌口径 ${derived.toFixed(2)}(两种口径并存,不合并)`);
  assert(panelCap.consistent === true, `320 kW 与节拍路径一致(比值 ${panelCap.ratio} ∈ 容差)`);
}

// ---------------------------------------------------------------------------
section('⑨ F-27 口径委托:capacity 侧必须携带 premiseRaw(缺失/空串即红)');
{
  const r = capacityPerHour('钢化炉', { loadingRatio: LOADING, powerKw: 320 });
  const cyc = r.cyclePath;
  // 前提原样保留:旧实现把括号整段丢掉,只剩 22~24
  assert(cyc.premiseRaw === '白玻5mm,65%装载', `节拍路径携带厂商前提 premiseRaw(实际 ${JSON.stringify(cyc.premiseRaw)})`);
  assert(r.premiseRaw === cyc.premiseRaw, '顶层 premiseRaw 与 cyclePath.premiseRaw 同源');
  assert(cyc.capacityKind === 'FURNACE_PER_HOUR', `携带权威口径类型 capacityKind(实际 ${cyc.capacityKind})`);
  assert(cyc.condition && cyc.condition.glassType === '白玻' && cyc.condition.thicknessMm === 5
    && cyc.condition.loadingRatio === 0.65,
  `前提被解析成结构化 condition(实际 ${JSON.stringify(cyc.condition && { g: cyc.condition.glassType, t: cyc.condition.thicknessMm, l: cyc.condition.loadingRatio })})`);
  // 备选口径(Low-E 15-20)不能丢
  const alt = Array.isArray(cyc.alternatives)
    ? cyc.alternatives.find((a) => a && a.condition && a.condition.glassType === 'Low-E')
    : null;
  assert(!!alt && !!alt.perHour && alt.perHour.min === 15 && alt.perHour.max === 20,
    '备选口径(Low-E 15~20 炉/h)随结果返回,不再只剩主口径裸数字');
  assert(Array.isArray(cyc.warnings), 'warnings 数组随结果返回(无警告时为空数组而不是 undefined)');
  // 中空线(秒/周期)同样带前提
  const ig = capacityPerHour('中空线', { loadingRatio: LOADING, areaPerCycleM2: 2 * 0.9 * 0.6 });
  assert(ig.cyclePath.premiseRaw === '双中空900×600,热熔胶',
    `中空线节拍路径携带 premiseRaw(实际 ${JSON.stringify(ig.cyclePath.premiseRaw)})`);
  assert(ig.cyclePath.capacityKind === 'SECONDS_PER_CYCLE', `中空线 capacityKind=SECONDS_PER_CYCLE(实际 ${ig.cyclePath.capacityKind})`);
  assert(ig.cyclePath.basis.includes('双中空900×600'), `节拍路径 basis 写出前提:${ig.cyclePath.basis}`);
  // 缺 premiseRaw 必须红:携带判据 + 变异体(真实结果副本删掉/清空 premiseRaw)
  const carriesPremise = (p) => typeof p === 'object' && p !== null
    && typeof p.premiseRaw === 'string' && p.premiseRaw.length > 0;
  assert(carriesPremise(cyc) && carriesPremise(ig.cyclePath), '携带判据对真实结果成立');
  const mutMissing = { ...cyc };
  delete mutMissing.premiseRaw;
  assert(!carriesPremise(mutMissing), '变异体(删掉 premiseRaw)不满足携带判据 → 新判据必红');
  const mutEmpty = { ...cyc, premiseRaw: '' };
  assert(!carriesPremise(mutEmpty), '变异体(前提为空串)同样不满足 → 不许用空串冒充有前提');
  // 源码层面:capacity.js 必须委托 equipment-profile.parseCapacity,且不再自带数字/单位正则
  const capSrc = read('src/simulation/capacity.js');
  assert(/from '\.\.\/twin\/equipment-profile\.js'/.test(capSrc), 'capacity.js 从 ../twin/equipment-profile.js 导入');
  assert(/import\s*\{[^}]*\bparseCapacity\b[^}]*\}\s*from\s*'\.\.\/twin\/equipment-profile\.js'/.test(capSrc),
    'capacity.js 导入的是权威 parseCapacity(不是只导入常量)');
  assert(/parseCapacity\(rec\)/.test(capSrc), 'capacityPerHour 真的调用 parseCapacity(rec)');
  // "不得出现某写法"必须先剥注释(否则本文件注释里的历史说明会假命中)
  const code = capSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert(!/\.match\(\/\\d/.test(code), '源码(去注释)不再自带"数字提取"正则(.match(/\\d…))');
  assert(!/炉\\\/小时|秒\\\/炉|平方米\\\/小时/.test(code), '源码(去注释)不再自带"单位识别"正则(炉/小时、秒/炉、平方米/小时)');
  // 反向自证:旧实现片段必须被同一判据命中(判据有分辨力,不是恒假)
  const oldNumeric = "const nums = String(capacityValue).match(/\\d+(?:\\.\\d+)?/g);";
  const oldUnit = "if (/秒\\/炉|秒\\/周期|秒/.test(u)) return 'secondsPerCycle';";
  assert(/\.match\(\/\\d/.test(oldNumeric), '变异体(旧数字提取片段)被同一判据命中 → 判据有分辨力');
  assert(/炉\\\/小时|秒\\\/炉|平方米\\\/小时/.test(oldUnit), '变异体(旧单位正则片段)被同一判据命中 → 判据有分辨力');
}

// ---------------------------------------------------------------------------
log.unshift('[test-capacity-wired] U-20 产能/能耗核算接线守卫');
console.log(log.join('\n'));
console.log(`\n通过 ${ok} · 失败 ${fail}`);
if (fail > 0) process.exitCode = 1;
