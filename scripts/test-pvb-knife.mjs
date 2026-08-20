// T-141 PVB 切膜刀 1:1 形态精修 —— 冒烟测试(纯配置 + 纯函数,零 THREE 依赖)
// 验证:① spreader.knife 配置契约(切刀片尺寸/气缸/压脚/切刀行程/五段节拍/加热灯色)
//      ② 落位合理性(切刀组工作高 > 台面顶,压脚偏移 < 切刀行程,不越压脚/切刀几何冲突)
//      ③ cutFilmCycle 纯函数:五段节拍 0..1 phase/pressY/cutY/heat/stage
//      ④ 退化配置防御(全 0 段 / 负值 / 缺失 cutCycle / 非法 t)零 NaN
//      ⑤ 站序连续性(铺膜机 4 项标准组成内,合片室站序连续)
import { CLEANROOM } from '../src/config/equipment-config.js';
import { cutFilmCycle } from '../src/factory/equipment/lamination-room.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const kn = CLEANROOM.spreader.knife;
const seg = kn.cutCycle;
const { table } = CLEANROOM;

console.log('① spreader.knife 1:1 形态精修 配置契约');
ok(typeof kn.travel === 'number' && kn.travel > 0, `切膜刀横向行程 ${kn.travel}m`);
ok(typeof kn.y === 'number' && kn.y > table.topY, `切刀组工作高 ${kn.y}m > 台面 ${table.topY}m(台上切割空间)`);
ok(typeof kn.cycleDur === 'number' && kn.cycleDur > 0, `横向切割周期 ${kn.cycleDur}s`);
ok(kn.bladeW > 0 && kn.bladeT > 0 && kn.bladeT < 0.02 && kn.bladeH > 0, `立式加热切刀 ${kn.bladeW}×${kn.bladeH}×${kn.bladeT}m(极薄真实刀片)`);
ok(kn.holderW > 0 && kn.holderH > 0 && kn.holderD > 0, `切刀座 ${kn.holderW}×${kn.holderH}×${kn.holderD}m(装夹刀片)`);
ok(kn.cylR > 0 && kn.cylH > 0 && kn.rodR > 0, `切膜气缸 R${kn.cylR}m H${kn.cylH}m + 活塞杆 R${kn.rodR}m`);
ok(kn.pressW > 0 && kn.pressH > 0 && kn.pressH < 0.05 && kn.pressD > 0, `压脚 ${kn.pressW}×${kn.pressH}×${kn.pressD}m(极薄压片)`);
ok(kn.pressOffset > 0 && kn.pressOffset < kn.travel, `压脚 X 偏移 ${kn.pressOffset}m < 行程 ${kn.travel}m(先压后切)`);
ok(typeof kn.cutTravel === 'number' && kn.cutTravel > 0 && kn.cutTravel < kn.y - table.topY, `切刀 Y 行程 ${kn.cutTravel}m < 切刀组工作高 - 台面顶`);
ok(typeof kn.pressTravel === 'number' && kn.pressTravel > 0 && kn.pressTravel < kn.cutTravel, `压脚 Y 行程 ${kn.pressTravel}m < 切刀行程 ${kn.cutTravel}m(压脚浅压)`);
ok(seg && typeof seg === 'object' && seg.press > 0 && seg.holdPress >= 0 && seg.cut > 0 && seg.holdCut >= 0 && seg.release > 0, `五段节拍比例齐备(press/holdPress/cut/holdCut/release)`);
ok((seg.press + seg.holdPress + seg.cut + seg.holdCut + seg.release) > 0.99 && (seg.press + seg.holdPress + seg.cut + seg.holdCut + seg.release) < 1.01, `五段比例和 ${(seg.press + seg.holdPress + seg.cut + seg.holdCut + seg.release).toFixed(2)} ≈ 1.0`);
ok(seg.cut > seg.press && seg.cut > seg.release, `切刀段 ${seg.cut} > 压脚段 ${seg.press} 与抬起段 ${seg.release}(切割为主动作)`);
ok(typeof kn.heatLamp === 'number' && kn.heatLamp > 0, `加热指示灯色 0x${kn.heatLamp.toString(16)}(琥珀色)`);

console.log('② 几何关系合理性(切刀组不穿台面/不与压脚冲突/不越压脚/切刀行程界内)');
// 切刀组中心 kn.y(1.5);切刀座 holderH/2 (0.06);立式刀片 bladeH (0.36)
// 切刀底(待命) = kn.y - holderH/2 - bladeH = 1.5 - 0.06 - 0.36 = 1.08
// 切刀底(下切) = 1.08 - cutTravel = 1.08 - 0.12 = 0.96(贴膜不穿台)
// 压脚中心初始 = kn.y - holderH/2 - bladeH - 0.05 = 1.08 - 0.05 = 1.03
// 压脚底(待命) = 1.03 - pressH/2 = 1.0175
// 压脚底(下压) = 1.0175 - pressTravel = 1.0175 - 0.05 = 0.9675(贴膜不穿台)
const bladeTipHighY = kn.y - kn.holderH / 2 - kn.bladeH; // 待命刀尖 Y
const bladeTipLowY = bladeTipHighY - kn.cutTravel; // 下切后刀尖 Y
const pressFootHighBottomY = kn.y - kn.holderH / 2 - kn.bladeH - 0.05 - kn.pressH / 2; // 待命压脚底 Y
const pressFootLowBottomY = pressFootHighBottomY - kn.pressTravel; // 下压后压脚底 Y
ok(bladeTipHighY > table.topY, `待命刀尖 Y ${bladeTipHighY.toFixed(3)} > 台面顶 ${table.topY}m(待命位不穿台)`);
ok(bladeTipLowY >= table.topY, `下切后刀尖 Y ${bladeTipLowY.toFixed(3)} ≥ 台面顶 ${table.topY}m(贴膜不穿模,cutTravel ${kn.cutTravel}m 设计合理)`);
ok(pressFootLowBottomY >= table.topY - 0.005, `下压后压脚底 Y ${pressFootLowBottomY.toFixed(3)} ≥ 台面顶 - 0.005m(浅压防穿台)`);
ok(pressFootHighBottomY < bladeTipHighY, `待命压脚 Y ${pressFootHighBottomY.toFixed(3)} < 待命刀尖 Y ${bladeTipHighY.toFixed(3)}(压脚始终在切刀下方)`);
ok(pressFootLowBottomY > bladeTipLowY, `下压后压脚 Y ${pressFootLowBottomY.toFixed(3)} > 下切后刀尖 Y ${bladeTipLowY.toFixed(3)}(压脚先压紧,切刀再下切)`);
ok(kn.y - kn.cutTravel > table.topY + 0.02, `切刀组下切最低 Y ${(kn.y - kn.cutTravel).toFixed(3)} > 台面顶 + 0.02(留有缓冲)`);
ok(kn.y + kn.holderH / 2 + kn.cylH + 0.05 < CLEANROOM.spreader.beamY, `气缸顶 Y ${(kn.y + kn.holderH / 2 + kn.cylH + 0.05).toFixed(3)} < 顶梁下沿 Y ${CLEANROOM.spreader.beamY}m(气缸不穿顶梁)`);

console.log('③ cutFilmCycle 纯函数:五段节拍 0..1 phase/pressY/cutY/heat/stage');
// 沿 cycleDur 密采 60 样本(1s 间隔 = 6 期 × 10 样本)
const dur = kn.cycleDur;
const samples = [];
for (let i = 0; i < 60; i++) samples.push((i / 60) * dur);
const out = samples.map((t) => cutFilmCycle(t, { knife: kn }));
ok(out.every((s) => s.phase >= 0 && s.phase <= 1), `phase ∈ [0,1] 全样本(60 样本密采)`);
ok(out.every((s) => s.pressY >= 0 && s.pressY <= kn.pressTravel + 1e-6), `pressY ∈ [0,${kn.pressTravel}] 全样本(压脚 Y 界内)`);
ok(out.every((s) => s.cutY >= 0 && s.cutY <= kn.cutTravel + 1e-6), `cutY ∈ [0,${kn.cutTravel}] 全样本(切刀 Y 界内)`);
ok(out.every((s) => typeof s.heat === 'number' && (s.heat === 0 || s.heat === 1)), `heat ∈ {0,1} 全样本(灯切换明确)`);
ok(out.every((s) => ['press', 'holdPress', 'cut', 'holdCut', 'release', 'idle'].indexOf(s.stage) >= 0), `stage ∈ {五段+idle} 全样本(节拍阶段明确)`);
// 五段顺序单调:press(压脚降下)→holdPress(压脚保压)→cut(切刀降下)→holdCut(保压切割)→release(抬起)
const stageSeq = ['press', 'holdPress', 'cut', 'holdCut', 'release'];
let lastStageIdx = -1;
let monotonicOk = true;
for (const s of out) {
  const idx = stageSeq.indexOf(s.stage);
  if (idx >= 0) {
    if (idx < lastStageIdx) { monotonicOk = false; break; }
    lastStageIdx = Math.max(lastStageIdx, idx);
  }
}
ok(monotonicOk, `五段顺序单调(press→holdPress→cut→holdCut→release 推进不回退)`);
// 验证压脚先于切刀:在某 press 样本点 cutY 必须为 0
const pressPoint = out.find((s) => s.stage === 'press');
ok(pressPoint && pressPoint.cutY === 0, `press 段切刀 Y = ${pressPoint && pressPoint.cutY}(压脚先动,切刀未动)`);
// 验证保压期 pressY > 0(已下压),cutY = 0
const holdPressPoint = out.find((s) => s.stage === 'holdPress');
ok(holdPressPoint && holdPressPoint.pressY > 0 && holdPressPoint.cutY === 0, `holdPress 段压脚 ${holdPressPoint && holdPressPoint.pressY.toFixed(3)}>0 + 切刀 ${holdPressPoint && holdPressPoint.cutY} = 0`);
// 验证切刀段:pressY = pressTravel(已压紧),cutY > 0(切刀下降)
const cutPoint = out.find((s) => s.stage === 'cut');
ok(cutPoint && cutPoint.pressY === kn.pressTravel && cutPoint.cutY > 0 && cutPoint.heat === 1, `cut 段压脚贴紧 ${cutPoint && cutPoint.pressY}=pressTravel + 切刀 ${cutPoint && cutPoint.cutY.toFixed(3)}>0 + 加热灯亮`);
const holdCutPoint = out.find((s) => s.stage === 'holdCut');
ok(holdCutPoint && holdCutPoint.pressY === kn.pressTravel && holdCutPoint.cutY === kn.cutTravel && holdCutPoint.heat === 1, `holdCut 段双保压 pressY=${holdCutPoint && holdCutPoint.pressY} cutY=${holdCutPoint && holdCutPoint.cutY}=cutTravel + 灯亮`);
// 验证抬起:pressY < pressTravel(回中)且 cutY < cutTravel
const releasePoint = out.find((s) => s.stage === 'release');
ok(releasePoint && releasePoint.pressY < kn.pressTravel && releasePoint.cutY < kn.cutTravel, `release 段 pressY ${releasePoint && releasePoint.pressY.toFixed(3)}<${kn.pressTravel} + cutY ${releasePoint && releasePoint.cutY.toFixed(3)}<${kn.cutTravel}(同步抬起)`);

console.log('④ 退化配置防御(零 NaN / 零崩溃)');
const badInputs = [
  { knife: { cycleDur: 0, cutCycle: seg } }, // 0 周期回退默认 6
  { knife: { cutCycle: { press: 0, holdPress: 0, cut: 0, holdCut: 0, release: 0 } } }, // 全 0 段
  { knife: { cycleDur: 6, cutTravel: 0, pressTravel: 0 } }, // 0 行程
  { knife: { cycleDur: 6, cutTravel: -1, pressTravel: -1 } }, // 负行程
  null, // null 配置
  {}, // 空配置
  { knife: { cycleDur: 'abc', cutTravel: NaN } }, // 非法值
];
badInputs.forEach((cfg, idx) => {
  const r = cutFilmCycle(0, cfg);
  const finiteOk = Number.isFinite(r.phase) && Number.isFinite(r.pressY) && Number.isFinite(r.cutY);
  ok(finiteOk, `退化配置 #${idx + 1} 无 NaN(phase=${r.phase.toFixed(3)} pressY=${r.pressY.toFixed(3)} cutY=${r.cutY.toFixed(3)})`);
});
// 负时间归一
const negT = cutFilmCycle(-1, { knife: kn });
ok(negT.phase >= 0 && negT.phase <= 1, `负时间归一 phase=${negT.phase.toFixed(3)} ∈ [0,1]`);
// 大时间归一
const bigT = cutFilmCycle(9999, { knife: kn });
ok(bigT.phase >= 0 && bigT.phase <= 1, `大时间归一 phase=${bigT.phase.toFixed(3)} ∈ [0,1]`);

console.log('⑤ 站序连续性(切膜机为合片室内部设施,夹胶线第 4 项标准组成内)');
ok(CLEANROOM.pos.x === 18 && CLEANROOM.pos.z === 26, `合片室落位 x=18,z=26(夹胶线西段)`);
ok(CLEANROOM.spreader.x + CLEANROOM.spreader.rolls * CLEANROOM.spreader.rollGap / 2 < table.len / 2, `铺膜机整体落于合片台面范围内`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
