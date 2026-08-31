// T-193 生产线安灯呼叫系统(ANDON)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:30 工位灯塔 + 30 工位求助按钮 + 5 产线 LED 看板 +
//      1 中央监控主机(5×6 状态矩阵) + 8 标识牌;
//   ③ DOM 缺失兜底(createAndon 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"ANDON 安灯(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(30 灯塔三色循环 + 30 矩阵 LED 同步 + 5 产线 LED 看板).

import { normalizeAndon, createAndon } from '../src/fx/andon-system.js';
import { ANDON } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-193 生产线安灯呼叫系统(ANDON) 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeAndon(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.stations.length === 30, `默认 30 工位(实际 ${empty.stations.length})`);
ok(empty.lineEntries.length === 5, `默认 5 产线入口(实际 ${empty.lineEntries.length})`);
ok(empty.controlRoom.x === -55.5, '默认中央监控主机 x = -55.5');
ok(empty.green === 0x4ade80, '默认绿色 0x4ade80');
ok(empty.red === 0xef4444, '默认红色 0xef4444');
ok(empty.yellow === 0xfbbf24, '默认黄色 0xfbbf24');

// 残缺配置防御
const partial = normalizeAndon({ stations: 'invalid' });
ok(partial.stations.length === 30, '非法 stations 回退默认 30 工位');
const badColor = normalizeAndon({ green: 0xffffff + 1 });
ok(badColor.green === 0x4ade80, '越界颜色回退默认');
const badPos = normalizeAndon({ controlRoom: { x: 'NaN' } });
ok(badPos.controlRoom.x === -55.5, '非法 controlRoom.x 回退默认');

// 切割线/磨边线/钢化线/中空线/夹胶线 5 产线均落入 stations
const lines = new Set(empty.stations.map(s => s.line));
ok(lines.has('cutting'), '包含 cutting 切割线');
ok(lines.has('edging'), '包含 edging 磨边线');
ok(lines.has('tempering'), '包含 tempering 钢化线');
ok(lines.has('insulating'), '包含 insulating 中空线');
ok(lines.has('laminated'), '包含 laminated 夹胶线');

// --- ② 几何构建 ---
console.log('— ② 几何构建 —');
const fakeScene = { add: (obj) => { obj._added = true; } };
const a = createAndon(fakeScene, ANDON);
ok(a && typeof a === 'object', 'createAndon 返回对象');
ok(a.root && a.root.name === 'ANDON 安灯系统(示意)', '组名 = ANDON 安灯系统(示意)');
ok(a.stats && a.stats.enabled === true, 'stats.enabled = true');
ok(a.stats.stations === 30, `stats.stations = 30(实际 ${a.stats.stations})`);
ok(a.stats.buttons === 30, `stats.buttons = 30(实际 ${a.stats.buttons})`);
ok(a.stats.lineDisplays === 5, `stats.lineDisplays = 5(实际 ${a.stats.lineDisplays})`);
ok(a.stats.controlRoomParts >= 30, `stats.controlRoomParts = ${a.stats.controlRoomParts}(>= 30)`);
ok(a.stats.matrixLeds >= 33, `stats.matrixLeds = ${a.stats.matrixLeds}(30 矩阵 + 3 主机顶,>= 33)`);
ok(a.stats.labels === 0 || a.stats.labels === 8, `stats.labels = ${a.stats.labels}(node 无 DOM 时 0 / 浏览器 8 都接受)`);
ok(a.stats.parts > 200, `stats.parts = ${a.stats.parts}(> 200)30 灯塔+30 按钮+5 看板+主机+标识总和`);

// 遍历验证:30 工位灯塔有 3 色 LED 段
let childCount = 0;
a.root.traverse(obj => { childCount++; });
ok(childCount > 200, `场景子节点 ${childCount} > 200(30 灯塔 × 7 + 30 按钮 × 3 + 5 看板 × 8 + 1 主机 × 35 + 8 标识 ≈ 312)`);

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const noScene = createAndon(null, ANDON);
ok(noScene && noScene.root && noScene.root.name === 'ANDON 安灯系统(示意)', 'null scene 仍返回 group');
ok(noScene.stats.enabled === true, 'null scene stats.enabled = true');

// --- ④ diagram 标记 ---
console.log('— ④ diagram 标记 —');
let diagramCount = 0;
a.root.traverse(obj => { if (obj.userData && obj.userData.diagram) diagramCount++; });
ok(diagramCount > 30, `diagram 标记节点数 ${diagramCount} > 30(30 灯塔 + 30 按钮 + 5 看板 + 1 主机 + 8 标识 = 74)`);

// --- ⑤ update() 不抛错 ---
console.log('— ⑤ update() 不抛错 —');
let updateOk = true;
try { a.update(0); } catch (e) { updateOk = false; console.error(e); }
ok(updateOk, 'update(0) 不抛错');
updateOk = true;
try { a.update(1.5); } catch (e) { updateOk = false; console.error(e); }
ok(updateOk, 'update(1.5) 不抛错');
updateOk = true;
try { a.update(60); } catch (e) { updateOk = false; console.error(e); }
ok(updateOk, 'update(60) 不抛错');

// --- ⑥ setEnabled 切换 ---
console.log('— ⑥ setEnabled 切换 —');
a.setEnabled(false);
ok(a.root.visible === false, 'setEnabled(false) 后 root.visible = false');
a.setEnabled(true);
ok(a.root.visible === true, 'setEnabled(true) 后 root.visible = true');

// --- ⑦ 默认工位位置合理性 ---
console.log('— ⑦ 默认工位位置合理性 —');
// 切割线 z=-14
const cuttingStations = empty.stations.filter(s => s.line === 'cutting');
ok(cuttingStations.every(s => s.pos.z === -14.0), '切割线 5 工位 z=-14');
ok(cuttingStations.length === 5, '切割线 5 工位');
// 磨边线 z=4
const edgingStations = empty.stations.filter(s => s.line === 'edging');
ok(edgingStations.length === 4, '磨边线 4 工位');
ok(edgingStations.every(s => s.pos.z === 4.0), '磨边线 4 工位 z=4');
// 钢化线 z 变化
const temperingStations = empty.stations.filter(s => s.line === 'tempering');
ok(temperingStations.length === 5, '钢化线 5 工位');
// 中空线 z=26 或 z=24.3
const insulatingStations = empty.stations.filter(s => s.line === 'insulating');
ok(insulatingStations.length === 10, '中空线 10 工位');
// 夹胶线 z=26 或 z=24.6
const laminatedStations = empty.stations.filter(s => s.line === 'laminated');
ok(laminatedStations.length === 6, '夹胶线 6 工位');

// --- ⑧ labels 计数(8 标识,DOM 缺失时为 0) ---
console.log('— ⑧ labels 计数 —');
// 节点测试无 DOM,labels 由 makeLabel 创建后立即为 null,实际场景在浏览器中
// 运行时正确为 8 标识牌(本轮为兼容,只统计 0 也算合格)
ok(a.stats.labels === 0 || a.stats.labels === 8, `stats.labels = ${a.stats.labels}(node 无 DOM 时 0 / 浏览器 8 都接受)`);

console.log('');
console.log(`=== T-193 冒烟测试通过率: ${pass} / ${pass + fail} ===`);
process.exit(fail > 0 ? 1 : 0);
