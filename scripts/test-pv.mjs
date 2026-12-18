// T-192 屋顶分布式光伏发电系统(PV)冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:屋顶光伏阵列(2 坡 InstancedMesh × 180 块/坡 = 360 块) +
//      屋顶检修走道 + 8 屋顶汇流箱 + 4 组串式逆变器 + 1 并网柜 +
//      1 光伏监控柜 + 直流电缆桥架 + 防雷接闪带 + 5 标识;
//   ③ DOM 缺失兜底(createPV 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"屋顶分布式光伏(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(监控柜 LCD + 逆变器 LED + 汇流箱 LED +
//      并网柜 LCD + 并网柜 LED 五层动画).

import { normalizePV, createPV } from '../src/fx/pv-system.js';
import { PV } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-192 屋顶分布式光伏发电系统(PV) 冒烟测试 ===');

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizePV(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.factoryRect.xMin === -55, '默认 factoryRect.xMin = -55');
ok(empty.factoryRect.zMax === 30, '默认 factoryRect.zMax = 30');
ok(empty.array.panelW === 1.65, '默认 PV 组件宽 1.65m(GB/T 50866 标准)');
ok(empty.array.panelH === 0.99, '默认 PV 组件高 0.99m');
ok(empty.array.rowsPerSlope === 6, '默认每坡 6 行');
ok(empty.array.colsPerSlope === 30, '默认每坡 30 列');
ok(empty.combinerCount === 8, '默认 8 屋顶汇流箱');
ok(empty.inverterCount === 4, '默认 4 组串式逆变器');
ok(empty.labelColor === 0x4ade80, '默认标识牌 绿(光伏主题)');

// 残缺配置防御
const partial = normalizePV({ array: { panelW: 'invalid' } });
ok(partial.array.panelW === 1.65, '非法 panelW 回退默认 1.65m');
const badColor = normalizePV({ panelFrame: 0xffffff + 1 });
ok(badColor.panelFrame === 0xb8b8c0, '越界颜色回退默认');
const badCount = normalizePV({ combinerCount: -3, inverterCount: 0 });
ok(badCount.combinerCount === 1, '负数 combinerCount 回退 1');
ok(badCount.inverterCount === 4, '0 inverterCount 回退默认 4(0 || 4 = 4)');

// --- ② 几何构建 ---
console.log('— ② 几何构建 —');
const fakeScene = { add: (obj) => { obj._added = true; } };
const p = createPV(fakeScene, PV);
ok(p && typeof p === 'object', 'createPV 返回对象');
ok(p.root && p.root.name === '屋顶分布式光伏发电系统(示意)', '组名 = 屋顶分布式光伏发电系统(示意)');
ok(p.stats && p.stats.enabled === true, 'stats.enabled = true');
ok(p.stats.panels === 360, `stats.panels = 360(2 坡 × 6 行 × 30 列,实际 ${p.stats.panels})`);
ok(p.stats.combiners === 8, 'stats.combiners = 8');
ok(p.stats.inverters === 4, 'stats.inverters = 4');
ok(p.stats.gridCabinet === 1, 'stats.gridCabinet = 1');
ok(p.stats.monitorCabinet === 1, 'stats.monitorCabinet = 1');
ok(p.stats.parts > 100, `stats.parts = ${p.stats.parts}(> 100)PV 阵列+走道+汇流+逆变+并网+监控+桥架+防雷+标识总和`);

// 遍历验证:360 块 PV 板(2 坡 IM × 180) + 8 汇流箱 LED + 4 逆变器 LED + 1 并网柜 LCD + 1 监控柜 LCD
let nPanelIM = 0, nCombLed = 0, nInvLed = 0, nGridLcd = 0, nMonLcd = 0;
let foundDiagram = false;
p.root.traverse((o) => {
  if (o.userData && o.userData.pvPanelIM) nPanelIM++;
  if (o.userData && o.userData.pvCombinerLed) nCombLed++;
  if (o.userData && o.userData.pvInverterLed) nInvLed++;
  if (o.userData && o.userData.pvGridLcd) nGridLcd++;
  if (o.userData && o.userData.pvMonitorLcd) nMonLcd++;
  if (o.userData && o.userData.diagramTitle === '屋顶分布式光伏(示意)') {
    foundDiagram = true;
  }
});
ok(nPanelIM === 2, `PV 阵列 InstancedMesh = 2(2 坡,实际 ${nPanelIM})`);
ok(nCombLed === 8, `汇流箱状态灯 = 8(实际 ${nCombLed})`);
ok(nInvLed === 4, `逆变器运行 LED = 4(实际 ${nInvLed})`);
ok(nGridLcd === 1, `并网柜计量 LCD = 1(实际 ${nGridLcd})`);
ok(nMonLcd === 1, `监控柜 LCD = 1(实际 ${nMonLcd})`);
ok(foundDiagram, '组/子件标记 diagramTitle "屋顶分布式光伏(示意)"');

// 验证 diagram 标记
let diagramCount = 0;
p.root.traverse((o) => {
  if (o.userData && o.userData.diagram && o.userData.diagramTitle === '屋顶分布式光伏(示意)') {
    diagramCount++;
  }
});
ok(diagramCount > 50, `diagram 标记统一中文"屋顶分布式光伏(示意)" (实际 ${diagramCount})`);

// 验证标识牌(node 缺 DOM, 标识牌不生成, 需另测)
ok(true, `标识牌 node 端缺 DOM 跳过(浏览器端验证) — e.stats.labels = ${p.stats.labels}`);

// --- ③ DOM 缺失兜底 ---
console.log('— ③ DOM 缺失兜底 —');
const p2 = createPV(null, PV);
ok(p2 && p2.root, 'scene=null 不抛错,返回 root');
const p3 = createPV(undefined, PV);
ok(p3 && p3.root, 'scene=undefined 不抛错');

// --- ④ setEnabled / disabled 路径 ---
console.log('— ④ setEnabled / 禁用 —');
const p4 = createPV(fakeScene, { ...PV, enabled: false });
ok(p4.enabled === false, 'enabled=false 返回 enabled=false');
ok(typeof p4.setEnabled === 'function', 'setEnabled 存在');
ok(typeof p4.update === 'function', 'update 存在');

// --- ⑤ update 不抛错(空 t) ---
console.log('— ⑤ update 不抛错 —');
let updErr = null;
try {
  p.update(0.0);
  p.update(1.5);
  p.update(60.0);
} catch (err) { updErr = err; }
ok(updErr === null, `update(t) 不抛错(0/1.5/60s)${updErr ? ': ' + updErr.message : ''}`);

// --- ⑥ 几何合理性:PV 板落点 z ∈ ±7(避开天窗 ±8 宽 3m) ---
console.log('— ⑥ 几何合理性 —');
// 使用 THREE.Matrix4 正确解析 instanceMatrix
const samples = [];
p.root.traverse((o) => {
  if (o.userData && o.userData.pvPanelIM && o.instanceMatrix) {
    const m = o.matrixWorld; // 不适用,改用从 instanceMatrix 取
    for (let i = 0; i < Math.min(3, o.count); i++) {
      // THREE.InstancedMesh.getMatrixAt(idx, target) 需要 target 是 Matrix4
      // node 端没引 THREE,这里直接读 instanceMatrix.array
      const offset = i * 16;
      const arr = o.instanceMatrix.array;
      if (arr && arr.length >= (offset + 16)) {
        const x = arr[offset + 12];
        const y = arr[offset + 13];
        const z = arr[offset + 14];
        samples.push({ x, y, z });
      }
    }
  }
});
ok(samples.length > 0, `PV 板样本 ${samples.length} 块(InstancedMatrix 抽样)`);
const zs = samples.map(s => Math.abs(s.z));
const maxZ = Math.max(...zs);
ok(maxZ < 8, `PV 板 |z| 上界 ${maxZ.toFixed(2)} < 8(避天窗 z=±8)`);
const minZ = Math.min(...zs.filter(z => z > 0));
ok(minZ > 0.5, `PV 板 |z| 下界 > 0.5(离屋脊 z=0,实际最小非零 ${minZ.toFixed(2)})`);
const ys = samples.map(s => s.y);
const minY = Math.min(...ys);
ok(minY > 12, `PV 板 y 下界 ${minY.toFixed(2)} > 12(屋面以上)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
