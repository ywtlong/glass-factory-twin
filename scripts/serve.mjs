// 静态文件服务器(零依赖,交付包用)
// ---------------------------------------------------------------------------
// 用途:为 dist/ 构建产物提供静态托管,客户/演示者"免安装、一键起服务"。
//   纯 Node 原生模块(node:http / node:fs / node:path / node:os),无需任何 npm 依赖,
//   Node.js 18+ 即可运行;与 vite preview 相比不依赖 node_modules,交付包可只带 dist + 本文件。
// 用法:
//   node scripts/serve.mjs            # 默认端口 8080,根目录 dist/
//   PORT=9000 node scripts/serve.mjs  # 自定义端口
//   ROOT=out   node scripts/serve.mjs # 自定义根目录(相对项目根)
// 说明:
//   - 默认监听 0.0.0.0,打印本机局域网地址(演示投屏/内网访问);HOST 环境变量可改监听地址。
//   - 路径穿越防护:规范化后必须位于根目录内,否则 403。
//   - 目录请求回退 index.html;缺失回 404(中文提示页)。
//   - 统一 Cache-Control: no-cache(演示场景保证"改完刷新即新",避免缓存残留)。
// ---------------------------------------------------------------------------
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(projectRoot, process.env.ROOT || 'dist');
const host = process.env.HOST || '0.0.0.0';
const port = Number.parseInt(process.env.PORT || '8080', 10);

// MIME 类型表(覆盖 vite 产物常见扩展)
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error(`[serve] 未找到 ${path.join(root, 'index.html')}`);
  console.error('[serve] 请先执行 npm run build 生成 dist/,或通过 ROOT 环境变量指定已有目录。');
  process.exit(1);
}

/** 规范化 URL 路径为根目录内绝对路径;越界返回 null */
function resolveSafe(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null; // 非法编码
  }
  const rel = path.normalize(decoded).replace(/^[/\\]+/, '');
  const abs = path.join(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null; // 路径穿越
  return abs;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const abs = resolveSafe(url.pathname);
  if (!abs) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden: 非法路径');
  }
  fs.stat(abs, (err, stat) => {
    if (!err && stat.isDirectory()) {
      // 目录请求 → 目录内 index.html(缺失回 404,而非 500)
      const idx = path.join(abs, 'index.html');
      return fs.stat(idx, (err2, st2) => {
        if (!err2 && st2.isFile()) return serveFile(idx, res);
        return notFound(res, url.pathname);
      });
    }
    if (!err && stat.isFile()) {
      return serveFile(abs, res);
    }
    notFound(res, url.pathname);
  });
});

/** 404 中文提示页(区分"页面类"请求,提示先 build) */
function notFound(res, pathname) {
  const isPage = !path.extname(pathname) || path.extname(pathname) === '.html';
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><title>404</title>
<body style="font-family:system-ui;background:#10141c;color:#c8d2e0;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h1 style="margin:0 0 8px;font-size:56px">404</h1>
<p>未找到资源${isPage ? ',请确认已执行 npm run build 生成 dist/' : ''}</p></div></body></html>`);
}

/** 输出静态文件(带 MIME 与 no-cache 头) */
function serveFile(abs, res) {
  const ext = path.extname(abs).toLowerCase();
  fs.readFile(abs, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('500 Internal Server Error');
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`[serve] 端口 ${port} 已被占用,请换端口重试:PORT=9000 node scripts/serve.mjs`);
  } else {
    console.error('[serve] 服务器错误:', e.message);
  }
  process.exit(1);
});

server.listen(port, host, () => {
  // 本机地址 + 局域网地址(投屏/内网访问)
  const urls = [`http://127.0.0.1:${port}/`, `http://localhost:${port}/`];
  for (const ifs of Object.values(os.networkInterfaces())) {
    for (const it of ifs || []) {
      if (it.family === 'IPv4' && !it.internal) urls.push(`http://${it.address}:${port}/`);
    }
  }
  console.log('');
  console.log('  玻璃加工厂数字孪生演示系统 · 静态演示服务已启动');
  console.log(`  根目录:${root}  监听:${host}:${port}`);
  console.log('');
  for (const u of urls) console.log('  ' + u);
  console.log('');
  console.log('  按 Ctrl+C 停止服务');
  console.log('');
});
