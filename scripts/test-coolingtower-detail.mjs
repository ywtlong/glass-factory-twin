// 第 9 轮守卫(2026-12-17):闭式冷却塔 停机坪/维护件补齐
// 缺口:风机四叶悬空无驱动源;风筒口无防护网(真实塔必装);无检修梯/护笼;
//   集水盘无补水浮球阀与溢流管(横流塔集水盘标准水位控制件)。
// 用法:node scripts/test-coolingtower-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { COOL_TOWERS } from '../src/config/factory-layout.js';
import { createCoolingTower } from '../src/factory/equipment/cooling-tower.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const cfg = COOL_TOWERS[0];
const api = createCoolingTower(new THREE.Scene(), cfg);
const root = api.root;
const byName = (n) => root.children.filter((o) => o.name === n);
const baseH = cfg.baseH, towerH = cfg.towerH, towerW = cfg.towerW, towerD = cfg.towerD, fanR = cfg.fanR;
const fanY = baseH + towerH + 0.2;
const ductTop = fanY + 0.25 + 0.25;

console.log('① 风机驱动链(减速机 + 立轴 + 电机)');
{
  const gear = byName('风机减速机')[0];
  const motor = byName('风机电机')[0];
  const shaft = byName('风机主轴')[0];
  const fan = byName('顶部风机')[0];
  ok(!!gear && !!motor && !!shaft, '减速机/电机/主轴均存在');
  ok(gear.position.y > baseH + towerH - 0.05 && gear.position.y < fan.position.y, `减速机在塔顶之下、风机之下(y=${gear.position.y.toFixed(2)} < fanY=${fan.position.y.toFixed(2)})`);
  ok(motor && motor.position.x > 0.25 && motor.position.x < fanR, `卧式电机偏置在风筒内(x=${motor.position.x})`);
  ok(motor && Math.abs(motor.position.y - gear.position.y) < 0.02, '电机与减速机同轴心高(直联)');
  ok(motor && Math.abs(motor.rotation.z - Math.PI / 2) < 1e-9, '电机轴沿 X(接减速机)');
  ok(shaft && shaft.position.y > gear.position.y && shaft.position.y < fan.position.y, '立轴连接减速机与风机轮毂');
  ok(gear.geometry.parameters.height + gear.position.y < fan.position.y + 0.3, '减速机顶不过风机叶轮面(留轴向间隙)');
}

console.log('② 风机防护网(风筒口环箍 ×3 + 径向栅条 ×6)');
{
  const rings = byName('风机防护网环');
  const bars = byName('风机防护网栅');
  ok(rings.length === 3, `环箍 ×3(${rings.length})`);
  ok(bars.length === 6, `径向栅条 ×6(6 根过圆心 = 12 辐条,${bars.length})`);
  ok([...rings, ...bars].every((o) => o.position.y > ductTop - 0.01), `防护网在风筒顶面以上(y>${ductTop.toFixed(2)})`);
  const radii = rings.map((r) => r.geometry.parameters.radius).sort((a, b) => a - b);
  ok(radii[0] > 0.2 && near(radii[2], fanR, 1e-9) && radii[0] < radii[1] && radii[1] < radii[2], `三环同心递增(半径 ${radii.map((v) => v.toFixed(2)).join('/')}, 外环=fanR)`);
  ok(radii[2] + 0.022 <= fanR + 0.12 + 1e-9, '外环不超出风筒壁(可搭在筒口)');
  ok(bars.every((b) => near(b.position.x, 0) && near(b.position.z, 0)), '栅条过圆心(直径向)');
  const angs = bars.map((b) => b.rotation.y).sort((a, b) => a - b);
  ok(angs[1] - angs[0] > 0.5 && Math.abs((angs[angs.length - 1] - angs[0]) - (5 * Math.PI) / 6) < 1e-9, '6 根栅条 30° 等分(12 辐)');
}

console.log('③ 检修梯(双梯梁 + 踏棍 ×9 + 护笼 ×3 + 立条 ×5 + 支撑臂 ×2)');
{
  const rails = byName('检修梯梁');
  const rungs = byName('检修梯踏棍');
  const hoops = byName('护笼圈');
  const strips = byName('护笼立条');
  const arms = byName('检修梯支撑臂');
  ok(rails.length === 2 && rungs.length === 9 && hoops.length === 3 && strips.length === 5 && arms.length === 2, '件数齐备(2/9/3/5/2)');
  const ladX = (rails[0].position.x + rails[1].position.x) / 2; // 双梯梁中点 = 梯子中心线
  const ladZ = rails[0].position.z;
  ok(near(Math.abs(rails[1].position.x - rails[0].position.x), 0.44, 1e-9), `双梯梁间距 ${Math.abs(rails[1].position.x - rails[0].position.x).toFixed(2)}m = 踏棍长 0.44`);
  ok(ladZ > towerD / 2 + 0.3, `梯子离塔壁 ${(ladZ - towerD / 2).toFixed(2)}m(立式护笼需离壁)`);
  ok(rungs.every((r) => Math.abs(r.rotation.z - Math.PI / 2) < 1e-9), '踏棍水平(轴沿 X)');
  const ys = rungs.map((r) => r.position.y).sort((a, b) => a - b);
  ok(ys[0] > baseH + 0.1 && ys[ys.length - 1] < baseH + towerH, `踏棍分布在梯段内(${ys[0].toFixed(2)}..${ys[ys.length - 1].toFixed(2)})`);
  ok(ys.every((y, i) => i === 0 || near(y - ys[i - 1], (towerH - 0.3) / 8, 1e-9)), '踏棍等距(间距 ≈0.31m,梯登标准 280~320mm)');
  const hoopR = hoops[0].geometry.parameters.radius;
  const tube = hoops[0].geometry.parameters.tube;
  ok(hoopR + tube < ladZ - towerD / 2 + 0.03, `护笼圈半径 ${hoopR} 不穿塔壁(离壁 ${(ladZ - towerD / 2).toFixed(2)})`);
  ok(hoops.every((h) => Math.abs(h.position.x - ladX) < 1e-9), '护笼圈与梯子同轴');
  ok(strips.every((s) => Math.hypot(s.position.x - ladX, s.position.z - ladZ) <= 0.37 && s.position.z - towerD / 2 > 0.1), '护笼立条在笼圈半径内且不贴墙');
  ok(arms.every((a) => Math.abs(a.position.z - (towerD / 2 + 0.19)) < 1e-9), '支撑臂跨梯梁—塔壁');
}

console.log('④ 集水盘水位控制(补水管 + 浮球阀 + 溢流管)');
{
  const makeUp = byName('补水管')[0];
  const ball = byName('浮球阀')[0];
  const ovf = byName('溢流管')[0];
  ok(!!makeUp && !!ball && !!ovf, '补水管/浮球阀/溢流管齐备');
  const basinZ = towerD / 2 + 0.18;
  ok(Math.abs(makeUp.position.z - basinZ) < 1e-9 && Math.abs(ovf.position.z - (basinZ + 0.3)) < 1e-6, '补水管在集水盘上方、溢流管伸出盘外');
  ok(ball.position.y > baseH + 0.3 && ball.position.y < baseH + 0.45, `浮球浮于水面附近(y=${ball.position.y.toFixed(2)}, 水面 ${(baseH + 0.3).toFixed(2)})`);
  ok(ball.position.x > 0.3 && ball.position.x < (towerW - 0.4) / 2, '浮球在集水盘内');
  ok(ovf.position.y <= baseH + 0.3, `溢流管口不高于水面(y=${ovf.position.y.toFixed(2)} ≤ ${(baseH + 0.3).toFixed(2)})`);
  ok(Math.abs(ovf.rotation.x - Math.PI / 2) < 1e-9, '溢流管沿 Z 水平出盘');
}

console.log('⑤ 源码与旧断言兼容');
{
  const src = fs.readFileSync('src/factory/equipment/cooling-tower.js', 'utf8');
  ok(src.includes("'风机防护网环'") && src.includes("'风机防护网栅'") && src.includes("'检修梯踏棍'"), '新件命名在源码中');
  ok(src.includes('第 9 轮(2026-12-17 拟真度审计)'), '头部注释登记第 9 轮');
  ok(api.update(0.016) === undefined && Number.isFinite(byName('顶部风机')[0].rotation.y), 'update 仍正常推进且零 NaN');
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
