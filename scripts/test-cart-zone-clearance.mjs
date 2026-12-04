// 取片车 / 上料台 ↔ 待检·破损区 三维净距守卫（U-19-D 阶段一补漏，2026-11-29）
// ---------------------------------------------------------------------------
// 为什么存在：阶段一把「待检区 / 破损区」放进原片堆场架区外侧空地时，只核对了
//   「不压包垛、不进车道、落在堆场内」，**没有核对既有取片车与上料台**。实测（本轮
//   遗留复核，节点侧真实几何）：
//     · 上料台 × 待检区 重叠 2.750 ㎡（台体整个站在黄框里）
//     · 取片车车体扫掠 × 待检区 最大 2.197 ㎡、× 破损区 最大 2.865 ㎡（车穿废料框）
//     · 取片位车体最南 z=-37.85，出堆场南界（-37）0.85 m
//   现有守卫为什么没抓到：`test-raw-yard` 只吃「配置数值 ↔ 绝对界限」，两区的判据里
//   根本没有取片车这一项；`probe-rawyard` 也只量包垛与分区。**判据集漏了一整个对象**，
//   "全绿"只说明被测对象少，不说明没冲突。
//
// 本守卫的判据形态（与既有守卫互补，不重复）：
//   · 全部用**真实几何**（THREE Box3，含 InstancedMesh 实例矩阵）而不是配置数值 ——
//     上料台的真实半宽 1.05 与 tableLen/2=1.0 差 5cm（辊道端头），配置算不出来；
//   · 取片车行程按 `update(dt)` **逐步推进采样 61 点**得到扫掠包络。
//     **订正（M2 Q4，2026-11-29 22:xx）**：此处原先写"缓动余弦在端点速度最小、端点测量会
//     低估中段扫掠"—— **立论错**：车体沿 z 平移，包络就是两端盒的并集，实测 N=2 与 N=600
//     的包络差 0.001 m。逐步采样保留（成本低、顺带给出运动证据），但**不是**为了补端点缺陷；
//   · 判据抽成单一 `clearanceVerdict()`，合法基准与 6 个变异体喂**同一套判据**：
//     基准必须 0 失败，每个变异体必须 ≥1 失败（否则判据对被搬回去不敏感 = 恒绿）。
//
// 依赖：three（Box3 需要）+ `document.createElement('canvas')` 垫片（堆场标签用纹理，
//   node 无 DOM）——与 `test-loadingcart-provenance.mjs` 同一套垫片。
// =====================================================================
// §1b/§1c 追加（U-19-F，2026-11-30）：取片位贴面 + 上料台脱离行程
// ---------------------------------------------------------------------------
// 为什么追加：U-19-F 要修"吸盘没贴面（0.41 m）"，但遗留复核先查出两个更根本的
//   缺陷（node 侧真实几何，scripts/_attic/_u19f_probe.mjs）：
//     · 上料台 `table.z = +travel/2` 与"装载位"是同一个 z ⇒ 车到北端时车体
//       z[-33.697,-31.65] 与台体 z[-33.3,-31.7] **重叠 1.65 m**（车开进台子里）；
//     · 吸盘梁在滑座**后方**、吸盘面朝 -Z，而原片架在 +Z ⇒ 吸盘面距包面 2.3 m 以上，
//       方向都是反的，结构上不可能取片。
//   因此判据拆成三层，各管一件事（**不许互相顶替**）：
//     ① 「车体（扣除前伸吸盘臂）」前立面 ↔ 架区最近构件 ∈ [0.05,0.12] —— 取片位贴面；
//     ② 「吸盘面」（唇口）↔ 包垛面 ∈ [0.05,0.12] —— 真空吸盘真实取片间隙 50~100 mm，
//        吸盘臂从车体前立面**前伸**越过垛底垫木（垫木高 0.07，吸盘 y≥0.55）；
//     ③ 上料台 ↔ 车体扫掠**零重叠**且 ≥0.05 m —— 台体必须落在行程之外。
//   为什么不再用旧的「≥0.30 m 作业余量」：那是 U-19-D 补漏时为**避免车撞架**立的
//   粗判据；U-19-F 的产品意图（贴面取片）与它直接冲突，保留它会永远红。改为
//   「贴面区间 + 不压垫木」两条更紧也更准的判据（贴面上限 0.12 比 0.30 更严）。
// =====================================================================
import * as THREE from 'three';
import { RAWYARD, STOCKYARD, LOADING_CARTS } from '../src/config/factory-layout.js';

// ---------- canvas 垫片（只为让 CanvasTexture / 2D 绘制不崩，不参与判据） ----------
// 注意 materials.js 的玻璃法线贴图会调 `ctx.createImageData(256,256).data`，
// 只给一个"什么方法都有"的 Proxy 会在 `.data` 上崩 —— 这里返回真实长度的数组。
function canvasStub(w = 512, h = 256) {
  const ctx = new Proxy({
    canvas: { width: w, height: h },
    createImageData: (a, b) => ({ data: new Uint8ClampedArray(Math.max(1, a | 0) * Math.max(1, b | 0) * 4), width: a, height: b }),
    getImageData: (x, y, a, b) => ({ data: new Uint8ClampedArray(Math.max(1, a | 0) * Math.max(1, b | 0) * 4), width: a, height: b }),
    measureText: () => ({ width: 10 }),
  }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
  return { width: w, height: h, getContext: () => ctx, toDataURL: () => '' };
}
globalThis.document = { createElement: () => canvasStub() };

const { createRawYard } = await import('../src/factory/stockyard.js');
const { createLoadingCarts } = await import('../src/factory/equipment/loading-cart.js');

let pass = 0;
const fails = [];
const ok = (cond, msg) => { if (cond) pass += 1; else fails.push(msg); };
const r3 = (v) => +v.toFixed(3);

// ---------- 世界包围盒（Box3.setFromObject 已含 InstancedMesh 实例矩阵） ----------
function worldBox(obj) {
  obj.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(obj);
}
const overlapArea = (a, b) => {
  const dx = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const dz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  const dy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  return dx > 0 && dz > 0 && dy > 0 ? dx * dz : 0;
};
const gapX = (a, b) => Math.max(b.min.x - a.max.x, a.min.x - b.max.x); // 正 = 分离
const gapZ = (a, b) => Math.max(b.min.z - a.max.z, a.min.z - b.max.z);

// ---------- 场景取证：原片堆场（真实包垛 / 分区）+ 取片车扫掠 ----------
function collectYard() {
  const scene = new THREE.Scene();
  const yard = createRawYard(scene);
  const packs = [];
  const seen = new Set();
  yard.group.traverse((o) => {
    if (seen.has(o)) return;
    if (/包$/.test(o.name) && !/组$/.test(o.name)) { seen.add(o); packs.push({ name: o.name, box: worldBox(o) }); }
  });
  const zoneOf = (name) => {
    const z = yard.group.children.find((o) => o.name === name);
    return { name, box: worldBox(z) };
  };
  const racks = [];
  yard.group.traverse((o) => {
    if (/^A型原片架\d+$/.test(o.name)) racks.push({ name: o.name, group: o, box: worldBox(o) });
  });
  // 逐件（不取组并集）：2 号架所有 mesh 的 min.z 取最小 = 离车最近的既有构件面
  const rackParts = [];
  for (const r of racks) {
    r.group.updateWorldMatrix(true, true);
    r.group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      rackParts.push({ rack: r.name, part: o.name || '(无名)', box: worldBox(o) });
    });
  }
  return { yard: { box: worldBox(yard.group) }, packs, zones: [zoneOf('待检区'), zoneOf('破损区')], racks, rackParts };
}

// 堆场**区界**取配置 STOCKYARD(绝对参照),不取"堆场内所有构件的并集" ——
// 后者会随构件增减而伸缩(把车搬到南边,并集跟着变大 ⇒ 判据变恒真)。
function stockyardBox() {
  const x0 = STOCKYARD.x - STOCKYARD.length / 2; const x1 = STOCKYARD.x + STOCKYARD.length / 2;
  const z0 = STOCKYARD.z - STOCKYARD.width / 2; const z1 = STOCKYARD.z + STOCKYARD.width / 2;
  return new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 6, z1));
}

// 取片车行程扫掠：61 点（含两端），返回
//   bodyBox    = 整车（含前伸吸盘臂，用于与分区/台体比"整体占位"）
//   chassisBox = 扣除「穿梭取片机构」的车体（前立面真实位置，用于与架区最近构件比贴面）
//   cupBox     = 吸盘唇口（吸盘面，用于与包垛面比贴面间隙）
function collectCart(cfg) {
  const scene = new THREE.Scene();
  const [cart] = createLoadingCarts(scene, [cfg]);
  const body = cart.root.getObjectByName('取片车');
  const table = cart.root.getObjectByName('原片上料台');
  const shuttle = cart.root.getObjectByName('穿梭取片机构');
  const lip = cart.root.getObjectByName('吸盘唇口组');
  const bodyBox = new THREE.Box3();
  const chassisBox = new THREE.Box3();
  const cupBox = new THREE.Box3();
  const period = (Math.PI * 2) / cfg.speed;
  const N = 60;
  for (let k = 0; k <= N; k += 1) {
    cart.update(period / N); // 单实例**逐帧推进**（不是每次新建，避免 61 个场景）
    bodyBox.union(worldBox(body));
    const chassis = new THREE.Box3();
    body.children.forEach((o) => { if (o !== shuttle) chassis.union(worldBox(o)); });
    chassisBox.union(chassis);
    if (lip) cupBox.union(worldBox(lip));
  }
  return { bodyBox, chassisBox, cupBox, tableBox: worldBox(table), period, hasArm: !!lip && !!shuttle };
}

// ---------- 判据（唯一事实源：基准与变异体同吃这一套） ----------
// 返回失败项列表；空数组 = 全部通过。参数全部是**实测值**，不含"声明值自证"。
function clearanceVerdict(m) {
  const bad = [];
  const GAP = 0.20; // 与分区漆线的净距下限（人能看清"车没压线"）
  const YARD = 0.15; // 与堆场区界的最小余量
  // U-19-F：取片位贴面区间（真实真空吸盘取片工程常取 50~100mm，留 20mm 检测窗口）
  const FACE_MIN = 0.05;
  const FACE_MAX = 0.12;
  const TABLE_GAP = 0.05; // 上料台与车体扫掠的最小分离（台在行程之外）
  // 基准面必须是「架区最近构件」而不是「包垛面」—— M2 复算（2026-11-29 22:2x）：
  //   离车最近的既有构件是**垛底垫木**（无名 mesh，y 0~0.07，世界 z=-31.234），比包垛面
  //   (-30.872) 还近 0.36m。用包垛面作基准时，root.z=-33.6 处车与垫木只差 1.4cm 仍全绿
  //   ⇒ "≥0.30m 作业余量"对垫木/斜腿/脚轮只保证到 0.05m。与上一轮同一类病：那轮漏对象，
  //   这轮漏"最近的那个构件"。
  if (!Array.isArray(m.zones) || m.zones.length < 2) bad.push('分区缺失：待检区/破损区不足 2 个（判据不得真空绿）');
  for (const z of m.zones) {
    if (overlapArea(m.tableBox, z.box) > 0) bad.push(`上料台与${z.name}重叠 ${r3(overlapArea(m.tableBox, z.box))}㎡`);
    if (overlapArea(m.bodyBox, z.box) > 0) bad.push(`取片车扫掠与${z.name}重叠 ${r3(overlapArea(m.bodyBox, z.box))}㎡`);
    if (gapX(m.tableBox, z.box) < GAP) bad.push(`上料台与${z.name} X 净距 ${r3(gapX(m.tableBox, z.box))}m < ${GAP}`);
    if (gapX(m.bodyBox, z.box) < GAP) bad.push(`取片车扫掠与${z.name} X 净距 ${r3(gapX(m.bodyBox, z.box))}m < ${GAP}`);
  }
  for (const [nm, b] of [['上料台', m.tableBox], ['取片车扫掠', m.bodyBox]]) {
    if (b.min.x < m.yardBox.min.x + YARD || b.max.x > m.yardBox.max.x - YARD
      || b.min.z < m.yardBox.min.z + YARD || b.max.z > m.yardBox.max.z - YARD) {
      bad.push(`${nm} 越出堆场区界（x[${r3(b.min.x)},${r3(b.max.x)}] z[${r3(b.min.z)},${r3(b.max.z)}]）`);
    }
  }
  // ① 取片位贴面：车体（扣除前伸吸盘臂）前立面 ↔ 架区最近构件
  const faceGap = m.nearFaceZ - m.chassisBox.max.z;
  if (!(faceGap >= FACE_MIN && faceGap <= FACE_MAX)) {
    bad.push(`车体与架区最近构件净距 ${r3(faceGap)}m 不在 [${FACE_MIN},${FACE_MAX}]（取片位必须贴面）`);
  }
  // ② 吸盘面 ↔ 包垛面（真实真空吸盘取片间隙 50~100mm）
  const cupGap = m.packFaceZ - m.cupBox.max.z;
  if (!(cupGap >= FACE_MIN && cupGap <= FACE_MAX)) {
    bad.push(`吸盘面与包垛面净距 ${r3(cupGap)}m 不在 [${FACE_MIN},${FACE_MAX}]（吸盘必须贴到玻璃面）`);
  }
  // ③ 上料台必须在行程之外（改前 table.z=+travel/2 与装载位重合 ⇒ 重叠 1.65m）
  const tableGap = Math.max(m.tableBox.min.z - m.chassisBox.max.z, m.chassisBox.min.z - m.tableBox.max.z);
  if (overlapArea(m.tableBox, m.bodyBox) > 0 || tableGap < TABLE_GAP) {
    bad.push(`上料台与车体扫掠未分离（z 间隙 ${r3(tableGap)}m < ${TABLE_GAP}）`);
  }
  // 取片来源仍是 A 架（**冗余项**：M2 Q9 实测 40,401 格点穷举里它从未独立失败 ——
  //   要脱开 2 号架跨度只能往东出界或往西压区，两者先红。保留为一致性提示，不作独立证据）。
  if (!(m.bodyBox.min.x < m.rackSpan.max && m.bodyBox.max.x > m.rackSpan.min)) {
    bad.push(`取片车 X[${r3(m.bodyBox.min.x)},${r3(m.bodyBox.max.x)}] 与 2 号架跨度[${r3(m.rackSpan.min)},${r3(m.rackSpan.max)}] 无交`);
  }
  // 吸盘臂必须是"独立前伸件"：没有它就说明吸盘要么没装、要么还挂在旧位置（恒绿防御）
  if (!m.hasArm) bad.push('取片车缺少前伸吸盘臂（吸盘唇口组不存在 ⇒ 贴面判据无从谈起）');
  return bad;
}

// =====================================================================
// §1 真实几何取证 + 判据
// =====================================================================
const yardData = collectYard();
const cfg = LOADING_CARTS[0];
const cartData = collectCart(cfg);

const rackSpan = {
  min: RAWYARD.pos.x + RAWYARD.rack.xPos[1] - RAWYARD.rack.len / 2,
  max: RAWYARD.pos.x + RAWYARD.rack.xPos[1] + RAWYARD.rack.len / 2,
};
const packFaceZ = Math.min(...yardData.packs.map((p) => p.box.min.z)); // 包垛最近面（仅登记/对照）
// 架区最近构件面：2 号架（东侧）所有子件里 min.z 最小者 —— 实测是垛底垫木
const rack2Parts = yardData.rackParts.filter((p) => p.rack === 'A型原片架2').sort((a, b) => a.box.min.z - b.box.min.z);
const nearFaceZ = rack2Parts[0].box.min.z;
const measured = {
  zones: yardData.zones, yardBox: stockyardBox(),
  tableBox: cartData.tableBox, bodyBox: cartData.bodyBox,
  chassisBox: cartData.chassisBox, cupBox: cartData.cupBox,
  nearFaceZ, packFaceZ, rackSpan, hasArm: cartData.hasArm,
};

console.log('# §1 场景取证（真实世界包围盒）');
console.log(`  堆场区界(配置) x[${r3(measured.yardBox.min.x)},${r3(measured.yardBox.max.x)}] z[${r3(measured.yardBox.min.z)},${r3(measured.yardBox.max.z)}]`);
console.log(`  上料台 x[${r3(cartData.tableBox.min.x)},${r3(cartData.tableBox.max.x)}] z[${r3(cartData.tableBox.min.z)},${r3(cartData.tableBox.max.z)}]`);
console.log(`  取片车扫掠(整车) x[${r3(cartData.bodyBox.min.x)},${r3(cartData.bodyBox.max.x)}] z[${r3(cartData.bodyBox.min.z)},${r3(cartData.bodyBox.max.z)}]`);
console.log(`  取片车扫掠(不含吸盘臂) 前立面 z=${r3(cartData.chassisBox.max.z)}；吸盘面 z=${r3(cartData.cupBox.max.z)}（前伸 ${r3(cartData.cupBox.max.z - cartData.chassisBox.max.z)}m）`);
console.log(`  架区最近构件面 z=${r3(nearFaceZ)}（${rack2Parts[0].part}，y[${r3(rack2Parts[0].box.min.y)},${r3(rack2Parts[0].box.max.y)}]）；包垛最近面 z=${r3(packFaceZ)}；2 号架跨度 x[${r3(rackSpan.min)},${r3(rackSpan.max)}]`);

ok(yardData.packs.length === 8, `① 取证到 8 个原片包（实际 ${yardData.packs.length}）`);
ok(yardData.zones.length === 2 && yardData.zones.every((z) => z.box.max.x > z.box.min.x), '① 取证到待检区/破损区两个分区的真实包围盒');

const baseBad = clearanceVerdict(measured);
ok(baseBad.length === 0, `② 合法基准 0 失败（实际 ${baseBad.length}${baseBad.length ? '：' + baseBad.join('；') : ''}）`);

// 逐项把实测值与阈值都打出来（避免"通过但不知道为什么"）
for (const z of measured.zones) {
  ok(overlapArea(measured.tableBox, z.box) === 0, `③ 上料台 × ${z.name} 零重叠（${r3(overlapArea(measured.tableBox, z.box))}㎡）`);
  ok(overlapArea(measured.bodyBox, z.box) === 0, `③ 取片车扫掠 × ${z.name} 零重叠（${r3(overlapArea(measured.bodyBox, z.box))}㎡）`);
  ok(gapX(measured.tableBox, z.box) >= 0.20, `③ 上料台 与 ${z.name} X 净距 ${r3(gapX(measured.tableBox, z.box))}m ≥ 0.20m`);
  ok(gapX(measured.bodyBox, z.box) >= 0.20, `③ 取片车扫掠 与 ${z.name} X 净距 ${r3(gapX(measured.bodyBox, z.box))}m ≥ 0.20m`);
}
ok(measured.bodyBox.min.z >= measured.yardBox.min.z + 0.15, `③ 取片车最南 ${r3(measured.bodyBox.min.z)}m ≥ 堆场南界 ${r3(measured.yardBox.min.z)}+0.15`);
ok(measured.bodyBox.min.x >= measured.yardBox.min.x + 0.15 && measured.bodyBox.max.x <= measured.yardBox.max.x - 0.15, '③ 取片车 X 全在堆场区界内（余量 ≥0.15m）');
ok(measured.tableBox.max.x <= measured.yardBox.max.x - 0.15, `③ 上料台东缘 ${r3(measured.tableBox.max.x)}m ≤ 堆场东界 ${r3(measured.yardBox.max.x)}-0.15`);
const faceGap = nearFaceZ - measured.chassisBox.max.z;   // 车体前立面 ↔ 架区最近构件（垛底垫木）
const cupGap = packFaceZ - measured.cupBox.max.z;        // 吸盘面 ↔ 包垛面
const tableGap = Math.max(measured.tableBox.min.z - measured.chassisBox.max.z, measured.chassisBox.min.z - measured.tableBox.max.z); // 台体 ↔ 车体扫掠
ok(faceGap >= 0.05 && faceGap <= 0.12,
  `③ 取片位贴面：车体前立面 ${r3(measured.chassisBox.max.z)} 与架区最近构件（${rack2Parts[0].part}）净距 ${r3(faceGap)}m ∈ [0.05,0.12]（改前 0.416m）`);
ok(cupGap >= 0.05 && cupGap <= 0.12,
  `③ 吸盘贴面：吸盘面 ${r3(measured.cupBox.max.z)} 与包垛面净距 ${r3(cupGap)}m ∈ [0.05,0.12]（改前 2.3m 且方向相反）`);
ok(overlapArea(measured.tableBox, measured.bodyBox) === 0 && tableGap >= 0.05,
  `③ 上料台在行程之外：与车体扫掠零重叠、z 间隙 ${r3(tableGap)}m ≥ 0.05（改前重叠 1.65m）`);
ok(measured.cupBox.max.z > measured.chassisBox.max.z, '③ 吸盘面在车体前立面之外（前伸件，不是贴在后立柱上）');
// 基准面分离：车体判据吃「最近构件」（垛底垫木），吸盘判据吃「包垛面」—— 两者相距 0.36m。
//   若把两条判据都写成吃包面，车体就能再往里挤 0.28m 压上垫木而全绿（M2 教训：基准必须取最近者）。
ok(packFaceZ - nearFaceZ > 0.30, `③ 包面与最近构件相距 ${r3(packFaceZ - nearFaceZ)}m > 0.30 ⇒ 两条判据基准不同源`);
ok(measured.nearFaceZ === nearFaceZ && measured.packFaceZ === packFaceZ, '③ 判据结构：车体吃 nearFaceZ、吸盘吃 packFaceZ（两个基准都在场，不共用）');
ok(measured.bodyBox.min.x < rackSpan.max && measured.bodyBox.max.x > rackSpan.min, '③ 取片车仍落在 2 号架跨度内（取片来源不变）');

// =====================================================================
// §2 变异体：把落位/台长搬回改前或搬坏，必须被同一套判据抓到
// =====================================================================
console.log('\n# §2 变异体反证（同一 clearanceVerdict）');
function variant(mut) {
  const c = { ...cfg, ...mut.cfg, pos: { ...cfg.pos, ...(mut.pos || {}) } };
  const d = collectCart(c);
  const y = mut.yard || yardData;
  return {
    zones: y.zones, yardBox: stockyardBox(), nearFaceZ: mut.nearFaceZ ?? nearFaceZ, packFaceZ, rackSpan,
    tableBox: d.tableBox, bodyBox: d.bodyBox, chassisBox: d.chassisBox, cupBox: d.cupBox, hasArm: d.hasArm,
  };
}
const variants = [
  { name: '取片车搬回改前 x=-49（压分区）', mut: { pos: { x: -49 } }, min: 3 },
  { name: '取片车搬回改前 z=-35.5（出堆场界）', mut: { pos: { z: -35.5 } }, min: 1 },
  { name: '上料台长回退 2.4（压黄框/出东界）', mut: { cfg: { tableLen: 2.4 } }, min: 2 },
  { name: '取片车贴到架面 z=-31.6（撞进架区）', mut: { pos: { z: -31.6 } }, min: 1 },
  { name: '取片车退到 z=-33.8（贴面失效，距垫木 0.82）', mut: { pos: { z: -33.8 } }, min: 1 },
  { name: '取片车搬到东界外 x=-44.2', mut: { pos: { x: -44.2 } }, min: 1 },
  // U-19-F 新增：两个"回退到改前语义"的变异体（必须落在被测分支的取值域内）
  { name: '上料台回退 tableZ=travel/2（与行程同位）', mut: { cfg: { tableZ: undefined } }, min: 1 },
  { name: '吸盘不前伸 cupReach=0（吸盘贴在车体立面）', mut: { cfg: { cupReach: 0 } }, min: 1 },
  { name: '吸盘前伸过头 cupReach=0.6（插进包垛 0.22m）', mut: { cfg: { cupReach: 0.6 } }, min: 1 },
];
for (const v of variants) {
  const bad = clearanceVerdict(variant(v.mut));
  console.log(`  · ${v.name} → ${bad.length} 条失败${bad.length ? '(' + bad[0] + ')' : ''}`);
  ok(bad.length >= v.min, `④ 变异体「${v.name}」被抓到 ${bad.length} 条失败（要求 ≥${v.min}）${bad.length ? '' : ' ← 恒绿'}`);
}

// =====================================================================
// §3 文档-代码一致性：配置注释里的取证数字必须与实测一致（防"注释写着修好了"）
// =====================================================================
console.log('\n# §3 配置注释 ↔ 实测数字');
{
  const src = (await import('node:fs')).readFileSync(new URL('../src/config/factory-layout.js', import.meta.url), 'utf8');
  const u19d = src.slice(src.indexOf('U-19-D 阶段一补漏'), src.indexOf('U-19-F 取片位贴面'));
  const u19f = src.slice(src.indexOf('U-19-F 取片位贴面'), src.indexOf('export const LOADING_CARTS'));
  ok(u19d.includes('2.750'), '⑤ U-19-D 段仍登记着改前重叠 2.750 ㎡（历史取证不被抹掉）');
  ok(u19d.includes('-46.3') && u19d.includes('-34.0'), '⑤ U-19-D 段写明该轮落位 x=-46.3 / z=-34.0');
  ok(!/pos: \{ x: -49, z: -35\.5/.test(src), '⑤ 旧落位字面量已不存在（注释里的旧值在说明段内属允许）');
  // 上料台真实半宽 > tableLen/2（辊道端头）—— 说明"只按配置数值造假"。这一条同时提醒：
  // 后续若有人把 tableLen 改小而不重测，§1 的东界/净距会立刻红。
  const halfReal = (cartData.tableBox.max.x - cartData.tableBox.min.x) / 2;
  ok(halfReal >= cfg.tableLen / 2, `⑤ 上料台实测半宽 ${r3(halfReal)}m ≥ tableLen/2 ${r3(cfg.tableLen / 2)}m（判据必须吃真实几何）`);
  // U-19-F 段：改动依据与实测数字必须逐字可复算（防"注释写着修好了"）
  ok(u19f.includes(r3(nearFaceZ).toFixed(3)), `⑤ U-19-F 段写明架区最近构件面 ${r3(nearFaceZ).toFixed(3)}（实测）`);
  ok(u19f.includes(r3(faceGap).toFixed(3)), `⑤ U-19-F 段写明车体贴面净距 ${r3(faceGap).toFixed(3)}m（实测）`);
  ok(u19f.includes(r3(cupGap).toFixed(3)), `⑤ U-19-F 段写明吸盘面净距 ${r3(cupGap).toFixed(3)}m（实测）`);
  ok(u19f.includes(String(cfg.pos.z)) && u19f.includes(String(cfg.travel)), `⑤ U-19-F 段写明落位 z=${cfg.pos.z} 与行程 ${cfg.travel}m`);
  ok(u19f.includes(String(cfg.tableZ)) && u19f.includes(String(cfg.cupReach)), `⑤ U-19-F 段写明 tableZ=${cfg.tableZ} / cupReach=${cfg.cupReach}`);
  ok(u19f.includes('1.65'), '⑤ U-19-F 段登记改前车-台重叠 1.65 m（缺陷证据）');
  ok(!/2\.95/.test(src.slice(src.indexOf('T-113'), src.indexOf('export const LOADING_CARTS'))), '⑤ 配置注释不再出现不可复现的 2.95m（改前实测 2.276m）');
  ok(!/-31\.05/.test(src), '⑤ 配置注释不再出现未经实测的 -31.05 面（实测包面 -30.872 / 构件 -31.234）');
}

console.log(`\n结果：${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { for (const f of fails) console.log('  ✗ ' + f); process.exitCode = 1; }
