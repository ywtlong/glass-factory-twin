#!/usr/bin/env bash
# ============================================================
#  玻璃加工厂数字孪生演示系统 - 一键启动脚本(macOS / Linux)
#  依赖:Node.js 18+ ;首次运行若 dist/ 缺失会自动构建。
#  用法:./start-demo.sh   (PORT=9000 ./start-demo.sh 可换端口)
# ============================================================
set -e
cd "$(dirname "$0")"

PORT="${PORT:-8080}"

# 1. 检查 Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] 未找到 Node.js,请先安装 Node.js 18+ (https://nodejs.org)"
  exit 1
fi

# 2. 确保 dist 存在(缺失则自动构建)
if [ ! -f "dist/index.html" ]; then
  echo "[INFO] 未找到 dist/,开始构建..."
  npm run build
fi

# 3. 启动静态服务(后台)
echo "[INFO] 演示服务启动中: http://127.0.0.1:${PORT}/"
node scripts/serve.mjs &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT INT TERM

# 4. 等待端口就绪
for _ in $(seq 1 30); do
  if curl -s -o /dev/null "http://127.0.0.1:${PORT}/"; then break; fi
  sleep 0.3
done

# 5. 打开默认浏览器
case "$(uname -s)" in
  Darwin*) open "http://127.0.0.1:${PORT}/" ;;
  *) xdg-open "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 || true ;;
esac

wait $SERVER_PID
