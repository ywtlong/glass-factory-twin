// S-05 AGV 真实障碍物避让(LiDAR 风格实时检测)—— 纯逻辑测试
// 验证 forwardObstacleDist / obstacleBrakeMul / setObstacles / 集成巡航
import {
  AgvNav,
  agvPose,
  forwardObstacleDist,
  obstacleBrakeMul,
  routeLength,
} from '../src/simulation/agv-nav.js';

let pass = 0, fail = 0;
function assert(cond, name, extra = '') {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name} ${extra}`); }
}

console.log('== S-05 纯函数 forwardObstacleDist ==');

// 1. 无障碍 = Infinity
assert(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [], { range: 5 }) === Infinity, '无障碍返回 Infinity');
assert(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, null, undefined) === Infinity, 'null 障碍返回 Infinity');

// 2. 前方正对障碍(沿 +X 方向,车头朝 +X)
const d1 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 3, z: 0 }], { range: 5 });
assert(Math.abs(d1 - 3) < 1e-9, `正前方 3m 障碍 → d=3(实测 ${d1})`);

// 3. 锥形外:后方 3m,车头朝 +X → 不应被检测(角度 = π,超过 coneHalf=π/3)
const d2 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: -3, z: 0 }], { range: 5, coneHalf: Math.PI / 3 });
assert(d2 === Infinity, '后方障碍(超出锥角)被忽略');

// 4. 侧面 ±90°:车头朝 +X,障碍在 ±Z(垂直方向) → 不应被检测
const d3 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 1, z: 3 }], { range: 5, coneHalf: Math.PI / 3 });
assert(d3 === Infinity, '侧面障碍(垂直方向)被忽略');

// 5. 锥角内边缘:障碍在前方 30° 方向(车头 +X,coneHalf=π/3 = 60° → 含 30°)
const d4 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 3, z: 1.732 }], { range: 5, coneHalf: Math.PI / 3 });
assert(Number.isFinite(d4) && d4 > 0, `锥角内 30° 方向被检测(d=${d4.toFixed(2)})`);

// 6. 超出 range:不检测
const d5 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 10, z: 0 }], { range: 5 });
assert(d5 === Infinity, '超出 range 障碍被忽略');

// 7. 障碍 r 扣减:o.r=0.5,总距 3 → 净距 2.5
const d6 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 3, z: 0, r: 0.5 }], { range: 5 });
assert(Math.abs(d6 - 2.5) < 1e-9, `障碍 r 扣减(净距 ${d6})`);

// 8. 多障碍取最近
const d7 = forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 4, z: 0 }, { x: 2, z: 0 }], { range: 5 });
assert(Math.abs(d7 - 2) < 1e-9, `多障碍取最近(净距 ${d7})`);

// 9. 防御:非法障碍
assert(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: NaN, z: 0 }], { range: 5 }) === Infinity, 'NaN 障碍忽略');
assert(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [null, undefined, {}], { range: 5 }) === Infinity, 'null/undefined/空对象忽略');
// 自身位置(0 距)按退化情况处理:直接忽略(避免除 0 与"撞自己"误判),返回 Infinity
assert(forwardObstacleDist({ x: 0, z: 0, ry: 0 }, [{ x: 0, z: 0 }], { range: 5 }) === Infinity, '自身位置(0 距)忽略,返回 Infinity');

console.log('\n== S-05 纯函数 obstacleBrakeMul ==');

// 10. range 外 = 1
assert(obstacleBrakeMul(10, { range: 5, hardStop: 1.5 }) === 1, 'range 外 mul=1');
assert(obstacleBrakeMul(5, { range: 5, hardStop: 1.5 }) === 1, 'range 边界 mul=1');
assert(obstacleBrakeMul(Infinity, { range: 5, hardStop: 1.5 }) === 1, 'Infinity mul=1');
assert(obstacleBrakeMul(NaN, { range: 5, hardStop: 1.5 }) === 1, 'NaN mul=1(防御)');

// 11. hardStop 内 = 0
assert(obstacleBrakeMul(0, { range: 5, hardStop: 1.5 }) === 0, 'hardStop 内 mul=0');
assert(obstacleBrakeMul(1.5, { range: 5, hardStop: 1.5 }) === 0, 'hardStop 边界 mul=0');

// 12. 线性插值
const m1 = obstacleBrakeMul(3.25, { range: 5, hardStop: 1.5 }); // (3.25-1.5)/(5-1.5) = 1.75/3.5 = 0.5
assert(Math.abs(m1 - 0.5) < 1e-9, `中段线性插值(3.25m → mul=${m1.toFixed(3)})`);
const m2 = obstacleBrakeMul(2, { range: 5, hardStop: 1.5 }); // (2-1.5)/3.5 ≈ 0.143
assert(m2 > 0 && m2 < 0.5 && Math.abs(m2 - 0.5 / 3.5) < 1e-9, `近距减速(2m → mul=${m2.toFixed(3)})`);

console.log('\n== S-05 AgvNav 集成 ==');

// 13. 集成:无障碍注入 → speed = cfg.speed(零回归)
const cfg1 = {
  speed: 2.2, actRadius: 1.0, actDur: 3.0,
  route: [{ x: 0, z: 0 }, { x: 100, z: 0 }],
  events: [],
  avoid: { x: 0, z: 0, radius: 1, period: 999, window: 0 }, // 关闭 avoid(永远不占用)
  lidar: { range: 5, hardStop: 1.5, coneHalf: Math.PI / 3 },
  fork: { low: 0.32, high: 0.85 },
  initialDist: 0,
};
const nav1 = new AgvNav(cfg1);
nav1.setObstacles(null, null);
nav1.update(0.5);
assert(Math.abs(nav1.speed - 2.2) < 1e-9, `无障碍注入 → 巡航速度 = ${nav1.speed}(期望 2.2)`);
assert(nav1._brakeMul === 1, '无障碍 brakeMul=1');

// 14. 集成:前方 3m 静态障碍 → 减速
const nav2 = new AgvNav(cfg1);
nav2.setObstacles(null, () => [{ x: 3, z: 0, r: 0.5 }]); // 正前方 3m
nav2.update(0.5);
const expectedMul = (3 - 0.5 - 1.5) / (5 - 1.5); // 净距 2.5
assert(nav2._brakeMul > 0 && nav2._brakeMul < 1, `前方 3m 障碍 → brakeMul=${nav2._brakeMul.toFixed(3)} ∈ (0,1)`);
assert(Math.abs(nav2._brakeMul - expectedMul) < 1e-6, `brakeMul 数学一致(${nav2._brakeMul.toFixed(3)} ≈ ${expectedMul.toFixed(3)})`);
assert(nav2.speed < 2.2 && nav2.speed > 0, `速度被制动(实际 ${nav2.speed.toFixed(3)})`);

// 15. 集成:前方 1m 障碍 → 完全停车
const nav3 = new AgvNav(cfg1);
nav3.setObstacles(null, () => [{ x: 1, z: 0, r: 0 }]); // 正前方 1m(净距 < hardStop)
nav3.update(0.5);
assert(nav3._brakeMul === 0, `极近障碍 brakeMul=0(实测 ${nav3._brakeMul})`);
assert(nav3.speed === 0, `极近障碍 speed=0(实测 ${nav3.speed})`);

// 16. 集成:后方/侧方障碍 → 不影响(零回归)
const nav4 = new AgvNav(cfg1);
nav4.setObstacles(null, () => [{ x: -3, z: 0, r: 0.5 }]); // 后方
nav4.update(0.5);
assert(nav4._brakeMul === 1, '后方障碍 brakeMul=1');
assert(Math.abs(nav4.speed - 2.2) < 1e-9, '后方障碍速度不变');

const nav5 = new AgvNav(cfg1);
nav5.setObstacles(null, () => [{ x: 0, z: 3, r: 0.5 }]); // 侧方
nav5.update(0.5);
assert(nav5._brakeMul === 1, '侧方障碍 brakeMul=1');
assert(Math.abs(nav5.speed - 2.2) < 1e-9, '侧方障碍速度不变');

// 17. 集成:peer 障碍(动态)
const nav6 = new AgvNav(cfg1);
let peerPose = { x: 4, z: 0 }; // 正前方 4m
nav6.setObstacles(() => [{ x: peerPose.x, z: peerPose.z, r: 0.5 }], null);
nav6.update(0.5);
assert(nav6._brakeMul > 0 && nav6._brakeMul < 1, `peer 4m 前方 → 减速(brakeMul=${nav6._brakeMul.toFixed(3)})`);
peerPose = { x: 10, z: 0 }; // 远移
nav6.update(0.5);
assert(nav6._brakeMul === 1, 'peer 移远后 → 恢复全速');

// 18. 集成:getter 异常 → 当帧无障碍(零崩溃)
const nav7 = new AgvNav(cfg1);
nav7.setObstacles(() => { throw new Error('sim failure'); }, null);
let crashed = false;
try { nav7.update(0.5); } catch (e) { crashed = true; }
assert(!crashed, 'peer getter 异常不传播(零崩溃)');
assert(nav7._brakeMul === 1, 'getter 异常时 brakeMul=1(按无障碍处理)');

// 19. 集成:setSpeedMul 与 LiDAR 兼容
const nav8 = new AgvNav(cfg1);
nav8.setObstacles(null, () => [{ x: 3, z: 0, r: 0.5 }]); // 减速
nav8.setSpeedMul(0.5); // 班制减速 0.5×
nav8.update(0.5);
// 速度 = cfg.speed × 0.5 × brakeMul
const expectedSpeed8 = 2.2 * 0.5 * ((3 - 0.5 - 1.5) / (5 - 1.5));
assert(Math.abs(nav8.speed - expectedSpeed8) < 1e-6, `班制倍率 × LiDAR mul 兼容(speed=${nav8.speed.toFixed(3)})`);

// 20. 集成:reset 清零 brakeMul
const nav9 = new AgvNav(cfg1);
nav9.setObstacles(null, () => [{ x: 1, z: 0, r: 0 }]);
nav9.update(0.5);
assert(nav9._brakeMul === 0, '重置前 brakeMul=0');
nav9.reset();
assert(nav9._brakeMul === 1, '重置后 brakeMul=1');

// 21. 集成:无 cfg.lidar → 用默认参数(零崩溃,零回归)
const cfgNoLidar = { ...cfg1, lidar: undefined };
const nav10 = new AgvNav(cfgNoLidar);
nav10.setObstacles(null, () => [{ x: 1, z: 0, r: 0 }]);
nav10.update(0.5);
assert(nav10._brakeMul === 0, '无 cfg.lidar 用默认参数(仍能硬停)');

console.log(`\nS-05 结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
