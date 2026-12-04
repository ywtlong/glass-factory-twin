// lod-controller 测试(DT-207):选级 + 滞回 + 驻留 + LOD0 并发预算 + 质量档
// 运行:node scripts/test-lod-controller.mjs
import {
  createLodController,
  QUALITY_TIERS,
  LOD_REASON,
} from '../src/core/lod-controller.js';

let pass = 0;
let fail = 0;
function assert(cond, label) {
  if (cond) pass++;
  else { fail++; console.error('  x', label); }
}

// 注入时钟:所有时间断言可精确控制
function makeController(opts = {}) {
  const clock = { t: 0 };
  const ctrl = createLodController({ now: () => clock.t, ...opts });
  return { ctrl, clock };
}

// ---------- 1. 首次选级 ----------
const a = makeController({ maxLod0: 1 });
const d1 = a.ctrl.update({ key: 'furnace', screenHeight: 0.6 });
assert(d1.level === 0 && d1.granted === true, '屏幕高度 60% 首次选级为 LOD0 并拿到名额');
assert(d1.initial === true && d1.changed === false, '首次选级标记 initial=true / changed=false');
assert(d1.previousLevel === null, '首次选级 previousLevel=null');

// ---------- 2. 中景 / 远景档位 ----------
const a2 = makeController({ maxLod0: 2 });
assert(a2.ctrl.update({ key: 'mid', screenHeight: 0.2 }).level === 1, '屏幕高度 20% 归 LOD1');
assert(a2.ctrl.update({ key: 'far', screenHeight: 0.05 }).level === 2, '屏幕高度 5% 且远距离归 LOD2');
assert(a2.ctrl.update({ key: 'near', screenHeight: 0.05, distanceM: 6 }).level === 0, '距离 6m < 10m 直接 LOD0');

// ---------- 3. LOD0 并发预算 ----------
const b = makeController({ maxLod0: 1 });
const b1 = b.ctrl.update({ key: 'f1', screenHeight: 0.8 });
const b2 = b.ctrl.update({ key: 'f2', screenHeight: 0.9 });
assert(b1.level === 0 && b1.budget.used === 1, '第一台拿到 LOD0 名额,budget.used=1');
assert(b2.level === 1 && b2.reason === LOD_REASON.BUDGET, '第二台名额已满被压到 LOD1,reason=budget');
assert(b2.pending === true && b2.granted === false, '名额不足时 pending=true 且 granted=false');
assert(b2.budget.max === 1, 'budget.max 反映当前上限');

// 释放后重试:驻留满足即升级
b.clock.t += 400;
b.ctrl.release('f1');
const b3 = b.ctrl.update({ key: 'f2', screenHeight: 0.9 });
assert(b3.level === 0 && b3.granted === true, 'LOD0 名额释放后待定设备升级到 LOD0');
assert(b3.reason === LOD_REASON.SWITCH && b3.changed === true, '升级记 reason=switch 且 changed=true');
assert(b.ctrl.getLod0Keys().length === 1, 'LOD0 持有者只有 1 台');

// ---------- 4. 最小驻留 ----------
const c = makeController({ maxLod0: 1, dwellMs: 300 });
c.ctrl.update({ key: 'd', screenHeight: 0.05, distanceM: 40 });
c.clock.t += 100;
const cDwell = c.ctrl.update({ key: 'd', screenHeight: 0.9 });
assert(cDwell.level === 2 && cDwell.reason === LOD_REASON.DWELL, '驻留 100ms < 300ms 拒绝切档');
assert(cDwell.changed === false && cDwell.previousLevel === 2, '驻留锁定档位且保留 previousLevel');
c.clock.t += 300;
const cAfter = c.ctrl.update({ key: 'd', screenHeight: 0.9 });
assert(cAfter.level === 0 && cAfter.changed === true, '驻留满 400ms 后允许切到 LOD0');

// ---------- 5. 15% 滞回 ----------
const e = makeController({ maxLod0: 1 });
e.ctrl.update({ key: 'h', screenHeight: 0.5 });
e.clock.t += 400;
const hHold = e.ctrl.update({ key: 'h', screenHeight: 0.33 });
assert(hHold.level === 0 && hHold.reason === LOD_REASON.HYSTERESIS, '33% 未越过滞回边界,保持 LOD0');
e.clock.t += 400;
const hDown = e.ctrl.update({ key: 'h', screenHeight: 0.28 });
assert(hDown.level === 1 && hDown.changed === true, '28% 越过 35%*0.85 边界,降为 LOD1');

// ---------- 6. 预取提示 ----------
const f = makeController({ maxLod0: 2 });
const pf = f.ctrl.update({ key: 'p', screenHeight: 0.25 });
assert(pf.level === 1 && pf.prefetchLevels.includes(0), 'LOD1 在 25% 处预取 LOD0');
const pfFar = f.ctrl.update({ key: 'p2', screenHeight: 0.02 });
assert(pfFar.level === 2 && !pfFar.prefetchLevels.includes(0), '远景不预取 LOD0');

// ---------- 7. 质量档 ----------
const g = makeController({ tier: 'low' });
assert(g.ctrl.getLimits().maxLod0 === 0 && g.ctrl.getLimits().maxLevel === 1, 'low 档读数为 maxLod0=0 / maxLevel=1');
const lowNear = g.ctrl.update({ key: 'low1', screenHeight: 0.9 });
assert(lowNear.level === 1 && lowNear.reason === LOD_REASON.TIER, 'low 档禁 LOD0,近景被压到 LOD1 且 reason=tier');
assert(!lowNear.prefetchLevels.includes(0), 'low 档不预取 LOD0');
const lowFar = g.ctrl.update({ key: 'low2', screenHeight: 0.02 });
assert(lowFar.level === 1, 'low 档最粗只到 LOD1');

const h = makeController({ maxLod0: 2 });
const h1 = h.ctrl.update({ key: 'x1', screenHeight: 0.9 });
const h2 = h.ctrl.update({ key: 'x2', screenHeight: 0.6 });
assert(h1.level === 0 && h2.level === 0, 'maxLod0=2 时两台可同时 LOD0');
const tierSwap = h.ctrl.setQualityTier('low');
assert(tierSwap.demoted.length === 2 && h.ctrl.stats().lod0 === 0, '切到 low 档立即把 2 台 LOD0 降级');
assert(h.ctrl.getLevel('x2') === 1, '被降级设备档位落到 LOD1');

// ---------- 8. 释放与统计 ----------
assert(h.ctrl.release('x1') === true, 'release 已存在设备返回 true');
assert(h.ctrl.release('x1') === false, 'release 不存在设备返回 false');
assert(h.ctrl.getLevel('x1') === null, '释放后 getLevel 为 null');
const st = h.ctrl.stats();
assert(st.tracked === 1 && st.byLevel[1] === 1, 'stats 统计 tracked 与分档数量');

// ---------- 9. 批量更新 ----------
const m = makeController({ maxLod0: 2 });
const many = m.ctrl.updateMany([
  { key: 'm1', screenHeight: 0.6 },
  { key: 'm2', screenHeight: 0.2 },
]);
assert(Array.isArray(many) && many.length === 2, 'updateMany 返回同长度决定数组');
assert(many[0].key === 'm1' && many[1].key === 'm2', 'updateMany 保持输入顺序');

// ---------- 10. 变异体:返回值不泄漏内部状态 ----------
const md = m.ctrl.update({ key: 'm1', screenHeight: 0.6 });
md.prefetchLevels.push(2);
assert(m.ctrl.getLevel('m1') === 0, '外部改决定对象不影响控制器内部档位');
const state = m.ctrl.getState('m1');
state.level = 2;
assert(m.ctrl.getLevel('m1') === 0, 'getState 返回副本,改副本不回写');

// ---------- 11. 非法输入 ----------
let e1 = false;
try { m.ctrl.update({ screenHeight: 0.5 }); } catch { e1 = true; }
assert(e1, '缺少 key 抛 TypeError');
let e2 = false;
try { m.ctrl.update({ key: 'k', screenHeight: Number.NaN }); } catch { e2 = true; }
assert(e2, 'screenHeight=NaN 抛 TypeError');
let e3 = false;
try { createLodController({ maxLod0: -1 }); } catch { e3 = true; }
assert(e3, 'maxLod0=-1 抛 TypeError');
let e4 = false;
try { m.ctrl.setQualityTier('ultra'); } catch { e4 = true; }
assert(e4, '未知质量档抛 TypeError');

// ---------- 12. 质量档常量自检 ----------
assert(QUALITY_TIERS.high.maxLod0 === 2 && QUALITY_TIERS.medium.maxLod0 === 1, 'high/medium 档 LOD0 并发 2/1');

console.log(`\nlod-controller: ${pass} 通过, ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
