// 临时置顶锁定引擎(V2-07):双击面板标题 → zIndex 置顶 + 高亮边框,再次双击/Esc 取消。
// 设计(与既有面板框架/窗口引擎协同,零回归):
//   · 纯逻辑状态机:只维护"置顶锁定"这一个字段态,不碰 DOM/定位/显隐;
//   · 双击防误操作:同面板 300ms 内两次点击才判定为"双击" → 触发置顶切换;
//     单击(折叠)/拖动(移动)走面板框架与窗口引擎,与本模块互不冲突;
//   · 高亮:锁定面板加 .panel-ontop 类,由 main.js 挂到面板 root 并内联 z-index;
//   · Esc 取消:PANEL_ONTOP_LOCK_ESC = 'Escape',由 main.js 监听键盘并调用 clearOntop。
// 架构:零 THREE、零 DOM,纯函数 node 可测。【本文件为专属新文件,不改动既有源码。】

// Esc 键码:取消置顶。
export const PANEL_ONTOP_LOCK_ESC = 'Escape';

// 置顶 z 基线:现有面板 z 普遍在 10 以内(栏 4 / 设备 3 / 悬浮窗 10 / 模态 20),
// 故锁定层从 100 起跳,预留足够余量;每锁定新面板 +1。
const ONTOP_Z_BASE = 100;
// 双击判定窗口(ms):同面板两次点击间隔不超过此值 → 视为双击。
const ONTOP_DBL_MS = 300;

// ---------- 状态归一(纯函数,防御空态 / 非法态,node 可断言) ----------
export function normalizeOntopState(state) {
  const s = state && typeof state === 'object' ? state : {};
  return {
    panelId: s.panelId != null ? String(s.panelId) : null,
    z: Number.isFinite(s.z) && s.z >= 0 ? s.z : ONTOP_Z_BASE,
    locked: !!s.locked,
  };
}

// ---------- 状态机核心 ----------
// toggleOntop(state, panelId) → 返回新 state { panelId, z, locked }(纯函数,不修改入参)。
// 点谁锁定谁;重复点同一面板 = 取消锁定;锁定其它面板 = 切换锁定(旧面板解锁,z 继续递增)。
export function toggleOntop(state, panelId) {
  const s = normalizeOntopState(state);
  const id = panelId != null ? String(panelId) : null;
  // 当前已锁定且点的是同一面板 → 取消锁定(解锁清空,保留当前 z 作为下一次递增基数)。
  if (s.locked && s.panelId === id) {
    return { panelId: null, z: s.z, locked: false };
  }
  // 锁定(含从其它面板切换到新面板):z 递增,确保新锁定层高于一切既有浮窗/面板。
  return { panelId: id, z: s.z + 1, locked: true };
}

// clearOntop(state) → 解锁清空(置顶退出,Esc / 再次双击 / 主控显式调用)。
export function clearOntop(state) {
  const s = normalizeOntopState(state);
  return { panelId: null, z: s.z, locked: false };
}

// isLocked(state, panelId) → 判断该面板当前是否处于置顶锁定态。
export function isLocked(state, panelId) {
  const s = normalizeOntopState(state);
  return !!(s.locked && s.panelId != null && s.panelId === (panelId != null ? String(panelId) : null));
}

// ontopSnapshot(state) → { locked, panelId, z } 归一快照,供测试/main.js 断言或持久化。
export function ontopSnapshot(state) {
  const s = normalizeOntopState(state);
  return { locked: !!s.locked, panelId: s.locked ? s.panelId : null, z: s.z };
}

// ---------- 双击判定(纯函数,防误操作) ----------
// shouldToggleOntop(clicks, dblMs?) → 布尔。
// clicks = { panelId, at, prevPanelId, prevAt }:
//   · panelId / at:  本次点击的面板与时间(ms)
//   · prevPanelId / prevAt: 上次点击的面板与时间(ms)
// 判定:同一面板、且两次点击间隔在 dblMs(默认 300ms)内 → true(构成双击,应触发置顶切换);
//       单击(无上次点击)/跨面板 / 超时 / 非法时间 → false(走折叠或拖动)。
export function shouldToggleOntop(clicks, dblMs = ONTOP_DBL_MS) {
  if (!clicks) return false;
  const nowPanel = clicks.panelId != null ? String(clicks.panelId) : null;
  const prevPanel = clicks.prevPanelId != null ? String(clicks.prevPanelId) : null;
  if (nowPanel == null || prevPanel == null) return false; // 单击(首个点击)不算
  if (nowPanel !== prevPanel) return false; // 跨面板不算
  if (typeof clicks.at !== 'number' || typeof clicks.prevAt !== 'number') return false;
  const dt = clicks.at - clicks.prevAt;
  return dt >= 0 && dt <= dblMs; // 0 ≤ 间隔 ≤ 窗口 → 双击;超时(间隔 > 窗口)→ 重置
}

// ---------- 高亮类名 + CSS(唯一数据源,纯函数 node 可断言) ----------
// ontopClass(locked) → 'panel-ontop'(锁定)或 ''(未锁定)。
export function ontopClass(locked) {
  return locked ? 'panel-ontop' : '';
}

// buildOntopCss() → 高亮描边 CSS,供 main.js 挂到面板 root(或注入 <style>)。
export function buildOntopCss() {
  return (
    // 置顶锁定面板:高亮描边 + 外发光,视觉上突显"当前被锁定的最顶层"
    '.panel-card.panel-ontop{' +
    'outline:2px solid var(--scada-cyan);' +
    'outline-offset:-1px;' +
    'box-shadow:0 0 0 3px rgba(143,208,255,.25),var(--scada-shadow);' +
    '}' +
    // 锁定面板标题栏加提示色(与面板框架的头部渐变叠加,仅高亮标题)
    '.panel-card.panel-ontop .panel-title{color:var(--scada-cyan);}' +
    '.panel-card.panel-ontop .panel-head{' +
    'background:linear-gradient(180deg,rgba(143,208,255,.14),rgba(143,208,255,0));}' +
    // 标题栏光标提示 + 置顶小角标(主控可复用该选择器命名)
    '.panel-card.panel-ontop .panel-head .panel-title::after{' +
    'content:"📌";margin-left:6px;font-size:10px;opacity:.8;letter-spacing:0;}'
  );
}
