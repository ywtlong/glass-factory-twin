// 环境承接设备悬停辨识 · 设备铭牌式名称牌(T-124)
// 说明:可点击设备(25 台)悬停有白色环 + pointer 光标反馈(T-080),但环境承接
//   设备(过渡输送机/分子筛灌装机/输出固化台/充电站/自动测量台/行车 + 理片笼/
//   过桥/废料箱等厂内设施)悬停零反馈 —— 观众不知道"这是什么设备/能否点击"
//   (GB/T 25000.51 可操作性"交互对象自明性";真实工厂目视化管理要求每台设备有
//   "设备名称+编号"主标识,白字/蓝黑底,位置取人眼最容易看到的高度)。
//   本模块:悬停名称牌 = 铭牌纹理 Sprite(复用 decals.makeNameplateTexture,
//   深蓝灰底+主题橙条+中文名,始终面向相机),悬停环境设备时浮出、移开隐藏;
//   名称/标高来自 config/AMBIENTHOVER 段,扁平登记表统一走 buildAmbientEntries
//   纯函数(main.js 只传运行时根组,node 冒烟零 THREE 依赖可测)。
// T-125 增强:主标识三要素"名称+编号+基本功能"(目视化管理主标识规范)——
//   配置新增 no(编号,车间代码+设备类型+序号)/ desc(基本功能 ≤16 字),
//   名称牌副行 = composeNameplateSub(no, desc) 合成("编号 · 功能",仅编号/仅功能
//   单元素降级,双空 → 单行名称牌,与 T-124 视觉向后兼容)。
import * as THREE from 'three';
import { makeNameplateTexture } from '../factory/decals.js';

// ---------- 配置归一化(防御非法/残缺配置,冒烟/探针共用防漂移) ----------
export function normalizeAmbientHover(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  return {
    enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
    scale: Number.isFinite(c.scale) && c.scale > 0 ? c.scale : 1.0,
  };
}

// ---------- 铭牌副行合成(纯函数:编号 + 基本功能 → 副行文本) ----------
// 主标识三要素"名称+编号+基本功能"的副行呈现;双空返回 ''(单行名称牌兼容);
// 仅编号/仅功能单元素降级;非法值 trim 防御;冒烟零依赖可测。
export function composeNameplateSub(no, desc) {
  const a = typeof no === 'string' ? no.trim() : '';
  const b = typeof desc === 'string' ? desc.trim() : '';
  if (!a && !b) return '';
  return a && b ? `${a} · ${b}` : a || b;
}

// ---------- 扁平登记表组装(纯函数,零 THREE 依赖) ----------
// 输入:
//   cfg   = AMBIENTHOVER 配置段({devices:{key:{name,no,desc,y}}, facilities:{list:{y,desc}}})
//   roots = 运行时根组映射 { devices:{key:devRoot}, facilities:{listName:[{root,name}]} }
// 返回 [{ key, name, no, desc, sub, y, root }];非法条目跳过(零崩溃,防御空名/缺根/非法标高)。
export function buildAmbientEntries(cfg, roots) {
  const out = [];
  if (!cfg || !cfg.devices) return out;
  const devRoots = (roots && roots.devices) || {};
  for (const key of Object.keys(cfg.devices)) {
    const d = cfg.devices[key];
    const root = devRoots[key];
    if (!root || !d || typeof d.name !== 'string' || !d.name.trim()) continue;
    const no = typeof d.no === 'string' ? d.no.trim() : '';
    const desc = typeof d.desc === 'string' ? d.desc.trim() : '';
    out.push({
      key,
      name: d.name.trim(),
      no,
      desc,
      sub: composeNameplateSub(no, desc),
      y: Number.isFinite(d.y) ? d.y : 2.6,
      root,
    });
  }
  const fac = cfg.facilities || {};
  const facLists = (roots && roots.facilities) || {};
  for (const listName of Object.keys(fac)) {
    const f = fac[listName];
    const list = facLists[listName];
    if (!f || !Array.isArray(list)) continue;
    const y = Number.isFinite(f.y) ? f.y : 2.6;
    const desc = typeof f.desc === 'string' ? f.desc.trim() : '';
    list.forEach((it, i) => {
      if (!it || !it.root || typeof it.name !== 'string' || !it.name.trim()) return;
      out.push({ key: `${listName}-${i}`, name: it.name.trim(), no: '', desc, sub: composeNameplateSub('', desc), y, root: it.root });
    });
  }
  return out;
}

// ---------- 名称牌 Sprite 工厂 ----------
// 铭牌纹理(深蓝灰底 + 主题橙条 + 中文名 + 副行"编号 · 功能")+ 始终面向相机(Sprite);
// DOM 缺失(无 document)返回 null(node 冒烟安全);entry = 登记项 {name,no,desc};
// cfg = 归一化后的 {scale}。
export function createAmbientTag(entry, cfg) {
  if (typeof document === 'undefined') return null; // DOM 守卫
  const name = (entry && typeof entry.name === 'string') ? entry.name.trim() : '';
  if (!name) return null;
  const sub = composeNameplateSub(entry && entry.no, entry && entry.desc);
  const tex = sub ? makeNameplateTexture(name, sub) : makeNameplateTexture(name);
  if (!tex) return null;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    depthTest: true,
    transparent: false,
    toneMapped: false, // 与落地铭牌同策略:自发光式保证可读
  });
  const sprite = new THREE.Sprite(mat);
  const s = cfg && Number.isFinite(cfg.scale) && cfg.scale > 0 ? cfg.scale : 1.0;
  sprite.scale.set(2.4 * s, 0.6 * s, 1); // 铭牌纹理 4:1 → 2.4×0.6m
  sprite.visible = false;
  return sprite;
}
