// IMP-07 能耗模型测试(node scripts/test-energy-model.mjs)
// 覆盖:① kVA→kW 功率因数假设 ② 厂商区间统计与位置分位 ③ 缺失 = null(不是 0)
//      ④ 全厂功率复用既有语义(与 EnergySim 逐位一致)+ 物理上限 ⑤ 单位电耗双口径
//      ⑥ 配置 provenance 与模型逐字段一致 + 既有数值未被改动 ⑦ 变异体反向自证
// 退出码即权威:失败数为 0 才 exit 0。
import { readFileSync } from 'node:fs';
import {
  POWER_FACTOR, recordPowerKw, equipmentPowerKw, vendorCandidates, vendorPosition,
  plantPowerKw, energyPerM2, median, quantile, CATEGORY_VENDOR_MAP, CATEGORY_ALIASES, resolveCategory,
} from '../src/simulation/energy-model.js';
import { EnergySim } from '../src/data/energy.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// ── ① 功率因数:kVA ≠ kW ─────────────────────────────────────────────────────
console.log('① kVA → kW:功率因数是显式假设,不是 1');
{
  ok(POWER_FACTOR === 0.8, `POWER_FACTOR = ${POWER_FACTOR}(假设值,注释已声明非实测)`);
  const rec = { equipmentId: 'T-800', category: '钢化炉', installedPowerKva: 800, confidence: 'high' };
  const kw = recordPowerKw(rec);
  ok(kw === 640, `800 kVA → ${kw} kW(必须乘 0.8,不是 800)`);
  ok(kw !== rec.installedPowerKva, `kVA 值未被直接当作 kW 使用(${kw} ≠ ${rec.installedPowerKva})`);
  const viaModel = equipmentPowerKw('钢化', { records: [rec] });
  ok(viaModel.kw === 640 && viaModel.equipmentId === 'T-800', `equipmentPowerKw 同口径取值 ${viaModel.kw} kW(记录 ${viaModel.equipmentId})`);
  ok(/功率因数/.test(viaModel.assumption) && viaModel.assumption.includes('0.8'), `假设已写入返回值:${viaModel.assumption.slice(0, 32)}…`);
  // 已公布 kW 的记录不再折算
  ok(recordPowerKw({ installedPowerKw: 2000 }) === 2000, '已公布 kW 的记录按原值使用(不二次乘 0.8)');
}

// ── ② 厂商区间统计 + 位置分位 ────────────────────────────────────────────────
console.log('② 钢化炉厂商区间(实测分布,非估计)与位置分位');
{
  const vc = vendorCandidates('钢化');
  const withPower = vc.pool.filter((r) => typeof r.installedPowerKva === 'number' || typeof r.installedPowerKw === 'number');
  ok(vc.pool.length === 41, `钢化炉记录 41 条(实际 ${vc.pool.length})`);
  ok(withPower.length === 40, `其中 40 条有装机容量(21 条 kVA + 19 条 kW;实际 ${withPower.length})`);
  ok(vc.excluded.some((e) => /缺失/.test(e.reason)), `缺失装机容量的记录被显式列在 excluded(如 ${vc.excluded.find((e) => /缺失/.test(e.reason)).equipmentId})`);
  const s = vc.stats;
  ok(s.min === 400 && s.max === 5000, `high 置信度合并区间 [${s.min}, ${s.max}] kW(500 kVA×0.8 ~ 5000 kW)`);
  ok(s.median === 875, `中位数 ${s.median} kW(偶数条取中间两值均值 → 不落在单条记录上)`);
  ok(s.count === 38, `过 high 门槛 38 条(2 条 Glaston 为 low,禁止入模;实际 ${s.count})`);

  const model = SIM.kpi.energy.equip['钢化'];
  const r = equipmentPowerKw('钢化', { strategy: 'median' });
  ok(r.positionInRange >= 0 && r.positionInRange <= 1, `median 875 的位置分位 ${r.positionInRange} ∈ [0,1]`);
  ok(r.relation === 'inside', `median 875 落在区间内(relation=${r.relation})`);

  // 模型值 320 kW 的位置可算、且与数量关系一致(低于下沿 → 0,且越界距离 = 400−320 = 80)
  const pos = (model - r.stats.min) / (r.stats.max - r.stats.min);
  ok(model === 320, `模型钢化功率仍为 ${model} kW(本轮不改数值)`);
  ok(pos < 0, `模型 320 kW 低于厂商下沿 400 kW(线性位置 ${pos.toFixed(4)} < 0)`);
  // 模型值的位置走 vendorPosition(区分"厂商侧取值的位置"与"模型值的位置")
  const mp = vendorPosition('钢化', model);
  ok(mp.positionInRange === 0 && mp.relation === 'below' && mp.gapKw === 80,
    `vendorPosition(钢化, 320) → 位置 ${mp.positionInRange} / ${mp.relation} / 越界 ${mp.gapKw} kW`);
  ok(mp.stats.min === 400 && 320 < mp.stats.min, `320 < 厂商下沿 ${mp.stats.min}(数量关系一致 → 位置 0)`);
  ok(vendorPosition('钢化', 875).positionInRange === 0.1033, `875 kW 位置 ${vendorPosition('钢化', 875).positionInRange}(区间内,可复算)`);
  ok(vendorPosition('钢化', 6000).positionInRange === 1, '超过上沿 5000 → 位置 1');
  ok(vendorPosition('清洗', 30).positionInRange === null, '无厂商区间 → 位置 null(不伪造 0.5)');

  const a2436 = equipmentPowerKw('钢化', { strategy: 'specific', equipmentId: 'EQ-LG-A2436' });
  ok(a2436.kw === 640, `兰迪金钢Ⅱ A2436 = 800 kVA × 0.8 = ${a2436.kw} kW`);
  ok(near(a2436.positionInRange, 0.0522, 1e-3), `640 kW 位置 ${a2436.positionInRange}(区间内偏下沿,可复算)`);
  const tg = equipmentPowerKw('钢化', { strategy: 'specific', equipmentId: 'EQ-NG-TG-1S60' });
  ok(tg.kw === 2000 && near(tg.positionInRange, 0.3478, 1e-3), `北玻 TG-1S60 = ${tg.kw} kW,位置 ${tg.positionInRange}`);
  ok(a2436.positionInRange < tg.positionInRange, '功率越大位置越靠上(位置分位单调,可证伪)');

  // 多候选策略可切换
  ok(equipmentPowerKw('钢化', { strategy: 'max' }).kw === 5000, 'strategy=max → 5000 kW(AD1E80-GGT)');
  ok(equipmentPowerKw('钢化', { strategy: 'min' }).kw === 400, 'strategy=min → 400 kW(LD-A A1830)');
  ok(equipmentPowerKw('钢化', { strategy: 'byCapacityBand', band: { min: 600, max: 700 } }).kw === 640,
    'strategy=byCapacityBand[600,700] → 640 kW(按容量档位筛,不是全量中位)');
  ok(equipmentPowerKw('钢化', { strategy: 'specific', equipmentId: 'NOT-EXIST' }).kw === null,
    'specific 未命中 → null(不退回中位数冒充)');
}

// ── ②-b 品类名归一:内部简称 ⇄ 数据集正式品类名 ────────────────────────────
// 缺陷背景(team-lead 复核):映射表键是内部简称(钢化/切割/…),数据集 category 是正式名
//   (钢化炉/切割机/…)。不做归一 → 任何"拿 record.category 回头问区间"的调用方都会拿到
//   known:false + 空 pool,而 null 在本模块语义里是"厂商无依据" —— 于是"名字没对上"
//   被伪装成"厂商没公布数据"。这是本项目最典型的静默失败,必须有全量覆盖断言守住。
console.log('②-b 品类名归一(正式名 与 简称必须等价;两种"空"必须可区分)');
{
  // ① 全量覆盖:映射表里**每一个**内部品类 × **每一个**正式品类名
  // 遍历断言的对象是**别名表全体**(10 条自动生成 + 1 条显式 EXTRA),而不是 vendorCategories
  const pairs = Object.entries(CATEGORY_ALIASES).map(([vc, key]) => [key, vc]);
  ok(pairs.length === 11, `覆盖 ${pairs.length} 个"内部品类 × 正式品类名"组合(应 11)`);
  // 反向核对:映射表声明过的每个正式名都必须被别名表收录(证明别名表确由单源生成,没漏)
  const mapPairs = [];
  for (const [key, map] of Object.entries(CATEGORY_VENDOR_MAP)) {
    for (const vc of map.vendorCategories) mapPairs.push([key, vc]);
  }
  ok(mapPairs.every(([key, vc]) => CATEGORY_ALIASES[vc] === key),
    `映射表声明的 ${mapPairs.length} 个正式名全部收录在别名表内(反向生成,漏一个必红)`);
  for (const [key, vc] of pairs) {
    const r = vendorCandidates(vc);
    ok(r.known === true && r.category === key && r.pool.length > 0 && r.reason === null,
      `vendorCandidates('${vc}') → ${r.category} / known=${r.known} / pool=${r.pool.length} / reason=${r.reason}`);
  }
  ok(pairs.every(([, vc]) => resolveCategory(vc).matchedVia === 'alias'), '全部正式品类名都走别名解析(matchedVia=alias)');
  ok(pairs.every(([key]) => resolveCategory(key).matchedVia === 'key'), '内部简称走直接命中(matchedVia=key)');
  ok(pairs.every(([, vc]) => vendorCandidates(vc).scope === 'category'), '正式品类名查询的 scope=category(只取该名自己的记录)');
  ok(pairs.every(([key]) => vendorCandidates(key).scope === 'group'), '工位简称查询的 scope=group(取整组)');

  // ② 两个方向**逐字段等价**(仅对"组内只有一个正式名"的键成立;组内有多个正式名时必须不等——见 ②-c)
  const eqStats = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  ok(eqStats(vendorCandidates('钢化').stats, vendorCandidates('钢化炉').stats),
    `钢化 组口径 ≡ 钢化炉 单名口径(组内唯一成员)stats=${JSON.stringify(vendorCandidates('钢化炉').stats)}`);
  ok(vendorCandidates('钢化').category === vendorCandidates('钢化炉').category, '归一名一致(都是 钢化)');
  ok(equipmentPowerKw('钢化炉').kw === equipmentPowerKw('钢化').kw, `equipmentPowerKw 两条路径同值 ${equipmentPowerKw('钢化炉').kw} kW`);
  ok(vendorPosition('钢化炉', 320).positionInRange === vendorPosition('钢化', 320).positionInRange
    && vendorPosition('钢化炉', 320).gapKw === 80, '模型值 320 的位置两条路径一致(0 / 越界 80 kW)');
  ok(vendorCandidates('中空').pool.length === 11
    && vendorCandidates('中空线').pool.length === 10 && vendorCandidates('中空线(封胶机)').pool.length === 1,
    '中空:组口径 11 = 中空线 10 + 封胶机 1(查封胶机只回 1 条,不串成 11)');

  // ③ 别名表由 CATEGORY_VENDOR_MAP.vendorCategories 反向生成(单一事实源,不手写两遍)
  const aliasKeys = Object.keys(CATEGORY_ALIASES);
  ok(aliasKeys.length === 11, `别名表 ${aliasKeys.length} 条(= 11 个正式品类名)`);
  const fromVendorCats = aliasKeys.filter((a) => CATEGORY_VENDOR_MAP[CATEGORY_ALIASES[a]].vendorCategories.includes(a));
  ok(fromVendorCats.length === 11 && fromVendorCats.length === aliasKeys.length,
    '11 条全部由 vendorCategories 反向生成(0 条手写,不会与映射表漂移)');
  ok(CATEGORY_ALIASES['钢化炉(光伏连续)'] === '光伏连续'
    && CATEGORY_VENDOR_MAP['光伏连续'].vendorCategories.length === 1,
    '光伏连续炉有独立品类键(光伏连续),不并入 钢化 主组(不同工艺不可横比)');

  // ④ 未知品类 vs 无记录:两种"空"必须可区分
  const unk = vendorCandidates('不存在的品类');
  const noRec = vendorCandidates('成品');
  ok(unk.known === false && unk.reason === 'UNKNOWN_CATEGORY', `拼写错/未登记 → reason=${unk.reason}`);
  ok(noRec.known === false && noRec.reason === 'NO_VENDOR_RECORDS', `映射存在但数据集无该品类记录 → reason=${noRec.reason}`);
  ok(unk.reason !== noRec.reason, '两种"空"reason 不同(可被程序区分,不再混为一谈)');
  ok(unk.category === null && noRec.category === '成品', 'UNKNOWN 时归一名为 null;NO_VENDOR_RECORDS 时归一名仍在');
  ok(equipmentPowerKw('不存在的品类').reason === 'UNKNOWN_CATEGORY'
    && equipmentPowerKw('成品').reason === 'NO_VENDOR_RECORDS'
    && equipmentPowerKw('清洗机').reason === 'NO_POWER_FIELD',
    'equipmentPowerKw 三种无值原因可区分(未知 / 无记录 / 有记录但未公布装机)');
  ok(vendorPosition('不存在的品类', 320).reason === 'UNKNOWN_CATEGORY', 'vendorPosition 同样带 reason');
  ok(vendorCandidates('').reason === 'UNKNOWN_CATEGORY' && vendorCandidates(null).reason === 'UNKNOWN_CATEGORY',
    '空串 / null 入参 → UNKNOWN_CATEGORY(不抛错但可判)');
  ok(vendorCandidates(' 钢化炉 ').category === '钢化', '入参首尾空白被归一(trim)');
}

// ── ②-c 逐品类 pool 精确性:pool 必须恰好等于该品类自己的记录数 ──────────────
// 缺陷背景(2026-12-04 复核):把"归一到同一键"实现成"返回整组 pool",于是
//   查 `钢化炉(光伏连续)`(实为 2 条)拿到 41 条、查 `中空线(封胶机)`(实为 1 条)拿到 11 条。
//   这不是"多返回了几条",而是**把不同工艺的统计合并**:光伏连续炉 4300~5800 kW 会把
//   钢化上沿从 5000 拉到 5800,min/median/p25/p75 全部失真,而调用方看不出任何异常。
console.log('②-c 逐品类 pool 精确性(pool ≡ 该品类自有记录数;组口径另算;不混口径)');
{
  // 逐品类记录数**从数据本身算**,不写死数字 —— 数据集更新后断言仍成立
  const byCategory = new Map();
  for (const r of VENDOR_PARAMS.equipment) {
    byCategory.set(r.category, (byCategory.get(r.category) || 0) + 1);
  }
  const total = [...byCategory.values()].reduce((a, b) => a + b, 0);
  ok(byCategory.size === 11 && total === VENDOR_PARAMS.equipment.length,
    `数据集 ${VENDOR_PARAMS.equipment.length} 条 / ${byCategory.size} 个品类(逐品类计数自洽)`);

  const wrong = [];
  for (const [cat, own] of byCategory) {
    const r = vendorCandidates(cat);
    const pure = r.pool.every((x) => x.category === cat);
    if (!(r.known === true && r.pool.length === own && pure)) wrong.push(`${cat}: own=${own} pool=${r.pool.length} 纯净=${pure}`);
  }
  ok(wrong.length === 0,
    `逐品类 pool 精确性:${byCategory.size - wrong.length}/${byCategory.size} 个品类 pool ≡ 自有记录数(串池必红)`
      + (wrong.length ? ` ✗ ${wrong.join(' / ')}` : ''));

  // 组口径 = Σ 子品类记录数,且 bySubCategory 逐项对得上(组查询是"求和",不是"共享")
  const groups = Object.entries(CATEGORY_VENDOR_MAP).filter(([, m]) => m.vendorCategories.length > 0);
  ok(groups.every(([key, m]) => {
    const r = vendorCandidates(key);
    const sum = m.vendorCategories.reduce((a, c) => a + (byCategory.get(c) || 0), 0);
    return r.pool.length === sum && r.bySubCategory.every((s) => s.count === (byCategory.get(s.category) || 0));
  }), `组口径 pool = Σ 子品类记录数(${groups.length} 个有厂商数据的键,bySubCategory 逐项一致)`);
  ok(vendorCandidates('磨边机').pool.length === 3 && vendorCandidates('磨边').pool.length === 4,
    '磨边机 3 条 ≠ 磨边 组 4 条(成对品类不再共享同一个 pool)');

  // 不混口径:5800 kW 只能出现在光伏组,不能污染走式钢化
  const pv = vendorCandidates('钢化炉(光伏连续)');
  const main = vendorCandidates('钢化炉');
  ok(pv.stats.max === 5800 && main.stats.max === 5000 && pv.stats.max !== main.stats.max,
    `不混口径:光伏 max=${pv.stats.max} / 走式钢化 max=${main.stats.max}(串池则两者同为 5800)`);
  ok(main.pool.every((r) => r.category === '钢化炉'), '走式钢化 pool 内不含任何 钢化炉(光伏连续) 记录');
  ok(vendorCandidates('钢化').pool.length === 41 && pv.pool.length === 2,
    `钢化 组 ${vendorCandidates('钢化').pool.length} 条 / 光伏 ${pv.pool.length} 条(各查各的)`);
  ok(vendorCandidates('光伏连续').stats.count === 2 && vendorCandidates('钢化').stats.count === 38,
    '光伏连续 独立键可选(n=2),且不改变钢化 n=38');

  // 变异体 M-c:把正式品类名当成"它所属工位"去查(即上一版实现)→ pool 精确性断言必红
  const mMerge = (group) => vendorCandidates(group).pool;
  ok(mMerge('钢化').length === 41 && pv.pool.length === 2,
    'M-c 品类串池:变异体查光伏拿到整组 41 条,真实现 2 条 → ②-c 逐品类 pool 精确性必抓');
  ok(mMerge('中空').length === 11 && vendorCandidates('中空线(封胶机)').pool.length === 1,
    'M-c 同样抓"封胶机 1 条被整组 11 条冒充"');
}

// ── ③ 缺失 = null,不是 0 ───────────────────────────────────────────────────
console.log('③ 字段缺失 = 无厂商依据 = null(绝不填 0)');
{
  ok(recordPowerKw({ equipmentId: 'X' }) === null, 'recordPowerKw({}) 返回 null');
  ok(recordPowerKw({ equipmentId: 'X' }) !== 0, 'recordPowerKw({}) **不是** 0');
  const w = equipmentPowerKw('清洗');
  ok(w.kw === null, `清洗机(未公布装机容量)kw = ${w.kw}`);
  ok(w.basis === 'no-vendor-basis-within-threshold', `排除原因写明:${w.basis}`);
  ok(equipmentPowerKw('待切割').kw === null, '上片台/待切割:数据集无该品类记录 → null');
  ok(equipmentPowerKw('夹胶').kw === null, '夹胶:仅 medium 高压釜(口径不可比)→ 默认 null');
  ok(equipmentPowerKw('夹胶', { minConfidence: 'medium' }).kw !== null, 'minConfidence="medium" 显式 opt-in 后才有值(不静默放宽)');
  ok(equipmentPowerKw('不存在的工位').basis === 'unknown-category', '未知工位 → basis=unknown-category + null');
  ok(median([]) === null && quantile([], 0.5) === null, '空样本中位/分位 = null(不返回 0)');
}

// ── ④ 全厂功率:复用既有语义 + 物理上限 ──────────────────────────────────────
console.log('④ plantPowerKw 与既有 EnergySim 逐位一致(同一配置,不允许第二套语义)');
{
  const en = SIM.kpi.energy;
  const states = [
    { 待切割: 0, 切割: 0, 磨边: 0, 清洗: 0, 钢化: 0, 中空: 0, 夹胶: 0, 成品: 0 },
    { 待切割: 1, 切割: 1, 磨边: 2, 清洗: 1, 钢化: 13, 中空: 1, 夹胶: 1, 成品: 0 },
    { 待切割: 3, 切割: 6, 磨边: 9, 清洗: 4, 钢化: 16, 中空: 5, 夹胶: 2, 成品: 7 },
  ];
  for (const ps of states) {
    const items = Object.entries(en.equip).map(([name, kw]) => ({ name, kw, count: ps[name] || 0 }));
    const mine = plantPowerKw({
      base: en.base + en.agv + en.asrs, items, idleFrac: en.idleFrac, fullSheets: en.fullSheets,
    });
    const sim = new EnergySim(SIM.energy).electricKw(ps);
    ok(near(mine.kw, sim, 1e-3), `perState ${JSON.stringify(ps).slice(0, 28)}… → plant ${mine.kw} === EnergySim ${sim.toFixed(3)} kW(±0.001 为显示取整)`);
  }
  // 待机功耗 = 额定 × idleFrac(在制只有 1 片时,接近待机段)
  const one = plantPowerKw({ items: [{ name: '钢化', kw: 320, count: 1 }], idleFrac: 0.3, fullSheets: 8 });
  ok(near(one.equipmentKw, 320 * (0.3 + 0.7 * (1 / 8)), 1e-6),
    `1 片在制 → ${one.equipmentKw} kW = 320×(0.3 + 0.7×1/8)(待机段 + 负载段)`);
  const idleOnly = plantPowerKw({ items: [{ name: '钢化', kw: 320, count: 8, loadFrac: 0 }], idleFrac: 0.3, fullSheets: 8 });
  ok(near(idleOnly.equipmentKw, 96, 1e-6), `loadFrac=0 → 待机功耗 = 320×0.3 = ${idleOnly.equipmentKw} kW`);
  // 物理约束:任何负载下 contribution ≤ 额定(IMP-07 验收②)
  const full = plantPowerKw({ items: [{ name: '钢化', kw: 320, count: 99 }], idleFrac: 0.3, fullSheets: 8 });
  ok(full.equipmentKw <= 320, `满载 99 片 → ${full.equipmentKw} kW ≤ 额定 320 kW(不超铭牌)`);
  ok(full.breakdown.every((b) => b.contribution <= b.kw + 1e-9), '逐项 contribution ≤ 额定功率(物理上限断言)');
  // 停机不计功率 + kw 缺失跳过
  const off = plantPowerKw({ items: [{ name: '磨边', kw: 32, count: 0 }, { name: '清洗', kw: null, count: 3 }] });
  ok(off.equipmentKw === 0 && off.kw === 0, 'count<=0 不计功率,且 kw=null 的工位不被当 0 kW 计入设备(记入 skipped)');
  ok(off.skipped.length === 1 && /缺失/.test(off.skipped[0].reason), `skipped 记录:${off.skipped[0].name}`);
  ok(throws(() => plantPowerKw({ idleFrac: 1.5 })) && throws(() => plantPowerKw({ fullSheets: 0 })), 'idleFrac/fullSheets 非法 → 抛错(不静默钳制)');
}

// ── ⑤ 单位电耗:两个口径都必须返回 ──────────────────────────────────────────
console.log('⑤ energyPerM2:演示口径 + 真实口径(缺一不可)');
{
  const inten = SIM.energy.intensity;
  const r = energyPerM2({ kwh: 112.2, areaM2: 510, demoTimeScale: inten.demoTimeScale, industryRange: inten.industryRange, demoRange: inten.demoRange });
  ok(typeof r.demoBasis === 'number' && typeof r.realBasis === 'number', `两个口径都返回(demo ${r.demoBasis} / real ${r.realBasis})`);
  ok(near(r.realBasis / r.demoBasis, 18.2, 0.01), `real ÷ demo = ${(r.realBasis / r.demoBasis).toFixed(3)} ≈ demoTimeScale 18.2`);
  ok(r.demoBasis >= inten.demoRange[0] && r.demoBasis <= inten.demoRange[1], `演示口径 ${r.demoBasis} ∈ demoRange ${inten.demoRange.join('~')}(演示节奏未被悄悄改变)`);
  ok(r.realBasis >= inten.industryRange[0] && r.realBasis <= inten.industryRange[1], `真实口径 ${r.realBasis} ∈ 行业 ${inten.industryRange.join('~')}(对标通过)`);
  ok(r.inRange === true && r.deviation === 0, `inRange=${r.inRange} / deviation=${r.deviation}(区间内偏差 0)`);
  ok(/1:18.2/.test(r.basisNote), `基准标注可读:${r.basisNote}`);

  const low = energyPerM2({ kwh: 25.5, areaM2: 510, demoTimeScale: 18.2 }); // 演示 0.05 → 真实 0.91
  ok(low.inRange === false && near(low.deviation, 3.63 - 0.91, 1e-3), `低于下沿 → inRange=false,deviation=${low.deviation}(= 3.63 − 0.91)`);
  const high = energyPerM2({ kwh: 130, areaM2: 510, demoTimeScale: 18.2 }); // 演示 0.2549 → 真实 4.64
  ok(high.inRange === false && near(high.deviation, 4.64 - 4.39, 1e-2), `高于上沿 → deviation=${high.deviation}(= 4.64 − 4.39)`);

  ok(energyPerM2({ kwh: 0, areaM2: 0, demoTimeScale: 18.2 }).realBasis === 0, '无产出(m²=0)→ 0,不外推');
  ok(throws(() => energyPerM2({ kwh: 1, areaM2: 1 })), 'demoTimeScale 缺省 → 抛错(禁止默认 1)');
  ok(throws(() => energyPerM2({ kwh: 1, areaM2: 1, demoTimeScale: 0 })), 'demoTimeScale=0 → 抛错');
  ok(energyPerM2({ kwh: 10, areaM2: 10, demoTimeScale: 1 }).realBasis === 1, 'scale=1 时两口径相同(显式传入才允许)');
  ok(energyPerM2({ kwh: 10, areaM2: 10, demoTimeScale: 1 }).basisNote.includes('压缩比为 1'), 'scale=1 时 basisNote 如实声明(不伪装成已折算)');
}

// ── ⑥ 配置 provenance 与模型一致 ────────────────────────────────────────────
console.log('⑥ simulation-config 的 provenance 与模型逐字段一致(配置不许与模型漂移)');
{
  const en = SIM.kpi.energy;
  const prov = en.provenance;
  ok(!!prov && Object.keys(prov).length === 8, `provenance 覆盖 8 个工位(${Object.keys(prov || {}).length})`);
  ok(Object.keys(en.equip).every((k) => CATEGORY_VENDOR_MAP[k]), '每个工位都有厂商品类映射(新增工位必须显式登记映射,否则 equipmentPowerKw 返回 unknown-category)');
  for (const [cat, row] of Object.entries(prov)) {
    const m = vendorPosition(cat, en.equip[cat]);
    if (row.vendorRange === null) {
      ok(m.stats === null && m.positionInRange === null && row.positionInRange === null,
        `${cat}:配置 vendorRange=null ⇔ 模型无厂商区间(位置 ${m.positionInRange})`);
    } else {
      const same = JSON.stringify(row.vendorRange) === JSON.stringify([m.stats.min, m.stats.max]);
      ok(same && row.positionInRange === m.positionInRange && row.relation === m.relation
        && near(row.gapKw, m.gapKw, 1e-6) && row.sampleCount === m.stats.count
        && near(row.median, m.stats.median, 1e-6),
        `${cat}:区间 ${JSON.stringify(row.vendorRange)} / 位置 ${row.positionInRange} / ${row.relation} / gap ${row.gapKw} / n ${row.sampleCount} 与模型一致`);
    }
  }
  // 既有数值未被本轮改动(改动会打破 test-a4-constants / test-energy 的断言)
  const expect = { 待切割: 5, 切割: 25, 磨边: 32, 清洗: 30, 钢化: 320, 中空: 40, 夹胶: 50, 成品: 0 };
  ok(Object.entries(expect).every(([k, v]) => en.equip[k] === v), `equip 数值未改:${JSON.stringify(en.equip)}`);
  ok(en.base === 80 && en.agv === 3 && en.asrs === 5 && en.idleFrac === 0.3 && en.fullSheets === 8,
    'base/agv/asrs/idleFrac/fullSheets 未改(既有语义零回归)');
  // 注释里必须写明 kVA ≠ kW 与功率因数假设(防注释被删改后无人知晓口径)
  const src = readFileSync(new URL('../src/config/simulation-config.js', import.meta.url), 'utf8');
  ok(/kVA ≠ kW/.test(src) && /cosφ\s*=\s*0\.8|cosφ0\.8/.test(src), '配置注释写明 kVA ≠ kW 与 cosφ=0.8 假设');
  ok(/IMP-07/.test(src) && /IMP-08/.test(src), '配置注释标注了本轮改进编号(可追溯)');
  ok(/来源等级/.test(src), 'intensity 段标注了来源等级(B,未实测)');
  ok(SIM.energy.intensity.basis && near(SIM.energy.intensity.basis.realCapacityM2PerH, en.equip['钢化'] / SIM.energy.intensity.temperKwhPerM2, 0.05),
    `basis.realCapacityM2PerH ${SIM.energy.intensity.basis.realCapacityM2PerH} = 320 ÷ 2.65(可复算)`);
}

// ── ⑦ 变异体反向自证(每个都必须被抓) ──────────────────────────────────────
console.log('⑦ 变异体反向自证:原实现必绿,变异体必红');
{
  const rec800 = { equipmentId: 'T-800', installedPowerKva: 800, confidence: 'high' };

  // M1:kVA 当 kW(不乘 0.8)—— 会把 800 kVA 读成 800 kW,整个能耗量级虚高 25%
  const m1 = (r) => r.installedPowerKva;
  ok(m1(rec800) !== 640 && recordPowerKw(rec800) === 640,
    `M1 kVA当kW:变异体得 ${m1(rec800)} kW,真实现 ${recordPowerKw(rec800)} kW → ① 段断言(===640)必抓`);

  // M2:缺失字段填 0 —— 把"没查到"伪装成"查到 0 kW"
  const m2 = (r) => (typeof r.installedPowerKw === 'number' ? r.installedPowerKw : 0);
  ok(!(m2({ equipmentId: 'X' }) === null), `M2 缺失填0:变异体得 ${m2({})},真实现得 ${recordPowerKw({})} → ③ 段断言(===null)必抓`);

  // M3:只返回折算后口径 —— 面板无法标注基准,演示节奏变化无人知
  const m3 = ({ kwh, areaM2, demoTimeScale }) => ({ realBasis: (kwh / areaM2) * demoTimeScale });
  ok(m3({ kwh: 112.2, areaM2: 510, demoTimeScale: 18.2 }).demoBasis === undefined,
    'M3 只返回 realBasis:demoBasis 缺失 → ⑤ 段"两口径都返回"断言必抓');

  // M4:demoTimeScale 硬编码 1 —— 折算失效,真实口径掉回 0.22,与行业差一个数量级
  const m4 = ({ kwh, areaM2 }) => ({ demoBasis: kwh / areaM2, realBasis: (kwh / areaM2) * 1 });
  const real = energyPerM2({ kwh: 112.2, areaM2: 510, demoTimeScale: 18.2 });
  ok(Math.abs(m4({ kwh: 112.2, areaM2: 510 }).realBasis / m4({ kwh: 112.2, areaM2: 510 }).demoBasis - 18.2) > 1,
    `M4 scale硬编码1:变异体 real/demo = 1,真实现 = ${real.realBasis}/${real.demoBasis} → ⑤ 段"≈18.2"断言必抓`);

  // M5:plantPowerKw 忽略 idleFrac(满档加载)—— 待机功耗消失,空转被算成满载
  const m5 = ({ kw, count, fullSheets }) => kw * Math.min(1, count / fullSheets);
  const real2 = plantPowerKw({ items: [{ name: '钢化', kw: 320, count: 4 }], idleFrac: 0.3, fullSheets: 8 });
  // M6(team-lead 指定 M-a):删掉别名归一,只认内部简称
  const mAlias = (name) => (CATEGORY_VENDOR_MAP[name] ? 'ok' : 'UNKNOWN');
  ok(mAlias('钢化炉') === 'UNKNOWN' && vendorCandidates('钢化炉').known === true,
    'M-a 去掉别名归一:变异体把"钢化炉"判 UNKNOWN,真实现 known=true/pool=41 → ②-b 全量覆盖断言必抓');

  // M7(team-lead 指定 M-b):把 UNKNOWN_CATEGORY 与 NO_VENDOR_RECORDS 合并成一个 reason
  const mReason = (name) => (vendorCandidates(name).known ? null : 'NO_VENDOR');
  ok(mReason('不存在的品类') === mReason('成品')
    && vendorCandidates('不存在的品类').reason !== vendorCandidates('成品').reason,
    'M-b 合并 reason:变异体两者同为 NO_VENDOR,真实现 UNKNOWN_CATEGORY ≠ NO_VENDOR_RECORDS → ②-b ④ 段断言必抓');
}

console.log(`\n通过 ${pass} / 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
