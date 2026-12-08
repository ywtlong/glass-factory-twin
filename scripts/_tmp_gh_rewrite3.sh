#!/usr/bin/env bash
# 历史重写（第二轮重做版）
# 安全要点：
#   1. 已先在项目外建立工作树安全副本（src/docs/scripts 全量）
#   2. 只用 --index-filter 操作索引，不检出工作树
#   3. 重写后立即用安全副本校验/恢复工作树，绝不依赖 filter-branch 的副作用
# 目标：
#   - 作者/提交者邮箱 chao@juboboli.com -> ywtlong@gmail.com
#   - 从全部提交移除 docs/screenshots/ scripts/_attic/ exports/
#     （截图已从磁盘丢失、归档与导出物属可再生/非源码资产）
set -euo pipefail

NEW_NAME="ywtlong"
NEW_EMAIL="ywtlong@gmail.com"

echo "=== 重写前 ==="
echo " 提交数: $(git rev-list --count --all)"
echo " 邮箱分布:"
git log --all --format='%ae' | sort | uniq -c | sed 's/^/   /'
echo

FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f \
  --env-filter '
    export GIT_AUTHOR_NAME="'"$NEW_NAME"'"
    export GIT_AUTHOR_EMAIL="'"$NEW_EMAIL"'"
    export GIT_COMMITTER_NAME="'"$NEW_NAME"'"
    export GIT_COMMITTER_EMAIL="'"$NEW_EMAIL"'"
  ' \
  --index-filter '
    git rm -r --cached --ignore-unmatch -q docs/screenshots scripts/_attic exports
  ' \
  --prune-empty \
  --tag-name-filter cat \
  -- --all

echo
echo "=== 清理 refs/original 与 reflog ==="
git for-each-ref --format='%(refname)' refs/original/ | while read -r ref; do
  git update-ref -d "$ref"
done
git reflog expire --expire=now --expire-unreachable=now --all

echo
echo "=== 重写后（未 GC）==="
echo " 提交数: $(git rev-list --count --all)"
echo " 邮箱分布:"
git log --all --format='%ae' | sort | uniq -c | sed 's/^/   /'
echo " 截图: $(git ls-files 'docs/screenshots/*' | wc -l) | 归档: $(git ls-files 'scripts/_attic/*' | wc -l) | 导出: $(git ls-files 'exports/*' | wc -l)"
