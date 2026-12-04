// 夹胶线清洗干燥机冒烟测试(T-100,纯配置契约零 THREE):node scripts/test-lami-washer.mjs
// 验证:① LAMWASH 配置契约(落位/台高等高/毛刷 3 对/风刀 2 对/上罩维护铰链/
//       电控柜/在制玻璃)
//      ② 站序连续性:清洗机东端贴接合片室西墙(夹胶线标准组成首站"玻璃清洗
//         干燥机",T-099 附录 B 候选落地)—— 清洗→合片 无缝衔接无空档;
//      ③ 北缘净空:避开均质炉电控柜(z ≥ 26.15)与均质炉炉体(z ≥ 27.2)
//      ④ 上罩维护抬升:西端抬升 ≈ sin(liftRad)×罩长 ≈ 真实 450mm 同量级
import { LAMWASH, CLEANROOM, HSTFURNACE } from '../src/config/equipment-config.js';
import { DEVICE_DEFS } from '../src/data/device-monitor.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① LAMWASH 配置契约');
const { pos, frame, conveyor, brush, air, hood, tank, cabinet, glass, idle } = LAMWASH;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === 11.5 && pos.z === 24.6, `落位合片室正西 x=11.5 z=24.6(实际 ${pos.x},${pos.z})`);
ok(frame.topY === 0.92, `工作高度 0.92m 与合片台等高(实际 ${frame.topY})`);
ok(frame.len > frame.wid && frame.len >= 5, `机身长 ${frame.len}m ≥ 宽 ${frame.wid}m(沿 X 工艺流向)`);
ok(conveyor.rollerCount === 11 && conveyor.rollerR > 0 && conveyor.rollerLen > 0, `输送辊道 11 辊,辊径/辊长正`);
ok(conveyor.speed >= 5 && conveyor.speed <= 6, `输送速度 ${conveyor.speed} m/min(真实 5-6 米/分)`);
ok(brush.xs.length === 3 && brush.r > 0 && brush.len > 0, `毛刷辊 3 对,刷体尺寸正(CHAOYANG"3 对毛刷辊")`);
ok(air.xs.length === 2 && air.bar.len > 0, `风刀 2 对(CHAOYANG"2 对风刀")`);
ok(hood.hingeX > 0 && hood.hingeY > 1 && hood.len > 2 && hood.liftRad > 0, `上罩维护铰链参数(hinge ${hood.hingeX},${hood.hingeY}/len ${hood.len}/lift ${hood.liftRad})`);
const liftM = Math.sin(hood.liftRad) * hood.len; // 西端维护抬升量(m)
ok(liftM > 0.3 && liftM < 0.7, `西端维护抬升 ≈ ${liftM.toFixed(3)}m(华耀"上半部举起 450mm"同量级)`);
ok(tank.w > 0 && tank.h > 0 && tank.color > 0, `清洗水箱尺寸/颜色正(工业蓝)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `电控柜三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(cabinet.w > 0 && cabinet.h > 1.2 && cabinet.d > 0, `电控柜尺寸正(0.8×1.7×0.5m 北侧操作位)`);
ok(glass.len > 0 && glass.wid > 0 && glass.color > 0, `机内清洗玻璃尺寸/颜色正`);
ok(idle.brushSpin > 0 && idle.rollerSpeed > 0 && idle.glassAmp > 0 && idle.hoodFreq > 0, `待机节拍参数齐备(刷辊/辊道/玻璃/上罩)`);

console.log('② 站序连续性(清洗干燥 → 合片,标准首站无缝闭环)');
// 合片室西墙 = CLEANROOM.pos.x - room.len/2 = 18 - 3.5 = 14.5
const cleanWest = CLEANROOM.pos.x - CLEANROOM.room.len / 2;
const washEast = pos.x + frame.len / 2; // 清洗机东端
const gapE = Math.abs(cleanWest - washEast); // 清洗机→合片室间距
ok(gapE <= 0.3, `清洗机东端 ${washEast.toFixed(2)} → 合片室西墙 ${cleanWest.toFixed(2)} 间距 ${gapE.toFixed(2)}m ≤ 0.3m(清洗后玻璃直接进合片室)`);
ok(washEast < cleanWest + 0.01, `清洗机不侵入合片室(东端 ${washEast} ≤ 西墙 ${cleanWest})`);

console.log('③ z 向脱开量(均质炉及其电控柜 vs 夹胶线首站)');
// U-18a(2026-12-02):均质炉由 z=30.5 北迁至 z=18.8 ⇒ 两机位置关系由「清洗机在炉北侧」
//   变为「炉在清洗机北侧」。旧断言把方向写死(清洗机北缘 ≤ 炉电控柜南缘),位次一变即
//   恒假;换据为**与方向无关**的脱开量:两个设备 z 带不重叠且近侧净距 ≥3.0m
//   (真实意义 = 炉体与夹胶线之间留出转运/检修通道)。
const hstZMin = HSTFURNACE.pos.z - HSTFURNACE.body.wid / 2; // 炉体 z 带(含电控柜所在侧)
const hstZMax = HSTFURNACE.pos.z + HSTFURNACE.body.wid / 2;
const washZMin = pos.z - frame.wid / 2;
const washZMax = pos.z + frame.wid / 2;
const zGap = Math.max(washZMin - hstZMax, hstZMin - washZMax); // >0 = 两带脱开
ok(zGap >= 3.0, `两机 z 带脱开 ${zGap.toFixed(2)}m ≥ 3.0m(炉体 [${hstZMin.toFixed(2)},${hstZMax.toFixed(2)}] vs 清洗机 [${washZMin.toFixed(2)},${washZMax.toFixed(2)}])`);
const cabZMax = HSTFURNACE.pos.z + HSTFURNACE.cabinet.z + HSTFURNACE.cabinet.d / 2;
ok(cabZMax < washZMin, `电控柜近侧边 ${cabZMax.toFixed(2)} 落在清洗机 z 带外(< ${washZMin.toFixed(2)},零重叠)`);

console.log('④ 设备面板定义 DEVICE_DEFS.lamwash(第 25 台)');
const d = DEVICE_DEFS.lamwash;
ok(d && d.name === '夹胶线清洗干燥机', `中文名「夹胶线清洗干燥机」(实际 ${d && d.name})`);
ok(d.group === '夹胶线', `分组夹胶线(实际 ${d && d.group})`);
ok(Array.isArray(d.params) && d.params.length === 3, `3 行参数(实际 ${d && d.params.length})`);
ok(d.params.some((p) => p.key === 'brushRpm' && p.unit === 'rpm'), `毛刷转速 rpm 行存在`);
ok(d.params.some((p) => p.key === 'beltSpeed' && p.unit === 'm/min'), `输送速度 m/min 行存在`);
ok(d.params.some((p) => p.key === 'workCount'), `在制玻璃行存在`);
ok(typeof d.desc === 'string' && d.desc.length > 0, `工艺 desc 非空`);
ok(Array.isArray(d.rules), `报警规则数组存在`);
ok(typeof d.markerY === 'number' && d.markerY > 0, `监控环 markerY > 0(实际 ${d && d.markerY})`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
