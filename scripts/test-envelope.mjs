// IMP-10 装载包络与包含判定守卫（node scripts/test-envelope.mjs，退出码即权威）
//
// 守的东西：
//  ① 装载包络 = 能加工的最大玻璃（mm→m），与机器占地严格分开；占地无厂商数据必须 null 而非 0。
//  ② 包含判定给上界：excess 逐轴给有符号毫米量、逐边给每侧超出量；不许只回布尔。
//  ③ 三值逻辑：缺字段判 'unknown'，不塌陷成 false（当 0 排除）也不塌陷成 true（当装得下）。
//  ④ 空集合判红：checkAgainstSceneSet([]) 必须抛 ENVELOPE_EMPTY_SET，不许"没有样本所以全通过"。
//  ⑤ 不做长宽互换（除非显式 rotation:true）：换向会把"装不下"错判成"装得下"。
//  ⑥ 纯逻辑纪律：零 THREE / 零 DOM / 零文件 IO / 零时间与随机。
//
// 反向自证：5 个变异体（只判布尔 / unknown 塌陷 / 空集合恒真 / 占地返 0 / 长宽互换）必须全被抓。

import { readFileSync } from 'node:fs';
import {
  ENVELOPE_SCHEMA_VERSION,
  checkAgainstScene,
  checkAgainstSceneSet,
  checkGlassAgainstEnvelope,
  footprintReasonOf,
  loadingEnvelopeOf,
  machineFootprintOf,
  sceneItemGeometry,
  visualEnvelopeOf,
} from '../src/twin/envelope.js';
import { CUTTING, LOADING, FURNACE } from '../src/config/equipment-config.js';
import { VENDOR_PARAMS } from '../src/config/vendor-params.generated.js';

let pass = 0;
let fail = 0;
const ok = (cond, name, detail = '') => {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}${detail ? ' · ' + detail : ''}`);
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ' · ' + detail : ''}`);
  }
};
const near = (a, b, eps = 1e-6) => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= eps;

const rec = (id) => (VENDOR_PARAMS.equipment || []).find((e) => e.equipmentId === id);
const A2436 = rec('EQ-LG-A2436'); // 3600×2440
const A3050 = rec('EQ-LG-A3050'); // 5000×3000
const LDAA1830 = rec('EQ-LG-LDAA1830'); // 3000×1800
const LAD2420 = rec('EQ-LAD-FBH-2420'); // 只有宽度 2400，无装载长度
const NG_B1P50 = rec('EQ-NG-B-1P50'); // 只有型号宽度码，长宽都未公布

console.log('§0 纯逻辑纪律：零 THREE / 零 DOM / 零文件 IO / 零时间与随机');
{
  const envelopeSrc = readFileSync(new URL('../src/twin/envelope.js', import.meta.url), 'utf8');
  const selectionSrc = readFileSync(new URL('../src/twin/selection.js', import.meta.url), 'utf8');
  // 先剥掉注释再扫：文件头注释里本来就写着"零 Date.now()""零 DOM"这些字样
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const [name, raw] of [['envelope.js', envelopeSrc], ['selection.js', selectionSrc]]) {
    const src = strip(raw);
    ok(!/from\s+['"]three['"]|require\(['"]three['"]\)/.test(src), `${name} 零 THREE 依赖`);
    ok(!/\bdocument\.|\bwindow\./.test(src), `${name} 零 DOM 访问`);
    ok(!/node:fs|readFileSync|writeFileSync|require\(['"]fs['"]\)/.test(src), `${name} 零文件 IO`);
    ok(!/Date\.now|new Date\(|Math\.random/.test(src), `${name} 零时间与随机依赖`);
  }
  ok(ENVELOPE_SCHEMA_VERSION === '1.0.0', 'envelope schema 版本已声明', ENVELOPE_SCHEMA_VERSION);
}

console.log('§1 装载包络：mm 与 m 双量纲，缺失即 null（不是 0）');
{
  const env = loadingEnvelopeOf(A2436);
  ok(env.lengthMm === 3600 && env.widthMm === 2440, '兰迪 A2436 装载 3600×2440 mm', `${env.lengthMm}×${env.widthMm}`);
  ok(near(env.lengthM, 3.6) && near(env.widthM, 2.44), '同时给出米制（3.6×2.44 m，供孪生场景用玻璃尺寸）', `${env.lengthM}×${env.widthM}`);
  ok(near(env.areaM2, 8.784, 1e-3), '装载面积 8.784 ㎡（长宽都有值才算）', String(env.areaM2));
  ok(env.complete === true && env.known.length && env.known.width, '长宽齐全 → complete=true');
  ok(env.source.length === 'vendor.maxLengthMm' && env.source.width === 'vendor.maxWidthMm', '包络来源标注到具体字段');

  const lad = loadingEnvelopeOf(LAD2420);
  ok(lad.lengthMm === null, '利奥达装载长度 = null（缺失 ≠ 0）', String(lad.lengthMm));
  ok(lad.widthMm === 2400, '利奥达只有炉宽方向 2400 mm');
  ok(lad.areaM2 === null, '半边缺失 → 面积 null（不是 2400×0=0）', String(lad.areaM2));
  ok(lad.complete === false, '利奥达包络不完整');
  ok(lad.notes.join('|').indexOf('未公布') >= 0, '缺失在 notes 里显式说明「未公布」', lad.notes.join('；'));

  const ng = loadingEnvelopeOf(NG_B1P50);
  ok(ng.lengthMm === null && ng.widthMm === null, '北玻（仅宽度码）长宽都为 null');
  ok(ng.areaM2 === null, '北玻面积 null');

  const zero = loadingEnvelopeOf({ equipmentId: 'X', maxLengthMm: 0, maxWidthMm: 0 });
  ok(zero.lengthMm === null && zero.widthMm === null, '字段为 0 时按未采集处理（0 不是有效装载尺寸）');

  const all = (VENDOR_PARAMS.equipment || []).map((e) => loadingEnvelopeOf(e));
  ok(all.every((e) => e.lengthMm === null || e.lengthMm > 0), '全部 77 条：长度要么 null 要么正数，不存在 0');
  ok(all.every((e) => e.widthMm === null || e.widthMm > 0), '全部 77 条：宽度要么 null 要么正数');
}

console.log('§2 机器占地：与装载包络严格分开，无厂商数据 = null（不是 0）');
{
  ok(machineFootprintOf(A2436) === null, '兰迪 A2436 机器占地 === null（严格等于 null，不是 0 也不是 undefined）', String(machineFootprintOf(A2436)));
  ok(typeof machineFootprintOf(A2436) !== 'number', '占地不是数字（0 会被误当"零占地"参与后续计算）');
  const allNull = (VENDOR_PARAMS.equipment || []).every((e) => machineFootprintOf(e) === null);
  ok(allNull, '数据集没有任何整机外形字段 → 全部 77 条占地为 null');
  const reason = footprintReasonOf(A2436);
  ok(typeof reason === 'string' && reason.indexOf('不等于机器占地') >= 0, '占地未知的中文原因写明「装载尺寸 ≠ 机器占地」', reason);
  ok(footprintReasonOf({ maxLengthMm: 3000, maxWidthMm: 2000, machineLengthMm: 5000, machineWidthMm: 2000 }) === null, '厂商真给了外形时才不再报未知');
  const visual = visualEnvelopeOf(A2436);
  ok(near(visual.maxGlassLengthM, 3.6) && near(visual.maxGlassWidthM, 2.44), '场景可视上界 3.6×2.44 m');
  ok(visual.note.indexOf('不用于设备几何建模') >= 0, '可视上界声明"不用于设备几何建模"');
}

console.log('§3 逐构件包含判定：给逐轴上界与逐边上界（不许只判布尔）');
const CUTTING_SCENE = { label: '切割台', lengthM: CUTTING.table.length, widthM: CUTTING.table.width };
{
  const geo = sceneItemGeometry(CUTTING);
  ok(geo.lengthMm === 6500 && geo.widthMm === 3400, '场景构件几何取自 equipment-config：切割台 6.5×3.4 m', `${geo.lengthMm}×${geo.widthMm}`);

  const r = checkAgainstScene(A2436, CUTTING_SCENE);
  ok(r.fits === true, '兰迪 A2436 装载包络 ≤ 切割台 → fits=true');
  ok(r.excess.lengthMm === -2900, '长边余量 -2900 mm（负 = 有余量，正 = 超出）', String(r.excess.lengthMm));
  ok(r.excess.widthMm === -960, '宽边余量 -960 mm', String(r.excess.widthMm));
  ok(r.excess.totalMm === 0, '总超出量 0');
  ok(r.perEdge.lengthSideAMm === 0 && r.perEdge.widthSideBMm === 0, '逐边超出量都给了数（0 也要给，不能省略字段）');

  const r2 = checkAgainstScene(A3050, CUTTING_SCENE);
  ok(r2.fits === true, '兰迪 A3050（5000×3000）仍装得下切割台');

  // 放大 2.5 m 的假需求：必须判红，且给出每一轴的具体超出量
  const BIG = { equipmentId: 'FAKE-BIG', model: '放大 2.5 m 的假需求', maxLengthMm: 3600 + 2500, maxWidthMm: 2440 + 2500 };
  const rb = checkAgainstScene(BIG, CUTTING_SCENE);
  ok(rb.fits === false, '等比放大 2.5 m 的假需求必红（fits=false）');
  ok(rb.excess.lengthMm === -400, '长轴 6100 mm vs 6500 mm → -400（仍有余量，如实给负值）', String(rb.excess.lengthMm));
  ok(rb.excess.widthMm === 1540, '宽轴 4940 mm vs 3400 mm → +1540 超出', String(rb.excess.widthMm));
  ok(rb.excess.totalMm === 1540, '总超出量 = 逐轴正超出之和 1540');
  ok(rb.perEdge.widthSideAMm === 770 && rb.perEdge.widthSideBMm === 770, '逐边：居中放置时每侧超出 770 mm', `${rb.perEdge.widthSideAMm}/${rb.perEdge.widthSideBMm}`);
  ok(typeof rb.reason === 'string' && rb.reason.indexOf('超出') >= 0, '给出中文判定理由', rb.reason);

  // 上片台用 len/wid 键名（equipment-config 里两套写法），验证归一后仍逐轴给上界
  const rl = checkAgainstScene(BIG, { label: '上片台', lengthM: LOADING.table.len, widthM: LOADING.table.wid });
  ok(rl.fits === false, '放大包络对上片台 2.6×2.6 判红');
  ok(rl.excess.lengthMm === 3500 && rl.excess.widthMm === 2340, '上片台两轴均超出：+3500 / +2340', `${rl.excess.lengthMm}/${rl.excess.widthMm}`);

  // 逐构件判定：误用"组并集包围盒"会把判红判成通过
  const unionFake = { label: '并集包围盒（错误用法）', lengthM: CUTTING.table.length + LOADING.table.len, widthM: CUTTING.table.width };
  ok(checkAgainstScene(A2436, { label: '上片台', lengthM: LOADING.table.len, widthM: LOADING.table.wid }).fits === false, 'A2436 对单构件上片台判红（逐构件判定）');
  ok(checkAgainstScene(A2436, unionFake).fits === true, '同一包络对"并集包围盒"会判绿 —— 正是本模块禁止的用法（差异已被显式记录）');
}

console.log('§4 三值逻辑：缺字段 / 0 尺寸一律 unknown，不塌陷');
{
  const r = checkAgainstScene(LAD2420, CUTTING_SCENE);
  ok(r.fits === 'unknown', '利奥达（无装载长度）→ fits=unknown', String(r.fits));
  ok(r.pass === false, 'unknown 不当作通过（pass=false）');
  ok(r.excess.lengthMm === null && r.excess.widthMm === null, 'unknown 时超出量是 null（不是 0）');
  ok(r.unknown.some((u) => u.indexOf('装载长度') >= 0), 'unknown 列表点名缺的是「装载长度」', r.unknown.join('、'));

  const ng = checkAgainstScene(NG_B1P50, CUTTING_SCENE);
  ok(ng.fits === 'unknown', '北玻（长宽都未公布）→ unknown');

  const zeroScene = checkAgainstScene(A2436, { label: '零尺寸台', lengthM: 0, widthM: 0 });
  ok(zeroScene.fits === 'unknown', '场景尺寸为 0 时判 unknown（0 = 未采集，不是"零米台面"）');
  ok(zeroScene.unknown.some((u) => u.indexOf('零尺寸台') >= 0), 'unknown 列表点名缺的是场景构件尺寸');

  const emptyScene = checkAgainstScene(A2436, { label: '没有尺寸的构件' });
  ok(emptyScene.fits === 'unknown', '构件完全没给尺寸 → unknown（不抛错、也不判通过）');
}

console.log('§5 订单玻璃 vs 装载包络（IMP-10 验收：1.8×2.4 m）');
{
  const glass = { lengthM: 1.8, widthM: 2.4 };
  const r1 = checkGlassAgainstEnvelope(A2436, glass);
  ok(r1.fits === true, '订单 1.8×2.4 m 对兰迪 A2436（3.6×2.44）判通过');
  ok(r1.excess.widthMm === -40, '宽向余量 40 mm（2440-2400，贴边通过也要给出精确余量）', String(r1.excess.widthMm));

  const r2 = checkGlassAgainstEnvelope(LDAA1830, glass);
  ok(r2.fits === false, '订单 1.8×2.4 m 对 LD-A A1830（3.0×1.8）判超出');
  ok(r2.excess.widthMm === 600, '宽向超出 600 mm（2400 vs 1800）', String(r2.excess.widthMm));
  ok(r2.excess.lengthMm === -1200, '长向仍有余量 -1200 mm（逐轴分别给，不合并成一个数）', String(r2.excess.lengthMm));
  ok(r2.rotation === false, '默认不做长宽互换（rotation=false）');

  const r3 = checkGlassAgainstEnvelope(LDAA1830, glass, { rotation: true });
  ok(r3.fits === true, '显式 allowRotation 时才允许换向后通过');
  ok(r3.rotation === true, '换向判定被如实标注（rotation=true，可审计）');

  const r4 = checkGlassAgainstEnvelope(LAD2420, glass);
  ok(r4.fits === 'unknown', '对缺装载长度的机型判 unknown（不是通过也不是超出）');
}

console.log('§6 空集合判红 + 批量汇总');
{
  let threw = null;
  try {
    checkAgainstSceneSet([], CUTTING_SCENE);
  } catch (err) {
    threw = err;
  }
  ok(!!threw && threw.code === 'ENVELOPE_EMPTY_SET', '空集合直接抛 ENVELOPE_EMPTY_SET（先断言非空再判）', threw && threw.code);
  ok(!!threw && threw.message.indexOf('空集合') >= 0, '空集合错误信息写明不允许判通过', threw && threw.message);

  const set = checkAgainstSceneSet([A2436, A3050, LDAA1830], CUTTING_SCENE);
  ok(set.ok === true, '三台都装得下时批量判 ok=true');
  ok(set.summary.fit === 3 && set.summary.misfit === 0 && set.summary.unknown === 0, '汇总计数正确', JSON.stringify(set.summary));

  const mixed = checkAgainstSceneSet([A2436, LAD2420], CUTTING_SCENE);
  ok(mixed.ok === false, '含 unknown 的批量结果不得判 ok（未知 ≠ 安全）', mixed.code);
  ok(mixed.summary.unknown === 1, 'unknown 单独计数', JSON.stringify(mixed.summary));
}

console.log('§7 变异体反向自证：5 个必须被抓');
{
  const glass = { lengthM: 1.8, widthM: 2.4 };
  const BIG = { equipmentId: 'FAKE-BIG', maxLengthMm: 6100, maxWidthMm: 4940 };

  // M1 只判布尔（不给上界）
  const guardHasUpperBound = (r) =>
    r &&
    (r.fits === false || r.fits === true || r.fits === 'unknown') &&
    r.excess &&
    typeof r.excess === 'object' &&
    (r.excess.lengthMm === null || typeof r.excess.lengthMm === 'number') &&
    (r.excess.widthMm === null || typeof r.excess.widthMm === 'number') &&
    r.perEdge &&
    ['lengthSideAMm', 'lengthSideBMm', 'widthSideAMm', 'widthSideBMm'].every((k) => r.perEdge[k] === null || typeof r.perEdge[k] === 'number') &&
    (r.fits !== false || r.excess.lengthMm > 0 || r.excess.widthMm > 0);
  const realBig = checkAgainstScene(BIG, CUTTING_SCENE);
  ok(guardHasUpperBound(realBig), '真实现通过「逐轴给上界」判据', `excess=${realBig.excess.lengthMm}/${realBig.excess.widthMm}`);
  ok(!guardHasUpperBound({ fits: false, excess: true }), '变异体 M1（excess 只回布尔）被抓');
  ok(!guardHasUpperBound({ fits: false, excess: { lengthMm: null, widthMm: null, totalMm: 0 }, perEdge: {} }), '变异体 M1b（判红但不给上界数值）被抓');

  // M2 unknown 塌陷成 false
  const guardUnknownKept = (r) => r.fits === 'unknown' && r.excess.lengthMm === null && Array.isArray(r.unknown) && r.unknown.length > 0;
  const realUnknown = checkAgainstScene(LAD2420, CUTTING_SCENE);
  ok(guardUnknownKept(realUnknown), '真实现通过「unknown 不塌陷」判据');
  ok(!guardUnknownKept({ fits: false, excess: { lengthMm: 0, widthMm: 0, totalMm: 0 }, unknown: [] }), '变异体 M2（unknown 塌陷成 false）被抓');

  // M3 空集合恒真
  const guardEmptySetRed = (runner) => {
    try {
      const r = runner();
      return !!r && r.ok === false;
    } catch (err) {
      return !!err && err.code === 'ENVELOPE_EMPTY_SET';
    }
  };
  ok(guardEmptySetRed(() => checkAgainstSceneSet([], CUTTING_SCENE)), '真实现对空集合判红');
  ok(!guardEmptySetRed(() => ({ ok: true, results: [], summary: { total: 0, fit: 0, misfit: 0, unknown: 0 } })), '变异体 M3（空集合恒真）被抓');
  // 对照组：非空集合不该被判红，说明判据不是"一律红"
  ok(!guardEmptySetRed(() => checkAgainstSceneSet([A2436], CUTTING_SCENE)), '对照组：非空且装得下时判据不误报');

  // M4 机器占地返 0
  const guardFootprintNull = (fp) => fp === null || (typeof fp === 'object' && typeof fp.lengthMm === 'number' && fp.lengthMm > 0);
  ok(guardFootprintNull(machineFootprintOf(A2436)), '真实现通过「占地无据返 null」判据');
  ok(!guardFootprintNull({ lengthMm: 0, widthMm: 0 }), '变异体 M4（占地返 0 冒充已知）被抓');
  ok(!guardFootprintNull(0), '变异体 M4b（占地直接返数字 0）被抓');

  // M5 长宽互换（静默换向会把"装不下"错判成"装得下"）
  const guardNoSilentRotation = (r) => r.fits === false && r.rotation === false;
  const realNoRotate = checkGlassAgainstEnvelope(LDAA1830, glass);
  ok(guardNoSilentRotation(realNoRotate), '真实现通过「默认不换向」判据', `excess=${realNoRotate.excess.widthMm}`);
  // 静默换向的伪实现：把长宽对调后再判，1.8×2.4 会变成"装得下"
  const swapped = checkGlassAgainstEnvelope(LDAA1830, { lengthM: glass.widthM, widthM: glass.lengthM });
  ok(swapped.fits === true, '长宽互换后的伪结果确实是"通过"（说明换向会造成漏判）');
  ok(!guardNoSilentRotation({ fits: swapped.fits, rotation: false }), '变异体 M5（静默长宽互换）被抓');
}

console.log('§8 契约：返回值形状可被面板/测试稳定消费');
{
  const r = checkAgainstScene(A2436, CUTTING_SCENE);
  const keys = Object.keys(r).sort().join(',');
  ok(keys.indexOf('equipmentId') >= 0 && keys.indexOf('scene') >= 0 && keys.indexOf('envelope') >= 0, '返回含 equipmentId / scene / envelope');
  ok(r.sceneLabel === '切割台', '场景名带入结果（便于报告定位到具体构件）', r.sceneLabel);
  ok(Array.isArray(r.unknown) && r.unknown.length === 0, '判定成立时 unknown 为空数组（不是 undefined）');
  // 炉膛：玻璃沿炉长（body.len 17 m）行进，横向受炉宽（body.wid 2.7 m）约束
  const furnaceScene = { label: '炉膛', lengthM: FURNACE.body.len, widthM: FURNACE.body.wid };
  const f2436 = checkAgainstScene(A2436, furnaceScene);
  ok(f2436.scene.lengthMm === 17000 && f2436.scene.widthMm === 2700, '炉体按 body.len/body.wid 归一为 17 m×2.7 m', `${f2436.scene.lengthMm}×${f2436.scene.widthMm}`);
  ok(f2436.fits === true, 'A2436（3.6×2.44）在 17 m 炉长 / 2.7 m 炉宽内装得下');
  const f3050 = checkAgainstScene(A3050, furnaceScene);
  ok(f3050.fits === false && f3050.excess.widthMm === 300, 'A3050 宽 3.0 m 超炉宽 2.7 m → 宽向超出 300 mm', String(f3050.excess.widthMm));
}

console.log('');
console.log(`[test-envelope] 通过 ${pass} / 失败 ${fail}`);
if (fail > 0) process.exit(1);
