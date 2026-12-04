// DT-001 基线快照纯逻辑：路径分类、porcelain -z 解析、汇总。
// 零文件系统副作用，供 CLI 与 node 守卫共用。
import path from 'node:path';

export const CATEGORY_LABELS = {
  A: 'A 产品源码与运行资产',
  B: 'B 测试、脚本、文档与证据',
  C: 'C 临时文件、日志与一次性脚本',
  D: 'D 备份、归档与构建产物',
  U: 'U 未分类（必须人工复核）',
};

const TEMP_PATTERNS = [
  /^tmp[-_.]/i,
  /^docs-tmp[-_.]/i,
  /^_probe\./i,
  /\.log$/i,
  /^\.trash\//i,
  /(^|\/)tmp[-_]/i,
  /(^|\/)\.cache\//i,
  /(^|\/)coverage\//i,
  /(^|\/)playwright-report\//i,
  /(^|\/)test-results\//i,
  /(^|\/)\.DS_Store$/i,
  /(^|\/)Thumbs\.db$/i,
];

const ARCHIVE_PATTERNS = [
  /^backups\//i,
  /^_bak-/i,
  /^dist\//i,
  /^exports\//i,
  /(^|\/)_bak-pdca-/i,
  /\.(zip|7z|rar|tar|gz)$/i,
];

const SOURCE_PATTERNS = [
  /^src\//i,
  /^public\//i,
  /^index\.html$/i,
  /^package\.json$/i,
  /^package-lock\.json$/i,
  /^pnpm-lock\.yaml$/i,
  /^vite\.config\.(js|mjs|ts)$/i,
  /^assets\//i,
];

const META_PATTERNS = [
  /^scripts\//i,
  /^docs\//i,
  /^BACKLOG\.md$/i,
  /^PROGRESS\.md$/i,
  /^README/i,
  /^CHANGELOG/i,
  /^LICENSE/i,
  /^\.github\//i,
  /^tests?\//i,
];

export function normalizePath(p) {
  return String(p || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^"|"$/g, '');
}

function matches(patterns, p) {
  return patterns.some((re) => re.test(p));
}

export function classifyPath(rawPath, { outRel = '' } = {}) {
  const p = normalizePath(rawPath);
  if (!p) return { category: 'U', reason: '空路径' };
  const out = normalizePath(outRel).replace(/\/$/, '');
  if (out && (p === out || p.startsWith(out + '/'))) {
    return { category: 'D', reason: '基线证据输出目录（不纳入变更统计）' };
  }
  if (p === '.git' || p.startsWith('.git/') || p.startsWith('node_modules/')) {
    return { category: 'D', reason: '版本库或依赖目录' };
  }
  if (matches(TEMP_PATTERNS, p)) {
    return { category: 'C', reason: '临时文件/日志/一次性产物' };
  }
  if (p.startsWith('scripts/_attic/')) {
    return { category: 'C', reason: '一次性诊断脚本归档' };
  }
  if (matches(ARCHIVE_PATTERNS, p)) {
    return { category: 'D', reason: '备份/归档/构建产物' };
  }
  if (matches(SOURCE_PATTERNS, p)) {
    return { category: 'A', reason: '产品源码或运行资产' };
  }
  if (matches(META_PATTERNS, p)) {
    return { category: 'B', reason: '测试/文档/工程元数据' };
  }
  return { category: 'U', reason: '未匹配任何规则，需人工复核' };
}

// 解析 `git status --porcelain=v1 -z --untracked-files=all`。
// 重命名/复制条目：xy 后的第一个 token 是新路径，第二个 token 是原路径。
export function parsePorcelainZ(text) {
  const tokens = String(text || '').split('\0');
  const records = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const entry = tokens[i];
    if (!entry) continue;
    if (entry.length < 4) continue;
    const xy = entry.slice(0, 2);
    const p = entry.slice(3);
    let origPath = null;
    if (/[RC]/.test(xy)) {
      origPath = tokens[i + 1] || null;
      if (origPath) i += 1;
    }
    records.push({ xy, path: normalizePath(p), origPath: normalizePath(origPath) || null });
  }
  return records;
}

export function statusKind(xy) {
  const s = String(xy || '  ');
  if (s === '??') return 'untracked';
  if (s.includes('U')) return 'conflict';
  if (s.includes('R')) return 'renamed';
  if (s.includes('C')) return 'copied';
  if (s.includes('D')) return 'deleted';
  if (s.includes('A')) return 'added';
  if (s.includes('M')) return 'modified';
  if (s.includes('T')) return 'typechange';
  return 'other';
}

export function topDirOf(p) {
  const q = normalizePath(p);
  const i = q.indexOf('/');
  return i >= 0 ? q.slice(0, i) : '(root)';
}

export function summarizeChanges(items = []) {
  const byCategory = {};
  const byStatus = {};
  const topDirs = {};
  let totalBytes = 0;
  let missing = 0;
  let hashFailures = 0;
  let unclassified = 0;

  for (const cat of Object.keys(CATEGORY_LABELS)) {
    byCategory[cat] = { count: 0, bytes: 0 };
  }

  for (const it of items) {
    const c = it.category || 'U';
    byCategory[c] = byCategory[c] || { count: 0, bytes: 0 };
    byCategory[c].count += 1;
    byCategory[c].bytes += Number(it.size) || 0;
    const k = it.kind || statusKind(it.xy);
    byStatus[k] = (byStatus[k] || 0) + 1;
    const d = topDirOf(it.path);
    topDirs[d] = (topDirs[d] || 0) + 1;
    totalBytes += Number(it.size) || 0;
    if (it.missing) missing += 1;
    if (it.hashError) hashFailures += 1;
    if (c === 'U') unclassified += 1;
  }

  const topDirsSorted = Object.entries(topDirs)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([dir, count]) => ({ dir, count }));

  return {
    total: items.length,
    byCategory,
    byStatus,
    topDirs: topDirsSorted,
    totalBytes,
    missing,
    hashFailures,
    unclassified,
  };
}

export function assertManifestClosure(items, summary) {
  const errors = [];
  if (!Array.isArray(items)) errors.push('items 不是数组');
  if (!summary || typeof summary !== 'object') errors.push('summary 缺失');
  if (summary && summary.total !== items.length) {
    errors.push(`summary.total=${summary.total} 与 items.length=${items.length} 不一致`);
  }
  const sum = Object.values(summary?.byCategory || {}).reduce((s, v) => s + (v.count || 0), 0);
  if (summary && sum !== summary.total) {
    errors.push(`分类计数合计=${sum} 与 total=${summary.total} 不一致`);
  }
  if (summary && summary.unclassified > 0) {
    errors.push(`存在 ${summary.unclassified} 个未分类条目`);
  }
  return errors;
}

export function stableJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

export function relativeToRoot(root, p) {
  return normalizePath(path.relative(root, p));
}
