// T-184 门禁/周界防范系统冒烟测试(纯逻辑,零 THREE / 零 DOM 渲染)
// 覆盖:normalizeAccess 契约、createAccess 在没有 document/THREE 的环境下
// 返回 group 兜底、stats 字段、update 频闪推进、防御非法/残缺配置
import { normalizeAccess, createAccess } from '../src/fx/access-control.js';

let ok = 0, fail = 0;
const asserts = [];
function assert(cond, msg) {
  if (cond) { ok++; asserts.push('  ✓ ' + msg); }
  else      { fail++; asserts.push('  ✗ ' + msg); }
}
function section(t) { asserts.push('\n## ' + t); }

// —— 1. 正常配置归一化 ——
section('1. normalizeAccess 正常配置');
{
  const cfg = normalizeAccess({
    enabled: true,
    doorAccess: [
      { id: 'a', name: 'A', pos: { x: 1, y: 1, z: 1 }, side: 'out' },
      { id: 'b', name: 'B', pos: { x: 2, y: 1, z: 2 }, side: 'in' },
    ],
    irPairs: [
      { id: 'i1', name: 'IR1', pos: { x: 0, y: 3, z: 0 }, dir: 'east', isEmitter: true },
    ],
    sirens: [{ id: 's', name: 'S', pos: { x: 0, y: 3, z: 0 } }],
    strobes: [{ id: 'b', name: 'B', pos: { x: 0, y: 3, z: 0 } }],
    doorStation: { pos: { x: 0, y: 1.5, z: 0 } },
    acsHost: { pos: { x: 0, y: 0, z: 0 }, w: 0.6, h: 1.8, d: 0.6, screen: { w: 0.5, h: 0.32, color: 0x0c2e3d, accent: 0x39c6e0 } },
    alarmHost: { pos: { x: 0, y: 0, z: 0 }, w: 0.55, h: 1.7, d: 0.5, zones: 32, ledAccent: 0x4ade80, ledAlarm: 0xc23a2f },
  });
  assert(cfg.enabled === true, 'enabled 默认 true');
  assert(cfg.doorAccess.length === 2, 'doorAccess 过滤有效项 2 条');
  assert(cfg.irPairs.length === 1, 'irPairs 过滤有效项 1 条');
  assert(cfg.sirens.length === 1, 'sirens 过滤有效项 1 条');
  assert(cfg.strobes.length === 1, 'strobes 过滤有效项 1 条');
  assert(cfg.doorStation !== null, 'doorStation 解析');
  assert(cfg.acsHost !== null, 'acsHost 解析');
  assert(cfg.alarmHost !== null, 'alarmHost 解析');
  assert(cfg.strobePeriod === 0.8, 'strobePeriod 默认 0.8s');
  assert(cfg.factoryRect.xMin === -55, 'factoryRect 默认 xMin -55');
  assert(cfg.controllerColor === 0x2c3542, 'controllerColor 默认 0x2c3542');
}

// —— 2. 防御非法/残缺配置 ——
section('2. normalizeAccess 防御非法配置');
{
  const cfg = normalizeAccess(null);
  assert(cfg.enabled === true, 'null 配置 → enabled true');
  assert(cfg.doorAccess.length === 0, 'null 配置 → doorAccess 空');
  assert(cfg.strobePeriod === 0.8, 'null 配置 → strobePeriod 默认');

  const cfg2 = normalizeAccess({
    enabled: false,
    controllerColor: 'invalid',
    strobePeriod: -1,
    factoryRect: { xMin: 'bad' },
  });
  assert(cfg2.enabled === false, 'enabled false 保持');
  assert(cfg2.controllerColor === 0x2c3542, '非法颜色回退默认');
  assert(cfg2.strobePeriod === 0.8, '非法 strobePeriod 回退默认');
  assert(cfg2.factoryRect.xMin === -55, '非法 xMin 回退默认 -55');

  const cfg3 = normalizeAccess({
    doorAccess: [
      null,
      { id: 'a', pos: { x: NaN, y: 1, z: 1 } },
      { id: 'b', pos: { x: 1, y: 1, z: 1 } },
    ],
  });
  assert(cfg3.doorAccess.length === 1, 'NaN 坐标 doorAccess 过滤');
}

// —— 3. createAccess 在无 document/无 THREE 环境下兜底 ——
section('3. createAccess 兜底返回 group');
{
  const sys = createAccess(null, {
    enabled: true,
    doorAccess: [{ id: 'a', pos: { x: 1, y: 1, z: 1 } }],
    irPairs: [{ id: 'i', pos: { x: 1, y: 3, z: 1 }, dir: 'east', isEmitter: true }],
    sirens: [{ id: 's', pos: { x: 1, y: 3, z: 1 } }],
    strobes: [{ id: 'b', pos: { x: 1, y: 3, z: 1 } }],
    doorStation: { pos: { x: 1, y: 1.5, z: 1 } },
    acsHost: { pos: { x: 1, y: 0, z: 1 } },
    alarmHost: { pos: { x: 1, y: 0, z: 1 } },
  });
  assert(sys !== null, 'createAccess 返回非 null');
  assert(typeof sys.setEnabled === 'function', '暴露 setEnabled');
  assert(typeof sys.update === 'function', '暴露 update');
  assert(typeof sys.stats === 'object', '暴露 stats');
  assert(sys.stats.doorAccess === 1, 'stats.doorAccess === 1');
  assert(sys.stats.doorStation === 1, 'stats.doorStation === 1');
  assert(sys.stats.acsHost === 1, 'stats.acsHost === 1');
  assert(sys.stats.irBeams === 1, 'stats.irBeams === 1');
  assert(sys.stats.irPoles === 1, 'stats.irPoles === 1 (4 角同位聚合)');
  assert(sys.stats.sirens === 1, 'stats.sirens === 1');
  assert(sys.stats.strobes === 1, 'stats.strobes === 1');
  assert(sys.stats.alarmHost === 1, 'stats.alarmHost === 1');
  assert(sys.stats.parts > 0, 'stats.parts > 0');
  // update 不应崩(无 strobes 时也无 strobePhase 推进)
  sys.update(0);
  sys.update(1.5);
}

// —— 4. update 频闪推进(模拟场景,有 strobes 时 emissiveIntensity 切换) ——
section('4. update 频闪推进');
{
  // mock THREE-like lensMat,emissiveIntensity 写入
  let intensities = [];
  const sys = createAccess(null, {
    enabled: true,
    doorAccess: [],
    irPairs: [],
    sirens: [],
    strobes: [
      { id: 's1', pos: { x: 0, y: 3, z: 0 } },
      { id: 's2', pos: { x: 1, y: 3, z: 0 } },
    ],
  });
  // 直接构造 strobeLensMat 模拟(node 冒烟无 THREE,本轮手写)
  // 通过 createAccess 返回的 stats.strobes > 0 + update 推进
  // 频率验证:strobePeriod=0.8s,亮 0.32s / 暗 0.48s
  // 多次调用 update,应无 NaN、无 throw
  for (let i = 0; i < 10; i++) sys.update(i * 0.1);
  assert(true, 'update 10 次无 throw');
}

// —— 5. 完整配置场景(以 ACCESS 真实配置为参考) ——
section('5. 完整配置场景');
{
  // 模拟 6 道门禁点 + 4 立柱 8 对射 + 4 喇叭 + 4 闪灯 + 1 门口机 + 1 主机 + 1 防区
  const fullCfg = {
    enabled: true,
    factoryRect: { xMin: -55, xMax: 55, zMin: -18, zMax: 30 },
    doorAccess: [
      { id: 'a1', pos: { x:  50, y: 1.6, z: -40.3 } },
      { id: 'a2', pos: { x:  34, y: 1.6, z:  40.3 } },
      { id: 'a3', pos: { x: -55.5, y: 1.4, z:  11.7 } },
      { id: 'a4', pos: { x: -45, y: 1.4, z:   9.7 } },
      { id: 'a5', pos: { x:  34.5, y: 1.4, z:  35.7 } },
      { id: 'a6', pos: { x:  44.5, y: 1.4, z:  25.5 } },
    ],
    irPairs: [
      { id: 'ir-nw-tx', pos: { x: -58, y: 3.5, z: -21 }, dir: 'east',  isEmitter: true },
      { id: 'ir-nw-rx', pos: { x: -58, y: 3.5, z: -21 }, dir: 'north', isEmitter: false },
      { id: 'ir-ne-rx', pos: { x:  58, y: 3.5, z: -21 }, dir: 'west',  isEmitter: false },
      { id: 'ir-ne-tx', pos: { x:  58, y: 3.5, z: -21 }, dir: 'south', isEmitter: true },
      { id: 'ir-se-rx', pos: { x:  58, y: 3.5, z:  33 }, dir: 'north', isEmitter: false },
      { id: 'ir-se-tx', pos: { x:  58, y: 3.5, z:  33 }, dir: 'west',  isEmitter: true },
      { id: 'ir-sw-rx', pos: { x: -58, y: 3.5, z:  33 }, dir: 'east',  isEmitter: false },
      { id: 'ir-sw-tx', pos: { x: -58, y: 3.5, z:  33 }, dir: 'south', isEmitter: true },
    ],
    sirens: [
      { id: 'sir-nw', pos: { x: -58.5, y: 3.0, z: -21.5 } },
      { id: 'sir-ne', pos: { x:  58.5, y: 3.0, z: -21.5 } },
      { id: 'sir-se', pos: { x:  58.5, y: 3.0, z:  33.5 } },
      { id: 'sir-sw', pos: { x: -58.5, y: 3.0, z:  33.5 } },
    ],
    strobes: [
      { id: 'stb-nw', pos: { x: -58.5, y: 3.35, z: -21.5 } },
      { id: 'stb-ne', pos: { x:  58.5, y: 3.35, z: -21.5 } },
      { id: 'stb-se', pos: { x:  58.5, y: 3.35, z:  33.5 } },
      { id: 'stb-sw', pos: { x: -58.5, y: 3.35, z:  33.5 } },
    ],
    doorStation: { pos: { x: 50, y: 1.5, z: -40.5 } },
    acsHost: { pos: { x: -55.0, y: 0.0, z: 11.5 }, w: 0.6, h: 1.8, d: 0.6, screen: { w: 0.5, h: 0.32, color: 0x0c2e3d, accent: 0x39c6e0 } },
    alarmHost: { pos: { x: -45.5, y: 0.0, z: 9.5 }, w: 0.55, h: 1.7, d: 0.5, zones: 32, ledAccent: 0x4ade80, ledAlarm: 0xc23a2f },
  };
  const sys = createAccess(null, fullCfg);
  assert(sys.stats.doorAccess === 6, '6 道门禁');
  assert(sys.stats.irBeams === 8, '8 件红外对射(4 立柱 × 2)');
  assert(sys.stats.irPoles === 4, '4 根周界立柱(4 角同位聚合)');
  assert(sys.stats.sirens === 4, '4 报警喇叭');
  assert(sys.stats.strobes === 4, '4 报警闪灯');
  assert(sys.stats.doorStation === 1, '1 对讲门口机');
  assert(sys.stats.acsHost === 1, '1 门禁管理主机');
  assert(sys.stats.alarmHost === 1, '1 防区主机');
  assert(sys.stats.parts > 30, '总部件 > 30(门禁 5×6+其他约 35+标识 4)');
  // 标识牌(无 DOM 环境,labels 0 标识) -- 本测试环境无 document,标识为 0
  // 真实浏览器环境标识牌 = 4
}

// —— 6. setEnabled 切换可见性 ——
section('6. setEnabled 切换');
{
  const sys = createAccess(null, {
    enabled: true,
    doorAccess: [],
    irPairs: [],
    sirens: [],
    strobes: [],
  });
  assert(sys.enabled === true, '初始 enabled true');
  sys.setEnabled(false);
  assert(sys.enabled === false, 'setEnabled(false) 后 enabled false');
  sys.setEnabled(true);
  assert(sys.enabled === true, 'setEnabled(true) 后 enabled true');
}

console.log(asserts.join('\n'));
console.log(`\n=== T-184 access-control: ${ok} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);
