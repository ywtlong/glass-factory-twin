// 辊道输送仿真(T-037):状态机玻璃 → 辊道视觉玻璃的绑定层
// 定位:M4"玻璃流转仿真"的视觉化第一层 —— T-036 状态机管"逻辑状态",
//      本模块把处于辊道输送状态(EDGING/WASHING/TEMPERING)的玻璃投影为
//      场景中的薄片玻璃,沿产线辊道链平滑移动,形成"玻璃在辊道上流转"的实感;
//      T-038~T-041 逐步补充切割/磨边/钢化/中空/夹胶工位动画,T-042 AGV 转运
//      动画消除跨线"瞬移占位"。
// 设计:
//  ① 链(chain)= 沿一条轴线(X 或 Z)的连续辊道段序列,每段 {state, start, len,
//     speed};段与段首尾相接(含设备间隙接驳段),玻璃沿链的"累计位移 D"单调
//     前进,跨段位置连续(链内不瞬移);
//  ② 玻璃 = 状态机 GlassPiece 的视觉投影(Box 薄片 + 品种色玻璃材质,mesh 池
//     复用防频繁创建/销毁);
//  ③ 平滑移动:每帧按"所在段 speed × 全局 speedMul × delta"推进 D;
//  ④ 防穿模:链内玻璃按 D 降序逐片钳制 —— 后片实际 D ≤ 前片实际 D - 前片半长
//     - gap - 本片半长,且不超出链尾(起点半长起步),玻璃只排队不互穿;
//  ⑤ 与状态机联动:状态 ∈ 链上状态 → 入链(未在链)或跨链重入(D 重置起点);
//     状态 ∉ 链上状态 → 出链(隐藏 mesh 回收);迁移检测由主循环驱动;
//  ⑥ 跨线转运(T-119):跨链/入链不再"瞬移占位" —— 命中 SIM.conveyor.transits
//     配置(过桥折线路径 + 转运速度)时,玻璃沿折线滑行到目标链起点再入链,
//     与 T-107 物理过桥衔接(切割→磨边 / 磨边→钢化),消除跨线瞬移;
//  ⑦ 零 DOM 依赖(材质走 materials.js 工厂函数,纯 THREE),node 可冒烟测试
//     (scene 可注入假对象)。
import * as THREE from 'three';
import { glassMaterial } from '../factory/materials.js';
import { SIM } from '../config/simulation-config.js';
import { linePose } from './line-anim.js';
import { finishedCarryPose } from './world-model.js'; // T-152 成品转运连续位姿(消除成品瞬移)

export class ConveyorSim {
  constructor({ scene, cfg, flow, sim }) {
    this.scene = scene; // 场景(测试可注入 {add,remove} 假对象)
    this.cfg = cfg; // SIM.conveyor 配置段
    this.flow = flow; // GlassFlow 状态机实例
    this.sim = sim || SIM; // SIM 全配置(读 SIM.lines 连续位姿锚点)
    this.chains = cfg.chains.map((c) => this._buildChain(c)); // 预构建链(含段边界/状态集)
    this.transits = (cfg.transits || []).map((t) => this._buildTransit(t)); // T-119 跨线转运路径
    this.entries = new Map(); // pieceId → { id, chainIdx, D(链上累计位移), transit? }
    this.meshes = new Map(); // pieceId → 玻璃 mesh(出链时隐藏,入链复用)
    this._meshPool = []; // 隐藏 mesh 回收池(防频繁创建/销毁)
    this._half = cfg.glass.len / 2; // 玻璃半长(行进方向,防穿模与边界钳制用)
    this._lastState = new Map(); // pieceId → 上一帧状态键(迁移检测,种子铺开不触发转运)
  }

  // ---------- 链构建 ----------
  // 预计算段边界(相对链起点的 [start, end])、链总长、链上状态集合
  _buildChain(c) {
    let acc = 0;
    const segs = c.segs.map((s) => {
      const seg = { ...s, end: s.start + s.len };
      acc = Math.max(acc, s.start + s.len);
      return seg;
    });
    const stateSet = new Set(segs.map((s) => s.state));
    return { ...c, segs, totalLen: acc, stateSet };
  }

  // 玻璃状态 → 所在链索引;不在任何链上返回 -1
  _chainIdxOf(state) {
    for (let i = 0; i < this.chains.length; i++) {
      if (this.chains[i].stateSet.has(state)) return i;
    }
    return -1;
  }

  // 玻璃 D → 所在段索引(线性遍历,段数少;返回该段引用)
  _segAt(chain, D) {
    for (const s of chain.segs) {
      if (D >= s.start && D < s.end) return s;
    }
    return chain.segs[chain.segs.length - 1]; // 链尾兜底(停在最后一段)
  }

  // ---------- 跨线转运(T-119) ----------
  // 转运路径 = 折线 points(世界坐标,与 T-107 BRIDGES 几何一致);预计算段边界/
  // 总长/弧长→世界坐标(与过桥 pointAt 同构)。入链/跨链迁移命中配置时,玻璃
  // 沿折线匀速滑行到目标链起点再入链 —— 消除"瞬移占位"。
  _buildTransit(t) {
    let acc = 0;
    const segs = [];
    for (let i = 0; i < t.points.length - 1; i++) {
      const a = t.points[i];
      const b = t.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      segs.push({ a, b, len, start: acc, end: acc + len });
      acc += len;
    }
    return { ...t, segs, totalLen: acc };
  }

  // 转运弧长 s → 世界坐标(供 mesh 定位;线性插值,确定性)
  _pointAtTransit(tr, s) {
    s = Math.max(0, Math.min(tr.totalLen, s));
    for (const seg of tr.segs) {
      if (s <= seg.end) {
        const k = (s - seg.start) / seg.len;
        return { x: seg.a.x + (seg.b.x - seg.a.x) * k, z: seg.a.z + (seg.b.z - seg.a.z) * k };
      }
    }
    const last = tr.segs[tr.segs.length - 1];
    return { x: last.b.x, z: last.b.z };
  }

  // U-12 批① 转运航向:弧长 s 处行进方向角(长边对齐行进方向,过桥 90° 弯随折线转向,
  // 不再横着平移过弯)。取点与 _pointAtTransit 同源(同段同插值),ang 沿段恒定;
  // 前视 0.5m 取样抑制跨段一帧跳变(转角处提前半帧进入新段方向,视觉平滑)。
  _headingAtTransit(tr, s) {
    const look = Math.min(0.5, tr.totalLen - s); // 前视距离(末端收窄,防越过终点取点)
    const a = this._pointAtTransit(tr, s);
    const b = this._pointAtTransit(tr, s + Math.max(0.05, look));
    return Math.atan2(-(b.z - a.z), b.x - a.x);
  }

  // 查找匹配的转运配置:入链(fromChain=-1)按 fromState 匹配;跨链按链索引对匹配
  _transitFor(fromChain, toChain, fromState) {
    for (const t of this.transits) {
      if (t.fromChain === fromChain && t.toChain === toChain) return t;
      if (t.fromChain === -1 && t.toChain === toChain && t.fromState === fromState) return t;
    }
    return null;
  }

  // 开始转运:登记 transit 状态,玻璃在滑行期间不入链(chainIdx 置为目标链,
  // 计数/查询语义与"已在目标线"一致;D 冻结在 half,由主循环按 dist 推进
  // mesh 位置;完成后 D=half 由正常链定位接管)。
  // 转运速度 = 路径总长 / 配置时长 dur(秒):按路径等时滑行,确定性可测
  _startTransit(id, tr) {
    const e = this.entries.get(id);
    if (!e) return;
    e.transit = { tr, dist: 0, speed: tr.totalLen / Math.max(0.1, tr.dur) };
    e.chainIdx = tr.toChain;
    e.D = this._half;
  }

  // 转运完成:入目标链起点(D=half,mesh 由正常链定位接管)
  _finishTransit(id) {
    const e = this.entries.get(id);
    if (!e || !e.transit) return;
    const tr = e.transit.tr;
    e.transit = null;
    e.chainIdx = tr.toChain;
    e.D = this._half;
  }

  // ---------- 玻璃 mesh(视觉投影) ----------
  _createMesh(piece) {
    if (this._meshPool.length) {
      const m = this._meshPool.pop();
      m.visible = true;
      m.material.color.setHex(piece.type.tint); // 复用 mesh,更新品种色
      return m;
    }
    const g = this.cfg.glass;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(g.len, g.t, g.wid),
      glassMaterial({ color: piece.type.tint, opacity: this.cfg.opacity })
    );
    mesh.name = `conv-${piece.id}`;
    mesh.position.y = this.cfg.topY + g.t / 2; // 玻璃底面贴承载面
    mesh.castShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  _placeMesh(mesh, chain, D) {
    // 玻璃沿链轴摆放(几何长边 len 恒沿行进方向;x/z 按链轴赋值)
    if (chain.axis === 'x') {
      mesh.position.x = chain.base.x + D;
      mesh.position.z = chain.base.z;
    } else {
      mesh.position.z = chain.base.z + D;
      mesh.position.x = chain.base.x;
    }
    // U-12 批① 转弯朝向 + 2026-11-10 朝向修正:
    //   · X 轴链:几何长边(X)已沿行进方向,rotation.y = 0;
    //   · Z 轴链(钢化线):行进方向 +Z,长边须转向 Z 轴 —— 与转运航向
    //     _headingAtTransit 同源(atan2(-dz,dx),+Z 行进 = -π/2),链上取向
    //     与过桥滑行同一约定,入链不再有 90° 跳变;物理对应上片台前转向台。
    //   修正前 Z 轴链恒取 0:1.5m 长边横架 1.3m 宽辊道、横着滑行(不真实)。
    // mesh 池复用:上一任玻璃可能停在 transit 转弯姿态,此处按链轴确定性重写。
    mesh.rotation.y = chain.axis === 'z' ? -Math.PI / 2 : 0;
  }

  // ---------- 玻璃入链 / 出链 / 跨链 ----------
  // 入链:从链起点半长处起步(视觉上玻璃前端刚探入台面),mesh 池复用
  _enter(id, chainIdx) {
    const mesh = this.meshes.get(id) || this._createMesh(this.flow.getById(id));
    this.meshes.set(id, mesh);
    this.entries.set(id, { id, chainIdx, D: this._half, transit: null });
  }

  // 跨链重入(如清洗→钢化):D 重置为新链起点(链内连续,跨链以瞬移占位待 T-042)
  _reslot(id, chainIdx) {
    this.entries.get(id).chainIdx = chainIdx;
    this.entries.get(id).D = this._half;
  }

  // 出链:隐藏 mesh 回收,移除链上登记(状态进入非链上状态,如转运/完工)
  _leave(id) {
    const mesh = this.meshes.get(id);
    if (mesh) {
      mesh.visible = false;
      this._meshPool.push(mesh);
    }
    this.entries.delete(id);
  }

  // ---------- 主更新(主循环每帧调用;delta 为帧间隔秒) ----------
  update(delta) {
    const flow = this.flow;
    const cfg = this.cfg;
    if (!flow) return;
    // ① 同步玻璃进出链(状态迁移驱动;玻璃迁移发生在 glassFlow.update 之后,
    //    故 conveyor.update 每帧调用即可捕获最新状态)
    for (const id of flow.order) {
      const piece = flow.getById(id);
      if (!piece) continue;
      // A3 第 2 轮:报废片**退出流转**(状态键仍是原工序键,但已不入链)——
      //   若不在此拦截,链上状态(EDGING/WASHING/TEMPERING)报废后 _chainIdxOf
      //   仍命中链,mesh 会继续沿链滑移,与"已报废待清运"的追踪事实矛盾。
      //   在链上(有登记)→ 走 _leave 出链(mesh 隐藏回池);不在链上 → 忽略。
      if (piece.scrapped) {
        if (this.entries.has(id)) this._leave(id);
        continue;
      }
      const ci = this._chainIdxOf(piece.state);
      const ent = this.entries.get(id);
      if (ent && ent.transit) continue; // 转运中:桥面滑行,待入链(不重复触发)
      if (ci >= 0) {
        if (!ent) {
          this._enter(id, ci);
          // T-119 入链转运:从链外状态(如切割)迁入链上状态 → 沿过桥滑行入链
          const prev = this._lastState.get(id);
          if (prev && prev !== piece.state) {
            const tr = this._transitFor(-1, ci, prev);
            if (tr) this._startTransit(id, tr);
          }
        } else if (ent.chainIdx !== ci) {
          // 跨链(清洗→钢化等):优先命中过桥转运配置(消除瞬移)
          const prev = this._lastState.get(id);
          if (prev && prev !== piece.state) {
            const tr = this._transitFor(ent.chainIdx, ci, prev);
            if (tr) this._startTransit(id, tr); // 沿桥滑行,入链由 _finishTransit 完成
            else this._reslot(id, ci); // 无过桥配置 → 既有瞬移兜底
          } else {
            this._reslot(id, ci);
          }
        }
      } else if (ent) {
        this._leave(id); // 状态离开链上集合(转运中/中空/夹胶/成品)
      }
    }
    for (const id of flow.order) {
      const p = flow.getById(id);
      if (p) this._lastState.set(id, p.state); // 记录本帧状态(下帧迁移检测)
    }
    if (!this.entries.size) return;
    // ② 链内前进 + 防穿模钳制(逐链独立;链间无干涉;转运中玻璃不参与链内前进)
    for (let ci = 0; ci < this.chains.length; ci++) {
      const chain = this.chains[ci];
      // 本链玻璃按 D 降序(最前 = D 最大);目标位置各自前进
      const list = [];
      for (const [id, e] of this.entries) {
        if (e.chainIdx === ci && !e.transit) list.push(e);
      }
      if (!list.length) continue;
      list.sort((a, b) => b.D - a.D);
      const step = delta * cfg.speedMul; // 全局速度倍率(速度可调)
      for (const e of list) {
        e._target = e.D + this._segAt(chain, e.D).speed * step;
      }
      // 逐片钳制:后片 ≤ 前片实际 D - 前片半长 - gap - 本片半长;且不超链尾。
      // 下界不钳:允许多片在链起点外排队(D 为负 = 玻璃前端顶在链起点,前片
      // 挪开后才进入;这是辊道输送的真实"上料排队"形态,同时天然防穿模)。
      let prevD = Infinity; // 前一(更靠链头)玻璃的实际 D
      for (const e of list) {
        e.D = Math.min(e._target, prevD - this._half - cfg.gap - this._half);
        e.D = Math.min(e.D, chain.totalLen - this._half);
        prevD = e.D;
      }
    }
    // ②b 转运推进(T-119):过桥滑行玻璃沿折线前进,到终点入目标链
    for (const [id, e] of this.entries) {
      if (!e.transit) continue;
      e.transit.dist += e.transit.speed * delta * cfg.speedMul;
      if (e.transit.dist >= e.transit.tr.totalLen) this._finishTransit(id);
    }
    // ③ 更新 mesh 世界位置
    for (const [id, e] of this.entries) {
      const mesh = this.meshes.get(id);
      if (!mesh) continue;
      if (e.transit) {
        const p = this._pointAtTransit(e.transit.tr, e.transit.dist);
        mesh.position.x = p.x;
        mesh.position.z = p.z;
        // U-12 批① 转弯朝向:长边随折线行进方向旋转(90° 弯处玻璃平滑转向,
        // 不再横着平移过弯;与 T-107 过桥演示玻璃 p.ang 行为一致)
        mesh.rotation.y = this._headingAtTransit(e.transit.tr, e.transit.dist);
      } else {
        this._placeMesh(mesh, this.chains[e.chainIdx], e.D);
      }
    }
  }

  // ---------- 重置(T-045 时钟"重置"用) ----------
  // 清空链上全部玻璃投影:隐藏 mesh 回收入池、移除链上登记。
  // 状态机 reset 后链上状态玻璃已清空,本方法负责视觉层同步归零。
  reset() {
    for (const id of [...this.entries.keys()]) this._leave(id);
    this._lastState.clear(); // 种子铺开视为"已在位",不触发跨线转运
    return this;
  }

  // ---------- 调试/验证 ----------
  setSpeedMul(v) {
    this.cfg.speedMul = v; // 速度可调(演示控制台/测试可直接改)
  }

  // 遍历指定链(按名)上的玻璃投影:fn({ id, piece, mesh, D })
  // 供 T-040 钢化着色(炉内加热变色/风栅急冷按 D 计算温度)与无头验证按链取样
  onChain(name, fn) {
    const ci = this.chains.findIndex((c) => c.name === name);
    if (ci < 0 || !fn) return;
    for (const [id, e] of this.entries) {
      if (e.chainIdx === ci) {
        fn({ id, piece: this.flow.getById(id), mesh: this.meshes.get(id), D: e.D });
      }
    }
  }

  // T-088 出炉保温门联动触发:统计指定链(按索引)上 D∈[d0,d1] 的玻璃数。
  // 纯查询不改状态(node 可测):钢化线链 idx=1,触发带取 FURNACE.rearDoor.trigger
  // (炉尾 24.85 → 炉风栅接驳 25.95,玻璃在出炉口附近期间门开,通过后关)。
  pieceNearD(chainIdx, d0, d1) {
    let n = 0;
    for (const e of this.entries.values()) {
      if (e.chainIdx === chainIdx && e.D >= d0 && e.D <= d1) n += 1;
    }
    return n;
  }

  // 链上玻璃明细(无头验证:数量/位置/间距;转运中 transit = 路径 id)
  pieces() {
    const out = [];
    for (const [id, e] of this.entries) {
      const p = this.flow.getById(id);
      const chain = this.chains[e.chainIdx];
      const seg = this._segAt(chain, e.D);
      out.push({
        id,
        state: p.stateName,
        chain: chain.name,
        axis: chain.axis,
        D: +e.D.toFixed(3),        seg: seg.state,
        transit: e.transit ? e.transit.tr.id : null,
        tx: e.transit ? +this.meshes.get(id).position.x.toFixed(3) : null,
        tz: e.transit ? +this.meshes.get(id).position.z.toFixed(3) : null,
        rot: +this.meshes.get(id).rotation.y.toFixed(3), // U-12 批① 朝向角(转弯转向/链上归零可断言)
        x: +this.meshes.get(id).position.x.toFixed(3),
        z: +this.meshes.get(id).position.z.toFixed(3),
      });
    }
    return out.sort((a, b) => (a.chain === b.chain ? b.D - a.D : a.chain < b.chain ? -1 : 1));
  }

  stats() {
    const perChain = this.chains.map((c) => {
      let n = 0;
      for (const e of this.entries.values()) if (e.chainIdx === this.chains.indexOf(c)) n++;
      return { name: c.name, segs: c.segs.length, totalLen: c.totalLen, pieces: n };
    });
    let transiting = 0;
    for (const e of this.entries.values()) if (e.transit) transiting++;
    return { chains: perChain, pieces: this.entries.size, transiting, speedMul: this.cfg.speedMul };
  }

  // ---------- T-135 连续世界位姿接口(每片玻璃 ID 连续可追溯) ----------
  // 返回单片玻璃的连续世界坐标 {id, state, stateName, x, z, y, station, phase,
  //   progress, continuous},覆盖全部状态:
  //   · 链上(EDGING/WASHING/TEMPERING):复用链上 mesh/入口 D 连续坐标;
  //   · 跨线转运(transit):复用折线插值坐标;
  //   · 中空/夹胶(INSULATING/LAMINATING):linePose 沿产线滑移(站间不再瞬移);
  //   · 其余(待切/切割/成品):区域锚(poseRegions,真实 MES 按 ID 映射区域)。
  // 真实数据接入(T-055):把玻璃 ID 的状态(state + stateT)喂入本接口,即得每片
  //   玻璃在全厂连续世界坐标 —— 实现"每片玻璃 1 个 ID"全程可追溯、可映射。
  // 纯查询不改状态(node 可测)。
  getWorldPose(id) {
    const p = this.flow.getById(id);
    if (!p) return null;
    // A3 第 2 轮:报废片**退出流转**(glass-sim 状态冻结、perState 不计)→
    //   位姿同样退出产线:落在报废区锚(废料边待清运),不再随链/线滑移。
    //   置于一切位姿规则之前 —— 链上/线体位姿描述的是"在流转的玻璃",
    //   报废后若仍随链走,会与 piece-trace "报废区(待清运)" 文本自相矛盾。
    //   注意 state 键仍是原工序键(状态机历史语义,不新增状态),故此处按
    //   p.scrapped 标记判,并复用 poseRegions.SCRAP 区域锚(与待切/成品同机制)。
    if (p.scrapped) {
      const sr = (this.sim.lines.poseRegions && this.sim.lines.poseRegions.SCRAP) || null;
      if (sr) {
        return {
          id, state: p.state, stateName: p.stateName,
          x: sr.x, z: sr.z, y: sr.y, station: null, phase: 'scrap', progress: 1, continuous: true,
        };
      }
      // 无报废区配置时兜底:返回 unknown(不沿产线滑移 —— 宁可不可见也不矛盾)
      return { id, state: p.state, stateName: p.stateName, x: 0, z: 0, y: 0, station: null, phase: 'unknown', progress: 0, continuous: false };
    }
    const st = p.state;
    // ① 链上状态:复用链上连续坐标(含跨线转运折线)
    const ci = this._chainIdxOf(st);
    if (ci >= 0) {
      const e = this.entries.get(id);
      if (e && e.transit) {
        const pos = this._pointAtTransit(e.transit.tr, e.transit.dist);
        return {
          id, state: st, stateName: p.stateName,
          x: +pos.x.toFixed(3), z: +pos.z.toFixed(3), y: +this.cfg.topY.toFixed(3),
          station: null, phase: 'transit', transit: e.transit.tr.id, progress: 0, continuous: true,
        };
      }
      if (e) {
        const chain = this.chains[ci];
        const mesh = this.meshes.get(id);
        const x = mesh ? mesh.position.x : chain.base.x + (chain.axis === 'x' ? e.D : 0);
        const z = mesh ? mesh.position.z : chain.base.z + (chain.axis === 'z' ? e.D : 0);
        const seg = this._segAt(chain, e.D);
        return {
          id, state: st, stateName: p.stateName,
          x: +x.toFixed(3), z: +z.toFixed(3), y: +this.cfg.topY.toFixed(3),
          station: seg.state, phase: 'chain', progress: 0, continuous: true,
        };
      }
    }
    // ② 中空/夹胶:沿产线连续滑移位姿(linePose,站间不再瞬移)
    if (st === 'INSULATING' || st === 'LAMINATING') {
      const lp = linePose(st, p.stateT, this.sim);
      // 防御:linePose 仅对线体状态返回有效位姿;异常态兜底到区域锚/未知,避免初始化崩溃
      if (!lp || typeof lp.x !== 'number' || typeof lp.z !== 'number') {
        const r = (this.sim.lines.poseRegions && this.sim.lines.poseRegions[st]) || null;
        if (r) return { id, state: st, stateName: p.stateName, x: r.x, z: r.z, y: r.y, station: null, phase: 'region', progress: 0, continuous: true };
        return { id, state: st, stateName: p.stateName, x: 0, z: 0, y: 0, station: null, phase: 'unknown', progress: 0, continuous: false };
      }
      return {
        id, state: st, stateName: p.stateName,
        x: +lp.x.toFixed(3), z: +lp.z.toFixed(3), y: +(lp.y ?? this.cfg.topY).toFixed(3),
        station: lp.station, phase: lp.phase, progress: lp.progress, continuous: true,
      };
    }
    // ②b 成品态:T-152 由 AGV 沿成品转运路径连续承运(按 orderType 推导来源分支),
    //     位姿沿路径连续滑移,不再从线尾瞬移至成品区锚点;无承运路径时回退区域锚。
    if (st === 'FINISHED') {
      const branch = p.orderType === '夹胶' ? 'LAMINATING' : 'INSULATING';
      const fp = finishedCarryPose(branch, p.stateT, this.sim);
      if (fp && typeof fp.x === 'number' && typeof fp.z === 'number') {
        return {
          id, state: st, stateName: p.stateName,
          x: +fp.x.toFixed(3), z: +fp.z.toFixed(3), y: +(fp.y ?? this.cfg.topY).toFixed(3),
          station: fp.station, phase: fp.phase, progress: fp.progress, continuous: true,
        };
      }
    }
    // ③ 其余(待切/切割/成品):区域锚(真实 MES 按 ID 映射区域)
    const r = (this.sim.lines.poseRegions && this.sim.lines.poseRegions[st]) || null;
    if (r) {
      return {
        id, state: st, stateName: p.stateName,
        x: r.x, z: r.z, y: r.y, station: null, phase: 'region', progress: 0, continuous: true,
      };
    }
    return { id, state: st, stateName: p.stateName, x: 0, z: 0, y: 0, station: null, phase: 'unknown', progress: 0, continuous: false };
  }

  // 全厂在制玻璃连续位姿(无头验证 / 真实数据快照用):逐片 getWorldPose
  allPoses() {
    const out = [];
    for (const id of this.flow.order) {
      const pose = this.getWorldPose(id);
      if (pose) out.push(pose);
    }
    return out;
  }
}
