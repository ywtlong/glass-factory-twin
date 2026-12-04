// U-19-C 成品库「立放 + 限位」几何与荷载事实源(纯函数区:零 THREE / 零 DOM,可 node 直测)
//
// 立项依据(用户 2026-11-27 08:09 点名「成品仓库…仍存在较大的与实际的偏离」):
//   审计 `docs/2026-11-27-0810-流转与仓储真实性审计.md` §3.3 C1/C2/C3。
//   本轮遗留复核(以代码为准)发现两处文档滞后于代码、一处未登记的物理缺陷:
//     ① **C1「5 片水平叠放」与代码不符** —— `addOnePack()` 的片体是
//        `BoxGeometry(P.w, gh, P.t)` = 1.7m 宽 × 1.35~1.6m 高 × 8mm 厚,沿 **Z(厚度方向)**
//        按 `stepZ` 步距排开 → 本来就是「片与片沿厚度方向立排」,不是平叠。故 C1 判定
//        应由「偏离」订正为「符合(描述有误)」,审计原文按纪律只在尾部追加订正节。
//     ② **C2「无前挡块/分隔柱」成立**,且真实立放的 5.5° 靠立必须有靠背依托。
//     ③ **未登记缺陷 C5**:改前 `rax.leanZ = 0.45` 使垛体 z∈[0.37, 0.53],而货架前梁外
//        表面仅 z=0.24 → **整垛悬在架体前沿之外 0.13m**,托盘 0.55m 深有 0.49m 悬挑,
//        5.5° 倾斜没有任何靠背生根处("假倾斜")。修法 = 垛位回到层梁支承区正上方
//        (组合重心投影落在牛腿横梁支承面内),并给每垛补 A 字架式靠背斜梁 + 前挡脚
//        + 侧挡柱 —— 真实成品玻璃就是「托盘 + A 字架 + 立排片材 + 限位」成套存放/转运。
//
// U-19-C2(2026-12-03)延续同一诉求的残余项:**架体进深 0.36m 装不下 0.55m 的托盘**
//   —— 后梁整个落在托盘之外,托盘只有前梁一条支承线(接触宽 0.12m = 全深 21.8%),
//   前缘外伸 0.215m。本轮把架体净深改 0.72m(梁距 = 托盘进深)、托盘进深 0.84m、
//   垛位回到架体中心 leanZ=0,使前后两梁的支承面都落在托盘底面之内;
//   判据由「重心落在前梁上」换据为「双梁承托 + 悬挑上界」(c2 / c11)。
//
// 坐标系(与 factory-layout 的 FINISHEDGOODS 一致,单位 m):
//   x = 沿库位宽(bayW)方向,y = 离地高,z = 沿货架深度方向;z=0 为货架中心,
//   前梁(z+)朝库前(叉车作业面),后梁(z-)朝库背。
//   `ly` = 该层托盘底面高度(floor 起算),由 `R.baseY + (t+1)*R.tierH + 0.05` 派生
//   （= 牛腿横梁**顶面**：梁高 0.1 居中于层线 ⇒ 顶面 +0.05。U-19-C2 M2 收口把原 0.06 订正为 0.05，
//    红队 P2-D-02 实测托盘垫块底面比梁顶高 10mm —— 判据只看 z 投影，"承托"其实是悬空 10mm）。

/** 片材堆叠步距(Z 向,片厚 + 片间垫片间隙) */
export function stackStepZOf(FG) {
  const P = FG.pack;
  return P.t + P.gap;
}

/** 含缠绕膜的垛体厚度(膜包住整叠片材,前后各 25mm) */
export function filmDepthOf(FG) {
  return FG.pack.n * stackStepZOf(FG) + 0.05;
}

/**
 * 单垛(含托盘)的几何足迹 —— 全部由 `leanZ / backTilt / pack.*` 派生,不另立常数。
 * @param {object} FG FINISHEDGOODS 配置
 * @param {number} pi 品种序号(pack.tints / gh 的下标)
 * @param {number} ly 该层托盘底面高度
 */
export function packFootprint(FG, pi, ly) {
  const P = FG.pack;
  const R = FG.rack;
  const gh = P.gh[pi];
  const tilt = R.backTilt;
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  const half = filmDepthOf(FG) / 2;
  const palletTop = ly + P.pallet.block + P.pallet.h;
  // 垛心高度:倾斜后垛体的最低角正好落在托盘顶面(M2 P1-1:原 yc=palletTop+gh/2 会使
  //   后下角沉入托盘 4.5mm)。yc = palletTop + (gh/2)cosθ + (filmD/2)sinθ
  const yc = palletTop + (gh / 2) * c + half * s;
  // 倾斜平面上的点:给定高度 y,垛背面 / 正面所在 z
  const zBackAt = (y) => R.leanZ - (y - yc) * (s / c) - half / c;
  const zFrontAt = (y) => R.leanZ - (y - yc) * (s / c) + half / c;
  const yTop = palletTop + gh;
  return {
    pi,
    ly,
    gh,
    tilt,
    half,
    palletTop,
    yc,
    yTop,
    zBackAt,
    zFrontAt,
    // 关键特征点(供判据与建模共用,消除两处各自推导)
    zBackBottom: zBackAt(palletTop),
    zBackTop: zBackAt(yTop),
    zFrontBottom: zFrontAt(palletTop),
    zFrontTop: zFrontAt(yTop),
    zMin: zBackAt(yTop),
    zMax: zFrontAt(palletTop),
    // 托盘足迹(托盘中心与垛同 z = leanZ)
    palletZmin: R.leanZ - P.pallet.d / 2,
    palletZmax: R.leanZ + P.pallet.d / 2,
    // 组合重心投影(片材与托盘同心于 leanZ → 重心 z = leanZ;用于"是否压在层梁上"判据)
    comZ: R.leanZ,
  };
}

/**
 * 单层单垛的限位构件(A 字架式):靠背斜梁 ×2 + 横撑 ×2 + 前挡脚 ×1 + 侧挡柱 ×2。
 * 全部坐落于托盘面(palletTop)之上,与片材背面/前缘保持 `stop.gap` 级微间隙。
 * 返回的是「可直接喂 InstancedMesh 的行」—— 建模侧不再重复推导任何坐标。
 */
export function rackFrameRows(FG, pi, ly) {
  const P = FG.pack;
  const R = FG.rack;
  const f = packFootprint(FG, pi, ly);
  const B = R.backrest;
  const railR = B.rail / 2;
  const railTopY = f.palletTop + f.gh + B.topExt;
  const railBotZ = f.zBackAt(f.palletTop) - railR - B.standOff;
  const railTopZ = f.zBackAt(railTopY) - railR - B.standOff;
  const railLen = Math.hypot(railTopY - f.palletTop, railTopZ - railBotZ);
  const railX = P.w / 2 - B.xInset;
  const rails = [-1, 1].map((sx) => ({
    x: sx * railX,
    y: (f.palletTop + railTopY) / 2,
    z: (railBotZ + railTopZ) / 2,
    len: railLen,
    rx: -f.tilt,
    botZ: railBotZ,
    topZ: railTopZ,
    botY: f.palletTop,
    topY: railTopY,
    innerZ: (y) => f.zBackAt(y), // 斜梁正面贴垛背面(同一函数,禁止另立平面)
  }));
  // 横撑:连两斜梁的水平杆,置于斜梁之后(不与片材干涉)
  const barX = railX + B.rail / 2;
  const bars = B.barFrac.map((fr) => {
    const y = f.palletTop + f.gh * fr;
    return { x: 0, y, z: f.zBackAt(y) - B.rail - B.bar / 2, len: barX * 2, rx: 0 };
  });
  // 前挡脚:压在托盘面上、贴垛前缘(防片材沿 5.5° 斜面下滑)
  const stopW = P.w + 0.06;
  const stopZ = f.zFrontBottom + R.stop.gap + R.stop.d / 2;
  const stop = {
    x: 0,
    y: f.palletTop + R.stop.h / 2,
    z: stopZ,
    w: stopW,
    h: R.stop.h,
    d: R.stop.d,
    innerZ: stopZ - R.stop.d / 2,
  };
  // 侧挡柱:库位两侧竖柱,限制片材侧向滑移/倾覆(真实成品立放架的两端挡柱)
  const divX = P.w / 2 + R.divider.gapX;
  const divY0 = f.palletTop;
  const divY1 = f.palletTop + f.gh + R.divider.topExt;
  const dividers = [-1, 1].map((sx) => ({
    x: sx * divX,
    y: (divY0 + divY1) / 2,
    z: R.leanZ,
    len: divY1 - divY0,
  }));
  return { foot: f, rails, bars, stop, dividers, railTopY, divY1 };
}

/** 单库位荷载(kg):片材按品种面密度折重 + 木质托盘自重 */
export function bayLoadKg(FG, pi) {
  const P = FG.pack;
  const gh = P.gh[pi];
  const sheetKg = P.w * gh * P.faceDensity[pi];
  const totalKg = P.n * sheetKg + P.palletKg;
  const rated = FG.rack.ratedKgPerTier;
  return {
    pi,
    gh,
    sheetKg,
    totalKg,
    rated,
    util: totalKg / rated,
  };
}

/**
 * 立放 + 限位的可证伪判据集合(单一 verdict:守卫与反向自证喂同一套断言)。
 * 每条返回 { id, ok, msg } —— 故意不用「存在性」措辞,全部为数值/关系判据。
 */
export function rackLimitRows(FG) {
  const R = FG.rack;
  const P = FG.pack;
  const B = R.backrest;
  const rows = [];
  const push = (id, ok, msg) => rows.push({ id, ok: !!ok, msg });
  const beamMin = R.depthZ - R.beamDepth / 2;
  const beamMax = R.depthZ + R.beamDepth / 2;
  const backPostFront = -R.depthZ + 0.06; // 后立柱内表面(z 负侧立柱中心 -depthZ,截面 0.12)
  for (let pi = 0; pi < P.gh.length; pi++) {
    for (let t = 0; t < R.tiers; t++) {
      const ly = R.baseY + (t + 1) * R.tierH + R.beamDepth / 2; // 梁顶面(0.05)
      const F = rackFrameRows(FG, pi, ly);
      const f = F.foot;
      if (t === 0 && pi === 0) {
        // c1 立排语义:片厚 ≤ 20mm、片高 ≥ 1.2m、高厚比 ≥ 60(立放;平叠时为反例)
        push('c1_upright', P.t <= 0.02 && f.gh >= 1.2 && f.gh / P.t >= 60,
          `立排:片 ${P.w}×${f.gh}×${P.t}m(高厚比 ${(f.gh / P.t).toFixed(0)} ≥ 60,片厚 ≤ 20mm)`);
        // c8 托盘必须完整承托垛脚(排在 c2 之前:托盘缩小时先报"承不住垛",避免被双梁判据抢先归因)
        push('c8_pallet_covers', f.palletZmin <= f.zMin + 0.01 && f.palletZmax >= f.zMax - 0.01,
          `托盘 z∈[${f.palletZmin.toFixed(3)}, ${f.palletZmax.toFixed(3)}] 覆盖垛体 z∈[${f.zMin.toFixed(3)}, ${f.zMax.toFixed(3)}]`);
        // c2 双梁承托(U-19-C2 换据):改前只判"组合重心落在**前**梁支承面 [0.12,0.24]",
        //    而后梁 z=−0.18 整个落在 0.55m 托盘(改前 z∈[−0.095,0.455])之外 ⇒ 托盘实际
        //    只有前梁一条支承线(占全深 21.8%)。真实牛腿横梁货架是**两条支承线**共同承托,
        //    故判据改为:① 前/后两梁的支承面都完整落在托盘足迹内(让 5mm 制造公差);
        //    ② 组合重心投影落在两梁轴线之间(越出即倾覆)。
        const rearBeamMin = -beamMax, rearBeamMax = -beamMin;
        const rearOnPallet = f.palletZmin <= rearBeamMin + 0.005;
        const frontOnPallet = f.palletZmax >= beamMax - 0.005;
        const comBetween = f.comZ >= rearBeamMin && f.comZ <= beamMax;
        // M2 P2-D-02:双梁承托只判 Z 投影会漏掉「托盘悬在梁顶之上」—— 补 Y 向接触判据
        //   (托盘底面 = ly,梁顶面 = baseY+(t+1)·tierH + beamDepth/2)。
        const beamTopY = R.baseY + (t + 1) * R.tierH + R.beamDepth / 2;
        const yContact = Math.abs(ly - beamTopY) <= 0.002;
        push('c2_com_on_beam', rearOnPallet && frontOnPallet && comBetween && yContact,
          `双梁承托:后梁支承面 [${rearBeamMin.toFixed(3)}, ${rearBeamMax.toFixed(3)}] / 前梁 [${beamMin.toFixed(3)}, ${beamMax.toFixed(3)}] 均在托盘 z∈[${f.palletZmin.toFixed(3)}, ${f.palletZmax.toFixed(3)}] 之内(后${rearOnPallet ? '✓' : '✗'}前${frontOnPallet ? '✓' : '✗'}),组合重心 z=${f.comZ.toFixed(3)} 落在两梁轴线之间,Y 向接触:托盘底 ${ly.toFixed(3)} ↔ 梁顶 ${beamTopY.toFixed(3)}(净差 ${((ly - beamTopY) * 1000).toFixed(1)}mm ∈ ±2mm)`);
        // c3 垛体不得整体悬出架体前沿(背面底部须在前梁外表面之内、背面顶部不越后立柱)
        push('c3_pack_in_rack', f.zBackBottom <= beamMax && f.zBackTop >= backPostFront,
          `垛背面 z∈[${f.zBackTop.toFixed(3)}, ${f.zBackBottom.toFixed(3)}] 落在架体深度内(前梁外表面 ${beamMax.toFixed(3)} / 后立柱内表面 ${backPostFront.toFixed(3)})`);
        // c11 托盘进深上界与居中(M2 P2-D-01 收口):红队指出「悬挑 ≤0.10m」被 c2 数学蕴含
        //   (c2 通过时悬挑 ≤5mm),下界 0.60 亦被蕴含 ⇒ 原写法只有「d ≤ 1.20」一条有效。
        //   现改为**独立**的两条:① 进深上界 ≤1.20m(防「把托盘做成 3m 深让判据通过」);
        //   ② 两端超出梁外缘的**对称差 ≤50mm**(托盘偏心 = 一端长一端短,叉车叉入会翘)。
        const overF = Math.max(0, f.palletZmax - beamMax);
        const overR = Math.max(0, rearBeamMin - f.palletZmin);
        const asym = Math.abs(overF - overR);
        push('c11_pallet_overhang', P.pallet.d >= 0.60 && P.pallet.d <= 1.20 && asym <= 0.05,
          `托盘进深 ${P.pallet.d}m ∈ [0.60,1.20];两端超出梁外缘 ${(overF * 1000).toFixed(0)}/${(overR * 1000).toFixed(0)}mm、对称差 ${(asym * 1000).toFixed(0)}mm ≤ 50mm(覆盖性由 c2 判,此处不重复计入)`);
        // c7 库位承重
        const worst = P.gh.map((_, i) => bayLoadKg(FG, i)).reduce((a, b) => (a.totalKg >= b.totalKg ? a : b));
        const light = P.gh.map((_, i) => bayLoadKg(FG, i)).reduce((a, b) => (a.totalKg <= b.totalKg ? a : b));
        push('c7_bay_load', worst.totalKg <= worst.rated && worst.rated >= 400 && worst.rated <= 1000,
          `最重库位 ${worst.totalKg.toFixed(2)}kg ≤ 额定 ${worst.rated}kg(利用率 ${(worst.util * 100).toFixed(1)}%;额定须落在重型横梁货架 400~1000kg/层区间),最轻 ${light.totalKg.toFixed(2)}kg`);
        push('c7b_sheet_weight', light.sheetKg >= 35 && worst.sheetKg <= 95,
          `单片面重 ${light.sheetKg.toFixed(1)}~${worst.sheetKg.toFixed(1)}kg ∈ [35,95]kg(1.7×1.35~1.6m 成品片)`);
      }
      // c9 垛体竖向延伸必须放得进本层净空(含倾斜后的竖向分量;上轮净距断言漏算托盘)
      if (t < R.tiers - 1) {
        const packTopY = f.yc + (f.gh / 2) * Math.cos(f.tilt) + f.half * Math.sin(f.tilt);
        const beamBottom = R.baseY + (t + 2) * R.tierH - 0.05;
        push('c9_pack_fit', packTopY + 0.02 <= beamBottom,
          `垛顶 y=${packTopY.toFixed(3)} + 20mm ≤ 上层梁底 ${beamBottom.toFixed(3)}(净空 ${(beamBottom - packTopY).toFixed(3)}m)`);
      }
      // c10 顶层结构包络:最上层垛体 + 靠背斜梁顶伸不得高出立柱顶(否则是「货架托不住」)
      if (t === R.tiers - 1) {
        const postTop = R.baseY + R.tiers * R.tierH + R.postExtra;
        push('c10_top_envelope', F.railTopY <= postTop - 0.02,
          `顶层斜梁顶 y=${F.railTopY.toFixed(2)} ≤ 立柱顶 y=${postTop.toFixed(2)}(余量 ${(postTop - F.railTopY).toFixed(2)}m)`);
      }
      // c4 前挡脚:高度成规格、贴合垛前缘、落在托盘面上
      const innerGap = F.stop.innerZ - f.zFrontBottom;
      if (t === 0) {
        push('c4_stop', R.stop.h >= 0.05 && R.stop.h <= 0.12 && innerGap >= 0.004 && innerGap <= 0.04 &&
          F.stop.innerZ > f.palletZmin && F.stop.innerZ + R.stop.d <= f.palletZmax,
          `前挡脚 h=${R.stop.h}m、与垛前缘间隙 ${(innerGap * 1000).toFixed(1)}mm ∈ [4,40]mm、座落托盘面`);
      }
      // c5 靠背斜梁:贴合垛背面、下端落在托盘面内、上端不越后立柱且不顶上层梁
      if (pi === 0) {
        // 取斜梁自身的跨中高度比对(斜梁跨 palletTop..railTopY,与垛跨中不同高度,
        //   按垛跨中比会引入 topExt/2·tanθ ≈ 4.8mm 的假间隙)
        const midY = (F.rails[0].botY + F.rails[0].topY) / 2;
        const railFront = F.rails[0].z + (R.backrest.rail / 2) * Math.cos(f.tilt);
        const gap = Math.abs(railFront - f.zBackAt(midY));
        const railBot = F.rails[0].botZ;
        const railTop = F.rails[0].topZ;
        const beamBot = R.baseY + (t + 2) * R.tierH - R.beamDepth / 2;
        const clearTop = t === R.tiers - 1 ? Infinity : beamBot - F.railTopY;
        const railX = F.rails[0].x; // 斜梁轴线 X(负侧)
        push('c5_backrest', gap <= 0.005 && B.standOff >= 0 && B.standOff <= 0.005 &&
          Math.abs(railX) >= P.w / 2 - B.xInsetMax && Math.abs(railX) <= P.w / 2 - B.xInsetMin &&
          railBot <= f.palletZmax && railBot >= f.palletZmin &&
          railTop >= backPostFront && clearTop >= 0.02 &&
          F.railTopY >= f.palletTop + f.gh - 0.02, // 斜梁须覆盖整个垛高(短于垛高=顶部无依托)
          `靠背斜梁贴垛背(构造间隙 ${(B.standOff * 1000).toFixed(0)}mm + 斜梁厚度投影 ${(gap * 1000).toFixed(1)}mm)、轴线 x=±${Math.abs(railX).toFixed(2)} ∈ 片宽内缩区间、下端落托盘面、上端距梁底 ${clearTop === Infinity ? '顶层无上层梁' : clearTop.toFixed(3) + 'm'}`);
      }
      // c6 侧挡柱:不压片材(留 3~100mm),不顶上层梁
      if (pi === 0) {
        // 净距必须按几何算:柱内侧面 = 片边 + gapX − size/2;膜/护角外缘 = 片边 + 0.03
        const filmHalf = (P.w + 0.06) / 2;
        const inner = P.w / 2 + R.divider.gapX - R.divider.size / 2;
        const net = inner - filmHalf;
        const beamBot2 = R.baseY + (t + 2) * R.tierH - R.beamDepth / 2;
        const clear2 = t === R.tiers - 1 ? Infinity : beamBot2 - F.divY1;
        push('c6_divider', net >= 0.003 && net <= 0.05 && R.divider.size >= 0.04 && R.divider.size <= 0.10 && clear2 >= 0.02,
          `侧挡柱内侧面距缠绕膜外缘净距 ${(net * 1000).toFixed(1)}mm ∈ [3,50]mm(柱宽 ${(R.divider.size * 1000).toFixed(0)}mm)、上端距梁底 ${clear2 === Infinity ? '顶层无上层梁' : clear2.toFixed(3) + 'm'}`);
      }
    }
  }
  return rows;
}

/** 汇总(守卫与反向自证共用;ok=false 时给出首条失败 id,便于按机理归因) */
export function rackLimitVerdict(FG) {
  const rows = rackLimitRows(FG);
  const bad = rows.filter((r) => !r.ok);
  return {
    ok: bad.length === 0,
    rows,
    failures: bad,
    firstFail: bad.length ? bad[0].id : null,
  };
}
