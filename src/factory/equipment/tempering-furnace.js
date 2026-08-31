// 钢化炉加热段(T-011 基础 + T-023 细节升级):连续式水平钢化炉(加热段)
// 组成:① 炉体骨架(支腿 + 底轨 + 立柱 + 顶轨,轻型钢架);
//      ② 保温外壳(下段裙板近实 + 辊线开放带 + 上段半透明剖视面板
//        + 顶盖;上加热室内壁深色,衬托发热丝);
//      ③ 陶瓷辊道(辊 ×42,顶面 = topY,两端微露炉外,全长可见);
//      ④ 发热丝(可视):上/下加热灯丝 ×4 区,亮橙自发光(核心卖点),
//        分区加热梯度(zoneI)+ 陶瓷支撑绝缘子;
//      ⑤ 进出料炉口(暗色隧道 + 耐热帘,玻璃南进北出);
//      ⑥ 观察窗(耐热玻璃视孔,暖光)+ 热电偶(每区炉顶一只,探针入炉,
//        东侧数显温度屏 + 运行状态灯);
//      ⑦ 顶部加热风机(每区一台,强制对流);
//      ⑧ 炉内玻璃(演示工件,沿 Z 慢速送进循环);
//      ⑨ 检修门(东侧下部,铰链 + 把手 + 观察孔)+ 顶部检修口 ×4;
//      ⑩ 去品牌化铭牌(东侧,中文设备名,无品牌 Logo);
//      ⑪ 出炉口升降式保温门(T-088:北端出料口保温门,玻璃临近出炉口
//        自动升起、通过后自动回落 —— 复刻真实连续炉"开后炉门高速出炉")。
// 去品牌化:参考行业主流连续式水平钢化炉(辊道窑炉)形态,不含品牌标识。
// 关节(供 T-037 输送仿真 / T-040 加热变色动画 / T-035 骨骼封装复用):
//      joints.rollers[42] 陶瓷辊滚动、joints.glass 玻璃沿 Z 送进、
//      joints.wireZones[4] 各区发热丝材质(分区脉动)、joints.led 状态灯、
//      joints.displays[4] 热电偶数显屏 {cv,tex}(T-048 实时温度重绘)、
//      joints.rearDoor 出炉保温门 {panel, openH, speed}(T-088 主循环驱动)。
// T-143 分区脉动节拍(真实 PID 控温 SSR 占空比可视化):
//      joints.wirePulse[4] 各区脉动状态 {duty, on, level}(主循环消费),
//      详见 wirePulseCycle(t, cfg, temps) 纯函数(每区按设定值-当前温度偏差
//      + 占空比 + 周期/相位错开 → 输出 on/off 状态 + 亮度系数)。
import * as THREE from 'three';
import { FURNACE } from '../../config/equipment-config.js';
import { brushedMetal, paintedMetal, plasticMaterial } from '../materials.js'; // T-021 材质库
import { createOperatorConsole, createPushButtonStation } from './operator-console.js'; // S3 操作侧附件(HMI 操作台 + 就地按钮站)

// ---------- ① 发热丝分区脉动节拍纯函数(T-143 新增) ----------
// 真实钢化炉每区独立 PID 控温:热电偶测温 → PID 控制器按偏差输出 0~100%
// 占空比 → SSR(固态继电器)对加热丝做通断调制(亮=通=加热 / 暗=断=散热)。
// 不同区因为温度/负荷差异,占空比与相位不同 → 视觉上各区"异步明暗脉动",
// 一眼可读"独立分区控温"。
//   入参:t 时间(s,通常自启动以来累加,主循环传)
const _refTemps = FURNACE.thermo.temps; // 各区设定值(与 T-048 数显屏/温度曲线同源,避免硬编码漂移)
//   cfg:FURNACE.wire.pulse 段(periods[N]/phases[N]/onLevel/offLevel/errSpan/baseDuty/enabled)
//   temps:Number[N] 各区当前温度(℃,与 tempSim.cur 同源)
//   返回:wirePulse[{ duty, on, level, zoneI }] —— 给主循环消费
// 边界:① enabled=false 退回稳态线性(t=0 触发 on=1,level=1.0,与 T-085 视觉一致);
//      ② 任一字段非法/缺失回退 on=1,level=1.0(防御零 NaN);
//      ③ 占空比 clamp [0,1],level 在 onLevel/offLevel 间阶跃(模拟 SSR 数字开关);
//      ④ 负时间/大时间归一(取模周期),保证主循环暂停重启不偏相。
export function wirePulseCycle(t, cfg, temps) {
  const out = [];
  const zones = 4; // FURNACE.body.zones = 4
  const enabled = !!(cfg && cfg.enabled);
  const periods = (cfg && Array.isArray(cfg.periods) && cfg.periods.length === zones)
    ? cfg.periods : [2.6, 2.2, 3.2, 2.8];
  const phases = (cfg && Array.isArray(cfg.phases) && cfg.phases.length === zones)
    ? cfg.phases : [0.0, 0.6, 1.2, 1.8];
  const onLevel = (cfg && Number.isFinite(cfg.onLevel)) ? cfg.onLevel : 1.0;
  const offLevel = (cfg && Number.isFinite(cfg.offLevel)) ? cfg.offLevel : 0.18;
  const errSpan = (cfg && Number.isFinite(cfg.errSpan) && cfg.errSpan > 0) ? cfg.errSpan : 30;
  const baseDuty = (cfg && Number.isFinite(cfg.baseDuty)) ? cfg.baseDuty : 0.4;
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  for (let zi = 0; zi < zones; zi++) {
    const period = Math.max(0.5, Number.isFinite(periods[zi]) ? periods[zi] : 2.6);
    const phase = Number.isFinite(phases[zi]) ? phases[zi] : 0;
    // ① 占空比推导:温度偏差越大 → 占空比越高(冷态加热满占空比、稳态中等)
    const refT = _refTemps[zi];
    const curT = (temps && Number.isFinite(temps[zi])) ? temps[zi] : refT;
    const err = refT - curT; // 偏差(>0 = 欠温需加热,<0 = 过温需散热)
    const dutyRaw = errSpan > 0 ? err / errSpan : 0; // 单位偏差贡献的占空比
    const duty = Math.max(0, Math.min(1, baseDuty + dutyRaw));
    // ② 通断节拍(SSR 数字开关):三角波 + 占空比阈值
    //  周期内归一相位 p ∈ [0,1),p < duty → SSR 通(onLevel),否则断(offLevel)
    const ph = ((safeT + phase) % period) / period;
    const on = enabled ? (ph < duty) : true; // 关闭脉动 → 恒通
    const level = enabled ? (on ? onLevel : offLevel) : 1.0;
    out.push({ duty, on, level, zoneI: FURNACE.wire.zoneI[zi] });
  }
  return out;
}

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- Canvas 纹理(温度数显屏 / 去品牌化铭牌,中文) ----------
// 温度数显屏:深色底 + 绿色大数字(℃),模拟仪表盘读数
// T-048:绘制逻辑提取为 drawTempCanvas(cv, text) 并导出 —— main.js 每 0.25s
//   用实时温度重绘数显屏(读数与温度曲线同源,"数据在眼前变化"的 3D 呈现);
//   makeTempTexture(cv, text) 保持"创建即绘制 + 包 CanvasTexture"的旧语义。
export function drawTempCanvas(cv, text) {
  const w = 128;
  const h = 72;
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0c1218';
  ctx.fillRect(0, 0, w, h);
  // 边框
  ctx.strokeStyle = '#2a3540';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  // 读数(绿色大字)
  ctx.fillStyle = '#39ff8a';
  ctx.font = 'bold 40px Consolas, "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
}

function makeTempTexture(cv, text) {
  drawTempCanvas(cv, text);
  return new THREE.CanvasTexture(cv);
}

// 去品牌化铭牌:深蓝灰底 + 中文主名 + 英文副名 + 主题色条(无 Logo)
function makePlateTexture() {
  const p = FURNACE.plate;
  const w = 512;
  const h = 96;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = `#${p.color.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#4a5a68';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  // 左侧主题色条
  ctx.fillStyle = p.accent;
  ctx.fillRect(14, 16, 8, h - 32);
  // 中文主名
  ctx.fillStyle = p.textColor;
  ctx.font = 'bold 40px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.text, 40, 38);
  // 英文副名
  ctx.fillStyle = '#9fb2c2';
  ctx.font = '20px Consolas, "Microsoft YaHei", sans-serif';
  ctx.fillText(p.sub, 40, 74);
  return new THREE.CanvasTexture(cv);
}

// ---------- 材质 ----------
function createMaterials() {
  const f = FURNACE;
  return {
    frame: new THREE.MeshStandardMaterial({ color: f.band.frame, metalness: 0.55, roughness: 0.45 }),
    leg: new THREE.MeshStandardMaterial({ color: 0x2f3a44, metalness: 0.6, roughness: 0.45 }),
    low: new THREE.MeshStandardMaterial({
      color: f.band.lowColor, metalness: 0.3, roughness: 0.6,
      transparent: true, opacity: f.band.lowOpacity,
    }),
    up: new THREE.MeshStandardMaterial({
      color: f.band.upColor, metalness: 0.3, roughness: 0.6,
      transparent: true, opacity: f.band.upOpacity,
    }),
    top: new THREE.MeshStandardMaterial({ color: f.band.topColor, metalness: 0.4, roughness: 0.5 }),
    seam: new THREE.MeshStandardMaterial({ color: f.band.seam, metalness: 0.4, roughness: 0.55 }),
    inner: new THREE.MeshStandardMaterial({ color: f.band.inner, roughness: 0.8 }),
    hood: new THREE.MeshStandardMaterial({ color: f.hood.color, roughness: 0.7 }),
    curtain: new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.9 }),
    roller: new THREE.MeshStandardMaterial({ color: f.roller.color, roughness: 0.7 }),
    // 注:发热丝材质按区独立创建(分区加热梯度 zoneI),见 addWires()
    windowGlass: new THREE.MeshStandardMaterial({
      color: f.window.glassColor,
      emissive: f.window.glassEmissive,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
    windowFrame: new THREE.MeshStandardMaterial({ color: f.window.frame, metalness: 0.6, roughness: 0.4 }),
    thermo: new THREE.MeshStandardMaterial({ color: f.thermo.color, metalness: 0.4, roughness: 0.5 }),
    probe: new THREE.MeshStandardMaterial({ color: f.thermo.probe, metalness: 0.7, roughness: 0.3 }),
    // T-023 新材质:检修门 / 铭牌 / 数显屏 / 状态灯 / 绝缘子
    door: paintedMetal({ color: f.door.color, roughness: 0.45 }), // 检修门(烤漆蓝灰)
    doorFrame: paintedMetal({ color: f.door.frame, roughness: 0.55 }), // 门框
    doorHandle: plasticMaterial({ color: f.door.handle.color, roughness: 0.35 }), // 把手
    doorHinge: brushedMetal({ color: f.door.hinge.color, roughness: 0.35 }), // 铰链(拉丝不锈钢)
    doorWindow: new THREE.MeshStandardMaterial({
      color: f.door.window.color,
      emissive: f.door.window.emissive,
      emissiveIntensity: 0.8,
      roughness: 0.3,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }), // 门上观察孔(耐热玻璃,窥见炉内高温)
    insu: plasticMaterial({ color: f.wire.insu.color, roughness: 0.8 }), // 陶瓷绝缘子
    display: new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.35 }), // 数显屏边框
    led: new THREE.MeshStandardMaterial({
      color: f.thermo.led.color,
      emissive: f.thermo.led.emissive,
      emissiveIntensity: 1.6,
    }), // 运行状态灯(绿)
    blower: new THREE.MeshStandardMaterial({ color: f.blower.color, metalness: 0.4, roughness: 0.5 }),
    fan: new THREE.MeshStandardMaterial({ color: f.blower.fan, metalness: 0.4, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({
      color: f.glass.color,
      emissive: f.glass.emissive,
      emissiveIntensity: f.glass.emissiveIntensity,
      transparent: true,
      opacity: 0.5,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
  };
}

// ---------- ① 炉体骨架(支腿 + 底轨 + 立柱 + 顶轨,轻型钢架) ----------
function addFrame(group, mats) {
  const b = FURNACE.body;
  const g = new THREE.Group();
  g.name = '炉体骨架';

  const legH = b.bottomY;
  const xOut = b.wid / 2 + 0.05; // 立柱/轨道外沿
  const zHalf = b.len / 2;
  const zoneLen = b.len / b.zones;

  // 支腿(每区界 ×2 侧,地面至炉底)
  for (let i = 0; i <= b.zones; i++) {
    const z = -zHalf + zoneLen * i;
    for (const s of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.18, legH, 0.18), mats.leg);
      leg.position.set(s * xOut, legH / 2, z);
      g.add(leg);
    }
  }
  // 底轨(两侧沿 Z,炉底承托)
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(0.1, 0.1, b.len), mats.frame);
    rail.position.set(s * xOut, legH - 0.05, 0);
    g.add(rail);
  }
  // 立柱(每区界 ×2 侧,炉底至顶)
  const postH = b.topY1 - b.bottomY;
  for (let i = 0; i <= b.zones; i++) {
    const z = -zHalf + zoneLen * i;
    for (const s of [-1, 1]) {
      const post = mesh(new THREE.BoxGeometry(0.1, postH, 0.1), mats.frame);
      post.position.set(s * xOut, b.bottomY + postH / 2, z);
      g.add(post);
    }
  }
  // 顶轨(两侧沿 Z)
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(0.1, 0.1, b.len), mats.frame);
    rail.position.set(s * xOut, b.topY1, 0);
    g.add(rail);
  }

  group.add(g);
}

// ---------- ② 保温外壳(裙板 + 开放带 + 剖视面板 + 顶盖 + 内壁) ----------
// 说明:辊线开放带(0.70→1.02)不设面板,使陶瓷辊与辊下发热丝辉光
//      沿全长可见;上加热室(1.02→1.72)用半透明面板剖视,发热丝
//      在深色炉壁衬托下清晰可辨 —— 钢化炉"内部透视"演示核心。
// T-083:顶盖/区隔缝线/端墙(炉口上方)/上加热室内壁 挂入 topRig(上炉体
//      组,可整体升起) —— 上炉体升起时同步抬起,露出辊道与下发热丝。
function addShell(group, mats, topRig) {
  const b = FURNACE.body;
  const bn = FURNACE.band; // 侧板分段参数(band 与 body 平级)
  const g = new THREE.Group();
  g.name = '保温外壳';

  const xW = b.wid / 2 + b.wall / 2; // 面板中心线
  const zHalf = b.len / 2;

  // 下段裙板(辊下,近实保温面板)
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(b.wall, bn.lowTop - bn.lowBot, b.len), mats.low);
    p.position.set(s * xW, (bn.lowTop + bn.lowBot) / 2, 0);
    g.add(p);
  }
  // 上段剖视面板(半透明,发热丝可视)
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(b.wall, bn.upTop - bn.bandTop, b.len), mats.up);
    p.position.set(s * xW, (bn.upTop + bn.bandTop) / 2, 0);
    g.add(p);
  }
  // T-083:以下"炉顶部件"挂上炉体组(随 K 键整体升起)
  const top = topRig || g; // 升降未启用时直接落保温外壳组,零结构差异
  // 顶盖(浅灰保温钢板,与上段面板外沿齐平)
  const topCover = mesh(new THREE.BoxGeometry(b.wid + b.wall, 0.08, b.len), mats.top);
  topCover.position.set(0, b.topY1 + 0.04, 0);
  top.add(topCover);
  // 顶盖区隔缝线(加热分区示意,每区界一道)
  for (let i = 1; i < b.zones; i++) {
    const z = -zHalf + (b.len / b.zones) * i;
    const seam = mesh(new THREE.BoxGeometry(b.wid + b.wall + 0.1, 0.015, 0.05), mats.seam, { castShadow: false });
    seam.position.set(0, b.topY1 + 0.08, z);
    top.add(seam);
  }
  // 端墙(上段封板;中部留炉口通道,由炉口模块覆盖)—— 炉口上方部分随上炉体升起
  const mouthTop = b.bottomY + FURNACE.hood.h;
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(b.wid + b.wall, b.topY1 + 0.08 - mouthTop, b.wall), mats.top);
    end.position.set(0, (b.topY1 + 0.08 + mouthTop) / 2, s * (zHalf + 0.03));
    top.add(end);
  }
  // 上加热室内壁(深色背景,使发热丝在剖视面板内清晰可见)
  const inner = mesh(new THREE.BoxGeometry(b.wid - 0.4, bn.upTop - bn.bandTop, b.len - 0.05), mats.inner);
  inner.position.set(0, (bn.upTop + bn.bandTop) / 2, 0);
  top.add(inner);

  group.add(g);
}

// ---------- ③ 陶瓷辊道(InstancedMesh 合 1 mesh,60 根同型 CylinderGeometry 共享) ----------
// 性能+物理双收:
//   · 物理: FURNACE.roller.gap = 0.28m(原 0.4m 不合规,8mm 玻璃会下沉弯断裂),
//           17m 炉长装 60 根辊符合真实连续钢化炉辊间距 200-300mm 工程标准
//   · 性能: 60 根由 InstancedMesh 共享几何/材质,1 次 draw call 替代 60 次;
//           主循环只需 joints.rollers.rotation.x = t * rollerSpeed(单赋值,
//           60 个 instance 同步滚动),替代原 forEach 60 次独立 rotation.y 赋值
// 关节语义变更: joints.rollers 改为单个 InstancedMesh(原为数组);
//   主循环用 rotation.x(InstancedMesh 整体绕 X 转,所有 instance 同步);
//   巡检探针若需逐根访问,可改用 .getMatrixAt(i, m) 读 instance 矩阵
function addRollers(group, mats) {
  const b = FURNACE.body;
  const r = FURNACE.roller;
  const g = new THREE.Group();
  g.name = '陶瓷辊道(全长, InstancedMesh 60 根)';

  // 物理:用 cfg 显式 count(由 gap 推导,改 gap 时同步校验;不写死)
  const count = r.count ?? (Math.floor((b.len - 0.5) / r.gap) + 1);
  const geom = new THREE.CylinderGeometry(r.r, r.r, r.len, 10);
  // CylinderGeometry 默认轴沿 Y;把"轴转 X"写进 instanceMatrix,InstancedMesh 保持
  //   identity rotation,主循环 instancedMesh.rotation.x = ... 即可让所有
  //   instance 绕 X 同步滚(滚动方向 = 玻璃行进方向 = +Z)
  const im = new THREE.InstancedMesh(geom, mats.roller, count);
  im.name = '陶瓷辊(InstancedMesh)';
  im.castShadow = false; // 60 根同型辊不投影(剖视面板不依赖,降低 shadow pass 开销)
  im.receiveShadow = false;
  const m = new THREE.Matrix4();
  const rotZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const trans = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const z = -b.len / 2 + 0.25 + i * r.gap;
    trans.makeTranslation(0, b.topY - r.r, z); // 辊顶面 = topY
    m.copy(trans).multiply(rotZ); // 先平移再轴转 X(列主序矩阵顺序: m = T * Rz)
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  g.add(im);
  group.add(g);
  return im; // 单个 InstancedMesh 替代原数组,主循环 joints.rollers.rotation.x = ...
}

// ---------- ④ 发热丝(可视):上/下加热灯丝 ×4 区,亮橙自发光 ----------
// 每区:3 条纵向灯丝(沿 Z)+ 2 道 U 形连接(南端连 1-2 号,北端连 2-3 号),
// 模拟蛇形电热丝布局;上加热丝在辊上剖视室内,下加热丝在辊下开放带。
// T-023 升级:① 分区加热梯度 —— 每区独立材质,emissiveIntensity 按 zoneI
//           (预热区→高温区→均热区)逐区变化,透过剖视面板可见温度差异;
//           ② 陶瓷支撑绝缘子 —— 每根灯丝中点一只,自炉壁托举灯丝。
// 返回 wireZones[{ mat, x }]:各区发热丝材质,供主循环做分区脉动动画。
// T-143:同区同 mat 共享,T-085 zoneI 温度因子 × 脉动 level 系数叠加,无 altMat 切换。
// T-083:上发热丝(yTop)挂入 topRig(上炉体组,随 K 键整体升起)—— 真实
//      钢化炉上加热元件随上炉体抬起,露出辊道与下发热丝;下发热丝不动。
function addWires(group, mats, topRig) {
  const b = FURNACE.body;
  const w = FURNACE.wire;
  const g = new THREE.Group();
  g.name = '发热丝(可视)';
  const wireZones = [];

  const zoneLen = b.len / b.zones;
  const runLen = zoneLen - 0.5; // 灯丝长(区内两端缩进)
  for (let zi = 0; zi < b.zones; zi++) {
    const zMid = -b.len / 2 + zoneLen * (zi + 0.5);
    // 每区独立发热丝材质(分区加热梯度:预热 → 高温 → 均热)
    const zm = new THREE.MeshStandardMaterial({
      color: w.color,
      emissive: w.emissive,
      emissiveIntensity: w.emissiveIntensity * w.zoneI[zi],
      roughness: 0.4,
    });
    for (const y of [w.yTop, w.yBot]) {
      const tg = topRig && y === w.yTop ? topRig : g; // 上发热丝随上炉体升起
      w.xs.forEach((x) => {
        const wire = mesh(new THREE.CylinderGeometry(w.r, w.r, runLen, 6), zm, { castShadow: false });
        wire.rotation.x = Math.PI / 2; // 圆柱轴转至沿 Z
        wire.position.set(x, y, zMid);
        tg.add(wire);
        // T-023 陶瓷支撑绝缘子(灯丝中点下方托举)
        const ins = mesh(
          new THREE.CylinderGeometry(w.insu.r, w.insu.r, w.insu.h, 8),
          mats.insu,
          { castShadow: false },
        );
        ins.position.set(x, y - w.insu.h / 2, zMid);
        tg.add(ins);
      });
      // U 形连接(沿 X):南端连 1-2 号、北端连 2-3 号,构成蛇形回路
      for (const [end, a, c] of [[-1, 0, 1], [1, 1, 2]]) {
        const conn = mesh(new THREE.CylinderGeometry(w.r, w.r, w.xs[c] - w.xs[a], 6), zm, { castShadow: false });
        conn.rotation.z = Math.PI / 2; // 圆柱轴转至沿 X
        conn.position.set((w.xs[a] + w.xs[c]) / 2, y, zMid + end * (zoneLen / 2 - 0.06));
        tg.add(conn);
      }
    }
    wireZones.push({ mat: zm, z: zMid });
  }

  group.add(g);
  return wireZones;
}

// ---------- ⑤ 进出料炉口(暗色隧道 + 耐热帘,玻璃南进北出) ----------
function addHoods(group, mats) {
  const b = FURNACE.body;
  const h = FURNACE.hood;
  const g = new THREE.Group();
  g.name = '进出料炉口';

  const zHalf = b.len / 2;
  for (const s of [-1, 1]) {
    // 暗色炉口隧道(外凸,包住辊道通道;透过隧道可见炉内辉光)
    const tunnel = mesh(new THREE.BoxGeometry(h.wid, h.h, h.depth), mats.hood, { castShadow: false });
    tunnel.position.set(0, h.yBot + h.h / 2, s * (zHalf + h.depth / 2));
    g.add(tunnel);
    // 耐热帘(悬挂条,玻璃从条下通过)
    const n = h.curtain.n;
    for (let i = 0; i < n; i++) {
      const x = -h.wid / 2 + (h.wid / (n + 1)) * (i + 1);
      const strip = mesh(
        new THREE.BoxGeometry(h.curtain.w, h.curtain.topY - h.curtain.botY, 0.02),
        mats.curtain,
        { castShadow: false },
      );
      strip.position.set(x, (h.curtain.topY + h.curtain.botY) / 2, s * (zHalf + h.depth + 0.02));
      g.add(strip);
    }
  }

  group.add(g);
}

// ---------- ⑥ 观察窗(耐热玻璃视孔,暖光自发光,每侧 2 只) ----------
function addWindows(group, mats) {
  const b = FURNACE.body;
  const w = FURNACE.window;
  const g = new THREE.Group();
  g.name = '观察窗';

  const xW = b.wid / 2 + b.wall / 2;
  for (const s of [-1, 1]) {
    for (const z of w.zs) {
      // 视孔玻璃(微暖自发光,窥见炉内高温)
      const lens = mesh(new THREE.CylinderGeometry(w.r, w.r, w.t, 16), mats.windowGlass, { castShadow: false });
      lens.rotation.z = Math.PI / 2; // 轴向沿 X(朝外)
      lens.position.set(s * (xW + w.t / 2), w.y, z);
      g.add(lens);
      // 法兰环(嵌装于面板上)
      const ring = mesh(new THREE.TorusGeometry(w.r + 0.03, 0.02, 8, 20), mats.windowFrame, { castShadow: false });
      ring.rotation.y = Math.PI / 2; // 环孔沿 X(垂直面板)
      ring.position.set(s * xW, w.y, z);
      g.add(ring);
    }
  }

  group.add(g);
}

// ---------- ⑦ 炉顶单元:热电偶(接线盒 + 探头)与顶部加热风机 ----------
// T-023 升级:每区热电偶旁增温度数显屏(CanvasTexture,℃)+ 运行状态灯(绿),
//          屏显值 = config thermo.temps(演示值,与分区加热梯度对应)。
// 返回 leds[4]:各区状态灯材质列表,供主循环做呼吸闪烁动画。
// T-083:整个炉顶单元组挂入 topRig(上炉体组)—— 热电偶探头/数显屏/风机
//      随顶盖整体升起,复刻"上炉体升起检修"时炉顶仪表随动的维护画面。
function addTopUnits(group, mats, topRig) {
  const b = FURNACE.body;
  const t = FURNACE.thermo;
  const bl = FURNACE.blower;
  const g = new THREE.Group();
  g.name = '炉顶单元(热电偶 + 加热风机)';
  const leds = [];
  const displays = []; // T-048 数显屏 {cv, tex}:main.js 每 0.25s 重绘实时温度(与曲线同源)

  const zoneLen = b.len / b.zones;
  const zTop = b.topY1 + 0.08; // 顶盖上沿
  for (let zi = 0; zi < b.zones; zi++) {
    const z = -b.len / 2 + zoneLen * (zi + 0.5);
    // 热电偶:接线盒 + 探头管(向下探入炉内)
    const box = mesh(new THREE.BoxGeometry(t.box.w, t.box.h, t.box.d), mats.thermo);
    box.position.set(-0.6, zTop + t.box.h / 2, z);
    g.add(box);
    const probe = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), mats.probe, { castShadow: false });
    probe.position.set(-0.6, zTop + 0.02 - 0.25, z);
    g.add(probe);
    // T-023 温度数显屏(竖立于接线盒旁,CanvasTexture 屏显 + 黑框)
    // T-048:保留 canvas 引用 → joints.displays 供主循环重绘实时温度
    const dispCv = document.createElement('canvas');
    const dispTex = makeTempTexture(dispCv, `${t.temps[zi] ?? 620}℃`);
    displays.push({ cv: dispCv, tex: dispTex });
    const dispPlate = mesh(new THREE.BoxGeometry(t.display.w, t.display.h, t.display.t), mats.display, { castShadow: false });
    dispPlate.position.set(-0.6 + 0.3, zTop + t.display.h / 2, z); // 盒东侧立屏
    g.add(dispPlate);
    const dispScreen = mesh(
      new THREE.PlaneGeometry(t.display.w - 0.02, t.display.h - 0.02),
      new THREE.MeshBasicMaterial({ map: dispTex, toneMapped: false }),
      { castShadow: false },
    );
    dispScreen.position.set(-0.6 + 0.3, zTop + t.display.h / 2, z + t.display.t / 2 + 0.001);
    g.add(dispScreen);
    // T-023 运行状态灯(绿色小球,呼吸闪烁)
    const led = mesh(new THREE.SphereGeometry(t.led.r, 10, 8), mats.led, { castShadow: false });
    led.position.set(-0.6 + 0.3 + t.display.w / 2 + 0.05, zTop + t.display.h / 2, z);
    g.add(led);
    leds.push(led.material);
    // 顶部加热风机:风箱 + 顶部风机
    const fanBox = mesh(new THREE.BoxGeometry(bl.box.w, bl.box.h, bl.box.d), mats.blower);
    fanBox.position.set(0.6, zTop + bl.box.h / 2, z);
    g.add(fanBox);
    const fan = mesh(new THREE.CylinderGeometry(bl.fanR, bl.fanR, bl.fanH, 16), mats.fan);
    fan.position.set(0.6, zTop + bl.box.h + bl.fanH / 2, z);
    g.add(fan);
  }

  (topRig || group).add(g); // T-083:炉顶单元挂上炉体组(随 K 键整体升起)
  return { leds, displays };
}

// ---------- ⑧ 炉内玻璃(演示工件,沿 Z 连续送进循环) ----------
function addGlass(group, mats) {
  const b = FURNACE.body;
  const gl = FURNACE.glass;
  const g = new THREE.Group();
  g.name = '炉内玻璃(送进)';

  const sheet = mesh(new THREE.BoxGeometry(gl.wid, 0.015, gl.len), mats.glass, { castShadow: false });
  sheet.name = '炉内玻璃片';
  sheet.position.set(0, b.topY + 0.008, -1.5);
  g.add(sheet);

  group.add(g);
  return sheet;
}

// ---------- ⑨ T-023 检修门(东侧下部,铰链 + 把手 + 观察孔) ----------
// 真实连续式钢化炉侧壁常设检修门(清理碎玻璃/检修辊道),此处置于东侧
// 下部(0.55-0.97 高度带),门上有耐热观察孔(暖光,窥见炉内),去品牌化。
function addDoor(group, mats) {
  const b = FURNACE.body;
  const d = FURNACE.door;
  const g = new THREE.Group();
  g.name = '检修门';

  const xW = b.wid / 2 + b.wall / 2; // 侧板中心线
  const doorY = 0.78; // 门中心高(覆盖下裙板 + 开放带下沿)
  const z = d.z;

  // 门框(凸出于侧板)
  const frame = mesh(new THREE.BoxGeometry(d.t + 0.02, d.h + 0.06, d.w + 0.06), mats.doorFrame, { castShadow: false });
  frame.position.set(xW, doorY, z);
  g.add(frame);
  // 门体(略凸于门框)
  const door = mesh(new THREE.BoxGeometry(d.t, d.h, d.w), mats.door, { castShadow: false });
  door.position.set(xW + d.t / 2 + 0.02, doorY, z);
  g.add(door);
  // 铰链 ×2(拉丝不锈钢,门西侧)
  for (const s of [-1, 1]) {
    const hinge = mesh(new THREE.CylinderGeometry(d.hinge.r, d.hinge.r, d.hinge.len, 10), mats.doorHinge, { castShadow: false });
    hinge.rotation.x = Math.PI / 2; // 轴沿 Z
    hinge.position.set(xW + d.t / 2 + 0.02, doorY + s * (d.h / 2 - 0.07), z - d.w / 2 + 0.02);
    g.add(hinge);
  }
  // 把手(门东侧)
  const handle = mesh(new THREE.BoxGeometry(d.handle.d, d.handle.h, d.handle.w), mats.doorHandle, { castShadow: false });
  handle.position.set(xW + d.t / 2 + 0.03, doorY, z + d.w / 2 - 0.06);
  g.add(handle);
  // 观察孔(耐热玻璃,暖光自发光 —— 窥见炉内高温)
  const win = mesh(new THREE.CylinderGeometry(d.window.r, d.window.r, d.t + 0.02, 16), mats.doorWindow, { castShadow: false });
  win.rotation.x = Math.PI / 2; // 轴沿 Z
  win.position.set(xW + d.t / 2 + 0.02, doorY + 0.08, z - 0.08);
  g.add(win);
  // 门缝线(东侧竖向,模拟门与门框间隙)
  const seam = mesh(new THREE.BoxGeometry(d.t + 0.03, d.h - 0.04, 0.008), mats.doorFrame, { castShadow: false });
  seam.position.set(xW + d.t / 2 + 0.021, doorY, z + d.w / 2 - 0.005);
  g.add(seam);

  group.add(g);
}

// ---------- ⑪ T-088 出炉口升降式保温门(北端出料口) ----------
// 真实连续式钢化炉出料口设保温门(兰迪/碧海官网资料:"加热完毕,打开
// 后炉门,加热主传动与风栅主传动按出炉速度同步高速出炉"),玻璃出炉
// 瞬间门升起、通过后回落 —— 本次把北炉口"耐热帘"外再增一道机械保温门,
// 南进料口保持帘(连续上料);门板沿两侧导轨升降,顶部门架罩住上行程。
// 结构:门板(烤漆蓝灰,覆盖炉口全口面)/ 导轨 ×2(浅灰钢架)/
//      门架(顶罩壳,容纳门板上行程);关节 joints.rearDoor 供主循环驱动:
//      {panel 门板, openH 升起量, speed 逼近速率, target 目标升距}。
function addRearDoor(group, mats) {
  const b = FURNACE.body;
  const h = FURNACE.hood;
  const r = FURNACE.rearDoor;
  const g = new THREE.Group();
  g.name = '出炉保温门';

  const zHalf = b.len / 2;
  const z = zHalf + h.depth + 0.05; // 门体置于北炉口隧道外(耐热帘外侧)
  const zTop = zHalf + h.depth + 0.02; // 门架/导轨稍靠内(罩住门板上沿)

  // 门板(关闭位:底 = bottomY,覆盖炉口 0.55..1.40 全口面)
  const panel = mesh(new THREE.BoxGeometry(r.w, r.h, r.t), mats.door, { castShadow: false });
  panel.name = '保温门门板';
  panel.position.set(0, r.bottomY + r.h / 2, z);
  g.add(panel);

  // 两侧导轨(立柱,门板沿其升降)
  const postW = 0.1;
  for (const s of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(postW, r.h + r.openH + 0.1, 0.07), mats.doorFrame, { castShadow: false });
    post.name = '保温门导轨';
    post.position.set(s * (r.w / 2 + postW / 2 + 0.04), r.bottomY + (r.h + r.openH + 0.1) / 2, z + 0.01);
    g.add(post);
  }

  // 门架顶罩壳(容纳门板上行程,顶部收口;浅灰钢架)
  const housing = mesh(new THREE.BoxGeometry(r.w + 0.36, r.openH + 0.16, 0.09), mats.doorFrame, { castShadow: false });
  housing.name = '保温门门架';
  housing.position.set(0, r.bottomY + r.h + (r.openH + 0.16) / 2, zTop);
  g.add(housing);

  group.add(g);
  return { panel, openH: r.openH, speed: r.speed, closedY: r.bottomY + r.h / 2 };
}

// ---------- ⑨b T-023 顶部检修口 ×4(每区一扇,铰链盖 + 把手) ----------
// 顶部检修口用于更换发热元件/清理加热室,与热电偶/风机同排于顶盖。
// T-083:整组挂入 topRig(上炉体组)—— 检修口在顶盖上,随上炉体升起。
function addTopHatches(group, mats, topRig) {
  const b = FURNACE.body;
  const h = FURNACE.door; // 复用 door 参数族(尺寸另定)
  const g = new THREE.Group();
  g.name = '顶部检修口';

  const zoneLen = b.len / b.zones;
  const y = b.topY1 + 0.1; // 顶盖上方
  const hw = 0.42; // 口宽
  const hd = 0.3; // 口深
  for (let zi = 0; zi < b.zones; zi++) {
    const z = -b.len / 2 + zoneLen * (zi + 0.5);
    // 口座(凸台)
    const seat = mesh(new THREE.BoxGeometry(hw + 0.06, 0.02, hd + 0.06), mats.doorFrame, { castShadow: false });
    seat.position.set(0, y - 0.01, z);
    g.add(seat);
    // 盖板(略高于口座,铰链在 -X 侧)
    const lid = mesh(new THREE.BoxGeometry(hw, 0.025, hd), mats.door, { castShadow: false });
    lid.position.set(0, y + 0.015, z);
    g.add(lid);
    // 铰链(拉丝不锈钢,西侧)
    const hinge = mesh(new THREE.CylinderGeometry(0.012, 0.012, hd * 0.8, 8), mats.doorHinge, { castShadow: false });
    hinge.rotation.z = Math.PI / 2; // 轴沿 Z
    hinge.position.set(-hw / 2 - 0.01, y + 0.015, z);
    g.add(hinge);
    // 把手(东侧)
    const handle = mesh(new THREE.BoxGeometry(h.handle.w, 0.02, 0.02), mats.doorHandle, { castShadow: false });
    handle.position.set(hw / 2 - 0.03, y + 0.035, z);
    g.add(handle);
  }

  (topRig || group).add(g); // T-083:顶部检修口在顶盖上,随上炉体升起
}

// ---------- ⑩ T-023 去品牌化铭牌(东侧上部,中文,无品牌 Logo) ----------
function addNameplate(group, mats) {
  const b = FURNACE.body;
  const p = FURNACE.plate;
  const g = new THREE.Group();
  g.name = '去品牌化铭牌';

  const xW = b.wid / 2 + b.wall / 2;
  const y = 1.28; // 东侧上部(观察窗下方空档)
  const z = 3.8;

  // 底板(略大于铭牌面,深色)
  const back = mesh(new THREE.BoxGeometry(0.015, p.h + 0.04, p.w + 0.04), mats.doorFrame, { castShadow: false });
  back.position.set(xW + 0.01, y, z);
  g.add(back);
  // 铭牌面(CanvasTexture,面向 +X)
  const plate = mesh(
    new THREE.PlaneGeometry(p.w, p.h),
    new THREE.MeshBasicMaterial({ map: makePlateTexture() }),
    { castShadow: false },
  );
  plate.position.set(xW + 0.02, y, z);
  plate.rotation.y = Math.PI / 2; // 平面默认朝 +Z,转 90° 朝 +X
  g.add(plate);

  group.add(g);
}

// ---------- 炉内辉光(暖橙点光源 ×2,营造高温氛围) ----------
function addGlow(group) {
  const b = FURNACE.body;
  const gl = FURNACE.glow;
  for (const z of gl.zs) {
    const light = new THREE.PointLight(gl.color, gl.intensity, gl.distance, 2);
    light.position.set(0, gl.y, z);
    group.add(light);
  }
}

// ---------- 入口:构建钢化炉加热段 ----------
export function createTemperingFurnace(scene) {
  const f = FURNACE;
  const root = new THREE.Group();
  root.name = '钢化炉加热段';
  const mats = createMaterials();

  // T-083 上炉体(可升起)组:顶盖/端墙/上加热室内壁/炉顶单元(热电偶·
  // 数显屏·风机)/顶部检修口/上发热丝 —— 按 K 键整体升起露出辊道,
  // 复刻真实钢化炉"上炉体液压升起维护";未启用时部件直接落 root,零结构差异。
  const upperRig = new THREE.Group();
  upperRig.name = '上炉体(可升起)';
  root.add(upperRig);
  const top = f.lift && f.lift.enabled ? upperRig : null;

  addFrame(root, mats);
  addShell(root, mats, top);
  const rollers = addRollers(root, mats);
  const wireZones = addWires(root, mats, top);
  addHoods(root, mats);
  addWindows(root, mats);
  const topUnits = addTopUnits(root, mats, top); // T-048 返回 {leds, displays}
  const leds = topUnits.leds;
  const glass = addGlass(root, mats);
  addDoor(root, mats); // T-023 检修门
  let rearDoor = null;
  if (f.rearDoor && f.rearDoor.enabled !== false) rearDoor = addRearDoor(root, mats); // T-088 出炉保温门
  addTopHatches(root, mats, top); // T-023 顶部检修口
  addNameplate(root, mats); // T-023 去品牌化铭牌
  addGlow(root);
  // S3 建模真实性:操作侧附件(真实钢化炉 100% 配备,缺了像"设备自己在跑没人管")
  // 落位炉体西侧(x=-2.8 地面层实测空置;配电层动力柜在东侧 x=2,分列两侧语义不冲突)
  if (FURNACE.operator && FURNACE.operator.enabled !== false) {
    const oc = FURNACE.operator;
    const console1 = createOperatorConsole({ label: '钢化炉', ...oc });
    console1.position.set(oc.x, 0, oc.z);
    if (oc.ry) console1.rotation.y = oc.ry;
    root.add(console1);
    const station = createPushButtonStation({ label: '钢化炉', ...oc });
    station.position.set(oc.stationX, 0, oc.stationZ);
    if (oc.ry) station.rotation.y = oc.ry;
    root.add(station);
  }

  root.position.set(f.pos.x, 0, f.pos.z);
  if (f.pos.ry) root.rotation.y = f.pos.ry;

  scene.add(root);
  // T-048 joints.displays[4]:热电偶数显屏 {cv, tex}(主循环重绘实时温度,读数与曲线同源)
  const joints = { rollers, glass, wireZones, leds, displays: topUnits.displays }; // 辊滚动/玻璃送进/分区发热丝脉动/状态灯呼吸/数显屏联动
  // T-083 joints.topLift:上炉体升降关节 { rig 组, liftH 升起量 }(主循环按 K 键驱动)
  if (top) joints.topLift = { rig: upperRig, liftH: f.lift.liftH, speed: f.lift.speed };
  // T-088 joints.rearDoor:出炉保温门关节 { panel 门板, openH 升起量, speed 逼近速率,
  // closedY 关闭位门板 y }(主循环按触发带玻璃数自动驱动)
  if (rearDoor) joints.rearDoor = rearDoor;
  // T-143 joints.wirePulse:发热丝分区脉动状态机占位(主循环 setIdle 内
  // wirePulseCycle(t, cfg, temps) 写入,共 4 区,每区 {duty, on, level, zoneI})
  joints.wirePulse = new Array(FURNACE.body.zones).fill(null).map(() => ({ duty: 0, on: true, level: 1.0, zoneI: 1.0 }));
  return { root, joints };
}
