// T-132 全流程跟随演示冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:FOLLOW_FLOW 配置契约(7 阶段 / 顺序 / 坐标 / 字幕)+ createAutoTour 以 FOLLOW_FLOW
// 为关键帧时(即 main.js 中 followFlow 实例同款引擎)的启停/推进/阶段流转/播完收尾/快照。
import {
  tourDuration,
  poseAt,
  createAutoTour,
} from '../src/fx/auto-tour.js';
import { FOLLOW_FLOW } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① FOLLOW_FLOW 配置契约:7 阶段 / 顺序 / 坐标 / 字幕');
{
  const kfs = FOLLOW_FLOW.keyframes;
  ok(FOLLOW_FLOW.enabled === true, 'FOLLOW_FLOW.enabled=true(跟随演示开关)');
  ok(Array.isArray(kfs) && kfs.length === 7, `7 个跟随阶段(实际 ${kfs && kfs.length})`);
  const names = kfs.map((k) => k.name);
  ok(
    JSON.stringify(names) === JSON.stringify(['原片领料出库', '切割打码', '磨边清洗', '钢化(分支点)', '中空合成(分支A)', '夹胶合成(并行分支B)', '成品入库']),
    `阶段顺序 = 原片→切割→磨边→钢化→中空→夹胶→成品(实际 ${names.join(' → ')})`,
  );
  // 每个关键帧字段完整
  let fieldOk = true;
  for (const k of kfs) {
    if (!k.name || !(k.dur > 0) || !Array.isArray(k.pos) || k.pos.length !== 3 ||
        !Array.isArray(k.target) || k.target.length !== 3 || typeof k.caption !== 'string' || !k.caption) {
      fieldOk = false;
    }
  }
  ok(fieldOk, '每个关键帧含 name/dur>0/pos[3]/target[3]/caption 非空');
  // 坐标有限且落于厂区范围(地坪 140×100,世界坐标 x,z ∈ [-70,70]/[-50,50] 留余量)
  let coordOk = true;
  for (const k of kfs) {
    for (const v of [...k.pos, ...k.target]) {
      if (!Number.isFinite(v) || Math.abs(v) > 80) coordOk = false;
    }
  }
  ok(coordOk, '所有 pos/target 坐标有限且在厂区合理范围(≤80)');
  // 首尾阶段回到原片/仓储区(闭环:出库 ↔ 入库)
  // 闭环区:首末关键帧回到西侧原片/仓储区(z≈-22 原料区仓储,T-136 西迁后)
  ok(kfs[0].target[2] <= -25 && kfs[6].target[2] <= -25, '首尾阶段注视点回到西侧原料区(z≤-25 仓储区,T-136 西迁)');
}

console.log('② 总时长 + 首末关键帧');
{
  const kfs = FOLLOW_FLOW.keyframes;
  ok(near(tourDuration(kfs), 63), `总时长 7×9=63s(实际 ${tourDuration(kfs)})`);
  // 末关键帧与首同机位(闭环回到仓储)
  // T-136 末关键帧机位同步西移至 (-30,16,-22),与首闭环(原片西↔成品东已闭环)
  ok(kfs[0].pos[0] === -30 && kfs[0].pos[1] === 16 && kfs[0].pos[2] === -22, `首关键帧机位 (-30,16,-22) T-136 西迁(实 ${kfs[0].pos.join(',')})`);
  ok(kfs[6].pos[0] === -30 && kfs[6].pos[2] === -22, `末关键帧机位 = 首(闭环) T-136 西迁(实 ${kfs[6].pos.join(',')})`);
}

console.log('③ poseAt:全流程阶段边界连续 / 段名顺序');
{
  const kfs = FOLLOW_FLOW.keyframes;
  // 段边界连续(共享关键帧)
  const b = poseAt(kfs, 9 - 1e-6);
  const a = poseAt(kfs, 9 + 1e-6);
  ok(near(b.pos.x, a.pos.x, 1e-3) && near(b.pos.z, a.pos.z, 1e-3), `t=9 段边界位置连续(前 ${b.pos.x.toFixed(2)},后 ${a.pos.x.toFixed(2)})`);
  // 中点落入正确段
  const pm = poseAt(kfs, 4.5);
  ok(pm.segIndex === 0 && pm.segName === '原片领料出库', `t=4.5 段 0 原片领料出库(实际 ${pm.segName})`);
  const pEnd = poseAt(kfs, 63);
  ok(pEnd.segIndex === 6 && pEnd.segName === '成品入库' && near(pEnd.progress, 1), 't=63 末段 成品入库 progress 1');
}

console.log('④ createAutoTour(FOLLOW_FLOW):启停/推进/7 阶段流转/播完收尾/快照');
{
  const writes = [];
  const fakeCam = { position: { set(x, y, z) { writes.push(['p', x, y, z]); this._p = [x, y, z]; } } };
  const fakeCtl = { target: { set(x, y, z) { writes.push(['t', x, y, z]); this._t = [x, y, z]; } }, update() { writes.push(['u']); } };
  // 与 main.js followFlow 同款实例化(createAutoTour + FOLLOW_FLOW 设置)
  const tour = createAutoTour({ camera: fakeCam, controls: fakeCtl, settings: FOLLOW_FLOW });
  ok(typeof tour.start === 'function' && typeof tour.update === 'function' && typeof tour.snapshot === 'function', '工厂返回完整接口');
  ok(tour.isActive() === false, '初始未播放');
  ok(tour.start() === true && tour.isActive() === true, 'start 进入播放态');
  // 推进若干步,验证 segIndex 依次经过 0..6
  const seen = new Set();
  let prevT = 0;
  tour.setSpeed(1);
  for (let i = 0; i < 70; i++) {
    tour.update(1); // 每步 1s,共 70s 覆盖 63s 全长
    const s = tour.snapshot();
    seen.add(s.segIndex);
    prevT = s.t;
  }
  ok(seen.size === 7, `7 个阶段全部被经过(实际经过 ${seen.size} 个:${[...seen].sort().join(',')})`);
  ok(tour.snapshot().active === false, '播完自动结束(active=false)');
  // 结束后 update 零写入(零开销)
  const wBefore = writes.length;
  tour.update(1);
  ok(writes.length === wBefore, '结束后 update 零写入(零开销)');
  ok(prevT >= 63, `推进累计 t 覆盖全长(实际 t=${prevT.toFixed(1)})`);
}

console.log(`\n通过 ${pass} 项,失败 ${fail} 项`);
process.exit(fail === 0 ? 0 : 1);
