// B-102 地坪反射运行时开关冒烟测试(node 直接跑):node scripts/test-floor-reflect-toggle.mjs
// 背景:Reflector 每帧对全场景做二次渲染(512² RT),是集成显卡的帧率杀手 → 开场默认关闭;
//      本次交付"运行时开关",目标是把"改 config 重启"变成"演示时一键开/关",且关闭态
//      每帧开销必须回到零(靠 visible=false 让 Three.js 整棵子树跳过遍历,而非反复建/销 RT)。
// 断言:
//   ① FLOOR.reflect 配置:enabled 保持 false(T-102 性能基线不回退)+ runtimeToggle/hotkey 合法且不撞键;
//   ② normalizeReflectCfg 归一:缺项兜底 / RT 分辨率夹取 / enabled 只认显式 true;
//   ③ nextReflectState 状态机:首次开=build(创建一次),再开=show,关=hide,同态=noop 幂等;
//   ④ disposedReflectState 内存释放语义:built 复位 → 销毁后可重建;
//   ⑤ 真实装配(node 无 GL 也能建对象图):懒构建(关闭态 scene 无冗余对象)/显隐切换 /
//      dispose 真正 dispose 反射 RT + 材质 + 几何 / 快照字段齐备。
import * as THREE from 'three';
import { FLOOR, KEYHINTS } from '../src/config/factory-layout.js';
import {
  createFloorReflect, normalizeReflectCfg, nextReflectState, disposedReflectState, REFLECT_DEFAULTS,
} from '../src/factory/floor-reflect.js';

let n = 0;
let bad = 0;
function ok(cond, msg) {
  n++;
  if (cond) { console.log(`✓ [${n}] ${msg}`); } else { bad++; console.error(`✗ [${n}] ${msg}`); }
}

console.log('① FLOOR.reflect 配置(性能基线 + 运行时开关字段)');
{
  const r = FLOOR.reflect;
  ok(r.enabled === false, `reflect.enabled=${r.enabled}(T-102 性能基线:开场仍默认关,不回退)`);
  ok(r.runtimeToggle === true, `reflect.runtimeToggle=${r.runtimeToggle}(允许演示时一键开倒影)`);
  ok(typeof r.hotkey === 'string' && r.hotkey.length === 1 && r.hotkey === r.hotkey.toUpperCase(),
    `reflect.hotkey='${r.hotkey}'(单字符规范名)`);
  // 键位不得与既有快捷键体系冲突(KEYHINTS 是全项目键位唯一来源)
  const taken = (KEYHINTS.shortcuts || []).filter((e) => e.desc && !e.desc.includes('镜面倒影'))
    .map((e) => String(e.key).toUpperCase());
  ok(!taken.includes(r.hotkey), `快捷键 ${r.hotkey} 未与既有键位冲突(已占用:${taken.join('')})`);
  const jEntry = (KEYHINTS.shortcuts || []).find((e) => String(e.key).toUpperCase() === r.hotkey);
  ok(!!jEntry && jEntry.builtin === true && /[\u4e00-\u9fa5]/.test(jEntry.desc),
    `KEYHINTS 含 ${r.hotkey} 条目且为 builtin + 中文说明(帮助浮层闭环)`);
}

console.log('② normalizeReflectCfg:配置归一(缺项兜底 / 非法值收敛)');
{
  const d = normalizeReflectCfg(undefined);
  ok(d.enabled === false && d.runtimeToggle === true, '空配置 → enabled=false / runtimeToggle=true(安全默认)');
  ok(d.w === REFLECT_DEFAULTS.w && d.textureWidth === 512 && d.border.w > 0, '尺寸/RT/边框缺项均兜底');
  ok(normalizeReflectCfg({ enabled: 1 }).enabled === false
    && normalizeReflectCfg({ enabled: 'true' }).enabled === false
    && normalizeReflectCfg({ enabled: true }).enabled === true, 'enabled 只认显式 true(1/字符串不算开)');
  ok(normalizeReflectCfg({ textureWidth: 0 }).textureWidth === 512
    && normalizeReflectCfg({ textureWidth: 8192 }).textureWidth === 2048
    && normalizeReflectCfg({ textureWidth: 33 }).textureWidth === 64, 'RT 分辨率夹到 [64,2048](防手滑拖死集显)');
  ok(normalizeReflectCfg({ multisample: 99 }).multisample === 8
    && normalizeReflectCfg({ multisample: 0 }).multisample === 0, 'MSAA 采样收敛到 [0,8]');
  ok(normalizeReflectCfg({ runtimeToggle: false }).runtimeToggle === false, 'runtimeToggle 可显式关(低配机彻底禁用)');
  ok(normalizeReflectCfg({ hotkey: 'j' }).hotkey === 'J' && normalizeReflectCfg({ hotkey: 'ctrl' }).hotkey === REFLECT_DEFAULTS.hotkey,
    'hotkey 单字符转大写,非单字符回落默认');
  const src = { w: 3, border: { w: 1 } };
  normalizeReflectCfg(src);
  ok(src.w === 3 && Object.keys(src).length === 2, '归一不修改入参(纯函数)');
}

console.log('③ nextReflectState:开关状态机(创建一次 + 显隐切换)');
{
  const s0 = { enabled: false, built: false, disposed: false, toggles: 0, builds: 0 };
  const s1 = nextReflectState(s0, true);
  ok(s1.action === 'build' && s1.enabled === true && s1.built === true && s1.builds === 1,
    '首次开启 → action=build(真正 new Reflector,builds=1)');
  const s2 = nextReflectState(s1, false);
  ok(s2.action === 'hide' && s2.enabled === false && s2.built === true && s2.builds === 1,
    '关闭 → action=hide(仅切显隐,不销毁 RT;built 保持)');
  const s3 = nextReflectState(s2, true);
  ok(s3.action === 'show' && s3.enabled === true && s3.builds === 1,
    '再次开启 → action=show(复用已建反射器,不重复分配 RT)');
  ok(nextReflectState(s3, true).action === 'noop' && nextReflectState(s3, true).toggles === s3.toggles,
    '同态开启 → noop 且不计数(幂等)');
  ok(nextReflectState(s0, false).action === 'noop' && nextReflectState(s0, false).toggles === 0,
    '关闭态再关 → noop(幂等)');
  ok(s3.toggles === 3, `toggles 累计切换次数=${s3.toggles}(开/关/开)`);
  ok(nextReflectState(s0, 'yes').action === 'noop' && nextReflectState(s0, 1).action === 'noop',
    '非布尔真值不触发开启(只认严格 true,防误开拖帧)');
  ok(s0.enabled === false && s0.built === false, '状态机不修改入参(纯函数)');
}

console.log('④ disposedReflectState:内存释放语义(销毁后可重建)');
{
  const live = { enabled: true, built: true, disposed: false, toggles: 5, builds: 1 };
  const d = disposedReflectState(live);
  ok(d.enabled === false && d.built === false && d.disposed === true && d.action === 'dispose',
    '销毁 → enabled/built 复位 + disposed=true(反射 RT 已释放)');
  ok(d.toggles === 5 && d.builds === 1, '销毁保留统计计数(便于演示后核对切换/构建次数)');
  const re = nextReflectState(d, true);
  ok(re.action === 'build' && re.builds === 2 && re.disposed === false,
    '销毁后再开启 → 重新 build(builds=2),disposed 复位');
}

console.log('⑤ 真实装配:懒构建 / 显隐切换 / dispose 释放 RT(node 建对象图,不需 GL)');
{
  const scene = new THREE.Scene();
  const h = createFloorReflect(scene, FLOOR);
  ok(!!h && typeof h.setEnabled === 'function' && typeof h.toggle === 'function',
    '返回句柄且暴露 setEnabled/toggle 运行时开关');
  ok(h.enabled === false && h.group === null && scene.children.length === 0,
    '开场关闭态:不构建任何对象(scene 无冗余,零 VRAM/零每帧开销)');

  ok(h.setEnabled(true) === true, 'setEnabled(true) 返回新状态 true');
  ok(scene.children.length === 1 && !!h.group && h.group.name === '镜面抛光区(T-061)',
    '首次开启才构建并挂入场景(懒构建)');
  ok(h.reflector.isReflector === true && h.group.children.length === 5,
    `Reflector + 四周警示黄框共 ${h.group.children.length} 个子对象`);
  const rt = h.reflector.getRenderTarget();
  ok(rt.width === FLOOR.reflect.textureWidth && rt.height === FLOOR.reflect.textureHeight,
    `反射 RT ${rt.width}×${rt.height}(与配置一致)`);
  // 警示黄框应绕反射区中心,而非世界原点(否则倒影在东侧、黄框在原点)
  const border = h.group.children[1];
  ok(Math.abs(border.position.x - FLOOR.reflect.x) < 1e-6,
    `警示黄框跟随反射区中心 x=${border.position.x}(≈配置 ${FLOOR.reflect.x})`);

  const g = h.group;
  ok(h.setEnabled(false) === false && g.visible === false && scene.children.length === 1,
    '关闭 → 仅 visible=false(对象保留;Three.js 跳过整棵子树 → 每帧开销回零)');
  ok(h.toggle() === true && g.visible === true && h.group === g && h.state.builds === 1,
    'toggle 再开 → 复用同一 Reflector(builds 仍为 1,无重复 RT 分配)');

  let rtDisposed = 0;
  rt.addEventListener('dispose', () => { rtDisposed++; });
  ok(h.dispose() === false && rtDisposed === 1 && scene.children.length === 0 && h.group === null,
    'dispose → 反射 RT 真正释放 + 移出场景(演示结束彻底回收显存)');
  ok(h.setEnabled(true) === true && scene.children.length === 1 && h.state.builds === 2,
    '销毁后可重新构建(builds=2),开关生命周期闭环');

  const sn = h.snapshot();
  ok(sn.enabled === true && sn.built === true && sn.visible === true && sn.isReflector === true
    && sn.hotkey === FLOOR.reflect.hotkey && sn.runtimeToggle === true && sn.rtWidth === 512,
    'snapshot 字段齐备(enabled/built/visible/isReflector/hotkey/runtimeToggle/rtWidth)');
  h.dispose();

  // runtimeToggle=false:开场态锁定(低配机彻底禁用运行时开关)
  const scene2 = new THREE.Scene();
  const locked = createFloorReflect(scene2, { reflect: { ...FLOOR.reflect, enabled: true, runtimeToggle: false } });
  ok(locked.enabled === true && locked.setEnabled(false) === true,
    'runtimeToggle=false → 已构建后开关被锁定(维持开场态)');
  locked.dispose();

  ok(createFloorReflect(new THREE.Scene(), {}) === null, '无 reflect 配置段 → 返回 null(整体退化为普通地坪)');
}

console.log(`\nB-102 地坪反射运行时开关冒烟:${n - bad}/${n} 通过`);
if (bad > 0) process.exit(1);
