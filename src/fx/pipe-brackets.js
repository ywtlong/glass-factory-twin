// 管网吊架/支墩落地支撑层(P1-2 · docs/ui-physics-improvement-plan-2026-08-30.md)
// ----------------------------------------------------------------------------
// 背景:08-30 物理审计确认"悬浮组 0 命中"(无真违规),但压缩空气/给排水/真空/天然气
//   四套架空环形管网(y≈2.0~3.4)仅挂"顶板夹+抱箍"式浮空吊架(暗示挂在屋架,但环网
//   距墙 5m、屋架下弦不可见),近景看"管道凭空漂浮无支撑";动力母线槽(y=5.0)/应急
//   母线(y=4.0)同为高空敷设。用户感知源自"缺视觉锚点"而非物理错误。
// 方案(低成本 · 计划验收:IM 增量 ≤6 / 吊架 y=0 锚地 / 纯几何零 UI 改动):
//  ① 四管网落地支架(门形/tripod 简化):每条环网边每 hangerEvery 米一组
//     "落地立柱 + 斜撑 + 抱箍环"三件套,立柱自地面 y=0 到管底,真正锚地;
//  ② 母线槽/应急母线门形支架:门形架(两立柱 + 顶横梁)骑跨在母线槽下方,
//     立柱落地 y=0,横梁托住母线槽底部 —— 与真实"母线槽门形支架/T 型支架"一致;
//  ③ 性能:每介质全部支架合并为 1 个 InstancedMesh(立柱单元 = 立柱+斜撑+抱箍
//     预合并进单一几何,mergeGeometries),4 介质 = 4 IM + 母线 2 IM = 6 IM,
//     符合计划"IM 增量 ≤6"预算;材质全部共享 2 个(钢架灰/母线深灰);
//  ④ 位置防撞:支墩落点沿环网边取 hangerEvery 网格,避开既有浮空吊架正下方
//     (浮空吊架在 i/n 分位,支墩取相邻半格错开),避开产线/AGV 通道 —— 环网
//     本身沿厂房四周净空(x=±55/z=±18..30)敷设,支墩贴环网线,零新增路由;
//  ⑤ 所有构件 userData.diagram 标记 → pick-identify 识别为所属介质层而非漂浮;
//  ⑥ enabled 开关跟随各介质层 setEnabled 联动(main.js 接线),node 无 THREE 兜底。
// 真实依据:压缩空气管道安装规范(管道应沿柱/墙设支架,支架间距按管径 4~12m)/
//   02S402《室内管道支架及吊架》图集(门形支架/立管支墩)/ 电力工程母线槽门形支架。
// ----------------------------------------------------------------------------
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizePipeBrackets(cfg) {
  const o = cfg && typeof cfg === 'object' ? cfg : {};
  const pos = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  const ring = (r, d) => (r && typeof r === 'object' && Number.isFinite(r.xMin) && Number.isFinite(r.xMax) && Number.isFinite(r.zMin) && Number.isFinite(r.zMax)
    ? { xMin: r.xMin, xMax: r.xMax, zMin: r.zMin, zMax: r.zMax } : d);
  const defs = [
    { key: 'air', y: 3.4, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'water', y: 3.2, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'gas', y: 2.2, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
    { key: 'vacuum', y: 2.0, every: 14, radius: 0.06, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
  ];
  const arr = Array.isArray(o.pipes) ? o.pipes : defs;
  // 母线门形支架环(动力/应急两层):归一化保留,供 createPipeBrackets 消费
  const busDefs = [
    { y: 5.0, every: 14, ring: { xMin: -56, xMax: 56, zMin: -19, zMax: 31 } },
    { y: 4.0, every: 14, ring: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 } },
  ];
  const busArr = Array.isArray(o.busRings) ? o.busRings : busDefs;
  return {
    enabled: o.enabled !== false,
    postColor: Number.isInteger(o.postColor) ? o.postColor : 0x4a5460,   // 钢架灰
    busColor: Number.isInteger(o.busColor) ? o.busColor : 0x39424b,      // 母线支架深灰
    busWidth: pos(o.busWidth, 0.5),                                       // 母线槽宽(门形开口)
    portalHeightPad: pos(o.portalHeightPad, 0.12),                        // 横梁与母线底间隙
    postSection: pos(o.postSection, 0.09),                                // 立柱截面半宽
    pipes: arr.map((p) => ({
      key: String(p && p.key || 'pipe'),
      y: pos(p && p.y, 3.0),
      every: pos(p && p.every, 14),
      radius: pos(p && p.radius, 0.06),
      ring: ring(p && p.ring, { xMin: -55, xMax: 55, zMin: -18, zMax: 30 }),
    })),
    busRings: busArr.map((b) => ({
      y: pos(b && b.y, 4.0),
      every: pos(b && b.every, 14),
      ring: ring(b && b.ring, { xMin: -55, xMax: 55, zMin: -18, zMax: 30 }),
    })),
  };
}

const TITLE = '管网支墩支架(示意)';
const SUB = '架空管网落地支撑 · 每 14m 一处(门形/立柱+斜撑+抱箍)';

// 通用构件标记(拾取辨识归属介质层)
function mark(obj, title, sub) {
  obj.userData.diagram = true;
  obj.userData.diagramTitle = title || TITLE;
  obj.userData.diagramSub = sub || SUB;
  return obj;
}

// 单边支墩点位(与各介质 fx 内浮空吊架 i/n 分位错开半格,避免同轴重叠)
export function bracketPointsOnEdge(a, b, every) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.floor(len / every));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; // 半格错开:浮空吊架取 i/n(i≥1),支墩取 (i+0.5)/n
    pts.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return pts;
}

// 单个"立柱+斜撑+抱箍"预合并几何(局部原点=立柱落地点,便于统一实例矩阵)
function buildPostGeometry(pipeY, radius, section) {
  const parts = [];
  // ① 落地立柱(地面 y=0 → 管侧 y=pipeY-0.1)
  const postH = Math.max(0.5, pipeY - 0.1);
  const post = new THREE.BoxGeometry(section * 2, postH, section * 2);
  post.translate(0, postH / 2, 0);
  parts.push(post);
  // ② 底座垫板(地面,防"插进地里"感)
  const pad = new THREE.BoxGeometry(section * 4, 0.04, section * 4);
  pad.translate(0, 0.02, 0);
  parts.push(pad);
  // ③ 斜撑(自柱身 60% 高处斜向管底,三角稳定性)
  const braceLen = Math.hypot(postH * 0.4, 0.5);
  const brace = new THREE.BoxGeometry(section, braceLen, section);
  brace.translate(0, braceLen / 2, 0);
  brace.rotateX(Math.atan2(0.5, postH * 0.4));
  brace.translate(0, postH * 0.6, radius + 0.12);
  parts.push(brace);
  // ④ 抱箍半环(管侧托举,C 形开口朝上,Torus 半圈)
  const hoop = new THREE.TorusGeometry(radius + 0.04, 0.025, 6, 12, Math.PI);
  hoop.rotateY(Math.PI / 2);
  hoop.rotateZ(Math.PI / 2);
  hoop.translate(0, pipeY, 0);
  parts.push(hoop);
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

// 单个"门形支架"预合并几何(母线槽用:两立柱+顶横梁+双底座,局部原点=地面中心)
function buildPortalGeometry(busY, busW, section) {
  const parts = [];
  const legH = Math.max(0.5, busY - 0.12);
  const half = busW / 2 + section + 0.08; // 立柱中心距(骑跨母线槽)
  // ① 两落地立柱
  for (const sx of [-1, 1]) {
    const leg = new THREE.BoxGeometry(section * 2, legH, section * 2);
    leg.translate(sx * half, legH / 2, 0);
    parts.push(leg);
    // 底座垫板
    const pad = new THREE.BoxGeometry(section * 4, 0.04, section * 4);
    pad.translate(sx * half, 0.02, 0);
    parts.push(pad);
  }
  // ② 顶横梁(托住母线槽底部)
  const beamLen = half * 2 + section * 2;
  const beam = new THREE.BoxGeometry(beamLen, section * 1.6, section * 2.4);
  beam.translate(0, legH + section * 0.8, 0);
  parts.push(beam);
  // ③ 顶部斜撑×2(门形稳定性)
  for (const sx of [-1, 1]) {
    const diag = new THREE.BoxGeometry(section * 0.8, 0.7, section * 0.8);
    diag.translate(sx * (half - 0.35), legH - 0.35, 0);
    diag.rotateZ(sx * 0.5);
    parts.push(diag);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

// 收集矩形环网四边支墩点位
function ringPoints(ring, every) {
  const c = [
    { x: ring.xMin, z: ring.zMin }, { x: ring.xMax, z: ring.zMin },
    { x: ring.xMax, z: ring.zMax }, { x: ring.xMin, z: ring.zMax },
  ];
  const pts = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    for (const p of bracketPointsOnEdge(a, b, every)) pts.push(p);
  }
  return pts;
}

// 创建管网支墩层(返回 { root, enabled, setEnabled, stats })
// pipes = [{ key, y, every, radius, ring }] 四介质落地支墩;busRings = 母线门形支架环(两层)
export function createPipeBrackets(scene, rawCfg) {
  const cfg = normalizePipeBrackets(rawCfg);
  const group = new THREE.Group();
  group.name = '管网支墩支架层';
  const hasTHREE = typeof THREE !== 'undefined' && !!THREE.InstancedMesh;
  if (!hasTHREE) {
    return { root: group, enabled: cfg.enabled, setEnabled() {}, stats: { enabled: cfg.enabled, posts: 0, portals: 0, instanced: 0, pipes: [] } };
  }

  const steelMat = new THREE.MeshStandardMaterial({ color: cfg.postColor, metalness: 0.55, roughness: 0.5 });
  const busMat = new THREE.MeshStandardMaterial({ color: cfg.busColor, metalness: 0.5, roughness: 0.55 });
  const dummy = new THREE.Object3D();
  let posts = 0;
  let portals = 0;
  let instanced = 0;
  const pipeStats = [];

  // —— ① 四介质落地支墩(每介质 1 个 InstancedMesh)——
  for (const p of cfg.pipes) {
    const pts = ringPoints(p.ring, p.every);
    if (!pts.length) { pipeStats.push({ key: p.key, posts: 0, instanced: 0 }); continue; }
    const geo = buildPostGeometry(p.y, p.radius, cfg.postSection);
    const im = new THREE.InstancedMesh(geo, steelMat, pts.length);
    im.name = `管网支墩·${p.key}(InstancedMesh)`;
    pts.forEach((pt, i) => {
      dummy.position.set(pt.x, 0, pt.z); // y=0 落地锚定
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    mark(im);
    group.add(im);
    posts += pts.length;
    instanced++;
    pipeStats.push({ key: p.key, posts: pts.length, instanced: 1 });
  }

  // —— ② 母线槽/应急母线门形支架(1 个 InstancedMesh 承载两层母线全部点位)——
  // 两层母线 y 差 1m:横梁按较低层(应急 4.0)托举,较高层(动力 5.0)从门形内穿越,
  // 横梁兼作层间横担 —— 与真实"多层母线共用门形支架"一致。
  const busEntries = Array.isArray(cfg.busRings) ? cfg.busRings.filter((b) => b && b.ring && Number.isFinite(b.y)) : [];
  if (busEntries.length) {
    const allPts = [];
    for (const b of busEntries) {
      for (const pt of ringPoints(b.ring, b.every || 14)) allPts.push(pt);
    }
    if (allPts.length) {
      const minY = Math.min(...busEntries.map((b) => b.y));
      const geo = buildPortalGeometry(minY, cfg.busWidth, cfg.postSection);
      const im = new THREE.InstancedMesh(geo, busMat, allPts.length);
      im.name = '母线槽门形支架(InstancedMesh)';
      allPts.forEach((pt, i) => {
        dummy.position.set(pt.x, 0, pt.z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      mark(im);
      group.add(im);
      portals += allPts.length;
      instanced++;
    }
  }

  group.userData.diagram = true;
  group.userData.diagramTitle = TITLE;
  group.userData.diagramSub = SUB;
  group.visible = cfg.enabled;
  if (scene && typeof scene.add === 'function') scene.add(group);

  let enabled = cfg.enabled;
  return {
    root: group,
    get enabled() { return enabled; },
    setEnabled(t) { enabled = !!t; group.visible = enabled; },
    stats: {
      enabled, posts, portals, instanced, pipes: pipeStats,
    },
  };
}
