// 热辐射效果(T-060):钢化炉口红色热浪 —— 半透明发光材质(炉口红热脉动)+ 粒子(热浪升腾)。
// 架构:src/fx/ 效果层第三模块,与 particles.js/postfx.js 同构 —— 纯函数可测 + 工厂 + 参数集中:
//   ① furnaceMouths(cfg):炉口几何推导(从 FURNACE 配置派生南北进出料口位置/尺寸 —— 单一数据源:
//      炉体改尺寸/落位,热浪自动跟随,与 T-057 灯位抽稀/T-059 吸口派生同模式);
//   ② createFurnaceHeatHaze(scene, cfg, settings):每个炉口 = 半透明发光面(Additive 红热,两层
//      "外截面 + 内芯"由内向外层次)+ 热浪粒子组(口面外侧上方红色热气流:上升 + 沿炉口朝向向外
//      飘 + 横向布朗摇曳,寿命尽重生 → 连续升腾);
//   ③ update(delta, t):粒子步进随有效仿真时间(δ=0 暂停冻结,与全厂时钟同步);发光面 opacity
//      随真实时间呼吸(氛围光,与 T-057 灯芯脉动同语义 —— 暂停定格时炉口红热仍在"涌动");
//   ④ snapshot():快照钩子(炉口几何/发光面/粒子组/首粒子位置采样,供自动化差分/冻结断言)。
// 粒子贴图复用 particles.js makeParticleTexture(DOM 守卫:node 冒烟返回 null,PointsMaterial
// map=null 安全 —— T-056 同款坑防复发);参数集中 config/factory-layout.js HEATHAZE 段。
import * as THREE from 'three';
import { HEATHAZE } from '../config/factory-layout.js';
import { makeParticleTexture } from './particles.js';

// ---------- ① 炉口几何推导(纯函数,node 可测) ----------
// 从 FURNACE 配置派生南北两个进出料炉口的中心位置与口面尺寸:
//   南口(side -1,进料)z = pos.z - (len/2 + hood.depth/2);北口(side +1,出料)对称。
//   口中心高 y = hood.yBot + hood.h/2(玻璃通道面 0.92 居中)。
export function furnaceMouths(cfg) {
  const b = cfg.body;
  const h = cfg.hood;
  const p = cfg.pos || { x: 0, z: 0 };
  const zHalf = b.len / 2;
  return [-1, 1].map((s) => ({
    side: s, // -1 南(进料) / +1 北(出料)
    x: p.x,
    z: p.z + s * (zHalf + h.depth / 2), // 炉口中心(隧道外端)
    y: h.yBot + h.h / 2, // 口中心高
    wid: h.wid,
    h: h.h,
  }));
}

// ---------- ② 设置归一化(与 HEATHAZE 默认值合并,接受部分覆盖;node 冒烟/探针直接测纯函数) ----------
export function normalizeHeatHazeSettings(settings = HEATHAZE) {
  const s = settings || {};
  const g = s.glow || {};
  const gi = g.inner || {};
  const pt = s.particles || {};
  return {
    enabled: s.enabled !== false,
    glow: {
      enabled: g.enabled !== false,
      color: g.color ?? 0xff5a26,
      opacity: g.opacity ?? 0.5,
      pulseAmp: g.pulseAmp ?? 0.12,
      pulseSpeed: g.pulseSpeed ?? 2.2,
      innerColor: gi.color ?? 0xff8a3a,
      innerOpacity: gi.opacity ?? 0.72,
      innerScale: gi.scale ?? 0.62,
    },
    particles: {
      enabled: pt.enabled !== false,
      count: pt.count ?? 60,
      size: pt.size ?? 0.12,
      color: pt.color ?? 0xff4a1a,
      opacity: pt.opacity ?? 0.45,
      up: pt.up ?? [0.35, 0.7],
      sway: pt.sway ?? 0.25,
      out: pt.out ?? [0.12, 0.3],
      spreadX: pt.spreadX ?? 1.2,
      yMin: pt.yMin ?? -0.15,
      yMax: pt.yMax ?? 0.9,
      zOut: pt.zOut ?? 0.15,
      life: pt.life ?? [0.8, 1.6],
    },
  };
}

// ---------- ③ 工厂:每炉口 = 半透明发光面 + 热浪粒子组 ----------
export function createFurnaceHeatHaze(scene, cfg, settings) {
  const norm = normalizeHeatHazeSettings(settings);
  const mouths = furnaceMouths(cfg);
  const group = new THREE.Group();
  group.name = '钢化炉口热浪';

  // 发光面材质(AdditiveBlending 红热叠加,depthWrite:false 柔和不写深度)
  const glowMat = new THREE.MeshBasicMaterial({
    color: norm.glow.color,
    transparent: true,
    opacity: norm.glow.opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: norm.glow.innerColor,
    transparent: true,
    opacity: norm.glow.innerOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // 热浪粒子材质(软粒子贴图 + Additive:热气流"半透明发光";node 环境 map=null 退方点安全)
  const tex = norm.particles.enabled ? makeParticleTexture() : null;
  const ptMat = new THREE.PointsMaterial({
    color: norm.particles.color,
    size: norm.particles.size,
    transparent: true,
    opacity: norm.particles.opacity,
    depthWrite: false,
    sizeAttenuation: true,
    map: tex || null,
    blending: THREE.AdditiveBlending,
  });

  const faces = []; // {face, inner, phase} 发光面(脉动用)
  const parts = []; // 粒子组 {pts, count, positions, vel, life, lifeMax, side}

  // 粒子 i 重生:口面外侧(向外偏 zOut)+ 口宽内 x 散布 + 口面上下 y 散布;
  // 速度 = 上升 + 沿炉口朝向向外(side -1 → -Z,side +1 → +Z);x 由布朗摇曳驱动。
  function spawn(g, i) {
    const o = norm.particles;
    g.positions[i * 3] = (Math.random() * 2 - 1) * o.spreadX;
    g.positions[i * 3 + 1] = o.yMin + Math.random() * (o.yMax - o.yMin);
    g.positions[i * 3 + 2] = o.zOut;
    g.vel[i * 3] = 0;
    g.vel[i * 3 + 1] = o.up[0] + Math.random() * (o.up[1] - o.up[0]);
    g.vel[i * 3 + 2] = -g.side * (o.out[0] + Math.random() * (o.out[1] - o.out[0]));
    g.lifeMax[i] = o.life[0] + Math.random() * (o.life[1] - o.life[0]);
    g.life[i] = g.lifeMax[i];
  }

  // 单组步进:寿命倒计时 → 归零重生;速度积分 + x 布朗摇曳(δ=0 冻结,与全厂时钟同步)
  function step(g, delta) {
    const sway = norm.particles.sway;
    for (let i = 0; i < g.count; i++) {
      g.life[i] -= delta;
      if (g.life[i] <= 0) spawn(g, i);
      g.positions[i * 3] += (Math.random() - 0.5) * sway * delta; // 热浪横向摇曳
      g.positions[i * 3 + 1] += g.vel[i * 3 + 1] * delta;
      g.positions[i * 3 + 2] += g.vel[i * 3 + 2] * delta;
    }
    g.pts.geometry.attributes.position.needsUpdate = true;
  }

  mouths.forEach((m, mi) => {
    const sub = new THREE.Group();
    sub.name = m.side < 0 ? '南炉口(进料)热浪' : '北炉口(出料)热浪';
    sub.position.set(m.x, m.y, m.z);

    if (norm.glow.enabled) {
      // 外层发光面:炉口截面,略入隧道(朝炉外;南口法线 -Z / 北口法线 +Z)
      const face = new THREE.Mesh(new THREE.PlaneGeometry(m.wid, m.h), glowMat);
      face.position.z = -0.05;
      face.rotation.y = m.side < 0 ? Math.PI : 0;
      sub.add(face);
      // 内芯更亮:由内向外层次(小截面 + 更高透明度,仿"炉内深处更炽热")
      const inner = new THREE.Mesh(
        new THREE.PlaneGeometry(m.wid * norm.glow.innerScale, m.h * norm.glow.innerScale),
        innerMat,
      );
      inner.position.z = -0.1;
      inner.rotation.y = face.rotation.y;
      sub.add(inner);
      faces.push({ face, inner, phase: mi * 1.7 }); // 南北错相位脉动
    }

    if (norm.particles.enabled) {
      const count = norm.particles.count;
      const positions = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);
      const life = new Float32Array(count);
      const lifeMax = new Float32Array(count);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
      const pts = new THREE.Points(geo, ptMat);
      sub.add(pts);
      const g = { pts, count, positions, vel, life, lifeMax, side: m.side };
      for (let i = 0; i < count; i++) spawn(g, i); // 立即重生 → 开场即见热浪
      parts.push(g);
    }

    group.add(sub);
  });

  const fx = {
    enabled: norm.enabled,
    norm,
    mouths,
    group,
    faces,
    parts,
    // 每帧驱动:粒子随有效仿真时间(暂停冻结);发光面 opacity 随真实时间脉动(氛围光呼吸)
    update(delta, t) {
      if (!norm.enabled) return;
      if (delta && delta > 0) {
        for (const g of parts) step(g, delta);
      }
      if (norm.glow.enabled && faces.length) {
        for (const f of faces) {
          const ph = (t || 0) * norm.glow.pulseSpeed + f.phase;
          glowMat.opacity = norm.glow.opacity + norm.glow.pulseAmp * Math.sin(ph);
          innerMat.opacity = norm.glow.innerOpacity + norm.glow.pulseAmp * Math.sin(ph + 0.9);
        }
      }
    },
    snapshot() {
      return {
        enabled: norm.enabled,
        glowFaces: faces.length,
        glowOpacity: +glowMat.opacity.toFixed(3),
        innerOpacity: +innerMat.opacity.toFixed(3),
        particleGroups: parts.length,
        perGroup: norm.particles.count,
        total: parts.length * norm.particles.count,
        mouths: mouths.map((m) => ({ side: m.side, x: +m.x.toFixed(2), y: +m.y.toFixed(3), z: +m.z.toFixed(2) })),
        // 首组首粒子位置采样(冻结/推进差分断言用)
        sample: parts.length ? Array.from(parts[0].positions.slice(0, 3)).map((v) => +v.toFixed(4)) : [],
      };
    },
  };
  if (norm.enabled) scene.add(group);
  return fx;
}
