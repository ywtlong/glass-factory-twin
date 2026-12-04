// U-14 驾驶舱 P1 ⑥-1 守卫:3D 标签牌规格单一事实源 + 集中台账 + 纯净帧一键全隐
// ----------------------------------------------------------------------------
// 段位:① 事实源独立字面量(与备份原件工厂切片逐位对照) ② 归一化等价
//      ③ 显隐纯函数行为级复算(缓存清空 / 未定义态 / 重复隐藏 / 两次切换) + 恒空判据反向自证
//      ④ 七类 data: URL 变异注入同一判据,归因标签集合全互异且专属标签精确
//      ⑤ 真双版本产物 + canvas 渲染指令序列逐位一致 / 台账登记 / 跨语义层边界
//      ⑥ 接线防漂移(去注释代码区) + 注释伪装反证 + 恒空切片反证
//      ⑦ params §22 标题切片双锚点(起点 / 结束 / 长度上下界) + 十行表逐行
//      ⑧ 文档防漂移四件套 + M2 收口补记结构化锚点(回填前失败、回填后全绿)
//      ⑨ ⑥-2 数量上限 / 视距 LOD / 统一窄条判据
//      ⑩ ⑥-3 高级灰底 + 异常色描边:参数对照 / 关闭态换据 / 变异归因 / 渲染指令 / 文档四件套
// 2026-11-13 15:20 轮 M2 收口:按 docs/2026-11-13-1520-M2-独立证伪复核.md
//   P2-3 / P2-4 / P2-5 / P2-6 / P2-9 增强检出力;P2-2 补真正双版本对照使措辞成立。
// 2026-11-14 19:45 轮 M2 收口:按 docs/2026-11-14-1857-M2-独立证伪复核.md
//   P2-1 §25 按列精确取值;P2-2 绘制方法取证;P2-3 恒假修复 + 四态覆盖 + 主体锁;
//   P2-4 顶层冻结;P2-5 备份范围披露。⑩ 段四类变异扩为六类,旧判据不删、不削弱。
// 退出码即权威;断言数字由命令输出回填,过程快照不可互算。
// ----------------------------------------------------------------------------
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  LABEL_STYLE, LABEL_GOVERNANCE, LABEL_TONE, LABEL_TONE_GOVERNANCE,
  normalizeLabelStyle, applyLabelVisibility, labelVisibilitySnapshot,
  narrowLabelStyle, labelLodScale, selectLabelSlots, pureFrameLabelSpec,
  labelToneOf, labelToneSpec, labelToneSnapshot,
} from '../src/config/label-governance.js';

const P = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const ROOT = P('../');
let pass = 0; const fails = [];
const ok = (cond, msg) => { if (cond) pass += 1; else fails.push(msg); };
const eq = (a, b, msg) => ok(Object.is(a, b), `${msg}(实际 ${JSON.stringify(a)} / 期望 ${JSON.stringify(b)})`);
const section = (s) => console.log(s);
const read = (rel) => (existsSync(P(rel)) ? readFileSync(P(rel), 'utf8') : '');

const GOV = read('../src/config/label-governance.js');
const FX = read('../src/fx/label-sprite.js');
const MJ = read('../src/main.js');
const BAK = read('./_attic/_bak-pdca-20261113-1520/label-sprite.js');

// ---------- ① 独立字面量:规格逐位取自备份原件工厂切片,不读产品模块自证 ----------
section('① 事实源零 THREE/DOM、冻结、与备份原件 Sprite 工厂切片独立字面量逐位相等');
const SPRITE_REF = Object.freeze({ px: 256, py: 64, bg: 'rgba(14,23,34,0.82)', lineWidth: 3, fontPx: 30, fontFamily: '"Microsoft YaHei", sans-serif', w: 2.2, h: 0.55, radius: 10 });
const PLANE_REF = Object.freeze({ px: 256, py: 64, bg: '#0a0e14', lineWidth: 2, fontPx: 18, w: 1.6, h: 0.4 });
const GOV_REF = Object.freeze({ hideWithPureFrame: true, pureFrameKey: 'U', maxVisible: 6, nearDist: 18, farDist: 55, lodMinScale: 0.45, narrowHeightPx: 24 });
ok(!GOV.includes("from 'three'") && !GOV.includes('document.'), '① 事实源零 THREE / 零 DOM 依赖');
ok(Object.isFrozen(LABEL_STYLE) && Object.isFrozen(LABEL_STYLE.sprite) && Object.isFrozen(LABEL_STYLE.plane), '① 规格表三层冻结');
ok(Object.isFrozen(LABEL_GOVERNANCE), '① 治理参数表冻结');
for (const k of Object.keys(SPRITE_REF)) eq(LABEL_STYLE.sprite[k], SPRITE_REF[k], `① sprite.${k} 与独立字面量相等`);
for (const k of Object.keys(PLANE_REF)) eq(LABEL_STYLE.plane[k], PLANE_REF[k], `① plane.${k} 与独立字面量相等`);
for (const k of Object.keys(GOV_REF)) eq(LABEL_GOVERNANCE[k], GOV_REF[k], `① 治理登记值 ${k} 与独立字面量相等`);
eq(Object.keys(LABEL_STYLE.sprite).length, 9, '① sprite 规格键数 = 9');
eq(Object.keys(LABEL_STYLE.plane).length, 7, '① plane 规格键数 = 7');
eq(Object.keys(LABEL_GOVERNANCE).length, 7, '① 治理登记值键数 = 7');
// 备份取证按工厂切片归属:只认 makeLabelSprite 与 makeLabelPlane 之间的文本,杜绝全文件子串误命中
const BAK_SPRITE_START = BAK.indexOf('export function makeLabelSprite');
const BAK_PLANE_START = BAK.indexOf('export function makeLabelPlane');
ok(BAK_SPRITE_START > 0 && BAK_PLANE_START > BAK_SPRITE_START, '① 备份原件两工厂锚点顺序成立');
const bakSpriteSlice = BAK.slice(BAK_SPRITE_START, BAK_PLANE_START);
const bakPlaneSlice = BAK.slice(BAK_PLANE_START);
ok(!bakSpriteSlice.includes('makeLabelPlane') && !bakPlaneSlice.includes('makeLabelSprite'), '① 备份工厂切片互不串段');
for (const [k, v] of Object.entries(SPRITE_REF)) {
  // 备份原件为 JS 解构默认值:字符串外层单引号,数值裸写;不再用两分支恒等的三元
  const needle = typeof v === 'string' ? `${k} = '${v}'` : `${k} = ${v}`;
  ok(bakSpriteSlice.includes(needle), `① 备份 Sprite 工厂切片含 ${k} 默认值(归属取证)`);
}
for (const [k, v] of Object.entries(PLANE_REF)) {
  const needle = typeof v === 'string' ? `${k} = '${v}'` : `${k} = ${v}`;
  ok(bakPlaneSlice.includes(needle), `① 备份 Plane 工厂切片含 ${k} 默认值(归属取证)`);
}
ok(FX.includes("from 'three'"), '① fx 仍保留 THREE 依赖(只搬规格不搬渲染)');

// ---------- ② 归一化等价:改造前解构默认独立复算 ----------
section('② normalizeLabelStyle 与改造前解构默认在 9 组输入逐位一致');
function legacyMerge(ref, opts) {
  const out = {};
  for (const k of Object.keys(ref)) out[k] = (opts && opts[k] === undefined) ? ref[k] : opts[k];
  return out;
}
const CASES = [
  undefined, {}, { w: 3.1 }, { px: 320, fontPx: 22 },
  { bg: 'rgba(20,24,32,0.92)', lineWidth: 2 },
  { px: 0, py: -1, h: 0 }, { fontPx: NaN, w: 'bad' },
  { fontFamily: '', radius: null }, { h: 0.46, w: 2.6, px: 360 },
];
for (const kind of ['sprite', 'plane']) {
  const ref = kind === 'sprite' ? SPRITE_REF : PLANE_REF;
  CASES.forEach((c, i) => {
    const got = normalizeLabelStyle(kind, c);
    const want = legacyMerge(ref, c || {});
    ok(JSON.stringify(got) === JSON.stringify(want), `② ${kind} 第 ${i + 1} 组等价`);
  });
}
eq(Object.keys(normalizeLabelStyle('bogus', {})).length, 9, '② 非法 kind 回退 sprite 表');
ok(normalizeLabelStyle('sprite', null).px === 256, '② null opts 防御增强(改造前抛错)');

// ---------- ③ 行为级复算 + 恒空判据反向自证 ----------
section('③ applyLabelVisibility 行为级判据(11 项) + 恒空判据注入同一主体产 ≥3 失败');
// 共用判据函数:正常实现返回空违规集,变异/恒空实现须产违规(归因标签集合可比对)。
function behaviorVerdict(fn) {
  const findings = [];
  const a = [{ visible: true }, { visible: true }, { visible: false }];
  const cache = new Map();
  try {
    if (fn(a, true, cache) !== 3) findings.push('HIDE_COUNT');
    if (a.some((x) => x.visible !== false)) findings.push('HIDE_ALL');
    fn(a, true, cache); // 重复隐藏不得覆盖首次缓存
    // 强制进入「已全部隐藏」态:防恒空/不还原实现靠对象初值恰好等于期望恢复值蒙混
    a.forEach((x) => { x.visible = false; });
    fn(a, false, cache);
    if (!(a[0].visible === true && a[1].visible === true && a[2].visible === false)) findings.push('RESTORE_EXACT');
    if (cache.size !== 0) findings.push('CACHE_DRAINED'); // 恢复后缓存必须清空,防两次进入间误还原
    const b = [{ visible: true }]; const c2 = new Map();
    fn([b[0]], true, c2); c2.delete(b[0]); fn([b[0]], false, c2);
    if (b[0].visible !== false) findings.push('NO_CACHE_NO_WRITE');
    // undefined visible 按「显示」记(true),防被误记成隐藏态
    const u = [{ visible: undefined }]; const uc = new Map();
    fn(u, true, uc); fn(u, false, uc);
    if (u[0].visible !== true) findings.push('UNDEF_VISIBLE');
    // 重复隐藏期间对象显隐被外部改动,缓存仍须保留首次登记值
    const z = [{ visible: false }]; const zc = new Map();
    fn(z, true, zc); z[0].visible = true; fn(z, true, zc);
    if (zc.get(z[0]) !== false) findings.push('CACHE_FIRST_WINS');
    // 两次进入纯净帧之间业务改动显隐:第二次须按当时状态缓存并逐位还原
    const e = [{ visible: true }]; const ec = new Map();
    fn(e, true, ec); fn(e, false, ec);
    e[0].visible = false;
    fn(e, true, ec); fn(e, false, ec);
    if (e[0].visible !== false) findings.push('BETWEEN_TOGGLE');
    if (fn(null, true, new Map()) !== 0) findings.push('NULL_ENTRIES');
    const d = [{ visible: true }, null, { visible: true }];
    if (fn(d, true, new Map()) !== 2) findings.push('SKIP_INVALID');
    const snap = labelVisibilitySnapshot(a, false);
    if (!(snap.count === 3 && snap.visible === 2 && snap.hidden === 0)) findings.push('SNAPSHOT');
  } catch (e) { findings.push('THROW'); }
  return findings;
}
eq(behaviorVerdict(applyLabelVisibility).length, 0, '③ 正常实现零违规');
const emptyFindings = behaviorVerdict(() => 0);
ok(emptyFindings.length >= 3, `③ 恒空判据注入同一主体产 ≥3 失败(实际 ${emptyFindings.length})`);
ok(emptyFindings.includes('HIDE_ALL') && emptyFindings.includes('RESTORE_EXACT'), '③ 恒空判据归因含 HIDE_ALL / RESTORE_EXACT');

// ---------- ④ 七类 data: URL 变异注入同一判据,归因标签集合全互异 ----------
section('④ 七类内存变异经 data: URL 注入同一 behaviorVerdict,归因集合全互异且专属标签精确');
const fnSrc = GOV.slice(GOV.indexOf('export function applyLabelVisibility'), GOV.indexOf('// 台账快照'));
const VARIANTS = [
  { label: 'NO_HIDE', from: 'el.visible = false;', to: '/* 变异:不隐藏 */', must: 'HIDE_ALL' },
  { label: 'NO_RESTORE', from: 'el.visible = cache.get(el);', to: '/* 变异:不还原 */', must: 'RESTORE_EXACT' },
  { label: 'CACHE_OVERWRITE', from: 'if (!cache.has(el)) cache.set(el, el.visible !== false);', to: 'cache.set(el, true);', must: 'CACHE_FIRST_WINS' },
  { label: 'NO_CACHE_DELETE', from: 'cache.delete(el);', to: '/* 变异:不删缓存 */', must: 'CACHE_DRAINED' },
  { label: 'UNDEF_AS_FALSE', from: 'el.visible !== false', to: 'el.visible === true', must: 'UNDEF_VISIBLE' },
  { label: 'NO_GUARD', from: "if (!Array.isArray(entries) || !cache || typeof cache.set !== 'function') return 0;", to: '/* 变异:无入参守卫 */', must: 'THROW' },
  { label: 'RESTORE_TRUE', from: 'el.visible = cache.get(el);', to: 'el.visible = true; /* 变异:无条件置真 */', must: 'BETWEEN_TOGGLE' },
];
const variantFindings = new Map();
for (const v of VARIANTS) {
  ok(fnSrc.includes(v.from), `④ 变异锚点存在 ${v.label}`);
  const url = 'data:text/javascript;base64,' + Buffer.from(fnSrc.replace(v.from, v.to)).toString('base64');
  try {
    const mod = await import(url);
    const f = behaviorVerdict(mod.applyLabelVisibility);
    variantFindings.set(v.label, f);
    ok(f.length > 0, `④ ${v.label} 被同一判据检出(实际 ${f.length} 项)`);
    ok(f.includes(v.must), `④ ${v.label} 归因含专属标签 ${v.must}`);
  } catch (e) { ok(false, `④ ${v.label} data: URL 加载失败: ${e.message}`); }
}
const labels = [...variantFindings.values()].map((f) => f.slice().sort().join('|'));
eq(new Set(labels).size, VARIANTS.length, `④ 七类变异归因标签集合全互异(实际 ${new Set(labels).size} 种)`);

// ---------- ⑤ 真双版本:加载备份原件工厂,产物属性 + 渲染指令序列逐位对照 ----------
section('⑤ 真双版本(备份原件 vs 现行)产物属性与 canvas 渲染指令逐位一致 + 台账链路');
function makeCanvas() {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...args) => { calls.push([k, ...args]); }),
    set: (t, k, v) => { t[k] = v; calls.push(['#set', k, v]); return true; },
  });
  return { width: 0, height: 0, getContext: () => ctx, __calls: calls };
}
globalThis.document = { createElement: () => makeCanvas() };
// THREE 桩:data: URL 内的备份原件无法解析 bare specifier,改用等价桩;两版本共用同一桩与同一画布工厂
const scaleStub = () => ({ x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
globalThis.__THREE_STUB__ = {
  CanvasTexture: class { constructor(image) { this.image = image; } },
  SpriteMaterial: class { constructor(o) { Object.assign(this, o); } },
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o); } },
  PlaneGeometry: class { constructor(w, h) { this.parameters = { width: w, height: h }; } },
  Sprite: class { constructor(material) { this.material = material; this.visible = true; this.scale = scaleStub(); } },
  Mesh: class {
    constructor(geometry, material) { this.geometry = geometry; this.material = material; this.visible = true; this.scale = scaleStub(); this.userData = {}; }
  },
  SRGBColorSpace: 'srgb',
};
const BAK_IMPORT = "import * as THREE from 'three';";
const dataUrl = (src) => 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
ok(BAK.includes(BAK_IMPORT), '⑤ 备份原件 THREE import 锚点存在(桩替换前置)');
const bakSrc = BAK.replace(BAK_IMPORT, 'const THREE = globalThis.__THREE_STUB__;');
ok(bakSrc !== BAK && !bakSrc.includes(BAK_IMPORT), '⑤ 备份原件已改由桩提供 THREE(仍为同一份原件代码)');
// 现行 fx 同条件桩化:内联事实源文本(仅去 export 关键字,纯函数代码不变),两版本共用同一 THREE 桩与画布工厂。
// 否则真实 THREE 的只读 setter / 构造期默认属性会与桩不一致,造成「采样器污染归因」式假失败。
// ⑥-2 换据:双版本对照验证的是「⑥-1 规格逐位迁移零变化」这一历史结论,故注入
// narrowHeightPx=64 的**治理关闭态**事实源(等于原画布高,钳制恒等返回);⑥-2 启用态
// 的真实差异由 ⑨ 段独立验证。旧判据不删、不削弱,新增判据另立段落。
// ⑥-3 换据(同构):样式治理启用态必然改写底色/描边/文字色,故关闭态再注入
// toneEnabled:false —— labelToneSpec() 逐位返回改造前 bg / hex 描边 / hex 文字 /
// 原 lineWidth,使 ⑥-1「规格迁移零变化」历史结论在样式治理上线后仍成立;
// 启用态真实视觉差异由 ⑩ 段独立验证,不以「零变化」自证掩盖改进。
const GOV_DISABLED = GOV
  .replace('narrowHeightPx: 24,', 'narrowHeightPx: 64,')
  .replace('toneEnabled: true,', 'toneEnabled: false,');
ok(GOV_DISABLED !== GOV && GOV_DISABLED.includes('narrowHeightPx: 64,')
  && GOV_DISABLED.includes('toneEnabled: false,'), '⑤ ⑥-2/⑥-3 双重治理关闭态事实源变体构造成功');
const FX_GOV_IMPORT = /import\s*\{[\s\S]*?\}\s*from\s*'\.\.\/config\/label-governance\.js';/;
ok(FX.includes(BAK_IMPORT) && FX_GOV_IMPORT.test(FX), '⑤ 现行 fx 两处 import 锚点存在');
const fxSrc = FX.replace(BAK_IMPORT, 'const THREE = globalThis.__THREE_STUB__;')
  .replace(FX_GOV_IMPORT, GOV_DISABLED.replace(/^export /gm, ''));
ok(!fxSrc.includes(BAK_IMPORT) && !FX_GOV_IMPORT.test(fxSrc), '⑤ 现行 fx 桩化副本无残留 import');
const bak = await import(dataUrl(bakSrc));
const fxStub = await import(dataUrl(fxSrc));
ok(typeof bak.makeLabelSprite === 'function' && typeof bak.makeLabelPlane === 'function', '⑤ 备份原件双工厂经 data: URL 真实加载');
ok(typeof fxStub.makeLabelSprite === 'function' && typeof fxStub.makeLabelPlane === 'function', '⑤ 现行 fx 桩化副本双工厂经 data: URL 真实加载');
const fx = await import('../src/fx/label-sprite.js');
// 两版本同桩同画布工厂,故可全字段序列化(未显式赋值字段两侧同为 undefined,JSON 同步省略)。
function shapeOf(o, kind) {
  const m = o.material, img = m.map.image;
  const base = {
    sx: o.scale.x, sy: o.scale.y, sz: o.scale.z, visible: o.visible === true,
    iw: img.width, ih: img.height, calls: img.__calls,
    transparent: m.transparent, depthTest: m.depthTest, toneMapped: m.toneMapped,
    depthWrite: m.depthWrite, texNeeds: m.map.needsUpdate, texCS: m.map.colorSpace,
  };
  if (kind === 'plane') {
    base.gw = o.geometry.parameters.width; base.gh = o.geometry.parameters.height;
    base.userData = o.userData;
  }
  return JSON.stringify(base);
}
const SPRITE_CASES = [
  ['中空线', 0x4ade80, undefined],
  ['钢化炉', 0xff8800, { px: 320, fontPx: 22, w: 2, h: 0.4 }],
  ['切割机', 0x00aaff, { bg: 'rgba(20,24,32,0.92)', lineWidth: 2, radius: 4 }],
];
const PLANE_CASES = [
  ['ANDON', 0xffffff, undefined],
  ['GDAS', 0x336699, { px: 320, fontPx: 22, w: 2, h: 0.4 }],
  ['标牌', 0xabcdef, { userData: { k: 1 } }],
];
SPRITE_CASES.forEach((c, i) => eq(shapeOf(bak.makeLabelSprite(...c), 'sprite'), shapeOf(fxStub.makeLabelSprite(...c), 'sprite'), `⑤ 双版本 Sprite 第 ${i + 1} 组产物 + 渲染指令逐位一致`));
PLANE_CASES.forEach((c, i) => eq(shapeOf(bak.makeLabelPlane(...c), 'plane'), shapeOf(fxStub.makeLabelPlane(...c), 'plane'), `⑤ 双版本 Plane 第 ${i + 1} 组产物 + 渲染指令逐位一致`));
// 台账链路(双版本对照在独立对象上执行,不干扰下列计数的相对断言)
const before = fxStub.labelSpriteRegistrySize();
const s1 = fxStub.makeLabelSprite('中空线', 0x4ade80);
const s2 = fxStub.makeLabelSprite('钢化炉', 0xff8800, { px: 320, fontPx: 22, w: 2, h: 0.4 });
ok(!!s1 && !!s2, '⑤ canvas 垫片下 Sprite 创建成功');
eq(fxStub.labelSpriteRegistrySize(), before + 2, '⑤ 两个 Sprite 全部入台账');
eq(s1.scale.x, 2.2, '⑤ 默认世界宽与备份原件一致');
eq(s1.scale.y, 0.55, '⑤ 默认世界高与备份原件一致');
eq(s2.scale.x, 2, '⑤ 自定义世界宽透传');
eq(s1.material.depthTest, false, '⑤ depthTest:false 保持');
eq(s1.material.toneMapped, false, '⑤ toneMapped:false 保持');
eq(s1.material.map.image.width, 256, '⑤ 默认画布宽 256');
eq(s2.material.map.image.width, 320, '⑤ 自定义画布宽 320');
const p1 = fxStub.makeLabelPlane('ANDON', 0xffffff);
ok(!!p1, '⑤ Plane 型标识牌创建成功');
eq(fxStub.labelSpriteRegistrySize(), before + 2, '⑤ Plane 不纳入显隐台账(跨语义层边界)');
eq(p1.scale.x, 1, '⑤ Plane 几何宽由 PlaneGeometry 承担,scale 未改');
eq(fxStub.labelSpriteSnapshot().count, before + 2, '⑤ 快照总数 = 台账数');
eq(fxStub.labelSpriteSnapshot().visible, before + 2, '⑤ 初始台账内可见(零默认视觉变化)');
eq(fxStub.labelSpriteSnapshot().hidden, 0, '⑤ 初始非隐藏态');
s2.visible = false; // 模拟「原本隐藏」的牌子
eq(fxStub.setLabelSpritesHidden(true), before + 2, '⑤ 一键全隐作用数 = 台账数');
eq(fxStub.labelSpriteSnapshot().visible, 0, '⑤ 全隐后可见 = 0(真会触发)');
eq(fxStub.labelSpriteSnapshot().hidden, 1, '⑤ 快照显隐态 = 1');
eq(fxStub.setLabelSpritesHidden(false), before + 2, '⑤ 恢复作用数 = 台账数');
eq(s1.visible, true, '⑤ 原本可见的牌子恢复可见');
eq(s2.visible, false, '⑤ 原本隐藏的牌子恢复后仍隐藏(缓存语义)');
eq(fxStub.labelSpriteSnapshot().hidden, 0, '⑤ 恢复后显隐态 = 0');
ok(p1.visible !== false, '⑤ Plane 屏显全程不受全隐影响');

// ---------- ⑥ 接线防漂移(去注释代码区)+ 注释伪装反证 ----------
section('⑥ 接线防漂移:去注释代码区锚点、注释伪装反证、恒空切片反证、登记值口径');
// 去注释状态机:字符串内容原样保留(防误伤 URL 中的 //),仅剔除 // 与 /* */ 注释
function stripComments(src) {
  let out = '', i = 0, mode = 'code', q = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (mode === 'code') {
      if (c === '/' && n === '/') { mode = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && n === '*') { mode = 'block'; out += '  '; i += 2; continue; }
      if (c === "'" || c === '"' || c === '`') { mode = 'str'; q = c; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (mode === 'line') { if (c === '\n') { mode = 'code'; out += '\n'; } else out += ' '; i += 1; continue; }
    if (mode === 'block') {
      if (c === '*' && n === '/') { mode = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' '; i += 1; continue;
    }
    if (c === '\\') { out += c + (n || ''); i += 2; continue; }
    if (c === q) { mode = 'code'; out += c; i += 1; continue; }
    out += c; i += 1; continue;
  }
  return out;
}
const codeMJ = stripComments(MJ), codeFX = stripComments(FX);
// 去注释器是「等长替换为空格」而非删除,故长度不变;判据须验注释确被剔除且代码串仍在
ok(codeMJ.length === MJ.length && !codeMJ.includes('// U-14 驾驶舱 P1 ⑥-1') && codeMJ.includes("from './fx/label-sprite.js'"), '⑥ 去注释器等长替换:注释已剔除、代码串保留');
const ONTOGGLE_NEEDLE = 'onToggle: (pure) => setLabelSpritesHidden(pure && labelPureSpec.enabled)';
function wiringVerdict(src, fxSrc) {
  const code = stripComments(src), fcode = stripComments(fxSrc);
  const f = [];
  if (!code.split('\n').some((l) => l.trim().startsWith('import ') && l.includes("from './fx/label-sprite.js'"))) f.push('NO_IMPORT');
  if (!code.includes(ONTOGGLE_NEEDLE)) f.push('NO_ONTOGGLE');
  if (!code.includes('window.__LABELGOV__')) f.push('NO_HOOK');
  if (!code.includes('createScreenMark({')) f.push('NO_SCREENMARK');
  if (!fcode.includes('normalizeLabelStyle(')) f.push('NO_STYLE_CONSUME');
  if (!fcode.includes('applyLabelVisibility(')) f.push('NO_VISIBILITY_CONSUME');
  if (!fcode.includes('registerLabelSprite(sp)')) f.push('NO_REGISTER');
  if (!code.includes('settings: SCREENMARK')) f.push('NO_SETTINGS');
  // ⑥-2 新增接线判据(旧八项逐条保留,只加不删)
  if (!code.includes('updateLabelGovernance(camera.position)')) f.push('NO_GOV_UPDATE');
  if (!code.includes('pureFrameLabelSpec()')) f.push('NO_PURE_SPEC');
  if (!code.includes("from './config/label-governance.js'")) f.push('NO_GOV_IMPORT');
  if (!fcode.includes('narrowLabelStyle(')) f.push('NO_NARROW');
  if (!fcode.includes('selectLabelSlots(')) f.push('NO_SLOTS');
  if (!fcode.includes('pureFrameLabelSpec(')) f.push('NO_FRAME_SPEC');
  if (!fcode.includes('unregisterLabelSprite(')) f.push('NO_UNREGISTER');
  return f;
}
eq(wiringVerdict(MJ, FX).length, 0, '⑥ 正常态接线零违规');
const emptyWiring = wiringVerdict('', '');
ok(emptyWiring.length >= 7, `⑥ 恒空切片注入产 ≥7 失败(实际 ${emptyWiring.length})`);
const noToggle = wiringVerdict(stripComments(MJ).replace(ONTOGGLE_NEEDLE, 'onToggle: () => {}'), FX);
ok(noToggle.includes('NO_ONTOGGLE'), '⑥ onToggle 被摘除可检出');
// 注释伪装变异:删真实接线 + 文件尾注释留同串,去注释后仍须检出
const camouflaged = MJ.replace(ONTOGGLE_NEEDLE, 'onToggle: () => {}')
  + `\n// ${ONTOGGLE_NEEDLE}\n`;
ok(wiringVerdict(camouflaged, FX).includes('NO_ONTOGGLE'), '⑥ 注释伪装变异(删接线 + 注释留同串)被检出');
ok(stripComments(camouflaged).includes('// onToggle') === false, '⑥ 去注释器确实剔除尾注');
// ⑥-2 换据:治理参数由「悬空登记值」转为真实消费,判据反转并附三条反向自证。
const govConsumed = codeMJ.includes('LABEL_GOVERNANCE') || codeFX.includes('LABEL_GOVERNANCE');
ok(govConsumed, '⑥ ⑥-2 治理参数已由 fx / main.js 真实消费(悬空登记值销账)');
ok(wiringVerdict(MJ, FX.replace('narrowLabelStyle(', '/* 摘除 */')).includes('NO_NARROW'), '⑥ 摘除窄条消费可检出');
ok(wiringVerdict(MJ, FX.replace('selectLabelSlots(', '/* 摘除 */')).includes('NO_SLOTS'), '⑥ 摘除数量上限消费可检出');
ok(wiringVerdict(MJ.replace('updateLabelGovernance(camera.position)', '/* 摘除 */'), FX).includes('NO_GOV_UPDATE'), '⑥ 摘除主循环接线可检出');

// ---------- ⑦ params §22 标题切片双锚点 + 十行表逐行 ----------
section('⑦ params §22 起点 / 结束双锚点 + 长度上下界 + 十行表逐行锚点');
const PARAMS = read('../docs/authenticity-params.md');
const ROW_ANCHORS = [
  ['Sprite 画布宽 px', '256'], ['Sprite 画布高 py', '64'],
  ['Sprite 底色 bg', 'rgba(14,23,34,0.82)'], ['Sprite 描边宽 lineWidth', '3'],
  ['Sprite 字号 fontPx', '30'], ['Sprite 字体 fontFamily', 'Microsoft YaHei'],
  ['Sprite 世界宽 w', '2.2'], ['Sprite 世界高 h', '0.55'],
  ['Sprite 圆角半径 radius', '10'], ['纯净演示帧联动全隐', 'U'],
];
const start22 = PARAMS.indexOf('### 22.');
const next22 = PARAMS.indexOf('\n### ', start22 + 1);
const end22 = next22 < 0 ? PARAMS.length : next22 + 1;
const sec22 = start22 < 0 ? '' : PARAMS.slice(start22, end22);
ok(start22 > 0 && sec22.startsWith('### 22.'), '⑦ §22 起点锚点成立(按三级标题精确定位)');
ok(!sec22.slice(7).includes('\n### '), '⑦ §22 切片内无下一节标题(结束锚点生效)');
ok(sec22.length > 900 && sec22.length < 6000, `⑦ §22 段长度 900 < len < 6000(实际 ${sec22.length},防上亦防下)`);
for (const [name, val] of ROW_ANCHORS) {
  const row = sec22.split('\n').find((l) => l.startsWith('|') && l.includes(name));
  ok(!!row, `⑦ 表行存在: ${name}`);
  if (row) ok(row.includes(val) && row.includes('符合'), `⑦ 表行逐位锚点: ${name} → ${val} / 符合`);
}
eq(sec22.split('\n').filter((l) => l.startsWith('|') && l.includes('符合')).length, 10, '⑦ 判定「符合」的十行表行数 = 10');

// ---------- ⑧ 文档防漂移四件套 + M2 收口补记结构化锚点 ----------
section('⑧ 文档防漂移四件套 + M2 收口补记结构化锚点(回填前失败、回填后全绿)');
const BACKLOG = read('../BACKLOG.md');
const PROGRESS = read('../PROGRESS.md');
// 2026-11-16 03:26 轮换据(不削弱):PROGRESS 64KB 纪律会把最老完成记录整行迁入
// docs/progress-archive.md。旧判据用「PROGRESS 全文散落 includes(时间戳) &&
// includes(子项编号)」定位,两个锚点可分别来自互不相关的指针行与补记行,且
// 记录一旦迁移即失效(本轮归档后 363/1 已暴露)。改为在「主文件 ∪ 归档」按
// 完成记录行首锚点定位,要求恰 1 条(零丢失 + 零重复)且同一行含子项编号;
// 检出力只增不减,另于 ⑩ 段补三类变异反向自证证明新判据非恒真。
const PROGRESS_ARCHIVE = read('../docs/progress-archive.md');
const progressRecIn = (main, archive, date, sub) => {
  const head = `- **${date} U-14 PDCA`;
  const rows = [main, archive].flatMap((t) => t.split('\n')).filter((l) => l.startsWith(head));
  return rows.length === 1 && rows[0].includes(sub);
};
const progressRec = (date, sub) => progressRecIn(PROGRESS, PROGRESS_ARCHIVE, date, sub);
const BRIEF = P('../docs/2026-11-13-1520-PDCA-⑥-1标签牌规格事实源与纯净帧全隐简报.md');
const BRIEF_TEXT = existsSync(BRIEF) ? readFileSync(BRIEF, 'utf8') : '';
const DESIGN = read('../docs/cockpit-interaction-redesign.md');
const M2REPORT = read('../docs/2026-11-13-1520-M2-独立证伪复核.md');
const briefExists = existsSync(BRIEF);
const briefLen = briefExists ? statSync(BRIEF).size : 0;
ok(BACKLOG.includes('2026-11-13 15:20 U-14 PDCA'), '⑧ BACKLOG 本轮完成记录标题锚点');
ok(BACKLOG.includes('⑥-1') && BACKLOG.includes('一键全隐'), '⑧ BACKLOG 含 ⑥-1 与一键全隐内容锚点');
ok(briefExists, '⑧ 本轮简报落盘');
ok(briefLen > 4000, `⑧ 简报长度下界 >4000 B(实际 ${briefLen},占位文件不可通过)`);
const row5p = DESIGN.split('\n').find((l) => l.startsWith('|') && l.trim().startsWith('| 5p '));
ok(!!row5p && row5p.includes('label-governance.js') && row5p.includes('⑥-1'), '⑧ 设计文档 5p 表格行结构化解析 + 内容锚点');
ok(sec22.includes('§3.4') && sec22.includes('⑥-1'), '⑧ §22 段含出处锚点与本轮子项编号');
ok(!sec22.includes('| 待补 |'), '⑧ §22 段内无「待补」判定残留');
// ↓ M2 收口补记锚点:回填前须失败,回填后须全绿
ok(M2REPORT.includes('## 6. 主引擎逐条复算与当轮收口'), '⑧ M2 报告尾部收口记录落盘');
ok(BACKLOG.includes('M2 独立证伪复核当轮收口补记'), '⑧ BACKLOG 15:20 记录尾部收口补记');
// 2026-11-27 换据(不削弱):PROGRESS 历史指针/补记按 64KB 机制迁入 progress-archive.md,
//   取证源扩为「主文件 ∪ 归档」;锚点仍须逐字存在(原文不改写、零丢失)。
ok((PROGRESS + '\n' + read('../docs/progress-archive.md')).includes('M2 独立证伪复核当轮收口'),
  '⑧ PROGRESS(主文件 ∪ 归档)收口补记');
ok(sec22.includes('M2 收口补记'), '⑧ params §22 收口补记');
ok(BRIEF_TEXT.includes('### 十一、M2 独立证伪复核当轮收口'), '⑧ 简报第十一节收口');
ok(BACKLOG.includes('悬空登记值') && sec22.includes('悬空登记值'), '⑧ 悬空登记值口径在 BACKLOG / §22 同步登记');
ok(BRIEF_TEXT.includes('悬空登记值') && GOV.includes('悬空登记值'), '⑧ 悬空登记值口径在简报 / 事实源注释同步登记');
ok(row5p.includes('factory/layout.js') && row5p.includes('状态徽章'), '⑧ 5p 行「不纳入治理面」清单已统一(补列厂区铭牌 / 状态徽章)');
ok(sec22.includes('factory/layout.js') && sec22.includes('状态徽章'), '⑧ §22「不纳入治理面」清单已统一');
ok(BRIEF_TEXT.includes('factory/layout.js') && BRIEF_TEXT.includes('仅 makeLabelSprite 产物'), '⑧ 简报限定「全隐」覆盖面仅 makeLabelSprite 产物');
ok(FX.includes('factory/layout.js') && FX.includes('仅 makeLabelSprite 产物'), '⑧ fx 头注释排除清单与覆盖面限定已订正');

// ---------- ⑨ ⑥-2 治理判据:参数对照 + 变异归因排他 + 运行时行为级 + 本轮文档防漂移 ----------
section('⑨ ⑥-2 数量上限/视距 LOD/统一窄条:参数对照、变异归因、真会触发、文档回填前后');
// ⑨-a 共用判据(正常实现零违规;任何一处治理失效须产专属标签)
function govVerdict(mod) {
  const f = [];
  const cfg = LABEL_GOVERNANCE;
  const st = mod.narrowLabelStyle('sprite', { ...LABEL_STYLE.sprite }, cfg);
  if (st.py !== 24) f.push('NARROW_PY');
  if (st.fontPx !== 12) f.push('NARROW_FONT');
  if (!Number.isFinite(st.h) || Math.abs(st.h - 0.20625) > 1e-9) f.push('NARROW_H');
  if (mod.labelLodScale(18, cfg) !== 1) f.push('LOD_NEAR');
  if (mod.labelLodScale(55, cfg) !== 0.45) f.push('LOD_FAR');
  const items = Array.from({ length: 12 }, (_, i) => ({ key: i, dist: 10 + i * 0.01, priority: 0 }));
  const plan = mod.selectLabelSlots(items, cfg);
  if (plan.filter((p) => p.visible).length !== 6) f.push('CAP');
  if (plan.length !== items.length || !plan.slice(0, 6).every((p) => p.visible)) f.push('RANK');
  return f;
}
const GOV_OK = { narrowLabelStyle, labelLodScale, selectLabelSlots };
eq(govVerdict(GOV_OK).length, 0, '⑨ 正常治理实现零违规(参数对照:24 / 12 / 0.20625 / 1 / 0.45 / 6)');
const emptyGov = govVerdict({
  narrowLabelStyle: () => ({}), labelLodScale: () => 1, selectLabelSlots: () => [],
});
ok(emptyGov.length >= 5, `⑨ 恒空实现注入同一判据产 ≥5 失败(实际 ${emptyGov.length})`);
// ⑨-b 三类内存变异经 data: URL 注入同一判据,归因集合全互异且专属标签精确
const govFnStart = GOV.indexOf('export function narrowLabelStyle');
const govFnEnd = GOV.indexOf('// 纯净演示帧联动规格');
const govFnSrc = GOV.slice(govFnStart, govFnEnd);
ok(govFnStart > 0 && govFnEnd > govFnStart && govFnSrc.includes('export function selectLabelSlots'), '⑨ 治理函数切片锚点成立');
const GOV_VARIANTS = [
  { label: 'NO_NARROW', from: 'out.py = cap;', to: '/* 变异:不钳制 */', must: 'NARROW_PY' },
  { label: 'NO_LOD', from: 'if (dist >= far) return min;', to: 'return 1; /* 变异:远距不缩 */', must: 'LOD_FAR' },
  { label: 'NO_CAP', from: 'ranked.slice(0, max)', to: 'ranked.slice(0)', must: 'CAP' },
];
const govFindings = new Map();
for (const v of GOV_VARIANTS) {
  ok(govFnSrc.includes(v.from), `⑨ 变异锚点存在 ${v.label}`);
  // 保留 export 关键字:data: URL 是 ESM,顶层 function 不会自动导出(去 export 会令判据失去主体)。
  const src = `const LABEL_GOVERNANCE = ${JSON.stringify(LABEL_GOVERNANCE)};\n`
    + govFnSrc.replace(v.from, v.to);
  try {
    const m = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    const f = govVerdict(m);
    govFindings.set(v.label, f);
    ok(f.includes(v.must), `⑨ ${v.label} 归因含专属标签 ${v.must}`);
  } catch (e) { ok(false, `⑨ ${v.label} data: URL 加载失败: ${e.message}`); }
}
eq(new Set([...govFindings.values()].map((f) => f.slice().sort().join('|'))).size, GOV_VARIANTS.length,
  '⑨ 三类变异归因集合全互异');
// ⑨-c 纯函数参数对照与边界(独立字面量,不读产品自证)
eq(narrowLabelStyle('sprite', { ...LABEL_STYLE.sprite }, { narrowHeightPx: 64 }).py, 64, '⑨ 关闭态 cap=64 恒等(⑥-1 双版本取证口径)');
eq(narrowLabelStyle('plane', { ...LABEL_STYLE.plane }).py, 64, '⑨ Plane 不受窄条治理(跨语义层边界)');
eq(narrowLabelStyle('sprite', { ...LABEL_STYLE.sprite, py: 16 }).py, 16, '⑨ 已窄于上限的画布不放大');
eq(narrowLabelStyle('sprite', { ...LABEL_STYLE.sprite }, { narrowHeightPx: 0 }).py, 64, '⑨ 非法 cap 防御回退');
const narrowSrc = { ...LABEL_STYLE.sprite };
narrowLabelStyle('sprite', narrowSrc);
eq(narrowSrc.py, 64, '⑨ 窄条不改写入参(纯函数)');
eq(labelLodScale(36.5), 0.725, '⑨ 中段 LOD 线性插值与独立字面量 0.725 逐位一致(36.5 为 18/55 中点)');
eq(labelLodScale(NaN), 1, '⑨ LOD 非法距离防御回退 1');
eq(labelLodScale(-1), 1, '⑨ LOD 负距离防御回退 1');
const ranked = selectLabelSlots([
  { key: 'far', dist: 60, priority: 99 }, { key: 'p0', dist: 20, priority: 0 },
  { key: 'p9', dist: 20, priority: 9 }, { key: 'near', dist: 5, priority: 0 },
], { maxVisible: 2, nearDist: 18, farDist: 55, lodMinScale: 0.45 });
eq(ranked.map((d) => d.key).join(','), 'far,p0,p9,near', '⑨ 决策保持输入序(不重排台账)');
// 决策按输入序返回,故可见集合用排序后的键比较(排序优先序另由 RANK 判据验证)
eq(ranked.filter((d) => d.visible).map((d) => d.key).sort().join(','), 'near,p9', '⑨ 近距优先 + 同距重要性优先 + 远于 farDist 隐藏');
eq(selectLabelSlots([{ key: 1, dist: 10 }], { maxVisible: 0, farDist: 55, nearDist: 18, lodMinScale: 0.45 })[0].visible, false, '⑨ 上限 0 全隐藏');
eq(selectLabelSlots(null).length, 0, '⑨ 非法 items 防御返回空决策');
const spec = pureFrameLabelSpec();
ok(Object.isFrozen(spec) && spec.enabled === true && spec.key === 'U', '⑨ 纯净帧规格冻结且值取自事实源');
// ⑨-d 真实产品模块行为级(非桩):窄条产物 / 数量上限 / LOD / 全隐优先 / P2-10
const realBefore = fx.labelSpriteRegistrySize();
const sprites = [];
for (let i = 0; i < 8; i += 1) {
  const sp = fx.makeLabelSprite(`标签${i}`, 0x4ade80);
  sp.position.set(2 + i * 0.01, 1, 3);
  sprites.push(sp);
}
eq(fx.labelSpriteRegistrySize(), realBefore + 8, '⑨ 真实模块新建 8 个 Sprite 全部入台账');
eq(sprites[0].material.map.image.height, 24, '⑨ Sprite 画布高 = 24px(统一窄条真会触发)');
ok(Math.abs(sprites[0].scale.y - 0.20625) < 1e-9, '⑨ Sprite 世界高按 24/64 等比收窄(变窄不变形,浮点容差 1e-9)');
const realPlane = fx.makeLabelPlane('ANDON', 0xffffff);
eq(realPlane.material.map.image.height, 64, '⑨ Plane LED 屏画布高仍 64(不受窄条治理)');
const govStats = fx.updateLabelGovernance({ x: 0, y: 0, z: 0 });
eq(govStats.visible, 6, '⑨ 运行时同时可见 = 6(§4 P1 判据「标签牌 ≤6」可证伪)');
ok(govStats.capped === true && govStats.applied === true && govStats.maxVisible === 6, '⑨ 治理摘要 capped / applied / maxVisible 均为真');
const nearSprite = sprites[0];
eq(nearSprite.scale.x, 2.2, '⑨ 近距(dist<nearDist) LOD 系数 = 1,世界宽不变');
fx.updateLabelGovernance({ x: -36.5, y: 1, z: 3 }); // 令首牌视距 = 38.5m,落在中段
ok(nearSprite.scale.x < 2.2 && nearSprite.scale.x > 2.2 * 0.45, '⑨ 中段视距 LOD 缩放落在 (0.45, 1) 区间');
// 全隐优先:纯净演示帧期间治理不得把牌子重新显示
fx.setLabelSpritesHidden(true);
eq(fx.updateLabelGovernance({ x: 0, y: 0, z: 0 }).visible, 0, '⑨ 全隐期间治理让位,可见数仍 0');
// M2 P2-10:全隐期间新建即隐藏;销毁移出台账
const late = fx.makeLabelSprite('后建', 0xff8800);
eq(late.visible, false, '⑨ 全隐期间新建台账内牌立即隐藏(P2-10)');
eq(fx.unregisterLabelSprite(late), true, '⑨ 销毁成功移出台账(P2-10)');
eq(fx.unregisterLabelSprite(late), false, '⑨ 重复销毁返回 false(幂等)');
fx.setLabelSpritesHidden(false);
// 治理恢复尊重外部隐藏:手动隐藏一牌后重排,不得把它误显
sprites[7].visible = false;
fx.updateLabelGovernance({ x: 0, y: 0, z: 0 });
ok(fx.labelSpriteSnapshot().visible <= 6, '⑨ 外部隐藏后重排仍 ≤6(缓存语义不误显)');
// ⑨-e 本轮文档防漂移(回填前失败、回填后全绿)
const BRIEF2 = P('../docs/2026-11-13-1850-PDCA-⑥-2标签牌数量上限视距LOD与统一窄条简报.md');
const brief2Exists = existsSync(BRIEF2);
const brief2Len = brief2Exists ? statSync(BRIEF2).size : 0;
ok(brief2Exists && brief2Len > 4000, `⑨ 本轮简报落盘且 >4000 B(实际 ${brief2Len})`);
const start23 = PARAMS.indexOf('### 23.');
const next23 = PARAMS.indexOf('\n### ', start23 + 1);
const sec23 = start23 < 0 ? '' : PARAMS.slice(start23, next23 < 0 ? PARAMS.length : next23 + 1);
ok(start23 > start22 && sec23.startsWith('### 23.'), '⑨ params §23 起点锚点成立');
ok(sec23.length > 900 && sec23.length < 8000, `⑨ §23 段长度 900 < len < 8000(实际 ${sec23.length})`);
const ROW_ANCHORS_23 = [
  ['同时可见标签牌上限', '6'], ['视距 LOD 近阈', '18'], ['视距 LOD 远阈', '55'],
  ['远距点标注缩放', '0.45'], ['统一窄条高度上限', '24'], ['窄条字号下限', '12'],
  ['窄条世界高派生', '0.20625'], ['纯净帧联动开关', 'true'], ['纯净帧键位', 'U'],
  ['治理刷新节拍', '0.25'],
];
for (const [name, val] of ROW_ANCHORS_23) {
  const row = sec23.split('\n').find((l) => l.startsWith('|') && l.includes(name));
  ok(!!row, `⑨ §23 表行存在: ${name}`);
  if (row) ok(row.includes(val) && row.includes('符合'), `⑨ §23 表行逐位锚点: ${name} → ${val} / 符合`);
}
eq(sec23.split('\n').filter((l) => l.startsWith('|') && l.includes('符合')).length, 10, '⑨ §23 十行表行数 = 10');
ok(!sec23.includes('| 待补 |'), '⑨ §23 段内无「待补」判定残留');
ok(sec23.includes('§3.4') && sec23.includes('⑥-2'), '⑨ §23 含出处锚点与本轮子项编号');
ok(BACKLOG.includes('2026-11-13 18:50 U-14 PDCA') && BACKLOG.includes('⑥-2'), '⑨ BACKLOG 本轮完成记录标题 + 子项锚点');
ok(progressRec('2026-11-13 18:50', '⑥-2'), '⑨ PROGRESS ∪ 归档 18:50 完成记录整行唯一且含 ⑥-2(按时间戳定位,防 64KB 归档演进失效)');
const row5q = DESIGN.split('\n').find((l) => l.startsWith('|') && l.trim().startsWith('| 5q '));
ok(!!row5q && row5q.includes('label-governance.js') && row5q.includes('⑥-2'), '⑨ 设计文档 5q 表格行结构化解析 + 内容锚点');
ok(GOV.includes('⑥-2') && FX.includes('⑥-2') && codeMJ.includes('pureFrameLabelSpec()'), '⑨ 事实源 / fx / main.js ⑥-2 口径同步');

// ---------- ⑩ ⑥-3 样式治理:高级灰底 + 异常色描边(2026-11-14 18:57 轮) ----------
section('⑩ ⑥-3 样式:独立字面量参数对照 / 关闭态换据 / 变异归因排他 / 渲染指令 / 文档回填前后');
// ⑩-a 独立字面量(不读产品模块自证);四态键名/键数/逐位色值/开关/描边宽/默认态
const TONE_EXPECT = Object.freeze({
  normal: Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#8a95a3', text: '#f2f5f8' }),
  info:   Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#378ADD', text: '#f2f5f8' }),
  warn:   Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#BA7517', text: '#f2f5f8' }),
  alarm:  Object.freeze({ bg: 'rgba(28,34,42,0.92)', stroke: '#E24B4A', text: '#f2f5f8' }),
});
eq(Object.keys(LABEL_TONE).join(','), 'normal,info,warn,alarm', '⑩ 四态词表键名与顺序独立字面量一致');
eq(Object.keys(LABEL_TONE).length, 4, '⑩ 四态词表键数 = 4');
// M2 P2-4 收口:旧 ⑩-a 只循环断言每行冻结(1/3 层),顶层去冻结可零违规通过。
eq(Object.isFrozen(LABEL_TONE), true, '⑩ 四态词表顶层冻结(三层冻结第 2 层)');
eq(Object.isFrozen(LABEL_TONE_GOVERNANCE), true, '⑩ 样式治理参数表顶层冻结(三层冻结第 3 层)');
function toneFreezeVerdict(mod) {
  const f = [];
  for (const k of Object.keys(mod.LABEL_TONE)) if (!Object.isFrozen(mod.LABEL_TONE[k])) f.push('NO_ROW_FREEZE');
  if (!Object.isFrozen(mod.LABEL_TONE)) f.push('NO_TONE_TOP_FREEZE');
  if (!Object.isFrozen(mod.LABEL_TONE_GOVERNANCE)) f.push('NO_GOV_TOP_FREEZE');
  return f;
}
eq(toneFreezeVerdict({ LABEL_TONE, LABEL_TONE_GOVERNANCE }).length, 0, '⑩ 三层冻结共用判据:正常实现零违规');
const GOV_NO_TOP = GOV
  .replace('export const LABEL_TONE = Object.freeze({', 'export const LABEL_TONE = ({')
  .replace('export const LABEL_TONE_GOVERNANCE = Object.freeze({', 'export const LABEL_TONE_GOVERNANCE = ({');
ok(GOV_NO_TOP !== GOV && GOV_NO_TOP.includes('LABEL_TONE = ({'), '⑩ 顶层去冻结变异构造成功');
const govNoTop = await import(dataUrl(GOV_NO_TOP));
const noTopFindings = toneFreezeVerdict(govNoTop);
ok(noTopFindings.includes('NO_TONE_TOP_FREEZE') && noTopFindings.includes('NO_GOV_TOP_FREEZE'),
  `⑩ 顶层去冻结变异被专属标签检出(反向自证,实际 ${JSON.stringify(noTopFindings)})`);
for (const key of Object.keys(TONE_EXPECT)) {
  ok(Object.isFrozen(LABEL_TONE[key]), `⑩ LABEL_TONE.${key} 冻结`);
  eq(LABEL_TONE[key].bg, TONE_EXPECT[key].bg, `⑩ ${key} 高级灰底独立字面量`);
  eq(LABEL_TONE[key].stroke, TONE_EXPECT[key].stroke, `⑩ ${key} 描边色独立字面量`);
  eq(LABEL_TONE[key].text, TONE_EXPECT[key].text, `⑩ ${key} 文字色独立字面量`);
}
eq(LABEL_TONE_GOVERNANCE.toneEnabled, true, '⑩ 样式治理开关 = true');
eq(LABEL_TONE_GOVERNANCE.defaultTone, 'normal', '⑩ 默认态 = normal(§3.3 正常态一律灰)');
eq(LABEL_TONE_GOVERNANCE.strokeWidthPx, 2, '⑩ 24px 窄条统一描边宽 = 2px');
eq(new Set(Object.values(LABEL_TONE).map((r) => r.stroke)).size, 4, '⑩ 四态描边色互异(异常色可区分)');
eq(new Set(Object.values(LABEL_TONE).map((r) => r.bg)).size, 1, '⑩ 四态底色统一为同一高级灰');
// ⑩-b 纯函数行为级:状态词映射 / 关闭态逐位复现 / 启用态真实差异 / 非法输入防御
eq(labelToneOf('alarm'), 'alarm', '⑩ tone 键名原样返回');
eq(labelToneOf('火警'), 'alarm', '⑩ 中文报警词映射 alarm');
eq(labelToneOf('急停'), 'alarm', '⑩ 中文急停词映射 alarm');
eq(labelToneOf('待料'), 'warn', '⑩ 中文待料词映射 warn');
eq(labelToneOf('提示'), 'info', '⑩ 中文提示词映射 info');
eq(labelToneOf('未知状态'), 'normal', '⑩ 未知状态词回退 normal');
eq(labelToneOf(null), 'normal', '⑩ 空值回退 normal');
const toneStyle = { bg: 'rgba(1,2,3,0.5)', lineWidth: 3 };
const toneOff = labelToneSpec('alarm', 0x4ade80, toneStyle, { toneEnabled: false });
eq(toneOff.bg, 'rgba(1,2,3,0.5)', '⑩ 关闭态底色逐位复现改造前 style.bg');
eq(toneOff.stroke, '#4ade80', '⑩ 关闭态描边逐位复现改造前 color hex');
eq(toneOff.text, '#4ade80', '⑩ 关闭态文字逐位复现改造前 color hex');
eq(toneOff.lineWidth, 3, '⑩ 关闭态描边宽逐位复现改造前 style.lineWidth');
const toneOn = labelToneSpec('alarm', 0x4ade80, toneStyle);
eq(toneOn.bg, 'rgba(28,34,42,0.92)', '⑩ 启用态底色统一高级灰(不随调用点自定义)');
eq(toneOn.stroke, '#E24B4A', '⑩ 启用态 alarm 描边取异常红');
eq(toneOn.text, '#f2f5f8', '⑩ 启用态文字为高对比浅色(不再用彩色)');
eq(toneOn.lineWidth, 2, '⑩ 启用态描边宽由事实源统一');
eq(labelToneSpec('bogus', 0, toneStyle).stroke, '#8a95a3', '⑩ 非法 tone 回退 normal 中性灰');
eq(labelToneSpec('warn', NaN, toneStyle).stroke, '#BA7517', '⑩ 非法 color 不影响启用态描边');
ok(Object.isFrozen(toneOn), '⑩ 绘制规格为冻结对象');
const toneSnap = labelToneSnapshot();
eq(toneSnap.enabled, true, '⑩ 规格快照 enabled 取自事实源');
eq(toneSnap.defaultTone, 'normal', '⑩ 规格快照默认态取自事实源');
eq(toneSnap.strokeWidthPx, 2, '⑩ 规格快照描边宽取自事实源');
eq(toneSnap.tones, LABEL_TONE, '⑩ 规格快照词表与事实源同源(探针不得自造字面量)');
// ⑩-c 真实产品模块渲染指令(canvas 垫片逐条取证,非文本 diff)
const setsOf = (sp, key) => sp.material.map.image.__calls
  .filter((c) => c[0] === '#set' && c[1] === key).map((c) => c[2]);
const nSp = fx.makeLabelSprite('正常牌', 0x4ade80);
eq(setsOf(nSp, 'fillStyle')[0], 'rgba(28,34,42,0.92)', '⑩ 真实 Sprite 第 1 次 fillStyle = 高级灰底');
eq(setsOf(nSp, 'fillStyle')[1], '#f2f5f8', '⑩ 真实 Sprite 第 2 次 fillStyle = 高对比文字');
eq(setsOf(nSp, 'strokeStyle')[0], '#8a95a3', '⑩ 真实 Sprite 正常态描边 = 中性灰');
eq(setsOf(nSp, 'lineWidth')[0], 2, '⑩ 真实 Sprite 描边宽 = 2');
eq(setsOf(fx.makeLabelSprite('信息牌', 0, { tone: 'info' }), 'strokeStyle')[0], '#378ADD', '⑩ info 描边真实生效');
eq(setsOf(fx.makeLabelSprite('预警牌', 0, { tone: 'warn' }), 'strokeStyle')[0], '#BA7517', '⑩ warn 描边真实生效');
eq(setsOf(fx.makeLabelSprite('报警牌', 0, { tone: 'alarm' }), 'strokeStyle')[0], '#E24B4A', '⑩ alarm 描边真实生效');
eq(setsOf(fx.makeLabelSprite('停机牌', 0, { state: '停机' }), 'strokeStyle')[0], '#E24B4A', '⑩ state 状态词经映射驱动异常描边');
const planeSp = fx.makeLabelPlane('ANDON', 0x336699);
eq(setsOf(planeSp, 'strokeStyle')[0], '#336699', '⑩ Plane LED 屏描边不受样式治理(跨语义层边界)');
eq(setsOf(planeSp, 'fillStyle')[0], '#0a0e14', '⑩ Plane LED 屏底色不受样式治理');
const toneStats = fx.labelToneStats();
ok(toneStats.enabled === true && toneStats.normal >= 1 && toneStats.warn >= 1 && toneStats.alarm >= 1,
  `⑩ 台账内四态均有真实牌(实际 ${JSON.stringify(toneStats)})`);
const FIRE = read('../src/fx/fire-pipe.js'), GAS = read('../src/fx/gas-pipe.js');
ok(FIRE.includes("tone: 'alarm'") && GAS.includes("tone: 'warn'"),
  '⑩ 产品侧两处真实消费点(消防 alarm / 燃气 warn)非空登记');
ok(!GOV.includes("from './status-palette.js'") && !GOV.includes("from './alarm-palette.js'"),
  '⑩ 标签治理色板独立声明,未跨语义层 import 硬归一(§16.5)');
ok(codeMJ.includes('toneStats: labelToneStats') && codeMJ.includes('labelToneSnapshot()'),
  '⑩ main.js 调试钩子消费样式统计与规格快照');
// ⑩-d 启用态桩化副本 + 五类变异注入同一判据,归因集合全互异且专属标签精确
const FX_ENABLED = FX.replace(BAK_IMPORT, 'const THREE = globalThis.__THREE_STUB__;')
  .replace(FX_GOV_IMPORT, GOV.replace(/^export /gm, ''));
ok(!FX_ENABLED.includes(BAK_IMPORT) && !FX_GOV_IMPORT.test(FX_ENABLED), '⑩ 启用态 fx 桩化副本无残留 import');
// M2 P2-2 / P2-3 收口:旧判据只取 #set 属性赋值 → 「只赋值不绘制」零违规;
// NO_UNIFIED_BG 在恒空实现下 undefined!==undefined 恒假永不触发;只画 normal/alarm
// 两牌 → info/warn 两态描边被篡改零覆盖。本版补绘制方法取证、四态覆盖与主体锁。
function styleVerdict(mod) {
  const F = new Set();
  const draw = (args) => {
    const calls = mod.makeLabelSprite(...args).material.map.image.__calls;
    const sets = (k) => calls.filter((c) => c[0] === '#set' && c[1] === k).map((c) => c[2]);
    const methods = new Set(calls.filter((c) => c[0] !== '#set').map((c) => c[0]));
    return {
      bg: sets('fillStyle')[0], text: sets('fillStyle')[1], stroke: sets('strokeStyle')[0], lw: sets('lineWidth')[0],
      drawn: ['fill', 'stroke', 'fillText'].every((k) => methods.has(k)),
    };
  };
  const a = draw(['正常', 0x4ade80]);
  const b = draw(['消防', 0xff0000, { tone: 'alarm' }]);
  const c = draw(['信息', 0, { tone: 'info' }]);
  const d = draw(['预警', 0, { tone: 'warn' }]);
  if (typeof a.bg !== 'string' || typeof a.text !== 'string' || typeof a.stroke !== 'string') F.add('NO_SPRITE_BODY');
  if (!a.drawn || !b.drawn || !c.drawn || !d.drawn) F.add('NO_DRAW_CALLS');
  if (a.bg !== 'rgba(28,34,42,0.92)') F.add('NO_GREY_BG');
  if (a.stroke !== '#8a95a3') F.add('NO_NEUTRAL_STROKE');
  if (a.text !== '#f2f5f8') F.add('NO_HIGH_CONTRAST');
  if (a.lw !== 2) F.add('NO_STROKE_WIDTH');
  if (b.stroke !== '#E24B4A') F.add('NO_ALARM_STROKE');
  if (c.stroke !== '#378ADD') F.add('NO_INFO_STROKE');
  if (d.stroke !== '#BA7517') F.add('NO_WARN_STROKE');
  if (typeof a.bg !== 'string' || typeof b.bg !== 'string' || b.bg !== a.bg) F.add('NO_UNIFIED_BG');
  return [...F];
}
const loadStyle = async (src) => import(dataUrl(src));
const styleOk = await loadStyle(FX_ENABLED);
eq(styleVerdict(styleOk).length, 0, '⑩ 启用态正常实现零违规(渲染指令级参数对照)');
const emptyStyle = styleVerdict({ makeLabelSprite: () => ({ material: { map: { image: { __calls: [] } } } }) });
ok(emptyStyle.length >= 5, `⑩ 恒空实现注入同一判据产 ≥5 失败(实际 ${emptyStyle.length})`);
ok(emptyStyle.includes('NO_UNIFIED_BG'), '⑩ 恒空实现下 NO_UNIFIED_BG 不再恒假(反向自证)');
// 三类注入反向自证:直接包装正常模块,只改一类事实,判据须产对应专属标签
const wrapStyle = (mutate) => ({
  makeLabelSprite: (t, color, opts) => mutate(styleOk.makeLabelSprite(t, color, opts), opts),
});
const zeroDraw = wrapStyle((sp) => {
  sp.material.map.image.__calls = sp.material.map.image.__calls.filter((call) => call[0] === '#set');
  return sp;
});
ok(styleVerdict(zeroDraw).includes('NO_DRAW_CALLS'), '⑩ 只赋值不绘制注入被 NO_DRAW_CALLS 专属检出(反向自证)');
const divergentBg = wrapStyle((sp, opts) => {
  if (opts && opts.tone === 'alarm') {
    sp.material.map.image.__calls = sp.material.map.image.__calls.map((call) => (
      call[0] === '#set' && call[1] === 'fillStyle' && call[2] === 'rgba(28,34,42,0.92)'
        ? ['#set', 'fillStyle', '#000000'] : call));
  }
  return sp;
});
ok(styleVerdict(divergentBg).includes('NO_UNIFIED_BG'), '⑩ 四态底色不统一注入被 NO_UNIFIED_BG 专属检出(反向自证)');
const STYLE_VARIANTS = [
  { label: 'NO_GREY_BG', from: 'ctx.fillStyle = palette.bg;', to: 'ctx.fillStyle = style.bg;', must: 'NO_GREY_BG' },
  { label: 'NO_TONE_STROKE', from: 'ctx.strokeStyle = palette.stroke;', to: 'ctx.strokeStyle = palette.text;', must: 'NO_NEUTRAL_STROKE' },
  { label: 'NO_TONE_CONSUME', from: 'const tone = labelToneOf(opts && (opts.tone ?? opts.state));', to: "const tone = 'normal';", must: 'NO_ALARM_STROKE' },
  { label: 'NO_STROKE_WIDTH', from: 'ctx.lineWidth = palette.lineWidth;', to: 'ctx.lineWidth = 3;', must: 'NO_STROKE_WIDTH' },
  { label: 'NO_WARN_STROKE', from: "stroke: '#BA7517'", to: "stroke: '#000000'", must: 'NO_WARN_STROKE' },
  { label: 'NO_DRAW_CALLS', from: 'ctx.stroke();', to: '/* 摘除 */', must: 'NO_DRAW_CALLS' },
];
const styleFindings = new Map();
for (const v of STYLE_VARIANTS) {
  ok(FX_ENABLED.includes(v.from), `⑩ 变异锚点存在 ${v.label}`);
  try {
    const m = await loadStyle(FX_ENABLED.replace(v.from, v.to));
    const f = styleVerdict(m);
    styleFindings.set(v.label, f);
    ok(f.includes(v.must), `⑩ ${v.label} 归因含专属标签 ${v.must}`);
  } catch (e) { ok(false, `⑩ ${v.label} data: URL 加载失败: ${e.message}`); }
}
eq(new Set([...styleFindings.values()].map((f) => f.slice().sort().join('|'))).size, STYLE_VARIANTS.length,
  '⑩ 四类变异归因集合全互异');
// ⑩-e 本轮文档防漂移四件套(回填前失败、回填后全绿)
const BRIEF3 = P('../docs/2026-11-14-1857-PDCA-⑥-3标签牌高级灰底与异常色描边简报.md');
const brief3Exists = existsSync(BRIEF3);
const brief3Len = brief3Exists ? statSync(BRIEF3).size : 0;
ok(brief3Exists && brief3Len > 4000, `⑩ 本轮简报落盘且 >4000 B(实际 ${brief3Len})`);
const start25 = PARAMS.indexOf('### 25.');
const next25 = PARAMS.indexOf('\n### ', start25 + 1);
const sec25 = start25 < 0 ? '' : PARAMS.slice(start25, next25 < 0 ? PARAMS.length : next25 + 1);
ok(start25 > start23 && sec25.startsWith('### 25.'), '⑩ params §25 起点锚点成立');
ok(sec25.length > 900 && sec25.length < 8000, `⑩ §25 段长度 900 < len < 8000(实际 ${sec25.length})`);
// M2 P2-1 收口:旧判据 row.includes(val) 对「2→9 px / normal→abnormal /
// true→not true」三行取值篡改恒真(同行出处含 24px、子串命中)。改为解析 Markdown
// 单元格,对「模型取值」列逐位相等 + 「判定」列独立校验,并对三行变异反向自证。
const ROW_ANCHORS_25 = [
  ['高级灰底', '`LABEL_TONE.*.bg` = `rgba(28,34,42,0.92)`'],
  ['正常态描边', '`normal.stroke` = `#8a95a3`'],
  ['提示态描边', '`info.stroke` = `#378ADD`'],
  ['预警态描边', '`warn.stroke` = `#BA7517`'],
  ['报警态描边', '`alarm.stroke` = `#E24B4A`'],
  ['高对比文字', '`*.text` = `#f2f5f8`'],
  ['统一描边宽度', '`strokeWidthPx` = 2 px'],
  ['默认状态词', '`defaultTone` = `normal`'],
  ['样式状态词数', '4 键'],
  ['样式治理开关', '`toneEnabled` = `true`'],
];
const cells25 = (row) => row.split('|').map((s) => s.trim());
const lines25 = sec25.split('\n').filter((l) => l.startsWith('|') && l.includes('符合'));
for (const [name, expect] of ROW_ANCHORS_25) {
  const row = lines25.find((l) => cells25(l)[1] === name);
  ok(!!row, `⑩ §25 表行存在: ${name}`);
  if (row) {
    const c = cells25(row);
    ok(c.length >= 6 && c[3] === expect && c[5] === '符合',
      `⑩ §25 按列精确取值: ${name} → ${expect} / 符合(实际 ${JSON.stringify(c[3])})`);
  }
}
const COL_MUT_25 = [
  ['统一描边宽度', '2 px', '9 px'],
  ['默认状态词', '`normal`', '`abnormal`'],
  ['样式治理开关', '`true`', '`not true`'],
];
let colCatches = 0;
for (const [name, from, to] of COL_MUT_25) {
  const row = lines25.find((l) => cells25(l)[1] === name);
  const expect = ROW_ANCHORS_25.find((r) => r[0] === name)[1];
  if (!row) continue;
  const c = cells25(row.replace(from, to));
  if (!(c.length >= 6 && c[3] === expect && c[5] === '符合')) colCatches += 1;
}
eq(colCatches, 3, '⑩ §25 按列精确取值:三行内存变异检出 3/3(反向自证,红队 P2-1 反证)');
eq(sec25.split('\n').filter((l) => l.startsWith('|') && l.includes('符合')).length, 10, '⑩ §25 十行表行数 = 10');
ok(!sec25.includes('| 待补 |'), '⑩ §25 段内无「待补」判定残留');
ok(sec25.includes('§3.4') && sec25.includes('⑥-3'), '⑩ §25 含出处锚点与本轮子项编号');
ok(BACKLOG.includes('2026-11-14 18:57 U-14 PDCA') && BACKLOG.includes('⑥-3'), '⑩ BACKLOG 本轮完成记录标题 + 子项锚点');
ok(progressRec('2026-11-14 18:57', '⑥-3'), '⑩ PROGRESS ∪ 归档 18:57 完成记录整行唯一且含 ⑥-3(按时间戳定位,防 64KB 归档演进失效)');
// 换据反向自证:三类注入共用 progressRecIn(),证明新判据非恒真且真的依赖
// 「同一记录行 / 唯一性 / 子项锚点」三个条件,而非只检查两个散落字符串。
{
  const head = '- **2026-11-14 18:57 U-14 PDCA';
  const rec = PROGRESS_ARCHIVE.split('\n').find((l) => l.startsWith(head)) || '';
  const MAIN = PROGRESS, ARC = PROGRESS_ARCHIVE;
  ok(rec.length > 0 && rec.includes('⑥-3'), '⑩ 换据自证:18:57 记录整行在归档中可定位且含 ⑥-3');
  ok(!progressRecIn(MAIN, ARC.replace(rec, ''), '2026-11-14 18:57', '⑥-3'),
    '⑩ 换据反证 A:记录整行缺失必被拒(零丢失依赖)');
  ok(!progressRecIn(MAIN, ARC.replace(rec, rec.replace('⑥-3', '⑥-9')), '2026-11-14 18:57', '⑥-3'),
    '⑩ 换据反证 B:同一记录行子项锚点被改写必被拒');
  ok(!progressRecIn(MAIN + '\n' + rec, ARC, '2026-11-14 18:57', '⑥-3'),
    '⑩ 换据反证 C:记录重复(主文件 + 归档各一份)必被拒(零重复依赖)');
}
const row5s = DESIGN.split('\n').find((l) => l.startsWith('|') && l.trim().startsWith('| 5s '));
ok(!!row5s && row5s.includes('label-governance.js') && row5s.includes('⑥-3'), '⑩ 设计文档 5s 表格行结构化解析 + 内容锚点');
ok(GOV.includes('⑥-3') && FX.includes('⑥-3') && MJ.includes('⑥-3'), '⑩ 事实源 / fx / main.js ⑥-3 口径同步');
// ⑩-e-2 M2 收口文档防漂移(2026-11-14 19:45):缺口如实披露而不伪造补录,
// 报告第一至六节原文不改写、仅尾部追加第七节 —— 前 30,965 B 须逐字节不变。
const BAK1857 = './_attic/_bak-pdca-20261114-1857/';
const manifest1857 = read(BAK1857 + 'MANIFEST.md');
ok(manifest1857.includes('main.js') && /缺口|不可回填/.test(manifest1857),
  '⑩ 1857 备份 MANIFEST 落盘且如实登记 main.js 快照缺口(不伪造补录)');
ok(BACKLOG.includes('备份范围披露补记'), '⑩ BACKLOG 18:57 轮备份范围披露补记落盘');
const M2_NOW = readFileSync(P('../docs/2026-11-14-1857-M2-独立证伪复核.md'));
const M2_BAK = readFileSync(P('./_attic/_bak-pdca-20261114-1945/M2-report.md'));
ok(M2_NOW.length > M2_BAK.length && M2_NOW.subarray(0, M2_BAK.length).equals(M2_BAK),
  `⑩ M2 报告前 ${M2_BAK.length} B 逐字节不变、仅尾部追加第七节(实际 ${M2_NOW.length} B)`);

console.log(`\n结果: ${pass} 通过 / ${fails.length} 失败`);
if (fails.length) { fails.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
