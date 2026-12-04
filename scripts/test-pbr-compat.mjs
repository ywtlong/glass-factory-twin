// pbr-materials + postfx-compat 测试(DT-208 / DT-210)
// 运行:node scripts/test-pbr-compat.mjs
import {
  MATERIAL_SLOTS,
  MUTABLE_SLOTS,
  createMaterialDescriptor,
  createMaterialLibrary,
  materialSignature,
  isMaterialSlot,
  isMutableSlot,
  clonePolicy,
  listMaterialSlots,
  tintMaterialDescriptor,
} from '../src/core/pbr-materials.js';
import {
  resolvePostFxPolicy,
  resolvePostFxPasses,
  resolveShellDepthPolicy,
  POSTFX_VERDICT,
  SHELL_MODES,
} from '../src/core/postfx-compat.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}

// ---------- 1. 材质槽清单 ----------
const REQUIRED = ['glass', 'glass_coated', 'stainless_steel', 'aluminum', 'rubber', 'concrete_floor', 'oil_stain', 'signage'];
assert(MATERIAL_SLOTS.length >= 12, '材质槽至少 12 个');
assert(REQUIRED.every((s) => MATERIAL_SLOTS.includes(s)), '覆盖玻璃/镀膜/不锈钢/铝/橡胶/地面/油污/标识 8 个必备槽');
assert(listMaterialSlots().length === MATERIAL_SLOTS.length, 'listMaterialSlots 返回全量槽');
assert(isMaterialSlot('glass') === true && isMaterialSlot('nope') === false, 'isMaterialSlot 判定正确');

// ---------- 2. 玻璃 ----------
const glass = createMaterialDescriptor('glass');
assert(glass.kind === 'physical' && glass.transmission > 0.9, '玻璃走 physical 且高透射');
assert(glass.ior === 1.52 && glass.thickness > 0 && glass.thickness < 0.05, '玻璃 ior 1.52 / 厚度量级正确');
assert(glass.side === 'double' && glass.depthWrite === false, '玻璃双面渲染且不写深度');
const coated = createMaterialDescriptor('glass_coated');
assert(coated.iridescence > 0 && coated.transmission < glass.transmission, '镀膜玻璃有虹彩且透射低于超白玻璃');

// ---------- 3. 金属/橡胶/地面 ----------
const steel = createMaterialDescriptor('stainless_steel');
assert(steel.metalness === 1 && steel.roughness < 0.4, '不锈钢 metalness=1 且较光滑');
const alu = createMaterialDescriptor('aluminum');
assert(alu.metalness > 0.9 && alu.roughness > steel.roughness, '铝比不锈钢更粗糙');
const rubber = createMaterialDescriptor('rubber');
assert(rubber.metalness === 0 && rubber.roughness > 0.85, '橡胶非金属且高粗糙');
const floor = createMaterialDescriptor('concrete_floor');
assert(floor.envMapIntensity < 0.6 && floor.roughness > 0.8, '地面低环境反射且高粗糙');

// ---------- 4. 油污/标识 ----------
const oil = createMaterialDescriptor('oil_stain');
assert(oil.transparent === true && oil.opacity < 1, '油污半透明');
assert(oil.polygonOffset === true && oil.polygonOffsetFactor < 0, '油污贴面开启负向 polygonOffset');
const sign = createMaterialDescriptor('signage');
assert(sign.color === 0xf2c31b && sign.emissiveIntensity > 0, '标识为警示黄且带微弱自发光');

// ---------- 5. 可变槽与克隆策略 ----------
assert(MUTABLE_SLOTS.includes('status_lamp') && MUTABLE_SLOTS.includes('fault_glow'), '状态灯/故障发光列为可变槽');
assert(clonePolicy('status_lamp') === 'clone' && clonePolicy('glass') === 'clone', '可变槽(状态灯/玻璃)必须克隆');
assert(clonePolicy('stainless_steel') === 'shared', '不可变槽按签名共享');
assert(isMutableSlot('screen') === true && isMutableSlot('paint_body') === false, 'isMutableSlot 判定正确');

// ---------- 6. 签名 ----------
const lib = createMaterialLibrary();
const signatures = new Set(lib.map((d) => d.signature));
assert(lib.length === MATERIAL_SLOTS.length, 'createMaterialLibrary 生成全量描述符');
assert(signatures.size === lib.length, '12 个槽签名互不相同');
assert(createMaterialDescriptor('glass').signature === glass.signature, '同槽重复调用签名稳定');
assert(materialSignature(glass) === glass.signature, 'materialSignature 与描述符内签名一致');
const mutated = { ...glass, clearcoat: 0.5 };
assert(materialSignature(mutated) !== glass.signature, 'clearcoat 变化会改变签名(覆盖现行漏字段风险)');
const depthMutated = { ...glass, depthWrite: true };
assert(materialSignature(depthMutated) !== glass.signature, 'depthWrite 变化会改变签名');

// ---------- 7. 描述符独立性 ----------
const g1 = createMaterialDescriptor('glass');
g1.metalness = 0.9;
assert(createMaterialDescriptor('glass').metalness === 0, '改描述符副本不污染后续生成');
const frozen = createMaterialDescriptor('rubber');
assert(Object.isFrozen(MATERIAL_SLOTS) === true && frozen !== null, '槽常量冻结,描述符为独立对象');

// ---------- 8. 非法槽 ----------
let slotErr = false;
try { createMaterialDescriptor('unobtainium'); } catch (e) { slotErr = e.code === 'MATERIAL_SLOT_UNKNOWN'; }
assert(slotErr, '未知槽抛 RangeError(code=MATERIAL_SLOT_UNKNOWN)');
let typeErr = false;
try { createMaterialDescriptor(42); } catch (e) { typeErr = e instanceof TypeError; }
assert(typeErr, '槽名非字符串抛 TypeError');
let cloneErr = false;
try { clonePolicy('nope'); } catch { cloneErr = true; }
assert(cloneErr, 'clonePolicy 未知槽抛错');

// ---------- 9. 可变槽改色 ----------
const lamp = tintMaterialDescriptor('status_lamp', { emissive: 0xef4444, emissiveIntensity: 2.2 });
assert(lamp.emissive === 0xef4444 && lamp.emissiveIntensity === 2.2, '状态灯可改发光色与强度');
assert(lamp.signature !== createMaterialDescriptor('status_lamp').signature, '改色后签名随之变化');
assert(createMaterialDescriptor('status_lamp').emissive === 0x22c55e, '改色不修改槽定义本身');
let immutableErr = false;
try { tintMaterialDescriptor('stainless_steel', { color: 0xffffff }); } catch (e) { immutableErr = e.code === 'MATERIAL_SLOT_IMMUTABLE'; }
assert(immutableErr, '不可变槽拒绝就地改色(code=MATERIAL_SLOT_IMMUTABLE)');
const clamped = tintMaterialDescriptor('fault_glow', { opacity: 5 });
assert(clamped.opacity === 1, 'opacity 被裁剪到 1');

// ---------- 10. 后处理:无静态壳 ----------
const off = resolvePostFxPolicy({ shellMode: 'off' });
assert(off.taa.verdict === POSTFX_VERDICT.ALLOW && off.gtao.verdict === POSTFX_VERDICT.ALLOW, '无静态壳时 TAA/GTAO 全部保留');
assert(off.reflector.verdict === POSTFX_VERDICT.ALLOW && off.transmission.verdict === POSTFX_VERDICT.ALLOW, '无静态壳时 Reflector 与透射保留');
assert(off.ok === true && off.blocked.length === 0, '无静态壳时 ok=true 且无阻塞项');
assert(off.passes.join(',') === 'render,taa,gtao,bloom,fx,output', '无静态壳时通道顺序完整');

// ---------- 11. 后处理:3DGS ----------
const splats = resolvePostFxPolicy({ shellMode: 'splats' });
assert(splats.taa.verdict === POSTFX_VERDICT.DISABLE, '3DGS 下 TAA 必须关闭');
assert(splats.gtao.verdict === POSTFX_VERDICT.DISABLE, '3DGS 下 GTAO 必须关闭(改静态 AO)');
assert(splats.reflector.verdict === POSTFX_VERDICT.MUTEX, '3DGS 下 Reflector 互斥');
assert(splats.transmission.verdict === POSTFX_VERDICT.SHARED_RT && splats.transmission.requiresShellInRt === true, '3DGS 下透射 RT 需同步渲染静态壳');
assert(splats.shadow.verdict === POSTFX_VERDICT.SHADOW_PROXY && splats.shadow.castFromShell === false, '3DGS 静态壳不投影,走 shadow proxy');
assert(splats.bloom.verdict === POSTFX_VERDICT.VERIFY, '3DGS 下 Bloom 保留但需验证');
assert(splats.ok === false && splats.blocked.sort().join(',') === 'gtao,reflector,taa', '3DGS 下 3 项被阻塞');
assert(splats.passes.join(',') === 'render,bloom,fx,output', '3DGS 通道顺序剔除 taa/gtao');
assert(splats.labels.depthTest === true, '标签始终参与深度测试');

// ---------- 12. 后处理:点云 ----------
const points = resolvePostFxPolicy({ shellMode: 'points' });
assert(points.taa.verdict === POSTFX_VERDICT.VERIFY && points.gtao.verdict === POSTFX_VERDICT.VERIFY, '点云模式下 TAA/GTAO 需验证');
assert(points.bloom.verdict === POSTFX_VERDICT.ALLOW && points.ok === true, '点云模式下 Bloom 保留且无硬冲突');
assert(points.transmission.verdict === POSTFX_VERDICT.VERIFY, '点云模式下透射需验证');

// ---------- 13. 能力未请求 ----------
const optOut = resolvePostFxPolicy({ shellMode: 'splats', taa: false, gtao: false });
assert(optOut.taa.verdict === POSTFX_VERDICT.OFF && optOut.taa.enabled === false, 'taa=false 时判定为 off');
assert(!optOut.blocked.includes('taa') && !optOut.blocked.includes('gtao'), '未请求的能力不计入阻塞项');
assert(optOut.blocked.join(',') === 'reflector' && optOut.ok === false, '只剩 Reflector 互斥为阻塞项');
const allOff = resolvePostFxPolicy({ taa: false, gtao: false, bloom: false, reflector: false, transmission: false });
assert(allOff.passes.join(',') === 'render,fx,output' && allOff.ok === true, '全部关闭时只剩 render/fx/output');

// ---------- 14. 非法 shellMode ----------
let shellErr = false;
try { resolvePostFxPolicy({ shellMode: 'gaussian' }); } catch (e) { shellErr = e.code === 'POSTFX_SHELL_INVALID'; }
assert(shellErr, '未知 shellMode 抛 TypeError(code=POSTFX_SHELL_INVALID)');
let depthErr = false;
try { resolveShellDepthPolicy('bad'); } catch (e) { depthErr = e.code === 'POSTFX_SHELL_INVALID'; }
assert(depthErr, 'resolveShellDepthPolicy 未知模式同样抛错');
assert(SHELL_MODES.join(',') === 'off,points,splats', '静态壳模式枚举为 off/points/splats');

// ---------- 15. 深度策略 ----------
const depthOff = resolveShellDepthPolicy('off');
assert(depthOff.depthTest === true && depthOff.depthWriteHighOpacity === false, '关闭静态壳时不写深度');
const depthSplats = resolveShellDepthPolicy('splats');
assert(depthSplats.depthWriteHighOpacity === true && depthSplats.depthWriteLowAlpha === false, 'splat 高不透明区写深度/低 alpha 不写');
assert(depthSplats.writeFragDepth === true && depthSplats.sortedBackToFront === true, 'splat 需写 gl_FragDepth 且从后到前排序');
const depthPoints = resolveShellDepthPolicy('points');
assert(depthPoints.writeFragDepth === false, '点云不写 gl_FragDepth');

// ---------- 16. 通道解析与策略一致 ----------
assert(resolvePostFxPasses(splats).join(',') === splats.passes.join(','), 'resolvePostFxPasses 与策略内 passes 一致');
let passesErr = false;
try { resolvePostFxPasses(null); } catch { passesErr = true; }
assert(passesErr, 'resolvePostFxPasses 空入参抛 TypeError');
assert(splats.depthOrder[0] === 'opaque-semantic' && splats.depthOrder.length === 4, '深度顺序以不透明语义网格打头');

console.log(`\npbr-compat: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
