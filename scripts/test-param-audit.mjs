// 参数跨层一致性校验器 · 验收测试(交底书02 的可运行举证)
// node scripts/test-param-audit.mjs
//
// 目的:证明"三类判定"被实现为**规则驱动的通用算子**,而非 61 条硬编码断言。
// 同时给出反例:同一套算子,把一个模型值改坏即判定失败并输出阻断码。
import fs from 'node:fs';
import { UPTABLE, AGV, BUTYLCOAT } from '../src/config/equipment-config.js';
import {
  convertUnit, checkRange, checkCoverage, checkWiring, auditAll,
} from '../src/tools/param-audit.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log('  ✓ ' + name); } else { fail += 1; console.log('  ✗ ' + name); }
};

// 三处源码文本(接线校验的输入;模块本身不读盘)
const src = {
  configSrc: fs.readFileSync('src/config/equipment-config.js', 'utf8'),
  collectorSrc: fs.readFileSync('src/main.js', 'utf8'),
  panelSrc: fs.readFileSync('src/data/device-monitor.js', 'utf8'),
};

console.log('① 单位归一(第 3 款:换算至同一单位后再判定)');
ok(Math.abs(convertUnit(1.68, 'rad', 'deg') - 96.26) < 0.02, '1.68 rad → 96.26 deg');
ok(Math.abs(convertUnit(180, 'deg', 'rad') - Math.PI) < 1e-9, '180 deg → π rad');
ok(convertUnit(0.57, 'm', 'mm') === 570, '0.57 m → 570 mm');
try { convertUnit(1, 'kg', 'mm'); ok(false, '未登记换算对应抛错'); }
catch { ok(true, '未登记换算对抛错(不静默通过)'); }

console.log('② 区间包含(第 3 款:落入闭区间判定通过)');
ok(checkRange(96.26, 95, 98).ok === true, '96.26 ∈ [95,98] 通过');
ok(checkRange(68.75, 95, 98).ok === false, '68.75 ∉ [95,98] 判为区间不包含');
ok(checkRange(-80, -90, -70).ok === true, '-80 ∈ [-90,-70] 通过');

console.log('③ 覆盖判定(第 4 款:由几何分量推导可达区间,须覆盖全部档位)');
// 外距 = 2×单侧叉齿中心距 + 叉齿宽度;叉齿中心距可调幅 ±adjustAmp/2
const deriveOutside = (amp = AGV.spacingIdle.adjustAmp) => {
  const z0 = AGV.fork.tineZ;
  const w = AGV.fork.spec.tineW;
  return [2 * (z0 - amp / 2) + w, 2 * (z0 + amp / 2) + w].map((v) => v * 1000); // m → mm
};
const [oLo, oHi] = deriveOutside();
ok(Math.round(oLo) === AGV.fork.spec.outsideMinMm,
   `推导下界 ${oLo.toFixed(1)}mm 与官方最小档 ${AGV.fork.spec.outsideMinMm}mm 一致`);
ok(Math.round(oHi) === AGV.fork.spec.outsideMaxMm,
   `推导上界 ${oHi.toFixed(1)}mm 与官方最大档 ${AGV.fork.spec.outsideMaxMm}mm 一致`);
const cov = checkCoverage([oLo, oHi], [AGV.fork.spec.outsideMinMm, AGV.fork.spec.outsideMaxMm]);
ok(cov.ok === true, '可达区间覆盖 570~680 两档 → 通过');
// 反例:调节幅度减半 → 上界够不到 680
const [nLo, nHi] = deriveOutside(AGV.spacingIdle.adjustAmp * 0.5);
const covBad = checkCoverage([nLo, nHi], [570, 680]);
ok(covBad.ok === false, `调节幅度减半后上界 ${nHi.toFixed(1)}mm 不足 680 → 判覆盖不足`);
ok(covBad.missing.length === 2 && covBad.missing.every((m) => /下界|上界/.test(m)),
   '覆盖不足时逐项输出下界与上界的缺失说明');

console.log('④ 跨层接线(第 5 款:以标识为键在三处校验)');
// 实际工程中三层键名不同:配置侧 workKpa、展示侧 vacKpa —— 这类映射正是断链高发处
ok(UPTABLE.flip.vac.spec.workKpa !== undefined && /vacKpa/.test(src.panelSrc),
   '配置侧 workKpa 与展示侧 vacKpa 为不同键名(映射关系)');
const w = checkWiring({ config: 'workKpa', collector: 'vacKpa', panel: 'vacKpa' }, src);
ok(w.inConfig === true, '配置模块中存在 workKpa 取值定义');
ok(w.inCollector === true, '采集器以引用配置路径的形式赋值 vacKpa(非硬编码)');
ok(w.inPanel === true, '监控面板存在 vacKpa 显示行声明');
ok(w.ok === true && w.mapped === true, '三层键名映射下接线完整,且标记为 mapped');
const wBad = checkWiring('__not_a_real_key__', src);
ok(wBad.ok === false && wBad.missing.length >= 3, '不存在的标识在三处均报缺失并逐项列出');
// 反例:只改采集器一侧的键名(模拟改名漏改)
const wBroken = checkWiring({ config: 'workKpa', collector: 'vacKpaRenamed', panel: 'vacKpa' }, src);
ok(wBroken.ok === false && wBroken.inConfig && wBroken.inPanel && !wBroken.inCollector,
   '仅采集器键名不一致即判断链,另两处仍判命中');

console.log('⑤ 规则驱动:同一算子跑多条规则(证明可复用,非一次性硬编码)');
const rules = [
  {
    id: 'flipAngle', label: '上片台翻转角度',
    official: { min: 95, max: 98, unit: 'deg', source: '瑞龙 SY-4028' },
    model: { kind: 'single', value: UPTABLE.idle.flipMax, unit: 'rad' },
  },
  {
    id: 'forkOutside', label: 'AGV 货叉外距',
    official: { slots: [570, 680], unit: 'mm', source: 'Global AGV L12' },
    model: { kind: 'derived', compute: () => deriveOutside(), unit: 'mm' },
  },
  {
    id: 'vacPress', label: '上片台真空压力',
    official: { min: -90, max: -70, unit: 'kPa', source: '瑞龙 SY-4028' },
    model: { kind: 'single', value: UPTABLE.flip.vac.spec.workKpa, unit: 'kPa' },
    wire: { key: { config: 'workKpa', collector: 'vacKpa', panel: 'vacKpa' }, devices: ['uptable'] },
  },
  {
    id: 'glueTemp', label: '丁基胶打胶温度',
    official: { min: 100, max: 140, unit: 'C', source: '济南盛信' },
    model: { kind: 'single', value: BUTYLCOAT.spec.workTempC, unit: 'C' },
  },
];
const rep = auditAll(rules, src);
ok(rep.total === 4, '4 条规则全部进入裁决');
ok(rep.failed === 0, '全部规则通过');
ok(rep.exitCode === 0, '通过时退出码为 0(可作构建门禁)');

console.log('⑥ 阻断语义:改坏一个值即产出不一致项与非零退出码');
const flawed = [
  ...rules,
  {
    id: 'flipAngleBroken', label: '翻转角度(反例:沿用修正前 1.2rad)',
    official: { min: 95, max: 98, unit: 'deg', source: '瑞龙 SY-4028' },
    model: { kind: 'single', value: 1.2, unit: 'rad' },
  },
];
const repBad = auditAll(flawed, src);
ok(repBad.failed === 1, '仅反例那一条失败,其余不受牵连');
ok(repBad.exitCode === 1, '存在不一致项时退出码为 1');
const v0 = repBad.violations[0];
ok(v0.id === 'flipAngleBroken' && v0.violations[0].kind === 'range', '不一致项带出判定类型(range)');
ok(Math.abs(v0.violations[0].value - 68.75) < 0.02, '不一致项带出实测值 68.75deg');

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
