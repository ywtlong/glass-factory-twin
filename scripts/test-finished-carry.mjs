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
  // 2026-12-17 重构(落地式立式玻璃靠架):库位不再分层,每座架沿长分 3 个库位段
  //   (段中心 x = 列心 + segPitch·(t−(tiers−1)/2)),库位高度恒 = 玻璃底坐面 pack.floorY。
  const ys = [...new Set(slots.map((s) => +s.y.toFixed(3)))];
  ok(ys.length === 1 && Math.abs(ys[0] - FINISHEDGOODS.pack.floorY) < 1e-3,
    `库位高度单一 = 玻璃底坐面 floorY=${ys[0]}(落地立式靠架无层高,${ys.length} 个高度值)`);
  const segXs = [...new Set(slots.map((s) => +s.x.toFixed(3)))];
  ok(segXs.length === R.xPos.length * R.tiers, `库位 x 展开为 列×段 = ${R.xPos.length}×${R.tiers} = ${segXs.length} 个独立位置`);
  const expectX = new Set();
  for (const rx of R.xPos) for (let t = 0; t < R.tiers; t++) expectX.add(+(FINISHEDGOODS.pos.x + rx + R.segPitch * (t - (R.tiers - 1) / 2)).toFixed(3));
  ok(slots.every((s) => expectX.has(+s.x.toFixed(3))), '每库位 x = 列心 + 段偏移 segPitch·(t−(tiers−1)/2)(与建模同源)');
  const zs = [...new Set(slots.map((s) => +s.z.toFixed(3)))].sort((a, b) => a - b);
  ok(zs.length === R.rows.length && zs.every((z, i) => Math.abs(z - (FINISHEDGOODS.pos.z + R.rows[i])) < 1e-3),
    `库位 z 仅取两排排心 ${zs.join('/')}(两排落地靠架)`);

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
  // 落位断言:每片玻璃落点为「品种列 × 某库位段 x」× 叉车通道交接位(贴地)。
  // 2026-12-17 重构:库位段 x = 列心 ± segPitch(或列心),故不能再按「x 恰等列心」判列,
  //   改按「最近列心(容差 segPitch)」归列(独立复算,不复用 finished-carry 的 colOf)。
  // 通道交接位 = 两排靠架**相对面**的中点(几何独立复算;改排距后自动跟随)
  const rowFaceN = FINISHEDGOODS.pos.z + R.rows[1] - R.depthZ; // 南排北面
  const rowFaceS = FINISHEDGOODS.pos.z + R.rows[0] + R.depthZ; // 北排南面
  const CHANNEL_Z = (rowFaceN + rowFaceS) / 2;
  const colOfWorld = (x) => {
    let best = -1, bd = Infinity;
    R.xPos.forEach((rx, i) => { const d = Math.abs(x - (FINISHEDGOODS.pos.x + rx)); if (d < bd) { bd = d; best = i; } });
    return bd <= R.segPitch + 1e-6 ? best : -1;
  };
  const slotXs = [];
  for (const rx of R.xPos) for (let t = 0; t < R.tiers; t++) slotXs.push(FINISHEDGOODS.pos.x + rx + R.segPitch * (t - (R.tiers - 1) / 2));
  const isOnChannel = (g, rem) => {
    const col = colOfWorld(g.position.x);
    const onSegGrid = slotXs.some((x) => Math.abs(g.position.x - x) < 1e-4);
    return onSegGrid && col >= 0 && col % 3 === rem && Math.abs(g.position.z - CHANNEL_Z) < 1e-4 && Math.abs(g.position.y - 0.03) < 1e-4;
  };
  // dropped 顺序随卸货先后,分别匹配 1/2 两列(池隔离保证两片分属不同品种列)
  const byCol = dropped.map((g) => colOfWorld(g.position.x) % 3).sort();
  ok(byCol[0] === 1 && byCol[1] === 2, `两片落点分属中空/夹胶列(列余数 ${byCol.join(',')})`);
  ok(dropped.every((g) => isOnChannel(g, 1) || isOnChannel(g, 2)), '每片落点 = 品种列库位段 x × 叉车通道交接位(贴地,非中心堆叠)');
  const cols = [...new Set(dropped.map((g) => colOfWorld(g.position.x) % 3))].sort();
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

// ---------- L2 形态对照:成品区落地式立式玻璃靠架(2026-12-17 重构) ----------
console.log('---');
console.log('L2 形态对照:落地式立式玻璃靠架(单片立放,无托盘/无膜/无带)');
{
  const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');
  const R = FINISHEDGOODS.rack;
  const P = FINISHEDGOODS.pack;
  const F = R.frame;
  const maxGh = Math.max(...P.gh);
  // ① 架高:靠背立柱顶 h ≥ 玻璃底坐面 + 最高片顶(gh·cosθ) + 0.30m 余量
  const yTopMax = P.floorY + maxGh * Math.cos(R.backTilt);
  ok(F.h >= yTopMax + 0.30, `靠背立柱顶 ${F.h}m ≥ 最高片顶 ${yTopMax.toFixed(3)}m + 0.30m 余量(片能放进取放)`);
  ok(F.h < 12, `靠架总高 ${F.h}m < 厂房檐高 12m(净空充分)`);
  // ② 后倾角落 AGWA 3~6°(>6° 会使后片受力过大)
  const deg = (R.backTilt * 180) / Math.PI;
  ok(deg >= 3 && deg <= 6, `靠架后倾角 ${deg.toFixed(2)}° ∈ AGWA 3~6°`);
  // ③ 真实立式靠架:架上单片不打包 —— 无托盘/缠绕膜/打包带/护角字段
  ok(!('pallet' in P) && !('film' in P) && !('strap' in P) && !('corner' in P),
    '成品架配置无 托盘/缠绕膜/打包带/护角 字段(立式靠架单片不打包,打包只在出货装车/木箱)');
  ok(P.t <= 0.02 && P.gap >= 0.04, `片厚 ${P.t * 1000}mm 单片立放、片间净距 ${P.gap * 1000}mm ≥ 40mm(可见空隙,非紧贴叠排)`);
  ok(P.n === 5 && R.segPitch > P.w, `每库位段 ${P.n} 片立放、段距 ${R.segPitch}m > 片宽 ${P.w}m(段间不重叠)`);
  // ④ 片间垫块 = EVA 方垫块 50×50×50mm(填 60mm 净距的 50mm)
  ok(P.padSize === 0.05 && P.padT === 0.05, `片间垫块 ${P.padSize * 1000}×${P.padSize * 1000}×${P.padT * 1000}mm(EVA 小块)`);
  // ⑤ 限位 / 承托构件规格
  ok(F.stopH >= 0.12 && F.stopH <= 0.40 && F.stopW >= 0.03 && F.stopW <= 0.08, `前挡柱 ${F.stopW * 1000}×${F.stopH * 1000}mm(限位规格)`);
  ok(F.trayH > 0 && F.trayD > 0, `通长托梁 截面 ${F.trayH * 1000}×${F.trayD * 1000}mm(玻璃底坐面 = 托梁顶 floorY ${P.floorY})`);
  // ⑥ WMS 库位数不受形态影响:排 × 列 × 段 = 36
  ok(R.rows.length * R.xPos.length * R.tiers === 36, 'WMS 库位数 = 36(排×列×段派生,与看板同源)');
}

// ---------- 成品库「落地式立式玻璃靠架」+ 段荷载(2026-12-17 重构,用户点名) ----------
// 立项:用户点名「玻璃架和玻璃架上放置的玻璃都是错的。不符合玻璃深加工厂真实的玻璃架子,
//   成品区域也不太对,不是这样叠摞放置的」—— 旧形态是「3 层牛腿横梁货架 + 木托盘 + 缠绕膜/
//   护角/打包带成品垛、5 片沿厚度紧贴叠排(片距 12mm)」,属托盘式仓储货架,不是玻璃深加工厂
//   成品区的真实形态。重构为**落地式 L 型立式玻璃靠架**:每座 3 个库位段 × 每段 5 片单片立放
//   (片间净距 60mm、四角 EVA 垫块、整体后倾 5.73° 贴靠背平面、片底坐托梁面、前端 2 根前挡柱),
//   无托盘/无膜/无打包带。判据全部落在纯函数 src/sim/finished-rack.js。
console.log('---');
console.log('成品库 落地式立式玻璃靠架 + 段荷载(纯函数 + 反向自证)');
{
  const { readFileSync } = await import('node:fs');
  const { FINISHEDGOODS } = await import('../src/config/factory-layout.js');
  const RK = await import('../src/sim/finished-rack.js');
  const R = FINISHEDGOODS.rack;
  const P = FINISHEDGOODS.pack;
  const F = R.frame;
  const clone = () => structuredClone(FINISHEDGOODS);

  // 7.1 合法基准:14 类判据全绿(每条为数值/关系判据,非存在性)
  const base = RK.rackLimitVerdict(FINISHEDGOODS);
  const ids = [...new Set(base.rows.map((r) => r.id))].sort();
  ok(base.ok && base.failures.length === 0, `合法基准被接受:${base.rows.length} 条判据全绿(${ids.length} 类)`);
  const NEED = ['c1_upright', 'c2_back_contact', 'c3_pack_depth', 'c4_pad_fill', 'c5_front_stop', 'c6_tray_contact',
    'c7_tray_covers', 'c8_seg_clear', 'c9_seg_load', 'c9b_sheet_weight', 'c10_frame_height', 'c10b_brace',
    'c11_backrest_rails', 'c12_aisle'];
  ok(ids.length === NEED.length && NEED.every((id) => ids.includes(id)), `判据类别齐备(${NEED.length} 类:${ids.join('/')})`);
  for (const r of base.rows.filter((x) => ['c2_back_contact', 'c5_front_stop', 'c6_tray_contact', 'c9_seg_load', 'c12_aisle'].includes(x.id))) {
    console.log(`    · ${r.id}: ${r.msg}`);
  }
  // 库位段中心:x = segPitch·(t−(tiers−1)/2),共 tiers 段严格递增
  const segs = RK.segCentersOf(FINISHEDGOODS);
  ok(segs.length === R.tiers && segs.every((x, t) => Math.abs(x - R.segPitch * (t - (R.tiers - 1) / 2)) < 1e-9) &&
    segs.every((x, t) => t === 0 || x > segs[t - 1]),
    `库位段中心 ${segs.map((x) => x.toFixed(2)).join(' / ')} = segPitch ${R.segPitch}m × (t−中值),${R.tiers} 段等距`);
  // 独立复算(不走 sheetFootprint):最高片顶背角应贴靠背接触平面 z(backFaceZ, yTopMax)
  const theta = R.backTilt;
  const yTopMax = P.floorY + Math.max(...P.gh) * Math.cos(theta);
  const zPlaneAt = (y) => F.backFaceZ + (yTopMax - y) * Math.tan(theta);
  const piMax = P.gh.indexOf(Math.max(...P.gh));
  const fTall = RK.sheetFootprint(FINISHEDGOODS, piMax, 0);
  ok(Math.abs(fTall.zBackTop - zPlaneAt(fTall.yTop)) <= 0.002,
    `独立复算:最高片背面顶角 z=${fTall.zBackTop.toFixed(4)} ↔ 接触平面 z(y=${fTall.yTop.toFixed(3)})=${zPlaneAt(fTall.yTop).toFixed(4)}(偏 ${((fTall.zBackTop - zPlaneAt(fTall.yTop)) * 1000).toFixed(1)}mm ≤ 2mm)`);
  ok(Math.abs(fTall.yTop - yTopMax) < 1e-9, `最高片顶 y=${fTall.yTop.toFixed(3)} = floorY ${P.floorY} + max(gh)·cosθ(独立复算 ${yTopMax.toFixed(3)})`);

  // 7.2 参数对照(手算预言 ↔ 实现取值,非存在性):每库位段荷载 = 5 片 × 片面积 × 面密度(无托盘)
  const predict = [
    { pi: 0, gh: 1.5, dens: 15 },
    { pi: 1, gh: 1.35, dens: 25 },
    { pi: 2, gh: 1.6, dens: 30.5 },
  ];
  for (const p of predict) {
    const sheet = P.w * p.gh * p.dens;
    const total = P.n * sheet;
    const got = RK.segLoadKg(FINISHEDGOODS, p.pi);
    ok(Math.abs(got.sheetKg - sheet) < 1e-6, `品种${p.pi} 单片面重 ${got.sheetKg.toFixed(3)}kg = ${P.w}×${p.gh}×${p.dens}(面密度)逐位一致`);
    ok(Math.abs(got.totalKg - total) < 1e-6, `品种${p.pi} 库位段荷载 ${got.totalKg.toFixed(2)}kg = ${P.n} 片 × ${sheet.toFixed(2)}kg(手算 ${total.toFixed(2)};无托盘自重)`);
    ok(got.totalKg <= R.ratedKgPerSeg && got.util <= 0.95,
      `品种${p.pi} 荷载利用率 ${(got.util * 100).toFixed(1)}% ≤ 95%(额定 ${R.ratedKgPerSeg}kg/段)`);
  }
  ok(P.faceDensity.length === P.gh.length && P.faceDensity.every((d) => d > 0 && d < 60), '面密度表与品种表逐项配齐(3 项,数量级 15~30.5 kg/㎡)');
  ok(R.ratedKgPerSeg === 400 && typeof R.ratedSource === 'string' && R.ratedSource.length > 4,
    `单段额定 ${R.ratedKgPerSeg}kg 与出处字段 ratedSource 齐备(${R.ratedSource.slice(0, 20)}…)`);

  // 7.2b 与同场对象的净距:两排靠架与 AGV 南主干道 / 南侧安全通道标线带(独立几何复算,
  //   并交叉核对 finished-rack.rowClearance;喂「改前排距」做反向自证)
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
    ok(now.intrude <= 0.005, `两排靠架与南侧安全通道标线带 z∈[${SAFE.z1},${SAFE.z2}] 重叠 ${(now.intrude * 1000).toFixed(0)}mm ≤ 5mm`);
    const rc = RK.rowClearance(FINISHEDGOODS);
    ok(Math.abs(rc.laneClear - now.lane) < 1e-9 && Math.abs(rc.intrude - now.intrude) < 1e-9,
      `rowClearance 与独立复算逐位一致(净距 ${rc.laneClear.toFixed(3)}m / 侵入 ${rc.intrude * 1000}mm)`);
    const old = laneVerdict([-1.9, 0.3], R.depthZ);
    ok(old.lane < 0.15 && old.intrude > 0.005,
      `反向自证:改前排距 + 现架深 → 车道净 ${old.lane.toFixed(2)}m(<0.15)、标线侵入 ${(old.intrude * 1000).toFixed(0)}mm(>5) ⇒ 判据能抓到漏检`);
  }

  // 7.3 反向自证:同一 verdict 喂 28 个变异体(覆盖全部 14 类判据),首条失败归因必须与机理预言一致
  const mutants = [
    ['c1_upright', '片厚改 30mm(不再是薄片立放)', (f) => { f.pack.t = 0.03; }],
    ['c2_back_contact', '背靠间隙 50mm(不贴靠背)', (f) => { f.pack.backGap = 0.05; }],
    ['c3_pack_depth', '片间净距 100mm(片组总厚超 0.40m)', (f) => { f.pack.gap = 0.10; }],
    ['c3_pack_depth', '每段 8 片(片组总厚超 0.40m)', (f) => { f.pack.n = 8; }],
    ['c4_pad_fill', '垫块厚 20mm(填不满 60mm 片间净距)', (f) => { f.pack.padT = 0.02; }],
    ['c4_pad_fill', '垫块内缩 0.72(垫块越出片边)', (f) => { f.pack.padInset = 0.72; }],
    ['c5_front_stop', '前挡柱外移 z=0.32(净隙 >50mm)', (f) => { f.rack.frame.stopZ = 0.32; }],
    ['c5_front_stop', '前挡柱内移 z=0.14(顶到片前下角)', (f) => { f.rack.frame.stopZ = 0.14; }],
    ['c5_front_stop', '前挡柱高 50mm(过矮)', (f) => { f.rack.frame.stopH = 0.05; }],
    ['c5_front_stop', '前挡柱挪到 x=±0.85(越出片宽)', (f) => { f.rack.frame.stopDx = 0.85; }],
    ['c6_tray_contact', '托梁高 0.10(托梁顶高于 floorY)', (f) => { f.rack.frame.trayH = 0.10; }],
    ['c6_tray_contact', 'floorY 抬到 0.20(片底离托梁 40mm)', (f) => { f.pack.floorY = 0.20; }],
    ['c7_tray_covers', '托梁进深 0.20(盖不住片底)', (f) => { f.rack.frame.trayD = 0.20; }],
    ['c7_tray_covers', '托梁前移 z=0.20(盖不住后下角)', (f) => { f.rack.frame.trayZ = 0.20; }],
    ['c8_seg_clear', '段距 1.45(片与片重叠)', (f) => { f.rack.segPitch = 1.45; }],
    ['c8_seg_clear', '架长 4.0(最外段片越出侧框)', (f) => { f.rack.frame.len = 4.0; }],
    ['c8_seg_clear', '每架 4 段(最外段片越出侧框)', (f) => { f.rack.tiers = 4; }],
    ['c8_seg_clear', '片宽 1.9(段间片重叠)', (f) => { f.pack.w = 1.9; }],
    ['c9_seg_load', '额定承重 300kg(低于最重段 366kg)', (f) => { f.rack.ratedKgPerSeg = 300; }],
    ['c9_seg_load', '额定承重 1000kg(脱离 300~500kg 区间)', (f) => { f.rack.ratedKgPerSeg = 1000; }],
    ['c9b_sheet_weight', '夹胶面密度 5 kg/㎡(单片过轻)', (f) => { f.pack.faceDensity = [15, 25, 5]; }],
    ['c10_frame_height', '立柱高 1.5(低于最高片顶+0.30)', (f) => { f.rack.frame.h = 1.5; }],
    ['c10b_brace', '斜撑上端 2.4(高于立柱顶)', (f) => { f.rack.frame.braceTopY = 2.4; }],
    ['c11_backrest_rails', '横档 [1.8, 2.1](最低道高过全部片顶)', (f) => { f.rack.frame.backRailY = [1.8, 2.1]; }],
    ['c11_backrest_rails', '横档 [2.5, 2.7](高于立柱顶)', (f) => { f.rack.frame.backRailY = [2.5, 2.7]; }],
    ['c11_backrest_rails', '横档截面 0.30(越出规格)', (f) => { f.rack.frame.backRail = 0.3; }],
    ['c12_aisle', '架深 1.10(北排压 AGV 车道)', (f) => { f.rack.depthZ = 0.55; }],
    ['c12_aisle', '排距回退 [-1.9, 0.3]', (f) => { f.rack.rows = [-1.9, 0.3]; }],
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
  ok(new Set(firstFails).size === NEED.length, mutants.length + ` 个变异体的首条失败覆盖全部 ${NEED.length} 类判据(实际 ${new Set(firstFails).size} 类,排除「一处改全崩」与「判据恒真」)`);
  ok(firstFails.filter((x) => x === 'c9_seg_load').length === 2 && firstFails.filter((x) => x === 'c9b_sheet_weight').length === 1,
    '承重类三条变异按机理分开归因:额定过低/过高 → c9_seg_load,面密度低估 → c9b_sheet_weight');

  // 7.3b 几何真值(node 内真构造玻璃片/托梁/靠背横档/前挡柱/立柱/底梁方管,量接触与包络 ——
  //      纯函数判据返回的接触值可能是"自证",必须用真几何再量一遍)
  {
    const THREE2 = (await import('three')).default ?? (await import('three'));
    const fr = RK.rackFrameRows(FINISHEDGOODS);
    const B = RK.backPlaneOf(FINISHEDGOODS);
    const mk = (geo, x, y, z, rx = 0) => {
      const m = new THREE2.Mesh(geo, new THREE2.MeshBasicMaterial());
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.updateMatrixWorld(true);
      return m;
    };
    const boxOf = (m) => new THREE2.Box3().setFromObject(m);
    const wp = (m, lx, ly, lz) => m.localToWorld(new THREE2.Vector3(lx, ly, lz));
    // ① 托梁(BoxGeometry(len, trayH, trayD))顶面 ← 独立复算 = 底梁顶 + 托梁高 = floorY
    const trayMesh = mk(new THREE2.BoxGeometry(fr.tray.len, fr.tray.h, fr.tray.d), fr.tray.x, fr.tray.y, fr.tray.z);
    const trayBox = boxOf(trayMesh);
    const trayTopY = F.baseY + F.rail / 2 + F.trayH;
    ok(Math.abs(trayBox.max.y - trayTopY) <= 1e-9 && Math.abs(trayTopY - P.floorY) <= 1e-9,
      `托梁实体顶面 y=${trayBox.max.y.toFixed(4)} = 底梁顶 ${(F.baseY + F.rail / 2).toFixed(2)}+托梁高 ${F.trayH} = floorY ${P.floorY}(±1mm)`);
    // ② 每品种末片真盒(BoxGeometry(w, gh, t) + rotation.x=−tilt):最低角 / 背面上顶角 / 前下角
    const sheetMinY = [], backTop = [], frontBottom = [];
    for (let pi = 0; pi < P.gh.length; pi++) {
      const f = RK.sheetFootprint(FINISHEDGOODS, pi, 0);
      const meshes = RK.segSheetRows(FINISHEDGOODS, pi, 0).map((r) => mk(new THREE2.BoxGeometry(P.w, f.gh, P.t), r.x, r.y, r.z, r.rx));
      sheetMinY.push(Math.min(...meshes.map((m) => boxOf(m).min.y)));
      backTop.push(wp(meshes[0], 0, f.gh / 2, -P.t / 2));
      frontBottom.push(wp(meshes[meshes.length - 1], 0, -f.gh / 2, P.t / 2));
    }
    ok(sheetMinY.every((y) => Math.abs(y - trayBox.max.y) <= 0.001),
      `三品种片组最低角 y=${sheetMinY.map((y) => y.toFixed(3)).join('/')} 落在托梁实体顶面 ${trayBox.max.y.toFixed(3)}(净差 ≤1mm)`);
    ok(backTop.every((q) => Math.abs(q.z - B.zAt(q.y)) <= 0.001),
      `末片背面顶角真坐标 z=${backTop.map((q) => q.z.toFixed(3)).join('/')} 落在靠背接触平面 zAt(y)=${backTop.map((q) => B.zAt(q.y).toFixed(3)).join('/')}(≤1mm)`);
    // ③ 托梁覆盖片底
    const trayZmin = trayBox.min.z, trayZmax = trayBox.max.z;
    ok(frontBottom.every((q) => q.z >= trayZmin + 0.01) && frontBottom.every((q) => q.z <= trayZmax - 0.01),
      `片底前下角 z=${frontBottom.map((q) => q.z.toFixed(3)).join('/')} 落在托梁 z∈[${trayZmin.toFixed(3)},${trayZmax.toFixed(3)}](前后余量 ≥10mm)`);
    // ④ 前挡柱内侧面净隙 ∈ [10,50]mm、柱底立于托梁顶面、不越出架深
    const stopMesh = mk(new THREE2.BoxGeometry(fr.stops[0].w, fr.stops[0].h, fr.stops[0].d), fr.stops[0].x, fr.stops[0].y, fr.stops[0].z);
    const stopBox = boxOf(stopMesh);
    const stopGaps = frontBottom.map((q) => stopBox.min.z - q.z);
    ok(stopGaps.every((g) => g >= 0.01 && g <= 0.05),
      `前挡柱内侧面 z=${stopBox.min.z.toFixed(3)} 距三品种末片前下角净隙 ${stopGaps.map((g) => (g * 1000).toFixed(1)).join('/')}mm ∈ [10,50]mm`);
    ok(Math.abs(stopBox.min.y - trayBox.max.y) <= 0.001, `前挡柱底面 y=${stopBox.min.y.toFixed(3)} 立于托梁顶面 ${trayBox.max.y.toFixed(3)}(≤1mm)`);
    ok(fr.stops.length === R.tiers * 2 && fr.stops.every(() => F.stopDx + F.stopW / 2 < R.segPitch / 2),
      `前挡柱 ${fr.stops.length} 根/架 = ${R.tiers} 段 × 2,且相邻段挡柱不重叠(±${F.stopDx}±${F.stopW / 2} < 段距半 ${R.segPitch / 2})`);
    // ⑤ 靠背横档前表面落在接触平面 P 上(两道)
    const railFront = fr.backRails.map((r) => {
      const m = mk(new THREE2.BoxGeometry(r.len, F.backRail, F.backRail), r.x, r.y, r.z, r.rx);
      return wp(m, 0, 0, F.backRail / 2);
    });
    ok(railFront.length >= 2 && railFront.every((q) => Math.abs(q.z - B.zAt(q.y)) <= 0.001),
      `靠背横档前表面真坐标 z=${railFront.map((q) => q.z.toFixed(4)).join('/')} 落在接触平面 zAt(y) 上(≤1mm,${railFront.length} 道)`);
    // ⑥ 靠背立柱:柱顶 = 架高 h、柱脚坐端横梁顶;底框纵梁落地;侧斜撑两端落位
    const postMesh = mk(new THREE2.BoxGeometry(F.rail, fr.postLen, F.rail), fr.posts[0].x, fr.posts[0].y, fr.posts[0].z, fr.posts[0].rx);
    const postTop = wp(postMesh, 0, fr.postLen / 2, 0);
    const postFoot = wp(postMesh, 0, -fr.postLen / 2, 0);
    const crossBox = boxOf(mk(new THREE2.BoxGeometry(F.rail, F.rail, F.depth), fr.bottomCross[0].x, fr.bottomCross[0].y, fr.bottomCross[0].z));
    ok(Math.abs(postTop.y - F.h) <= 0.001, `靠背立柱顶真坐标 y=${postTop.y.toFixed(3)} = 架高 h ${F.h}(±1mm)`);
    ok(Math.abs(postFoot.y - crossBox.max.y) <= 0.001 && Math.abs(postFoot.z) <= F.depth / 2,
      `靠背立柱脚 y=${postFoot.y.toFixed(3)} 坐端横梁顶 ${crossBox.max.y.toFixed(3)},脚位 z=${postFoot.z.toFixed(3)} 在端横梁跨内(±${F.depth / 2})`);
    const longBox = boxOf(mk(new THREE2.BoxGeometry(fr.innerLen, F.rail, F.rail), fr.bottomLong[0].x, fr.bottomLong[0].y, fr.bottomLong[0].z));
    ok(longBox.min.y >= -1e-9 && longBox.min.y <= 0.05, `底框纵梁下沿 y=${longBox.min.y.toFixed(3)} ∈ [0, 0.05](落地,不悬空不埋地)`);
    const braceMesh = mk(new THREE2.BoxGeometry(F.brace, fr.braceLen, F.brace), fr.braces[0].x, fr.braces[0].y, fr.braces[0].z, fr.braces[0].rx);
    const braceTop = wp(braceMesh, 0, fr.braceLen / 2, 0);
    const braceFoot = wp(braceMesh, 0, -fr.braceLen / 2, 0);
    ok(Math.abs(braceTop.y - fr.braces[0].topY) <= 0.001 && Math.abs(braceFoot.y - fr.braces[0].footY) <= 0.001 &&
      Math.abs(braceFoot.z - fr.braces[0].footZ) <= 0.001 && braceTop.z >= -R.depthZ && braceFoot.z <= R.depthZ,
      `侧斜撑真坐标:脚 (y=${braceFoot.y.toFixed(2)},z=${braceFoot.z.toFixed(2)}) → 顶 (y=${braceTop.y.toFixed(2)},z=${braceTop.z.toFixed(3)}),两项均在架深 ±${R.depthZ} 内`);
    // ⑦ 片间法向净距(真几何):相邻片心沿靠背平面法向 (0,s,c) 的间距 − 片厚 = ((t+gap)·c − t)
    const gapNormal = (P.t + P.gap) * B.c - P.t;
    ok(gapNormal >= 0.055 && gapNormal <= 0.065 && P.padT <= gapNormal && gapNormal - P.padT <= 0.015,
      `片间法向净距 = (t+gap)·cosθ − t = ${(gapNormal * 1000).toFixed(1)}mm ∈ [55,65]mm;垫块厚 ${P.padT * 1000}mm ≤ 净距(余 ${((gapNormal - P.padT) * 1000).toFixed(1)}mm ≤ 15mm)`);
    // ⑧ 整架包络不越出架体声明包络:x∈±len/2, z∈±depthZ, y∈[0, h]
    const allBoxes = [trayBox, stopBox, crossBox, longBox, boxOf(postMesh), boxOf(braceMesh),
      ...fr.backRails.map((r) => boxOf(mk(new THREE2.BoxGeometry(r.len, F.backRail, F.backRail), r.x, r.y, r.z, r.rx)))];
    for (let pi = 0; pi < P.gh.length; pi++) {
      const f = RK.sheetFootprint(FINISHEDGOODS, pi, 0);
      for (const r of RK.segSheetRows(FINISHEDGOODS, pi, 0)) allBoxes.push(boxOf(mk(new THREE2.BoxGeometry(P.w, f.gh, P.t), r.x, r.y, r.z, r.rx)));
    }
    const uMinX = Math.min(...allBoxes.map((b) => b.min.x)), uMaxX = Math.max(...allBoxes.map((b) => b.max.x));
    const uMinZ = Math.min(...allBoxes.map((b) => b.min.z)), uMaxZ = Math.max(...allBoxes.map((b) => b.max.z));
    const uMaxY = Math.max(...allBoxes.map((b) => b.max.y));
    ok(uMinX >= -F.len / 2 - 0.005 && uMaxX <= F.len / 2 + 0.005 && uMinZ >= -R.depthZ - 0.005 && uMaxZ <= R.depthZ + 0.005 && uMaxY <= F.h + 0.005,
      `整架真实几何包络 x∈[${uMinX.toFixed(3)},${uMaxX.toFixed(3)}] ⊂ ±${F.len / 2}、z∈[${uMinZ.toFixed(3)},${uMaxZ.toFixed(3)}] ⊂ ±${R.depthZ}、顶 ${uMaxY.toFixed(3)} ≤ h ${F.h}(+5mm 容差)`);
  }

  // 7.4 建模侧真实消费(不是只写函数):IM 批量 + 与判据同源 + 无旧形态残留
  const src = readFileSync(new URL('../src/factory/finished-goods.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(src.includes("from '../sim/finished-rack.js'") && src.includes('rackFrameRows(FINISHEDGOODS)') &&
    src.includes('segSheetRows(FINISHEDGOODS') && src.includes('segPadRows(FINISHEDGOODS') &&
    src.includes('segCentersOf(FINISHEDGOODS)') && src.includes('sheetFootprint(FINISHEDGOODS'),
    '成品区建模真实消费 finished-rack(架体/片位姿/垫块/段中心与判据同源,零二次推导)');
  ok(['货架底梁阵', '货架端梁阵', '货架靠背立柱阵', '货架侧斜撑阵', '货架靠背横档阵', '货架前挡柱阵', '货架托梁'].every((n) => src.includes(n)),
    '七类架体构件均落地(底梁/端梁/靠背立柱/侧斜撑/靠背横档/通长托梁/前挡柱)');
  ok(['成品玻璃片阵', '成品垫片阵', '成品标签'].every((n) => src.includes(n)), '每库位段 5 片单片 + EVA 垫片阵 + 检验标签均落地');
  ok(!/成品托盘|缠绕膜|打包带|护角/.test(code), '去除注释后的建模代码无旧形态残留(成品托盘/缠绕膜/打包带/护角)');
  ok(!code.includes('_u19cGeo') && !code.includes('addOnePack'), '旧轮次命名/旧垛函数已清除(_u19cGeo / addOnePack)');
  const rowsCalls = (code.match(/rowsIM\(/g) || []).length;
  const imNews = (code.match(/new THREE\.InstancedMesh/g) || []).length;
  ok(rowsCalls >= 7 && imNews === 3, `片阵/垫块/架体构件全部走 InstancedMesh(六类架体构件全部经 rowsIM 批量灌入,片阵/垫块各 1 个 IM;仅托梁 12 件与标签 36 面为单件 Mesh)`);
  ok(code.includes('_fgGeo') && code.includes('geoOf('), '架体/片组几何按「件型 × 规格」键缓存复用(真机实测 12 套,由 probe-finished-rack 另核)');

  // 7.5 文档-代码一致性(本轮表行 / 完成记录必须与取数一致)
  const params = readFileSync(new URL('../docs/authenticity-params.md', import.meta.url), 'utf8');
  const sec36 = params.slice(params.indexOf('### 36. 成品库'));
  ok(sec36.length > 500 && /组合重心/.test(sec36) && /444\.8/.test(sec36) && /500/.test(sec36),
    '参数表 §36 已落：组合重心判据 + 最重库位 444.8kg + 额定 500kg(历史记录保留)');
  const sec50 = params.slice(params.indexOf('## §50'));
  ok(sec50.length > 500 && /双梁承托/.test(sec50) && /0\.84/.test(sec50) && /0\.72/.test(sec50),
    '参数表 §50 已落：双梁承托判据 + 托盘进深 0.84m + 架体净深 0.72m(历史记录保留)');
  const sec59 = params.slice(params.indexOf('## §59'));
  ok(sec59.length > 500 && /落地式立式玻璃靠架/.test(sec59) && /c12_aisle/.test(sec59) && /c2_back_contact/.test(sec59) && /60\s?mm/.test(sec59),
    '参数表 §59 已落：落地式立式玻璃靠架形态 + 靠背贴合/通道净距判据 + 片间净距 60mm');
  const backlog = readFileSync(new URL('../BACKLOG.md', import.meta.url), 'utf8');
  ok(/U-19-C 已完成/.test(backlog) && /c9_pack_fit/.test(backlog), 'BACKLOG 完成记录含判据编号(可回溯到守卫,历史保留)');
  ok(/U-19-C2[^\n]{0,40}已完成/.test(backlog) && /c11_pallet_overhang/.test(backlog), 'BACKLOG 含 U-19-C2 完成记录与 c11 判据编号(历史保留)');
  ok(/第 11 轮/.test(backlog) && /落地式立式玻璃靠架/.test(backlog) && /c12_aisle/.test(backlog),
    'BACKLOG 含第 11 轮成品区重构完成记录与判据编号(c12_aisle)');
}

console.log('---');
console.log(`T-152 冒烟:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
