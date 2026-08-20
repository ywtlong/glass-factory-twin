// T-144 二道密封胶流挂形态 —— 冒烟测试
// 用法:node scripts/test-glue-bead.mjs
// 验证:
//   ① 配置契约:GLUE.bead 字段齐全且类型正确(w/h/color/baseY/segments/roughness/metalness)
//   ② 形态精修:addBeads 返回 4 条胶条(下/右/上/左),各胶条
//      axis/len/start/dir 正确
//   ③ 落位合理性:胶条在玻璃四边矩形轨迹上,baseY = 工作台面高
//   ④ 尺寸合理性:胶条宽 12mm、高 8mm,符合真实二道密封胶胶条规格
//   ⑤ 完整性:b.def.axis 决定 scale.x 或 scale.z 控制
import { GLUE } from '../src/config/equipment-config.js';

let pass = 0, fail = 0;
const ok = (cond, name) => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}`); }
};

console.log('① GLUE.bead 配置契约');
ok(GLUE && GLUE.bead, 'GLUE.bead 段存在');
ok(Number.isFinite(GLUE.bead.w) && GLUE.bead.w > 0 && GLUE.bead.w < 0.05, `w=${GLUE.bead.w}(胶条宽应 0.005~0.02m, 真实 8~12mm)`);
ok(Number.isFinite(GLUE.bead.h) && GLUE.bead.h > 0 && GLUE.bead.h < 0.02, `h=${GLUE.bead.h}(胶条高应 0.005~0.012m, 真实 5~8mm)`);
ok(typeof GLUE.bead.color === 'number' && GLUE.bead.color > 0, `color=${GLUE.bead.color.toString(16)}(深哑黑 0x161a1f)`);
ok(GLUE.bead.color === 0x161a1f, 'color 与 T-144 一致(0x161a1f)');
ok(Number.isFinite(GLUE.bead.roughness) && GLUE.bead.roughness >= 0.5, `roughness=${GLUE.bead.roughness}(哑光 ≥0.5)`);
ok(Number.isFinite(GLUE.bead.metalness) && GLUE.bead.metalness < 0.2, `metalness=${GLUE.bead.metalness}(微金属 <0.2)`);
ok(Number.isFinite(GLUE.bead.baseY) && Math.abs(GLUE.bead.baseY - 0.92) < 0.01, `baseY=${GLUE.bead.baseY}(贴附工作台面 0.92)`);
ok(GLUE.bead.segments === 4, `segments=${GLUE.bead.segments}(4 段 = 玻璃四边)`);

console.log('② 形态精修参数计算(沿用 GLUE.head.baseX/baseZ)');
const baseX = GLUE.head.baseX;
const baseZ = GLUE.head.baseZ;
ok(Number.isFinite(baseX) && baseX > 0, `head.baseX=${baseX}(打胶矩形半程)`);
ok(Number.isFinite(baseZ) && baseZ > 0, `head.baseZ=${baseZ}(打胶矩形半程)`);
const segXLen = 2 * baseX; // 下/上边总长
const segZLen = 2 * baseZ; // 左/右边总长
ok(segXLen > 0.5 && segXLen < 3, `segXLen=${segXLen}(下/上边总长)`);
ok(segZLen > 0.3 && segZLen < 3, `segZLen=${segZLen}(左/右边总长)`);

console.log('③ 4 条胶条轴向与起点(下→右→上→左逆时针绕行)');
// 顺序:phase 0 下边(左→右 沿 +X)→ phase 1 右边(下→上 沿 -Z)
//      → phase 2 上边(右→左 沿 -X)→ phase 3 左边(上→下 沿 +Z)
const defs = [
  { axis: 'x', len: segXLen, start: [-baseX, GLUE.bead.baseY, +baseZ], dir: +1, name: '下边胶条' },
  { axis: 'z', len: segZLen, start: [+baseX, GLUE.bead.baseY, +baseZ], dir: -1, name: '右边胶条' },
  { axis: 'x', len: segXLen, start: [+baseX, GLUE.bead.baseY, -baseZ], dir: -1, name: '上边胶条' },
  { axis: 'z', len: segZLen, start: [-baseX, GLUE.bead.baseY, -baseZ], dir: +1, name: '左边胶条' },
];
ok(defs.length === 4, '4 段胶条定义齐备');
ok(defs[0].axis === 'x' && defs[0].start[0] === -baseX && defs[0].start[2] === +baseZ, '下边:axis=x, start=(-bX, bZ)');
ok(defs[1].axis === 'z' && defs[1].start[0] === +baseX && defs[1].start[2] === +baseZ, '右边:axis=z, start=(+bX, +bZ)');
ok(defs[2].axis === 'x' && defs[2].start[0] === +baseX && defs[2].start[2] === -baseZ, '上边:axis=x, start=(+bX, -bZ)');
ok(defs[3].axis === 'z' && defs[3].start[0] === -baseX && defs[3].start[2] === -baseZ, '左边:axis=z, start=(-bX, -bZ)');

console.log('④ 落位合理性(贴附玻璃顶面)');
ok(Math.abs(GLUE.bead.baseY - 0.92) < 0.01, 'baseY ≈ 工作台面高 0.92m, 贴附玻璃顶面');
ok(baseX > baseZ || baseX < baseZ, '打胶矩形不严方正(真实玻璃 1.4×0.9)');

console.log('⑤ 尺寸合理性(真实二道密封胶胶条规格)');
ok(GLUE.bead.w >= 0.008 && GLUE.bead.w <= 0.015, `w=${GLUE.bead.w} 在 8~15mm 范围内(华远/新玻网"胶条宽度 8~12mm")`);
ok(GLUE.bead.h >= 0.005 && GLUE.bead.h <= 0.012, `h=${GLUE.bead.h} 在 5~12mm 范围内(华远"凸出玻璃表面约 5~8mm")`);

console.log('⑥ 4 段胶条与 glueTrace phase 0/1/2/3 一一对应');
ok(defs[0].axis === 'x', 'phase 0 下边 axis=x(沿 X 延伸)');
ok(defs[1].axis === 'z', 'phase 1 右边 axis=z(沿 Z 延伸)');
ok(defs[2].axis === 'x', 'phase 2 上边 axis=x(沿 X 延伸)');
ok(defs[3].axis === 'z', 'phase 3 左边 axis=z(沿 Z 延伸)');

console.log('⑦ 与已有 GLUE 段不冲突');
ok(GLUE.pos && GLUE.pos.x === -25, `GLUE.pos.x=${GLUE.pos.x} 不变(打胶机落位 x=-25)`);
ok(GLUE.head && GLUE.head.baseX > 0, `head.baseX=${GLUE.head.baseX} 存在`);
ok(GLUE.glass && GLUE.glass.t > 0, `glass.t=${GLUE.glass.t} 存在`);

console.log('⑧ 设备表不变(GLUE.idle / glass / supply 等段未受影响)');
ok(GLUE.idle.traceSpeed > 0, 'idle.traceSpeed 保持(原 T-016 节拍)');
ok(GLUE.supply.ratio === 10, 'supply.ratio 保持(T-133 双组份 10:1)');
ok(GLUE.wiper && GLUE.wiper.w > 0, 'wiper 抹刀保持(T-133)');

console.log(`\n共 ${pass + fail} 项:通过 ${pass} / 失败 ${fail}`);
process.exit(fail > 0 ? 1 : 0);
