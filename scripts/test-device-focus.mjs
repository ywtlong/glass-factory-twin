// T-069 设备聚焦冒烟测试(node 直跑,零 THREE 零 DOM —— 工厂注入假对象)
// 验证:① 配置归一化覆盖合并;② DEVICEFOCUS 配置 16 设备表齐备(中文注释键集)+ defaults 兜底;
//      ③ 默认不飞;④ focus 未知 key 防御 + 中心坐标无效防御;
//      ⑤ computeFocusPose 纯函数:注视 = 中心 + h×0.5 / 机位距离 = dist / 高度钳制 ≥ 中心+h×0.75;
//      ⑥ 聚焦飞行推进 + 到达逐位落位(机位/注视与 computeFocusPose 一致);
//      ⑦ 飞行中 stop 取消(拖拽语义);⑧ 与导览/多视角互斥双向(先停两者 / 激活自动让位);
//      ⑨ 到达后 update 零开销 + 可选依赖(无 tour/viewPresets 亦可聚焦)。
import { createDeviceFocus, normalizeDeviceFocusSettings, computeFocusPose } from '../src/fx/device-focus.js';
import { DEVICEFOCUS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// 假相机/控制器(记录被写入的姿态 + controls.update 计数)
// 初始机位 (30,20,30)/(0,2,0) —— 非设备中心,飞行方向可推演
function makeRig() {
  const camera = {
    position: { x: 30, y: 20, z: 30, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  };
  const controls = {
    target: { x: 0, y: 2, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    updates: 0,
    update() { this.updates += 1; },
  };
  return { camera, controls };
}

// 假导览(记录 stop 调用次数;isActive = force(外部强制)|| active(内部状态))
function makeTour(initActive) {
  const t = { stopped: 0, active: !!initActive, force: false };
  return {
    isActive: () => t.force || t.active,
    stop() { t.stopped += 1; t.active = false; },
    _t: t,
  };
}

// 假多视角预设(记录 stop 调用次数;isFlying = force || flying)
function makeViewPresets(initFlying) {
  const v = { stopped: 0, flying: !!initFlying, force: false };
  return {
    isFlying: () => v.force || v.flying,
    stop() { v.stopped += 1; v.flying = false; },
    _v: v,
  };
}

console.log('① 配置归一化(部分覆盖合并)');
{
  const out = normalizeDeviceFocusSettings({ fly: { duration: 3 } }, { fly: { duration: 1.4 } });
  ok(out.fly.duration === 3, 'overrides 显式字段覆盖 defaults');
}

console.log('② DEVICEFOCUS 配置:25 设备表 + defaults + 飞行时长');
{
  ok(DEVICEFOCUS.enabled === true, 'enabled 默认开');
  ok(DEVICEFOCUS.fly && DEVICEFOCUS.fly.duration > 0, `fly.duration 生效(${DEVICEFOCUS.fly.duration}s)`);
  const keys = Object.keys(DEVICEFOCUS.devices || {}).sort().join(',');
  // T-006~T-020 十六台核心设备 + T-092 翻转台(igflip) + T-093 掰片台(breaktab)
  // + T-096 激光打码台(lasermark) + T-097 Low-E 除膜机(deedgem) + T-098 自动下片台(edgedown)
  // + T-086 AGV-02(agv2) + T-099 灯检定位台(iglight) + T-099 均质炉(hstfurnace)
  // + T-100 夹胶线清洗干燥机(lamwash)
  // 未列入的专用设备由 defaults 兜底聚焦
  const expected = ['agv', 'agv2', 'asrs', 'autoclave', 'breaktab', 'cutting', 'deedgem', 'downTable', 'edgedown', 'edging', 'furnace', 'glue', 'hstfurnace', 'igflip', 'iglight', 'igpress', 'lamination', 'lamwash', 'lasermark', 'loading', 'quench', 'uptable', 'vacpress', 'vwash', 'washing'].sort().join(',');
  ok(keys === expected, `25 台设备表齐备(实际 ${keys})`);
  ok(DEVICEFOCUS.devices.furnace.h > 2 && DEVICEFOCUS.devices.furnace.dist >= 10, 'furnace 大设备 h/dist 拉远(h/dist 语义)');
  ok(DEVICEFOCUS.devices.agv.dist <= 6, 'agv 小设备近距离特写');
  ok(DEVICEFOCUS.defaults && DEVICEFOCUS.defaults.h > 0 && DEVICEFOCUS.defaults.dist > 0, 'defaults 兜底存在');
}

console.log('③ 默认态:不飞 + 快照');
{
  const { camera, controls } = makeRig();
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS });
  ok(!df.isFlying(), '初始不飞行');
  const s = df.snapshot();
  ok(s.flying === false && s.currentId === '', '快照 flying=false + currentId 空');
  ok(df.update(0.016) === false, '不飞时 update 返回 false 零开销');
}

console.log('④ focus 防御:未知 key / 中心坐标无效');
{
  const { camera, controls } = makeRig();
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS });
  const r1 = df.focus(null);
  ok(r1.ok === false && r1.reason.includes('key'), 'focus(null) → {ok:false, reason}');
  const r2 = df.focus({ key: 'x', center: { x: NaN, y: 0, z: 0 } });
  ok(r2.ok === false && r2.reason.includes('中心'), '中心含 NaN → {ok:false, reason}');
  ok(!df.isFlying(), '失败不进入飞行');
}

console.log('⑤ computeFocusPose 纯函数:注视/距离/高度钳制');
{
  // 常规:相机 (30,20,30) → 设备 (0,0,0) h=2 dist=8
  const p = computeFocusPose({ x: 0, y: 0, z: 0 }, 2, 8, { x: 30, y: 20, z: 30 });
  ok(near(p.target.x, 0) && near(p.target.y, 1) && near(p.target.z, 0), `注视 = 中心 + h×0.5(实际 ${p.target.x},${p.target.y},${p.target.z})`);
  ok(near(dist3(p.pos, p.target), 8, 1e-4), `机位距注视 dist=8(实际 ${dist3(p.pos, p.target).toFixed(4)})`);
  ok(p.pos.y >= 0 + 2 * 0.75 - 1e-9, `机位高度钳制 ≥ 中心+h×0.75(实际 ${p.pos.y.toFixed(3)})`);
  // 靠拢方向:机位在"相机→设备"方向线上(设备中心在 pos→target 延长线上)
  const dx = p.pos.x - 30, dy = p.pos.y - 20, dz = p.pos.z - 30;
  ok(dx < 0 && dy < 0 && dz < 0, '机位沿相机→设备方向靠拢(各轴分量同向收敛)');
  // 贴地视角:相机与设备同高 → 高度钳制抬升
  const p2 = computeFocusPose({ x: 0, y: 0, z: 0 }, 2, 8, { x: 20, y: 0, z: 0 });
  ok(near(p2.pos.y, 1.5, 1e-6), `贴地视角钳制到 minY=中心+h×0.75(实际 ${p2.pos.y})`);
  // 退化:相机恰在设备处 → 兜底方向不 NaN
  const p3 = computeFocusPose({ x: 5, y: 0, z: 5 }, 2, 8, { x: 5, y: 0, z: 5 });
  ok(Number.isFinite(p3.pos.x) && Number.isFinite(p3.pos.y) && Number.isFinite(p3.pos.z), '相机恰在设备中心 → 兜底方向,坐标有限');
}

console.log('⑥ 聚焦飞行推进 + 到达逐位落位');
{
  const { camera, controls } = makeRig();
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS });
  const info = { key: 'furnace', center: { x: 0, y: 0, z: 7.6 }, h: 2.8, dist: 14 };
  const r = df.focus(info);
  ok(r.ok === true && r.key === 'furnace' && df.isFlying(), 'focus(furnace) 成功进入飞行');
  ok(df.snapshot().currentId === 'furnace', 'currentId = furnace');
  // 半程(0.7s / 1.4s):相机已离开起点且在起点→目标方向内
  df.update(0.7);
  const px = camera.position.x, py = camera.position.y, pz = camera.position.z;
  ok(!(near(px, 30) && near(py, 20) && near(pz, 30)), `半程相机已离开起点(${px},${py},${pz})`);
  ok(controls.updates >= 1, 'controls.update 被调用(阻尼收敛)');
  // 全程完成:逐位落在 computeFocusPose 目标
  const exp = computeFocusPose({ x: 0, y: 0, z: 7.6 }, 2.8, 14, { x: 30, y: 20, z: 30 });
  for (let i = 0; i < 120; i++) df.update(0.016);
  ok(!df.isFlying(), '到达后飞行结束');
  ok(near(camera.position.x, exp.pos.x, 1e-3) && near(camera.position.y, exp.pos.y, 1e-3) && near(camera.position.z, exp.pos.z, 1e-3), `落位机位 (${exp.pos.x.toFixed(2)},${exp.pos.y.toFixed(2)},${exp.pos.z.toFixed(2)}) 逐位一致`);
  ok(near(controls.target.x, exp.target.x, 1e-3) && near(controls.target.y, exp.target.y, 1e-3) && near(controls.target.z, exp.target.z, 1e-3), '落位注视与 computeFocusPose 一致');
  ok(df.snapshot().currentId === 'furnace', '到达后 currentId 保留(当前聚焦设备)');
  ok(df.snapshot().last && df.snapshot().last.key === 'furnace', '快照 last 记录最近聚焦参数');
  // 到达后再 update → false 零开销
  const u0 = controls.updates;
  ok(df.update(0.016) === false && controls.updates === u0, '到达后 update 零开销');
}

console.log('⑦ 飞行中 stop 取消(拖拽语义)');
{
  const { camera, controls } = makeRig();
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS });
  df.focus({ key: 'cutting', center: { x: -36, y: 0, z: -14 }, h: 2, dist: 10 });
  df.update(0.5);
  const px = camera.position.x;
  df.stop();
  ok(!df.isFlying(), 'stop → 飞行取消');
  ok(df.snapshot().currentId === '', 'stop → currentId 清空(自由视角)');
  df.update(0.5);
  ok(near(camera.position.x, px), 'stop 后 update 不覆写相机');
  df.focus({ key: 'edging', center: { x: -36, y: 0, z: 4 }, h: 1.6, dist: 8 });
  ok(df.isFlying() && df.snapshot().currentId === 'edging', 'stop 后可再次聚焦另一设备');
}

console.log('⑧ 与导览/多视角互斥双向');
{
  // a) 导览播放中 focus → 先停导览
  const { camera, controls } = makeRig();
  const tour = makeTour(true);
  const vp = makeViewPresets(false);
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, tour, viewPresets: vp });
  const r = df.focus({ key: 'furnace', center: { x: 0, y: 0, z: 7.6 }, h: 2.8, dist: 14 });
  ok(r.ok === true, '导览播放中 focus 成功');
  ok(tour._t.stopped === 1 && !tour.isActive(), `focus 先停导览(stop 调用 ${tour._t.stopped} 次)`);
  // b) 多视角飞行中 focus → 先停多视角
  const vp2 = makeViewPresets(true);
  const df2 = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, tour: makeTour(false), viewPresets: vp2 });
  df2.focus({ key: 'cutting', center: { x: -36, y: 0, z: -14 }, h: 2, dist: 10 });
  ok(vp2._v.stopped === 1 && !vp2.isFlying(), 'focus 先停多视角飞行');
  // c) 聚焦飞行中导览被外部启动 → 聚焦让位
  const tour3 = makeTour(false);
  const df3 = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, tour: tour3 });
  df3.focus({ key: 'agv', center: { x: 14, y: 0, z: 33 }, h: 1.4, dist: 6 });
  ok(df3.isFlying(), '聚焦飞行进行中(导览未激活)');
  tour3._t.force = true; // 模拟导览 start(外部置激活)
  ok(df3.update(0.016) === false, '导览激活 → update 返回 false(让位)');
  ok(!df3.isFlying() && df3.snapshot().currentId === '', '聚焦自动让位 + currentId 清空');
  // d) 聚焦飞行中多视角被启动 → 聚焦让位
  const vp4 = makeViewPresets(false);
  const df4 = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, viewPresets: vp4 });
  df4.focus({ key: 'asrs', center: { x: -33.5, y: 0, z: -33 }, h: 4, dist: 16 });
  ok(df4.isFlying(), '聚焦飞行进行中(多视角未激活)');
  vp4._v.force = true; // 模拟用户点预设按钮
  ok(df4.update(0.016) === false && !df4.isFlying(), '多视角激活 → 聚焦让位');
}

console.log('⑨ 可选依赖(无 tour / 无 viewPresets)');
{
  const { camera, controls } = makeRig();
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS });
  ok(df.focus({ key: 'glue', center: { x: -25, y: 0, z: 26 }, h: 2, dist: 8 }).ok === true && df.isFlying(), '无 tour/viewPresets 注入亦可聚焦(可选依赖)');
  for (let i = 0; i < 120; i++) df.update(0.016);
  ok(!df.isFlying(), '可选依赖下到达收尾正常');
}

console.log('⑩ T-085 聚焦讲解模式(onArrive 到达回调)');
{
  const { camera, controls } = makeRig();
  const arrivals = [];
  const df = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, onArrive: (k) => arrivals.push(k) });
  df.focus({ key: 'furnace', center: { x: 0, y: 0, z: 7.6 }, h: 2.8, dist: 14 });
  ok(arrivals.length === 0, '飞行中不触发(到达前无回调)');
  for (let i = 0; i < 120; i++) df.update(0.016);
  ok(arrivals.length === 1 && arrivals[0] === 'furnace', `自然到达触发一次,带设备 key(furnace)`);
  for (let i = 0; i < 10; i++) df.update(0.016); // 到达后再 update(超时不重复触发)
  ok(arrivals.length === 1, '到达后重复 update 不重复触发(一次性)');
  // 第二次聚焦 → 再次触发(每次飞行一次)
  df.focus({ key: 'agv', center: { x: 14, y: 0, z: 33 }, h: 1.4, dist: 6 });
  for (let i = 0; i < 120; i++) df.update(0.016);
  ok(arrivals.length === 2 && arrivals[1] === 'agv', '再次聚焦到达再触发一次(agv)');
  // stop 中途取消 → 不触发
  const arr2 = [];
  const df2 = createDeviceFocus({ camera, controls, settings: DEVICEFOCUS, onArrive: (k) => arr2.push(k) });
  df2.focus({ key: 'furnace', center: { x: 0, y: 0, z: 7.6 }, h: 2.8, dist: 14 });
  df2.update(0.5);
  df2.stop();
  for (let i = 0; i < 120; i++) df2.update(0.016);
  ok(arr2.length === 0, '中途 stop 取消 → 不触发(只有自然到达才讲解)');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
