// 自动导览模式(T-067,M7 演示体验第二任务):30 秒开场镜头序列
//   全厂鸟瞰 → 钢化线特写 → 数据看板(PLAN.md §7.1"30 秒自动导览开场,先声夺人")。
// 架构:与 src/fx/ 其余模块(postfx/particles/heat-haze/day-night/camera-fx)同构 ——
//   纯函数(node 可测,零 THREE 零 DOM 依赖)+ 工厂(浏览器装配)+ 参数集中
//   (config/factory-layout.js AUTOTOUR 段,单一数据源)。
// 设计要点:
//  ① 关键帧序列:每关键帧 {name, dur, pos, target},段 i = kf[i] → kf[i+1]
//     (本段时长 kf[i].dur);首关键帧 = 初始鸟瞰机位(与演示控制台复位目标一致,
//     开场"所见即所得");相邻段共享关键帧 → 相机路径连续无跳变;
//  ② 插值:easeInOutCubic 缓动(段首段尾平滑加减速,电影运镜感);
//  ③ 生命周期:start() 从首关键帧开始;播完(t ≥ 总时长)停在末关键帧
//     (数据看板收尾机位)并自动结束,控制权交还用户;用户拖拽/缩放
//     (controls 'start',main.js 接线)或按 Esc → stop()(交互优先,导览不打扰演示);
//  ④ 时间:真实时间(rawDelta,与 T-063 日景夜景同语义 —— 暂停仿真不影响镜头);
//     倍率 setSpeed(演示 1x = 30 秒,自动化探针可加速验证;SimClock 同族语义);
//  ⑤ 与 OrbitControls:每帧写 camera.position + controls.target 后调 controls.update()
//     (阻尼状态随之收敛;用户输入会产生 'start' 事件 → main.js 停机,不冲突)。
export function easeInOutCubic(p) {
  // 标准三次缓动:段首慢加速、段尾慢减速(0→1 单调,0.5 处对称)
  const x = Math.min(1, Math.max(0, p));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// 部分覆盖合并:overrides 中显式提供的字段覆盖 defaults,其余回退默认值
// (与 normalizePostFxSettings 等模块同族;返回新对象不修改入参)
export function normalizeAutoTourSettings(overrides, defaults) {
  const d = defaults || {};
  const o = overrides || {};
  const out = {};
  for (const k of Object.keys(d)) out[k] = d[k];
  for (const k of Object.keys(o)) out[k] = o[k];
  return out;
}

// 关键帧序列总时长 = 各关键帧 dur 之和:
//   飞行段 i = kf[i] → kf[i+1](时长 kf[i].dur);末关键帧 dur = 到达后"停留时长"
//   (数据看板收尾定格 —— 演示最后 10s 稳定构图,讲解/看板同框)。
export function tourDuration(keyframes) {
  const kfs = Array.isArray(keyframes) ? keyframes : [];
  return kfs.reduce((s, kf) => s + Math.max(0, kf && Number.isFinite(kf.dur) ? kf.dur : 0), 0);
}

// 纯数组 → {x,y,z}(探针/测试无需 THREE 也可逐位断言)
function v3(a) {
  return { x: a[0], y: a[1], z: a[2] };
}

function lerpArr(a, b, k) {
  return {
    x: a[0] + (b[0] - a[0]) * k,
    y: a[1] + (b[1] - a[1]) * k,
    z: a[2] + (b[2] - a[2]) * k,
  };
}

// 导览路径查询纯函数:给定关键帧序列与导览时间 t(秒) → 该时刻相机姿态
//   {pos:{x,y,z}, target:{x,y,z}, segIndex, segName, progress}
// 语义:
//  - 飞行段 i = kf[i] → kf[i+1](时长 kf[i].dur,段名 = 起点关键帧名):
//    t 在段内(严格小于段末)时按 easeInOutCubic 插值;t 恰在共享边界
//    (如 t=10)归下一段起点(p=0,姿态 = 共享关键帧,跨段连续不跳变);
//  - 末段停留(时长 = 末关键帧 dur):姿态恒 = 末关键帧(定格构图),
//    progress = 停留进度 0..1;
//  - t 越界钳制(负数 → 首关键帧;≥ 总时长 → 末关键帧停留终点 progress=1)。
export function poseAt(keyframes, t) {
  const kfs = Array.isArray(keyframes) ? keyframes : [];
  if (!kfs.length) return { pos: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, segIndex: -1, segName: '', progress: 1 };
  const total = tourDuration(kfs);
  if (total <= 0) {
    // 全零时长守卫:恒停末关键帧
    const k = kfs[kfs.length - 1];
    return { pos: v3(k.pos), target: v3(k.target), segIndex: kfs.length - 1, segName: k.name || '', progress: 1 };
  }
  const tt = Math.max(0, Math.min(t, total));
  let acc = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    const dur = Math.max(0, kfs[i].dur || 0);
    // 落入本飞行段(严格小于段末,共享边界归下一段起点)
    if (tt < acc + dur) {
      const from = kfs[i];
      const to = kfs[i + 1];
      const p = dur > 0 ? Math.min(1, Math.max(0, (tt - acc) / dur)) : 0;
      const e = easeInOutCubic(p);
      return {
        pos: lerpArr(from.pos, to.pos, e),
        target: lerpArr(from.target, to.target, e),
        segIndex: i,
        segName: from.name || '',
        progress: p,
      };
    }
    acc += dur;
  }
  // 末段停留:pose 恒 = 末关键帧(数据看板定格),progress = 停留进度
  const last = kfs[kfs.length - 1];
  const holdDur = Math.max(0, last.dur || 0);
  const holdT = Math.max(0, tt - acc);
  return {
    pos: v3(last.pos),
    target: v3(last.target),
    segIndex: kfs.length - 1,
    segName: last.name || '',
    progress: holdDur > 0 ? Math.min(1, holdT / holdDur) : 1,
  };
}

// 自动导览工厂:camera/controls 注入(零 THREE 依赖,node 假对象可测)
// 返回 { start, stop, toggle, isActive, setSpeed, update, snapshot }
export function createAutoTour({ camera, controls, settings }) {
  const kfs = settings && Array.isArray(settings.keyframes) ? settings.keyframes : [];
  const total = tourDuration(kfs);
  let active = false;
  let t = 0;
  let speed = settings && settings.speed > 0 ? settings.speed : 1;

  // 从首关键帧开始播放(重播 = 再次 start,自动归零)
  function start() {
    if (!kfs.length) return false;
    t = 0;
    active = true;
    return true;
  }

  // 立即停止(当前位置停住,控制权交还用户/演示控制台复位)
  function stop() {
    active = false;
  }

  // 播放中 → 停止;停止 → 重播(演示控制台"导览"按钮语义)
  function toggle() {
    if (active) stop();
    else start();
    return active;
  }

  function isActive() {
    return active;
  }

  // 导览倍率(钳制 0.1~100;1x = 配置总时长,探针可加速)
  function setSpeed(k) {
    speed = Math.max(0.1, Math.min(100, Number(k) > 0 ? Number(k) : 1));
  }

  // 每帧推进(真实时间):写相机位置 + 轨道目标 + 控制器更新;
  // 播完停在末关键帧并自动结束(active=false,后续 update 零开销)
  function update(rawDelta) {
    if (!active || total <= 0) return false;
    t += Math.max(0, rawDelta) * speed;
    const pose = poseAt(kfs, t);
    camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    controls.target.set(pose.target.x, pose.target.y, pose.target.z);
    controls.update();
    if (t >= total) {
      t = total;
      active = false; // 播完收尾:停在数据看板机位,交还控制权
    }
    return true;
  }

  // 快照(自动化验证:播放态/导览时间/段索引/段名/进度/当前姿态)
  function snapshot() {
    const pose = poseAt(kfs, t);
    return {
      active,
      t: +t.toFixed(3),
      speed,
      total,
      segIndex: pose.segIndex,
      segName: pose.segName,
      progress: +pose.progress.toFixed(3),
      pos: pose.pos,
      target: pose.target,
    };
  }

  return { start, stop, toggle, isActive, setSpeed, update, snapshot };
}
