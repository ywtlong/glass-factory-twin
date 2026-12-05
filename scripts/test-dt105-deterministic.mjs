// DT-105 生产确定性守卫(U-20 后续序首项)
//
// 验收口径(06-WBS与验收矩阵「确定性」行):**同输入 digest 一致**。
// 设计依据:02-语义内核与资源约束仿真详细设计.md §13.1
//   · 所有生产随机性使用独立 seed 流;
//   · 禁止 Math.random() 进入生产事实;
//   · UI 动效随机性可以保留,但不进入事件日志。
//
// 本守卫只做四件可证伪的事:
//   Ⅰ 源码级:glass-sim.js **零 Math.random**(反证:改前备份里必须 >0,否则判据无效)
//   Ⅱ 序列级:同一 seed 两次构造 → 逐片字段 + 铺开相位逐位一致
//   Ⅲ 分叉级:不同 seed → 数据集必须不同(防"把随机源换成常数"式假确定性)
//   Ⅳ 重置级:reset() 后重放同序列(全局重置按钮的可复现前提)+ 运行时 `_random` 也被接管
// 另:变异体 —— 把 `_random` 换回 Math.random,Ⅱ/Ⅳ 必须转红(证明判据吃得动缺陷)。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GlassFlow } from '../src/simulation/glass-sim.js';
import { SIM } from '../src/config/simulation-config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
let fail = 0;
const ok = (cond, name, detail) => {
  if (cond) {
    pass += 1;
    console.log('  ✓ ' + name);
  } else {
    fail += 1;
    console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''));
  }
};

// 逐片指纹:把"会被观众看见、也会进事件日志"的生产事实全部纳入
function fingerprint(flow) {
  return flow.order.map((id) => {
    const p = flow.getById(id);
    return [
      p.id,
      p.width.toFixed(2),
      p.height.toFixed(2),
      p.type.name,
      p.type.thickness,
      p.orderType,
      p.state,
      p.stateT.toFixed(6),
      p.kitId || '-',
      p.kitRole || '-',
    ].join('|');
  });
}

// ------------------------------------------------------------
console.log('① 源码级:状态机零 Math.random(含反证)');
// ------------------------------------------------------------
const SIM_PATH = path.join(ROOT, 'src/simulation/glass-sim.js');
const simSrc = fs.readFileSync(SIM_PATH, 'utf8');
// 去注释后再数:注释里提到 Math.random 不算缺陷(本文件注释里确实提到过)
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .map((l) => l.replace(/\/\/.*$/, ''))
  .join('\n');
const codeLines = stripComments(simSrc);
const hits = (codeLines.match(/Math\.random/g) || []).length;
ok(hits === 0, `glass-sim.js 去注释后 Math.random 出现 ${hits} 次(期望 0)`);

// 反证:判据必须能吃得动缺陷 —— 取改前备份,同一个抽取器必须数出 >0
const BAK = path.join(ROOT, '_bak-pdca-20261205-2100/glass-sim.js');
const bakExists = fs.existsSync(BAK);
ok(bakExists, '改前备份存在(判据有效性的前提)');
if (bakExists) {
  const bakHits = (stripComments(fs.readFileSync(BAK, 'utf8')).match(/Math\.random/g) || []).length;
  ok(bakHits > 0, `同一抽取器在改前备份里数出 ${bakHits} 次(>0 ⇒ 判据非恒真)`);
}

// 正向:随机源必须真的存在且被生产路径消费(防"删了随机但也没接 seed")
ok(typeof GlassFlow.prototype._random === 'function', 'GlassFlow 暴露 _random 随机源出口');
ok(typeof GlassFlow.prototype.reseed === 'function', 'GlassFlow 暴露 reseed 重播种接口');
ok(/this\._random\(\)/.test(codeLines), '生产路径确实调用 this._random()');
ok(/_rng\s*=\s*mulberry32/.test(codeLines), '随机源由 mulberry32(seed) 构造');

// ------------------------------------------------------------
console.log('② 序列级:同 seed 两次构造 → 逐位一致');
// ------------------------------------------------------------
const a = new GlassFlow();
a.reset();
const b = new GlassFlow();
b.reset();
const fa = fingerprint(a);
const fb = fingerprint(b);
ok(fa.length === fb.length && fa.length > 0, `两个会话片数一致 ${fa.length} 与 ${fb.length}`);
const diffs = fa.filter((x, i) => x !== fb[i]);
ok(diffs.length === 0, `逐片指纹零差异(实际 ${diffs.length} 处不同)`, diffs.slice(0, 3).join(' / '));

// 两个独立实例的 seed 与序列起点一致
ok(a.seed === b.seed, `seed 一致 ${a.seed} = ${b.seed}`);
ok(Number.isInteger(a.seed), `seed 为整数 ${a.seed} = SIM.spawn.seed`);
ok(a.seed === SIM.spawn.seed, 'seed 取配置单一事实源 SIM.spawn.seed');

// ------------------------------------------------------------
console.log('③ 分叉级:换 seed 必须换数据集(防"常数冒充确定性")');
// ------------------------------------------------------------
const c = new GlassFlow();
c.reseed(SIM.spawn.seed + 1);
c.reset();
const fc = fingerprint(c);
const diff2 = fa.filter((x, i) => x !== fc[i]).length;
ok(diff2 > 0, `seed+1 后有 ${diff2} / ${fa.length} 片指纹不同(>0 ⇒ 随机性未被压平)`);

// 同 seed 显式 reseed 后必须回到同一序列
const d = new GlassFlow();
d.reseed(SIM.spawn.seed);
d.reset();
ok(fingerprint(d).join('\n') === fa.join('\n'), '显式 reseed(同 seed) 后序列逐位复原');

// ------------------------------------------------------------
console.log('④ 重置级:reset() 重放 + 运行时随机也被接管');
// ------------------------------------------------------------
// reset 前先让序列走一段(造出与首次不同的中间态),再 reset
a.createOrder(3);
a.update(30);
const mid = fingerprint(a);
ok(mid.length > fa.length, `reset 前序列已推进(${fa.length} → ${mid.length} 片)`);
a.reset();
const fAfter = fingerprint(a);
ok(fAfter.join('\n') === fa.join('\n'), 'reset() 后逐片指纹回到同一序列(同输入同输出)');

// 专项:kitId 计数器必须随重置归零(本轮由 ④ 首次抓到的真缺陷 ——
// 规格/状态/相位一致而齐套组号整体后移,冷启动与重置后对拍通不过)
const kitA = fa.map((r) => r.split('|')[8]);
const kitB = fAfter.map((r) => r.split('|')[8]);
ok(kitB.join(',') === kitA.join(','), `齐套组号随重置归零(${kitA.slice(0, 4).join('/')} vs ${kitB.slice(0, 4).join('/')})`);
ok(kitA[0] === 'K1', `初始批次首个齐套组号为 K1(实 ${kitA[0]})`);

// 运行时随机(_rand/_randSize/_randType)也必须走种子流 —— 连续两次抽取可复现
const e1 = new GlassFlow();
e1.reseed(12345);
const seq1 = [e1._rand(0, 1), e1._randType().name, e1._randOrderType()];
const e2 = new GlassFlow();
e2.reseed(12345);
const seq2 = [e2._rand(0, 1), e2._randType().name, e2._randOrderType()];
ok(seq1.join('|') === seq2.join('|'), `运行时抽取可复现:${seq1.join(' / ')}`);

// ------------------------------------------------------------
console.log('⑤ 变异体:把随机源换回 Math.random,②④ 必须转红');
// ------------------------------------------------------------
// 用真实对象打补丁 —— 不改文件,只在内存里回退到改前行为
const m = new GlassFlow();
m.reset();
const mBase = fingerprint(m);
// 变异体 M1:随机源直接转发 Math.random(改前语义)
m._random = () => Math.random();
m.reset();
const mVar = fingerprint(m);
const mDiff = mBase.filter((x, i) => x !== mVar[i]).length;
ok(mDiff > 0, `变异体 M1(转发 Math.random)后 ${mDiff} / ${mBase.length} 片指纹漂移(必须 >0)`);

// 变异体 M2:把随机源压成常数 0.5 —— 必须被"同 seed 不同 seed 有差"那条抓
const k1 = new GlassFlow();
k1._random = () => 0.5;
k1.reset();
const k2 = new GlassFlow();
k2.reseed(SIM.spawn.seed + 1);
k2._random = () => 0.5;
k2.reset();
const constSame = fingerprint(k1).join('\n') === fingerprint(k2).join('\n');
ok(constSame, '变异体 M2(常数随机源)会让不同 seed 产出同一数据集 ⇒ ③ 的"必须不同"断言会判红');

// 还原:变异的实例与全局类无关(M3 不受污染)
ok(typeof GlassFlow.prototype._random === 'function' && GlassFlow.prototype._random !== undefined, '原型未被本例污染');

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exitCode = 1;
