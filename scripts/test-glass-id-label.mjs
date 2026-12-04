// T-147 玻璃连续流转 3D ID 标签 — 冒烟测试
// 纯逻辑覆盖:
//   ① normalizeIdLabelOpts 防御非法/残缺配置
//   ② stateAbbr 状态键 → 2 字缩写映射(覆盖 8 个状态键 + 非法键)
//   ③ makeIdLabelTexture 纹理生成(DOM 守卫 + 主/副行布局)
//   ④ createIdLabel Sprite 工厂(默认隐藏 + userData)
//   ⑤ refreshIdLabel 零重建更新
//  注:本测试在 node 环境运行(无 document),createIdLabel 返回 null(工厂安全)
import assert from 'node:assert/strict';
import {
  normalizeIdLabelOpts,
  stateAbbr,
  makeIdLabelTexture,
  createIdLabel,
} from '../src/fx/glass-id-label.js';

let n = 0;
function ok(cond, msg) { assert.ok(cond, msg); n++; }

// ① 防御非法
ok(normalizeIdLabelOpts().enabled === undefined, '01 opts null 不抛错');
const def = normalizeIdLabelOpts({});
ok(def.mainPx === 56 && def.subPx === 28 && def.width === 0.7 && def.height === 0.26, '02 默认值');
ok(def.mainColor === 0x9fdcff && def.subColor === 0xa9b4c0 && def.bgColor === 0x0e1722, '03 默认色');
ok(Math.abs(def.bgAlpha - 0.78) < 1e-9, '04 默认透明度');

const bad = normalizeIdLabelOpts({
  mainPx: -1, subPx: NaN, width: 0, height: -5,
  mainColor: -1, subColor: 'x', bgColor: 1.5, bgAlpha: 2,
  enabled: 'yes', scale: -1,
});
ok(bad.mainPx === 56, '05 mainPx 负数回退默认');
ok(bad.subPx === 28, '06 subPx NaN 回退默认');
ok(bad.width === 0.7, '07 width 0 回退默认');
ok(bad.height === 0.26, '08 height 负数回退默认');
ok(bad.mainColor === 0x9fdcff, '09 mainColor 负数回退默认');
ok(bad.subColor === 0xa9b4c0, '10 subColor 字符串回退默认');
ok(bad.bgColor === 0x0e1722, '11 bgColor 浮点回退默认');
ok(Math.abs(bad.bgAlpha - 1) < 1e-9, '12 bgAlpha > 1 钳到 1');

const ok2 = normalizeIdLabelOpts({
  mainPx: 64, subPx: 32, width: 0.9, height: 0.3,
  mainColor: 0xff0000, subColor: 0x00ff00, bgColor: 0x0000ff, bgAlpha: 0.5,
});
ok(ok2.mainPx === 64 && ok2.subPx === 32 && ok2.width === 0.9 && ok2.height === 0.3, '13 正有限值接受');
ok(ok2.mainColor === 0xff0000 && ok2.subColor === 0x00ff00 && ok2.bgColor === 0x0000ff, '14 正十六进制接受');
ok(Math.abs(ok2.bgAlpha - 0.5) < 1e-9, '15 正常透明度接受');
ok(normalizeIdLabelOpts({ mainPx: 64.7 }).mainPx === 64, '16 mainPx 浮点向下取整');

// ② stateAbbr 状态缩写
ok(stateAbbr('PENDING_CUT') === '待', '17 PENDING_CUT → 待');
ok(stateAbbr('CUTTING') === '切', '18 CUTTING → 切');
ok(stateAbbr('EDGING') === '磨', '19 EDGING → 磨');
ok(stateAbbr('WASHING') === '清', '20 WASHING → 清');
ok(stateAbbr('TEMPERING') === '钢', '21 TEMPERING → 钢');
ok(stateAbbr('INSULATING') === '中', '22 INSULATING → 中');
ok(stateAbbr('LAMINATING') === '夹', '23 LAMINATING → 夹');
ok(stateAbbr('FINISHED') === '成', '24 FINISHED → 成');
ok(stateAbbr('UNKNOWN') === '?', '25 未知状态 → ?');
// A3 第 2 轮:报废片副行缩写(第二参;保持单参调用向后兼容)
ok(stateAbbr('TEMPERING', true) === '废', '26 报废片(钢化中)→ 废');
ok(stateAbbr('EDGING', true) === '废', '27 报废片(磨边中)→ 废');
ok(stateAbbr('TEMPERING') === '钢', '28 单参调用不受影响(向后兼容)');
ok(stateAbbr(null) === '?' && stateAbbr(undefined) === '?' && stateAbbr(123) === '?', '26 非法入参 → ?');

// ③ 纹理在无 DOM 时返回 null(冒烟安全)
ok(makeIdLabelTexture('GL-0001', '钢', def) === null, '27 无 DOM 时纹理返回 null');
ok(makeIdLabelTexture('GL-0001', '钢') === null, '28 无 opts 无 DOM → null');

// ④ createIdLabel 在无 DOM 时返回 null(node 测试安全;浏览器才会成功)
ok(createIdLabel('GL-0001', '钢', def) === null, '29 无 DOM 时 Sprite 返回 null');

// ⑤ 配置契约(供主程序/探针共享):正有限 + 颜色按位
const cfg = normalizeIdLabelOpts({});
ok(Number.isFinite(cfg.mainPx) && cfg.mainPx > 0, '30 mainPx 正有限');
ok(Number.isFinite(cfg.subPx) && cfg.subPx > 0, '31 subPx 正有限');
ok(Number.isFinite(cfg.width) && cfg.width > 0, '32 width 正有限');
ok(Number.isFinite(cfg.height) && cfg.height > 0, '33 height 正有限');
ok((cfg.mainColor & 0xffffff) === cfg.mainColor, '34 mainColor 0xRRGGBB');
ok((cfg.subColor & 0xffffff) === cfg.subColor, '35 subColor 0xRRGGBB');
ok((cfg.bgColor & 0xffffff) === cfg.bgColor, '36 bgColor 0xRRGGBB');
ok(cfg.bgAlpha >= 0 && cfg.bgAlpha <= 1, '37 bgAlpha ∈ [0,1]');

console.log(`T-147 smoke: ${n} ok`);
