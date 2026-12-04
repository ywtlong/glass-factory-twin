// P1 ⑤ 首子项(2026-11-08):ISA-101 设备状态色「单一事实源」守卫
// 溯源 docs/cockpit-interaction-redesign.md §3.3 / docs/authenticity-params.md §16
//
// 2026-11-08 23:01 M2 报告收口(P1-2):独立证伪复核指出旧版 ⑤ 是「本地对象副本演示」
//   (不触及生产源码)、:70 是恒真同义反复、idle==run 使徽章键错映射在色值层不可检出。
// 2026-11-08 23:31 M2 报告送达收口(5 项 P2):
//   P2-A ⑤ 仍属「变异副本 + 自写 inline 断言」的演示,并未把变异注入 ①② 判据重跑 →
//        抽出可复用 paletteVerdict(mod),①② 与 ⑤ 共用同一判据函数;
//   P2-B 「堵住键错映射盲区」的是独立键锚而非 label 断言 → 归因订正;
//   P2-C codeOnly 不处理 /* */ 块注释、逐行重置引号状态 → 改跨行状态机 + 四类注入自测;
//   P2-D ⑥ 段退化为存在性断言且采信文档自我声明 → 补 §16.2 表行结构化对照 + 代码侧判据;
//   P2-E 全局 dim 仍只写不读 → 断言产品侧真实消费者 __STATUSCOLOR__.allNormal()。
//
// 判据(M5 可证伪,非存在性断言):
//   ① 权威值对照:四态色值逐项等于设计文档 §3.3 官方色板(独立字面量,不 import 业务常量);
//   ② 三处同源:device-monitor 快照 status.color / 3D 徽章 BADGE_COLORS / 面板级
//      PANEL_STATUS_COLORS(含 statusColorMap/applyAdvancedGray/mapBadgeToPanel)
//      对同一状态词**逐位相等**;徽章键与中文标签用独立字面量锚定(非同义反复);
//   ③ 无第 4 种状态色:四态色值集合基数 = 3(中性灰 / 琥珀 / 红),
//      idle==run==中性灰,不含旧运行绿 #5ad06a / 旧面板蓝 #3b82f6;
//   ④ 运行时接线:syncPanelStatus 把设备状态归一后写 panelStatus + gray,
//      synced = 设备数,异常设备不 dim;全局 dim 须有产品侧读取(非只写不读死字段);
//   ⑤ 证伪对照:**变异生产源码文本 → data: URL 动态加载 → 注入 ①② 同一判据函数
//      paletteVerdict(mod) 重跑**,原始模块 0 违规、变异 A/B 必须返回违规项;
//      若判据函数被改成恒返回空数组,⑤ 段立即失败(非自证);
//   ⑥ 文档-代码一致性:params §16.2 **表行「模型取值」列结构化解析**逐项对照权威值
//      (不是扫色值字样),符合性判定由代码侧判据支撑,并含回填防漂移断言;
//   ⑦ 剥离注释后扫旧色值(codeOnly 跨行状态机)+ 四类注入式自测(块注释/跨行模板串/字符串 // /可执行旧色);
//   ⑧ device-panel 状态灯由单一事实源派生(初始灯色不再残留就绪绿)。
//
// 注意:本文件**不 import** src/config/status-palette.js 的常量作为期望值 ——
// 期望值一律独立写死,避免「登记值自证」(M2 红队历史缺陷范式)。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATUS_PALETTE, STATUS_KEYS, normalizeStatusCls, isException,
  hexOfStatus, hexNumOfStatus, statusColorMap, badgeKeyOf,
  mapBadgeToPanel, applyAdvancedGray, statusPaletteSignature,
  PANEL_STATUS_COLORS, syncPanelStatus,
} from '../src/config/status-palette.js';
import { BADGE_COLORS, badgeKeyOfStatus } from '../src/fx/device-status-badge.js';
import { DeviceMonitor } from '../src/data/device-monitor.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// 设计文档 §3.3 权威色板(独立字面量,唯一期望来源)
const SPEC = Object.freeze({
  idle:  '#8a95a3', // 正常/待机 — 中性灰
  run:   '#8a95a3', // 正常/运行 — 中性灰(§3.3「一切正常态用灰」)
  warn:  '#BA7517', // 预警/注意 — 琥珀
  alarm: '#E24B4A', // 报警/危险 — 红
});
// 徽章键 / 中文标签:同样独立写死,不调用业务映射函数求值(防同义反复 + 堵键错映射盲区)
const KEY_OF = Object.freeze({ idle: 'STANDBY', run: 'RUNNING', warn: 'WARN', alarm: 'ALARM' });
const LABEL_OF = Object.freeze({ idle: '待机', run: '运行', warn: '警示', alarm: '报警' });
const KEYS4 = Object.freeze(['idle', 'run', 'warn', 'alarm']);
const HEX = /^#[0-9a-fA-F]{6}$/;

// 注释剥离器(M2 P2-C 修复):跨行状态机,处理 // 行注释 / /* */ 块注释 /
// 单双引号 / 跨行模板串 / 转义;quote 状态跨行保持,不再逐行重置。
// 用途:扫旧色值残留时,溯源注释里引用的旧色值不得算成产品代码残留。
function codeOnly(src) {
  const s = String(src);
  let out = '', i = 0, state = 'code', quote = null;
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; out += '  '; i += 2; continue; }
      if (c === '\'' || c === '"' || c === '`') { state = 'str'; quote = c; out += c; i++; continue; }
      out += c; i++; continue;
    }
    if (state === 'line') {
      if (c === '\n') { state = 'code'; out += '\n'; } else { out += ' '; }
      i++; continue;
    }
    if (state === 'block') {
      if (c === '*' && n === '/') { state = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' '; i++; continue;
    }
    // state === 'str':跨行模板串内容(含 //)原样保留,不误截断同行后续可执行代码
    if (c === '\\') { out += c + (n || ''); i += 2; continue; }
    out += c; i++;
    if (c === quote) { state = 'code'; quote = null; }
  }
  return out;
}

// ①② 段的核心判据(M2 P2-A 修复):抽成可复用函数,对「任一 palette 模块实例」求值。
// 期望值全部来自独立字面量 SPEC / KEY_OF,不来自被测模块自身 → 非自证。
// ⑤ 段把生产源码的变异模块注入**同一个函数**重跑,而非另写一套演示断言。
function paletteVerdict(mod) {
  const issues = [];
  let map = {};
  try { map = mod.statusColorMap(); } catch { issues.push('statusColorMap 抛错'); }
  for (const k of KEYS4) {
    if (mod.STATUS_PALETTE[k] !== SPEC[k]) issues.push(`色值:${k}`);
    if (mod.hexOfStatus(k) !== SPEC[k]) issues.push(`hexOfStatus:${k}`);
    if (mod.PANEL_STATUS_COLORS[k] !== SPEC[k]) issues.push(`面板级:${k}`);
    if (map[k] !== SPEC[k]) issues.push(`statusColorMap:${k}`);
    if (mod.badgeKeyOf(k) !== KEY_OF[k]) issues.push(`徽章键:${k}`);
  }
  if (mod.statusPaletteSignature().length !== 3) issues.push('色值集合基数');
  if (mod.STATUS_PALETTE.idle !== mod.STATUS_PALETTE.run) issues.push('idle==run');
  return issues;
}

// 静态 import 的生产模块(与 ⑤ 段 data: URL 加载的变异模块形态一致,可送入同一判据)
const baseMod = {
  STATUS_PALETTE, hexOfStatus, PANEL_STATUS_COLORS, statusColorMap,
  badgeKeyOf, statusPaletteSignature,
};

// 把源码文本变异为可独立加载的模块(被测模块零相对 import,data: URL 可直接求值)
const asModuleUrl = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;

section('① 权威值对照(参数对照断言,非存在性)');
{
  for (const k of KEYS4) {
    assert(STATUS_PALETTE[k] === SPEC[k], `${k} = ${SPEC[k]}(§3.3),实际 ${STATUS_PALETTE[k]}`);
  }
  assert(JSON.stringify(STATUS_KEYS) === JSON.stringify(KEYS4), '四态状态词恰 4 个且顺序稳定');
  assert(Object.isFrozen(STATUS_PALETTE), '色板冻结,防运行时污染');
  assert(Object.isFrozen(KEY_OF) && Object.isFrozen(LABEL_OF), '独立字面量锚表冻结(期望值不可被被测模块污染)');
  // P2-A:①② 的核心判据本体 = paletteVerdict;对原始生产模块必须 0 违规
  const v0 = paletteVerdict(baseMod);
  assert(v0.length === 0, `①② 同一判据函数作用于原始生产模块 0 违规(实际 ${v0.join('/')})`);
  assert(paletteVerdict({ ...baseMod, STATUS_PALETTE: { ...STATUS_PALETTE, run: '#639922' } }).length > 0,
    '反向自证守卫:把色板换成就绪绿,判据函数必须返回违规(证明非恒真)');
}

section('② 三处同源:面板级 / 3D 徽章 / device-monitor 快照逐位相等 + 徽章键·标签独立锚定');
{
  const m = statusColorMap();
  for (const cls of STATUS_KEYS) {
    assert(m[cls] === SPEC[cls], `statusColorMap().${cls} = 权威值`);
    assert(PANEL_STATUS_COLORS[cls] === SPEC[cls], `PANEL_STATUS_COLORS.${cls} = 权威值`);
    assert(hexOfStatus(cls) === SPEC[cls], `hexOfStatus('${cls}') = 权威值`);
    assert(hexNumOfStatus(cls) === parseInt(SPEC[cls].slice(1), 16), `hexNumOfStatus('${cls}') 与 hex 同源`);
    assert(mapBadgeToPanel(cls).color === SPEC[cls], `mapBadgeToPanel('${cls}').color = 权威值`);
    const bk = badgeKeyOf(cls);
    assert(BADGE_COLORS[bk].css === SPEC[cls], `BADGE_COLORS.${bk}.css = 权威值(${cls})`);
    assert(BADGE_COLORS[bk].hex === parseInt(SPEC[cls].slice(1), 16), `BADGE_COLORS.${bk}.hex = 权威值(${cls})`);
    // M2 P1-2 修复:旧版 `badgeKeyOfStatus({cls}) === bk` 是恒真同义反复(前者直接调后者)。
    // 改为「独立字面量锚表」判定,任何一侧映射被篡改都会失败。
    assert(bk === KEY_OF[cls], `badgeKeyOf('${cls}') = ${KEY_OF[cls]}(独立字面量锚点)`);
    assert(badgeKeyOfStatus({ cls }) === KEY_OF[cls], `badgeKeyOfStatus('${cls}') = ${KEY_OF[cls]}(独立字面量,非同义反复)`);
    // P2-B 归因订正:用独立键锚索引的 label 断言只校验「标签字段本身」,与 badgeKeyOf 返回值无关,
    // 抓不到键错映射;堵住盲区的是上面两条独立键锚断言与 ⑤ 段 paletteVerdict 的「徽章键」项。
    assert(BADGE_COLORS[KEY_OF[cls]].label === LABEL_OF[cls], `徽章标签字段本身正确(${cls} → ${LABEL_OF[cls]},不用于检出键错映射)`);
    assert(applyAdvancedGray({ p: cls }).p.accent === SPEC[cls], `applyAdvancedGray('${cls}').accent = 权威值`);
  }
  // re-export 兼容性:fx 层导出的面板级函数必须与 config 单一源是同一个引用
  const fxSrc = read('src/fx/device-status-badge.js');
  assert(fxSrc.includes("from '../config/status-palette.js'"), 'fx 层从单一事实源派生(re-export/import)');
  assert(/export\s*\{[^}]*PANEL_STATUS_COLORS[^}]*\}\s*from\s*'\.\.\/config\/status-palette\.js'/.test(fxSrc),
    'fx 层 re-export 面板级纯函数,既有 import 零破坏');
  // device-monitor 快照四态逐位同源(用真实 DeviceMonitor 驱动每一态)
  const dm = new DeviceMonitor();
  const probes = [
    ['igpress', { active: true, params: { pressMpa: 0.85, workCount: 1 } }, 'run'],
    ['igpress', { active: false, params: { pressMpa: 0.5, workCount: 0 } }, 'idle'],
    ['autoclave', { active: true, params: { pressure: 1.6, temp: 132, doorOpen: 0 } }, 'warn'],
    ['furnace', { active: true, params: { t1: 700, t2: 730, t3: 721, t4: 690, loadPct: 50, tempOver: 1, workCount: 14 } }, 'alarm'],
  ];
  for (const [key, raw, cls] of probes) {
    dm.update(0, { [key]: raw });
    const st = dm.snapshot(key).status;
    assert(st.cls === cls, `DeviceMonitor('${key}').status.cls = ${cls}(实际 ${st.cls})`);
    assert(st.color === SPEC[cls], `DeviceMonitor('${key}').status.color = ${SPEC[cls]}(实际 ${st.color})`);
    assert(st.color === BADGE_COLORS[badgeKeyOf(cls)].css, `快照色与 3D 徽章同源(${cls})`);
    assert(st.color === PANEL_STATUS_COLORS[cls], `快照色与面板级同源(${cls})`);
  }
  const dmSrc = read('src/data/device-monitor.js');
  assert(dmSrc.includes("from '../config/status-palette.js'"), 'device-monitor 从单一事实源取色');
}

section('③ 无第 4 种状态色 + ISA-101 正常态不上色');
{
  const sig = statusPaletteSignature();
  assert(sig.length === 3, `色值集合基数 = 3(实际 ${sig.length}: ${sig.join('/')})`);
  assert(JSON.stringify(sig) === JSON.stringify(['#8a95a3', '#BA7517', '#E24B4A'].sort()), '集合恰为 灰/琥珀/红');
  assert(STATUS_PALETTE.idle === STATUS_PALETTE.run, 'idle/run 同值(正常态一律灰)');
  assert(isException('idle') === false && isException('run') === false, '正常态非异常');
  assert(isException('warn') === true && isException('alarm') === true, '异常态 = warn/alarm');
  assert(!sig.includes('#5ad06a') && !sig.includes('#3b82f6'), '不含旧运行绿 / 旧面板蓝');
  const g = applyAdvancedGray({ a: 'idle', b: 'run', c: 'warn', d: 'alarm' });
  assert(g.a.dim === true && g.b.dim === true, '正常态进入高级灰(dim)');
  assert(g.c.dim === false && g.d.dim === false, '异常态(warn/alarm)均不灰化');
  assert(g.c.accent === '#BA7517' && g.d.accent === '#E24B4A', '异常态 accent = 琥珀/红(颜色只留给异常)');
}

section('④ 运行时接线:syncPanelStatus 消除死代码孤岛 + dim 真实消费者');
{
  const keys = ['loading', 'cutting', 'edging', 'furnace', 'iglight', 'lamination', 'asrs'];
  const dm = new DeviceMonitor();
  dm.update(0, { furnace: { active: true, params: { t1: 700, t2: 730, t3: 721, t4: 690, loadPct: 50, tempOver: 1, workCount: 14 } } });
  const r = syncPanelStatus((k) => dm.snapshot(k).status, keys);
  assert(r.synced === keys.length, `synced = 设备数 ${keys.length}(实际 ${r.synced})`);
  assert(Object.keys(r.panelStatus).length === keys.length, 'panelStatus 覆盖每一台关键设备徽章(P1 ⑤ 判据)');
  assert(r.panelStatus.furnace === 'alarm', '报警设备归一为 alarm');
  assert(r.gray.furnace.dim === false, '报警设备不进入高级灰(异常高亮)');
  assert(r.gray.furnace.accent === '#E24B4A', '报警设备 accent = 权威红');
  assert(Object.keys(r.panelStatus).every((k) => STATUS_KEYS.includes(r.panelStatus[k])), '全部状态词落在四态内');
  // 防御:快照 getter 抛错 / 返回 null / 非函数 → 一律回退 idle,不抛出
  const r2 = syncPanelStatus(() => { throw new Error('boom'); }, ['a', 'b']);
  assert(r2.panelStatus.a === 'idle' && r2.panelStatus.b === 'idle', 'getter 抛错 → idle(不中断主循环)');
  const r3 = syncPanelStatus(null, ['x']);
  assert(r3.panelStatus.x === 'idle' && r3.synced === 1, '非函数 snapshotOf → idle');
  assert(JSON.stringify(syncPanelStatus(() => null, [])) === JSON.stringify({ panelStatus: {}, gray: {}, synced: 0 }), '空键表 → 空结果');
  // main.js 接线静态守卫:0.25s 节流块调用 + 写入 state + 钩子暴露 SOURCE
  const main = read('src/main.js');
  assert(main.includes("from './config/status-palette.js'"), 'main.js import 单一事实源');
  assert(/const sc = syncPanelStatus\(\(k\) => deviceMonitor\.snapshot\(k\)\.status, BADGE_KEYS\)/.test(main),
    '主循环 0.25s 节流块调用 syncPanelStatus(BADGE_KEYS)');
  assert(/statusColorState\.panelStatus = sc\.panelStatus/.test(main)
    && /statusColorState\.gray = sc\.gray/.test(main), '接线写入 panelStatus / gray(非空壳)');
  assert(main.includes('SOURCE: STATUS_PALETTE'), '__STATUSCOLOR__ 钩子暴露单一事实源供真机探针');
  // M2 P2-3 / P2-E:dim 从「恒 true」到「随状态变化」再到「有产品侧读取」,三步分别守卫
  assert(/statusColorState\.dim\s*=/.test(main), 'statusColorState.dim 由接线写入,不再是恒 true');
  assert(/allNormal:\s*\(\)\s*=>\s*statusColorState\.dim\s*===\s*true/.test(main),
    'dim 有产品侧真实读取消费者 __STATUSCOLOR__.allNormal()(非只写不读死字段)');
  assert((main.match(/statusColorState\.dim/g) || []).length > 1,
    'main.js 中 dim 引用 > 1 处(写入 + 读取),死字段已消除');
}

section('⑤ 证伪对照:变异生产源码 → 注入 ①② 同一判据函数重跑(P2-A 根治)');
{
  const paletteSrc = codeOnly(read('src/config/status-palette.js'));
  // 变异 A:把 run 改成就绪绿。若生产源码真的已被改绿,此变异前提不成立且 ① 段已检出回归。
  const mutA = paletteSrc.replace(/run:\s*'#8a95a3'/, "run:   '#639922'");
  assert(mutA !== paletteSrc, '变异 A 命中生产源码 run 色值定义(前提非恒真;若源码已坏则 ① 段已失败)');
  const modA = await import(asModuleUrl(mutA));
  assert(modA.STATUS_PALETTE.run === '#639922', '变异 A 加载成功:run = 就绪绿');
  assert(modA.statusPaletteSignature().length === 4, '变异 A:出现第 4 种状态色');
  // P2-A 核心:把变异模块送进 ①② 段用的同一个 paletteVerdict,而不是另写演示断言
  const vA = paletteVerdict(modA);
  assert(vA.length > 0, '⑤ 段把变异 A 注入 ①② 同一判据函数 → 返回违规项(非自写演示)');
  assert(vA.includes('色值:run'), '判据函数检出:run 色值偏离 §3.3 权威值');
  assert(vA.includes('色值集合基数') && vA.includes('idle==run'), '判据函数检出:集合基数变 4 / idle≠run');
  assert(paletteVerdict(baseMod).length === 0 && vA.length > 0,
    '同一判据对原始模块通过、对变异模块失败(证伪对照非恒真、非恒假)');
  // 变异 B:徽章键错映射 run → STANDBY。色值层仍逐位同源,只有独立键锚能检出。
  const mutB = paletteSrc.replace("if (n === 'run') return 'RUNNING';", "if (n === 'run') return 'STANDBY';");
  assert(mutB !== paletteSrc, '变异 B 命中生产源码的徽章键映射');
  const modB = await import(asModuleUrl(mutB));
  assert(modB.badgeKeyOf('run') === 'STANDBY', '变异 B 加载成功:run 错映射到 STANDBY');
  assert(modB.hexOfStatus('run') === SPEC.run, '变异 B:色值层仍逐位同源(证明光靠色值判据抓不到键错映射)');
  const vB = paletteVerdict(modB);
  assert(vB.includes('徽章键:run'), '⑤ 段判据函数检出键错映射(堵盲区的机制是独立键锚项)');
  assert(vB.length === 1, '变异 B 仅 1 项违规(色值/面板级/标签全部零违规,精确命中盲区)');
  // P2-B:两种 label 断言形态的能力边界,据实标注
  assert(BADGE_COLORS[KEY_OF.run].label === LABEL_OF.run,
    '独立键锚索引的 label 断言只校验标签字段,与 badgeKeyOf 返回值无关(不用于检出键错映射)');
  assert(BADGE_COLORS[modB.badgeKeyOf('run')].label !== LABEL_OF.run,
    '用被测返回值索引的 label 断言能发现错映射,但这是另一形态,不冒充独立键锚的能力');
  // 本地同构判据(仅作判据区分能力演示,如实标注不冒充源码篡改检出):
  const sameSource = (palette, badge, panel) => STATUS_KEYS.every((cls) => {
    const bk = KEY_OF[cls];
    return palette[cls] === badge[bk].css && badge[bk].css === panel[cls];
  });
  assert(sameSource(STATUS_PALETTE, BADGE_COLORS, PANEL_STATUS_COLORS) === true, '当前实现三处同源成立');
  const badBadge = { ...BADGE_COLORS, RUNNING: { ...BADGE_COLORS.RUNNING, css: '#5ad06a' } };
  assert(sameSource(STATUS_PALETTE, badBadge, PANEL_STATUS_COLORS) === false, '本地演示:3D 徽章改回旧运行绿 → 判据为假');
  const badPanel = { ...PANEL_STATUS_COLORS, run: '#3b82f6' };
  assert(sameSource(STATUS_PALETTE, BADGE_COLORS, badPanel) === false, '本地演示:面板级改回旧蓝 → 判据为假');
  assert(isException('run') === false, 'run 属正常态(证伪:若判异常则高级灰失效)');
}

section('⑥ 文档-代码一致性(M1 表行与代码同轮同改;P2-D 结构化对照)');
{
  const params = read('docs/authenticity-params.md');
  assert(params.includes('§16'), 'params 新增 §16 状态色对照表');
  assert(params.includes('#8a95a3') && params.includes('#BA7517') && params.includes('#E24B4A'),
    'params 含三个权威色值字样(仅作最低门槛,不冒充「与代码同源」)');
  // P2-D 修复:真正解析 §16.2 表行「模型取值」列(第 3 列),逐项与 §3.3 权威值对照
  const sec162 = params.split('### 16.2')[1].split('### 16.3')[0];
  const rows = sec162.split('\n').filter((l) => /^\|/.test(l));
  const rowNames = ['正常/待机态色', '正常/运行态色', '预警/注意态色', '报警/危险态色'];
  const modelHexOf = (row) => {
    const cells = row.split('|').map((s) => s.trim());
    const m = (cells[3] || '').match(/#[0-9a-fA-F]{6}/);
    return m ? m[0] : null;
  };
  const parsed = rowNames.map((name) => {
    const r = rows.find((l) => l.includes(name));
    return r ? modelHexOf(r) : null;
  });
  assert(rows.length >= 8, `§16.2 对照表结构化解析:表行 ${rows.length} 行(含表头/分隔行)`);
  assert(parsed.every((v) => typeof v === 'string' && HEX.test(v)), '四行状态色表行均解析出「模型取值」列色值');
  for (let i = 0; i < KEYS4.length; i++) {
    assert(parsed[i] === SPEC[KEYS4[i]], `§16.2 模型取值列(${KEYS4[i]}) = 权威值 ${SPEC[KEYS4[i]]}(结构化对照,非扫字样)`);
  }
  // P2-D:符合性判定由代码侧判据支撑,不采信文档自我声明(文档只做「登记存在」的漂移检测)
  assert(paletteVerdict(baseMod).length === 0, '代码侧判据 0 违规(「符合」判定的真实依据)');
  assert(params.includes('**符合(本轮子项)**') && params.includes('本轮 mesh 增量 **0**'),
    'params 登记判定与口径边界(存在性,仅防漂移,不作符合性证据)');
  const design = read('docs/cockpit-interaction-redesign.md');
  assert(design.includes('#8a95a3') && design.includes('#BA7517') && design.includes('#E24B4A'),
    '设计文档 §3.3 权威色板在位');
  assert(design.includes('单一事实源'), '设计文档登记单一事实源落地状态');
  const backlog = read('BACKLOG.md');
  assert(backlog.includes('status-palette.js'), 'BACKLOG 完成记录指向单一事实源文件');
  // M2 P1-1 订正(回填前这些断言应失败 = 守卫能抓文档漂移):
  assert(!backlog.includes('不是放宽判据'), 'BACKLOG 已清除「不是放宽判据」失实措辞');
  assert(backlog.includes('未达成 07:19 示例判据'), 'BACKLOG 如实登记「本轮未达成 07:19 示例判据」');
  assert(!/三处实际渲染\(KPI 卡/.test(params), 'params §16 内「三处」不再指代第二组对象(定义滑动已订正)');
  assert(params.includes('probe-status-palette-live.mjs'), 'params §16 守卫清单补登记真机探针');
  assert(design.includes('probe-status-palette-live.mjs'), '设计文档 §5 交付物清单补登记真机探针');
  assert(params.includes('m2-recheck-status-palette-20261108.mjs'), 'params §16 补登记异源复核脚本');
  // 23:31 轮回填防漂移断言(回填前须失败,证明守卫能抓文档漂移)
  assert(params.includes('23:31 M2 报告送达收口'), 'params §16.5 追加 23:31 报告送达收口记录');
  assert(backlog.includes('2026-11-08 23:31 U-14 PDCA'), 'BACKLOG 追加 23:31 完成记录');
  assert(design.includes('m2-recheck-pdca-20261108-2331.mjs'), '设计文档 §5 补登记 23:31 异源行为级复算脚本');
}

section('⑦ 剥离注释后扫旧色值(codeOnly 跨行状态机 + 四类注入式自测)');
{
  const dmSrc = read('src/data/device-monitor.js');
  assert(!/#ff5a5a|#ffb03c|#5ad06a|#8a97a5/.test(codeOnly(dmSrc)), 'device-monitor 可执行代码内 4 个旧硬编码色已清除');
  // 注入 1:行注释里出现旧色值不算残留;字符串里的 // 不得被误当注释截断
  const injected = 'const a = "#8a95a3"; // 溯源旧色 #5ad06a\n' +
    "const url = 'a//b'; const keep = '#BA7517';\n";
  assert(/#5ad06a/.test(injected), '注入自测前提:原文确实含注释旧色值(非恒真)');
  assert(!/#5ad06a/.test(codeOnly(injected)), 'codeOnly 剥离 // 行注释后零命中');
  assert(codeOnly(injected).includes('#8a95a3') && codeOnly(injected).includes('#BA7517'),
    'codeOnly 保留可执行代码(含字符串内 // 所在行),不过度剥离');
  // 注入 2(P2-C 假阳性):块注释里的溯源旧色值必须被剥离
  const blockInjected = '/* 溯源旧色 #5ad06a */\nconst good = "#8a95a3";\n';
  assert(/#5ad06a/.test(blockInjected), '块注释注入前提:原文含旧色值');
  assert(!/#5ad06a/.test(codeOnly(blockInjected)), 'codeOnly 剥离 /* */ 块注释(修复 P2-C 假阳性)');
  assert(codeOnly(blockInjected).includes('#8a95a3'), '块注释剥离不过度:后续可执行代码保留');
  // 注入 3(P2-C 假阴性):跨行模板串内的 // 不是注释,同行后面的可执行旧色值必须检出
  const tplInjected = 'const t = `line1\n// 模板串内容`; const bad = "#5ad06a";\n';
  assert(/#5ad06a/.test(tplInjected), '跨行模板串注入前提:可执行代码含旧色值');
  assert(/#5ad06a/.test(codeOnly(tplInjected)),
    'codeOnly 跨行状态机:模板串内 // 不误截断,同行可执行旧色仍检出(修复 P2-C 假阴性)');
  // 注入 4:反向守卫 —— 纯可执行代码里的旧色值仍会被检出
  const noComment = 'const x = "#5ad06a";';
  assert(/#5ad06a/.test(codeOnly(noComment)), 'codeOnly 反向守卫:可执行代码里的旧色值仍会被检出');
  // 当前被扫的三个产品文件不因新剥离器产生扫描结论漂移
  for (const f of ['src/config/status-palette.js', 'src/data/device-monitor.js', 'src/ui/device-panel.js']) {
    assert(!/\/\*/.test(read(f)), `${f} 当前无块注释(新剥离器不引入假阴性)`);
  }
}

section('⑧ 渲染层状态灯归一(M2 P2-2 DOM 侧 / P2-8 初始灯色)');
{
  const dp = read('src/ui/device-panel.js');
  assert(dp.includes('hexOfStatus'), 'device-panel 状态灯由单一事实源派生,不再消费任意注入 hex');
  assert(!/#5ad06a|var\(--scada-green-bright\)/.test(codeOnly(dp).split('const cs =')[0]),
    '设备面板初始状态灯不再是「就绪绿」(正常态一律中性灰)');
  const fx = read('src/fx/device-status-badge.js');
  assert(!/run 运行\(绿\)/.test(fx), 'fx 层过时注释「run 运行(绿)」已订正');
  const main = read('src/main.js');
  assert(!/运行绿\/待机灰\/警示黄\/报警红/.test(main), 'main.js 过时注释已订正');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
