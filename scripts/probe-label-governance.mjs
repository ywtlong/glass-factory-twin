// ⑥-1 异源反向自证探针(probe- 前缀,不纳入 test:all)
// ----------------------------------------------------------------------------
// 目的:守卫为「产品模块内自证 + 文本接线」,本探针从**产品外部**独立验证
//   「一键全隐真会触发」与「恢复逐位还原」,并可选在真机浏览器上复验 U 键链路。
// 用法:
//   node scripts/probe-label-governance.mjs                 # 仅 node 行为级链路
//   node scripts/probe-label-governance.mjs <url>          # 追加真机浏览器复验
// 退出码即权威;任一判据失败 exit 1。
// ----------------------------------------------------------------------------
import { createRequire } from 'node:module';

let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass += 1; else fails.push(m); };
const eq = (a, b, m) => ok(Object.is(a, b), `${m}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);

// 最小 DOM 垫片:createScreenMark 在 roots=[] / mark.enabled=false 下不触碰真实 DOM
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

const fx = await import('../src/fx/label-sprite.js');
const { createScreenMark } = await import('../src/ui/screen-mark.js');

console.log('① node 行为级:createScreenMark.onToggle → 台账全隐 / 恢复链路');
const a = fx.makeLabelSprite('中空线', 0x4ade80);
const b = fx.makeLabelSprite('钢化炉', 0xff8800);
b.visible = false; // 模拟「原本隐藏」的牌子
eq(fx.labelSpriteSnapshot().count, 2, '① 台账登记 2 个 Sprite');
eq(fx.labelSpriteSnapshot().visible, 1, '① 初始可见 1(零默认视觉变化)');

const toggles = [];
const sm = createScreenMark({
  settings: {
    enabled: true, key: 'U', roots: [], cleanParam: 'clean',
    mark: { enabled: false, text: '', showClock: false },
  },
  onToggle: (pure) => { toggles.push(pure); fx.setLabelSpritesHidden(pure); },
});
eq(fx.labelSpriteSnapshot().hidden, 0, '① 构造后仍为非隐藏态(构造不触发)');
sm.toggle(); // 等价于按 U 进入纯净演示帧
eq(toggles.length, 1, '① toggle 触发 onToggle 一次');
eq(toggles[0], true, '① onToggle 收到 pure=true');
eq(fx.labelSpriteSnapshot().hidden, 1, '① 台账进入隐藏态');
eq(fx.labelSpriteSnapshot().visible, 0, '① 全隐后可见 = 0(真会触发)');
eq(a.visible, false, '① 牌 A 已隐藏');
sm.toggle(); // 等价于再按 U 退出
eq(toggles.length, 2, '① 第二次 toggle 触发 onToggle');
eq(toggles[1], false, '① onToggle 收到 pure=false');
eq(fx.labelSpriteSnapshot().hidden, 0, '① 台账恢复非隐藏态');
eq(a.visible, true, '① 原本可见的牌 A 恢复可见');
eq(b.visible, false, '① 原本隐藏的牌 B 恢复后仍隐藏(缓存语义)');
sm.hide(); sm.hide(); // 重复 hide 不得覆盖首次缓存
sm.restore();
eq(a.visible, true, '① 重复 hide / restore 后仍逐位还原');
eq(b.visible, false, '① 重复 hide / restore 后 B 仍隐藏');

// 反向自证:把 onToggle 换成空实现,同一判据集必须检出失败
const noopSm = createScreenMark({
  settings: { enabled: true, key: 'U', roots: [], cleanParam: 'clean', mark: { enabled: false, text: '', showClock: false } },
  onToggle: () => {},
});
fx.setLabelSpritesHidden(false);
noopSm.toggle();
ok(fx.labelSpriteSnapshot().hidden === 0, '① 反向自证:onToggle 空实现时台账不进入隐藏态(判据可检出)');
fx.setLabelSpritesHidden(false);

console.log('② 恒空实现反向自证:同一隐藏判据须产 ≥2 失败');
// 共用判据(与守卫 behaviorVerdict 异源):正常实现零违规,恒空实现须产违规。
function hideVerdict(apply) {
  const f = [];
  fx.setLabelSpritesHidden(false);
  apply();
  const s = fx.labelSpriteSnapshot();
  if (s.hidden !== 1) f.push('NO_HIDE');
  if (s.visible !== 0) f.push('NOT_ALL_HIDDEN');
  fx.setLabelSpritesHidden(false);
  return f;
}
eq(hideVerdict(() => fx.setLabelSpritesHidden(true)).length, 0, '② 正常隐藏实现零违规');
ok(hideVerdict(() => {}).length >= 2, '② 恒空实现产 ≥2 失败');

const URL_ARG = process.argv[2] || '';
if (URL_ARG) {
  console.log('③ 真机浏览器复验:按 U 前后 __LABELGOV__ 快照');
  const require = createRequire(import.meta.url);
  const { chromium } = require('C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
  const CHROME = 'C:/Users/chao/.agent-browser/browsers/chrome-151.0.7922.71/chrome.exe';
  const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/.test(URL_ARG);
  const proxyServer = isLocal ? '' : (process.env.HTTP_PROXY || process.env.http_proxy || '');
  const browser = await chromium.launch({
    headless: true, executablePath: CHROME,
    args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', ...(isLocal ? ['--no-proxy-server'] : [])],
    ...(proxyServer ? { proxy: { server: proxyServer, bypass: 'localhost,127.0.0.1,::1' } } : {}),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
    await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(15000);
    const before = await page.evaluate(() => (window.__LABELGOV__ ? window.__LABELGOV__.snapshot() : null));
    ok(!!before, '③ __LABELGOV__ 钩子存在');
    if (before) {
      ok(before.count > 0, `③ 台账非空(实际 ${before.count})`);
      eq(before.hidden, 0, '③ 初始非隐藏态(零默认视觉变化)');
      await page.keyboard.press('u');
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => window.__LABELGOV__.snapshot());
      eq(after.hidden, 1, '③ 按 U 后进入隐藏态(真会触发)');
      eq(after.visible, 0, '③ 按 U 后台账可见数 = 0');
      await page.keyboard.press('u');
      await page.waitForTimeout(400);
      const restored = await page.evaluate(() => window.__LABELGOV__.snapshot());
      eq(restored.hidden, 0, '③ 再按 U 后恢复非隐藏态');
      eq(restored.visible, before.visible, '③ 恢复后可见数逐位还原');
      const errs = await page.evaluate(() => (window.__FRAME_ERRORS__ ? window.__FRAME_ERRORS__.count() : -1));
      eq(errs, 0, '③ 主循环帧异常 0');
    }
  } finally { await browser.close(); }
} else {
  console.log('③ 真机浏览器复验:未提供 URL,跳过(node 行为级已完成)');
}

console.log(`\n探针结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
