#!/usr/bin/env bash
# 数字孪生截图辅助脚本 —— 供自动化循环每轮调用
# 用法: bash scripts/screenshot.sh <输出文件路径> [端口]
# 依赖: 开发服务器已启动(建议 npx vite --port 5199 --strictPort --host 127.0.0.1);
#        agent-browser 已安装在隔离 workspace
# 注意: Windows 下 agent-browser 的 .exe 会挂起无输出,必须用 node 调 JS 入口;
#        Chromium 走系统代理访问 localhost 会拿到"200 空内容"页面,
#        必须设 AGENT_BROWSER_PROXY_BYPASS 绕过(仅设 NO_PROXY 无效)。
set -e

OUT="${1:-docs/screenshots/auto.png}"
PORT="${2:-5199}"
AB="C:/Users/chao/.workbuddy/binaries/node/workspace/node_modules/agent-browser/bin/agent-browser.js"

# 绕过系统代理(仅本机访问):NO_PROXY 只对 curl 生效,Chromium 需 AGENT_BROWSER_PROXY_BYPASS
export NO_PROXY="localhost,127.0.0.1,::1"
export HTTP_PROXY=""
export HTTPS_PROXY=""
export AGENT_BROWSER_PROXY_BYPASS="localhost,127.0.0.1,::1"

node "$AB" open "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 || true
node "$AB" wait 1800 >/dev/null 2>&1 || true
node "$AB" screenshot "$OUT" >/dev/null 2>&1
node "$AB" close >/dev/null 2>&1 || true
echo "screenshot saved: $OUT"
