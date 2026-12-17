// 第 5 轮守卫(2026-12-17):磨边联线自动下片台 A 型玻璃架 托垫 → 聚氨酯滚棒(MP-12 口径)
// 背景:EDGEDOWN.rack 旧实现只有一块平板托垫(顶梁下 y=r.h-0.08=2.12,高于玻璃顶 1.68 悬空)
//   且无底承;同厂 DOWNTABLE.rack 已于 MP-12 升级聚氨酯滚棒。本轮以同规格滚棒补齐,
//   并按玻璃倾斜变换反算滚棒中心,保证「靠放面滚棒表面贴玻璃底面、底承滚棒顶托下缘」。
// 用法:node scripts/test-edgedown-rack.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { EDGEDOWN, DOWNTABLE } from '../src/config/equipment-config.js';
import { rackRollerLayout, createEdgeDown } from '../src/factory/equipment/edge-down.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① 配置:滚棒规格与 DOWNTABLE MP-12 逐项一致(同规格料防漂移)');
{
  const a = EDGEDOWN.rack.roller;
  const d = DOWNTABLE.rack.roller;
  ok(!!a && !!d, '两机均声明 rack.roller');
  const keys = [...new Set([...Object.keys(a || {}), ...Object.keys(d || {})])].sort();
  const diff = keys.filter((k) => a[k] !== d[k]);
  ok(diff.length === 0, `键名/取值逐项一致(${keys.length} 键,差异 ${JSON.stringify(diff)})`);
  ok(a.backN >= 2 && a.baseN >= 3, `靠放面 ${a.backN} 根 / 底承 ${a.baseN} 根`);
  ok(a.backR > 0 && a.baseR > 0 && a.backR > a.baseR, `靠放面滚棒粗于底承(${a.backR} > ${a.baseR})`);
  const sh = EDGEDOWN.rack.sheet;
  ok(sh && sh.len > sh.t && sh.h > sh.len, `玻璃几何声明齐备(${sh.len}×${sh.h}×${sh.t})`);
  ok(a.backLen <= sh.len - 0.04, `靠放面滚棒长 ${a.backLen} ≤ 单片玻璃长-0.04(${sh.len - 0.04})`);
  ok((a.baseN - 1) * a.baseGap < EDGEDOWN.rack.w * 0.8, `底承排布跨距 ${(a.baseN - 1) * a.baseGap} < 架宽 80%`);
}

console.log('② rackRollerLayout:靠放面滚棒贴玻璃底面(独立法向距离 oracle)');
{
  const r = EDGEDOWN.rack;
  const rl = r.roller;
  const sh = r.sheet;
  const L = r.lean;
  const c = Math.cos(L);
  const s = Math.sin(L);
  // 独立 oracle:玻璃底面(局部 +z 面)过点 q0,法向 n = (0,-sinL,cosL)
  const n = { y: -s, z: c };
  const q0 = { y: sh.y - (sh.t / 2) * s, z: r.z - sh.zOff + (sh.t / 2) * c };
  const lay = rackRollerLayout(r);
  ok(lay.back.length === rl.backN, `靠放面滚棒数 = ${rl.backN}(${lay.back.length})`);
  let maxErr = 0;
  for (const p of lay.back) {
    const dist = (p.y - q0.y) * n.y + (p.z - q0.z) * n.z;
    maxErr = Math.max(maxErr, Math.abs(dist - rl.backR));
  }
  ok(maxErr < 1e-9, `每根滚棒表面到玻璃底面的法向距离 = backR(最大偏差 ${maxErr.toExponential(2)} m)`);
  // 单调 & 间距 = backGap 沿斜面投影到 y
  let mono = true;
  for (let i = 1; i < lay.back.length; i++) {
    if (!(lay.back[i].y > lay.back[i - 1].y)) mono = false;
    if (!near(lay.back[i].y - lay.back[i - 1].y, rl.backGap * c, 1e-9)) mono = false;
  }
  ok(mono, `沿斜面等距排布(Δy = backGap·cos(lean) = ${(rl.backGap * c).toFixed(4)})`);
  ok(lay.back.every((p) => p.x === r.x), '滚棒轴心 x 与架中心一致');
  const allAbove = lay.back.every((p) => Math.abs(p.yl) < sh.h / 2 - rl.backR);
  ok(allAbove, `全部滚棒接触点落在玻璃高度内(|yl| < h/2 - backR)`);
  ok(lay.back.every((p) => p.z > r.z - sh.zOff), '滚棒中心位于玻璃底面外侧(南侧下方,真实托住而非穿模)');
  // 构造输入变异:改 lean=0 → 法向变为 (0,1),滚棒 y 应 = sheet.y+yl 且 z = zSheet+t/2+R
  const flat = rackRollerLayout({ ...r, lean: 0, roller: { ...rl, backR: 0.05 } });
  const d0 = Math.abs((flat.back[0].y - sh.y - flat.back[0].yl) - 0) + Math.abs(flat.back[0].z - (r.z - sh.zOff + sh.t / 2 + 0.05));
  ok(d0 < 1e-9, `构造输入(lean=0,backR=0.05)响应正确(偏差 ${d0.toExponential(2)})`);
}

console.log('③ rackRollerLayout:底承滚棒/托梁托玻璃下缘(独立 oracle)');
{
  const r = EDGEDOWN.rack;
  const rl = r.roller;
  const sh = r.sheet;
  const c = Math.cos(r.lean);
  const s = Math.sin(r.lean);
  const lay = rackRollerLayout(r);
  const cy = sh.y - (sh.h / 2) * c + (sh.t / 2) * s;
  const cz = r.z - sh.zOff - (sh.h / 2) * s - (sh.t / 2) * c;
  ok(lay.base.length === rl.baseN, `底承滚棒数 = ${rl.baseN}(${lay.base.length})`);
  ok(near(lay.corner.y, cy, 1e-9) && near(lay.corner.z, cz, 1e-9), `下缘最低角点 oracle 一致(y=${cy.toFixed(4)},z=${cz.toFixed(4)})`);
  ok(lay.base.every((p) => near(p.y + rl.baseR, cy, 1e-9)), '每根底承滚棒顶面 = 玻璃下缘角点 y(接触无间隙)');
  ok(lay.base.every((p) => near(p.z, cz, 1e-9)), '底承滚棒位于下缘角点正下方(z 同)');
  const xs = lay.base.map((p) => p.x);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  ok(near(mean, r.x, 1e-9), `底承滚棒沿架宽对称(均值 ${mean.toFixed(4)} = 架心 ${r.x})`);
  let gapOk = true;
  for (let i = 1; i < xs.length; i++) if (!near(xs[i] - xs[i - 1], rl.baseGap, 1e-9)) gapOk = false;
  ok(gapOk, `底承间距 = baseGap(${rl.baseGap})`);
  const rf = lay.rail;
  ok(near(rf.y + rf.h / 2, cy - 2 * rl.baseR, 1e-9), '托梁顶面 = 底承滚棒中心 y - baseR(正好承住滚棒)');
  ok(near(rf.z, cz, 1e-9) && rf.w <= r.w * 0.8 + 1e-9, `托梁位于下缘正下方且不超架宽(w=${rf.w.toFixed(2)})`);
  ok(rf.y - rf.h / 2 > 0.05, `托梁底面离地(>0.05,底面 ${(rf.y - rf.h / 2).toFixed(4)})`);
  ok(cy > 0.2, `玻璃下缘离地(>0.2,实 ${cy.toFixed(4)})—— 底面滚棒/托梁才放得下`);
  const beamZ = r.z - r.depth * 0.75;
  ok(Math.abs(cz - beamZ) > 0.1, `底承托梁与北底连梁错开(Δz=${Math.abs(cz - beamZ).toFixed(3)} > 0.1 无碰撞)`);
}

console.log('④ 缺陷留证:旧平板托垫悬空(高于玻璃顶)');
{
  const r = EDGEDOWN.rack;
  const sh = r.sheet;
  const c = Math.cos(r.lean);
  const s = Math.sin(r.lean);
  const topY = sh.y + (sh.h / 2) * c - (sh.t / 2) * s;
  const oldPadY = r.h - 0.08;
  ok(topY > 1.5 && oldPadY - topY > 0.3, `旧托垫 y=${oldPadY.toFixed(2)} 高于玻璃顶 y=${topY.toFixed(2)} 达 ${(oldPadY - topY).toFixed(2)} m(悬空缺陷成立)`);
}

console.log('⑤ 源码接线与命名');
{
  const src = fs.readFileSync('src/factory/equipment/edge-down.js', 'utf8');
  const cfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
  ok(src.includes('export function rackRollerLayout'), '导出纯函数 rackRollerLayout');
  ok(src.includes("gRoll.name = 'A架聚氨酯滚棒'"), '滚棒组命名 A架聚氨酯滚棒');
  ok(src.includes("'靠放面聚氨酯滚棒'") && src.includes("'底承聚氨酯滚棒'"), '靠放面/底承滚棒命名齐备');
  ok(src.includes("'底承托梁'") && src.includes("'底承托梁支座'") && src.includes("'靠放面滚棒轴头'"), '托梁/支座/轴头命名齐备');
  ok(!src.includes('mats.rackPad') && !src.includes('橡胶托垫(顶梁下方'), '旧平板托垫代码已移除');
  ok(src.includes('const lay = rackRollerLayout(r)') && src.includes('addRackRollers(g, mats, r, lay)'), 'addRack 消费纯函数布局');
  ok(src.includes('const sh = r.sheet') && src.includes('new THREE.BoxGeometry(sh.len, sh.h, sh.t)'), '玻璃几何取自 r.sheet(与滚棒同源)');
  ok(cfg.includes('sheet: { len: 1.2, h: 1.5, t: 0.015') && cfg.includes('roller: {'), 'config 含 rack.roller / rack.sheet');
}

console.log('⑥ 真机构建(node 构造 THREE 场景,统计命名件数)');
{
  let root = null;
  try {
    const scene = new THREE.Scene();
    const api = createEdgeDown(scene);
    root = api.root;
  } catch (e) {
    console.log(`    (构造异常:${e.message})`);
  }
  if (!root) {
    ok(false, 'createEdgeDown 在 node 中可构建');
  } else {
    const names = [];
    root.traverse((o) => { if (o.name) names.push(o.name); });
    const cnt = (n) => names.filter((x) => x === n).length;
    ok(cnt('A架聚氨酯滚棒') === 1, 'A架聚氨酯滚棒组 ×1');
    ok(cnt('靠放面聚氨酯滚棒') === EDGEDOWN.rack.roller.backN, `靠放面聚氨酯滚棒 ×${EDGEDOWN.rack.roller.backN}`);
    ok(cnt('靠放面滚棒轴头') === EDGEDOWN.rack.roller.backN * 2, `轴头 ×${EDGEDOWN.rack.roller.backN * 2}`);
    ok(cnt('底承聚氨酯滚棒') === EDGEDOWN.rack.roller.baseN, `底承聚氨酯滚棒 ×${EDGEDOWN.rack.roller.baseN}`);
    ok(cnt('底承托梁') === 1 && cnt('底承托梁支座') === 2, '底承托梁 ×1 + 支座 ×2');
    ok(cnt('架上竖立玻璃') === EDGEDOWN.rack.count, `架上竖立玻璃 ×${EDGEDOWN.rack.count}`);
    // 真件上的滚棒中心与纯函数布局逐一吻合(网格位置 = 布局结果)
    const lay = rackRollerLayout();
    const got = [];
    root.traverse((o) => { if (o.name === '靠放面聚氨酯滚棒') got.push([o.position.y, o.position.z]); });
    got.sort((a, b) => a[0] - b[0]);
    let emax = 0;
    for (let i = 0; i < got.length; i++) {
      emax = Math.max(emax, Math.abs(got[i][0] - lay.back[i].y), Math.abs(got[i][1] - lay.back[i].z));
    }
    ok(got.length === lay.back.length && emax < 1e-6, `网格位置与布局逐一吻合(最大偏差 ${emax.toExponential(2)})`);
  }
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
