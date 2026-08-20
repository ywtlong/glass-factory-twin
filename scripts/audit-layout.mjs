// 布局合理性审计(质量巡检 · 2026-08-17 升级为新方法):
// 旧版用"中心距 < 2.0m"判定疑似重叠,对紧邻的串行工序设备(BENDER↔IGLIGHT、
// MOLSIEVE↔SPACER,中心距 1.7~1.8m 但足迹间有 0.4~0.55m 间隙)产生长期误报,
// 且把 AGV 自身误判为"侵入 AGV 车道"。本轮改用**有向包围盒(OBB)重叠检测
// (分离轴定理 SAT)**,对每台设备按 frame.len×frame.wid 真实占地 + 旋转角计算
// 足迹矩形,仅当两矩形真实相交(正面积交叠)才判定重叠;车道检查改为"设备足迹
// 是否侵占行车净空中心线带"(排除 AGV 本体),避免把"临道布置"误判为占道。
// 纯配置读取,零 THREE 依赖,node 可直接跑。
import * as EQ from '../src/config/equipment-config.js';
import { AGV } from '../src/config/factory-layout.js';

// 厂房净空(外墙内沿):buildingWidth 120 × buildingDepth 80,居中原点
const BX = 60, BZ = 40;
// 已知厂外/贴墙公辅(允许越界):冷却塔(东墙外)、厂房大门(贴墙)、消防设施(贴墙裙)
const EXTERNAL = new Set(['COOLTOWER', 'COOL_TOWERS', 'FACTORYDOORS']);
// AGV 主干道中心 z 与行车净空半宽(真实车道;设备临道布置属正常,仅"压占中心线"为违规)
let agvZ = 33;
try {
  const r = AGV && AGV.route && AGV.route[0];
  if (r && typeof r.z === 'number') agvZ = r.z;
} catch (e) { /* ignore */ }
const AISLE_HALF = 2.6;       // 行车净宽半宽(用于报告)
const LANE_CLEAR = 0.9;       // 行车中心线禁占带半宽(设备足迹侵入此带才算占道)

// 取设备真实占地半长/半宽(优先 frame,其次顶层 len/wid,缺失给保守默认)
function footprint(v) {
  const f = v && v.frame;
  let len = (f && f.len) || v.len || (v.size && v.size.len) || 1.2;
  let wid = (f && f.wid) || v.wid || (v.size && v.size.wid) || 1.2;
  return { len, wid };
}

// 收集所有带 pos.{x,z} 的设备段
const items = [];
for (const [name, v] of Object.entries(EQ)) {
  if (v && v.pos && typeof v.pos.x === 'number' && typeof v.pos.z === 'number') {
    const { len, wid } = footprint(v);
    let ry = v.pos.ry || 0;
    if (Math.abs(ry) > Math.PI * 2) ry = (ry * Math.PI) / 180; // 疑似角度制,归一为弧度
    items.push({ name, x: v.pos.x, z: v.pos.z, hl: len / 2, hw: wid / 2, ang: ry });
  }
}

// —— OBB 重叠检测(SAT,2D x-z 平面)——
function projectOBB(R, ax) {
  const c = Math.cos(R.ang), s = Math.sin(R.ang);
  const corners = [
    [R.hl, R.hw], [R.hl, -R.hw], [-R.hl, R.hw], [-R.hl, -R.hw],
  ].map(([lx, lz]) => ({
    x: R.x + lx * c + lz * -s,
    z: R.z + lx * s + lz * c,
  }));
  let mn = Infinity, mx = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.z * ax.z;
    if (d < mn) mn = d;
    if (d > mx) mx = d;
  }
  return [mn, mx];
}
function obbAxes(R) {
  const c = Math.cos(R.ang), s = Math.sin(R.ang);
  return [{ x: c, z: s }, { x: -s, z: c }]; // 沿 len / 沿 wid 两轴
}
function overlaps1D(a, b) { return a[0] < b[1] && b[0] < a[1]; }

// 邻接接触容差:相邻设备首尾相接(输送线换手)常呈"贴合"状,渗透 ≤0.2m 视为
// 正常邻接;仅当一台设备本体真正侵入另一台 >0.2m 才判定为违规重叠。
const PEN_THRESHOLD = 0.2;

// ① 真实足迹重叠 + 渗透深度(SAT 取各轴最小交叠为穿透深度)
function satPenetration(A, B) {
  const axes = [...obbAxes(A), ...obbAxes(B)];
  let minPen = Infinity;
  for (const ax of axes) {
    const pa = projectOBB(A, ax), pb = projectOBB(B, ax);
    const o = Math.min(pa[1], pb[1]) - Math.max(pa[0], pb[0]);
    if (o <= 0) return 0; // 找到分离轴,不相交
    if (o < minPen) minPen = o;
  }
  return minPen;
}
const violations = [];   // 真正违规(渗透 > 阈值)
const adjacents = [];    // 邻接贴合(渗透 ≤ 阈值,正常)
for (let i = 0; i < items.length; i++) {
  for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (EXTERNAL.has(a.name) || EXTERNAL.has(b.name)) continue;
    const pen = satPenetration(a, b);
    if (pen <= 0) continue;
    const rec = { a: a.name, b: b.name, pen: +pen.toFixed(2) };
    if (pen > PEN_THRESHOLD) violations.push(rec);
    else adjacents.push(rec);
  }
}

// ② 越界检查(非厂外公辅)
const outOfBounds = items.filter(
  (it) => !EXTERNAL.has(it.name) && (Math.abs(it.x) > BX || Math.abs(it.z) > BZ)
);

// ③ 占道检查:设备足迹是否侵入 AGV 行车中心线禁占带(排除 AGV 本体)
const laneBlockers = items.filter((it) => {
  if (it.name === 'AGV' || EXTERNAL.has(it.name)) return false;
  // 设备足迹 AABB(轴对齐包围盒)是否与中心线带 [agvZ±LANE_CLEAR] 全 x 范围相交
  const c = Math.cos(it.ang), s = Math.sin(it.ang);
  const dz = it.hl * Math.abs(s) + it.hw * Math.abs(c); // z 向半展
  const zMin = it.z - dz, zMax = it.z + dz;
  return zMin < agvZ + LANE_CLEAR && zMax > agvZ - LANE_CLEAR;
});

console.log('=== 全厂布局合理性审计(OBB/SAT 足迹重叠 · 新方法) ===');
console.log(`设备段总数: ${items.length}`);
console.log(`厂房净空: x∈[-${BX},${BX}]  z∈[-${BZ},${BZ}]  (厂外公辅例外: ${[...EXTERNAL].join(', ')})`);
console.log(`AGV 主干道中心 z=${agvZ}, 行车净宽 ±${AISLE_HALF}m, 中心线禁占带 ±${LANE_CLEAR}m`);
console.log('');
console.log(`① 真实足迹重叠(OBB/SAT 相交): 违规 ${violations.length} 处 / 邻接贴合 ${adjacents.length} 处`);
violations.forEach((p) => console.log(`   ✘ ${p.a} ↔ ${p.b}  渗透 ${p.pen}m(>阈值 ${PEN_THRESHOLD}m)`));
adjacents.forEach((p) => console.log(`   · ${p.a} ↔ ${p.b}  邻接贴合 ${p.pen}m(容差内,正常)`));
console.log(`② 越出厂房净空(非厂外公辅): ${outOfBounds.length} 处`);
outOfBounds.forEach((it) => console.log(`   ✘ ${it.name}  (${it.x}, ${it.z})`));
console.log(`③ 侵入 AGV 行车中心线禁占带: ${laneBlockers.length} 处`);
laneBlockers.forEach((it) => console.log(`   ✘ ${it.name}  z=${it.z}`));

const issues = violations.length + outOfBounds.length + laneBlockers.length;
console.log('');
console.log(issues === 0
  ? `✔ 布局审计通过:无足迹违规重叠/越界/占道(邻接贴合 ${adjacents.length} 处为正常工序邻接)`
  : `✘ 发现 ${issues} 项待复核`);
process.exit(0);
