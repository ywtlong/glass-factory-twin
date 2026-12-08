#!/usr/bin/env bash
# 第二轮重写：移除 exports/（可再生导出物 66MB）+ docs 根目录零散 png
# GLB 只在最近一次提交中进入历史，因此只需重写 HEAD 一个提交。
set -euo pipefail

echo "=== 重写前状态 ==="
echo " 提交数: $(git rev-list --count --all)"
echo " exports 文件数: $(git ls-files 'exports/*' | wc -l)"
echo " docs 根 png: $(git ls-files 'docs/*.png' | wc -l)"
echo

# 只重写最近 1 个提交（GLB/零散 png 只在这一个提交里出现）
git filter-branch -f \
  --index-filter '
    git rm -r --cached --ignore-unmatch -q exports
    git rm --cached --ignore-unmatch -q docs/tmp-u18b-clean.png docs/2026-11-30-1524-U19F-cart.png docs/2026-11-30-1524-U19F-rawyard.png
  ' \
  -- HEAD~2..HEAD

echo
echo "=== 清理 refs/original + reflog + GC ==="
git for-each-ref --format='%(refname)' refs/original/ | while read -r ref; do
  git update-ref -d "$ref"
done
git reflog expire --expire=now --expire-unreachable=now --all
git gc --prune=now --aggressive --quiet

echo
echo "=== 重写后状态 ==="
echo " 提交数: $(git rev-list --count --all)"
echo " exports 文件数: $(git ls-files 'exports/*' | wc -l)"
echo " docs 根 png: $(git ls-files 'docs/*.png' | wc -l)"
echo " .git 体积: $(du -sh .git | cut -f1)"
echo " 磁盘 exports 仍在: $(ls exports/*.glb 2>/dev/null | wc -l) 个"
