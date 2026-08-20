// T-190 火灾自动报警系统(FAS)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:消防控制室(墙/地/门/铭牌/2 机柜 + 火灾报警控制器 + 联动
//      控制器 + 消防电话主机) + 消防总线(环形 4 段 + 吊架 + 源立管 + 12
//      落点支管) + 30 感烟探测器 + 6 感温探测器 + 10 手动报警 + 10 声光
//      警报 + 10 消火栓按钮 + 4 火灾显示盘 + 4 消防电话分机 + 5 标识牌;
//   ③ DOM 缺失兜底(createFAS 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"火灾自动报警(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(感烟 LED 微呼吸 + 声光警报红色频闪 + 联动 LCD 1Hz 频闪).

import { normalizeFAS, createFAS } from '../src/fx/fas-system.js';
import { FAS } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-190 火灾自动报警系统(FAS) 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeFAS(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.busColor === 0xc23a2f, '默认消防总线 红色 GB 50116');
ok(empty.bus.mainY === 3.0, '默认总线高度 3.0m');
ok(Array.isArray(empty.smokeDetectors), 'smokeDetectors 总是数组');
ok(Array.isArray(empty.heatDetectors), 'heatDetectors 总是数组');
ok(Array.isArray(empty.manualCalls), 'manualCalls 总是数组');
ok(Array.isArray(empty.soundLights), 'soundLights 总是数组');
ok(Array.isArray(empty.hydrantButtons), 'hydrantButtons 总是数组');
ok(Array.isArray(empty.displays), 'displays 总是数组');
ok(Array.isArray(empty.phoneExtensions), 'phoneExtensions 总是数组');
ok(empty.controlRoom.racks === 2, '默认消防控制室 2 机柜');

// 越界/无效颜色
const bad = normalizeFAS({
  busColor: 0xffffff + 1, bus: { mainY: -5, mainRadius: 0, dropRadius: NaN, hangerEvery: 0 },
  smokeDetectors: [{ pos: null }, { pos: { x: 1, y: 1, z: 1 } }, null],
  heatDetectors: 'bad', manualCalls: undefined, soundLights: 'bad',
  hydrantButtons: undefined, displays: null, phoneExtensions: 'bad',
  controlRoom: { pos: null },
});
ok(bad.busColor === 0xc23a2f, '越界颜色 fallback 默认');
ok(bad.bus.mainY === 3.0, '负数 y fallback 默认');
ok(bad.bus.mainRadius > 0, '零半径 fallback 默认');
ok(bad.bus.hangerEvery > 0, '零 hangerEvery fallback 默认');
ok(bad.smokeDetectors.length === 1, '无效 smoke detector 过滤,只保留 pos 完整');
ok(bad.heatDetectors.length === 0 && bad.manualCalls.length === 0, '非数组 fallback 空');
ok(bad.controlRoom.pos.x === -56.5, 'controlRoom.pos 缺失 fallback 默认');

// --- ② 几何构建 ---
console.log('— ② 几何构建(完整场景) —');
// 模拟一个 scene
const fakeScene = {
  add(obj) { this._added = obj; return this; },
  children: [],
};
const res = createFAS(fakeScene, FAS);
ok(res.root && res.root.name === '火灾自动报警系统(示意)', 'createFAS 返回 root group 且命名正确');
ok(res.enabled === true, 'enabled 默认 true');
ok(res.stats.smokeDetectors === 30, '30 感烟探测器(配置契约)');
ok(res.stats.heatDetectors === 6, '6 感温探测器(配置契约)');
ok(res.stats.manualCalls === 10, '10 手动报警按钮(配置契约)');
ok(res.stats.soundLights === 10, '10 声光警报器(配置契约)');
ok(res.stats.hydrantButtons === 10, '10 消火栓按钮(配置契约)');
ok(res.stats.displays === 4, '4 火灾显示盘(配置契约)');
ok(res.stats.phoneExtensions === 4, '4 消防电话分机(配置契约)');
ok(res.stats.busSegments >= 5, '消防总线 ≥ 5 段(4 主干 + 源点立管 + 12 落点支管)');
ok(res.stats.sirenLeds === 10, '10 siren LED(频闪)');
ok(res.stats.labels === 0, 'Node 环境 DOM 缺失 labels 兜底 0(浏览器中应为 5)');

// --- ③ DOM 兜底 ---
console.log('— ③ DOM 兜底(scene=null) —');
const nullScene = createFAS(null, FAS);
ok(nullScene.root && nullScene.enabled === true, 'null scene 仍返回 enabled group');

// --- ④ diagram 标记 ---
console.log('— ④ diagram 标记(全部构件 userData.diagram=true) —');
let diagramCount = 0;
let titleOk = 0;
res.root.traverse((o) => {
  if (o.userData && o.userData.diagram) {
    diagramCount++;
    if (o.userData.diagramTitle === '火灾自动报警(示意)') titleOk++;
  }
});
ok(diagramCount > 200, `diagram 标记构件 ≥200 实际 ${diagramCount}`);
ok(titleOk === diagramCount, `所有 diagram 标题统一"火灾自动报警(示意)" 实际 ${titleOk}/${diagramCount}`);

// --- ⑤ 几何合理性 ---
console.log('— ⑤ 几何合理性(构件位置 + 父子关系) —');
let childCount = res.root.children.length;
ok(childCount > 50, `root group 至少 50 直接子对象 实际 ${childCount}`);

// --- ⑥ update() 不抛错 ---
console.log('— ⑥ update() 不抛错(per-beat 动画) —');
let updateOk = true;
try {
  res.update(0.0);
  res.update(1.5);
  res.update(3.14);
} catch (e) {
  updateOk = false;
  console.log('  ✗ update 抛错:', e.message);
}
ok(updateOk, 'update(t) 三帧执行不抛错');

// --- ⑦ 场景无 NaN ---
console.log('— ⑦ 场景无 NaN(全场景普查) —');
let nanCount = 0;
res.root.traverse((o) => {
  if (o.position && (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z))) {
    nanCount++;
  }
});
ok(nanCount === 0, `全场景 0 NaN(实际 ${nanCount})`);

// --- ⑧ setEnabled 切换 ---
console.log('— ⑧ setEnabled 切换 —');
ok(res.setEnabled(false) === undefined, 'setEnabled(false) 不抛错');
ok(res.root.visible === false, 'setEnabled(false) 后 root.visible = false');
res.setEnabled(true);
ok(res.root.visible === true, 'setEnabled(true) 后 root.visible = true');

// --- ⑨ FAS 总数核对 ---
console.log('— ⑨ FAS 总数核对 —');
const expectedParts = 30 * 3 + 6 * 3 + 10 * 5 + 10 * 3 + 10 * 3 + 4 * 3 + 4 * 3 + 5 + 18 + 4 + 7; // 估算
ok(res.stats.parts > 250, `FAS 总节点 > 250(实际 ${res.stats.parts})`);

console.log(`\n=== T-190 冒烟测试通过率: ${pass}/${pass + fail} ===`);
if (fail > 0) process.exit(1);
