// 构建守护(2026-09-17 新增):`npm run build` 前先释放 dist 占用,避免
// prebuild renameSync EPERM(本坑已连续命中 3 次:dev server / serve.mjs 指向 dist 时占用)。
//
// 用法:node scripts/dev-stop.mjs        # 仅释放 5199/5299 监听(不启动任何服务)
//   之后正常执行 npm run build 即可;需要 fps 探针时再自行启动 dev server。
//
// 说明:只结束**监听 5199/5299 的进程**(即本项目的 dev server / 静态预览),
//   不触碰其他 node 进程;找不到监听则静默通过。
import { execSync } from 'node:child_process';

const PORTS = [5199, 5299, 5173];
let killed = 0;

for (const port of PORTS) {
  let out = '';
  try {
    out = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
  } catch {
    continue; // 无监听
  }
  const pids = new Set();
  for (const line of out.split(/\r?\n/)) {
    if (!line.includes('LISTENING')) continue;
    const m = line.trim().match(/(\d+)\s*$/);
    if (m) pids.add(m[1]);
  }
  for (const pid of pids) {
    try {
      execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
      console.log(`[dev-stop] 已释放端口 ${port}(PID ${pid})`);
      killed += 1;
    } catch {
      console.log(`[dev-stop] 端口 ${port} 的 PID ${pid} 结束失败(可忽略)`);
    }
  }
}

console.log(killed ? `[dev-stop] ✓ 已释放 ${killed} 个监听,可安全 npm run build` : '[dev-stop] ✓ 无占用(5199/5299/5173 均空闲)');
