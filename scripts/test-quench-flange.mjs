// 第 1 轮拟真度审计:急冷段分风栅段间连接(法兰/拉紧杆/侧封板导风斜角)
// node scripts/test-quench-flange.mjs
// 依据:CN112028464A 急冷段风栅组件(相邻组件垫块定位 + 拉紧杆贯穿锁紧 + 侧封板上端导风斜角)
import fs from 'fs';
import { QUENCH } from '../src/config/equipment-config.js';
import { plenumJointZs } from '../src/factory/equipment/quench-section.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log(`  ✓ ${m}`); } else { fail++; console.log(`  ✗ ${m}`); } };

console.log('① 段间连接配置(QUENCH.plenumJoint)');
const pj = QUENCH.plenumJoint;
ok(!!pj, '存在 plenumJoint 参数段(参数集中)');
ok(pj && pj.flangeT > 0 && pj.flangeT < QUENCH.lower.subGap, `法兰板厚 ${pj?.flangeT} 落在栅间缝隙 ${QUENCH.lower.subGap} 内`);
ok(pj && pj.flangeT / 2 < QUENCH.lower.subGap / 2, '法兰半厚 < 缝隙半宽(不侵入子栅箱)');
ok(pj && pj.flangeW > 0 && pj.flangeOut > 0, `角钢法兰边宽/外凸为正(${pj?.flangeW}/${pj?.flangeOut})`);
const rodX = QUENCH.frame.wid / 2 + pj.tieRodX;
const rodInner = rodX - pj.tieRodR;
const flangeOuter = QUENCH.frame.wid / 2 + pj.flangeOut - 0.008;
ok(rodInner > flangeOuter, `拉紧杆内缘 ${rodInner.toFixed(3)} 在法兰外缘 ${flangeOuter.toFixed(3)} 之外(不穿模)`);
ok(pj && pj.chamferTilt > 0.3 && pj.chamferTilt < 1.0, `导风斜角倾角 ${pj?.chamferTilt} rad 在 17°~57° 合理区间`);

console.log('② 接缝位置纯函数 plenumJointZs(独立 oracle 对照)');
const len = QUENCH.frame.len - 0.4;
const L = QUENCH.lower;
const zs = plenumJointZs(len, L.subCount, L.subGap);
ok(zs.length === L.subCount - 1, `3 段分风栅 → ${zs.length} 道接缝(实际 ${zs.length})`);
const subLen = (len - (L.subCount - 1) * L.subGap) / L.subCount;
ok(Math.abs(zs[0] - (-len / 2 + subLen + L.subGap / 2)) < 1e-9, `第 1 道接缝 = −半长 + 子栅长 + 半缝 (${zs[0].toFixed(4)})`);
ok(Math.abs(zs[1] + zs[0]) < 1e-9, `两道接缝关于中心对称(±${Math.abs(zs[0]).toFixed(4)})`);
ok(Math.abs((zs[1] - zs[0]) - (subLen + L.subGap)) < 1e-9, '接缝间距 = 子栅长 + 缝隙');
ok(zs.every((z) => Math.abs(z) < len / 2), '全部接缝落在栅箱长度内');
const zs2 = plenumJointZs(len, 2, L.subGap);
ok(zs2.length === 1 && Math.abs(zs2[0]) < 1e-9, '2 段(偶数)接缝在中心 z=0(边界 oracle)');
const zs4 = plenumJointZs(len, 4, 0.2);
ok(zs4.length === 3 && zs4[0] < zs4[1] && zs4[1] < zs4[2], '4 段 → 3 道递增接缝(参数响应)');
ok(Math.abs(zs4[1]) < 1e-9 && Math.abs(zs4[0] + zs4[2]) < 1e-9, '4 段接缝对称且中缝在 z=0');

console.log('③ 上下风栅均接线(源码接线 + 命名)');
const src = fs.readFileSync('src/factory/equipment/quench-section.js', 'utf8');
ok(src.includes("v.name = '分风栅段间连接法兰'"), '段间连接法兰竖边已建模');
ok(src.includes("h.name = '分风栅段间连接法兰'"), '段间连接法兰横边已建模');
ok(src.includes("rod.name = '分风栅拉紧杆'"), '贯穿拉紧杆已建模');
ok(src.includes("nut.name = '拉紧杆锁紧螺母'"), '拉紧杆端螺母已建模');
ok(src.includes("chamfer.name = '侧封板导风斜角'"), '侧封板导风斜角已建模');
ok(src.includes('plenumJointZs(cfg.len, cfg.subCount, cfg.subGap)'), '接缝位置由纯函数统一派生');
ok((src.match(/buildPlenum\(g, mats, \{/g) || []).length === 2, 'buildPlenum 在上下两栅各调用一次(段间连接上下栅皆生效)');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账');
const cfgSrc = fs.readFileSync('src/config/equipment-config.js', 'utf8');
ok(cfgSrc.includes('plenumJoint: {'), 'config 含 plenumJoint 段');
console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
