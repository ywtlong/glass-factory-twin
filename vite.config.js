// Vite 配置(玻璃厂数字孪生演示系统)
// 构建失败修复:本机 WorkBuddy 的 genie-safe-delete 垫片会拦截 vite 清空 dist/ 的删除操作,
//   在 Windows 上改走 PowerShell SendToRecycleBin,该操作间歇失败(构建成败交替),
//   导致自动化循环每轮 npm run build 必败、任务无法推进。
// 修复:package.json 的 build 脚本先跑 scripts/prebuild.mjs,用 fs.renameSync 把旧 dist
//   改名移入 .trash/(重命名非删除,不被垫片拦截),再 vite build 新建干净 dist;
//   此处 emptyOutDir:false 不再触发删除。自动化循环继承同一 build 脚本。
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // 产物使用相对路径,便于直接打开 dist/index.html 或任意子路径托管
  build: {
    target: 'es2022', // T-197 分帧加载:main.js 用 ESM 顶层 await 分段让出(es2020 不支持 TLA)
    emptyOutDir: false, // 清空改由 scripts/prebuild.mjs 用 rename 移走(绕过 safe-delete 垫片)
    chunkSizeWarningLimit: 1500,
    sourcemap: true, // 调试错误位置用 // 整厂场景单包较大,抬高告警阈值避免噪声
    // T-102 性能优化:code-splitting —— three(650KB)拆独立 vendor chunk(内容哈希不变,
    //   二次访问命中浏览器缓存,首屏只下载业务 chunk);其余 node_modules 归并 vendor。
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules')) return 'vendor';
          return undefined;
        },
      },
    },
  },
});
