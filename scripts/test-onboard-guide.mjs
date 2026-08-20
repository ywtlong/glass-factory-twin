// 引导层测试(U-11-02):纯逻辑(node 零 DOM)+ 受 document 守卫的 DOM 冒烟。
// 覆盖:配置归一(autoCollapseMs)、已阅记忆读写、显示判定、左下角小卡无全屏遮罩、收起把手。
import {
  normalizeGuideSettings, buildGuideSteps, readGuideSeen, writeGuideSeen, shouldShowGuide,
} from '../src/ui/onboard-guide.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

// ---------- 纯逻辑(node 零 DOM) ----------
section('配置归一 autoCollapseMs');
{
  const s0 = normalizeGuideSettings({});
  assert(s0.autoCollapseMs === 3000, `默认 autoCollapseMs 应为 3000,实际 ${s0.autoCollapseMs}`);
  const s1 = normalizeGuideSettings({ autoCollapseMs: 5000 });
  assert(s1.autoCollapseMs === 5000, `覆盖 autoCollapseMs 应为 5000,实际 ${s1.autoCollapseMs}`);
  const s2 = normalizeGuideSettings({ autoCollapseMs: 'x' });
  assert(Number.isFinite(s2.autoCollapseMs) && s2.autoCollapseMs === 3000, '非法 autoCollapseMs 应回退默认 3000');
}

section('已阅记忆读写(异常守卫)');
{
  const mem = {};
  const fake = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert(readGuideSeen(fake, 'k') === false, '未写过应返回 false');
  assert(writeGuideSeen(fake, 'k', true) === true, '写入应成功');
  assert(readGuideSeen(fake, 'k') === true, '写过应返回 true');
  assert(writeGuideSeen(null, 'k', true) === false, '无 storage 写入应返回 false(不抛错)');
  assert(readGuideSeen(null, 'k') === false, '无 storage 读取应返回 false(不抛错)');
}

section('显示判定');
{
  const s = normalizeGuideSettings({ enabled: true });
  assert(shouldShowGuide(s, false, false) === true, '未看过应显示');
  assert(shouldShowGuide(s, true, false) === false, '已看过应不显示');
  assert(shouldShowGuide(s, true, true) === true, '强制应显示');
  assert(shouldShowGuide(normalizeGuideSettings({ enabled: false }), false, false) === false, '总开关关应不显示');
}

section('步骤归集');
{
  const g = buildGuideSteps({ steps: [{ title: 'A', desc: 'a' }, { title: 'B', desc: 'b' }] });
  assert(g.steps.length === 2 && g.steps[0].index === 1 && g.steps[1].index === 2, '步骤应带序号 1/2');
  assert(g.title === '玻璃加工厂数字孪生演示', '应取默认标题');
}

// ---------- DOM 冒烟(仅当 document 存在;node 跳过,浏览器/自动化跑) ----------
section('DOM 冒烟(需 document)');
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  // 动态导入工厂(避免 node 无 document 时创建 DOM)
  const { createOnboardGuide } = await import('../src/ui/onboard-guide.js');
  const guide = createOnboardGuide({ settings: { enabled: true, auto: false }, auto: false });
  guide.open();
  const ov = document.getElementById('guideoverlay');
  assert(!!ov, '引导容器应已创建');
  if (ov) {
    const css = ov.style.cssText;
    assert(!/inset:\s*0/.test(css), 'U-11-02:引导容器不应全屏 inset:0(不再腰斩场景)');
    assert(/left:\s*16px/.test(css) && /bottom:\s*16px/.test(css), 'U-11-02:小卡应锚定视口左下角');
    assert(!/rgba\(4,7,12,\.55\)/.test(css), 'U-11-02:不应有全屏半透明遮罩');
    const card = document.getElementById('guidecard');
    assert(!!card && /280px/.test(card.style.cssText), '小卡宽度应约 280px');
    const handle = document.getElementById('guidehandle');
    assert(!!handle, '收起把手应已创建');
  }
  guide.close();
  const ovAfter = document.getElementById('guideoverlay');
  assert(ovAfter && ovAfter.style.display === 'none', 'close 后应隐藏引导');
} else {
  log.push('  (node 无 document,跳过 DOM 冒烟 —— 由浏览器自动化/截图验证)');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
