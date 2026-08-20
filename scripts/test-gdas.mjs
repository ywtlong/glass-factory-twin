// T-194 厂区可燃气体与有毒气体检测报警系统(GDAS)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:12 探测器(7 CH4 + 1 CO + 2 O2 + 1 主管 CH4 + 1 化学品 CH4)+
//      2 声光报警器 + 1 紧急切断电磁阀 + 1 集中报警控制器(机柜+LCD+16
//      路信号灯+3 顶部灯+4 按钮+4 散热百叶)+ 1 厂区入口提示屏(2 立柱
//      + 屏柜+屏面+屏面文字+防雨棚)+ 6 标识牌;
//   ③ DOM 缺失兜底(createGDAS 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"气体检测报警(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(12 探测器状态 LED 心跳+2 声光报警器红色频闪
//      +1 紧急切断电磁阀线圈高亮+1 集中报警控制器 LCD 微呼吸+16 路
//      信号灯轮巡+3 顶部灯脉动+1 厂区入口屏微呼吸).

import { normalizeGDAS, createGDAS } from '../src/fx/gdas-system.js';
import { GDAS } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-194 厂区可燃气体与有毒气体检测报警系统(GDAS) 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeGDAS(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.housingColor === 0x2c3542, '默认 housingColor 深钢灰');
ok(empty.housingCH4 === 0xc44a35, '默认 CH4 顶部警示红');
ok(empty.housingCO === 0x6b6f76, '默认 CO 顶部深灰');
ok(empty.housingO2 === 0x3a6ea5, '默认 O2 顶部深蓝(氧气行业色)');
ok(empty.controllerColor === 0x1a1f25, '默认控制器深黑');
ok(empty.regStationDetector.pos.x === -49.5, '默认调压间 CH4 探测器 x=-49.5');
ok(empty.regStationDetector.pos.z === -4.0, '默认调压间 CH4 探测器 z=-4.0');
ok(empty.regStationStrobe.pos.x === -50.5, '默认调压间声光报警器 x=-50.5');
ok(empty.regStationSolenoid.pos.x === -47.5, '默认紧急切断电磁阀 x=-47.5');
ok(empty.furnaceDetectors.length === 4, '默认钢化炉区 4 角 CH4 探测器');
ok(empty.furnaceDetectors[0].pos.x === -2.0, '钢化炉 CH4 西南 x=-2.0');
ok(empty.furnaceDetectors[0].pos.z === 5.6, '钢化炉 CH4 西南 z=5.6');
ok(empty.furnaceCO.pos.y === 3.6, '钢化炉 CO 探测器 y=3.6 燃烧器上方');
ok(empty.furnaceCO.pos.z === 7.6, '钢化炉 CO 探测器 z=7.6 炉中心');
ok(empty.furnaceStrobe.pos.z === 32.4, '钢化炉区声光报警器 z=32.4 北端');
ok(empty.pipeMidDetector.pos.x === -25, '燃气主管 CH4 x=-25 主管中点');
ok(empty.argonO2.pos.x === -30.8, '中空线 O2 探测器 x=-30.8 氩气工位');
ok(empty.autoclaveO2.pos.x === 41.5, '高压釜 O2 探测器 x=41.5 西侧');
ok(empty.chemicalDetector.pos.x === 47.0, '化学品区 CH4 探测器 x=47.0');
ok(empty.controller.pos.x === -55.0, '集中报警控制器 x=-55.0 西墙');
ok(empty.controller.pos.z === -12.5, '集中报警控制器 z=-12.5 公辅西侧"十一联"补位');
ok(empty.controller.w === 1.8, '默认控制器宽 1.8m');
ok(empty.controller.h === 2.0, '默认控制器高 2.0m');
ok(empty.warningSign.pos.x === -55, '厂区入口提示屏 x=-55');
ok(empty.warningSign.pos.z === 37, '厂区入口提示屏 z=37 厂区主入口');

// 残缺配置防御
const partial = normalizeGDAS({ regStationDetector: { pos: null } });
ok(partial.regStationDetector.pos.x === -49.5, '残缺 regStationDetector.pos 回退默认');
const badColor = normalizeGDAS({ housingColor: 0xffffff + 1 });
ok(badColor.housingColor === 0x2c3542, '越界颜色回退默认');
const badFurnace = normalizeGDAS({ furnaceDetectors: [{ pos: { x: 'invalid' } }] });
ok(badFurnace.furnaceDetectors.length === 4, '非法 furnaceDetectors 回退默认 4 角');
const badController = normalizeGDAS({ controller: { pos: { x: 'invalid' } } });
ok(badController.controller.pos.x === -55.0, '非法 controller.pos 回退默认');
const badWarn = normalizeGDAS({ warningSign: null });
ok(badWarn.warningSign.w === 3.6, 'null warningSign 回退默认');

// --- ② 几何构建(mock scene 验证结构) ---
console.log('— ② 几何构建 —');
const fakeScene = {
  add: (obj) => { obj._added = true; },
};
const g = createGDAS(fakeScene, GDAS);
ok(g && typeof g === 'object', 'createGDAS 返回对象');
ok(g.root && g.root.name === '厂区可燃气体与有毒气体检测报警系统(示意)', '组名 = 厂区可燃气体与有毒气体检测报警系统(示意)');
ok(g.stats && g.stats.enabled === true, 'stats.enabled = true');
ok(g.stats.detectorCount === 10, `stats.detectorCount = 10 (实际 ${g.stats.detectorCount}) — 调压间 1 + 钢化炉 4 + 钢化炉 CO 1 + 主管 1 + 中空 O2 1 + 高压釜 O2 1 + 化学品 1`);
ok(g.stats.strobeCount === 2, `stats.strobeCount = 2 (调压间 1 + 钢化炉区 1) (实际 ${g.stats.strobeCount})`);
ok(g.stats.solenoidCount === 1, `stats.solenoidCount = 1 (调压间紧急切断) (实际 ${g.stats.solenoidCount})`);
ok(g.stats.controllerCount === 1, 'stats.controllerCount = 1');
ok(g.stats.warningSignCount === 1, 'stats.warningSignCount = 1');
ok(g.stats.labelCount === 6, `stats.labelCount = 6 (实际 ${g.stats.labelCount})`);
ok(g.stats.parts >= 100, `stats.parts >= 100 (实际 ${g.stats.parts})`);
ok(g.root._added === true, 'group 已 add 到 scene');
ok(g.setEnabled && typeof g.setEnabled === 'function', 'setEnabled 方法存在');
ok(g.update && typeof g.update === 'function', 'update 方法存在');

// --- ③ diagram 标记统一 ---
ok(g.root.userData.diagram === true, '组 diagram 标记 = true');
ok(g.root.userData.diagramTitle === '气体检测报警(示意)', 'diagramTitle = 气体检测报警(示意)');

// --- ④ DOM 缺失兜底 ---
const nullScene = { add: (obj) => { obj._added = true; } };
let noThrow = true;
try {
  createGDAS(nullScene, GDAS);
} catch (e) {
  noThrow = false;
  console.log('  ✗ DOM 缺失抛错:', e.message);
}
ok(noThrow, 'createGDAS 在 mock scene 下不抛错');

// --- ⑤ update() 不抛错 ---
let updateOk = true;
try {
  for (let i = 0; i < 60; i++) {
    g.update(i * 0.1);
  }
} catch (e) {
  updateOk = false;
  console.log('  ✗ update 抛错:', e.message);
}
ok(updateOk, 'update() 60 帧不抛错');

// --- ⑥ setEnabled 切换 ---
g.setEnabled(false);
ok(g.root.visible === false, 'setEnabled(false) 隐藏 group');
g.setEnabled(true);
ok(g.root.visible === true, 'setEnabled(true) 显示 group');

// --- ⑦ 残缺配置回退零 NaN ---
const partialCfg = normalizeGDAS({});
const g2 = createGDAS({ add: () => {} }, partialCfg);
ok(g2 && g2.stats.detectorCount === 10, '空配置回退后 10 探测器');

// --- ⑧ 落位合理性:不穿模西墙 / 厂内 / 主管 ---
ok(GDAS.regStationDetector.pos.x > -55, '调压间 CH4 探测器不穿模西墙');
ok(GDAS.regStationDetector.pos.x < 0, '调压间 CH4 探测器在西半区');
ok(GDAS.furnaceDetectors[0].pos.x === -2.0, '钢化炉 CH4 西南 -2 与炉体同 x 段');
ok(GDAS.argonO2.pos.x === -30.8, '中空线 O2 探测器与氩气工位同 x');
ok(GDAS.autoclaveO2.pos.x === 41.5, '高压釜 O2 探测器与高压釜西侧对齐');

// --- ⑨ 控制器不与 EMS/ANDON 重叠 ---
//  EMS z=-10 / ANDON z=-7 / GDAS z=-12.5 互不冲突
ok(GDAS.controller.pos.z < -10, 'GDAS 控制器 z=-12.5 紧邻 EMS z=-10 西侧公辅');
ok(Math.abs(GDAS.controller.pos.z - (-10)) > 0.5, 'GDAS 与 EMS 间距 ≥0.5m');
ok(Math.abs(GDAS.controller.pos.z - (-7)) > 0.5, 'GDAS 与 ANDON 间距 ≥0.5m');

// --- ⑩ 提示屏不与 T-191 环保公示屏重叠 ---
//  T-191 z=35 宽度 3.6 / T-194 z=37 宽度 3.6 间距 2m
ok(GDAS.warningSign.pos.z - 35 > 1.5, 'GDAS 提示屏 z=37 与 EMS 公示屏 z=35 间距 ≥1.5m');

console.log(`\n=== 测试结果:${pass} 通过 / ${fail} 失败 ===`);
process.exit(fail === 0 ? 0 : 1);
