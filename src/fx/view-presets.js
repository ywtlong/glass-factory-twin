// 多视角预设(T-068,M7 演示体验第三任务):演示者一键飞往讲解机位
//   (鸟瞰 / 产线跟随 / 设备特写 / 驾驶舱 —— 平滑运镜,讲解不打断)。
// 架构:与 src/fx/ 其余模块(postfx/particles/heat-haze/day-night/camera-fx/auto-tour)同构 ——
//   纯函数(node 可测,零 THREE 零 DOM 依赖)+ 工厂(浏览器装配)+ 参数集中
//   (config/factory-layout.js VIEWPRESETS 段,单一数据源)。
// 设计要点:
//  ① 预设 = 目标机位 {id, name, pos, target}(相机位置 + 注视点,世界坐标);
//     飞行 = 两关键帧序列 [当前姿态 → 目标预设],时长 settings.fly.duration,
//     插值复用 T-067 auto-tour.js 的 poseAt/easeInOutCubic(同一运镜语言,零重复实现);
//  ② 交互优先:用户拖拽/缩放(controls 'start',main.js 接线)→ stop() 取消飞行;
//     导览播放中 flyTo → 先停导览(两镜头系统互斥,防导览每帧覆写相机);
//     飞行中导览被用户启动 → update() 检测 tour.isActive() 自动让位(stop,飞行不争相机);
//  ③ 时间:真实时间(rawDelta,与 T-063 日景夜景/T-067 导览同语义 —— 暂停仿真不影响运镜);
//  ④ 与 OrbitControls:每帧写 camera.position + controls.target 后 controls.update()
//     (阻尼状态随之收敛;用户输入产生 'start' 事件 → main.js 停机,不冲突);
//  ⑤ currentId 语义:最近一次 flyTo 的目标(UI 高亮"当前机位");stop/让位清空
//     (自由视角无预设生效 —— 拖拽微调后高亮取消,语义不自欺)。
import { poseAt, tourDuration } from './auto-tour.js';

// 部分覆盖合并(与 normalizeAutoTourSettings 同族;返回新对象不修改入参)
export function normalizeViewPresetSettings(overrides, defaults) {
  const d = defaults || {};
  const o = overrides || {};
  const out = {};
  for (const k of Object.keys(d)) out[k] = d[k];
  for (const k of Object.keys(o)) out[k] = o[k];
  return out;
}

// 多视角预设工厂:camera/controls/tour 注入(零 THREE 依赖,node 假对象可测)
// tour 为可选的自动导览实例(src/fx/auto-tour.js),仅经 isActive/stop 交互(依赖注入,零耦合);
// 返回 { flyTo, stop, isFlying, update, snapshot, findPreset }
export function createViewPresets({ camera, controls, settings, tour }) {
  const cfg = normalizeViewPresetSettings(settings, {});
  const presets = Array.isArray(cfg.presets) ? cfg.presets : [];
  const flyDur = cfg.fly && Number(cfg.fly.duration) > 0 ? cfg.fly.duration : 1.8;
  let flying = false;
  let currentId = '';
  let t = 0;
  let kfs = [];

  // 预设查找(不存在返回 null —— 调用方决定如何兜底)
  function findPreset(id) {
    return presets.find((p) => p && p.id === id) || null;
  }

  // 停止飞行 + 清除当前预设高亮(自由视角接管:拖拽/Esc/导览让位)
  function stop() {
    flying = false;
    currentId = '';
  }

  function isFlying() {
    return flying;
  }

  // 飞往预设:停当前飞行;导览播放中先停(两镜头系统互斥);
  // 飞行关键帧 = [当前姿态 → 预设姿态](时长 flyDur,到达即停;poseAt 越界钳制停在末帧)
  function flyTo(id) {
    const p = findPreset(id);
    if (!p) return { ok: false, id, reason: '未知视角预设: ' + id };
    if (tour && typeof tour.stop === 'function') tour.stop(); // 先停导览,防每帧覆写相机
    kfs = [
      {
        name: 'current',
        dur: flyDur,
        pos: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      },
      { name: p.name || id, dur: 0, pos: p.pos, target: p.target },
    ];
    t = 0;
    currentId = id;
    flying = true;
    return { ok: true, id };
  }

  // 每帧推进(真实时间):写相机位置 + 轨道目标 + 控制器更新;
  // 到达目标预设机位即停(交还控制权,currentId 保留 = 当前机位);
  // 导览激活时主动让位(用户点了导览按钮 → 飞行不争相机,stop 清空高亮)
  function update(rawDelta) {
    if (!flying) return false;
    if (tour && typeof tour.isActive === 'function' && tour.isActive()) {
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
      flying = false; // 到达预设机位,交还控制权(高亮保留:当前机位 = 该预设)
    }
    return true;
  }

  // 快照(自动化验证:预设列表/飞行态/当前预设/已飞行时间)
  function snapshot() {
    return {
      flying,
      currentId,
      flyDuration: flyDur,
      t: +t.toFixed(3),
      presets: presets.map((p) => ({ id: p.id, name: p.name || p.id })),
    };
  }

  return { flyTo, stop, isFlying, update, snapshot, findPreset };
}
