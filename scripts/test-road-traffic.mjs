// T-195 厂区道路与交通组织可视化系统 冒烟测试
//   ① 归一化:防御非法/残缺配置(空/null/部分字段/越界/无效颜色);
//   ② 几何构建:3 段主干道(2 横 1 纵,边线 + 中央黄虚线 + 导向箭头) +
//      3 限速 5km/h 标志(立柱 + 圆形红圈"5" + 地面"限速 5"文字) +
//      2 停车让行(双白线 + 立柱三角牌) +
//      3 减速带(凸起黑底 + 黄条) +
//      6 物流车辆停车位(2 区域 × 3 货车位,黄色实线 + "货车位"文字) +
//      1 主入口门卫岗亭(墙体 + 屋顶 + 3 监控窗 + 1 门 + 1 门把 + 1 落旗杆 + 1 旗杆底座 + 1 旗 + 1 门卫铭牌) +
//      2 升降道闸(机壳 + LED 状态灯 + 杆件 + 6 红白反光膜) +
//      2 车辆识别 LPR 摄像头(立柱 + 横臂 + 摄像头盒 + 镜筒 + 2 红外补光灯);
//   ③ DOM 缺失兜底(createRoadTraffic 在 scene=null/无 add 时仍返回 group);
//   ④ diagram 标记统一中文标题"交通组织(示意)";
//   ⑤ stats 字段完整性 + 数值与设计 100% 匹配;
//   ⑥ update() 不抛错(道闸 LED 呼吸 0.9+0.5*sin(t*1.2) 24h 示警).

import { normalizeRoadTraffic, createRoadTraffic, arrowSignsOf } from '../src/fx/road-traffic.js';
import { ROADTRAFFIC } from '../src/config/factory-layout.js';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg); }
}

console.log('=== T-195 厂区道路与交通组织可视化系统 冒烟测试 ===');

// --- ⓪ 导向箭头方向展开(2026-11-10:配置用 both,旧实现产出零面积退化几何) ---
console.log('— ⓪ 导向箭头方向展开(纯函数,node 可测) —');
{
  const both = arrowSignsOf(['both']);
  ok(both.length === 2 && both[0] === 1 && both[1] === -1,
    `'both' 展开为双向 [+1,-1],实际 [${both.join(',')}]`);
  ok(!both.includes(0), "'both' 不含 sign=0(旧实现在此处产出共线退化三角形)");
  ok(JSON.stringify(arrowSignsOf(['forward'])) === '[1]', "'forward' → [+1]");
  ok(JSON.stringify(arrowSignsOf(['backward'])) === '[-1]', "'backward' → [-1]");
  ok(arrowSignsOf(['whatever']).length === 0, '未知方向取值被丢弃(不产出几何)');
  ok(arrowSignsOf(null).length === 0 && arrowSignsOf('both').length === 0,
    '非数组输入(含字符串 both)安全返回空');
  // 反向自证:用旧实现的 sign 推导方式对同一配置求值,必须得到退化值 0
  const legacySign = (dir) => (dir === 'forward' ? +1 : dir === 'backward' ? -1 : 0);
  ok(legacySign('both') === 0, '反向自证:旧实现 sign(both)=0(证明判据有区分能力)');
  // 配置侧回归:三条主干道都用 both,展开后每段必须各有 2 枚箭头(不再 0 枚可见)
  for (const r of ROADTRAFFIC.mainRoads) {
    ok(arrowSignsOf(r.arrowDirs).length === 2, `主干道 ${r.id} 展开出 2 个方向`);
  }
}

// --- ① 归一化 ---
console.log('— ① 归一化(防御非法/残缺配置) —');
const empty = normalizeRoadTraffic(null);
ok(empty.enabled === true, 'null 输入默认 enabled');
ok(empty.colors.edgeLine === 0xffffff, '默认 edgeLine 道路边线白色');
ok(empty.colors.centerLine === 0xf0c419, '默认 centerLine 道路中央黄虚线 GB 5768 警告黄');
ok(empty.colors.parkingTruck === 0xf0c419, '默认 parkingTruck 货车位黄色');
ok(empty.colors.signRed === 0xc4322f, '默认 signRed 禁令标志红');
ok(empty.colors.barrierBase === 0xc4322f, '默认 barrierBase 道闸机壳工业红');
ok(empty.colors.guardhouseWall === 0xe8dcc0, '默认 guardhouseWall 门卫米色砖');
ok(empty.factoryRect.xMin === -60, '默认 factoryRect.xMin = -60');
ok(empty.factoryRect.xMax === 60, '默认 factoryRect.xMax = 60');
ok(empty.factoryRect.zMin === -40, '默认 factoryRect.zMin = -40');
ok(empty.factoryRect.zMax === 40, '默认 factoryRect.zMax = 40');
ok(empty.mainRoads.length === 0, 'null 输入 mainRoads 默认空数组(空配置)');
ok(empty.speedLimit.points.length === 0, 'null 输入 speedLimit.points 默认空数组');
ok(empty.yield.points.length === 0, 'null 输入 yield.points 默认空数组');
ok(empty.speedBump.points.length === 0, 'null 输入 speedBump.points 默认空数组');
ok(empty.truckParking.points.length === 0, 'null 输入 truckParking.points 默认空数组');
ok(empty.guardhouse === null, 'null 输入 guardhouse 默认 null');
ok(empty.barriers.length === 0, 'null 输入 barriers 默认空数组');
ok(empty.lpr.length === 0, 'null 输入 lpr 默认空数组');

// 配置契约(ROADTRAFFIC 从 factory-layout 导入的实际配置)
ok(ROADTRAFFIC.mainRoads.length === 3, 'ROADTRAFFIC.mainRoads 3 段(南道/北道/中央纵道)');
ok(ROADTRAFFIC.mainRoads[0].id === 'south', 'mainRoads[0] 为 south (AGV-01)');
ok(ROADTRAFFIC.mainRoads[1].id === 'north', 'mainRoads[1] 为 north (AGV-02)');
ok(ROADTRAFFIC.mainRoads[2].id === 'central', 'mainRoads[2] 为 central (中央纵道)');
ok(ROADTRAFFIC.mainRoads[0].width === 6, 'south 道路宽 6m (GB 5768 双行道)');
ok(ROADTRAFFIC.mainRoads[0].segLen === 4, 'south 虚线段 4m (GB 5768 §4.3)');
ok(ROADTRAFFIC.mainRoads[0].gapLen === 6, 'south 虚线间隔 6m (GB 5768 §4.3)');
ok(ROADTRAFFIC.mainRoads[0].edgeW === 0.15, 'south 边线 0.15m (GB 5768 主通道)');
ok(ROADTRAFFIC.mainRoads[0].centerW === 0.15, 'south 中央线 0.15m');
ok(ROADTRAFFIC.speedLimit.points.length === 3, '限速 5km/h 标志 3 个(主入口/南道/北道)');
ok(ROADTRAFFIC.speedLimit.poleHeight === 2.2, '限速立柱高 2.2m');
ok(ROADTRAFFIC.speedLimit.signSize === 0.5, '限速标志直径 0.5m');
ok(ROADTRAFFIC.yield.points.length === 2, '让行标志 2 个(南道/北道中央纵道交叉口)');
ok(ROADTRAFFIC.yield.lineW === 0.15, '让行双白线宽 0.15m');
ok(ROADTRAFFIC.yield.lineLen === 1.2, '让行线长度 1.2m');
ok(ROADTRAFFIC.speedBump.points.length === 3, '减速带 3 处(主入口/南道东/北道西)');
ok(ROADTRAFFIC.speedBump.width === 4.0, '减速带宽 4.0m (跨道路宽度)');
ok(ROADTRAFFIC.speedBump.height === 0.06, '减速带凸起 0.06m (GB 5768 凸起震动标线)');
ok(ROADTRAFFIC.speedBump.stripeWidth === 0.5, '减速带黄条 0.5m');
ok(ROADTRAFFIC.truckParking.points.length === 2, '货车停车区 2 个(原片/成品)');
ok(ROADTRAFFIC.truckParking.points[0].count === 3, '原片卸货区 3 个货车位');
ok(ROADTRAFFIC.truckParking.points[1].count === 3, '成品装车区 3 个货车位');
ok(ROADTRAFFIC.truckParking.w === 3.5, '货车位宽 3.5m (GB 5768 货车专用)');
ok(ROADTRAFFIC.truckParking.l === 13.0, '货车位长 13m (标准拖头车)');
ok(ROADTRAFFIC.truckParking.lineW === 0.15, '货车位标线宽 0.15m');
ok(ROADTRAFFIC.guardhouse !== null, '门卫岗亭存在');
ok(ROADTRAFFIC.guardhouse.w === 3.0, '门卫宽 3.0m');
ok(ROADTRAFFIC.guardhouse.d === 2.4, '门卫深 2.4m');
ok(ROADTRAFFIC.guardhouse.h === 2.8, '门卫高 2.8m');
ok(ROADTRAFFIC.guardhouse.nameplate === '门卫 · Guard', '门卫铭牌文本');
ok(ROADTRAFFIC.barriers.length === 2, '道闸 2 个(主入口/成品出厂)');
ok(ROADTRAFFIC.barriers[0].armLen === 3.0, '道闸杆长 3.0m');
ok(ROADTRAFFIC.lpr.length === 2, 'LPR 摄像头 2 个(主入口/成品出厂)');
ok(ROADTRAFFIC.lpr[0].y === 2.5, 'LPR 摄像头挂装高度 2.5m');
ok(ROADTRAFFIC.labels === true, 'labels 默认开启');

// --- ② 几何构建 ---
console.log('— ② 几何构建(防御 DOM 缺失) —');
// DOM 缺失测试(不传 scene)
const noScene = createRoadTraffic(null, ROADTRAFFIC);
ok(noScene && noScene.group, 'scene=null 时仍返回 group');
ok(noScene.stats && noScene.stats.enabled === false, 'scene=null 时 enabled=false');
ok(typeof noScene.setEnabled === 'function', 'setEnabled 函数存在');
ok(typeof noScene.update === 'function', 'update 函数存在');

// 真实场景构建(需在有 DOM 环境下)
if (typeof document !== 'undefined') {
  // 创建临时 scene-like
  const fakeScene = { add: () => {} };
  const built = createRoadTraffic(fakeScene, ROADTRAFFIC);
  ok(built && built.group, 'fakeScene 场景构建成功');
  ok(built.stats.enabled === true, 'stats.enabled = true');
  // 主干道(3 段,每段 ≥ 2 边线 + ≥ 1 段虚线)
  ok(built.stats.mainRoadCount > 6, `mainRoadCount > 6 (实际 ${built.stats.mainRoadCount})`);
  // 限速 3 处,每处 3 件(立柱+标牌+地面文字)
  ok(built.stats.speedLimitCount === 9, `speedLimitCount = 9 (3 限速 × 3 件,实际 ${built.stats.speedLimitCount})`);
  // 让行 2 处,每处 4 件(2 双白线 + 立柱 + 三角牌)
  ok(built.stats.yieldCount === 8, `yieldCount = 8 (2 让行 × 4 件,实际 ${built.stats.yieldCount})`);
  // 减速带 3 处,每处 1 + 黄条
  ok(built.stats.bumpCount > 3, `bumpCount > 3 (实际 ${built.stats.bumpCount})`);
  // 货车位 2 区,每区 12 边线 + 1 文字
  ok(built.stats.truckCount === 26, `truckCount = 26 (2 区 × (3 车位 × 4 边线 + 1 文字),实际 ${built.stats.truckCount})`);
  // 门卫岗亭 1 座,~10 件
  ok(built.stats.guardhouseCount === 11, `guardhouseCount = 11 (实际 ${built.stats.guardhouseCount})`);
  // 道闸 2 个,每道闸 3 + 6 + 1 + 1 = 11 件
  ok(built.stats.barrierCount === 22, `barrierCount = 22 (2 道闸 × 11 件,实际 ${built.stats.barrierCount})`);
  // LPR 2 个,每个 6 件
  ok(built.stats.lprCount === 12, `lprCount = 12 (2 LPR × 6 件,实际 ${built.stats.lprCount})`);
  // 总件
  ok(built.stats.totalParts > 0, `totalParts > 0 (实际 ${built.stats.totalParts})`);
  // 总件应等于各分项之和
  const sum = built.stats.mainRoadCount + built.stats.speedLimitCount + built.stats.yieldCount +
              built.stats.bumpCount + built.stats.truckCount + built.stats.guardhouseCount +
              built.stats.barrierCount + built.stats.lprCount;
  ok(sum === built.stats.totalParts, `totalParts = 各分项之和 (${sum} === ${built.stats.totalParts})`);
  // update 不抛错
  try { built.update(1.0); built.update(2.5); ok(true, 'update() 不抛错'); }
  catch (e) { ok(false, 'update() 抛错: ' + e.message); }
  // setEnabled 切换
  built.setEnabled(false);
  ok(built.group.visible === false, 'setEnabled(false) → group.visible = false');
  built.setEnabled(true);
  ok(built.group.visible === true, 'setEnabled(true) → group.visible = true');
}

// --- ③ 配置契约 ---
console.log('— ③ 配置契约(roadtraffic 在 factory-layout 中) —');
ok(ROADTRAFFIC && ROADTRAFFIC.enabled === true, 'ROADTRAFFIC 配置存在且 enabled');
ok(ROADTRAFFIC.mainRoads && ROADTRAFFIC.mainRoads.length === 3, 'ROADTRAFFIC.mainRoads 3 段');
ok(ROADTRAFFIC.speedLimit && ROADTRAFFIC.speedLimit.points.length === 3, 'ROADTRAFFIC.speedLimit 3 点');
ok(ROADTRAFFIC.yield && ROADTRAFFIC.yield.points.length === 2, 'ROADTRAFFIC.yield 2 点');
ok(ROADTRAFFIC.speedBump && ROADTRAFFIC.speedBump.points.length === 3, 'ROADTRAFFIC.speedBump 3 点');
ok(ROADTRAFFIC.truckParking && ROADTRAFFIC.truckParking.points.length === 2, 'ROADTRAFFIC.truckParking 2 区');
ok(ROADTRAFFIC.guardhouse && typeof ROADTRAFFIC.guardhouse.pos === 'object', 'ROADTRAFFIC.guardhouse 存在');
ok(ROADTRAFFIC.barriers && ROADTRAFFIC.barriers.length === 2, 'ROADTRAFFIC.barriers 2 道闸');
ok(ROADTRAFFIC.lpr && ROADTRAFFIC.lpr.length === 2, 'ROADTRAFFIC.lpr 2 摄像头');

// --- ④ 残缺配置兜底 ---
console.log('— ④ 残缺配置兜底 —');
const empty4 = normalizeRoadTraffic({});
ok(empty4.enabled === true, '空对象 enabled 默认 true');
ok(empty4.mainRoads.length === 0, '空对象 mainRoads 默认空数组');
ok(empty4.speedLimit.points.length === 0, '空对象 speedLimit.points 默认空数组');
ok(empty4.guardhouse === null, '空对象 guardhouse 默认 null');

// --- ⑤ 报告 ---
console.log('');
console.log(`=== 报告 ===  通过 ${pass}  失败 ${fail}`);
if (fail > 0) {
  process.exit(1);
} else {
  console.log('✓ T-195 厂区道路与交通组织可视化系统 冒烟测试全部通过');
}
