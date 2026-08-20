// T-181 真空系统可视化层 node 冒烟测试(零 THREE,DOM 缺失兜底,几何纯函数可测)
// 验证:配置归一化 + 几何构件数量 + diagram 统一中文标题
import { normalizeVacuumPipe, createVacuumPipe } from '../src/fx/vacuum-pipe.js';
import { VACUUMPIPE } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
}

console.log('== T-181 vacuum-pipe normalize 配置契约 ==');
const cfg = normalizeVacuumPipe(VACUUMPIPE);
check('enabled 默认开', cfg.enabled === true);
check('y=2.0(架空主管高度)', cfg.y === 2.0);
check('mainColor 0x7d6cc4 紫', cfg.mainColor === 0x7d6cc4);
check('valveColor 0xc23a2f 红', cfg.valveColor === 0xc23a2f);
check('gaugeColor 0x39c6e0 青蓝', cfg.gaugeColor === 0x39c6e0);
check('labelColor 0xb9a8e8 淡紫', cfg.labelColor === 0xb9a8e8);
check('pumpColor 0x5a6470 钢灰', cfg.pumpColor === 0x5a6470);
check('tankColor 0x8a939b 银灰', cfg.tankColor === 0x8a939b);
check('roomColor 0x6b7a8a', cfg.roomColor === 0x6b7a8a);
check('ringRadius 0.06', cfg.ringRadius === 0.06);
check('dropRadius 0.05', cfg.dropRadius === 0.05);
check('hangerEvery 14', cfg.hangerEvery === 14);
check('source x=-49 z=16', cfg.source.x === -49 && cfg.source.z === 16);
check('ring 矩形 4 边界', cfg.ring.xMin === -55 && cfg.ring.xMax === 55 && cfg.ring.zMin === -18 && cfg.ring.zMax === 30);
check('drops 7 个用真空设备', cfg.drops.length === 7);
check('pumpRoom.w=4.5', cfg.pumpRoom.w === 4.5);
check('pumpRoom.d=3.2', cfg.pumpRoom.d === 3.2);
check('pumpRoom.h=3.4', cfg.pumpRoom.h === 3.4);
check('pumpRoom.pumpCount=2', cfg.pumpRoom.pumpCount === 2);
check('pumpRoom.pumpR=0.45', cfg.pumpRoom.pumpR === 0.45);
check('pumpRoom.tankR=0.55', cfg.pumpRoom.tankR === 0.55);
check('pumpRoom.tankH=1.8', cfg.pumpRoom.tankH === 1.8);
check('pumpRoom.separatorR=0.35', cfg.pumpRoom.separatorR === 0.35);
check('pumpRoom.silencerR=0.22', cfg.pumpRoom.silencerR === 0.22);
check('pumpRoom.controlH=1.5', cfg.pumpRoom.controlH === 1.5);
check('labels true', cfg.labels === true);

console.log('\n== T-181 vacuum-pipe normalize 防御 ==');
const cfgBad = normalizeVacuumPipe(null);
check('null 配置兜底 enabled', cfgBad.enabled === true);
check('null 配置兜底 y', cfgBad.y === 2.0);
check('null 配置兜底 mainColor', cfgBad.mainColor === 0x7d6cc4);
const cfgEmpty = normalizeVacuumPipe({});
check('空对象兜底 drops 0', Array.isArray(cfgEmpty.drops) && cfgEmpty.drops.length === 0);
const cfgPart = normalizeVacuumPipe({ y: 'abc', pumpRoom: { pumpCount: 'x' } });
check('y 非法回退默认', cfgPart.y === 2.0);
check('pumpCount 非法回退 2', cfgPart.pumpRoom.pumpCount === 2);
const cfgCol = normalizeVacuumPipe({ mainColor: 0x1000000, valveColor: -1 });
check('mainColor 越界回退', cfgCol.mainColor === 0x7d6cc4);
check('valveColor 负数回退', cfgCol.valveColor === 0xc23a2f);

console.log('\n== T-181 vacuum-pipe 几何构建 ==');
// node 无 THREE.Group,传入空场景(由 THREE 内部创建)即可
let sys;
try {
  sys = createVacuumPipe(null, VACUUMPIPE);
} catch (e) {
  console.log('  ✗ createVacuumPipe 抛错', e.message);
  fail++;
  sys = null;
}
if (sys) {
  const s = sys.stats;
  check('创建返回 root(Group)', sys.root !== null && sys.root !== undefined);
  check('创建返回 stats', !!s);
  check('环形主管 4 段 + 源点立管 1 + 源点水平 1 + 7 落点 × 2 = 20 段', s.ringSegments === 20);
  check('用真空落点 7 个', s.drops === 7);
  check('阀门(源 1 + 落点 7 = 8)', s.valves === 8);
  check('吊架沿四边(2×(110/14≈7 + 48/14≈3) = 20 点 × 2 件 = 32)', s.hangers === 32);
  check('标识牌(node 无 DOM 跳过,实际 0;浏览器探针验证)', s.labels === 0 || s.labels === 5);
  check('真空泵房构件数 ≥ 18(7 墙/顶 + 1 罐 + 1 封头 + 1 铭牌 + 2 泵 + 2 电机 + 2 泵铭 + 1 分离 + 1 封头 + 1 消音 + 1 帽 + 1 柜 + 1 屏 + 3 灯 = 25)', s.pumpRoomParts >= 18);
  check('enabled 默认 true', sys.enabled === true);
  check('setEnabled(false) 切换', (() => { sys.setEnabled(false); const t = sys.enabled === false; sys.setEnabled(true); return t; })());

  // diagram 标记统一中文标题
  let diagramCount = 0;
  let titleOk = 0;
  sys.root.traverse((o) => {
    if (o.userData && o.userData.diagram) {
      diagramCount++;
      if (o.userData.diagramTitle === '真空系统(示意)') titleOk++;
    }
  });
  check(`diagram 构件 ≥ 30(实际 ${diagramCount})`, diagramCount >= 30);
  check(`全部 diagram 构件带统一中文标题(实际 ${titleOk}/${diagramCount})`, titleOk === diagramCount);
}

console.log(`\ntest-vacuum-pipe: ${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
