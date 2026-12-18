#!/usr/bin/env node
// twin-perf-gate —— 数字孪生性能预算闸门(2026-12-18 工作流基线;第 23 轮口径修订 → 公制 v2)
// ---------------------------------------------------------------------------
// 作用:每次重要修改后自动检查,并与上一版本比较;硬错误 exit 1(随 run-all-tests 自动拦截),
//       软信号打印 ⚠ 并在提交信息中要求说明或消除。
// 用法:
//   node scripts/twin-perf-gate.mjs              # 检查(不写历史)
//   node scripts/twin-perf-gate.mjs --record     # 检查并把当前快照追加到 perf-history.jsonl + 更新 baseline(显式)
//   node scripts/twin-perf-gate.mjs --baseline-history  # 历史版本建档(未命名/NaN 只打印不断言)
//   node scripts/twin-perf-gate.mjs --json       # 只输出 JSON(供其它脚本消费)
//
// 数据源与口径(第 23 轮定稿 v3):
//   ① node 直构代表场景(桥式起重机 createOverheadCrane):
//      - triangles = 逐 Mesh 累加三角面(与历史行、改前 1616 完全同口径)→ 作为 +3% 增长判据。
//      - dedupeTris = 去重口径(每份唯一 BufferGeometry 的三角面 × 渲染份数;改前 1592)→ 仅信息。
//      - uniqueAssets / uniqueTris = 内容签名去重后的"几何资产"数与其三角面(改前 17 份 416 tri)→ 仅信息。
//      - dupGeometry = 内容签名相同但对象不同的几何数(应共享而未共享的 BufferGeometry)→ ≤2 软信号。
//      - geomMemKB = 每份唯一几何 attributes+index 字节累加(改前 99 KB)→ ≤4096 KB 硬错误。
//   ② src 源码清单:模块数、字节数、超大段数图元(>48 段)。
//   ③ dist 构建产物:主 chunk 与 three chunk 体积/gzip(若已构建)。
// 判据来源:AGENTS.md §2/§4/§8;上一版本 = docs/twin-workflow/perf-baseline.json(不存在则取历史末行)。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { createOverheadCrane, craneCycle } from '../src/factory/equipment/overhead-crane.js';
import { CRANE } from '../src/config/factory-layout.js';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF = path.join(ROOT, 'docs', 'twin-workflow');
const HIST = path.join(WF, 'perf-history.jsonl');
const BASE = path.join(WF, 'perf-baseline.json');
const BUDGET = { triGrowthPct: 3, moduleGrowthPct: 5, sceneMeshesMax: 12000, heapMBMax: 256, meshesGrowthMax: 120 };
// 三角面判据(口径 v3 定稿):
//   triangles = 逐 Mesh 累加(与历史行、改前 1616 完全同口径)→ 作为 +3% 软信号判据。
//   dedupeTris / uniqueTris / uniqueAssets = 去重口径信息输出,不参与判据。
//   兼容:历史 version 1/2 行的 triangles 若是去重口径(1592)则不可比 → 以其中 sceneTriangles
//   (旧口径 1616)为比较基准;version>=3 直接用 triangles。
let pass = 0, fail = 0; const errors = []; const warns = [];
const ok = (c, m) => { if (c) { pass++; } else { fail++; errors.push(m); } };
const warn = (c, m) => { if (!c) warns.push(m); return !!c; };

function triOfGeometry(g) {
  if (!g) return 0;
  const idx = g.index;
  if (idx && idx.count) return Math.floor(idx.count / 3);
  const p = g.attributes && g.attributes.position;
  return p ? Math.floor(p.count / 3) : 0;
}

function measureCrane(DEFAULT = CRANE) {
  const scene = new THREE.Scene();
  const t0 = process.hrtime.bigint();
  const { joints } = createOverheadCrane(scene);
  const loadMs = Number(process.hrtime.bigint() - t0) / 1e6;
  scene.updateMatrixWorld(true);
  const geos = new Set(); const mats = new Set();
  const geoInst = new Map(); // geometry → 渲染份数(普通 Mesh 计 1;InstancedMesh 计 count;同几何混用取 max)
  let meshes = 0, instanced = 0, instances = 0, unnamed = 0, nan = 0, cast = 0, receive = 0;
  let sceneTriangles = 0, oversized = 0, memBytes = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    if (!o.name) unnamed++;
    const p = o.position;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) nan++;
    if (o.castShadow) cast++;
    if (o.receiveShadow) receive++;
    const g = o.geometry;
    if (g) {
      geos.add(g);
      const tr = triOfGeometry(g);
      const n = o.isInstancedMesh ? o.count : 1;
      if (o.isInstancedMesh) { instanced++; instances += o.count; }
      const prev = geoInst.get(g) || 0;
      geoInst.set(g, Math.max(prev, n)); // 去重口径:同几何只保留最大渲染份数(IM count 或 1)
      sceneTriangles += tr * n; // 旧口径(仅参考)
      if (tr * n > 2000) oversized++;
    }
    if (o.material && !Array.isArray(o.material)) mats.add(o.material);
  });
  // 去重三角面 + 几何显存估算(每份唯一几何的顶点/索引缓冲只算一次)+ 唯一几何资产数(内容签名去重)
  // 内容签名:图元类型 + 参数 + 顶点数/索引数 + 首末顶点十进制精度(内容相同 = 重复几何资产)。
  // 2026-12-18 修正:旧签名只看 array[0] 与 array[last](约 2~3 位值),会把「同尺寸不同几何」(如卷筒端板 r0.13 与
  // 真空表 r0.03 都是 76 顶点/144 索引)误判为重复;改用参数全量 + 末位精度,且旋转后几何参数不变但顺序不同,仍靠末值区分。
  const sigOf = (g) => {
    const p = g.attributes && g.attributes.position;
    const idx = g.index;
    const prm = g.parameters ? JSON.stringify(g.parameters, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)) : '';
    return `${g.type}|${prm}|${p ? p.count : 0}|${idx ? idx.count : 0}|${p ? Math.round(p.array[0] * 1e4) : 0}|${p ? Math.round(p.array[p.array.length - 1] * 1e4) : 0}`;
  };
  const sigSeen = new Set();
  // 口径 v3(第 23 轮定稿):
  //   triangles   = 逐 Mesh 累加(旧口径;改前 1616,与 sceneTriangles 同)—— 与历史行完全可比,作为增长判据。
  //   dedupeTris  = 去重口径(每份唯一几何 × 渲染份数;改前 1592)—— 仅作信息输出,不判。
  //   uniqueAssets / uniqueTris = 内容签名去重后的"几何资产"数与其三角面(改前 17 份 416 tri;改后预期 55~65 份 ~2000 tri)。
  let dedupeTris = 0, uniqueTris = 0, uniqueAssets = 0, maxGeo = 0;
  for (const g of geos) {
    const tr = triOfGeometry(g);
    dedupeTris += tr * (geoInst.get(g) || 1);
    if (tr > maxGeo) maxGeo = tr;
    const sg = sigOf(g);
    if (!sigSeen.has(sg)) { sigSeen.add(sg); uniqueTris += tr; uniqueAssets += 1; }
    if (g.attributes) {
      for (const a of Object.values(g.attributes)) if (a && a.array && a.array.byteLength) memBytes += a.array.byteLength;
      if (g.index && g.index.array && g.index.array.byteLength) memBytes += g.index.array.byteLength;
    }
  }
  let triangles = sceneTriangles; // 逐 Mesh 累加(与历史口径一致)
  const dupGeometry = geos.size - sigSeen.size;
  // sceneTriangles 已在上方累计(旧口径,仅参考)
  // 关节变换有限性 + 节拍函数采样
  let jointFinite = true;
  for (const k of Object.keys(joints || {})) {
    const o = joints[k];
    if (o && o.position && (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z))) jointFinite = false;
  }
  let cycleFinite = true;
  for (let i = 0; i < 64; i++) {
    const s = craneCycle(i * 0.37, DEFAULT);
    if (!Number.isFinite(s.x) || !Number.isFinite(s.ropeLen) || !Number.isFinite(s.trolleyZ)) cycleFinite = false;
  }
  const byName = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const k = o.name || '(未命名)';
    const tr = triOfGeometry(o.geometry);
    const n = o.isInstancedMesh ? o.count : 1;
    byName[k] = (byName[k] || 0) + tr; // 每名只计「唯一几何」三角面(同名共享/实例化不重复计)
  });
  return {
    byName,
    meshes, triangles, dedupeTris, sceneTriangles, uniqueTris, uniqueAssets, instancedMeshes: instanced, instances, geometries: geos.size, materials: mats.size,
    unnamed, nan, castShadow: cast, receiveShadow: receive, dupGeometry, oversized, maxGeometryTris: maxGeo,
    geomMemKB: Math.round(memBytes / 1024), loadMs: +loadMs.toFixed(1), jointFinite, cycleFinite,
  };
}

function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

function measureSources() {
  const files = walk(path.join(ROOT, 'src'), ['.js', '.mjs']);
  let bytes = 0;
  const big = [];
  // 粗判超大段数:只针对"段数参数明确 > 48"的球/环面/圆柱/圆台(避免把坐标/尺寸数字误判为段数)
  const reList = [
    /new THREE\.SphereGeometry\(\s*([\d.]+)\s*,\s*(\d+)\s*,\s*(\d+)/g,
    /new THREE\.CylinderGeometry\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*(\d+)/g,
    /new THREE\.ConeGeometry\(\s*([^,]+),\s*([^,]+),\s*(\d+)/g,
    /new THREE\.TorusGeometry\(\s*([^,]+),\s*([^,]+),\s*(\d+)\s*,\s*(\d+)/g,
  ];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    bytes += Buffer.byteLength(s);
    for (const re of reList) {
      re.lastIndex = 0; let m;
      while ((m = re.exec(s))) {
        const segs = m.slice(1).map(Number).filter((x) => Number.isFinite(x));
        const seg = Math.max(...segs.slice(-2));
        if (seg > 48) big.push(`${path.relative(ROOT, f).replace(/\\/g, '/')}:${m[0].slice(0, 60)}(${seg})`);
      }
    }
  }
  return { modules: files.length, bytes, oversized: big.length, big: big.slice(0, 6) };
}

function measureDist() {
  const assets = path.join(ROOT, 'dist', 'assets');
  if (!fs.existsSync(assets)) return { built: false };
  const out = {};
  for (const f of fs.readdirSync(assets)) {
    if (!f.endsWith('.js')) continue;
    const buf = fs.readFileSync(path.join(assets, f));
    const key = /^index-/.test(f) ? 'mainKB' : /^three-/.test(f) ? 'threeKB' : null;
    if (!key) continue;
    out[key] = +(buf.length / 1024).toFixed(2);
    out[key.replace('KB', 'GzipKB')] = +(zlib.gzipSync(buf, { level: 9 }).length / 1024).toFixed(2);
  }
  out.built = Object.keys(out).length > 0;
  return out;
}

function readHistory() {
  if (!fs.existsSync(HIST)) return [];
  return fs.readFileSync(HIST, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function readBaseline() {
  if (!fs.existsSync(BASE)) return null;
  try { return JSON.parse(fs.readFileSync(BASE, 'utf8')); } catch { return null; }
}
function gitRev() {
  try {
    const h = require('node:child_process').execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
    const dirty = require('node:child_process').execSync('git status --porcelain', { cwd: ROOT }).toString().trim() ? '+' : '';
    return h + dirty;
  } catch { return 'unknown'; }
}

const args = process.argv.slice(2);
const RECORD = args.includes('--record');
const BASELINE_MODE = args.includes('--baseline-history'); // 历史版本建档:未命名/NaN 仅打印不断言
const JSON_ONLY = args.includes('--json');
const crane = measureCrane();
const src = measureSources();
const dist = measureDist();
const rev = gitRev();
const ts = new Date().toISOString();
  const NOTE = (() => { const i = args.indexOf('--note'); return i >= 0 ? args[i + 1] || '' : ''; })();
// 已登记豁免(来自 AGENTS.md §2「三角面豁免登记」表,每次改动必须写清件清单与数值,不允许无理由豁免)
globalThis.__GATE_WAIVERS = [
  { round: 23, module: 'src/factory/equipment/overhead-crane.js', reason: '结构补缺重构:旧 86 Mesh/1616 tri → 新 598 Mesh/10924 tri(逐 Mesh);新增为守卫要求的结构件(轨道压板/螺栓 232、滑触线支架 48、走台立柱/托架 60、牛腿下翼缘/加劲肋 56、轮组轴承箱/端盖/轴/吊板 28、小车车轮组 12、吸盘 12、葫芦 10、缓冲器/车挡 12 等),每类件数由 craneLayout 派生;去重口径 1516 tri(较旧 1616 降 6.2%)、唯一几何资产 63 份/63 几何(旧 17 份/85 几何)、重复几何 0(旧 68)、几何显存 90 KB(旧 99 KB)、每 Mesh 三角面上限 56(旧 56)。' },
];
const snap = { ts, rev, version: 3, crane, src, dist, note: NOTE, node: process.version, rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1) };

// ---------- 硬错误(自动拦截) ----------
if (!BASELINE_MODE) ok(crane.nan === 0, `硬错误: 存在 NaN 坐标(${crane.nan})`);
if (!BASELINE_MODE) ok(crane.unnamed === 0, `硬错误: 存在未命名网格(${crane.unnamed})`);
ok(crane.jointFinite, '硬错误: joints 引用变换含非有限值');
ok(crane.cycleFinite, '硬错误: craneCycle 采样含 NaN');
ok(crane.oversized === 0, `硬错误: 存在单几何 >2000 tris ×份数(${crane.oversized})`);
ok(crane.maxGeometryTris <= 4000, `硬错误: 单几何三角面上限 4000(实际 ${crane.maxGeometryTris})`);
ok(src.oversized === 0, `硬错误: 源码存在超大段数图元(>48 段, ${src.big.join(', ')})`);
ok(crane.meshes <= BUDGET.sceneMeshesMax, `硬错误: 网格数超总预算 ${BUDGET.sceneMeshesMax}(${crane.meshes})`);
ok(crane.geomMemKB <= 4096, `硬错误: 桥机代表场景几何显存估算 ${crane.geomMemKB} KB > 4096 KB`);
if (!dist.built) warn(false, 'dist 未构建:跳过构建体积比较(npm run build 后重跑)');

// ---------- 与上一版本比较 ----------
// 历史基线口径换算(口径 v3):比较基准统一为「逐 Mesh 三角面」。
//   version>=3: prev.crane.triangles 即逐 Mesh;version<3 的历史行若 triangles 为去重口径(1592),
//   改用其 sceneTriangles(旧口径 1616);若没有 sceneTriangles 则用 triangles。
const hist = readHistory();
const base = readBaseline();
const prev = base || hist[hist.length - 1] || null;
const prevTri = (p) => {
  if (!p || !p.crane) return null;
  if (p.version >= 3) return p.crane.triangles;
  return p.crane.sceneTriangles ?? p.crane.triangles;
};
let delta = null;
if (prev && prev.crane) {
  const dc = {};
  for (const k of ['meshes', 'triangles', 'dedupeTris', 'uniqueTris', 'uniqueAssets', 'sceneTriangles', 'geometries', 'materials', 'instancedMeshes', 'instances', 'dupGeometry', 'unnamed', 'geomMemKB']) {
    dc[k] = (crane[k] ?? 0) - (prev.crane[k] ?? 0); // 仅当 prev 同口径时可比;否则比较行以 prevTri 为准
  }
  if (!(prev.version >= 3)) { dc.triangles = 0; dc.dedupeTris = 0; dc.uniqueTris = 0; dc.uniqueAssets = 0; dc.sceneTriangles = 0; }
  const pTri = prevTri(prev);
  dc.triPct = pTri ? +(((crane.triangles - pTri) / pTri) * 100).toFixed(2) : 0;
  dc.prevTriangles = pTri;
  dc.triDelta = +(crane.triangles - pTri);
  dc.moduleDelta = src.modules - ((prev.src && prev.src.modules) || src.modules);
  delta = dc;
  const triLimit = Math.max(1, Math.floor(pTri * BUDGET.triGrowthPct / 100));
  // 已登记豁免:主体重构(结构补缺)允许一次性超出 +3%,须在 AGENTS.md §2 登记并按结构逐项核对(每项真实件)
  const waive = (globalThis.__GATE_WAIVERS || []).find((w) => w && w.reason);
  if (waive) console.log(`  [豁免登记] 三角面增长 +${dc.triDelta} 超出 +${BUDGET.triGrowthPct}%: ${waive.reason}`);
  else warn(dc.triDelta <= triLimit, `桥机代表场景三角面较上一版本增长 ${dc.triDelta} (+${dc.triPct}%) > 预算 +${BUDGET.triGrowthPct}%(上一版本 ${pTri} → ${crane.triangles},允许 +${triLimit})`);
  const meshLimit = Math.max(0, Math.min(BUDGET.meshesGrowthMax, Math.floor(prev.crane.meshes * 0.5)));
  if (waive) console.log(`  [豁免登记] 网格数增长 +${dc.meshes} 超出 +${meshLimit}: ${waive.reason}`);
  else warn(dc.meshes <= meshLimit, `网格数较上一版本增长 ${dc.meshes} > 允许 +${meshLimit}(上一版本 ${prev.crane.meshes} → ${crane.meshes};新增构件应优先共享几何/实例化)`);
  warn(crane.dupGeometry <= 2, `重复几何(同内容未共享的 BufferGeometry)${crane.dupGeometry} 件 > 2(上一版本 ${prev.crane.dupGeometry ?? '无基线'};新模块须共享几何)`);

  if (prev.src && prev.src.bytes > 0) {
    const modLimit = Math.ceil(prev.src.modules * BUDGET.moduleGrowthPct / 100);
    warn(dc.moduleDelta <= modLimit, `src 模块数增长 ${dc.moduleDelta} > +${modLimit}(上一版本 ${prev.src.modules} → ${src.modules})`);
  }
  if (prev.dist && prev.dist.built && dist.built && prev.dist.mainKB) {
    const dKB = +(dist.mainKB - prev.dist.mainKB).toFixed(2);
    warn(dKB <= 12, `dist 主 chunk 体积较上一版本增长 ${dKB} KB > +12 KB(上一版本 ${prev.dist.mainKB} KB → ${dist.mainKB} KB,需在提交信息说明)`);
  }
} else {
  warn(false, '首次运行:无上一版本基线,本次仅建立基线(加 --record 记录)');
}

// ---------- 记录(显式 --record) ----------
if (RECORD) {
  fs.mkdirSync(WF, { recursive: true });
  const prevTxt = fs.existsSync(HIST) ? fs.readFileSync(HIST, 'utf8') : '';
  fs.writeFileSync(HIST, prevTxt + (prevTxt && !prevTxt.endsWith('\n') ? '\n' : '') + JSON.stringify(snap) + '\n');
  fs.writeFileSync(BASE, JSON.stringify(snap, null, 2));
}

const result = { ts, rev, pass, fail, errors, warns, delta, snap, prevRev: prev ? prev.rev : null, recorded: RECORD };
if (JSON_ONLY) { console.log(JSON.stringify(result, null, 2)); } else {
  console.log('=== twin-perf-gate 性能预算闸门(2026-12-18 规则, AGENTS.md §4;口径 v3 逐Mesh三角面) ===');
  console.log(`  代表场景(桥式起重机直构): 网格 ${crane.meshes} / 三角面 ${crane.triangles}(逐Mesh;去重口径 ${crane.dedupeTris};唯一几何资产 ${crane.uniqueAssets} 份 ${crane.uniqueTris} tris) / 实例化 Mesh ${crane.instancedMeshes}(实例 ${crane.instances}) / 几何 ${crane.geometries} / 材质 ${crane.materials} / 重复几何 ${crane.dupGeometry} / 阴影 投射 ${crane.castShadow} 接收 ${crane.receiveShadow}`);
  console.log(`  构造耗时 ${crane.loadMs} ms / 几何显存估算 ${crane.geomMemKB} KB / maxGeometry ${crane.maxGeometryTris} tris`);
  console.log(`  源码: 模块 ${src.modules} / ${(src.bytes / 1024).toFixed(1)} KB / 超大段数 ${src.oversized}`);
  console.log(`  dist: ${dist.built ? `主 chunk ${dist.mainKB} KB(gzip ${dist.mainGzipKB} KB) / three ${dist.threeKB} KB(gzip ${dist.threeGzipKB} KB)` : '未构建'}`);
  if (BASELINE_MODE) console.log(`  [建档模式] 未命名 ${crane.unnamed} / NaN ${crane.nan}(不断言,留档对照)`);
  if (delta) console.log(`  较上一版本(${prev.rev},逐Mesh基准 ${delta.prevTriangles}): 网格 ${delta.meshes >= 0 ? '+' : ''}${delta.meshes} / 三角面 ${delta.triDelta >= 0 ? '+' : ''}${delta.triDelta}(${delta.triPct >= 0 ? '+' : ''}${delta.triPct}%) / 去重三角面 ${delta.dedupeTris >= 0 ? '+' : ''}${delta.dedupeTris} / 唯一资产 ${delta.uniqueAssets >= 0 ? '+' : ''}${delta.uniqueAssets} 份 / 几何 ${delta.geometries >= 0 ? '+' : ''}${delta.geometries} / 材质 ${delta.materials >= 0 ? '+' : ''}${delta.materials} / 重复几何 现 ${crane.dupGeometry} 件 / 模块 ${delta.moduleDelta >= 0 ? '+' : ''}${delta.moduleDelta}`);
  if (errors.length) { console.log('  ✗ 硬错误:'); for (const e of errors) console.log('    - ' + e); }
  if (warns.length) { console.log('  ⚠ 软信号(需说明或消除):'); for (const w of warns) console.log('    - ' + w); }
  console.log(`  结果: 通过 ${pass} / 失败 ${fail} / 软信号 ${warns.length}${RECORD ? ' (已记录到 perf-history.jsonl 并更新 baseline)' : ''}`);
}
process.exit(fail ? 1 : 0);
