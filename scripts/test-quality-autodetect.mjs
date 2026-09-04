// T-196 低配设备自动降档测试:detectDeviceTier 纯函数(设备能力 → 建议起始档位)
// 用法:node scripts/test-quality-autodetect.mjs(纯逻辑,零 THREE,node 直接跑)
// 断言风格:与 test-clock 等一致 —— 逐项跑断言,失败即抛错退出(exit 1)。
import { detectDeviceTier } from '../src/fx/quality-presets.js';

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

console.log('T-196 低配设备自动降档 冒烟测试');

// ---------- ① 无环境信号 → medium(不误降) ----------
{
  console.log('① 无环境信号 → medium');
  assert(detectDeviceTier({ navigator: null, window: null, gpu: null }) === 'medium', '无信号返回 medium');
}

// ---------- ② 弱设备 → low ----------
{
  console.log('② 弱设备 → low');
  // 2GB 内存 + 2 核 + 集成核显
  const t = detectDeviceTier({
    navigator: { deviceMemory: 2, hardwareConcurrency: 2 },
    window: { devicePixelRatio: 1, innerWidth: 1366, innerHeight: 768 },
    gpu: 'Intel(R) UHD Graphics 620',
  });
  assert(t === 'low', '2GB+2核+Intel 核显 → low', t);
  // 4GB + 4核 + 集成核显 + 4K 高分屏
  const t2 = detectDeviceTier({
    navigator: { deviceMemory: 4, hardwareConcurrency: 4 },
    window: { devicePixelRatio: 2, innerWidth: 2560, innerHeight: 1440 },
    gpu: 'Mali-G72',
  });
  assert(t2 === 'low', '4GB+4核+Mali+高分屏 → low', t2);
}

// ---------- ③ 中配设备 → medium(不误降) ----------
{
  console.log('③ 中配设备 → medium');
  // 8GB + 8核 + 集成核显(常见办公本)
  const t = detectDeviceTier({
    navigator: { deviceMemory: 8, hardwareConcurrency: 8 },
    window: { devicePixelRatio: 1, innerWidth: 1920, innerHeight: 1080 },
    gpu: 'Intel(R) UHD Graphics 630',
  });
  assert(t === 'medium', '8GB+8核+Intel 核显 → medium(不误降)', t);
  // 4GB + 4核 + 无 GPU 信号(score -2,未达 -3)
  const t2 = detectDeviceTier({
    navigator: { deviceMemory: 4, hardwareConcurrency: 4 },
    window: { devicePixelRatio: 1, innerWidth: 1920, innerHeight: 1080 },
    gpu: null,
  });
  assert(t2 === 'medium', '4GB+4核+无GPU信号 → medium', t2);
}

// ---------- ④ 高配设备 → medium(不自动升档) ----------
{
  console.log('④ 高配设备 → medium(仅向下,不升档)');
  const t = detectDeviceTier({
    navigator: { deviceMemory: 16, hardwareConcurrency: 16 },
    window: { devicePixelRatio: 2, innerWidth: 2560, innerHeight: 1440 },
    gpu: 'NVIDIA GeForce RTX 3080',
  });
  assert(t === 'medium', '16GB+16核+RTX → medium(高画质仍是手动切 high)', t);
  const t2 = detectDeviceTier({
    navigator: { deviceMemory: 8, hardwareConcurrency: 8 },
    window: { devicePixelRatio: 2, innerWidth: 2560, innerHeight: 1440 },
    gpu: 'Apple M1',
  });
  assert(t2 === 'medium', '8GB+8核+Apple M1 → medium', t2);
}

// ---------- ⑤ 软件渲染 → low ----------
{
  console.log('⑤ 软件渲染 → low');
  const t = detectDeviceTier({
    navigator: { deviceMemory: 8, hardwareConcurrency: 8 },
    window: { devicePixelRatio: 1, innerWidth: 1920, innerHeight: 1080 },
    gpu: 'SwiftShader',
  });
  assert(t === 'low', 'SwiftShader(软件渲染)→ low', t);
}

// ---------- 汇总 ----------
console.log(`\n结果:${passed} 通过,${failed} 失败`);
if (failed > 0) {
  console.error('存在失败用例,退出码 1');
  process.exit(1);
}
console.log('T-196 低配设备自动降档 冒烟测试全部通过 ✓');
