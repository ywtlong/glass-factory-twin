// S3 建模真实性迭代:设备操作侧附件(HMI 操作台 + 就地按钮站)冒烟测试
import {
  normalizeOperatorConsole, createOperatorConsole, createPushButtonStation,
} from '../src/factory/equipment/operator-console.js';
import { FURNACE, QUENCH, AUTOCLAVE, CLEANROOM, ASRS, IGPRESS, GLUE, VACPRESS, EDGING, WASHING, HSTFURNACE, DEEDGE, VWASH, DOWNTABLE, CUTTING, UPTABLE, IGFLIP, DRILL, SPACER, BUTYLCOAT, LASERMARK, MOLSIEVE, BENDER } from '../src/config/equipment-config.js';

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

// —— 配置契约:高压釜 / 合片室 / 智能仓储 operator 段(S3 建模真实性扩展)——
ok(!!(AUTOCLAVE.operator && AUTOCLAVE.operator.enabled), 'AUTOCLAVE.operator 存在且启用');
ok(!!(CLEANROOM.operator && CLEANROOM.operator.enabled), 'CLEANROOM.operator 存在且启用');
ok(!!(ASRS.operator && ASRS.operator.enabled), 'ASRS.operator 存在且启用');
const ac = AUTOCLAVE.operator, co = CLEANROOM.operator, ao = ASRS.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(ac[key]) && Number.isFinite(co[key]) && Number.isFinite(ao[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:不侵入设备本体
//   高压釜:罐体沿 X x∈[-4,4] / 半径 1.2 z∈[-1.2,1.2],操作台/按钮站落罐南侧 z≤-2.5(罐外)
ok(ac.x <= -4.5 && ac.z <= -2.5, `高压釜操作台避让罐体(x=${ac.x}/z=${ac.z})`);
ok(ac.stationZ <= -2.5, `高压釜按钮站避让罐体(z=${ac.stationZ} ≤ -2.5)`);
//   合片室:围护 x∈[-3.5,3.5] / z∈[-2.5,2.5],操作台/按钮站落室北侧 z≥4(室外,不挡南墙 AGV 移门)
ok(co.z >= 4 && co.stationZ >= 4, `合片室操作台在室外北侧(z=${co.z}/${co.stationZ} ≥ 4)`);
//   智能仓储:货架 x∈[-10,10] / z∈[-3.4,3.4],操作台落西端南侧(货架外,不占巷道/出入库线)
ok(ao.x <= -11 && ao.z >= 4, `仓储操作台避让货架(x=${ao.x}≤-11/z=${ao.z}≥4)`);
ok(ao.stationZ >= 4, `仓储按钮站避让货架(z=${ao.stationZ} ≥ 4)`);

// —— 配置契约:合片压合机 / 自动打胶机 / 真空辊压机 operator 段(S3 扩展第三批)——
ok(!!(IGPRESS.operator && IGPRESS.operator.enabled), 'IGPRESS.operator 存在且启用');
ok(!!(GLUE.operator && GLUE.operator.enabled), 'GLUE.operator 存在且启用');
ok(!!(VACPRESS.operator && VACPRESS.operator.enabled), 'VACPRESS.operator 存在且启用');
const ipo = IGPRESS.operator, glo = GLUE.operator, vpo = VACPRESS.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(ipo[key]) && Number.isFinite(glo[key]) && Number.isFinite(vpo[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台落机身南侧(不侵入机架本体 x/z footprint)
//   合片压合机 frame len3.2/wid2.0 → x∈[-1.6,1.6]/z∈[-1,1]
ok(ipo.x <= -2 && ipo.z <= -2, `合片压合机操作台避让机架(x=${ipo.x}/z=${ipo.z})`);
ok(ipo.stationZ <= -2, `合片压合机按钮站避让机架(z=${ipo.stationZ} ≤ -2)`);
//   自动打胶机 台面 len3.2/wid1.8 → x∈[-1.6,1.6]/z∈[-0.9,0.9]
ok(glo.x <= -2 && glo.z <= -2, `打胶机操作台避让机架(x=${glo.x}/z=${glo.z})`);
ok(glo.stationZ <= -2, `打胶机按钮站避让机架(z=${glo.stationZ} ≤ -2)`);
//   真空辊压机 机身 len6.0/wid2.4 → x∈[-3,3]/z∈[-1.2,1.2]
ok(vpo.x <= -4 && vpo.z <= -2, `真空辊压机操作台避让机架(x=${vpo.x}/z=${vpo.z})`);
ok(vpo.stationZ <= -2, `真空辊压机按钮站避让机架(z=${vpo.stationZ} ≤ -2)`);

// —— 配置契约:磨边机 / 清洗机 / 均质炉 operator 段(S3 扩展第四批)——
ok(!!(EDGING.operator && EDGING.operator.enabled), 'EDGING.operator 存在且启用');
ok(!!(WASHING.operator && WASHING.operator.enabled), 'WASHING.operator 存在且启用');
ok(!!(HSTFURNACE.operator && HSTFURNACE.operator.enabled), 'HSTFURNACE.operator 存在且启用');
const edgo = EDGING.operator, waso = WASHING.operator, hsto = HSTFURNACE.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(edgo[key]) && Number.isFinite(waso[key]) && Number.isFinite(hsto[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台落机身南侧(不侵入机架本体 x/z footprint)
//   磨边机 frame len7.2/wid2.4 → x∈[-3.6,3.6]/z∈[-1.2,1.2]
ok(edgo.x <= -4 && edgo.z <= -2, `磨边机操作台避让机架(x=${edgo.x}/z=${edgo.z})`);
ok(edgo.stationZ <= -2, `磨边机按钮站避让机架(z=${edgo.stationZ} ≤ -2)`);
//   清洗机 frame len7.0/wid2.4 → x∈[-3.5,3.5]/z∈[-1.2,1.2]
ok(waso.x <= -4 && waso.z <= -2, `清洗机操作台避让机架(x=${waso.x}/z=${waso.z})`);
ok(waso.stationZ <= -2, `清洗机按钮站避让机架(z=${waso.stationZ} ≤ -2)`);
//   均质炉 body len7.2/wid2.6 → x∈[-3.6,3.6]/z∈[-1.3,1.3]
ok(hsto.x <= -4 && hsto.z <= -2, `均质炉操作台避让炉体(x=${hsto.x}/z=${hsto.z})`);
ok(hsto.stationZ <= -2, `均质炉按钮站避让炉体(z=${hsto.stationZ} ≤ -2)`);

// —— 配置契约:除膜机 / 立式清洗机 / 下片台 operator 段(S3 扩展第五批)——
ok(!!(DEEDGE.operator && DEEDGE.operator.enabled), 'DEEDGE.operator 存在且启用');
ok(!!(VWASH.operator && VWASH.operator.enabled), 'VWASH.operator 存在且启用');
ok(!!(DOWNTABLE.operator && DOWNTABLE.operator.enabled), 'DOWNTABLE.operator 存在且启用');
const deo = DEEDGE.operator, vwo = VWASH.operator, dto = DOWNTABLE.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(deo[key]) && Number.isFinite(vwo[key]) && Number.isFinite(dto[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台不侵入机架本体 x/z footprint
//   除膜机 frame len3.0/wid1.7 → x∈[-1.5,1.5]/z∈[-0.85,0.85]
ok(deo.x <= -2 && deo.z <= -2, `除膜机操作台避让机架(x=${deo.x}/z=${deo.z})`);
ok(deo.stationZ <= -2, `除膜机按钮站避让机架(z=${deo.stationZ} ≤ -2)`);
//   立式清洗机 frame len6.0/wid1.7 → x∈[-3,3]/z∈[-0.85,0.85]
ok(vwo.x <= -3.5 && vwo.z <= -2, `立式清洗机操作台避让机架(x=${vwo.x}/z=${vwo.z})`);
ok(vwo.stationZ <= -2, `立式清洗机按钮站避让机架(z=${vwo.stationZ} ≤ -2)`);
//   下片台 frame 台长沿 Z len5.0 → z∈[-2.5,2.5]/台宽沿 X wid2.6 → x∈[-1.3,1.3]
//   操作台落台西侧(x 向避让,台长轴南北行进)
ok(dto.x <= -2 && dto.stationX <= -2, `下片台操作台避让台体(x=${dto.x}/${dto.stationX} ≤ -2)`);

// —— 配置契约:切割机 / 上片台 / 翻转台 operator 段(S3 扩展第六批)——
ok(!!(CUTTING.operator && CUTTING.operator.enabled), 'CUTTING.operator 存在且启用');
ok(!!(UPTABLE.operator && UPTABLE.operator.enabled), 'UPTABLE.operator 存在且启用');
ok(!!(IGFLIP.operator && IGFLIP.operator.enabled), 'IGFLIP.operator 存在且启用');
const cto = CUTTING.operator, upto = UPTABLE.operator, igfo = IGFLIP.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(cto[key]) && Number.isFinite(upto[key]) && Number.isFinite(igfo[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台不侵入机架本体 x/z footprint
//   切割机 台面 6.5×3.4 → x∈[-3.25,3.25]/z∈[-1.7,1.7],龙门导轨 z∈[-2,2]
ok(cto.x <= -4 && cto.z <= -2.5, `切割机操作台避让台体/龙门(x=${cto.x}/z=${cto.z})`);
ok(cto.stationZ <= -2.5, `切割机按钮站避让台体(z=${cto.stationZ} ≤ -2.5)`);
//   上片台 台长沿 Z len7.5 → z∈[-3.75,3.75]/台宽沿 X wid2.6 → x∈[-1.3,1.3]
ok(upto.x <= -2 && upto.stationX <= -2, `上片台操作台避让台体(x=${upto.x}/${upto.stationX} ≤ -2)`);
//   翻转台 frame len3.6/wid2.0 → x∈[-1.8,1.8]/z∈[-1,1]
ok(igfo.x <= -2 && igfo.z <= -2, `翻转台操作台避让台体(x=${igfo.x}/z=${igfo.z})`);
ok(igfo.stationZ <= -2, `翻转台按钮站避让台体(z=${igfo.stationZ} ≤ -2)`);

// —— 配置契约:钻孔机 / 铝框装配工位 / 丁基胶涂布机 operator 段(S3 扩展第七批)——
ok(!!(DRILL.operator && DRILL.operator.enabled), 'DRILL.operator 存在且启用');
ok(!!(SPACER.operator && SPACER.operator.enabled), 'SPACER.operator 存在且启用');
ok(!!(BUTYLCOAT.operator && BUTYLCOAT.operator.enabled), 'BUTYLCOAT.operator 存在且启用');
const dro = DRILL.operator, spo = SPACER.operator, bco = BUTYLCOAT.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(dro[key]) && Number.isFinite(spo[key]) && Number.isFinite(bco[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台落机身南侧(不侵入机架本体 x/z footprint)
//   钻孔机 frame len2.2/wid1.9 → x∈[-1.1,1.1]/z∈[-0.95,0.95]
ok(dro.x <= -2 && dro.z <= -2, `钻孔机操作台避让机架(x=${dro.x}/z=${dro.z})`);
ok(dro.stationZ <= -2, `钻孔机按钮站避让机架(z=${dro.stationZ} ≤ -2)`);
//   铝框装配工位 table len2.6/wid1.8 → x∈[-1.3,1.3]/z∈[-0.9,0.9]
ok(spo.x <= -2 && spo.z <= -2, `铝框装配工位操作台避让台体(x=${spo.x}/z=${spo.z})`);
ok(spo.stationZ <= -2, `铝框装配工位按钮站避让台体(z=${spo.stationZ} ≤ -2)`);
//   丁基胶涂布机 frame len2.4/wid1.8 → x∈[-1.2,1.2]/z∈[-0.9,0.9]
ok(bco.x <= -2 && bco.z <= -2, `丁基胶涂布机操作台避让机架(x=${bco.x}/z=${bco.z})`);
ok(bco.stationZ <= -2, `丁基胶涂布机按钮站避让机架(z=${bco.stationZ} ≤ -2)`);

// —— 配置契约:激光打标机 / 分子筛灌装机 / 铝框折弯机 operator 段(S3 扩展第八批·收官)——
ok(!!(LASERMARK.operator && LASERMARK.operator.enabled), 'LASERMARK.operator 存在且启用');
ok(!!(MOLSIEVE.operator && MOLSIEVE.operator.enabled), 'MOLSIEVE.operator 存在且启用');
ok(!!(BENDER.operator && BENDER.operator.enabled), 'BENDER.operator 存在且启用');
const lmo = LASERMARK.operator, mso = MOLSIEVE.operator, bdo = BENDER.operator;
for (const key of ['x', 'z', 'stationX', 'stationZ']) {
  ok(Number.isFinite(lmo[key]) && Number.isFinite(mso[key]) && Number.isFinite(bdo[key]),
    `operator.${key} 三设备均为有限数`);
}
// 落位安全:操作台不侵入机架本体 x/z footprint
//   激光打标机 frame len2.8/wid2.0 → x∈[-1.4,1.4]/z∈[-1,1]
ok(lmo.x <= -2 && lmo.z <= -2, `激光打标机操作台避让机架(x=${lmo.x}/z=${lmo.z})`);
ok(lmo.stationZ <= -2, `激光打标机按钮站避让机架(z=${lmo.stationZ} ≤ -2)`);
//   分子筛灌装机 frame len2.2/wid1.4 → z∈[-0.7,0.7]
ok(mso.z <= -1.5 && mso.stationZ <= -1.5, `分子筛灌装机操作台避让柜体(z=${mso.z}/${mso.stationZ} ≤ -1.5)`);
//   铝框折弯机 frame len1.6/wid1.4 → z∈[-0.7,0.7]
ok(bdo.z <= -1.5 && bdo.stationZ <= -1.5, `铝框折弯机操作台避让机架(z=${bdo.z}/${bdo.stationZ} ≤ -1.5)`);

console.log(`---`);
console.log(`test-operator-console: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
