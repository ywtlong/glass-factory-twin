// 第 17 轮守卫:立式理片笼 / 分隔贮存架(harp-rack.js / HARP)拟真度核查 ——
//   万向脚轮 ×4(轮/叉板×2/叉顶板/转盘/轮轴)+ 接地底架(纵梁×2/横梁×2/滚轮托梁)+
//   钢架立柱 ×4 + 顶框(横梁×2/纵梁×2)+ 斜置 PVC 包覆钢管分隔杆 ×(cols+1)(φ30,旧为 0.92 深隔板)
//   + 尼龙滚轮 ×cols + 滚轮轴 + 滚轮支架 ×2/槽 + 占位玻璃(底落轮顶零间隙/背靠分隔杆)
//   + 槽位编号牌 ×cols + 设备铭牌 + 脚踏锁定(踏板座/踏板轴/踏板臂/踏板/脚轮制动臂×2/制动拉索)。
// 覆盖:src/factory/equipment/harp-rack.js + src/config/equipment-config.js HARP
//   (配置契约 + harpLayout 独立 oracle + 旧缺陷留证 + node 直构 + 源码约束 + 构造输入变异)
// 用法:node scripts/test-harp-rack-detail.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { HARP } from '../src/config/equipment-config.js';
import { HARP_RACKS } from '../src/config/factory-layout.js';
import { createHarpRack, createHarpRacks, harpLayout } from '../src/factory/equipment/harp-rack.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const SRC = fs.readFileSync(new URL('../src/factory/equipment/harp-rack.js', import.meta.url), 'utf8');
const CFG_SRC = fs.readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');
const c = HARP.caster, b = HARP.base, po = HARP.post, tp = HARP.top;
const ro = HARP.roller, rd = HARP.rod, glc = HARP.glass, pd = HARP.pedal, st = HARP.slotTag, pl = HARP.plate;
const cfg = HARP_RACKS[0];   // harp-cut-1: cols 6 / pitch 0.5 / H 1.9 / D 1.0 / tilt 8 / glass 4
const cfg2 = HARP_RACKS[4];  // harp-ig-pair: cols 4 / glass 2
const DEG = Math.PI / 180;
const t0 = cfg.tilt * DEG, sn0 = Math.sin(t0), cs0 = Math.cos(t0);
const W0 = cfg.cols * cfg.slotPitch;
const GH0 = cfg.slotH * glc.hRatio, GW0 = cfg.slotPitch * glc.wRatio, GT0 = glc.t;
const LAY = harpLayout(cfg, HARP);

console.log('① 配置契约');
{
  ok(b.railW === 0.08 && b.railH === 0.10 && b.over === 0.06 && b.tieW === 0.06 && b.tieH === 0.06 && b.depthRatio === 0.42,
    `底架:纵梁 0.08×0.10(前后挑出脚轮 ${b.over})+ 横梁 0.06×0.06,前后柱距 ±${b.depthRatio}·slotD`);
  ok(c.h === 0.17 && c.wheelR === 0.06 && c.wheelW === 0.04 && c.forkT === 0.012 && c.forkD === 0.14 && c.forkH === 0.09 && c.plateT === 0.012 && c.swivelH === 0.028,
    `万向脚轮:总高 ${c.h}、轮 φ${c.wheelR * 2}×${c.wheelW}、叉板 ${c.forkT}×${c.forkH}×${c.forkD}、转盘高 ${c.swivelH}`);
  ok(c.h - (c.swivelH + c.plateT) > c.wheelR * 2 && c.forkH + c.wheelR - 0.01 >= 2 * c.wheelR,
    `脚轮竖向自洽:叉板顶 ${(c.h - c.swivelH - c.plateT).toFixed(3)} > 轮顶 ${(c.wheelR * 2).toFixed(2)}(净空 ${(c.h - c.swivelH - c.plateT - 2 * c.wheelR).toFixed(3)})`);
  ok(po.w === 0.08 && po.off === 0.06 && tp.beam === 0.08, `立柱/顶框 80×80 方管(柱心 = ±(W/2 + ${po.off}))`);
  ok(ro.r === 0.035 && ro.lenRatio === 0.72 && ro.lift === 0.05 && ro.brkW === 0.02 && ro.brkH === 0.09 && ro.brkD === 0.05 && ro.axleR === 0.008 && ro.axleOver === 0.03,
    `尼龙滚轮 φ${ro.r * 2} 长 0.72·slotPitch、座高 ${ro.lift}、支架 ${ro.brkW}×${ro.brkH}×${ro.brkD}、轮轴 φ${ro.axleR * 2}`);
  ok(rd.r === 0.015 && rd.topGap === 0.02, `斜置分隔杆 φ${rd.r * 2}(PVC 包覆钢管,旧为 0.04×H×0.92 整片隔板)、顶距柱顶 ${rd.topGap}`);
  ok(glc.t === 0.02 && glc.hRatio === 0.9 && glc.wRatio === 0.82, `占位玻璃 厚 ${glc.t} / 高 ${glc.hRatio}·slotH / 宽 ${glc.wRatio}·slotPitch`);
  ok(pd.x === 0.30 && pd.reach === 0.22 && pd.brkW === 0.10 && pd.brkH === 0.06 && pd.axleR === 0.01 && pd.axleLen === 0.12
    && pd.armW === 0.04 && pd.padW === 0.18 && pd.padH === 0.025 && pd.padY === 0.03 && pd.brakeArmDX === 0.045 && pd.brakeArmH === 0.09,
    `脚踏锁定:踏板座 ${pd.brkW}×${pd.brkH}、臂 ${pd.armW} 方、踏板 ${pd.padW}×${pd.padH} @ y${pd.padY}、前伸 ${pd.reach}、制动臂 ×2`);
  ok(st.w === 0.07 && st.h === 0.035 && st.t === 0.004 && pl.w === 0.20 && pl.h === 0.07 && pl.t === 0.004,
    `槽位编号牌 ${st.w}×${st.h}×${st.t} + 设备铭牌 ${pl.w}×${pl.h}×${pl.t}`);
  ok(CFG_SRC.includes('export const HARP = {') && CFG_SRC.includes('depthRatio: 0.42') && CFG_SRC.includes('lenRatio: 0.72')
    && CFG_SRC.includes('topGap: 0.02') && CFG_SRC.includes('glass: { t: 0.02, hRatio: 0.9, wRatio: 0.82 }') && CFG_SRC.includes('reach: 0.22'),
    '配置源码含 HARP 段与全部新键(底架/脚轮/滚轮/分隔杆/玻璃/脚踏)');
  ok(!CFG_SRC.includes('c.h = 0.15') && !CFG_SRC.includes('h: 0.15, wheelR'), '旧脚轮占位值(总高 0.15 塞不下轮顶)已移除');
}

console.log('② harpLayout 独立 oracle(由 HARP / 配置独立推导)');
{
  const expRailTop = c.h + b.railH;
  ok(near(LAY.casterH, c.h) && near(LAY.railTop, expRailTop) && near(LAY.railTop, 0.27),
    `纵梁顶 railTop = 脚轮总高 ${c.h} + 纵梁高 ${b.railH} = ${LAY.railTop}`);
  const expPostX = W0 / 2 + po.off;
  ok(near(LAY.postX, expPostX) && near(LAY.W, W0), `柱心 x = W/2 + ${po.off} = ${LAY.postX}(W = ${cfg.cols}×${cfg.slotPitch})`);
  ok(near(LAY.zB, -cfg.slotD * b.depthRatio) && near(LAY.zF, cfg.slotD * b.depthRatio) && near(LAY.railLen, LAY.zF - LAY.zB + 2 * b.over),
    `柱距 z ±${LAY.zF}(= ${b.depthRatio}·slotD)、纵梁长 ${LAY.railLen} = 柱距 ${(LAY.zF - LAY.zB).toFixed(2)} + 2×${b.over}`);
  ok(near(LAY.tieLen, 2 * (LAY.postX - b.railW / 2)) && near(LAY.tieY, LAY.railTop - b.tieH / 2),
    `横梁长 ${LAY.tieLen} = 两纵梁内面净距、顶 ${(LAY.tieY + b.tieH / 2).toFixed(2)} = 纵梁顶(齐平)`);
  const expForkTop = c.h - c.swivelH - c.plateT;
  ok(near(LAY.forkTopY, expForkTop) && near(LAY.forkY, expForkTop - c.forkH / 2) && near(LAY.swivelY, c.h - c.swivelH / 2) && near(LAY.forkPlateY, c.h - c.swivelH - c.plateT / 2),
    `脚轮竖向:叉板顶 ${LAY.forkTopY} / 叉板心 ${LAY.forkY} / 叉顶板心 ${LAY.forkPlateY} / 转盘心 ${LAY.swivelY}`);
  ok(c.wheelR + c.wheelR <= LAY.forkTopY && LAY.forkY - c.forkH / 2 < c.wheelR && LAY.swivelY + c.swivelH / 2 <= c.h + 1e-9,
    `轮顶 ${(c.wheelR * 2).toFixed(2)} ≤ 叉板顶 ${LAY.forkTopY};叉板底 ${(LAY.forkY - c.forkH / 2).toFixed(3)} 包住轮心 ${c.wheelR};转盘顶 = ${c.h} 纵梁底`);
  ok(near(LAY.casterXOff, c.wheelW / 2 + c.forkT / 2) && LAY.casters.length === 4 && LAY.casters.filter((x) => x.front).length === 2
    && LAY.casters.every((x) => near(Math.abs(x.x), LAY.postX) && (near(x.z, LAY.zB) || near(x.z, LAY.zF))),
    `脚轮 ×4 落四柱下方(±${LAY.postX}, ±${LAY.zF});叉板偏离轮 ${LAY.casterXOff} = ${c.wheelW}/2 + ${c.forkT}/2`);
  ok(near(LAY.postTopY, LAY.railTop + cfg.slotH) && near(LAY.postH, cfg.slotH) && near(LAY.postY - LAY.postH / 2, LAY.railTop),
    `立柱高 ${LAY.postH} @ 心 ${LAY.postY}(底 ${(LAY.postY - LAY.postH / 2).toFixed(2)} = 纵梁顶 → 顶 ${LAY.postTopY})`);
  ok(near(LAY.topBeamY, LAY.postTopY - tp.beam / 2) && near(LAY.topXLen, 2 * LAY.postX + po.w) && near(LAY.topZLen, LAY.zF - LAY.zB - tp.beam),
    `顶框:横梁心 ${LAY.topBeamY}(顶 ${(LAY.topBeamY + tp.beam / 2).toFixed(2)} = 柱顶)、横梁长 ${LAY.topXLen}、纵梁长 ${LAY.topZLen}`);
  ok(near(LAY.rollerLen, cfg.slotPitch * ro.lenRatio) && near(LAY.rollerY, expRailTop + ro.lift) && near(LAY.rollerTop, LAY.rollerY + ro.r),
    `滚轮长 ${LAY.rollerLen}、轮心 ${LAY.rollerY}(纵梁顶 + ${ro.lift})、轮顶 ${LAY.rollerTop}`);
  ok(LAY.rollerXs.length === cfg.cols && near(LAY.rollerXs[0], -W0 / 2 + cfg.slotPitch / 2) && near(LAY.rollerXs[cfg.cols - 1], W0 / 2 - cfg.slotPitch / 2),
    `滚轮 x ${LAY.rollerXs[0]}→${LAY.rollerXs[cfg.cols - 1]}(每槽 1 只,居中)`);
  ok(near(LAY.brkOff, LAY.rollerLen / 2 + ro.brkW / 2) && near(LAY.brkY, expRailTop + ro.brkH / 2) && near(LAY.axleLen, LAY.rollerLen + 2 * ro.axleOver),
    `支架偏离 ${LAY.brkOff}(贴轮端)、支架心 ${LAY.brkY}(底 = 纵梁顶)、轮轴长 ${LAY.axleLen}`);
  ok(LAY.brkY - ro.brkH / 2 >= expRailTop - 1e-9 && LAY.brkY + ro.brkH / 2 >= LAY.rollerTop - 1e-9 && LAY.axleLen / 2 >= LAY.brkOff + ro.brkW / 2 - 1e-9,
    `支架 ${(LAY.brkY - ro.brkH / 2).toFixed(2)}~${(LAY.brkY + ro.brkH / 2).toFixed(2)} 托住轮顶 ${LAY.rollerTop}、轴 ${(LAY.axleLen / 2).toFixed(2)} 穿出支架 ${(LAY.brkOff + ro.brkW / 2).toFixed(3)}`);
  ok(near(LAY.rodBottomY, expRailTop + rd.r) && near(LAY.rodTopY, LAY.postTopY - rd.topGap) && near(LAY.rodTopZ, LAY.zB + tp.beam / 2 + rd.r),
    `分隔杆:底心 ${LAY.rodBottomY}(= 纵梁顶 + r,杆底 ${(LAY.rodBottomY - rd.r).toFixed(2)} 坐托梁)、顶 ${LAY.rodTopY} 贴后横梁前面 ${(LAY.zB + tp.beam / 2).toFixed(2)}`);
  ok(near(LAY.rodLen, (LAY.rodTopY - LAY.rodBottomY) / cs0) && near(LAY.rodBottomZ, LAY.rodTopZ + LAY.rodLen * sn0)
    && near(LAY.rodY, (LAY.rodBottomY + LAY.rodTopY) / 2) && near(LAY.rodZ, (LAY.rodBottomZ + LAY.rodTopZ) / 2),
    `杆长 ${LAY.rodLen.toFixed(4)} = (${LAY.rodTopY}−${LAY.rodBottomY})/cos${cfg.tilt}°;底 z ${LAY.rodBottomZ.toFixed(4)} = 顶 z + 长·sin;杆心 (${LAY.rodY.toFixed(3)}, ${LAY.rodZ.toFixed(3)})`);
  ok(LAY.rodXs.length === cfg.cols + 1 && near(LAY.rodXs[0], -W0 / 2) && near(LAY.rodXs[cfg.cols], W0 / 2),
    `分隔杆 ×${LAY.rodXs.length}(cols+1)x ${LAY.rodXs[0]}→${LAY.rodXs[cfg.cols]}(旧误作 cols+1 片 0.92 深隔板)`);
  ok(near(LAY.off, GT0 / 2 + rd.r) && near(LAY.glassBottomY, LAY.rollerTop + (GT0 / 2) * sn0),
    `玻璃—杆法向偏置 off = 厚/2 ${GT0 / 2} + 杆 r ${rd.r} = ${LAY.off};底缘中心 y = 轮顶 + t/2·sin(补偿倾角)`);
  const sB = (LAY.glassBottomY - LAY.rodBottomY - LAY.off * sn0) / cs0;
  ok(near(LAY.glassBottomZ, LAY.rodBottomZ - sB * sn0 + LAY.off * cs0) && near(LAY.rollerZ, LAY.glassBottomZ),
    `玻璃底缘 z ${LAY.glassBottomZ.toFixed(4)} = 杆轴前方 off 处;滚轮 z ${LAY.rollerZ.toFixed(4)} 正在接触线下方`);
  ok(near(LAY.glassLowestY, LAY.rollerTop, 1e-9) && near(LAY.glassLowestY, LAY.glassY - (GH0 / 2 * cs0 + GT0 / 2 * sn0)),
    `玻璃最低角 ${LAY.glassLowestY} = 滚轮顶 ${LAY.rollerTop}(零间隙实托,非旧 0.075 m 悬空)`);
  ok(near(LAY.glassY, LAY.glassBottomY + GH0 / 2 * cs0) && near(LAY.glassZ, LAY.glassBottomZ - GH0 / 2 * sn0) && near(LAY.glassTopY, LAY.glassY + (GH0 / 2 * cs0 + GT0 / 2 * sn0)),
    `玻璃心 (${LAY.glassY.toFixed(3)}, ${LAY.glassZ.toFixed(3)}),顶 ${LAY.glassTopY.toFixed(3)}`);
  const topBeamBottom = LAY.topBeamY - tp.beam / 2;
  ok(LAY.glassTopY < topBeamBottom && LAY.glassTopY < LAY.rodTopY && LAY.glassTopY < LAY.postTopY,
    `玻璃顶 ${LAY.glassTopY.toFixed(3)} < 顶框底 ${topBeamBottom.toFixed(2)}(净空 ${(topBeamBottom - LAY.glassTopY).toFixed(3)} m)、低于柱顶 ${LAY.postTopY}`);
  const rodZatGlassY = LAY.rodBottomZ - ((LAY.glassY - LAY.rodBottomY) / cs0) * sn0;
  ok(near(LAY.glassZ, rodZatGlassY + LAY.off / cs0) && LAY.glassZ > LAY.rodZ,
    `玻璃背面贴杆:同高处位于杆轴前方 off/cos = ${(LAY.glassZ - rodZatGlassY).toFixed(4)} = ${LAY.off}/${cs0.toFixed(4)}(法向偏移投影,玻璃在前 +Z)`);
  const glassTopBackZ = LAY.glassZ - (GH0 / 2 * sn0 + GT0 / 2 * cs0);
  ok(glassTopBackZ > LAY.zB + tp.beam / 2 + 0.02, `玻璃顶后角 z ${glassTopBackZ.toFixed(3)} 在后横梁前面 ${(LAY.zB + tp.beam / 2).toFixed(2)} 前 ${(glassTopBackZ - LAY.zB - tp.beam / 2).toFixed(3)} m(不穿顶框)`);
  ok(LAY.rodBottomZ - LAY.rollerZ < b.tieW / 2 && LAY.rodBottomZ - LAY.rollerZ > -b.tieW / 2 && LAY.rollerZ > LAY.zB && LAY.rollerZ < LAY.zF,
    `杆底 z ${LAY.rodBottomZ.toFixed(3)} 与滚轮 z ${LAY.rollerZ.toFixed(3)} 同在滚轮托梁(±${b.tieW / 2})范围内、落在前后横梁之间`);
  const expPedalX = W0 / 2 - pd.x;
  ok(near(LAY.pedalX, expPedalX) && near(LAY.pivotZ, LAY.zF) && near(LAY.pivotY, expRailTop + pd.brkH - pd.axleR),
    `踏板座 x ${LAY.pedalX} = W/2 − ${pd.x};轴心 y ${LAY.pivotY}(座 ${expRailTop}~${expRailTop + pd.brkH})`);
  ok(LAY.pivotY + pd.axleR <= expRailTop + pd.brkH + 1e-9 && LAY.pivotY - pd.axleR >= expRailTop,
    `踏板轴 φ${pd.axleR * 2} 全在踏板座内(${(LAY.pivotY - pd.axleR).toFixed(3)}~${(LAY.pivotY + pd.axleR).toFixed(3)} ⊂ ${expRailTop}~${(expRailTop + pd.brkH).toFixed(2)})`);
  const padMid = pd.padY + pd.padH / 2;
  const armDY = padMid - LAY.pivotY, armDZ = LAY.zF + pd.reach - LAY.zF;
  ok(near(LAY.padMidY, padMid) && near(LAY.padCenterZ, LAY.zF + pd.reach) && near(LAY.armLen, Math.hypot(armDY, armDZ))
    && near(LAY.armTilt, -Math.asin(armDY / LAY.armLen)),
    `踏板臂长 ${LAY.armLen.toFixed(4)}、倾角 ${LAY.armTilt.toFixed(4)} rad(端 0.0425 → 座 0.42+${pd.reach});踏板心 z ${LAY.padCenterZ}`);
  ok(near(LAY.armY, (LAY.pivotY + padMid) / 2) && near(LAY.armZ, (LAY.zF + LAY.padCenterZ) / 2) && pd.padY > 0 && pd.padY < 0.05,
    `臂心 (${LAY.armY.toFixed(3)}, ${LAY.armZ.toFixed(3)});踏板底 ${pd.padY} 近地留 ${pd.padY} m 间隙`);
  ok(near(LAY.brakeArmX, LAY.postX + pd.brakeArmDX) && near(LAY.brakeArmTopY, pd.brakeArmY + pd.brakeArmH / 2)
    && LAY.brakeArmX - pd.brakeArmW / 2 > LAY.postX + c.wheelW / 2 + c.forkT,
    `制动臂 x ${LAY.brakeArmX}(在纵梁外 ${b.railW / 2} 处)、顶 ${LAY.brakeArmTopY};内面 ${(LAY.brakeArmX - pd.brakeArmW / 2).toFixed(3)} 在叉板外 ${(LAY.postX + c.wheelW / 2 + c.forkT).toFixed(3)} 之外`);
  ok(near(LAY.armMidY, LAY.pivotY + armDY * 0.45) && near(LAY.armMidZ, LAY.zF + armDZ * 0.45) && LAY.cablePts.length === 4
    && near(LAY.cablePts[0][0], LAY.pedalX) && near(LAY.cablePts[0][1], LAY.armMidY) && near(LAY.cablePts[3][0], LAY.brakeArmX)
    && near(LAY.cablePts[3][1], LAY.brakeArmTopY) && near(LAY.cablePts[3][2], LAY.zF),
    `制动拉索 4 控制点:臂中 (${LAY.cablePts[0].map((v) => v.toFixed(2)).join(', ')}) → 制动臂顶 (${LAY.cablePts[3].map((v) => v.toFixed(2)).join(', ')})`);
  ok(LAY.cablePts[2][0] > LAY.postX + b.railW / 2 && LAY.cablePts[2][2] > LAY.zF + b.over - 0.02,
    `拉索第 3 点 x ${LAY.cablePts[2][0]} > 纵梁外缘 ${(LAY.postX + b.railW / 2).toFixed(2)}、z ${LAY.cablePts[2][2]} 在梁端 ${(LAY.zF + b.over).toFixed(2)} 附近外侧(不穿梁)`);
  ok(near(LAY.tagY, LAY.topBeamY) && near(LAY.tagZ, LAY.zF + tp.beam / 2 + st.t / 2) && st.w < cfg.slotPitch,
    `编号牌 @ y ${LAY.tagY} 顶框前横梁正面 z ${LAY.tagZ}(贴面 ${(LAY.zF + tp.beam / 2).toFixed(2)});牌宽 ${st.w} < 槽距 ${cfg.slotPitch}`);
  ok(near(LAY.plateY, LAY.tieY) && near(LAY.plateZ, LAY.zF + b.tieW / 2 + pl.t / 2) && LAY.plateY - pl.h / 2 > 0.15,
    `铭牌 @ y ${LAY.plateY} 前横梁正面 z ${LAY.plateZ}(贴面 ${(LAY.zF + b.tieW / 2).toFixed(2)}),底 ${(LAY.plateY - pl.h / 2).toFixed(2)} 离地`);
}

console.log('③ 旧缺陷留证(数值对照旧实现)');
{
  const oldGlassY = cfg.slotH * 0.5 + 0.18;          // 旧:glassY = H*0.5 + 0.18
  const oldGH = cfg.slotH * 0.9;                      // 旧:g 高 H*0.9
  const oldGlassBottom = oldGlassY - oldGH / 2;       // 0.275
  const oldRollerTop = 0.16 + 0.04;                   // 旧:roller y 0.16, r 0.04
  ok(near(oldGlassBottom, 0.275) && near(oldRollerTop, 0.20) && near(oldGlassBottom - oldRollerTop, 0.075),
    `旧:占位玻璃底 ${oldGlassBottom} 悬在滚轮顶 ${oldRollerTop} 之上 ${(oldGlassBottom - oldRollerTop).toFixed(3)} m「够不到滚轮」(现 0 间隙)`);
  const oldRodDepth = cfg.slotD * 0.92;               // 旧:BoxGeometry(0.04, H, D*0.92)
  const oldRodThk = 0.04;
  ok(near(oldRodDepth, 0.92) && oldRodDepth / (rd.r * 2) > 30 && oldRodDepth > cfg.slotPitch,
    `旧:「PVC 斜杆」实为 ${oldRodThk}×H×${oldRodDepth} 整片隔板(深 = 槽距 ${cfg.slotPitch} 的 ${(oldRodDepth / cfg.slotPitch).toFixed(2)} 倍)⇒ 每槽从底到顶被封死;现 φ${(rd.r * 2).toFixed(2)} 圆管`);
  const oldMidZ = cfg.slotD * 0.4 * Math.cos(t0);     // 旧:midZ = D*0.4*cos(tilt)
  const oldGlassTopZ = oldMidZ - 0.06 - (oldGH / 2) * Math.sin(t0);
  ok(near(oldGlassTopZ, 0.217, 1e-3) && oldGlassTopZ - 0.06 > 0.15,
    `旧:玻璃顶 z ${oldGlassTopZ.toFixed(3)} 而顶横梁在 z∈[−0.06, 0.06] ⇒ 顶框与玻璃/斜杆脱开 ${(oldGlassTopZ - 0.06).toFixed(3)} m(现杆顶贴后横梁 0 间隙)`);
  const oldBaseVol = (W0 + 0.2) * 0.12 * (cfg.slotD * 0.9); // 旧:实心基座板 W+0.2 × 0.12 × D*0.9
  const newBeamVol = 2 * (b.railW * b.railH * LAY.railLen) + 3 * (LAY.tieLen * b.tieH * b.tieW);
  ok(near(oldBaseVol, 0.3456, 1e-4) && newBeamVol < oldBaseVol * 0.2 && LAY.railTop === 0.27,
    `旧:${(W0 + 0.2).toFixed(1)}×0.12×0.9 实心基座板 ${oldBaseVol.toFixed(3)} m³(占死整块地面、无脚轮);现梁系 ${newBeamVol.toFixed(3)} m³(${(newBeamVol / oldBaseVol * 100).toFixed(0)}%)+ 脚轮 4 只离地可推`);
  ok(0.9 / 2 - 0.05 > 0.35 && LAY.zF > 0.4,
    `旧:立柱仅 2 根且同在 z=0,底架 0.9 m 深前后各 ${(0.9 / 2 - 0.05).toFixed(2)} m 无支撑、顶框单梁;现四柱落在 z ±${LAY.zF}`);
  ok(near(0.1 - 0.03, 0.07) && cfg.slotD * 0.46 + 0.18 > 0.6,
    `旧:脚踏板 ${(0.1 - 0.03).toFixed(2)} m 悬空、伸出底架 ${(cfg.slotD * 0.46 + 0.18).toFixed(2)} m 无支座/连杆;现踏板座/轴/臂/拉索/制动臂全链路`);
  ok(LAY.glassLowestY === LAY.rollerTop && near(oldGlassBottom - oldRollerTop, 0.075) && (SRC.match(/\.name = '/g) || []).length >= 20,
    `本轮把「悬空 0.075」「0.92 隔板」「0.9 深实心底板」全部替换并命名(源码 ${(SRC.match(/\.name = '/g) || []).length} 处命名;旧实现仅 root 1 处)`);
}

console.log('④ node 直构逐件核对(两种配置:cols 6/glass 4 与 cols 4/glass 2)');
{
  const scene = new THREE.Scene();
  const api = createHarpRack(scene, cfg);
  const named = {};
  let unnamed = 0;
  api.root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.name) unnamed += 1;
    else (named[o.name] ||= []).push(o);
  });
  const one = (n) => (named[n] && named[n].length === 1 ? named[n][0] : null);
  const all = (n) => named[n] || [];
  const expect = {
    '脚轮': 4, '脚轮叉板': 8, '脚轮顶板': 4, '脚轮转盘': 4, '脚轮轴': 4,
    '底架纵梁': 2, '底架横梁': 2, '滚轮托梁': 1, '钢架立柱': 4, '顶部横梁': 2, '顶部纵梁': 2,
    '斜置分隔杆': 7, '尼龙滚轮': 6, '滚轮轴': 6, '滚轮支架': 12, '槽内玻璃': 4,
    '槽位编号牌': 6, '设备铭牌': 1, '踏板座': 1, '踏板轴': 1, '脚踏板臂': 1, '脚踏板': 1, '脚轮制动臂': 2, '制动拉索': 1,
  };
  const keys = Object.keys(expect);
  const total = Object.values(expect).reduce((s, n) => s + n, 0);
  ok(unnamed === 0, '无未命名网格(旧实现除 root 外全部无名)');
  ok(keys.every((k) => all(k).length === expect[k]) && Object.keys(named).length === keys.length,
    `24 类构件计数全中,共 ${total} 个 Mesh(cols 6 / glass 4)`);
  ok(api.root.name === 'harp-cut-1' && near(api.root.position.x, -30) && near(api.root.position.z, -16.8) && typeof api.update === 'function',
    'root 名/落位与 update 接口不变');
  let nonFinite = 0;
  api.root.traverse((o) => { if (o.isMesh && ![o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite)) nonFinite += 1; });
  ok(nonFinite === 0, '全部网格坐标/旋转有限');

  // 脚轮
  const cw = all('脚轮'), cf = all('脚轮叉板'), cp = all('脚轮顶板'), cs2 = all('脚轮转盘'), ca = all('脚轮轴');
  ok(cw.length === 4 && cw.every((w) => near(w.geometry.parameters.radiusTop, c.wheelR) && near(w.geometry.parameters.height, c.wheelW) && near(w.rotation.z, Math.PI / 2) && near(w.position.y, c.wheelR)),
    '脚轮 ×4 φ0.12×0.04 绕 Z 90°(轴沿 X)@ y 0.06(轮底着地)');
  ok(cf.length === 8 && cf.every((f) => near(f.geometry.parameters.height, c.forkH) && near(f.position.y, LAY.forkY) && near(f.geometry.parameters.depth, c.forkD)),
    `脚轮叉板 ×8 ${c.forkT}×${c.forkH}×${c.forkD} @ y ${LAY.forkY}`);
  ok(cp.length === 4 && cp.every((p2) => near(p2.position.y, LAY.forkPlateY) && near(p2.geometry.parameters.height, c.plateT)) && cs2.every((s2) => near(s2.geometry.parameters.height, c.swivelH) && near(s2.position.y, LAY.swivelY)),
    `叉顶板 @ y ${LAY.forkPlateY} + 转盘 @ y ${LAY.swivelY}(顶 ${(LAY.swivelY + c.swivelH / 2).toFixed(2)} = 纵梁底 ${c.h})`);
  ok(ca.length === 4 && ca.every((a2) => near(a2.geometry.parameters.height, c.wheelW + 2 * c.forkT + 0.02) && near(a2.position.y, c.wheelR) && near(a2.rotation.z, Math.PI / 2)),
    '脚轮轴 ×4 穿叉板(长 0.084 > 叉板外距 0.064)@ 轮心');

  // 底架
  const rails = all('底架纵梁'), ties = all('底架横梁'), rb = one('滚轮托梁');
  ok(rails.length === 2 && rails.every((r) => near(r.geometry.parameters.width, b.railW) && near(r.geometry.parameters.height, b.railH) && near(r.geometry.parameters.depth, LAY.railLen) && near(r.position.y, c.h + b.railH / 2) && near(Math.abs(r.position.x), LAY.postX)),
    `底架纵梁 ×2 0.08×0.10×${LAY.railLen} @ y ${(c.h + b.railH / 2).toFixed(2)}(底 = 脚轮顶 ${c.h})、x ±${LAY.postX}`);
  ok(ties.length === 2 && ties.every((t2) => near(t2.geometry.parameters.width, LAY.tieLen) && near(t2.geometry.parameters.height, b.tieH) && near(t2.position.y, LAY.tieY))
    && ties.map((t2) => +t2.position.z.toFixed(2)).sort().join(',') === `${LAY.zB.toFixed(2)},${LAY.zF.toFixed(2)}`,
    `底架横梁 ×2 长 ${LAY.tieLen} @ y ${LAY.tieY}、z ${LAY.zB}/${LAY.zF}`);
  ok(near(rb.geometry.parameters.width, LAY.tieLen) && near(rb.position.y, LAY.tieY) && near(rb.position.z, LAY.rollerZ),
    `滚轮托梁 @ z ${LAY.rollerZ.toFixed(4)}(正对玻璃底缘/滚轮),顶 ${(LAY.tieY + b.tieH / 2).toFixed(2)}`);

  // 立柱/顶框
  const posts = all('钢架立柱'), tbs = all('顶部横梁'), tss = all('顶部纵梁');
  ok(posts.length === 4 && posts.every((p3) => near(p3.geometry.parameters.height, cfg.slotH) && near(p3.position.y, LAY.postY) && near(Math.abs(p3.position.x), LAY.postX))
    && new Set(posts.map((p3) => p3.position.z.toFixed(2))).size === 2,
    `钢架立柱 ×4 高 ${cfg.slotH} @ y ${LAY.postY}(底 ${(LAY.postY - cfg.slotH / 2).toFixed(2)} = 纵梁顶)`);
  ok(tbs.length === 2 && tbs.every((b3) => near(b3.geometry.parameters.width, LAY.topXLen) && near(b3.position.y, LAY.topBeamY)) && tss.every((s3) => near(s3.geometry.parameters.depth, LAY.topZLen) && near(Math.abs(s3.position.x), LAY.postX)),
    `顶框:横梁 ×2 长 ${LAY.topXLen} + 纵梁 ×2 长 ${LAY.topZLen} @ y ${LAY.topBeamY}(顶 ${(LAY.topBeamY + tp.beam / 2).toFixed(2)})`);

  // 分隔杆
  const rods = all('斜置分隔杆');
  ok(rods.length === 7 && rods.every((r2) => near(r2.geometry.parameters.radiusTop, rd.r) && near(r2.geometry.parameters.height, LAY.rodLen) && near(r2.rotation.x, -t0) && near(r2.position.y, LAY.rodY) && near(r2.position.z, LAY.rodZ)),
    `斜置分隔杆 ×7 φ0.03×${LAY.rodLen.toFixed(3)} 绕 X −${cfg.tilt}° @ (x, ${LAY.rodY.toFixed(3)}, ${LAY.rodZ.toFixed(3)})`);
  const rodBox = new THREE.Box3();
  rods.forEach((r2) => { r2.updateMatrixWorld(true); rodBox.expandByObject(r2); });
  ok(rodBox.max.x - rodBox.min.x > W0 - 0.1 && rodBox.max.y > LAY.rodTopY - 0.01 && rodBox.max.z - rodBox.min.z < 0.4,
    `全部斜杆包围盒 x ${rodBox.min.x.toFixed(2)}~${rodBox.max.x.toFixed(2)}、顶 ${rodBox.max.y.toFixed(2)}、z 进深仅 ${(rodBox.max.z - rodBox.min.z).toFixed(2)} m(旧隔板深 0.92)`);

  // 滚轮
  const rls = all('尼龙滚轮'), rxs = all('滚轮轴'), rbs = all('滚轮支架');
  ok(rls.length === 6 && rls.every((r3) => near(r3.geometry.parameters.radiusTop, ro.r) && near(r3.geometry.parameters.height, LAY.rollerLen) && near(r3.rotation.z, Math.PI / 2) && near(r3.position.y, LAY.rollerY) && near(r3.position.z, LAY.rollerZ)),
    `尼龙滚轮 ×6 φ0.07×${LAY.rollerLen} 绕 Z 90° @ y ${LAY.rollerY}、z ${LAY.rollerZ.toFixed(4)}`);
  ok(rxs.length === 6 && rxs.every((a3) => near(a3.geometry.parameters.radiusTop, ro.axleR) && near(a3.geometry.parameters.height, LAY.axleLen) && near(a3.position.y, LAY.rollerY)),
    `滚轮轴 ×6 φ0.016×${LAY.axleLen} @ 轮心`);
  ok(rbs.length === 12 && rbs.every((b4) => near(b4.geometry.parameters.height, ro.brkH) && near(b4.position.y, LAY.brkY) && near(Math.abs(b4.position.z - LAY.rollerZ), 0) && near(Math.abs(Math.abs(b4.position.x) - 0), 0) === false),
    `滚轮支架 ×12 ${ro.brkW}×${ro.brkH}×${ro.brkD} @ y ${LAY.brkY}(底 = 托梁顶)`);
  ok(rbs.every((b4) => rls.some((r3) => near(Math.abs(Math.abs(b4.position.x) - Math.abs(r3.position.x)), LAY.brkOff))),
    `支架 x 偏离滚轮中心 ${LAY.brkOff}(贴轮端面,每槽 2 只)`);

  // 玻璃
  const gls = all('槽内玻璃');
  ok(gls.length === 4 && gls.every((g2) => near(g2.geometry.parameters.width, GW0) && near(g2.geometry.parameters.height, GH0) && near(g2.geometry.parameters.depth, GT0) && near(g2.rotation.x, -t0)),
    `槽内玻璃 ×4 ${GW0}×${GH0}×${GT0} 绕 X −${cfg.tilt}°`);
  ok(gls.every((g2) => near(g2.position.y, LAY.glassY) && near(g2.position.z, LAY.glassZ)) && gls.map((g2) => +g2.position.x.toFixed(2)).join(',') === '-1.25,-0.25,0.25,1.25',
    `玻璃心 y ${LAY.glassY.toFixed(4)}、z ${LAY.glassZ.toFixed(4)},槽位 x -1.25/-0.25/0.25/1.25`);
  const gBox = new THREE.Box3();
  gls.forEach((g2) => { g2.updateMatrixWorld(true); gBox.expandByObject(g2); });
  ok(Math.abs(gBox.min.y - LAY.rollerTop) < 1e-6, `玻璃组最低点 y ${gBox.min.y.toFixed(6)} = 滚轮顶 ${LAY.rollerTop}(装配后仍零间隙)`);

  // 牌
  const tags = all('槽位编号牌'), plate = one('设备铭牌');
  ok(tags.length === 6 && tags.every((t3) => near(t3.geometry.parameters.width, st.w) && near(t3.position.y, LAY.tagY) && near(t3.position.z, LAY.tagZ)),
    `槽位编号牌 ×6 ${st.w}×${st.h}×${st.t} @ y ${LAY.tagY}、z ${LAY.tagZ}(贴前横梁正面)`);
  ok(near(plate.geometry.parameters.width, pl.w) && near(plate.position.y, LAY.plateY) && near(plate.position.z, LAY.plateZ) && near(plate.position.x, 0),
    `设备铭牌 ${pl.w}×${pl.h} 居中 @ y ${LAY.plateY}、z ${LAY.plateZ}`);

  // 脚踏
  const mount = one('踏板座'), pin = one('踏板轴'), arm = one('脚踏板臂'), pad = one('脚踏板'), bas = all('脚轮制动臂'), cable = one('制动拉索');
  ok(near(mount.geometry.parameters.width, pd.brkW) && near(mount.geometry.parameters.height, pd.brkH) && near(mount.position.x, LAY.pedalX) && near(mount.position.y, LAY.railTop + pd.brkH / 2) && near(mount.position.z, LAY.pivotZ),
    `踏板座 ${pd.brkW}×${pd.brkH}×${pd.brkD} @ (${LAY.pedalX}, ${(LAY.railTop + pd.brkH / 2).toFixed(2)}, ${LAY.pivotZ}) 坐前横梁顶`);
  ok(near(pin.geometry.parameters.height, pd.axleLen) && near(pin.position.y, LAY.pivotY) && near(pin.rotation.z, Math.PI / 2),
    `踏板轴 φ${(pd.axleR * 2).toFixed(3)}×${pd.axleLen} 沿 X @ y ${LAY.pivotY}`);
  ok(near(arm.geometry.parameters.depth, LAY.armLen) && near(arm.rotation.x, LAY.armTilt) && near(arm.position.y, LAY.armY) && near(arm.position.z, LAY.armZ),
    `脚踏板臂 0.04×0.04×${LAY.armLen.toFixed(3)} 绕 X ${LAY.armTilt.toFixed(4)} @ (${LAY.pedalX}, ${LAY.armY.toFixed(3)}, ${LAY.armZ.toFixed(2)})`);
  ok(near(pad.geometry.parameters.width, pd.padW) && near(pad.geometry.parameters.height, pd.padH) && near(pad.position.y, LAY.padMidY) && near(pad.position.z, LAY.padCenterZ),
    `脚踏板 ${pd.padW}×${pd.padH}×${pd.padD} @ y ${LAY.padMidY}(底 ${pd.padY})、z ${LAY.padCenterZ}`);
  ok(bas.length === 2 && bas.every((b5) => near(Math.abs(b5.position.x), LAY.brakeArmX) && near(b5.position.y, pd.brakeArmY) && near(b5.position.z, LAY.zF)),
    `脚轮制动臂 ×2 @ x ±${LAY.brakeArmX}、y ${pd.brakeArmY}(前脚轮外侧)`);
  ok(cable && cable.geometry.type === 'TubeGeometry' && near(cable.geometry.parameters.radius, pd.cableR) && near(cable.geometry.parameters.tubularSegments, pd.cableSeg) && near(cable.position.x, 0),
    `制动拉索 TubeGeometry(seg ${pd.cableSeg}, r ${pd.cableR})4 点 CatmullRom 走线`);

  // update
  const g0 = gls[0];
  api.update(0.5);
  ok(near(g0.position.y, LAY.glassY + Math.sin(0.3) * 0.04) && Number.isFinite(g0.position.y) && near(g0.position.z, LAY.glassZ),
    `update(0.5) 活动片升降 ${g0.position.y.toFixed(4)} = ${LAY.glassY.toFixed(4)} + sin(0.3)·0.04(水平位置不动)`);
  api.update(-0.5);
  ok(near(g0.position.y, LAY.glassY), 'update 反向回到原位(确定性、无漂移)');

  // 第二种配置:harp-ig-pair(cols 4 / glass 2)
  const scene2 = new THREE.Scene();
  const api2 = createHarpRack(scene2, cfg2);
  const named2 = {};
  let unnamed2 = 0;
  api2.root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.name) unnamed2 += 1;
    else (named2[o.name] ||= []).push(o);
  });
  const exp2 = { ...expect, '斜置分隔杆': 5, '尼龙滚轮': 4, '滚轮轴': 4, '滚轮支架': 8, '槽内玻璃': 2, '槽位编号牌': 4 };
  ok(unnamed2 === 0 && Object.keys(exp2).every((k) => (named2[k] || []).length === exp2[k]) && Object.keys(named2).length === Object.keys(exp2).length,
    `cols 4 / glass 2 ⇒ 72 Mesh(斜杆 5/滚轮 4/支架 8/玻璃 2/编号牌 4)全中`);
  ok(near(api2.root.position.z, 23) && (named2['槽内玻璃'] || []).map((g3) => +g3.position.x.toFixed(2)).join(',') === '-0.25,0.75',
    'harp-ig-pair 落位 z 23、玻璃占槽 x -0.25/0.75(由 cols=4 派生)');
  const L2 = harpLayout(cfg2, HARP);
  ok(near(L2.W, 2.0) && near(L2.postX, 1.06) && near(L2.rodXs.length, 5) && near(L2.rodXs[4], 1.0) && near(L2.rollerXs[0], -0.75),
    '第二配置布局:W 2.0、柱心 ±1.06、杆 x ±1.0、滚轮 x -0.75→0.75');
}

console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function harpLayout(cfg, C = HARP)'), '导出纯函数 harpLayout(cfg, C = HARP)');
  ok(SRC.includes("import { HARP } from '../../config/equipment-config.js';") && SRC.includes('const L = harpLayout(cfg, C)'),
    '模块由配置 HARP 驱动,入口统一 harpLayout 派生布局');
  const names = ['脚轮', '脚轮叉板', '脚轮顶板', '脚轮转盘', '脚轮轴', '底架纵梁', '底架横梁', '滚轮托梁', '钢架立柱', '顶部横梁', '顶部纵梁',
    '斜置分隔杆', '尼龙滚轮', '滚轮轴', '滚轮支架', '槽内玻璃', '槽位编号牌', '设备铭牌', '踏板座', '踏板轴', '脚踏板臂', '脚踏板', '脚轮制动臂', '制动拉索'];
  const missing = names.filter((n) => !SRC.includes(`'${n}'`));
  ok(missing.length === 0, `24 个构件名称全部写入源码${missing.length ? ' 缺:' + missing.join(',') : ''}`);
  ok(!SRC.includes('BoxGeometry(W + 0.2, 0.12, D * 0.9)') && !SRC.includes('BoxGeometry(0.04, H, D * 0.92)') && !SRC.includes('glassY = H * 0.5 + 0.18')
    && !SRC.includes('foot.position.set(W / 2 - 0.2, 0.1, D * 0.46 + 0.18)') && !SRC.includes('roller.rotation.z = Math.PI / 2; // 轴沿 X'),
    '旧实现(实心底板/0.92 隔板/悬空 glassY/悬空踏板/无名滚轮)写法全部已删');
  ok(SRC.includes('new THREE.CatmullRomCurve3(L.cablePts.map') && SRC.includes('new THREE.TubeGeometry(cableCurve') && SRC.includes('createHarpRacks'),
    '制动拉索用 CatmullRom + TubeGeometry 生成;createHarpRacks 批量入口保留');
  ok(SRC.includes('holders[0].position.y = baseY + Math.sin(phase * 0.6) * 0.04') && SRC.includes('g.castShadow = false'),
    '活动片升降逻辑保留且玻璃不投射硬阴影');
}

console.log('⑥ 构造输入变异(纯函数 + 真实构建,finally 还原)');
{
  const tryMut = (mut, fn) => {
    const undo = [];
    for (const [k, v] of Object.entries(mut)) {
      const segs = k.split('.');
      let obj = HARP;
      for (let i = 0; i < segs.length - 1; i += 1) obj = obj[segs[i]];
      const last = segs[segs.length - 1];
      undo.push({ obj, last, had: Object.prototype.hasOwnProperty.call(obj, last), old: obj[last] });
      obj[last] = v;
    }
    try { fn(); } finally {
      for (const rec of undo.reverse()) {
        if (rec.had) rec.obj[rec.last] = rec.old;
        else delete rec.obj[rec.last];
      }
    }
  };
  tryMut({ 'base.depthRatio': 0.35 }, () => {
    const l = harpLayout(cfg, HARP);
    ok(near(l.zF, 0.35) && near(l.zB, -0.35) && near(l.railLen, 0.82) && near(l.topZLen, 0.62)
      && near(l.rodTopZ, -0.35 + tp.beam / 2 + rd.r) && near(l.glassLowestY, l.rollerTop),
      `变异 depthRatio=0.35 ⇒ z ±0.35、纵梁 ${l.railLen}、顶纵梁 ${l.topZLen}、杆顶 z ${l.rodTopZ.toFixed(4)} 随 zB,玻璃仍贴轮顶`);
  });
  tryMut({ 'glass.t': 0.03, 'rod.r': 0.02 }, () => {
    const l = harpLayout(cfg, HARP);
    ok(near(l.off, 0.015 + 0.02) && near(l.glassLowestY, l.rollerTop) && near(l.glassBottomY, l.rollerTop + 0.015 * sn0)
      && near(l.cablePts.length, 4),
      `变异 glass.t=0.03 / rod.r=0.02 ⇒ 法向偏置 ${l.off}、底缘补偿 ${(l.glassBottomY - l.rollerTop).toFixed(4)},最低角仍 = 轮顶 ${l.rollerTop}`);
  });
  tryMut({ 'caster.h': 0.20 }, () => {
    const l = harpLayout(cfg, HARP);
    ok(near(l.railTop, 0.30) && near(l.postTopY, 2.20) && near(l.topBeamY, 2.16) && near(l.rollerTop, l.railTop + ro.lift + ro.r)
      && near(l.glassLowestY, l.rollerTop) && near(l.pivotY, 0.30 + pd.brkH - pd.axleR),
      `变异 caster.h=0.20 ⇒ 纵梁顶 ${l.railTop}、柱顶 ${l.postTopY}、顶框 ${l.topBeamY}、轮顶 ${l.rollerTop.toFixed(3)} 全链抬升`);
  });
  const cfgM = { ...cfg, cols: 4, tilt: 12 };
  {
    const l = harpLayout(cfgM, HARP);
    const t12 = 12 * DEG;
    ok(near(l.W, 2.0) && near(l.postX, 1.06) && l.rodXs.length === 5 && l.rollerXs.length === 4
      && near(l.rodLen, (l.rodTopY - l.rodBottomY) / Math.cos(t12)) && near(l.glassLowestY, l.rollerTop)
      && near(l.glassZ, l.glassBottomZ - (GH0 / 2) * Math.sin(t12)),
      `变异 cols=4 / tilt=12° ⇒ W ${l.W}、杆长 ${l.rodLen.toFixed(3)}(/cos12°)、玻璃 z ${l.glassZ.toFixed(3)} 仍落轮顶`);
  }
  // 真实构建变异:改踏板 x / 倾角 / 槽距后建两座
  tryMut({ 'pedal.x': 0.22 }, () => {
    const defs = [{ ...cfg, tilt: 10, pos: { x: 0, z: 0, ry: 0 } }, { ...cfg2, pos: { x: 0, z: 0, ry: 0 } }];
    const sc = new THREE.Scene();
    const list = createHarpRacks(sc, defs);
    const cnt = {}, cnt2 = {};
    let un = 0;
    list[0].root.traverse((o) => { if (o.isMesh) { if (!o.name) un += 1; else cnt[o.name] = (cnt[o.name] || 0) + 1; } });
    list[1].root.traverse((o) => { if (o.isMesh) { if (!o.name) un += 1; else cnt2[o.name] = (cnt2[o.name] || 0) + 1; } });
    ok(un === 0 && cnt['踏板座'] === 1 && cnt['斜置分隔杆'] === 7 && cnt2['斜置分隔杆'] === 5 && cnt2['槽内玻璃'] === 2,
      '真实构建变异 pedal.x=0.22 + 两座不同配置 ⇒ 与 6 号位同名构件无冲突、无未命名、杆数 7/5、玻璃 4/2');
    let mount = null, rod = null;
    list[0].root.traverse((o) => { if (o.name === '踏板座') mount = o; if (o.name === '斜置分隔杆') rod = o; });
    ok(near(mount.position.x, W0 / 2 - 0.22) && near(rod.rotation.x, -(10 * DEG)),
      `变异后踏板座 x ${mount.position.x.toFixed(2)}(= 3/2 − 0.22)、首杆绕 X ${rod.rotation.x.toFixed(4)}(= −10°)`);
    const box = new THREE.Box3();
    list[0].root.updateMatrixWorld(true);
    list[0].root.traverse((o) => { if (o.name === '槽内玻璃') box.expandByObject(o); });
    ok(Math.abs(box.min.y - (HARP.caster.h + HARP.base.railH + HARP.roller.lift + HARP.roller.r)) < 1e-6,
      `倾角改 10° 后玻璃最低点 ${box.min.y.toFixed(5)} 仍 = 轮顶(接触不随倾角漂移)`);
  });
  const l2 = harpLayout(cfg, HARP);
  ok(near(l2.railTop, 0.27) && near(l2.glassY, LAY.glassY) && near(l2.pedalX, LAY.pedalX) && near(l2.rodLen, LAY.rodLen)
    && near(l2.glassLowestY, LAY.rollerTop) && HARP.glass.t === 0.02 && HARP.rod.r === 0.015 && HARP.caster.h === 0.17,
    '变异后配置已完整还原(railTop/glassY/pedalX/rodLen 与初值一致,HARP 键值复位)');
}

console.log(`结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
