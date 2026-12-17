// 第 8 轮守卫(2026-12-17):废料/碎玻璃收集箱 顶部封死顶板 → 真开口 + 碎玻璃堆 + 推手/压筋/轮叉
// 缺陷:旧 lip = BoxGeometry(s+0.12, 0.08, s+0.12) 盖在箱口正中(实心顶板),箱口被封死、
//   箱内空无一物,与注释「顶部开口外翻边」相悖;无推手/压筋/轮叉/转向盘。
// 用法:node scripts/test-scrapbin-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { SCRAP_BINS } from '../src/config/factory-layout.js';
import { scrapHeapPieces, createScrapBin } from '../src/factory/equipment/scrap-bin.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① scrapHeapPieces:确定性 / 边界 / 响应配置');
{
  const s = 1.1;
  const h = s * 0.9;
  const mouthY = 0.18 + h;
  const a = scrapHeapPieces(s, h);
  const b = scrapHeapPieces(s, h);
  ok(Array.isArray(a) && a.length === 26, `默认 26 块碎片(${a.length})`);
  ok(JSON.stringify(a) === JSON.stringify(b), '同 seed 两次调用逐块一致(确定性)');
  const c = scrapHeapPieces(s, h, 7);
  ok(JSON.stringify(a) !== JSON.stringify(c), '换 seed 生成不同布局(非常量退化)');
  ok(a.every((q) => q.sx >= 0.09 && q.sx <= 0.22 && q.sz >= 0.07 && q.sz <= 0.18 && q.sy >= 0.025 && q.sy <= 0.055), '碎片尺寸在 9~22cm × 7~18cm × 2.5~5.5cm 内');
  const inX = a.every((q) => Math.abs(q.x) + Math.max(q.sx, q.sz) / 2 <= s / 2 - 0.04 + 1e-9);
  const inZ = a.every((q) => Math.abs(q.z) + Math.max(q.sx, q.sz) / 2 <= s / 2 - 0.04 + 1e-9);
  ok(inX && inZ, '全部碎片投影落在内壁以内(留 4cm 余量,不穿侧板)');
  ok(a.every((q) => q.y >= mouthY - 0.02 - 1e-9 && q.y <= mouthY + 0.065 + 1e-9), '碎片高度在箱口 -2cm ~ +6.5cm(堆尖略露)');
  const xs = a.map((q) => q.x);
  const zs = a.map((q) => q.z);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanZ = Math.max(...zs) - Math.min(...zs);
  ok(spanX > 0.4 * s && spanZ > 0.4 * s, `碎片铺开占箱口 ${(spanX / s * 100).toFixed(0)}% × ${(spanZ / s * 100).toFixed(0)}%(非聚成一堆)`);
  const small = scrapHeapPieces(1.0, 0.9);
  ok(small.length === 26 && small.every((q) => Math.abs(q.x) <= 0.5 - 0.04), 's=1.0 箱(磨边箱)同样约束成立');
  ok(scrapHeapPieces(s, h, 1, 60).length === 60, 'n=60 响应正确');
}

console.log('② 源码:封口顶板已除 / 新件命名齐备');
{
  const src = fs.readFileSync('src/factory/equipment/scrap-bin.js', 'utf8');
  ok(!src.includes('new THREE.BoxGeometry(s + 0.12, 0.08, s + 0.12)'), '旧实心顶板 lip 已移除');
  ok((src.match(/口沿外翻边/g) || []).length >= 4, '口沿外翻边四边条(源码 ≥4 处)');
  ok(src.includes("'箱体侧板'") && src.includes("'箱底板'"), '四面侧板 + 底板命名');
  ok(src.includes("'碎玻璃堆(InstancedMesh)'") && src.includes('scrapHeapPieces(s, h)'), '碎玻璃堆 IM 命名 & 消费纯函数');
  ok(src.includes("from '../../core/util.js'") && src.includes('mulberry32'), '确定性 PRNG 走 core/util(单一事实源)');
  ok(src.includes("'推手立柱'") && src.includes("'推手横杆'") && src.includes("'脚轮支架'") && src.includes("'转向盘'"), '推手/脚轮支架/转向盘命名');
  ok(src.includes("'侧面压筋'") && src.includes("'危险警示带'") && src.includes("'碎玻璃警示牌'"), '压筋/警示带/警示牌命名');
}

console.log('③ 真机构建(node:逐箱统计命名件 + 箱口不被遮挡)');
{
  let done = 0;
  for (const def of SCRAP_BINS) {
    const api = createScrapBin(new THREE.Scene(), def);
    const names = [];
    const meshes = [];
    let heap = null;
    api.root.traverse((o) => {
      if (o.name) names.push(o.name);
      if (o.isMesh) meshes.push(o);
      if (o.isInstancedMesh && o.name.includes('碎玻璃堆')) heap = o;
    });
    const cnt = (n) => names.filter((x) => x === n).length;
    const s = def.size;
    const h = s * 0.9;
    const mouthY = 0.18 + h;
    ok(cnt('箱体侧板') === 4 && cnt('箱底板') === 1, `[${def.id}] 四面侧板 ×4 + 底板 ×1`);
    ok(cnt('口沿外翻边') === 4, `[${def.id}] 口沿外翻边 ×4`);
    ok(cnt('侧面压筋') === 8 && cnt('推手立柱') === 2 && cnt('推手横杆') === 1, `[${def.id}] 压筋 ×8 + 推手 ×3`);
    ok(cnt('滚轮') === 4 && cnt('脚轮支架') === 8 && cnt('转向盘') === 2, `[${def.id}] 滚轮 ×4 + 支架 ×8 + 转向盘 ×2`);
    ok(!!heap && heap.count === scrapHeapPieces(s, h).length, `[${def.id}] 碎玻璃堆 IM count=${heap && heap.count}`);
    // 箱口遮挡检查:任何水平投影覆盖开口中心区(宽深 ≥ 0.6s)且体高 ≥ 0.06、顶面高出箱口-0.02 的实体都算封口
    const blockers = meshes.filter((m) => {
      const p = m.geometry.parameters || {};
      if (p.width === undefined || p.depth === undefined || p.height === undefined) return false;
      const cover = p.width >= 0.6 * s && p.depth >= 0.6 * s && p.height >= 0.06;
      return cover && m.position.y + p.height / 2 >= mouthY - 0.02 && m.position.y < mouthY + 0.1;
    });
    ok(blockers.length === 0, `[${def.id}] 箱口无封口板(遮挡件 ${blockers.length})`);
    // 滚轮落地
    const wheel = api.root.children.find((o) => o.name === '滚轮');
    ok(wheel && near(wheel.position.y - 0.09, 0, 1e-9), `[${def.id}] 滚轮触地(y-r=${wheel ? (wheel.position.y - 0.09).toFixed(4) : '无'})`);
    // 边条都在开口外缘
    const rims = api.root.children.filter((o) => o.name === '口沿外翻边');
    ok(rims.every((r) => Math.max(Math.abs(r.position.x), Math.abs(r.position.z)) >= s / 2), `[${def.id}] 外翻边位于开口外缘(|x|或|z| ≥ ${s / 2})`);
    done += 1;
  }
  ok(done === SCRAP_BINS.length && done > 0, `全部 ${done} 只废料箱构建通过`);
}

console.log(`\n通过 ${pass} / 失败 ${fail} / 共 ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
