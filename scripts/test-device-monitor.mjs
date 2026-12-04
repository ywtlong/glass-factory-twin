// T-049 设备监控冒烟测试(node 直跑):DEVICE_DEFS 完整性 / 运行时间累计 /
// 暂停冻结 / 重置归零 / 快照组织 / 报警规则 / 状态派生 / 参数格式化
// 用法:node scripts/test-device-monitor.mjs(纯逻辑零 THREE,无需构建)
import { DeviceMonitor, DEVICE_DEFS } from '../src/data/device-monitor.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① DEVICE_DEFS 定义表完整性(27 台设备,面板结构齐备)');
const keys = Object.keys(DEVICE_DEFS);
console.log(`   设备数: ${keys.length}`);
ok(keys.length === 27, `27 台可点击设备(实际 ${keys.length};A1-1bc 新增丁基胶涂布机/分子筛灌装机)`);
const expected = ['cutting', 'breaktab', 'loading', 'edging', 'lasermark', 'washing', 'edgedown', 'deedgem', 'iglight', 'uptable', 'furnace', 'quench', 'downTable', 'hstfurnace', 'vwash', 'igpress', 'glue', 'butylcoat', 'molsieve', 'igflip', 'lamwash', 'lamination', 'vacpress', 'autoclave', 'agv', 'agv2', 'asrs'];
ok(expected.every((k) => DEVICE_DEFS[k]), `设备键齐全:${expected.join('/')}`);
ok(Object.values(DEVICE_DEFS).every((d) => d.name && d.params && d.params.length > 0), `每台设备有中文名 + 至少 1 行参数`);
ok(Object.values(DEVICE_DEFS).every((d) => typeof d.markerY === 'number' && d.markerY > 0), `每台设备有监控环悬浮高 markerY > 0`);
ok(Object.values(DEVICE_DEFS).every((d) => Array.isArray(d.rules)), `每台设备有报警规则数组(可空)`);

console.log('② 运行时间累计(有状态:δ>0 累计,δ=0 冻结)');
const m = new DeviceMonitor();
ok(Object.keys(m.uptime).length === 27 && Object.values(m.uptime).every((v) => v === 0), `初始 uptime 27 键全 0`);
m.update(2, { furnace: { active: true, params: { t1: 620 } } });
m.update(2.5, {});
ok(m.uptime.furnace === 4.5, `累计 2+2.5=4.5s(实际 ${m.uptime.furnace})`);
ok(m.simT === 4.5, `simT 同步累计 4.5(实际 ${m.simT})`);
m.update(0, {}); // 暂停:δ=0 冻结
ok(m.uptime.furnace === 4.5, `δ=0(暂停)运行时间冻结(实际 ${m.uptime.furnace})`);
m.update(3, {});
ok(m.uptime.furnace === 7.5, `恢复推进 4.5+3=7.5(实际 ${m.uptime.furnace})`);
m.reset();
ok(Object.values(m.uptime).every((v) => v === 0) && m.simT === 0, `reset 运行时间/仿真时间归零`);

console.log('③ 快照组织(参数行/文本格式/单位)');
m.update(10, {
  edging: { active: true, params: { wheelRpm: 76.4, mistPct: 85, workCount: 3 } },
  agv: { active: true, params: { speed: 2.2, accelMs2: 0.35, navMm: 10, waiting: 0, taskText: '巡航', forkCm: 85 } },
  furnace: { active: true, params: { t1: 621.3, loadPct: 50, tempOver: 0, workCount: 14 } },
});
const sEdg = m.snapshot('edging');
ok(sEdg !== null && sEdg.name === '四边磨边机', `快照设备名正确(${sEdg && sEdg.name})`);
ok(sEdg.params.length === 3, `磨边机 3 行参数(实际 ${sEdg.params.length})`);
ok(sEdg.params[0].text === '76', `磨轮转速整数格式 76(实际 ${sEdg.params[0].text})`);
ok(sEdg.params[1].text === '85', `水雾 % 整数格式 85(实际 ${sEdg.params[1].text})`);
ok(sEdg.params[0].unit === 'rpm' && sEdg.params[0].name === '磨轮转速', `参数名称/单位正确`);
const sAgv = m.snapshot('agv');
// 按键名查行(不依赖位置下标 —— A1-1d 残余新增「额定载重/最小转弯半径」两行后仍稳定)
const agvTask = sAgv.params.find((p) => p.name === '当前任务');
const agvFork = sAgv.params.find((p) => p.name === '货叉高度');
ok(agvTask && agvTask.text === '巡航', `文本型参数原样显示(${agvTask && agvTask.text})`);
ok(agvFork && agvFork.text === '85', `AGV 货叉高度 cm(${agvFork && agvFork.text})`);
ok(sAgv.params.some((p) => p.name === '额定载重') && sAgv.params.some((p) => p.name === '最小转弯半径'), 'AGV 面板含 额定载重/最小转弯半径 行');
ok(m.snapshot('unknown') === null, `未知 devKey → null`);
ok(m.snapshot('glue').params[0].text === '--', `未采集参数显示 --(防 undefined 崩溃)`);
ok(Math.floor(m.uptime.edging) === 10, `快照 uptime 取整 10s(实际 ${sEdg.uptime})`);

console.log('④ 报警规则(演示级派生,可测)');
// 炉温超限 → alarm(红)
m.update(0, { furnace: { active: true, params: { t1: 700, t2: 730, t3: 721, t4: 690, loadPct: 50, tempOver: 1, workCount: 14 } } });
const sFurn = m.snapshot('furnace');
ok(sFurn.alerts.some((a) => a.level === 'alarm' && a.text.includes('超限')), `炉温超限 → 红色报警(${sFurn.alerts.map((a) => a.text).join('/')})`);
ok(sFurn.status.text === '报警', `报警时状态=报警(实际 ${sFurn.status.text})`);
// 釜压偏高 → warn(黄)
m.update(0, { autoclave: { active: true, params: { pressure: 1.6, temp: 132, doorOpen: 0 } } });
const sAc = m.snapshot('autoclave');
ok(sAc.alerts.some((a) => a.level === 'warn' && a.text.includes('偏高')), `釜压偏高 → 黄色警示(${sAc.alerts.map((a) => a.text).join('/')})`);
ok(sAc.status.text === '警示', `警示时状态=警示(实际 ${sAc.status.text})`);
// AGV 让行 → warn
m.update(0, { agv: { active: true, params: { speed: 0, accelMs2: 0.35, navMm: 10, waiting: 1, taskText: '让行中', forkCm: 85 } } });
const sAgv2 = m.snapshot('agv');
ok(sAgv2.alerts.some((a) => a.level === 'warn' && a.text.includes('让行')), `AGV 交叉口让行 → 警示(${sAgv2.alerts.map((a) => a.text).join('/')})`);
// 磨轮空转(<30rpm)→ warn(空载待料提示)
m.update(0, { edging: { active: false, params: { wheelRpm: 19, mistPct: 0, workCount: 0 } } });
const sEdg2 = m.snapshot('edging');
ok(sEdg2.alerts.some((a) => a.level === 'warn' && a.text.includes('空转')), `磨轮空转(<30rpm)→ 警示(${sEdg2.alerts.map((a) => a.text).join('/')})`);
// 无规则命中 → 无报警
m.update(0, { washing: { active: true, params: { beltSpeed: 0.35, brushRpm: 120, workCount: 1 } } });
ok(m.snapshot('washing').alerts.length === 0, `正常工况无报警`);

console.log('⑤ 状态派生(运行/待机/报警优先级)');
m.update(0, { igpress: { active: true, params: { pressMpa: 0.85, workCount: 1 } } });
ok(m.snapshot('igpress').status.text === '运行中', `有在制 → 运行中(实际 ${m.snapshot('igpress').status.text})`);
m.update(0, { igpress: { active: false, params: { pressMpa: 0.5, workCount: 0 } } });
ok(m.snapshot('igpress').status.text === '待机', `无在制 → 待机(实际 ${m.snapshot('igpress').status.text})`);
// 恒转设备(炉/釜/AGV/堆垛机)无 inLines → 即便 active=false 也运行中
m.update(0, { asrs: { active: false, params: { modeText: '待命', taskCount: 5, forkCm: 0 } } });
ok(m.snapshot('asrs').status.text === '运行中', `恒转设备(堆垛机)持续运行(实际 ${m.snapshot('asrs').status.text})`);
// 报警优先于运行
m.update(0, { furnace: { active: true, params: { t1: 700, t2: 740, t3: 721, t4: 690, loadPct: 50, tempOver: 1, workCount: 14 } } });
ok(m.snapshot('furnace').status.text === '报警', `报警优先于运行状态(实际 ${m.snapshot('furnace').status.text})`);

console.log('⑥ 与全厂仿真同源抽查(炉温 = tempSim 同源值透传)');
m.update(0, { furnace: { active: true, params: { t1: 618.6, t2: 699.1, t3: 710.8, t4: 680.6, loadPct: 50, tempOver: 0, workCount: 14 } } });
const sFurn2 = m.snapshot('furnace');
ok(sFurn2.params[0].text === '619', `预热区温度 618.6 → 619℃(实际 ${sFurn2.params[0].text})`);
ok(sFurn2.params[1].text === '699', `高温区温度 699.1 → 699℃(实际 ${sFurn2.params[1].text})`);
ok(sFurn2.params[5].text === '14', `在制 14 片透传(实际 ${sFurn2.params[5].text})`);

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail ? 1 : 0);
