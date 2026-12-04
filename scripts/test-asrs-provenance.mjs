// 智能立体仓库 MP-18 冒烟测试(U-13 溯源 §3.2#18,纯逻辑零 THREE):
// node scripts/test-asrs-provenance.mjs
import fs from 'fs';
import { ASRS } from '../src/config/equipment-config.js';

let pass = 0;
let fail = 0;
const ok = (cond, name) => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

console.log('① MP-18 货架结构加强件配置');
const br = ASRS.rack.brace;
ok(br && br.tieR > 0 && br.diagR > 0, `横撑/斜撑截面有效(${br.tieR}/${br.diagR})`);
ok(br.diagR < br.tieR, '斜撑细于横撑(次受力构件)');
ok(br.color === 0x2c3542, '加强件深钢灰(与端部立柱同色系)');
// 规范核心:斜撑与立柱夹角须落在 45~60°
const ang = Math.atan2(ASRS.rack.depth, ASRS.rack.levelH) * 180 / Math.PI;
ok(ang >= 45 && ang <= 60, `斜撑与立柱夹角 ${ang.toFixed(1)}° 落在规范区间 45~60°(CECS/行业做法)`);
ok(br.diagSpan === 1, '斜撑跨 1 层(顶部一跨)');

console.log('② MP-18 货位编号牌配置');
const sg = ASRS.rack.sign;
ok(sg && Math.abs(sg.w - 0.1) < 1e-6 && Math.abs(sg.h - 0.075) < 1e-6, `牌面 ${sg.w * 1000}×${sg.h * 1000}mm(行业规格 100×75)`);
ok(sg.codeW < sg.w && sg.codeH < sg.h, '编码条小于牌面');
ok(sg.bandW <= sg.w && sg.bandH < sg.h, '区域色标条在牌面内');
ok(sg.t > 0 && sg.t < 0.02, `牌厚 ${sg.t}(薄板)`);
ok(sg.color === 0xe8eef2 && sg.code === 0x33414f, '白底 + 深色编码条');
// 逐货位覆盖:cols × levels × 2 排
const nBin = ASRS.rack.cols * ASRS.rack.levels * 2;
ok(nBin === 40, `编号牌总数 ${nBin} = cols ${ASRS.rack.cols} × levels ${ASRS.rack.levels} × 2 排`);

console.log('③ 几何自洽');
const r = ASRS.rack;
ok(r.h - 0.18 > 0.3 + (r.levels - 1) * r.levelH, `顶部加强件高 ${(r.h - 0.18).toFixed(2)} 在顶层货位之上`);
ok(r.h - 0.18 - r.levelH > 0.3 + (r.levels - 2) * r.levelH, '斜撑下端在顶层梁之下(跨 1 层成立)');
ok(r.depth / 2 - r.post / 2 > 0, '前后立柱 Z 偏移为正');
ok(sg.offY > 0 && sg.offY < r.levelH / 2, `牌面抬高 ${sg.offY} 不越层`);

console.log('④ 源码建模与溯源登记');
const src = fs.readFileSync('src/factory/equipment/asrs-warehouse.js', 'utf8');
ok(src.includes('addRackBracing'), 'asrs-warehouse.js 含货架加强件建模');
ok(src.includes('货架顶部横撑') && src.includes('货架顶部斜撑') && src.includes('货架顶部纵拉杆'), '加强件三件齐备(横撑/斜撑/纵拉杆)');
ok(src.includes('addBinSigns'), '含货位编号牌建模');
ok(src.includes('货位编号牌'), '编号牌组命名正确');
ok(src.includes('InstancedMesh'), '批量件用 InstancedMesh');
ok(src.includes('addRackBracing(rack, mats, r, zc)') && src.includes('addBinSigns(rack, mats, r, zc)'), '两组建模已接入 addRack');
ok(src.includes('docs/modeling-provenance.md'), '溯源注释登记台账出处');
ok(src.includes('CECS 23:90') && src.includes('SB/T 10846-2012'), '注释含规范/标准号');
const cfg = fs.readFileSync('src/config/equipment-config.js', 'utf8');
ok(cfg.includes('brace: {'), 'config 含 rack.brace 段');
ok(cfg.includes('sign: {'), 'config 含 rack.sign 段');

console.log(`\n结果:${pass} 通过,${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
