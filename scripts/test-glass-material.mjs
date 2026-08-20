// 玻璃材质配置契约冒烟测试(T-056,纯配置零 DOM 依赖):node scripts/test-glass-material.mjs
// 断言 MATERIALS.glass 的 PBR 物理玻璃参数齐备且量纲自洽;渲染层实际效果
// (MeshPhysicalMaterial 生效/transmission/衰减青绿/法线贴图)由无头探针 probe-t056.cjs 验证。
// 惯例:逐项断言,失败即抛错退出(exit 1),与既有测试脚本风格一致。
import { MATERIALS } from '../src/config/materials-config.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— T-056 PBR 物理玻璃参数(折射/反射、厚度感、边缘青绿、贴图法线) ——
ok(MATERIALS.glass.transmission === 1, `glass.transmission=1(全透射 → 真实折射/反射)`);
ok(MATERIALS.glass.ior === 1.5, `glass.ior=1.5(玻璃标准折射率)`);
ok(typeof MATERIALS.glass.thickness === 'number' && MATERIALS.glass.thickness > 0, `glass.thickness=${MATERIALS.glass.thickness}(感知厚度>0,体积衰减距离)`);
ok(typeof MATERIALS.glass.attenuationColor === 'number' && MATERIALS.glass.attenuationColor > 0, `glass.attenuationColor=0x${MATERIALS.glass.attenuationColor.toString(16)}(青绿衰减色)`);
ok(typeof MATERIALS.glass.attenuationDistance === 'number' && MATERIALS.glass.attenuationDistance > 0, `glass.attenuationDistance=${MATERIALS.glass.attenuationDistance}(衰减距离>0,越小越绿)`);
ok(MATERIALS.glass.normal && typeof MATERIALS.glass.normal.scale === 'number' && MATERIALS.glass.normal.scale > 0, `glass.normal.scale=${MATERIALS.glass.normal.scale}(法线贴图强度>0)`);
ok(MATERIALS.glass.normal.waves > 0 && MATERIALS.glass.normal.amp > 0, `glass.normal.waves=${MATERIALS.glass.normal.waves}/amp=${MATERIALS.glass.normal.amp}(波纹参数齐备)`);
ok(MATERIALS.glass.roughness < 0.2, `glass.roughness=${MATERIALS.glass.roughness}(低粗糙度,镜面反射)`);
ok(MATERIALS.glass.metalness === 0, `glass.metalness=0(玻璃非金属)`);
ok(MATERIALS.glass.envMapIntensity > 1, `glass.envMapIntensity=${MATERIALS.glass.envMapIntensity}(强环境反射)`);
ok(typeof MATERIALS.glass.opacity === 'number' && MATERIALS.glass.opacity > 0 && MATERIALS.glass.opacity <= 1, `glass.opacity=${MATERIALS.glass.opacity}(透明度合法)`);

// —— 既有材质类别不受影响(回归护栏) ——
ok(MATERIALS.brushed.metalness === 1 && MATERIALS.brushed.brush.lines > 0, `brushed 拉丝不锈钢参数未变(lines=${MATERIALS.brushed.brush.lines})`);
ok(typeof MATERIALS.painted.roughness === 'number' && MATERIALS.painted.roughness > 0, `painted 烤漆金属参数未变(r=${MATERIALS.painted.roughness})`);
ok(MATERIALS.rubber.roughness > 0.5, `rubber 橡胶参数未变(r=${MATERIALS.rubber.roughness})`);
ok(typeof MATERIALS.plastic.envMapIntensity === 'number' && MATERIALS.plastic.envMapIntensity > 0, `plastic 塑料参数未变(env=${MATERIALS.plastic.envMapIntensity})`);

console.log(`\n玻璃材质配置契约 ${n}/${n} 通过`);
