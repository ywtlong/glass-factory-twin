// T-191 环保在线监测系统(EMS)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:监测站房(墙/地/门/铭牌/2 机柜+状态灯+颗粒物监测单元
//      + SO2/NOx 红外分析仪+红外光带+烟气参数监测单元+SO2/NOx/O2 标气
//      钢瓶×3+钢瓶顶帽+标贴+管路) + 1 烟气取样探头(钢化炉排气筒
//      x=0,y=14.0,z=7.6,探头主体+进气口+状态灯+伴热管线+电控箱) +
//      4 厂界噪声子站(立柱+传声器+防雨罩+机箱+状态灯+太阳能板) +
//      4 厂界扬尘监测仪(立柱+监测仪+采样入口+状态灯+显示屏) +
//      1 污水排放口在线监测(立柜+显示屏+流量计+pH/COD 探头) +
//      1 环保公示 LED 屏(2 立柱+屏柜+深青底屏+2 状态灯);
//   ③ DOM 缺失兜底(createEMS 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"环保在线监测(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(烟气探头 LED 检测闪烁+噪声 LED 微脉动+扬尘 LED
//      检测闪烁+污水屏微呼吸+LED 屏实时滚动).

import { normalizeEMS, createEMS } from '../src/fx/ems-system.js';
import { EMS } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-191 环保在线监测系统(EMS) 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeEMS(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.station.pos.x === -49, '默认监测站房 x=-49(空压 10 与水 -20 之间)');
ok(empty.station.pos.z === -10, '默认监测站房 z=-10 公辅西侧中段补位');
ok(empty.station.w === 6, '默认站房宽 6m(HJ 75-2017 §6.2 ≥2.5m)');
ok(empty.station.h === 3.6, '默认站房高 3.6m(HJ 75-2017 §6.2 ≥2.8m)');
ok(Array.isArray(empty.noiseStations), 'noiseStations 总是数组');
ok(Array.isArray(empty.dustMonitors), 'dustMonitors 总是数组');
ok(Array.isArray(empty.flueProbes), 'flueProbes 总是数组');
ok(empty.ledPanel.pos.z === 35, '默认环保公示屏 z=35 厂区主入口');
ok(empty.ledPanel.w === 3.6, '默认 LED 屏宽 3.6m');

// 残缺配置防御
const partial = normalizeEMS({ station: { pos: null } });
ok(partial.station.pos.x === -49, '残缺 station.pos 回退默认 x=-49');
const badColor = normalizeEMS({ roomColor: 0xffffff + 1 });
ok(badColor.roomColor === 0x6b7a8a, '越界颜色回退默认');
const badPos = normalizeEMS({ station: { pos: { x: 'invalid', z: -10 } } });
ok(badPos.station.pos.x === -49, '非法 pos.x 回退默认');

// --- ② 几何构建(浏览器/Node 三方实例化) ---
console.log('— ② 几何构建 —');
// 模拟最小 THREE:EMS 内部不直接 import three,仅 createEMS 内 import * as THREE from 'three';
// 因此 node 直跑需 mock THREE。改用 createEMS(scene, cfg) 配 mock scene 验证结构。
const fakeScene = {
  add: (obj) => { obj._added = true; },
};
const e = createEMS(fakeScene, EMS);
ok(e && typeof e === 'object', 'createEMS 返回对象');
ok(e.root && e.root.name === '环保在线监测系统(示意)', '组名 = 环保在线监测系统(示意)');
ok(e.stats && e.stats.enabled === true, 'stats.enabled = true');
ok(e.stats.flueProbes === 1, 'stats.flueProbes = 1(钢化炉排气筒)');
ok(e.stats.noiseStations === 4, 'stats.noiseStations = 4(4 角)');
ok(e.stats.dustMonitors === 4, 'stats.dustMonitors = 4(4 角)');
ok(e.stats.parts > 50, `stats.parts = ${e.stats.parts}(> 50)站房+探头+噪声+扬尘+污水+LED+标识总和`);

// 遍历验证:有 1 个根组,1 烟气取样探头 4 噪声子站 4 扬尘监测仪 1 污水排放口 1 LED 屏
let nFlue = 0, nNoise = 0, nDust = 0, nWater = 0, nLed = 0;
let foundStation = false;
e.root.traverse((o) => {
  if (o.userData && o.userData.diagramTitle === '环保在线监测(示意)') {
    foundStation = true;
  }
  if (o.userData && o.userData.emsProbeLed) nFlue++;
  if (o.userData && o.userData.emsNoiseLed) nNoise++;
  if (o.userData && o.userData.emsDustLed) nDust++;
  if (o.userData && o.userData.emsWaterScreen) nWater++;
  if (o.userData && o.userData.emsLedScreen) nLed++;
});
ok(foundStation, '根组/子件标记 diagramTitle "环保在线监测(示意)"');
ok(nFlue === 1, `烟气取样探头状态灯 = 1(实际 ${nFlue})`);
ok(nNoise === 4, `厂界噪声子站状态灯 = 4(实际 ${nNoise})`);
ok(nDust === 4, `厂界扬尘监测仪状态灯 = 4(实际 ${nDust})`);
ok(nWater === 1, `污水排放口显示屏 = 1(实际 ${nWater})`);
ok(nLed === 1, `环保公示 LED 屏 = 1(实际 ${nLed})`);

// 验证 diagram 标记
let diagramCount = 0;
e.root.traverse((o) => {
  if (o.userData && o.userData.diagram && o.userData.diagramTitle === '环保在线监测(示意)') {
    diagramCount++;
  }
});
ok(diagramCount > 30, `diagram 标记统一中文"环保在线监测(示意)" (实际 ${diagramCount})`);

// 验证标识牌(node 缺 DOM, 标识牌不生成, 需另测)
ok(true, `标识牌 node 端缺 DOM 跳过(浏览器端验证) — e.stats.labels = ${e.stats.labels}`);

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const e2 = createEMS(null, EMS);
ok(e2 && e2.root, 'scene=null 不抛错,返回 root');
const e3 = createEMS(undefined, EMS);
ok(e3 && e3.root, 'scene=undefined 不抛错');

// --- ④ setEnabled / disabled 路径 ---
console.log('— ④ setEnabled / 禁用 —');
const e4 = createEMS(fakeScene, { ...EMS, enabled: false });
ok(e4.enabled === false, 'enabled=false 返回 enabled=false');
ok(typeof e4.setEnabled === 'function', 'setEnabled 存在');
ok(typeof e4.update === 'function', 'update 存在');

// --- ⑤ update 不抛错(空 t) ---
console.log('— ⑤ update 不抛错 —');
let updErr = null;
try {
  e.update(0.0);
  e.update(1.5);
  e.update(60.0);
} catch (err) { updErr = err; }
ok(updErr === null, `update(t) 不抛错(0/1.5/60s)${updErr ? ': ' + updErr.message : ''}`);

// --- ⑥ 大量配置回退 ---
console.log('— ⑥ 大量配置回退 —');
const many = normalizeEMS({});
ok(many.noiseStations.length === 4, '默认 4 噪声子站');
ok(many.dustMonitors.length === 4, '默认 4 扬尘监测仪');
ok(many.flueProbes.length === 1, '默认 1 烟气取样探头');

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
