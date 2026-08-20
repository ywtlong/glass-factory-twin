// 设备聚焦(T-069,M7 演示体验第四任务):点击 3D 设备 → 飞近 + 高亮 + 信息卡
// 架构:与 src/fx/ 其余模块(postfx/particles/heat-haze/day-night/camera-fx/auto-tour/view-presets)同构 ——
//   纯函数(node 可测,零 THREE 零 DOM 依赖)+ 工厂(浏览器装配)+ 参数集中
//   (config/factory-layout.js DEVICEFOCUS 段,单一数据源)。
// 设计要点:
//  ① 聚焦 = 两关键帧飞行 [当前姿态 → 目标姿态],时长 settings.fly.duration,
//     插值复用 T-067 auto-tour.js 的 poseAt/easeInOutCubic(与 T-068 多视角同一运镜语言,零重复实现);
//  ② 目标姿态计算(纯函数 computeFocusPose):
//       - 注视点 target = 设备中心 + (0, h×0.5, 0)(h = 设备可视中心高度,config 每台可配);
//       - 机位 pos    = target − normalize(target − 相机当前位置) × dist
//         (沿"相机→设备"视线反推 —— 点击时从哪看,就沿该方向平滑靠拢,"点哪飞哪"直觉一致);
//       - 钳制 pos.y ≥ 设备中心 y + h×0.75(始终略高于设备俯看,不出现贴地仰视);
//  ③ 交互优先:用户拖拽/缩放(controls 'start',main.js 接线)→ stop() 取消聚焦;
//     导览播放中 focus → 先停导览;多视角飞行中 focus → 先停多视角(三镜头系统互斥);
//     聚焦飞行中导览/多视角被用户启动 → update() 检测主动让位(stop,不争相机);
//  ④ 时间:真实时间(rawDelta,与 T-063 日景夜景/T-067 导览/T-068 预设同语义 —— 暂停仿真不影响运镜);
//  ⑤ 与 OrbitControls:每帧写 camera.position + controls.target 后 controls.update();
//  ⑥ currentId 语义:最近一次 focus 的设备 key(UI/调试可查);stop/让位清空。
import { poseAt, tourDuration } from './auto-tour.js';

// 部分覆盖合并(与 normalizeAutoTourSettings/normalizeViewPresetSettings 同族;返回新对象不修改入参)
export function normalizeDeviceFocusSettings(overrides, defaults) {
  const d = defaults || {};
  const o = overrides || {};
  const out = {};
  for (const k of Object.keys(d)) out[k] = d[k];
  for (const k of Object.keys(o)) out[k] = o[k];
  return out;
}

// 聚焦目标姿态纯函数(零 THREE:入出参均为 {x,y,z} 普通对象,node 可测):
//   center = 设备中心世界坐标 {x,y,z}(地面基准);h = 可视中心高度;dist = 到位距离;
//   eye = 相机当前位置(飞行起点,决定靠拢方向);
// 返回 { pos:{x,y,z}, target:{x,y,z} }。
export function computeFocusPose(center, h, dist, eye) {
  const ch = Number(h) > 0 ? Number(h) : 2;
  const cd = Number(dist) > 0 ? Number(dist) : 8;
  const tx = center.x;
  const ty = center.y + ch * 0.5; // 注视设备可视中心(中点)
  const tz = center.z;
  // 靠拢方向 = 相机 → 设备(单位向量);相机恰在设备处(退化)用东南上方兜底方向
  let dx = tx - eye.x;
  let dy = ty - eye.y;
  let dz = tz - eye.z;
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 1e-6)) {
    dx = 0.5; dy = 0.35; dz = 0.8;
  } else {
    dx /= len; dy /= len; dz /= len;
  }
  let px = tx - dx * cd;
  let py = ty - dy * cd;
  let pz = tz - dz * cd;
  // 高度钳制:机位不低于"中心 + h×0.75",保证俯看设备(点击时即使贴地也抬升到位)
  const minY = center.y + ch * 0.75;
  if (py < minY) py = minY;
  return { pos: { x: px, y: py, z: pz }, target: { x: tx, y: ty, z: tz } };
}

// 设备聚焦工厂:camera/controls/tour/viewPresets 注入(零 THREE 依赖,node 假对象可测)
// tour / viewPresets 为可选的镜头系统实例(自动导览 src/fx/auto-tour.js、多视角 src/fx/view-presets.js),
// 仅经 isActive/stop/flyTo 交互(依赖注入,零耦合);
// onArrive = 可选回调,每次聚焦飞行自然到达(非中途取消)触发一次(devKey)——
// T-085 聚焦讲解模式用(main.js 注入:到达后高亮参数面板工艺说明行)。
// 返回 { focus, stop, isFlying, update, snapshot }
export function createDeviceFocus({ camera, controls, settings, tour, viewPresets, onArrive }) {
  const cfg = normalizeDeviceFocusSettings(settings, {});
  const flyDur = cfg.fly && Number(cfg.fly.duration) > 0 ? cfg.fly.duration : 1.4;
  let flying = false;
  let currentId = '';
  let t = 0;
  let kfs = [];
  let last = null; // 最近一次聚焦参数(探针/调试核对目标姿态)
  let arrived = false; // 本次飞行是否已触发过 onArrive(防止 reach 分支每帧重复触发)

  // 停止聚焦 + 清除当前设备(自由视角接管:拖拽/Esc/镜头系统让位)
  function stop() {
    flying = false;
    currentId = '';
    arrived = false;
  }

  function isFlying() {
    return flying;
  }

  // 聚焦到设备(info = { key, center:{x,y,z}, h, dist }):
  // 停当前飞行;导览/多视角播放中先停(三镜头系统互斥);
  // 飞行关键帧 = [当前姿态 → computeFocusPose 目标姿态](时长 flyDur,到达即停)
  function focus(info) {
    if (!info || !info.key) return { ok: false, reason: '缺少设备标识 key' };
    const c = info.center;
    if (!c || !isFinite(c.x) || !isFinite(c.y) || !isFinite(c.z)) {
      return { ok: false, key: info.key, reason: '设备中心坐标无效' };
    }
    if (tour && typeof tour.stop === 'function') tour.stop(); // 先停导览,防每帧覆写相机
    if (viewPresets && typeof viewPresets.stop === 'function') viewPresets.stop(); // 先停多视角飞行
    const pose = computeFocusPose(c, info.h, info.dist, camera.position);
    kfs = [
      {
        name: 'current',
        dur: flyDur,
        pos: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      },
      { name: info.key, dur: 0, pos: [pose.pos.x, pose.pos.y, pose.pos.z], target: [pose.target.x, pose.target.y, pose.target.z] },
    ];
    t = 0;
    currentId = info.key;
    arrived = false; // 新一次飞行,到达回调待触发
    last = { key: info.key, center: { x: c.x, y: c.y, z: c.z }, h: info.h, dist: info.dist, pose };
    flying = true;
    return { ok: true, key: info.key };
  }

  // 每帧推进(真实时间):写相机位置 + 轨道目标 + 控制器更新;
  // 到达目标姿态即停(交还控制权,currentId 保留 = 当前聚焦设备);
  // 导览/多视角激活时主动让位(用户点了导览/预设按钮 → 聚焦不争相机,stop 清空)
  function update(rawDelta) {
    if (!flying) return false;
    if (tour && typeof tour.isActive === 'function' && tour.isActive()) {
      stop();
      return false;
    }
    if (viewPresets && typeof viewPresets.isFlying === 'function' && viewPresets.isFlying()) {
      stop();
      return false;
    }
    t += Math.max(0, rawDelta);
    const total = tourDuration(kfs);
    const pose = poseAt(kfs, t);
    camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    controls.target.set(pose.target.x, pose.target.y, pose.target.z);
    controls.update();
    if (t >= total) {
      t = total;
      if (!arrived) {
        arrived = true;
        if (typeof onArrive === 'function') onArrive(currentId); // 自然到达触发一次(取消飞行不触发)
      }
      flying = false; // 到达目标姿态,交还控制权(高亮保留:当前聚焦设备)
    }
    return true;
  }

  // 快照(自动化验证:飞行态/当前设备/已飞行时间/最近聚焦参数)
  function snapshot() {
    return {
      flying,
      currentId,
      flyDuration: flyDur,
      t: +t.toFixed(3),
      last,
    };
  }

  return { focus, stop, isFlying, update, snapshot };
}
