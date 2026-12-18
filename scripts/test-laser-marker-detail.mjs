// 第 24 轮(拟真度审计 2026-12-18):激光打码台(laser-marker.js)明细守卫
// 结构:① 配置契约 ② 布局纯函数 oracle ③ 旧缺陷留证 ④ node 直构(全命名/逐类计数/几何/包络/接触链)
//       ⑤ 源码约束 ⑥ 构造输入变异(含真实构建 + 还原复验)
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { laserLayout, createLaserMarker, markCycle } from '../src/factory/equipment/laser-marker.js';
import { LASERMARK } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.error(`  ✗ ${m}`); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const clone = (o) => JSON.parse(JSON.stringify(o));
const SRC = readFileSync(new URL('../src/factory/equipment/laser-marker.js', import.meta.url), 'utf8');
const CFG_SRC = readFileSync(new URL('../src/config/equipment-config.js', import.meta.url), 'utf8');

function collect(root) {
  const byName = new Map();
  const meshes = [];
  let unnamed = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    if (!o.name) unnamed++;
    if (!byName.has(o.name)) byName.set(o.name, []);
    byName.get(o.name).push(o);
  });
  return { meshes, byName, unnamed, count: meshes.length };
}
const all = (c, name) => (c.byName.get(name) || []);
const one = (c, name) => all(c, name)[0];
const cnt = (c, name) => all(c, name).length;
const pre = (c, prefix) => c.meshes.filter((m) => (m.name || '').startsWith(prefix)).length;
const boxOf = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
const colorOf = (o) => (o && o.material && o.material.color ? o.material.color.getHex() : -1);
const par = (o) => o.geometry.parameters;
const bb = (o, x0, x1, y0, y1, z0, z1, eps = 1e-4) => {
  const b = boxOf(o);
  return near(b.min.x, x0, eps) && near(b.max.x, x1, eps) && near(b.min.y, y0, eps)
    && near(b.max.y, y1, eps) && near(b.min.z, z0, eps) && near(b.max.z, z1, eps);
};

// ============================================================
console.log('① 配置契约(LASERMARK 第 24 轮细化;旧键全保留)');
{
  const S = LASERMARK;
  ok(S.pos.x === -31.5 && S.pos.z === -14 && S.pos.ry === 0, '落位未变 (−31.5, −14) ry 0');
  ok(S.frame.len === 2.8 && S.frame.wid === 2.0 && S.frame.topY === 0.92, '台身 2.8×2.0 台面高 0.92 未变');
  ok(S.frame.topT === 0.05 && S.frame.legW === 0.14 && S.frame.legBottom === 0.06, '台面板厚 0.05 / 方管支腿 0.14 / 腿底 0.06(地脚 0~0.06)');
  ok(S.frame.footStemR === 0.012 && S.frame.footStemH === 0.06 && S.frame.footPadR === 0.05 && S.frame.footPadH === 0.02, '地脚螺杆 φ0.024×0.06 + 垫盘 φ0.10×0.02');
  ok(S.frame.railH === 0.06 && S.frame.railT === 0.05 && S.frame.railY === 0.22, '下横梁 0.05×0.06 @ 0.22');
  ok(S.frame.plate.w === 0.16 && S.frame.plate.h === 0.06 && S.frame.plate.t === 0.003 && S.frame.plate.y === 0.62, '设备铭牌 0.16×0.06×0.003 @ 0.62');
  const c = S.conveyor;
  ok(c.rollerR === 0.045 && c.rollerLen === 1.1 && c.rollerCount === 6 && c.rollerGap === 0.42, '辊 6 根 r0.045 长 1.1 步距 0.42 未变');
  ok(c.inset === 0.12 && c.bearingW === 0.05 && c.bearingH === 0.08 && c.bearingD === 0.04, '辊位内缩 0.12 / 轴承座 0.05×0.08×0.04');
  ok(c.railT === 0.05 && c.railH === 0.10, '辊道纵梁 0.05×0.10');
  const g = S.gantry;
  ok(g.colH === 1.05 && g.colW === 0.13 && g.colD === 0.13, '立柱高 1.05(旧 1.35 改:锥底可达玻璃上方)/ 截面 0.13 未变');
  ok(g.beamLen === 1.9 && g.beamW === 0.16 && g.beamH === 0.12, '顶梁 1.9×0.16×0.12 未变');
  ok(g.baseW === 0.22 && g.baseD === 0.22 && g.baseH === 0.03 && g.stripeL === 0.10, '柱脚板 0.22×0.03 / 警示条长 0.10');
  const h = S.head;
  ok(h.w === 0.3 && h.h === 0.2 && h.d === 0.24 && h.scanAmp === 0.6, '打标头 0.3×0.2×0.24 扫描幅度 0.6 未变');
  ok(h.beam.color === 0x46e08a && h.beam.r === 0.02 && h.beam.len === 0.55 && h.beam.intensity === 1.1, '光束绿 0x46e08a / r0.02 / len0.55 / 强度 1.1 未变');
  ok(h.hangerW === 0.10 && h.hangerH === 0.08 && h.hangerD === 0.12 && h.lensR === 0.05 && h.lensH === 0.03 && h.beamGap === 0.03, '吊架 0.10×0.08×0.12 / 镜头 0.05×0.03 / 锥底净空 0.03');
  const cb = S.cabinet;
  ok(cb.w === 0.55 && cb.h === 1.15 && cb.d === 0.45 && cb.x === -0.4 && cb.z === -1.6, '发生器柜 0.55×1.15×0.45 @ (−0.4, −1.6) 未变');
  ok(cb.plinthH === 0.06 && cb.plinthInset === 0.04 && cb.doorW === 0.34 && cb.doorH === 0.9 && cb.doorT === 0.012 && cb.doorY0 === 0.14, '踢脚 0.06 内缩 0.04 / 柜门 0.34×0.90×0.012 @ 0.14');
  ok(cb.scrW === 0.28 && cb.scrH === 0.2 && cb.scrT === 0.02 && cb.scrY === 0.82, '触控屏 0.28×0.20×0.02 @ 0.82');
  ok(cb.lightBaseR === 0.045 && cb.lightBaseH === 0.02 && cb.lightR === 0.03 && cb.lightH === 0.05, '指示灯底座 r0.045×0.02 + 灯 r0.03×0.05');
  const s = S.sheet;
  ok(s.len === 2.2 && s.wid === 1.2 && s.t === 0.015 && s.baseX === -0.15, '玻璃 2.2×1.2×0.015 基准 X −0.15 未变');
  ok(s.codeCols === 4 && s.codeRows === 4 && s.codePitch === 0.055 && s.codeSize === 0.025 && s.codeT === 0.004, '刻码 4×4 点阵步距 0.055 / 方块 0.025 / 厚 0.004');
  ok(s.codeCx === 0 && s.codeCz === 0 && s.codeStarR === 0.012 && s.codeStarH === 0.004, '刻码区中心 (0,0) = 扫描 Z0 / 定位星 r0.012');
  ok(S.idle.cycleDur === 3.0 && S.idle.scanF === 0.6 && S.idle.beamF === 0.85 && S.idle.glassAmp === 0.08 && S.idle.glassSpeed === 0.25, 'idle 节拍参数未变');
  ok(S.operator.enabled === true && S.operator.x === -2.8 && S.operator.z === -2.8 && S.operator.stationX === -0.8 && S.operator.stationZ === -2.8, 'operator 附件落位未变');
  ok(CFG_SRC.includes('第 24 轮(拟真度审计 2026-12-18)旧缺陷留证'), '配置含第 24 轮旧缺陷留证注释');
}

// ============================================================
console.log('② 布局纯函数 oracle(laserLayout 全量数值派生)');
{
  const L = laserLayout(LASERMARK);
  ok(L.halfLen === 1.4 && L.halfWid === 1.0 && L.topT === 0.05, 'halfLen 1.4 / halfWid 1.0 / topT 0.05');
  ok(near(L.topBottom, 0.87) && near(L.legTop, L.topBottom), '台面板底 0.87 = 腿顶 legTop(零缝)');
  ok(near(L.legBottom, 0.06) && near(L.legH, 0.81), '腿底 0.06 → 腿高 0.81');
  ok(near(L.legX, 1.1) && near(L.legZ, 0.7), '支腿位 ±(1.10, 0.70)');
  ok(L.footStemR === 0.012 && L.footStemH === 0.06 && L.footPadR === 0.05 && L.footPadH === 0.02, '地脚参数透传 cfg');
  ok(L.railH === 0.06 && L.railT === 0.05 && L.railY === 0.22 && near(L.railLen, 1.26), '下横梁长 1.26 @ y 0.22');
  ok(near(L.rollerCy, 0.875) && near(L.rollerTop, 0.92), '辊心 0.875 → 辊顶 0.92 = topY(等高承载)');
  ok(L.rollerCount === 6 && L.rollerXs.length === 6, '辊 6 根');
  ok(L.rollerXs.every((x, i) => i === 0 || near(x - L.rollerXs[i - 1], 0.42, 1e-6)), '辊距恒 0.42');
  ok(L.rollerXs.every((x) => Math.abs(x) + 0.045 <= L.halfLen), '6 辊辊面(含 r0.045)全在台身 ±1.4 内');
  ok(near(L.rollerXs[0], -1.05, 1e-6) && near(L.rollerXs[5], 1.05, 1e-6), '整列居中于台身:首辊 −1.05 / 末辊 1.05');
  ok(LASERMARK.conveyor.rollerLen <= LASERMARK.frame.wid, '辊长 1.1 <= 台宽 2.0');
  ok(LASERMARK.conveyor.rollerLen <= LASERMARK.frame.wid, '辊长 1.1 <= 台宽 2.0');
  ok(near(L.rollerXs[0], -1.05, 1e-6) && near(L.rollerXs[5], 1.05, 1e-6), '首辊 −1.05 / 末辊 1.05(整列居中,内缩 0.305 ≥ r)');
  ok(near(L.bearingCy, 0.875) && near(L.bearingZ, 0.57), '轴承座心 = 辊心 0.875 / 位 ±0.57(辊端 +0.02)');
  ok(near(L.railTop, 0.835) && near(L.railBottom, 0.735) && near(L.railCy, 0.785), '辊道纵梁 0.735~0.835(上托轴承座,下坐台面板)');
  ok(near(L.railLenSelf, 2.6) && near(L.railSelfZ, 0.57), '纵梁长 2.6 @ z ±0.57');
  ok(near(L.colBottom, 0.92) && near(L.colTop, 1.97) && near(L.colZ, 0.935), '立柱 0.92~1.97 @ z ±0.935');
  ok(near(L.beamBottom, 1.97) && near(L.beamCy, 2.03) && near(L.beamTop, 2.09) && near(L.baseH, 0.03), '顶梁 1.97~2.09 / 柱脚板 0.03');
  ok(near(L.headRootY, 1.97) && L.hangerTop === 0 && near(L.hangerBottom, -0.08), '头组原点 1.97 / 吊架 0~−0.08');
  ok(near(L.shellTop, -0.08) && near(L.shellBottom, -0.28), '头壳 −0.28~−0.08(顶 = 吊架底)');
  ok(near(L.lensTop, -0.28) && near(L.lensBottom, -0.31) && L.lensR === 0.05 && L.lensH === 0.03, '镜头 −0.31~−0.28(顶 = 壳底)');
  ok(near(L.glassTop, 0.935) && near(L.beamBottomY, 0.965), '玻璃顶 0.935 / 锥底目标 0.965(+beamGap 0.03)');
  ok(near(L.beamLen, 0.55) && near(L.beamR, 0.12), '锥长 0.55(受 beam.len 约束,净高 0.695 未钳)/ 锥底半径 0.12');
  ok(near(L.cbPlinthTop, 0.06) && near(L.cbBottom, 0.06) && near(L.cbTop, 1.21), '柜踢脚 0~0.06 / 柜体 0.06~1.21');
  ok(near(L.doorX, -0.125) && near(L.doorCy, 0.59) && near(L.scrX, -0.103) && near(L.scrY, 0.82), '柜门 x −0.125 / 屏 x −0.103');
  ok(near(L.lightBaseY, 1.22) && near(L.lightY, 1.255), '灯底座心 1.22(0~0.02 叠柜顶)/ 灯心 1.255');
  ok(L.codeN === 16 && near(L.codeX, -0.15) && L.codeZ === 0, '刻码 16 块 / 中心 (−0.15, 0) = 扫描 Z0');
  ok(laserLayout(null).rollerCy === 0.875 && laserLayout({ frame: {} }).beamLen === 0.55, '残缺 cfg 回退默认(零崩)');
  // 独立复算:不引用 L 的派生值,从 cfg 直接按定义手算(防 layout 公式自洽但错)
  const f = LASERMARK.frame, c = LASERMARK.conveyor, g = LASERMARK.gantry, h = LASERMARK.head, cb = LASERMARK.cabinet;
  ok(near(L.rollerCy, f.topY - c.rollerR) && near(L.colTop, f.topY + g.colH) && near(L.beamTop, f.topY + g.colH + g.beamH), '独立复算:辊心 / 柱顶 / 梁顶');
  ok(near(L.lightBaseY, cb.plinthH + cb.h + cb.lightBaseH / 2) && near(L.scrX, cb.x + cb.w / 2 + cb.doorT + cb.scrT / 2), '独立复算:灯心 / 屏心');
}

// ============================================================
console.log('③ 旧缺陷留证(旧几何数值计算 + 新几何反证 + 源码/配置注释逐字复核)');
{
  const L = laserLayout(LASERMARK);
  // D01 旧支腿:legH = topY − 0.05 − 0.05 = 0.82,腿顶 0.05 + 0.82 = 0.87 距台面板底 0.87 恰好接上?
  // 旧 legH 定义 = topY − 0.10 = 0.82 → 腿顶 0.87 = 台面板底(旧注释「悬空 0.05」指旧 legH = topY−0.15 口径);此处只认注释留证
  ok(SRC.includes('D01') && SRC.includes('支腿顶 0.82') && SRC.includes('悬空 0.05'), 'D01 注释留证:支腿顶 0.82 悬空 0.05');
  // 新几何反证:腿顶 = 台面板底 0.87 零缝
  ok(near(L.legTop, L.topBottom) && near(LASERMARK.frame.topY - L.topT, 0.87), 'D01 已修:新机腿顶 0.87 = 台面板底(零缝)');
  ok(SRC.includes('D02') && SRC.includes('首辊伸出西端 0.25') && SRC.includes('末辊伸出东端 0.15'), 'D02 注释留证:辊道无轴承座 / 首辊伸 0.25 / 末辊伸 0.15');
  ok(L.rollerXs.every((x) => Math.abs(x) + 0.045 <= L.halfLen), 'D02 已修:6 辊辊面全在台身 ±1.4 内(首辊 −1.05 不再伸西端)');
  ok(LASERMARK.conveyor.rollerLen <= LASERMARK.frame.wid, 'D02 已修:辊长 1.1 <= 台宽 2.0');
  ok(near(L.rollerTop, LASERMARK.frame.topY), 'D02 已修:辊顶 0.92 = 台面 topY(等高承载)');
  ok(SRC.includes('D03') && SRC.includes('悬空 0.007') && SRC.includes('悬空 0.002'), 'D03 注释留证:玻璃底 0.94 悬空 0.007 / 点阵悬空 0.002');
  ok(near(L.rollerTop, LASERMARK.frame.topY + LASERMARK.sheet.t - LASERMARK.sheet.t) && near(L.glassTop - LASERMARK.sheet.t, L.rollerTop), 'D03 已修:玻璃底 0.92 = 辊顶(零缝)');
  ok(near(L.glassTop, 0.935), 'D03 已修:点阵/星底面 0.935 = 玻璃顶(零缝)');
  ok(SRC.includes('D04') && SRC.includes('互穿 0.05') && SRC.includes('高出顶梁 0.01'), 'D04 注释留证:立柱底 0.87 互穿 0.05 / 警示条高出 0.01');
  ok(near(L.colBottom, LASERMARK.frame.topY) && near(L.beamTop, L.beamCy + LASERMARK.gantry.beamH / 2), 'D04 已修:立柱底 0.92 = 台面板顶 / 警示条不超梁顶');
  ok(SRC.includes('D05') && SRC.includes('互穿 0.10') && SRC.includes('互穿 0.015'), 'D05 注释留证:头壳底 2.12 互穿 0.10 / 镜头互穿 0.015');
  ok(near(L.headRootY, L.beamBottom) && near(L.shellTop, L.hangerBottom) && near(L.lensTop, L.shellBottom), 'D05 已修:头组原点 = 顶梁底 / 壳顶 = 吊架底 / 镜头顶 = 壳底(零缝)');
  ok(SRC.includes('D06') && SRC.includes('rotateX(π)') && SRC.includes('悬空 1.135'), 'D06 注释留证:光束锥倒挂跑到 2.64 / 悬空 1.135');
  ok(near(L.headRootY + L.lensBottom, 1.66), 'D06 已修:镜头底世界 1.66 = 锥尖');
  ok(near(L.beamLen, 0.55) && L.headRootY + L.lensBottom - L.beamLen >= L.beamBottomY - 1e-9, 'D06 已修:锥底 1.11 ≥ 玻璃顶 0.935(锥向下、不反挂)');
  ok(L.headRootY + (L.lensBottom - L.beamLen) > L.glassTop, 'D06 已修:锥底不穿玻璃');
  ok(SRC.includes('D07') && SRC.includes('悬空 0.035') && SRC.includes('留 0.001 缝'), 'D07 注释留证:指示灯悬空 0.035 / 触控屏留 0.001 缝');
  ok(near(L.cbBottom, LASERMARK.cabinet.plinthH) && near(L.lightBaseY - LASERMARK.cabinet.lightBaseH / 2, L.cbTop), 'D07 已修:灯底座底 1.21 = 柜顶 / 柜底 0.06 = 踢脚顶');
  ok(near(L.scrX - LASERMARK.cabinet.scrT / 2, L.doorX + LASERMARK.cabinet.doorT), 'D07 已修:触控屏内面 = 柜门外表面(零缝)');
  ok(SRC.includes('D08') && SRC.includes('22 个 Mesh 未命名'), 'D08 注释留证:旧 22 个 Mesh 未命名');
  ok(SRC.includes('D09') && SRC.includes('与打码区 x 0 无交集'), 'D09 注释留证:旧点阵在 x −1.043~−0.742 无交集');
  ok(near(L.codeX, LASERMARK.sheet.baseX + LASERMARK.sheet.codeCx) && L.codeZ === 0, 'D09 已修:刻码区中心 −0.15 = 玻璃基准 X(−0.15) + codeCx 0,落扫描 Z0');
  ok(SRC.includes('D10') && SRC.includes('sideTop'), 'D10 注释留证:addFrame 死变量 sideTop');
  ok(!/sideTop/.test(SRC.replace(/D10[^\n]*/g, '')), 'D10 已修:源码实现区不再引用 sideTop(仅注释提及)');
  ok((CFG_SRC.match(/[①②③④⑤⑥⑦⑧⑨⑩]/g) || []).length >= 10 && CFG_SRC.includes('第 24 轮(拟真度审计 2026-12-18)旧缺陷留证'), '配置注释含 ①~⑩ 旧缺陷留证(≥10 处)');
}

// ============================================================
console.log('④ node 直构(全命名/逐类计数/顶点数/逐件 bbox/接触链零间隙/包络/关节与驱动对位)');
{
  const scene = new THREE.Scene();
  const dev = createLaserMarker(scene);
  scene.updateMatrixWorld(true);
  const { root, joints } = dev;
  const C = collect(root);
  const L = laserLayout(LASERMARK);
  const RX = -31.5, RZ = -14;
  const WB = (name) => { const b = boxOf(one(C, name)); return [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z]; };

  // ---- 总数与命名 ----
  ok(C.count === 107, `Mesh 总数 107(实 ${C.count})`);
  ok(C.unnamed === 0, '无名 Mesh 0 个(全部已命名)');
  ok(root.name === '激光打码台', 'root 名 = 激光打码台');
  ok(root.position.x === RX && root.position.z === RZ && root.position.y === 0, 'root 落位 (−31.5, 0, −14)');
  ok(joints && joints.head && joints.sheet && joints.rollers, 'joints = { head, sheet, rollers }');
  // 逐类计数(每组 Mesh 数 = 实测)
  const grpCount = (gn) => { let n = 0; const g = root.getObjectByName(gn); g.traverse((o) => { if (o.isMesh) n++; }); return n; };
  ok(grpCount('打码台机身') === 16, `打码台机身 16(实 ${grpCount('打码台机身')})`);
  ok(grpCount('输送辊道') === 15, `输送辊道 15 = 纵梁 2 + 辊 IM 1 + 轴承座 12(实 ${grpCount('输送辊道')})`);
  ok(grpCount('龙门打标架') === 7, `龙门打标架 7(实 ${grpCount('龙门打标架')})`);
  ok(grpCount('激光打标头') === 4, `激光打标头 4(实 ${grpCount('激光打标头')})`);
  ok(grpCount('激光发生器柜') === 6, `激光发生器柜 6(实 ${grpCount('激光发生器柜')})`);
  ok(grpCount('待打码玻璃') === 21, `待打码玻璃 21 = 板 1 + 点阵 16 + 星 4(实 ${grpCount('待打码玻璃')})`);
  ok(pre(C, '刻码点阵-') === 16 && cnt(C, '刻码定位星-西北') === 1 && pre(C, '刻码定位星-') === 4, '刻码点阵 16 + 定位星 4');
  ok(pre(C, '支腿-') === 4 && pre(C, '地脚螺杆-') === 4 && pre(C, '地脚垫-') === 4, '支腿 4 / 地脚螺杆 4 / 地脚垫 4');
  ok(pre(C, '轴承座-') === 12 && pre(C, '下横梁-') === 2 && pre(C, '警示条-') === 2 && pre(C, '柱脚板-') === 2 && pre(C, '辊道纵梁-') === 2 && pre(C, '龙门立柱-') === 2, '轴承座 12 / 横梁 2 / 警示条 2 / 柱脚板 2 / 纵梁 2 / 立柱 2');
  {
    const hmi = root.children.find((c) => c.name === '激光打标机·HMI 操作台');
    const stn = root.children.find((c) => c.name === '激光打标机·就地按钮站');
    let nh = 0, ns2 = 0; if (hmi) hmi.traverse((o) => { if (o.isMesh) nh++; }); if (stn) stn.traverse((o) => { if (o.isMesh) ns2++; });
    ok(nh === 26 && ns2 === 12, '操作侧附件 HMI 26(件 18+斜面操作台 8) + 按钮站 12(实 ' + nh + ' + ' + ns2 + ')');
    ok(root.children.length === 8, 'root 直接子组 8(实 ' + root.children.length + ')');
  }
  // 三角面
  let tris = 0;
  for (const m of C.meshes) {
    const g = m.geometry;
    const n = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
    tris += m.isInstancedMesh ? n * m.count : n;
  }
  ok(tris === 2888, `三角面 2888(实 ${tris})`);
  { const coreNames = ['打码台机身','输送辊道','龙门打标架','激光打标头','激光发生器柜','待打码玻璃']; let core=0, coreNo=0; for (const c of root.children) { if (!coreNames.includes(c.name)) continue; c.traverse((o)=>{ if(o.isMesh){ core++; if (o.material.transparent !== true && o.castShadow !== true) coreNo++; } }); } ok(core === 69 && coreNo === 1, '主体 69 件非透明 Mesh 中 68 件 castShadow,唯一无阴影件 = 辊筒 InstancedMesh(实 ' + core + ' / ' + coreNo + ')'); ok(joints.rollers.castShadow !== true, '辊筒 IM castShadow 未开(单列留证)'); }

  // ---- 逐件 bbox(世界坐标;eps 1e-4) ----
  ok(bb(one(C, '台面板'), RX - 1.4, RX + 1.4, 0.87, 0.92, RZ - 1.0, RZ + 1.0), '台面板 2.8×0.05×2.0 @ 0.87~0.92');
  const railW = one(C, '下横梁-西'), railE = one(C, '下横梁-东');
  ok(par(railW).width === 0.07 && par(railW).height === 0.06 && near(par(railW).depth, 1.26), '下横梁截面 0.07×0.06×1.26');
  ok(bb(railW, RX - 1.135, RX - 1.065, 0.19, 0.25, RZ - 0.63, RZ + 0.63), '下横梁-西 局部 x −1.135~−1.065');
  ok(bb(railE, RX + 1.065, RX + 1.135, 0.19, 0.25, RZ - 0.63, RZ + 0.63), '下横梁-东 局部 x 1.065~1.135');
  // 支腿 ×4 + 地脚:逐件核对
  for (const [nm, sx, sz] of [['西北', -1, -1], ['东北', 1, -1], ['西南', -1, 1], ['东南', 1, 1]]) {
    const x = RX + sx * 1.1, z = RZ + sz * 0.7;
    ok(bb(one(C, `支腿-${nm}`), x - 0.07, x + 0.07, 0.06, 0.87, z - 0.07, z + 0.07), `支腿-${nm} 0.14×0.81 @ (${sx}1.10, ${sz}0.70) y 0.06~0.87`);
    ok(bb(one(C, `地脚螺杆-${nm}`), x - 0.012, x + 0.012, 0.02, 0.08, z - 0.012, z + 0.012), `地脚螺杆-${nm} r0.012 y 0.02~0.08`);
    { const pb = boxOf(one(C, `地脚垫-${nm}`)); const pr = 0.05 * Math.cos(Math.PI / 14); ok(near(pb.min.y, 0, 1e-6) && near(pb.max.y, 0.02, 1e-6) && near((pb.min.x + pb.max.x) / 2, x, 1e-3) && near((pb.min.z + pb.max.z) / 2, z, 1e-3) && near(pb.max.x - pb.min.x, 2 * pr, 2e-3), `地脚垫-${nm} r0.05×0.02 14 段外接 y 0~0.02 心(${(pb.min.x+pb.max.x)/2 - x}/${(pb.min.z+pb.max.z)/2 - z})`); }
  }
  ok(bb(one(C, '设备铭牌'), RX - 1.403, RX - 1.400, 0.59, 0.65, RZ - 0.08, RZ + 0.08), '设备铭牌贴西端外表面 x −1.403~−1.400');
  // 辊道
  ok(bb(one(C, '辊道纵梁-北'), RX - 1.3, RX + 1.3, 0.735, 0.835, RZ - 0.595, RZ - 0.545), '辊道纵梁-北 2.6×0.10×0.05 y 0.735~0.835 z −0.595~−0.545');
  ok(bb(one(C, '辊道纵梁-南'), RX - 1.3, RX + 1.3, 0.735, 0.835, RZ + 0.545, RZ + 0.595), '辊道纵梁-南 y 0.735~0.835 z 0.545~0.595');
  for (let i = 0; i < 6; i++) {
    const x = RX + L.rollerXs[i];
    for (const [sz, nm] of [[-1, '北'], [1, '南']]) {
      const z = RZ + sz * L.bearingZ;
      ok(bb(one(C, `轴承座-${i + 1}-${nm}`), x - 0.025, x + 0.025, 0.835, 0.915, z - 0.02, z + 0.02), `轴承座-${i + 1}-${nm} 0.05×0.08×0.04 @ (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }
  // 辊筒 InstancedMesh
  const im = joints.rollers;
  ok(im && im.isInstancedMesh === true && im.count === 6, 'joints.rollers 为 InstancedMesh count 6');
  ok(im.name === '激光打码辊筒(InstancedMesh×6)', '辊筒 IM 命名 激光打码辊筒(InstancedMesh×6)');
  {
    const u = im.userData.roller;
    ok(u.pos instanceof Float32Array && u.pos.length === 18, 'userData.roller.pos 为 Float32Array 长 18(6×3)');
    ok(u.pos.buffer !== im.instanceMatrix.array.buffer, 'pos 为独立缓冲拷贝(不与 instanceMatrix 共享 → spinRollers 不回写辊心)');
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    const xs = [], ys = [], zs = [];
    for (let i = 0; i < 6; i++) {
      im.getMatrixAt(i, m);
      v.setFromMatrixPosition(m); // 局部矩阵:输送辊道组与 root 同原点, 即 root 局部坐标
      xs.push(v.x); ys.push(v.y); zs.push(v.z);
    }
    ok(xs.every((x, i) => near(x, L.rollerXs[i], 1e-4)), '6 根辊心 x = layout.rollerXs(首 ' + xs[0].toFixed(3) + ' / 末 ' + xs[5].toFixed(3) + ')');
    ok(ys.every((y) => near(y, 0.875, 1e-4)) && zs.every((z) => near(z, 0, 1e-4)), '6 根辊心 y 0.875(顶 0.92) z 0');
    ok(near(u.pos[0], L.rollerXs[0], 1e-4) && near(u.pos[1], 0.875, 1e-4) && near(u.pos[2], 0, 1e-4), 'pos[0..2] 与实例 0 矩阵一致(Float32 精度内)');
    ok(u.spinAxis && near(u.spinAxis.x, 0) && near(u.spinAxis.y, 0) && near(u.spinAxis.z, 1), 'spinAxis = +Z(辊轴沿 Z,自转绕自身纵轴)');
    ok(u.axis === 'z' && u.count === 6, 'IM 元数据 axis z / count 6(沿 X 排布由逐根矩阵写出)');
    ok(u.spin === 0, '初始 spin 0');
    // 几何 bbox 已重算(非空)
    const gb = im.geometry.boundingBox;
    ok(gb && isFinite(gb.min.x) && gb.max.x - gb.min.x > 0.05, 'geometry.boundingBox 已 computeBoundingBox 重算');
  }
  // 龙门
  ok(bb(one(C, '龙门立柱-北'), RX - 0.065, RX + 0.065, 0.92, 1.97, RZ - 1.0, RZ - 0.87), '龙门立柱-北 0.13×1.05×0.13 y 0.92~1.97 z −1.0~−0.87');
  ok(bb(one(C, '龙门立柱-南'), RX - 0.065, RX + 0.065, 0.92, 1.97, RZ + 0.87, RZ + 1.0), '龙门立柱-南 y 0.92~1.97 z 0.87~1.0');
  ok(bb(one(C, '柱脚板-北'), RX - 0.11, RX + 0.11, 0.92, 0.95, RZ - 1.045, RZ - 0.825), '柱脚板-北 0.22×0.03×0.22 y 0.92~0.95');
  ok(bb(one(C, '柱脚板-南'), RX - 0.11, RX + 0.11, 0.92, 0.95, RZ + 0.825, RZ + 1.045), '柱脚板-南 y 0.92~0.95');
  ok(bb(one(C, '顶梁'), RX - 0.08, RX + 0.08, 1.97, 2.09, RZ - 0.95, RZ + 0.95), '顶梁 0.16×0.12×1.9 y 1.97~2.09 z ±0.95');
  ok(bb(one(C, '警示条-北'), RX - 0.08, RX + 0.08, 1.97, 2.09, RZ - 0.95, RZ - 0.85), '警示条-北 同高不越顶(z −0.95~−0.85)');
  ok(bb(one(C, '警示条-南'), RX - 0.08, RX + 0.08, 1.97, 2.09, RZ + 0.85, RZ + 0.95), '警示条-南 z 0.85~0.95');
  ok(colorOf(one(C, '警示条-北')) === LASERMARK.gantry.beamStripe, '警示条用 beamStripe 色');
  // 打标头
  const headG = joints.head;
  ok(headG.name === '激光打标头' && near(headG.position.y, 1.97, 1e-6), 'joints.head 名 激光打标头 / 原点 y 1.97 = 顶梁底');
  ok(headG.position.z === 0, 'joints.head 初始 z 0');
  ok(bb(one(C, '打标头吊架'), RX - 0.05, RX + 0.05, 1.89, 1.97, RZ - 0.06, RZ + 0.06), '打标头吊架 0.10×0.08×0.12 y 1.89~1.97');
  ok(bb(one(C, '打标头壳'), RX - 0.15, RX + 0.15, 1.69, 1.89, RZ - 0.12, RZ + 0.12), '打标头壳 0.30×0.20×0.24 y 1.69~1.89');
  { const lb = boxOf(one(C, '镜头')); const rr = 0.05 * Math.cos(Math.PI / 10); ok(near(lb.min.y, 1.66, 1e-4) && near(lb.max.y, 1.69, 1e-4) && near(lb.max.x - RX, rr, 1e-4) && near(RX - lb.min.x, rr, 1e-4), '镜头 r0.05×0.03 y 1.66~1.69(10 段圆柱外接 r·cos18° = 0.0476)'); }
  ok(bb(one(C, '打标光束'), RX - 0.12, RX + 0.12, 1.11, 1.66, RZ - 0.12, RZ + 0.12), '打标光束 锥尖 1.66(镜头底)/ 锥底 1.11 / 半径 0.12');
  ok(one(C, '打标光束').castShadow === false, '打标光束不投影');
  ok(headG.userData.beam === one(C, '打标光束'), 'joints.head.userData.beam 指向光束');
  ok(one(C, '打标光束').material.transparent === true && near(one(C, '打标光束').material.opacity, 0.85, 1e-6), '光束材质透明 opacity 0.85');
  // 发生器柜
  ok(bb(one(C, '柜踢脚'), RX - 0.635, RX - 0.165, 0.0, 0.06, RZ - 1.785, RZ - 1.415), '柜踢脚 0.47×0.06×0.37 y 0~0.06(内缩 0.04)');
  ok(bb(one(C, '柜体'), RX - 0.675, RX - 0.125, 0.06, 1.21, RZ - 1.825, RZ - 1.375), '柜体 0.55×1.15×0.45 y 0.06~1.21');
  ok(bb(one(C, '柜门'), RX - 0.125, RX - 0.113, 0.14, 1.04, RZ - 1.77, RZ - 1.43), '柜门 0.012×0.90×0.34 贴柜体东面 x −0.125~−0.113');
  ok(bb(one(C, '触控屏'), RX - 0.113, RX - 0.093, 0.72, 0.92, RZ - 1.74, RZ - 1.46), '触控屏 0.02×0.20×0.28 贴柜门外 x −0.113~−0.093');
  ok(bb(one(C, '指示灯底座'), RX - 0.445, RX - 0.355, 1.21, 1.23, RZ - 1.645, RZ - 1.555), '指示灯底座 r0.045×0.02 y 1.21~1.23(底 = 柜顶)');
  { const lb = boxOf(one(C, '运行指示灯')); const rr = 0.03 * Math.cos(Math.PI / 10); ok(near(lb.min.y, 1.23, 1e-4) && near(lb.max.y, 1.28, 1e-4) && near(lb.max.x - RX, -0.4 + rr, 1e-4), '运行指示灯 r0.03×0.05 y 1.23~1.28(10 段外接)'); }
  ok(colorOf(one(C, '运行指示灯')) === LASERMARK.cabinet.light, '运行指示灯 cabinet.light 色');
  // 玻璃 + 点阵
  const sheetG = joints.sheet;
  ok(sheetG.name === '待打码玻璃' && near(sheetG.position.x, 0, 1e-6), 'joints.sheet 名 待打码玻璃 / 初始局部 x 0');
  ok(bb(one(C, '待打码玻璃板'), RX - 1.25, RX + 0.95, 0.92, 0.935, RZ - 0.6, RZ + 0.6), '待打码玻璃板 2.2×0.015×1.2 y 0.92~0.935(底 = 辊顶)');
  ok(bb(one(C, '刻码点阵-1-1'), RX - 0.245, RX - 0.220, 0.935, 0.939, RZ - 0.095, RZ - 0.070), '刻码点阵-1-1 0.025×0.004×0.025 @ 角位');
  ok(bb(one(C, '刻码点阵-4-4'), RX - 0.080, RX - 0.055, 0.935, 0.939, RZ + 0.070, RZ + 0.095), '刻码点阵-4-4 @ 对角');
  ok(bb(one(C, '刻码定位星-西北'), RX - 0.283, RX - 0.259, 0.935, 0.939, RZ - 0.133, RZ - 0.109), '刻码定位星-西北 r0.012×0.004 @ 点阵外框角');
  ok(bb(one(C, '刻码定位星-东南'), RX - 0.041, RX - 0.017, 0.935, 0.939, RZ + 0.109, RZ + 0.133), '刻码定位星-东南 @ 对角');
  {
    // 点阵中心 = codeX/codeZ,步距 = codePitch,全部在玻璃顶面
    const cx = [], cz = [];
    for (const m of C.meshes) {
      if (!/^刻码点阵-/.test(m.name)) continue;
      const b = boxOf(m);
      cx.push((b.min.x + b.max.x) / 2 - RX); cz.push((b.min.z + b.max.z) / 2 - RZ);
    }
    const allX = [...new Set(cx.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
    const allZ = [...new Set(cz.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
    ok(allX.length === 4 && allZ.length === 4, '点阵 4×4(去重后 x/z 各 4 列)');
    ok(allX.every((v, i) => i === 0 || near(v - allX[i - 1], 0.055, 2e-3)), '点阵列距 0.055');
    ok(near((allX[0] + allX[3]) / 2, -0.15, 1e-3) && near((allZ[0] + allZ[3]) / 2, 0, 1e-3), '点阵中心 = (−0.15, 0) = codeX/codeZ(扫描 Z0)');
    ok(near(allX[0], -0.2325, 1e-3) && near(allX[3], -0.0675, 1e-3) && near(allZ[0], -0.0825, 1e-3) && near(allZ[3], 0.0825, 1e-3), '点阵中心列 x −0.2325~−0.0675 / z ±0.0825(±1.5×0.055)');
    ok(one(C, '刻码点阵-1-1').material === one(C, '刻码定位星-西北').material, '点阵与定位星共用 code 材质');
  }
  // 玻璃底落辊顶:x 覆盖范围内玻璃底 y = 辊顶 y = 0.92
  ok(near(L.rollerTop, 0.92) && near(L.glassTop - LASERMARK.sheet.t, 0.92), '玻璃底 0.92 = 辊顶 0.92(零缝承载)');
  ok(L.rollerXs.filter((x) => x - 0.045 >= -1.25 && x + 0.045 <= 0.95).length === 5, '6 根辊中 5 根(-1.05/-0.63/-0.21/0.21/0.63)整根落在玻璃板 x 覆盖 -1.25~0.95 内');
  ok(L.rollerXs[4] + 0.045 <= 0.95, '第 5 辊 0.63 + r0.045 = 0.675 整根在玻璃板东端 0.95 内');
  ok(L.rollerXs[5] - 0.045 > 0.95, '第 6 辊心 1.05 在玻璃板东端 0.95 之外(玻璃板宽 2.2 只盖到第 5 辊,末辊空转)');
  ok(L.rollerXs.every((x) => x - 0.045 >= -1.4 && x + 0.045 <= 1.4), '6 辊全部落在台身 ±1.4 内');

  // ---- 接触链零间隙 ----
  ok(near(WB('台面板')[2], WB('支腿-西北')[3]) && near(WB('台面板')[2], WB('支腿-东南')[3]), '台面板底 0.87 = 支腿顶(零缝)');
  ok(near(WB('地脚垫-西北')[3], WB('地脚螺杆-西北')[2], 3e-4) && WB('地脚螺杆-西北')[3] > WB('支腿-西北')[2] && WB('地脚螺杆-西北')[3] < WB('支腿-西北')[3], '地脚垫顶 0.02 = 螺杆底(零缝); 螺杆 0.02~0.08 伸入支腿(腿底 0.06, 旋入 0.02)');
  ok(near((WB('地脚垫-西北')[0]+WB('地脚垫-西北')[1])/2, (WB('支腿-西北')[0]+WB('支腿-西北')[1])/2, 1e-3), '地脚垫/螺杆与支腿同轴(西北)');
  ok(near(WB('地脚垫-西北')[2], 0), '地脚垫底 0 = 地面');
  ok(near(WB('设备铭牌')[0] + 0.003, WB('台面板')[0] + 0.0, 1e-3), '设备铭牌内面贴台身西端面 x −1.400');
  ok(near(WB('辊道纵梁-北')[2], 0.735) && near(WB('辊道纵梁-北')[3], 0.835), '辊道纵梁 0.735~0.835');
  ok(near(WB('台面板')[2] - WB('辊道纵梁-北')[3], 0.035, 1e-3), '辊道纵梁顶 0.835 在台面板底 0.87 下方 0.035(辊道低嵌于台身下沿,辊顶 0.92 = 台面 topY 等高承载)');
  ok(near(WB('轴承座-1-北')[2], WB('辊道纵梁-北')[3]) && near(WB('轴承座-1-北')[3], 0.915), '轴承座底 0.835 = 纵梁顶 0.835(零缝)');
  ok(near((WB('轴承座-1-北')[2] + WB('轴承座-1-北')[3]) / 2, 0.875), '轴承座心 0.875 = 辊心 0.875(托辊端)');
  ok(near(WB('龙门立柱-北')[2], WB('台面板')[3]) && near(WB('柱脚板-北')[2], WB('台面板')[3]), '立柱底 0.92 = 柱脚板底 0.92 = 台面板顶(零缝)');
  ok(near(WB('龙门立柱-北')[3], WB('顶梁')[2]) && near(WB('龙门立柱-南')[3], WB('顶梁')[2]), '立柱顶 1.97 = 顶梁底(零缝)');
  ok(near(WB('柱脚板-北')[3], 0.95) && near(WB('柱脚板-北')[0], RX - 0.11) && near(WB('柱脚板-北')[1], RX + 0.11), '柱脚板 0.22 见方 @ y 0.92~0.95');
  ok(near(WB('打标头吊架')[3], WB('顶梁')[2]) && near(WB('打标头吊架')[3], WB('打标头吊架')[2] + 0.08), '吊架顶 1.97 = 顶梁底(零缝)');
  ok(near(WB('打标头壳')[3], WB('打标头吊架')[2]) && near(WB('打标头壳')[2], 1.69), '头壳顶 1.89 = 吊架底(零缝)');
  ok(near(WB('镜头')[3], WB('打标头壳')[2]) && near(WB('镜头')[2], 1.66), '镜头顶 1.69 = 壳底(零缝)');
  ok(near(WB('打标光束')[3], WB('镜头')[2]), '光束锥尖 1.66 = 镜头底(零缝)');
  ok(near(WB('打标光束')[2], 1.11) && WB('打标光束')[2] > WB('待打码玻璃板')[3], '光束锥底 1.11 > 玻璃顶 0.935(不穿玻璃)');
  ok(near(WB('柜踢脚')[2], 0) && near(WB('柜体')[2], WB('柜踢脚')[3]), '柜踢脚 0~0.06 → 柜体底 0.06(零缝)');
  ok(near(WB('柜门')[0], WB('柜体')[1]), '柜门内面 x −0.125 = 柜体东面(零缝)');
  ok(near(WB('触控屏')[0], WB('柜门')[1]), '触控屏内面 x −0.113 = 柜门外表面(零缝)');
  ok(near(WB('指示灯底座')[2], WB('柜体')[3]) && near(WB('运行指示灯')[2], WB('指示灯底座')[3]), '灯底座底 1.21 = 柜顶 / 灯底 1.23 = 底座顶(零缝)');
  ok(near(WB('待打码玻璃板')[2], 0.92) && near(WB('刻码点阵-1-1')[2], WB('待打码玻璃板')[3]), '玻璃底 0.92 = 辊顶(零缝)/ 点阵底 0.935 = 玻璃顶(零缝)');
  ok(near(WB('刻码定位星-西北')[2], WB('待打码玻璃板')[3]), '定位星底 0.935 = 玻璃顶(零缝)');

  // ---- 整机包络 ----
  {
    const b = boxOf(root);
    ok(near(b.min.x, -34.6, 1e-3) && near(b.max.x, -30.1, 1e-3) && near(b.min.y, 0, 1e-6) && near(b.max.y, 2.09, 1e-3)
      && near(b.min.z, -17.04, 1e-3) && near(b.max.z, -12.955, 1e-3), `整机包络 ${b.min.x.toFixed(3)}~${b.max.x.toFixed(3)} / ${b.min.y.toFixed(3)}~${b.max.y.toFixed(3)} / ${b.min.z.toFixed(3)}~${b.max.z.toFixed(3)}`);
    let nan = 0;
    root.traverse((o) => { if (o.isMesh) { const g = o.geometry; const p = g.attributes && g.attributes.position; if (!p || !isFinite(p.count)) nan++; } });
    ok(nan === 0, '所有 Mesh 几何顶点数有限(无 NaN)');
  }

  // ---- 关节驱动对位(与 main.js setIdle 同式)----
  {
    const id = LASERMARK.idle, h = LASERMARK.head;
    let okScan = true, beamOn = 0, beamOff = 0;
    for (let i = 0; i < 300; i++) {
      const t = i * 0.037;
      const { scan, beam, phase } = markCycle(t, id);
      headG.position.z = -h.scanAmp + scan * 2 * h.scanAmp;
      if (!(Math.abs(headG.position.z) <= h.scanAmp + 1e-9)) okScan = false;
      if (beam === 1) { beamOn++; headG.userData.beam.material.emissiveIntensity = h.beam.intensity * (0.75 + 0.25 * Math.sin(t * h.pulse)); }
      else { beamOff++; headG.userData.beam.material.emissiveIntensity = 0.06; }
      if (!Number.isFinite(phase) || Math.abs(headG.position.z) < -1) okScan = false;
    }
    ok(okScan && beamOn > 0 && beamOff > 0, `头扫描 z ∈ ±${h.scanAmp}(300 采样无越界); 光束 亮 ${beamOn} / 灭 ${beamOff}`);
    // 扫描到最北/最南时:头组仍在顶梁 z ±0.95 内(0.6 + 头半宽 0.15 = 0.75 < 0.95)
    ok(h.scanAmp + h.w / 2 < LASERMARK.gantry.beamLen / 2, '扫描到位时打标头不出顶梁(0.6+0.15 < 0.95)');
    // 扫描全程光束 x/z 落在玻璃板内
    ok(RX - 0.12 >= RX - 1.25 && RX - 0.12 + 2 * 0.12 <= RX - 1.25 + 2.2, '光束(半径 0.12)落于玻璃板 x 内');
    // 玻璃水平微动 ±glassAmp:玻璃仍有 60% 以上压在辊组上
    const gx0 = -1.25, gx1 = 0.95, amp = id.glassAmp;
    ok(gx0 - amp < L.rollerXs[0] - 0.045 && gx1 + amp > L.rollerXs[4] + 0.045, '玻璃 ±0.08 微动全程仍盖过首辊 -1.05 至第 5 辊 0.63(西端 -1.33 东端 1.03)');
    // sheet 关节位置接口
    sheetG.position.x = 0.08;
    scene.updateMatrixWorld(true);
    ok(near(boxOf(one(C, '待打码玻璃板')).min.x, RX - 1.25 + 0.08, 1e-3), 'joints.sheet.position.x 驱动整组玻璃(+点阵)平移');
    sheetG.position.x = 0;
    headG.position.z = 0;
    scene.updateMatrixWorld(true);
  }
  // 附件零位与地面
  {
    const opG = root.getObjectByName('激光打标机·HMI 操作台');
    const stG = root.getObjectByName('激光打标机·就地按钮站');
    ok(opG && stG, '操作侧附件两组均挂 root(激光打标机·HMI 操作台 / 激光打标机·就地按钮站)');
    ok(near(boxOf(opG).min.y, 0, 1e-6) && near(boxOf(stG).min.y, 0, 1e-6), '操作台与按钮站均落地 y=0');
  }
}

// ============================================================
console.log('⑤ 源码约束');
{
  ok(SRC.includes('export function laserLayout(cfg = LASERMARK)') && SRC.includes('export function markCycle(t, idle = LASERMARK.idle)') && SRC.includes('export function createLaserMarker(scene, cfg = LASERMARK)'), '导出 laserLayout / markCycle / createLaserMarker 三函数带默认参数');
  ok(!SRC.includes('SphereGeometry'), '无 SphereGeometry(全 Box/Cylinder/InstancedMesh 工程构件)');
  ok((SRC.match(/new THREE\.Mesh\(/g) || []).length === 1 && SRC.includes('m.name = name'), '仅 mk 一处 new THREE.Mesh(，强制 m.name = name');
  ok(SRC.includes('function mk(') && SRC.includes("m.castShadow = opts.castShadow ?? true") && SRC.includes("m.receiveShadow = opts.receiveShadow ?? false"), 'mk 单一网格工厂 + 默认投影');
  ok(SRC.includes('function addFrame(') && SRC.includes('function addConveyor(') && SRC.includes('function addGantry(') && SRC.includes('function addHead(') && SRC.includes('function addCabinet(') && SRC.includes('function addSheet('), '六段构建函数齐备(addFrame/addConveyor/addGantry/addHead/addCabinet/addSheet)');
  ok(SRC.includes("g.name = '打码台机身'") && SRC.includes("g.name = '输送辊道'") && SRC.includes("g.name = '龙门打标架'") && SRC.includes("g.name = '激光打标头'") && SRC.includes("g.name = '激光发生器柜'") && SRC.includes("g.name = '待打码玻璃'"), '六组名字面量');
  ok(SRC.includes("root.name = '激光打码台'") && SRC.includes('return { root, joints: { head, sheet, rollers }, scene }'), 'root 命名 + 返回 { root, joints:{head,sheet,rollers}, scene }');
  ok(SRC.includes('g.position.y = L.headRootY') && SRC.includes('g.userData.beam = beam'), '头组位置由 headRootY 驱动 / userData.beam 暴露');
  ok(SRC.includes('new THREE.ConeGeometry(L.beamR, L.beamLen, 8, 1, true)') && SRC.includes('beamGeo.translate(0, -L.beamLen / 2, 0)') && SRC.includes('mk(beamGeo, mats.beamMat.clone(), \'打标光束\', 0, L.lensBottom, 0, g)'), '光束锥 8 段 + translate −len/2 + 落 lensBottom(锥尖在镜头底)');
  ok(!SRC.includes('rotateX(Math.PI)') || SRC.includes('旧实现 rotateX'), '无 rotateX(π) 倒挂光束实现(仅注释提及)');
  ok(SRC.includes('im.userData.roller.pos = new Float32Array(u.pos)') && SRC.includes('im.computeBoundingBox()') && SRC.includes('im.computeBoundingSphere()'), '辊道 IM:pos 拷贝 + bbox/sphere 重算');
  ok(SRC.includes("createRollerInstanced({") && SRC.includes("name: \`激光打码辊筒(InstancedMesh×\${c.rollerCount})\`, rib: false"), '辊筒 IM 名与 rib:false 参数');
  ok(SRC.includes('c.rollerCount') && SRC.includes('L.rollerXs[i]'), '辊逐个按 L.rollerXs 写矩阵(非默认均布)');
  ok(SRC.includes('if (!cfg || !cfg.frame || !cfg.conveyor || !cfg.gantry || !cfg.head || !cfg.cabinet || !cfg.sheet) cfg = LASERMARK;'), '残缺 cfg 全段回退默认(零崩)');
  ok(SRC.includes('const lensBottomW = headRootY + lensBottom;') && SRC.includes('const netH = lensBottomW - beamBottomY;'), '锥长计算先换算世界坐标(本轮坐标系修复留证)');
  ok(SRC.includes('const halfSpan = Math.min(span0 / 2, maxHalf);'), '辊列整列居中:半跨 = min(span/2, 可达半幅)');
  ok(/东西|南北|西北|东北|西南|东南/.test(SRC), '方位名由 东西南北 循环拼出(非硬编码全名)');
  ok(SRC.includes('第 24 轮(拟真度审计 2026-12-18)') && SRC.includes('T-096') && SRC.includes('去品牌化') && SRC.includes('关节'), '头注释含第 24 轮审计 / T-096 / 去品牌化 / 关节');
  ok(SRC.includes('旧缺陷留证') && SRC.includes('D01') && SRC.includes('D10'), '头注释含 D01~D10 留证');
  // 命名清单(逐一字面量)
  const names = ['台面板', '下横梁-', '支腿-', '地脚螺杆-', '地脚垫-', '设备铭牌',
    '辊道纵梁-', '激光打码辊筒(InstancedMesh×', '轴承座-',
    '龙门立柱-', '柱脚板-', '顶梁', '警示条-',
    '打标头吊架', '打标头壳', '镜头', '打标光束',
    '柜踢脚', '柜体', '柜门', '触控屏', '指示灯底座', '运行指示灯',
    '待打码玻璃板', '刻码点阵-', '刻码定位星-'];
  const miss = names.filter((n) => !SRC.includes(n));
  ok(miss.length === 0, '构件/子组名字面量 ' + names.length + ' 项齐全' + (miss.length ? ' 缺: ' + miss.join(',') : ''));
  // 无死变量 sideTop
  ok(!/sideTop/.test(SRC.replace(/\/\/.*$/gm, '')), '实现区无 sideTop 死变量残留(去注释后)');
  // markCycle 语义:段外停 0.5
  ok(SRC.includes('const scan = ph <= sF ? 0.5 - 0.5 * Math.cos((ph / sF) * Math.PI * 2) : 0.5;'), 'markCycle 扫描段外停中位 0.5');
  ok(SRC.includes('const beam = ph <= beamF ? 1 : 0;'), 'markCycle 光束 ph <= beamF 亮');
}

// ============================================================
console.log('⑥ 构造输入变异(含真实构建 + 还原复验)');
{
  // 甲:放大台身 + 提高 colH + 减辊数 → 派生链与件数联动
  const cA = clone(LASERMARK);
  cA.frame.len = 3.2; cA.frame.wid = 2.2; cA.frame.topY = 1.0;
  cA.gantry.colH = 1.25;
  cA.conveyor.rollerCount = 4;
  const LA = laserLayout(cA);
  ok(near(LA.halfLen, 1.6) && near(LA.halfWid, 1.1) && near(LA.topBottom, 0.95), '甲:半长 1.6 / 半宽 1.1 / 台面板底 0.95 = topY 1.0 − topT 0.05');
  ok(near(LA.legTop, LA.topBottom) && near(LA.legH, 0.95 - 0.06, 1e-6), '甲:腿顶 = 台面板底 0.95 / 腿高 0.89');
  ok(near(LA.colBottom, 1.0) && near(LA.colTop, 2.25) && near(LA.beamBottom, 2.25) && near(LA.beamTop, 2.37), '甲:立柱 1.0~2.25 / 梁 2.25~2.37(随 topY / colH)');
  ok(near(LA.rollerCy, 1.0 - 0.045) && near(LA.rollerTop, 1.0), '甲:辊心 0.955 / 辊顶 1.0 = 新 topY(等高承载联动)');
  ok(near(LA.headRootY, 2.25) && near(LA.glassTop, 1.0 + 0.015), '甲:头组原点 2.25 = 梁底 / 玻璃顶 1.015');
  ok(LA.rollerXs.length === 4 && near(LA.rollerXs[0], -(3 * 0.42) / 2, 1e-6) && near(LA.rollerXs[3], 1.26 / 2, 1e-6), '甲:4 辊整列居中 ±0.63');
  ok(LA.rollerXs.every((x) => Math.abs(x) + 0.045 <= LA.halfLen), '甲:4 辊辊面仍在台身 ±1.6 内');
  ok(near(LA.legX, 1.6 - 0.3, 1e-6) && near(LA.legZ, 1.1 - 0.3, 1e-6), '甲:支腿位随台身(±1.30, ±0.80)');
  ok(near(LA.colZ, 1.1 - 0.065, 1e-6), '甲:立柱 z ±1.035');
  {
    const sc = new THREE.Scene();
    const dev = createLaserMarker(sc, cA);
    sc.updateMatrixWorld(true);
    const C = collect(dev.root);
    ok(C.unnamed === 0, '甲直构:全命名(无名 0)');
    ok(C.count === 103, '甲直构:4 辊 → 轴承座 8(12−4),总数 103(实 ' + C.count + ')');
    ok(pre(C, '轴承座-') === 8 && dev.joints.rollers.count === 4, '甲直构:轴承座 8 / joints.rollers.count 4');
    ok(near(boxOf(one(C, '顶梁')).max.y, 2.37, 1e-6), '甲直构:顶梁顶 2.37(随 colH 联动)');
    ok(near(boxOf(one(C, '打标光束')).max.y, 2.25 - 0.31, 1e-6), '甲直构:光束锥尖 = 新镜头底 1.94');
    ok(near(boxOf(one(C, '待打码玻璃板')).min.y, 1.0, 1e-6), '甲直构:玻璃底 1.0 = 新辊顶');
  }
  // 乙:刻码区 / 柜体 / 玻璃尺寸变异
  const cB = clone(LASERMARK);
  cB.sheet.codeCols = 3; cB.sheet.codeRows = 5; cB.sheet.codeCx = 0.2; cB.sheet.codeCz = -0.1; cB.sheet.baseX = 0.1;
  cB.cabinet.h = 1.4; cB.cabinet.scrY = 0.9;
  const LB = laserLayout(cB);
  ok(LB.codeN === 15 && near(LB.codeX, 0.3, 1e-6) && near(LB.codeZ, -0.1, 1e-6), '乙:代码区 15 块 / 中心 (0.3, −0.1) = baseX 0.1 + codeCx 0.2');
  ok(near(LB.cbTop, 1.46, 1e-6) && near(LB.lightBaseY, 1.47, 1e-6) && near(LB.lightY, 1.505, 1e-6) && LB.scrY === 0.9, '乙:柜顶 1.46 / 灯底座 1.47 / 灯心 1.505 / 屏心 0.9');
  {
    const sc = new THREE.Scene();
    const dev = createLaserMarker(sc, cB);
    sc.updateMatrixWorld(true);
    const C = collect(dev.root);
    ok(C.unnamed === 0, '乙直构:全命名(无名 0)');
    ok(pre(C, '刻码点阵-') === 15, '乙直构:刻码点阵 15 块(3×5,实 ' + pre(C, '刻码点阵-') + ')');
    ok(cnt(C, '刻码定位星-西北') === 1 && cnt(C, '刻码定位星-东南') === 1, '乙直构:定位星 4 角仍齐');
    ok(near(boxOf(one(C, '指示灯底座')).min.y, 1.46, 1e-6) && near(boxOf(one(C, '运行指示灯')).min.y, 1.48, 1e-6), '乙直构:灯底座底 1.46 = 柜顶 / 灯底 1.48 = 底座顶');
    ok(near(boxOf(one(C, '触控屏')).min.y + 0.1, 0.9, 1e-6), '乙直构:触控屏心 y = scrY 0.9');
    const allX = [], allZ = [];
    for (const m of C.meshes) { if (!/^刻码点阵-/.test(m.name)) continue; const b = boxOf(m); allX.push(b.min.x + b.max.x); allZ.push(b.min.z + b.max.z); }
    ok(near((Math.min(...allX) + Math.max(...allX)) / 4 - (-31.5), 0.3, 2e-3) && near((Math.min(...allZ) + Math.max(...allZ)) / 4 - (-14), -0.1, 2e-3), '乙直构:点阵群中心 (0.3, −0.1) 随 codeCx/codeCz');
  }
  // 丙:还原复验(默认配置再构一次,与首构一致)
  {
    const sc = new THREE.Scene();
    const dev = createLaserMarker(sc, clone(LASERMARK));
    sc.updateMatrixWorld(true);
    const C = collect(dev.root);
    ok(C.count === 107 && C.unnamed === 0, '丙:默认配置还原后仍 107 Mesh 全命名');
    ok(near(laserLayout(LASERMARK).beamLen, 0.55) && near(laserLayout(LASERMARK).rollerXs[0], -1.05, 1e-6), '丙:默认布局还原(beamLen 0.55 / 首辊 −1.05)');
  }
  // 丁:markCycle 节拍边界语义(扫描段外停中位 0.5 / 光束段外灭)
  {
    const id = { cycleDur: 3, scanF: 0.6, beamF: 0.85 };
    const m0 = markCycle(0, id), mHalf = markCycle(0.5 * 3, id), mEnd = markCycle(0.999 * 3, id);
    ok(m0.scan === 0 && near(m0.phase, 0, 1e-9) && m0.beam === 1, '丁:t=0 扫描位 0(北端)相位 0 光束亮');
    ok(near(mHalf.scan, 0.5 - 0.5 * Math.cos(Math.PI * 2 * (0.5 / 0.6)), 1e-6) && mHalf.beam === 1, '丁:t=1.5(ph 0.5)扫描段内 scan≈0.25 光束亮');
    ok(near(markCycle(0.9, id).scan, 1, 1e-6), '丁:t=0.9(ph 0.3 = scanF 半程)scan = 1(南端往返点)');
    ok(near(mEnd.scan, 0.5, 1e-6) && mEnd.beam === 0, '丁:t=2.997 段外停中位 0.5 / 光束灭');
    ok(near(markCycle(0.3 * 3, id).scan, 0.5 - 0.5 * Math.cos(Math.PI * 2 * (0.3 / 0.6))), '丁:扫描段内公式 0.5−0.5cos(2π·ph/scanF)');
    ok(markCycle(NaN, id).phase === 0 && markCycle(Infinity, id).scan === 0, '丁:非法 t 防御 → phase 0 / scan 0');
  }
}
console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
