// 第 6 轮守卫(2026-12-17):Low-E 除膜机 立边除膜带几何纠正 + 磨轮进给调节机构/下轴承座
// 缺陷:旧 addGlass 的「除膜带」是贴在玻璃两面的整面大板(len*0.92 × h*0.9 × edgeW),
//   覆盖玻璃面 83% 且沿 Z 凸出 0.12m —— 不是边部条带;磨轮轴底端悬空无支承;
//   规格「除膜宽度 10~150mm」可调却无调节机构。
// 用法:node scripts/test-edgedefilm-band.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { DEEDGE } from '../src/config/equipment-config.js';
import { edgeBandSpans, createEdgeDefilm } from '../src/factory/equipment/edge-defilm.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① 除膜宽度口径(规格 10~150mm)');
{
  const s = DEEDGE.glass;
  ok(s.edgeW >= 0.01 && s.edgeW <= 0.15, `edgeW=${s.edgeW} 落在 10~150mm(0.01~0.15m)规范区间`);
  ok(s.edgeW < s.len / 4, `除膜带宽度 ${s.edgeW} < 玻璃长/4(${s.len / 4}),两条立边带不相遇`);
}

console.log('② edgeBandSpans:两条立边条带(独立 oracle)');
{
  const s = DEEDGE.glass;
  const sp = edgeBandSpans(s);
  ok(sp.length === 2, '返回 2 条立边带');
  ok(sp[0].side === -1 && sp[1].side === 1, '左右立边各一(side -1/+1)');
  ok(near(sp[0].x0, -s.len / 2) && near(sp[1].x1, s.len / 2), '两条带的外沿 = 玻璃左右立边 ±len/2');
  ok(near(sp[0].w, s.edgeW) && near(sp[1].w, s.edgeW), '带宽 = edgeW(自立边内缩量)');
  ok(near(sp[0].x1 - sp[0].x0, s.edgeW) && near(sp[1].x1 - sp[1].x0, s.edgeW), '区间宽 = edgeW');
  ok(sp[0].x1 < sp[1].x0, `左右带不重叠(间隙 ${(sp[1].x0 - sp[0].x1).toFixed(3)} m)`);
  const cover = (sp[0].w + sp[1].w) / s.len;
  ok(cover < 0.3, `立边带占玻璃宽度 ${(cover * 100).toFixed(1)}% < 30%(只磨边部)`);
  // 缺陷留证:旧整面大板投影占面比
  const oldCover = (s.len * 0.92 * s.h * 0.9) / (s.len * s.h);
  ok(oldCover > 0.8 && oldCover - cover * 0.98 > 0.5, `旧整面大板占面 ${(oldCover * 100).toFixed(0)}% vs 新立边带折算 ${(cover * 98).toFixed(1)}%(缺陷差 > 50pp)`);
  // 构造输入:edgeW 放大到 0.15 → 带宽同步(函数对配置有响应)
  const big = edgeBandSpans({ ...s, edgeW: 0.15 });
  ok(near(big[0].x1, -s.len / 2 + 0.15) && near(big[1].x0, s.len / 2 - 0.15), '构造输入 edgeW=0.15 响应正确');
}

console.log('③ 磨轮进给调节机构 & 下轴承座 几何自洽');
{
  const w = DEEDGE.wheel;
  const f = w.feed;
  const baseH = DEEDGE.frame.baseH;
  const wheelBottom = w.y - w.len / 2;
  const seatH = wheelBottom - baseH;
  ok(seatH > 0.05, `下轴承座高 ${seatH.toFixed(3)} > 0.05(基座 ${baseH} → 磨轮轴底 ${wheelBottom})`);
  ok(f.seatR > 0.02 && f.seatR < w.r * 0.6, `下轴承座半径 ${f.seatR} 介于轴(0.03)与磨轮半径之间`);
  ok(f.slideY > w.y + w.len / 2 * 0.2 && f.slideY < DEEDGE.tower.topY, `进给滑座高 ${f.slideY} 在磨轮段上方、门架顶梁 ${DEEDGE.tower.topY} 以下(不打架)`);
  ok(f.handOut > f.screwLen / 2 - 0.01, `手轮外伸 ${f.handOut} ≥ 丝杆半长 ${(f.handLen || f.screwLen / 2).toFixed(3)} → 手轮在立柱外侧可触及`);
  ok(f.slideIn < w.zCol && w.zCol - f.slideIn > f.slideD / 2, `滑座在立柱内侧且不穿柱(z=${(w.zCol - f.slideIn).toFixed(2)})`);
  ok(f.handR > f.screwR * 2, `手轮半径 ${f.handR} > 2×丝杆半径 ${f.screwR}(可转动矩)`);
}

console.log('④ 源码接线与命名');
{
  const src = fs.readFileSync('src/factory/equipment/edge-defilm.js', 'utf8');
  ok(src.includes('export function edgeBandSpans'), '导出纯函数 edgeBandSpans');
  ok(src.includes("'立边除膜带'") && src.includes('edgeBandSpans(s)'), '立边除膜带命名 & 消费纯函数');
  ok(!src.includes('s.len * 0.92') && !src.includes('s.edgeW / 2)'), '旧整面大板代码已移除');
  ok(src.includes("'磨轮下轴承座'") && src.includes('DEEDGE.frame.baseH + seatH / 2'), '下轴承座落于基座板顶');
  ok(src.includes("'磨轮进给滑座'") && src.includes("'除膜宽度调节丝杆'") && src.includes("'除膜宽度调节手轮'"), '滑座/丝杆/手轮命名齐备');
  ok(src.includes('screw.rotation.x = Math.PI / 2') && src.includes('hand.rotation.x = Math.PI / 2'), '丝杆/手轮轴沿 Z(进给方向)');
  const cfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
  ok(cfg.includes('feed: { slideW:') && cfg.includes('seatR:'), 'config 含 wheel.feed 段');
}

console.log('⑤ 真机构建(命名件计数 + 立边带位置核对)');
{
  let root = null;
  try {
    root = createEdgeDefilm(new THREE.Scene()).root;
  } catch (e) {
    console.log(`    (构造异常:${e.message})`);
  }
  if (!root) {
    ok(false, 'createEdgeDefilm 在 node 中可构建');
  } else {
    const names = [];
    const bands = [];
    root.traverse((o) => {
      if (o.name) names.push(o.name);
      if (o.name === '立边除膜带') bands.push(o);
    });
    const cnt = (n) => names.filter((x) => x === n).length;
    ok(cnt('立边除膜带') === 2, '立边除膜带 ×2');
    ok(cnt('磨轮下轴承座') === DEEDGE.wheel.xs.length * 2, `磨轮下轴承座 ×${DEEDGE.wheel.xs.length * 2}`);
    ok(cnt('磨轮进给滑座') === 2 && cnt('除膜宽度调节丝杆') === 2 && cnt('除膜宽度调节手轮') === 2, '滑座/丝杆/手轮 各 ×2(两侧塔)');
    const s = DEEDGE.glass;
    const xs = bands.map((b) => b.position.x).sort((a, b) => a - b);
    const e0 = s.baseX - s.len / 2 + s.edgeW / 2;
    const e1 = s.baseX + s.len / 2 - s.edgeW / 2;
    ok(bands.length === 2 && near(xs[0], e0, 1e-6) && near(xs[1], e1, 1e-6), `立边带中心 = 玻璃立边内缩 edgeW/2(${xs.map((v) => v.toFixed(3)).join(', ')})`);
    const g0 = bands[0].geometry.parameters;
    ok(g0.width === s.edgeW && g0.height === s.h * 0.98 && g0.depth <= s.t + 0.01, `带尺寸 ${g0.width}×${g0.height.toFixed(2)}×${g0.depth}(宽=edgeW, 厚略包玻璃面)`);
  }
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
