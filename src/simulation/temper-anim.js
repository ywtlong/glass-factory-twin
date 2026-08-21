// 钢化工艺动画(T-040):炉内加热变色 + 出炉急冷 —— 纯逻辑温度模型,零 THREE 依赖
// 定位:M4"玻璃流转仿真"钢化工位的工艺动画 —— 玻璃在钢化线链上的"视觉温度":
//      玻璃沿钢化线链(上片台 → 加热炉 → 风栅 → 下片台)行进,位置决定温度:
//      上片台常温 → 炉内随位移 smoothstep 升温(预热缓 → 高温段饱和)→ 炉尾
//      700℃ 炽热 → 风栅出炉急冷(指数快降)→ 下片台常温;
//      视觉 = 玻璃材质颜色按加热因子 h 从品种色(常温)渐变到炽热橙红(高温)
//      并叠加自发光,透过钢化炉剖视面板呈现"玻璃在炉内越走越红、出炉快速
//      冷却变色"的真实工艺过程。
// 设计:
//  ① 位置域 = 钢化线链上的累计位移 D(与 SIM.conveyor.chains[1] 段边界严格
//     一致:炉段 7.85..24.85、风栅段 25.95..32.55),配置见 SIM.temper;
//  ② temperFactor(D, cfg):玻璃在 D 处的加热因子 h ∈ [0,1] —— 炉内 smoothstep
//     升温(预热缓、高温段饱和,炉尾=1)、风栅指数急冷(特征长度=段长×quenchTau);
//  ③ heatColor(tintHex, h, cfg):品种色 ↔ 炽热橙红按 h 插值 + 高温亮度补偿
//     (发光感),返回 {r,g,b} 0..1(可直接 setRGB;node 测试可比对);
//  ④ conveyor 只管"玻璃走到哪",本模块只管"走到那该是什么色" —— 职责分离,
//     与 T-038/T-039 的"纯逻辑模块 + main.js 驱动"三件套一致。

// 加热因子:玻璃在钢化线链位移 D 处的温度模型 h ∈ [0,1]
//  - D < furnace.start(上片台/炉口接驳):0(常温)
//  - 炉段 [furnace.start, furnace.end):smoothstep 升温(预热缓 → 高温段饱和,炉尾=1)
//  - 炉尾 → 风栅口接驳 [furnace.end, quench.start):仍炽热(出炉即遇急冷气流)
//  - 风栅段 [quench.start, quench.end):指数急冷(特征长度 = 段长 × quenchTau,
//    段尾 h = e^(-1/quenchTau)≈0.06,前半程明显降温、后半程接近常温)
//  - D ≥ quench.end(下片台):0(已冷却)
export function temperFactor(D, cfg) {
  const fu = cfg.furnace;
  const qn = cfg.quench;
  if (D < fu.start) return 0;
  if (D < fu.end) {
    const s = (D - fu.start) / (fu.end - fu.start); // 炉内位置比例 0→1
    return s * s * (3 - 2 * s); // smoothstep:预热缓、高温段饱和(炉尾=1)
  }
  if (D < qn.start) return 1; // 出炉口接驳段:仍保持炽热
  if (D < qn.end) {
    const qLen = qn.end - qn.start;
    return Math.exp(-(D - qn.start) / (qLen * cfg.quenchTau)); // 指数急冷
  }
  return 0;
}

// 加热色:品种色(常温)↔ 炽热橙红(高温)按 h 插值 + 高温亮度补偿(发光感)
//  - h=0:返回品种色原值(不进炉的玻璃颜色不受影响);
//  - h=1:炽热橙红(cfg.hot,≈700℃ 玻璃高温色),r > g > b 偏红热;
//  - 0<h<1:逐通道介于两者之间(单调渐变),亮度补偿随温度增强。
// 返回 {r, g, b} 0..1(浮点,可直接 THREE.Color.setRGB / 测试比对)
export function heatColor(tintHex, h, cfg) {
  const c = {
    r: ((tintHex >> 16) & 255) / 255,
    g: ((tintHex >> 8) & 255) / 255,
    b: (tintHex & 255) / 255,
  };
  const hot = cfg.hot;
  const k = Math.min(1, Math.max(0, h)); // 钳制加热因子(防越界)
  const brt = cfg.glowBright * k; // 高温亮度补偿(随温度增强,模拟炽热发光)
  return {
    r: Math.min(1, c.r + (hot.r - c.r) * k + brt),
    g: Math.min(1, c.g + (hot.g - c.g) * k + brt * 0.55),
    b: Math.min(1, c.b + (hot.b - c.b) * k + brt * 0.15),
  };
}

// smoothstep 缓动(炉内分区平滑过渡用)
function smoothstep(x) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// S-07 分区温度梯度:钢化炉四分区(物理合规:预热 550 / 高温 710 / 均热 730 / 保温 680℃)
// 各段玻璃颜色应反映该区设定温度,而非单一 smoothstep。
//  - 将各分区设定温度按 maxT 归一化作为该区目标发光强度,分区边界 smoothstep
//    平滑过渡,呈现"分区温度梯度"(预热暗红 → 高温/均热最亮 → 保温略降);
//  - 炉外(上片台/出炉接驳段/风栅/下片台)行为与原 temperFactor 完全一致(零回归)。
//  - 防御:温度数组非法(空/含 NaN/非数组)→ 退回原单一 smoothstep 模型(零崩溃、零视觉回归)。
// 返回 h ∈ [0,1](加热因子,可直接喂给 heatColor)。
export function zoneHeat(D, cfg, temps) {
  const fu = cfg.furnace;
  const qn = cfg.quench;
  if (!Number.isFinite(D)) return 0; // 防御:位移非法 → 冷态(零崩溃)
  if (!Array.isArray(temps) || temps.length === 0 || temps.some((t) => !Number.isFinite(t))) {
    return temperFactor(D, cfg); // 防御性退回
  }
  if (D < fu.start) return 0;
  if (D >= qn.end) return 0;
  if (D >= fu.end && D < qn.start) return 1; // 出炉口接驳段:仍保持炽热
  if (D >= qn.start && D < qn.end) {
    const qLen = qn.end - qn.start;
    return Math.exp(-(D - qn.start) / (qLen * cfg.quenchTau)); // 风栅指数急冷
  }
  // 炉内:按分区设定温度计算发光强度梯度
  const maxT = Math.max(...temps);
  const targets = temps.map((t) => t / maxT); // 各分区归一化目标强度 0..1
  const n = temps.length;
  const span = fu.end - fu.start;
  const s = (D - fu.start) / span; // 0..1 炉内位置
  const fz = s * n; // 0..n 跨分区浮点位置
  const zi = Math.min(n - 1, Math.floor(fz)); // 当前分区索引
  const localS = fz - zi; // 0..1 分区内局部位置
  // 分区内:从上一分区目标强度平滑过渡到本分区目标强度(首分区从 0 冷态升温)
  const prevT = zi === 0 ? 0 : targets[zi - 1];
  return prevT + (targets[zi] - prevT) * smoothstep(localS);
}

// 分区索引:给定位移 D,返回所在炉内分区索引(0..n-1),炉外返回 -1。
// 供探针/调试断言"玻璃处于哪一区",与 zoneHeat 分区划分严格一致。
export function zoneIdxAt(D, cfg, n) {
  const fu = cfg.furnace;
  if (D < fu.start || D >= fu.end) return -1;
  const span = fu.end - fu.start;
  const s = (D - fu.start) / span;
  const fz = s * n;
  return Math.min(n - 1, Math.floor(fz));
}

// S-07 分区加热色:品种色 ↔ 炽热橙红按分区强度 h 插值 + 高温亮度补偿(发光感)。
//  - 零 THREE 依赖,返回 {r,g,b} 0..1,可直接 setRGB / 测试比对;
//  - 与 heatColor 同签名风格(h 来自 zoneHeat 分区温度梯度)。
export function heatColorByZone(tintHex, D, cfg, temps) {
  const h = zoneHeat(D, cfg, temps);
  return heatColor(tintHex, h, cfg);
}
