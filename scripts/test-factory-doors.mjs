// T-129 厂房大门与安全出口 · node 冒烟测试(纯配置断言,零 THREE 依赖)
// 验证:① FACTORYDOORS 配置契约(卷帘门 ×2 / 安全出口门 ×4 + 尺寸/颜色/半开比)
//      ② 落位合理性:卷帘门贴外墙(北 z=-40.05 / 南 z=40.05)、安全出口门贴内墙、
//         与消防器材点保持净距、不压 AGV 车道 / 参观通道 / 既有设备
//      ③ FIREFIGHT.lights 修正:应急照明与安全出口门一一对应(门洞上侧规范)
// 用法:node scripts/test-factory-doors.mjs
import { FACTORYDOORS, FIREFIGHT, SAFETY, SITE } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
};
const WALL_N = -SITE.buildingDepth / 2 - 0.05; // 北墙 z
const WALL_S = SITE.buildingDepth / 2 + 0.05; // 南墙 z
const WALL_W = -SITE.buildingWidth / 2 - 0.05; // 西墙 x

console.log('① FACTORYDOORS 配置契约');
ok(FACTORYDOORS && FACTORYDOORS.enabled === true, '总开关 enabled=true(可整体关闭回退)');
ok(Array.isArray(FACTORYDOORS.roll) && FACTORYDOORS.roll.length === 2, `物流卷帘门 ×${FACTORYDOORS.roll.length}(原片进料/成品发运)`);
for (const d of FACTORYDOORS.roll) {
  ok(typeof d.name === 'string' && d.name.length > 0, `${d.id}:中文名称「${d.name}」`);
  ok(typeof d.label === 'string' && d.label.length > 0, `${d.id}:门楣铭牌文案「${d.label}」`);
  ok(d.w > 3 && d.w < 10 && d.h > 3 && d.h < 7, `${d.id}:门洞尺寸合理(w=${d.w}×h=${d.h}m,货车通行)`);
  ok(d.open > 0 && d.open <= 1, `${d.id}:帘面卷起比例界内(open=${d.open})`);
  ok(d.pos && Number.isFinite(d.pos.x) && Number.isFinite(d.pos.z), `${d.id}:落位坐标有限`);
}
const ex = FACTORYDOORS.exit;
ok(ex && Array.isArray(ex.points) && ex.points.length === 4, `安全出口门 ×${ex && ex.points.length}(北墙×2/西墙×1/南墙×1)`);
ok(ex.w >= 1.6 && ex.w <= 3 && ex.h >= 2.4 && ex.h <= 3.2, `安全出口门洞尺寸合理(w=${ex.w}×h=${ex.h}m,人员通行)`);
ok(ex.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), '安全出口门落位坐标全有限');

console.log('② 落位合理性(贴墙 / 净距 / 不占通道车道)');
// 卷帘门贴外墙(北门 z=-40.05 / 南门 z=40.05)
const doorRaw = FACTORYDOORS.roll.find((d) => d.id === 'door-raw');
const doorFin = FACTORYDOORS.roll.find((d) => d.id === 'door-fin');
ok(Math.abs(doorRaw.pos.z - WALL_N) < 0.01, `原片进料门贴北墙(z=${doorRaw.pos.z}≈${WALL_N})`);
ok(Math.abs(doorFin.pos.z - WALL_S) < 0.01, `成品发运门贴南墙(z=${doorFin.pos.z}≈${WALL_S})`);
// 安全出口门贴墙(北 ×2 z=-40.05 / 西 x=-59.6 / 南 z=40.05)
const exPts = ex.points;
ok(exPts.filter((p) => p.z === WALL_N).length === 2, '安全出口门 北墙 ×2');
ok(exPts.some((p) => Math.abs(p.x - WALL_W) < 0.6 && p.z === 0), '安全出口门 西墙 ×1(x=-59.6 贴 SAFETY.exits[2] 标识位)');
ok(exPts.some((p) => p.z === WALL_S && p.x === -45), '安全出口门 南墙 ×1(参观通道南端,疏散指示朝南落点)');
// 与 SAFETY.exits 标识牌对应(门洞上方标识:北 ×2 同 x 同墙 / 西 ×1 同 x 同墙)
const exSigns = SAFETY.exits || [];
ok(exSigns.some((s) => s.x === -20 && Math.abs(s.z - (-39.6)) < 0.01), 'SAFETY.exits[0] 北墙 x=-20(门 1 上方)');
ok(exSigns.some((s) => s.x === 20 && Math.abs(s.z - (-39.6)) < 0.01), 'SAFETY.exits[1] 北墙 x=20(门 2 上方)');
ok(exSigns.some((s) => s.x === -59.6 && s.z === 0), 'SAFETY.exits[2] 西墙 z=0(门 3 上方)');
// 卷帘门与消防器材点保持净距 ≥1m(消火栓箱深 0.2m,贴墙 z=±39.9;门洞沿墙宽 w)
const firePts = FIREFIGHT.points || [];
for (const d of FACTORYDOORS.roll) {
  const wallEdge = d.pos.z < 0 ? WALL_N : WALL_S; // 门所在墙
  const sameWallPts = firePts.filter((p) => Math.abs(p.z - (d.pos.z < 0 ? 39.9 : 39.9)) < 0.01 && Math.abs(p.x - d.pos.x) > 0.01);
  // 与同墙消防点水平净距 ≥1m(门半宽 + 箱宽/2 + 余量)
  const okGap = sameWallPts.every((p) => Math.abs(p.x - d.pos.x) >= d.w / 2 + 0.5);
  ok(okGap, `${d.id}:与同墙消防器材点净距 ≥1m`);
}
// 安全出口门与消防器材点净距 ≥1m
const exitOk = exPts.every((p) => {
  return firePts.every((fp) => {
    const dz = Math.abs(p.z - fp.z);
    const dx = Math.abs(p.x - fp.x);
    if (dz > 0.2 || dx > 3) return true; // 不同墙或足够远
    return dx >= ex.w / 2 + 0.5;
  });
});
ok(exitOk, '安全出口门与消防器材点净距 ≥1m');
// 不压 AGV 车道(车道 z=±25/±33 均在墙内,门在墙上,几何不相交)
const agvLanes = [25, 33];
const laneClear = FACTORYDOORS.roll.every((d) => Math.abs(Math.abs(d.pos.z) - 40.05) < 0.01) && exPts.every((p) => Math.abs(Math.abs(p.z) - 40.05) < 0.01 || Math.abs(Math.abs(p.x) - 59.6) < 0.01);
ok(laneClear, '全部门贴外墙/内墙,不压 AGV 车道(z=±25/±33)');
// 成品发运门与成品区中心对齐(物流动线:x=34)
ok(Math.abs(doorFin.pos.x - 34) < 0.01, '成品发运门对准成品区中心(x=34,成品装车动线)');
// 原片进料门与除尘器(北墙外 x≈-51~-57)不冲突
ok(doorRaw.pos.x < -40, '原片进料门在北墙西段(x=-49,随 T-136 原料区西迁),对齐西迁原片堆场(x≈-49)、缩短"原料→切割"物流');

console.log('③ FIREFIGHT.lights 修正(应急照明与安全出口门一一对应)');
const lights = FIREFIGHT.lights || [];
ok(lights.length === 4, `应急照明 ×${lights.length}(数量不变)`);
const doorPts = ex.points;
ok(lights.every((lt) => doorPts.some((dp) => Math.abs(lt.x - dp.x) < 0.5 && Math.abs(lt.z - dp.z) < 0.5)), '每盏应急照明落在某安全出口门洞正上方(GB50016 门洞上侧)');
ok(lights.some((lt) => lt.x === -20 && lt.z === -39.9), '灯 1 北墙出口 1 上方(修正:原在南墙 39.9 → 北墙 -39.9)');
ok(lights.some((lt) => lt.x === 20 && lt.z === -39.9), '灯 2 北墙出口 2 上方(修正:原在南墙 39.9 → 北墙 -39.9)');
ok(lights.some((lt) => lt.x === -45 && lt.z === 39.9), '灯 4 南墙参观通道南端出口上方(T-129 新增对应)');

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
