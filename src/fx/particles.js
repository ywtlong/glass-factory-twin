// 粒子特效统一层(T-059):软粒子贴图 + 除尘气流粒子系统。
// 架构:src/fx/ 为效果层(PLAN 约定),本模块与 postfx.js 同构 —— 纯函数可测 + 工厂 + 参数集中:
//   ① makeParticleTexture():程序化径向渐变圆形软点贴图(Canvas 2D 64px,中心白 → 边缘透明)。
//      切割火花(AdditiveBlending 加色)与磨边水雾(NormalBlending)共享同一单例 ——
//      方点 → 柔点,火花成"光粒"、水雾成"雾珠",视觉真实感显著提升;
//      DOM 守卫:node 冒烟环境(无 document)返回 null(T-056 makeGlassNormalTexture 同款坑);
//   ② createDustFlow(scene, duct, cfg):除尘气流 —— 支管吸口(磨边机顶/切割机顶)尘埃
//      "收缩旋入"的旋流粒子 + 除尘器顶部排风管净气微尘;吸口位置从 ENVDETAILS.duct.branches
//      派生、排风口从 duct.collector 派生(单一数据源:管道几何改,粒子自动跟随);
//   ③ update(delta):由 main.js 主循环调用,δ=0(暂停)自然冻结 —— 与全厂仿真时钟同步。
// 参数集中 config/factory-layout.js PARTICLES 段;__PARTICLES__ 钩子由 main.js 挂载。
import * as THREE from 'three';
import { PARTICLES } from '../config/factory-layout.js';

// ---------- ① 软粒子贴图(径向渐变圆点,单例缓存全厂共享) ----------
let _softTex = null;
export function makeParticleTexture() {
  if (typeof document === 'undefined') return null; // node 冒烟守卫(T-056 同款:纹理工厂依赖 canvas)
  if (_softTex) return _softTex;
  const size = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  // 径向渐变:中心白不透明 → 0.35 处 0.8 → 边缘完全透明(软边,粒子不再呈方块)
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _softTex = new THREE.CanvasTexture(cv);
  _softTex.name = '软粒子贴图';
  return _softTex;
}

// 归一化设置:与默认值合并(接受部分覆盖;node 冒烟/探针直接测纯函数)
export function normalizeParticleSettings(settings = PARTICLES) {
  const s = settings || {};
  const d = s.dustflow || {};
  const sk = d.sucker || {};
  const st = d.stack || {};
  return {
    soft: s.soft !== false,
    sparkSizeScale: s.sparkSizeScale ?? 1.7,
    mistSizeScale: s.mistSizeScale ?? 1.7,
    dustflow: {
      enabled: d.enabled !== false,
      size: d.size ?? 0.05,
      color: d.color ?? 0xcdd6e0,
      opacity: d.opacity ?? 0.55,
      sucker: {
        count: sk.count ?? 45,
        speed: sk.speed ?? 0.55,
        swirl: sk.swirl ?? 0.9,
        radius: sk.radius ?? 1.0,
        life: sk.life ?? [1.2, 2.2],
      },
      stack: {
        count: st.count ?? 12,
        up: st.up ?? 0.8,
        spread: st.spread ?? 0.45,
        life: st.life ?? [1.0, 1.8],
      },
    },
  };
}

// ---------- ② 除尘气流(吸口旋流 + 排风微尘) ----------
// 粒子模型:
//   吸口粒子 —— 重生在吸口周围球壳(radius 内随机),速度 = 指向吸口的收缩分量(吸入感)
//     × speed + 绕吸口切向漩涡分量 × swirl + 随机漂移;寿命尽 → 重生,持续"粉尘被吸走";
//   排风粒子 —— 重生在除尘器排风管口中心(+ 小半径随机),向上飘 + 横向扩散(净气微尘);
// 全部沿世界坐标(管道段为静态无关节),Points + BufferGeometry(DynamicDrawUsage)零实例化开销。
export function createDustFlow(scene, duct, settings) {
  const cfg = normalizeParticleSettings({ dustflow: settings });
  const d = cfg.dustflow;
  const group = new THREE.Group();
  group.name = '除尘气流粒子';
  const tex = d.enabled ? makeParticleTexture() : null; // 软点(浏览器)/方点(node 冒烟)
  const mat = new THREE.PointsMaterial({
    color: d.color,
    size: d.size,
    transparent: true,
    opacity: d.opacity,
    depthWrite: false, // 尘埃不写深度,柔和叠加
    sizeAttenuation: true,
    map: tex || null,
  });

  // 吸口位置:每个支管水平段起点 = 设备顶(从 ENVDETAILS.duct.branches 派生);
  // 支管带 y0(吸口高,如中空除膜机集尘管 1.45)时粒子在真实吸口高度旋入
  const branches = (duct && duct.branches) || [];
  const branchY = (duct && duct.branchY) || 3.0;

  // 通用:初始化一组粒子(全部立即重生 → 开场即呈现气流,无需预热)
  function makeGroup(center, opts) {
    const count = opts.count;
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const life = new Float32Array(count);
    const lifeMax = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(geo, mat);
    group.add(pts);
    const g = { pts, count, positions, vel, life, lifeMax, center, opts };
    for (let i = 0; i < count; i++) spawn(g, i);
    return g;
  }

  // 粒子 i 重生:按组类型初始化位置/速度/寿命
  function spawn(g, i) {
    const o = g.opts;
    const cx = g.center[0], cy = g.center[1], cz = g.center[2];
    if (o.kind === 'stack') {
      // 排风:管口中心 + 小半径随机,向上初速 + 横向扩散
      g.positions[i * 3] = cx + (Math.random() - 0.5) * 0.3;
      g.positions[i * 3 + 1] = cy;
      g.positions[i * 3 + 2] = cz + (Math.random() - 0.5) * 0.3;
      g.vel[i * 3] = (Math.random() - 0.5) * o.spread;
      g.vel[i * 3 + 1] = o.up * (0.6 + Math.random() * 0.8);
      g.vel[i * 3 + 2] = (Math.random() - 0.5) * o.spread;
    } else {
      // 吸口:周围球壳随机,速度 = 收缩分量(指向吸口)+ 切向漩涡 + 随机漂移
      const ang = Math.random() * Math.PI * 2; // 方位角
      const r = o.radius * (0.4 + Math.random() * 0.6); // 距吸口距离
      const x = cx + Math.cos(ang) * r;
      const y = cy + (Math.random() - 0.5) * o.radius * 0.8; // 高度散布
      const z = cz + Math.sin(ang) * r;
      g.positions[i * 3] = x;
      g.positions[i * 3 + 1] = y;
      g.positions[i * 3 + 2] = z;
      const dx = cx - x, dy = cy - y, dz = cz - z;
      const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const sp = o.speed * (0.6 + Math.random() * 0.8);
      g.vel[i * 3] = (dx / dl) * sp - Math.sin(ang) * o.swirl + (Math.random() - 0.5) * 0.25;
      g.vel[i * 3 + 1] = (dy / dl) * sp + (Math.random() - 0.5) * 0.25;
      g.vel[i * 3 + 2] = (dz / dl) * sp + Math.cos(ang) * o.swirl + (Math.random() - 0.5) * 0.25;
    }
    g.lifeMax[i] = o.life[0] + Math.random() * (o.life[1] - o.life[0]);
    g.life[i] = g.lifeMax[i];
  }

  // 吸口组:每支管一组(位置 = 支管起点 fromX 处,即设备顶部吸口;带 y0 的支管在真实吸口高)
  const suckers = branches.map((br) =>
    makeGroup([br.fromX, br.y0 ?? branchY, br.z], {
      kind: 'sucker',
      count: d.sucker.count,
      speed: d.sucker.speed,
      swirl: d.sucker.swirl,
      radius: d.sucker.radius,
      life: d.sucker.life,
    })
  );
  // 排风组:除尘器顶部排风管口(y = 支腿 + 灰斗 + 箱体高,即 stack 底部出风口)
  const col = (duct && duct.collector) || null;
  const stackY = col ? col.legH + col.hopperH + col.h : 6.0;
  const stack = makeGroup([col ? col.x : -50, stackY, col ? col.z : -47], {
    kind: 'stack',
    count: d.stack.count,
    up: d.stack.up,
    spread: d.stack.spread,
    life: d.stack.life,
  });

  // 单组步进:寿命倒计时 → 归零重生 → 速度积分(δ=0 自然冻结,与全厂时钟同步)
  function step(g, delta) {
    for (let i = 0; i < g.count; i++) {
      g.life[i] -= delta;
      if (g.life[i] <= 0) spawn(g, i);
      g.positions[i * 3] += g.vel[i * 3] * delta;
      g.positions[i * 3 + 1] += g.vel[i * 3 + 1] * delta;
      g.positions[i * 3 + 2] += g.vel[i * 3 + 2] * delta;
    }
    g.pts.geometry.attributes.position.needsUpdate = true;
  }

  const flow = {
    enabled: d.enabled,
    suckers,
    stack,
    group,
    // 每帧驱动(主循环调用;delta 为有效仿真时间)
    update(delta) {
      if (!d.enabled || !delta || delta <= 0) return;
      for (const g of suckers) step(g, delta);
      step(stack, delta);
    },
    snapshot() {
      return {
        enabled: d.enabled,
        suckers: suckers.map((g) => ({ count: g.count, visible: g.pts.visible })),
        stack: { count: stack.count, visible: stack.pts.visible },
        total: suckers.reduce((s, g) => s + g.count, 0) + stack.count,
      };
    },
  };
  if (d.enabled) scene.add(group);
  return flow;
}

// ---------- ③ 粒子层组合工厂(main.js 装配入口) ----------
// 职责:软粒子贴图单例 + 除尘气流 + 软贴图应用到既有设备粒子材质(火花/水雾)。
// applySoft 须在浏览器环境调用(材质 map 需要贴图);node 冒烟只测纯函数与 createDustFlow。
export function createParticleFx({ scene, duct, settings }) {
  const cfg = normalizeParticleSettings(settings);
  const soft = cfg.soft ? makeParticleTexture() : null;
  const dustFlow = createDustFlow(scene, duct, cfg.dustflow);
  return {
    cfg,
    soft,
    dustFlow,
    // 把软贴图应用到设备粒子材质(方点 → 柔点;size × scale 补偿软边视觉缩小)。
    // 幂等:map 已指向软贴图则直接返回 —— 防共享材质(磨边 4 磨头共用同一 ptMat,
    // 循环应用会逐次 ×scale 二次放大)与 HMR 整页重载重复执行。
    applySoft(mat, sizeScale) {
      if (!soft || !mat) return false;
      if (mat.map === soft) return true; // 已应用,跳过(幂等)
      mat.map = soft;
      mat.size = mat.size * sizeScale;
      mat.needsUpdate = true;
      return true;
    },
    update(delta) {
      dustFlow.update(delta);
    },
  };
}
