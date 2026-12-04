// 分析各厂级系统 update() 是否修改 Mesh 的 transform(决定能否安全参与跨父合并)
// 用法: node scripts/probe-update-transform-audit.mjs
// 判据:update 函数体内若出现对物体的 rotation/position/scale/visible/quaternion
//       赋值,或 .setMatrixAt / .lookAt 等,则视为「有刚体动画」→ 不能跨父合并。
//       仅出现 material.emissiveIntensity / material.color 等材质写入 → 安全
//       (且发光材质在合并时已按 isEmissiveMaterial 跳过)。
import { readFileSync } from 'node:fs';

const FILES = {
  andonSystem: 'src/fx/andon-system.js',
  cctvSystem: 'src/fx/cctv-system.js',
  hvacSystem: 'src/fx/hvac-system.js',
  lightningSystem: 'src/fx/lightning-protection.js',
  lightingSystem: 'src/fx/lighting-system.js',
  paSystem: 'src/fx/pa-system.js',
  emsSystem: 'src/fx/ems-system.js',
  pvSystem: 'src/fx/pv-system.js',
  fasSystem: 'src/fx/fas-system.js',
  gdasSystem: 'src/fx/gdas-system.js',
  accessSystem: 'src/fx/access-control.js',
  emergencyPower: 'src/fx/emergency-power.js',
  roadTrafficSystem: 'src/fx/road-traffic.js',
  rwrsSystem: 'src/fx/rwrs-system.js',
  networkSystem: 'src/fx/network-system.js',
};

// 提取 update(...) { ... } 的函数体(按大括号配平)
function extractUpdateBody(src) {
  const out = [];
  const re = /update\s*\([^)]*\)\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    let depth = 1;
    const start = i;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    out.push(src.slice(start, i - 1));
  }
  return out;
}

const TRANSFORM_PAT = /\.(rotation|position|scale|quaternion|matrix|matrixWorld)\s*(\.\s*[a-zA-Z]+\s*)?[-+*/]?=|\.lookAt\s*\(|\.setMatrixAt\s*\(|\.visible\s*=/;
const MAT_ONLY_PAT = /\.material\s*(\.|\[)|emissiveIntensity|\.emissive\b/;

console.log('系统'.padEnd(20) + 'update块  含transform  仅材质写入');
console.log('-'.repeat(58));
const safe = [];
for (const [name, file] of Object.entries(FILES)) {
  let src;
  try { src = readFileSync(file, 'utf8'); } catch { console.log(`${name.padEnd(20)} (文件缺失)`); continue; }
  const bodies = extractUpdateBody(src);
  const joined = bodies.join('\n');
  const hasTransform = TRANSFORM_PAT.test(joined);
  const hasMat = MAT_ONLY_PAT.test(joined);
  const verdict = bodies.length === 0 ? '无 update' : (hasTransform ? '❌ 有刚体动画' : (hasMat ? '✅ 仅材质 → 可合并' : '⚠ 需人工确认'));
  if (bodies.length > 0 && !hasTransform) safe.push(name);
  console.log(`${name.padEnd(20)}${String(bodies.length).padEnd(10)}${String(hasTransform).padEnd(13)}${hasMat}`);
  console.log(`  → ${verdict}`);
}
console.log('\n可安全纳入跨父合并白名单(update 不动 transform):', safe.join(', ') || '(无)');
