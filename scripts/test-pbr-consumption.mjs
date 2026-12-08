// DT-208 落地缺口守卫：PBR 材质库产品侧消费 + 地面油污贴面
// 运行：node scripts/test-pbr-consumption.mjs
// ---------------------------------------------------------------------------
// 判据设计（先想清楚「删掉这段逻辑还有断言红吗」）：
//   ① 映射层覆盖全部 12 槽（漏一个槽 = 库里加了槽这里不知道）；
//   ② **产品侧真的消费** —— 这是本轮的核心：DT-208 曾被标记完成，但 oil_stain 等 4 个槽
//      产品侧零引用。只断言「模块存在」会放过这个缺陷，所以判据必须 grep 产品侧引用；
//   ③ 油污贴面真的建出来（InstancedMesh 实例数 = 站点数，不是 0）；
//   ④ 材质数值与 pbr-materials 单一事实源一致（不在贴面模块另写一份）；
//   ⑤ 缺工位必须抛错（静默少一块 = 配置漂移被掩盖）；
//   ⑥ 反向自证：变异体让判据变红。
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

let pass = 0;
let fail = 0;
const fails = [];
function ok(cond, name, detail = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`); }
  else { fail += 1; fails.push(name); console.log(`  ✗ ${name}${detail ? ' · ' + detail : ''}`); }
}

const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const bridge = read('src/core/pbr-three-bridge.js');
const stains = read('src/factory/floor-stains.js');
const pbr = read('src/core/pbr-materials.js');

// 注释不算代码。凡「不得出现某写法」的判据都必须先剥注释再测 ——
// 否则一句说明「为什么不这么做」的注释就会被当成命中（本轮首跑已误伤一次）。
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
const stainsCode = stripComments(stains);

// ---------- ① 映射层覆盖全部槽 ----------
console.log('\n① 映射层覆盖');
// 槽名必须从 MATERIAL_SLOTS 的**声明区间**切片，不能全文正则捞 `'xxx',` ——
// 后者会把 SIGNATURE_FIELDS 等其它数组的字面量一起捞进来（本轮首跑就误捞了
// slot/transmission/clearcoat/emissive 四个签名字段名，判据自己判红）。
const slotsDecl = pbr.match(/export const MATERIAL_SLOTS = Object\.freeze\(\[([\s\S]*?)\]\);/);
ok(slotsDecl !== null, 'MATERIAL_SLOTS 声明可定位（区间切片，不全文正则）');
const slots = slotsDecl ? [...slotsDecl[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) : [];
ok(slots.length === 12, 'pbr-materials 声明 12 个材质槽', `${slots.length} 个 · ${slots.join(',')}`);
ok(/MATERIAL_SLOTS/.test(bridge) && /import \{[^}]*MATERIAL_SLOTS[^}]*\} from '\.\/pbr-materials\.js'/.test(bridge),
  '映射层从 MATERIAL_SLOTS 读槽名（不另抄一份清单）');
// mappedSlots() 必须真的返回全量槽，不能只看「文件里出现过 MATERIAL_SLOTS」。
// 判据取函数体：return 的表达式必须是展开 MATERIAL_SLOTS，
// 换成 return ['glass'] 这类硬编码清单必须判红（M4 首轮就因此存活）。
const mappedBody = bridge.match(/export function mappedSlots\(\) \{([\s\S]*?)\n\}/);
ok(mappedBody !== null && /\[\.\.\.MATERIAL_SLOTS\]/.test(mappedBody[1]),
  'mappedSlots() 返回 [...MATERIAL_SLOTS]（硬编码清单会判红）',
  mappedBody ? mappedBody[1].trim().replace(/\s+/g, ' ').slice(0, 60) : '未找到函数体');
ok(!/SLOT_KIND_CACHE|const SLOTS = \[/.test(bridge),
  '映射层不含第二份槽名清单（抄一份就会在库加槽时静默漏掉）');
// 12 个槽逐个能映射（用源码文本验证槽名都在 SLOT_DEFS 里有定义）
ok(slots.length > 0 && slots.every((s) => new RegExp(`^  ${s}: \\{`, 'm').test(pbr)),
  '每个槽在 SLOT_DEFS 里都有定义（映射层不会抛 RangeError）',
  slots.length > 0 ? slots.join(',') : '无槽可验');

// ---------- ② 产品侧真的消费（核心判据） ----------
console.log('\n② 产品侧消费（DT-208 曾标记完成但零消费）');
// 递归收集 src/ 下所有 js（排除测试脚本与被测模块自身）
function srcFiles(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) srcFiles(p, acc);
    else if (e.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}
const productFiles = srcFiles(join(ROOT, 'src'))
  .map((p) => p.replace(/\\/g, '/'))
  .filter((p) => !p.endsWith('core/pbr-materials.js') && !p.endsWith('core/pbr-three-bridge.js'));
const consumers = productFiles.filter((p) => /createThreeMaterial|pbr-three-bridge/.test(readFileSync(p, 'utf8')));
ok(consumers.length >= 1, '至少一个产品模块 import 了映射层（不是只有测试在用）',
  consumers.map((p) => p.split('/src/')[1]).join(', '));
ok(/createThreeMaterial\('oil_stain'\)/.test(stainsCode),
  '油污贴面走 oil_stain 槽（不是就地 new 一份材质）');
// 曾零消费的 4 个槽里，oil_stain 现在必须有产品侧消费。
// 必须按**剥注释后的代码**匹配：本文件与模块注释里都写了 oil_stain，
// 只搜原文会让 M1（改成就地 new 材质）靠注释命中而存活 —— 判据与缺陷同源。
const oilConsumers = productFiles.filter((p) => /oil_stain/.test(stripComments(readFileSync(p, 'utf8'))));
ok(oilConsumers.length >= 1, 'oil_stain 槽在产品侧有消费（WBS 验收句「油污」真正落地）',
  oilConsumers.map((p) => p.split('/src/')[1]).join(', '));

// ---------- ③ 贴面真的建出来 ----------
console.log('\n③ 贴面装配');
ok(/new THREE\.InstancedMesh/.test(stains), '用 InstancedMesh（mesh 增量 1，不铺 N 张网格）');
// 实例数必须**精确等于**站点表长度。判据写「含 STAIN_SITES.length」是存在性断言 ——
// 把实例数改成 0 该字符串仍在（M3 首轮就因此存活），等于放过「贴面一个都不建」。
const instCount = stains.match(/new THREE\.InstancedMesh\(\s*geometry,\s*material,\s*([^)]+?)\s*\)/);
ok(instCount !== null && instCount[1].trim() === 'STAIN_SITES.length',
  '实例数表达式精确为 STAIN_SITES.length（写死 0 会判红）',
  instCount ? `实际: ${instCount[1].trim()}` : '未找到 InstancedMesh 构造');
ok(/userData\.noPick = true/.test(stains), '贴面不参与拾取（点地面不会选中油污）');
ok(/depthWrite = false/.test(stains), '贴面不写深度（与地坪共面，靠 DECAL_Y 分离）');
ok(/castShadow = false/.test(stains) && /receiveShadow = false/.test(stains),
  '贴面不投不接阴影（自身无厚度）');
ok(/const DECAL_Y = 0\.004/.test(stains), '贴面离地 4mm（避免 z-fighting）');

// ---------- ④ 材质数值单一事实源 ----------
console.log('\n④ 单一事实源');
// 贴面模块不得出现颜色/粗糙度等 PBR 数值的字面量（必须全从描述符来）。
// 同样 stripComments 后测 —— 注释里举例的 0x2b2622 不算第二份事实源。
ok(!/0x[0-9a-fA-F]{6}/.test(stainsCode), '贴面模块代码不含颜色字面量（颜色只来自 pbr-materials）');
ok(!/roughness\s*[:=]\s*0\./.test(stainsCode), '贴面模块代码不含 roughness 数值（不另写一份）');
ok(!/metalness\s*[:=]\s*0\./.test(stainsCode), '贴面模块代码不含 metalness 数值（不另写一份）');

// ---------- ⑤ 缺工位必须抛错 ----------
console.log('\n⑤ fail-closed');
ok(/throw new Error\(`floor-stains: 缺少工位/.test(stains), '缺工位抛错（不静默少一块）');
ok(!/continue;/.test(stains), '装配循环里没有 continue 跳过（跳过=静默缺一块）');
ok(/stationFootprints === null \|\| typeof stationFootprints !== 'object'/.test(stains),
  '入参非对象直接 TypeError（不拿 undefined 去索引）');
// 坐标不由本模块查表（避免第二份坐标事实源）
ok(!/factory-layout/.test(stains), '贴面模块不 import factory-layout（坐标由调用方给，不新增坐标事实源）');

// ---------- ⑥ 工艺依据 ----------
console.log('\n⑥ 物理依据');
ok(/湿磨|磨削液/.test(stains), '写明磨边机的油污成因（湿磨磨削液）');
ok(/喷淋/.test(stains), '写明清洗机的积水成因（喷淋水）');
ok(/液压/.test(stains), '写明高压釜的渗油成因（液压系统）');
const sites = [...stains.matchAll(/\{ station: '([^']+)', kind: '([^']+)'/g)].map((m) => m[1]);
ok(sites.length === 5, '5 个油污站点', sites.join(' / '));
ok(new Set(sites).size === 4, '覆盖 4 个湿加工工位', [...new Set(sites)].join(' / '));

// ---------- ⑧ 锚点口径（贴面必须落在设备占地外侧） ----------
// 首版用「设备根组坐标 + dx/dz」，实测 5 张贴面**全部压在设备占地内**（高压釜那张被釜体
// 整个盖住，垂直俯视截图目标点邻域有/无贴面像素完全相同）。判据必须把「锚在占地外侧」
// 这件事钉住，否则改回中心偏移不会有任何断言变红。
console.log('\n⑧ 锚点口径（贴面落在设备占地外侧）');
ok(/export function resolveStainAnchor\(/.test(stains),
  '锚点解析函数导出（探针 import 复用，不手抄算法）');
const siteBodies = [...stains.matchAll(/\{ station: '[^']+', kind: '[^']+'[\s\S]*?\}/g)].map((m) => m[0]);
ok(siteBodies.length === 5 && siteBodies.every((b) => /side: '[NSEW]'/.test(b) && /along: [\d.]+/.test(b) && /margin: [\d.]+/.test(b)),
  '5 个站点都按 side/along/margin 声明（相对设备中心的偏移口径已废止）',
  `${siteBodies.length} 个站点`);
ok(!/\bdx:/.test(stainsCode) && !/\bdz:/.test(stainsCode),
  '贴面模块代码不再出现 dx/dz 相对中心偏移（首版 5/5 压在设备下）');
ok(/footprint\.maxZ \+ site\.margin/.test(stainsCode),
  'S 边锚点 = maxZ + margin（向外；符号写反就钻到设备底下）');
ok(/footprint\.minZ - site\.margin/.test(stainsCode), 'N 边锚点 = minZ − margin（向外）');
ok(/footprint\.maxX \+ site\.margin/.test(stainsCode) && /footprint\.minX - site\.margin/.test(stainsCode),
  'E/W 边锚点向外（+x / −x）');
ok(/site\.margin > 0/.test(stainsCode), 'margin ≤ 0 直接抛错（fail-closed，不让贴面压到设备下）');

// ---------- ⑥b 旁路入口接线（纪律 F） ----------
console.log('\n⑥b 旁路入口');
const indexHtml = read('index.html');
const bootSrc = read('src/stain-boot.js');
// 入口在 index.html **只能出现一次**（重复加载会建两套贴面、钩子被覆盖）。
const entryCount = (indexHtml.match(/src="\/src\/stain-boot\.js"/g) || []).length;
ok(entryCount === 1, 'stain-boot.js 在 index.html 恰好出现一次', `${entryCount} 次`);
ok(/type="module"/.test(indexHtml.match(/<script[^>]*stain-boot\.js[^>]*>/)[0] || ''),
  '入口是 module script（与其它旁路入口一致）');
// 旁路入口不得 import main.js，也不得改 main.js。
ok(!/from '\.\/main\.js'/.test(bootSrc), '旁路入口不 import main.js（main.js 被字节锁定）');
// 坐标必须从场景读，不引 factory-layout（否则新增第二份坐标事实源）。
// 必须 stripComments 后测：入口的注释里正好写了「不查 factory-layout 的任何表」，
// 全文 includes 会把这条注释当命中（本轮首跑就误伤）。
const bootCode = stripComments(bootSrc);
ok(!/factory-layout/.test(bootCode), '入口代码不 import factory-layout（坐标从场景按 devKey 读）');
ok(!/factory-layout/.test(stainsCode), '贴面模块代码不 import factory-layout（坐标由调用方给）');
ok(/devKey/.test(bootSrc) && /setFromObject/.test(bootSrc),
  '入口按 devKey 读设备根组**占地包围盒**（Box3.setFromObject，永远与画面对齐）');
// devKey 必须是 main.js deviceReg 的实测键名，不是按中文名猜的。
const mainSrc = read('src/main.js');
for (const key of ['edging', 'washing', 'vwash', 'autoclave']) {
  ok(new RegExp(`\\b${key}\\b`).test(mainSrc), `devKey「${key}」在 main.js deviceReg 中真实存在`);
}
// 找不到设备时必须把原因写进钩子（不静默少一块）。
ok(/__FLOOR_STAINS__/.test(bootSrc) && /error:/.test(bootSrc),
  '入口把结果/失败原因写进 window.__FLOOR_STAINS__（不静默）');
ok(!/throw /.test(bootSrc.split('function boot()')[1] || ''),
  'boot() 内不抛错（旁路入口不得阻断主场景）');

// ---------- ⑦ 反向自证（变异体） ----------
// 子进程只跑上面六段判据，不递归进本节（见 runGuard 的 MUTANT_CHILD）。
if (process.env.MUTANT_CHILD === '1') {
  console.log(`\n[test-pbr-consumption] 通过 ${pass} · 失败 ${fail}（变异体子进程）`);
  if (fail > 0) { console.log('失败项：' + fails.join(' / ')); process.exit(1); }
  process.exit(0);
}

console.log('\n⑦ 反向自证');
function runGuard() {
  // 用子进程跑本脚本，退出码即权威（纪律：退出码即权威，不看输出文字）。
  // MUTANT_CHILD=1 让子进程**只跑判据不跑变异体** —— 否则子进程会再次进入本节，
  // 递归下去（每个变异体都要再杀一遍全部变异体，指数级）。
  const r = spawnSync(process.execPath, ['scripts/test-pbr-consumption.mjs'], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, MUTANT_CHILD: '1' },
  });
  return r.status;
}
const MUTANTS = [
  {
    // 锚点必须带 `const material = ` 前缀：注释里也写着 createThreeMaterial('oil_stain')，
    // 只写函数调用会被 String.replace 换成注释那一处，代码行原封不动 ⇒ 变异体假存活。
    id: 'M1', name: '油污贴面不走 oil_stain 槽（就地 new 材质）',
    file: 'src/factory/floor-stains.js',
    from: "const material = createThreeMaterial('oil_stain');",
    to: 'const material = new THREE.MeshStandardMaterial({ color: 0x2b2622 });',
    expect: '判 ②/④ 红',
  },
  {
    id: 'M2', name: '缺工位改成静默跳过',
    file: 'src/factory/floor-stains.js',
    from: "throw new Error(`floor-stains: 缺少工位「${site.station}」的占地范围（调用方未提供或数值非法）`);",
    to: 'continue;',
    expect: '判 ⑤ 红',
  },
  {
    id: 'M3', name: '实例数写死 0（贴面一个都不建）',
    file: 'src/factory/floor-stains.js',
    // 同样带上下文：注释里也提到 STAIN_SITES.length。
    from: 'new THREE.InstancedMesh(geometry, material, STAIN_SITES.length)',
    to: 'new THREE.InstancedMesh(geometry, material, 0)',
    expect: '判 ③ 红',
  },
  {
    id: 'M4', name: '映射层另抄一份槽名清单',
    file: 'src/core/pbr-three-bridge.js',
    from: 'return [...MATERIAL_SLOTS];', to: "return ['glass'];",
    expect: '判 ① 红',
  },
  {
    // 首版翻车的正是这一处：锚点写成「向内」就等于把贴面塞回设备底下。
    id: 'M5', name: 'S 边锚点方向写反（贴面钻到设备占地内）',
    file: 'src/factory/floor-stains.js',
    from: 'footprint.maxZ + site.margin', to: 'footprint.maxZ - site.margin',
    expect: '判 ⑧ 红',
  },
  {
    id: 'M6', name: '去掉 margin > 0 校验（允许贴面压在设备下）',
    file: 'src/factory/floor-stains.js',
    from: 'if (!(site.margin > 0)) {', to: 'if (false) {',
    expect: '判 ⑧ 红',
  },
];
const orig = {};
for (const m of MUTANTS) orig[m.file] = readFileSync(join(ROOT, m.file), 'utf8');
let killed = 0;
for (const m of MUTANTS) {
  const src = orig[m.file];
  if (!src.includes(m.from)) { console.log(`  ✗ ${m.id} 变异体锚点不存在（脚本要改）：${m.name}`); fail += 1; fails.push(m.id); continue; }
  const mutated = src.replace(m.from, m.to);
  // 替换必须真的改到东西：String.replace 只换第一处，锚点若同时出现在注释里，
  // 就会「换掉了注释、代码行原封不动」⇒ 变异体假存活（M1 首轮就是这个原因）。
  if (mutated === src || mutated.includes(m.from)) {
    console.log(`  ✗ ${m.id} 变异未生效（锚点命中注释或重复出现）：${m.name}`);
    fail += 1; fails.push(m.id); continue;
  }
  writeFileSync(join(ROOT, m.file), mutated);
  const code = runGuard();
  writeFileSync(join(ROOT, m.file), src); // 立即还原
  if (code !== 0) { killed += 1; console.log(`  ✓ ${m.id} 杀到 · ${m.name} · 退出码 ${code}`); }
  else { fail += 1; fails.push(m.id); console.log(`  ✗ ${m.id} 存活 · ${m.name}`); }
}
// 还原后逐字节一致
const restored = MUTANTS.every((m) => readFileSync(join(ROOT, m.file), 'utf8') === orig[m.file]);
ok(restored, '变异体还原后逐字节一致');
ok(killed === MUTANTS.length, `变异体全部被杀`, `${killed}/${MUTANTS.length}`);

console.log(`\n[test-pbr-consumption] 通过 ${pass} · 失败 ${fail}`);
if (fail > 0) { console.log('失败项：' + fails.join(' / ')); process.exit(1); }
