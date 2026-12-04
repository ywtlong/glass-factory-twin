// DT-007 发布制品 manifest 纯逻辑：dist 文件遍历、SHA-256、manifest 构建、HTML 引用校验、两次 manifest 对比。
// 除读文件外无副作用；文件遍历与哈希可注入，测试用临时目录夹具。
// 依据：01-工程基线与并行治理.md 8.2/8.3（制品结构、全文件哈希、引用校验）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const MANIFEST_SCHEMA_VERSION = '1.0';

// 发布制品清单文件名。写入目录前必须先算哈希，故默认把自己排除。
export const MANIFEST_FILE_NAME = 'dist-manifest.json';
export const DEPLOY_MANIFEST_FILE_NAME = 'deploy-manifest.json';

// HTML 中指向静态资源的属性名。
export const REFERENCE_ATTRS = ['src', 'href', 'poster', 'data-src', 'xlink:href'];

// 扩展名 → 资源类型。仅用于证据可读性，不参与存在性判定。
export const ASSET_KINDS = {
  '.js': 'script',
  '.mjs': 'script',
  '.cjs': 'script',
  '.css': 'style',
  '.glb': 'model',
  '.gltf': 'model',
  '.drc': 'model',
  '.obj': 'model',
  '.fbx': 'model',
  '.hdr': 'env',
  '.exr': 'env',
  '.ktx2': 'texture',
  '.basis': 'texture',
  '.png': 'texture',
  '.jpg': 'texture',
  '.jpeg': 'texture',
  '.webp': 'texture',
  '.avif': 'texture',
  '.svg': 'texture',
  '.woff': 'font',
  '.woff2': 'font',
  '.ttf': 'font',
  '.json': 'data',
  '.wasm': 'wasm',
};

export const CODES = {
  ROOT_MISSING: 'ARTIFACT_ROOT_MISSING',
  ROOT_NOT_DIR: 'ARTIFACT_ROOT_NOT_DIR',
  INDEX_MISSING: 'ARTIFACT_INDEX_MISSING',
  REF_MISSING: 'ARTIFACT_REF_MISSING',
  REF_ESCAPED: 'ARTIFACT_REF_ESCAPED',
  EMPTY_MANIFEST: 'ARTIFACT_MANIFEST_EMPTY',
  HASH_MISMATCH: 'ARTIFACT_HASH_MISMATCH',
  SIZE_MISMATCH: 'ARTIFACT_SIZE_MISMATCH',
  FILE_MISSING: 'ARTIFACT_FILE_MISSING',
};

// 需要跳过的协议前缀（外链、内联、锚点），不做本地存在性校验。
const EXTERNAL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

export function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// 相对路径统一成 POSIX 分隔符，保证 manifest 跨平台可比。
export function toPosix(p) {
  return String(p).split(path.sep).join('/').replace(/\\/g, '/');
}

// 遍历目录下全部普通文件，返回相对 POSIX 路径（字典序）。
// options.exclude: 相对路径或文件名黑名单；options.skipSourcemap: 跳过 .map。
export function walkDistFiles(root, options = {}) {
  const exclude = new Set(options.exclude || []);
  const skipSourcemap = options.skipSourcemap === true;
  if (!fs.existsSync(root)) {
    const e = new Error(`制品目录不存在：${root}`);
    e.code = CODES.ROOT_MISSING;
    throw e;
  }
  if (!fs.statSync(root).isDirectory()) {
    const e = new Error(`制品路径不是目录：${root}`);
    e.code = CODES.ROOT_NOT_DIR;
    throw e;
  }
  const out = [];
  const walk = (dirAbs, relBase) => {
    const entries = fs
      .readdirSync(dirAbs, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const ent of entries) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      if (exclude.has(rel) || exclude.has(ent.name)) continue;
      const abs = path.join(dirAbs, ent.name);
      if (ent.isDirectory()) {
        walk(abs, rel);
      } else if (ent.isFile()) {
        if (skipSourcemap && ent.name.endsWith('.map')) continue;
        out.push(rel);
      }
    }
  };
  walk(root, '');
  return out.sort();
}

// 单文件 SHA-256（十六进制小写）。
export function sha256File(absPath) {
  const buf = fs.readFileSync(absPath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// 对路径+哈希序列求整体摘要。行格式 path\0sha256，空文件集也给确定值。
export function manifestDigest(files) {
  const list = Array.isArray(files) ? files : [];
  const text = list
    .map((f) => `${f.path}\u0000${f.sha256}`)
    .sort()
    .join('\n');
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

// 构建制品 manifest：文件清单 + 字节数 + sha256 + 整体 digest。
// 参数注入点：walk / hash / sizeOf / now，便于测试替换。
export function buildArtifactManifest(options = {}) {
  const distDir = options.distDir;
  if (!distDir) {
    const e = new Error('buildArtifactManifest 缺少 distDir');
    e.code = CODES.ROOT_MISSING;
    throw e;
  }
  const walk = options.walk || walkDistFiles;
  const hash = options.hash || sha256File;
  const sizeOf = options.sizeOf || ((abs) => fs.statSync(abs).size);
  const exclude = new Set(options.exclude || []);
  const relative = walk(distDir, { exclude: [...exclude], skipSourcemap: options.skipSourcemap === true });
  const files = relative
    .filter((rel) => !exclude.has(rel) && !exclude.has(path.posix.basename(rel)))
    .map((rel) => {
      const abs = path.join(distDir, rel);
      const bytes = sizeOf(abs);
      return { path: rel, bytes, sha256: hash(abs) };
    });
  const totalBytes = files.reduce((s, f) => s + f.bytes, 0);
  const digest = manifestDigest(files);
  const now = typeof options.now === 'function' ? options.now() : new Date().toISOString();
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    releaseId: options.releaseId || '',
    distRoot: path.basename(path.resolve(distDir)),
    generatedAt: now,
    fileCount: files.length,
    totalBytes,
    digest,
    files,
  };
}

// 去掉查询串与锚点，只留路径部分。
export function stripQuery(url) {
  return String(url).split('#')[0].split('?')[0];
}

export function kindOf(url) {
  const ext = path.posix.extname(stripQuery(url)).toLowerCase();
  return ASSET_KINDS[ext] || 'other';
}

// 从 HTML 文本抽取本地引用（属性值 + <style>/style 属性里的 url(...)）。纯函数。
export function extractHtmlReferences(html) {
  const text = String(html || '');
  const found = [];
  const push = (raw) => {
    const url = String(raw || '').trim();
    if (!url) return;
    if (EXTERNAL_RE.test(url)) return; // 外链/内联/锚点不校验
    found.push({ url, kind: kindOf(url) });
  };
  const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9:._-]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>`]+))/g;
  let tm;
  while ((tm = tagRe.exec(text)) !== null) {
    const attrs = tm[2] || '';
    let am;
    attrRe.lastIndex = 0;
    while ((am = attrRe.exec(attrs)) !== null) {
      const name = String(am[1] || '').toLowerCase();
      if (!REFERENCE_ATTRS.includes(name)) continue;
      push(am[3] !== undefined ? am[3] : am[4] !== undefined ? am[4] : am[5]);
    }
  }
  const cssUrlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")]+))\s*\)/gi;
  let cm;
  while ((cm = cssUrlRe.exec(text)) !== null) {
    push(cm[1] !== undefined ? cm[1] : cm[2] !== undefined ? cm[2] : cm[3]);
  }
  // 按 url 去重，保留首次出现顺序。
  const seen = new Set();
  return found.filter((r) => {
    if (seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });
}

// 校验 HTML 引用的 JS/CSS/模型/纹理是否都在制品目录中。
// 返回 { ok, checked, references, missing }，missing 带 code 说明原因。
export function validateHtmlReferences(options = {}) {
  const distDir = options.distDir;
  const exists = options.exists || ((abs) => fs.existsSync(abs));
  const htmlFiles = Array.isArray(options.htmlFiles) && options.htmlFiles.length
    ? options.htmlFiles
    : [{ path: 'index.html', html: options.html || '' }];
  const references = [];
  const missing = [];
  for (const item of htmlFiles) {
    const html = item.html !== undefined ? item.html : fs.readFileSync(path.join(distDir, item.path), 'utf8');
    const refs = extractHtmlReferences(html);
    if (refs.length === 0 && options.requireIndex !== false && item.path === 'index.html') {
      missing.push({ from: item.path, url: '', kind: 'other', code: CODES.INDEX_MISSING, message: 'index.html 未解析出任何本地引用' });
    }
    for (const ref of refs) {
      const clean = stripQuery(ref.url);
      const abs = path.resolve(distDir, clean.replace(/^\/+/, ''));
      const rel = toPosix(path.relative(path.resolve(distDir), abs));
      const escaped = rel.startsWith('..');
      const hit = !escaped && exists(abs);
      const entry = { from: item.path, url: ref.url, kind: ref.kind, path: rel, exists: hit };
      references.push(entry);
      if (!hit) {
        missing.push({
          from: item.path,
          url: ref.url,
          kind: ref.kind,
          code: escaped ? CODES.REF_ESCAPED : CODES.REF_MISSING,
          message: escaped ? '引用越出制品目录' : '引用文件不存在',
        });
      }
    }
  }
  return {
    ok: missing.length === 0,
    checked: references.length,
    references,
    missing,
  };
}

// 对比两个 manifest，给出增删改清单。用于发布前校验线上包与本地包一致。
export function compareArtifactManifests(a, b) {
  const mapOf = (m) => {
    const map = new Map();
    const files = isPlainObject(m) && Array.isArray(m.files) ? m.files : [];
    for (const f of files) {
      if (!isPlainObject(f) || typeof f.path !== 'string') continue;
      map.set(f.path, { sha256: f.sha256 || '', bytes: f.bytes });
    }
    return map;
  };
  const left = mapOf(a);
  const right = mapOf(b);
  const added = [];
  const removed = [];
  const changed = [];
  for (const [p, v] of right) {
    if (!left.has(p)) added.push(p);
    else if (left.get(p).sha256 !== v.sha256) changed.push({ path: p, from: left.get(p).sha256, to: v.sha256 });
  }
  for (const p of left.keys()) if (!right.has(p)) removed.push(p);
  added.sort();
  removed.sort();
  changed.sort((x, y) => (x.path < y.path ? -1 : 1));
  const digestA = isPlainObject(a) && typeof a.digest === 'string' ? a.digest : '';
  const digestB = isPlainObject(b) && typeof b.digest === 'string' ? b.digest : '';
  const digestEqual = digestA !== '' && digestA === digestB;
  return {
    same: digestEqual && added.length === 0 && removed.length === 0 && changed.length === 0,
    digestEqual,
    added,
    removed,
    changed,
    fileCountDelta: right.size - left.size,
  };
}

// 校验制品目录内每个文件与 manifest 记录一致（回退演练、线上包核对共用）。
// 返回 { ok, missing, mismatched:[{path,code,expected,actual}] }。
export function verifyManifestFiles(manifest, distDir, options = {}) {
  const hash = options.hash || sha256File;
  const sizeOf = options.sizeOf || ((abs) => fs.statSync(abs).size);
  const exists = options.exists || ((abs) => fs.existsSync(abs));
  const files = isPlainObject(manifest) && Array.isArray(manifest.files) ? manifest.files : [];
  const missing = [];
  const mismatched = [];
  if (files.length === 0) missing.push({ path: '', code: CODES.EMPTY_MANIFEST, expected: '', actual: '' });
  for (const f of files) {
    if (!isPlainObject(f) || typeof f.path !== 'string') continue;
    const abs = path.join(distDir, f.path);
    if (!exists(abs)) {
      missing.push({ path: f.path, code: CODES.FILE_MISSING, expected: f.sha256 || '', actual: '' });
      continue;
    }
    if (typeof f.bytes === 'number') {
      const actualBytes = sizeOf(abs);
      if (actualBytes !== f.bytes) {
        mismatched.push({ path: f.path, code: CODES.SIZE_MISMATCH, expected: f.bytes, actual: actualBytes });
      }
    }
    if (f.sha256) {
      const actual = hash(abs);
      if (actual !== f.sha256) {
        mismatched.push({ path: f.path, code: CODES.HASH_MISMATCH, expected: f.sha256, actual });
      }
    }
  }
  return { ok: missing.length === 0 && mismatched.length === 0, missing, mismatched };
}
