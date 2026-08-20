// 相机效果冒烟测试(T-064,node 直接跑):node scripts/test-camera-fx.mjs
// 断言:
//   ① normalizeCameraFxSettings:默认值(与 CAMERAFX 配置段一致)/部分覆盖/非法值防御;
//   ② describeCameraFx:默认链 [vignette] / 景深开 → [bokeh,vignette] / 全关 → [];
//   ③ createCameraFX 工厂(注入假 host,pass 对象构造不触碰 WebGL):
//      注册 2 个 pass(顺序 vignette → bokeh)、初始 enabled(暗角 1/景深 0)、
//      setVignette/setBokeh 联动 pass.enabled、applyBokehParams 运行时调参、
//      snapshot 真实 pass 状态核对(防"自描述与实现漂移")、全字段无 NaN。
import { CAMERAFX } from '../src/config/factory-layout.js';
import { normalizeCameraFxSettings, describeCameraFx, createCameraFX } from '../src/fx/camera-fx.js';

let n = 0;
function ok(cond, msg) {
  n++;
  if (!cond) {
    console.error(`✗ [${n}] ${msg}`);
    process.exit(1);
  }
  console.log(`✓ [${n}] ${msg}`);
}
const near = (a, b, tol = 0.001) => Math.abs(a - b) <= tol;

// —— ① normalizeCameraFxSettings ——
const d1 = normalizeCameraFxSettings();
ok(d1.vignette.enabled === true, `默认暗角 enabled=true`);
ok(near(d1.vignette.offset, CAMERAFX.vignette.offset), `默认暗角 offset=${d1.vignette.offset} 与配置一致`);
ok(near(d1.vignette.darkness, CAMERAFX.vignette.darkness), `默认暗角 darkness=${d1.vignette.darkness} 与配置一致`);
ok(d1.bokeh.enabled === false, `默认景深 enabled=false(保性能)`);
ok(near(d1.bokeh.focus, CAMERAFX.bokeh.focus), `默认景深 focus=${d1.bokeh.focus} 与配置一致`);
ok(near(d1.bokeh.aperture, CAMERAFX.bokeh.aperture), `默认景深 aperture=${d1.bokeh.aperture} 与配置一致`);
ok(near(d1.bokeh.maxblur, CAMERAFX.bokeh.maxblur), `默认景深 maxblur=${d1.bokeh.maxblur} 与配置一致`);
const d2 = normalizeCameraFxSettings({ vignette: { darkness: 0.8 }, bokeh: { enabled: true, focus: 80 } });
ok(near(d2.vignette.darkness, 0.8), `部分覆盖暗角 darkness=0.8`);
ok(d2.bokeh.enabled === true, `部分覆盖景深 enabled=true`);
ok(near(d2.bokeh.focus, 80), `部分覆盖景深 focus=80`);
ok(near(d2.vignette.offset, 1.15), `未覆盖字段保留默认 offset=1.15`);
ok(normalizeCameraFxSettings({ vignette: { enabled: false } }).vignette.enabled === false, `显式 enabled=false → false`);
ok(normalizeCameraFxSettings({ vignette: { enabled: 0 } }).vignette.enabled === true, `enabled=0 → true(与 POSTFX ! = false 同族约定,仅显式 false 关闭)`);
ok(normalizeCameraFxSettings({ bokeh: { enabled: true } }).bokeh.enabled === true, `显式 enabled=true → true`);
ok(normalizeCameraFxSettings({ bokeh: { enabled: 1 } }).bokeh.enabled === false, `enabled=1 → false(与 POSTFX TAA === true 同族约定,仅显式 true 开启)`);
ok(Number.isFinite(normalizeCameraFxSettings({}).vignette.darkness), `空对象归一化无 NaN`);

// —— ② describeCameraFx ——
const c1 = describeCameraFx();
ok(JSON.stringify(c1) === JSON.stringify(['vignette']), `默认链 [vignette](实际 ${c1.join(',')})`);
const c2 = describeCameraFx({ bokeh: { enabled: true } });
ok(JSON.stringify(c2) === JSON.stringify(['bokeh', 'vignette']), `景深开 → [bokeh,vignette](实际 ${c2.join(',')})`);
const c3 = describeCameraFx({ vignette: { enabled: false }, bokeh: { enabled: false } });
ok(c3.length === 0, `全关 → 空链`);
ok(describeCameraFx({ vignette: { enabled: false } })[0] === undefined, `仅关暗角 → 链空(vignette 是唯一默认项)`);

// —— ③ createCameraFX 工厂(假 host,node 可测;pass 对象构造不触碰 WebGL) ——
const registered = [];
const fakeHost = {
  registerFXPass(pass, { enabled } = {}) {
    pass.enabled = !!enabled;
    registered.push({ name: pass.constructor.name, pass, enabled: pass.enabled });
    return pass;
  },
  listFXPasses() {
    return registered.map((r) => ({ name: r.name, enabled: r.pass.enabled }));
  },
};
const fx = createCameraFX({ scene: {}, camera: { aspect: 1, near: 0.1, far: 1000 }, host: fakeHost });
const snap0 = fx.snapshot();
ok(registered.length === 2, `工厂注册 2 个 pass(实际 ${registered.length})`);
ok(registered[0].name === 'ShaderPass', `第 1 个注册 = ShaderPass(暗角)(实际 ${registered[0].name})`);
ok(registered[1].name === 'BokehPass', `第 2 个注册 = BokehPass(景深)(实际 ${registered[1].name})`);
ok(registered[0].enabled === true && registered[1].enabled === false, `初始暗角 enabled=1/景深 enabled=0(实际 ${registered[0].enabled}/${registered[1].enabled})`);
ok(snap0.vignette.active === true && snap0.bokeh.active === false, `快照 active 与初始开关一致`);
ok(near(snap0.vignette.uniformOffset, 1.15) && near(snap0.vignette.uniformDarkness, 0.55), `暗角 uniforms 已写 offset/darkness(实际 ${snap0.vignette.uniformOffset}/${snap0.vignette.uniformDarkness})`);
ok(JSON.stringify(snap0.chain) === JSON.stringify(['vignette']), `快照 chain = [vignette]`);

// 开关联动真实 pass
fx.setVignette(false);
ok(registered[0].pass.enabled === false, `setVignette(false) → ShaderPass.enabled=false`);
ok(fx.snapshot().vignette.enabled === false && fx.snapshot().vignette.passEnabled === false, `快照暗角 enabled/passEnabled 同步 false`);
fx.setBokeh(true);
ok(registered[1].pass.enabled === true, `setBokeh(true) → BokehPass.enabled=true`);
ok(fx.snapshot().bokeh.active === true, `快照景深 active=true`);
ok(JSON.stringify(fx.snapshot().chain) === JSON.stringify(['bokeh']), `快照 chain 更新为 [bokeh](暗角上一步已关,实际 ${fx.snapshot().chain.join(',')})`);

// 运行时调参
fx.applyBokehParams({ focus: 80, aperture: 0.03 });
const s2 = fx.snapshot();
ok(near(s2.bokeh.focus, 80) && near(s2.bokeh.uniformFocus, 80), `applyBokehParams focus → 快照 + uniform 同步 80(实际 ${s2.bokeh.focus}/${s2.bokeh.uniformFocus})`);
ok(near(s2.bokeh.aperture, 0.03) && near(s2.bokeh.uniformAperture, 0.03), `applyBokehParams aperture → uniform 同步 0.03`);

// 回切 + 无 NaN
fx.setVignette(true);
fx.setBokeh(false);
const s3 = fx.snapshot();
ok(JSON.stringify(s3.chain) === JSON.stringify(['vignette']), `回切后链回 [vignette]`);
ok(
  [s3.vignette.offset, s3.vignette.darkness, s3.bokeh.focus, s3.bokeh.aperture, s3.bokeh.maxblur].every(Number.isFinite),
  `快照数值字段全部有限(无 NaN)`
);

// 宿主缺省(无 host)时工厂可建,快照不炸
const fxNoHost = createCameraFX({ scene: {}, camera: { aspect: 1 } });
const s4 = fxNoHost.snapshot();
ok(s4.vignette.enabled === true && s4.bokeh.enabled === false, `无 host 时工厂仍可创建,快照正常`);

console.log(`\n相机效果冒烟 ${n} 项全部通过`);
