// 数据接口抽象层冒烟测试(T-055,M5 数据驾驶舱收官 · telemetry 模拟器接口化)
// 覆盖:标签注册表结构(24 个标签 · id 唯一 · 中文名 · 域合法 · 单位非空 · 来源非空)/
//      必需标签存在(探针与面板接入依赖)/源契约(元信息 · connect/readTag 默认行为)/
//      演示源(默认可用 · 采样函数透传 · 未知标签 undefined · 异常与非法值防护)/
//      管理器(默认源 · 全量采样统计 ok/stale/fail · 值透传 · setSource 切换 ·
//      不可用源自动回退演示源 · snapshot 结构)/OPC UA 桩(available false · 中文
//      reason · tagMap · connect 返回 false · readTag undefined)/Modbus 桩(同构)/
//      SIM.telemetry 配置健全性(sourceKind/sampleInterval/adapters 段)。
// 运行:node scripts/test-telemetry.mjs(纯逻辑零 THREE,node 直接跑)
import { SIM } from '../src/config/simulation-config.js';
import {
  TELEMETRY_TAGS,
  TelemetrySource,
  DemoTelemetrySource,
  OpcUaAdapter,
  ModbusAdapter,
  TelemetryManager,
} from '../src/data/telemetry.js';

let pass = 0;
let fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}`); }
}

async function main() {
  console.log('T-055 数据接口抽象层冒烟测试');

  // ① 标签注册表结构
  ok(Array.isArray(TELEMETRY_TAGS) && TELEMETRY_TAGS.length >= 20, `标签注册表 ≥20 个(实际 ${TELEMETRY_TAGS.length})`);
  {
    const ids = new Set();
    let dup = 0;
    for (const t of TELEMETRY_TAGS) {
      if (ids.has(t.id)) dup++;
      ids.add(t.id);
      ok(typeof t.id === 'string' && t.id.length > 0, `标签 id 合法:${t.id}`);
      ok(typeof t.name === 'string' && /[\u4e00-\u9fa5]/.test(t.name), `标签中文名:${t.name}`);
      ok(['kpi', 'furnace', 'energy', 'line', 'order', 'alarm'].includes(t.category), `标签域合法:${t.category}(${t.id})`);
      ok(typeof t.unit === 'string' && t.unit.length > 0, `标签单位非空:${t.unit}(${t.id})`);
      ok(typeof t.from === 'string' && t.from.length > 0, `标签来源说明非空(${t.id})`);
    }
    ok(dup === 0, `标签 id 唯一(重复 ${dup})`);
  }
  // 必需标签(探针断言与驾驶舱接入依赖)
  {
    const need = ['kpi.powerKw', 'kpi.oee', 'kpi.quality', 'furnace.t1', 'furnace.t4', 'furnace.inGlass',
      'energy.gasFlow', 'energy.waterFlow', 'line.temperingUtil', 'order.activeCount', 'alarm.activeCount'];
    for (const id of need) ok(TELEMETRY_TAGS.some((t) => t.id === id), `必需标签存在:${id}`);
  }

  // ② 源契约(基类)
  {
    const src = new TelemetrySource();
    ok(src.available === false && src.kind === 'unknown', '基类默认不可用/unknown');
    ok(src.readTag('x') === undefined, '基类 readTag 默认 undefined');
    ok(Object.keys(src.readTags(['a', 'b'])).length === 2, '基类 readTags 批量返回(键齐全)');
    const info = src.info();
    ok(info.kind === 'unknown' && 'reason' in info && 'connected' in info, 'info() 元信息齐全');
    ok((await src.connect()) === false, '基类 connect 返回 false');
  }

  // ③ 演示源
  {
    const src = new DemoTelemetrySource({
      'kpi.powerKw': () => 618.5,
      'furnace.t1': () => 619.2,
      'alarm.activeCount': () => 3,
    });
    ok(src.kind === 'demo' && src.available === true && src.connected === true, '演示源默认可用已连接');
    ok(src.readTag('kpi.powerKw') === 618.5, '演示源采样函数透传');
    ok(src.readTag('furnace.t1') === 619.2, '演示源多标签透传');
    ok(src.readTag('nope') === undefined, '演示源未知标签 undefined');
    ok(Object.keys(src.readTags(['kpi.powerKw', 'nope'])).length === 2, '演示源 readTags 批量');
    const boom = new DemoTelemetrySource({
      bad: () => { throw new Error('采样炸了'); },
      nan: () => NaN,
      nul: () => null,
      und: () => undefined,
    });
    ok(boom.readTag('bad') === undefined, '采样函数异常 → undefined(不向 UI 抛)');
    ok(boom.readTag('nan') === undefined, '采样值 NaN → undefined');
    ok(boom.readTag('nul') === undefined && boom.readTag('und') === undefined, '采样值 null/undefined → undefined');
  }

  // ④ 管理器
  {
    const m = new TelemetryManager({
      source: new DemoTelemetrySource({ 'kpi.powerKw': () => 100, 'furnace.t1': () => 620 }),
      tags: [
        { id: 'kpi.powerKw', name: '电功率', category: 'kpi', unit: 'kW', from: 't' },
        { id: 'furnace.t1', name: '温度', category: 'furnace', unit: '℃', from: 't' },
        { id: 'missing.tag', name: '缺采样', category: 'kpi', unit: '-', from: 't' },
      ],
    });
    ok(m.activeSource && m.activeSource.kind === 'demo', '管理器默认源 = 演示源');
    const snap = m.sample();
    ok(snap.sourceKind === 'demo' && snap.available === true, 'sample 返回快照(源 demo/可用)');
    ok(snap.ok === 2 && snap.stale === 1 && snap.fail === 0, `采样统计 ok/stale/fail = 2/1/0(实际 ${snap.ok}/${snap.stale}/${snap.fail})`);
    ok(snap.values['kpi.powerKw'] === 100 && snap.values['furnace.t1'] === 620, '采样值透传');
    ok(snap.values['missing.tag'] === null, '缺采样标签 → null(stale)');
    ok(snap.total === 3 && typeof snap.ts === 'number', 'snapshot 结构(总数/时间戳)');
    const snap2 = m.snapshot();
    ok(snap2.values !== snap.values && JSON.stringify(snap2.values) === JSON.stringify(snap.values), 'snapshot 返回副本(多读不污染)');
  }

  // ⑤ 回退:不可用源自动回退演示源(演示永不挂)
  {
    const m = new TelemetryManager({
      source: new OpcUaAdapter({ endpoint: 'opc.tcp://x:4840' }), // 首选 = 桩(不可用)
      tags: [{ id: 'kpi.powerKw', name: '电功率', category: 'kpi', unit: 'kW', from: 't' }],
    });
    ok(m.activeSource && m.activeSource.kind === 'demo', '首选源不可用 → 自动回退演示源');
    const snap = m.sample();
    ok(snap.sourceKind === 'demo' && snap.fail === 0, `回退采样统计(sourceKind=${snap.sourceKind} fail=${snap.fail})`);
    // setSource 切换
    const demo = new DemoTelemetrySource({ 'kpi.powerKw': () => 42 });
    m.setSource(demo);
    ok(m.activeSource === demo, 'setSource 切换后 activeSource = 新源');
    ok(m.sample().values['kpi.powerKw'] === 42, '切换后采样走新源');
    // 首选源为演示源时无回退源(避免重复实例)
    const m2 = new TelemetryManager({ source: new DemoTelemetrySource() });
    ok(m2.fallback === null, '首选即演示源时不创建回退源(零冗余)');
  }

  // ⑥ OPC UA 适配器桩(预留)
  {
    const a = new OpcUaAdapter({ endpoint: 'opc.tcp://127.0.0.1:4840', tagMap: { 'kpi.powerKw': 'ns=2;s=Energy.PowerKW' } });
    ok(a.kind === 'opcua' && a.available === false && a.connected === false, 'OPC UA 桩不可用(预留)');
    ok(a.reason.includes('OPC UA') && /[\u4e00-\u9fa5]/.test(a.reason), `OPC UA 桩中文接入说明(实际 ${a.reason.slice(0, 40)}…)`);
    ok(a.endpoint === 'opc.tcp://127.0.0.1:4840', 'OPC UA 桩持有端点参数');
    ok(a.tagMap['kpi.powerKw'] === 'ns=2;s=Energy.PowerKW', 'OPC UA 桩 tagMap 示例映射(标签 id 为键)');
    ok(a.readTag('kpi.powerKw') === undefined, 'OPC UA 桩未连接 readTag undefined');
    ok((await a.connect()) === false, 'OPC UA 桩 connect 返回 false');
  }

  // ⑦ Modbus 适配器桩(预留)
  {
    const a = new ModbusAdapter({ host: '192.168.1.10', port: 502, unitId: 1, registerMap: { 'furnace.t1': { type: 'holding', addr: 0x0200, scale: 0.1 } } });
    ok(a.kind === 'modbus' && a.available === false, 'Modbus 桩不可用(预留)');
    ok(a.reason.includes('Modbus') && a.reason.includes('192.168.1.10'), `Modbus 桩中文接入说明(实际 ${a.reason.slice(0, 40)}…)`);
    ok(a.port === 502 && a.unitId === 1, 'Modbus 桩持有 host/port/unitId');
    ok(a.registerMap['furnace.t1'].addr === 0x0200, 'Modbus 桩 registerMap 示例点位(标签 id 为键)');
    ok(a.readTag('furnace.t1') === undefined, 'Modbus 桩未连接 readTag undefined');
    ok((await a.connect()) === false, 'Modbus 桩 connect 返回 false');
  }

  // ⑧ SIM.telemetry 配置健全性(与 src/data/telemetry.js 对齐)
  {
    const t = SIM.telemetry;
    ok(t && typeof t === 'object', 'SIM.telemetry 段存在');
    ok(t.sourceKind === 'demo', `sourceKind = 'demo'(实际 ${t.sourceKind})`);
    ok(typeof t.sampleInterval === 'number' && t.sampleInterval > 0, `sampleInterval 合法(${t.sampleInterval}s)`);
    ok(t.adapters && t.adapters.opcUa && typeof t.adapters.opcUa.endpoint === 'string' && t.adapters.opcUa.endpoint.length > 0, 'adapters.opcUa 端点配置');
    ok(t.adapters.opcUa.tagMap['kpi.powerKw'] === 'ns=2;s=Energy.PowerKW', 'adapters.opcUa.tagMap 示例映射与桩一致');
    ok(t.adapters.modbus && t.adapters.modbus.host === '127.0.0.1' && t.adapters.modbus.port === 502, 'adapters.modbus 网关配置');
    ok(t.adapters.modbus.registerMap['furnace.t1'].addr === 0x0200, 'adapters.modbus.registerMap 示例点位与桩一致');
  }

  console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
}

main();
