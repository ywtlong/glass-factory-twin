// V2-06 智能下钻测试:纯逻辑(node 零 DOM 零 THREE)。
// 覆盖:树结构完整性、drillDown/drillUp 路径正确、非法 id 防御返回 null、
//      focusOf 的 context 结构合法、breadcrumb 标签正确、childrenOf/canDrillDown。
import {
  DRILLDOWN_TREE, LEVELS, drilldownPath, focusOf, drillDown, drillUp,
  breadcrumbOf, childrenOf, canDrillDown, findByNode, normalizePath,
} from '../src/sim/drilldown.js';

let ok = 0, fail = 0;
const log = [];
function section(name) { log.push(`\n# ${name}`); }
function assert(cond, msg) {
  if (cond) { ok++; } else { fail++; log.push(`  ✗ ${msg}`); }
}

section('树结构完整性');
{
  assert(DRILLDOWN_TREE.level === 'root', '根层级应为 root');
  assert(DRILLDOWN_TREE.label === '全厂产能', '根标签应为 全厂产能');
  assert(Array.isArray(DRILLDOWN_TREE.children) && DRILLDOWN_TREE.children.length === 5,
    `根下应恰 5 条产线,实际 ${DRILLDOWN_TREE.children.length}`);
  const lineIds = DRILLDOWN_TREE.children.map((c) => c.id);
  assert(lineIds.join(',') === 'line-cutting,line-edging,line-tempering,line-insulating,line-laminated',
    `产线 id 应齐全:${lineIds.join(',')}`);

  // 产线 → 设备 → 工艺逐层校验
  let deviceCount = 0, processCount = 0;
  for (const line of DRILLDOWN_TREE.children) {
    assert(line.level === 'line', `产线 ${line.id} 的 level 应为 line`);
    assert(Array.isArray(line.children) && line.children.length > 0, `产线 ${line.id} 应有设备子节点`);
    for (const dev of line.children) {
      assert(dev.level === 'device', `设备 ${dev.id} 的 level 应为 device`);
      assert(Array.isArray(dev.children) && dev.children.length > 0, `设备 ${dev.id} 应有工艺子节点`);
      deviceCount++;
      for (const proc of dev.children) {
        assert(proc.level === 'process', `工艺 ${proc.id} 的 level 应为 process`);
        assert(Array.isArray(proc.children) && proc.children.length === 0, `工艺 ${proc.id} 应为叶子`);
        processCount++;
      }
    }
  }
  assert(deviceCount >= 5, `至少 5 台设备,实际 ${deviceCount}`);
  assert(processCount === deviceCount, `每台设备恰 1 个工艺节点(${processCount}/${deviceCount})`);

  // 层级表唯一且有 4 层
  const levelIds = LEVELS.map((l) => l.id);
  assert(levelIds.length === 4 && levelIds.join(',') === 'root,line,device,process',
    'LEVELS 应恰 4 层且顺序正确');
  assert(new Set(levelIds).size === 4, 'LEVELS id 应唯一');
}

section('drilldownPath 路径解析');
{
  // 空链 → 根
  const p0 = drilldownPath([]);
  assert(p0.length === 1 && p0[0].id === 'cap', '空链应返回 [根]');

  // 单层:root → 产线(切割线)
  const p1 = drilldownPath(['line-cutting']);
  assert(p1.length === 2 && p1[0].id === 'cap' && p1[1].id === 'line-cutting', '单层应 [根, 切割线]');

  // 两层:根 → 切割线 → 设备
  const p2 = drilldownPath(['line-cutting', 'dev-cutting']);
  assert(p2.length === 3 && p2[2].id === 'dev-cutting', '两层应含设备');

  // 三层:根 → 切割线 → 设备 → 工艺
  const p3 = drilldownPath(['line-cutting', 'dev-cutting', 'proc-cutting']);
  assert(p3.length === 4 && p3[3].id === 'proc-cutting', '三层应含工艺叶子');
  assert(p3[3].level === 'process', '叶子层级应为 process');
}

section('drillDown 推向深层');
{
  // 根 → 切割线
  const d1 = drillDown([], 'line-cutting');
  assert(d1.join(',') === 'line-cutting', `根下钻切割线:${d1.join(',')}`);
  // 切割线 → 设备
  const d2 = drillDown(d1, 'dev-cutting');
  assert(d2.join(',') === 'line-cutting,dev-cutting', `下钻到设备:${d2.join(',')}`);
  // 设备 → 工艺
  const d3 = drillDown(d2, 'proc-cutting');
  assert(d3.join(',') === 'line-cutting,dev-cutting,proc-cutting', `下钻到工艺:${d3.join(',')}`);
  // 工艺为叶子,再下钻返回原链(尽力而为,不抛错)
  const d4 = drillDown(d3, 'ghost');
  assert(d4.join(',') === d3.join(','), '非法 nextId 应返回原链');
}

section('drillUp 回退上层');
{
  const p = ['line-cutting', 'dev-cutting', 'proc-cutting'];
  const u1 = drillUp(p);
  assert(u1.join(',') === 'line-cutting,dev-cutting', `回退一层:${u1.join(',')}`);
  const u2 = drillUp(u1);
  assert(u2.join(',') === 'line-cutting', `回退两层:${u2.join(',')}`);
  const u3 = drillUp(u2);
  assert(u3.join(',') === '', '回退到根应为空链(等效根)');
  const u4 = drillUp(u3);
  assert(u4.join(',') === '', '根层继续回退应仍为空(越界不抛错)');
  assert(Array.isArray(drillUp(null)) && drillUp(null).join(',') === '', 'null 输入应返回空数组');
}

section('focusOf 焦点与 context');
{
  // 根层
  const f0 = focusOf([]);
  assert(f0 && f0.cameraId === 'cockpit', '根层焦点应为 cockpit');
  assert(Array.isArray(f0.panels) && f0.panels.includes('kpipanel'), '根层面板应含 kpipanel');
  assert(f0.context && f0.context.type === 'root', '根层 context.type 应为 root');
  assert(f0.context.id === 'cap', '根层 context.id 应为 cap');

  // 产线层(钢化线,focus 用叙事机位 detail)
  const fl = focusOf(['line-tempering']);
  assert(fl && fl.cameraId === 'detail', '钢化线焦点应为 detail');
  assert(fl.panels.includes('linepanel') && fl.panels.includes('temppanel'), '钢化线面板应含 linepanel/temppanel');

  // 设备层(钢化加热炉 focus=furnace)
  const fd = focusOf(['line-tempering', 'dev-furnace']);
  assert(fd && fd.focus === 'furnace', '钢化炉焦点应为 furnace');
  assert(fd.context.keep.includes('devicepanel'), '设备层 keep 应含 devicepanel');

  // 工艺层
  const fp = focusOf(['line-tempering', 'dev-furnace', 'proc-tempering']);
  assert(fp && fp.cameraId === 'detail', '工艺层焦点应落回 detail');
  assert(fp.context.type === 'process' && fp.context.keep.includes('temppanel'), '工艺层应为 process 且含 temppanel');

  // 非法路径 → null
  assert(focusOf(['ghost-line']) === null, '非法产线 id 应返回 null');
  assert(focusOf(['line-cutting', 'not-a-device']) === null, '非法设备 id 应返回 null');
  assert(focusOf(null) === null, 'null 应返回 null');
  assert(focusOf(123) === null, '非数组应返回 null');
}

section('breadcrumbOf 标签');
{
  const b0 = breadcrumbOf([]);
  assert(b0.length === 1 && b0[0].label === '全厂产能' && b0[0].level === 'root', '根面包屑应为 全厂产能');

  const b = breadcrumbOf(['line-tempering', 'dev-furnace']);
  const labels = b.map((x) => x.label);
  assert(labels.join(' / ') === '全厂产能 / 钢化线 / 钢化加热炉', `面包屑标签:${labels.join(' / ')}`);
  assert(b[2].level === 'device', '末级 level 应为 device');
  assert(b.every((x) => x.id && x.label), '每级应有 id 与 label');
}

section('childrenOf / canDrillDown');
{
  assert(canDrillDown([]) === true, '根层应可继续下钻');
  const kids = childrenOf(['line-tempering']);
  assert(kids.length === 3 && kids[0].id === 'dev-furnace', '钢化线应含 3 台设备候选');
  assert(canDrillDown(['line-tempering', 'dev-furnace', 'proc-tempering']) === false, '工艺叶子不可再下钻');
  assert(childrenOf(['line-cutting', 'dev-cutting', 'proc-cutting']).length === 0, '工艺叶子 children 为空');
}

section('normalizePath 防御');
{
  assert(normalizePath(['ghost']).length === 0, '首元素非法应截断为空');
  assert(normalizePath(['line-cutting', 'ghost']).map((n) => n.id).join(',') === 'line-cutting', '断链应在非法处截断');
  assert(normalizePath(['cap', 'line-cutting']).map((n) => n.id).join(',') === 'line-cutting', '根 id 应被跳过');
  assert(normalizePath(null).length === 0, 'null 应返回空');
}

console.log(log.join('\n'));
console.log(`\n结果: ${ok} 通过 / ${fail} 失败`);
if (fail > 0) { console.error('FAIL'); process.exit(1); }
console.log('OK');
