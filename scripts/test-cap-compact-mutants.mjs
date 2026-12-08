// 变异体反向自证:确认 test-cap-compact 的断言不是恒真
// 每个变异体在内存里改一处行为 → 跑同一断言集 → 必须变红;跑完逐字节还原。
//
// 2026-12-08 收敛整理修三处缺陷(此前能过属**假绿**):
//   ① 基线原取自系统临时目录 `C:/Users/chao/AppData/Local/Temp/cap-panel-good.js`
//      —— 换机或清理临时目录即失效,且与产品代码无关地变红。改为直接读产品源码
//      (已核验两者逐字节一致,基线本就是产品源码的副本)。
//   ② 锚点缺失时原逻辑 `continue` 静默跳过,变异体少杀也不报错。改为计数并判红。
//   ③ 中途中断(Ctrl-C / 未捕获异常)会把产品源码留在**变异状态**且不报错。
//      加 SIGINT/SIGTERM 处理器 + finally 双重还原。
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const P = 'src/ui/cap-panel.js';
// 基线 = 产品源码本身(单一事实源),不再依赖系统临时目录的残留副本。
const good = fs.readFileSync(P, 'utf8');

const MUTS = [
  ['M1 判据退回纯常数 MIN_RENDER_H+60(=156,缺陷①)',
    'const compactNeed = headH + footH + BODY_MIN_H;',
    'const compactNeed = MIN_RENDER_H + 60;'],
  ['M2 页脚高度写死常数(不量 offsetHeight)',
    "const footH = Math.round((root.querySelector('.cap-foot') || {}).offsetHeight || 100);",
    'const footH = 60;'],
  ['M3 BODY_MIN_H 归零(数据区不留高度)',
    'const BODY_MIN_H = 90;',
    'const BODY_MIN_H = 0;'],
  ['M4 resize 只重画 canvas(缺陷③)',
    "const onResize = () => { alignAbove('dt-ops-panel'); drawChart(); };",
    'const onResize = () => { drawChart(); };'],
  ['M5 setCompact 不写 data-auto-compact',
    "root.setAttribute('data-auto-compact', compacted ? '1' : '0');",
    ''],
  ['M6 摘要态 maxHeight 不收敛到 MIN_RENDER_H',
    'const maxH = compacted ? MIN_RENDER_H : avail;',
    'const maxH = avail;'],
  ['M7 恒定不收起(空判据)',
    'setCompact(avail < compactNeed);',
    'setCompact(false);'],
];

// 被测守卫用 `import '../src/ui/cap-panel.js'`,不支持传入路径,
// 因此变异体必须写回原位 —— 所以还原必须可靠(含中断路径)。
function restore() {
  try { fs.writeFileSync(P, good); } catch { /* 尽力而为,下方断言仍会判红 */ }
}
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { restore(); process.exit(130); });
}

let killed = 0;
let anchorMissing = 0;
try {
  for (const [name, from, to] of MUTS) {
    if (!good.includes(from)) {
      console.log(`? 锚点缺失: ${name}`);
      anchorMissing += 1;
      continue;
    }
    fs.writeFileSync(P, good.replace(from, to));
    let out = ''; let code = 0;
    try { out = execSync('node scripts/test-cap-compact.mjs', { encoding: 'utf8' }); } catch (e) { out = e.stdout || ''; code = e.status; }
    const m = out.match(/通过 (\d+) · 失败 (\d+)/);
    const ff = (out.split('\n').find((l) => l.trim().startsWith('✗')) || '').trim().slice(0, 70);
    if (code !== 0) killed += 1;
    console.log(`${code !== 0 ? '✓ 已杀死' : '✗ 存活  '} ${name} | ${m ? `通过 ${m[1]} 失败 ${m[2]}` : '?'} | ${ff}`);
  }
} finally {
  restore();
}

const restored = fs.readFileSync(P, 'utf8') === good;
console.log(`\n变异体杀死 ${killed}/${MUTS.length} · 锚点缺失 ${anchorMissing} · 逐字节还原 ${restored ? '✓' : '✗ 失败'}`);
if (!restored) process.exitCode = 2;
// 锚点缺失 = 变异体被静默跳过 = 假绿,必须判红(纪律:不得留死代码撑判据)
if (anchorMissing > 0) process.exitCode = 1;
if (killed < MUTS.length) process.exitCode = 1;
