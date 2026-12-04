// 视觉等价取证探针（2026-12-03 性能轮；2026-12-03 19:01 轮升级为「可证伪」）
// ----------------------------------------------------------------------------------------
// 改了什么、为什么（M2 13:44 报告 P2）：
//   ① 旧版只截一张图，靠"和同构建另一跑比"口头判断噪声带 —— 没有阈值、没有判定、没有退出码；
//   ② 旧版把 `__CLOCK__.setPaused(true)` 当成"静止位姿"，但 main.js 还有 14 处真实时间（rawDelta）
//      消费者，其中 `demoScript` 会继续下单/投料、`furnaceDoor/lift` 会继续走 —— 于是"暂停"并不静止，
//      同构建两跑在近景机位可差 4.5%，"两版差异在噪声带内"就成了循环论证。
//   本轮做法：把**能停的都停掉**（剧本 + 镜头系统 + 巡检/跟随），每机位**连拍两张**（自噪声），
//   再由 `verify-visual-parity.mjs` 用「差异 ⊆ 自噪声掩膜（膨胀 2px）」的判据给出 0/1 退出码；
//   同一探针在近景机位额外拍一张「人为藏掉一台设备」的扰动图，作为判据的反向自证。
// 用法：node scripts/probe-visual-parity.mjs <url> <outPrefix>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5231/';
const PREFIX = process.argv[3] || 'docs/screenshots/parity/base';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
mkdirSync('docs/screenshots', { recursive: true });

// 固定机位:① 全厂东南俯瞰 ② 下片台/过桥④ 近景 ③ 中空线北侧内视
const VIEWS = [
  { id: 'overview', cam: [78, 46, 86], target: [-6, 4, 8] },
  { id: 'downtable', cam: [10.5, 7.5, 38.5], target: [0.5, 1.2, 26.5] },
  { id: 'insul', cam: [-30, 6.5, 45], target: [-30, 2.5, 24] },
];

const browser = await chromium.launch({
  headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ && window.__CLOCK__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  // 关闭浮层/自动镜头/演示剧本,隐藏 HUD(两次一致 → 差异只来自 3D)
  await page.evaluate(() => {
    const o = document.getElementById('keyhelp');
    if (o && getComputedStyle(o).display !== 'none') document.getElementById('guidedone')?.click();
    for (const k of ['__AUTOTOUR__', '__FOLLOWFLOW__', '__VIEWPRESETS__', '__DEVICEFOCUS__', '__DEMOSCRIPT__']) {
      try { window[k]?.stop?.(); } catch (_) { /* 忽略 */ }
    }
    const css = document.createElement('style');
    css.textContent = '#brandbar,#bottombar,#clockbar,#postfxbar,#qualitybar,#sidebars,#infobar,#contextbar,#panel-layer,.panel,.scada-panel{display:none!important}';
    document.head.appendChild(css);
  });

  // 等"真的渲染了 k 帧"再截图：软渲染 ~0.4fps，原来等墙钟 1.6s 会截到**改机位之前**的旧帧
  //   （2026-12-03 19:2x 实测：截图里还是默认机位 ⇒ 改前/改后被判成 92% 差异）。用渲染器帧计数为准。
  const frameNow = () => page.evaluate(() => (window.__RENDERER__ && window.__RENDERER__.info ? window.__RENDERER__.info.render.frame : 0));
  const waitFrames = async (k = 2) => {
    const f0 = await frameNow();
    await page.waitForFunction((need) => {
      const r = window.__RENDERER__;
      return !!r && r.info && r.info.render.frame >= need;
    }, f0 + k, { timeout: 180000 });
  };

  const ONLY = process.env.PARITY_VIEW || '';
  for (const v of VIEWS) {
    if (ONLY && ONLY !== v.id) continue;
    const shot = async (suffix) => {
      // 超时放宽到 120s:无头软渲染 + 隐藏大设备后的首帧可能 >30s(实测 timeout 30000 会偶发失败)
      await page.screenshot({ path: `${PREFIX}-${v.id}${suffix}.png`, timeout: 120000 });
      console.log(`✓ ${PREFIX}-${v.id}${suffix}.png`);
    };
    await page.evaluate((vv) => {
      const cam = window.__CAMERA__, ctl = window.__CONTROLS__;
      cam.position.set(vv.cam[0], vv.cam[1], vv.cam[2]);
      ctl.target.set(vv.target[0], vv.target[1], vv.target[2]);
      ctl.update(); cam.updateMatrixWorld(true);
      window.__CLOCK__.reset();
      window.__CLOCK__.setPaused(true);
      // **把真实时间(rawDelta)驱动件也钉死**:暂停只冻结仿真时钟,炉门/维护升降仍按墙钟走,
      //   于是两版在不同时刻加载 ⇒ 定格位置不同 ⇒ 近景差 4%(2026-12-03 19:3x 实测)。
      //   这里令目标归零并喂一个大 dt 让它们**瞬时到位**(nex = cur + (target-cur)*min(1,dt*speed)),
      //   而不是"等它慢慢收敛"—— 收敛在软渲染下永远差一点点。
      for (const k of ['__FURNACEDOOR__', '__FURNACELIFT__', '__WASHLIFT__', '__EDGELIFT__']) {
        const m = window[k];
        if (!m) continue;
        try { m.target = 0; m.update(10); } catch (_) { /* 未装配则忽略 */ }
      }
    }, v);
    await waitFrames(2); // 机位生效后至少渲染 2 帧
    await shot('');
    await waitFrames(2); // 自噪声采样:同构建、同机位下的第二张
    await shot('-b');

    // 反向自证(仅近景):人为藏掉**机位主体**的一台大设备 → 判定必须报"结构性差异"
    //   选择规则:名字匹配候选(下片台/过桥/均质炉),取**子件数最多**的一台(大设备的代理量),
    //   避免藏了镜头外的小件,把"判据不敏感"误读成"判据通过"。
    if (v.id === 'downtable') {
      const hid = await page.evaluate(() => {
        const cands = [];
        window.__SCENE__.traverse((o) => {
          if (o.parent && o.name && /自动下片台|下片台|过桥|均质炉|钢化炉加热段/.test(o.name)) cands.push(o);
        });
        if (!cands.length) return null;
        const parts = (o) => { let n = 0; o.traverse(() => { n += 1; }); return n; };
        // 隐藏**全部镜头主体**(下片台 + 过桥):只藏一台时机位/遮挡不同会让扰动幅度忽大忽小(0.39%~2.2%)
        const sel = cands.filter((o) => /自动下片台|下片台|过桥/.test(o.name));
        const list = sel.length ? sel : [cands.sort((a, b) => parts(b) - parts(a))[0]];
        list.forEach((o) => { o.visible = false; });
        return { name: list.map((o) => o.name).join(' + '), parts: list.reduce((n, o) => n + parts(o), 0) };
      });
      await waitFrames(2);
      await shot('-perturb');
      console.log(`  扰动图来源:隐藏「${hid ? `${hid.name}」(子件 ${hid.parts})` : '未命中(扰动失效)'}」`);
    }
  }
} finally {
  await browser.close();
}
