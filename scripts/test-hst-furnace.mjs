// T-099 钢化玻璃均质炉冒烟测试(node 直跑零 THREE):
// ① 配置契约:HSTFURNACE 段完整性(落位/炉体/炉门/装载车/风机/节拍);
// ② 节拍纯函数 hstCycle:开门-拉车-装车-推入-关门-热浸保温循环时序,
//    各段相位范围与门/车/热浸联动关系;
// ③ 非法/退化配置防御:残缺 idle/非法 t 零 NaN。
// 用法:node scripts/test-hst-furnace.mjs(纯逻辑零 THREE,无需构建)
import { HSTFURNACE } from '../src/config/equipment-config.js';
import { hstCycle } from '../src/factory/equipment/hst-furnace.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① 配置契约(HSTFURNACE 段完整性)');
ok(Number.isFinite(HSTFURNACE.pos.x) && Number.isFinite(HSTFURNACE.pos.z), `落位坐标有限(${HSTFURNACE.pos.x}, ${HSTFURNACE.pos.z})`);
ok(HSTFURNACE.body.len > 0 && HSTFURNACE.body.wid > 0 && HSTFURNACE.body.h > 0, `炉体尺寸正数(长 ${HSTFURNACE.body.len} 宽 ${HSTFURNACE.body.wid} 高 ${HSTFURNACE.body.h})`);
ok(HSTFURNACE.door.w > 0 && HSTFURNACE.door.h > 0 && HSTFURNACE.door.travel > 0, `炉门尺寸/行程正数(宽 ${HSTFURNACE.door.w} 高 ${HSTFURNACE.door.h} 行程 ${HSTFURNACE.door.travel})`);
ok(Number.isFinite(HSTFURNACE.cart.xLoad) && Number.isFinite(HSTFURNACE.cart.xIn), `装载车装车位/炉内位有限(${HSTFURNACE.cart.xLoad} / ${HSTFURNACE.cart.xIn})`);
ok(HSTFURNACE.cart.glassCount >= 1, `车上竖立玻璃数 ≥1(${HSTFURNACE.cart.glassCount})`);
ok(HSTFURNACE.fan.cols >= 1 && HSTFURNACE.fan.speed > 0, `顶部热风循环风机 ≥1 台且转速正数(${HSTFURNACE.fan.cols} 台, ${HSTFURNACE.fan.speed} rad/s)`);
ok(Number.isFinite(HSTFURNACE.cabinet.x) && Number.isFinite(HSTFURNACE.cabinet.z), `电控柜落位有限(${HSTFURNACE.cabinet.x}, ${HSTFURNACE.cabinet.z})`);
ok(Array.isArray(HSTFURNACE.cabinet.tower) && HSTFURNACE.cabinet.tower.length === 3, `三色信号灯齐备(绿/黄/红)`);
ok(Number.isFinite(HSTFURNACE.glow.intensity) && HSTFURNACE.glow.intensity > 0, `炉内辉光强度正数(${HSTFURNACE.glow.intensity})`);
ok(HSTFURNACE.idle.cycleDur > 0, `节拍周期正数(${HSTFURNACE.idle.cycleDur}s)`);
ok(HSTFURNACE.idle.heatMax >= HSTFURNACE.idle.heatMin && HSTFURNACE.idle.heatMax <= 320, `均质温度区间 [${HSTFURNACE.idle.heatMin}, ${HSTFURNACE.idle.heatMax}]℃ ≤ 320℃ 上限(真实均质炉最高加热温度 320℃)`);
ok([HSTFURNACE.idle.openF, HSTFURNACE.idle.loadF, HSTFURNACE.idle.inF, HSTFURNACE.idle.closeF, HSTFURNACE.idle.heatF].every((v) => v > 0 && v < 1), `节拍段占比均在 (0,1)`);
ok(HSTFURNACE.idle.openF < HSTFURNACE.idle.loadF && HSTFURNACE.idle.loadF < HSTFURNACE.idle.inF && HSTFURNACE.idle.inF < HSTFURNACE.idle.closeF && HSTFURNACE.idle.closeF < HSTFURNACE.idle.heatF, `节拍段单调递增(开→装→入→关→热)`);
ok(HSTFURNACE.roof && HSTFURNACE.roof.deckRise > 0 && HSTFURNACE.roof.walkGap > 0 && HSTFURNACE.roof.deckH > 0, `顶部维修平台配置齐备(走道垫高 ${HSTFURNACE.roof.deckRise} 环宽 ${HSTFURNACE.roof.walkGap} 板厚 ${HSTFURNACE.roof.deckH})`);
ok(HSTFURNACE.roof.railH > 0 && HSTFURNACE.roof.postGap > 0 && HSTFURNACE.roof.postR > 0, `周边防护栏配置齐备(栏高 ${HSTFURNACE.roof.railH} 立柱间距 ${HSTFURNACE.roof.postGap} 半径 ${HSTFURNACE.roof.postR})`);
ok(HSTFURNACE.roof.ladder && HSTFURNACE.roof.ladder.zOff > 0 && HSTFURNACE.roof.ladder.railGap > 0 && HSTFURNACE.roof.ladder.rungGap > 0 && HSTFURNACE.roof.ladder.rungR > 0, `检修爬梯配置齐备(离缘 ${HSTFURNACE.roof.ladder.zOff} 边梁距 ${HSTFURNACE.roof.ladder.railGap} 踏棍距 ${HSTFURNACE.roof.ladder.rungGap})`);

console.log('② hstCycle 节拍时序(开门-拉车-装车-推入-关门-热浸)');
{
  const id = HSTFURNACE.idle;
  // 相位 0(周期起点):门开始开、车在炉内、未热浸
  const r0 = hstCycle(0, id);
  ok(r0.doorOpen >= 0 && r0.doorOpen < 0.5, `起点门开始开启(doorOpen=${r0.doorOpen})`);
  ok(r0.cartPos < 0.5, `起点车在炉内(cartPos=${r0.cartPos})`);
  ok(r0.heat === 0, `起点未热浸(heat=0)`);
  // 开门+拉车段终点(openF):门全开、车拉出到装车位
  const rOpen = hstCycle(id.cycleDur * id.openF, id);
  ok(rOpen.doorOpen > 0.9, `开门段末门接近全开(doorOpen=${rOpen.doorOpen})`);
  ok(rOpen.cartPos > 0.9, `开门段末车拉出到装车位(cartPos=${rOpen.cartPos})`);
  // 装车位静置段中点:门保持开、车保持装车位
  const rLoad = hstCycle(id.cycleDur * (id.openF + (id.loadF - id.openF) / 2), id);
  ok(rLoad.doorOpen > 0.9 && rLoad.cartPos > 0.9, `装车段门开车停(装载示意)`);
  ok(rLoad.heat === 0, `装车段未热浸`);
  // 推车入炉段末:车推回炉内,门仍开
  const rIn = hstCycle(id.cycleDur * id.inF, id);
  ok(rIn.cartPos < 0.1, `推入段末车回炉内(cartPos=${rIn.cartPos})`);
  // 关门段末:门接近关闭,热浸开始升温
  const rClose = hstCycle(id.cycleDur * id.closeF, id);
  ok(rClose.doorOpen < 0.1, `关门段末门接近关闭(doorOpen=${rClose.doorOpen})`);
  // 热浸保温段:温度爬升 280→300(heat 相位 0..1)
  const rHeat = hstCycle(id.cycleDur * (id.closeF + (id.heatF - id.closeF) / 2), id);
  ok(rHeat.heat > 0 && rHeat.heat < 1, `热浸段升温中(heat=${rHeat.heat})`);
  ok(rHeat.fanSpeed > 0.35, `热浸段风机高速(fanSpeed=${rHeat.fanSpeed})`);
  const rHeatEnd = hstCycle(id.cycleDur * id.heatF, id);
  ok(rHeatEnd.heat > 0.95, `热浸段末 heat 峰值(heat=${rHeatEnd.heat})`);
  ok(rHeatEnd.doorOpen < 0.1, `热浸保温期门保持关闭`);
  // 周期连续性:全相位 0..1 无 NaN、各量界内
  let nanCount = 0;
  for (let i = 0; i <= 100; i++) {
    const r = hstCycle((id.cycleDur * i) / 100, id);
    const vals = [r.doorOpen, r.cartPos, r.heat, r.fanSpeed, r.phase];
    if (vals.some((v) => !Number.isFinite(v))) nanCount += 1;
    if (r.doorOpen < -1e-6 || r.doorOpen > 1 + 1e-6) { nanCount += 1; }
    if (r.cartPos < -1e-6 || r.cartPos > 1 + 1e-6) { nanCount += 1; }
  }
  ok(nanCount === 0, `全周期 101 采样零 NaN/越界`);
  // 相位单调推进
  const rA = hstCycle(1, id);
  const rB = hstCycle(2, id);
  ok(rB.phase > rA.phase, `相位随时间推进(${rA.phase} → ${rB.phase})`);
  // 门与车联动:开门段门开量 ↑ 车拉出量 ↑(同向)
  const rM = hstCycle(id.cycleDur * id.openF * 0.5, id);
  ok(rM.doorOpen > 0 && rM.cartPos > 0, `开门+拉车联动(门 ${rM.doorOpen} / 车 ${rM.cartPos})`);
}

console.log('③ 非法/退化配置防御(零 NaN)');
{
  // t 非有限 → 0(相位起点)
  const rNaN = hstCycle(NaN, HSTFURNACE.idle);
  ok(rNaN.phase === 0 && Number.isFinite(rNaN.doorOpen), `t=NaN → 相位 0 零 NaN`);
  const rInf = hstCycle(Infinity, HSTFURNACE.idle);
  ok(Number.isFinite(rInf.doorOpen) && Number.isFinite(rInf.cartPos), `t=Infinity 零 NaN`);
  // 残缺 idle(仅 {cycleDur:0})→ 全部回退默认
  const rBad = hstCycle(5, { cycleDur: 0 });
  ok(Number.isFinite(rBad.doorOpen) && Number.isFinite(rBad.cartPos) && Number.isFinite(rBad.heat), `残缺 idle{cycleDur:0} 回退默认零 NaN`);
  // 空对象 → 全默认
  const rEmpty = hstCycle(5, {});
  ok(Number.isFinite(rEmpty.fanSpeed) && rEmpty.phase >= 0 && rEmpty.phase < 1, `空 idle 全默认零 NaN`);
  // 未传 idle(默认 HSTFURNACE.idle)
  const rDef = hstCycle(3);
  ok(Number.isFinite(rDef.doorOpen) && Number.isFinite(rDef.heat), `默认 idle 正常`);
  // 段占比非法(负/NaN)→ 回退默认
  const rSeg = hstCycle(5, { cycleDur: 8, openF: -1, loadF: NaN, inF: 0.5, closeF: 0.7, heatF: 0.95 });
  ok(Number.isFinite(rSeg.doorOpen) && Number.isFinite(rSeg.cartPos), `非法段占比回退默认零 NaN`);
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
