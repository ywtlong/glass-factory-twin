// PVB 胶膜铺摊机冒烟测试(T-104,纯配置契约零 THREE):node scripts/test-pvb-spreader.mjs
// 验证:① spreader 配置契约(龙门铺膜架/膜卷×3/切膜刀/铺摊膜/电控盒/待机节拍)
//      ② 与合片台几何关系:门架跨台面上方(span>台宽)、膜卷悬于台面上方
//         (rollY 在顶梁下沿之下、高于台面)、切膜刀行程界内
//      ③ 夹胶线站序连续性:合片室(含铺膜机)在"清洗干燥 → 合片室 → 真空辊压
//         → 高压釜"标准组成中(中玻网 PVB 夹层线标准组成"4 PVB 胶膜铺摊机")
//      ④ 帮助浮层鼠标操作清单补全(◀▶ 设备导航 / ⛶ 全屏 / 音效,GB/T 25000.51
//         可学习性"帮助信息与当前功能一致")
import { CLEANROOM } from '../src/config/equipment-config.js';
import { KEYHINTS } from '../src/config/factory-layout.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① spreader 配置契约(PVB 胶膜铺摊机)');
const { spreader, table } = CLEANROOM;
ok(spreader && typeof spreader === 'object', 'CLEANROOM.spreader 段存在');
ok(typeof spreader.x === 'number' && typeof spreader.z === 'number', `落位偏移数值(x=${spreader.x}, z=${spreader.z})`);
ok(spreader.x === -2.6, `铺膜机落于合片台西侧 x=-2.6(与原卷料架同位,近台面)`);
ok(spreader.span > table.wid, `门架跨度 ${spreader.span}m > 合片台宽 ${table.wid}m(横跨台面上方)`);
ok(spreader.postH > 2 && spreader.postW > 0, `龙门立柱高 ${spreader.postH}m/截面 ${spreader.postW}m 配置正`);
ok(spreader.rolls === 3, `PVB 膜卷 ×${spreader.rolls}(华耀"装载 3 卷 PVB/SGP 胶膜")`);
ok(spreader.rollR > 0 && spreader.rollLen > 0 && spreader.rollLen < table.wid, `膜卷径 ${spreader.rollR}m/长 ${spreader.rollLen}m < 台宽(悬于台上)`);
ok(spreader.rollGap > 0 && spreader.rolls * spreader.rollGap <= table.len, `卷间 X 距 ${spreader.rollGap}m,膜卷组不越台面长 ${table.len}m`);
ok(spreader.rollY > table.topY && spreader.rollY < spreader.beamY, `卷轴高 ${spreader.rollY}m 悬于台面(${table.topY})与顶梁下沿(${spreader.beamY})之间`);
ok(spreader.knife.travel > 0 && spreader.knife.travel <= table.len, `切膜刀行程 ${spreader.knife.travel}m ≤ 台面长(自动横向切割)`);
ok(spreader.knife.cycleDur > 0 && spreader.knife.y > table.topY, `切膜刀节拍 ${spreader.knife.cycleDur}s/工作高 ${spreader.knife.y}m(台面上方)`);
ok(spreader.sheet.w > 0 && spreader.sheet.len > 0 && spreader.sheet.opacity > 0 && spreader.sheet.opacity <= 1, `铺摊膜 ${spreader.sheet.len}×${spreader.sheet.w}m 不透明度 ${spreader.sheet.opacity}`);
ok(spreader.cabinet.w > 0 && spreader.cabinet.h > 0 && spreader.cabinet.lamp > 0, `电控盒 ${spreader.cabinet.w}×${spreader.cabinet.h}m + 运行指示灯`);
ok(spreader.idle.rollSpin > 0 && spreader.idle.sheetAmp > 0 && spreader.idle.sheetAmp < 0.1 && spreader.idle.sheetSpeed > 0, `待机节拍:卷筒自转 ${spreader.idle.rollSpin}rad/s + 铺摊膜微动 ±${spreader.idle.sheetAmp}m`);
ok(spreader.colors.frame > 0 && spreader.colors.roll > 0 && spreader.colors.knife > 0, `配色段齐备(架/膜/刀)`);

console.log('② 夹胶线站序(合片室内铺膜机 = 标准组成第 4 项)');
// 中玻网 PVB 夹层线标准组成:1 清洗干燥机 2 合片定位输送机 3 剪式行走吸盘吊架
// 4 PVB 胶膜铺摊机 5 过渡输送机 6 预压机 7 高压釜 —— 铺摊机在合片室工位内
ok(CLEANROOM.pos.x === 18 && CLEANROOM.pos.z === 26, `合片室落位 x=18,z=26(夹胶线西段,工艺流向沿 X 向东)`);
ok(spreader.x + spreader.rolls * spreader.rollGap / 2 < table.len / 2, `铺膜机整体落于合片台面范围内(不越台面东缘)`);
ok(CLEANROOM.room.len > table.len + Math.abs(spreader.x) + 0.5, `室内空间容纳铺膜机(室长 ${CLEANROOM.room.len}m > 台长 + 西侧铺膜位)`);

console.log('③ 帮助浮层鼠标操作清单(GB/T 25000.51 可学习性:帮助与功能一致)');
const mouse = KEYHINTS.help.mouse;
ok(Array.isArray(mouse) && mouse.length === 10, `鼠标操作 ${mouse.length} 条(基础 4 + 新交互 6:T-126 悬停名称牌 / T-147 3D ID 标签 / T-148 温湿度屏)`);
ok(mouse.some((m) => m.includes('◀ ▶') && m.includes('设备面板')), '含设备面板 ◀ ▶ 切换导航提示');
ok(mouse.some((m) => m.includes('⛶') && m.includes('全屏')), '含演示控制台全屏按钮提示');
ok(mouse.some((m) => m.includes('音效')), '含音效按钮开关提示');
ok(mouse.some((m) => m.includes('悬停环境设备') && m.includes('名称牌')), '含悬停环境设备名称牌提示(T-124/125/126)');
ok(mouse.some((m) => m.includes('3D 玻璃 ID 标签')), '含 T-147 3D ID 标签可视化提示');
ok(mouse.some((m) => m.includes('合片室温湿度屏')), '含 T-148 温湿度监控提示');
ok(mouse.slice(0, 4).every((m) => m.includes(':')), '基础 4 条格式统一(中文冒号)');

console.log(`\n结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
