// T-097 Low-E 除膜机冒烟测试(node 直跑,纯逻辑零 THREE):配置契约验证
// 用法:node scripts/test-edge-defilm.mjs(无需构建)
// 验证:① DEEDGE 配置契约(落位贴立式清洗机西端 / 输送轮 6 / 磨轮塔 ×2 /
//       磨轮贴玻璃边部 / 节拍参数 / 电控柜三色灯 / 集尘接口)
//      ② 与 VWASH 的产线连续性(东端 = 清洗机西端,无空档)
import { DEEDGE, VWASH } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① DEEDGE 配置契约(形态/落位/等高)');
ok(DEEDGE && DEEDGE.pos, 'DEEDGE 配置段存在');
ok(DEEDGE.pos.z === 26, `落位中空线 z=26(实际 ${DEEDGE.pos.z})`);
// 产线连续性:T-097 校正后东端 = pos.x + len/2 = -50 = VWASH 西端(pos.x - len/2)
const deedgemEast = DEEDGE.pos.x + DEEDGE.frame.len / 2;
const vwashWest = VWASH.pos.x - VWASH.frame.len / 2;
ok(Math.abs(deedgemEast - vwashWest) < 1e-9,
  `除膜机东端 ${deedgemEast} = 清洗机西端 ${vwashWest}(连续无空档)`);
ok(DEEDGE.frame.topY === VWASH.frame.topY, `玻璃底缘高 topY=${DEEDGE.frame.topY} 与清洗机一致(立式同高)`);
ok(DEEDGE.conveyor.count === 6, `立式输送轮 6 个(实际 ${DEEDGE.conveyor.count})`);
ok(DEEDGE.wheel.xs.length === 2 && DEEDGE.wheel.z > 0.01, `除膜磨轮 ×2(玻璃左右边部各一,磨轮 z=${DEEDGE.wheel.z})`);
ok(DEEDGE.wheel.edgeW ?? DEEDGE.glass.edgeW, `除膜带宽度配置(edgeW=${DEEDGE.glass.edgeW})`);
ok(DEEDGE.wheel.edgeW === undefined || DEEDGE.wheel.edgeW > 0, '除膜带宽度 > 0');
ok(DEEDGE.air && DEEDGE.air.duct && DEEDGE.air.hood, `集尘接口配置齐备(吸尘罩+集尘管)`);
ok(DEEDGE.tower && DEEDGE.tower.colH > 1, `门架顶架参数齐备(colH=${DEEDGE.tower.colH})`);
ok(DEEDGE.cabinet && DEEDGE.cabinet.tower.length === 3, `电控柜三色信号灯 ×3(实际 ${DEEDGE.cabinet.tower.length})`);

console.log('② 待机节拍参数(输送轮/磨轮/玻璃往复)');
ok(Number.isFinite(DEEDGE.idle.rollerSpeed) && DEEDGE.idle.rollerSpeed > 0, `输送轮转速 > 0(实际 ${DEEDGE.idle.rollerSpeed})`);
ok(Number.isFinite(DEEDGE.idle.wheelSpin) && DEEDGE.idle.wheelSpin > 5, `磨轮转速高速(0~2000rpm 语义,实际 ${DEEDGE.idle.wheelSpin} rad/s)`);
ok(Number.isFinite(DEEDGE.idle.glassAmp) && DEEDGE.idle.glassAmp > 0 && DEEDGE.idle.glassSpeed > 0,
  `玻璃往复幅度/速度 > 0(amp=${DEEDGE.idle.glassAmp}, speed=${DEEDGE.idle.glassSpeed})`);
// 玻璃往复不越界:baseX ± amp 在机身 len 范围内
const x0 = DEEDGE.glass.baseX - DEEDGE.idle.glassAmp;
const x1 = DEEDGE.glass.baseX + DEEDGE.idle.glassAmp;
ok(x0 > -DEEDGE.frame.len / 2 && x1 < DEEDGE.frame.len / 2,
  `玻璃往复范围 [${x0.toFixed(2)},${x1.toFixed(2)}] 在机身长 ±${DEEDGE.frame.len / 2} 内`);
// 磨轮位置紧贴玻璃边部:磨轮中心 z - 磨轮半径 r ≈ 玻璃半厚 t/2
const gap = Math.abs(DEEDGE.wheel.z - DEEDGE.wheel.r - DEEDGE.glass.t / 2);
ok(gap < 0.03, `磨轮贴玻璃边部(中心 z=${DEEDGE.wheel.z} - 半径 ${DEEDGE.wheel.r} ≈ 半厚 ${DEEDGE.glass.t / 2},间隙 ${gap.toFixed(3)}m)`);
ok(DEEDGE.wheel.len > DEEDGE.glass.h * 0.8, `磨轮高覆盖玻璃主体(磨轮 ${DEEDGE.wheel.len} ≥ 玻璃高 ${DEEDGE.glass.h}×0.8)`);

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
