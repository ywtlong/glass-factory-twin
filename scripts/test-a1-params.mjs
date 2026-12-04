// A1 参数对齐验收测试(U-14 真实性迭代计划 M1/M4 机制)
// node scripts/test-a1-params.mjs
import fs from 'node:fs';
import { UPTABLE, AGV } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① A1-2a 上片台翻转角(95~98°,瑞龙 SY-4028/中玻网/阿仪网)');
const fspec = UPTABLE.flip.spec;
const flipDeg = (UPTABLE.idle.flipMax * 180) / Math.PI;
ok(fspec.angMinDeg === 95 && fspec.angMaxDeg === 98, '官方区间登记 95~98°');
ok(flipDeg >= 95 && flipDeg <= 98, `模型 ${flipDeg.toFixed(2)}° ∈ [95,98]`);

console.log('② A1-2b AGV 货叉外距(570/680mm,Global AGV L12)');
const kspec = AGV.fork.spec;
const amp = AGV.spacingIdle.adjustAmp;
const outMin = 2 * (AGV.fork.tineZ - amp / 2) + kspec.tineW;
const outMax = 2 * (AGV.fork.tineZ + amp / 2) + kspec.tineW;
ok(kspec.outsideMinMm === 570 && kspec.outsideMaxMm === 680, '官方两档登记 570/680mm');
ok(outMin * 1000 <= 571 && outMax * 1000 >= 679, `模型可调外距 ${(outMin * 1000).toFixed(0)}~${(outMax * 1000).toFixed(0)}mm 覆盖两档`);

console.log('③ A1-1a 上片台真空压力(-70~-90kPa)/压缩空气(0.3~0.4MPa)');
const vs = UPTABLE.flip.vac.spec;
ok(vs.pressMinKpa === -90 && vs.pressMaxKpa === -70, '真空压力区间登记 -90~-70kPa');
ok(vs.workKpa <= vs.pressMaxKpa && vs.workKpa >= vs.pressMinKpa, `演示工作点 ${vs.workKpa}kPa 落在区间内`);
ok(vs.airMinMpa === 0.3 && vs.airMaxMpa === 0.4, '压缩空气区间登记 0.3~0.4MPa');
ok(/瑞龙|中玻网|阿仪网/.test(vs.source), '出处可追溯(厂商/行业资料)');

console.log('④ A1-1d AGV 速度/加速度/定位精度(Global AGV L12)');
const as = AGV.spec;
ok(as.vMaxMs === 1.2, `最大速度登记 ${as.vMaxMs} m/s`);
ok(as.accelMs2 === 0.35, `加速度登记 ${as.accelMs2} m/s²`);
ok(as.navMm === 10 && as.stopMm === 10 && as.stopAngleDeg === 1, '导航 ±10mm / 停位 ±10mm / 停位角 ±1° 登记齐全');
ok(as.turnRadiusMm === 1350, `最小转弯半径登记 ${as.turnRadiusMm} mm`);
ok(as.loadMinKg === 1000 && as.loadMaxKg === 1200, '额定载重区间 1000~1200kg 登记');
ok(as.workLoadKg >= as.loadMinKg && as.workLoadKg <= as.loadMaxKg, `演示载重 ${as.workLoadKg}kg 落区间`);
ok(/Global AGV|Skybridge/.test(as.source), '出处可追溯(L12/R5-B2 官网)');

console.log('⑤ 参数已接线到监控显示(采集器供值 + 面板行声明)');
const main = fs.readFileSync('src/main.js', 'utf8');
ok(/vacKpa: UPTABLE\.flip\.vac\.spec\.workKpa/.test(main), '采集器供上片台 vacKpa');
ok(/accelMs2: AGV\.spec\.accelMs2/.test(main), '采集器供 AGV 加速度');
ok(/navMm: AGV\.spec\.navMm/.test(main), '采集器供 AGV 导航精度');
ok((main.match(/accelMs2: AGV\.spec\.accelMs2/g) || []).length >= 2, 'AGV-01/AGV-02 均已供值');
const mon = fs.readFileSync('src/data/device-monitor.js', 'utf8');
ok(mon.includes("key: 'vacKpa'"), '面板声明 真空压力 行');
ok((mon.match(/key: 'accelMs2'/g) || []).length >= 2, '面板 agv/agv2 均声明 加速度 行');
ok((mon.match(/key: 'navMm'/g) || []).length >= 2, '面板 agv/agv2 均声明 导航精度 行');
ok(/loadKg: AGV\.spec\.workLoadKg/.test(main) && /turnR: AGV\.spec\.turnRadiusMm/.test(main), '采集器供 AGV 额定载重/最小转弯半径');
ok((mon.match(/key: 'loadKg'/g) || []).length >= 2 && (mon.match(/key: 'turnR'/g) || []).length >= 2, '面板 agv/agv2 均声明 载重/转弯半径 行');

console.log('⑥ 参数对照表已同步(A1-1a/A1-1d 行不再为待补)');
const params = fs.readFileSync('docs/authenticity-params.md', 'utf8');
ok(/真空压力[\s\S]{0,120}(A1-1a|-80|符合)/.test(params), '参数表已更新真空压力行');
ok(/1\.2 m\/s|加速度/.test(params) && /A1-1d|符合/.test(params), '参数表已覆盖 AGV 速度/精度');
ok(/spec\.turnRadiusMm = 1350/.test(params) && /loadMin\/Max\/workLoadKg/.test(params), '参数表 §4 已回填 AGV 转弯半径/载重(登记值)');
ok(/挤胶压力[\s\S]{0,160}A1-1b/.test(params) && /分子筛直径[\s\S]{0,160}A1-1c/.test(params), '参数表 §2/§3 漂移行已回填(A1-1b/1c)');

console.log('⑦ A1-1b 丁基胶涂布机(温度 100~140℃ / 挤胶 9~15MPa / 气动 0.4~0.8MPa)');
const bs = (await import('../src/config/equipment-config.js')).BUTYLCOAT.spec;
ok(bs.tempMinC === 100 && bs.tempMaxC === 140, '打胶温度区间 100~140℃');
ok(bs.workTempC >= bs.tempMinC && bs.workTempC <= bs.tempMaxC, `演示胶温 ${bs.workTempC}℃ 落区间`);
ok(bs.pressMinMpa === 9 && bs.pressMaxMpa === 15, '挤胶压力区间 9~15MPa');
ok(bs.workMpa >= bs.pressMinMpa && bs.workMpa <= bs.pressMaxMpa, `演示挤胶压力 ${bs.workMpa}MPa 落区间`);
ok(bs.airMinMpa === 0.4 && bs.airMaxMpa === 0.8, '气动压力区间 0.4~0.8MPa');
ok(bs.headGapMinMm === 6 && bs.headGapMaxMm === 20, '胶头可调间距 6~20mm');
ok(bs.drumBoreMm === 195 && bs.drumLenMm === 450, '胶缸规格 内径195 × 长450mm 已登记');
ok(/盛信|维库|36911/.test(bs.source), '出处可追溯');

console.log('⑧ A1-1c 分子筛灌装机(工作压力 0.5~0.8MPa / 封孔胶 60℃ / 节拍 5~10s)');
const ms = (await import('../src/config/equipment-config.js')).MOLSIEVE.spec;
ok(ms.airMinMpa === 0.5 && ms.airMaxMpa === 0.8, '工作压力区间 0.5~0.8MPa');
ok(ms.airWorkMpa >= ms.airMinMpa && ms.airWorkMpa <= ms.airMaxMpa, `演示工作压力 ${ms.airWorkMpa}MPa 落区间`);
ok(ms.sealTempC === 60, '封孔丁基胶 60℃ 已登记');
ok(ms.sieveMinMm === 0.5 && ms.sieveMaxMm === 0.9, '分子筛直径 0.5~0.9mm');
ok(/康捷|利江|新玻汇/.test(ms.source), '出处可追溯');

console.log('⑨ 两台设备已纳入监控(此前不在监控表内)');
const mon2 = fs.readFileSync('src/data/device-monitor.js', 'utf8');
ok(/butylcoat: \{/.test(mon2) && /molsieve: \{/.test(mon2), '监控表新增 butylcoat / molsieve 条目');
ok(mon2.includes("key: 'gluePressMpa'") && mon2.includes("key: 'sealTempC'"), '面板声明挤胶压力 / 封孔胶温 行');
ok(/butylcoat: \{ active: true/.test(main) && /molsieve: \{ active: true/.test(main), '采集器为两台设备供值');
ok(/BUTYLCOAT\.spec\.workMpa/.test(main) && /MOLSIEVE\.spec\.airWorkMpa/.test(main), '采集器数值取自官方区间的演示工作点');
ok(/test-device-monitor[\s\S]{0,200}'butylcoat'/.test(fs.readFileSync('scripts/test-device-monitor.mjs', 'utf8')) || fs.readFileSync('scripts/test-device-monitor.mjs', 'utf8').includes("'butylcoat'"), '监控测试预期清单已同步');

console.log('⑩ A1-4 §6 已取证参数对齐(下片台翻转角 + 三台规格登记)');
const CFG = await import('../src/config/equipment-config.js');
const ds = CFG.DOWNTABLE.flipSpec;
const dDeg = (CFG.DOWNTABLE.idle.flipMax * 180) / Math.PI;
ok(ds.angMinDeg === 95 && ds.angMaxDeg === 100, '下片台官方翻转角区间登记 95~100°');
ok(dDeg >= ds.angMinDeg && dDeg <= ds.angMaxDeg, `下片台 flipMax=${CFG.DOWNTABLE.idle.flipMax} rad=${dDeg.toFixed(2)}° ∈ [95,100]`);
ok(dDeg > 90, `下片台翻转角 ${dDeg.toFixed(2)}° > 90°(可翻至竖直位,A1-4 修正前仅 51.57°)`);

const ws = CFG.WASHING.brush.spec;
ok(ws && ws.thickMinMm === 3 && ws.thickMaxMm === 25, '清洗机厚度区间 3~25mm 已登记');
ok(ws.rpmMin === 600 && ws.rpmMax === 4000, '清洗机刷辊转速区间 600~4000 r/min 已登记');
const brushRpm = (CFG.WASHING.idle.brushSpin * 60) / (2 * Math.PI);
ok(brushRpm < ws.rpmMin, `清洗机演示转速 ${brushRpm.toFixed(1)} r/min < 官方下界 → 已标注"有意偏离"`);
ok(/有意降速|有意偏离/.test(ws.demoNote), '清洗机降速原因已如实登记(demoNote)');

const gs2 = CFG.DRILL.spindle.spec;
ok(gs2 && gs2.diaMinMm === 3 && gs2.diaMaxMm === 20, '钻孔机钻孔直径 3~20mm 已登记');
ok(gs2.rpmMin === 3000 && gs2.rpmMax === 12000, '钻孔机主轴转速 3000~12000 r/min 已登记');
ok(gs2.posMm === 0.05, '钻孔机定位精度 ±0.05mm 已登记');
ok(/上下对钻/.test(gs2.formNote), '钻孔机"上下对钻"形态判定为符合');
const spinRpm = (CFG.DRILL.spindle.spin * 60) / (2 * Math.PI);
ok(spinRpm < gs2.rpmMin, `钻孔机演示转速 ${spinRpm.toFixed(0)} r/min < 官方下界 → 已标注"有意偏离"`);

const bsp = CFG.BENDER.bend.spec;
ok(bsp && bsp.barMinMm === 5.5 && bsp.barMaxMm === 24, '折弯机铝条规格 5.5~24mm 已登记');
ok(bsp.angTolDeg === 5, '折弯机角度精度 ±5° 已登记');
ok(bsp.stockBarMinM === 4 && bsp.stockBarMaxM === 6, '折弯机铝条原料 4~6m 已登记(与头注释一致)');

console.log('⑪ A1 残余销账:丁基胶涂布速度(0~22 m/min 五源互证)+ 弧长匀速行为');
const bsw = CFG.BUTYLCOAT.spec;
ok(bsw.coatSpeedMinMPerMin === 0 && bsw.coatSpeedMaxMPerMin === 22,
  `官方涂胶速度 0~22 m/min 已登记(订正原参数表 10~22 无出处下界)`);
ok(['贝佳', '麦克玛', '天翔', '明达', '昌盛'].every((v) => bsw.coatSpeedSource.includes(v)),
  '五家独立厂商参数页出处齐备(贝佳/麦克玛/天翔/明达/昌盛)');
ok(/演示压缩/.test(bsw.coatSpeedDemoNote) && /不上面板|不作为真值/.test(bsw.coatSpeedDemoNote),
  '演示线速高于官方上限属「偏离(有意)」,且明令不得挂面板当真值');
// 参数表 §2 表行与代码 spec 同轮同改(防「代码已登记、表行仍标待补」的 M1 漂移)
const params2 = fs.readFileSync('docs/authenticity-params.md', 'utf8');
ok(/输送速度\s*\|[\s\S]{0,260}0~22 m\/min/.test(params2), '参数表 §2 输送速度行已回填 0~22 m/min');
const coatRow = params2.split(/\r?\n/).find((ln) => /^\|\s*输送速度\s*\|/.test(ln)) || '';
ok(coatRow.includes('**符合**') && coatRow.includes('偏离(有意') && !coatRow.includes('待补'),
  '参数表 §2 输送速度整行已由「待补」改判为「符合 + 偏离(有意)」(非静默跳过)');
ok(!/输送速度\s*\|\s*10~22/.test(params2), '参数表表头不再以无出处的 10~22 m/min 作真实值');
ok(/弧长/.test(params2), '参数表已记录弧长参数化匀速行为');
// 行为层:轨迹周长/线速度单一事实源 + 四段恒速(与 test-butyl-coater 同口径)
const btSrc = fs.readFileSync('src/factory/equipment/butyl-coater.js', 'utf8');
ok(/export function butylTrack/.test(btSrc) && /perimeter \/ dur/.test(btSrc),
  'butylTrack 导出且线速度由周长÷周期派生(单一事实源)');
ok(/s = ph \* tr\.perimeter/.test(btSrc) && !/const q = ph \* 4/.test(btSrc),
  'butylCycle 已按弧长分配相位,旧「四段等时长」实现已移除');

console.log('⑫ A1 残余销账:上片台吸片深度 + 玻璃厚度范围(五源互证 + 演示厚度档对照)');
const us = CFG.UPTABLE.spec;
ok(us.suctionReachMm === 150 && us.loadingDepthMm === 700,
  '官方吸盘前伸 150mm / 上片深度 700mm 已登记(五源一致)');
ok(['嘉信', '阿仪网', '中玻网', '中国制造网'].every((v) => us.source.includes(v)),
  '五家独立参数页出处齐备(嘉信/阿仪网/中玻网/中国制造网)');
ok(us.glassThickMinMm === 3 && us.glassThickMaxMm === 19 && us.glassThickMaxMmAlt === 20,
  '可上片厚度两档 3~19 / 3~20mm 已登记(订正原表单取 3~20 的下界外差异)');
ok(/连杆伸缩/.test(us.demoNote) && /未建模/.test(us.demoNote) && /不挂/.test(us.demoNote),
  '未建模的连杆伸缩机构如实声明「偏离(有意,演示级)」,规格只登记不上面板');
ok(/钢化线|不冒充/.test(us.formNote),
  '出处机型(原片自动上片机)与模型设备(钢化线翻板台)不同类已显式声明口径边界');
// 参数对照断言(非仅存在性):演示订单厚度档必须全档落在官方可加工区间
const { THICKNESS } = await import('../src/simulation/production-data.js');
const tMin = Math.min(...THICKNESS);
const tMax = Math.max(...THICKNESS);
ok(THICKNESS.length > 0 && THICKNESS.every((t) => Number.isInteger(t) && t >= us.glassThickMinMm && t <= us.glassThickMaxMm),
  `演示厚度档 [${THICKNESS.join(',')}]mm 全档 ∈ [${us.glassThickMinMm},${us.glassThickMaxMm}]mm(实测 ${tMin}~${tMax})`);
ok(tMax === us.glassThickMaxMm,
  `演示最厚 ${tMax}mm = 官方严档上界 ${us.glassThickMaxMm}mm(非越界巧合)`);
// M2 证伪对照:证明判据能抓出缺陷、不是恒真的自证断言
ok([2, 22, 25].every((t) => !(t >= us.glassThickMinMm && t <= us.glassThickMaxMm)),
  '证伪对照:2 / 22 / 25mm 越界档均被区间判据拒绝');
ok(!THICKNESS.every((t) => t >= 3 && t <= 18),
  '证伪对照:严档上界误收紧到 18mm 时判据立刻失败(断言非恒真)');
// 参数表 §1/§7 与代码 spec 同轮同改(防「代码已登记、表行仍标待补」的 M1 漂移)
const p3 = fs.readFileSync('docs/authenticity-params.md', 'utf8');
const rowReach = p3.split(/\r?\n/).find((ln) => /^\|\s*吸片深度\s*\|/.test(ln)) || '';
const rowThick = p3.split(/\r?\n/).find((ln) => /^\|\s*玻璃厚度范围\s*\|/.test(ln)) || '';
ok(rowReach.length > 0 && !rowReach.includes('待补') && /\*\*符合\*\*/.test(rowReach) && /偏离\(有意/.test(rowReach),
  '参数表 §1 吸片深度行已由「待补」改判为「符合 + 偏离(有意)」(非静默跳过)');
ok(rowThick.length > 0 && !rowThick.includes('待补') && rowThick.includes('**符合**'),
  '参数表 §1 玻璃厚度范围行已由「待补」改判为「符合」(非静默跳过)');
ok(!/演示工件固定 1\.6×1\.1m/.test(rowThick) && /THICKNESS/.test(rowThick),
  '口径错配已订正:不再用「尺寸 1.6×1.1m」冒充厚度取值,改标 THICKNESS 单一事实源');
// ⑫ 段守上片台轮次(02:30)自身历史事实,不借道本轮快照(M2 复核 P2 修复:避免守卫退化)
ok(/A1 残余 · 上片台吸片深度/.test(p3) && /清单 14/.test(p3),
  '§7 清单 14(上片台吸片深度/玻璃厚度)已销账且在册');

console.log('⑬ A1 残余销账:AS/RS 货架几何官方出处(多源取证 + 逐项同物理量对照 + 偏离如实登记)');
const AR = CFG.ASRS.rack;
const ARS = CFG.ASRS.spec;
const ecfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
const geomRow = p3.split(/\r?\n/).find((ln) => /^\|\s*货架几何\s*\|/.test(ln)) || '';
const sec5 = (p3.split(/^## 5\./m)[1] || '').split(/^---/m)[0];
const sec5Rows = sec5.split(/\r?\n/).filter((ln) => /^\|/.test(ln));
// ① 出处齐备(M1 五列之「真实值含出处」):国标 + 团标 + 厂商规格表 + 玻璃专用立体库
ok(/GB\/T 39681-2020/.test(ARS.source) && /GB\/T 28576-2012/.test(ARS.source) && /WB\/T 1045-2012/.test(ARS.source),
  '国家标准出处齐备(39681-2020 / 28576-2012 / 1045-2012)');
ok(/T\/TBZ/.test(ARS.source) && /荣勒/.test(ARS.source) && /徽旺/.test(ARS.source) && /北玻 glas\.T/.test(ARS.source),
  '团体标准 / 通用货架厂商规格表 / 玻璃行业专用立体库出处齐备(多源互证)');
// ② 逐项同物理量参数对照(非仅存在性):模型取值必须落官方区间
ok(AR.levelH >= ARS.levelHMinM && AR.levelH <= ARS.levelHMaxM,
  `层高 ${AR.levelH}m ∈ 官方 [${ARS.levelHMinM},${ARS.levelHMaxM}]m(含横梁)`);
ok(ARS.levelsStd.includes(AR.levels) && AR.levels >= ARS.levelsMin && AR.levels <= ARS.levelsMax,
  `层数 ${AR.levels} ∈ 常规档 [${ARS.levelsStd.join('/')}] 且落可定制 [${ARS.levelsMin},${ARS.levelsMax}]`);
ok(AR.h >= ARS.rackHMinM && AR.h <= ARS.rackHMaxM,
  `货架总高 ${AR.h}m ∈ 官方 [${ARS.rackHMinM},${ARS.rackHMaxM}]m(常规档 ${ARS.rackHStdMm.join('/')}mm)`);
// 货架深判「符合」的口径是「单元货架深 ≤1.5m」(思特博),**不是**「单元货位净深 0.9~1.3m」;
// 二者非同量,不以「depth > 净深上界」反证口径(M2 复核攻击2 附:避免用结论证明前提),改由 formNote 显式声明守
ok(AR.depth <= ARS.rackDepthMaxM && /单元货架深/.test(ARS.formNote) && /非同量|不冒充/.test(ARS.formNote),
  `货架深 ${AR.depth}m ≤ 官方单元货架深上限 ${ARS.rackDepthMaxM}m,且 formNote 已声明与货位净深非同量`);
const postMm = AR.post * 1000;
ok(postMm >= ARS.postMinMm && postMm <= ARS.postMaxMm,
  `立柱截面 ${postMm}mm ∈ 官方 [${ARS.postMinMm},${ARS.postMaxMm}]mm(80×60~120×95 冷轧型钢)`);
// P1 修复守卫:立柱壁厚必须与荣勒常规档 / §5 表行同源,禁止登记无出处的放宽区间
ok(ARS.postWallMinMm === 2.5 && ARS.postWallMaxMm === 3.0 && /壁厚[^|]{0,12}2\.5~3\.0mm/.test(geomRow),
  '立柱壁厚 2.5~3.0mm 与荣勒常规档 / §5 表行同源(M2 复核 P1:消除 2.0~4.0 无出处放宽值)');
// 货箱判据改用官方「单元货位宽 0.8~1.5m × 净深 0.9~1.3m」上界,不再自造 ×1.2 容差;
// 如实声明宽 0.85m < 净深下界 0.9m → 判「符合(演示级近似)」而非「落官方区间」
const binFits = (len, wid) => len > 0 && wid > 0 && len <= ARS.cellWidthMaxM && wid <= ARS.cellDepthMaxM;
ok(binFits(AR.bin.len, AR.bin.wid) && AR.bin.wid < ARS.cellDepthMinM,
  `玻璃货箱 ${AR.bin.len}×${AR.bin.wid}m 放得进官方单元货位上界(${ARS.cellWidthMaxM}×${ARS.cellDepthMaxM}m);宽 ${AR.bin.wid}m < 净深下界 ${ARS.cellDepthMinM}m 已如实标为演示级近似`);
ok(!binFits(1.8, 0.85) && !binFits(1.25, 1.4) && !binFits(0, 0.85),
  '证伪对照:超宽 1.8m / 超深 1.4m / 零尺寸货箱均被「能否放入」判据拒绝(有下界、非恒真)');
// 玻璃库位登记值不再与自身硬编码比(M2 复核 P3 自证式),改为核对源码取证注释 + 参数表真实值列三源一致
ok(ARS.glassBayMm.join('×') === '2500×2000×1200' && ARS.glassBayLoadT === 3 &&
   /2500×2000×1200mm/.test(ecfg) && /2500×2000×1200mm/.test(geomRow),
  '玻璃专用库位 2500×2000×1200mm / 3t·架 三源一致(spec 登记 + 源码取证注释 + 参数表 §5 真实值列),非单点自证');
// ③ M5 可证伪判据:官方货格跨度 ≤4m;模型 5m 超界 → 必须判「偏离」而非「符合」
const bayConforms = (w) => w <= ARS.baySpanMaxM;
ok(ARS.baySpanMaxM === 4.0 && !bayConforms(AR.colW) && bayConforms(3.0),
  `M5 判据:colW=${AR.colW}m > 官方货格跨度 ${ARS.baySpanMaxM}m 判偏离;3.0m 判符合(判据可证伪、非恒真)`);
ok(/偏离\(有意/.test(ARS.demoNote) && /演示缩比/.test(ARS.demoNote) && /不冒充符合/.test(ARS.demoNote),
  'colW 5m 已如实判「偏离(有意:演示缩比)」并声明不冒充符合(A1-4 四态)');
ok(/立柱间距/.test(ARS.formNote) && /单元货位宽/.test(ARS.formNote) && /不同物理量|不得互相冒充/.test(ARS.formNote),
  '口径边界:colW(立柱间距/货格跨度)与官方「单元货位宽」不同物理量,已显式声明防口径错配');
ok(/不挂设备监控面板当真值/.test(ARS.demoNote),
  '依 A4 第 7 轮纪律:规格区间只登记、不挂设备监控面板当真值');
// ④ M2 证伪对照:越界样本必须被同一组区间判据拒绝,证明断言不是恒真的自证式
ok([0.9, 1.8, 2.0].every((v) => !(v >= ARS.levelHMinM && v <= ARS.levelHMaxM)),
  '证伪对照:层高 0.9 / 1.8 / 2.0m 越界档均被区间判据拒绝');
ok([1, 9, 10].every((v) => !(v >= ARS.levelsMin && v <= ARS.levelsMax)) && [1, 9, 10].every((v) => !ARS.levelsStd.includes(v)),
  '证伪对照:层数 1 / 9 / 10 越界档均被层数判据拒绝');
ok([1.5, 15].every((v) => !(v >= ARS.rackHMinM && v <= ARS.rackHMaxM)) && 2.0 > ARS.rackDepthMaxM,
  '证伪对照:总高 1.5 / 15m、货架深 2.0m 越界档均被判据拒绝');
ok([60, 150].every((v) => !(v >= ARS.postMinMm && v <= ARS.postMaxMm)),
  '证伪对照:立柱截面 60 / 150mm 越界档均被判据拒绝');
// ⑤ 源码自证式错误注释已订正(逐行精确检查,不靠全文否定以免被订正说明中的引文误伤)
const colWLine = ecfg.split(/\r?\n/).find((ln) => /cols:\s*4,\s*colW:\s*5/.test(ln)) || '';
ok(colWLine.length > 0 && !/真实/.test(colWLine) && /演示缩比/.test(colWLine),
  '源码 colW 行已去除「真实 5m 单库位宽」自证式措辞,改标演示缩比');
ok(/口径订正/.test(ecfg) && /ASRS\.spec/.test(ecfg),
  '源码已补口径订正说明并指向 ASRS.spec(与 UPTABLE/AGV/BUTYLCOAT 顶层 spec 同范式)');
// ⑥ 参数表 §5/§7 与代码 spec 同轮同改(防「代码已登记、表行仍标待补」的 M1 漂移)
ok(geomRow.length > 0 && !geomRow.includes('待补') && /GB\/T 39681-2020/.test(geomRow),
  '参数表 §5 货架几何行已填官方出处、不再标「待补」(非静默跳过)');
ok(/符合/.test(geomRow) && /偏离\(有意/.test(geomRow),
  '参数表 §5 整行按 A1-4 四态改判「符合 + 偏离(有意)」,不冒充全符合');
// 表格行级判据:§5 内所有 `|` 开头行不得再以「待查行业资料」占位(订正说明中的历史引文允许保留)
ok(sec5Rows.length > 0 && sec5Rows.every((ln) => !/待查行业资料/.test(ln)),
  '参数表 §5 表格行不再以「待查行业资料」占位作真实值');
ok(/A1 残余 · AS\/RS 货架几何/.test(p3) && /当前待补\s*[\* ]*0\s*行/.test(p3),
  '§7 清单已增第 15 项销账且覆盖率快照待补 1 行 → 0 行');
ok(/不是同一物理量|不同物理量/.test(sec5) && /单元货位宽/.test(sec5) && /立柱间距/.test(sec5) && /货格跨度/.test(sec5),
  '参数表 §5 明确区分「单元货位宽」与「立柱间距 / 货格跨度」两个物理量,不再混作同一对照');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
