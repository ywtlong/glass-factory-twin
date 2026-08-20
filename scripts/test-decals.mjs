// 设备铭牌/警示标识/镜面抛光区配置与贴图工厂冒烟测试(T-061,node 直接跑):node scripts/test-decals.mjs
// 断言:
//   ① DECALS 配置 schema:铭牌(数量/文本含中文/英文副行/尺寸>0/坐标与朝向有限)、警示牌、警示条;
//   ② 立牌不侵入 AGV 南主干道(z∈31.5..34.5 禁区);镜面抛光区在钢化线东侧空地(不与设备重叠);
//   ③ FLOOR.reflect schema:enabled/尺寸/分辨率/位置/边框合法;
//   ④ 贴图工厂 DOM 守卫:node 无 document 环境下 makeNameplateTexture / makeWarningTexture /
//     makeHazardStripeTexture 全部返回 null(防 T-056 同款 ReferenceError 崩溃);
//   ⑤ 铭牌文本唯一(无重复,每台设备独立标识)。
// 渲染层实际效果(落地立牌/黄黑警示条/镜面倒影)由无头探针 probe-t061.cjs + 截图验证。
import { DECALS, FLOOR } from '../src/config/factory-layout.js';
import { makeNameplateTexture, makeWarningTexture, makeHazardStripeTexture } from '../src/factory/decals.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}
const isFin = (v) => Number.isFinite(v);

// —— ① DECALS 铭牌配置 schema ——
ok(Array.isArray(DECALS.nameplates) && DECALS.nameplates.length >= 8, `nameplates 数量=${DECALS.nameplates.length}(≥8 台主要设备铭牌)`);
const npTexts = new Set();
for (const d of DECALS.nameplates) {
  ok(typeof d.text === 'string' && d.text.length > 0 && /[\u4e00-\u9fa5]/.test(d.text), `铭牌文本含中文:「${d.text}」`);
  ok(typeof d.sub === 'string' && d.sub.length > 0, `铭牌英文副行:「${d.sub}」`);
  ok(d.w > 0 && d.h > 0, `铭牌尺寸 ${d.w}×${d.h} > 0`);
  ok(isFin(d.x) && isFin(d.z) && isFin(d.ry), `铭牌坐标/朝向有限 (${d.x},${d.z},ry=${d.ry})`);
  npTexts.add(d.text);
}
ok(npTexts.size === DECALS.nameplates.length, '铭牌文本互不重复(每台设备独立标识)');

// —— ② 警示牌 / 警示条 schema ——
ok(Array.isArray(DECALS.warnings) && DECALS.warnings.length >= 3, `warnings 数量=${DECALS.warnings.length}(≥3)`);
for (const d of DECALS.warnings) {
  ok(typeof d.text === 'string' && /[\u4e00-\u9fa5]/.test(d.text), `警示语含中文:「${d.text}」`);
  ok(d.w > 0 && d.h > 0 && isFin(d.x) && isFin(d.z) && isFin(d.ry), `警示牌尺寸/坐标有限`);
}
ok(Array.isArray(DECALS.stripes) && DECALS.stripes.length >= 1, `stripes 数量=${DECALS.stripes.length}`);
for (const d of DECALS.stripes) {
  ok(d.len > 0 && d.w > 0 && isFin(d.x) && isFin(d.z), `警示条长度/宽度/坐标有限`);
}

// —— ③ 立牌不侵入 AGV 车道(南主干道 z∈31.5..34.5 禁区);镜面抛光区不压设备 ——
const allStands = [...DECALS.nameplates, ...DECALS.warnings];
for (const d of allStands) {
  ok(!(d.z > 31.5 && d.z < 34.5), `立牌「${d.text}」z=${d.z} 避开南主干道(31.5..34.5)`);
}
const rf = FLOOR.reflect;
ok(rf.x - rf.w / 2 > 4, `镜面抛光区西缘 x=${rf.x - rf.w / 2} > 4(钢化线东侧空地,不压设备)`);

// —— ④ FLOOR.reflect schema ——
ok(rf.enabled === false, `reflect.enabled=${rf.enabled}(T-102 激进性能优化:镜面抛光区默认关闭,规避每帧二次全场景渲染)`);
ok(rf.w > 0 && rf.d > 0, `反射区尺寸 ${rf.w}×${rf.d} > 0`);
ok(rf.textureWidth > 0 && rf.textureHeight > 0, `反射 RT ${rf.textureWidth}×${rf.textureHeight}`);
ok(isFin(rf.x) && isFin(rf.z) && isFin(rf.y), `反射区位置有限 (${rf.x},${rf.y},${rf.z})`);
ok(rf.clipBias >= 0 && rf.multisample >= 0, `clipBias=${rf.clipBias} multisample=${rf.multisample}(合法)`);
ok(rf.border && rf.border.w > 0 && Number.isInteger(rf.border.color), `警示边框宽 ${rf.border?.w} 色 0x${rf.border?.color?.toString(16)}`);

// —— ⑤ 贴图工厂 DOM 守卫(node 无 document → null,不崩溃) ——
ok(makeNameplateTexture('测试', 'TEST') === null, 'makeNameplateTexture DOM 守卫返回 null(node 安全)');
ok(makeWarningTexture('当心') === null, 'makeWarningTexture DOM 守卫返回 null(node 安全)');
ok(makeHazardStripeTexture() === null, 'makeHazardStripeTexture DOM 守卫返回 null(node 安全)');

console.log(`\n通过 ${n}/${n} 项断言 ✔`);
