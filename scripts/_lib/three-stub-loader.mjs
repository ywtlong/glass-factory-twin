// 模块解析钩子(仅测试用,DT-203):把 'three' 重定向到最小桩。
// 用法(必须在动态 import 被测模块之前调用一次):
//   import { register } from 'node:module';
//   register(new URL('./_lib/three-stub-loader.mjs', import.meta.url));
//   const mod = await import('../src/fx/device-fault.js');
// worktree 无 node_modules 时也能跑;有 node_modules 时同样走桩,结果确定可复现。
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { shortCircuit: true, url: new URL('./three-stub.mjs', import.meta.url).href };
  }
  return nextResolve(specifier, context);
}
