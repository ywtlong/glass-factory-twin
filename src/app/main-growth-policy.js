// src/app/main-growth-policy.js
// DT-005 main.js 增长冻结策略：把「main.js 里多了哪些业务函数」变成可判定的纯数据。
// 纯逻辑、零依赖，只吃源码字符串，不做文件 IO，便于单测与闸门复用。
//
// 判据链：
//   extractMainFunctions(source)        源码 -> 函数清单 [{ name, line, kind }]
//   diffMainFunctions(current, baseline) 两份清单 -> added / removed / changed
//   classifyGrowth(diff, approved)     差异 + 登记表 -> 放行或阻塞（带错误码）

export const MAIN_GROWTH_POLICY_VERSION = '1.0.0';

export const MAIN_GROWTH_CODES = Object.freeze({
  MAIN_GROWTH_UNREGISTERED: 'MAIN_GROWTH_UNREGISTERED',
  MAIN_GROWTH_APPROVAL_INVALID: 'MAIN_GROWTH_APPROVAL_INVALID',
  MAIN_GROWTH_BASELINE_INVALID: 'MAIN_GROWTH_BASELINE_INVALID',
  MAIN_GROWTH_SOURCE_INVALID: 'MAIN_GROWTH_SOURCE_INVALID',
});

const IDENT = '[A-Za-z_$][A-Za-z0-9_$]*';

// 函数声明：function name( / async function name( / function* name(
const DECLARATION_RE = new RegExp('\\bfunction\\s*\\*?\\s*(' + IDENT + ')\\s*\\(', 'g');
// 赋值函数：const name = (a, b) => / const name = a => / const name = function (
const ASSIGNMENT_RE = new RegExp(
  '\\b(?:const|let|var)\\s+(' + IDENT + ')\\s*=\\s*(?:async\\s+)?(?:' +
    'function\\s*\\*?\\s*(?:' + IDENT + ')?\\s*\\(|' +
    '(?:\\([^()]*\\)|' + IDENT + ')\\s*=>' +
    ')',
  'g',
);

// 判断 / 是正则字面量起点还是除号：只在明确的表达式起点才当正则。
const REGEX_PRECEDERS = '=(,:[!&|?{};+-*%<>~^';
const REGEX_KEYWORDS = /\b(return|typeof|case|in|of|void|delete|instanceof|new|do|else|yield|await)$/;

function isRegexStart(source, index) {
  let p = index - 1;
  while (p >= 0 && /\s/.test(source[p])) p -= 1;
  if (p < 0) return false;
  if (REGEX_PRECEDERS.indexOf(source[p]) >= 0) return true;
  const head = source.slice(Math.max(0, p - 30), p + 1);
  return REGEX_KEYWORDS.test(head);
}

// 把注释、字符串、模板字符串、正则字面量的内容替换成空格（保留换行，行号不变）。
// 这样后续正则只在「真代码」上匹配，注释或字符串里出现 function 不会误报。
export function maskSource(source) {
  if (typeof source !== 'string') {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_SOURCE_INVALID + '] 源码必须是字符串');
  }
  const chars = source.split('');
  const n = source.length;
  let i = 0;
  let mode = 'code';
  let quote = '';

  const blank = (k) => {
    if (k < n && chars[k] !== '\n' && chars[k] !== '\r') chars[k] = ' ';
  };

  while (i < n) {
    const c = source[i];
    if (mode === 'code') {
      const nx = source[i + 1];
      if (c === '/' && nx === '/') {
        blank(i);
        blank(i + 1);
        mode = 'lineComment';
        i += 2;
        continue;
      }
      if (c === '/' && nx === '*') {
        blank(i);
        blank(i + 1);
        mode = 'blockComment';
        i += 2;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        blank(i);
        quote = c;
        // 模板字符串整体当字符串处理：内部 ${} 里的内容不参与扫描，避免误判。
        mode = 'string';
        i += 1;
        continue;
      }
      if (c === '/' && isRegexStart(source, i)) {
        blank(i);
        mode = 'regex';
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }

    if (mode === 'lineComment') {
      if (c === '\n') {
        mode = 'code';
        i += 1;
        continue;
      }
      blank(i);
      i += 1;
      continue;
    }

    if (mode === 'blockComment') {
      if (c === '*' && source[i + 1] === '/') {
        blank(i);
        blank(i + 1);
        mode = 'code';
        i += 2;
        continue;
      }
      blank(i);
      i += 1;
      continue;
    }

    if (mode === 'string') {
      if (c === '\\') {
        blank(i);
        blank(i + 1);
        i += 2;
        continue;
      }
      if (c === quote) {
        blank(i);
        mode = 'code';
        i += 1;
        continue;
      }
      if (c === '\n' || c === '\r') {
        // 未闭合引号不应吞掉整个文件，直接回到代码态，让后续匹配继续工作。
        mode = 'code';
        i += 1;
        continue;
      }
      blank(i);
      i += 1;
      continue;
    }

    if (mode === 'regex') {
      if (c === '\\') {
        blank(i);
        blank(i + 1);
        i += 2;
        continue;
      }
      if (c === '/') {
        blank(i);
        mode = 'code';
        i += 1;
        continue;
      }
      if (c === '\n' || c === '\r') {
        mode = 'code';
        i += 1;
        continue;
      }
      blank(i);
      i += 1;
      continue;
    }

    i += 1;
  }

  return chars.join('');
}

function buildLineIndex(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function lineAt(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= index) lo = mid + 1;
    else hi = mid - 1;
  }
  return hi + 1;
}

// 扫描 main.js 源码，输出函数清单。declaration 优先于 assignment，同名同行只留一条。
export function extractMainFunctions(source) {
  if (typeof source !== 'string') {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_SOURCE_INVALID + '] 源码必须是字符串');
  }
  const masked = maskSource(source);
  const starts = buildLineIndex(source);
  const seen = new Map(); // key = name + '@' + line

  const collect = (re, kind) => {
    re.lastIndex = 0;
    let m = re.exec(masked);
    while (m !== null) {
      const name = m[1];
      const line = lineAt(starts, m.index);
      const key = name + '@' + line;
      if (!seen.has(key)) seen.set(key, { name, line, kind });
      m = re.exec(masked);
    }
  };

  collect(DECLARATION_RE, 'declaration');
  collect(ASSIGNMENT_RE, 'assignment');

  return Array.from(seen.values()).sort((a, b) => (a.line - b.line) || a.name.localeCompare(b.name));
}

// 清单 -> { name: 次数 } 的稳定映射，供基线落盘与比对。
export function summarizeFunctions(functions) {
  const map = new Map();
  for (const item of functions) {
    const name = typeof item === 'string' ? item : item && item.name;
    if (typeof name !== 'string' || name.length === 0) {
      throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_SOURCE_INVALID + '] 函数清单里的 name 必须是非空字符串');
    }
    map.set(name, (map.get(name) || 0) + 1);
  }
  const sorted = {};
  for (const key of Array.from(map.keys()).sort()) sorted[key] = map.get(key);
  return sorted;
}

function normalizeFunctionMap(input, label) {
  if (input === undefined || input === null) {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_BASELINE_INVALID + '] ' + label + ' 缺失');
  }
  if (Array.isArray(input)) return summarizeFunctions(input);
  if (typeof input !== 'object') {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_BASELINE_INVALID + '] ' + label + ' 必须是对象或数组');
  }
  const source = input.functions && typeof input.functions === 'object' && !Array.isArray(input.functions)
    ? input.functions
    : input;
  const map = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (typeof value === 'number') {
      if (!Number.isInteger(value) || value < 1) {
        throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_BASELINE_INVALID + '] ' + label + '.' + key + ' 必须是正整数');
      }
      map[key] = value;
      continue;
    }
    if (value && typeof value === 'object' && typeof value.count === 'number') {
      map[key] = value.count;
      continue;
    }
    if (value === true) {
      map[key] = 1;
      continue;
    }
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_BASELINE_INVALID + '] ' + label + '.' + key + ' 形状不合法');
  }
  return map;
}

// 对比当前清单与基线。新增按次数算（同名多出一个也算新增），删除与改名可区分。
export function diffMainFunctions(current, baseline) {
  const currentMap = normalizeFunctionMap(current, 'current');
  const baselineMap = normalizeFunctionMap(baseline, 'baseline');

  const added = [];
  const changed = [];
  for (const name of Object.keys(currentMap).sort()) {
    const now = currentMap[name];
    const before = baselineMap[name] || 0;
    if (before === 0) added.push({ name, count: now, baselineCount: 0 });
    else if (now > before) added.push({ name, count: now, baselineCount: before });
    else if (now < before) changed.push({ name, count: now, baselineCount: before });
  }

  const removed = [];
  for (const name of Object.keys(baselineMap).sort()) {
    if (!currentMap[name]) removed.push({ name, count: 0, baselineCount: baselineMap[name] });
  }

  return {
    added,
    removed,
    changed,
    addedNames: added.map((x) => x.name),
    removedNames: removed.map((x) => x.name),
    currentCount: Object.keys(currentMap).length,
    baselineCount: Object.keys(baselineMap).length,
    // 改名 = 同时出现「少了旧名」和「多了新名」，因此天然可区分。
    renamed: added.length > 0 && removed.length > 0,
  };
}

// 增长裁定：added 为空即冻结通过；每个新增函数都必须有 task + owner 的登记项。
export function classifyGrowth(diff, approved = []) {
  if (!diff || typeof diff !== 'object' || !Array.isArray(diff.added)) {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_BASELINE_INVALID + '] diff 必须来自 diffMainFunctions');
  }
  if (!Array.isArray(approved)) {
    throw new TypeError('[' + MAIN_GROWTH_CODES.MAIN_GROWTH_APPROVAL_INVALID + '] approved 必须是数组');
  }

  const blockers = [];
  const approvals = [];
  const approvedNames = new Set();

  approved.forEach((item, index) => {
    const entry = typeof item === 'string' ? { name: item } : item;
    if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string' || entry.name.trim() === '') {
      blockers.push({
        code: MAIN_GROWTH_CODES.MAIN_GROWTH_APPROVAL_INVALID,
        index,
        detail: '登记项缺少 name',
      });
      return;
    }
    const name = entry.name.trim();
    const task = typeof entry.task === 'string' ? entry.task.trim() : '';
    const owner = typeof entry.owner === 'string' ? entry.owner.trim() : '';
    if (!task || !owner) {
      // 增长必须能追溯到任务 ID 与集成 owner，缺一项就不算有效登记。
      blockers.push({
        code: MAIN_GROWTH_CODES.MAIN_GROWTH_APPROVAL_INVALID,
        name,
        index,
        detail: !task ? '登记项缺少 task' : '登记项缺少 owner',
      });
      return;
    }
    approvedNames.add(name);
    approvals.push({ name, task, owner, expiresAfter: entry.expiresAfter || null });
  });

  const unapproved = [];
  for (const item of diff.added) {
    if (approvedNames.has(item.name)) continue;
    unapproved.push(item.name);
    blockers.push({
      code: MAIN_GROWTH_CODES.MAIN_GROWTH_UNREGISTERED,
      name: item.name,
      detail: 'main.js 新增函数未登记：' + item.name,
    });
  }

  const ok = blockers.length === 0;
  let status = 'frozen-ok';
  if (!ok) status = 'blocked';
  else if (diff.added.length > 0) status = 'approved-growth';

  return {
    ok,
    status,
    blockers,
    unapproved,
    approvals,
    addedCount: diff.added.length,
    removedCount: diff.removed.length,
    // 删除与改名不阻塞冻结判据，只作为提示返回，便于人工复核。
    notes: diff.removed.length > 0 ? ['基线中的函数在 main.js 已删除或改名：' + diff.removedNames.join(', ')] : [],
  };
}

// 由源码生成基线对象，字段顺序固定，便于 review 时 diff 干净。
export function createBaseline(source, meta = {}) {
  const functions = extractMainFunctions(source);
  const map = summarizeFunctions(functions);
  const entries = Object.keys(map);
  return {
    schemaVersion: MAIN_GROWTH_POLICY_VERSION,
    source: typeof meta.source === 'string' && meta.source ? meta.source : 'src/main.js',
    task: typeof meta.task === 'string' ? meta.task : 'DT-005',
    note: typeof meta.note === 'string' ? meta.note : 'main.js 函数名基线；新增函数必须先在批准清单登记',
    functionCount: entries.length,
    functions: map,
  };
}

export function serializeBaseline(baseline) {
  return JSON.stringify(baseline, null, 2) + '\n';
}
