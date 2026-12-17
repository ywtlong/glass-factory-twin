// M2 独立只读红队 · C 组取证（2026-11-16 09:50 轮）
// 只读：不写任何产品文件；变体探针/截图均落 scripts/_attic/ 且以 m2-redteam-0950- 前缀命名。
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = 'C:/Users/chao/WorkBuddy/2026-08-02-21-23-14/glass-factory-twin';
const read = (p) => fs.readFileSync(ROOT + '/' + p, 'utf8');
const toUrl = (s) => 'data:text/javascript;base64,' + Buffer.from(s, 'utf8').toString('base64');
const PROBE = read('scripts/probe-kpi-deviation-view.mjs');
const LOCAL = 'http://127.0.0.1:5228/';

let PASS = 0, FAIL = 0;
const rec = (name, cond, detail) => {
  if (cond) PASS += 1; else FAIL += 1;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail);
};
function slice(src, a, b) {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  if (s < 0 || e < 0) throw new Error('锚点缺失: ' + a);
  return src.slice(s, e);
}

// ---------- C-0 ⓪ 反证恒真检验（提取探针原 devCheck / EXPECT / BASE） ----------
const expectSrc = slice(PROBE, 'const EXPECT = Object.freeze({', 'const devCheck =');
const devCheckSrc = slice(PROBE, 'const devCheck =', 'const BASE =');
const baseSrc = slice(PROBE, 'const BASE = {', 'ok(devCheck(BASE');
const P0 = await import(toUrl(expectSrc + '\n' + devCheckSrc + '\n' + baseSrc + '\nexport { EXPECT, devCheck, BASE };'));
const { EXPECT, devCheck, BASE } = P0;
rec('C-0 合法基准被同一 devCheck 接受(反证不恒真)', devCheck(BASE, EXPECT) === true, 'accepted=' + devCheck(BASE, EXPECT));
const MUT15 = [
  ['恒空结果', null], ['节点不存在', { ...BASE, exists: false }], ['文本清空', { ...BASE, text: '' }],
  ['省略号截断', { ...BASE, text: '目标 …' }], ['旧分隔符', { ...BASE, text: '目标 150 · 偏 +12' }],
  ['横向溢出', { ...BASE, scrollWidth: BASE.clientWidth + 30 }], ['恢复 ellipsis', { ...BASE, textOverflow: 'ellipsis' }],
  ['恢复 nowrap', { ...BASE, whiteSpace: 'nowrap' }], ['恢复 hidden', { ...BASE, overflow: 'hidden' }],
  ['恢复单行 flex', { ...BASE, flexDirection: 'row' }], ['布局标识改写', { ...BASE, view: 'inline' }],
  ['title 丢失', { ...BASE, title: '' }], ['未占整卡宽度', { ...BASE, widthRatio: 0.4 }],
  ['基准卡丢负载增量', { ...BASE, k: 'e', text: '基准88 增+232' }],
];
let rejected = 0;
for (const [name, m] of MUT15) { if (devCheck(m, EXPECT) === false) rejected += 1; }
rec('C-0 14 类单字段变异全部被拒', rejected === MUT15.length, 'rejected=' + rejected + '/' + MUT15.length);
// 病态恒真 devCheck 演示：若判据恒真，则全部反证失效（证明 ⓪ 反证非陪跑）
const alwaysTrue = () => true;
const allAcceptedByBuggy = MUT15.every(([, m]) => alwaysTrue(m, EXPECT) === true);
rec('C-0 病态恒真 devCheck 令全部反证失效(证明检出力非陪跑)', allAcceptedByBuggy === true, 'buggyAcceptsAll=' + allAcceptedByBuggy);

// ---------- C-1 ④ 两条新判据绑定截图态（不传 SHOT 时少 4 条） ----------
const noShot = spawnSync('node', ['scripts/probe-kpi-deviation-view.mjs', LOCAL], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
const noShotTxt = (noShot.stdout || '') + (noShot.stderr || '');
rec('C-1 不传 SHOT 时探针为 36/0(④ 四条随截图态缺席)', /36 通过 \/ 0 失败/.test(noShotTxt), noShotTxt.trim().split('\n').slice(-2).join(' | '));

// ---------- C-2 注入变异令两条新判据各失败一次 ----------
const varNoTrans = PROBE.replace("      rail.style.setProperty('transition', 'none', 'important');\n", '');
const varBadTransform = PROBE.replace('      void rail.offsetWidth;',
  "      void rail.offsetWidth;\n      rail.style.setProperty('transform', 'translateX(280px)', 'important');");
rec('C-2 变体① 确已删除 transition:none', !varNoTrans.includes("setProperty('transition', 'none'"), 'removed');
rec('C-2 变体② 确已注入未归零 transform',
  varBadTransform.includes("setProperty('transform', 'translateX(280px)'"), 'injected');
const f1 = ROOT + '/scripts/_attic/m2-redteam-0950-probe-var-no-transition.mjs';
const f2 = ROOT + '/scripts/_attic/m2-redteam-0950-probe-var-bad-transform.mjs';
fs.writeFileSync(f1, varNoTrans);
fs.writeFileSync(f2, varBadTransform);

function runVariant(file, shot, keyword) {
  const r = spawnSync('node', [file, LOCAL, shot], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const txt = (r.stdout || '') + (r.stderr || '');
  const m = /(\d+) 通过 \/ (\d+) 失败/.exec(txt);
  const fails = m ? Number(m[2]) : -1;
  return { fails, txt, keywordHit: txt.includes(keyword), exit: r.status };
}
const r1 = runVariant('scripts/_attic/m2-redteam-0950-probe-var-no-transition.mjs',
  'scripts/_attic/m2-redteam-0950-probe-var-no-transition.png', '右栏无未推进过渡动画');
rec('C-2 变体①(未禁用 transition) 使「railAnims===0」判据失败', r1.fails >= 1 && r1.keywordHit && r1.exit !== 0,
  'fails=' + r1.fails + ' keywordHit=' + r1.keywordHit + ' exit=' + r1.exit);
const r2 = runVariant('scripts/_attic/m2-redteam-0950-probe-var-bad-transform.mjs',
  'scripts/_attic/m2-redteam-0950-probe-var-bad-transform.png', 'transform 已归零');
rec('C-2 变体②(transform 未归零) 使「transform 归零」判据失败', r2.fails >= 1 && r2.keywordHit && r2.exit !== 0,
  'fails=' + r2.fails + ' keywordHit=' + r2.keywordHit + ' exit=' + r2.exit);

// ---------- C-3 取证态完整还原 + C-4 pinned 产品合法性（独立 playwright 页面） ----------
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
const browser = await chromium.launch({ headless: true, executablePath: CHROME,
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--no-proxy-server'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await page.goto(LOCAL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#boot') && window.__SCENE__ &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev') &&
    document.querySelector('#kpipanel [data-k="out"] .kpi-dev').textContent.length > 0, { timeout: 90000 });
  await page.mouse.move(1350, 120);
  await page.waitForTimeout(600);

  const snap = () => page.evaluate(() => {
    const r = document.querySelector('#rightrail'), e = document.querySelector('#kpipanel');
    return { cls: r.className, css: r.style.cssText, elCss: e.style.cssText,
      hasRestore: !!r.dataset.probeRestore || !!e.dataset.probeRestore,
      transform: getComputedStyle(r).transform };
  });
  const before = await snap();
  // 探针展开序列
  await page.evaluate(() => {
    const rail = document.querySelector('#rightrail');
    const el = document.querySelector('#kpipanel');
    rail.dataset.probeRestore = JSON.stringify({ cls: rail.className, css: rail.style.cssText });
    el.dataset.probeRestore = el.style.cssText;
    rail.style.setProperty('transition', 'none', 'important');
    rail.classList.remove('collapsed');
    rail.classList.add('pinned');
    void rail.offsetWidth;
  });
  await page.waitForTimeout(500);
  const expanded = await page.evaluate(() => {
    const r = document.querySelector('#rightrail'), e = document.querySelector('#kpipanel');
    const b = e.getBoundingClientRect();
    return { cls: r.className, anims: r.getAnimations().length, transform: getComputedStyle(r).transform,
      inView: b.x >= 0 && b.x + b.width <= window.innerWidth + 1, x: Math.round(b.x) };
  });
  rec('C-3 展开态为产品 pinned 且动画清零、transform 归零、面板在视口内',
    expanded.cls.includes('pinned') && expanded.anims === 0 &&
    (expanded.transform === 'none' || expanded.transform === 'matrix(1, 0, 0, 1, 0, 0)') && expanded.inView,
    JSON.stringify(expanded));
  // 探针还原序列
  await page.evaluate(() => {
    const rail = document.querySelector('#rightrail');
    const el = document.querySelector('#kpipanel');
    const saved = JSON.parse(rail.dataset.probeRestore || '{}');
    rail.className = saved.cls || '';
    rail.style.cssText = saved.css || '';
    el.style.cssText = el.dataset.probeRestore || '';
    delete rail.dataset.probeRestore;
    delete el.dataset.probeRestore;
  });
  const after = await snap();
  rec('C-3 还原后 rail.className 与改前逐字一致', after.cls === before.cls, 'before=' + JSON.stringify(before.cls) + ' after=' + JSON.stringify(after.cls));
  rec('C-3 还原后 rail.style.cssText 与改前逐字一致', after.css === before.css, 'before=' + JSON.stringify(before.css) + ' after=' + JSON.stringify(after.css));
  rec('C-3 还原后 #kpipanel cssText 与改前逐字一致', after.elCss === before.elCss, 'before=' + JSON.stringify(before.elCss) + ' after=' + JSON.stringify(after.elCss));
  rec('C-3 还原后临时 data 属性已清除', after.hasRestore === false, 'hasRestore=' + after.hasRestore);
  rec('C-3 还原后 computed transform 与改前一致', after.transform === before.transform,
    'before=' + before.transform + ' after=' + after.transform);
  // 产品 CSS 合法性
  const css = await page.evaluate(() => {
    const s = document.getElementById('layout-shell-css');
    return s ? s.textContent : '';
  });
  rec('C-4 产品注入样式含 #rightrail.pinned 展开规则', css.includes('#rightrail.pinned'), 'hit=' + css.includes('#rightrail.pinned'));
  rec('C-4 产品样式含 .22s transform transition(归因前提属实)', /transition:transform \.22s/.test(css), 'hit=' + /transition:transform \.22s/.test(css));
  rec('C-4 pinned 为产品既有类(非探针伪造样式)', !PROBE.includes('#rightrail.pinned{') && !PROBE.includes('.pinned{'), 'probe 未注入自定义 pinned 规则');
} finally {
  await browser.close();
}

console.log('\n[C 组汇总] PASS=' + PASS + ' FAIL=' + FAIL);
if (FAIL) process.exit(1);
