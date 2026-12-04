// 玻璃折射档位开关守卫(2026-11-09 性能改进,node 纯逻辑零 THREE / 零 DOM)
// 覆盖:① 只收 transmission>0 的材质并按引用去重 ② set(false) 归零 + needsUpdate
//      ③ 幂等(重复 set 不重写) ④ set(true) 精确还原原值 ⑤ 非玻璃材质零改动
//      ⑥ 首帧后创建的玻璃材质由 collect() 补捕获 ⑦ 档位配置/描述同源
//      ⑧ 生产侧真实接线(main.js 创建并注入、quality-presets.apply 真实消费)
// 取证依据:docs/screenshots/perf-diag.json(16343 → 8667 drawCalls)
import { readFileSync } from 'node:fs';
import { createGlassRefractionToggle } from '../src/fx/glass-refraction.js';
import { QUALITY } from '../src/config/factory-layout.js';
import { describeQuality, normalizeQualitySettings } from '../src/fx/quality-presets.js';
import { MATERIALS } from '../src/config/materials-config.js';
import {
  setGlassRefractionEnabled, isGlassRefractionEnabled,
  glassTransmissionValue, glassDesignTransmission, glassMaterial,
} from '../src/factory/materials.js';

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.error(`  ✗ ${name}`); }
}
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 极简场景桩:traverse(fn) 遍历节点,节点只带 material(与 THREE.Object3D 同形)
function makeScene(nodes) {
  return { nodes, traverse(fn) { for (const n of this.nodes) fn(n); } };
}
const mat = (transmission, extra = {}) => ({ transmission, needsUpdate: false, ...extra });

console.log('① 只收 transmission>0 的材质,并按引用去重');
{
  const glassA = mat(1.0);
  const glassB = mat(0.85);
  const film = mat(0);            // PVB/缠绕膜:显式 transmission:0,不应被收
  const opaque = { needsUpdate: false }; // MeshStandardMaterial 桩:无 transmission
  const scene = makeScene([
    { material: glassA }, { material: glassA }, // 同一材质被两处引用
    { material: [glassB, film] },               // 多材质数组
    { material: opaque }, {},                    // 组节点无 material
  ]);
  const t = createGlassRefractionToggle(scene);
  ok(t.stats().materials === 2, `收集 2 个唯一玻璃材质(实际 ${t.stats().materials})`);
  ok(t.get() === true, '初始为启用态(回读材质真实状态)');
  ok(t.stats().active === 2, '初始 active=2');

  console.log('② set(false) 归零 + 触发着色器变体重编译');
  ok(t.set(false) === false, 'set(false) 返回关闭态');
  ok(glassA.transmission === 0 && glassB.transmission === 0, '两个玻璃材质 transmission 归零');
  ok(glassA.needsUpdate === true && glassB.needsUpdate === true, 'needsUpdate 已置位');
  ok(t.get() === false && t.stats().active === 0, 'get()/stats() 回读为关');

  console.log('③ 幂等:重复 set 同值不重写、不重复触发重编译');
  glassA.needsUpdate = false; glassB.needsUpdate = false;
  t.set(false);
  ok(glassA.needsUpdate === false && glassB.needsUpdate === false, '重复 set(false) 零写入');

  console.log('④ set(true) 精确还原各材质原值(含小数)');
  ok(t.set(true) === true, 'set(true) 返回启用态');
  ok(glassA.transmission === 1.0 && glassB.transmission === 0.85, '原值逐位还原,未统一写成 1');

  console.log('⑤ 非玻璃材质零改动');
  ok(film.transmission === 0 && film.needsUpdate === false, '显式 transmission:0 的半透明件未被触碰');
  ok(opaque.needsUpdate === false && opaque.transmission === undefined, '普通材质未被写入 transmission');

  console.log('⑥ 首帧后惰性创建的玻璃材质由 collect() 补捕获');
  const late = mat(1.0);
  scene.nodes.push({ material: late });
  t.set(false);
  ok(late.transmission === 0 && t.stats().materials === 3, '新玻璃材质被捕获并关闭');
}

console.log('⑦ 档位配置/描述同源(高开,中低关)');
{
  const s = normalizeQualitySettings(QUALITY);
  ok(s.presets.high.glassRefraction === true, '高档开折射');
  ok(s.presets.medium.glassRefraction === false && s.presets.low.glassRefraction === false, '中/低档关折射');
  for (const id of ['high', 'medium', 'low']) {
    ok(describeQuality(QUALITY, id).glassRefraction === s.presets[id].glassRefraction,
      `${id} 档 describeQuality 与归一化配置一致`);
  }
  // 缺省兼容:未配置该旋钮的旧 settings 默认保持旧视觉(true)
  const legacy = normalizeQualitySettings({ presets: { a: { label: 'A' } } });
  ok(legacy.presets.a.glassRefraction === true, '旧配置缺省时默认 true(向后兼容,零视觉突变)');
}

console.log('⑧ 生产侧真实接线(防「只写不读」)');
{
  const main = read('../src/main.js');
  const qp = read('../src/fx/quality-presets.js');
  const cfg = read('../src/config/factory-layout.js');
  ok(main.includes("import { createGlassRefractionToggle } from './fx/glass-refraction.js'"), 'main.js 已导入开关工厂');
  ok(/const glassRefraction = createGlassRefractionToggle\(scene, \{/.test(main), 'main.js 已创建开关实例并注入回调');
  ok(/designTransmissionOf: glassDesignTransmission/.test(main), 'main.js 已注入设计值台账回读器');
  ok(/createQualityPresets\(\{[\s\S]*?glassRefraction,/.test(main), 'main.js 已把开关注入档位管理器');
  ok(/quality\.apply\(_autoTier \|\| QUALITY\.default\)/.test(main), '启动即应用档位(set 在建场完成后执行)');
  ok(/glassRefraction\.set\(p\.glassRefraction\)/.test(qp), 'apply() 真实消费档位旋钮');
  ok(/glassRefraction\.get\(\)/.test(qp), 'snapshot() 回读真实状态而非 preset 自描述');
  ok(/glassRefraction: true/.test(cfg) && /glassRefraction: false/.test(cfg), '配置表高档 true / 中低档 false 均已登记');
}

console.log('⑨ 空场景防御');
{
  const t = createGlassRefractionToggle(null);
  ok(t.stats().materials === 0, '无场景时零材质');
  ok(t.set(false) === false && t.set(true) === true, '无场景时 set 不抛错且反映目标态');
}

console.log('⑩ 运行时新建玻璃片:材质工厂同源收口(防「5 片残留即复燃」)');
{
  // 真机审计 docs/screenshots/refraction-audit.json:建场开关只收 70 个材质,
  // 仿真运行中又出生 5 片 conv-GL-*(transmission:1)→ 透射通道整遍重渲未省。
  const base = MATERIALS.glass.transmission;
  ok(glassTransmissionValue() === base && isGlassRefractionEnabled() === true,
    `默认启用:transmission=${base}(旧视觉零回归)`);
  const cb = [];
  const t = createGlassRefractionToggle(makeScene([]), { onDesiredChange: (v) => cb.push(v) });
  t.set(false);
  ok(cb.length === 1 && cb[0] === false, 'set(false) 已把目标态同步给材质工厂回调');
  setGlassRefractionEnabled(false);
  ok(glassTransmissionValue() === 0, '关折射后新建玻璃 transmission=0');
  ok(glassTransmissionValue({ transmission: 0.85 }) === 0, '调用点显式 0.85 亦被总开关覆盖');
  ok(glassMaterial().transmission === 0, 'glassMaterial() 真实产物 transmission=0(node 无 DOM 亦可构造)');
  ok(glassMaterial({ transmission: 0.85 }).opacity === MATERIALS.glass.opacity,
    '关折射不改 opacity:玻璃仍半透明,不退化为不透明块');
  const bornDisabled = glassMaterial({ transmission: 0.85 });
  ok(bornDisabled.transmission === 0 && glassDesignTransmission(bornDisabled) === 0.85,
    '关档时出生的玻璃「当前值 0 / 设计值 0.85」双轨留痕(可供高档还原)');
  t.set(true);
  ok(cb.length === 2 && cb[1] === true, 'set(true) 已把恢复态同步给材质工厂回调');
  setGlassRefractionEnabled(true);
  ok(glassTransmissionValue({ transmission: 0.85 }) === 0.85, '恢复后显式覆盖值逐位还原');
  ok(glassMaterial({ transmission: 0.85 }).transmission === 0.85, '恢复后真实产物折射还原');

  const main = read('../src/main.js');
  const mats = read('../src/factory/materials.js');
  ok(/onDesiredChange: setGlassRefractionEnabled/.test(main), 'main.js 已把工厂开关接进档位回调');
  ok(/transmission: glassTransmissionValue\(opts\)/.test(mats), 'glassMaterial 真实消费工厂开关(非只定义)');
  const qcfg = read('../src/config/factory-layout.js');
  ok(/glassRefraction: false/.test(qcfg), '默认/低档仍为关折射配置');
}

console.log('⑪ 高档还原:「出生即 0」的动态玻璃片按设计值精确恢复');
{
  const born = glassMaterial({ transmission: 0.85 }); // 模拟关档时新建的 conv-GL-*
  setGlassRefractionEnabled(false);
  born.transmission = 0; // 出生即被总开关置零
  const scene = makeScene([{ material: born }]);
  const flags = [];
  const t = createGlassRefractionToggle(scene, {
    onDesiredChange: (v) => { flags.push(v); setGlassRefractionEnabled(v); },
    designTransmissionOf: glassDesignTransmission,
  });
  ok(t.stats().materials === 1, '设计值台账让当前值 0 的玻璃片仍被收编');
  ok(t.set(false) === false && born.transmission === 0, '关档态保持 0');
  ok(t.set(true) === true && born.transmission === 0.85,
    '切回高档后按设计值 0.85 还原(未一律写成配置默认 1.0)');
  ok(flags.join(',') === 'false,true', '目标态同步回调按每次 set 真实触发');
  setGlassRefractionEnabled(true); // 复位,避免污染同进程其他断言
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
