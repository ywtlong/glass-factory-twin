// 报警面板置顶测试(V2-03):纯逻辑(node 零 DOM)。
// 覆盖:buildAlarmPlacement 顶右锚点(不再与 dock 同区)、buildAlarmCssText 含关键定位、
// z-index 高于边缘栏/设备面板。
import { buildAlarmPlacement, buildAlarmCssText } from '../src/ui/alarm-panel.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('buildAlarmPlacement(顶右锚点,不再与 dock 同区)');
{
  const p = buildAlarmPlacement();
  assert(p.top === 56, `顶部锚点 top=56(避开品牌栏 top:12),实际 ${p.top}`);
  assert(p.right === 12, `顶右 right=12,实际 ${p.right}`);
  assert(p.zIndex === 5, `z-index=5(高于边缘栏 4/设备面板 3),实际 ${p.zIndex}`);
  assert(p.width === 520, `宽 520,实际 ${p.width}`);
  // 关键:不再有 bottom 定位(底部分区留给 dock/操作)
  assert(!('bottom' in p), '不应再含 bottom(' + JSON.stringify(p) + ')');
}

section('buildAlarmCssText(关键定位)');
{
  const css = buildAlarmCssText();
  assert(css.includes('top:56px'), '应含 top:56px(顶部固定)');
  assert(css.includes('right:12px'), '应含 right:12px(顶右锚点)');
  assert(css.includes('z-index:5'), '应含 z-index:5');
  assert(!css.includes('bottom:12px'), '不应再 bottom:12px(与 dock 争区)');
  assert(!css.includes('left:50%') && !css.includes('translateX'), '不应再水平居中(改用顶右)');
  assert(css.includes('flex-direction:column') && css.includes('overflow:hidden'), '应保持纵向 flex + 溢出裁剪');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
