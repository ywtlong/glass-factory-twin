// DT-203 device-fault 与 Equipment 注入兼容守卫
// ---------------------------------------------------------------------------
// 背景:main.js 的 injectRoots 注入口(main.js:3171)传的是**设备实例**(cutting/edging/
// furnace/iglight/vacpress/autoclave/asrs),而原实现 `root.traverse(...)` 假定注入值
// 已是 THREE.Group —— Equipment 基类只有 root/joints、自身没有 traverse,会直接抛
// "root.traverse is not a function" 打断主循环。
//
// 覆盖:
//  ① Equipment 实例注入不再抛错,且能扫到其 root 下的网格材质;
//  ② 退化输入(空组/普通对象/未注册 devKey/空 id)一律返回 null,不抛错;
//  ③ 材质实例去重(多零件共享同一材质只入表一次);
//  ④ 发光逻辑与 API 不变:脉冲区间、clearFault 衰减、reset 回黑、snapshot 口径、防重;
//  ⑤ 两台设备状态不串扰;
//  ⑥ 变异体自证:旧口径(直接 traverse / 不去重)必须被上述判据检出。
// three 用 scripts/_lib/three-stub.mjs 最小桩(worktree 无 node_modules,不安装依赖)。
// 退出码即权威:0 全绿,1 有失败。
// ---------------------------------------------------------------------------
import { register } from 'node:module';

// 必须先注册解析钩子,再动态 import 被测模块(它顶层 import 'three')
register(new URL('./_lib/three-stub-loader.mjs', import.meta.url));
const { Color } = await import('./_lib/three-stub.mjs');
const { injectRoots, setFault, clearFault, update, reset, snapshot, FAULT_DEVICE_KEYS } =
  await import('../src/fx/device-fault.js');

let pass = 0;
const fails = [];
const ok = (cond, msg) => {
  if (cond) { pass += 1; console.log(`  ok   ${msg}`); } else { fails.push(msg); console.error(`  FAIL ${msg}`); }
};
const eq = (a, b, msg) => ok(Object.is(a, b), `${msg}(实际 ${show(a)} / 期望 ${show(b)})`);
function show(v) {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'number' && Number.isFinite(v)) return v.toFixed(3);
  if (typeof v === 'object') return v.__tag || '[object]';
  return String(v);
}
const section = (s) => console.log(`\n${s}`);
function noThrow(fn, msg) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  ok(!err, msg);
  return err;
}

// ---------- 最小假 Object3D / Mesh / 材质 ----------
function obj3d(tag, extra = {}) {
  return {
    __tag: tag,
    isObject3D: true,
    name: tag,
    parent: null,
    children: [],
    visible: true,
    userData: {},
    add(child) {
      if (!child || child === this) return this;
      if (child.parent) child.parent.remove(child);
      child.parent = this;
      this.children.push(child);
      return this;
    },
    remove(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      if (child.parent === this) child.parent = null;
      return this;
    },
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); },
    ...extra,
  };
}
// 材质:只需 emissiveIntensity + emissive.copy 两个成员(被测模块只碰这两处)
const makeMat = (tag, hex = 0x223344) => ({
  __tag: tag,
  color: new Color(hex),
  emissive: new Color(0x000000),
  emissiveIntensity: 1,
});
const makeMesh = (tag, material) => obj3d(tag, { isMesh: true, material });
// Equipment 基类形态(src/factory/equipment/equipment-base.js):无 isObject3D/traverse
const makeEquipment = (tag, root, joints = {}) => ({ __tag: tag, name: tag, root, joints });

// 标准夹具:一台"炉子" = root 组下 2 个零件(独立材质)
function makeFurnace(tag = 'furnace') {
  const root = obj3d(`${tag}Root`);
  const matA = makeMat(`${tag}MatA`);
  const matB = makeMat(`${tag}MatB`);
  root.add(makeMesh(`${tag}MeshA`, matA));
  root.add(makeMesh(`${tag}MeshB`, matB));
  return { root, matA, matB, eqp: makeEquipment(tag, root) };
}

// ===========================================================================
section('① Equipment 实例注入:不抛错,且能扫到 root 下网格材质');
reset();
{
  const f = makeFurnace('furnace');
  noThrow(() => injectRoots({ furnace: f.eqp }), 'injectRoots 接收 Equipment 实例不抛错');
  let fault = null;
  noThrow(() => { fault = setFault('furnace', 'evt-1'); }, 'setFault 对 Equipment 注入不抛错');
  ok(!!fault, 'setFault 返回故障记录');
  eq(fault.mats.length, 2, 'Equipment 根下 2 个网格 → 收到 2 个材质');
  ok(fault.mats.includes(f.matA) && fault.mats.includes(f.matB), '两个材质都被收进故障表');
  eq(fault.active, true, '新故障默认 active');
  eq(fault.target, 0.6, '目标强度 0.6(与旧实现一致)');
}
{
  // 可用性口径:设备尚未 addTo(scene) 时也要能扫材质(否则首屏前故障静默丢失)
  const f = makeFurnace('edging');
  eq(f.root.parent, null, '夹具 root 未挂父');
  injectRoots({ edging: f.eqp });
  const fault = setFault('edging', 'evt-2');
  ok(!!fault && fault.mats.length === 2, 'Equipment root 未挂父仍能取到材质');
}
{
  // wrapEq 包装设备形态:root 是内部子组(未挂父),devRoot 才是场景根组
  const devRoot = obj3d('wrappedDevRoot');
  const matX = makeMat('wrappedMat');
  devRoot.add(makeMesh('wrappedMesh', matX));
  const innerRoot = obj3d('innerRoot');
  injectRoots({ vacpress: { root: innerRoot, devRoot } });
  const fault = setFault('vacpress', 'evt-3');
  ok(!!fault && fault.mats.length === 1 && fault.mats[0] === matX, '包装对象取 devRoot(root 未挂父)');
}
{
  // 旧 API 兼容:注入普通 Group 仍工作
  const g = obj3d('plainGroup');
  const m = makeMat('plainMat');
  g.add(makeMesh('plainMesh', m));
  injectRoots({ autoclave: g });
  const fault = setFault('autoclave', 'evt-4');
  ok(!!fault && fault.mats.length === 1 && fault.mats[0] === m, '注入普通 Group 仍照旧工作');
}

// ===========================================================================
section('② 退化输入:返回 null,不抛错');
reset();
{
  const empty = obj3d('emptyRoot');
  injectRoots({ asrs: empty });
  eq(setFault('asrs', 'evt-empty'), null, '无 mesh 的根 → null');
}
{
  const plain = { __tag: 'noTraverse', name: 'x' };
  injectRoots({ cutting: plain });
  let fault = 'sentinel';
  noThrow(() => { fault = setFault('cutting', 'evt-plain'); }, '注入无 traverse 的普通对象不抛错');
  eq(fault, null, '无 traverse → 返回 null 而不是抛错');
}
{
  const hollow = { __tag: 'hollow', isObject3D: true }; // 声明是 Object3D 但不可遍历
  injectRoots({ iglight: makeEquipment('iglight', hollow) });
  let fault = 'sentinel';
  noThrow(() => { fault = setFault('iglight', 'evt-hollow'); }, '不可遍历的根不抛错');
  eq(fault, null, '不可遍历的根 → null');
}
eq(setFault('neverInjected', 'evt-x'), null, '未注册 devKey → null');
eq(setFault('', 'evt-x'), null, 'devKey 为空 → null');
eq(setFault('furnace', ''), null, 'eventId 为空 → null');
eq(setFault(null, null), null, '双空 → null');
noThrow(() => injectRoots(null), 'injectRoots(null) 不抛错');

// ===========================================================================
section('③ 材质实例去重:共享材质只入表一次');
reset();
{
  const root = obj3d('sharedRoot');
  const shared = makeMat('sharedMat');
  root.add(makeMesh('part1', shared));
  root.add(makeMesh('part2', shared));
  root.add(makeMesh('part3', shared));
  injectRoots({ furnace: makeEquipment('furnace', root) });
  const fault = setFault('furnace', 'evt-shared');
  ok(!!fault, '共享材质夹具能起故障');
  eq(fault.mats.length, 1, '3 个网格共享 1 个材质 → 故障表只有 1 项');
  eq(fault.mats[0] === shared, true, '入表的是共享材质本体');
}
{
  // 混合:2 共享 + 1 独立 → 2 项
  const root = obj3d('mixedRoot');
  const shared = makeMat('mixShared');
  const solo = makeMat('mixSolo');
  root.add(makeMesh('a', shared));
  root.add(makeMesh('b', shared));
  root.add(makeMesh('c', solo));
  injectRoots({ edging: makeEquipment('edging', root) });
  eq(setFault('edging', 'evt-mixed').mats.length, 2, '2 共享 + 1 独立 → 去重后 2 项');
}

// ===========================================================================
section('④ 发光逻辑与 API 不变:脉冲 / 衰减 / reset / snapshot / 防重');
reset();
const L = makeFurnace('furnace');
injectRoots({ furnace: L.eqp });
setFault('furnace', 'evt-glow', 8);
update(0.25, 0.016);
{
  eq(L.matA.emissive.hex, 0xff3020, 'update 后材质 emissive 变故障红');
  const i = L.matA.emissiveIntensity;
  ok(i >= 0.25 && i <= 0.95, `脉冲强度落在 [0.25, 0.95](实际 ${i.toFixed(3)})`);
  eq(L.matA.emissive.hex === L.matB.emissive.hex, true, '同设备两材质同色');
  const i2 = L.matB.emissiveIntensity;
  eq(i, i2, '同设备两材质同强度');
}
{
  const before = L.matA.emissiveIntensity;
  update(1.9, 0.016);
  ok(L.matA.emissiveIntensity !== before, '不同 t 的脉冲强度不同(确有脉冲)');
}
{
  const snap = snapshot();
  eq(snap.count, 1, 'snapshot 计数 1');
  eq(snap.faults[0].devKey, 'furnace', 'snapshot 带 devKey');
  eq(snap.faults[0].eventId, 'evt-glow', 'snapshot 带 eventId');
  eq(snap.faults[0].active, true, 'snapshot 带 active');
}
eq(setFault('furnace', 'evt-glow'), null, '同 devKey+eventId 重复触发 → null(防重)');
{
  clearFault('furnace', 'evt-glow');
  const snap = snapshot();
  eq(snap.faults[0].active, false, 'clearFault 后 active=false');
  noThrow(() => clearFault('furnace', 'not-exist'), '清除不存在的事件不抛错');
}
{
  // 衰减归零后自动出表
  for (let i = 0; i < 400; i += 1) update(2 + i * 0.016, 0.016);
  eq(snapshot().count, 0, '衰减到 0 后故障自动出表');
  // 说明:旧逻辑在"强度 <0.01 出表"那一帧直接 continue,不再回写材质,材质会停在
  // 出表前最后一帧的值(实测 <0.06,肉眼不可见)。DT-203 要求发光逻辑不变,故此处只
  // 断言"出表 + 残留低于该量级",不为测试改产品行为。
  ok(L.matA.emissiveIntensity < 0.06, `出表后残留强度低于 0.06(实际 ${L.matA.emissiveIntensity.toFixed(3)})`);
}
{
  // reset:材质回黑并清表
  setFault('furnace', 'evt-reset');
  update(3, 0.016);
  ok(L.matA.emissiveIntensity > 0, 'reset 前材质确有发光');
  reset();
  eq(L.matA.emissive.hex, 0x000000, 'reset 后 emissive 回黑');
  eq(L.matA.emissiveIntensity, 0, 'reset 后 emissiveIntensity=0');
  eq(snapshot().count, 0, 'reset 后故障表清空');
}

// ===========================================================================
section('⑤ 两台设备状态不串扰');
reset();
const A = makeFurnace('furnace');
const B = makeFurnace('edging');
injectRoots({ furnace: A.eqp, edging: B.eqp });
setFault('furnace', 'evt-a');
update(0.6, 0.016);
{
  eq(A.matA.emissive.hex, 0xff3020, 'A 设备材质已发光');
  eq(B.matA.emissive.hex, 0x000000, 'B 设备材质未被牵连');
  eq(B.matA.emissiveIntensity, 1, 'B 设备强度未被改动');
}
{
  setFault('edging', 'evt-b');
  update(0.7, 0.016);
  ok(B.matA.emissiveIntensity > 0, 'B 设备独立起故障');
  clearFault('furnace', 'evt-a');
  for (let i = 0; i < 400; i += 1) update(1 + i * 0.016, 0.016);
  ok(A.matA.emissiveIntensity < 0.06, `A 清除后衰减到残留量级(<0.06,实际 ${A.matA.emissiveIntensity.toFixed(3)})`);
  ok(B.matA.emissiveIntensity > 0, 'B 仍保持发光(互不串扰)');
}
reset();

// ===========================================================================
section('⑥ 变异体自证:旧口径必须被上述判据检出');
{
  // 变异 D:不做兼容解析,直接对注入值 traverse(旧实现)—— Equipment 注入必抛错
  const f = makeFurnace('furnace');
  let threw = null;
  try {
    f.eqp.traverse(() => {});
  } catch (e) {
    threw = e;
  }
  ok(!!threw, '旧口径直接 traverse(Equipment) 会抛错 → 兼容解析确有必要');
  ok(typeof threw.message === 'string' && threw.message.includes('traverse'), '抛错信息正是 traverse 不可用');
}
{
  // 变异 E:不去重 —— 共享材质夹具会得到 3 项而不是 1 项
  const root = obj3d('mutantRoot');
  const shared = makeMat('mutantShared');
  for (const n of ['p1', 'p2', 'p3']) root.add(makeMesh(n, shared));
  const naive = [];
  root.traverse((c) => { if (c.isMesh && c.material && c.material.emissiveIntensity !== undefined) naive.push(c.material); });
  eq(naive.length, 3, '变异 E(不去重)得到 3 项');
  ok(naive.length !== 1, '与正确口径(1 项)不同 → 去重断言有检出能力');
}
{
  // 变异 F:注入值可能是 Equipment —— 断言被注入的设备实例确实不带 traverse
  const f = makeFurnace('furnace');
  eq(typeof f.eqp.traverse, 'undefined', 'Equipment 实例自身无 traverse(变异前提成立)');
  eq(typeof f.eqp.root.traverse, 'function', 'Equipment.root 才有 traverse(解析目标正确)');
}

// ===========================================================================
section('⑦ 公共 API 未变');
eq(Array.isArray(FAULT_DEVICE_KEYS), true, 'FAULT_DEVICE_KEYS 仍导出为数组');
eq(FAULT_DEVICE_KEYS.length, 7, 'FAULT_DEVICE_KEYS 仍 7 台');
eq(FAULT_DEVICE_KEYS.includes('furnace'), true, 'FAULT_DEVICE_KEYS 含 furnace');
eq(typeof update, 'function', 'update 仍导出');
eq(typeof reset, 'function', 'reset 仍导出');

const total = pass + fails.length;
console.log(`\n共同断言 ${total} 项:通过 ${pass},失败 ${fails.length}`);
if (fails.length) {
  console.error('失败项:');
  for (const f of fails) console.error(` - ${f}`);
  process.exit(1);
}
console.log('DT-203 device-fault Equipment 兼容:全绿');
