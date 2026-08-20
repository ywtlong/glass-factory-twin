// T-183 防雷接地系统 node 冒烟测试(零 THREE,DOM 缺失兜底,几何纯函数可测)
// 验证:配置归一化防御 + 几何构建数量 + diagram 统一中文标题
import { normalizeLightning, createLightning } from '../src/fx/lightning-protection.js';
import { LIGHTNING } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
}

console.log('== T-183 lightning normalize 配置契约 ==');
const cfg = normalizeLightning(LIGHTNING);
check('enabled 默认开', cfg.enabled === true);
check('factoryRect 矩形 4 边界', cfg.factoryRect.xMin === -55 && cfg.factoryRect.xMax === 55 && cfg.factoryRect.zMin === -18 && cfg.factoryRect.zMax === 30);
check('ridgeY 17', cfg.ridgeY === 17);
check('eaveY 12', cfg.eaveY === 12);
check('strutH 0.10', cfg.strutH === 0.10);
check('bandRadius 0.012', cfg.bandRadius === 0.012);
check('bandColor 0xb8860b', cfg.bandColor === 0xb8860b);
check('rodColor 0x8a6a3a', cfg.rodColor === 0x8a6a3a);
check('rodH 2.0', cfg.rodH === 2.0);
check('rodR 0.04', cfg.rodR === 0.04);
check('downLeadRadius 0.015', cfg.downLeadRadius === 0.015);
check('downLeadColor 0xa07a3a', cfg.downLeadColor === 0xa07a3a);
check('groundColor 0x705030', cfg.groundColor === 0x705030);
check('groundDepth -0.5', cfg.groundDepth === -0.5);
check('testBoxColor 0x4a5360', cfg.testBoxColor === 0x4a5360);
check('testBoxW 0.25', cfg.testBoxW === 0.25);
check('testBoxH 0.35', cfg.testBoxH === 0.35);
check('testBoxD 0.15', cfg.testBoxD === 0.15);
check('spdColor 0x2c3542', cfg.spdColor === 0x2c3542);
check('spdAccent 0x39c6e0', cfg.spdAccent === 0x39c6e0);
check('labelColor 0xc4a060', cfg.labelColor === 0xc4a060);
check('rods 4 角', cfg.rods.length === 4);
check('testBoxes 4 角', cfg.testBoxes.length === 4);
check('spds 4 个(电源/弱电/控制)', cfg.spds.length === 4);
check('labels true', cfg.labels === true);

console.log('\n== T-183 lightning normalize 防御 ==');
const cfgBad = normalizeLightning(null);
check('null 配置兜底 enabled', cfgBad.enabled === true);
check('null 配置兜底 ridgeY', cfgBad.ridgeY === 17);
check('null 配置兜底 bandColor', cfgBad.bandColor === 0xb8860b);
check('null 配置兜底 rods 0', Array.isArray(cfgBad.rods) && cfgBad.rods.length === 0);
check('null 配置兜底 testBoxes 0', Array.isArray(cfgBad.testBoxes) && cfgBad.testBoxes.length === 0);
check('null 配置兜底 spds 0', Array.isArray(cfgBad.spds) && cfgBad.spds.length === 0);
const cfgEmpty = normalizeLightning({});
check('空对象兜底 factoryRect 完整', cfgEmpty.factoryRect.xMin === -55);
check('空对象兜底 rodH', cfgEmpty.rodH === 2.0);
const cfgPart = normalizeLightning({ ridgeY: 'abc', rods: [null, { pos: { x: 1, y: 1, z: 1 } }, { pos: { x: 'a', y: 1, z: 1 } }] });
check('ridgeY 非法回退默认', cfgPart.ridgeY === 17);
check('rods 过滤 null', cfgPart.rods.length === 1);
const cfgCol = normalizeLightning({ bandColor: 0x1000000, rodColor: -1, labelColor: 'abc' });
check('bandColor 越界回退', cfgCol.bandColor === 0xb8860b);
check('rodColor 负数回退', cfgCol.rodColor === 0x8a6a3a);
check('labelColor 字符串回退', cfgCol.labelColor === 0xc4a060);

console.log('\n== T-183 lightning 几何构建 ==');
let sys;
try {
  sys = createLightning(null, LIGHTNING);
} catch (e) {
  console.log('  ✗ createLightning 抛错', e.message);
  fail++;
  sys = null;
}
if (sys) {
  const s = sys.stats;
  check('创建返回 root(Group)', sys.root !== null && sys.root !== undefined);
  check('创建返回 stats', !!s);
  check('接闪带段数 = 4 边', s.bandSegments === 4);
  // 支架:长边 L=110m / 1.5 ≈ 73,短边 L=48m / 1.5 ≈ 32,合计 ≈ 4 边(每边 N-1 个)
  //   4 边 实际 = (110/1.5 - 1) * 2 + (48/1.5 - 1) * 2 ≈ 72*2 + 31*2 = 206
  check(`接闪带支架数 > 100(实际 ${s.bandSupports})`, s.bandSupports > 100);
  check('接闪杆 4 支(厂房四角)', s.rods === 4);
  check('引下线 4 条(沿 4 角立柱)', s.downLeads === 4);
  // 接地体:4 边水平扁钢 + 4 角垂直接地极 = 8 段
  check('接地体段数 = 8(4 边水平 + 4 角垂直接地极)', s.groundSegments === 8);
  check('接地电阻检测箱 4 个', s.testBoxes === 4);
  check('浪涌保护器 SPD 4 个', s.spds === 4);
  check('标识牌(node 无 DOM,实际 0;浏览器端应有 4)', s.labels === 0 || s.labels === 4);
  check('enabled 默认 true', sys.enabled === true);
  check('setEnabled(false) 切换', (() => { sys.setEnabled(false); const t = sys.enabled === false; sys.setEnabled(true); return t; })());

  // diagram 标记统一中文标题
  let diagramCount = 0;
  let titleOk = 0;
  sys.root.traverse((o) => {
    if (o.userData && o.userData.diagram) {
      diagramCount++;
      if (o.userData.diagramTitle === '防雷接地(示意)') titleOk++;
    }
  });
  check(`diagram 构件 ≥ 50(实际 ${diagramCount})`, diagramCount >= 50);
  check(`全部 diagram 构件带统一中文标题(实际 ${titleOk}/${diagramCount})`, titleOk === diagramCount);
}

console.log(`\ntest-lightning: ${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
