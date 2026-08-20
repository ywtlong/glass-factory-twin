// 玻璃深加工数字孪生 · 中空合片压合机"泄压回弹"完整周期节拍
// T-145 1:1 形态精修 —— 真实合片压合机"下压 → 保压(充气) → 泄压 → 抬起(张开)"
//   完整循环可视化。
//
// 真实设备对比(Web 搜索 2026-08-15):
//   ① 济南华远"合片平压采用液压系统驱动,运动采用四点同步运动副与齿轮齿条,
//      大张开便于检修和保养,充分保证两个板面平行压合";
//   ② 济南天马"压合精度高,设有调压功能,保压时间根据玻璃大小可调整,保压段
//      压力峰值 1.8~2.0MPa(中空线标准)";华远/济南天马 0~2.5MPa 压力表;
//   ③ 康捷机械"内合段采用大张开式,检修便捷,操作更人性化" —— 抬起阶段
//      "张开"是真实工艺术语,非空载;
//   ④ 天宝机器"节能间断式自动工作系统,设备使用段全速运行,其它部分如不
//      工作处于智能休眠状态" —— 待机阶段齿轮静止,保压期微脉冲(模拟液压泵
//      补油的细微系统波动);
//   ⑤ 液压行业惯例(皮囊式蓄能器 NB/NBX 系列)"瞬时补油保压 + 液压油冷却"
//      —— 保压期皮囊"压缩"模拟补油动作;
//
// 设计要点:
//   · 入参 plateDown 0..1 = 压板下压量(由 pressStroke 给出,已是"下压→保压→
//     抬起"三段形);本函数不重做压板节拍,只把 plateDown 映射到 4 类附属
//     关节(同步齿条齿轮 / 调压阀压力表指针 / 蓄能器皮囊 / 压板缓冲垫);
//   · plateDownPrev 用于检测"上升"vs"下降",给"泄压"与"爬压"区别视觉;
//   · t 用于保压期的压力微脉动(gaugeHoldJitter 正弦);
//   · 4 类输出同时考虑"空载待机"(plateDown < 0.02)全复位;
//   · 防御性:plateDown 为 NaN/null/越界 → 全 0/默认值(无 NaN 传播);
//   · 零 THREE 依赖,node 可冒烟(共用于 test-press-release + main.js)。
//
// 纯函数 4 字段输出(主循环按字段驱动 mesh 关节,node 冒烟全测):
//   gauge       压力表指针旋转角(弧度)
//   gear        同步齿轮累计旋转角(弧度,下压正向,抬起反向,保压/空载静止)
//   rackOffset  齿条水平位移(米,下压时 -X 收,抬起时 +X 复位)
//   accScale    蓄能器皮囊呼吸 scaleY(1.0=正常,0.93=压合期压缩)
//   padScale    压板缓冲垫微压缩 scaleY(1.0=无压缩,0.985=压合到位)
//   phase       当前阶段:idle/down/hold/up(诊断 + 探针断言用)
//
// 节点调用契约(供 main.js 接线参考):
//   const cfg = IGPRESS.release;
//   const last = { plateDown: 0 };
//   mainLoop(t, plateDown) {
//     const r = pressReleaseCycle(t, cfg, plateDown, last.plateDown);
//     last.plateDown = plateDown;
//     gaugeNeedle.rotation.z = r.gauge;
//     gear.rotation.y = r.gear;
//     rack.position.x = r.rackOffset;
//     accumulatorSkin.scale.y = r.accScale;
//     pad.scale.y = r.padScale;
//   }

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const safeNum = (v, dflt = 0) => (Number.isFinite(v) ? v : dflt);

// 工具:将"压力 MPa"映射到"压力表指针角(弧度)",线性插值 base → max
function gaugeAngleForMPa(mpa, cfg) {
  const r = cfg.release;
  const m = clamp(safeNum(mpa, 0), 0, r.gaugeMaxMPa);
  const span = r.gaugeMax - r.gaugeBase;
  return r.gaugeBase + span * (m / r.gaugeMaxMPa);
}

// 主函数
export function pressReleaseCycle(t, cfg, plateDown, plateDownPrev) {
  const r = cfg && cfg.release ? cfg.release : null;
  if (!r) {
    // 防御:无 release 配置 → 全默认值(零相位)
    return { gauge: 0, gear: 0, rackOffset: 0, accScale: 1, padScale: 1, phase: 'idle' };
  }

  // 入参防御(无 NaN 传播)
  const p = clamp(safeNum(plateDown, 0), 0, 1);
  const pPrev = plateDownPrev == null ? 0 : clamp(safeNum(plateDownPrev, 0), 0, 1);
  const dDown = p - pPrev;
  const tt = safeNum(t, 0);

  // 阶段判定
  const isIdle = p < 0.02;
  const isHold = p > 0.95 && Math.abs(dDown) < 0.005;
  const isRising = dDown > 0.001;
  const isFalling = dDown < -0.001;

  // ---- 1) 压力表指针 ----
  //  待机 0MPa → 爬压 0→1.85MPa(线性) → 保压 1.85MPa ± 微脉冲 → 泄压 1.85→0.4MPa
  //  → 抬起 0.4→0MPa
  const gaugeHold = gaugeAngleForMPa(r.gaugeHold, cfg);
  const gaugeRelease = gaugeAngleForMPa(r.gaugeRelease, cfg);
  const gaugeBase = r.gaugeBase;
  const jitterRad = (r.gaugeHoldJitter / r.gaugeMaxMPa) * (r.gaugeMax - r.gaugeBase);
  let gauge;
  if (isIdle) {
    gauge = gaugeBase;
  } else if (isHold) {
    gauge = gaugeHold + jitterRad * Math.sin(tt * 6.5);
  } else if (isRising) {
    gauge = gaugeBase + (gaugeHold - gaugeBase) * p;
  } else {
    // falling: 1.85MPa(p=1) → 0.4MPa(p=0),线性
    gauge = gaugeRelease + (gaugeHold - gaugeRelease) * p;
  }

  // ---- 2) 同步齿条齿轮组 ----
  //  齿条水平 X 方向位移:下压向内 -rackTravel,抬起向外 +rackTravel(复位)
  //  齿轮累计旋转:用 plateDown 映射(2p-1) → 抬起-时旋转反向,保压/空载静止
  //  注意:实际工业齿条齿轮的旋转角度与齿条水平位移成正比;这里用 plateDown
  //  作为间接输入,视觉上"压板下压 → 齿条收 → 齿轮正向旋转 N 圈 → 反向抬起"
  //  idle(空载)状态:齿条向外 +rackTravel 复位位,齿轮无累计旋转(初始位),
  //  与 createIgPress 初始落位一致(rackGroup.position.x = +rackTravel,
  //  gearGroup.rotation.z = -gearArc 表示"曾压合到最大,现已复位")—— 纯函数
  //  视角下,idle 报"无旋转+无位移"更直观(主循环不写 mesh 时与初始位一致)
  const rackOffset = isIdle ? 0 : -r.rackTravel * (2 * p - 1);
  const gear = isIdle ? 0 : r.gearArc * (2 * p - 1);

  // ---- 3) 蓄能器皮囊呼吸 ----
  //  待机 1.0(完全充气)→ 爬压 1.0→0.96(预压缩)→ 保压 0.96→0.93(系统补油)→
  //  泄压 0.93→0.96(泄压回弹)→ 抬起 0.96→1.0(完全复位,皮囊氮气预充压恢复)
  //  注:用 plateDown 作为连续信号,爬压段和抬起段使用不同插值曲线,模拟"压缩
  //  比泄压慢、泄压比回弹快"的真实液压行为
  let accScale;
  if (isIdle) {
    accScale = r.accBase;
  } else if (isHold) {
    // 保压:从 accPre 持续微压缩到 accHold(模拟补油期皮囊被动收缩)
    accScale = r.accPre + (r.accHold - r.accPre) * 0.5;
  } else if (isRising) {
    // 爬压:1.0 → accPre
    accScale = r.accBase + (r.accPre - r.accBase) * p;
  } else {
    // 泄压+抬起:accHold → accBase(p=1→0,线性)
    accScale = r.accHold + (r.accBase - r.accHold) * p;
  }

  // ---- 4) 压板缓冲垫微压缩 ----
  //  实时跟 plateDown(压合到位时微压 1.5%,抬起回弹)
  const padScale = r.padBase + (r.padPress - r.padBase) * p;

  // 阶段
  let phase;
  if (isIdle) phase = 'idle';
  else if (isHold) phase = 'hold';
  else if (Math.abs(dDown) < 0.001) phase = 'hold'; // 中点平台(0.02 < p < 0.95,dDown≈0)归 hold
  else if (isRising) phase = 'down';
  else phase = 'up';

  return {
    gauge: safeNum(gauge, gaugeBase),
    gear: safeNum(gear, 0),
    rackOffset: safeNum(rackOffset, 0),
    accScale: safeNum(accScale, r.accBase),
    padScale: safeNum(padScale, r.padBase),
    phase,
  };
}

// 暴露:工具函数(供主循环备用,如需独立查表)
export { gaugeAngleForMPa };
