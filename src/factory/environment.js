// 环境模块:环氧地坪 + 网格辅助线 + 厂区边界标记
// T-030 升级:环氧地坪改为"分块浇筑涂装纹理"(CanvasTexture:浇筑块色差/斑驳/划痕/接缝),
//   + bumpMap 接缝微凸起 + envMapIntensity 增强 IBL 反射,呈现真实环氧涂层的镜面光泽。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
// 本轮仅补溯源注释,不改几何。官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置(相邻
//   2 个安全出口最近边缘水平距离≥5m);3.7.2 每个防火分区安全出口不应少于 2 个(强制性
//   条文);3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散门最小净宽≥0.90m、
//   疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 本模块定位:**厂区环境层**(地面/绿化/道路/围界等宏观环境),依据 reality-plan §1.2 真实
//   厂区布局规律与 §2 环境细节批次;道路与通道标识色按 GB 2894-2025。

import * as THREE from 'three';
import { SITE, FLOOR } from '../config/factory-layout.js';

// ---------- 环氧地坪涂装纹理(程序化 CanvasTexture,分块浇筑) ----------
// 模拟真实环氧地坪:按"浇筑块"分块施工,块间有深色接缝、块内轻微色差与斑驳磨损。
// 纹理重复次数 = 浇筑块数(blocksX × blocksZ),每块世界尺寸 ≈ (宽/blocksX)×(深/blocksZ)。
function makeEpoxyTexture() {
  const ep = FLOOR.epoxy;
  const size = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');

  // 基准色(环氧灰蓝)→ HSL,每块微差
  const base = new THREE.Color(FLOOR.color);
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  const bx = ep.blocksX;
  const bz = ep.blocksZ;
  const cell = size / Math.max(bx, bz); // 每浇筑块边长(px)
  // 确定性伪随机(块序哈希):同块多参数取值稳定,不闪烁
  const rnd = (seed, n) => {
    const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };

  for (let bj = 0; bj < bz; bj++) {
    for (let bi = 0; bi < bx; bi++) {
      const seed = bi * 7.31 + bj * 13.17 + 1.7;
      const cx = bi * cell;
      const cy = bj * cell;
      // 浇筑块基色:亮度 ±lumJitter/2、饱和度按 satScale 微调
      const l = Math.min(0.85, Math.max(0.12, hsl.l * (1 + (rnd(seed, 1) - 0.5) * ep.lumJitter)));
      const s = Math.min(0.2, hsl.s * (1 + (rnd(seed, 2) - 0.5) * ep.satScale));
      const c = new THREE.Color().setHSL(hsl.h, s, l);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(cx, cy, cell, cell);

      // 块内斑驳噪点(磨损/补涂痕迹,明暗随机)
      for (let i = 0; i < ep.speckle; i++) {
        const px = cx + rnd(seed, i + 3) * cell;
        const py = cy + rnd(seed, i + 40) * cell;
        const rr = 3 + rnd(seed, i + 7) * cell * 0.14;
        ctx.fillStyle =
          rnd(seed, i + 9) > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 块内划痕(叉车/托盘拖痕,短细亮线)
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < ep.scratch; i++) {
        const sx = cx + rnd(seed, i + 50) * cell;
        const sy = cy + rnd(seed, i + 60) * cell;
        const ang = rnd(seed, i + 70) * Math.PI;
        const L = cell * (0.08 + rnd(seed, i + 80) * 0.22);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * L, sy + Math.sin(ang) * L);
        ctx.stroke();
      }
    }
  }

  // 浇筑块接缝:深色细线(横竖贯通),模拟分块施工缝
  ctx.fillStyle = `rgba(12,16,22,${ep.seamOpacity})`;
  for (let i = 1; i < bx; i++) ctx.fillRect(i * cell - 1, 0, 2, size); // 竖缝
  for (let j = 1; j < bz; j++) ctx.fillRect(0, j * cell - 1, size, 2); // 横缝

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createEnvironment(scene) {
  // 环氧地坪(T-030:分块浇筑涂装纹理 + 接缝 bump + IBL 反射增强)
  const epoxyTex = makeEpoxyTexture();
  epoxyTex.repeat.set(FLOOR.epoxy.blocksX, FLOOR.epoxy.blocksZ);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(SITE.floorWidth, SITE.floorDepth),
    new THREE.MeshStandardMaterial({
      map: epoxyTex,
      color: 0xffffff, // 全彩纹理,避免与基调色双乘变暗
      roughness: FLOOR.roughness,
      metalness: FLOOR.metalness,
      bumpMap: epoxyTex,
      bumpScale: FLOOR.epoxy.bumpScale, // 接缝/斑驳微凸起,丰富表面细节
      envMapIntensity: FLOOR.envMapIntensity, // 环氧涂层镜面反射
    })
  );
  floor.name = '环氧地坪';
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 网格辅助线(5m 一格):辅助理解厂区尺度,后续可关闭
  const grid = new THREE.GridHelper(
    SITE.floorWidth,
    FLOOR.gridDivisions,
    FLOOR.gridCenterColor,
    FLOOR.gridColor
  );
  grid.position.y = 0.02; // 微抬,避免与地坪 z-fighting
  scene.add(grid);

  // 厂区边界标记:厂区外沿一圈细线,明确"厂区范围"
  const boundary = new THREE.LineSegments(
    new THREE.EdgesGeometry(
      new THREE.PlaneGeometry(SITE.floorWidth, SITE.floorDepth)
    ),
    new THREE.LineBasicMaterial({ color: 0x5a6b80, transparent: true, opacity: 0.5 })
  );
  boundary.rotation.x = -Math.PI / 2;
  boundary.position.y = 0.03;
  scene.add(boundary);

  return { floor, grid, boundary };
}
