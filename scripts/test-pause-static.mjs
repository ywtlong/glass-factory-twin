// 暂停语义守卫（2026-12-17 第 4 轮 · F-25）
// ---------------------------------------------------------------------------
// 为什么要有这个守卫：M2 曾实测「setPaused(true) 后 1,122 个对象在动」（含 10 IM），
//   「暂停 = 静止位姿」不成立。第 4 轮逐类归因（见 docs/authenticity-params.md §56）：
//     · reset 后首帧归位伪影（reset 只改状态机、关节下一帧 idle 才归位）；
//     · 真·暂停期几何运动 = 工人姿态 80 件（workerSystem.update(t)）+ CCTV 云台 48 件（cctvSystem.update(t)）；
//     · 光色指示动效（24h 环境系统 emissive / 灯芯呼吸 / 热浪 opacity / 室内点光）保留真实时间 t。
// 口径：暂停 ⇒ **几何静止**（一切 position/quaternion/scale/matrixWorld 不再变化）；
//   光色指示动效仍走真实时间 t（允许，且必须仍在跑 —— 否则是「把动画关掉」的假绿）。
// 本守卫为 node 侧源码判据：
//   ① liveDelta / liveT 定义与 reset 归零；
//   ② 9 类几何动效消费者（工人·CCTV·三指示环·三维护升降·炉门）全部改走 liveDelta / liveT 且不再走 rawDelta / (t)；
//   ③ 反证：12 个 24h 环境系统仍 update(t)，镜头/剧本/热浪不透明度等原有真实时间语义未被误伤；
//   ④ 换据不削弱：剥离第 11 批（PAUSESEM）后 main.js 仍与 11-16 基线逐字节一致，漏剥/区外污染必失败；
//   ⑤ 反向自证：7 个内存变异体喂同一判据 pauseVerdict()，必须各自被抓且归因互异。
// 真机侧由 scripts/probe-paused-motion.mjs 验证（暂停后几何变化 0 / 指示动效仍在 / 恢复播放后又有运动）。
// 用法：node scripts/test-pause-static.mjs
import { readFileSync } from 'node:fs';
import { stripUiBinding } from './_lib/mainjs-ui-binding.mjs';

let passed = 0;
let failed = 0;
function assert(cond, name, extra) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${extra !== undefined ? `  (got: ${JSON.stringify(extra)})` : ''}`);
  }
}

const MAIN = readFileSync('src/main.js', 'utf8');
const BAK = readFileSync('scripts/_attic/_bak-pdca-20261116-0252/main.js', 'utf8');

// 去注释（保留字符串字面量，处理 // /* */ 与转义）—— 否定判据必须在去注释后的代码上测
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let mode = null; // null | "'" | '"' | '`' | line | block
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (mode === null) {
      if (c === '/' && d === '/') { mode = 'line'; i += 2; continue; }
      if (c === '/' && d === '*') { mode = 'block'; i += 2; continue; }
      if (c === "'" || c === '"' || c === '`') { mode = c; out += c; i += 1; continue; }
      out += c; i += 1;
    } else if (mode === 'line') {
      if (c === '\n') { mode = null; out += c; }
      i += 1;
    } else if (mode === 'block') {
      if (c === '*' && d === '/') { mode = null; i += 2; } else i += 1;
    } else {
      out += c;
      if (c === '\\') { out += d ?? ''; i += 2; continue; }
      if (c === mode) mode = null;
      i += 1;
    }
  }
  return out;
}

// 12 个保留真实时间 t 的 24h 环境系统（指示动效，不改几何）
const AMBIENT_T = [
  'accessSystem', 'emergencyPower', 'paSystem', 'hvacSystem', 'lightingSystem', 'fasSystem',
  'emsSystem', 'pvSystem', 'andonSystem', 'gdasSystem', 'roadTrafficSystem', 'rwrsSystem',
];

// 同一判据集：喂产品源码与变异体。返回第一条违规（id + 说明），空串 = 通过。
function pauseVerdict(src) {
  const code = stripComments(src);
  // ① liveDelta / liveT 定义（暂停门控只能来自 clock.paused）
  if (!code.includes('const liveDelta = clock.paused ? 0 : rawDelta;')) return 'R1 liveDelta 定义（clock.paused ? 0 : rawDelta）缺失/被改';
  if (!code.includes('liveT += liveDelta;')) return 'R2 liveT 累计（liveT += liveDelta）缺失/被改';
  if (!/^let liveT = 0;/m.test(code)) return 'R3 liveT 声明（let liveT = 0;）缺失';
  const liveZero = code.split('liveT = 0;').length - 1;
  if (liveZero !== 2) return `R4 liveT 归零次数=${liveZero}（应为 2：声明 + reset 回调）`;
  // ② 几何动效消费者必须走 liveDelta / liveT
  if (!code.includes('workerSystem.update(liveT);')) return 'R5 workerSystem 未改走 liveT';
  if (!code.includes('cctvSystem.update(liveT);')) return 'R6 cctvSystem 未改走 liveT';
  if (!/monitorRing\.rotation\.z \+= liveDelta \* 0\.9;/.test(code)) return 'R7 monitorRing 旋转未走 liveDelta';
  if (!/hoverRing\.rotation\.z \+= liveDelta \* 0\.9;/.test(code)) return 'R8 hoverRing 旋转未走 liveDelta';
  if (!/alarmRing\.rotation\.z \+= liveDelta \* 4\.2;/.test(code)) return 'R9 alarmRing 旋转未走 liveDelta';
  if (!/alarmRing\.material\.opacity = 0\.55 \+ 0\.3 \* Math\.sin\(liveT \* 7\);/.test(code)) return 'R10 alarmRing 闪烁未走 liveT';
  if (!/const rs = 1 \+ 0\.06 \* Math\.sin\(liveT \* 2\.4\);/.test(code)) return 'R11 monitorRing 呼吸未走 liveT';
  if (!/const hs = 1 \+ 0\.05 \* Math\.sin\(liveT \* 2\.4\);/.test(code)) return 'R12 hoverRing 呼吸未走 liveT';
  for (const m of ['furnaceLift', 'washLift', 'edgeLift', 'furnaceDoor']) {
    if (!code.includes(`${m}.update(liveDelta);`)) return `R13 ${m}.update 未走 liveDelta`;
  }
  // ③ 否定判据：几何动效不得再拿到 rawDelta / t
  if (code.includes('workerSystem.update(t)') || code.includes('cctvSystem.update(t)')) return 'R14 工人/CCTV 仍按真实时间 t 驱动';
  if (/monitorRing\.rotation\.z \+= rawDelta|hoverRing\.rotation\.z \+= rawDelta|alarmRing\.rotation\.z \+= rawDelta/.test(code)) return 'R15 指示环仍在吃 rawDelta';
  if (/furnaceLift\.update\(rawDelta\)|washLift\.update\(rawDelta\)|edgeLift\.update\(rawDelta\)|furnaceDoor\.update\(rawDelta\)/.test(code)) return 'R16 维护升降/炉门仍在吃 rawDelta';
  // ④ 反证：指示动效与镜头/剧本的真实时间语义保持原样（不是把一切改冻结）
  for (const sys of AMBIENT_T) {
    if (!code.includes(`${sys}.update(t);`)) return `R17 指示动效系统 ${sys} 的真实时间语义被改动`;
  }
  if (!code.includes('dayNight.update(rawDelta);')) return 'R18 dayNight 真实时间语义被改动';
  if (!code.includes('heatHaze.update(delta, t);')) return 'R19 heatHaze 不透明度真实时间语义被改动';
  if (!code.includes('demoScript.update(rawDelta);') || !code.includes('autoTour.update(rawDelta);')) return 'R20 剧本/导览真实时间语义被改动';
  if (!code.includes("if (liveDelta > 0) inspectorWorker.stepGait(_dd, _p.phase === 'walk');")) return 'R21 巡检员步态缓动未暂停门控（walkEase 每帧收敛会改关节姿态）';
  // ⑤ 标记计数：PAUSE-SEMANTICS 恰 13 处
  if (src.split('PAUSE-SEMANTICS').length - 1 !== 13) return `R22 PAUSE-SEMANTICS 标记数=${src.split('PAUSE-SEMANTICS').length - 1}（应为 13）`;
  return '';
}

console.log('① 产品源码判据');
{
  const v = pauseVerdict(MAIN);
  assert(v === '', 'main.js 通过全部 22 条暂停语义判据（liveDelta/liveT/消费者/步态门控/反证/标记）', v);
  const code = stripComments(MAIN);
  assert(/const liveDelta = clock\.paused \? 0 : rawDelta;/.test(code), 'liveDelta 由 clock.paused 门控（暂停恒 0）');
  assert(/liveT \+= liveDelta;/.test(code), 'liveT 仅在非暂停时累加（暂停不累计）');
  assert(MAIN.includes('liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟随重置归零'),
    'liveT 随 clock.onReset 归零（与设备本地时间同语义，重置后定帧可复现）');
  assert(AMBIENT_T.length === 12 && AMBIENT_T.every((s) => code.includes(`${s}.update(t);`)),
    '12 个 24h 环境系统仍 update(t)（指示动效保留真实时间）');
  // 对比：改前（11-16 基线）里 worker/cctv 确实走 t —— 证明这条判据不是恒真
  const bakCode = stripComments(BAK);
  assert(bakCode.includes('workerSystem.update(t);') && bakCode.includes('cctvSystem.update(t);'),
    '反向对照：11-16 基线里 workerSystem/cctvSystem 确实走 (t)（判据可证伪）');
}

console.log('② 反向自证：8 个内存变异体喂同一判据');
{
  const muts = [
    ['M1 指示环旋转回 rawDelta', MAIN.replace('monitorRing.rotation.z += liveDelta * 0.9;', 'monitorRing.rotation.z += rawDelta * 0.9;')],
    ['M2 工人回 t', MAIN.replace('workerSystem.update(liveT);', 'workerSystem.update(t);')],
    ['M3 删 liveDelta 定义', MAIN.replace('  const liveDelta = clock.paused ? 0 : rawDelta;\r\n', '')],
    ['M4 炉门回 rawDelta', MAIN.replace('furnaceDoor.update(liveDelta);', 'furnaceDoor.update(rawDelta);')],
    ['M5 liveT 累加 rawDelta', MAIN.replace('liveT += liveDelta;', 'liveT += rawDelta;')],
    ['M6 删 reset 归零', MAIN.replace('  liveT = 0; // PAUSE-SEMANTICS(2026-12-17):暂停感知动画钟随重置归零(与设备本地时间同语义,重置后定帧可复现)\r\n', '')],
    ['M7 环境系统被误冻结', MAIN.replace('  hvacSystem.update(t);', '  hvacSystem.update(liveT);')],
    ['M8 巡检步态去掉暂停门控', MAIN.replace("      if (liveDelta > 0) inspectorWorker.stepGait(_dd, _p.phase === 'walk');", "      inspectorWorker.stepGait(_dd, _p.phase === 'walk');")],
  ];
  const got = new Set();
  for (const [name, mutated] of muts) {
    assert(mutated !== MAIN, `${name}：变异体确实改动了源码（靶点命中）`);
    const v = pauseVerdict(mutated);
    assert(v !== '', `${name}：必被 pauseVerdict 抓住 → ${v}`, v);
    got.add(v);
  }
  assert(got.size === muts.length, `${muts.length} 个变异体归因互异（各命中不同规则）`, got.size);
}

console.log('③ 换据不削弱：剥离第 11 批后仍与 11-16 基线逐字节一致');
{
  const stripped = stripUiBinding(MAIN);
  assert(stripped === BAK, `剥离 PAUSESEM 批后与 11-16 基线逐字节一致（${Buffer.byteLength(stripped)} B）`,
    { stripped: Buffer.byteLength(stripped), bak: Buffer.byteLength(BAK) });
  const skipped = stripUiBinding(MAIN, { skip: 'pausesem' });
  assert(skipped !== BAK, '跳过 PAUSESEM 剥离 ⇒ 与基线不等（配对未命中会被暴露）');
  assert(Buffer.byteLength(skipped) - Buffer.byteLength(BAK) === 1303,
    '跳过后多出的字节 = 本轮增量 1,303 B（可对账）', Buffer.byteLength(skipped) - Buffer.byteLength(BAK));
  // 区外污染：改一个字符必与基线不等
  const polluted = stripUiBinding(MAIN.replace('const liveDelta = clock.paused ? 0 : rawDelta;', 'const liveDelta = clock.paused ? 0 : rawDelta; '));
  assert(polluted !== BAK, '剥离区外单字符污染 ⇒ 与基线不等');
  assert(MAIN.split('PAUSE-SEMANTICS').length - 1 === 13, 'main.js 内 PAUSE-SEMANTICS 标记恰 13 处');
  // 重启（CRLF 纪律）：main.js 必须仍以 CRLF 为主，不能被归一并带出裸 LF 增量。
  //   第 23 轮（2026-12-18）桥式起重机驱动公式修正新增 6 行 CRLF（5102 → 5108），
  //   裸 LF 仍 3 处（换据配对表 R23CRANE 把新块按逐字节还原，剥离后仍回 337,052 B 基线）。
  const crlf = (MAIN.match(/\r\n/g) || []).length;
  const bare = (MAIN.match(/(?<!\r)\n/g) || []).length;
  assert(crlf === 5108 && bare === 3, `main.js EOL 未被破坏（CRLF ${crlf} 行 / 裸 LF ${bare} 处）`, { crlf, bare });
  // 第 23 轮换据反向自证：跳过 r23crane 剥离 ⇒ 与基线不等且多出 660 B（可对账）
  const skippedR23 = stripUiBinding(MAIN, { skip: 'r23crane' });
  assert(skippedR23 !== BAK, '跳过第 23 轮剥离 ⇒ 与基线不等（配对未命中会被暴露）');
  assert(Buffer.byteLength(skippedR23) - Buffer.byteLength(BAK) === 660,
    '跳过后多出的字节 = 第 23 轮增量 660 B（可对账）', Buffer.byteLength(skippedR23) - Buffer.byteLength(BAK));
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
if (failed > 0) {
  console.error('存在失败用例，退出码 1');
  process.exit(1);
}
console.log('暂停语义守卫全部通过 ✓');
