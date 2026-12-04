#!/usr/bin/env bash
# 全量回归(shell 循环版)—— 2026-10-08 固化
#
# 为什么不用 %TEMP%/twin-test/run-all-tests.mjs:它用 execFileSync 派生 node 子进程,
# 在本环境(Sandbox)会抛 EBUSY,导致**全部用例误报失败**(实测 0/192 假失败,
# 而逐个跑真实结果 193/193 全绿)。本脚本用 shell 循环逐个执行,规避该限制。
#
# 用法:
#   bash scripts/run-all-tests.sh            # 全量,只打印汇总
#   VERBOSE=1 bash scripts/run-all-tests.sh  # 失败时打印该用例输出
cd "$(dirname "$0")/.." || exit 1
pass=0; fail=0; failed=""
for f in scripts/test-*.mjs; do
  if node "$f" > /dev/null 2>&1; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); failed="$failed $f"
    if [ -n "$VERBOSE" ]; then echo "--- 失败: $f"; node "$f" 2>&1 | tail -20; fi
  fi
done
echo "=== 回归汇总(shell 循环)==="
echo "通过 $pass / 失败 $fail / 共 $((pass+fail))"
if [ -n "$failed" ]; then
  echo "失败文件:"
  for x in $failed; do echo "  $x"; done
  exit 1
fi
echo "全部通过"
