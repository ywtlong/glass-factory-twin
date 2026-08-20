// T-067 自动导览模式冒烟测试:纯逻辑部分(node 可测,零 DOM/零 THREE 依赖)
// 覆盖:easeInOutCubic 缓动性质 / normalizeAutoTourSettings 部分覆盖合并 /
//       tourDuration 总时长 / poseAt 关键帧插值(端点/边界连续/单调推进/越界钳制)/
//       createAutoTour 工厂(假 camera/controls:启停/推进/倍率/播完收尾/快照)。
import {
  easeInOutCubic,
  normalizeAutoTourSettings,
  tourDuration,
  poseAt,
  createAutoTour,
} from '../src/fx/auto-tour.js';
import { AUTOTOUR } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; }
  else { fail++; console.error(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('① easeInOutCubic:三次缓动性质(端点/对称/慢起步慢收尾/单调)');
{
  ok(near(easeInOutCubic(0), 0), `ease(0)=0(实际 ${easeInOutCubic(0)})`);
  ok(near(easeInOutCubic(1), 1), `ease(1)=1(实际 ${easeInOutCubic(1)})`);
  ok(near(easeInOutCubic(0.5), 0.5), `ease(0.5)=0.5(实际 ${easeInOutCubic(0.5)})`);
  ok(easeInOutCubic(0.25) < 0.25, `ease(0.25)<0.25 慢起步(实际 ${easeInOutCubic(0.25).toFixed(4)})`);
  ok(easeInOutCubic(0.75) > 0.75, `ease(0.75)>0.75 慢收尾(实际 ${easeInOutCubic(0.75).toFixed(4)})`);
  let mono = true;
  for (let i = 1; i <= 100; i++) {
    if (easeInOutCubic(i / 100) < easeInOutCubic((i - 1) / 100) - 1e-12) mono = false;
  }
  ok(mono, 'ease 在 [0,1] 单调不减');
  ok(near(easeInOutCubic(-0.5), 0) && near(easeInOutCubic(1.5), 1), '越界钳制到 [0,1]');
}

console.log('② normalizeAutoTourSettings:部分覆盖合并(显式覆盖/缺省回退/不修改入参)');
{
  const base = { enabled: true, startDelay: 0.8, speed: 1 };
  const o = normalizeAutoTourSettings({ speed: 3 }, base);
  ok(o.enabled === true && o.startDelay === 0.8, '未覆盖字段回退默认值');
  ok(o.speed === 3, `覆盖字段生效(实际 ${o.speed})`);
  ok(base.speed === 1, '入参未被修改(纯函数)');
  const empty = normalizeAutoTourSettings(null, base);
  ok(empty.speed === 1 && empty.enabled === true, '无覆盖时全默认');
}

console.log('③ tourDuration + AUTOTOUR 配置:三段 30 秒(全厂鸟瞰 10 → 钢化线特写 10 → 数据看板 10)');
{
  const kfs = AUTOTOUR.keyframes;
  ok(Array.isArray(kfs) && kfs.length === 3, `AUTOTOUR.keyframes 3 段(实际 ${kfs && kfs.length})`);
  ok(kfs[0].name === '全厂鸟瞰' && kfs[1].name === '钢化线特写' && kfs[2].name === '数据看板',
     `段名序列 ${kfs.map((k) => k.name).join(' → ')}`);
  ok(near(tourDuration(kfs), 30), `总时长 30s(实际 ${tourDuration(kfs)})`);
  ok(near(tourDuration([{ dur: 5 }, { dur: 7 }]), 12), '多段求和 5+7=12');
  ok(near(tourDuration([]), 0) && near(tourDuration([{ dur: -3 }]), 0), '空/负时长钳制为 0');
  // 首关键帧 = 演示控制台复位目标(开场"所见即所得")
  ok(kfs[0].pos[0] === 60 && kfs[0].pos[1] === 42 && kfs[0].pos[2] === 60,
     `首关键帧位置 = 初始鸟瞰 (60,42,60)(实际 ${kfs[0].pos.join(',')})`);
  ok(kfs[0].target[0] === 0 && kfs[0].target[1] === 4 && kfs[0].target[2] === 0,
     `首关键帧目标 = (0,4,0)(实际 ${kfs[0].target.join(',')})`);
}

console.log('④ poseAt:端点 / 段边界连续 / 段名与进度 / 单调推进');
{
  const kfs = AUTOTOUR.keyframes;
  const p0 = poseAt(kfs, 0);
  ok(near(p0.pos.x, 60) && near(p0.pos.y, 42) && near(p0.pos.z, 60), `t=0 → 首关键帧位置(实际 ${p0.pos.x},${p0.pos.y},${p0.pos.z})`);
  ok(p0.segIndex === 0 && p0.segName === '全厂鸟瞰' && near(p0.progress, 0), `t=0 段 0/全厂鸟瞰/progress 0`);
  // 段边界:段 0 末(t=10)= 段 1 首(t=10)共享关键帧 → 连续
  const b1a = poseAt(kfs, 10 - 1e-6);
  const b1b = poseAt(kfs, 10 + 1e-6);
  ok(near(b1a.pos.x, b1b.pos.x, 1e-3) && near(b1a.pos.y, b1b.pos.y, 1e-3) && near(b1a.pos.z, b1b.pos.z, 1e-3),
     `段边界 t=10 位置连续(前 ${b1a.pos.x.toFixed(2)},后 ${b1b.pos.x.toFixed(2)})`);
  ok(near(b1a.pos.x, kfs[1].pos[0]) && near(b1b.pos.x, kfs[1].pos[0]), `t=10 位置 = 关键帧 1(${kfs[1].pos.join(',')})`);
  const p10 = poseAt(kfs, 10);
  ok(p10.segIndex === 1 && p10.segName === '钢化线特写' && near(p10.progress, 0), 't=10 落入段 1 起点');
  const p15 = poseAt(kfs, 15);
  ok(p15.segIndex === 1 && p15.segName === '钢化线特写' && near(p15.progress, 0.5, 1e-6), `t=15 段 1 中程 progress 0.5(实际 ${p15.progress})`);
  const p20 = poseAt(kfs, 20);
  ok(p20.segIndex === 2 && p20.segName === '数据看板' && near(p20.progress, 0), 't=20 落入段 2 起点(数据看板)');
  const pend = poseAt(kfs, 30);
  ok(near(pend.pos.x, 40) && near(pend.pos.y, 24) && near(pend.pos.z, 42), `t=30 → 末关键帧 (40,24,42)(实际 ${pend.pos.x},${pend.pos.y},${pend.pos.z})`);
  ok(pend.segIndex === 2 && pend.segName === '数据看板' && near(pend.progress, 1), 't=30 段 2 末 progress 1');
  // 越界钳制
  const pneg = poseAt(kfs, -5);
  ok(near(pneg.pos.x, 60) && pneg.progress === 0, 't<0 钳制到首关键帧');
  const pbig = poseAt(kfs, 999);
  ok(near(pbig.pos.x, 40) && pbig.progress === 1 && pbig.segName === '数据看板', 't 超总时长钳制到末关键帧');
  // 单调推进:同段内位置随 t 单调(投影到首末关键帧连线方向的位移 > 0)
  let moving = true;
  let prevDist = 0;
  for (let i = 1; i <= 20; i++) {
    const a = poseAt(kfs, 0 + (i - 1) * 0.5);
    const b = poseAt(kfs, 0 + i * 0.5);
    const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z);
    if (d < 1e-12 && i < 20) moving = false; // 仅边界点允许位移为 0
    prevDist = d;
  }
  ok(moving, '段 0 内相机持续移动(位移>0)');
  // 端点/单关键帧守卫:单关键帧 = 无飞行段,其 dur 为停留时长 → 按停留进度返回该帧
  const single = poseAt([{ name: '仅一帧', dur: 5, pos: [1, 2, 3], target: [0, 0, 0] }], 2);
  ok(single.segIndex === 0 && near(single.pos.x, 1) && near(single.pos.y, 2) && near(single.pos.z, 3) &&
     near(single.progress, 0.4, 1e-9), `单关键帧按停留进度返回该帧(progress=${single.progress})`);
  const none = poseAt([], 1);
  ok(none.segIndex === -1 && none.pos.x === 0, '空关键帧安全返回原点');
}

console.log('⑤ createAutoTour 工厂:假 camera/controls(启停/推进/倍率/播完收尾/快照)');
{
  const writes = [];
  const fakeCam = { position: { set(x, y, z) { writes.push(['p', x, y, z]); this._p = [x, y, z]; } } };
  const fakeCtl = { target: { set(x, y, z) { writes.push(['t', x, y, z]); this._t = [x, y, z]; } }, update() { writes.push(['u']); } };
  const tour = createAutoTour({ camera: fakeCam, controls: fakeCtl, settings: AUTOTOUR });
  ok(typeof tour.start === 'function' && typeof tour.update === 'function' && typeof tour.snapshot === 'function', '工厂返回完整接口');
  ok(tour.isActive() === false, '初始未播放');
  ok(tour.start() === true && tour.isActive() === true, 'start 进入播放态');
  ok(tour.update(0.5) === true, 'update 播放中返回 true');
  const s1 = tour.snapshot();
  ok(near(s1.t, 0.5) && s1.active === true && s1.segIndex === 0, `推进 0.5s(实际 t=${s1.t},seg=${s1.segIndex})`);
  ok(writes.length >= 3, `每帧写 位置+目标+update(实际 ${writes.length} 次)`);
  // 倍率:10x 推进 1s → t 增 10
  tour.setSpeed(10);
  tour.update(1);
  const s2 = tour.snapshot();
  ok(near(s2.t, 10.5, 1e-6), `10x 推进 1s → t=10.5(实际 ${s2.t})`);
  // 播完:剩余 19.5s × 10x → 1.95s update 即完成,停在末关键帧并自动结束
  tour.update(1.95);
  const s3 = tour.snapshot();
  ok(s3.active === false, '播完自动结束(active=false)');
  ok(near(s3.t, 30, 1e-6), `播完 t 停在总时长(实际 ${s3.t})`);
  ok(near(s3.pos.x, 40) && near(s3.pos.y, 24) && near(s3.pos.z, 42) && s3.segName === '数据看板',
     `停在末关键帧(数据看板机位 ${s3.pos.x},${s3.pos.y},${s3.pos.z})`);
  const wBefore = writes.length;
  tour.update(1);
  ok(writes.length === wBefore, '结束后 update 零写入(零开销)');
  // 重播:start 归零
  tour.start();
  const s4 = tour.snapshot();
  ok(s4.active === true && near(s4.t, 0), '重播 start 归零从头开始');
  tour.stop();
  ok(tour.isActive() === false, 'stop 停止');
  const wAfter = writes.length;
  tour.update(1);
  ok(writes.length === wAfter, 'stop 后 update 不推进');
  // toggle:停止 → 重播;再 toggle → 停止
  ok(tour.toggle() === true && tour.isActive() === true, 'toggle 停止→重播');
  ok(tour.toggle() === false && tour.isActive() === false, 'toggle 重播→停止');
}

console.log(`\nT-067 auto-tour 冒烟:${pass}/${pass + fail} 通过`);
if (fail > 0) process.exit(1);
