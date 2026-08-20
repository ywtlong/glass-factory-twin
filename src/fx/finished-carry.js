// 成品区 AGV 单玻璃绑定(T-152):消除"成品瞬移"
// 定位:世界模型核查(T-151)遗留的 medium 级物理违规 —— 一片完成 中空/夹胶 的玻璃
//   视觉上从线尾"瞬移"至成品区锚点。本模块让每片进入 FINISHED 的玻璃"绑定"到一台
//   AGV 承运小车,沿 world-model 的成品转运路径(finishedCarryPaths:线尾 → 南主干道
//   → 成品区,与 AGV-01 巡航道一致)连续承运至成品区入库,玻璃全程落在可见 AGV 车架
//   上(R3 承载 + R4 连续),与 T-151 转运辊道层同构(独立 fx 模块 + 世界模型纯函数路径)。
// 设计:
//   ① 每片进入 FINISHED 的玻璃 → 生成"AGV 承运小车 + 玻璃片"(池化复用)于线尾下料点;
//   ② 承运小车沿路径弧长匀速行进(速度 = AGV 巡航速 × 全局倍速),玻璃固定于车架,
//      朝向行驶方向(自然"推行"观感);
//   ③ 抵达成品区(park)后停留 parkDur 秒 → 回收(玻璃"入库",成品区静态成品货架已
//      表征存储,无需常驻每片追溯玻璃,避免长时演示无限堆积);
//   ④ 防御:scene/cfg 异常时静默降级(不影响主场景),重置清空全部承运。
//   纯几何 + THREE,无 DOM 依赖(浏览器运行;node 冒烟只测 world-model 纯函数)。
import * as THREE from 'three';
import { glassMaterial } from '../factory/materials.js';
import { finishedCarryPaths } from '../simulation/world-model.js';

// 承运小车工厂:返回 { group, setGlass(tint) }。玻璃水平置于车架 deck 上(世界 y≈0.92,
// 与线体玻璃/成品区锚一致),车体/车轮在玻璃下方(落地),玻璃长边沿车体 +X(行进方向)。
function buildCarrier(glassCfg) {
  const g = new THREE.Group();
  const len = (glassCfg && glassCfg.len) || 2.2;
  const t = (glassCfg && glassCfg.t) || 0.05;
  const wid = (glassCfg && glassCfg.wid) || 1.4;

  // 玻璃片(水平,中心 y=0;group.position.y 接管为 0.92)
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(len, t, wid),
    glassMaterial({ color: 0x9fd8cf, opacity: (glassCfg && glassCfg.opacity) || 0.55 })
  );
  glass.name = '承运玻璃';
  glass.castShadow = true;
  g.add(glass);

  // 车架 deck(玻璃正下方薄板)
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(len * 0.72 + 0.3, 0.06, wid * 0.82 + 0.2),
    new THREE.MeshStandardMaterial({ color: 0x3a4250, metalness: 0.6, roughness: 0.5 })
  );
  deck.position.y = -0.06;
  g.add(deck);

  // AGV 车体(玻璃后方 +X 侧,模拟"推行")
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.5, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xf2a33c, metalness: 0.3, roughness: 0.6 }) // 工业橙(与 AGV 一致)
  );
  body.position.set(0.55, -0.42, 0);
  g.add(body);

  // 激光雷达(车体顶,旋转点缀)
  const lidar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x222831, metalness: 0.7, roughness: 0.3 })
  );
  lidar.position.set(0.55, -0.12, 0);
  g.add(lidar);

  // 四轮(沿 X 轴,落地于 world y≈0.18)
  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14181f, metalness: 0.2, roughness: 0.8 });
  for (const wx of [-0.45, 0.45]) {
    for (const wz of [-wid * 0.42, wid * 0.42]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2; // 轮轴沿 X
      w.position.set(wx, -0.74, wz);
      g.add(w);
    }
  }

  return {
    group: g,
    setGlass(tint) {
      const c = Number.isInteger(tint) && tint >= 0 && tint <= 0xffffff ? tint : 0x9fd8cf;
      glass.material.color.setHex(c);
    },
  };
}

// 创建成品 AGV 承运层
//   scene: THREE.Scene(加入"成品AGV承运层"组)
//   cfg:   SIM 全配置(读 cfg.agv.speed / cfg.conveyor.speedMul / cfg.conveyor.glass /
//          cfg.lines.anchors / cfg.lines.poseRegions.FINISHED)
export function createFinishedCarry(scene, cfg) {
  const group = new THREE.Group();
  group.name = '成品AGV承运层';
  if (scene && typeof scene.add === 'function') scene.add(group);

  const carriers = new Map(); // id → { carry, dist, total, speed, done, parkT }
  const pool = []; // 回收的承运小车(隐藏,待复用)
  const glassCfg = (cfg && cfg.conveyor && cfg.conveyor.glass) || { len: 2.2, t: 0.05, wid: 1.4, opacity: 0.55 };
  const carryPaths = finishedCarryPaths(cfg);
  const parkDur = (cfg && cfg.agv && typeof cfg.agv.finishedParkDur === 'number') ? cfg.agv.finishedParkDur : 8; // 入库停留后回收(s)
  const maxActive = 64; // 软上限(防长时演示堆积)

  // 路径总长 + 终点(供回收判定)
  function pathLen(path) {
    let total = 0;
    for (let i = 0; i < path.length - 1; i++) total += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
    return total;
  }

  function acquire(tint) {
    let c = pool.pop();
    if (!c) c = buildCarrier(glassCfg);
    c.group.visible = true;
    c.setGlass(tint);
    group.add(c.group);
    return c;
  }
  function release(id) {
    const e = carriers.get(id);
    if (!e) return;
    group.remove(e.carry.group);
    e.carry.group.visible = false;
    pool.push(e.carry);
    carriers.delete(id);
  }

  // 主更新:dt 帧间隔(s),flow = GlassFlow 状态机实例
  function tick(dt, flow) {
    if (!flow || !carryPaths) return;
    const speedMul = (cfg && cfg.conveyor && typeof cfg.conveyor.speedMul === 'number') ? cfg.conveyor.speedMul : 1;
    // S-01 修复:成品承运路径与 AGV-02 北道一致,读 agv2.speed(1.9m/s) 而非 agv.speed(2.2m/s)
    const agvSpeed = (cfg && cfg.agv2 && typeof cfg.agv2.speed === 'number') ? cfg.agv2.speed
      : (cfg && cfg.agv && typeof cfg.agv.speed === 'number') ? cfg.agv.speed : 1.9;

    // ① 检测新进入 FINISHED 的玻璃 → 生成承运
    for (const id of flow.order) {
      const p = flow.getById(id);
      if (!p) continue;
      if (p.state !== 'FINISHED') {
        if (carriers.has(id)) release(id); // 不应发生(FINISHED 终态),防御
        continue;
      }
      if (carriers.has(id)) continue;
      const branch = p.orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
      const path = carryPaths[branch];
      if (!path || path.length < 2) continue;
      const c = acquire(p.type && p.type.tint);
      const e = { carry: c, dist: 0, total: pathLen(path), speed: agvSpeed, done: false, parkT: 0 };
      // 起点 = 线尾下料点(S-02 修复:玻璃中心 y = 货叉高位 0.85 + 玻璃半厚 0.01 ≈ 0.86)
      c.group.position.set(path[0].x, 0.86, path[0].z);
      carriers.set(id, e);
    }

    // ② 推进承运(沿路径弧长)
    if (carriers.size > maxActive) {
      // 软上限:优先回收已抵达成品区最久者(进度最大)
      let oldest = null, oldId = null;
      for (const [id, e] of carriers) {
        if (e.done && (!oldest || e.dist > oldest.dist)) { oldest = e; oldId = id; }
      }
      if (oldId) release(oldId);
    }
    for (const [id, e] of carriers) {
      const branch = (flow.getById(id) && flow.getById(id).orderType === '夹胶') ? 'LAMINATING' : 'INSULATING';
      const path = carryPaths[branch];
      if (!path) { release(id); continue; }
      if (!e.done) {
        e.dist += e.speed * dt * speedMul;
        if (e.dist >= e.total) { e.dist = e.total; e.done = true; }
        const k = e.total > 0 ? e.dist / e.total : 1;
        // 沿折线取点(复用 world-model.lerpAlong 思路,本地实现避免额外导入耦合)
        const pt = sampleAlong(path, k);
        e.carry.group.position.x = pt.x;
        e.carry.group.position.z = pt.z;
        e.carry.group.position.y = 0.86; // S-02:货叉高位 0.85 + 玻璃半厚 0.01
        // 朝向行驶方向(玻璃长边 +X 对齐速度)
        const ahead = sampleAlong(path, Math.min(1, k + 0.01));
        e.carry.group.rotation.y = Math.atan2(ahead.z - pt.z, ahead.x - pt.x);
      } else {
        e.parkT += dt * speedMul;
        if (e.parkT >= parkDur) release(id); // 入库回收
      }
    }
  }

  // 折线弧长比例 k∈[0,1] → 世界坐标(本地轻量实现)
  function sampleAlong(path, k) {
    k = Math.max(0, Math.min(1, k));
    let total = 0;
    const segs = [];
    for (let i = 0; i < path.length - 1; i++) {
      const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
      segs.push({ a: path[i], b: path[i + 1], len, start: total });
      total += len;
    }
    if (total === 0) return { x: path[0].x, z: path[0].z };
    const d = k * total;
    for (const s of segs) {
      if (d <= s.start + s.len || s === segs[segs.length - 1]) {
        const t = s.len > 0 ? (d - s.start) / s.len : 0;
        return { x: s.a.x + (s.b.x - s.a.x) * t, z: s.a.z + (s.b.z - s.a.z) * t };
      }
    }
    const last = path[path.length - 1];
    return { x: last.x, z: last.z };
  }

  function reset() {
    for (const id of [...carriers.keys()]) release(id);
  }

  function setVisible(v) { group.visible = !!v; }
  function isVisible() { return group.visible; }
  function stats() {
    let carrying = 0, parked = 0;
    for (const e of carriers.values()) { if (e.done) parked++; else carrying++; }
    return { active: carriers.size, carrying, parked, pool: pool.length };
  }
  function getProgress(id) {
    const e = carriers.get(id);
    return e ? { dist: +e.dist.toFixed(2), total: +e.total.toFixed(2), done: e.done, progress: e.total > 0 ? +(e.dist / e.total).toFixed(3) : 1 } : null;
  }

  return { group, tick, reset, setVisible, isVisible, stats, getProgress };
}
