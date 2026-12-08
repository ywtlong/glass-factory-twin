#!/usr/bin/env bash
# 历史重写：换作者邮箱 + 从全部提交中移除截图与归档目录
# 用法：bash scripts/_tmp_gh_rewrite.sh
# 前提：已在项目根目录、已备份 .git
set -euo pipefail

NEW_EMAIL="ywtlong@gmail.com"
NEW_NAME="ywtlong"

echo "=== 重写参数 ==="
echo " 新作者: $NEW_NAME <$NEW_EMAIL>"
echo " 移除路径: docs/screenshots/  scripts/_attic/"
echo

export GIT_AUTHOR_NAME="$NEW_NAME"
export GIT_AUTHOR_EMAIL="$NEW_EMAIL"
export GIT_COMMITTER_NAME="$NEW_NAME"
export GIT_COMMITTER_EMAIL="$NEW_EMAIL"

# index-filter 只动索引，不检出工作树（快且安全）
git filter-branch -f \
  --env-filter '
    export GIT_AUTHOR_NAME="'"$NEW_NAME"'"
    export GIT_AUTHOR_EMAIL="'"$NEW_EMAIL"'"
    export GIT_COMMITTER_NAME="'"$NEW_NAME"'"
    export GIT_COMMITTER_EMAIL="'"$NEW_EMAIL"'"
  ' \
  --index-filter '
    git rm -r --cached --ignore-unmatch -q docs/screenshots scripts/_attic
  ' \
  --prune-empty \
  --tag-name-filter cat \
  -- --all

echo
echo "=== 清理 filter-branch 备份 refs ==="
git for-each-ref --format='%(refname)' refs/original/ | while read -r ref; do
  git update-ref -d "$ref"
done
git reflog expire --expire=now --all
git gc --prune=now --aggressive --quiet

echo
echo "=== 重写完成 ==="
