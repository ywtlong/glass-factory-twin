// T-124 环境承接设备悬停辨识 —— 冒烟测试(纯逻辑,零 THREE 零 DOM)
// 覆盖:normalizeAmbientHover 缺省/覆盖/非法回退 / composeNameplateSub 副行合成 /
//   buildAmbientEntries 扁平登记表(单设备 7 项 + 设施组展开/缺根跳过/空名跳过/标高回退/
//   no/desc 透传)/ 配置契约(devices 全部 key 对应 wrapEq 变量 + 中文名非空 + 标高有限 +
//   主标识三要素 no/desc 非空;facilities 与真实设施配置段对齐 + 标高有限 + desc 非空)/
//   createAmbientTag 无 DOM 返回 null(node 安全)。
import {
  normalizeAmbientHover, buildAmbientEntries, composeNameplateSub, createAmbientTag,
} from '../src/fx/ambient-tag.js';
import { AMBIENTHOVER, BRIDGES, HARP_RACKS, WATERPLANT, AIR_STATIONS, COOL_TOWERS, SCRAP_BINS, MERGE_TABLES, LOADING_CARTS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass += 1; }
  else { fail += 1; console.log(`  ✗ ${msg}`); }
};

// ⑧ composeNameplateSub:编号+功能合成(主标识三要素副行,纯函数)
{
  ok(composeNameplateSub('MB-01', 'X/Y/厚度测量,数据传磨边机') === 'MB-01 · X/Y/厚度测量,数据传磨边机', '编号+功能合成"编号 · 功能"');
  ok(composeNameplateSub('', '打胶后逐片隔开静置固化') === '打胶后逐片隔开静置固化', '仅功能单元素降级');
  ok(composeNameplateSub('CF-01', '') === 'CF-01', '仅编号单元素降级');
  ok(composeNameplateSub('', '') === '', '双空 → 单行名称牌(与 T-124 视觉兼容)');
  ok(composeNameplateSub(undefined, null) === '', '非法值(undefined/null) → 空副行');
  ok(composeNameplateSub('  MB-01  ', ' 测量  ') === 'MB-01 · 测量', '首尾空白 trim 防御');
}

// ① normalizeAmbientHover:缺省回退 / 显式覆盖 / 非法值防御
{
  const n = normalizeAmbientHover();
  ok(n.enabled === true, '缺省 enabled=true(显式 false 才关)');
  ok(n.scale === 1.0, '缺省 scale=1.0');
  const o = normalizeAmbientHover({ enabled: false, scale: 1.4 });
  ok(o.enabled === false, '显式 enabled=false 关闭');
  ok(o.scale === 1.4, '显式 scale=1.4 生效');
  const bad = normalizeAmbientHover({ enabled: 'x', scale: 0 });
  ok(bad.enabled === true && bad.scale === 1.0, '非法值回退默认(enabled 非布尔→true/scale≤0→1.0)');
  const bad2 = normalizeAmbientHover({ scale: NaN });
  ok(bad2.scale === 1.0, 'scale=NaN 回退默认');
}

// ② buildAmbientEntries:单设备登记(真实配置 + 假根组)
{
  const fakeRoot = () => ({ userData: {} });
  const roots = {
    devices: {
      measuring: fakeRoot(), igout: fakeRoot(), butylcoat: fakeRoot(),
      molsieve: fakeRoot(), bender: fakeRoot(), drill: fakeRoot(), argonFill: fakeRoot(), lamTrim: fakeRoot(), transfer: fakeRoot(), crane: fakeRoot(), charger: fakeRoot(),
    },
    facilities: {},
  };
  const entries = buildAmbientEntries(AMBIENTHOVER, roots);
  const devKeys = Object.keys(AMBIENTHOVER.devices);
  ok(entries.length === devKeys.length, `单设备登记 ${entries.length} 项(配置 ${devKeys.length} 台)`);
  const byKey = Object.fromEntries(entries.map((e) => [e.key, e]));
  ok(byKey.transfer && byKey.transfer.name === '过渡输送机', 'transfer=过渡输送机(名称取配置)');
  ok(byKey.molsieve && byKey.molsieve.name === '分子筛灌装机', 'molsieve=分子筛灌装机');
  ok(byKey.crane && byKey.crane.name === '桥式起重机', 'crane=桥式起重机');
  ok(byKey.measuring && byKey.measuring.name === '自动测量台', 'measuring=自动测量台');
  ok(entries.every((e) => Number.isFinite(e.y) && e.y > 0), '全部名称牌标高为正有限数');
  ok(entries.every((e) => e.root === roots.devices[e.key]), '全部携带传入根组');
  ok(byKey.transfer && byKey.transfer.no === 'JJ-01' && byKey.transfer.desc === '合片后变速转送辊压机', '设备登记透传 no/desc(T-125:编号+功能)');
  ok(byKey.measuring && byKey.measuring.sub === 'MB-01 · X/Y/厚度测量,数据传磨边机', 'sub 由登记项合成(测量台三要素副行)');
  ok(entries.every((e) => e.sub.length > 0), '全部设备副行非空(编号+功能接线齐备)');
  ok(byKey.bender && byKey.bender.name === '铝框折弯机' && byKey.bender.no === 'ZK-04' && byKey.bender.desc === '铝条数控折弯一次成型制框', 'bender=铝框折弯机(编号 ZK-04,功能 desc,T-126)');
  ok(byKey.drill && byKey.drill.name === '玻璃数控钻孔机' && byKey.drill.no === 'QG-01' && byKey.drill.desc === '上下对钻加工五金安装孔', 'drill=玻璃数控钻孔机(编号 QG-01,功能 desc,T-127)');
  ok(byKey.argonFill && byKey.argonFill.name === '氩气充气机' && byKey.argonFill.no === 'ZK-05' && byKey.argonFill.desc === '合片后充氩气提升保温', 'argonFill=氩气充气机(编号 ZK-05,功能 desc,T-130)');
  ok(byKey.lamTrim && byKey.lamTrim.name === '夹层玻璃修边机' && byKey.lamTrim.no === 'JJ-02' && byKey.lamTrim.desc === '高压釜后切除多余PVB膜边', 'lamTrim=夹层玻璃修边机(编号 JJ-02,功能 desc,T-155)');
}

// ③ buildAmbientEntries:设施组展开 + 防御(缺根/空名/非法标高回退)
{
  const rootA = { userData: {} };
  const rootB = { userData: {} };
  const entries = buildAmbientEntries(AMBIENTHOVER, {
    devices: { transfer: rootA },
    facilities: {
      bridges: [
        { root: rootA, name: '切割→磨边过桥' },
        { root: null, name: '缺根应跳过' }, // 缺根
        { root: rootB, name: '   ' }, // 空名
      ],
      scrapBins: [{ root: rootB, name: '切割废料箱' }],
      emptyList: [], // 空列表零贡献
    },
  });
  ok(entries.length === 3, `防御组合:1 设备 + 1 桥 + 1 箱 = ${entries.length} 项(缺根/空名跳过)`);
  ok(entries[1].key === 'bridges-0' && entries[1].name === '切割→磨边过桥', '设施组 key=listName-i + 名称透传');
  ok(entries[1].y === AMBIENTHOVER.facilities.bridges.y, '设施组标高取配置 facilities.bridges.y');
  ok(entries[1].desc === AMBIENTHOVER.facilities.bridges.desc, '设施组功能 desc 透传(T-125)');
  ok(entries[1].sub === AMBIENTHOVER.facilities.bridges.desc, '设施组副行 = 组功能 desc(无编号单元素)');
  ok(entries[2].key === 'scrapBins-0' && entries[2].name === '切割废料箱', 'scrapBins 组展开');
  const noFac = buildAmbientEntries({ devices: AMBIENTHOVER.devices }, { devices: { transfer: rootA } });
  ok(noFac.length === 1, '无 facilities 段零贡献(向后兼容)');
  const noDev = buildAmbientEntries({}, {});
  ok(noDev.length === 0, '无 devices 段返回空(零崩溃)');
  const badY = buildAmbientEntries({ devices: { transfer: { name: '过渡输送机', y: NaN } }, facilities: {} }, { devices: { transfer: rootA } });
  ok(badY[0].y === 2.6, '标高 NaN 回退 2.6(非法配置防御)');
}

// ④ 配置契约:AMBIENTHOVER.devices 与 wrapEq 设备语义对齐(名称非空中文 + 标高有限 +
//    主标识三要素:no 编号非空(车间代码+设备类型+序号)+ desc 功能非空且 ≤16 字)
{
  const devKeys = Object.keys(AMBIENTHOVER.devices);
  ok(devKeys.length === 11, `devices 登记 11 台环境承接设备(${devKeys.length})`);
  ok(devKeys.every((k) => typeof AMBIENTHOVER.devices[k].name === 'string' && AMBIENTHOVER.devices[k].name.trim().length > 0), '每台设备名称非空');
  ok(devKeys.every((k) => /[\u4e00-\u9fff]/.test(AMBIENTHOVER.devices[k].name)), '每台设备名含中文');
  ok(devKeys.every((k) => Number.isFinite(AMBIENTHOVER.devices[k].y) && AMBIENTHOVER.devices[k].y > 0), '每台设备标高正有限');
  ok(devKeys.every((k) => typeof AMBIENTHOVER.devices[k].no === 'string' && AMBIENTHOVER.devices[k].no.trim().length > 0), '每台设备编号 no 非空(主标识三要素)');
  ok(devKeys.every((k) => /^[A-Z]{2}-\d{2}$/.test(AMBIENTHOVER.devices[k].no.trim())), '编号格式"线别-序号"(MB-01/ZK-01/... 车间代码+设备类型+序号)');
  ok(devKeys.every((k) => typeof AMBIENTHOVER.devices[k].desc === 'string' && AMBIENTHOVER.devices[k].desc.trim().length > 0), '每台设备功能 desc 非空(基本功能)');
  ok(devKeys.every((k) => AMBIENTHOVER.devices[k].desc.trim().length <= 16), '每台设备 desc ≤16 字(铭牌副行宽度约束)');
  const fac = Object.keys(AMBIENTHOVER.facilities);
  ok(fac.every((f) => Number.isFinite(AMBIENTHOVER.facilities[f].y) && AMBIENTHOVER.facilities[f].y > 0), '每个设施组标高正有限');
  ok(fac.every((f) => typeof AMBIENTHOVER.facilities[f].desc === 'string' && AMBIENTHOVER.facilities[f].desc.trim().length > 0), '每个设施组功能 desc 非空');
  ok(fac.every((f) => AMBIENTHOVER.facilities[f].desc.trim().length <= 16), '每个设施组 desc ≤16 字');
}

// ⑤ 配置契约:facilities 组与真实设施配置段对齐(名称数组一一对应)
{
  const lists = { bridges: BRIDGES, harpRacks: HARP_RACKS, waterPlants: WATERPLANT, airStations: AIR_STATIONS, coolTowers: COOL_TOWERS, scrapBins: SCRAP_BINS, mergeTables: MERGE_TABLES, loadingCarts: LOADING_CARTS };
  for (const [listName, cfgList] of Object.entries(lists)) {
    ok(Array.isArray(cfgList) && cfgList.every((d) => typeof d.name === 'string' && d.name.trim().length > 0),
      `${listName} 配置段 ${cfgList.length} 项全部带非空名称(名称牌取此)`);
    ok(AMBIENTHOVER.facilities[listName] !== undefined, `AMBIENTHOVER.facilities 含 ${listName}`);
  }
}

// ⑥ createAmbientTag:无 DOM 环境返回 null(node 冒烟安全;entry 收登记项含 no/desc)
{
  ok(createAmbientTag({ name: '过渡输送机', no: 'JJ-01', desc: '合片后变速转送辊压机' }, { scale: 1 }) === null, 'node 无 document → createAmbientTag 返回 null');
  ok(createAmbientTag({ name: '   ', no: 'X', desc: 'Y' }, { scale: 1 }) === null, '空名 entry → null');
}

// ⑦ 总登记数预算:10 台设备 + 设施(4+5+1+1+3+1+1=16) = 26
{
  const counts = {
    bridges: BRIDGES.length, harpRacks: HARP_RACKS.length, waterPlants: WATERPLANT.length,
    airStations: AIR_STATIONS.length, coolTowers: COOL_TOWERS.length, scrapBins: SCRAP_BINS.length,
    mergeTables: MERGE_TABLES.length, loadingCarts: LOADING_CARTS.length,
  };
  const facTotal = Object.values(counts).reduce((a, b) => a + b, 0);
  const devCount = Object.keys(AMBIENTHOVER.devices || {}).length;
  const total = devCount + facTotal;
  ok(facTotal === 17, `设施组总数 ${facTotal}(4 桥+5 笼+1 池+1 站+1 塔+3 箱+1 台+1 车)`);
  ok(devCount === 11, `环境设备登记 ${devCount} 台(测量台/固化台/涂布机/灌装机/折弯机/钻孔机/充气机/修边机/过渡输送机/行车/充电站)`);
  ok(total === 28, `悬停辨识总登记 ${total} 项(11 设备 + 17 设施)`);
}

console.log(`\n${pass} 项通过, ${fail} 项失败`);
if (fail > 0) process.exit(1);
