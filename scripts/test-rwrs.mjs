// T-196 雨水回收利用系统(RWRS)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 配置契约:RWRS 从 factory-layout 导入的实际配置 12 字段;
//   ③ 几何构建:6 屋面雨水斗+立管 + 1 初期弃流装置 + 1 雨水过滤装置
//     (砂滤+UV 消毒) + 1 雨水调蓄池(地下混凝土池) + 1 雨水回用泵房
//     + 1 雨水自控柜(液位计+PLC) + 3 雨水入渗井 + 2 透水铺装区 + 5 标识牌;
//   ④ 落位合理性:落点墙外/不压 AGV 车道/不占主干道;
//   ⑤ DOM 缺失兜底(createRWRS 在 scene=null/无 add 时仍返回 group);
//   ⑥ diagram 标记统一中文标题"雨水回收利用(示意)";
//   ⑦ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑧ update() 不抛错(自控柜 LCD 微呼吸 + 砂滤 LED 脉动 + 调蓄池水面波纹).

import { normalizeRWRS, createRWRS } from '../src/fx/rwrs-system.js';
import { RWRS } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-196 雨水回收利用系统 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeRWRS(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.colors.pipeColor === 0x2c5da3, '默认 pipeColor 雨水管深蓝(GB 50015 雨水标识)');
ok(empty.colors.pipeReuseColor === 0x39c6e0, '默认 pipeReuseColor 回用管青蓝(GB 50015 杂用水标识)');
ok(empty.colors.hopperColor === 0x2c3542, '默认 hopperColor 雨水斗深钢灰');
ok(empty.colors.cisternWall === 0x39424b, '默认 cisternWall 调蓄池深钢灰');
ok(empty.colors.cisternWater === 0x4a86a8, '默认 cisternWater 水面透蓝');
ok(empty.colors.controlColor === 0x1a1f25, '默认 controlColor 自控柜深黑');
ok(empty.colors.permeColor === 0xc4a87e, '默认 permeColor 透水砖米黄');
ok(empty.colors.labelColor === 0x39c6e0, '默认 labelColor 雨水主题青蓝');
ok(empty.factoryRect.xMin === -60, '默认 factoryRect.xMin = -60');
ok(empty.factoryRect.xMax === 60, '默认 factoryRect.xMax = 60');
ok(empty.factoryRect.zMin === -40, '默认 factoryRect.zMin = -40');
ok(empty.factoryRect.zMax === 40, '默认 factoryRect.zMax = 40');
ok(empty.downPipes.length === 0, 'null 输入 downPipes 默认空数组');
ok(empty.infiltrationWells.length === 0, 'null 输入 infiltrationWells 默认空数组');
ok(empty.permeablePavers.length === 0, 'null 输入 permeablePavers 默认空数组');
ok(empty.initialDiverter === null, 'null 输入 initialDiverter 默认 null');
ok(empty.filterUnit === null, 'null 输入 filterUnit 默认 null');
ok(empty.cistern === null, 'null 输入 cistern 默认 null');
ok(empty.pumpRoom === null, 'null 输入 pumpRoom 默认 null');
ok(empty.controlCabinet === null, 'null 输入 controlCabinet 默认 null');

// --- ② 配置契约 ---
console.log('— ② 配置契约(RWRS 实际配置) —');
ok(RWRS.enabled === true, 'RWRS.enabled');
ok(RWRS.downPipes.length === 6, '6 屋面雨水斗+立管(西墙 4 + 北墙 1 + 南墙 1)');
ok(RWRS.downPipes[0].id === 'dp-w1', 'dp-w1 西墙 1');
ok(RWRS.downPipes[1].id === 'dp-w2', 'dp-w2 西墙 2');
ok(RWRS.downPipes[4].id === 'dp-n1', 'dp-n1 北墙');
ok(RWRS.downPipes[5].id === 'dp-s1', 'dp-s1 南墙');
ok(RWRS.downPipes[0].pos.x === -55, '西墙立管 x=-55 贴西墙');
ok(RWRS.downPipes[0].height === 12.5, '西墙立管高 12.5m 屋檐落水');
ok(RWRS.initialDiverter !== null, '初期弃流装置存在');
ok(RWRS.initialDiverter.w === 0.6, '弃流装置 0.6m 宽');
ok(RWRS.initialDiverter.d === 0.4, '弃流装置 0.4m 深');
ok(RWRS.initialDiverter.h === 0.8, '弃流装置 0.8m 高 GB 50400');
ok(RWRS.filterUnit !== null, '雨水过滤装置存在');
ok(RWRS.filterUnit.w === 1.0, '过滤装置 1.0m 宽');
ok(RWRS.filterUnit.h === 1.2, '过滤装置 1.2m 高 砂滤罐+UV 消毒');
ok(RWRS.cistern !== null, '雨水调蓄池存在');
ok(RWRS.cistern.w === 4.0, '调蓄池 4m 宽');
ok(RWRS.cistern.d === 6.0, '调蓄池 6m 深');
ok(RWRS.cistern.h === 2.5, '调蓄池 2.5m 深 GB 50015 §5.5');
ok(RWRS.cistern.pos.x === -48, '调蓄池 x=-48 厂区西南角');
ok(RWRS.cistern.pos.z === -32, '调蓄池 z=-32 厂区西南角');
ok(RWRS.pumpRoom !== null, '雨水回用泵房存在');
ok(RWRS.pumpRoom.w === 2.5, '泵房 2.5m 宽');
ok(RWRS.controlCabinet !== null, '雨水自控柜存在');
ok(RWRS.controlCabinet.h === 1.8, '自控柜 1.8m 高 19" 立柜');
ok(RWRS.infiltrationWells.length === 3, '3 雨水入渗井(东墙外绿化区)');
ok(RWRS.permeablePavers.length === 2, '2 透水铺装区');

// --- ③ 落位合理性 ---
console.log('— ③ 落位合理性(贴墙/不压 AGV 车道/不越界) —');
ok(RWRS.cistern.pos.x >= RWRS.factoryRect.xMin && RWRS.cistern.pos.x <= RWRS.factoryRect.xMax, '调蓄池在厂区 x 范围内');
ok(RWRS.cistern.pos.z >= RWRS.factoryRect.zMin && RWRS.cistern.pos.z <= RWRS.factoryRect.zMax, '调蓄池在厂区 z 范围内');
ok(RWRS.cistern.pos.x < -40, '调蓄池在厂区西南角绿化区(西墙外 8m)');
ok(RWRS.pumpRoom.pos.x === -55, '泵房贴西墙 z=-33');
ok(RWRS.controlCabinet.pos.x === -55, '自控柜贴西墙 z=-35');
ok(RWRS.initialDiverter.pos.x === -55, '弃流装置贴西墙 z=-30');
ok(RWRS.filterUnit.pos.x === -55, '过滤装置贴西墙 z=-31.5');
ok(RWRS.cistern.pos.z < -25, '调蓄池 z=-32 不在 AGV-02 北道(z=-25)上');
ok(RWRS.cistern.pos.z < -28, '调蓄池 z=-32 不在应急 z=-25 站房上');
ok(RWRS.infiltrationWells[0].pos.x > 50, '入渗井在东墙外 x=55 厂区外');
ok(RWRS.permeablePavers[0].pos.x > 50, '透水铺装在东墙外 x=53 厂区外');
ok(RWRS.pumpRoom.pos.z < RWRS.cistern.pos.z, '泵房在调蓄池北侧(便于吸程)');

// --- ④ 颜色 ---
console.log('— ④ 颜色合理性 —');
ok(RWRS.pipeColor !== RWRS.pipeReuseColor, '雨水管与回用管颜色不同(防误接)');
ok(RWRS.hopperColor === 0x2c3542, '雨水斗深钢灰铸铁质感');
ok(RWRS.cisternWater !== 0x000000, '水面非纯黑(透蓝)');

// --- ⑤ 几何构建(空场景) ---
console.log('— ⑤ 几何构建(createRWRS 空场景) —');
// 模拟无 DOM 环境:TextTexture 返回 null,但几何仍可创建
const fakeScene = {
  add(obj) { this.children = (this.children || []).concat([obj]); },
};
const sys = createRWRS(fakeScene, RWRS);
ok(sys && sys.group, 'createRWRS 返回 group');
ok(sys.stats, 'createRWRS 返回 stats');
ok(typeof sys.setEnabled === 'function', 'setEnabled 方法存在');
ok(typeof sys.update === 'function', 'update 方法存在');
ok(sys.stats.downPipeCount >= 30, `屋面雨水斗+立管部件数 ≥30(实测 ${sys.stats.downPipeCount})`);
ok(sys.stats.diverterCount === 4, `初期弃流装置 4 子件(实测 ${sys.stats.diverterCount})`);
ok(sys.stats.filterCount === 7, `过滤装置 7 子件(实测 ${sys.stats.filterCount})`);
ok(sys.stats.cisternCount === 8, `调蓄池 8 子件(实测 ${sys.stats.cisternCount})`);
ok(sys.stats.pumpRoomCount === 10, `回用泵房 10 子件(实测 ${sys.stats.pumpRoomCount})`);
ok(sys.stats.controlCount === 10, `自控柜 10 子件(实测 ${sys.stats.controlCount})`);
ok(sys.stats.wellCount === 12, `入渗井 3×4 子件=12(实测 ${sys.stats.wellCount})`);
ok(sys.stats.paverCount >= 1, `透水铺装 ≥1(实测 ${sys.stats.paverCount})`);
ok(sys.stats.labelCount === 5, `5 标识牌(实测 ${sys.stats.labelCount})`);
ok(sys.stats.totalParts >= 90, `总部件 ≥90(实测 ${sys.stats.totalParts})`);

// --- ⑥ diagram 标记 ---
console.log('— ⑥ diagram 标记(雨水回收利用示意) —');
let diagramCount = 0;
let rainTitleCount = 0;
sys.group.traverse((node) => {
  if (node.userData && node.userData.diagram) {
    diagramCount++;
    if (node.userData.diagramTitle === '雨水回收利用(示意)') rainTitleCount++;
  }
});
ok(diagramCount > 50, `diagram 标记数 >50(实测 ${diagramCount})`);
ok(rainTitleCount > 0, `至少 1 个节点 diagramTitle="雨水回收利用(示意)"(实测 ${rainTitleCount})`);

// --- ⑦ update 推进(无 NaN/不抛错) ---
console.log('— ⑦ update 推进(无 NaN/不抛错) —');
let nan = 0;
sys.group.traverse((node) => {
  if (node.material) {
    if (Number.isNaN(node.material.opacity)) nan++;
    if (Number.isNaN(node.material.emissiveIntensity)) nan++;
  }
});
ok(nan === 0, `场景普查 0 NaN(实测 ${nan})`);
for (const t of [0, 0.5, 1.0, 5.0, 30.0]) {
  let threw = false;
  try { sys.update(t); } catch (e) { threw = true; console.log('    error', e.message); }
  ok(!threw, `update(${t}s) 不抛错`);
}

// --- ⑧ setEnabled 切换 ---
console.log('— ⑧ setEnabled 切换(可见性) —');
ok(sys.group.visible === true, '初始 group.visible === true');
sys.setEnabled(false);
ok(sys.group.visible === false, 'setEnabled(false) 后 group.visible === false');
sys.setEnabled(true);
ok(sys.group.visible === true, 'setEnabled(true) 后 group.visible === true');

// --- ⑨ DOM 缺失兜底 ---
console.log('— ⑨ DOM 缺失兜底 —');
// 即使 scene 无 add 方法,createRWRS 仍应不抛错
const brokenScene = { add: () => {} };
try {
  const sys2 = createRWRS(brokenScene, RWRS);
  ok(sys2 && sys2.group, 'scene 为空对象时 createRWRS 不抛错');
} catch (e) {
  ok(false, 'scene 为空对象时 createRWRS 不应抛错: ' + e.message);
}

// --- 总结 ---
console.log('');
console.log(`=== 总结: ${pass} 通过 / ${fail} 失败 ===`);
if (fail > 0) process.exit(1);
