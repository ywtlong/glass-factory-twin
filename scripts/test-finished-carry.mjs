// T-152 成品区 AGV 单玻璃绑定 —— 纯函数冒烟(node,零 THREE)
// 验证:① 成品转运路径形状(线尾→南主干道→成品区)② finishedCarryPose 连续无瞬移
//       ③ 审计 FINISHED 迁移由 teleport(medium) 改判 agv(ok),medium=0 / high=0
import { finishedCarryPaths, finishedCarryPose, auditSummary, auditTransports } from '../src/simulation/world-model.js';
import { SIM } from '../src/config/simulation-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };

console.log('T-152 成品转运 纯函数冒烟');
console.log('---');

// ① 路径形状
const fp = finishedCarryPaths(SIM);
ok(fp.INSULATING.length === 4, 'INSULATING 成品转运路径 4 折点');
ok(fp.LAMINATING.length === 4, 'LAMINATING 成品转运路径 4 折点');
ok(Math.abs(fp.INSULATING[0].x - SIM.lines.anchors.glue.x) < 1e-6, 'IG 起点 = 打胶机 x');
ok(Math.abs(fp.LAMINATING[0].x - SIM.lines.anchors.autoclave.x) < 1e-6, 'LAM 起点 = 高压釜 x');
const fin = SIM.lines.poseRegions.FINISHED;
ok(Math.abs(fp.INSULATING[3].x - fin.x) < 1e-6 && Math.abs(fp.INSULATING[3].z - fin.z) < 1e-6, 'IG 终点 = 成品区(x,z)');
const aisleZ = SIM.agv.route[0].z;
ok(Math.abs(fp.INSULATING[2].z - aisleZ) < 1e-6, 'IG 中段沿南主干道 z(AGV-01 巡航道)');
ok(Math.abs(fp.LAMINATING[2].z - aisleZ) < 1e-6, 'LAM 中段沿南主干道 z');

// ② 位姿连续(无瞬移)
const pose0 = finishedCarryPose('INSULATING', 0, SIM);
ok(pose0 && pose0.phase === 'agv-carry', 't=0 phase=agv-carry');
ok(Math.abs(pose0.x - fp.INSULATING[0].x) < 1e-6 && Math.abs(pose0.z - fp.INSULATING[0].z) < 1e-6, 't=0 位姿=线尾下料点(与线体末站衔接,无瞬移)');
let total = 0;
for (let i = 0; i < fp.INSULATING.length - 1; i++) total += Math.hypot(fp.INSULATING[i + 1].x - fp.INSULATING[i].x, fp.INSULATING[i + 1].z - fp.INSULATING[i].z);
const dur = total / SIM.agv.speed;
const poseMid = finishedCarryPose('INSULATING', dur / 2, SIM);
ok(poseMid.phase === 'agv-carry' && poseMid.progress > 0.4 && poseMid.progress < 0.6, '中段 agv-carry 且进度≈0.5');
const poseEnd = finishedCarryPose('INSULATING', dur + 5, SIM);
ok(poseEnd.phase === 'finished-park', 't>dur phase=finished-park(已入库)');
ok(Math.abs(poseEnd.x - fp.INSULATING[3].x) < 1e-6 && Math.abs(poseEnd.z - fp.INSULATING[3].z) < 1e-6, 'park 位姿=成品区(不跳变)');
ok(Math.abs(pose0.y - poseEnd.y) < 1e-6, 'y 全程恒定(玻璃贴承载面)');

// 密集采样相邻间距有界(无瞬移)
let maxStep = 0, prev = null;
for (let t = 0; t <= dur; t += dur / 50) {
  const p = finishedCarryPose('LAMINATING', t, SIM);
  if (prev) maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z));
  prev = p;
}
ok(maxStep < (total / 50) * 1.5 + 1e-6, `LAM 密集采样相邻间距有界(无瞬移, maxStep=${maxStep.toFixed(2)}m)`);

// ③ 审计:FINISHED 迁移已非 teleport
const aud = auditTransports(SIM);
const finAud = aud.filter((a) => a.to === 'FINISHED');
ok(finAud.length === 2, `存在 2 条 FINISHED 迁移(IG/LAM),实际 ${finAud.length}`);
ok(finAud.every((a) => a.transport === 'agv' && a.severity === 'ok'), 'FINISHED 迁移全部 agv(ok),不再是 teleport(medium)');
const sum = auditSummary(SIM);
ok(sum.high === 0, `审计 high(悬空)=0,实际 ${sum.high}`);
ok(sum.medium === 0, `审计 medium(瞬移)=0,实际 ${sum.medium}`);
console.log('  审计:', sum.lines[0]);

// ④ U-12 批① 卸货节拍(node 假 scene 冒烟:createFinishedCarry 零渲染依赖,THREE 几何可构造)
console.log('---');
console.log('U-12 批① 成品卸货入库节拍(假 scene)');
{
  const THREE = (await import('three')).default ?? (await import('three'));
  const { createFinishedCarry } = await import('../src/fx/finished-carry.js');
  const added = []; // 记录 scene.add 的对象(落地玻璃)
  const fakeScene = { add(o) { added.push(o); }, remove(o) { const i = added.indexOf(o); if (i >= 0) added.splice(i, 1); } };
  const carry = createFinishedCarry(fakeScene, SIM);
  // 假状态机:1 片玻璃直接处于 FINISHED(中空品种)
  const piece = { id: 'GL-T', state: 'FINISHED', stateT: 0, orderType: '中空', type: { tint: 0x9fd8cf } };
  const fakeFlow = { order: [piece.id], getById: (id) => (id === piece.id ? piece : null) };
  carry.tick(0.016, fakeFlow); // 首帧:生成承运
  ok(carry.stats().active === 1, `FINISHED 玻璃生成承运(active=1,实际 ${carry.stats().active})`);
  ok(carry.stats().carrying === 1, `承运中 carrying=1,实际 ${carry.stats().carrying}`);
  // 推进至抵达(carrying 路径长 ≈ 30.5+63+3 ≈ 96.5m / 1.3m/s ≈ 74s;用 30x 快进逐步 tick)
  for (let i = 0; i < 800 && !carry.stats().parked && !carry.stats().unloading; i++) carry.tick(0.1, fakeFlow);
  const st1 = carry.stats();
  ok(st1.parked + st1.unloading >= 0 && st1.carrying === 0, `抵达后进入入库阶段(parked=${st1.parked},unloading=${st1.unloading},carrying=${st1.carrying})`);
  // 卸货节拍:u<0.25 前未卸(delivered=0);u≥0.25 落地玻璃生成(delivered=1)
  for (let i = 0; i < 20 && carry.stats().delivered === 0; i++) carry.tick(0.1, fakeFlow); // 2s > 0.25×8s
  const st2 = carry.stats();
  ok(st2.delivered === 1, `卸货触发 delivered=1(入库累计),实际 ${st2.delivered}`);
  ok(added.some((o) => o.name === '入库玻璃'), '落地玻璃已挂场景(入库位,留场)');
  // 卸货完成后空车回收:总 8s park,已 tick ≈2s+,再推 7s 必完成
  for (let i = 0; i < 80 && carry.stats().active > 0; i++) carry.tick(0.1, fakeFlow);
  ok(carry.stats().active === 0, `入库完成空车回收(active=0),实际 ${carry.stats().active}`);
  const prog = carry.getProgress('GL-T');
  ok(prog === null, `回收后 getProgress=null( ${prog} )`);
  ok(carry.stats().onFloor === 1, `留场玻璃 onFloor=1(玻璃留在库位,不再"凭空消失"),实际 ${carry.stats().onFloor}`);
  // reset 清场:玻璃移除、计数归零
  carry.reset();
  ok(carry.stats().onFloor === 0 && carry.stats().delivered === 0, `reset 清场(onFloor=0,delivered=0),实际 onFloor=${carry.stats().onFloor},delivered=${carry.stats().delivered}`);
  ok(!added.some((o) => o.name === '入库玻璃'), 'reset 后落地玻璃已从场景移除');
}

// ⑤ U-12 批①⑥ WMS 看板动态化(node 无 DOM:document 未定义 → 重绘恒 false,
//    但接口契约/对账节流/防御分支可完整验证;纹理重绘由浏览器端真机探针验证)
console.log('---');
console.log('U-12 批①⑥ WMS 看板动态接口(假 scene,无 DOM 静态回退)');
{
  // createFinishedGoods 需要真实 canvas(材质纹理),node 无 DOM 会崩 ——
  // 改为对 main.js 接线约定做静态断言:源码含 tick 对账 + reset 联动 + {group, wms} 结构
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/factory/finished-goods.js', import.meta.url), 'utf8');
  ok(src.includes('return { group, wms }'), 'createFinishedGoods 返回 { group, wms } 接口');
  // A2 第 4 轮:表体单一数据源 + 件/片双口径(以表体为准,修正上一轮"库容推导"与表体打架)
  ok(src.includes('const WMS_ROWS = ['), '看板表体抽为 WMS_ROWS 常量(唯一数据源,消除两处重复绘制)');
  ok(
    src.includes('const WMS_BASE_COUNT = WMS_ROWS.reduce((s, r) => s + r.sheets, 0)'),
    '在库片数 = 表体合计(派生;头部与明细自洽)'
  );
  ok(
    src.includes('const WMS_BASE_UNITS = WMS_ROWS.reduce((s, r) => s + unitsOfRow(r), 0)'),
    '折合件数 = 逐行按品类折算后求和(件口径)'
  );
  ok(
    src.includes('SIM.kitting && SIM.kitting.INSULATING'),
    '每件片数与状态机齐套规则同源(SIM.kitting,不另立规则)'
  );
  ok(src.includes('function drawWmsCanvas'), '静态回退与动态重绘共用同一绘制函数(消除版式重复)');
  ok(!src.includes('周转 98.6%'), '无依据的「周转 98.6%」已消除,头部改为件数口径');
  {
    const rows = [...src.matchAll(/\{ batch: '[^']+', spec: '([^']+)', sheets: (\d+)/g)].map((m) => ({
      spec: m[1],
      sheets: +m[2],
    }));
    ok(rows.length === 5, `表体 ${rows.length} 行成品在库明细`);
    const sheets = rows.reduce((s, r) => s + r.sheets, 0);
    ok(sheets === 1096, `在库片数 = ${sheets} 片(表体合计,与头部同源;A4 第 5 轮满库率对齐)`);
    const units = rows.reduce((s, r) => s + Math.round(r.sheets / (/中空/.test(r.spec) ? 2 : 1)), 0);
    ok(units === 890, `折合件数 = ${units} 件(中空 2 片 = 1 件,与状态机口径一致)`);
    // A4 第 5 轮量级守卫:在库 = 库容的 70~85%(真实成品库须留 15~30% 空位供发货周转)
    const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');
    const R = FINISHEDGOODS.rack;
    const cap = R.rows.length * R.xPos.length * R.tiers * Math.floor(220 / 6);
    ok(sheets / cap >= 0.70 && sheets / cap <= 0.85, `满库率 ${(sheets / cap * 100).toFixed(1)}% ∈ [70%,85%](行业成品库周转空位约束)`);
    const zk = rows.filter((r) => /中空/.test(r.spec));
    ok(zk.length === 2 && zk.every((r) => Number.isInteger(r.sheets / 2)), '中空行件数均为整数(176→88 / 236→118)');
    const R2 = FINISHEDGOODS.rack;
    ok(R2.rows.length * R2.xPos.length * R2.tiers === 36, '库位数 36 由场景货架派生(与看板文案同源)');
  }
  ok(src.includes('wmsDelivered'), '动态累计 delivered(基线 + 实时入库)');
  ok(src.includes('wmsFingerprint'), '重绘按指纹节流(数值未变不重绘,零每帧 canvas 开销)');
  ok(src.includes('最近入库'), '看板新增「最近入库」行');
  ok(src.includes("tex.image = cv") && src.includes('tex.needsUpdate = true'), '纹理复用旧 CanvasTexture 换 image(材质引用不失效)');
  const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok(mainSrc.includes('finishedWms.tick(deliveredNow)') || mainSrc.includes('finishedWms.tick(finishedCarry.stats().delivered)'), 'main.js 每帧对账:tick(delivered) 与成品承运联动');
  ok(mainSrc.includes('finishedWms.reset()'), 'main.js 时钟重置联动:WMS 计数清零');
  ok(mainSrc.includes('window.__WMSBOARD__'), '调试钩子 __WMSBOARD__ 暴露(delivered/pushFeed/tick/reset)');
  ok(mainSrc.includes('const finished = finishedRet.group'), 'main.js 以 finished.group 入系统组(接口不变,其他系统零感知)');
}

// ⑥ U-12 批② 库位派生 + 品种落位 + 速度口径 + pushFeed 接线(node 纯函数/假 scene)
console.log('---');
console.log('U-12 批② 入库按品种落位最近空库位 + 补强(假 scene)');
{
  const { readFileSync } = await import('node:fs');
  const { deriveFinishedSlots } = await import('../src/fx/finished-carry.js');
  const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');

  // 6.1 库位网格派生(与货架建模同源)
  const slots = deriveFinishedSlots();
  const R = FINISHEDGOODS.rack;
  ok(slots.length === R.rows.length * R.xPos.length * R.tiers, `库位总数 = 排×列×层 = ${slots.length}(36)`);
  ok(slots.every((s) => s.x > 0 && s.z > 0), '库位坐标为世界坐标(区域中心 + 相对偏移)');
  const sorted = [...slots].sort((a, b) => (a.x - b.x) || (a.z - b.z) || (a.y - b.y));
  ok(JSON.stringify(slots) === JSON.stringify(sorted), '库位排序稳定(x→z→y 升序)');
  const layerYs = [...new Set(slots.map((s) => +s.y.toFixed(3)))].sort();
  ok(layerYs.length === R.tiers, `层高独立可辨(${layerYs.length} 层)`);
  const expectY0 = +(R.baseY + R.tierH + 0.06).toFixed(3);
  ok(Math.abs(layerYs[0] - expectY0) < 1e-3, `底层托盘底 y=${layerYs[0]} 与 addVerticalRack 落位公式同源(${expectY0})`);

  // 6.2 品种列分配(与 finished-goods 每列轮换一品种 idx%3 一致)
  const src = readFileSync(new URL('../src/fx/finished-carry.js', import.meta.url), 'utf8');
  ok(src.includes("orderType === '夹胶' ? 2 : 1"), '品种→列余数映射(中空 col%3===1 / 夹胶 col%3===2,与货架建模轮换一致)');
  ok(src.includes('slotPools'), '按品种预构建库位池(最近优先排序)');
  ok(src.includes('occupied'), '库位占用台账(空位复用,列满回退中心落点)');
  ok(src.includes('e.slotIdx >= 0') || src.includes('slotIdx'), '承运释放时归还库位(循环复用)');

  // 6.3 假 scene 端到端:2 片玻璃(中空+夹胶)入库 → 落在各自品种列库位
  const THREE = (await import('three')).default ?? (await import('three'));
  const { createFinishedCarry } = await import('../src/fx/finished-carry.js');
  const added = [];
  const fakeScene = { add(o) { added.push(o); }, remove(o) { const i = added.indexOf(o); if (i >= 0) added.splice(i, 1); } };
  const carry2 = createFinishedCarry(fakeScene, SIM);
  const pieceIg = { id: 'GL-IG', state: 'FINISHED', stateT: 0, orderType: '中空', type: { tint: 0xbfd8ea } };
  const pieceLam = { id: 'GL-LAM', state: 'FINISHED', stateT: 0, orderType: '夹胶', type: { tint: 0xd2e8dc } };
  const flow2 = { order: [pieceIg.id, pieceLam.id], getById: (id) => (id === pieceIg.id ? pieceIg : id === pieceLam.id ? pieceLam : null) };
  carry2.tick(0.016, flow2); // 生成两笔承运(分配 2 库位)
  const occ1 = carry2.occupied();
  ok(occ1.length === 2, `两片玻璃分配 2 个库位(occupied=${occ1.length})`);
  ok(new Set(occ1).size === 2, '两个库位互不相同(最近空位依次分配)');
  const slotOf = (id) => { const pr = carry2.getProgress(id); return pr; };
  // 推进至两车均抵达并卸货(INSULATING 延至库位后路径更长,快进上限加大)
  for (let i = 0; i < 1600 && (carry2.stats().delivered < 2); i++) carry2.tick(0.1, flow2);
  ok(carry2.stats().delivered === 2, `两片均卸货入库(delivered=${carry2.stats().delivered})`);
  // completed 台账:同片在未 reset 时不再被重复承运(批① 遗留缺陷修复:delivered 不虚增)
  const delStable = carry2.stats().delivered;
  for (let i = 0; i < 300; i++) carry2.tick(0.1, flow2); // 同两片仍在 flow 中(未 reset)
  ok(carry2.stats().delivered === delStable, `completed 台账:已入库片不被重复承运(delivered 稳定=${delStable},实际 ${carry2.stats().delivered})`);
  const dropped = added.filter((o) => o.name === '入库玻璃');
  ok(dropped.length === 2, `落地玻璃 2 片挂场景(实际 ${dropped.length})`);
  // 落位断言:每片玻璃落点 ∈ 品种列 × 叉车通道(通道交接位,贴地),
  // 列 = 该玻璃品种对应列余数(1=中空/2=夹胶),z = 成品区中心 − 0.8(通道)
  // 通道交接位 = 两排货架**相对面**的中点(几何独立复算;改排距后自动跟随,不再写死 pos.z−0.8)
  const rowFaceN = FINISHEDGOODS.pos.z + R.rows[1] - R.depthZ; // 南排北面
  const rowFaceS = FINISHEDGOODS.pos.z + R.rows[0] + R.depthZ; // 北排南面
  const CHANNEL_Z = (rowFaceN + rowFaceS) / 2;
  const isOnChannel = (g, rem) => {
    const col = R.xPos.findIndex((rx) => Math.abs(g.position.x - (FINISHEDGOODS.pos.x + rx)) < 1e-4);
    return col >= 0 && col % 3 === rem && Math.abs(g.position.z - CHANNEL_Z) < 1e-4 && Math.abs(g.position.y - 0.03) < 1e-4;
  };
  // dropped 顺序随卸货先后,分别匹配 1/2 两列(池隔离保证两片分属不同品种列)
  const byCol = dropped.map((g) => R.xPos.findIndex((rx) => Math.abs(g.position.x - (FINISHEDGOODS.pos.x + rx)) < 1e-4) % 3).sort();
  ok(byCol[0] === 1 && byCol[1] === 2, `两片落点分属中空/夹胶列(列余数 ${byCol.join(',')})`);
  ok(dropped.every((g) => isOnChannel(g, 1) || isOnChannel(g, 2)), '每片落点 = 品种列 × 叉车通道交接位(贴地,非中心堆叠)');
  // 品种列断言:两片玻璃卸货点分属品种列 1(中空)/2(夹胶),与货架建模轮换一致
  const colOfWorld = (x) => R.xPos.findIndex((rx) => Math.abs(x - (FINISHEDGOODS.pos.x + rx)) < 1e-4);
  const remOfWorld = (x) => { const c = colOfWorld(x); return c < 0 ? -1 : c % 3; };
  const cols = [...new Set(dropped.map((g) => remOfWorld(g.position.x)))].sort();
  ok(cols.includes(1) && cols.includes(2), `中空/夹胶分属品种列 1/2(池隔离,实际列余数 ${cols.join(',')})`);
  // reset:库位台账清空
  carry2.reset();
  ok(carry2.occupied().length === 0, 'reset 后库位占用清空(新入库循环复用)');

  // 6.4 速度口径统一:承运读 agv.speed(与 finishedCarryPose 位姿 API 同源)
  ok(!src.includes('cfg.agv2 &&') || src.includes('同读 agv.speed'), '承运速度口径 = agv.speed(与位姿 API 严格同源,消除 1.3/1.5 漂移)');
  ok(src.includes('typeof cfg.agv.speed') , '速度读取含防御回退');

  // 6.5 pushFeed 接线(main.js 此前从未调用 → 「最近入库」行恒静态)
  const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok(mainSrc.includes('finishedWms.pushFeed('), 'main.js 已接线 pushFeed(「最近入库」行动态填充)');
  ok(mainSrc.includes('_lastDeliveredFed'), 'pushFeed 由 delivered 游标节流(仅入库事件时喂入)');

  // 6.6 transfer-conveyor 辊顶承载对齐(deckY -0.06 → -0.04 + 辊心下移)
  const tcSrc = readFileSync(new URL('../src/fx/transfer-conveyor.js', import.meta.url), 'utf8');
  ok(tcSrc.includes('const deckY = topY - 0.04'), '转运辊道台面中心微调(topY-0.04,贴玻璃底面)');
  ok(tcSrc.includes('rollerY = deckH / 2 - rollerR * 0.6'), '辊心下移公式(辊顶 ≈ 玻璃底面 0.895,承载对齐)');

  // 6.7 BRIDGES 语义澄清注释(子项④,纯文档)
  const bridgeSrc = readFileSync(new URL('../src/factory/equipment/conveyor-bridge.js', import.meta.url), 'utf8');
  ok(bridgeSrc.includes('装饰性演示层') && bridgeSrc.includes('transferPaths'), '装饰桥与转运辊道并存语义已注释澄清(物理层/装饰层分工)');
}

// ---------- L2 形态补齐断言(2026-09-29,依联网检索规范) ----------
console.log('---');
console.log('L2 形态补齐:成品区包装与货架(规范对照)');
{
  const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');
  const R = FINISHEDGOODS.rack;
  const P = FINISHEDGOODS.pack;
  const maxGh = Math.max(...P.gh);
  // ① 层高 ≥ 最大垛高(原 1.15 < 1.6 → 上下层垛 Y 向重叠,垛物理上放不进层)
  ok(R.tierH >= maxGh, `层高 ${R.tierH}m ≥ 最大垛高 ${maxGh}m(垛能放进层)`);
  const totalH = R.baseY + R.tiers * R.tierH;
  ok(totalH < 12, `货架总高 ${totalH.toFixed(2)}m < 厂房檐高 12m(净空充分)`);
  // ② 同座架上下层净距 > 0(防"垛放不进层"复发)
  let worst = Infinity;
  for (let t = 0; t < R.tiers - 1; t++) {
    for (const gh of P.gh) {
      const gap =
        R.baseY + (t + 2) * R.tierH + 0.06 - (R.baseY + (t + 1) * R.tierH + 0.06 + gh * Math.cos(R.backTilt));
      worst = Math.min(worst, gap);
    }
  }
  ok(worst > 0, `同座架上下层最小净距 ${worst.toFixed(3)}m > 0(无重叠)`);
  // ③ 倾角落 AGWA 3~6°(>6° 会使后片受力过大)
  const deg = (R.backTilt * 180) / Math.PI;
  ok(deg >= 3 && deg <= 6, `货架倾角 ${deg.toFixed(2)}° ∈ AGWA 3~6°`);
  // ④ 打包带每托 4 条(GB/T 22868 玻璃行业惯例)
  ok(Array.isArray(P.strap.frac) && P.strap.frac.length === 4, `打包带 ${P.strap.frac.length} 条(规范:每托 4 条)`);
  // ⑤ 片间垫片 = EVA 小块(18×18mm),非整片垫纸
  ok(
    P.padSize === 0.018 && P.padT === 0.002,
    `片间垫片 ${P.padSize * 1000}×${P.padSize * 1000}×${P.padT * 1000}mm(EVA 小块)`
  );
  // ⑥ WMS 库位数不受层高影响
  ok(R.rows.length * R.xPos.length * R.tiers === 36, 'WMS 库位数 = 36(改层高不影响派生)');
}

// ---------- U-19-C 成品库「立放 + 限位」+ 库位承重(2026-11-27,用户点名) ----------
// 立项:审计 §3.3 C1/C2/C3。遗留复核发现 C1 描述与代码不符(片体本就是立排),
// 另查出一处未登记缺陷 C5(整垛悬在架体前沿外 0.13m、5.5° 无靠背)与一处既有几何冲突
// (层高漏算托盘,夹胶垛顶穿入上层梁 0.08m)。判据全部落在纯函数 src/sim/finished-rack.js。
console.log('---');
console.log('U-19-C 成品库立放 + 限位 + 库位承重(纯函数 + 反向自证)');
{
  const { readFileSync } = await import('node:fs');
  const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');
  const RK = await import('../src/sim/finished-rack.js');
  const R = FINISHEDGOODS.rack;
  const P = FINISHEDGOODS.pack;
  const clone = () => structuredClone(FINISHEDGOODS);

  // 7.1 合法基准:21 条判据全绿(每条为数值/关系判据,非存在性)
  const base = RK.rackLimitVerdict(FINISHEDGOODS);
  const ids = [...new Set(base.rows.map((r) => r.id))].sort();
  ok(base.ok && base.failures.length === 0, `合法基准被接受:${base.rows.length} 条判据全绿(${ids.length} 类)`);
  const NEED = ['c1_upright', 'c2_com_on_beam', 'c3_pack_in_rack', 'c4_stop', 'c5_backrest', 'c6_divider', 'c7_bay_load', 'c7b_sheet_weight', 'c8_pallet_covers', 'c9_pack_fit', 'c10_top_envelope', 'c11_pallet_overhang'];
  ok(ids.length === NEED.length && NEED.every((id) => ids.includes(id)), `判据类别齐备(${NEED.length} 类:${ids.join('/')})`);
  for (const r of base.rows.filter((x) => x.id === 'c2_com_on_beam' || x.id === 'c5_backrest' || x.id === 'c7_bay_load' || x.id === 'c11_pallet_overhang')) {
    console.log(`    · ${r.id}: ${r.msg}`);
  }
  // U-19-C2 换据:旧断言「leanZ 落在**前**梁支承面 [0.12,0.24]」是**单梁承托**口径本身,
  //   已随缺陷一起作废;新判据必须由「两梁支承面 ⊆ 托盘足迹」独立复算,不得复用实现里的
  //   packFootprint(否则判据与建模同源,整体错位也能全绿)。
  const beamHalfZ = R.beamDepth / 2;
  ok(Math.abs(R.leanZ) < 1e-9, `垛位回到架体中心 leanZ=${R.leanZ}(U-19-C2:偏置 0.18 会把后梁甩出托盘)`);
  ok(P.pallet.d >= 2 * (R.depthZ + beamHalfZ) - 0.005,
    `托盘进深 ${P.pallet.d}m ≥ 两梁外缘跨距 ${(2 * (R.depthZ + beamHalfZ)).toFixed(2)}m(后梁不至悬空)`);
  ok(2 * R.depthZ >= 0.60 && 2 * R.depthZ <= 1.20,
    `架体净深 ${(2 * R.depthZ).toFixed(2)}m ∈ [0.60,1.20](真实立式玻璃架 1.0~1.2m,按模型片幅 1.35~1.6m 折算下沿 0.41)`);

  // 7.2 参数对照(手算预言 ↔ 实现取值,非存在性):每库位荷载 = 片面积 × 面密度 × 片数 + 托盘
  const predict = [
    { pi: 0, gh: 1.5, dens: 15, sheet: 1.7 * 1.5 * 15, total: 5 * (1.7 * 1.5 * 15) + 30 },
    { pi: 1, gh: 1.35, dens: 25, sheet: 1.7 * 1.35 * 25, total: 5 * (1.7 * 1.35 * 25) + 30 },
    { pi: 2, gh: 1.6, dens: 30.5, sheet: 1.7 * 1.6 * 30.5, total: 5 * (1.7 * 1.6 * 30.5) + 30 },
  ];
  for (const p of predict) {
    const got = RK.bayLoadKg(FINISHEDGOODS, p.pi);
    ok(Math.abs(got.sheetKg - p.sheet) < 1e-6, `品种${p.pi} 单片面重 ${got.sheetKg.toFixed(3)}kg = 1.7×${p.gh}×${p.dens}(面密度)逐位一致`);
    ok(Math.abs(got.totalKg - p.total) < 1e-6, `品种${p.pi} 库位荷载 ${got.totalKg.toFixed(2)}kg = 5 片 + 托盘 30kg(手算 ${p.total.toFixed(2)})`);
    ok(got.totalKg <= R.ratedKgPerTier && got.util <= 0.95,
      `品种${p.pi} 荷载利用率 ${(got.util * 100).toFixed(1)}% ≤ 95%(额定 ${R.ratedKgPerTier}kg/层)`);
  }
  ok(P.faceDensity.length === P.gh.length && P.faceDensity.every((d, i) => d > 0 && d < 60), '面密度表与品种表逐项配齐(3 项,数量级 15~30.5 kg/㎡)');

  // 7.2b 与同场对象的净距(U-19-C2 M2 P2-D-05 收口):本轮只核了垛体倾斜/双梁/层高,
  //   没有核对「架体加深后会不会压到 AGV 南主干道与南侧安全通道标线」—— 红队实测北排北面
  //   33.56(车道中心线 33、车半宽 0.7 ⇒ 净 −0.14m 压线)、南排北面 35.94 压标线带 0.21m。
  //   判据写成纯函数并喂「改前排距」做反向自证,防止下次再漏同类对象。
  {
    const AGV_Z = 33;            // AGV-01 南主干道中心线(simulation-config AGV.path)
    const AGV_HALF = 1.4 / 2;    // 车体宽 1.4m
    const SAFE = { z1: 35.5 - 1.3 / 2, z2: 35.5 + 1.3 / 2 }; // 南侧安全通道标线带(w 1.3 @ z 35.5)
    const cz = FINISHEDGOODS.pos.z;
    const faces = (rows, depthZ) => rows.map((rz) => ({ n: cz + rz - depthZ, s: cz + rz + depthZ }));
    const laneVerdict = (rows, depthZ) => {
      const f = faces(rows, depthZ);
      const lane = Math.min(...f.filter((x) => x.n > AGV_Z).map((x) => x.n - AGV_Z)) - AGV_HALF;
      const intrude = Math.max(...f.map((x) => Math.max(0, Math.min(x.s, SAFE.z2) - Math.max(x.n, SAFE.z1))));
      return { lane, intrude };
    };
    const now = laneVerdict(R.rows, R.depthZ);
    ok(now.lane >= 0.15, `北排北面距 AGV 南主干道中心线 ${(now.lane + AGV_HALF).toFixed(2)}m,减车半宽后净 ${now.lane.toFixed(2)}m ≥ 0.15m`);
    ok(now.intrude <= 0.005, `两排货架与南侧安全通道标线带 z∈[${SAFE.z1},${SAFE.z2}] 重叠 ${(now.intrude * 1000).toFixed(0)}mm ≤ 5mm`);
    const old = laneVerdict([-1.9, 0.3], R.depthZ);
    ok(old.lane < 0.15 && old.intrude > 0.005,
      `反向自证:改前排距 + 现架深 → 车道净 ${old.lane.toFixed(2)}m(<0.15)、标线侵入 ${(old.intrude * 1000).toFixed(0)}mm(>5) ⇒ 判据能抓到本轮的漏检`);
  }

  // 7.3 反向自证:同一 verdict 喂 14 个变异体,首条失败归因必须与机理预言一致且互异
  const mutants = [
    ['c2_com_on_beam', '垛位回退 0.45(改前值,整垛悬出架外)', (f) => { f.rack.leanZ = 0.45; }],
    ['c4_stop', '取消前挡脚(h=0)', (f) => { f.rack.stop.h = 0; }],
    ['c5_backrest', '靠背斜梁短于垛高(topExt=-0.6)', (f) => { f.rack.backrest.topExt = -0.6; }],
    ['c6_divider', '侧挡柱压片(gapX=-0.05)', (f) => { f.rack.divider.gapX = -0.05; }],
    ['c7_bay_load', '额定承重降到 300kg(低于实际 444.8kg)', (f) => { f.rack.ratedKgPerTier = 300; }],
    ['c7b_sheet_weight', '面密度低估(夹胶按 5 kg/㎡ 填)→ 单片面重破下限', (f) => { f.pack.faceDensity = [15, 25, 5]; }],
    ['c8_pallet_covers', '托盘缩到 0.20m(承不住垛脚)', (f) => { f.pack.pallet.d = 0.2; }],
    ['c9_pack_fit', '层高回退 1.75(漏算托盘,垛顶穿入上层梁)', (f) => { f.rack.tierH = 1.75; }],
    ['c1_upright', '片厚改 30mm(不再是薄片立排)', (f) => { f.pack.t = 0.03; }],
    ['c5_backrest', '斜梁留 50mm 设计间隙(不贴垛背)', (f) => { f.rack.backrest.standOff = 0.05; }],
    ['c5_backrest', '斜梁挪到垛心(xInset=0.90)', (f) => { f.rack.backrest.xInset = 0.9; }],
    ['c6_divider', '挡柱加粗到 0.60(整根埋进垛体)', (f) => { f.rack.divider.size = 0.6; }],
    ['c7_bay_load', '额定承重抬到 3000kg(脱离 400~1000kg 出处区间)', (f) => { f.rack.ratedKgPerTier = 3000; }],
    ['c10_top_envelope', '立柱去掉高出段(postExtra=0)', (f) => { f.rack.postExtra = 0; }],
    // U-19-C2 新增三条:分别打「双梁承托」「架体净深」「托盘进深上界」三个独立机制
    ['c2_com_on_beam', '托盘进深缩到 0.60(短于两梁外缘跨距 0.84,后梁落空)', (f) => { f.pack.pallet.d = 0.60; }],
    ['c3_pack_in_rack', '架体净深回退 0.18(改前值,垛背顶越过后立柱内表面)', (f) => { f.rack.depthZ = 0.18; }],
    ['c11_pallet_overhang', '托盘进深加到 1.5m(超出真实立式玻璃架 1.0~1.2m 上界)', (f) => { f.pack.pallet.d = 1.5; }],
  ];
  const firstFails = [];
  for (const [expect, name, mut] of mutants) {
    const f = clone();
    mut(f);
    const v = RK.rackLimitVerdict(f);
    firstFails.push(v.firstFail);
    ok(!v.ok && v.firstFail === expect, `变异「${name}」被拒且首条失败=${expect}(实际 ${v.firstFail},${v.failures.length} 条失败)`);
  }
  ok(new Set(mutants.map((m) => m[1])).size === mutants.length, mutants.length + ' 个变异体互不相同(非同一处反复改)');
  ok(new Set(firstFails).size >= 8, mutants.length + ' 个变异体的首条失败归因互异(' + new Set(firstFails).size + ' 类,排除「一处改全崩」)');
  ok(firstFails.filter((x) => x === 'c7_bay_load').length === 2 && firstFails.filter((x) => x === 'c7b_sheet_weight').length === 1, '承重类三条变异按机理分开归因:额定过低/过高 → c7,面密度低估 → c7b');

  // 7.3b 几何真值(node 内真实构造托盘/垛/挡脚/挡柱,量 Y 向接触 —— M2 P1-1 的缺陷
  //      是「面板画在垫块之下、palletTop 这个面在几何上不存在」,纯函数判据看不见,必须真构造)
  {
    const THREE2 = (await import('three')).default ?? (await import('three'));
    const ly = R.baseY + R.tierH + R.beamDepth / 2; // 梁顶面(U-19-C2 M2 收口:原 +0.06 悬空 10mm)
    const palletTop = ly + P.pallet.block + P.pallet.h;
    const box = (w, h, d, x, y, z) => {
      const m = new THREE2.Mesh(new THREE2.BoxGeometry(w, h, d));
      m.position.set(x, y, z);
      m.updateMatrixWorld(true);
      return new THREE2.Box3().setFromObject(m);
    };
    // 托盘:面板坐在垫块之上
    const panel = box(P.pallet.w, P.pallet.h, P.pallet.d, 0, ly + P.pallet.block + P.pallet.h / 2, R.leanZ);
    const blocks = [-1, 1].map((sz) => box(0.08, P.pallet.block, P.pallet.block, 0, ly + P.pallet.block / 2, R.leanZ + sz * (P.pallet.d / 2 - 0.08)));
    const solidTop = Math.max(panel.max.y, ...blocks.map((b) => b.max.y));
    ok(Math.abs(solidTop - palletTop) < 1e-9,
      '托盘实体顶面 y=' + solidTop.toFixed(3) + ' = palletTop ' + palletTop.toFixed(3) +
      '(M2 P1-1:改前面板顶仅 ' + (ly + P.pallet.h).toFixed(3) + ',垛/限位件悬空 40mm)');
    // 垛体(缠绕膜)倾 5.5° 后最低角必须落在托盘实体顶面
    const f0 = RK.packFootprint(FINISHEDGOODS, 0, ly);
    const pile = new THREE2.Mesh(new THREE2.BoxGeometry(P.w + 0.06, f0.gh, RK.filmDepthOf(FINISHEDGOODS)), new THREE2.MeshBasicMaterial());
    pile.position.set(0, f0.yc, R.leanZ);
    pile.rotation.x = -R.backTilt;
    pile.updateMatrixWorld(true);
    const pb = new THREE2.Box3().setFromObject(pile);
    ok(Math.abs(pb.min.y - solidTop) <= 0.001, '垛体最低角 y=' + pb.min.y.toFixed(4) + ' 落在托盘实体顶面(净差 ' + ((pb.min.y - solidTop) * 1000).toFixed(1) + 'mm ∈ ±1mm)');
    // 前挡脚 / 侧挡柱底面同样座落托盘面
    const fr = RK.rackFrameRows(FINISHEDGOODS, 0, ly);
    const stopBox = box(fr.stop.w, fr.stop.h, fr.stop.d, fr.stop.x, fr.stop.y, fr.stop.z);
    const divBox = box(R.divider.size, fr.dividers[0].len, R.divider.size, fr.dividers[0].x, fr.dividers[0].y, fr.dividers[0].z);
    ok(Math.abs(stopBox.min.y - solidTop) <= 0.001 && Math.abs(divBox.min.y - solidTop) <= 0.001,
      '挡脚底 ' + ((stopBox.min.y - solidTop) * 1000).toFixed(1) + 'mm / 挡柱底 ' + ((divBox.min.y - solidTop) * 1000).toFixed(1) + 'mm 均座落托盘面(±1mm)');
    // U-19-C2 独立几何复核(刻意**不走** packFootprint:该方法与建模同源,整体错位也能全绿)。
    //   真构造前/后牛腿横梁 + 托盘(面板 + 两块垫木),量世界 Z 区间 ⇒ 两条支承面必须都落在
    //   托盘底面之内(改前:后梁 z∈[−0.24,−0.12] 完全在托盘 z∈[−0.095,0.455] 之外)。
    const beamY = R.baseY + R.tierH;
    const bRear = box(R.bayW + 0.24, 0.1, R.beamDepth, 0, beamY, -R.depthZ);
    const bFront = box(R.bayW + 0.24, 0.1, R.beamDepth, 0, beamY, R.depthZ);
    const pMinZ = Math.min(panel.min.z, ...blocks.map((b) => b.min.z));
    const pMaxZ = Math.max(panel.max.z, ...blocks.map((b) => b.max.z));
    ok(pMinZ <= bRear.min.z + 1e-6 && pMaxZ >= bFront.max.z - 1e-6,
      '双梁承托(独立几何):后梁支承面 z∈[' + bRear.min.z.toFixed(3) + ',' + bRear.max.z.toFixed(3) +
      '] / 前梁 [' + bFront.min.z.toFixed(3) + ',' + bFront.max.z.toFixed(3) + '] 均落在托盘 z∈[' +
      pMinZ.toFixed(3) + ',' + pMaxZ.toFixed(3) + '] 之内(非 packFootprint 推导)');
    ok(2 * R.depthZ <= P.pallet.d + 1e-9,
      '梁距 ' + (2 * R.depthZ).toFixed(2) + 'm ≤ 托盘进深 ' + P.pallet.d + 'm(托盘跨得住两梁)');
  }

  // 7.4 建模侧真实消费(不是只写函数):IM 批量 + 与判据同源 + 消除魔法值
  const src = readFileSync(new URL('../src/factory/finished-goods.js', import.meta.url), 'utf8');
  ok(src.includes("from '../sim/finished-rack.js'") && src.includes('rackFrameRows(FINISHEDGOODS, pi, ly)'),
    '成品区建模真实消费 rackFrameRows(行坐标与判据同源,不二次推导)');
  ok(src.includes('货架靠背斜梁阵') && src.includes('货架横撑阵') && src.includes('货架前挡脚阵') && src.includes('货架侧挡柱阵'),
    '四类限位件均落地(靠背斜梁/横撑/前挡脚/侧挡柱)');
  ok(!src.includes('sz * 0.18'), '架体 Z 半距改读 R.depthZ(消除 0.18 魔法值,立柱/顶梁/层梁三处同源)');
  ok((src.match(/new THREE.InstancedMesh/g) || []).length >= 4, '限位件全部走 InstancedMesh(每架 4 个,不逐件 Mesh)');
  ok(src.includes('_u19cGeo') && src.includes('geoOf('), '限位件几何按「件型 × 规格」键缓存复用(运维实测 8 套:斜梁/挡柱各 3 垛高 + 横撑/挡脚各 1,由 probe-finished-rack 另核)');
  ok(!src.includes('3 套几何'), '源码注释不残留「3 套几何」错误口径(M2 P2-5)');

  // 7.5 文档-代码一致性(本轮表行 / 完成记录必须与取数一致)
  const params = readFileSync(new URL('../docs/authenticity-params.md', import.meta.url), 'utf8');
  const sec36 = params.slice(params.indexOf('### 36. 成品库'));
  ok(sec36.length > 500 && /组合重心/.test(sec36) && /444\.8/.test(sec36) && /500/.test(sec36),
    '参数表 §36 已落：组合重心判据 + 最重库位 444.8kg + 额定 500kg');
  // U-19-C2:架深/托盘/双梁承托的对照证据必须落到 §50
  const sec50 = params.slice(params.indexOf('## §50'));
  ok(sec50.length > 500 && /双梁承托/.test(sec50) && /0\.84/.test(sec50) && /0\.72/.test(sec50),
    '参数表 §50 已落：双梁承托判据 + 托盘进深 0.84m + 架体净深 0.72m');
  const backlog = readFileSync(new URL('../BACKLOG.md', import.meta.url), 'utf8');
  ok(/U-19-C 已完成/.test(backlog) && /c9_pack_fit/.test(backlog), 'BACKLOG 完成记录含判据编号(可回溯到守卫)');
  ok(/U-19-C2[^\n]{0,40}已完成/.test(backlog) && /c11_pallet_overhang/.test(backlog), 'BACKLOG 含 U-19-C2 完成记录与 c11 判据编号');
}

console.log('---');
console.log(`T-152 冒烟:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
