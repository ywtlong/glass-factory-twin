// 生产演示剧本(T-070,M7 演示体验第五任务):一键执行预设演示流程
//   "启动订单 → 玻璃流转 → 出库 → KPI 变化"(PLAN.md §7.3"交互式演示剧本"):
//   演示者点一下控制台「剧本」按钮,系统自动按阶段序列执行 ——
//   复位开场 → 下达演示订单 → 追踪订单玻璃(黄环高亮)→ 30x 快进让玻璃沿产线
//   流转 → 恢复 1x 定格讲解(此时订单已完工出库,KPI 产量/能耗/OEE 已跳动)。
// 架构:与 src/fx/ 其余模块(postfx/auto-tour/view-presets/device-focus)同构 ——
//   纯函数(node 可测,零 THREE 零 DOM 依赖)+ 工厂(浏览器装配)+ 参数集中
//   (config/factory-layout.js DEMOSCRIPT 段,单一数据源)。
// 设计要点:
//  ① 阶段序列:每阶段 {at 真实秒, act 动作名, note 中文说明};start() 后按真实
//     时间推进(rawDelta × speed,与 T-063/T-067 同语义 —— 暂停仿真不影响剧本,
//     剧本自己负责把时钟切到 30x 让仿真加速);
//  ② 动作注入:actions 由 main.js 提供(reset/order/trace/speed30/done +
//    T-116 narrate 解说节点(仅更新解说词,无动作,未注册安全跳过)),
//     模块只编排时序不感知业务实现 —— 零耦合(同 T-067 镜头系统注入姿势);
//  ③ 生命周期:start() 从头开始(重播 = 再次 start,自动归零);播完全部阶段自动
//     结束(active=false);stop() 立即停(保持当前仿真状态,交还控制权);
//  ④ onStart 回调:每次 start() 前调用(main.js 注入"停全部镜头系统" —— 剧本
//     期间不抢相机,导览/飞行/聚焦若在播先停,防下帧覆写);
//  ⑤ 快照:当前阶段/进度/说明,自动化验证用(与 auto-tour 同款)。
export function normalizeDemoScriptSettings(overrides, defaults) {
  // 部分覆盖合并:overrides 显式字段覆盖 defaults,其余回退默认值
  // (与 normalizeAutoTourSettings 等模块同族;返回新对象不修改入参)
  const d = defaults || {};
  const o = overrides || {};
  const out = {};
  for (const k of Object.keys(d)) out[k] = d[k];
  for (const k of Object.keys(o)) out[k] = o[k];
  return out;
}

// 阶段序列总时长(秒)= 末阶段 at(阶段 at 单调递增;空序列 = 0)
export function scriptDuration(stages) {
  const ss = Array.isArray(stages) ? stages : [];
  return ss.length ? Math.max(0, ss[ss.length - 1].at || 0) : 0;
}

// 生产演示剧本工厂:actions 注入(零 THREE 零 DOM,node 假对象可测)
// 返回 { start, stop, toggle, isActive, setSpeed, update, snapshot }
export function createDemoScript({ settings, actions }) {
  const stages = settings && Array.isArray(settings.stages) ? settings.stages : [];
  const acts = actions || {};
  let active = false;
  let t = 0;
  let idx = 0; // 已执行阶段游标(<= stages.length)
  let speed = settings && settings.speed > 0 ? settings.speed : 1;
  let curNote = ''; // 最近执行阶段的中文说明(快照展示)

  // 执行所有 at <= t 的未执行阶段(每次 start/update 后调用)
  function _runDue() {
    while (idx < stages.length && t >= (stages[idx].at || 0)) {
      const stg = stages[idx];
      idx += 1;
      curNote = stg.note || stg.act || '';
      const fn = acts[stg.act];
      if (typeof fn === 'function') {
        try { fn(stg); } catch (err) { /* 单阶段动作失败不中断剧本(防御) */ }
      }
    }
    if (idx >= stages.length) active = false; // 播完自动结束
  }

  // 从头播放:复位游标 + 立即执行 at=0 阶段
  function start() {
    if (!stages.length) return false;
    t = 0;
    idx = 0;
    active = true;
    _runDue();
    return true;
  }

  // 立即停止(当前仿真状态保持,控制权交还用户)
  function stop() {
    active = false;
  }

  // 播放中 → 停止;停止 → 重播(演示控制台"剧本"按钮语义)
  function toggle() {
    if (active) stop();
    else start();
    return active;
  }

  function isActive() {
    return active;
  }

  // 剧本倍率(钳制 0.1~100;1x = 配置真实时长,探针可加速)
  function setSpeed(k) {
    speed = Math.max(0.1, Math.min(100, Number(k) > 0 ? Number(k) : 1));
  }

  // 每帧推进(真实时间):到点执行阶段动作;播完自动结束
  function update(rawDelta) {
    if (!active) return false;
    t += Math.max(0, rawDelta) * speed;
    _runDue();
    return true;
  }

  // 快照(自动化验证:播放态/剧本时间/阶段索引/说明/剩余阶段数)
  function snapshot() {
    return {
      active,
      t: +t.toFixed(3),
      speed,
      stageIndex: Math.min(idx, stages.length),
      stageCount: stages.length,
      note: curNote,
      remaining: Math.max(0, stages.length - Math.min(idx, stages.length)),
    };
  }

  return { start, stop, toggle, isActive, setSpeed, update, snapshot };
}
