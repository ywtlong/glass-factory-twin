// T-068 多视角预设冒烟测试(node 直跑,零 THREE 零 DOM —— 工厂注入假对象)
// 验证:① 配置归一化覆盖合并;② VIEWPRESETS 配置 5 预设 id/name 齐备(中文名);
//      ③ 默认不飞;④ 未知 id 防御;⑤ 飞行推进(起点→终点插值)+ 到达逐位落位;
//      ⑥ 飞行中 stop 取消(拖拽语义);⑦ 与导览互斥双向(先停导览 / 导览激活飞行让位);
//      ⑧ 到达后 update 零开销;⑨ 各预设逐位落位(overview/detail 抽查)。
import { createViewPresets, normalizeViewPresetSettings } from '../src/fx/view-presets.js';
import { VIEWPRESETS } from '../src/config/factory-layout.js';
import { poseAt } from '../src/fx/auto-tour.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// 假相机/控制器(记录被写入的姿态 + controls.update 计数);
// 初始机位选非预设值(10,8,10)/(0,2,0),避免与 overview 目标 (60,42,60)/(0,4,0) 重合
function makeRig() {
  const camera = {
    position: { x: 10, y: 8, z: 10, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  };
  const controls = {
    target: { x: 0, y: 2, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    updates: 0,
    update() { this.updates += 1; },
  };
  return { camera, controls };
}

// 假导览(记录 stop 调用次数;isActive = force(外部强制)|| active(内部状态));
// force 供"飞行中导览被外部启动"用例(直接置 true,不经过 stop)
function makeTour(initActive) {
  const t = { stopped: 0, active: !!initActive, force: false };
  return {
    isActive: () => t.force || t.active,
    stop() { t.stopped += 1; t.active = false; },
    _t: t,
  };
}

console.log('① 配置归一化(部分覆盖合并)');
{
  const out = normalizeViewPresetSettings({ fly: { duration: 3 }, presets: [{ id: 'x' }] }, { fly: { duration: 1.8 }, presets: [] });
  ok(out.fly.duration === 3, 'overrides 显式字段覆盖 defaults');
  ok(out.presets.length === 1, 'overrides 新增数组生效');
}

console.log('② VIEWPRESETS 配置:7 预设,中文名,坐标口径');
{
  ok(Array.isArray(VIEWPRESETS.presets) && VIEWPRESETS.presets.length === 7, `预设数 7(实际 ${VIEWPRESETS.presets.length})`);
  const ids = VIEWPRESETS.presets.map((p) => p.id).join(',');
  ok(ids === 'overview,line,detail,cockpit,story-final,roof-pv,roof-util', `id 集合正确(实际 ${ids})`);
  ok(VIEWPRESETS.presets.every((p) => /[\u4e00-\u9fa5]/.test(p.name || '')), '每个预设名含中文');
  ok(VIEWPRESETS.presets.every((p) => Array.isArray(p.pos) && p.pos.length === 3 && Array.isArray(p.target) && p.target.length === 3), 'pos/target 均为 3 元数组(世界坐标)');
  ok(VIEWPRESETS.fly && VIEWPRESETS.fly.duration > 0, `fly.duration 生效(${VIEWPRESETS.fly.duration}s)`);
}

console.log('③ 默认态:不飞 + 预设列表');
{
  const { camera, controls } = makeRig();
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  ok(!vp.isFlying(), '初始不飞行');
  const s = vp.snapshot();
  ok(s.flying === false && s.currentId === '', '快照 flying=false + currentId 空');
  ok(s.presets.length === 7, `快照预设列表 7(实际 ${s.presets.length})`);
  ok(s.presets[0].name === '鸟瞰' && s.presets[2].name === '设备特写', '预设中文名经快照可读');
  ok(s.presets[5].name === '屋顶光伏' && s.presets[6].name === '屋顶公辅', 'P2-3 高空设施机位中文名可读');
  ok(vp.update(0.016) === false, '不飞时 update 返回 false 零开销');
}

console.log('④ 未知 id 防御');
{
  const { camera, controls } = makeRig();
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  const r = vp.flyTo('nope');
  ok(r.ok === false && r.reason.includes('未知'), '未知 id → {ok:false, reason}');
  ok(!vp.isFlying(), '未知 id 不进入飞行');
}

console.log('⑤ 飞行推进 + 到达逐位落位');
{
  const { camera, controls } = makeRig();
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  const r = vp.flyTo('overview');
  ok(r.ok === true && vp.isFlying(), 'flyTo(overview) 成功进入飞行');
  ok(vp.snapshot().currentId === 'overview', 'currentId = overview');
  // 半程(0.9s / 1.8s):相机已离开起点(10,8,10),且在起点→目标(60,42,60)连线方向内
  vp.update(0.9);
  const px = camera.position.x, py = camera.position.y, pz = camera.position.z;
  ok(!(near(px, 10) && near(py, 8) && near(pz, 10)), `半程相机已离开起点(${px},${py},${pz})`);
  ok(px > 10 && px < 60 && py > 8 && py < 42 && pz > 10 && pz < 60, `半程位置在起点→目标方向内(${px},${py},${pz})`);
  ok(controls.updates >= 1, 'controls.update 被调用(阻尼收敛)');
  // 全程完成:逐位落在目标
  vp.update(0.9);
  vp.update(0.05);
  ok(!vp.isFlying(), '到达后飞行结束');
  ok(near(camera.position.x, 60) && near(camera.position.y, 42) && near(camera.position.z, 60), `落位 overview 相机 (60,42,60)(实际 ${camera.position.x},${camera.position.y},${camera.position.z})`);
  ok(near(controls.target.x, 0) && near(controls.target.y, 4) && near(controls.target.z, 0), `落位 overview 注视 (0,4,0)(实际 ${controls.target.x},${controls.target.y},${controls.target.z})`);
  ok(vp.snapshot().currentId === 'overview', '到达后 currentId 保留(高亮 = 当前机位)');
  // 到达后再 update → false 零开销(update 计数不变)
  const u0 = controls.updates;
  ok(vp.update(0.016) === false && controls.updates === u0, '到达后 update 零开销');
}

console.log('⑥ 飞行中 stop 取消(拖拽语义)');
{
  const { camera, controls } = makeRig();
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  vp.flyTo('detail');
  vp.update(0.5);
  const px = camera.position.x, py = camera.position.y, pz = camera.position.z;
  vp.stop();
  ok(!vp.isFlying(), 'stop → 飞行取消');
  ok(vp.snapshot().currentId === '', 'stop → currentId 清空(自由视角无高亮)');
  const px2 = camera.position.x;
  ok(near(px2, px), 'stop 后相机停在当前位置(不再推进)');
  vp.update(0.5);
  ok(near(camera.position.x, px2), 'stop 后 update 不覆写相机');
  // 重新 flyTo 另一预设可再飞
  vp.flyTo('overview');
  ok(vp.isFlying(), 'stop 后可再次 flyTo');
}

console.log('⑦ 与导览互斥双向');
{
  // a) 导览播放中 flyTo → 先停导览
  const { camera, controls } = makeRig();
  const tour = makeTour(true); // 初始导览激活(开场自动导览中)
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS, tour });
  const r = vp.flyTo('cockpit');
  ok(r.ok === true, '导览播放中 flyTo 成功');
  ok(tour._t.stopped === 1 && !tour.isActive(), `flyTo 先停导览(stop 调用 ${tour._t.stopped} 次,isActive=${tour.isActive()})`);
  ok(vp.isFlying(), '停导览后飞行正常开始');
  vp.update(0.9);
  vp.update(0.9);
  vp.update(0.05);
  ok(!vp.isFlying() && near(camera.position.z, 42), '导览停后飞行完整到达 cockpit');
  // b) 飞行中导览被外部启动(用户点导览按钮)→ 飞行让位
  const tour2 = makeTour(false);
  const vp2 = createViewPresets({ camera, controls, settings: VIEWPRESETS, tour: tour2 });
  vp2.flyTo('line');
  ok(vp2.isFlying(), '飞行进行中(导览未激活)');
  tour2._t.force = true; // 模拟导览 start(外部置激活,不经过 stop)
  ok(vp2.update(0.016) === false, '导览激活 → update 返回 false(让位)');
  ok(!vp2.isFlying() && vp2.snapshot().currentId === '', '飞行自动让位 + 高亮清空');
  // c) 无 tour 依赖时正常(可选注入)
  const vp3 = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  ok(vp3.flyTo('overview').ok === true && vp3.isFlying(), '无 tour 注入亦可飞行(可选依赖)');
}

console.log('⑧ 各预设逐位落位抽查(detail / line / cockpit)');
{
  const targets = {
    detail: { pos: [13, 5.5, 19], tgt: [0, 1.6, 16.5] },
    line: { pos: [45, 10, 35], tgt: [0, 2, 12] },
    cockpit: { pos: [40, 24, 42], tgt: [0, 6, 10] },
  };
  for (const [id, t] of Object.entries(targets)) {
    const { camera, controls } = makeRig();
    const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
    vp.flyTo(id);
    for (let i = 0; i < 200; i++) vp.update(0.016);
    const [ex, ey, ez] = t.pos;
    const [tx, ty, tz] = t.tgt;
    ok(
      near(camera.position.x, ex, 1e-3) && near(camera.position.y, ey, 1e-3) && near(camera.position.z, ez, 1e-3) &&
      near(controls.target.x, tx, 1e-3) && near(controls.target.y, ty, 1e-3) && near(controls.target.z, tz, 1e-3),
      `${id} 落位 (${ex},${ey},${ez}) → (${tx},${ty},${tz}) 逐位一致`,
    );
  }
}

console.log('⑨ 飞行终点与 poseAt 纯函数一致(关键帧机制复用验证)');
{
  const { camera, controls } = makeRig();
  const vp = createViewPresets({ camera, controls, settings: VIEWPRESETS });
  vp.flyTo('detail');
  const total = VIEWPRESETS.fly.duration;
  const pose = poseAt([{ name: 'c', dur: total, pos: [60, 42, 60], target: [0, 4, 0] }, { name: 'd', dur: 0, pos: [13, 5.5, 19], target: [0, 1.6, 16.5] }], total);
  ok(near(pose.pos.x, 13) && near(pose.pos.y, 5.5) && near(pose.pos.z, 19), 'poseAt 末帧 = 预设机位(复用 T-067 插值)');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
