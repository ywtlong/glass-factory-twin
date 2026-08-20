// T-074 客户定制点预留冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:normalizeBrandSettings 默认值 + 部分覆盖合并 + 非法值防御 /
//       buildBrandLogoHtml Logo 位(空 image → 程序化 SVG 占位;有 image → <img>)/
//       buildBrandHtml 品牌栏 HTML(厂名/副标题/强调色装饰/可关副标题)/
//       BRAND 配置自洽(中文厂名、accent/accentAlt 默认 = SCADA 主题现值(视觉零变化)、
//       logo.image 默认空 = 零外部资源)/
//       SCREENMARK.roots 含 brandbar(纯净帧联动隐藏)/
//       applyBrandOverrides 配色覆盖(改 UI_THEME.cyan/orange 对象,默认值 → 零变化)/
//       createBrandBar disabled 分支(node 无 DOM,仅测零 DOM 零变量返回)。
import { BRAND, SCREENMARK } from '../src/config/factory-layout.js';
import { UI_THEME } from '../src/config/ui-theme.js';
import { normalizeBrandSettings, buildBrandLogoHtml, buildBrandHtml, createBrandBar } from '../src/ui/brand-bar.js';
import { applyBrandOverrides } from '../src/ui/theme.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};

console.log('① normalizeBrandSettings:默认值兜底 + 部分覆盖合并');
{
  const s = normalizeBrandSettings({});
  ok(s.enabled === true, `enabled 默认 true(实际 ${s.enabled})`);
  ok(typeof s.factoryName === 'string' && s.factoryName.length > 0, `厂名位有默认值(实际 ${s.factoryName})`);
  ok(s.showSubtitle === true, 'showSubtitle 默认 true');
  ok(s.logo.image === '', 'logo.image 默认空(程序化图形占位,零外部资源)');
  ok(s.logo.size > 0 && s.accent === '#8fd0ff' && s.accentAlt === '#ff9a3c', 'logo.size/accent/accentAlt 默认兜底');
  const s2 = normalizeBrandSettings({ factoryName: '华玻智能制造有限公司', showSubtitle: false, accent: '#00a0e9', accentAlt: '#ff6a00', logo: { image: 'https://x/logo.png', size: 44 } });
  ok(s2.factoryName === '华玻智能制造有限公司', '厂名覆盖生效(客户定制位)');
  ok(s2.showSubtitle === false, 'showSubtitle 覆盖生效');
  ok(s2.accent === '#00a0e9' && s2.accentAlt === '#ff6a00', '配色覆盖生效');
  ok(s2.logo.image === 'https://x/logo.png' && s2.logo.size === 44, 'logo 嵌套覆盖生效');
  const s3 = normalizeBrandSettings({ enabled: false, accent: 'red', factoryName: '  ' });
  ok(s3.enabled === false, 'enabled=false 覆盖生效');
  ok(s3.accent === '#8fd0ff', '非法色值 → 回退默认(不破坏样式)');
  ok(s3.factoryName === '玻璃加工厂数字孪生演示系统', '空白厂名 → 回退默认');
  const s4 = normalizeBrandSettings(null);
  ok(s4.factoryName === BRAND.factoryName && s4.accent === BRAND.accent, '空参数 → 全默认(不抛错)');
}

console.log('② buildBrandLogoHtml:Logo 位(空 image → SVG 占位 / 有 image → img)');
{
  const s = normalizeBrandSettings({});
  const svg = buildBrandLogoHtml(s);
  ok(svg.startsWith('<svg') && svg.includes('viewBox="0 0 30 30"'), '空 image → 程序化 SVG 占位');
  ok(svg.includes(s.accent), `SVG 使用 accent 色(${s.accent})`);
  ok(svg.includes('双片玻璃') === false && svg.includes('aria-label'), 'SVG 含可访问标签');
  const sImg = normalizeBrandSettings({ logo: { image: 'https://cdn.example.com/customer-logo.png' } });
  const img = buildBrandLogoHtml(sImg);
  ok(img.startsWith('<img') && img.includes('customer-logo.png'), '有 image → <img> 直接呈现客户 Logo');
  ok(img.includes('object-fit:contain'), 'img 保持宽高比');
}

console.log('③ buildBrandHtml:品牌栏 HTML(厂名/副标题/强调色装饰/可关副标题)');
{
  const s = normalizeBrandSettings({});
  const html = buildBrandHtml(s);
  ok(html.includes('id="brandbar"'), '品牌栏根元素 #brandbar');
  ok(html.includes(s.factoryName), '厂名文本在位');
  ok(html.includes('id="brandlogo"') && html.includes('id="brandname"'), 'Logo 位 + 厂名位齐备');
  ok(html.includes('id="brandsub"') && html.includes(s.subtitle), '副标题在位');
  ok(html.includes('--scada-brand-accent') || html.includes('background:var(--scada-brand-accent)'), '强调色装饰条用定制变量');
  const sNoSub = normalizeBrandSettings({ showSubtitle: false });
  const htmlNoSub = buildBrandHtml(sNoSub);
  ok(htmlNoSub.includes('brandsub') === false, 'showSubtitle=false → 无副标题节点');
  const sLong = normalizeBrandSettings({ factoryName: '某某玻璃深加工有限公司智能制造数字化工厂建设项目(演示版)' });
  ok(buildBrandHtml(sLong).includes('text-overflow:ellipsis'), '长厂名 → 溢出省略(不撑破布局)');
}

console.log('④ BRAND 配置自洽:默认 = SCADA 主题现值(视觉零变化)/纯净帧联动');
{
  ok(BRAND.enabled === true, 'BRAND 默认启用');
  ok(BRAND.accent.toLowerCase() === UI_THEME.cyan.toLowerCase(), `accent 默认 = UI_THEME.cyan(${UI_THEME.cyan})——视觉零变化`);
  ok(BRAND.accentAlt.toLowerCase() === UI_THEME.orange.toLowerCase(), `accentAlt 默认 = UI_THEME.orange(${UI_THEME.orange})——视觉零变化`);
  ok(SCREENMARK.roots.includes('brandbar'), 'SCREENMARK.roots 含 brandbar(纯净帧一并隐藏)');
  ok(!SCREENMARK.roots.includes('screenmark'), '标记条自身不在隐藏表');
}

console.log('⑤ applyBrandOverrides:配色覆盖语义(改 UI_THEME 对象;默认值 → 零变化)');
{
  const beforeCyan = UI_THEME.cyan;
  const beforeOrange = UI_THEME.orange;
  const r0 = applyBrandOverrides({ accent: beforeCyan, accentAlt: beforeOrange });
  ok(r0.cyan === beforeCyan && r0.orange === beforeOrange, '默认(同值)覆盖 → 零变化');
  ok(UI_THEME.cyan === beforeCyan && UI_THEME.orange === beforeOrange, '同值覆盖不改写对象');
  const r1 = applyBrandOverrides({ accent: '#00a0e9', accentAlt: '#ff6a00' });
  ok(UI_THEME.cyan === '#00a0e9' && UI_THEME.orange === '#ff6a00', '异值覆盖 → UI_THEME 对象更新(canvas 自绘面板实时跟随)');
  ok(r1.cyan === '#00a0e9' && r1.orange === '#ff6a00', '返回覆盖后实际值');
  applyBrandOverrides({}); // 空参数 → 不改写(防御)
  ok(UI_THEME.cyan === '#00a0e9', '空参数覆盖不误改');
  UI_THEME.cyan = beforeCyan; // 还原(不污染后续测试/环境)
  UI_THEME.orange = beforeOrange;
}

console.log('⑥ createBrandBar disabled 分支:零 DOM 零变量(node 无 document 安全)');
{
  const bar = createBrandBar({ settings: { enabled: false } });
  const snap = bar.snapshot();
  ok(snap.enabled === false && snap.hasBar === false, 'disabled → hasBar=false');
  ok(typeof snap.name === 'string', 'disabled 快照仍含厂名(供上层展示)');
}

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
