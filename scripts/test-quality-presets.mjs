// T-075 性能档位切换冒烟测试(node 纯逻辑层,零 THREE 零 DOM)
// 验证:① QUALITY 配置三档齐备 + 默认档 high(默认值=现值原则,与 ENV/renderer 现值一致)
//      ② normalizeQualitySettings 部分覆盖合并 + 未知档回退默认
//      ③ describeQuality 每档期望旋钮(中档降阴影+关 GTAO / 低档全关)
//      ④ 工厂 apply 写旋钮到假对象(renderer/sun/postfx/cameraFX)+ resize 回调
//      ⑤ 阴影贴图 r185 重建语义(dispose + 置空)
//      ⑥ 未知档位 / 总开关关 → apply 拒绝且零改动
//      ⑦ snapshot 实时旋钮(独立核对点)
import { QUALITY, ENV } from '../src/config/factory-layout.js';
import { normalizeQualitySettings, describeQuality, createQualityPresets } from '../src/fx/quality-presets.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① QUALITY 配置:三档齐备 + 默认档 = 现值(默认值=现值原则)');
{
  const s = normalizeQualitySettings();
  ok(s.enabled === true, '总开关默认开');
  ok(s.default === 'medium', `默认档位 medium(T-102 激进性能优化,实际 ${s.default})`);
  ok(['high', 'medium', 'low'].every((id) => s.presets[id]), '档位 id 集合 {high,medium,low}');
  ok(s.presets.high.label === '高' && s.presets.medium.label === '中' && s.presets.low.label === '低', '档位按钮中文文案(高/中/低)');
  // 高档 = 现默认视觉:与 ENV / renderer 现值逐项一致
  ok(s.presets.high.shadowSize === ENV.sun.shadowMapSize, `高档阴影贴图 = ENV.sun.shadowMapSize ${ENV.sun.shadowMapSize}(实际 ${s.presets.high.shadowSize})`);
  ok(s.presets.high.pixelRatio === 2, '高档像素比封顶 = 2(core/renderer 现值)');
  ok(s.presets.high.transmission === 0.5, '高档玻璃透射 = 0.5(core/renderer 现值)');
  ok(s.presets.high.postfx && s.presets.high.bloom && s.presets.high.ssao && s.presets.high.vignette, '高档全特效开(POSTFX 主开关/辉光/遮蔽 + 暗角 = 现默认)');
  ok(s.presets.high.bokeh === false, '高档景深关(开销大,演示手动开,不进档位)');
  // 2026-11-09 性能旋钮:高档保留 PBR 折射,中/低档关闭透射二次全场景渲染
  ok(s.presets.high.glassRefraction === true, '高档保留玻璃物理折射(演示玻璃质感)');
  ok(s.presets.medium.glassRefraction === false && s.presets.low.glassRefraction === false,
    '中/低档关玻璃折射(实测省 7676 drawCalls/帧)');
}

console.log('② normalize:部分覆盖合并 + 未知档回退默认');
{
  const s = normalizeQualitySettings({
    default: 'medium',
    presets: { medium: { label: '中', shadowSize: 2048 } },
  });
  ok(s.default === 'medium', '部分覆盖:default 生效');
  ok(s.presets.medium.shadowSize === 2048 && s.presets.medium.shadow === true, '部分覆盖:缺省字段回退默认(shadow=true)');
  ok(s.presets.medium.pixelRatio === 2 && s.presets.medium.transmission === 0.5, '部分覆盖:其余旋钮用默认值');
  const bad = normalizeQualitySettings({ presets: {} });
  ok(bad.default === undefined, '空 presets 防御(default 无定义不崩)');
  const noDef = normalizeQualitySettings({ presets: { a: { label: 'A' }, b: { label: 'B' } } });
  ok(noDef.default === 'a', '未给 default → 取首个档位');
}

console.log('③ describeQuality:每档期望旋钮(冒烟/探针共用描述)');
{
  const m = describeQuality(QUALITY, 'medium');
  ok(m.id === 'medium' && m.label === '中', '中档描述(id/label)');
  ok(m.pixelRatio === 1.5, '中档像素比 1.5(填充量降 44%)');
  ok(m.shadow === true && m.shadowSize === 2048, `中档阴影开 + 贴图 2048(实际 ${m.shadowSize})`);
  ok(m.ssao === false && m.bloom === true && m.postfx === true, '中档关 GTAO(最大省项)保留辉光');
  ok(m.vignette === true && m.bokeh === false, '中档暗角保留/景深关');
  ok(m.glassRefraction === false, '中档描述含玻璃折射关(描述与实现同源)');
  const l = describeQuality(QUALITY, 'low');
  ok(l.pixelRatio === 1, '低档像素比 1');
  ok(l.shadow === false, '低档关阴影(跳过阴影深度 pass)');
  ok(l.transmission === 0.25, '低档玻璃透射 0.25');
  ok(l.postfx === false && l.bloom === false && l.ssao === false, '低档后处理全关(直接渲染)');
  ok(l.vignette === false && l.bokeh === false, '低档相机效果全关');
  const unk = describeQuality(QUALITY, 'nope');
  ok(unk.id === 'medium', `未知档位回退默认档(实际 ${unk.id})`);
}

console.log('④ 工厂 apply:写旋钮到假对象 + resize 回调');
{
  globalThis.devicePixelRatio = 2; // 模拟高清屏(node 默认无 dpr;真实浏览器 dpr≥2 时 min(dpr,档位值)=档位值)
  const calls = [];
  const fakeRenderer = {
    setPixelRatio: (v) => calls.push(['px', v]),
    getPixelRatio: () => 1,
    shadowMap: { enabled: true },
    transmissionResolutionScale: 0.5,
  };
  const fakeSun = { shadow: { mapSize: { x: 4096, set(x, y) { this.x = x; calls.push(['sz', x]); } }, map: null } };
  const fakePostfx = {
    setEnabled: (v) => calls.push(['pf', v]),
    setBloom: (v) => calls.push(['bl', v]),
    setSSAO: (v) => calls.push(['ao', v]),
    snapshot: () => ({ enabled: true, bloom: { enabled: true }, ssao: { enabled: true } }),
  };
  const fakeCam = {
    setVignette: (v) => calls.push(['vi', v]),
    setBokeh: (v) => calls.push(['bk', v]),
    snapshot: () => ({ vignette: { enabled: true } }),
  };
  let resized = 0;
  const refractionCalls = [];
  const fakeRefraction = {
    set: (v) => { refractionCalls.push(v); return v; },
    get: () => (refractionCalls.length ? !!refractionCalls[refractionCalls.length - 1] : true),
  };
  const q = createQualityPresets({ renderer: fakeRenderer, sun: fakeSun, postfx: fakePostfx, cameraFX: fakeCam, settings: QUALITY, glassRefraction: fakeRefraction, resize: () => { resized += 1; } });
  ok(q.snapshot().current === 'medium', '初始 current = 默认档 medium(T-102)');
  ok(q.apply('medium') === true, 'apply(medium) 返回 true');
  ok(calls.some((c) => c[0] === 'px' && c[1] === 1.5), 'renderer.setPixelRatio(1.5) 已写');
  ok(calls.some((c) => c[0] === 'sz' && c[1] === 2048), 'sun.shadow.mapSize.set(2048) 已写');
  ok(fakeRenderer.shadowMap.enabled === true, '中档阴影总开关保持开');
  ok(calls.some((c) => c[0] === 'ao' && c[1] === false), 'GTAO 关闭已写');
  ok(calls.some((c) => c[0] === 'bl' && c[1] === true) && calls.some((c) => c[0] === 'pf' && c[1] === true), '辉光/主开关保持开');
  ok(calls.some((c) => c[0] === 'vi' && c[1] === true) && calls.some((c) => c[0] === 'bk' && c[1] === false), '暗角开/景深关已写');
  ok(resized === 1, 'resize 回调触发(像素比变化后 composer 重分配)');
  ok(q.snapshot().current === 'medium', 'current 更新为 medium');
  ok(q.snapshot().knobs.shadowSize === 2048, 'snapshot 实时旋钮读 sun.mapSize.x(独立核对点)');
  ok(refractionCalls.includes(false), 'apply(medium) 已调用玻璃折射开关 set(false)');
  ok(q.snapshot().knobs.glassRefraction === false, 'snapshot 玻璃折射旋钮回读真实值(非 preset 自描述)');
  ok(q.apply('medium') === true, '重复 apply 同档位幂等(返回 true)');
  ok(q.apply('nope') === false, '未知档位 apply 返回 false');
  ok(q.snapshot().current === 'medium', '未知档位不改当前状态');
}

console.log('⑤ 阴影贴图 r185 重建语义(dispose + 置空)');
{
  let disposed = 0;
  const calls = [];
  const fakeRenderer = {
    setPixelRatio: () => {}, getPixelRatio: () => 1,
    shadowMap: { enabled: true },
    transmissionResolutionScale: 0.5,
  };
  const fakeMap = { dispose: () => { disposed += 1; }, depthTexture: { dispose: () => {} } };
  const fakeSun = {
    shadow: {
      mapSize: { set: (x) => calls.push(x) },
      map: fakeMap,
    },
  };
  const q = createQualityPresets({ renderer: fakeRenderer, sun: fakeSun, settings: QUALITY });
  q.apply('low');
  ok(disposed === 1, '阴影贴图 dispose 一次(旧 RT 释放)');
  ok(fakeSun.shadow.map === null, 'shadow.map 置空(r185 仅 map===null 才重建)');
  ok(calls[0] === 1024, '低档 mapSize.set(1024) 已写');
  ok(fakeRenderer.shadowMap.enabled === false, '低档 renderer.shadowMap.enabled 关闭');
  ok(fakeRenderer.transmissionResolutionScale === 0.25, '低档玻璃透射 0.25 已写');
}

console.log('⑥ 总开关关:apply 拒绝且零改动');
{
  let wrote = 0;
  const fakeRenderer = {
    setPixelRatio: () => { wrote += 1; }, getPixelRatio: () => 1,
    shadowMap: { enabled: true },
    transmissionResolutionScale: 0.5,
  };
  let refractionWrites = 0;
  const q = createQualityPresets({
    renderer: fakeRenderer,
    glassRefraction: { set: () => { refractionWrites += 1; }, get: () => true },
    settings: { enabled: false, default: 'high', presets: { high: { label: '高' } } },
  });
  ok(q.snapshot().enabled === false, 'enabled=false 快照');
  ok(q.apply('high') === false, 'enabled=false 时 apply 拒绝');
  ok(wrote === 0, '零改动(未写任何旋钮)');
  ok(refractionWrites === 0, 'enabled=false 时玻璃折射开关亦零写入');
  ok(q.snapshot().current === '', 'current 空(档位系统停用)');
}

console.log(`\nT-075 冒烟:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
