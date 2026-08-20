// 后期处理管线配置与纯逻辑冒烟测试(T-058,node 直接跑):node scripts/test-postfx.mjs
// 断言:
//   ① POSTFX 配置默认值(主开关开 / bloom 三参 / ssao 参数族 / taa 默认关);
//   ② normalizeSettings 部分覆盖合并(单字段覆盖不破坏其余默认);
//   ③ describePipeline 管线描述(默认 [render,ssao,bloom,output];全关 [render,output];
//     TAA 开 → 头部顶替 RenderPass 为 [taa,...]);
//   ④ 模块导入冒烟(three/addons 后处理在 node 下可加载,无 WebGL 依赖不崩);
// 渲染层实际视觉效果(辉光/接触暗影/AA)由无头探针 probe-t058.cjs + 截图验证。
import { POSTFX } from '../src/config/factory-layout.js';
import { normalizeSettings, describePipeline } from '../src/fx/postfx.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}

// —— ① POSTFX 配置默认值 ——
ok(POSTFX.enabled === true, `POSTFX.enabled=${POSTFX.enabled}(主开关默认开)`);
ok(POSTFX.bloom.enabled === true && POSTFX.bloom.strength > 0 && POSTFX.bloom.radius > 0 && POSTFX.bloom.threshold > 0 && POSTFX.bloom.threshold < 1,
  `bloom 默认(开,strength=${POSTFX.bloom.strength}/radius=${POSTFX.bloom.radius}/threshold=${POSTFX.bloom.threshold})`);
ok(POSTFX.ssao.enabled === true && Number.isInteger(POSTFX.ssao.samples) && POSTFX.ssao.samples >= 8 && POSTFX.ssao.samples <= 64,
  `ssao 默认(开,samples=${POSTFX.ssao.samples}/scale=${POSTFX.ssao.scale}/blend=${POSTFX.ssao.blendIntensity})`);
ok(POSTFX.ssao.pdRings >= 1 && POSTFX.ssao.pdSamples >= 4 && POSTFX.ssao.pdRadiusExponent >= 1, `ssao 去噪参数健全(pdRings=${POSTFX.ssao.pdRings}/pdSamples=${POSTFX.ssao.pdSamples})`);
ok(POSTFX.taa.enabled === false, `taa 默认关闭(enabled=${POSTFX.taa.enabled},产线运动残影,暂停定格时手动开启)`);
ok(POSTFX.taa.sampleLevel === 0 && Number.isInteger(POSTFX.taa.sampleLevel), `taa.sampleLevel=${POSTFX.taa.sampleLevel}(每帧 2^level 次采样)`);

// —— ② normalizeSettings 部分覆盖合并 ——
const s1 = normalizeSettings();
ok(s1.enabled === true && s1.bloom.enabled === true && s1.ssao.enabled === true && s1.taa.enabled === false, `normalizeSettings() 空参 → 全默认(与 POSTFX 一致)`);
const s2 = normalizeSettings({ bloom: { strength: 0.9 }, ssao: { samples: 8 }, taa: { enabled: true } });
ok(s2.bloom.strength === 0.9 && s2.bloom.radius === POSTFX.bloom.radius && s2.bloom.enabled === true, `单字段覆盖合并(strength=0.9,radius 保持默认)`);
ok(s2.ssao.samples === 8 && s2.ssao.scale === POSTFX.ssao.scale && s2.ssao.enabled === true, `ssao 覆盖合并(samples=8,scale 保持默认)`);
ok(s2.taa.enabled === true, `taa 显式开启生效`);
const s3 = normalizeSettings({ enabled: false, ssao: { enabled: false } });
ok(s3.enabled === false && s3.ssao.enabled === false && s3.bloom.enabled === true, `enabled=false + ssao=false 覆盖生效(bloom 仍默认开)`);
const s4 = normalizeSettings({ taa: { enabled: false } });
ok(s4.taa.enabled === false, `taa 显式 false 保持关(默认关,显式关语义一致)`);

// —— ③ describePipeline 管线描述(与 src/fx/postfx.js 实际建链一致) ——
ok(JSON.stringify(describePipeline()) === JSON.stringify(['render', 'ssao', 'bloom', 'output']), `默认管线 [render,ssao,bloom,output]:${JSON.stringify(describePipeline())}`);
ok(JSON.stringify(describePipeline({ bloom: { enabled: false } })) === JSON.stringify(['render', 'ssao', 'output']), `关 bloom → [render,ssao,output]`);
ok(JSON.stringify(describePipeline({ ssao: { enabled: false }, bloom: { enabled: false } })) === JSON.stringify(['render', 'output']), `关 ssao+bloom → [render,output]`);
ok(JSON.stringify(describePipeline({ taa: { enabled: true } })) === JSON.stringify(['taa', 'ssao', 'bloom', 'output']), `开 TAA → TAA 顶替 RenderPass:[taa,ssao,bloom,output]`);
ok(JSON.stringify(describePipeline({ enabled: false })) === JSON.stringify(['render', 'ssao', 'bloom', 'output']), `主开关关不影响管线描述(渲染走直接路径,pass 链仍按配置可切换)`);

// —— ④ 模块导入冒烟(three/addons 后处理可在 node 加载,构造需 WebGL 留浏览器) ——
const mod = await import('../src/fx/postfx.js');
ok(typeof mod.createPostFX === 'function' && typeof mod.normalizeSettings === 'function' && typeof mod.describePipeline === 'function', `postfx 模块导出齐备(createPostFX/normalizeSettings/describePipeline)`);
ok(typeof mod.describePipeline(POSTFX).every === 'function', `describePipeline 返回数组(纯逻辑可测)`);

console.log(`\n全部 ${n} 项通过 ✓`);
