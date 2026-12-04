// 原片包吊运行车(U-19-D 阶段二)· 悬挂式单梁起重机
// ---------------------------------------------------------------------------
// 定位:原片堆场内部的整包吊运设施(与 T-094 厂房桥式起重机同级,不进可点击设备清单)。
// 形态:**悬挂式**单梁起重机 —— 两条运行轨道梁吊在屋架下弦(y=12.0)上、不落地;
//   桥架沿 Z 跨两轨、小车沿桥架走行、电动葫芦 + 钢丝绳 + 真空吸盘横担吊整包;
//   落点为架区北侧的 A 字周转架(吊运必须有承载架,原片包不能竖着直接放地上)。
// 为什么不是门式(改判,取证见 docs/authenticity-params.md §44):
//   门式的两条地轨必须落在架区外侧,而 8m×14m 空地已被 2 座 3.8m 长 A 型架(沿 X 占
//   7.73m/8m)与待检区、破损区占满;立柱还会扫过取片车往返行程(车体 x 局部
//   +1.85..+3.76、z 局部 −6.35..−1.65)。悬挂式不占地面,也不与任何地面设施干涉。
//
// 节拍与关节全部来自 `src/sim/raw-crane.js`(零 THREE 纯逻辑,node 直测):
//   主运动量 = 吊运单元的「底边中点 + 倾角」,大车 X / 小车 Z / 吊钩 Y 由它反解 ——
//   因此"落包落不准""带载走行刮到标签牌"在几何上无处可藏(判据见 test-raw-crane)。
// 吊运单元(片组 + 打包带 + 入库序号牌)由 stockyard 打包成一个 group,落包后**逐位复原**
// 父组与局部矩阵,不靠"反向累加位移"回位(否则误差逐周期累积)。
import * as THREE from 'three';
import { craneSpec, buildPlan, craneCycle } from '../../sim/raw-crane.js';

// ---------- 便捷:标准网格(统一投射/接收阴影) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow !== false;
  m.receiveShadow = !!opts.receiveShadow;
  return m;
}

export function createRawCrane(scene, opts = {}) {
  const cfg = opts.cfg || {};
  const c = cfg.crane || {};
  const spec = craneSpec(cfg);
  const yardGroup = opts.yardGroup || null;
  const target = opts.target || null;
  const enabled = !!(c.enabled !== false && target && yardGroup);
  if (!enabled) {
    return {
      root: null,
      enabled: false,
      update() {},
      seek() {},
      snapshot: () => ({ enabled: false }),
    };
  }

  const col = c.colors || {};
  const mat = {
    girder: new THREE.MeshStandardMaterial({ color: col.girder ?? 0xd99a2b, metalness: 0.55, roughness: 0.45 }),
    truck: new THREE.MeshStandardMaterial({ color: col.truck ?? 0x2c3542, metalness: 0.7, roughness: 0.38 }),
    rail: new THREE.MeshStandardMaterial({ color: col.rail ?? 0x8a939e, metalness: 0.8, roughness: 0.3 }),
    rope: new THREE.MeshStandardMaterial({ color: col.rope ?? 0x1d242c, metalness: 0.85, roughness: 0.35 }),
    hoist: new THREE.MeshStandardMaterial({ color: col.hoist ?? 0xc8903a, metalness: 0.6, roughness: 0.4 }),
    spreader: new THREE.MeshStandardMaterial({ color: col.spreader ?? 0x3a4a58, metalness: 0.5, roughness: 0.45 }),
    cup: new THREE.MeshStandardMaterial({ color: col.cup ?? 0x16191e, metalness: 0.05, roughness: 0.85 }),
    stand: new THREE.MeshStandardMaterial({ color: col.stand ?? 0x33414f, metalness: 0.45, roughness: 0.5 }),
  };

  const root = new THREE.Group();
  root.name = '原片吊运行车';
  // 整棵子树不参与静态合批(挂在「原片堆场」白名单组下,否则桥架/吊具/周转架会被
  // 烘焙进静态桶 → 视觉冻结但 snapshot 仍在动;见 auto-instance.js isExcluded)
  root.userData.noMerge = true;

  // ---------- ① 运行轨道梁 ×2 + 吊杆 ×4(吊在屋架下弦上,不落地) ----------
  const railLen = spec.railX[1] - spec.railX[0];
  const railMid = (spec.railX[0] + spec.railX[1]) / 2;
  const chordY = (spec.hanger && spec.hanger.chordY) || 12;
  for (const rz of spec.railZ) {
    const beam = mesh(new THREE.BoxGeometry(railLen, spec.railH, spec.railW), mat.rail, { receiveShadow: true });
    beam.name = '行车运行轨道梁';
    beam.position.set(railMid, spec.railY - spec.railH / 2, rz);
    root.add(beam);
    // 轨道梁下翼缘(桥架端车骑在下翼缘上,视觉上要有一条可骑的边)
    const flange = mesh(new THREE.BoxGeometry(railLen, 0.04, spec.railW + 0.10), mat.truck);
    flange.name = '轨道梁下翼缘';
    flange.position.set(railMid, spec.railY - spec.railH - 0.02, rz);
    root.add(flange);
  }
  const hangerH = Math.max(chordY - spec.railY, 0.2);
  for (const hx of (spec.hanger && spec.hanger.x) || []) {
    for (const rz of spec.railZ) {
      const rod = mesh(new THREE.BoxGeometry(spec.hanger.w, hangerH, spec.hanger.w), mat.truck);
      rod.name = '行车轨道吊杆';
      rod.position.set(hx, spec.railY + hangerH / 2, rz);
      root.add(rod);
      // 吊杆上端锚板(贴在屋架下弦底,视觉上"生根")
      const plate = mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), mat.truck);
      plate.name = '行车吊杆锚板';
      plate.position.set(hx, chordY - 0.03, rz);
      root.add(plate);
    }
  }

  // ---------- ② 桥架(沿 Z 跨两轨)+ 端车 + 小车 + 葫芦 ----------
  const bridge = new THREE.Group();
  bridge.name = '行车桥架';
  const bridgeTopY = spec.railY - spec.railH - spec.truckH; // 主梁顶面
  bridge.position.set(0, bridgeTopY, 0);
  root.add(bridge);
  const spanZ = 2 * Math.max(...spec.railZ) + 0.60;
  const girder = mesh(new THREE.BoxGeometry(spec.bridgeW, spec.bridgeH, spanZ), mat.girder, { receiveShadow: true });
  girder.name = '行车主梁';
  girder.position.set(0, -spec.bridgeH / 2, 0);
  bridge.add(girder);
  // 主梁两端加劲肋(单梁行车的端部腹板,视觉厚度)
  for (const s of [-1, 1]) {
    const rib = mesh(new THREE.BoxGeometry(spec.bridgeW + 0.06, spec.bridgeH * 0.8, 0.06), mat.truck);
    rib.name = '行车主梁加劲肋';
    rib.position.set(0, -spec.bridgeH / 2, s * (spanZ / 2 - 0.35));
    bridge.add(rib);
  }
  for (const rz of spec.railZ) {
    const truck = mesh(new THREE.BoxGeometry(0.9, spec.truckH, 0.44), mat.truck);
    truck.name = '行车端车';
    truck.position.set(0, spec.truckH / 2, rz);
    bridge.add(truck);
    for (const sx of [-1, 1]) {
      const wheel = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12), mat.rail);
      wheel.name = '行车端车轮';
      wheel.rotation.z = Math.PI / 2; // 轮轴沿 X → 沿 Z 轨道滚行
      wheel.position.set(sx * 0.33, spec.truckH, rz);
      bridge.add(wheel);
    }
  }
  // 小车(沿主梁 Z 走行)
  const trolley = new THREE.Group();
  trolley.name = '行车小车';
  trolley.position.set(0, -(spec.bridgeH + spec.trolleyH / 2), 0);
  bridge.add(trolley);
  const trolleyBody = mesh(new THREE.BoxGeometry(0.60, spec.trolleyH, 0.72), mat.truck);
  trolleyBody.name = '小车车体';
  trolley.add(trolleyBody);
  const drum = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 12), mat.hoist);
  drum.name = '起升卷筒';
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0.16, 0.0, 0);
  trolley.add(drum);
  const motor = mesh(new THREE.BoxGeometry(0.26, 0.20, 0.30), mat.hoist);
  motor.name = '起升电机';
  motor.position.set(-0.20, 0.01, 0);
  trolley.add(motor);
  // 钢丝绳(上端固定在小车底面 = 吊点标高,长度由绳长实时驱动)
  const rope = mesh(new THREE.CylinderGeometry(0.017, 0.017, 1, 8), mat.rope, { castShadow: false });
  rope.name = '起升钢丝绳';
  rope.position.y = -spec.trolleyH / 2 - 0.5;
  trolley.add(rope);

  // ---------- ③ 吊具(真空吸盘横担,随绳升降并可绕吊点摆动到靠放角) ----------
  // 吊具组原点 = 吊点(钢丝绳下端 / 摆动轴):rotate 时吊点不动,绳不歪。
  const hoist = new THREE.Group();
  hoist.name = '吸盘吊具';
  trolley.add(hoist);
  const beamY = -spec.drop;
  const bar = mesh(new THREE.BoxGeometry(spec.spreader.len, spec.spreader.h, spec.spreader.w), mat.spreader);
  bar.name = '吸盘横担';
  bar.position.y = beamY;
  hoist.add(bar);
  // 两根吊索(吊点 → 横担两端)
  for (const sx of [-1, 1]) {
    const top = new THREE.Vector3(0, -0.02, 0);
    const bot = new THREE.Vector3(sx * (spec.spreader.len / 2 - 0.12), beamY + spec.spreader.h / 2, 0);
    const mid = top.clone().add(bot).multiplyScalar(0.5);
    const len = top.distanceTo(bot);
    const rod = mesh(new THREE.CylinderGeometry(0.014, 0.014, len, 6), mat.rope, { castShadow: false });
    rod.name = '吊具吊索';
    rod.position.copy(mid);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bot.clone().sub(top).normalize());
    hoist.add(rod);
  }
  // 真空吸盘 ×8(沿横担等距,面朝 −Z 贴包面)+ 真空泵箱
  // 吸盘/吸盘座走 InstancedMesh(重复同样的 16 件,合并成 2 次 draw call;仍然随吊具一起动)
  const cupN = spec.spreader.cups;
  const cupInset = 0.14; // 首末吸盘距横担端头的内缩(避开吊索根部)
  const cupIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(spec.spreader.cupR, spec.spreader.cupR * 0.82, 0.05, 12),
    mat.cup, cupN
  );
  cupIM.name = '吸盘组';
  const neckIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.10, 8),
    mat.spreader, cupN
  );
  neckIM.name = '吸盘座组';
  const dx = new THREE.Object3D();
  for (let i = 0; i < cupN; i += 1) {
    const px = -spec.spreader.len / 2 + cupInset
      + ((spec.spreader.len - 2 * cupInset) / (cupN - 1 || 1)) * i;
    dx.position.set(px, beamY - spec.spreader.h / 2 + 0.01, -spec.cupLip + 0.03);
    dx.rotation.set(Math.PI / 2, 0, 0); // 轴线沿 Z
    dx.updateMatrix();
    cupIM.setMatrixAt(i, dx.matrix);
    dx.position.set(px, beamY - spec.spreader.h / 2 + 0.01, -spec.cupLip + 0.10);
    dx.updateMatrix();
    neckIM.setMatrixAt(i, dx.matrix);
  }
  cupIM.instanceMatrix.needsUpdate = true;
  neckIM.instanceMatrix.needsUpdate = true;
  cupIM.computeBoundingSphere();
  neckIM.computeBoundingSphere();
  hoist.add(cupIM, neckIM);
  const pump = mesh(new THREE.BoxGeometry(0.26, 0.18, 0.20), mat.hoist);
  pump.name = '真空泵箱';
  pump.position.set(spec.spreader.len / 2 - 0.30, beamY + 0.16, 0.10);
  hoist.add(pump);

  // ---------- ④ A 字周转架(落点;原片包不能竖着直接放地面) ----------
  const st = spec.stand;
  const stand = new THREE.Group();
  stand.name = '原片周转架';
  // 垫木 ×2 必须坐在**包底面**(厚 ±0.088)之下:放在 ±0.34 会整个跑到包外(改前错误,已订正为 ±0.10)
  for (const sz of [-1, 1]) {
    const sleeper = mesh(new THREE.BoxGeometry(st.w, st.sleepTop, 0.20), mat.stand, { receiveShadow: true });
    sleeper.name = '周转架垫木';
    sleeper.position.set(0, st.sleepTop / 2, sz * 0.10);
    stand.add(sleeper);
  }
  // 靠背柱沿包的靠放角倾斜:柱轴线必须落在「包背面 − 半柱宽 − 余量」上。
  // 坑:只按竖直包算 z(改前 postZ = −(0.088+0.045+0.01) = −0.143)时,倾角 8° 会把
  //   包背面在柱半高处又推前 0.156m → 柱子整根埋进包体(与 U-19-C 的 c6「柱埋进垛体」同病)。
  const stTan = Math.tan(st.lean);
  const postZ = -(0.088 + st.postW / 2 + 0.01) - (st.postH / 2 - st.sleepTop) * stTan;
  for (const sx of [-1, 1]) {
    const post = mesh(new THREE.BoxGeometry(st.postW, st.postH, st.postW), mat.stand);
    post.name = '周转架靠背柱';
    post.position.set(sx * (st.w / 2 - 0.12), st.postH / 2, postZ);
    post.rotation.x = -st.lean;
    stand.add(post);
  }
  const topBeam = mesh(new THREE.BoxGeometry(st.w, 0.08, 0.10), mat.stand);
  topBeam.name = '周转架顶梁';
  // 顶梁坐在靠背柱顶端(沿柱轴线向 −Z 再退 postH/2·tanθ)
  topBeam.position.set(0, st.postH - 0.04, postZ - (st.postH / 2) * stTan);
  topBeam.rotation.x = -st.lean;
  stand.add(topBeam);
  const stop = mesh(new THREE.BoxGeometry(st.w, st.stopH, 0.10), mat.stand);
  stop.name = '周转架前挡脚';
  stop.position.set(0, st.stopH / 2, 0.088 + 0.005 + 0.05); // 贴包前表面(+T/2)外侧
  stand.add(stop);
  stand.position.set(st.x, 0, st.z);
  root.add(stand);

  yardGroup.add(root);

  // ---------- ⑤ 节拍:源位姿取真实包位姿(底边中点 + 倾角),落点取周转架 ----------
  const src = { x: target.pose.x, z: target.pose.z, yBottom: target.pose.yBottom, tilt: target.pose.tilt };
  const dst = { x: st.x, z: st.z, yBottom: st.sleepTop, tilt: -st.lean };
  const plan = buildPlan(spec, src, dst);
  const unit = target.unit;
  const restoreParent = target.parent;
  const trolleyCenterY = spec.trolleyY + spec.trolleyH / 2;

  let t = 0;
  let attached = false;

  // 位姿写入(父组为堆场组时局部坐标 = 堆场局部坐标)
  function applyPose(u, pose) {
    u.position.set(pose.x, pose.yBottom, pose.z);
    u.rotation.set(pose.tilt, 0, 0);
  }

  function apply(s) {
    bridge.position.x = s.bridgeX;
    trolley.position.z = s.trolleyZ;
    hoist.position.y = s.hookY - trolleyCenterY;
    hoist.rotation.x = s.tilt;
    const len = Math.max(0.2, spec.trolleyY - s.hookY);
    rope.position.y = -spec.trolleyH / 2 - len / 2;
    rope.scale.y = len;
    if (s.loaded && !attached) {
      // 起吊:挂到吊具上(局部偏置 = 吊具→包底边中点),此后随吊具一起摆动
      hoist.attach(unit);
      unit.position.set(0, spec.packOriginY, spec.packOriginZ);
      unit.quaternion.identity();
      attached = true;
    } else if (!s.loaded && attached) {
      // 落包:腿 0 停在周转架,腿 1 逐位复原回原架槽(父组 + 局部矩阵)
      if (s.leg === 0) {
        yardGroup.attach(unit);
        applyPose(unit, dst);
      } else {
        restoreParent.attach(unit);
        unit.matrix.copy(target.local);
        unit.matrix.decompose(unit.position, unit.quaternion, unit.scale);
      }
      attached = false;
    }
  }

  const state = craneCycle(0, plan);
  apply(state);

  return {
    root,
    enabled: true,
    plan,
    spec,
    // update(dt):按仿真秒推进(与全局时钟体系一致)
    update(dt) {
      t += Number.isFinite(dt) ? dt : 0;
      apply(craneCycle(t, plan));
    },
    // seek(t):显式定位到相位(自动化取证用 —— headless 软渲染下等墙钟会读到"没在动")
    seek(tt) {
      t = Number.isFinite(tt) ? tt : 0;
      apply(craneCycle(t, plan));
    },
    snapshot() {
      const s = craneCycle(t, plan);
      return {
        enabled: true,
        t: +t.toFixed(3),
        period: +plan.period.toFixed(2),
        phase: +s.phase.toFixed(3),
        kind: s.kind,
        leg: s.leg,
        loaded: s.loaded,
        bridgeX: +s.bridgeX.toFixed(3),
        trolleyZ: +s.trolleyZ.toFixed(3),
        hookY: +s.hookY.toFixed(3),
        tilt: +s.tilt.toFixed(4),
        pack: { x: +s.pose.x.toFixed(3), z: +s.pose.z.toFixed(3), yBottom: +s.pose.yBottom.toFixed(3) },
        src, dst: { x: dst.x, z: dst.z, yBottom: dst.yBottom, tilt: dst.tilt },
        packName: target.name,
        attached,
        packAttachedTo: unit.parent ? unit.parent.name || '' : '',
        spec: {
          railZ: spec.railZ, railY: spec.railY, trolleyY: spec.trolleyY,
          carryBottom: spec.carryBottom, trial: spec.trial, ratedKg: spec.ratedKg,
          packMassKg: +spec.packMassKg.toFixed(1), ropeMin: spec.ropeMin, ropeMax: spec.ropeMax,
          travelX: spec.travelX, travelSpeed: spec.travelSpeed, trolleySpeed: spec.trolleySpeed, hoistSpeed: spec.hoistSpeed,
          transportHookSpeed: spec.trolleySpeed, stand: spec.stand,
        },
      };
    },
  };
}
