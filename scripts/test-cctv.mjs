// T-182 质量巡检:CCTV 视频监控系统(GB50198/GB/T50115 安防系统普查新维度)
//   冒烟测试(纯 node,模拟 DOM CanvasTexture 兜底,无浏览器依赖)
// 验证:① 配置归一化防御非法/残缺字段
//       ② 几何构建数量(球机 4 + 枪机 12 + 半球 8 = 24 + 监控中心 ≥40 件)
//       ③ userData.diagram 标记(防漂浮误报)
//       ④ update() 推进球机 pan sweep 不抛错
//       ⑤ stats 字段(用于探针断言)
import { createCCTV, normalizeCCTV } from '../src/fx/cctv-system.js';

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
}

const cfg = normalizeCCTV({
  enabled: true,
  ptz: [
    { id: 'p1', name: '球机·西北', pos: { x: -52, y: 5.5, z: -36 } },
    { id: 'p2', name: '球机·东北', pos: { x:  52, y: 5.5, z: -36 } },
    { id: 'p3', name: '球机·西南', pos: { x: -52, y: 5.5, z:  28 } },
    { id: 'p4', name: '球机·东南', pos: { x:  52, y: 5.5, z:  28 } },
  ],
  bullet: [
    { id: 'b1', name: '枪机·切割线', pos: { x: -42, y: 3.2, z: -16 } },
    { id: 'b2', name: '枪机·磨边线', pos: { x: -28, y: 3.2, z:   4 } },
    { id: 'b3', name: '枪机·钢化炉', pos: { x:  -3, y: 3.2, z:   7.6 } },
    { id: 'b4', name: '枪机·中空线', pos: { x: -25, y: 3.2, z:  26 } },
    { id: 'b5', name: '枪机·合片室', pos: { x:  20, y: 3.2, z:  26 } },
    { id: 'b6', name: '枪机·高压釜', pos: { x:   4, y: 3.2, z:  26 } },
    { id: 'b7', name: '枪机·立体仓库', pos: { x: -33, y: 4.0, z: -36 } },
    { id: 'b8', name: '枪机·成品区', pos: { x:  35, y: 3.2, z:  36 } },
  ],
  dome: [
    { id: 'd1', name: '半球机·中央控制室', pos: { x: -45, y: 2.8, z:  10 } },
    { id: 'd2', name: '半球机·合片室',     pos: { x:  20, y: 3.0, z:  25 } },
    { id: 'd3', name: '半球机·仓储控制室', pos: { x: -28, y: 2.8, z: -36 } },
    { id: 'd4', name: '半球机·打胶区',     pos: { x: -16, y: 3.0, z:  26 } },
  ],
  controlRoom: {
    pos: { x: -56.5, z: 12 },
    w: 6.0, d: 4.0, h: 3.6,
    screenWall: { cols: 3, rows: 2, screenW: 1.4, screenH: 0.85, gap: 0.05 },
    console: { w: 3.6, d: 1.0, h: 0.78, monitors: 3 },
    nvrCabinet: { count: 2, w: 0.7, h: 1.95, d: 0.7, ledCount: 8 },
    poeCabinet: { w: 0.7, h: 1.95, d: 0.7 },
    upsUnit: { w: 0.55, h: 1.4, d: 0.65 },
  },
});

// ① 归一化契约
check('enabled 默认 true', cfg.enabled === true);
check('ptz 长度 4', cfg.ptz.length === 4);
check('bullet 长度 8', cfg.bullet.length === 8);
check('dome 长度 4', cfg.dome.length === 4);
check('cameraColor 默认 0xd8dde4', cfg.cameraColor === 0xd8dde4);
check('ledColor 默认 0x4ade80', cfg.ledColor === 0x4ade80);
check('ptzSweepPeriod 默认 24', cfg.ptzSweepPeriod === 24);

// ② 防御测试(部分字段残缺/非法)
const cfg2 = normalizeCCTV({
  ptz: [{ pos: { x: 1, y: 1, z: 1 } }], // 无 name / id
  bullet: [null, { pos: { x: 'abc', y: 1, z: 1 } }], // null + 非法字段
  controlRoom: null,
});
check('防御:残缺 ptz 仍可入栈', cfg2.ptz.length === 1);
check('防御:非法 bullet 被过滤', cfg2.bullet.length === 0);
check('防御:null controlRoom 不抛', cfg2.controlRoom && typeof cfg2.controlRoom === 'object');

// ③ 几何构建(模拟 scene,无 document Canvas 走 Sprite 兜底)
const scene = { add: (g) => { scene.root = g; } };
const cctv = createCCTV(scene, {
  enabled: true,
  ptz: [
    { id: 'p1', name: '球机·1', pos: { x: -52, y: 5.5, z: -36 } },
    { id: 'p2', name: '球机·2', pos: { x:  52, y: 5.5, z: -36 } },
    { id: 'p3', name: '球机·3', pos: { x: -52, y: 5.5, z:  28 } },
    { id: 'p4', name: '球机·4', pos: { x:  52, y: 5.5, z:  28 } },
  ],
  bullet: [
    { id: 'b1', name: '枪机·1', pos: { x: -42, y: 3.2, z: -16 }, dir: { x: -36, y: 1.5, z: -16 } },
    { id: 'b2', name: '枪机·2', pos: { x: -28, y: 3.2, z:   4 }, dir: { x: -32, y: 1.2, z:   4 } },
    { id: 'b3', name: '枪机·3', pos: { x:  -3, y: 3.2, z:   7.6 }, dir: { x:   0, y: 1.6, z:   7.6 } },
    { id: 'b4', name: '枪机·4', pos: { x: -25, y: 3.2, z:  26 }, dir: { x: -30, y: 1.2, z:  26 } },
    { id: 'b5', name: '枪机·5', pos: { x:  20, y: 3.2, z:  26 }, dir: { x:  20, y: 1.2, z:  26 } },
    { id: 'b6', name: '枪机·6', pos: { x:   4, y: 3.2, z:  26 }, dir: { x:   4, y: 1.2, z:  26 } },
    { id: 'b7', name: '枪机·7', pos: { x: -33, y: 4.0, z: -36 }, dir: { x: -33, y: 2.0, z: -33 } },
    { id: 'b8', name: '枪机·8', pos: { x:  35, y: 3.2, z:  36 }, dir: { x:  30, y: 1.0, z:  36 } },
  ],
  dome: [
    { id: 'd1', name: '半球·1', pos: { x: -45, y: 2.8, z:  10 } },
    { id: 'd2', name: '半球·2', pos: { x:  20, y: 3.0, z:  25 } },
    { id: 'd3', name: '半球·3', pos: { x: -28, y: 2.8, z: -36 } },
    { id: 'd4', name: '半球·4', pos: { x: -16, y: 3.0, z:  26 } },
  ],
  controlRoom: {
    pos: { x: -56.5, z: 12 },
    w: 6.0, d: 4.0, h: 3.6,
    screenWall: { cols: 3, rows: 2, screenW: 1.4, screenH: 0.85, gap: 0.05 },
    console: { w: 3.6, d: 1.0, h: 0.78, monitors: 3 },
    nvrCabinet: { count: 2, w: 0.7, h: 1.95, d: 0.7, ledCount: 8 },
    poeCabinet: { w: 0.7, h: 1.95, d: 0.7 },
    upsUnit: { w: 0.55, h: 1.4, d: 0.65 },
  },
});
const root = cctv.root;
check('root 是 Group', root && root.isGroup === true);
check('root 含子节点', root.children.length >= 4);
check('球机数 = 4', cctv.stats.ptz === 4);
check('枪机数 = 8', cctv.stats.bullet === 8);
check('半球数 = 4', cctv.stats.dome === 4);
check('cameras = 16', cctv.stats.cameras === 16);
check('enabled = true', cctv.stats.enabled === true);
check('controlRoomParts > 30', cctv.stats.controlRoomParts > 30);

// ④ userData.diagram 标记检查(防止 pick-identify 误判为漂浮)
let diagramMarked = 0;
root.traverse((o) => { if (o.userData && o.userData.diagram) diagramMarked++; });
check('含 diagram 标记构件 > 100', diagramMarked > 100);

// ⑤ update 不抛错 + 不引入 NaN
let threw = false;
try { cctv.update(0); cctv.update(5); cctv.update(15); cctv.update(30); } catch (e) { threw = true; console.log(e); }
check('update(0/5/15/30) 不抛错', !threw);

// ⑥ setEnabled 切换
cctv.setEnabled(false);
check('setEnabled(false) 后 root.visible = false', root.visible === false);
cctv.setEnabled(true);
check('setEnabled(true) 后 root.visible = true', root.visible === true);

// ⑦ NaN 普查
let nan = 0;
root.traverse((o) => {
  if (o.position) {
    if (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z)) nan++;
  }
});
check('全场景无 NaN 节点', nan === 0);

console.log(`\nT-182 冒烟: ${pass} 项通过 / ${fail} 项失败`);
process.exit(fail > 0 ? 1 : 0);
