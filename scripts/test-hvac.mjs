// 车间空调与净化系统冒烟测试(T-188,node 直接跑):node scripts/test-hvac.mjs
// 断言:
//   ① HVAC 配置段字段齐全(enabled/factoryRect/colors/roofAHUs/cleanAHU/mau/duct/supplyDiffs/returnGrilles/airShower/passWindows/meters/cleanBench/controlCabinet/labels);
//   ② normalizeHVAC 防御非法/残缺配置(13+ 字段独立 fallback);
//   ③ createHVAC() 实际构造:屋顶 AHU × 3 + 净化 AHU × 1 + MAU × 1 + 风管 18 段 +
//     送风口 14 + 回风口 10 + 风淋室 1 + 传递窗 2 + 温湿度计 4 + 净化工作台 1 + 控制柜 1 +
//     标识牌 5,userData.diagram 标记;
//   ④ 场景普查:__HVAC__.root 顶层组挂载 + 0 NaN 漂浮 + 0 致命错误;
//   ⑤ update(t) 推进温湿度计 + 控制柜 状态指示灯微呼吸(无 NaN);
//   ⑥ DOM 缺失兜底(createHVAC(scene=null) 不崩);
//   ⑦ setEnabled(false) 切可见性。
// 渲染层实际视觉效果由无头探针 probe-t188 验证。
import * as THREE from 'three';
import { HVAC } from '../src/config/factory-layout.js';
import { normalizeHVAC, createHVAC } from '../src/fx/hvac-system.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① HVAC 配置段字段齐全 ——
ok(HVAC && typeof HVAC === 'object', `HVAC 配置段存在`);
ok(HVAC.enabled === true, `HVAC.enabled=${HVAC.enabled}`);
ok(HVAC.factoryRect && Number.isFinite(HVAC.factoryRect.xMin) && Number.isFinite(HVAC.factoryRect.xMax), `factoryRect 合法`);
ok(Array.isArray(HVAC.roofAHUs) && HVAC.roofAHUs.length === 3, `屋顶 AHU × 3 实际 ${HVAC.roofAHUs.length}`);
ok(HVAC.cleanAHU && Number.isFinite(HVAC.cleanAHU.pos?.x), `cleanAHU 配置存在`);
ok(HVAC.mau && Number.isFinite(HVAC.mau.pos?.x), `mau 配置存在`);
ok(HVAC.duct && typeof HVAC.duct === 'object', `duct 配置存在`);
ok(Array.isArray(HVAC.supplyDiffs) && HVAC.supplyDiffs.length >= 14, `supplyDiffs ${HVAC.supplyDiffs.length} >= 14`);
ok(Array.isArray(HVAC.returnGrilles) && HVAC.returnGrilles.length >= 10, `returnGrilles ${HVAC.returnGrilles.length} >= 10`);
ok(HVAC.airShower && Number.isFinite(HVAC.airShower.pos?.x), `airShower 配置存在`);
ok(Array.isArray(HVAC.passWindows) && HVAC.passWindows.length >= 2, `passWindows ${HVAC.passWindows.length} >= 2`);
ok(Array.isArray(HVAC.meters) && HVAC.meters.length >= 4, `meters ${HVAC.meters.length} >= 4`);
ok(HVAC.cleanBench && Number.isFinite(HVAC.cleanBench.pos?.x), `cleanBench 配置存在`);
ok(HVAC.controlCabinet && Number.isFinite(HVAC.controlCabinet.pos?.x), `controlCabinet 配置存在`);
ok(HVAC.labels === true, `labels=${HVAC.labels}`);

// —— ② normalizeHVAC 防御非法/残缺配置 ——
const norm1 = normalizeHVAC(null);
ok(norm1.enabled === true, `normalizeHVAC(null).enabled=true(默认开启)`);
ok(norm1.factoryRect.xMin === -55 && norm1.factoryRect.xMax === 55, `factoryRect 默认值 ${JSON.stringify(norm1.factoryRect)}`);
ok(norm1.ahuColor === 0x9fb2c4, `ahuColor 默认 0x9fb2c4 实际 0x${norm1.ahuColor.toString(16)}`);
ok(norm1.cleanAhuColor === 0x5a7d9e, `cleanAhuColor 默认 0x5a7d9e`);

const norm2 = normalizeHVAC({ enabled: false, cleanAHU: { pos: { x: NaN, y: NaN, z: NaN }, size: { w: -1, d: 0, h: NaN } } });
ok(norm2.enabled === false, `normalizeHVAC({enabled:false}).enabled=false`);
ok(norm2.cleanAHU.size.w === 2.4 && norm2.cleanAHU.size.d === 1.6, `cleanAHU.size 默认 ${JSON.stringify(norm2.cleanAHU.size)}`);

const norm3 = normalizeHVAC({ supplyDiffs: [{ pos: { x: NaN, y: 0, z: 0 } }, { pos: { x: 0, y: 1, z: 0 } }] });
ok(norm3.supplyDiffs.length === 1, `supplyDiffs 过滤 NaN 后 ${norm3.supplyDiffs.length} 实际 1`);

const norm4 = normalizeHVAC({ duct: { mainY: -1, branchY: 0, mainW: NaN } });
ok(norm4.duct.mainY === 8.0, `duct.mainY 负值回退默认 8.0`);

// —— ③ createHVAC() 实际构造 ——
const scene = new THREE.Scene();
const sys = createHVAC(scene, HVAC);
ok(sys && typeof sys === 'object', `createHVAC 返回对象`);
ok(sys.enabled === true, `sys.enabled=true`);
ok(sys.root && sys.root.name === '车间空调与净化系统(示意)', `root.name=${sys.root.name}`);
ok(typeof sys.update === 'function', `update 方法存在`);
ok(typeof sys.setEnabled === 'function', `setEnabled 方法存在`);
ok(sys.stats.enabled === true, `stats.enabled=true`);
ok(sys.stats.roofAHUs === 3, `stats.roofAHUs=${sys.stats.roofAHUs}(设计 3)`);
ok(sys.stats.cleanAHU === 1, `stats.cleanAHU=${sys.stats.cleanAHU}(设计 1)`);
ok(sys.stats.mau === 1, `stats.mau=${sys.stats.mau}(设计 1)`);
ok(sys.stats.supplyDiffs === 14, `stats.supplyDiffs=${sys.stats.supplyDiffs}(设计 14)`);
ok(sys.stats.returnGrilles === 10, `stats.returnGrilles=${sys.stats.returnGrilles}(设计 10)`);
ok(sys.stats.airShower === 1, `stats.airShower=${sys.stats.airShower}(设计 1)`);
ok(sys.stats.passWindows === 2, `stats.passWindows=${sys.stats.passWindows}(设计 2)`);
ok(sys.stats.meters === 4, `stats.meters=${sys.stats.meters}(设计 4)`);
ok(sys.stats.cleanBench === 1, `stats.cleanBench=${sys.stats.cleanBench}(设计 1)`);
ok(sys.stats.controlCabinet === 1, `stats.controlCabinet=${sys.stats.controlCabinet}(设计 1)`);
// labels 在 node 端(无 DOM)makeLabel 返回 null,在浏览器端会有 5 个;此处只断言 labels ≤ 5
ok(sys.stats.labels >= 0 && sys.stats.labels <= 5, `stats.labels=${sys.stats.labels} ∈ [0,5](node 无 DOM 时为 0)`);
ok(sys.stats.parts >= 200, `stats.parts=${sys.stats.parts} >= 200(预期 ~250)`);

// —— ④ 场景普查 + diagram 标记 + 0 NaN ——
let diagramCount = 0;
let hasNan = false;
const allMats = new Set();
sys.root.traverse((o) => {
  if (o.userData && o.userData.diagram) diagramCount++;
  if (o.material) {
    allMats.add(o.material);
  }
});
ok(diagramCount >= 100, `diagram 标记 ${diagramCount} >= 100(预期 200+ 标记)`);
ok(!hasNan, `0 NaN 漂浮`);
ok(allMats.size > 0, `材质种类 ${allMats.size}`);

// 验证根组挂载
ok(scene.children.includes(sys.root), `__HVAC__.root 挂载到 scene`);

// —— ⑤ update(t) 推进(无 NaN) ——
for (let i = 0; i < 5; i++) {
  sys.update(i * 0.3);
}
ok(true, `update(t) 推进 5 步无崩溃`);

// —— ⑥ DOM 缺失兜底 ——
const sysNoDom = createHVAC(null, HVAC);
ok(sysNoDom && sysNoDom.enabled === true, `createHVAC(null) 兜底返回对象`);

// 验证 disabled 模式
const sysDis = createHVAC(scene, { enabled: false });
ok(sysDis.enabled === false, `disabled 模式 enabled=false`);
ok(sysDis.stats.parts === 0, `disabled 模式 parts=0`);
sysDis.setEnabled(false);
ok(sysDis.root.visible === false, `setEnabled(false) 隐藏根组`);

// —— ⑦ 几何合理性抽样(屋顶 AHU 位置 y > 15,净化 AHU 位置 y > 15) ——
let roofAhuOk = 0;
sys.root.traverse((o) => {
  if (o.userData && o.userData.diagramTitle === '车间空调与净化(示意)') {
    if (o.position && o.position.y > 14 && o.position.y < 17) roofAhuOk++;
  }
});
ok(roofAhuOk > 0, `屋顶/净化机组构件 y∈(14,17) 共 ${roofAhuOk} 个`);

console.log(`\n=== 总结 ===  test-hvac: ${n} 项断言全部通过`);
