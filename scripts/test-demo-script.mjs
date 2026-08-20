// T-070 生产演示剧本 —— 冒烟测试(纯逻辑,零 THREE 零 DOM)
// 覆盖:normalizeDemoScriptSettings 覆盖合并 / scriptDuration / createDemoScript
//   阶段序列推进(到点触发动作)/ 幂等(同阶段不重复)/ 自动结束 / stop / toggle /
//   setSpeed 加速 / 动作异常防御 / snapshot 结构。
import { normalizeDemoScriptSettings, scriptDuration, createDemoScript } from '../src/fx/demo-script.js';
import { DEMOSCRIPT } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`  ✗ ${msg}`); }
};

// ① normalizeDemoScriptSettings:显式覆盖 + 缺省回退
{
  const d = { enabled: true, speed: 1, stages: [], order: {} };
  const o = { speed: 5, extra: 1 };
  const n = normalizeDemoScriptSettings(o, d);
  ok(n.enabled === true, '默认字段回退(enabled)');
  ok(n.speed === 5, '显式字段覆盖(speed=5)');
  ok(n.extra === 1, '覆盖新增字段透传(extra)');
  ok(d.speed === 1, '入参 defaults 不被修改');
}

// ② scriptDuration:末阶段 at = 总时长;空序列 = 0
{
  const ss = [{ at: 0 }, { at: 1.2 }, { at: 3.6 }, { at: 12 }];
  ok(scriptDuration(ss) === 12, `总时长 = 末阶段 at(${scriptDuration(ss)})`);
  ok(scriptDuration([]) === 0, '空阶段序列总时长 0');
  ok(scriptDuration(null) === 0, 'null 阶段序列总时长 0');
}

// ③ 阶段序列推进:at=0 立即执行 + 后续到点触发
{
  const fired = [];
  const s = createDemoScript({
    settings: { speed: 1, stages: [
      { at: 0, act: 'a', note: '第一步' },
      { at: 2, act: 'b', note: '第二步' },
      { at: 4, act: 'c', note: '第三步' },
    ] },
    actions: { a: () => fired.push('a'), b: () => fired.push('b'), c: () => fired.push('c') },
  });
  ok(s.isActive() === false, '初始未播放');
  ok(s.start() === true, 'start 返回 true');
  ok(s.isActive() === true, 'start 后播放中');
  ok(fired.join(',') === 'a', `at=0 阶段立即执行(实际 ${fired.join(',')})`);
  s.update(1.5); // t=1.5 < 2 → 不触发 b
  ok(fired.join(',') === 'a', `t=1.5 未到 b(实际 ${fired.join(',')})`);
  s.update(0.6); // t=2.1 → 触发 b
  ok(fired.join(',') === 'a,b', `t=2.1 触发 b(实际 ${fired.join(',')})`);
  s.update(2); // t=4.1 → 触发 c 并播完自动结束
  ok(fired.join(',') === 'a,b,c', `t=4.1 触发 c(实际 ${fired.join(',')})`);
  ok(s.isActive() === false, '播完全部阶段自动结束');
}

// ④ 幂等:同阶段不重复执行;update 在结束后零开销
{
  let n = 0;
  const s = createDemoScript({
    settings: { stages: [{ at: 0, act: 'x' }] },
    actions: { x: () => { n += 1; } },
  });
  s.start();
  s.update(100);
  s.update(100);
  ok(n === 1, `阶段动作仅执行一次(实际 ${n})`);
}

// ⑤ stop:立即停 + 控制权交还;toggle 播放/停止切换
{
  const s = createDemoScript({
    settings: { stages: [{ at: 0, act: 'a' }, { at: 1, act: 'b' }] },
    actions: { a: () => {}, b: () => {} },
  });
  s.start();
  s.update(0.5);
  s.stop();
  ok(s.isActive() === false, 'stop 后未播放');
  s.update(10); // 已停,不推进
  const snap = s.snapshot();
  ok(snap.stageIndex === 1, `stop 后阶段停留(实际 ${snap.stageIndex})`);
  ok(s.toggle() === true, 'toggle 停止 → 播放');
  ok(s.toggle() === false, 'toggle 播放 → 停止');
}

// ⑥ setSpeed 加速:倍率钳制 0.1~100
{
  const fired = [];
  const s = createDemoScript({
    settings: { speed: 1, stages: [{ at: 0, act: 'a' }, { at: 100, act: 'b' }] },
    actions: { a: () => fired.push('a'), b: () => fired.push('b') },
  });
  s.start();
  s.setSpeed(20);
  s.update(5); // t = 100 → 触发 b(20x 加速)
  ok(fired.join(',') === 'a,b', `setSpeed(20) 加速推进(实际 ${fired.join(',')})`);
  s.setSpeed(0.01); // 钳制到 0.1
  ok(s.snapshot().speed === 0.1, `倍率下钳 0.1(实际 ${s.snapshot().speed})`);
  s.setSpeed(999);
  ok(s.snapshot().speed === 100, `倍率上钳 100(实际 ${s.snapshot().speed})`);
}

// ⑦ 动作异常防御:单阶段动作抛错不中断后续阶段
{
  const fired = [];
  const s = createDemoScript({
    settings: { stages: [{ at: 0, act: 'bad' }, { at: 1, act: 'good' }] },
    actions: { bad: () => { throw new Error('boom'); }, good: () => fired.push('good') },
  });
  s.start();
  s.update(1.5);
  ok(fired.join(',') === 'good', `异常阶段被跳过,后续正常执行(实际 ${fired.join(',')})`);
}

// ⑧ snapshot 结构:播放态/时间/阶段索引/说明/剩余
{
  const s = createDemoScript({
    settings: { stages: [{ at: 0, act: 'a', note: '启动订单' }, { at: 2, act: 'b', note: '快进' }] },
    actions: { a: () => {}, b: () => {} },
  });
  s.start();
  s.update(1);
  const snap = s.snapshot();
  ok(snap.active === true, 'snapshot.active');
  ok(snap.t > 0.9 && snap.t < 1.1, `snapshot.t 推进(实际 ${snap.t})`);
  ok(snap.stageIndex === 1 && snap.stageCount === 2, `阶段索引(${snap.stageIndex}/${snap.stageCount})`);
  ok(snap.note === '启动订单', `snapshot.note 当前阶段说明(实际 ${snap.note})`);
  ok(snap.remaining === 1, `剩余阶段数(${snap.remaining})`);
}

// ⑨ 生产配置 sanity:DEMOSCRIPT 阶段序列合法(单调 at + 动作齐备 + 剧本订单)
//   + T-116 P4-1 理片/排片/配对解说节点契约(3 个 narrate、位于快进与收尾之间、
//     解说词含真实 MES 调度工艺语义)
{
  ok(DEMOSCRIPT.enabled === true, 'DEMOSCRIPT.enabled 默认开');
  const ss = DEMOSCRIPT.stages;
  ok(Array.isArray(ss) && ss.length >= 4, `阶段序列 ≥4 段(实际 ${ss.length})`);
  let prev = -1;
  let mono = true;
  for (const stg of ss) {
    if (stg.at < prev) mono = false;
    prev = stg.at;
    ok(stg.act && typeof stg.act === 'string', `阶段动作名非空(${stg.act})`);
    ok(stg.note && stg.note.length > 0, `阶段中文说明非空(${stg.note})`);
  }
  ok(mono, '阶段 at 单调递增');
  const acts = ss.map((s) => s.act);
  for (const a of ['reset', 'order', 'trace', 'speed30', 'narrate', 'done']) {
    ok(acts.includes(a), `含 ${a} 阶段`);
  }
  // T-116 解说节点契约:恰 3 个 narrate、at 在 speed30(3.6)与 done(12)之间、顺序推进
  const narr = ss.filter((s) => s.act === 'narrate');
  ok(narr.length === 3, `理片/排片/配对解说节点 3 个(实际 ${narr.length})`);
  const spAt = ss.find((s) => s.act === 'speed30')?.at ?? 0;
  const dnAt = ss.find((s) => s.act === 'done')?.at ?? 0;
  ok(narr.every((s) => s.at > spAt && s.at < dnAt), '解说节点位于快进与收尾之间');
  const notes = narr.map((s) => s.note).join('');
  ok(notes.includes('理片'), '解说词含「理片缓存」(切磨连线化散为整)');
  ok(notes.includes('排片'), '解说词含「钢化排片」(按炉幅宽拼整版)');
  ok(notes.includes('配对'), '解说词含「中空配对」(两片成组进线)');
  ok(DEMOSCRIPT.order.id === 'PO-004', `剧本演示订单 PO-004(实际 ${DEMOSCRIPT.order.id})`);
  ok(DEMOSCRIPT.order.type === '中空' && DEMOSCRIPT.order.items.length > 0, '剧本订单类型/规格齐备');
}

console.log(`\ntest-demo-script: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
