// 切割动画核心逻辑(T-038):刀头矩形切割轨迹 + 切割火花粒子运动
// 定位:M4"玻璃流转仿真"第三层 —— T-037 辊道输送管"磨边/清洗/钢化"段,
//      本模块管"切割工位"的工艺动画逻辑:① 刀头沿玻璃轮廓走矩形切割轨迹
//      (底边→右边→顶边→左边四段,角点 smoothstep 减速,仿真真实切割机);
//      ② 刀轮接触点持续喷溅切割火花(沿切割方向喷射 + 上抛 + 重力回落,
//      寿命循环重生)。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 轨迹求值/粒子积分均可用 node 直接冒烟测试,
//     视觉 mesh 由 cutting-machine.js 挂载、main.js 驱动;
//  ② 轨迹参数化 —— 矩形中心/半范围/速度来自 config/CUTTING.trace,
//     调整参数即改变切割形状与节拍;
//  ③ 粒子状态机 —— 每粒子 {位置, 速度, 寿命};寿命耗尽 → 回到刀轮接触点
//     重生并随机初速(方向随切割段:沿 X 段向 X 喷射,沿 Z 段向 Z 喷射),
//     重力令火花呈抛物线回落,视觉与真实玻璃切割火花一致。

// ---------- 工具 ----------
function rand(a, b) {
  return a + Math.random() * (b - a);
}

// ---------- ① 刀头矩形切割轨迹 ----------
// 输入:t 为设备本地时间(秒),p 为 CUTTING.trace 参数 {cx, cz, x, z, speed}
// 输出:{ x, z }(龙门/刀头应到达的位置,含轨迹中心偏移)、phase(0~4)、seg(段 0~3)
// 相位语义:0~1 底边(左→右)、1~2 右边(下→上)、2~3 顶边(右→左)、3~4 左边(上→下)
export function evalCutTrace(t, p) {
  const phase = (t * p.speed) % 4;
  const segIdx = Math.floor(phase) % 4;
  const f = phase - Math.floor(phase);
  // smoothstep 段内插值:角点速度归零,切角更真实(真实切割机四角自动减速)
  const s = f * f * (3 - 2 * f);
  let x, z;
  if (segIdx === 0) { x = -p.x + 2 * p.x * s; z = p.z; }        // 底边:左 → 右
  else if (segIdx === 1) { x = p.x; z = p.z - 2 * p.z * s; }    // 右边:下 → 上
  else if (segIdx === 2) { x = p.x - 2 * p.x * s; z = -p.z; }   // 顶边:右 → 左
  else { x = -p.x; z = -p.z + 2 * p.z * s; }                    // 左边:上 → 下
  return { x: p.cx + x, z: p.cz + z, phase, seg: segIdx };
}

// ---------- ② 切割火花粒子步进(纯函数,每帧调用一次) ----------
// state: { count, positions: Float32Array, velocities: Float32Array, life: Float32Array }
//   (数组布局:粒子 i 的 位置/速度 在 [i*3, i*3+3),寿命在 life[i])
// params: CUTTING.spark 参数段;origin: [x,y,z] 刀轮接触点(局部坐标);
// dirHint: 'x' | 'z' —— 当前切割段的行进方向(火花沿行进方向喷射,
//   垂直方向散布;由调用方按 evalCutTrace 的 seg 传入)
// 返回:本帧重生粒子数(测试可断言守恒)
export function sparkStep(state, delta, params, origin, dirHint) {
  const { positions: pos, velocities: vel, life } = state;
  let reborn = 0;
  for (let i = 0; i < state.count; i++) {
    life[i] -= delta;
    if (life[i] <= 0) {
      // 寿命耗尽 → 重生:回到刀轮接触点附近,随机初速(沿切割方向 ± speed,
      // 垂直方向 ±spread,上抛 up;dirHint 决定主方向落在 x 还是 z 轴)
      pos[i * 3] = origin[0] + (Math.random() - 0.5) * 0.03;
      pos[i * 3 + 1] = origin[1] + (Math.random() - 0.5) * 0.03;
      pos[i * 3 + 2] = origin[2] + (Math.random() - 0.5) * 0.03;
      const dir = (Math.random() < 0.5 ? -1 : 1) * rand(params.speed[0], params.speed[1]);
      const lat = (Math.random() - 0.5) * 2 * params.spread;
      const up = rand(params.up[0], params.up[1]);
      if (dirHint === 'x') { vel[i * 3] = dir; vel[i * 3 + 1] = up; vel[i * 3 + 2] = lat; }
      else { vel[i * 3] = lat; vel[i * 3 + 1] = up; vel[i * 3 + 2] = dir; }
      life[i] = rand(params.life[0], params.life[1]);
      reborn += 1;
      continue;
    }
    // 存活:按速度积分,重力令火花回落(抛物线)
    pos[i * 3] += vel[i * 3] * delta;
    pos[i * 3 + 1] += vel[i * 3 + 1] * delta;
    pos[i * 3 + 2] += vel[i * 3 + 2] * delta;
    vel[i * 3 + 1] -= params.g * delta;
  }
  return reborn;
}
