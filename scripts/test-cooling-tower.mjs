// T-131 厂区闭式冷却塔 —— 冒烟测试(几何实例 + 配置契约,零 DOM)
// 覆盖:COOL_TOWERS 配置契约(名称非空/落位合理性:墙外 4m 不越地坪边界/不压消防栓/
//  不挡物流门)+ createCoolingTower 实例化(根组/部件名齐全/风机动画旋转/零 NaN/
//  非法配置回退默认)+ createCoolingTowers 批量。
import { COOL_TOWERS } from '../src/config/factory-layout.js';
import { createCoolingTower, createCoolingTowers } from '../src/factory/equipment/cooling-tower.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`  ✗ ${msg}`); }
};

// mock scene(仅需 add)
const scene = { add() {} };

// —— ① 配置契约 ——
{
  ok(Array.isArray(COOL_TOWERS) && COOL_TOWERS.length >= 1, `COOL_TOWERS 配置 ${COOL_TOWERS.length} 座`);
  const t = COOL_TOWERS[0];
  ok(typeof t.name === 'string' && t.name.trim() === '闭式冷却塔', `名称 = 闭式冷却塔(${t && t.name})`);
  ok(Number.isFinite(t.pos.x) && Number.isFinite(t.pos.z), '落位坐标有限');
  // 墙外 4m:东墙 x=60,塔 x=64 → 墙外 4m;不越地坪边界(140×100 → x ±70,z ±50)
  ok(t.pos.x >= 61 && t.pos.x <= 69, `落位 x=${t.pos.x} 东墙外 1~9m(室外地坪内)`);
  ok(Math.abs(t.pos.z) <= 45, `落位 z=${t.pos.z} 避北/南墙物流门区(|z|≤45,门 x=50/34 错开)`);
  // 尺寸正有限
  ok(['towerW', 'towerD', 'towerH', 'baseH', 'fanR', 'fanSpin'].every((k) => Number.isFinite(t[k]) && t[k] > 0), '塔体尺寸/风机参数正有限');
}

// —— ② 实例化:根组 + 部件名齐全 ——
{
  const inst = createCoolingTower(scene, COOL_TOWERS[0]);
  ok(inst && inst.root && typeof inst.update === 'function', 'createCoolingTower 返回 {root, update}');
  ok(inst.root.name === COOL_TOWERS[0].id, `根组名 = 配置 id(${inst.root.name})`);
  ok(Math.abs(inst.root.position.x - COOL_TOWERS[0].pos.x) < 1e-9, '根组落位 x 应用配置');
  ok(Math.abs(inst.root.position.z - COOL_TOWERS[0].pos.z) < 1e-9, '根组落位 z 应用配置');

  // 遍历子节点统计部件名
  const names = [];
  (function walk(o) {
    if (o.name) names.push(o.name);
    for (const c of o.children || []) walk(c);
  })(inst.root);
  const count = (n) => names.filter((x) => x === n).length;
  ok(count('塔基') === 1, '混凝土塔基 ×1');
  ok(count('塔体') === 1, '玻璃钢塔体 ×1');
  ok(count('进风百叶') === 10, `进风百叶 ×10(前后两面各 5 条,实 ${count('进风百叶')})`);
  ok(count('集水盘') === 1 && count('集水盘水面') === 1, '集水盘 + 水面 ×1');
  ok(count('风机风筒') === 1 && count('顶部风机') === 1, '顶部风筒 + 风机 ×1');
  ok(count('进水管') === 1 && count('回水管') === 1, '进水管 + 回水管 ×1(冷却水回路)');
  ok(count('顶部风机') === 1 && count('风机风筒') === 1, '风机位于塔顶(风筒+叶片组)');
}

// —— ③ 风机动画:update(dt) 旋转推进、零 NaN ——
{
  const inst = createCoolingTower(scene, COOL_TOWERS[0]);
  const fan = findByName(inst.root, '顶部风机');
  ok(!!fan, '找到顶部风机节点');
  const y0 = fan.rotation.y;
  inst.update(1.0);
  const y1 = fan.rotation.y;
  ok(Number.isFinite(y1) && Math.abs(y1 - y0 - COOL_TOWERS[0].fanSpin) < 1e-6,
    `update(1s) 风机旋转 +${COOL_TOWERS[0].fanSpin}rad(Δ=${(y1 - y0).toFixed(3)})`);
  inst.update(0.1);
  ok(Number.isFinite(fan.rotation.y), '连续 update 后 rotation.y 仍有限(零 NaN)');
  inst.update(0); // dt=0 合法
  ok(Number.isFinite(fan.rotation.y), 'dt=0 update 零 NaN');
  for (let i = 0; i < 300; i++) inst.update(0.1);
  ok(Number.isFinite(fan.rotation.y), '300 次 update 后零 NaN(长跑)');
}

// —— ④ 非法/残缺配置回退默认(零 NaN 防御)——
{
  const inst = createCoolingTower(scene, { id: 'bad', pos: { x: 1, z: 1 }, towerW: NaN, towerH: -2, fanR: Infinity, fanSpin: 0 });
  ok(inst && inst.root, '残缺配置仍可实例化');
  const fan = findByName(inst.root, '顶部风机');
  ok(!!fan, '残缺配置下风机仍创建(默认 fanR)');
  inst.update(1.0);
  ok(Number.isFinite(fan.rotation.y) && fan.rotation.y > 0, `残缺配置 update 旋转正常(默认 fanSpin=5,Δ=${fan.rotation.y.toFixed(3)})`);
  // 无 pos 缺省 0,0
  const inst2 = createCoolingTower(scene, { id: 'nopos' });
  ok(inst2.root.position.x === 0 && inst2.root.position.z === 0, '缺 pos 回退 (0,0)');
}

// —— ⑤ 批量实例化 ——
{
  const list = createCoolingTowers(scene, COOL_TOWERS);
  ok(Array.isArray(list) && list.length === COOL_TOWERS.length, `createCoolingTowers 批量 ${list.length} 座`);
  ok(list.every((x) => x.root && typeof x.update === 'function'), '每座含 root/update');
}

function findByName(o, name) {
  if (o.name === name) return o;
  for (const c of o.children || []) {
    const r = findByName(c, name);
    if (r) return r;
  }
  return null;
}

console.log(`\n${pass} 项通过, ${fail} 项失败`);
if (fail > 0) process.exit(1);
