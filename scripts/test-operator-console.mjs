// S3 建模真实性迭代:设备操作侧附件(HMI 操作台 + 就地按钮站)冒烟测试
import {
  normalizeOperatorConsole, createOperatorConsole, createPushButtonStation,
} from '../src/factory/equipment/operator-console.js';
import { FURNACE, QUENCH } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

// —— 配置归一化 ——
const c = normalizeOperatorConsole({ label: '钢化炉', w: 0.6, h: 1.1 });
ok(c.enabled === true, 'enabled 默认 true');
ok(c.label === '钢化炉', 'label 透传');
ok(c.w === 0.6 && c.h === 1.1, '尺寸透传');
ok(c.cabinetColor === 0x39424b && c.screenColor === 0x39c6e0, '默认配色');

const e = normalizeOperatorConsole(null);
ok(e.enabled === true && e.w === 0.6 && e.h === 1.1, '空配置回退默认');
ok(e.cabinetColor === 0x39424b, '空配置配色回退');

const bad = normalizeOperatorConsole({ w: -1, h: 'x', screenColor: 99999999 });
ok(bad.w === 0.6 && bad.h === 1.1, '非法尺寸回退默认');
ok(bad.screenColor === 0x39c6e0, '非法颜色回退默认(超 0xffffff)');

// —— HMI 操作台几何 ——
const con = createOperatorConsole({ label: '钢化炉' });
ok(con.name === '钢化炉·HMI 操作台', `根组名(实际 ${con.name})`);
let meshCount = 0, diagram = 0, titled = 0;
con.traverse((o) => {
  if (o.isMesh) { meshCount++; if (o.userData.diagram) { diagram++; if (o.userData.diagramTitle === '钢化炉(示意)') titled++; } }
});
ok(meshCount >= 8, `操作台构件 ≥8(柜体/踢脚/斜板/屏/3 按钮/状态灯,实际 ${meshCount})`);
ok(diagram === meshCount, `全部构件带 diagram 标记(${diagram}/${meshCount})`);
ok(titled === diagram, '全部构件统一中文标题(拾取读作"钢化炉(示意)")');
// 落地锚定:最低点 y≈0(不穿地、不悬空)
let minY = Infinity;
con.updateMatrixWorld(true);
con.traverse((o) => {
  if (o.isMesh && o.geometry) {
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const y = o.matrixWorld.elements[13] + bb.min.y * (o.scale.y || 1);
    if (y < minY) minY = y;
  }
});
ok(minY >= -0.02 && minY <= 0.05, `操作台落地锚定(min.y=${minY.toFixed(3)},容差 -0.02~0.05)`);
// 高度合理(真实落地操作台 ~1.1m)
let maxY = -Infinity;
con.traverse((o) => {
  if (o.isMesh && o.geometry) {
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const y = o.matrixWorld.elements[13] + bb.max.y * (o.scale.y || 1);
    if (y > maxY) maxY = y;
  }
});
ok(maxY > 1.0 && maxY < 1.35, `台体高度 1.0~1.35m(实际 ${maxY.toFixed(2)})`);

// —— 就地按钮站 ——
const st = createPushButtonStation({ label: '钢化炉' });
ok(st.name === '钢化炉·就地按钮站', `根组名(实际 ${st.name})`);
let stMesh = 0, stDiagram = 0;
st.updateMatrixWorld(true);
st.traverse((o) => { if (o.isMesh) { stMesh++; if (o.userData.diagram) stDiagram++; } });
ok(stMesh >= 5, `按钮站构件 ≥5(底座/立柱/按钮盒/急停/2 按钮,实际 ${stMesh})`);
ok(stDiagram === stMesh, '按钮站全部构件带 diagram 标记');
let stMinY = Infinity, stMaxY = -Infinity;
st.traverse((o) => {
  if (o.isMesh && o.geometry) {
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    stMinY = Math.min(stMinY, o.matrixWorld.elements[13] + bb.min.y * (o.scale.y || 1));
    stMaxY = Math.max(stMaxY, o.matrixWorld.elements[13] + bb.max.y * (o.scale.y || 1));
  }
});
ok(stMinY >= -0.02 && stMinY <= 0.05, `按钮站落地锚定(min.y=${stMinY.toFixed(3)})`);
ok(stMaxY > 1.1 && stMaxY < 1.4, `按钮站高度 1.1~1.4m(实际 ${stMaxY.toFixed(2)})`);

// —— 配置契约:钢化炉 / 风栅 operator 段 ——
ok(!!(FURNACE.operator && FURNACE.operator.enabled), 'FURNACE.operator 存在且启用');
ok(!!(QUENCH.operator && QUENCH.operator.enabled), 'QUENCH.operator 存在且启用');
const fo = FURNACE.operator;
const qo = QUENCH.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(fo[key]) && Number.isFinite(qo[key]), `operator.${key} 双设备均为有限数`);
}
// 落位安全:不侵入炉体/栅体本体(x∈[-1.35,1.35] 与 x∈[-1.3,1.3])
ok(fo.x <= -1.5 && fo.stationX <= -1.5, `钢化炉操作台避让炉体(x=${fo.x}/${fo.stationX} ≤ -1.5)`);
ok(qo.x <= -1.5 && qo.stationX <= -1.5, `风栅操作台避让栅体(x=${qo.x}/${qo.stationX} ≤ -1.5)`);
// 不与配电层动力柜(东侧 x=2)同侧
ok(fo.x < 0 && qo.x < 0, '操作台位于设备西侧,与配电层动力柜(东侧 x=2)分列两侧不冲突');

console.log(`---`);
console.log(`test-operator-console: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
