// PBR 材质槽产品侧消费守卫（2026-12-17 第 7 轮 · glass_coated / aluminum 接入）
// ---------------------------------------------------------------------------
// 背景（纪律 E：有模块无消费 = 缺陷）：
//   src/core/pbr-materials.js 的 12 个材质槽里，此前产品侧只有 floor-stains.js 消费
//   oil_stain；glass_coated 与 aluminum 零消费（真机探针改前基线：0 网格）。
//   本轮把三处设备材质改为走映射层：
//     · Low-E 除膜机 立式镀膜玻璃主体  glass:  createThreeMaterial('glass_coated')
//     · 丁基胶涂布机 待涂铝间隔框      alu:    createThreeMaterial('aluminum')
//     · 铝框折弯机   进料铝条/成型铝框 alu:    createThreeMaterial('aluminum')
//
// M5 可证伪判据（先定后落地）：
//   ① 三处设备源码（**剥注释后**）：
//        B1 恰 1 条 `import { createThreeMaterial } from '../../core/pbr-three-bridge.js'`
//        B2 恰 1 条 `key: createThreeMaterial('slot'),`
//        B3 不得再出现 `key: new THREE.*Material` 自写材质
//        B4 不得把描述符颜色字面量（0xdfeef2 / 0xb4b9bd）抄进设备代码
//   ② 假槽防护：src/ 产品源码不得手写 `userData.pbrSlot = ...`（槽标记只能由映射层写）；
//      探针 scripts/probe-pbr-slots.mjs 必须从 core/pbr-materials.js 取描述符作 oracle，
//      不得手抄颜色/数值字面量（否则判据与缺陷同源）。
//   ③ 映射层行为（node 直测真实模块）：
//        · createThreeMaterial('glass_coated') 是 MeshPhysicalMaterial，字段 === 描述符，
//          userData.pbrSlot/pbrSignature/pbrMutable 就位；
//        · clone() 后 userData.pbrSlot 仍在（edge-defilm 对 glass 做 mats.glass.clone()，
//          若 three 克隆不复制 userData，真机探针会退回 0 网格）；
//        · aluminum 是 MeshStandardMaterial 且无 transmission 属性；
//        · 每次调用返回新实例（不共享可变对象）。
//   ④ 玻璃折射档位闸门（node 直测 fx/glass-refraction.js）：
//        glass_coated 材质的 transmission 关档归 0、开档精确还原描述符设计值 0.62；
//        aluminum 无 transmission 不受触碰。
//   ⑤ 内存变异体（不写盘）喂同一 verdict：B1/B2/B3/B4 各有一枪命中且归因互异；
//      注释里的旧写法不得误报（stripComments 反向自证）；干净源码 0 违规（非恒红）。
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as THREE from 'three';
import { createMaterialDescriptor } from '../src/core/pbr-materials.js';
import { createThreeMaterial } from '../src/core/pbr-three-bridge.js';
import { createGlassRefractionToggle } from '../src/fx/glass-refraction.js';

let pass = 0;
const failures = [];
function ok(tag, cond) {
  if (cond) pass += 1;
  else failures.push(tag);
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');

const BRIDGE_IMPORT = "import { createThreeMaterial } from '../../core/pbr-three-bridge.js';";
const TARGETS = [
  { name: 'edge-defilm.js', file: 'src/factory/equipment/edge-defilm.js', key: 'glass', slot: 'glass_coated', pinHex: '0xdfeef2' },
  { name: 'butyl-coater.js', file: 'src/factory/equipment/butyl-coater.js', key: 'alu', slot: 'aluminum', pinHex: '0xb4b9bd' },
  { name: 'frame-bender.js', file: 'src/factory/equipment/frame-bender.js', key: 'alu', slot: 'aluminum', pinHex: '0xb4b9bd' },
];

// 同一判据集：真实源码与内存变异体共用。返回违规码数组（空数组 = 合规）。
function verdict(target, src) {
  const code = stripComments(src);
  const out = [];
  // B1 导入恰 1 条（逐字）
  if (code.split(BRIDGE_IMPORT).length - 1 !== 1) out.push('B1');
  // B2 恰 1 条 `key: createThreeMaterial('slot'),`
  const callForm = `${target.key}: createThreeMaterial('${target.slot}'),`;
  if (code.split(callForm).length - 1 !== 1) out.push('B2');
  // B3 不得自写材质（旧写法 / 换壳写法都算）
  if (new RegExp(`\\b${target.key}:\\s*new\\s+THREE\\.\\w*Material`).test(code)) out.push('B3');
  // B4 不得抄描述符颜色字面量
  if (code.toLowerCase().includes(target.pinHex)) out.push('B4');
  return out;
}

// ── ① 三处设备源码消费 ─────────────────────────────────────────────────────
console.log('① 设备源码消费（剥注释后）');
for (const t of TARGETS) {
  const src = read(t.file);
  const v = verdict(t, src);
  ok(`${t.name} 走 ${t.slot} 槽（违规: ${v.join(',') || '无'}）`, v.length === 0);
  // 反向自证：改前旧写法喂进同一 verdict 必须判红（证明判据不是恒真）
  const legacy = src.replace(
    `${t.key}: createThreeMaterial('${t.slot}'),`,
    `${t.key}: new THREE.MeshStandardMaterial({ color: 0x9fc4dc, metalness: 0.05, roughness: 0.08 }),`,
  ).replace(BRIDGE_IMPORT, '');
  const vLegacy = verdict(t, legacy);
  ok(`${t.name} 改前旧写法被同一 verdict 判红（B1/B2/B3）`,
    ['B1', 'B2', 'B3'].every((c) => vLegacy.includes(c)), vLegacy.join(','));
}

// ── ② 假槽防护：槽标记只能由映射层写；探针 oracle 不手抄 ────────────────────
console.log('\n② 假槽防护 / 探针 oracle');
const bridgeSrc = read('src/core/pbr-three-bridge.js');
ok('映射层确实写入 userData.pbrSlot', /material\.userData\.pbrSlot = descriptor\.slot;/.test(bridgeSrc));
function walkSrc(dir, acc = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) { walkSrc(p, acc); }
    else if (ent.name.endsWith('.js')) { acc.push(p); }
  }
  return acc;
}
const factoryFiles = walkSrc(path.join(ROOT, 'src/factory'));
const fakeSlotWriters = factoryFiles.filter((p) => /userData\.pbrSlot\s*=/.test(stripComments(readFileSync(p, 'utf8'))));
ok('src/factory 无手写 userData.pbrSlot 赋值（假消费会判红）', fakeSlotWriters.length === 0,
  `${fakeSlotWriters.length} 个`);
const probeSrc = read('scripts/probe-pbr-slots.mjs');
ok('探针从 core/pbr-materials.js 取描述符作 oracle', /createMaterialDescriptor/.test(probeSrc) && /from '\.\.\/src\/core\/pbr-materials\.js'/.test(probeSrc));
ok('探针不手抄描述符颜色/金属度字面量', !/0xdfeef2|0xb4b9bd/.test(probeSrc) && !/0\.94|0\.42/.test(probeSrc));

// ── ③ 映射层行为（node 直测真实模块） ─────────────────────────────────────
console.log('\n③ 映射层行为（node 直测）');
const gcD = createMaterialDescriptor('glass_coated');
const alD = createMaterialDescriptor('aluminum');
// 独立钉值 oracle：探针/报告引用的就是这组数（改描述符须同步重算，防「同一份来源自证」）
ok('描述符钉值：glass_coated color=0xdfeef2 metal=0.18 rough=0.07 trans=0.62',
  gcD.color === 0xdfeef2 && gcD.metalness === 0.18 && gcD.roughness === 0.07 && gcD.transmission === 0.62);
ok('描述符钉值：aluminum color=0xb4b9bd metal=0.94 rough=0.42',
  alD.color === 0xb4b9bd && alD.metalness === 0.94 && alD.roughness === 0.42);

const gc = createThreeMaterial('glass_coated');
ok('glass_coated 产出 MeshPhysicalMaterial', gc instanceof THREE.MeshPhysicalMaterial);
ok('glass_coated 字段逐项 === 描述符',
  gc.color.getHex() === gcD.color && gc.metalness === gcD.metalness && gc.roughness === gcD.roughness
  && gc.transmission === gcD.transmission && gc.thickness === gcD.thickness && gc.ior === gcD.ior);
ok('glass_coated userData 标记就位',
  gc.userData.pbrSlot === 'glass_coated' && gc.userData.pbrSignature === gcD.signature && gc.userData.pbrMutable === false);
const gcClone = gc.clone();
ok('clone() 后 userData.pbrSlot 仍在（设备侧 mats.glass.clone() 不丢槽标记）',
  gcClone !== gc && gcClone.userData.pbrSlot === 'glass_coated' && gcClone.transmission === gcD.transmission);

const al = createThreeMaterial('aluminum');
ok('aluminum 产出 MeshStandardMaterial', al instanceof THREE.MeshStandardMaterial && !(al instanceof THREE.MeshPhysicalMaterial));
ok('aluminum 字段逐项 === 描述符',
  al.color.getHex() === alD.color && al.metalness === alD.metalness && al.roughness === alD.roughness);
ok('aluminum 无 transmission 属性（standard 槽不携带物理透射）',
  al.transmission === undefined && al.userData.pbrSlot === 'aluminum');
ok('每次调用返回新实例（不共享可变对象）', createThreeMaterial('aluminum') !== createThreeMaterial('aluminum'));

// ── ④ 玻璃折射档位闸门（node 直测 fx/glass-refraction.js） ──────────────────
console.log('\n④ 折射档位闸门');
const gateScene = {
  traverse(fn) {
    fn({ material: gc });
    fn({ material: [al, gc] }); // 同材质重复引用 + 数组材质
    fn({ material: null });
  },
};
const toggle = createGlassRefractionToggle(gateScene);
ok('收集到 1 个 transmissive 材质（aluminum 无 transmission 不入册）', toggle.stats().materials === 1, `实际 ${toggle.stats().materials}`);
toggle.set(false);
ok('关档 → glass_coated.transmission 归 0', gc.transmission === 0 && toggle.get() === false);
ok('关档不触碰 aluminum（无 transmission 属性）', al.transmission === undefined);
toggle.set(true);
ok('开档 → glass_coated.transmission 精确还原描述符设计值 0.62',
  gc.transmission === gcD.transmission && toggle.get() === true, `实际 ${gc.transmission}`);

// ── ⑤ 内存变异体（不写盘）喂同一 verdict ──────────────────────────────────
console.log('\n⑤ 内存变异体（不写盘）');
const edgeSrc = read(TARGETS[0].file);
const butylSrc = read(TARGETS[1].file);
const benderSrc = read(TARGETS[2].file);
const CLEAN_CHECKS = [
  ['干净样本 edge-defilm 0 违规', TARGETS[0], edgeSrc, []],
  ['干净样本 butyl-coater 0 违规', TARGETS[1], butylSrc, []],
  ['干净样本 frame-bender 0 违规', TARGETS[2], benderSrc, []],
];
for (const [name, t, src, expect] of CLEAN_CHECKS) {
  const got = verdict(t, src);
  ok(name, JSON.stringify(got) === JSON.stringify(expect), `实际 [${got.join(',')}]`);
}

const MUTANTS = [
  {
    id: 'M1', name: 'glass 改回自写 MeshStandardMaterial（并抄描述符颜色）',
    target: TARGETS[0], src: edgeSrc,
    from: "glass: createThreeMaterial('glass_coated'),",
    to: 'glass: new THREE.MeshStandardMaterial({ color: 0xdfeef2, metalness: 0.18, roughness: 0.07 }),',
    expect: ['B2', 'B3', 'B4'],
  },
  {
    id: 'M2', name: 'glass 槽名写错（glass_coated → glass）',
    target: TARGETS[0], src: edgeSrc,
    from: "glass: createThreeMaterial('glass_coated'),",
    to: "glass: createThreeMaterial('glass'),",
    expect: ['B2'],
  },
  {
    id: 'M3', name: 'butyl alu 改回自写材质（不抄 hex）',
    target: TARGETS[1], src: butylSrc,
    from: "alu: createThreeMaterial('aluminum'),",
    to: 'alu: new THREE.MeshStandardMaterial({ color: u.work.color, metalness: 0.85, roughness: 0.3 }),',
    expect: ['B2', 'B3'],
  },
  {
    id: 'M4', name: 'frame-bender 删掉映射层 import',
    target: TARGETS[2], src: benderSrc,
    from: BRIDGE_IMPORT,
    to: '',
    expect: ['B1'],
  },
  {
    id: 'M5', name: '设备侧把 aluminum 描述符色抄成常量（仍调用映射层也判红）',
    target: TARGETS[1], src: butylSrc,
    from: "alu: createThreeMaterial('aluminum'),",
    to: "alu: createThreeMaterial('aluminum'),\n    _aluColorCopy: 0xb4b9bd,",
    expect: ['B4'],
  },
];
const killed = [];
for (const m of MUTANTS) {
  ok(`${m.id} 变异靶点存在（不改到东西 = 未检验）`, m.src.includes(m.from));
  if (!m.src.includes(m.from)) continue;
  const mutated = m.src.replace(m.from, m.to);
  const got = verdict(m.target, mutated);
  const hit = m.expect.every((c) => got.includes(c)) && got.length === m.expect.length
    && m.expect.every((c) => got.includes(c));
  ok(`${m.id} 被杀且归因精确 [${m.expect.join(',')}]（${m.name}）`, hit, `实际 [${got.join(',')}]`);
  if (hit) killed.push(m.id);
}
ok('变异体全部被杀且归因互异', new Set(killed).size === MUTANTS.length && killed.length === MUTANTS.length,
  `${killed.length}/${MUTANTS.length}`);

// 注释误报反向自证：把旧写法写进注释不得判红（stripComments 真的生效）
const commentNoise = `// glass: new THREE.MeshStandardMaterial({ color: 0xdfeef2, metalness: 0.18, roughness: 0.07 });\n// 0xb4b9bd 0xdfeef2\n`;
ok('注释里的旧写法/描述符色字面量不误报', verdict(TARGETS[0], edgeSrc + '\n' + commentNoise).length === 0);

// 恒空反证：故意把三份源码都换空串，verdict 必须判定缺导入+缺委托调用（不是恒绿）
ok('空源码喂 verdict 必判红（非恒空判据）',
  TARGETS.every((t) => {
    const got = verdict(t, 'export const x = 1;\n');
    return got.includes('B1') && got.includes('B2');
  }));

console.log(`\n[test-pbr-slots-consumption] 通过 ${pass} · 失败 ${failures.length}`);
if (failures.length) { console.log('失败项: ' + failures.join(' / ')); process.exit(1); }
