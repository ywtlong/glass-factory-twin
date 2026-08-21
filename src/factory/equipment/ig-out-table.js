// 中空玻璃输出固化台(T-101):自动打胶机输出端承接工位(输出 → 固化段)
// 组成:① 机身框架(侧板 + 端板 + 支腿,台面 = 打胶机台面等高 topY);
//      ② 输送辊道(橡胶辊 ×5,轴沿 Z,顶面 = topY,承接打胶完成玻璃);
//      ③ 东端到位挡块(安全警示黄,防玻璃滑落);
//      ④ 台上打胶完成中空玻璃(双层玻璃 + 边部密封胶条示意,随输出
//         节拍沿 X 缓慢往复);
//      ⑤ 固化缓存架(输出台东端:低矮钢架 + 平放中空玻璃 ×2 静置固化,
//         复刻真实中空线"打胶后水平静置固化"工艺);
//      ⑥ 电控柜(柜体 + 触控屏 + 三色信号灯,台南侧操作位)。
// 去品牌化:参考行业主流中空线输出/固化段通用形态,不含品牌标识。
// 关节(供 T-035 骨骼封装 / 巡检探针复用):
//      joints.rollers 辊道滚动(×5)、joints.glass 台上玻璃(沿 X 输出微动)、
//      joints.rack 固化缓存架(静止,固化语义;架上玻璃为架子对象)。
import * as THREE from 'three';
import { IGOUT } from '../../config/equipment-config.js';
import { createRollerInstanced } from './roller-helper.js'; // 性能优化

// ---------- 便捷:标准网格工厂(统一投射/接收阴影设置) ----------
function mesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.castShadow ?? true;
  m.receiveShadow = opts.receiveShadow ?? false;
  return m;
}

// ---------- 材质 ----------
function createMaterials() {
  const u = IGOUT;
  return {
    body: new THREE.MeshStandardMaterial({ color: u.frame.body, metalness: 0.55, roughness: 0.5 }),
    leg: new THREE.MeshStandardMaterial({ color: u.frame.leg, metalness: 0.6, roughness: 0.45 }),
    roller: new THREE.MeshStandardMaterial({ color: u.conveyor.roller, metalness: 0.1, roughness: 0.85 }),
    stop: new THREE.MeshStandardMaterial({ color: u.stop.color, metalness: 0.4, roughness: 0.55 }),
    glass: new THREE.MeshStandardMaterial({
      color: u.glass.color,
      transparent: true,
      opacity: 0.55,
      metalness: 0.05,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    seal: new THREE.MeshStandardMaterial({ color: u.glass.seal, metalness: 0.1, roughness: 0.8 }),
    rackBeam: new THREE.MeshStandardMaterial({ color: u.rack.beam, metalness: 0.55, roughness: 0.5 }),
    pad: new THREE.MeshStandardMaterial({ color: u.rack.pad, metalness: 0.1, roughness: 0.85 }),
    panel: new THREE.MeshStandardMaterial({ color: u.cabinet.color, metalness: 0.4, roughness: 0.5 }),
    screen: new THREE.MeshStandardMaterial({ color: u.cabinet.screen, emissive: 0x2c5f8a, emissiveIntensity: 0.5, roughness: 0.4 }),
    // T-146 库位状态指示灯材质(每库位 1 灯 + WMS 看板,空库位暗灰默认)
    slotLedMat: new THREE.MeshStandardMaterial({
      color: u.slot.ledColors.empty, emissive: u.slot.ledColors.empty,
      emissiveIntensity: u.slot.ledIntensity.off, roughness: 0.4,
    }),
    slotNumMat: new THREE.MeshStandardMaterial({
      color: u.slot.numPlateColor, metalness: 0.2, roughness: 0.6,
    }),
    statusBoardMat: new THREE.MeshStandardMaterial({ color: u.statusBoard.color, metalness: 0.55, roughness: 0.5 }),
    statusBoardScreenMat: new THREE.MeshStandardMaterial({
      color: u.statusBoard.screen, emissive: u.statusBoard.screenLit,
      emissiveIntensity: 0.6, roughness: 0.4,
    }),
  };
}

// ---------- T-146 辅助:库位号铭牌纹理(CanvasTexture 01~06)----------
function makeNumPlateTexture(num) {
  const W = 192, H = 96;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#16202a';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#3fd0c9';
  g.lineWidth = 3;
  g.strokeRect(2, 2, W - 4, H - 4);
  g.fillStyle = '#bfd8ea';
  g.font = 'bold 56px Consolas, Menlo, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num).padStart(2, '0'), W / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------- T-146 辅助:WMS 看板计数屏纹理(已固化 N/6,6 库位小色块状态) ----------
//   入参 readyN:已就绪库位数;curingN:固化中库位数;slots:6 元素 slots 状态数组
//   输出:CanvasTexture,主循环每帧按 slots 状态重绘 6 小色块 + 计数
export function makeCureStatusTexture(readyN, curingN, slots) {
  const W = 256, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#0c2e3d';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#3fd0c9';
  g.font = 'bold 18px Consolas, Menlo, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('WMS · 固化库位', 8, 8);
  g.font = 'bold 64px Consolas, Menlo, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`${readyN} / 6`, W / 2, H / 2 + 10);
  // 6 个库位小色块(底部一行,与 6 库位一一对应,色=状态)
  const STATUS_COLORS = ['#4a5360', '#e0b53a', '#2fae5e']; // empty/curing/ready
  const cellW = 28, cellH = 14, baseX = 28, baseY = H - 22;
  for (let i = 0; i < 6; i++) {
    const status = (slots && slots[i] && Number.isInteger(slots[i].status)) ? slots[i].status : 0;
    g.fillStyle = STATUS_COLORS[status] || STATUS_COLORS[0];
    g.fillRect(baseX + i * (cellW + 6), baseY, cellW, cellH);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// T-146 旧 makeStatusBoardTexture 包装(保持默认初值兼容,内部转调 makeCureStatusTexture)
function makeStatusBoardTexture(curedN) {
  return makeCureStatusTexture(curedN, 0, null);
}

// ---------- 中空玻璃单元(双层 + 边部密封胶条)----------
function addIgUnit(group, mats, len, wid, baseY, name) {
  // 双层玻璃:上/下两片薄片 + 中空层 + 四边密封胶条(二道密封示意)
  const u = IGOUT;
  const g = new THREE.Group();
  g.name = name || '中空玻璃单元';

  const paneT = u.glass.paneT;
  const airGap = u.glass.airGap;
  const sealW = u.glass.sealW;
  const totalT = paneT * 2 + airGap; // 单元总厚
  const halfT = totalT / 2;

  // 下玻璃片
  const pane = (y) => mesh(new THREE.BoxGeometry(len, paneT, wid), mats.glass, { receiveShadow: true });
  const lo = pane(-halfT + paneT / 2);
  lo.position.y = baseY - halfT + paneT / 2;
  g.add(lo);
  // 上玻璃片
  const hi = pane(halfT - paneT / 2);
  hi.position.y = baseY + halfT - paneT / 2;
  g.add(hi);
  // 四边密封胶条(上下片之间,边部封胶示意:沿长边 ×2 + 沿短边 ×2)
  const seal = (w, d, dy) => mesh(new THREE.BoxGeometry(w, totalT, d), mats.seal);
  const s1 = seal(len, sealW, 0); // 长边 ×2(Z 向两端)
  s1.position.set(0, baseY, (wid - sealW) / 2);
  g.add(s1);
  const s2 = s1.clone();
  s2.position.z = -(wid - sealW) / 2;
  g.add(s2);
  const s3 = seal(sealW, wid, 0); // 短边 ×2(X 向两端)
  s3.position.set((len - sealW) / 2, baseY, 0);
  g.add(s3);
  const s4 = s3.clone();
  s4.position.x = -(len - sealW) / 2;
  g.add(s4);
  return g;
}

// ---------- ① 机身框架(侧板 + 端板 + 支腿)----------
function addFrame(group, mats) {
  const f = IGOUT.frame;
  const g = new THREE.Group();
  g.name = '输出台机身';

  const sideH = 0.5; // 侧板高(顶面 = topY)
  const sideTop = f.topY - sideH / 2;
  // 两侧长侧板(沿 X,围出台面槽)
  for (const s of [-1, 1]) {
    const side = mesh(new THREE.BoxGeometry(f.len, sideH, 0.08), mats.body, { receiveShadow: true });
    side.position.set(0, sideTop, s * (f.wid / 2 - 0.04));
    g.add(side);
  }
  // 两端短端板(沿 Z,仅下部小段,让位辊道)
  for (const s of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.08, 0.3, f.wid), mats.body, { receiveShadow: true });
    end.position.set(s * (f.len / 2 - 0.04), f.topY - 0.3 / 2 - 0.08, 0);
    g.add(end);
  }
  // 支腿 ×4(角位)
  const legH = f.topY - sideH; // 支腿从侧板下沿到地坪
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.1, legH, 0.1), mats.leg);
      leg.position.set(sx * (f.len / 2 - 0.3), legH / 2, sz * (f.wid / 2 - 0.35));
      g.add(leg);
    }
  }
  // 底部横撑(两段,防倾覆)
  for (const sx of [-1, 1]) {
    const brace = mesh(new THREE.BoxGeometry(f.len - 0.5, 0.08, 0.08), mats.leg);
    brace.position.set(0, 0.15, sx * 0.6);
    g.add(brace);
  }
  group.add(g);
}

// ---------- ② 输送辊道(InstancedMesh:5 根橡胶辊合 1 mesh,同步滚动) ----------
// 性能:5 根同型 CylinderGeometry 共享,主循环 im.rotation.y = t * speed(轴 Z → 绕 Y 转 = 滚动)
function addRollers(group, mats) {
  const c = IGOUT.conveyor;
  const f = IGOUT.frame;
  const g = new THREE.Group();
  g.name = '输送辊道(InstancedMesh)';
  const im = createRollerInstanced({
    r: c.rollerR, len: c.rollerLen, count: c.rollerCount,
    gap: c.rollerGap, start: c.rollerStart,
    topY: f.topY, axis: 'z', mat: mats.roller, segments: 14,
  });
  g.add(im);
  group.add(g);
  return im; // joints.rollers = im(替代原命名收集)
}

// ---------- ③ 东端到位挡块(安全警示黄)----------
function addStop(group, mats) {
  const f = IGOUT.frame;
  const s = IGOUT.stop;
  const g = new THREE.Group();
  g.name = '到位挡块';
  const block = mesh(new THREE.BoxGeometry(s.w, s.h, s.d), mats.stop, { receiveShadow: true });
  block.position.set(f.len / 2 - s.w / 2 - 0.02, f.topY + s.h / 2, 0);
  g.add(block);
  group.add(g);
}

// ---------- ⑤ 立体固化架(T-146 升级:3 层 × 2 库位 = 6 库位 + 状态灯 + 库位号) ----------
// 真实工艺:中空玻璃打胶后须逐片隔开静置固化(每垛 ≤6 块),
// 实用新型专利《中空玻璃固化存放架》= 主架 + 支撑柱 + 角钢 + 存放槽(竖向水平放置),
// 胶体固化分三阶段:初固化 2~4h 表干 / 基本固化 24h / 后固化 7~28d。
// 形态:4 立柱 + 3 层板(每层 2 库位并排)+ 每库位 1 状态指示灯
//      + 库位号铭牌(01~06)+ 库位橡胶垫块(每库位 4 个等边立方体,
//      符合"每块之间必须均匀放置四个等边立方体垫块"工艺);
//   库位尺寸:长 0.6 × 宽 0.7 × 厚 0.04m(平放中空玻璃),层间 0.5m 间隔,
//   架高 1.6m;架西缘贴台东端 0.45m(人工搬运操作位),架东缘
//   -16.5 < -14 区域东端(不越线);落位同 rack.x = +2.6 相对台中心。
function addRack(group, mats) {
  const u = IGOUT;
  const r = u.rack;
  const s = u.slot;
  const g = new THREE.Group();
  g.name = '固化缓存架';
  g.position.set(r.x, 0, 0);

  const levels = r.levels; // 3
  const cols = r.colsPerLevel; // 2
  const totalH = r.h; // 1.6
  const shelfGap = r.shelfGap; // 0.5
  const shelfT = r.shelfT; // 0.04
  // 首层层板 Y(架腿底 0 → 距架腿底 0.45m 第一层)
  const firstShelfY = 0.45;
  // 顶层顶部小封板(同 firstShelfY + (levels-1)*shelfGap + shelfT/2)
  const topY = firstShelfY + (levels - 1) * shelfGap + shelfT;

  // 4 立柱(主架腿,贯通 0..totalH)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = mesh(new THREE.BoxGeometry(0.08, totalH, 0.08), mats.leg);
      leg.position.set(sx * (r.w / 2 - 0.12), totalH / 2, sz * (r.d / 2 - 0.12));
      g.add(leg);
    }
  }
  // 架顶小封板(顶层库位上方,挡玻璃)
  for (const sz of [-1, 1]) {
    const topBeam = mesh(new THREE.BoxGeometry(r.w + r.shelfOverhang * 2, shelfT, 0.08), mats.rackBeam);
    topBeam.position.set(0, topY, sz * (r.d / 2 - 0.05));
    g.add(topBeam);
  }
  // 4 立柱顶封板连系梁(沿 X)
  for (const sx of [-1, 1]) {
    const beam = mesh(new THREE.BoxGeometry(0.08, shelfT, r.d + 0.08), mats.rackBeam);
    beam.position.set(sx * (r.w / 2 - 0.12), topY, 0);
    g.add(beam);
  }

  // 关节:6 库位 + 库位号铭牌 + 状态灯
  const slots = [];

  // 逐层铺:每层 1 块层板(沿 Z 满铺 + 沿 X 满铺) + 2 库位
  for (let lv = 0; lv < levels; lv++) {
    const shelfY = firstShelfY + lv * shelfGap; // 层板上沿 Y
    // 层板(沿 X 满架宽 + 沿 Z 满架深,上托库位玻璃)
    const shelf = mesh(
      new THREE.BoxGeometry(r.w + r.shelfOverhang * 2, shelfT, r.d + r.shelfOverhang * 2),
      mats.rackBeam, { receiveShadow: true }
    );
    shelf.position.set(0, shelfY - shelfT / 2, 0);
    g.add(shelf);

    // 每层 2 库位(沿 X 排列,X 偏移 ±slotWid/2 - 0.05)
    for (let ci = 0; ci < cols; ci++) {
      const slotIdx = lv * cols + ci; // 0..5
      const xOff = (ci - (cols - 1) / 2) * (r.slotWid + 0.12); // 两列间隔 12cm
      const cx = xOff; // 库位中心 X(相对架中心)
      const cz = 0; // 库位居中于架深
      const baseY = shelfY + 0.005; // 玻璃放于层板上,baseY = 库位玻璃底

      // 库位玻璃(随状态机空/固化/就绪,默认空 = scale=0 隐藏)
      const unit = addIgUnit(g, mats, r.slotLen, r.slotWid, baseY + r.slotThick / 2, `库位${slotIdx + 1}玻璃`);
      unit.position.set(cx, 0, cz);
      unit.name = `库位${slotIdx + 1}玻璃`;
      unit.scale.set(0, 0, 0); // 默认空库位隐藏
      g.add(unit);

      // 库位橡胶垫块(每库位 4 个均布等边立方体,贴层板上沿)
      const padY = shelfY + r.padSize / 2 + 0.001;
      for (const [px, pz] of [
        [-r.slotLen / 2 + r.padSize / 2, -r.slotWid / 2 + r.padSize / 2],
        [r.slotLen / 2 - r.padSize / 2, -r.slotWid / 2 + r.padSize / 2],
        [-r.slotLen / 2 + r.padSize / 2, r.slotWid / 2 - r.padSize / 2],
        [r.slotLen / 2 - r.padSize / 2, r.slotWid / 2 - r.padSize / 2],
      ]) {
        const pad = mesh(new THREE.BoxGeometry(r.padSize, r.padSize, r.padSize), mats.pad);
        pad.position.set(cx + px, padY, cz + pz);
        g.add(pad);
      }

      // 库位状态指示灯(贴库位北侧角位,短柱发光)
      const led = mesh(
        new THREE.CylinderGeometry(s.ledR, s.ledR, s.ledH, 12),
        mats.slotLedMat
      );
      led.position.set(cx + r.slotLen / 2 + 0.04, shelfY + 0.04, cz - r.slotWid / 2 - 0.04);
      led.name = `库位${slotIdx + 1}状态灯`;
      g.add(led);

      // 库位号铭牌(库位前缘 Z+ 端,01~06 标签)
      const numTex = makeNumPlateTexture(slotIdx + 1);
      const numMatPlate = new THREE.MeshStandardMaterial({
        map: numTex, color: 0xffffff, metalness: 0.2, roughness: 0.5,
      });
      const numPlate = mesh(
        new THREE.BoxGeometry(s.numPlateW, s.numPlateH, 0.005),
        numMatPlate
      );
      numPlate.position.set(cx, shelfY + 0.005, cz + r.slotWid / 2 + 0.025);
      numPlate.name = `库位${slotIdx + 1}铭牌`;
      g.add(numPlate);

      slots.push({
        unit, // 库位玻璃(随状态机 scale 0/1)
        led, // 状态指示灯(emissiveIntensity 随状态)
        numPlate, // 库位号铭牌
        shelf, // 所在层板(只读,便于检查层位)
        idx: slotIdx, // 库位编号 0..5
        level: lv, // 层号 0..2
        col: ci, // 列号 0..1
        cx, cz, baseY, // 库位中心坐标(相对架)
        def: {
          // 配置契约字段(供纯函数/探针)
          level: lv, col: ci, idx: slotIdx,
          x: cx, z: cz, y: baseY,
          name: `库位${slotIdx + 1}`,
        },
      });
    }
  }

  g.userData.slots = slots; // 备份
  group.add(g);

  // ---- WMS 库位状态看板(架北侧,已固化 N/6 计数 LED 屏)----
  const sb = u.statusBoard;
  const sbGroup = new THREE.Group();
  sbGroup.name = 'WMS库位状态看板';
  const sbBody = mesh(
    new THREE.BoxGeometry(sb.w, sb.h, sb.d),
    mats.statusBoardMat
  );
  sbBody.position.set(0, sb.h / 2 + 0.2, -r.d / 2 - 0.15);
  sbGroup.add(sbBody);
  // 屏(柜正面朝 -Z 参观侧,稍凸出柜面)
  const screenTex0 = makeStatusBoardTexture(0);
  const sbScreenMat = new THREE.MeshStandardMaterial({
    map: screenTex0, color: 0xffffff,
    emissive: sb.screenLit, emissiveIntensity: 0.7, roughness: 0.35,
  });
  const sbScreen = mesh(
    new THREE.PlaneGeometry(sb.w * 0.85, sb.h * 0.65),
    sbScreenMat
  );
  sbScreen.position.set(0, sb.h / 2 + 0.22, -r.d / 2 - 0.15 - sb.d / 2 - 0.001);
  sbGroup.name = 'WMS库位状态看板';
  sbGroup.add(sbScreen);
  g.add(sbGroup);
}

// ---------- ⑥ 电控柜 ----------
function addCabinet(group, mats) {
  const c = IGOUT.cabinet;
  const g = new THREE.Group();
  g.name = '电控柜';
  const body = mesh(new THREE.BoxGeometry(c.w, c.h, c.d), mats.panel, { receiveShadow: true });
  body.position.set(c.x, c.h / 2, c.z);
  g.add(body);
  // 触控屏(柜正面朝台侧)
  const screen = mesh(new THREE.BoxGeometry(0.3, 0.22, 0.02), mats.screen);
  screen.position.set(c.x + 0.02, c.h * 0.62, c.z + c.d / 2 + 0.01);
  g.add(screen);
  // 三色信号灯(柜顶)
  for (let i = 0; i < 3; i++) {
    const lamp = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: c.tower[i], emissive: c.tower[i], emissiveIntensity: 0.6, roughness: 0.3 }));
    lamp.position.set(c.x - 0.1 + i * 0.1, c.h + 0.04, c.z);
    g.add(lamp);
  }
  group.add(g);
}

// ---------- 主构建:createIgOutTable(scene) ----------
export function createIgOutTable(scene) {
  const group = new THREE.Group();
  group.name = '中空玻璃输出固化台';
  const mats = createMaterials();

  addFrame(group, mats);
  const rollersIM = addRollers(group, mats);
  addStop(group, mats);
  addRack(group, mats);
  addCabinet(group, mats);

  // ④ 台上打胶完成中空玻璃(随输出节拍沿 X 往复,挂台中心)
  const f = IGOUT.frame;
  const gl = IGOUT.glass;
  const gGlass = addIgUnit(group, mats, gl.len, gl.wid, f.topY + gl.paneT, '输出玻璃');
  gGlass.position.x = 0;
  gGlass.name = '输出玻璃';
  group.add(gGlass); // 输出玻璃挂入输出台组(T-101 修复:此前未 add,玻璃悬空不可见)

  // T-101 修复:应用配置落位(打胶机东侧 x=-22.1,z=26,工艺流向沿 X 向东承接)
  group.position.set(IGOUT.pos.x, 0, IGOUT.pos.z);
  if (IGOUT.pos.ry) group.rotation.y = IGOUT.pos.ry;

  scene.add(group);

  // 关节(供骨骼封装 / 动画驱动 / 探针)
  const joints = {};
  joints.rollers = rollersIM; // 单个 InstancedMesh
  joints.glass = gGlass;
  // 固化架(含架上 6 库位 + 状态灯 + 铭牌 + WMS 看板)
  let rack = null;
  group.traverse((o) => {
    if (o.name === '固化缓存架') rack = o;
  });
  joints.rack = rack;
  // T-146:6 库位关节 + WMS 看板
  joints.slots = rack && rack.userData && rack.userData.slots ? rack.userData.slots : [];
  let statusBoard = null;
  let statusScreen = null;
  group.traverse((o) => {
    if (o.name === 'WMS库位状态看板') statusBoard = o;
  });
  // 屏(看板组的子节点)—— 取组内第一个 PlaneGeometry
  if (statusBoard) {
    statusBoard.traverse((o) => {
      if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry') statusScreen = o;
    });
  }
  joints.statusBoard = statusBoard;
  joints.statusScreen = statusScreen;

  return { root: group, joints, scene };
}
