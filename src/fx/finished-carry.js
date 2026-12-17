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
import { FINISHEDGOODS } from '../config/factory-layout.js';

// ---------- U-12 批② 库位网格派生(纯函数,node 可测) ----------
// 从 FINISHEDGOODS.rack 配置派生成品靠架库位网格(rows × xPos × tiers = 2 排 × 6 列 × 每架 3 个
// 库位段 = 36 库位段),世界坐标 = 区域中心 + 相对偏移 + 段偏移 segPitch·(t−(tiers−1)/2);
// y = 玻璃底坐面 pack.floorY(与 finished-goods.js addSegGlass / sheetFootprint 同源,单一数据源)。
// 排序:x 升序(西→东)→ z 升序 → y 升序,保证遍历稳定可断言。
export function deriveFinishedSlots() {
  const R = FINISHEDGOODS.rack;
  const cx = FINISHEDGOODS.pos.x, cz = FINISHEDGOODS.pos.z;
  const slots = [];
  for (let t = 0; t < R.tiers; t++) {
    const segX = R.segPitch * (t - (R.tiers - 1) / 2);
    for (const rz of R.rows) {
      for (const rx of R.xPos) {
        slots.push({ x: cx + rx + segX, z: cz + rz, y: FINISHEDGOODS.pack.floorY });
      }
    }
  }
  slots.sort((a, b) => (a.x - b.x) || (a.z - b.z) || (a.y - b.y));
  return slots;
}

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
    // U-12 批① 卸货节拍:车架玻璃显隐(卸货后空车 false;池化复用 acquire 时恢复 true)
    showGlass(v) { glass.visible = !!v; },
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

  const carriers = new Map(); // id → { carry, dist, total, speed, done, parkT, unload }
  const pool = []; // 回收的承运小车(隐藏,待复用)
  const glassCfg = (cfg && cfg.conveyor && cfg.conveyor.glass) || { len: 2.2, t: 0.05, wid: 1.4, opacity: 0.55 };
  const carryPaths = finishedCarryPaths(cfg);
  const parkDur = (cfg && cfg.agv && typeof cfg.agv.finishedParkDur === 'number') ? cfg.agv.finishedParkDur : 8; // 入库停留总时长(s):含卸货动作(见下)
  const maxActive = 64; // 软上限(防长时演示堆积)
  let delivered = 0; // U-12 批① 入库累计(AGV 完成卸货的玻璃片数;WMS 看板/面板消费)

  // ---------- U-12 批② 子项③:入库玻璃按品种落位最近空库位 ----------
  // 缺陷:此前所有卸货玻璃都落在转运路径终点(成品区中心 34,36)单一落点,
  //   长时演示堆成一摞;真实成品库应"AGV 送到指定货架库位,叉车上架"。
  // 实现:① 从 FINISHEDGOODS.rack 派生 36 库位网格(与货架建模严格同源);
  //   ② 品种 → 货架列:与 finished-goods addVerticalRack 的"每列轮换一品种"
  //      (pi = col % product.length)一致 —— 中空→col%3===1,夹胶→col%3===2;
  //      同品种内按"离区域中心最近"选列(最近库位调度);
  //   ③ 承运折线北拐入库段改为"通道南入口 → 沿通道行至品种列 x",卸货点 =
  //      (列 x, 叉车通道 z, 贴地)—— AGV 与叉车在货架间通道交接,玻璃不进货架
  //      (避免与静态垛穿模),park 完成时玻璃随"叉车上架"撤下、库位释放循环复用;
  //   ④ completed 台账:片卸货即标记完成,杜绝释放后同片被反复重新承运/重复卸货
  //      (批① 遗留缺陷:delivered 虚高 + 同位堆叠);列满回退中心落点(防御)。
  const slots = deriveFinishedSlots();
  const occupied = new Set(); // 已占库位索引(park 回收释放;Reset 清空)
  const completed = new Set(); // 已完成入库的片 ID(防重复承运;Reset 清空)
  // 两排货架间通道中心(卸货交接位)—— 由 rows 派生,不再写死 −0.8(改排距即自动跟随)
  const ROW_Z = FINISHEDGOODS.rack.rows;
  const CHANNEL_Z = FINISHEDGOODS.pos.z + (ROW_Z[0] + ROW_Z[1]) / 2;
  // 品种键 → 目标列余数(与 finished-goods addVerticalRack 的列序 pi=idx%3 对齐:
  //   0 钢化/1 中空/2 夹胶;货架建列序 = R.xPos 顺序,即 col = xPos 索引)
  function slotPool(orderType) {
    const rem = orderType === '夹胶' ? 2 : 1; // 中空(含未知)→ 中空列;夹胶 → 夹胶列
    // 库位段 x = 列心 ± segPitch(或列心),故按「最近列心(容差 segPitch)」归列
    const colOf = (x) => {
      let best = -1, bd = Infinity;
      FINISHEDGOODS.rack.xPos.forEach((rx, i) => {
        const d = Math.abs(x - (FINISHEDGOODS.pos.x + rx));
        if (d < bd) { bd = d; best = i; }
      });
      return bd <= FINISHEDGOODS.rack.segPitch + 1e-6 ? best : -1;
    };
    return slots
      .map((s, i) => ({ s, i, col: colOf(s.x) }))
      .filter(({ col }) => col >= 0 && col % 3 === rem)
      .sort((a, b) => (Math.abs(a.s.x - FINISHEDGOODS.pos.x) + Math.abs(a.s.z - FINISHEDGOODS.pos.z)) -
                      (Math.abs(b.s.x - FINISHEDGOODS.pos.x) + Math.abs(b.s.z - FINISHEDGOODS.pos.z)));
  }
  const slotPools = { 中空: slotPool('中空'), 夹胶: slotPool('夹胶') };
  // 分配最近空库位:返回 { slot, idx } 或 null(该品种列满 → 调用方回退中心落点)
  function acquireSlot(orderType) {
    const pool = slotPools[orderType === '夹胶' ? '夹胶' : '中空'] || [];
    for (const { s, i } of pool) if (!occupied.has(i)) { occupied.add(i); return { slot: s, idx: i }; }
    return null;
  }

  // U-12 批① 卸货节拍(park 期间,总时长 parkDur;真实 AGV 叉放入库动作分解):
  //   0~0.25   车体定位微调(玻璃保持货叉高位 0.86,静止)
  //   0.25     货叉下放到位:落地玻璃生成于库位(y=0.03,贴地),车架玻璃隐藏(空车)
  //   0.5~1    车体沿自身 -X 倒退脱开(货叉从玻璃底下抽出,最长 1.2m)
  //    park 结束:空车回收 —— 落地玻璃留在库位(表示已入库,自然积累;reset 清场)。
  // 实现:落地玻璃 = 新建网格(共享几何 glassGeoCache + 按品种 tint 材质),与承运
  // 玻璃同尺寸;车架玻璃仅隐藏不 detach —— 池化小车复用时 setGlass 恢复可见即可,
  // 避免"复用小车丢玻璃"的池污染(车架玻璃为 buildCarrier 闭包持有)。
  const UNLOAD_DROP_Y = 0.03; // 玻璃落地中心高(贴地;入库位)
  const unloadGlass = []; // 留场玻璃(已入库;reset 清场)
  const glassGeoCache = new THREE.BoxGeometry(glassCfg.len, glassCfg.t, glassCfg.wid); // 落地玻璃共享几何(全程复用,不 dispose)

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
    c.showGlass(true); // 复用恢复车架玻璃(上一任卸货时已隐藏)
    group.add(c.group);
    return c;
  }
  function release(id) {
    const e = carriers.get(id);
    if (!e) return;
    group.remove(e.carry.group);
    e.carry.group.visible = false;
    pool.push(e.carry);
    // U-12 批② 子项③:回收时归还库位(演示为"发货出库腾位",库位循环复用)
    if (e.slot && e.slotIdx >= 0) occupied.delete(e.slotIdx);
    carriers.delete(id);
  }
  // 卸货:通道交接位生成落地玻璃(世界坐标 = 品种列 x + 叉车通道 z,贴地;
  // 无库位时 = 车体现位回退),长边沿车体朝向
  function dropGlass(e, tint) {
    if (!scene || typeof scene.add !== 'function') return;
    const g = new THREE.Mesh(
      glassGeoCache,
      glassMaterial({ color: Number.isInteger(tint) ? tint : 0x9fd8cf, opacity: 0.55 })
    );
    g.name = '入库玻璃';
    g.castShadow = true;
    g.position.set(e.end.x, UNLOAD_DROP_Y, e.end.z);
    g.rotation.y = e.carry.group.rotation.y;
    scene.add(g);
    unloadGlass.push(g);
    e.carry.showGlass(false); // 空车(货叉上已无负载)
  }

  // 主更新:dt 帧间隔(s),flow = GlassFlow 状态机实例
  function tick(dt, flow) {
    if (!flow || !carryPaths) return;
    const speedMul = (cfg && cfg.conveyor && typeof cfg.conveyor.speedMul === 'number') ? cfg.conveyor.speedMul : 1;
    // U-12 批② 补强:承运速度口径统一 —— 与世界模型 finishedCarryPose(位置 API/
    // getWorldPose)严格同源,同读 agv.speed(1.5,南主干道 AGV-01 巡航速)。
    // 此前可视小车读 agv2.speed(1.3,北道),与位姿 API 漂移不同步(0.2m/s 累计偏差)。
    const agvSpeed = (cfg && cfg.agv && typeof cfg.agv.speed === 'number') ? cfg.agv.speed : 1.5;

    // ① 检测新进入 FINISHED 的玻璃 → 生成承运(completed 台账防同片重复承运)
    for (const id of flow.order) {
      const p = flow.getById(id);
      if (!p) continue;
      if (p.state !== 'FINISHED') {
        if (carriers.has(id)) release(id); // 不应发生(FINISHED 终态),防御
        continue;
      }
      if (carriers.has(id) || completed.has(id)) continue; // 承运中/已入库:跳过
      const branch = p.orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
      const path = carryPaths[branch];
      if (!path || path.length < 2) continue;
      const c = acquire(p.type && p.type.tint);
      // U-12 批② 子项③:按品种分配最近空库位 → 卸货点 = 品种列 x + 叉车通道 z;
      // 列满/异常回退转运路径原终点 = 成品区中心(防御)
      const alloc = acquireSlot(p.orderType);
      const slot = alloc ? alloc.slot : null;
      const end = slot
        ? { x: slot.x, z: CHANNEL_Z, y: 0 } // 通道交接位(与库位同列,AGV 沿通道行至列位)
        : { x: path[path.length - 1].x, z: path[path.length - 1].z, y: 0 };
      const carryPath = slot
        ? [...path.slice(0, -2), end] // 保留"线尾→主干道→成品区 x"段,末段北拐改为通道行进
        : path;
      const e = { carry: c, dist: 0, total: pathLen(carryPath), speed: agvSpeed, done: false, parkT: 0, dropped: false, slot, slotIdx: alloc ? alloc.idx : -1, end };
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
      const piece = flow.getById(id);
      const branch = (piece && piece.orderType === '夹胶') ? 'LAMINATING' : 'INSULATING';
      const path = carryPaths[branch];
      if (!path) { release(id); continue; }
      // 承运折线:分配了库位则最后一段延至库位(与 acquire 时同构);否则原路径
      const carryPath = e.slot
        ? [...path.slice(0, -1), { x: e.end.x, z: e.end.z }]
        : path;
      if (!e.done) {
        e.dist += e.speed * dt * speedMul;
        if (e.dist >= e.total) { e.dist = e.total; e.done = true; }
        const k = e.total > 0 ? e.dist / e.total : 1;
        // 沿折线取点(复用 world-model.lerpAlong 思路,本地实现避免额外导入耦合)
        const pt = sampleAlong(carryPath, k);
        e.carry.group.position.x = pt.x;
        e.carry.group.position.z = pt.z;
        e.carry.group.position.y = 0.86; // S-02:货叉高位 0.85 + 玻璃半厚 0.01
        // 朝向行驶方向(玻璃长边 +X 对齐速度)
        const ahead = sampleAlong(carryPath, Math.min(1, k + 0.01));
        e.carry.group.rotation.y = Math.atan2(ahead.z - pt.z, ahead.x - pt.x);
      } else {
        // U-12 批① 卸货入库动画(park 期间四段节拍;批②:卸货点 = 品种列通道位)
        e.parkT += dt * speedMul;
        const u = Math.min(1, e.parkT / parkDur); // 入库进度 0..1
        if (u >= 0.25 && !e.dropped) {
          dropGlass(e, flow.getById(id) && flow.getById(id).type && flow.getById(id).type.tint); // 货叉下放到位:通道交接位生成落地玻璃
          e.dropped = true;
          completed.add(id); // 批②:入库完成登记(释放后不再重复承运)
          delivered += 1; // 入库累计(片)
        }
        if (!e.dropped) {
          // 0~0.25 定位微调:玻璃保持高位(未卸),车体静止
          e.carry.group.position.y = 0.86;
        } else {
          // 0.25~0.5 玻璃已落地(通道交接位);0.5~1 车体沿自身 -X 倒退脱开(最长 1.2m)
          const back = Math.max(0, (u - 0.5) / 0.5) * 1.2;
          e.carry.group.position.y = 0.12; // 空车货叉低位(玻璃已卸)
          e.carry.group.translateX(-back); // 沿车体自身 -X 倒退(与朝向无关)
        }
        if (u >= 1) release(id); // 入库完成:空车回收,玻璃由"叉车上架"撤下(库位释放复用)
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
    // U-12 批① 留场玻璃清场(状态机 reset 联动,防演示重启后旧玻璃残留;
    // 几何为共享 glassGeoCache 不 dispose,仅释放各片独立材质)
    for (const g of unloadGlass) {
      scene.remove(g);
      g.material.dispose();
    }
    unloadGlass.length = 0;
    occupied.clear(); // U-12 批② 子项③:库位占用清空(新入库循环复用)
    completed.clear(); // 批②:入库完成台账清空(重置后片可重新承运)
    delivered = 0;
  }

  function setVisible(v) { group.visible = !!v; }
  function isVisible() { return group.visible; }
  function stats() {
    let carrying = 0, parked = 0, unloading = 0;
    for (const e of carriers.values()) {
      if (!e.done) carrying++;
      else if (e.dropped) unloading++; // 卸货段(玻璃已落地,车体脱开中)
      else parked++;
    }
    return { active: carriers.size, carrying, parked, unloading, delivered, onFloor: unloadGlass.length, pool: pool.length };
  }
  function getProgress(id) {
    const e = carriers.get(id);
    if (!e) return null;
    const k = e.total > 0 ? e.dist / e.total : 1;
    const out = { dist: +e.dist.toFixed(2), total: +e.total.toFixed(2), done: e.done, progress: +k.toFixed(3) };
    if (e.done) out.unload = +Math.min(1, e.parkT / parkDur).toFixed(3); // 卸货进度(0..1)
    return out;
  }

  return { group, tick, reset, setVisible, isVisible, stats, getProgress, slots: () => slots.slice(), occupied: () => [...occupied] };
}
