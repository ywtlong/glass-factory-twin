// 地面油污贴面「边缘柔化」守卫（2026-12-17 第 9 轮 · DT-208 遗留：纯色椭圆、边缘生硬）
// ---------------------------------------------------------------------------
// 背景：DT-208 收口时如实登记「贴面是纯色椭圆、边缘生硬（未加程序化 alpha 渐变）」。
//   本轮在 src/factory/floor-stains.js 补程序化 alphaMap（径向 smoothstep + 3/5 次
//   谐波边界起伏），**只补形状**：颜色/粗糙度/金属度/opacity 仍全部来自 oil_stain
//   槽描述符（pbr-materials.js 仍是单一事实源），网格增量 0（仍是 1 个 IM / 5 实例）。
//
// 判据设计（先定后落地，可证伪）：
//   ① 源码结构（剥注释后）：仍走 createThreeMaterial('oil_stain')；导出纯函数
//      stainAlphaAt；贴图生成有 node 无 DOM 降级（document undefined → null）；
//      贴图单例缓存、128×128；alphaMap 挂到材质上；不得引 TextureLoader / 图片文件。
//   ② 衰减曲线数值（node 直测真实模块）：中心=1；r≥0.97 已淡出（≤0.02）；
//      r=0.50 仍实（≥0.9）；16 个角度上半径增大 alpha 单调不增；过渡带宽度 ≥0.15；
//      边界半径随角度起伏（不是正圆）。
//   ③ 判据非恒真反向自证：同一 softVerdict 喂「硬边阶跃 / 全透明 / 线性渐变」三种
//      伪实现必须判红且归因可区分；干净真函数 0 违规。
//   ④ 源码变异体（内存，不写盘）3 个：删 alphaMap 挂载 / 删无 DOM 降级 / 改贴图尺寸，
//      归因互异；注释里的 TextureLoader/.png 不误报（stripComments 反向自证）。
//   ⑤ node 冒烟：无 DOM 环境下 createFloorStains 仍可建 5 实例（alphaMap=null 不抛错），
//      材质槽仍为 oil_stain、depthWrite 仍 false。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { stainAlphaAt, createFloorStains } from '../src/factory/floor-stains.js';

let pass = 0;
const failures = [];
function ok(tag, cond, detail) {
  if (cond) pass += 1;
  else failures.push(`${tag}${detail ? `（${detail}）` : ''}`);
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');

const stainsSrc = read('src/factory/floor-stains.js');
const code = stripComments(stainsSrc);

// ── ① 源码结构（剥注释） ───────────────────────────────────────────────────
console.log('① 源码结构（剥注释）');
ok('仍走 oil_stain 槽 createThreeMaterial', /const material = createThreeMaterial\('oil_stain'\);/.test(code));
ok('导出纯函数 stainAlphaAt(u, v)', /export function stainAlphaAt\(u, v\)/.test(code));
ok('贴图生成有 node 无 DOM 降级（typeof document === undefined → null）',
  /if \(typeof document === 'undefined'\) return null;/.test(code));
ok('贴图单例缓存（一个模块只建一张）',
  /let _stainAlphaTex = null;/.test(code) && /if \(_stainAlphaTex\) return _stainAlphaTex;/.test(code));
ok('贴图尺寸 128×128', /const size = 128;/.test(code));
ok('alphaMap 挂到材质上', /material\.alphaMap = softEdge;/.test(code));
ok('不引外部贴图加载器 / 图片文件', !/TextureLoader|\.png|\.jpg|\.jpeg|\.webp/.test(code));
ok('材质数值未在贴面模块另写（无 6 位色字面量 / roughness / metalness 赋值）',
  !/0x[0-9a-fA-F]{6}/.test(code) && !/roughness\s*[:=]\s*0\./.test(code) && !/metalness\s*[:=]\s*0\./.test(code));

// ── ② 衰减曲线数值（node 直测真实模块） ─────────────────────────────────────
console.log('\n② 衰减曲线数值');
const ANGLES = Array.from({ length: 16 }, (_, k) => (k / 16) * Math.PI * 2);
const polar = (fn, r, ang) => fn(Math.cos(ang) * r, Math.sin(ang) * r);
ok('中心 alpha === 1', Math.abs(stainAlphaAt(0, 0) - 1) < 1e-9, `实际 ${stainAlphaAt(0, 0)}`);
ok('r = 1.05 全角度 alpha === 0', ANGLES.every((a) => polar(stainAlphaAt, 1.05, a) === 0));
const max97 = Math.max(...ANGLES.map((a) => polar(stainAlphaAt, 0.97, a)));
ok('r = 0.97 全角度 alpha ≤ 0.02（几何边界处已淡出，硬边消失）', max97 <= 0.02, `最大 ${max97.toFixed(4)}`);
const min50 = Math.min(...ANGLES.map((a) => polar(stainAlphaAt, 0.50, a)));
ok('r = 0.50 全角度 alpha ≥ 0.9（中心仍实，不是整体变淡）', min50 >= 0.9, `最小 ${min50.toFixed(4)}`);
let monoBad = 0;
for (const a of ANGLES) {
  let prev = 1;
  for (let r = 0; r <= 1.1; r += 0.01) {
    const v = polar(stainAlphaAt, r, a);
    if (v > prev + 1e-9) monoBad += 1;
    prev = v;
  }
}
ok('16 个角度上半径增大 alpha 单调不增', monoBad === 0, `${monoBad} 处回升`);
const allIn01 = ANGLES.every((a) => {
  for (let r = 0; r <= 1.2; r += 0.02) {
    const v = polar(stainAlphaAt, r, a);
    if (!(v >= 0 && v <= 1)) return false;
  }
  return true;
});
ok('alpha 值域恒在 [0, 1]', allIn01);

function crossR(fn, ang, target) {
  // 沿角度 ang 从 r=0 向外扫，返回首次 alpha 跌破 target 的半径（线性插值到 0.005 步长）
  let prevR = 0;
  let prevV = polar(fn, 0, ang);
  for (let r = 0.005; r <= 1.2; r += 0.005) {
    const v = polar(fn, r, ang);
    if (v <= target) {
      const t = (prevV - target) / Math.max(1e-9, prevV - v);
      return prevR + (r - prevR) * Math.max(0, Math.min(1, t));
    }
    prevR = r;
    prevV = v;
  }
  return 1.2;
}
const r90s = ANGLES.map((a) => crossR(stainAlphaAt, a, 0.9));
const r10s = ANGLES.map((a) => crossR(stainAlphaAt, a, 0.1));
const widths = r90s.map((r, i) => r10s[i] - r);
const minWidth = Math.min(...widths);
ok('过渡带宽度 ≥ 0.15（从 0.9 到 0.1 的径向距离，够软）', minWidth >= 0.15, `最小 ${minWidth.toFixed(3)}`);
const r50s = ANGLES.map((a) => crossR(stainAlphaAt, a, 0.5));
const r50Spread = Math.max(...r50s) - Math.min(...r50s);
ok('边界半径随角度起伏（不是标准正圆）', r50Spread >= 0.04, `跨度 ${r50Spread.toFixed(3)}`);

// ── ③ 判据非恒真反向自证（同一 softVerdict 喂伪实现） ───────────────────────
console.log('\n③ 反向自证（伪实现必须判红）');
function softVerdict(fn) {
  const out = [];
  if (!(fn(0, 0) >= 0.95)) out.push('S1'); // 中心必须实
  if (ANGLES.some((a) => polar(fn, 0.97, a) > 0.02)) out.push('S2'); // 边界必须已淡出
  if (ANGLES.some((a) => polar(fn, 0.50, a) < 0.9)) out.push('S3'); // 内部不能整体变淡
  const w = ANGLES.map((a) => crossR(fn, a, 0.1) - crossR(fn, a, 0.9));
  if (!(Math.min(...w) >= 0.15)) out.push('S4'); // 过渡带宽度
  const span = (() => {
    const rs = ANGLES.map((a) => crossR(fn, a, 0.5));
    return Math.max(...rs) - Math.min(...rs);
  })();
  if (!(span >= 0.04)) out.push('S5'); // 边界起伏
  return out;
}
ok('真实 stainAlphaAt 喂 softVerdict → 0 违规', softVerdict(stainAlphaAt).length === 0, softVerdict(stainAlphaAt).join(','));
// 旧实现等价物：整张单位圆 0.82 不透明（几何边界 r=1 处一刀切）
const hardEdge = (u, v) => (Math.sqrt(u * u + v * v) <= 1 ? 1 : 0);
const vHard = softVerdict(hardEdge);
ok('硬边阶跃伪实现被判红（S2/S4/S5）', ['S2', 'S4', 'S5'].every((c) => vHard.includes(c)), vHard.join(','));
const transparentFn = () => 0;
const vZero = softVerdict(transparentFn);
ok('全透明伪实现被判红（S1/S3）', ['S1', 'S3'].every((c) => vZero.includes(c)), vZero.join(','));
const linearFn = (u, v) => Math.max(0, 1 - Math.sqrt(u * u + v * v));
const vLinear = softVerdict(linearFn);
ok('无起伏线性渐变伪实现被判红（S2/S5）', ['S2', 'S5'].every((c) => vLinear.includes(c)), vLinear.join(','));
ok('四种实现归因互异（真实 / 硬边 / 全透明 / 线性两两不同）',
  new Set([JSON.stringify([]), JSON.stringify(vHard), JSON.stringify(vZero), JSON.stringify(vLinear)]).size === 4);

// ── ④ 源码变异体（内存，不写盘） ───────────────────────────────────────────
console.log('\n④ 源码变异体（内存）');
function staticVerdict(src) {
  const c = stripComments(src);
  const out = [];
  if (!/material\.alphaMap = softEdge;/.test(c)) out.push('C1'); // alphaMap 没挂上去
  if (!/if \(typeof document === 'undefined'\) return null;/.test(c)) out.push('C2'); // 缺无 DOM 降级
  if (!/const size = 128;/.test(c)) out.push('C3'); // 贴图尺寸被改
  if (/TextureLoader|\.png|\.jpg|\.jpeg|\.webp/.test(c)) out.push('C4'); // 引入外部图片
  return out;
}
ok('干净样本 0 违规', staticVerdict(stainsSrc).length === 0, staticVerdict(stainsSrc).join(','));
const MUTANTS = [
  {
    id: 'M1', name: 'alphaMap 挂载被删',
    from: 'material.alphaMap = softEdge;', to: 'material.alphaMap = null;', expect: ['C1'],
  },
  {
    id: 'M2', name: '删掉 node 无 DOM 降级',
    from: "if (typeof document === 'undefined') return null;", to: '// guarded', expect: ['C2'],
  },
  {
    id: 'M3', name: '贴图尺寸改成 64',
    from: 'const size = 128;', to: 'const size = 64;', expect: ['C3'],
  },
  {
    id: 'M4', name: '代码里引 TextureLoader 外链贴图',
    from: 'const tex = new THREE.CanvasTexture(cv);', to: 'const tex = new THREE.TextureLoader().load("x.png");', expect: ['C4'],
  },
];
const killed = [];
for (const m of MUTANTS) {
  ok(`${m.id} 变异靶点存在（不改到东西 = 未检验）`, stainsSrc.includes(m.from));
  if (!stainsSrc.includes(m.from)) continue;
  const mutated = stainsSrc.replace(m.from, m.to);
  const got = staticVerdict(mutated);
  const hit = got.length === m.expect.length && m.expect.every((c) => got.includes(c));
  ok(`${m.id} 被杀且归因精确 [${m.expect.join(',')}]（${m.name}）`, hit, `实际 [${got.join(',')}]`);
  if (hit) killed.push(m.id);
}
ok('源码变异体全部被杀且归因互异', new Set(killed).size === MUTANTS.length && killed.length === MUTANTS.length, `${killed.length}/${MUTANTS.length}`);
const commentNoise = `// TextureLoader png jpg alphaMap 改回硬边：material.alphaMap = null;\n/* if (typeof document === 'undefined') return null; */\n`;
ok('注释里的旧写法 / TextureLoader / .png 不误报（stripComments 生效）',
  staticVerdict(stainsSrc + '\n' + commentNoise).length === 0);
ok('空源码喂 staticVerdict 必判红（非恒空判据：C1/C2/C3）',
  ['C1', 'C2', 'C3'].every((c) => staticVerdict('export const x = 1;').includes(c)));

// ── ⑤ node 冒烟（无 DOM） ──────────────────────────────────────────────────
console.log('\n⑤ node 冒烟（无 DOM 环境）');
const footprints = {
  四边磨边机: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 },
  玻璃清洗机: { minX: 4, maxX: 8, minZ: -2, maxZ: 2 },
  立式清洗干燥: { minX: 10, maxX: 14, minZ: -2, maxZ: 2 },
  高压釜: { minX: 16, maxX: 20, minZ: -2, maxZ: 2 },
};
const built = createFloorStains({ add() {} }, footprints);
ok('node 无 DOM 仍可建 5 个实例（alphaMap 降级为 null，不抛错）',
  !!built && built.count === 5 && built.material.alphaMap === null,
  built ? `count=${built.count} alphaMap=${built.material.alphaMap}` : 'null');
ok('材质槽标记仍为 oil_stain', !!built && built.material.userData && built.material.userData.pbrSlot === 'oil_stain');
ok('depthWrite 仍为 false（贴面不写深度）', !!built && built.material.depthWrite === false);
ok('5 个锚点仍在（布局未受影响）', !!built && Array.isArray(built.anchors) && built.anchors.length === 5);

console.log(`\n[test-floor-stain-soft-edge] 通过 ${pass} · 失败 ${failures.length}`);
if (failures.length) { console.log('失败项：' + failures.join(' / ')); process.exit(1); }
