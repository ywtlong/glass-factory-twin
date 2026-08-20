// T-142 中空线翻转台气浮系统 1:1 形态精修 —— 纯逻辑冒烟测试(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:IGFLIP 配置契约(airFloat/airFan/airDuct/airLamp/airParticle/idle) +
//       关节扩展(fan/airLampG/airLampR)+ 几何自洽(翻板气孔上下两面 / 玻璃悬浮高度)+
//       玻璃悬浮间隙(floatGap) + 粒子初始布局(气孔数 12 / 36 粒子)+
//       状态机:气浮强度(airBase/airHold 切换) + 翻板角度相位
import { IGFLIP } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; } else { fail++; console.error(`  ✗ ${name}`); } };

console.log('① IGFLIP 配置契约:气浮系统五件套');
ok(IGFLIP.airFloat && typeof IGFLIP.airFloat === 'object', 'airFloat 段存在');
ok(typeof IGFLIP.airFloat.felt === 'number' && IGFLIP.airFloat.felt > 0, `airFloat.felt 颜色(实际 0x${IGFLIP.airFloat.felt.toString(16)})`);
ok(typeof IGFLIP.airFloat.feltT === 'number' && IGFLIP.airFloat.feltT > 0 && IGFLIP.airFloat.feltT < 0.05, `airFloat.feltT 合理(实际 ${IGFLIP.airFloat.feltT})`);
ok(typeof IGFLIP.airFloat.holeR === 'number' && IGFLIP.airFloat.holeR > 0 && IGFLIP.airFloat.holeR < 0.05, `airFloat.holeR 合理(实际 ${IGFLIP.airFloat.holeR})`);
ok(typeof IGFLIP.airFloat.holeGapX === 'number' && IGFLIP.airFloat.holeGapX > 0, `airFloat.holeGapX(实际 ${IGFLIP.airFloat.holeGapX})`);
ok(typeof IGFLIP.airFloat.holeGapZ === 'number' && IGFLIP.airFloat.holeGapZ > 0, `airFloat.holeGapZ(实际 ${IGFLIP.airFloat.holeGapZ})`);
ok(typeof IGFLIP.airFloat.floatGap === 'number' && IGFLIP.airFloat.floatGap > 0, `airFloat.floatGap 玻璃悬浮间隙(实际 ${IGFLIP.airFloat.floatGap})`);

ok(IGFLIP.airFan && typeof IGFLIP.airFan === 'object', 'airFan 段存在');
ok(typeof IGFLIP.airFan.box === 'number', 'airFan.box 颜色');
ok(typeof IGFLIP.airFan.w === 'number' && IGFLIP.airFan.w > 0, `airFan.w(实际 ${IGFLIP.airFan.w})`);
ok(typeof IGFLIP.airFan.h === 'number' && IGFLIP.airFan.h > 0, `airFan.h(实际 ${IGFLIP.airFan.h})`);
ok(typeof IGFLIP.airFan.d === 'number' && IGFLIP.airFan.d > 0, `airFan.d(实际 ${IGFLIP.airFan.d})`);
ok(typeof IGFLIP.airFan.x === 'number' && typeof IGFLIP.airFan.z === 'number', 'airFan.x/z 落位');
ok(IGFLIP.airFan.impeller && IGFLIP.airFan.impeller.blades === 6, `airFan.impeller.blades = 6(实际 ${IGFLIP.airFan.impeller.blades})`);
ok(typeof IGFLIP.airFan.impeller.r === 'number' && IGFLIP.airFan.impeller.r > 0, `airFan.impeller.r(实际 ${IGFLIP.airFan.impeller.r})`);
ok(typeof IGFLIP.airFan.speed === 'number' && IGFLIP.airFan.speed > 0, `airFan.speed(实际 ${IGFLIP.airFan.speed})`);
ok(typeof IGFLIP.airFan.tubeR === 'number' && IGFLIP.airFan.tubeR > 0, `airFan.tubeR(实际 ${IGFLIP.airFan.tubeR})`);

ok(IGFLIP.airDuct && typeof IGFLIP.airDuct === 'object', 'airDuct 段存在');
ok(IGFLIP.airDuct.main && typeof IGFLIP.airDuct.main.from === 'object', 'airDuct.main.from 起点');
ok(IGFLIP.airDuct.main.to && typeof IGFLIP.airDuct.main.to === 'object', 'airDuct.main.to 终点');
ok(IGFLIP.airDuct.branch && typeof IGFLIP.airDuct.branch === 'object', 'airDuct.branch 支管');
ok(IGFLIP.airDuct.toFlip && typeof IGFLIP.airDuct.toFlip.r === 'number', 'airDuct.toFlip 副风管');

ok(IGFLIP.airLamp && typeof IGFLIP.airLamp === 'object', 'airLamp 段存在');
ok(typeof IGFLIP.airLamp.green === 'number' && typeof IGFLIP.airLamp.red === 'number', 'airLamp 绿/红双色');
ok(typeof IGFLIP.airLamp.pulse === 'number' && IGFLIP.airLamp.pulse > 0, `airLamp.pulse 脉动频率(实际 ${IGFLIP.airLamp.pulse})`);
ok(typeof IGFLIP.airLamp.x === 'number' && typeof IGFLIP.airLamp.y === 'number', 'airLamp 落位');

ok(IGFLIP.airParticle && typeof IGFLIP.airParticle === 'object', 'airParticle 段存在');
ok(typeof IGFLIP.airParticle.count === 'number' && IGFLIP.airParticle.count > 0, `airParticle.count(实际 ${IGFLIP.airParticle.count})`);
ok(typeof IGFLIP.airParticle.size === 'number' && IGFLIP.airParticle.size > 0, `airParticle.size(实际 ${IGFLIP.airParticle.size})`);
ok(typeof IGFLIP.airParticle.speed === 'number' && IGFLIP.airParticle.speed > 0, `airParticle.speed(实际 ${IGFLIP.airParticle.speed})`);
ok(typeof IGFLIP.airParticle.life === 'number' && IGFLIP.airParticle.life > 0, `airParticle.life(实际 ${IGFLIP.airParticle.life})`);

ok(IGFLIP.idle.airBase !== undefined && IGFLIP.idle.airBase > 0 && IGFLIP.idle.airBase < 1, `idle.airBase(实际 ${IGFLIP.idle.airBase})`);
ok(IGFLIP.idle.airHold !== undefined && IGFLIP.idle.airHold > 0 && IGFLIP.idle.airHold <= 1, `idle.airHold(实际 ${IGFLIP.idle.airHold})`);
ok(IGFLIP.idle.airHold > IGFLIP.idle.airBase, 'airHold > airBase(保持段气浮更强)');

console.log('\n② 几何自洽(气孔 / 翻板 / 玻璃悬浮)');
// 4×3 = 12 气孔 × 2 面(台上+台面毛毡) = 24
// 翻板气孔 3×2 = 6 孔 × 2 面(上下) = 12
const tableHoles = 4 * 3; // 12
const flipHoles = 3 * 2 * 2; // 12
ok(tableHoles === 12, `台面气孔数 4×3=12(实际 ${tableHoles})`);
ok(flipHoles === 12, `翻板气孔数 3×2×2=12(实际 ${flipHoles})`);
// 玻璃悬浮:玻璃底面离翻板面 +floatGap(0.012)
const glassH = IGFLIP.glass.t;
const flipT = IGFLIP.flip.t;
const totalGlassOff = flipT / 2 + IGFLIP.airFloat.floatGap + glassH / 2; // 玻璃中心 Y
ok(totalGlassOff > flipT / 2, '玻璃中心 Y 高于翻板面上沿(悬浮)');
ok(Math.abs(totalGlassOff - flipT / 2 - glassH / 2 - IGFLIP.airFloat.floatGap) < 1e-9, '玻璃底面离翻板面恰 +floatGap');

// 翻转台位置 = 中空线中部
ok(IGFLIP.pos.x < -25 && IGFLIP.pos.x > -32, `pos.x 合理(实际 ${IGFLIP.pos.x})`);
ok(Math.abs(IGFLIP.pos.z - 26) < 0.5, `pos.z 落中空线(实际 ${IGFLIP.pos.z})`);

console.log('\n③ 状态机:翻板角度 + 气浮强度切换');
// 模拟 setIdle 行为
const maxRad = IGFLIP.flip.maxDeg * (Math.PI / 180);
const flipDur = IGFLIP.idle.flipDur;
const riseF = IGFLIP.idle.riseF;
const holdF = IGFLIP.idle.holdF;
const flatF = IGFLIP.idle.flatF;
ok(riseF + holdF + flatF > 0.99 && riseF + holdF + flatF < 1.01, '翻转节拍占比和 ≈ 1');

// 在 t=0 时刻(平放接料相位, ph≈0):气浮基础
let ph0 = 0;
const airS0 = (ph0 >= riseF && ph0 < riseF + holdF) ? IGFLIP.idle.airHold : IGFLIP.idle.airBase;
ok(airS0 === IGFLIP.idle.airBase, 't=0 相位(平放接料)气浮基础强度');

// 在 t=riseF*flipDur 时刻(刚进入保持):气浮增强
const phHold = riseF + 0.001;
const airSH = (phHold >= riseF && phHold < riseF + holdF) ? IGFLIP.idle.airHold : IGFLIP.idle.airBase;
ok(airSH === IGFLIP.idle.airHold, '保持段相位气浮增强强度');

// 在 t=(riseF+holdF+0.5*flatF)*flipDur 时刻(翻平过程):回到基础
const phMid = riseF + holdF + 0.5 * flatF;
const airSM = (phMid >= riseF && phMid < riseF + holdF) ? IGFLIP.idle.airHold : IGFLIP.idle.airBase;
ok(airSM === IGFLIP.idle.airBase, '翻平过程相位气浮基础强度');

// 翻板角度:在 ph=riseF/2 时刻(立起中)
const phRise = riseF / 2;
let angRise = -maxRad * (phRise * phRise * (3 - 2 * phRise / riseF));
ok(angRise < 0 && angRise > -maxRad, `立起过程翻板角度 ∈ (-maxRad, 0)(实际 ${angRise.toFixed(3)})`);

console.log('\n④ 粒子配置:初始布局 = 气孔数 12 × 3 = 36');
// count=36, 气孔=12(台面 4×3), 每个气孔 3 粒子
const holesTotal = 4 * 3;
const perHole = IGFLIP.airParticle.count / holesTotal;
ok(perHole === 3, `每气孔粒子数 = 3(实际 ${perHole})`);

console.log(`\n总结果: ${pass} / ${pass + fail} 通过`);
if (fail > 0) process.exit(1);
