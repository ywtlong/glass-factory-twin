// 镜头叙事测试(U-11-08):纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:叙事目录完整性(恰 5 机位、键位唯一、id 唯一)、storyByKey 映射、
// 与 VIEWPRESETS/KEYHINTS 的对齐校验(数字键 5 → story-final 已接入)。
import {
  CAMERA_STORIES, storyByKey, storyKeys, storyIds,
} from '../src/sim/camera-stories.js';
import { VIEWPRESETS, KEYHINTS } from '../src/config/factory-layout.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('叙事目录完整性');
{
  assert(CAMERA_STORIES.length === 5, `应恰 5 个叙事机位,实际 ${CAMERA_STORIES.length}`);
  const keys = storyKeys();
  const ids = storyIds();
  assert(new Set(keys).size === 5, '键位应唯一');
  assert(new Set(ids).size === 5, '机位 id 应唯一');
  assert(keys.join(',') === '1,2,3,4,5', '键位应为 1~5 连续');
  const final = storyByKey('5');
  assert(!!final && final.id === 'story-final' && final.name === '成品收官', '键 5 → 成品收官机位');
  assert(storyByKey('9') === null, '未定义键应返回 null');
  assert(storyByKey(3) && storyByKey(3).id === 'detail', '数字入参应容错');
}

section('与 VIEWPRESETS / KEYHINTS 对齐');
{
  // 每个叙事机位 id 必须存在于 VIEWPRESETS.presets(运镜引擎可飞)
  const presetIds = (VIEWPRESETS.presets || []).map((p) => p.id);
  for (const s of CAMERA_STORIES) {
    assert(presetIds.includes(s.id), `叙事机位 ${s.id} 应在 VIEWPRESETS.presets 中`);
  }
  // 键 5 的 KEYHINTS 条目必须指向 story-final
  const k5 = (KEYHINTS.shortcuts || []).find((e) => e.key === '5');
  assert(!!k5 && k5.view === 'story-final', 'KEYHINTS 键 5 应映射 story-final');
  // 键 1~4 仍指向既有预设(不破坏)
  const k1 = (KEYHINTS.shortcuts || []).find((e) => e.key === '1');
  assert(!!k1 && k1.view === 'overview', '键 1 应仍指向鸟瞰');
  // VIEWPRESETS 共 7 个预设(5 叙事机位 + P2-3 屋顶光伏/屋顶公辅)
  assert(presetIds.length === 7, `VIEWPRESETS 应含 7 个预设,实际 ${presetIds.length}`);
}

section('机位数据合法性');
{
  const final = VIEWPRESETS.presets.find((p) => p.id === 'story-final');
  assert(Array.isArray(final.pos) && final.pos.length === 3, '收官机位 pos 应含 3 坐标');
  assert(Array.isArray(final.target) && final.target.length === 3, '收官机位 target 应含 3 坐标');
  assert(final.pos.every((n) => Number.isFinite(n)), 'pos 应为有限数');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
