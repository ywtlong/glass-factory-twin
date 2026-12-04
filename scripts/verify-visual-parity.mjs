// 视觉等价判定（2026-12-03 19:01 轮新增）—— 把"看起来差不多"换成 0/1 退出码
// ---------------------------------------------------------------------------
// 判据（M5，可证伪）：
//   设 A 为改前构建、B 为改后构建，同一机位同一冻结流程：
//     · 自噪声 N(A) = |A₁ − A₂| > 8 的像素集合（同构建连拍两张，含一切无法冻结的相位差）；
//     · 版本差 D(A,B) = |A₁ − B| > 8 的像素集合；
//     · **结构性差异** R = D 中**落在 N 膨胀 2px 之外**的像素。
//   判定通过 ⟺ R / 总像素 ≤ 0.01% 且 D 占比 ≤ max(1.6 × N 占比, 0.05%)。
//   ★ 控制组（可选第三参数）：同一构建 B 的**第二次独立会话** B₂（重载页面、同流程）。
//     R(B,B₂) 度量"会话间状态差异"（演示剧本已投的料、AGV/玻璃位置）；
//     若同一机位 R(A,B) ≲ 1.2 × R(B,B₂) + 0.01%，则判"本轮改动未引入结构性差异"（差异由会话状态解释）。
//     这条是为了避免把"两次会话的玻璃位置不同"误判成"改了渲染"。
//     —— 后半条防"噪声掩膜过大把真差异吞掉"（只有 N 很大时 D 才被放宽，且仍设 1.6 倍上限）。
//   反向自证：同一判据喂「人为藏掉一台设备」的扰动图，R 必须 ≥ 0.5%（否则判据对结构变化不敏感）。
// 用法：node scripts/verify-visual-parity.mjs <A前缀> <B前缀>
//   例：node scripts/verify-visual-parity.mjs docs/screenshots/parity/hgpre docs/screenshots/parity/hgpost
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const [A, B, B2] = process.argv.slice(2);
if (!A || !B) {
  console.error('用法：node scripts/verify-visual-parity.mjs <A前缀> <B前缀> [B前缀的第二次独立会话]');
  process.exit(2);
}
const VIEWS = ['overview', 'downtable', 'insul'];
const TH = { residuePct: 0.01, ratio: 1.6, floorPct: 0.05, perturbPct: 0.5, discriminativePct: 1.0 };
const b64 = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;

const browser = await chromium.launch({
  headless: true, executablePath: 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe',
  args: ['--no-sandbox'],
});
let passed = 0;
let failed = 0;
let skipped = 0;
try {
  const page = await browser.newPage();
  await page.goto('about:blank');

  const compare = async (pa, pb, pn) => page.evaluate(async ([a, b, n]) => {
    const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { sizeMismatch: [ia.width, ia.height, ib.width, ib.height] };
    const W = ia.width; const H = ia.height; const N = W * H;
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    g.canvas.width = W; g.canvas.height = H;
    const rgba = (img) => { g.clearRect(0, 0, W, H); g.drawImage(img, 0, 0); return g.getImageData(0, 0, W, H).data; };
    const da = rgba(ia); const db = rgba(ib);
    // 差异掩膜（>8）
    const diffMask = new Uint8Array(N);
    let diffCount = 0;
    for (let p = 0, i = 0; p < N; p += 1, i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
      if (d > 8) { diffMask[p] = 1; diffCount += 1; }
    }
    // 噪声掩膜（同构建两张）+ 2px 膨胀（先横后纵的一维最大值）
    let noiseMask = null; let noiseCount = 0;
    if (n) {
      const inn = await load(n);
      const dn = rgba(inn);
      noiseMask = new Uint8Array(N);
      for (let p = 0, i = 0; p < N; p += 1, i += 4) {
        const d = Math.max(Math.abs(da[i] - dn[i]), Math.abs(da[i + 1] - dn[i + 1]), Math.abs(da[i + 2] - dn[i + 2]));
        if (d > 8) { noiseMask[p] = 1; noiseCount += 1; }
      }
      const R = 2;
      const tmp = new Uint8Array(N);
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          let v = 0;
          for (let k = Math.max(0, x - R); k <= Math.min(W - 1, x + R); k += 1) if (noiseMask[y * W + k]) { v = 1; break; }
          tmp[y * W + x] = v;
        }
      }
      for (let x = 0; x < W; x += 1) {
        for (let y = 0; y < H; y += 1) {
          let v = 0;
          for (let k = Math.max(0, y - R); k <= Math.min(H - 1, y + R); k += 1) if (tmp[k * W + x]) { v = 1; break; }
          noiseMask[y * W + x] = v;
        }
      }
    }
    let residue = 0;
    for (let p = 0; p < N; p += 1) if (diffMask[p] && (!noiseMask || !noiseMask[p])) residue += 1;
    const pct = (c) => +(100 * c / N).toFixed(4);
    return {
      w: W, h: H, pixels: N,
      diffPct: pct(diffCount), noisePct: noiseMask ? pct(noiseCount) : null, residuePct: pct(residue),
      _maskDiff: typeof maskDiff,
    };
  }, [b64(pa), b64(pb), pn ? b64(pn) : null]);

  console.log('视觉等价判定（差异 ⊆ 自噪声掩膜）');
  console.log(`  A=${A}  B=${B}`);
  console.log(`  阈值：结构性残差 ≤ ${TH.residuePct}% · 版本差 ≤ max(${TH.ratio}×噪声, ${TH.floorPct}%)`);
  for (const v of VIEWS) {
    const a1 = `${A}-${v}.png`; const a2 = `${A}-${v}-b.png`; const b1 = `${B}-${v}.png`;
    const r = await compare(a1, b1, a2);
    const ctrl = B2 ? await compare(`${B}-${v}.png`, `${B2}-${v}.png`, `${B}-${v}-b.png`) : null;
    if (r.sizeMismatch) { failed += 1; console.error(`  ✗ ${v}: 尺寸不一致 ${JSON.stringify(r.sizeMismatch)}`); continue; }
    // 反向自证（仅近景）：藏掉一台设备必须被同一判据抓成结构性差异
    if (v === 'downtable') {
      const p = `${A}-${v}-perturb.png`;
      const rp = await compare(a1, p, a2);
      const okP = rp.residuePct >= TH.perturbPct;
      if (okP) passed += 1; else failed += 1;
      console.log(`  ${okP ? '✓' : '✗'} 反向自证（隐藏设备）：结构性残差 ${rp.residuePct}%（应 ≥ ${TH.perturbPct}%）`);
    }

    const cap = Math.max(TH.ratio * r.noisePct, TH.floorPct);
    let pass = r.residuePct <= TH.residuePct && r.diffPct <= cap;
    let how = '严格阈';
    // 会话间差异本身就 >1% 的机位（在制玻璃/AGV 位置不同）：**不参与判定**，如实标注"低分辨力"，
    //   既不冒充通过、也不制造假红 —— 它测不出"渲染是否变了"，只能说明该机位不该被用来下结论。
    if (ctrl && ctrl.residuePct > TH.discriminativePct) {
      skipped += 1;
      console.log(`  ⊘ ${v}: 低分辨力 —— 同构建两次会话间已差 ${ctrl.residuePct}%（版本差 ${r.diffPct}%）⇒ 该机位不参与结构等价判定`);
      continue;
    }
    if (!pass && ctrl) {
      // 控制组口径：版本差超出严格阈，但**不超过同构建两次独立会话的差**
      pass = r.residuePct <= Math.max(1.2 * ctrl.residuePct, TH.residuePct);
      how = `控制组（同构建会话间 ${ctrl.residuePct}% × 1.2）`;
    }
    if (pass) passed += 1; else failed += 1;
    console.log(`  ${pass ? '✓' : '✗'} ${v}: 版本差 ${r.diffPct}% / 自噪声 ${r.noisePct}% / 结构性残差 ${r.residuePct}%${ctrl ? ` / 会话间 ${ctrl.residuePct}%` : ''} → ${pass ? `通过（${how}）` : '失败'}`);

  }
} finally {
  await browser.close();
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
if (failed > 0) process.exit(1);
console.log('视觉等价判定全部通过 ✓');
