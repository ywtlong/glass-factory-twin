// 真机哨兵线上链接解析(零 DOM / 零 THREE / 零 IO,可 node 直测)
//
// 背景(2026-11-12):平台发布链接启用 sharecode 校验,裸域名
//   https://glass-factory-twin-23864.app.workbuddy.host/
// 全路径返回 403「链接不完整 / 链接缺少必要信息」。重新发布后返回的完整分享链接形如
//   https://glass-factory-twin-23864.app.workbuddy.host/?sharecode=XXXXXXXXXX
// sharecode 经 __wb_rsc cookie 授权后续相对资源请求(assets/*.js、favicon.svg),
// 浏览器行为正常;但 scripts/verify-live.mjs 原先硬编码裸域名作默认 URL,
// 导致部署后强制闸门 `npm run test:live` 假失败(2/5、退出码 1)。
//
// 纪律:参数集中、纯逻辑可 node 直测;分享码不硬编码进源码,由外部文本承载,
// 每次重新发布返回新码时只需更新该文本(或设 LIVE_SHARECODE / LIVE_URL 环境变量)。

// 2026-12-17(公开仓库后):项目主预览地址改为 GitHub Pages
//   https://ywtlong.github.io/glass-factory-twin/
// Pages 由仓库 Actions 构建、无 sharecode 校验 ⇒ 默认哨兵直接打这个公开地址,
//   不再依赖旧沙箱平台的分享码,`test:live` 才真正验证"公开仓库当前能打开"。
// 旧平台地址(需要 sharecode)保留为 LEGACY_SHARE_BASE:仅当显式传该基址(或 LIVE_URL)
//   时才追加分享码;默认基址一律不追加(追加了 Pages 也会忽略,但会让证据链接变脏)。

/** 公网预览基址(GitHub Pages,默认哨兵目标) */
export const LIVE_BASE = 'https://ywtlong.github.io/glass-factory-twin/';

/** 旧沙箱平台基址(裸域名会 403,必须配 sharecode;保留作显式覆盖/回归对照) */
export const LEGACY_SHARE_BASE = 'https://glass-factory-twin-23864.app.workbuddy.host/';

/** 该基址是否必须携带分享码(只有旧沙箱平台需要) */
export function baseNeedsSharecode(base) {
  try {
    return new URL(base).hostname.endsWith('.workbuddy.host');
  } catch {
    return false;
  }
}

/** 分享码文件,相对本模块解析(由调用方用 fileURLToPath(new URL(...)) 读盘) */
export const SHARECODE_REL = '../docs/live-sharecode.txt';

/** 分享码形态:6~32 位大写字母或数字(平台实测 10 位) */
export const SHARECODE_RE = /^[A-Z0-9]{6,32}$/;

/**
 * 归一化分享码文本:跳过空行与 # 注释行,忽略 CRLF 与首尾空白,统一大写。
 * 非法输入一律返回空串(回退裸域名),不抛错 —— 缺文件/坏内容不得让闸门崩溃。
 */
export function normalizeSharecode(raw) {
  const text = raw == null ? '' : String(raw);
  const line = text.split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('#'));
  const code = (line || '').trim().toUpperCase();
  return SHARECODE_RE.test(code) ? code : '';
}

/** 把合法分享码追加到基址;已有 query 参数保留,非法码返回原基址 */
export function liveUrlWithCode(base, code) {
  const normalized = normalizeSharecode(code);
  if (!normalized) return base;
  try {
    const u = new URL(base);
    u.searchParams.set('sharecode', normalized);
    return u.toString();
  } catch {
    return base;
  }
}

/**
 * 解析真机哨兵目标 URL(优先级从高到低):
 *   ① 显式命令行参数(本地 dist / 自定义 URL,绝不追加 sharecode)
 *   ② LIVE_URL 环境变量(完整链接)
 *   ③ 基址:仅当基址是旧沙箱平台(需要 sharecode)时拼上 LIVE_SHARECODE 或分享码文件内容;
 *      默认基址 GitHub Pages 不追加任何 query
 *   ④ 裸基址(默认即 Pages;旧平台裸基址会 403,由 5 判据如实判失败)
 */
export function resolveLiveUrl({ argvUrl = '', envUrl = '', sharecode = '', base = LIVE_BASE } = {}) {
  if (argvUrl) return argvUrl;
  if (envUrl) return envUrl;
  if (!baseNeedsSharecode(base)) return base;
  return liveUrlWithCode(base, sharecode);
}

/** 是否本地地址(本地 dist 不走代理、截图名用 local 后缀) */
export function isLocalUrl(url) {
  return /127\.0\.0\.1|localhost/.test(url);
}
