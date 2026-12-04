// 变异体反向自证:确认 test-cap-compact 的断言不是恒真
// 每个变异体在内存里改一处行为 → 跑同一断言集 → 必须变红;跑完逐字节还原。
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const P = 'src/ui/cap-panel.js';
const GOOD = 'C:/Users/chao/AppData/Local/Temp/cap-panel-good.js';
const good = fs.readFileSync(GOOD, 'utf8');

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

let killed = 0;
for (const [name, from, to] of MUTS) {
  if (!good.includes(from)) { console.log(`? 锚点缺失: ${name}`); continue; }
  fs.writeFileSync(P, good.replace(from, to));
  let out = ''; let code = 0;
  try { out = execSync('node scripts/test-cap-compact.mjs', { encoding: 'utf8' }); } catch (e) { out = e.stdout || ''; code = e.status; }
  const m = out.match(/通过 (\d+) · 失败 (\d+)/);
  const ff = (out.split('\n').find((l) => l.trim().startsWith('✗')) || '').trim().slice(0, 70);
  if (code !== 0) killed += 1;
  console.log(`${code !== 0 ? '✓ 已杀死' : '✗ 存活  '} ${name} | ${m ? `通过 ${m[1]} 失败 ${m[2]}` : '?'} | ${ff}`);
}
fs.writeFileSync(P, good);
const restored = fs.readFileSync(P, 'utf8') === good;
console.log(`\n变异体杀死 ${killed}/${MUTS.length} · 逐字节还原 ${restored ? '✓' : '✗ 失败'}`);
if (!restored) process.exitCode = 2;
if (killed < MUTS.length) process.exitCode = 1;
