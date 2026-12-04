// 待处理观察项 O-02 / O-04 回归守卫(纯逻辑 + 静态资源,node 零 DOM)
// O-01/O-03/O-05 的断言分散在 test-dock-priority / test-rail-trigger / test-alarm-placement,
// 本文件补齐「帮助浮层滚动提示」与「favicon 404」两项,并做跨文件一致性核对。
import { readFileSync, existsSync } from 'node:fs';
import { shouldShowScrollHint } from '../src/ui/help-system.js';
import { buildAlarmPlacement } from '../src/ui/alarm-panel.js';
import { buildRailCss } from '../src/ui/layout-shell.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) { if (cond) ok++; else { fail++; log.push(`  ✗ ${msg}`); } }
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

section('O-02 shouldShowScrollHint 边界(纯函数)');
assert(shouldShowScrollHint({ scrollTop: 0, clientHeight: 710, scrollHeight: 1281 }) === true,
  '基线态(1281/710/未滚动)应显示滚动提示');
assert(shouldShowScrollHint({ scrollTop: 571, clientHeight: 710, scrollHeight: 1281 }) === false,
  '滚到底部应隐藏提示');
assert(shouldShowScrollHint({ scrollTop: 0, clientHeight: 710, scrollHeight: 700 }) === false,
  '内容未溢出不应显示提示');
assert(shouldShowScrollHint({ scrollTop: 0, clientHeight: 710, scrollHeight: 718 }) === false,
  '余量 8px 内不应显示(防到底时闪烁)');
assert(shouldShowScrollHint({ scrollTop: 0, clientHeight: 710, scrollHeight: 719 }) === true,
  '余量超过 8px 应显示');
assert(shouldShowScrollHint() === false && shouldShowScrollHint({}) === false,
  '缺省/空参数不应抛错且返回 false');

section('O-02 帮助浮层接线(源码一致性)');
const help = read('src/ui/help-system.js');
assert(/id="keyhelpcard"/.test(help), '卡片应有稳定 id 供滚动监听与真机守卫定位');
assert(/id="helpscrollhint"/.test(help) && /role="status"/.test(help),
  '应含可发现的滚动提示元素(role=status 供读屏播报)');
assert(/position:sticky;bottom:0/.test(help), '提示条应 sticky 贴底,滚动中始终可见');
assert(/下方还有更多内容，滚动查看/.test(help), '提示文案应为中文且明确「滚动查看」');
assert(/addEventListener\('scroll', updateScrollHint/.test(help), '卡片应监听 scroll 同步提示显隐');
assert(/shown = true;[\s\S]{0,160}updateScrollHint\(\)/.test(help),
  'open() 显示后须复算提示(display:none 时 clientHeight=0 不可信)');
assert(/min-height:44px/.test(help), 'O-01:「开始体验」按钮也应达到 44px 触控目标');

section('O-04 favicon 404 根治(静态资源)');
const html = read('index.html');
assert(/<link rel="icon"[^>]*href="\/favicon\.svg"/.test(html),
  'index.html 应显式声明图标,否则浏览器自动请求 /favicon.ico → 控制台 404');
assert(existsSync(new URL('../public/favicon.svg', import.meta.url)),
  'public/favicon.svg 应存在(Vite 构建时复制到 dist 根)');
const svg = read('public/favicon.svg');
assert(/^<svg[\s\S]*<\/svg>\s*$/.test(svg.trim()) && svg.includes('viewBox'),
  '图标应为合法 SVG(非空、含 viewBox)');
// 仅本地加 link 不够:部署暂存脚本若只同步 assets/*.js,线上仍会缺 favicon.svg。
const deploy = read('scripts/deploy-stage.mjs');
assert(/readdirSync\(distDir, \{ withFileTypes: true \}\)/.test(deploy),
  'O-04:deploy-stage 须同步 dist 根目录静态资源(否则线上图标仍 404)');

section('跨文件一致性(O-03/O-05 不得漂移)');
const rail = buildRailCss();
assert(rail.includes('--dock-h') && rail.includes('--rail-w:310px'), '栏宽/dock 变量应同源');
assert(buildAlarmPlacement().top > 79, '报警面板 top 应避开顶部提示条底边');

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
