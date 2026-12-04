// 辊道输送仿真冒烟测试(T-037):node scripts/test-conveyor.mjs
// 覆盖:入链/出链/跨链、平滑前进、防穿模间距、链尾钳制、mesh 位置、速度倍率。
// 零 DOM 依赖(假 scene),确定性验证,供 M4 后续任务回归复用。
import * as THREE from 'three';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';
import { ConveyorSim } from '../src/simulation/conveyor.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
};

// ---------- 环境 ----------
const scene = { add() {}, remove() {} }; // 假场景(只收 mesh,不渲染)
const flow = new GlassFlow();
flow.reset(); // 初始批次 + 演示铺开(EDGING/WASHING/TEMPERING 各 2 片在链上)
const conv = new ConveyorSim({ scene, cfg: SIM.conveyor, flow });
conv.update(0.016); // 初始同步一帧(与主循环一致:第一帧即登记链上玻璃)
const HALF = SIM.conveyor.glass.len / 2; // 0.75
const GAP = SIM.conveyor.gap;

console.log('① 初始入链(状态机玻璃 → 链上登记)');
{
  const st = conv.stats();
  // A2 齐套后:初始批次含中空成组投料(2 片/件),链上片数 = 处于链上状态的**片数**
  // (不再硬编码 6;改为与状态机派生值对齐,断言更强且不依赖订单类型随机分布)
  const onChain = flow.byState('EDGING').length + flow.byState('WASHING').length + flow.byState('TEMPERING').length;
  ok(st.pieces === onChain, `链上玻璃 ${st.pieces} 片 = 状态机 EDGING+WASHING+TEMPERING 片数 ${onChain}(含中空配片)`);
  ok(st.chains.length === 2, `两条链(磨边清洗链/钢化线链),实际 ${st.chains.length}`);
  const chain0 = st.chains.find((c) => c.name === '磨边清洗链');
  const chain1 = st.chains.find((c) => c.name === '钢化线链');
  ok(chain0 && chain0.totalLen === 15.3, `磨边清洗链总长 15.3m,实际 ${chain0 && chain0.totalLen}`);
  ok(chain1 && chain1.totalLen === 37.55, `钢化线链总长 37.55m,实际 ${chain1 && chain1.totalLen}`);
}

console.log('② 链上 mesh 位置 = 链基准 + 位移 D(链轴坐标正确)');
{
  for (const [id, e] of conv.entries) {
    const mesh = conv.meshes.get(id);
    const chain = conv.chains[e.chainIdx];
    const expectX = chain.axis === 'x' ? chain.base.x + e.D : chain.base.x;
    const expectZ = chain.axis === 'z' ? chain.base.z + e.D : chain.base.z;
    ok(
      Math.abs(mesh.position.x - expectX) < 1e-6 && Math.abs(mesh.position.z - expectZ) < 1e-6,
      `${id} 在 ${chain.name} D=${e.D.toFixed(2)} → 位置(${mesh.position.x.toFixed(2)},${mesh.position.z.toFixed(2)})`
    );
    ok(Math.abs(mesh.position.y - (SIM.conveyor.topY + SIM.conveyor.glass.t / 2)) < 1e-6, `${id} 玻璃面高 = 承载面 0.92+厚/2`);
  }
}

console.log('③ 平滑前进(update 后 D 单调增加,速度 = 段 speed × speedMul)');
{
  // 取最前(链头)一片(不受前片钳制),验证 D 增加 ≈ speed×Δt
  const before = [...conv.entries.values()].map((e) => ({ id: e.id, D: e.D }));
  const anyEntry = conv.entries.values().next().value;
  const chain0 = conv.chains[0];
  const seg0 = conv._segAt(chain0, anyEntry.D);
  const d0 = anyEntry.D;
  conv.update(1.0);
  const after = conv.entries.get(anyEntry.id);
  ok(after.D > d0, `update(1s) 后 D ${d0.toFixed(2)} → ${after.D.toFixed(2)}(前进)`);
  ok(Math.abs(after.D - d0 - seg0.speed * 1.0) < 0.01 || after.D < d0 + seg0.speed, `位移增量 ≈ 段速度 ${seg0.speed} m/s(排队钳制时增量更小)`);
  const moved = [...conv.entries.values()].every((e, i) => e.D >= before[i].D - 1e-9);
  ok(moved, '全部链上玻璃 D 不后退(平滑单调)');
}

console.log('④ 防穿模:同链玻璃中心距 ≥ 半长+半长+gap');
{
  conv.update(2.0); // 多走几秒,让排队充分
  const chains = [0, 1];
  let allOk = true;
  for (const ci of chains) {
    const list = [...conv.entries.values()].filter((e) => e.chainIdx === ci).sort((a, b) => a.D - b.D);
    for (let i = 0; i < list.length - 1; i++) {
      const dist = list[i + 1].D - list[i].D;
      if (dist < 2 * HALF + GAP - 1e-6) allOk = false;
      ok(dist >= 2 * HALF + GAP - 1e-6, `链${ci} ${list[i].id}↔${list[i + 1].id} 中心距 ${dist.toFixed(3)} ≥ ${(2 * HALF + GAP).toFixed(2)}`);
    }
  }
  ok(allOk, '同链相邻玻璃全部满足最小间距(无穿模)');
}

console.log('⑤ 跨链迁移(WASHING → TEMPERING):过桥转运滑行,不再瞬移占位(T-119)');
{
  const washingIds = flow.byState('WASHING');
  const wid = washingIds[0].id;
  const before = conv.entries.get(wid);
  ok(before && before.chainIdx === 0, `${wid} 迁移前在磨边清洗链(链0)`);
  flow.advanceTo(wid, 'TEMPERING');
  conv.update(0.016);
  const after = conv.entries.get(wid);
  ok(after && after.chainIdx === 1, `${wid} 迁移后在钢化线链(链1)`);
  ok(after && after.transit && after.transit.tr.id === 'edge-temp', `${wid} 触发磨边→钢化过桥转运(edge-temp),实际 ${after && after.transit && after.transit.tr.id}`);
  ok(after && after.D <= HALF + 1e-6, `${wid} 转运期间 D 冻结在起点半长 ${HALF}(${after && after.D.toFixed(2)})`);
  // 转运推进:沿桥滑行,位置不在链起点(在桥上),完成后入链 D=half
  const p1 = conv.pieces().find((p) => p.id === wid);
  ok(p1 && p1.transit === 'edge-temp', `${wid} pieces() 暴露转运状态(${p1 && p1.transit})`);
  // U-17:桥②桥面中心由 z=4.0 上移到 z=4.5(避让下片台卸片机械手立柱 z≤3.5),转运首段同轴 z=4.5
  ok(p1 && Math.abs(p1.z - 4.5) < 1e-6 && p1.x > -26, `${wid} 转运中位于桥起点西段(过桥折线 z=4.5,非链起点)(${p1 && p1.x},${p1 && p1.z})`);
  // 推进 5s(edge-temp dur=5):转运完成,入链 D=half,mesh 归链定位
  for (let i = 0; i < 50; i++) conv.update(0.1);
  const after2 = conv.entries.get(wid);
  ok(after2 && !after2.transit, `${wid} 转运完成后 transit 清除`);
  ok(after2 && after2.D >= HALF - 0.01, `${wid} 入链后 D=起点半长附近(${after2 && after2.D.toFixed(2)})`);
}

console.log('⑥ 出链(状态离开链上集合):mesh 隐藏回收');
{
  const edgingIds = flow.byState('EDGING');
  const eid = edgingIds[0].id;
  ok(conv.meshes.get(eid).visible, `${eid} 入链时 mesh 可见`);
  flow.advanceTo(eid, 'EDGING'); // 已在此状态?用 place 推进到 FINISHED
  // 直接用 advanceTo 沿合法路径推进到 FINISHED(EDGING→WASHING→TEMPERING→分支→FINISHED)
  let target = eid;
  flow.advanceTo(target, 'WASHING');
  flow.advanceTo(target, 'TEMPERING');
  const branch = flow.getById(target).orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
  flow.advanceTo(target, branch);
  flow.advanceTo(target, 'FINISHED');
  conv.update(0.016);
  ok(!conv.entries.has(eid), `${eid} 状态 FINISHED → 已出链`);
  ok(!conv.meshes.get(eid).visible, `${eid} mesh 已隐藏(回收池复用)`);
}

console.log('⑦ 速度可调:setSpeedMul 放大后前进更快');
{
  // 新玻璃入链(WASHING 段)
  const newIds = flow.createOrder(2, { orderType: '中空' });
  flow.place(newIds[0], 'EDGING');
  conv.update(0.016);
  const e = conv.entries.get(newIds[0]);
  const d0 = e.D;
  conv.setSpeedMul(2);
  conv.update(1.0);
  const d1 = conv.entries.get(newIds[0]).D;
  ok(d1 - d0 > 0.5, `speedMul=2 时 1s 前进 ${(d1 - d0).toFixed(2)}m(> 0.5m,速度已放大)`);
  conv.setSpeedMul(1);
}

console.log('⑧ 链尾钳制:玻璃不越过链终点');
{
  // 手动把一片玻璃 D 推到链尾附近,update 后不越界
  const some = [...conv.entries.values()][0];
  const chain = conv.chains[some.chainIdx];
  some.D = chain.totalLen - HALF - 0.01;
  conv.update(2.0);
  const after = conv.entries.get(some.id);
  ok(after.D <= chain.totalLen - HALF + 1e-6, `${some.id} D=${after.D.toFixed(2)} ≤ 链尾 ${(chain.totalLen - HALF).toFixed(2)}(不越界)`);
}

console.log('⑨ pieceNearD 出炉口触发查询(T-088:按链 + D 区间计数)');
{
  // T-119 起:⑤ 的 GL-0004 经磨边→钢化过桥转运到达链1(D>0 已入链),
  // 故链1 D∈[0,1000] 计 3 片(初始 TEMPERING 2 + 转运到达 1)
  ok(conv.pieceNearD(1, 0, 1000) === 3, `钢化线链全段 = 3 片(初始 2 + 过桥转运到达 1),实际 ${conv.pieceNearD(1, 0, 1000)}`);
  ok(conv.pieceNearD(1, 0, 0) === 0, `空区间(D=0 单点)= 0`);
  ok(conv.pieceNearD(1, 0, 1000) === [...conv.entries.values()].filter((e) => e.chainIdx === 1 && e.D >= 0 && e.D <= 1000).length, `钢化线链计数与 entries 同口径一致(${conv.pieceNearD(1, 0, 1000)})`);
  ok(conv.pieceNearD(0, 0, 1000) === [...conv.entries.values()].filter((e) => e.chainIdx === 0 && e.D >= 0 && e.D <= 1000).length, `磨边清洗链计数与 entries 同口径一致(${conv.pieceNearD(0, 0, 1000)})`);
  ok(conv.pieceNearD(0, 0, 1000) + conv.pieceNearD(1, 0, 1000) === [...conv.entries.values()].filter((e) => e.D >= 0 && e.D <= 1000).length, `两链并集 = 全链 D≥0 玻璃(无遗漏无重复)`);
  ok(conv.pieceNearD(9, 0, 1000) === 0, `越界链索引 = 0(防御)`);
  // 手动把钢化线链首片置入出炉口触发带(炉尾 24.85 附近)→ 计 1
  const t = [...conv.entries.values()].find((e) => e.chainIdx === 1);
  t.D = 24.9;
  ok(conv.pieceNearD(1, 24.2, 26.4) === 1, `炉尾触发带(24.2..26.4)= 1 片,实际 ${conv.pieceNearD(1, 24.2, 26.4)}`);
  ok(conv.pieceNearD(1, 25.96, 26.4) === 0, `玻璃已过接驳段(25.96..26.4 不含 24.9)= 0`);
  t.D = 26.0;
  ok(conv.pieceNearD(1, 24.2, 26.4) === 1, `玻璃进入风栅段(26.0 仍在触发带)= 1`);
  t.D = 30.0;
  ok(conv.pieceNearD(1, 24.2, 26.4) === 0, `玻璃深入风栅(30.0 出触发带)= 0(门关)`);
  // 重置后全链清空
  conv.reset();
  ok(conv.pieceNearD(1, 0, 1000) === 0 && conv.pieceNearD(0, 0, 1000) === 0, `reset 后两链均为 0`);
}

console.log('⑩ U-12 批① 转弯朝向:transit 滑行玻璃长边随折线转向,链上回正');
{
  // 造一片 WASHING 玻璃推入 TEMPERING,触发 edge-temp 过桥转运(含 90° 弯)
  const ids = flow.createOrder(1, { orderType: '中空' });
  const tid = ids[0];
  flow.place(tid, 'WASHING');
  conv.update(0.016);
  flow.advanceTo(tid, 'TEMPERING');
  conv.update(0.016);
  const p0 = conv.pieces().find((p) => p.id === tid);
  ok(p0 && p0.transit === 'edge-temp', `${tid} 触发 edge-temp 转运`);
  ok(p0 && Number.isFinite(p0.rot), `${tid} pieces() 暴露朝向角 rot(${p0 && p0.rot})`);
  // 桥②首段东行(-24,4.5)→(-18.9,4.5):Δx>0,Δz=0 → ang = atan2(0, +) = 0(长边沿 +X,横向滑行)
  ok(p0 && Math.abs(p0.rot) < 1e-3, `首段西行朝向 ≈ 0(长边沿行进方向),实际 ${p0 && p0.rot}`);
  // 推进越过南行折点(-16.4,4.5)→(-16.4,-10.9):Δx=0,Δz<0 → ang = atan2(+, 0) = +π/2(纵行)
  // 桥②路径(U-17):东让 2.5m + 南行 15.4m + 东行 16.4m + 北上 1.26m,dur 5s → 全程 5s,
  // 东让段占 2.5/35.56 ≈ 0.07(0~0.35s);用 0.1s 步长在第 4~50 步之间取样(南行段内)
  let sampled = null;
  for (let i = 0; i < 50 && !sampled; i++) {
    conv.update(0.1);
    const p = conv.pieces().find((q) => q.id === tid);
    if (p && p.transit && Math.abs(Math.abs(p.rot) - Math.PI / 2) < 0.05) sampled = p;
  }
  ok(sampled, `南行段出现朝向 ≈ ±π/2(转向生效,玻璃纵行过弯),实际 ${sampled ? sampled.rot : '未捕获'}`);
  // 完成转运 → 入链回正(取样循环最长已推进 5s,再给 5s 余量覆盖剩余滑行)
  for (let i = 0; i < 60 && conv.entries.get(tid) && conv.entries.get(tid).transit; i++) conv.update(0.1);
  const pEnd = conv.pieces().find((p) => p.id === tid);
  ok(pEnd && !pEnd.transit, `${tid} 转运完成`);
  // 2026-11-10 朝向修正:edge-temp 终点入**钢化线链(axis=z)**,链上朝向 = -π/2
  // (长边沿 +Z 行进方向,与转运航向同源),不再是错误的 0(长边横架辊道)。
  ok(pEnd && Math.abs(pEnd.rot + Math.PI / 2) < 1e-3, `${tid} 入 Z 轴钢化链后朝向 = -π/2(长边沿行进方向),实际 ${pEnd && pEnd.rot}`);
  // X 轴链(磨边清洗)仍是 0:长边沿 X 行进,无需旋转
  const idsX = flow.createOrder(1, { orderType: '中空' });
  const xid = idsX[0];
  flow.place(xid, 'EDGING');
  conv.update(0.016);
  const pX = conv.pieces().find((p) => p.id === xid);
  ok(pX && pX.axis === 'x' && Math.abs(pX.rot) < 1e-6, `X 轴磨边清洗链朝向 = 0(长边沿 +X),实际 ${pX && pX.rot}`);
  conv.reset();
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
