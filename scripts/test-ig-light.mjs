// 中空线灯检定位台冒烟测试(T-099,纯配置契约零 THREE):node scripts/test-ig-light.mjs
// 验证:① IGLIGHT 配置契约(落位/台高等高/灯箱背光/待检玻璃/辊道/电控盒)
//      ② 站序连续性:立式清洗机东端(-44)→ 灯检台西端(-43.2)间距 0.8m、
//         灯检台东端(-41.2)→ 铝框装配台西端(-40.8)间距 0.4m —— 填补
//         清洗→装配 3.2m 转运空档,标准站序 清洗→灯检定位→装配 无缝闭环
import { IGLIGHT } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① IGLIGHT 配置契约');
const { pos, table, light, glass, roller, cabinet } = IGLIGHT;
ok(typeof pos.x === 'number' && typeof pos.z === 'number', `落位坐标数值(x=${pos.x}, z=${pos.z})`);
ok(pos.x === -42.2 && pos.z === 26, `落位清洗机与装配台之间 x=-42.2 z=26(实际 ${pos.x},${pos.z})`);
ok(table.topY === 0.92, `台面高 0.92m 与其他产线等高(实际 ${table.topY})`);
ok(table.len > table.wid && table.len >= 1.5, `台长 2.0m ≥ 台宽 1.6m(沿 X 工艺流向,实际 len=${table.len})`);
ok(light.len > 0 && light.wid > 0 && light.t > 0, `灯检背光面板尺寸正(面板 ${light.len}×${light.wid}×${light.t})`);
ok(typeof light.emissive === 'number' && light.glow > 0.8, `背光发光配置(emissive=${light.emissive.toString(16)}, glow=${light.glow})`);
ok(glass.len < light.len && glass.h < light.wid, `待检玻璃 ${glass.len}×${glass.h} 贴灯箱面板 ${light.len}×${light.wid}(小于面板)`);
ok(roller.n >= 3 && roller.r > 0 && roller.wid > 0, `接料辊道 n=${roller.n} ≥ 3 且辊径/辊长正(承接清洗机输出)`);
ok(Array.isArray(cabinet.tower) && cabinet.tower.length === 3, `电控操作盒三色信号灯 ×${cabinet.tower.length}(绿/黄/红)`);
ok(cabinet.w > 0 && cabinet.h > 0.8 && cabinet.d > 0, `电控操作盒尺寸正(0.5×1.15×0.3m 台侧操作位)`);

console.log('② 站序连续性(清洗 → 灯检定位 → 装配,无缝闭环)');
const west = pos.x - table.len / 2; // 灯检台西端
const east = pos.x + table.len / 2; // 灯检台东端
const vwashEast = -44; // 立式清洗机机身东端(VWASH pos.x=-47 + len 6/2)
const spacerWest = -40.8; // 铝框装配台西端(SPACER pos.x=-39.5 - len 2.6/2)
const gapW = Math.abs(west - vwashEast); // 清洗机→灯检台间距
const gapE = Math.abs(spacerWest - east); // 灯检台→装配台间距
ok(gapW <= 1.2, `清洗机东端→灯检台西端间距 ${gapW.toFixed(2)}m ≤ 1.2m(辊道衔接无大空档)`);
ok(gapE <= 1.2, `灯检台东端→装配台西端间距 ${gapE.toFixed(2)}m ≤ 1.2m(贴邻无空档)`);
ok(west > vwashEast - 0.01 && east < spacerWest + 0.01,
  `灯检台整体落于清洗机与装配台之间(西端 ${west} ∈ (-44, -40.8))`);
ok(table.len <= (spacerWest - vwashEast) - 0.4, `台长 ${table.len}m 不超出 3.2m 转运空档(留边缝)`);

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
