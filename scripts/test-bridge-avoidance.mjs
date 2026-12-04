// 过桥桥面 × 设备构件 · 干涉守卫(U-17 桥路径避让,2026-11-26)
// ----------------------------------------------------------------------------
// 背景:U-16 重做转角接续时取证发现「桥折点压在设备上」——折点坐标自 T-107 起未随设备
//   布局演进:① 折点 (-19,2.2) 的接驳盘套在「磨边联线自动下片台」卸片机械手立柱上;
//   桥面沿 z=2.2 横穿磨边线北侧上罩与清洗机喷淋段;② 终点段横插钢化上片台机身 3.1m;
//   ③ 终点落在除膜机机身中心 1.5m 处;④ 东行段整段穿均质炉(见 U-18)。
//
// 本守卫的判据(M5 可证伪,不是"看起来没穿过"):
//   ① 每条改道后的桥,桥面足迹(段扫掠矩形 + 折点圆盘,含侧梁/护栏外扩 0.13m)与
//      **构件级**包围盒的重叠面积 = 0(端面接驳处铺面本身不越界);
//   ② 端面接驳:桥末点必须落在声明接驳面(设备外表面)上,偏差 ≤ 0.05m,且桥面在接驳面
//      之外(不侵入设备内部);
//   ③ **零例外**(2026-12-03 F-19 收口后):四桥干涉量必须全部为 0。曾经的唯一例外(桥④,
//      受均质炉位次与质检灯门架约束)已由 U-18a/U-18b/F-19 三轮消除;任何一条重新变成非零,
//      或「归零」被写成恒真(改前位置复现不出旧值),本守卫都报红;
//   ④ 反向自证:把三条桥改回改道前的折线,判据必须分别抓到 ≥1 处真实穿模;
//      把桥宽放大到 3.0m,判据必须报红(证明对"擦边"敏感)。
//
// 数据来源:scripts/_lib/bridge-obstacles.json —— 2026-11-26 从**真机场景**逐构件量取的
//   包围盒(机身/机械手/上罩/操作台/电控柜…,已按 y 带 [0.75,1.35] 与包含关系去冗)。
//   异源复核见 scripts/probe-bridge-avoidance.mjs:它从浏览器主世界重新量取同一批构件,
//   并断言静态表与实测表逐项吻合(≤0.15m),防"夹具过期导致判据失效"。
//
// node scripts/test-bridge-avoidance.mjs(退出码即权威)
import { readFileSync } from 'node:fs';
import { BRIDGES } from '../src/config/factory-layout.js';
// U-18b:桥④ 残余的构件级复算要用灯架规格(span / inspectLight.z)反解立柱位置 —— 取产品侧事实源,
//   不在断言里写第二套字面量(与 F-19 的修法基线同源)。
import { DOWNTABLE } from '../src/config/equipment-config.js';
import { verdict, deckShapes, selectBoxes, hit, DECK_BAND } from './_lib/bridge-avoid.mjs';
import { coneTurnGeometry, CONE_TURN_SPEC } from '../src/sim/turn-cone-roller.js';
import * as THREE from 'three';
import { CONVEYOR_SPEC, createConveyorBridge } from '../src/factory/equipment/conveyor-bridge.js';
// F-19:灯架从"台端外"移到"台身上方"后,必须证明**运动构件(卸片机械手)扫不到它** ——
//   这是本项目反复踩过的"判据集漏一整个可动对象"那一类,故在守卫里做确定性摆角扫掠。
import { createDownTable } from '../src/factory/equipment/down-table.js';

const FIX = JSON.parse(readFileSync(new URL('./_lib/bridge-obstacles.json', import.meta.url), 'utf8'));
const BOXES = selectBoxes(FIX.boxes); // 统一管道(与探针同口径)

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const byId = (id) => BRIDGES.find((b) => b.id === id);

// 声明接驳面(设备外表面坐标,取自 equipment-config 的 pos 与 frame/上罩量测)
const DOCKS = {
  'bridge-cut-edge': { g: '自动测量台', axis: 'x', face: -42.5, note: '测量台西端入料面(线首,玻璃沿 +X 入机)' },
  'bridge-edge-temp': { g: '钢化线上片台', axis: 'z', face: -9.8, note: '翻片机构摆动最大北缘(-9.77)外 0.03m,玻璃沿 +Z 入台' },
  'bridge-temp-ig': { g: 'Low-E 除膜机', axis: 'x', face: -53.0, note: '除膜机西端入料面,玻璃沿 +X 入机' },
  // U-18b(2026-12-03):桥④ 改道后末端接驳夹胶清洗机**西端入料面** x=8.75(机身 x=8.75..14.25)。
  //   桥面自西向东接驳(far:'max'),与上面三桥"从正侧进入负侧面"的方向相反,故显式给方向。
  'bridge-temp-lam': { g: '夹胶线清洗干燥机', axis: 'x', face: 8.75, far: 'max', note: '清洗机西端入料面(线首,玻璃沿 +X 入机);改前末端 11.5 在机身内 1.2m' },
};

console.log('§1 构件基准表自检(防止夹具退化成空表/漏登记)');
{
  ok(Array.isArray(BOXES) && BOXES.length >= 100, `构件基准 ${BOXES.length} 条 ≥ 100`);
  const groups = new Set(BOXES.map((b) => b.g));
  for (const g of ['磨边联线自动下片台', '四边磨边机', '玻璃清洗机', '自动测量台', '钢化线上片台', '钢化线下片台', '中空线立式清洗干燥段', 'Low-E 除膜机', '钢化玻璃均质炉', '夹胶线清洗干燥机']) {
    ok(groups.has(g), `基准含具名设备「${g}」(桥走廊邻接设备)`);
  }
  ok(BOXES.every((b) => b.x2 > b.x1 && b.z2 > b.z1), '所有构件包围盒非退化(x2>x1 且 z2>z1)');
  ok(BOXES.every((b) => b.y1 < DECK_BAND.y2 && b.y2 > DECK_BAND.y1), '所有构件均与桥面 y 带 [0.75,1.35] 相交(已按竖直带过滤)');
  ok(/^2026-11-26/.test(FIX.measuredAt), `基准量取日期可追溯且带相位标注(${FIX.measuredAt})`);
}

console.log('§2 改道后三条桥:桥面足迹与设备构件零重叠(端面接驳不侵入)');
{
  for (const id of ['bridge-cut-edge', 'bridge-edge-temp', 'bridge-temp-ig']) {
    const v = verdict(byId(id), BOXES);
    ok(v.area === 0, `② ${id} 桥面 × 设备构件重叠面积 ${v.area}㎡ = 0${v.worst ? `(最近命中 ${v.worst.g}/${v.worst.p} ${v.worst.area}㎡)` : ''}`);
    ok(!v.worst || v.worst.depth <= 0.05, `② ${id} 无侵入深度 > 0.05m 的构件`);
  }
}

console.log('§2b 实体口径 ⊆ 通行铺面口径（直段实体在切点基础上再退 0.16m，不得越出铺面）');
{
  // 建模：buildA/buildB = 切点退让 + CONVEYOR_SPEC.fanBuffer(0.16)，实体比玻璃路径短 0.16m
  //   （让末辊与首锥辊留 ≥0.12m 净距）。判据：实体口径重叠 ≤ 铺面口径重叠，且严格单调。
  const bf = CONVEYOR_SPEC.fanBuffer;   // M2 F-13：不硬写 0.16，取规格唯一事实源
  for (const id of ['bridge-cut-edge', 'bridge-edge-temp', 'bridge-temp-ig', 'bridge-temp-lam']) {
    const deck = verdict(byId(id), BOXES).area;
    const steel = verdict(byId(id), BOXES, { buffer: bf }).area;
    ok(steel <= deck + 1e-6, `②b ${id} 实体口径 ${steel}㎡ ≤ 通行铺面 ${deck}㎡（钢件是铺面子集）`);
    const ext = verdict(byId(id), BOXES, { buffer: -bf }).area;   // 反向：把实体**外延** 0.16m
    ok(ext >= deck - 1e-6, `②b ${id} 反向自证：实体外延 0.16m 后 ${ext}㎡ ≥ 铺面 ${deck}㎡（口径方向不可反）`);
  }
}

console.log('§3 端面接驳:末点落在声明接驳面,且桥面在接驳面之外');
{
  for (const [id, d] of Object.entries(DOCKS)) {
    const def = byId(id);
    const end = def.points[def.points.length - 1];
    const got = d.axis === 'x' ? end.x : end.z;
    ok(Math.abs(got - d.face) <= 0.05, `③ ${id} 末点 ${d.axis}=${got} 落在「${d.g}」接驳面 ${d.face}(偏差 ${Math.abs(got - d.face).toFixed(3)}m ≤ 0.05)`);
    // 桥面末端多边形不得越过接驳面(方向决定内侧)
    const shapes = deckShapes(def);
    const last = shapes.filter((s) => s.kind === 'seg').pop();
    const lastPts = last.poly;
    const px = (p) => (d.axis === 'x' ? p[0] : p[1]);
    const far = d.far || (d.face < 0 ? 'max' : 'min');   // 从负侧进入 → 取 max;从正侧进入 → 取 min
    const beyond = far === 'max' ? Math.max(...lastPts.map(px)) : Math.min(...lastPts.map(px));
    const over = Math.abs(beyond - d.face);
    ok(over <= 0.05, `③ ${id} 末端铺面不越过接驳面(越界 ${over.toFixed(3)}m ≤ 0.05)—— ${d.note}`);
  }
}

console.log('§4 折点数与拓扑:改道后折点数量与转角承托一一对应');
{
  ok(byId('bridge-cut-edge').points.length === 5, '① bridge-cut-edge 5 点 = 4 段 3 折(改道:南行→西行→南折→东进)');
  ok(byId('bridge-edge-temp').points.length === 5, '② bridge-edge-temp 5 点 = 4 段 3 折(东让→南行→东行→北上)');
  ok(byId('bridge-temp-ig').points.length === 5, '③ bridge-temp-ig 5 点 = 4 段 3 折(南让→西行→南折→东进)');
  ok(byId('bridge-temp-lam').points.length === 4, '④ bridge-temp-lam 4 点 = 3 段 2 折(U-18b 改道:东行→北折→东进清洗机西端入料面;原 3 点)');
  ok(BRIDGES.length === 4, '四座桥数量未变');
  ok(BRIDGES.every((d) => d.topY === 0.92), '四桥桥面标高仍 0.92(与产线台面等高)');
}

console.log('§5 桥④ 残余干涉:F-19 灯架北移后必须归零(盒级与构件级同时)');
{
  const v = verdict(byId('bridge-temp-lam'), BOXES);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  // 2026-12-02 U-18a:均质炉北迁 13.5m ⇒ 东行段不再穿炉(炉体贡献 13.308 → 0)。
  // 2026-12-03 U-18b:两处改动 ⇒ 7.112 → 0.246 ㎡
  //   ① 起点 z 29.3 → 29.73:桥面半宽 0.93(桥宽/2 0.80 + 侧梁与护栏 0.13),走 29.3 时东行段
  //      桥面北沿 28.37 会插进下片台机身(南面 28.80)0.43m;取 29.73 后北沿 = 28.80 与台端对接。
  //   ② 南腿由 x=11.5(自北向南插进清洗机 1.2m)改为 x=5.6 北折到 z=24.6 再东行,末端收在
  //      清洗机西端入料面 x=8.75 ⇒ 喷淋段 3.182 + 机身 2.232 + 合片室 0.418 全部归零。
  // 2026-12-03 F-19:最后 0.246㎡ = 「出片质检检查灯(门架+灯管)」的合批组盒(横跨 x −1.45..1.45
  //   全宽,把门架中间空档也算实体);构件级复算是 +X 立柱(0.10×0.10, z 28.87..28.97)整根
  //   穿过桥面北侧槽钢侧梁 0.010㎡ ⇒ **真冲突**。修法 = 灯架北移 0.52m(`inspectLight.z`
  //   2.62 → 2.10,world 28.40,立柱 28.35..28.45):离桥面北沿 28.80 留 0.35m、离挡块 28.62
  //   留 0.17m,灯管(28.25)仍罩在玻璃停位(28.62)上游 1.6m 的检视带内 ⇒ 盒级与构件级同时归零。
  ok(v.area === 0, `④ 桥面 × 设备重叠 ${v.area}㎡ = 0(改道 + F-19 灯架北移;非零即须重登基线)`);
  ok(v.hits.length === 0, `④ 命中条数 ${v.hits.length} = 0(桥④ 不再有"登记例外")`);
  const cornerHit = v.hits.filter((h) => /^corner@/.test(h.shape)).reduce((s2, h) => s2 + h.area, 0);
  ok(cornerHit === 0, `④ 两处折点锥辊扇环贡献 ${cornerHit.toFixed(3)}㎡ = 0((5.6,29.73) 与 (5.6,24.6) 周边净空)`);
  const gs = new Set(v.hits.map((h) => h.g));
  ok(!gs.has('钢化玻璃均质炉'), '④ 与「钢化玻璃均质炉」零重叠(U-18a 北迁 13.5m 的直接效果)');
  ok(!gs.has('夹胶线清洗干燥机') && !gs.has('夹胶线合片室'),
    `④ 清洗机与合片室贡献归零(改道前 5.414 + 0.418㎡;现命中组 = ${[...gs].join('/') || '无'})`);

  // 构件级与盒级是**两条独立判据**,且各用"改前位置"做反向自证 —— 归零不能是恒真。
  //   立柱位置按产品侧规格反解:span 2.9 → 立柱中心 x = ±(1.45−0.05);post 0.10×0.10;
  //   平面 z = pos.z + inspectLight.z(不写第二套字面量)。
  const legX = DOWNTABLE.pos.x + (DOWNTABLE.inspectLight.span / 2 - 0.05);
  const zNow = DOWNTABLE.pos.z + DOWNTABLE.inspectLight.z;
  const legAt = (z) => ({ g: '钢化线下片台', p: '门架+X立柱(构件级复算)', x1: legX - 0.05, x2: legX + 0.05, z1: z - 0.05, z2: z + 0.05, y1: 0, y2: 2.5 });
  const shapes = deckShapes(byId('bridge-temp-lam'));
  const legArea = (z) => shapes.map((s) => hit(s, legAt(z))).filter(Boolean).reduce((s2, h) => s2 + h.area, 0);
  ok(near(legArea(zNow), 0, 1e-9),
    `④ 构件级:门架 +X 立柱(0.10×0.10 @x=${legX.toFixed(2)}, z=${zNow.toFixed(2)})与桥面重叠 ${legArea(zNow).toFixed(4)}㎡ = 0(F-19 已修)`);
  ok(near(legArea(zNow + 0.52), 0.0100, 0.002),
    `④ 反向自证(构件级):立柱退回改前 z=${(zNow + 0.52).toFixed(2)} → 重新穿过北侧槽钢侧梁 ${legArea(zNow + 0.52).toFixed(4)}㎡ ≈ 0.010(归零来自位移,不是判据失效)`);
  // 盒级反向自证:把门架组盒退回改前登记值(28.71..28.97)→ 0.246 必须复现
  const gBox = BOXES.find((b) => b.p === '出片质检检查灯(门架+灯管)');
  ok(gBox && near(gBox.z2, zNow + 0.05, 0.005),
    `④ 夹具组盒 z2 = ${gBox && gBox.z2} = pos.z + inspectLight.z + 0.05(${(zNow + 0.05).toFixed(2)};与产品侧事实源联动,写死第二套数字即报红)`);
  const oldGantry = { g: '钢化线下片台', p: '出片质检检查灯(门架+灯管)', x1: -1.45, x2: 1.45, z1: 28.71, z2: 28.97, y1: 0, y2: 2.5 };
  const withOld = BOXES.map((b) => (b.p === '出片质检检查灯(门架+灯管)' ? oldGantry : b));
  const vOldBox = verdict(byId('bridge-temp-lam'), withOld);
  ok(near(vOldBox.area, 0.246, 0.03),
    `④ 反向自证(盒级):组盒退回改前 28.71..28.97 → 重叠回到 ${vOldBox.area}㎡ ≈ 0.246±0.03(0.246 不是凭空消失)`);
  // 净距 + "灯还有用"两条:证明修法是"北移恰好够、且没把质检功能挪没",不是随便挪走
  const firstSeg = shapes.filter((s) => s.kind === 'seg')[0];
  const deckNorth = Math.min(...firstSeg.poly.map((p) => p[1]));
  const postSouth = zNow + 0.05;
  ok(near(deckNorth - postSouth, 0.35, 0.01),
    `④ 净距:立柱南面 ${postSouth.toFixed(2)} 距桥面北沿 ${deckNorth.toFixed(2)} = ${(deckNorth - postSouth).toFixed(2)}m(≥0.30 施工/检修余量)`);
  const stopWorld = DOWNTABLE.pos.z + DOWNTABLE.stop.z;
  ok(postSouth < stopWorld - 0.10,
    `④ 立柱南面 ${postSouth.toFixed(2)} 在挡块 ${stopWorld.toFixed(2)} 内侧 ${(stopWorld - postSouth).toFixed(2)}m(北移有上界:不得压挡块)`);
  const tubeZ = zNow - 0.15;
  ok(tubeZ > stopWorld - DOWNTABLE.glass.len && tubeZ < stopWorld,
    `④ 灯管 z ${tubeZ.toFixed(2)} 仍落在玻璃停位 ${stopWorld.toFixed(2)} 上游 ${DOWNTABLE.glass.len}m 的检视带内(修法不是"挪到没用的地方")`);
  // F-19 附带复核:灯架由「台端外」移到「台身上方」后,新增两个可动/相邻对象的判据
  //   ① **运动构件**:卸片机械手悬臂摆动半径 2.5m,此前判据集里根本没有它(夹具只有静态件盒);
  //      用**确定性摆角扫掠**(−0.35..1.0 rad × 3 个升降位)量世界 AABB,不得扫到灯架;
  //   ② **相邻固定件**:立柱与台体侧板之间必须有装配间隙(改前在台端外,不存在这个问题);
  //   ③ **组包络非手填**:整机多相位 z 上界必须等于登记值(否则 28.80 只是我写的一个数)。
  {
    const scene = new THREE.Scene();
    const dev = createDownTable(scene);
    dev.root.updateWorldMatrix(true, true);
    let zSwing = -1e9;
    for (let a = -0.35; a <= 1.0001; a += 0.03) {
      for (const liftY of [0, -0.5, -1.0]) {
        dev.joints.arm.rotation.y = a;
        dev.joints.lift.position.y = liftY;
        dev.root.updateWorldMatrix(true, true);
        zSwing = Math.max(zSwing, new THREE.Box3().setFromObject(dev.joints.arm).max.z);
      }
    }
    ok(gBox && gBox.z1 - zSwing >= 0.30,
      `④a 卸片机械手摆扫 z 上界 ${zSwing.toFixed(2)} 距灯架盒北沿 ${gBox && gBox.z1.toFixed(2)} = ${(gBox ? gBox.z1 - zSwing : NaN).toFixed(2)}m ≥ 0.30(可动件不得扫到灯架)`);
    const body = BOXES.find((b) => b.g === '钢化线下片台' && b.p === '下片台机身');
    // 立柱按产品侧规格派生(±legX ∓ 半柱宽),两侧都要与台体侧板留装配间隙
    const postIn = [legX - 0.05 - body.x2, body.x1 - (-legX + 0.05)];
    ok(body && Math.min(...postIn) >= 0.04,
      `④b 立柱内侧面到台体侧板间隙 ±X = ${postIn.map((v) => v.toFixed(2)).join(' / ')}m ≥ 0.04(不压台体,改前在台端外无此约束)`);
    let zDev = -1e9;
    for (let a = -0.35; a <= 1.0001; a += 0.10) {
      dev.joints.arm.rotation.y = a;
      dev.root.updateWorldMatrix(true, true);
      zDev = Math.max(zDev, new THREE.Box3().setFromObject(dev.root).max.z);
    }
    const envZ2 = FIX.groupEnvelopes.unions['钢化线下片台'].z2;
    ok(Math.abs(zDev - envZ2) <= 0.02,
      `④c 整机多相位 z 上界 ${zDev.toFixed(2)} = 组包络登记 ${envZ2}(包络随产品侧联动,不是手填的数)`);
  }
  // 口径局限(M2 P2-4):把立柱作为**同组**构件登记进夹具会被 selectBoxes 的包含去冗吞掉
  //   (横跨全宽的组盒包含它)⇒ 这类"组内单件"只能靠上面的构件级旁路表达。
  ok(selectBoxes([...BOXES, legAt(zNow)]).length === BOXES.length,
    `④ 口径局限已写死:把 +X 立柱作为同组构件登记进夹具会被包含去冗吞掉(${BOXES.length} → ${selectBoxes([...BOXES, legAt(zNow)]).length}),故 §5 必须保留构件级旁路`);
}

console.log('§6 反向自证:改回旧折线 / 放大桥宽,判据必须报红');
{
  // ⑥-1 桥① 旧折线(-19,2.2)/(-39.3,2.2)/(-39.3,4):穿磨边线北侧上罩 + 下片台机械手
  const old1 = { ...byId('bridge-cut-edge'), points: [{ x: -19.0, z: -12.0 }, { x: -19.0, z: 2.2 }, { x: -39.3, z: 2.2 }, { x: -39.3, z: 4.0 }] };
  const v1 = verdict(old1, BOXES);
  ok(v1.area > 1.0, `⑥ 旧桥① 重叠 ${v1.area}㎡ > 1.0㎡ → 必被判据拒绝(最大命中 ${v1.worst && v1.worst.g}/${v1.worst && v1.worst.p})`);
  ok(v1.hits.some((h) => h.g === '磨边联线自动下片台'), '⑥ 旧桥① 命中「磨边联线自动下片台」(立柱从接驳盘中心穿出)');

  // ⑥-2 桥② 旧折线:起点段压机身 10㎡、终点段横插上片台
  const old2 = { ...byId('bridge-edge-temp'), points: [{ x: -18.9, z: 4.0 }, { x: -18.9, z: -8.75 }, { x: 0, z: -8.75 }] };
  const v2 = verdict(old2, BOXES);
  ok(v2.area > 5.0, `⑥ 旧桥② 重叠 ${v2.area}㎡ > 5.0㎡ → 必被判据拒绝`);
  ok(v2.hits.some((h) => h.g === '钢化线上片台'), '⑥ 旧桥② 命中「钢化线上片台」(横切台体 3.1m)');

  // ⑥-3 桥③ 旧折线:压立式清洗段北缘、终点插除膜机机身
  const old3 = { ...byId('bridge-temp-ig'), points: [{ x: 0, z: 29.3 }, { x: -51.5, z: 29.3 }, { x: -51.5, z: 26.0 }] };
  const v3 = verdict(old3, BOXES);
  ok(v3.area > 2.0, `⑥ 旧桥③ 重叠 ${v3.area}㎡ > 2.0㎡ → 必被判据拒绝`);
  ok(v3.hits.some((h) => h.g === 'Low-E 除膜机'), '⑥ 旧桥③ 命中「Low-E 除膜机」(桥面插进机身 1.5m)');

  // ⑥-4 转弯段加宽（U-19-B2 换据后转角是固定规格锥辊组，与"桥宽"解耦，故改测转弯外伸）
  const wideTurn = coneTurnGeometry({ turnWidth: 2.60 });
  const v4 = verdict(byId('bridge-temp-ig'), BOXES, { turn: wideTurn });
  ok(v4.area > 0, `⑥ 转弯段 1.30→2.60m（R_out ${wideTurn.R_out.toFixed(2)}m）→ 重叠 ${v4.area}㎡ > 0，判据对"转弯外伸"敏感`);

  // ⑥-5 基准表不得为空(恒真判据自证)
  ok(verdict(byId('bridge-temp-lam'), []).area === 0, '⑥ 空基准 → 判据恒 0(说明 §5 的有效性来自基准本身)');
  // F-19 后桥④ 真的零重叠(改前用桥④ 当"非空基准必报干涉"的证人)⇒ 改为**注入式**:向桥④
  //   首段中点放一个 1×1m 的构件盒,判据必须报出 ≈1.0㎡,证明 §5 的 0 不是恒真。
  {
    const p0 = byId('bridge-temp-lam').points[0];
    const p1 = byId('bridge-temp-lam').points[1];
    const probe = { g: '注入探针', p: '注入探针', x1: (p0.x + p1.x) / 2 - 0.5, x2: (p0.x + p1.x) / 2 + 0.5, z1: (p0.z + p1.z) / 2 - 0.5, z2: (p0.z + p1.z) / 2 + 0.5, y1: 0.8, y2: 1.2 };
    const vInj = verdict(byId('bridge-temp-lam'), selectBoxes([...BOXES, probe]));
    ok(vInj.area > 0.9, `⑥ 向桥④ 首段中点注入 1×1m 构件盒 → 重叠 ${vInj.area}㎡ > 0.9(§5 的 0 不是恒真)`);
  }
}

console.log('§7 接线与配置一致性(改道必须同时落到智能连线层)');
{
  // SMARTLINE 腿②③④⑤ 必须与桥①②③④ 逐点一致(否则地面连线与物理桥分叉)
  //   M2 收口(2026-12-03):改前只覆盖 ①②③,桥④ 改道后 ⑤ 腿漏检 —— 现在是 4 对 4 全覆盖。
  const legOf = (i) => (BRIDGES[i].points || []).map((p) => `${p.x},${p.z}`);
  const src = readFileSync(new URL('../src/config/factory-layout.js', import.meta.url), 'utf8');
  const smart = src.slice(src.indexOf('export const SMARTLINE'));
  for (const [i, name] of [[0, '②'], [1, '③'], [2, '④'], [3, '⑤']]) {
    const points = legOf(i);
    const legLine = `[ { x: ${points.map((s) => s.split(',')[0]).join(', z: ')}`; // 仅作提示
    let allIn = true;
    for (const s of points) {
      const [x, z] = s.split(',');
      // 允许 -19 / -19.0 两种写法
      const re = new RegExp(`\\{\\s*x:\\s*${Number(x)},\\s*z:\\s*${Number(z)}\\s*\\}`);
      if (!re.test(smart)) allIn = false;
    }
    ok(allIn, `⑦ 智能连线腿${name} 含桥${['①', '②', '③', '④'][i]} 的全部 ${points.length} 个折点(地面连线随桥改道)`);
    void legLine;
  }
  // 汇流排片台已北移让出桥②东行段
  ok(/id: 'merge-temp'[\s\S]{0,400}?z: -13\.2/.test(src), '⑦ 汇流排片台 pos.z = -13.2(让出桥②东行段 z=-10.9 桥面)');
  // 跨线转运路径与桥①逐点一致(前 5 点)
  const sim = readFileSync(new URL('../src/config/simulation-config.js', import.meta.url), 'utf8');
  const cutEdge = sim.slice(sim.indexOf("id: 'cut-edge'"), sim.indexOf("id: 'edge-temp'"));
  let allIn2 = true;
  for (const p of byId('bridge-cut-edge').points) {
    const re = new RegExp(`\\{\\s*x:\\s*${p.x}(?:\\.0)?,\\s*z:\\s*${p.z}(?:\\.0)?\\s*\\}`);
    if (!re.test(cutEdge)) allIn2 = false;
  }
  ok(allIn2, '⑦ 跨线转运 cut-edge 的折点与桥①逐点一致(原为 S1 之前的旧值 -26.8)');
}

console.log('§7b 依赖卫生：本库必须保持"零 THREE / 零 DOM"（M2 F-09）');
{
  const src = readFileSync(new URL('./_lib/bridge-avoid.mjs', import.meta.url), 'utf8');
  ok(!/from 'three|from "three/.test(src), '⑦b bridge-avoid.mjs 不引入 three（改前误加 CONVEYOR_SPEC 依赖 → 模块链被迫加载 three）');
  ok(!src.includes("factory/equipment/"), '⑦b bridge-avoid.mjs 不反向依赖设备建模层（只允许 src/sim 的纯几何）');
  ok(src.includes("src/sim/turn-cone-roller.js"), '⑦b 唯一外部依赖是 turn-cone-roller（零 THREE 纯几何事实源）');
}

console.log('§8 足迹口径订正与虚报自证（U-19-B2：折点必须是锥辊扇环，不是 0.88m 圆盘）');
{
  // 换据背景（2026-11-28）：U-19-B 把折点从「扇形接驳盘 + 万向球」换成 13 根锥辊扇环后，
  //   真实铺面外伸到 R_out = 1.55m，而本守卫仍用「桥宽/2 + 0.08 = 0.88m 圆盘」近似旧接盘
  //   （注释还引用已删除的 CONVEYOR_SPEC.cornerRadiusExtra）—— 判据与模型不是同一个东西。
  //   ⚠ 如实登记：红队 R-06 把该缺陷定性为"对 1.55m 扇环零覆盖（恒绿盲区）"，**实测不成立**：
  //   折点到转弯中心只有 1.273m，0.88m 圆盘正好把整个扇环盖住（下方 100% 覆盖断言）。
  //   真问题是 ① 口径漂移（判据比模型虚大一圈）② 折点外侧缺口虚报（圆盘盖住了根本没有
  //   铺面的区域，桥④因此多报 2.49−1.28 = 1.21 ㎡）③ 一旦转弯段或 R_c 变更，圆盘立刻
  //   变成真盲区 —— 故换据 + 用"转弯加宽必红"（§6-4）守住敏感性。
  const near = (x, y, tol = 1e-9) => Math.abs(x - y) <= tol;
  const geo = coneTurnGeometry();
  const shapes = deckShapes(byId('bridge-temp-ig'));
  const corners = shapes.filter((s) => s.kind === 'corner');
  const segs = shapes.filter((s) => s.kind === 'seg');
  const halfPi = Math.PI / 2;
  ok(corners.length === 3, `⑧ 桥③ 折点足迹 ${corners.length} 个 = 折点数 3（每折点 1 个扇环）`);
  // F-10：结构最外缘由规格**独立复算**（不得直接抄实现里的 footExtra）——侧梁半宽 vs 护栏偏移+半截面
  const footExtra = Math.max(CONE_TURN_SPEC.frameWidth / 2, CONE_TURN_SPEC.railOffset + CONE_TURN_SPEC.railSection / 2);
  ok(near(footExtra, geo.footExtra) && near(geo.footR_in, geo.R_in - footExtra) && near(geo.footR_out, geo.R_out + footExtra),
    `⑧ footExtra ${geo.footExtra}m = max(侧梁半宽 ${(CONE_TURN_SPEC.frameWidth / 2).toFixed(3)}, 护栏 ${(CONE_TURN_SPEC.railOffset + CONE_TURN_SPEC.railSection / 2).toFixed(4)}) 与规格独立复算一致`);
  ok(corners.every((c) => near(c.rIn, geo.footR_in) && near(c.rOut, geo.footR_out)),
    `⑧ 扇环足迹 ${geo.footR_in}..${geo.footR_out}m = 结构最外缘（F-10；改前只到辊环 ${geo.R_in}..${geo.R_out}）`);
  ok(corners.every((c) => c.rIn <= geo.R_in - 1e-9 && c.rOut >= geo.R_out + 1e-9 && c.rollerRIn === geo.R_in && c.rollerROut === geo.R_out),
    '⑧ 足迹完整包住辊环（内侧 ≤ R_in、外侧 ≥ R_out），且辊环半径仍单独保留供口径核对');
  ok(corners.every((c) => near(Math.abs(c.sweep), halfPi)), '⑧ 张角 = 两段切点夹角 90°');
  ok(corners.every((c) => Number.isFinite(c.Q.x) && Number.isFinite(c.Q.z)), '⑧ 转弯中心可解析（turnCenter 联立解，非角平分线近似）');

  // ---- F-10 结构覆盖：实测边界 + 「已登记缺口」（2026-11-29 M2 收口后换据）----
  //   ⚠ 红队报告 docs/2026-11-29-0313-M2-独立证伪复核.md 复算确认，上一版此处有两条**算术恒真**：
  //     ① R1「结构外缘外 0.08m 无铺面」探针按 footR_out+0.08±0.03 取点，与同源多边形最大半径
  //        footR_out 恒不相交 → 永远 0 ㎡（实跑 +0.03..+0.08 全绿），且上一行 near(c.rOut, footR_out)
  //        已强制相等；它宣称防的"整盘"实际由 §5 折点锁（圆盘 3.682 vs 1.70±0.03）抓。
  //     ② R4「退回辊环口径必漏」同理（探针半径 > 辊环半径 ⇒ 交集恒空），不是"非恒真"的证据。
  //     ③ R2 缺内侧下界 → footR_in 填到 0（实心扇形 20.433 ㎡）仍全绿。
  //   现改为：绝对界限（独立于内部一致性）+ 规格注入敏感性（真变异体）+ 内侧下界；
  //   并把"足迹并不覆盖切点接缝件"这一事实**逐组登记**（R3：外弧 72 顶点越外、内弧 48 入孔）。
  {
    const c0b = corners[0];
    const mid = c0b.a0 + c0b.sweep / 2;
    const atR = (r, half) => ({
      g: '虚拟设备', p: `结构探针@${r.toFixed(4)}`,
      x1: c0b.Q.x + Math.cos(mid) * r - half, x2: c0b.Q.x + Math.cos(mid) * r + half,
      z1: c0b.Q.z + Math.sin(mid) * r - half, z2: c0b.Q.z + Math.sin(mid) * r + half,
      y1: 0.80, y2: 1.20,
    });
    const railOutR = geo.R_out + CONE_TURN_SPEC.railOffset;                       // 1.65
    const railInR = geo.R_in - CONE_TURN_SPEC.railOffset;                        // 0.15
    const beamOutR = geo.R_out + CONE_TURN_SPEC.frameWidth / 2;                  // 1.60
    const pOutRail = hit(c0b, atR(railOutR, 0.05));
    const pInRail = hit(c0b, atR(railInR, 0.04));
    const pBeam = hit(c0b, atR(beamOutR, 0.03));
    ok(pOutRail && pOutRail.area > 0.002 && pInRail && pInRail.area > 0.002 && pBeam && pBeam.area > 0.002,
      `⑧ 侧梁与弧护栏**名义**外缘落在足迹内：外弧 @${railOutR.toFixed(2)}m ${pOutRail ? pOutRail.area.toFixed(3) : 0}㎡ / 内弧 @${railInR.toFixed(2)}m ${pInRail ? pInRail.area.toFixed(3) : 0}㎡ / 外侧梁 @${beamOutR.toFixed(2)}m ${pBeam ? pBeam.area.toFixed(3) : 0}㎡（切点接缝件不在内，见下方登记）`);

    // 绝对界限（R1）：footExtra 的物理天花板 = 护栏偏移 100 + 半截面 22.5 = 122.5mm，上界放到 150mm
    //   留 27.5mm 余量；下界取"两分支中的较小者"（护栏归零时回落到侧梁半宽）。
    const floorExtra = Math.min(CONE_TURN_SPEC.frameWidth / 2, CONE_TURN_SPEC.railOffset + CONE_TURN_SPEC.railSection / 2);
    ok(geo.footExtra <= 0.15 && geo.footExtra >= floorExtra - 1e-9,
      `⑧ footExtra ${geo.footExtra}m ∈ [${floorExtra.toFixed(4)}, 0.15]（绝对界限，不依赖实现自洽）`);

    // 内侧下界（R2）：足迹是"环带"，内半径不得小于规格值；把 footR_in 填到 0 必须被拒
    // 谓词抽出来共用：同一断言对真实现必须过、对变异体（内半径填到 0）必须拒
    const ringOk = (cs) => cs.every((c) => c.rIn >= geo.footR_in - 1e-9) && geo.footR_in >= 0.10;
    ok(ringOk(corners), `⑧ 折点足迹内半径 ${geo.footR_in}m：全部 ≥ 规格值且 ≥ 0.10（防"实心扇形"填到 0，R2）`);
    const filledTurn = { ...geo, footR_in: 0 };
    const filled = deckShapes(byId('bridge-temp-ig'), { turn: filledTurn }).filter((s2) => s2.kind === 'corner');
    ok(filled.length > 0 && !ringOk(filled),
      `⑧ 反向自证（同一谓词跑变异体）：内半径强制填到 ${filled[0].rIn}m → 上述环带判据必须拒绝（实测 ${ringOk(filled) ? '误判通过' : '正确拒绝'}）`);

    // 规格注入敏感性（R1/R4 换据）：把护栏从规格里抽掉（railOffset→0、截面→1mm、侧梁→1mm），
    //   同一组探针必须**全部漏报** —— 这证明正向判据跟随规格，而不是跟随任何内部常数。
    const bare = coneTurnGeometry({ railOffset: 0, railSection: 0.001, frameWidth: 0.001 });
    const bareC = deckShapes(byId('bridge-temp-ig'), { turn: bare }).filter((s2) => s2.kind === 'corner')[0];
    const bOut = hit(bareC, atR(railOutR, 0.05));
    const bBeam = hit(bareC, atR(beamOutR, 0.03));
    ok((!bOut || bOut.area < 1e-6) && (!bBeam || bBeam.area < 1e-6),
      `⑧ 规格注入敏感性：抽掉护栏/侧梁（footExtra=${bare.footExtra}）后同一组探针漏报（${bOut ? bOut.area.toFixed(3) : 0} / ${bBeam ? bBeam.area.toFixed(3) : 0} ㎡）→ 正向判据可证伪`);

    // frameWidth 分支有效性（R5）：护栏归零时 footExtra 必须回落到侧梁半宽（否则 frameWidth 是死参数）
    ok(near(coneTurnGeometry({ railOffset: 0 }).footExtra, CONE_TURN_SPEC.frameWidth / 2),
      `⑧ 护栏偏移归零 → footExtra 回落到侧梁半宽 ${(CONE_TURN_SPEC.frameWidth / 2).toFixed(3)}m（max 的两条分支都活着，R5）`);

    // 接缝件越界量登记（R3）：足迹**不覆盖**切向短杆与内直段接缝杆 —— 这是事实，不是缺陷掩盖；
    //   登记后任何几何变化导致越界量增大即报红（"未登记即红"）。
    const over = [];
    for (const def of BRIDGES) {
      const scene = new THREE.Scene();
      const { root, stats } = createConveyorBridge(scene, def);
      root.updateWorldMatrix(true, true);
      const cd = stats().cornerDetail;
      root.traverse((o) => {
        if (!o.isMesh || !/转角护栏/.test(o.name || '')) return;
        const ci = Number((/#(\d+)$/.exec(o.name) || [])[1]) - 1;
        const Q = cd[ci] && cd[ci].Q; if (!Q) return;
        const outer = /外/.test(o.name);
        const pos = o.geometry.attributes.position; const v = new THREE.Vector3();
        let hi = 0; let lo = 0; let maxR = 0; let minR = Infinity;
        for (let k = 0; k < pos.count; k += 1) {
          v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
          const r = Math.hypot(v.x - Q.x, v.z - Q.z);
          maxR = Math.max(maxR, r); minR = Math.min(minR, r);
          if (r > geo.footR_out + 0.005) hi += 1;
          if (r < geo.footR_in - 0.005) lo += 1;
        }
        over.push({ key: `${def.id}/#${ci + 1}`, outer, hi, lo, maxR: +maxR.toFixed(4), minR: +minR.toFixed(4) });
      });
    }
    const OUT = over.filter((o) => o.outer);
    const INN = over.filter((o) => !o.outer);
    ok(over.length === 22 && OUT.length === 11 && INN.length === 11,
      `⑧ 接缝件越界登记覆盖 ${over.length} 组转角护栏 = 11 折点 × 2（外 ${OUT.length} / 内 ${INN.length};U-18b 桥④ 折点 1→2）`);
    ok(OUT.every((o) => o.hi === 72 && o.lo === 0 && o.maxR <= 1.8305),
      `⑧ 外弧护栏每折点越出足迹 **72** 顶点（最远 r=${OUT[0].maxR}m ≤ 1.8305 = 切向短杆外角）—— 足迹不覆盖接缝件，已登记(R3)`);
    ok(INN.every((o) => o.lo === 48 && o.hi === 0 && o.minR >= 0.0224),
      `⑧ 内弧护栏每折点 **48** 顶点落进内孔（最内 r=${INN[0].minR}m ≥ 0.0224，因内直段护栏 |R_c−sideOff|=0）—— 已登记(R3)`);
  }
  // 直段在切点收尾：两端各退让 d = R_c·tan(45°) = 0.90m（首/末段只在一端退让）
  const dTrim = geo.R_c * Math.tan(halfPi / 2);
  ok(segs.every((s0, i) => (i === 0 || near(s0.trimA, dTrim))), `⑧ 直段前端退让 ${dTrim.toFixed(2)}m（首段除外，与建模一致）`);
  ok(segs.every((s0, i) => (i === segs.length - 1 || near(s0.trimB, dTrim))), `⑧ 直段后端退让 ${dTrim.toFixed(2)}m（末段除外，与建模一致）`);

  // 差集实测：扇环是不是落在旧足迹（全段 + 0.88m 圆盘）之外？
  //   网格采样（每折点 ~4.4 万格）→ 旧足迹外面积必须 = 0（证明"盲区"定性不成立，旧口径偏保守）
  {
    const inPoly = (poly, x, z) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0]; const zi = poly[i][1]; const xj = poly[j][0]; const zj = poly[j][1];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      return inside;
    };
    const fold = byId('bridge-temp-ig').points[1];
    const olds = [];
    const pts0 = byId('bridge-temp-ig').points;
    const hw = (byId('bridge-temp-ig').width ?? 1.6) / 2 + 0.13;
    for (const s0 of segs) {
      // 旧口径 = 未收尾的整段
      const a = pts0[s0.i]; const b = pts0[s0.i + 1];
      const dx = b.x - a.x; const dz = b.z - a.z; const L = Math.hypot(dx, dz);
      const nx = -dz / L; const nz = dx / L;
      olds.push([[a.x + nx * hw, a.z + nz * hw], [b.x + nx * hw, b.z + nz * hw], [b.x - nx * hw, b.z - nz * hw], [a.x - nx * hw, a.z - nz * hw]]);
    }
    const disc = [];
    for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2; disc.push([fold.x + Math.cos(t) * 0.88, fold.z + Math.sin(t) * 0.88]); }
    olds.push(disc);
    const c0 = corners[0];
    const N = 200;
    const xs = c0.poly.map((p) => p[0]); const zs = c0.poly.map((p) => p[1]);
    const x1 = Math.min(...xs); const x2 = Math.max(...xs); const z1 = Math.min(...zs); const z2 = Math.max(...zs);
    const cell = ((x2 - x1) * (z2 - z1)) / ((N + 1) * (N + 1));
    let inSect = 0; let out = 0;
    for (let a = 0; a <= N; a++) {
      for (let b = 0; b <= N; b++) {
        const x = x1 + ((x2 - x1) * a) / N; const z = z1 + ((z2 - z1) * b) / N;
        if (!inPoly(c0.poly, x, z)) continue;
        inSect += 1;
        if (!olds.some((op) => inPoly(op, x, z))) out += 1;
      }
    }
    ok(inSect > 1000 && out === 0, `⑧ 扇环内有 ${inSect} 格采样全部落在旧足迹内（旧口径在折点区是保守超集，"零覆盖盲区"定性不成立；在外 ${(out * cell).toFixed(4)} ㎡）`);
  }

  // 虚报自证：折点外侧（沿角平分线半径 1.85m 处，扇环/护栏足迹之外、两段矩形之外）的构件
  //   旧圆盘必然虚报（P 距转弯中心仅 1.273m，0.88m 盘外伸到 2.153m），新足迹必须报 0（该处无铺面）
  //   ⚠ 2026-11-29 F-10 随口径订正：改前取 1.75m，足迹外扩到 1.6725m 后该点被"护栏外缘那一圈"盖住
  //     （0.018 ㎡ 属真实结构，不再是虚报）→ 探针外移到 1.85m（1.70..2.00m，整段在足迹外）。
  const c0 = corners[0];
  const fold = byId('bridge-temp-ig').points[1];
  const bis = Math.atan2(fold.z - c0.Q.z, fold.x - c0.Q.x);
  const notchAt = (r) => ({
    g: '虚拟设备', p: '折点外侧缺口',
    x1: c0.Q.x + Math.cos(bis) * r - 0.15, x2: c0.Q.x + Math.cos(bis) * r + 0.15,
    z1: c0.Q.z + Math.sin(bis) * r - 0.15, z2: c0.Q.z + Math.sin(bis) * r + 0.15,
    y1: 0.80, y2: 1.20,
  });
  const legacy = {
    kind: 'corner', ux: 1, uz: 0,
    poly: (() => { const o = []; for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2; o.push([fold.x + Math.cos(t) * 0.88, fold.z + Math.sin(t) * 0.88]); } return o; })(),
  };
  const probe = notchAt(1.85);
  const hitNew = hit(c0, probe);
  const hitOld = hit(legacy, probe);
  ok((hitNew ? hitNew.area : 0) < 0.005 && hitOld && hitOld.area > 0.05,
    `⑧ 折点外侧缺口（半径 1.85m）：扇环 ${hitNew ? hitNew.area.toFixed(3) : 0} ㎡ / 旧圆盘 ${hitOld ? hitOld.area.toFixed(3) : 0} ㎡ → 旧口径在无铺面处虚报（桥④多报 1.21 ㎡ 的来源）`);
  // 扇环必须自己抓到真实辊道面上的构件（否则"虚报归零"会退化成"恒 0 假通过"）
  const onDeck = notchAt(0);
  const onSect = { ...probe, x1: c0.Q.x + Math.cos(c0.a0 + c0.sweep / 2) * 1.30 - 0.15, x2: c0.Q.x + Math.cos(c0.a0 + c0.sweep / 2) * 1.30 + 0.15, z1: c0.Q.z + Math.sin(c0.a0 + c0.sweep / 2) * 1.30 - 0.15, z2: c0.Q.z + Math.sin(c0.a0 + c0.sweep / 2) * 1.30 + 0.15 };
  const hitOnSect = hit(c0, onSect);
  ok(hitOnSect && hitOnSect.area > 0.05, `⑧ 扇环在半径 1.30m 处的构件仍被抓到（重叠 ${hitOnSect ? hitOnSect.area.toFixed(3) : 0} ㎡ > 0.05，排除恒 0 假通过）`);
  void onDeck;
}

console.log('§9 夹具判据语义与组包络自检(F-07:合批后不得退化为恒真包含)');
{
  // 背景(2026-11-28 F-07)：P-26 把部分设备并入 joint 合批后，子件包围盒退化为"合批桶盒"
  //   （名字变 Mesh、盒跨整组）。探针 ③ 原先用「静态件盒 ⊆ 整组并集盒」兜底 —— 对均质炉 4 件
  //   恒真（漂移 2.28~8.68m 仍判未漂移），而这 4 件正是桥④ 唯一干涉源 ⇒ 桥④ 的 ②③ 同时失去
  //   oracle 能力。现改为每件显式声明 judge 语义，并由本段锁死"语义完备 + 包络非退化"。
  const SEM = FIX.judgeSemantics || {};
  ok(['box', 'envelope', 'group'].every((k) => typeof SEM[k] === 'string'),
    '⑨ judgeSemantics 三态(box/envelope/group)说明齐备(判据可自查口径)');

  // ① 语义取值合法 + 具名清单锁定(改语义必须同步本清单,防止"悄悄把一条改成 group 让它恒真")
  const LEGAL = new Set(['box', 'envelope', 'group']);
  ok(FIX.boxes.every((b) => b.judge === undefined || LEGAL.has(b.judge)), '⑨ 全部判别值 ∈ {box, envelope, group}');
  const NONBOX = FIX.boxes.filter((b) => b.judge && b.judge !== 'box').map((b) => `${b.g}/${b.p}=${b.judge}`).sort();
  const EXPECT_NONBOX = [
    '铝框折弯机/定尺挡料机构=envelope',
    '钢化玻璃均质炉/检修爬梯(固定)=group',
    '钢化玻璃均质炉/均质炉炉体(集装箱式)=group',
    '钢化玻璃均质炉/电动平移炉门(端头)=envelope',
    '钢化玻璃均质炉/玻璃装载车(轨道进出)=envelope',
    '自动打胶机/打胶龙门(沿X平移)=envelope',
  ].sort();
  ok(JSON.stringify(NONBOX) === JSON.stringify(EXPECT_NONBOX),
    `⑨ 非 box 判据恰好 6 条且逐条锁定(实得 ${NONBOX.length} 条：${NONBOX.map((s) => s.split('/')[1]).join('、')})`);

  // ② 组包络必须覆盖夹具里出现过的每一个组(新设备不登记 = 报红,不许静默放行)
  const groups = [...new Set(FIX.boxes.map((b) => b.g))];
  const unions = (FIX.groupEnvelopes && FIX.groupEnvelopes.unions) || {};
  const missing = groups.filter((g) => !unions[g]);
  ok(groups.length === 29 && missing.length === 0,
    `⑨ groupEnvelopes 覆盖全部 ${groups.length} 个构件组${missing.length ? `(缺 ${missing.join('、')})` : '(29/29)'}`);
  ok(/^2026-11-28/.test(FIX.groupEnvelopes.measuredAt), `⑨ 组包络量取日期可追溯(${FIX.groupEnvelopes.measuredAt})`);

  // ③ 包络非退化：必须含住本组全部件盒(±0.05)，且每侧外扩 ≤5m
  //    —— 下界防"包络比件还小"（判据必红/无意义），上界防"包络画到全厂"（判据恒真）
  const partUnion = (g) => {
    const u = { x1: Infinity, x2: -Infinity, z1: Infinity, z2: -Infinity };
    for (const b of FIX.boxes.filter((b) => b.g === g)) { u.x1 = Math.min(u.x1, b.x1); u.x2 = Math.max(u.x2, b.x2); u.z1 = Math.min(u.z1, b.z1); u.z2 = Math.max(u.z2, b.z2); }
    return u;
  };
  const bad = [];
  for (const g of groups) {
    const u = unions[g]; const p = partUnion(g);
    if (u.x1 > p.x1 + 0.05 || u.x2 < p.x2 - 0.05 || u.z1 > p.z1 + 0.05 || u.z2 < p.z2 - 0.05) bad.push(`${g}(不含住件盒)`);
  }
  ok(bad.length === 0, `⑨ 29 组包络均含住本组件盒(下界防"包络比件还小")${bad.length ? `;异常 ${bad.join('、')}` : ''}`);

  // ③ 上界锁（2026-11-28 红队 P2-3 复算后补）：登记包络相对「件盒并集」的四边外扩量 `excess`
  //   必须与实测一致 ±0.3 —— 否则把包络四边各放大 4m 也能全绿（group 判据会退化成准恒通）。
  const EX = (FIX.groupEnvelopes && FIX.groupEnvelopes.excess) || {};
  const exBad = [];
  for (const g of groups) {
    const u = unions[g]; const p = partUnion(g); const e = EX[g];
    if (!e) { exBad.push(`${g}(未登记 excess)`); continue; }
    const computed = { x1: p.x1 - u.x1, x2: u.x2 - p.x2, z1: p.z1 - u.z1, z2: u.z2 - p.z2 };
    for (const f of ['x1', 'x2', 'z1', 'z2']) {
      if (Math.abs(computed[f] - e[f]) > 0.3) exBad.push(`${g}.${f} 登记 ${e[f]} vs 实测 ${computed[f].toFixed(2)}`);
    }
  }
  ok(exBad.length === 0, `⑨ 29 组包络的 excess 与实测外扩量逐边一致 ±0.3m（防"包络被悄悄放大成准恒通"）${exBad.length ? `;异常 ${exBad.slice(0, 4).join('、')}` : ''}`);

  // 反向自证：把均质炉包络每边放大 2.5m → excess 锁必须报红（证明上界锁不是恒真）
  {
    const g = '钢化玻璃均质炉';
    const u = unions[g]; const p = partUnion(g); const e = EX[g];
    const widened = { x1: u.x1 - 2.5, x2: u.x2 + 2.5, z1: u.z1 - 2.5, z2: u.z2 + 2.5 };
    const computed = { x1: p.x1 - widened.x1, x2: widened.x2 - p.x2, z1: p.z1 - widened.z1, z2: widened.z2 - p.z2 };
    const caught = ['x1', 'x2', 'z1', 'z2'].some((f) => Math.abs(computed[f] - e[f]) > 0.3);
    ok(caught, '⑨ 反向自证：均质炉包络每边放大 2.5m → excess 锁必须报红(非恒真)');
  }

  // ④ 反向自证：把均质炉包络缩成 1 个点 → 上面的"含住件盒"必须失败（证明该判据不是恒真）
  {
    const g = '钢化玻璃均质炉';
    const shrunk = { x1: 0, x2: 0.1, z1: 0, z2: 0.1 };
    const p = partUnion(g);
    const stillOk = shrunk.x1 <= p.x1 + 0.05 && shrunk.x2 >= p.x2 - 0.05 && shrunk.z1 <= p.z1 + 0.05 && shrunk.z2 >= p.z2 - 0.05;
    ok(!stillOk, '⑨ 反向自证：把均质炉包络缩成点后「含住件盒」判据必须失败(非恒真)');
  }
  // ⑤ 桥④ 与均质炉「零重叠」必须可证伪：把炉体 7 条构件盒整体挪回旧位（z +13.5）→
  //    重叠必须回到 20.42±0.3（U-18a 2026-12-02）。这条替代旧断言「均质炉占比 >55%」——
  //    旧断言在炉子挪走后必然失败，且它只是"责任归属"的旁证；新断言直接把
  //    「北迁 → 归零」这条因果链做成双向可证的（挪回即复现），避免"归零"变成恒真。
  // ⑤ 桥④ 的两条因果链都必须**双向可证**(归零不能是恒真):
  //    (a) U-18b 改道:把点列退回改道前的 3 点 → 重叠必须回到 7.112±0.10 且重新命中清洗机;
  //    (b) U-18a 北迁:把炉体 7 条构件盒整体挪回旧位(z+13.5)→ 重叠必须回到 17.541±0.30。
  //    两条都用**改道后/改道前 × 炉新位/炉旧位**的 2×2 交叉,避免"两个改动互相掩盖"。
  const v4 = verdict(byId('bridge-temp-lam'), BOXES);
  const hstArea = v4.hits.filter((h) => h.g === '钢化玻璃均质炉').reduce((s, h) => s + h.area, 0);
  ok(hstArea === 0, `⑨ 桥④ 干涉量中均质炉贡献 ${hstArea.toFixed(3)}㎡ = 0(U-18a 北迁后与炉体零重叠)`);
  const back = BOXES.map((b) => (b.g === '钢化玻璃均质炉' ? { ...b, z1: b.z1 + 13.5, z2: b.z2 + 13.5 } : b));
  const oldRoute = { ...byId('bridge-temp-lam'), points: [{ x: 0, z: 29.3 }, { x: 11.5, z: 29.3 }, { x: 11.5, z: 24.6 }] };
  const vOld = verdict(oldRoute, BOXES);
  // F-19 后该值整体下移 0.261:旧走法桥面(z 28.37..30.23)与灯架原盒(28.71..28.97)交 0.377㎡、
  //   与灯架新盒(28.19..28.45)只交 0.08m 深 = 0.116㎡ ⇒ 7.112 − 0.261 = 6.851。
  //   为避免"拟合一个总数",下面同时逐源锁定(六个互不重叠来源,可加)。
  ok(Math.abs(vOld.area - 6.851) <= 0.10,
    `⑨ 反向自证(a):点列退回改道前 3 点(新炉位)→ 重叠 ${vOld.area}㎡ ≈ 6.851±0.10(改道不是恒真;较改前 −0.261 = 灯架盒北移)`);
  {
    const DECOMP = [['夹胶线清洗干燥机', '喷淋段与供水回路', 3.182], ['夹胶线清洗干燥机', '清洗机机身', 2.232], ['钢化线下片台', '下片台机身', 0.559], ['夹胶线合片室', '洁净室围护', 0.418], ['钢化线下片台', '出片质检检查灯(门架+灯管)', 0.116], ['钢化线下片台', 'Mesh', 0.344]];
    const bad = DECOMP.filter(([g, p, a]) => {
      const h = vOld.hits.find((x) => x.g === g && x.p === p);
      return !h || Math.abs(h.area - a) > 0.02;
    });
    const sum = DECOMP.reduce((s2, d) => s2 + d[2], 0);
    ok(bad.length === 0 && Math.abs(sum - vOld.area) <= 0.02,
      `⑨ 反向自证(a) 逐源分解:${DECOMP.map((d) => d[2]).join(' + ')} = ${sum.toFixed(3)}㎡ = 实测 ${vOld.area}㎡(${bad.length ? `异常 ${bad.map((d) => d[1]).join('、')}` : '六源互不重叠、无重复计数'})`);
  }
  const washerOld = vOld.hits.filter((h) => h.g === '夹胶线清洗干燥机').reduce((s, h) => s + h.area, 0);
  ok(Math.abs(washerOld - 5.414) <= 0.10,
    `⑨ 反向自证(a):退回后重新命中「夹胶线清洗干燥机」${washerOld.toFixed(3)}㎡ ≈ 5.414(南腿插进机身 1.2m 的原缺陷复现)`);
  const vBack = verdict(oldRoute, back);
  ok(Math.abs(vBack.area - 17.28) <= 0.30,
    `⑨ 反向自证(b):旧走法 + 炉挪回旧位 → ${vBack.area}㎡ ≈ 17.28±0.30(历史 17.541 − 0.261 = 灯架盒北移;差值 10.429㎡ = 炉体/门/车,与 (a) 同源)`);
  ok(vBack.hits.some((h) => h.g === '钢化玻璃均质炉'),
    '⑨ 反向自证(b):挪回旧位后命中「钢化玻璃均质炉」(归零来自位次而非判据失效)');
  // M2 收口(2026-12-03)订正:上一条不是"独立第二 oracle" —— 面积对互不重叠的构件是可加的
  //   (HMI 0.31 + 装载车 0.21 = 0.52),所以它与前两条**同源**。真正有信息量的是
  //   **结构性断言**:新走法即便把炉挪回旧位,也**不再命中炉体**(炉体与桥面在 z 上已无交集),
  //   只有它西侧的 HMI 操作台/装载车两件与桥面搭接。F-19 后门架项已归零(改前 0.246)。
  const vCurBack = verdict(byId('bridge-temp-lam'), back);
  ok(!vCurBack.hits.some((h) => h.p === '均质炉炉体(集装箱式)'),
    `⑨ 交叉项:新走法 + 炉旧位 → 仍**不命中炉体**(只经 HMI 操作台/装载车,合计 ${vCurBack.area}㎡)`);
  ok(Math.abs(vCurBack.area - 0.52) <= 0.06,
    `⑨ 交叉项加性复算:${vCurBack.area}㎡ ≈ 0(门架,F-19 后归零) + 0.31(HMI) + 0.21(装载车) = 0.52±0.06(不是独立 oracle,只验加性无重复计数)`);
}

console.log('§10 桥↔桥:成对判据(改前缺失,M2 P1)+ 分叉口重叠的登记与净增核算');
{
  // 背景(M2 2026-12-03 P1):本守卫此前只判「桥↔设备」,**桥↔桥零判据**。U-18b 把桥④ 起点
  //   由 z=29.3 南移到 29.73(为让桥面北沿贴下片台端面)后,④ 的桥面北缘 28.80→30.66 与
  //   ③ 的南折段/折点扇环重叠**由 0.826 增到 1.129 ㎡(+0.30)**,而守卫当时完全看不到。
  //   ⇒ 补成对判据 + 基线登记 + 净增核算(用换来的"下片台侵入 −0.903㎡"对账)。
  const inPoly = (poly, x, z) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0]; const zi = poly[i][1]; const xj = poly[j][0]; const zj = poly[j][1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };
  // 网格采样求两桥足迹交集(0.02m 格;分叉口重叠区 ~1㎡ ⇒ 量化误差 <0.05)
  const pairArea = (a, b, step = 0.02) => {
    const A = deckShapes(a).map((s) => s.poly);
    const B = deckShapes(b).map((s) => s.poly);
    let x1 = 1e9; let x2 = -1e9; let z1 = 1e9; let z2 = -1e9;
    for (const p of A) for (const q of p) { x1 = Math.min(x1, q[0]); x2 = Math.max(x2, q[0]); z1 = Math.min(z1, q[1]); z2 = Math.max(z2, q[1]); }
    let n = 0;
    for (let x = x1; x <= x2; x += step) for (let z = z1; z <= z2; z += step) {
      if (A.some((p) => inPoly(p, x, z)) && B.some((p) => inPoly(p, x, z))) n += 1;
    }
    return +(n * step * step).toFixed(3);
  };
  // 登记基线:除 ③④(共用 Y 型分叉口)外,任意两桥桥面必须完全分离
  const BASE = { 'bridge-temp-ig|bridge-temp-lam': 1.13 };
  let worst = 0; let worstPair = '';
  for (let i = 0; i < BRIDGES.length; i++) {
    for (let j = i + 1; j < BRIDGES.length; j++) {
      const key = `${BRIDGES[i].id}|${BRIDGES[j].id}`;
      const a = pairArea(BRIDGES[i], BRIDGES[j]);
      const exp = BASE[key] ?? 0;
      ok(Math.abs(a - exp) <= (exp ? 0.06 : 0.02),
        `⑩ ${BRIDGES[i].id} × ${BRIDGES[j].id} 桥面重叠 ${a}㎡ ≈ 登记 ${exp}（${exp ? 'Y 型分叉口共用桥口,已登记' : '两桥必须完全分离'}）`);
      if (a > worst) { worst = a; worstPair = key; }
    }
  }
  ok(worstPair === 'bridge-temp-ig|bridge-temp-lam' && worst <= 1.19,
    `⑩ 最大桥↔桥重叠 ${worst}㎡ 只在 ③④ 分叉口且 ≤1.19（真机应设分流器/错层,登记观察）`);
  // 反向自证:把 ④ 退回改道前点列 → 分叉口重叠必须回到 0.826(证明判据对几何敏感)
  const oldRoute = { ...byId('bridge-temp-lam'), points: [{ x: 0, z: 29.3 }, { x: 11.5, z: 29.3 }, { x: 11.5, z: 24.6 }] };
  const back4 = pairArea(byId('bridge-temp-ig'), oldRoute);
  ok(Math.abs(back4 - 0.83) <= 0.05,
    `⑩ 反向自证:④ 退回改道前点列 → 分叉口重叠 ${back4}㎡ ≈ 0.83（判据对 z 起点 0.43m 的改动敏感）`);
  // 净增核算:重叠 +0.30 换 下片台侵入 −0.90(改前 0.559+0.344=0.903)→ 净 −0.60
  const delta = +(worst - back4).toFixed(3);
  ok(delta > 0.25 && delta < 0.36,
    `⑩ 净增核算:分叉口 +${delta}㎡ vs 下片台侵入 −0.903㎡ ⇒ 净 −0.6㎡(交换已披露,不是"既有不变")`);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
