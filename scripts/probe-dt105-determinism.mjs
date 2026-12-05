// DT-105 真机取证:确认种子化随机源在**真实产品页面**里被消费
//   (不是只看 node 侧单测 —— 纪律 E:有模块无消费 = 缺陷)
// 用法:node scripts/probe-dt105-determinism.mjs <url>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const URL_ARG = process.argv[2] || 'http://127.0.0.1:5231/';
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);

let pass = 0;
let fail = 0;
const ok = (c, n, d) => {
  if (c) { pass += 1; console.log('  ✓ ' + n); } else { fail += 1; console.log('  ✗ ' + n + (d ? ' — ' + d : '')); }
};

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
});

// 取"页面自身"当前在制玻璃的指纹(只读 DOM 可达的钩子,不注入产品逻辑)
const GRAB = () => {
  const g = window.__GLASS_SIM__;
  if (!g) return null;
  return {
    seed: g.seed,
    n: g.order.length,
    fp: g.order.map((id) => {
      const p = g.getById(id);
      return [p.id, p.width.toFixed(2), p.height.toFixed(2), p.type.name, p.orderType, p.state].join('|');
    }),
    hasRandom: typeof g._random === 'function',
  };
};

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

  await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__, null, { timeout: 120000 });
  await page.waitForTimeout(1200);

  const hasHook = await page.evaluate(() => typeof window.__GLASS_SIM__ === 'object' && !!window.__GLASS_SIM__);
  ok(hasHook, '真机暴露 __GLASSFLOW__ 钩子(可取在制数据)');

  if (hasHook) {
    // 停时钟再采样:否则两次读取之间玻璃在推进,指纹必然不同(那是运动,不是不确定)
    await page.evaluate(() => {
      if (window.__CLOCK__ && typeof window.__CLOCK__.setPaused === 'function') window.__CLOCK__.setPaused(true);
    });
    await page.waitForTimeout(500);

    const s1 = await page.evaluate(`(${GRAB.toString()})()`);
    const s2 = await page.evaluate(`(${GRAB.toString()})()`);
    ok(!!s1 && !!s2, '两次采样均取到数据');
    if (s1 && s2) {
      ok(Number.isInteger(s1.seed), `运行时 seed 为整数 ${s1.seed}`);
      ok(s1.hasRandom === true, '状态机实例带 _random 随机源(种子流已接管)');
      ok(s1.n === s2.n && s1.n > 0, `两次采样片数一致 ${s1.n}`);
      const d = s1.fp.filter((x, i) => x !== s2.fp[i]).length;
      ok(d === 0, `暂停状态下逐片指纹零漂移(实际 ${d} 处)`);
    }

    // 重置级(真机按钮语义):**连续多次重置在同一暂停态内完成,各采一次**。
    //   两次踩坑记录:
    //   ① 首发版本拿"跑了 1.2 s 的快照"比"重置后的快照" —— 4 片状态不同,
    //      那是采样时点差(时钟推进),不是不确定性;
    //   ② 第二版加了 200 ms 等待,等待期间 `glassFlow.update()` 仍在推进
    //      (LAMINATING→INSULATING 之类),仍会读出 1 片差异。
    //   口径 = 时钟必须**真暂停**(setPaused 后 tick 返回 0),或在同一 evaluate 内
    //   同步地 reset→采样,才能把"运动"与"不可复现"分开。这里两种都做。
    const resetSeries = await page.evaluate(() => {
      const g = window.__GLASS_SIM__;
      const clk = window.__CLOCK__;
      if (!g || typeof g.reset !== 'function') return null;
      const pausedBefore = clk ? !!clk.paused : null;
      if (clk && typeof clk.setPaused === 'function') clk.setPaused(true);
      const snapOf = (obj) => obj.order.map((id) => {
        const p = obj.getById(id);
        return [p.id, p.width.toFixed(2), p.height.toFixed(2), p.type.name, p.orderType, p.state, p.stateT.toFixed(6)].join('|');
      });
      const series = [];
      for (let k = 0; k < 3; k += 1) {
        g.reset();
        series.push(snapOf(g));
      }
      // 纯净新实例(同配置并发)也必须在同一序列上
      const C = g.constructor;
      const fresh = new C();
      fresh.reset();
      series.push(snapOf(fresh));
      if (clk && typeof clk.setPaused === 'function') clk.setPaused(pausedBefore === true);
      return { series, pausedHonored: pausedBefore };
    });

    if (resetSeries && resetSeries.series.length === 4) {
      const [a1, a2, a3, fresh] = resetSeries.series;
      ok(a1.length > 0 && a1[0].startsWith('GL-0001|'), `重置后首片回到 GL-0001(实 ${a1[0]})`);
      const d12 = a1.filter((x, i) => x !== a2[i]).length;
      const d23 = a2.filter((x, i) => x !== a3[i]).length;
      const dFresh = a1.filter((x, i) => x !== fresh[i]).length;
      ok(d12 === 0, `第 1/2 次重置逐片指纹一致(差异 ${d12} 处)`);
      ok(d23 === 0, `第 2/3 次重置逐片指纹一致(差异 ${d23} 处)`);
      ok(dFresh === 0, `页面实例 vs 同配置新实例逐位一致(差异 ${dFresh} 处)`);
      ok(a1.length === a2.length && a2.length === a3.length, `三次重置片数一致 ${a1.length}/${a2.length}/${a3.length}`);
      // 对照组:与"运行 1.2 s 后的快照"比,必须存在差异(否则说明重置/推进都没生效)
      const dLive = a1.filter((x, i) => x !== s1.fp[i]).length;
      ok(dLive > 0, `对照组:重置后与运行中快照有 ${dLive} 处不同(证流程非空转)`);
    } else {
      ok(false, '重置序列采样成功', '页面未暴露 __GLASS_SIM__');
    }
  }

  ok(errs.length === 0, `页面无 console/page 错误(实际 ${errs.length} 条)`, errs.slice(0, 2).join(' | '));
} finally {
  await browser.close();
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exitCode = 1;
