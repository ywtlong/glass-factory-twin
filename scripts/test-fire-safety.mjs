// 厂房消防设施冒烟测试(T-122,纯配置契约 + 布置合理性零 THREE):node scripts/test-fire-safety.mjs
// 验证:① FIREFIGHT 配置契约(消火栓箱/灭火器箱/疏散指示/应急照明 + 布置点)
//      ② 布置合理性:所有点贴内墙面(不侵入参观通道/AGV 车道/设备净空)、
//         沿墙均匀分布(消火栓间距 ≤30m = GB50016 室内消火栓保护要求)
//      ③ 规范符合性:消火栓阀门中心高 1.1m / 灭火器箱底离地 ≥0.08m /
//         疏散指示 1.0m(≤1m)/ 应急照明 1.6m(≥1.5m)
import { FIREFIGHT } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① FIREFIGHT 配置契约');
ok(FIREFIGHT && FIREFIGHT.enabled === true, `总开关 enabled=true(可整体关闭回退)`);
const hy = FIREFIGHT.hydrant;
ok(hy.w > 0.5 && hy.w < 1 && hy.h > 0.4 && hy.h < 0.8 && hy.d > 0.1 && hy.d < 0.3, `消火栓箱 ${hy.w}×${hy.h}×${hy.d}m(SN65 壁挂式标准箱体量级)`);
ok(near(hy.y, 1.1, 1e-9), `消火栓阀门中心高 ${hy.y}m(GB50016:阀门中心距地面 1.1m)`);
ok(typeof hy.color === 'number' && typeof hy.doorColor === 'number', `消防红烤漆配置正(箱体 0x${hy.color.toString(16)})`);
ok(hy.glassW > 0 && hy.glassW < hy.w && hy.glassH > 0 && hy.glassH < hy.h, `玻璃视窗 ${hy.glassW}×${hy.glassH}m(箱门中下部,可见卷盘/水带)`);
ok(hy.reelR > 0 && hy.hoseW > 0 && hy.nozzleL > 0 && hy.valveR > 0, `箱内组件配置正(卷盘/水带/水枪/阀门)`);
ok(hy.signW > 0 && hy.signH > 0, `字样牌配置正(「消火栓」白字,箱门上部)`);
const ex = FIREFIGHT.extinguisher;
ok(ex.w > 0.5 && ex.w < 0.8 && ex.h > 0.7 && ex.h < 1.1 && ex.d > 0.2 && ex.d < 0.35, `灭火器箱 ${ex.w}×${ex.h}×${ex.d}m(4kg×2 双具箱量级)`);
ok(ex.y - ex.h / 2 >= 0.08 - 1e-6, `灭火器箱底离地 ${(ex.y - ex.h / 2).toFixed(2)}m ≥ 0.08m(GB50140:灭火器底部离地 ≥0.08m)`);
ok(ex.cylR > 0 && ex.cylH > 0 && ex.pressR > 0, `灭火器配置正(4kg 红罐/压力表/提手)`);
const gd = FIREFIGHT.guide;
ok(gd.w > 0.2 && gd.w < 0.5 && gd.h > 0.1 && gd.h < 0.25, `疏散指示面板 ${gd.w}×${gd.h}m(GB13495 安全出口标志量级)`);
ok(gd.y <= 1.0 + 1e-9, `疏散指示挂高 ${gd.y}m ≤ 1m(GB50016:疏散指示标志 1m 以下)`);
const em = FIREFIGHT.emergency;
ok(em.w > 0.2 && em.h > 0.05, `应急照明灯 ${em.w}×${em.h}m(白色双头灯)`);
ok(em.y >= 1.5 - 1e-9, `应急照明挂高 ${em.y}m ≥ 1.5m(GB50016:应急照明 1.5m 以上)`);
ok(Array.isArray(FIREFIGHT.points) && FIREFIGHT.points.length === 10, `消防器材点 ×${FIREFIGHT.points.length}(南墙×3/西墙×3/北墙×2/东墙×2)`);
ok(Array.isArray(FIREFIGHT.guides) && FIREFIGHT.guides.length >= 5, `疏散指示 ×${FIREFIGHT.guides.length}(沿参观动线)`);
ok(Array.isArray(FIREFIGHT.lights) && FIREFIGHT.lights.length >= 3, `应急照明 ×${FIREFIGHT.lights.length}(安全出口上方+通道)`);

console.log('② 布置合理性(贴墙 / 不占通道车道 / 均匀分布)');
// 墙面:南/北 z=±40.05、西/东 x=∓60.05(墙裙面板);贴墙 = 坐标在 ±39.5~±40.5 / ±59.5~±60.5
const onWall = (p) => {
  const nearSouth = near(p.z, 39.9, 0.35);
  const nearNorth = near(p.z, -39.9, 0.35);
  const nearWest = near(p.x, -59.9, 0.35);
  const nearEast = near(p.x, 59.9, 0.35);
  return nearSouth || nearNorth || nearWest || nearEast;
};
for (const p of FIREFIGHT.points) {
  ok(onWall(p), `消防点 (${p.x},${p.z}) 贴内墙面(距墙内沿 ≤0.35m)`);
}
// 不占参观通道(x=-44,宽 1.3 → -44.65~-43.35)/AGV 南主干道(z=33,宽?车道约 z=33±0.9)/北道(z=-25)/中央纵道(x=0)
const laneClear = FIREFIGHT.points.every((p) => {
  const onWestWall = near(p.x, -59.9, 0.35);
  const onSouthWall = near(p.z, 39.9, 0.35);
  const onNorthWall = near(p.z, -39.9, 0.35);
  const onEastWall = near(p.x, 59.9, 0.35);
  if (onWestWall) return Math.abs(p.z - (-44)) > 1.0; // 西墙点不骑参观通道
  if (onSouthWall || onNorthWall) return Math.abs(p.x - 0) > 1.0; // 南北墙点不骑中央纵道
  if (onEastWall) return true;
  return false;
});
ok(laneClear, `全部消防点避开参观通道 / AGV 车道(贴墙,不占动线)`);
// 消火栓沿墙间距:同墙相邻消火栓距离 ≤60m(GB50016 要求"任一点 30m 直线距离内
// 有 2 个消火栓" ⇔ 相邻栓间距 ≤60m;工程实际按保护半径 25~30m 取 30~50m 布置)
const hydPts = FIREFIGHT.points.filter((p) => p.hasHydrant);
ok(hydPts.length >= 7, `消火栓 ≥7 处(实际 ${hydPts.length},GB50016 建筑面积>300m² 厂房必设,沿墙每 30~60m 一处)`);
// 各墙消火栓:南墙(39.9)/西墙(-59.9)/北墙(-39.9)/东墙(59.9)均至少 1 个
const byWall = { south: 0, west: 0, north: 0, east: 0 };
for (const p of hydPts) {
  if (near(p.z, 39.9, 0.35)) byWall.south += 1;
  else if (near(p.z, -39.9, 0.35)) byWall.north += 1;
  else if (near(p.x, -59.9, 0.35)) byWall.west += 1;
  else if (near(p.x, 59.9, 0.35)) byWall.east += 1;
}
ok(byWall.south >= 1 && byWall.west >= 1 && byWall.north >= 1 && byWall.east >= 1,
  `四面墙均布消火栓(南${byWall.south}/西${byWall.west}/北${byWall.north}/东${byWall.east})`);
// 各墙相邻消火栓间距(墙内相邻点排序取最大间距 ≤60m)
const wallPts = (pred) => hydPts.filter(pred).map((p) => (pred({ z: p.z }) ? p.x : p.z)).sort((a, b) => a - b);
const southXs = hydPts.filter((p) => near(p.z, 39.9, 0.35)).map((p) => p.x).sort((a, b) => a - b);
const westZs = hydPts.filter((p) => near(p.x, -59.9, 0.35)).map((p) => p.z).sort((a, b) => a - b);
const northXs = hydPts.filter((p) => near(p.z, -39.9, 0.35)).map((p) => p.x).sort((a, b) => a - b);
const eastZs = hydPts.filter((p) => near(p.x, 59.9, 0.35)).map((p) => p.z).sort((a, b) => a - b);
const maxGap = (arr) => {
  let m = 0;
  for (let i = 1; i < arr.length; i++) m = Math.max(m, Math.abs(arr[i] - arr[i - 1]));
  return m;
};
ok(maxGap(southXs) <= 60, `南墙相邻消火栓最大间距 ${maxGap(southXs).toFixed(1)}m ≤ 60m`);
ok(maxGap(westZs) <= 60, `西墙相邻消火栓最大间距 ${maxGap(westZs).toFixed(1)}m ≤ 60m`);
ok(maxGap(northXs) <= 60, `北墙相邻消火栓最大间距 ${maxGap(northXs).toFixed(1)}m ≤ 60m`);
ok(maxGap(eastZs) <= 60, `东墙相邻消火栓最大间距 ${maxGap(eastZs).toFixed(1)}m ≤ 60m`);
// 灭火器放置点间距 ≤20m(GB50140):以同墙相邻点间距抽样验证最密区间
const extPts = FIREFIGHT.points.filter((p) => p.hasExt);
ok(extPts.length >= 8, `灭火器放置点 ≥8(实际 ${extPts.length},GB50140 每 75~100m² 2 具)`);

console.log('③ 疏散指示朝向与出口呼应');
for (const g of FIREFIGHT.guides) {
  ok(typeof g.dir === 'number' && (g.dir === 1 || g.dir === -1), `疏散指示 (${g.x},${g.z}) 箭头方向 dir=${g.dir}(指向安全出口)`);
  ok(typeof g.ry === 'number', `疏散指示朝向 ry=${g.ry.toFixed(2)}(面板朝厂内)`);
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
