// 成品区(2026-12-17 重构:落地式立式玻璃靠架)
// 形态:厂区南侧成品区(夹胶线南、南主干道北)——
//   完成生产的中空/夹胶/钢化玻璃经 AGV 转运至此,按玻璃深加工厂成品区的真实形态
//   **单片立式斜靠**存放待发货。依据(用户 2026-12-17 点名 + 行业通行做法):
//     · 玻璃深加工厂成品区是一排排落地式 L 型钢结构靠架(方管焊接:底框 + 后倾靠背立柱
//       + 侧斜撑 + 靠背横档 + 通长托梁 + 前挡柱),不是托盘式货架的"木托盘 + 缠膜打包垛";
//     · 架上玻璃**单片立放**:片间留 60mm 空隙(可数、可通风、便于逐片取放),片间四角
//       夹 EVA 垫块,整体后倾 5.73°(AGWA 玻璃存放 3~6°)靠在靠背平面上,片底坐在托梁面;
//     · 架上单片**不缠膜、不打打包带、无托盘**(打包只发生在出货装车/木箱);
//     · 堆垛机线边立库/WMS 数字看板(批次/效期追溯,呼应每片玻璃独立 ID 溯源)。
//   组成:
//   ① 落地式立式玻璃靠架 ×12(2 排 × 6 列;每座架长 5.0m、高 2.30m、深 0.95m,沿长分 3 个
//      库位段 = 36 个库位段,与 WMS 库位数同源);
//   ② 每库位段 5 片立放玻璃(钢化/中空/夹胶按列轮换品种,错落片高 1.5/1.35/1.6m)
//      + 片间 EVA 垫块(每道间隙四角 4 块)+ 前挡柱 + 成品检验合格标签;
//   ③ 叉车(平衡重式,成品区搬运/上架,去品牌化工业橙);
//   ④ WMS 数字看板(库存/批次/效期追溯,每片玻璃独立 ID 扫码溯源);
//   ⑤ 区域西缘"成品区"双面标识牌 + 黄黑警示围挡线 + 四角警告牌。
// 全部走 T-021 材质库;坐标均为相对成品区中心(34,36)偏移。
// MP-22(U-13 溯源 §3.3 P3,台账 docs/modeling-provenance.md)—— 本模块为**环境/建筑/标识类**构件,
// 官方依据:
// · **GB 2894-2025《安全色和安全标志》**(2025-05-30 发布、**2026-03-01 实施**;**整合替代**
//   GB 2893-2008《安全色》、GB 2894-2008《安全标志及其使用导则》、GB 7231-2003《工业管道
//   的基本识别色、识别符号和安全标识》):安全色含义 —— **红=禁止/停止/危险**(及消防设备
//   设施;**黄=注意/警告**;蓝=指令/必须遵守;绿=通行/安全/提示;对比色红蓝绿用白、黄用黑;
//   标志分禁止/警告/指令/提示四类。
// · **GB 50016-2014(2018 版)《建筑设计防火规范》**:3.7.1 厂房安全出口应分散布置;3.7.2 每个
//   防火分区安全出口不应少于 2 个;3.7.4 厂房内任一点至最近安全出口的直线距离限值;3.7.5 疏散
//   门最小净宽≥0.90m、疏散走道≥1.40m、疏散楼梯≥1.10m;6.1.1 消防应急照明、防火分区与防火门设置要求。
// · `docs/reality-upgrade-plan.md` §1.2(真实工厂布局核心规律:产线长轴平行排列、以输送
//   过桥与缓存架连接、物流主干道贯通)与 §2(存储/环境细节批次)。
// 几何/限位/荷载事实源:src/sim/finished-rack.js(纯函数,建模与判据同源)。
import * as THREE from 'three';
import { FINISHEDGOODS } from '../config/factory-layout.js';
import { SIM } from '../config/simulation-config.js';
import { paintedMetal, glassMaterial, plasticMaterial, brushedMetal, rubberMaterial } from './materials.js';
// 落地立式靠架几何事实源(纯函数:片位姿/垫块/架体构件行与库位段荷载)
import { rackFrameRows, segCentersOf, segSheetRows, segPadRows, sheetFootprint } from '../sim/finished-rack.js';

// 架体/片组几何按「件型 × 规格」键复用 —— 12 座架 × 7 类构件 + 3 品种片 + 1 垫块 + 1 标签
// 只产生 12 套几何(不逐架/逐段 new BoxGeometry,避免「唯一几何」计数被抬高;
// M3 基线口径,真机探针 probe-finished-rack 另核)。
const _fgGeo = new Map();
function geoOf(key, make) {
  let g = _fgGeo.get(key);
  if (!g) { g = make(); _fgGeo.set(key, g); }
  return g;
}
// 把「行」批量灌进 InstancedMesh(行由 finished-rack 派生,建模侧零二次推导)
function rowsIM(name, geo, mat, rows, mapScale) {
  const im = new THREE.InstancedMesh(geo, mat, rows.length);
  im.name = name;
  const o = new THREE.Object3D();
  rows.forEach((r, i) => {
    o.position.set(r.x, r.y, r.z);
    o.rotation.set(r.rx || 0, 0, 0);
    o.scale.set(1, 1, 1);
    if (mapScale) mapScale(o, r);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = true;
  return im;
}

// ---------- 成品标签纹理(白底蓝条:产品名 + 规格 + 订单号/日期 + GB/T 191 图形符号) ----------
// GB/T 11944《中空玻璃》9.2(标志应清晰标明产品信息)+ GB/T 191-2008《包装储运图示标志》:
//   玻璃属易碎、须竖放的脆性制品,标签须含 ①「易碎物品」——高脚酒杯图形(GB/T 191 图示 3)
//   ②「向上」——向上箭头 + 基线(GB/T 191 图示 2)。两符号画于标签左下角,订单号/日期右对齐避让。
function drawFragileIcon(ctx, cx, cy, s) {
  // 易碎物品:方框内高脚酒杯(杯身倒梯形 + 杯茎 + 底座)
  ctx.save();
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = Math.max(2, s * 0.1);
  ctx.lineJoin = 'round';
  ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.26, cy - s * 0.30);
  ctx.lineTo(cx + s * 0.26, cy - s * 0.30);
  ctx.lineTo(cx + s * 0.15, cy + s * 0.02);
  ctx.lineTo(cx - s * 0.15, cy + s * 0.02);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.02);
  ctx.lineTo(cx, cy + s * 0.24);
  ctx.moveTo(cx - s * 0.20, cy + s * 0.26);
  ctx.lineTo(cx + s * 0.20, cy + s * 0.26);
  ctx.stroke();
  ctx.restore();
}

function drawUpArrowIcon(ctx, cx, cy, s) {
  // 向上:方框内向上箭头 + 底部基线
  ctx.save();
  ctx.strokeStyle = '#1c2733';
  ctx.fillStyle = '#1c2733';
  ctx.lineWidth = Math.max(2, s * 0.1);
  ctx.lineJoin = 'round';
  ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.30);
  ctx.lineTo(cx + s * 0.22, cy - s * 0.02);
  ctx.lineTo(cx + s * 0.09, cy - s * 0.02);
  ctx.lineTo(cx + s * 0.09, cy + s * 0.12);
  ctx.lineTo(cx - s * 0.09, cy + s * 0.12);
  ctx.lineTo(cx - s * 0.09, cy - s * 0.02);
  ctx.lineTo(cx - s * 0.22, cy - s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.22, cy + s * 0.24);
  ctx.lineTo(cx + s * 0.22, cy + s * 0.24);
  ctx.stroke();
  ctx.restore();
}

function makeLabelTexture(product, spec, orderNo) {
  const w = 512, h = 384;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#' + product.tint.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, w, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(FINISHEDGOODS.label.title, w / 2, 42);
  ctx.fillStyle = '#1c2733';
  ctx.font = 'bold 78px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(product.name, w / 2, 168);
  ctx.fillStyle = '#4a5a68';
  ctx.font = '64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(spec, w / 2, 250);
  // GB/T 191-2008 图形符号(左下:易碎[高脚酒杯] + 向上),订单号/日期改右对齐避让
  const iconS = 68, iconY = 338;
  drawFragileIcon(ctx, 58, iconY, iconS);
  drawUpArrowIcon(ctx, 136, iconY, iconS);
  ctx.fillStyle = '#7a8a99';
  ctx.textAlign = 'right';
  ctx.font = '30px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(orderNo, w - 22, 298);
  ctx.fillText(FINISHEDGOODS.label.date, w - 22, 340);
  ctx.textAlign = 'center'; // 复位
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- 区域标识牌纹理(中英双语,自发光式) ----------
function makeZoneSignTexture() {
  const w = 1024, h = 320;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#1b2733';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7a8b5f';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 128px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('成品区', w / 2, 128);
  ctx.fillStyle = '#9fb2c4';
  ctx.font = '62px Arial, sans-serif';
  ctx.fillText('FINISHED GOODS', w / 2, 252);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- WMS 数字看板纹理(库存/批次/效期/ID 追溯) ----------
// A2 第 4 轮:静态回退与动态重绘**共用**同一绘制函数与同一份表体数据(WMS_ROWS),
// 消除此前"两处各写一份表头+5 行"的重复 —— 重复正是头部/明细口径漂移的温床。
//   head   —— 头部摘要行(在库片数 / 折合件数 · 库位)
//   foot   —— 底部溯源行(有入库记录时显示「最近入库」)
//   footHi —— 底部行是否高亮(动态版收到最近入库时为 true)
function drawWmsCanvas(head, foot, footHi) {
  const w = 1024, h = 600;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0b1622';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#11324d';
  ctx.fillRect(0, 0, w, 72);
  ctx.fillStyle = '#37e0c8';
  ctx.font = 'bold 46px "Microsoft YaHei",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('WMS 成品仓储管理系统', 26, 38);
  // ① 头部摘要行
  ctx.fillStyle = '#7fd1ff';
  ctx.font = '30px "Microsoft YaHei",sans-serif';
  ctx.fillText(head, 26, 112);
  // ② 表头(片数 / 件数 双口径)
  ctx.fillStyle = '#1c3a52';
  ctx.fillRect(24, 148, w - 48, 46);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 28px "Microsoft YaHei",sans-serif';
  ctx.fillText('批次/订单', 40, 172);
  ctx.fillText('品种', 290, 172);
  ctx.fillText('片数 / 件数', 520, 172);
  ctx.fillText('效期', 690, 172);
  ctx.fillText('玻璃 ID 追溯', 830, 172);
  // ③ 表体(WMS_ROWS 单一数据源;每行同时给片数与件数)
  ctx.font = '26px "Microsoft YaHei",sans-serif';
  WMS_ROWS.forEach((r, i) => {
    const y = 222 + i * 64;
    if (i % 2 === 0) { ctx.fillStyle = '#0e2233'; ctx.fillRect(24, y - 28, w - 48, 54); }
    ctx.fillStyle = '#dff0ff'; ctx.fillText(r.batch, 40, y);
    ctx.fillStyle = '#9fe6c8'; ctx.fillText(r.spec, 290, y);
    ctx.fillStyle = '#ffd98a'; ctx.fillText(`${r.sheets} / ${unitsOfRow(r)}`, 520, y);
    ctx.fillStyle = '#bfcad6'; ctx.fillText(r.exp, 690, y);
    ctx.fillStyle = '#7fd1ff'; ctx.fillText(`${r.idFrom}…`, 830, y);
  });
  // ④ 底部溯源行
  ctx.fillStyle = footHi ? '#37e0c8' : '#5f7d93';
  ctx.font = footHi ? 'bold 24px "Microsoft YaHei",sans-serif' : '22px "Microsoft YaHei",sans-serif';
  ctx.fillText(foot, 26, h - 30);
  return cv;
}

// 头部摘要行文案(片数与件数均由表体派生,二者同时出现即为"件/片双口径")
function wmsHeadText(sheets, units) {
  return (
    `在库 ${sheets.toLocaleString('en-US')} 片 · 折 ${units.toLocaleString('en-US')} 件 · ` +
    `库位 ${WMS_BAYS} · 实时同步产线`
  );
}

function makeWmsTexture() {
  const cv = drawWmsCanvas(
    wmsHeadText(WMS_BASE_COUNT, WMS_BASE_UNITS),
    '每片玻璃独立 ID · 扫码溯源 · 批次/效期全程可追溯',
    false
  );
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// ---------- ② 单库位段玻璃(5 片单片立放 + EVA 片间垫块;无托盘 / 无膜 / 无带) ----------
// 2026-12-17 重构:原 addOnePack 是「木托盘 + 5 片紧贴叠摞(片距 12mm)+ 缠绕膜 + 四角护角
//   + 4 条打包带」的托盘成品垛 —— 用户点名「不是这样叠摞放置的」。现改为真实成品靠架的
//   单片立放:5 片各按 −backTilt 后倾、片间 60mm 净距(可见空隙)、四角夹 EVA 垫块,
//   片底坐托梁面、背面贴靠背平面;位姿全部来自 finished-rack(与判据同源)。
function addSegGlass(parent, segX, pi, packIdx) {
  const P = FINISHEDGOODS.pack;
  const L = FINISHEDGOODS.label;
  const f = sheetFootprint(FINISHEDGOODS, pi, segX);
  const glassMat = glassMaterial({ color: P.tints[pi], opacity: 0.58 });
  const padMat = plasticMaterial({ color: 0xcfd6dc, roughness: 0.7 }); // EVA 垫块(浅灰哑光)
  const _d = new THREE.Object3D();
  // 玻璃片:5 片同规格,合并为单 InstancedMesh(逐实例位姿由 segSheetRows 派生)
  const sheetRows = segSheetRows(FINISHEDGOODS, pi, segX);
  const sheetGeo = geoOf(`sheet:${pi}`, () => new THREE.BoxGeometry(P.w, f.gh, P.t));
  const sheetIM = new THREE.InstancedMesh(sheetGeo, glassMat, sheetRows.length);
  sheetIM.name = `成品玻璃片阵${packIdx + 1}`;
  sheetIM.castShadow = true;
  sheetRows.forEach((r, i) => {
    _d.position.set(r.x, r.y, r.z);
    _d.rotation.set(r.rx || 0, 0, 0);
    _d.scale.set(1, 1, 1);
    _d.updateMatrix();
    sheetIM.setMatrixAt(i, _d.matrix);
  });
  sheetIM.instanceMatrix.needsUpdate = true;
  parent.add(sheetIM);
  // 片间 EVA 垫块:每道片间四角各 1 块(内缩 padInset),厚 50mm 填 60mm 净距;合并为单 InstancedMesh
  const padRows = segPadRows(FINISHEDGOODS, pi, segX);
  const padGeo = geoOf('pad', () => new THREE.BoxGeometry(P.padSize, P.padSize, P.padT));
  const padIM = new THREE.InstancedMesh(padGeo, padMat, padRows.length);
  padIM.name = `成品垫片阵${packIdx + 1}`;
  padRows.forEach((r, i) => {
    _d.position.set(r.x, r.y, r.z);
    _d.rotation.set(r.rx || 0, 0, 0);
    _d.scale.set(1, 1, 1);
    _d.updateMatrix();
    padIM.setMatrixAt(i, _d.matrix);
  });
  padIM.instanceMatrix.needsUpdate = true;
  parent.add(padIM);
  // 成品检验合格标签:挂最前一片玻璃正面(沿片面上移 topGap),白底蓝条 + GB/T 191 易碎/向上符号
  const product = FINISHEDGOODS.product[pi];
  const orderNo = L.orderPre + String(packIdx + 1).padStart(3, '0');
  const last = sheetRows[sheetRows.length - 1];
  const yl = f.gh / 2 - L.topGap;
  const zl = f.t / 2 + 0.004;
  const label = new THREE.Mesh(
    geoOf('label', () => new THREE.PlaneGeometry(L.w, L.h)),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(product, product.spec, orderNo), toneMapped: false, side: THREE.DoubleSide, transparent: true })
  );
  label.name = `成品标签${packIdx + 1}`;
  label.rotation.x = -f.tilt;
  label.position.set(segX, f.yc + yl * f.c + zl * f.s, last.z - yl * f.s + zl * f.c);
  parent.add(label);
}

// ---------- ① 单座落地式立式玻璃靠架(L 型) + 3 个库位段 × 5 片 ----------
// 架体构件(底框纵/横梁、后倾靠背立柱、侧斜撑、靠背横档、通长托梁、前挡柱)的行坐标
// 全部由 rackFrameRows(FINISHEDGOODS) 派生 —— 与 c1~c12 判据同一事实源,建模侧零二次推导。
function addVerticalRack(group, x, z, idx, col) {
  const R = FINISHEDGOODS.rack;
  const F = R.frame;
  const g = new THREE.Group();
  g.name = `立式玻璃货架${idx + 1}`;
  g.position.set(x, 0, z);
  const postMat = paintedMetal({ color: R.postColor });
  const beamMat = paintedMetal({ color: R.beamColor });
  const fr = rackFrameRows(FINISHEDGOODS);
  // 底框:2 纵梁(沿 X)+ 2 端横梁(沿 Z)
  g.add(rowsIM(`货架底梁阵${idx + 1}`,
    geoOf(`long:${fr.innerLen.toFixed(3)}:${F.rail.toFixed(3)}`, () => new THREE.BoxGeometry(fr.innerLen, F.rail, F.rail)),
    beamMat, fr.bottomLong));
  g.add(rowsIM(`货架端梁阵${idx + 1}`,
    geoOf(`cross:${F.depth.toFixed(3)}:${F.rail.toFixed(3)}`, () => new THREE.BoxGeometry(F.rail, F.rail, F.depth)),
    beamMat, fr.bottomCross));
  // 靠背立柱(后倾 backTilt;下端坐端横梁顶、上端 = 立柱顶高 h)
  g.add(rowsIM(`货架靠背立柱阵${idx + 1}`,
    geoOf(`post:${F.rail.toFixed(3)}:${fr.postLen.toFixed(3)}`, () => new THREE.BoxGeometry(F.rail, fr.postLen, F.rail)),
    postMat, fr.posts));
  // 侧斜撑(端框 YZ 平面:前端底梁 → 靠背立柱 braceTopY)
  g.add(rowsIM(`货架侧斜撑阵${idx + 1}`,
    geoOf(`brace:${F.brace.toFixed(3)}:${fr.braceLen.toFixed(3)}`, () => new THREE.BoxGeometry(F.brace, fr.braceLen, F.brace)),
    postMat, fr.braces));
  // 靠背横档(沿斜面 2 道;前表面即玻璃背面接触平面)
  g.add(rowsIM(`货架靠背横档阵${idx + 1}`,
    geoOf(`rail:${fr.backRails[0].len.toFixed(3)}:${F.backRail.toFixed(3)}`, () => new THREE.BoxGeometry(fr.backRails[0].len, F.backRail, F.backRail)),
    beamMat, fr.backRails));
  // 通长托梁(玻璃底坐面 = 托梁顶 floorY)
  const tray = new THREE.Mesh(
    geoOf(`tray:${fr.tray.len.toFixed(3)}:${F.trayH.toFixed(3)}:${F.trayD.toFixed(3)}`, () => new THREE.BoxGeometry(fr.tray.len, F.trayH, F.trayD)),
    beamMat
  );
  tray.name = `货架托梁${idx + 1}`;
  tray.position.set(fr.tray.x, fr.tray.y, fr.tray.z);
  tray.receiveShadow = true;
  g.add(tray);
  // 前挡柱(每段 2 根,立于托梁前缘,防片材沿斜面下滑)
  g.add(rowsIM(`货架前挡柱阵${idx + 1}`,
    geoOf(`stop:${F.stopW.toFixed(3)}:${F.stopH.toFixed(3)}`, () => new THREE.BoxGeometry(F.stopW, F.stopH, F.stopW)),
    postMat, fr.stops));
  // 3 个库位段各立放 5 片(品种按列轮换:pi = col % product.length,与 finished-carry 品种列一致)
  const pi = col % FINISHEDGOODS.product.length;
  segCentersOf(FINISHEDGOODS).forEach((sx, t) => addSegGlass(g, sx, pi, idx * R.tiers + t));
  group.add(g);
}

// ---------- ③ 叉车(平衡重式,成品区搬运/上架) ----------
function addForklift(group, c) {
  const g = new THREE.Group();
  g.name = '叉车';
  g.position.set(c.x, 0, c.z);
  g.rotation.y = c.ry;
  const bodyMat = paintedMetal({ color: c.body, roughness: 0.5 });
  const darkMat = paintedMetal({ color: 0x2c3542 });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.9), bodyMat);
  chassis.position.set(-0.1, 0.45, 0);
  chassis.castShadow = true;
  g.add(chassis);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.85), bodyMat);
  counter.position.set(-0.75, 0.55, 0);
  g.add(counter);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.8), darkMat);
  cab.position.set(-0.1, 1.05, 0);
  g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.9), darkMat);
  roof.position.set(-0.1, 1.45, 0);
  g.add(roof);
  const mastMat = paintedMetal({ color: c.mast });
  for (const sz of [-1, 1]) {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), mastMat);
    mast.position.set(0.6, 1.0, sz * 0.28);
    g.add(mast);
  }
  const forkMat = brushedMetal({ color: c.fork });
  for (const sz of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.12), forkMat);
    fork.position.set(1.05, 0.18, sz * 0.22);
    g.add(fork);
  }
  const wheelMat = rubberMaterial({ color: c.wheel });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * 0.5, 0.28, sz * 0.42);
      g.add(wheel);
    }
  }
  group.add(g);
}

// ---------- ④ WMS 数字看板(库存/批次/效期/ID 追溯) ----------
// U-12 批①⑥ 看板动态化:在库片数 = 表体基线(A4 第 5 轮起 1,096)+ 实时入库累计(delivered),
// 并新增「最近入库」行(最近入库玻璃的批次/品种,无入库时保持静态文案)。
// 纹理刷新按指纹节流(数值未变不重绘,零每帧 canvas 开销);node 零 DOM 环境下
// document 未定义 → 静态回退纹理且 update 恒 false(与旧版行为一致,可测)。
// A2 第 4 轮(件/片双口径 + 表体单一数据源,2026-09-22):
// ① **表体是唯一数据源** —— 头部"在库 N 片 · 折 M 件"由 WMS_ROWS 派生。
//    (上一轮曾把在库数改成"库位数 × 每库位容量"= 1,296,与表体各行之和对打;
//     本轮以表体为准,消除"头部与明细不自洽"这一隐蔽矛盾。)
// ② **件/片双口径** —— 表体每行同时给"片数 / 件数",中空按 SIM.kitting.INSULATING.panes(=2)
//    折算(与状态机成组投料**同源**,不另立规则),其余品种 1 片 = 1 件。
// ③ 库位数 36 仍由场景库位段派生(与看板"库位 36"同源);每库位容量参考值 36 片
//    (玻璃垛存厚 220mm ÷ 6mm 钢化,见 docs/authenticity-params.md §6.4)。
const WMS_BAYS = FINISHEDGOODS.rack.rows.length * FINISHEDGOODS.rack.xPos.length * FINISHEDGOODS.rack.tiers;

// 每库位容量(片)由 **垛存厚 ÷ 单片厚** 派生(A4 第 1 批,消除裸常数 36):
//   · 玻璃垛存厚 220mm —— A 型架/集装架行业存厚(docs/authenticity-params.md §6.4);
//   · 单片厚 6mm —— 主流薄板口径(厚板/中空按实折减,故此为**容量上限**语义)。
const WMS_PACK_THICK_MM = 220; // 垛存厚(mm)
const WMS_PANE_THICK_MM = 6; // 单片厚(mm)
const WMS_SHEETS_PER_BAY = Math.floor(WMS_PACK_THICK_MM / WMS_PANE_THICK_MM); // = 36 片/库位
// 库容上限(片):真实约束「在库量 ≤ 库容」——看板头部在库数必须落在此上限内
const WMS_CAPACITY_SHEETS = WMS_BAYS * WMS_SHEETS_PER_BAY; // 36 × 36 = 1,296 片

// 表体:成品在库明细(批次/品种/在库片数/效期/首片 ID)—— **唯一数据源**
// A4 第 5 轮(2026-10-04)量级对齐:原 5 行合计 1,280 片 ≈ 库容 1,296 的 **98.8%** ——
// 真实成品库不会满库只剩 16 片余量(须留 15~30% 空位供发货周转与新品入库);
// 调整为合计 **1,096 片 = 库容 84.6%**(行业成品库 70~85% 满库率上缘,演示接近满负荷),
// 行值仍为百位级自然量级、中空行片数为偶数(2 片 = 1 件整数折算)。
const WMS_ROWS = [
  { batch: 'SO-20260804-001', spec: '钢化 6mm', sheets: 288, exp: '2026-12', idFrom: 'GL-0042' },
  { batch: 'SO-20260804-007', spec: '中空 5+12A+5', sheets: 176, exp: '2026-12', idFrom: 'GL-0118' },
  { batch: 'SO-20260804-013', spec: '夹胶 6+1.52PVB', sheets: 152, exp: '2027-01', idFrom: 'GL-0190' },
  { batch: 'SO-20260804-021', spec: '钢化 8mm', sheets: 244, exp: '2027-01', idFrom: 'GL-0263' },
  { batch: 'SO-20260804-028', spec: '中空 6+9A+6', sheets: 236, exp: '2027-02', idFrom: 'GL-0331' },
];

// 每件片数:中空品类按齐套规则(SIM.kitting.INSULATING.panes)折算,其余 1 片 = 1 件
function sheetsPerUnitOf(spec) {
  const k = SIM.kitting && SIM.kitting.INSULATING;
  const panes = k && Number.isFinite(k.panes) && k.panes > 0 ? k.panes : 2;
  return /中空/.test(spec) ? panes : 1;
}
const unitsOfRow = (r) => Math.round(r.sheets / sheetsPerUnitOf(r.spec)); // 单行件数

const WMS_BASE_COUNT = WMS_ROWS.reduce((s, r) => s + r.sheets, 0); // 在库片数 = 表体合计(1,096)
const WMS_BASE_UNITS = WMS_ROWS.reduce((s, r) => s + unitsOfRow(r), 0); // 折合件数(890)
let wmsDelivered = 0;        // 实时入库累计(片,由 main.js 每帧喂入)
let wmsLast = null;          // 最近入库 { batch, spec }(排序窗口行文案)
let wmsFingerprint = '';     // 上次绘制指纹(未变不重绘)

// 重绘 WMS 看板纹理(动态在库行 + 最近入库行;返回是否发生重绘)
function redrawWmsTexture() {
  const screen = wmsScreenRef;
  if (!screen || typeof document === 'undefined') return false;
  // A2 第 4 轮 件/片双口径:在库片数 = 表体基线 + 实时入库;折合件数按**品类**折算
  // (中空 2 片 = 1 件,与状态机齐套规则同源;最近入库品类未知时按 1 片 = 1 件保守计)
  const sheets = WMS_BASE_COUNT + wmsDelivered;
  const spu = wmsLast ? sheetsPerUnitOf(wmsLast.spec) : 1;
  const units = WMS_BASE_UNITS + Math.round(wmsDelivered / spu);
  const head = wmsHeadText(sheets, units);
  const foot = wmsLast
    ? `最近入库 · ${wmsLast.batch} · ${wmsLast.spec} · 每片玻璃独立 ID · 扫码溯源`
    : '每片玻璃独立 ID · 扫码溯源 · 批次/效期全程可追溯';
  const fp = `${head}|${foot}`;
  if (fp === wmsFingerprint) return false; // 指纹未变:跳过重绘(节流)
  wmsFingerprint = fp;
  // 重绘:与静态回退共用 drawWmsCanvas(同版式同表体数据,仅头部/底部行动态化)
  const cv = drawWmsCanvas(head, foot, !!wmsLast);
  // 纹理替换:重用旧 CanvasTexture 对象换 image(材质引用不失效,零新材质)
  const mat = Array.isArray(screen.material) ? screen.material[0] : screen.material;
  const tex = mat && mat.map;
  if (tex && tex.isTexture) {
    tex.image = cv;
    tex.needsUpdate = true;
  }
  return true;
}

function addWmsBoard(group, c) {
  const g = new THREE.Group();
  g.name = 'WMS 库存看板';
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, c.postH, 0.12), paintedMetal({ color: 0x2f3a44 }));
  post.position.set(0, c.postH / 2, 0);
  post.castShadow = true;
  g.add(post);
  const tex = makeWmsTexture();
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, c.h, c.w),
    [
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      paintedMetal({ color: 0x0b1622 }), paintedMetal({ color: 0x0b1622 }),
      paintedMetal({ color: 0x0b1622 }), paintedMetal({ color: 0x0b1622 }),
    ]
  );
  screen.name = 'WMS 屏幕';
  screen.position.set(0, c.y, 0);
  g.add(screen);
  wmsScreenRef = screen; // U-12 批①⑥ 记录屏幕引用(动态重绘目标)
  g.position.set(c.x, 0, c.z);
  group.add(g);
}

// ---------- ⑤ 区域标识牌(西缘立柱 + 双面牌,面朝西/东) ----------
function addSign(group) {
  const S = FINISHEDGOODS.sign;
  const g = new THREE.Group();
  g.name = '成品区标识牌';
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, S.postH, 0.14), paintedMetal({ color: 0x2f3a44 }));
  post.position.set(0, S.postH / 2, 0);
  post.castShadow = true;
  g.add(post);
  const tex = makeZoneSignTexture();
  const dark = paintedMetal({ color: 0x1b2733, roughness: 0.6 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, S.h, S.w),
    [
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      dark, dark, dark, dark,
    ]
  );
  board.name = '成品区标识牌面';
  board.position.set(0, S.y, 0);
  g.add(board);
  g.position.set(S.x, 0, S.z);
  group.add(g);
}

// ---------- ⑧ 黄黑警示围挡线 + 四角警告牌(成品库强制安全告知) ----------
// 黄黑斜纹危险警示纹理(贴地面围挡线顶面)
function makeHazardTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#1b1b1b';
  // 45° 斜条纹
  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(Math.PI / 4);
  for (let i = -80; i < 80; i += 22) {
    ctx.fillRect(i, -80, 11, 160);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// 警告牌纹理(黄底黑框 + 黑色三角感叹号 + 中文标题/副标)
function makeWarnTexture(title, sub) {
  const w = 512, h = 400;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1b1b1b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  // 黑色三角感叹号
  ctx.fillStyle = '#1b1b1b';
  ctx.beginPath();
  ctx.moveTo(w / 2, 60);
  ctx.lineTo(w / 2 - 78, 215);
  ctx.lineTo(w / 2 + 78, 215);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(w / 2 - 13, 120, 26, 56);
  ctx.beginPath();
  ctx.arc(w / 2, 196, 14, 0, Math.PI * 2);
  ctx.fill();
  // 中文标题 + 副标
  ctx.fillStyle = '#1b1b1b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(title, w / 2, 290);
  ctx.font = '40px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillText(sub, w / 2, 352);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

// 地面黄黑警示围挡线(4 段,勾勒储区矩形边界)
function addWarnLine(group, line, rect) {
  const dark = paintedMetal({ color: 0x20262d, roughness: 0.8 });
  const haz = makeHazardTexture();
  const Lx = rect.xMax - rect.xMin;
  const Lz = rect.zMax - rect.zMin;
  const edges = [
    { x: (rect.xMin + rect.xMax) / 2, z: rect.zMin, len: Lx, axis: 'x' },
    { x: (rect.xMin + rect.xMax) / 2, z: rect.zMax, len: Lx, axis: 'x' },
    { x: rect.xMin, z: (rect.zMin + rect.zMax) / 2, len: Lz, axis: 'z' },
    { x: rect.xMax, z: (rect.zMin + rect.zMax) / 2, len: Lz, axis: 'z' },
  ];
  for (const e of edges) {
    const geo = e.axis === 'x'
      ? new THREE.BoxGeometry(e.len, line.h, line.w)
      : new THREE.BoxGeometry(line.w, line.h, e.len);
    const t = haz.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (e.axis === 'x') t.repeat.set(Math.max(1, Math.round(e.len / 0.3)), 1);
    else t.repeat.set(1, Math.max(1, Math.round(e.len / 0.3)));
    const mats = [
      dark, dark,
      new THREE.MeshBasicMaterial({ map: t, toneMapped: false }),
      dark, dark, dark,
    ];
    const bar = new THREE.Mesh(geo, mats);
    bar.name = '成品区警示围挡线';
    bar.position.set(e.x, line.h / 2, e.z);
    bar.receiveShadow = true;
    group.add(bar);
  }
}

// 四角黄底黑字三角形警告牌(立柱 + 双面牌)
function addWarnSigns(group, warn) {
  for (let i = 0; i < warn.signs.length; i++) {
    const s = warn.signs[i];
    const g = new THREE.Group();
    g.name = `成品区警示牌${i + 1}`;
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, warn.postH, 0.08),
      paintedMetal({ color: warn.postColor, roughness: 0.7 })
    );
    post.position.set(0, warn.postH / 2, 0);
    post.castShadow = true;
    g.add(post);
    const tex = makeWarnTexture(s.title, s.sub);
    const dark = paintedMetal({ color: 0x20262d });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, warn.boardH, warn.boardW),
      [
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
        dark, dark, dark, dark,
      ]
    );
    board.name = `警示牌面·${s.title}`;
    board.position.set(0, warn.boardY, 0);
    g.add(board);
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.ry;
    group.add(g);
  }
}

// ---------- 入口:构建成品区(落地式立式玻璃靠架成品库) ----------
// U-12 批①⑥:WMS 看板动态化 —— createFinishedGoods 返回值从 Group 扩展为
// { group, wms } 接口(wms.delivered 累计 / wms.pushFeed 喂入 / wms.reset 清零);
// main.js 以 finished.group 入系统组,finished.wms 与成品承运 delivered 对账。
let wmsScreenRef = null; // WMS 屏幕 mesh 引用(动态重绘目标)
export function createFinishedGoods(scene) {
  const group = new THREE.Group();
  group.name = '成品区';
  group.position.set(FINISHEDGOODS.pos.x, 0, FINISHEDGOODS.pos.z);
  const R = FINISHEDGOODS.rack;
  let idx = 0;
  for (const rz of R.rows) {
    for (let col = 0; col < R.xPos.length; col++) {
      addVerticalRack(group, R.xPos[col], rz, idx, col);
      idx++;
    }
  }
  addForklift(group, FINISHEDGOODS.forklift);
  addWmsBoard(group, FINISHEDGOODS.wms);
  addSign(group);
  addWarnLine(group, FINISHEDGOODS.warn.line, FINISHEDGOODS.warn.line.rect);
  addWarnSigns(group, FINISHEDGOODS.warn);
  scene.add(group);
  // U-12 批①⑥ WMS 看板动态接口(与成品 AGV 承运 delivered 对账):
  //   · delivered 只读累计(实时入库片数,看板头部动态显示 基线+delivered)
  //   · pushFeed({batch, spec}) 喂入最近入库记录(重绘按指纹节流)
  //   · tick(deliveredNow) 每帧喂入当前累计 → 数值变化才重绘(node 无 DOM 恒 false)
  //   · reset() 清零累计与最近入库(时钟重置联动)
  const wms = {
    get delivered() { return wmsDelivered; },
    pushFeed(info) {
      if (!info || !info.batch || !info.spec) return false;
      wmsLast = { batch: String(info.batch), spec: String(info.spec) };
      return redrawWmsTexture();
    },
    tick(deliveredNow) {
      const d = Number.isFinite(deliveredNow) ? Math.max(0, deliveredNow | 0) : 0;
      if (d === wmsDelivered) return false;
      wmsDelivered = d;
      return redrawWmsTexture();
    },
    reset() {
      wmsDelivered = 0;
      wmsLast = null;
      return redrawWmsTexture();
    },
  };
  return { group, wms };
}
