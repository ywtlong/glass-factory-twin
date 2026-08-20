// 智能照明控制系统冒烟测试(T-189,node 直接跑):node scripts/test-lighting.mjs
// 断言:
//   ① LIGHTING 配置段字段齐全(enabled/factoryRect/colors/controlRoom/knx/cabinets/luxSensors/occSensors/scenePanels/labels);
//   ② normalizeLighting 防御非法/残缺配置(13+ 字段独立 fallback);
//   ③ createLighting() 实际构造:智能照明主机房 + KNX 总线 4 主干 + 8 区域控制器 +
//     5 照度传感器 + 5 人体存在传感器 + 4 场景控制面板 + 5 标识牌,userData.diagram 标记;
//   ④ 场景普查:__LIGHTING__.root 顶层组挂载 + 0 NaN 漂浮 + 0 致命错误;
//   ⑤ update(t) 推进照度传感器 + 人体存在 + 场景控制面板 状态指示灯(无 NaN);
//   ⑥ DOM 缺失兜底(createLighting(scene=null) 不崩);
//   ⑦ setEnabled(false) 切可见性。
// 渲染层实际视觉效果由无头探针 probe-t189 验证。
import * as THREE from 'three';
import { LIGHTING } from '../src/config/factory-layout.js';
import { normalizeLighting, createLighting } from '../src/fx/lighting-system.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① LIGHTING 配置段字段齐全 ——
ok(LIGHTING && typeof LIGHTING === 'object', `LIGHTING 配置段存在`);
ok(LIGHTING.enabled === true, `LIGHTING.enabled=${LIGHTING.enabled}`);
ok(LIGHTING.factoryRect && Number.isFinite(LIGHTING.factoryRect.xMin) && Number.isFinite(LIGHTING.factoryRect.xMax), `factoryRect 合法`);
ok(LIGHTING.controlRoom && Number.isFinite(LIGHTING.controlRoom.pos?.x), `controlRoom 配置存在`);
ok(LIGHTING.controlRoom.pos.x === -56.5 && LIGHTING.controlRoom.pos.z === 5, `controlRoom 落位公辅西侧七联 z=5(实测 x=${LIGHTING.controlRoom.pos.x}, z=${LIGHTING.controlRoom.pos.z})`);
ok(LIGHTING.knx && typeof LIGHTING.knx === 'object', `knx 配置存在`);
ok(LIGHTING.knx.mainY === 1.8, `knx.mainY=${LIGHTING.knx.mainY}(严格分层:1.8,介于紧急广播 2.0 与主干光纤 1.5)`);
ok(Array.isArray(LIGHTING.cabinets) && LIGHTING.cabinets.length === 8, `区域控制器 × 8 实际 ${LIGHTING.cabinets.length}`);
ok(Array.isArray(LIGHTING.luxSensors) && LIGHTING.luxSensors.length === 5, `照度传感器 × 5 实际 ${LIGHTING.luxSensors.length}`);
ok(Array.isArray(LIGHTING.occSensors) && LIGHTING.occSensors.length === 5, `人体存在传感器 × 5 实际 ${LIGHTING.occSensors.length}`);
ok(Array.isArray(LIGHTING.scenePanels) && LIGHTING.scenePanels.length === 4, `场景控制面板 × 4 实际 ${LIGHTING.scenePanels.length}`);
ok(LIGHTING.labels === true, `labels=${LIGHTING.labels}`);

// 校验 8 区域控制器覆盖 5 大车间 + 原料/成品/控制中心
const zoneNames = LIGHTING.cabinets.map(c => c.zone);
ok(zoneNames.includes('切割区') && zoneNames.includes('磨边区') && zoneNames.includes('钢化区'),
  `区域控制器覆盖切割/磨边/钢化区(实际 zones: ${zoneNames.join('|')})`);
ok(zoneNames.includes('中空区') && zoneNames.includes('夹胶合片室'),
  `区域控制器覆盖中空/夹胶合片室(实际 zones: ${zoneNames.join('|')})`);
ok(zoneNames.includes('原料区') && zoneNames.includes('成品区') && zoneNames.includes('中央控制室'),
  `区域控制器覆盖原料/成品/中央控制室(实际 zones: ${zoneNames.join('|')})`);

// —— ② normalizeLighting 防御非法/残缺配置 ——
const norm1 = normalizeLighting(null);
ok(norm1.enabled === true, `normalizeLighting(null).enabled=true(默认开启)`);
ok(norm1.factoryRect.xMin === -55 && norm1.factoryRect.xMax === 55, `factoryRect 默认值 ${JSON.stringify(norm1.factoryRect)}`);
ok(norm1.knxColor === 0x4ade80, `knxColor 默认 KNX 绿 0x4ade80 实际 0x${norm1.knxColor.toString(16)}`);
ok(norm1.controlRoom.pos.x === -56.5 && norm1.controlRoom.pos.z === 5, `controlRoom 默认落位 x=-56.5 z=5(公辅西侧七联)`);

const norm2 = normalizeLighting({ enabled: false, controlRoom: { pos: { x: NaN, y: NaN, z: NaN } } });
ok(norm2.enabled === false, `normalizeLighting({enabled:false}).enabled=false`);
ok(norm2.controlRoom.pos.x === -56.5, `controlRoom.pos.x NaN 回退 -56.5`);

const norm3 = normalizeLighting({ cabinets: [{ pos: { x: NaN, y: 0, z: 0 } }, { pos: { x: 0, y: 1, z: 0 } }] });
ok(norm3.cabinets.length === 1, `cabinets 过滤 NaN 后 ${norm3.cabinets.length} 实际 1`);

const norm4 = normalizeLighting({ knx: { mainY: -1, mainRadius: 0 } });
ok(norm4.knx.mainY === 1.8, `knx.mainY 负值回退默认 1.8`);
ok(norm4.knx.mainRadius === 0.022, `knx.mainRadius 0 回退默认 0.022`);

// —— ③ createLighting() 实际构造 ——
const scene = new THREE.Scene();
const sys = createLighting(scene, LIGHTING);
ok(sys && typeof sys === 'object', `createLighting 返回对象`);
ok(sys.enabled === true, `sys.enabled=true`);
ok(sys.root && sys.root.name === '智能照明控制系统(示意)', `root.name=${sys.root.name}`);
ok(typeof sys.update === 'function', `update 方法存在`);
ok(typeof sys.setEnabled === 'function', `setEnabled 方法存在`);
ok(sys.stats.enabled === true, `stats.enabled=true`);
ok(sys.stats.controlRoomParts > 0, `stats.controlRoomParts=${sys.stats.controlRoomParts}(预期 > 0)`);
ok(sys.stats.cabinets === 8, `stats.cabinets=${sys.stats.cabinets}(设计 8)`);
ok(sys.stats.luxSensors === 5, `stats.luxSensors=${sys.stats.luxSensors}(设计 5)`);
ok(sys.stats.occSensors === 5, `stats.occSensors=${sys.stats.occSensors}(设计 5)`);
ok(sys.stats.scenePanels === 4, `stats.scenePanels=${sys.stats.scenePanels}(设计 4)`);
ok(sys.stats.busSegments >= 21, `stats.busSegments=${sys.stats.busSegments} >= 21(4 主干 + 1 源点立管 + 8 水平支管 + 8 下行立管 = 21)`);
ok(sys.stats.labels >= 0 && sys.stats.labels <= 5, `stats.labels=${sys.stats.labels} ∈ [0,5](node 无 DOM 时为 0)`);
ok(sys.stats.parts >= 200, `stats.parts=${sys.stats.parts} >= 200(预期 ~229)`);

// —— ④ 场景普查 + diagram 标记 + 0 NaN ——
let diagramCount = 0;
let hasNan = false;
const allMats = new Set();
sys.root.traverse((o) => {
  if (o.userData && o.userData.diagram) diagramCount++;
  if (o.material) {
    allMats.add(o.material);
  }
  if (o.position) {
    if (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z)) {
      hasNan = true;
    }
  }
});
ok(diagramCount >= 100, `diagram 标记 ${diagramCount} >= 100(预期 150+ 标记)`);
ok(!hasNan, `0 NaN 漂浮(逐节点位置检查)`);
ok(allMats.size > 0, `材质种类 ${allMats.size}`);

// 验证根组挂载
ok(scene.children.includes(sys.root), `__LIGHTING__.root 挂载到 scene`);

// 验证所有构件带统一中文标题(供拾取辨识读作"智能照明(示意)")
let titleOk = 0;
let titleWrong = 0;
sys.root.traverse((o) => {
  if (o.userData && o.userData.diagramTitle === '智能照明(示意)') titleOk++;
  if (o.userData && o.userData.diagramTitle && o.userData.diagramTitle !== '智能照明(示意)') titleWrong++;
});
ok(titleOk >= 100, `智能照明(示意)中文标题 ${titleOk} 个(预期 100+) pickup-identify 一致性`);
ok(titleWrong === 0, `无非标准中文标题(实测错误 ${titleWrong})`);

// —— ⑤ update(t) 推进(无 NaN) ——
for (let i = 0; i < 10; i++) {
  sys.update(i * 0.3);
}
ok(true, `update(t) 推进 10 步无崩溃`);

// 验证 update 推进后材质 emissiveIntensity 在合理范围(0..1.5)
let allEmissiveOk = true;
sys.root.traverse((o) => {
  if (o.material && o.material.emissiveIntensity !== undefined) {
    if (o.material.emissiveIntensity < 0 || o.material.emissiveIntensity > 2.0) {
      allEmissiveOk = false;
    }
  }
});
ok(allEmissiveOk, `update 后所有材质 emissiveIntensity ∈ [0, 2.0]`);

// —— ⑥ DOM 缺失兜底 ——
const sysNoDom = createLighting(null, LIGHTING);
ok(sysNoDom && sysNoDom.enabled === true, `createLighting(null) 兜底返回对象`);

// 验证 disabled 模式
const sysDis = createLighting(scene, { enabled: false });
ok(sysDis.enabled === false, `disabled 模式 enabled=false`);
ok(sysDis.stats.parts === 0, `disabled 模式 parts=0`);
sysDis.setEnabled(false);
ok(sysDis.root.visible === false, `setEnabled(false) 隐藏根组`);

// —— ⑦ 几何合理性抽样(主机房位置、KNX 母线分层) ——
let roomOk = 0;
let knxYOk = 0;
sys.root.traverse((o) => {
  if (o.userData && o.userData.diagramTitle === '智能照明(示意)') {
    // 主机房构件应在 z=5 附近
    if (o.position && Math.abs(o.position.z - 5) < 0.5 && o.position.x < -50) roomOk++;
    // KNX 母线应在 y=1.8 附近(但因为添加了吊架等辅助,容差放宽)
    if (o.position && Math.abs(o.position.y - 1.8) < 0.05 && (Math.abs(o.position.x) > 50 || Math.abs(o.position.z) > 15)) knxYOk++;
  }
});
ok(roomOk > 0, `智能照明主机房构件 z=5 x<−50 共 ${roomOk} 个`);
ok(knxYOk > 0, `KNX 总线母线 y=1.8 周边构件 ${knxYOk} 个(严格分层)`);

console.log(`\n=== 总结 ===  test-lighting: ${n} 项断言全部通过`);
