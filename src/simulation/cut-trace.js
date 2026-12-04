// 切割动画核心逻辑(T-038):刀头矩形切割轨迹
// 定位:M4"玻璃流转仿真"第三层 —— T-037 辊道输送管"磨边/清洗/钢化"段,
//      本模块管"切割工位"的工艺动画逻辑:**刀头沿玻璃轮廓走矩形切割轨迹**
//      (底边→右边→顶边→左边四段,角点 smoothstep 减速,仿真真实切割机)。
// MP-23(2026-09-29 真实性改进):**切割火花粒子运动已移除** —— 玻璃冷加工(刀轮划切)
//      不产生火花;原 ② 火花粒子系统(sparkStep)与 CUTTING.spark 配置一并删除,
//      详见 docs/modeling-authenticity-analysis.md §2.5。
// 设计:
//  ① 纯逻辑、零 THREE 依赖 —— 轨迹求值可用 node 直接冒烟测试,
//     视觉 mesh 由 cutting-machine.js 挂载、main.js 驱动;
//  ② 轨迹参数化 —— 矩形中心/半范围/速度来自 config/CUTTING.trace,
//     调整参数即改变切割形状与节拍。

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

// ---------- ② 切割火花粒子步进 —— 已于 MP-23(2026-09-29)移除 ----------
// 玻璃冷加工(刀轮划切)不产生火花:切割机火花粒子系统与 CUTTING.spark 配置已移除,
// 故 sparkStep 纯函数随之删除(见 modeling-authenticity-analysis.md §2.5)。
// ① 的 evalCutTrace(切割轨迹 —— 真实工艺)保留。